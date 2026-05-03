/**
 * AI tester swarm — runs personas through the Didi engine via the /chat/* HTTP API,
 * clusters flags, scores the run with an LLM judge, and persists to MongoDB.
 *
 * Usage:
 *   npx tsx swarm/index.ts --persona pratiksha-a1-teen --turns 25 --base-url http://localhost:3001
 *   npx tsx swarm/index.ts --all --turns 30 --base-url https://your-app.up.railway.app
 *   npx tsx swarm/index.ts --all --turns 30 --notes "fixed onboarding loop bug"
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { PERSONAS, findPersona } from './personas';
import { runAgent, AgentReport } from './runner';
import { clusterFlags } from './clusterer';
import { judgeRun } from './judge';
import { Benchmark } from '../src/models/Benchmark';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name: string): boolean => args.includes(`--${name}`);

const baseUrl = (flag('base-url') ?? 'http://localhost:3001').replace(/\/$/, '');
const turns = parseInt(flag('turns') ?? '30');
const sequential = has('sequential');
const personaArg = flag('persona');
const runAll = has('all') || !personaArg;
const notes = flag('notes') ?? '';
const skipBenchmark = has('no-benchmark');

const targets = runAll ? PERSONAS : [findPersona(personaArg!)].filter(Boolean) as typeof PERSONAS;

if (targets.length === 0) {
  console.error(`No personas matched. Available: ${PERSONAS.map(p => p.id).join(', ')}`);
  process.exit(1);
}

if (!process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY not set in environment');
  process.exit(1);
}

function logFor(name: string) {
  return (msg: string) => console.log(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

async function main(): Promise<void> {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Swarm: ${targets.length} persona${targets.length > 1 ? 's' : ''} × ${turns} turns each`);
  console.log(`Target: ${baseUrl}`);
  console.log(`Mode: ${sequential ? 'sequential' : 'parallel'}`);
  if (notes) console.log(`Notes: ${notes}`);
  console.log(`${'='.repeat(60)}\n`);

  const startTime = Date.now();
  let reports: AgentReport[] = [];

  if (sequential) {
    for (const p of targets) {
      const report = await runAgent(p, baseUrl, turns, logFor(p.name));
      reports.push(report);
    }
  } else {
    reports = await Promise.all(targets.map(p => runAgent(p, baseUrl, turns, logFor(p.name))));
  }

  const elapsed = Math.round((Date.now() - startTime) / 1000);

  // Save full reports to disk
  const outDir = path.join(__dirname, 'reports');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `swarm-${Date.now()}.json`);
  fs.writeFileSync(outFile, JSON.stringify(reports, null, 2));

  console.log(`\n${'='.repeat(60)}`);
  console.log(`Swarm complete — ${elapsed}s elapsed`);
  console.log(`${'='.repeat(60)}\n`);

  for (const r of reports) {
    console.log(`── ${r.persona} ──`);
    console.log(`  Turns: ${r.turns}, Flags: ${r.flagsRaised}`);
  }

  const totalFlags = reports.reduce((s, r) => s + r.flagsRaised, 0);
  console.log(`\nTotal flags: ${totalFlags}`);
  console.log(`Report: ${outFile}\n`);

  if (skipBenchmark) {
    console.log('Skipped clustering + scoring (--no-benchmark).\n');
    return;
  }

  // ── Clustering ─────────────────────────────────────────
  console.log('Clustering flags by root cause...');
  const rawFlags = reports.flatMap(r => r.flags.map(f => ({ persona: r.persona, note: f.note })));
  const clusters = await clusterFlags(rawFlags);
  console.log(`Clusters identified: ${clusters.length}\n`);
  for (const c of clusters) {
    console.log(`  [${c.severity.toUpperCase().padEnd(8)}] ${c.title} (×${c.count})`);
    console.log(`              fix: ${c.suggestedFix}`);
  }

  // ── Judging ────────────────────────────────────────────
  console.log('\nJudging run...');
  const verdict = await judgeRun(reports, clusters);

  console.log(`\n${'='.repeat(60)}`);
  console.log(`SCORE: ${verdict.score.toFixed(1)} / 10`);
  console.log(`${'='.repeat(60)}`);
  for (const [k, v] of Object.entries(verdict.breakdown)) {
    console.log(`  ${k.padEnd(20)} ${v.score}/${v.max}  — ${v.note}`);
  }
  console.log(`\nReasoning: ${verdict.reasoning}`);
  console.log(`Top fix: ${verdict.topFix}`);

  // ── Persist ────────────────────────────────────────────
  await mongoose.connect(process.env.MONGODB_URI!);
  const benchmark = await Benchmark.create({
    runAt: new Date(),
    score: verdict.score,
    breakdown: verdict.breakdown,
    clusters,
    totalFlags,
    agentCount: reports.length,
    notes,
    topFix: verdict.topFix,
    reasoning: verdict.reasoning,
    reportFile: outFile,
  });

  // Compare to previous run
  const previous = await Benchmark.find({ _id: { $ne: benchmark._id } })
    .sort({ runAt: -1 }).limit(1).lean();
  if (previous[0]) {
    const delta = verdict.score - previous[0].score;
    const arrow = delta > 0 ? '↑' : delta < 0 ? '↓' : '=';
    console.log(`\nVs last run (${previous[0].score.toFixed(1)}): ${arrow} ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`);
    if (previous[0].notes) console.log(`  (last run notes: ${previous[0].notes})`);
  } else {
    console.log(`\nThis is the baseline (Run 1).`);
  }

  console.log(`\nSaved to MongoDB Benchmark collection.`);
  console.log(`View history: GET ${baseUrl}/chat/benchmark\n`);

  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
