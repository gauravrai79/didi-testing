import OpenAI from 'openai';
import { AgentReport } from './runner';

const router = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? '',
  baseURL: 'https://openrouter.ai/api/v1',
});

const CLUSTER_MODEL = 'google/gemini-2.5-flash';

export interface FlagCluster {
  id: string;                // short slug, e.g. 'loop-no-escape'
  title: string;             // human-readable title
  severity: 'critical' | 'major' | 'minor' | 'cosmetic';
  count: number;             // how many raw flags fell into this cluster
  examples: string[];        // 1-3 sample flag notes
  rootCause: string;         // hypothesis on what's actually wrong
  suggestedFix: string;      // one-line action
}

interface RawFlag {
  persona: string;
  note: string;
}

function collectFlags(reports: AgentReport[]): RawFlag[] {
  const flags: RawFlag[] = [];
  for (const r of reports) {
    // Flags are in MongoDB, but we recompute from history: any user turn was preceded
    // by a flag if the runner logged it. Since we don't keep flag notes in history,
    // pull from the per-turn data that ran. For simplicity we re-derive from the
    // log via summary. As a practical proxy: agents leave flags throughout, and we
    // surface them via the verdict + we'll fetch from the MongoDB Feedback collection.
    // For now, the clusterer reads from a flat list passed in.
  }
  return flags;
}

export async function clusterFlags(rawFlags: RawFlag[]): Promise<FlagCluster[]> {
  if (rawFlags.length === 0) return [];

  const flatList = rawFlags.map((f, i) => `${i + 1}. [${f.persona}] ${f.note}`).join('\n');

  const systemPrompt = `You are a senior product analyst. You will be given raw flags from AI test agents who tested a WhatsApp English-learning chatbot called Didi. Your job is to cluster the flags by root cause — many flags from different agents often describe the same underlying issue.

Output STRICT JSON only:
{
  "clusters": [
    {
      "id": "kebab-case-slug",
      "title": "human readable cluster title (max 80 chars)",
      "severity": "critical | major | minor | cosmetic",
      "count": <how many raw flags fall in this cluster>,
      "examples": ["1-3 representative raw flag quotes, trimmed to ~120 chars"],
      "rootCause": "your hypothesis on what's actually wrong with the engine (1-2 sentences)",
      "suggestedFix": "one concrete action to fix (1 sentence)"
    }
  ]
}

Severity guide:
- critical: engine broken, blocks normal usage (e.g. infinite loop, crash)
- major: real users would be frustrated or churn (e.g. wrong tone, content mismatch, ignored input)
- minor: real users would notice but tolerate
- cosmetic: subjective polish items

Be ruthless about dedup. If 50 flags say "stuck in a loop", that's ONE cluster of 50, not 50 clusters. If 2 flags are unique, they're their own clusters of 1 each.`;

  const res = await router.chat.completions.create({
    model: CLUSTER_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Cluster these ${rawFlags.length} flags:\n\n${flatList}` },
    ],
    response_format: { type: 'json_object' },
  });

  const content = res.choices[0].message.content ?? '{"clusters":[]}';
  try {
    const parsed = JSON.parse(content) as { clusters: FlagCluster[] };
    return Array.isArray(parsed.clusters) ? parsed.clusters : [];
  } catch {
    return [];
  }
}
