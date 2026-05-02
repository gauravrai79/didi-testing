/**
 * Seeds the ScoredVideo collection from scripts/seed-data.json.
 * No YouTube API calls — transcripts are pre-supplied.
 *
 * Usage:
 *   npx tsx scripts/seed-videos.ts
 *   npx tsx scripts/seed-videos.ts --level A1
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import { ScoredVideo } from '../src/models/ScoredVideo';

const llm = new OpenAI({ apiKey: process.env.OPENAI_API_KEY ?? '' });

const args = process.argv.slice(2);
const levelArg = args.includes('--level') ? args[args.indexOf('--level') + 1] : null;

interface SeedEntry {
  videoId: string;
  title: string;
  cefrLevel: string;
  transcript: string;
}

function loadPrompt(name: string, vars: Record<string, string>): { system: string; user: string } {
  const xml = fs.readFileSync(path.join(__dirname, '../prompts', `${name}.xml`), 'utf8');
  let filled = xml;
  for (const [k, v] of Object.entries(vars)) filled = filled.split(`{{${k}}}`).join(v);
  const system = filled.match(/<system>([\s\S]*?)<\/system>/)?.[1]?.trim() ?? '';
  const user = filled.match(/<user>([\s\S]*?)<\/user>/)?.[1]?.trim() ?? '';
  return { system, user };
}

async function scoreTranscript(transcript: string, cefrLevel: string) {
  const { system, user } = loadPrompt('content-score', { cefr_level: cefrLevel, l1_language: 'hindi', transcript });
  const res = await llm.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  const xml = res.choices[0].message.content ?? '';
  const score = parseInt(xml.match(/<score>(\d+)<\/score>/)?.[1] ?? '0');
  const words = [...xml.matchAll(/<word><english>(.*?)<\/english><hindi>(.*?)<\/hindi><\/word>/g)]
    .map(m => ({ word: m[1], l1Meaning: m[2] }));
  return { score, words };
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI!);

  const all: SeedEntry[] = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8'));
  const entries = levelArg ? all.filter(e => e.cefrLevel === levelArg) : all;

  console.log(`Seeding ${entries.length} videos${levelArg ? ` (level ${levelArg})` : ''}\n${'─'.repeat(50)}`);

  let seeded = 0;
  let skipped = 0;

  for (const entry of entries) {
    const exists = await ScoredVideo.exists({ videoId: entry.videoId });
    if (exists) {
      console.log(`SKIP  ${entry.videoId}  (already in DB)`);
      skipped++;
      continue;
    }

    process.stdout.write(`SCORE ${entry.videoId}  "${entry.title.slice(0, 40)}" ... `);
    const { score, words } = await scoreTranscript(entry.transcript, entry.cefrLevel);

    await ScoredVideo.create({
      videoId: entry.videoId,
      title: entry.title,
      transcript: entry.transcript,
      cefrLevel: entry.cefrLevel,
      comprehensibilityScore: score,
      vocabularyWords: words,
    });

    console.log(`OK  score=${score}  words=${words.length}`);
    seeded++;
  }

  console.log(`\n${'─'.repeat(50)}`);
  console.log(`Done. seeded=${seeded}  skipped=${skipped}`);
  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });
