import OpenAI from 'openai';
import { AgentReport } from './runner';
import { FlagCluster } from './clusterer';

const router = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? '',
  baseURL: 'https://openrouter.ai/api/v1',
});

// Use Claude Sonnet for judging — different family from agents (Gemini) and engine (gpt-4o-mini),
// reduces single-model bias.
const JUDGE_MODEL = 'anthropic/claude-sonnet-4.6';

export interface JudgeResult {
  score: number;                  // 0.0 - 10.0, decimals allowed
  breakdown: {
    onboarding: { score: number; max: number; note: string };
    engagement: { score: number; max: number; note: string };
    voiceAuthenticity: { score: number; max: number; note: string };
    contentFit: { score: number; max: number; note: string };
    bugFree: { score: number; max: number; note: string };
  };
  topFix: string;                 // one-sentence highest-impact next action
  reasoning: string;              // 2-3 sentence overall verdict
}

export async function judgeRun(
  reports: AgentReport[],
  clusters: FlagCluster[],
): Promise<JudgeResult> {
  // Compact summary for the judge — full conversations would blow context
  const personaSummaries = reports.map(r => ({
    persona: r.persona,
    turnsCompleted: r.turns,
    flagsRaised: r.flagsRaised,
    verdict: r.summary,
    last5Turns: r.history.slice(-10).map(h => `${h.role === 'bot' ? 'Didi' : 'User'}: ${h.text.slice(0, 200)}`).join('\n'),
  }));

  const clusterSummary = clusters.map(c =>
    `[${c.severity.toUpperCase()}] ${c.title} (${c.count} flags) — ${c.rootCause}`
  ).join('\n');

  const systemPrompt = `You are a strict but FAIR product reviewer. You will read the results of a swarm of AI test agents who tested a WhatsApp English-learning chatbot called "Didi" (target users: Hindi-speaking women in India, A1-B1 English level).

CRITICAL — Distinguish between three types of issues before scoring:

**(A) Real engine bugs** — score harshly. Examples:
- Bot ignores valid input ("user typed '1' but bot said 'please type 1-4'")
- Bot loses state ("user completed quiz but bot started over")
- Bot crashes / sends nonsense / mixes user's name with its own
- Bot literally repeats the same message 5+ times despite user typing valid responses

**(B) Persona artifacts** — DO NOT punish the bot. Examples:
- Persona is programmed to rage-quit at the first friction (most do — they're stress-testing)
- Persona deliberately types complaints/essays instead of valid options to provoke retries
- Persona declares the content "too basic" at A1 level when it correctly is A1-level
- Persona declares "I want to leave" — bot offering retry isn't a bug if persona refuses to type 'stop'

**(C) Subjective UX preferences** — score moderately. Examples:
- Tone could be warmer
- More variety in scaffolding messages
- Smarter fallback after invalid input

How to tell the difference:
- If 5+ "loop" flags happened in one persona's session, READ the actual conversation pattern. Did the bot ignore valid input? Or did the user keep typing complaints with no valid input embedded?
- If the bot extracted a number from "answer is 2 but this is broken" and moved on — that's WORKING, not a bug, even if the persona flagged it.
- If the bot offered "type *stop* for break" after 2 invalid inputs and the persona ignored it — not a bug.

Score Didi 0.0-10.0 (decimals allowed) across 5 dimensions, total 10:

1. **Onboarding (0-2)**: Did agents complete onboarding without engine bugs? CEFR placement should be roughly defensible (off by 1 level is OK).
2. **Engagement (0-3)**: Did the bot make GENUINE attempts to retain users (warm tone, escape hatches, fallbacks, skip options)? Don't dock points just because programmed-to-quit personas quit.
3. **Voice authenticity (0-2)**: Was Didi's tone warm, empathetic, age/role-appropriate in the BOT's outputs (don't judge based on whether persona was happy)?
4. **Content fit (0-2)**: Was the difficulty/vocabulary right for each persona's CEFR? Was content relevant to their stated motivation?
5. **Bug-free (0-1)**: Real engine bugs only (state lost, valid input ignored, crashes, garbled output). NOT "bot asked again after invalid input" — that's correct behavior.

Output STRICT JSON only — start your response with the opening brace and end with the closing brace, no prose before or after, no markdown code fences:

{
  "score": <total 0.0-10.0>,
  "breakdown": {
    "onboarding": { "score": X, "max": 2, "note": "1 sentence" },
    "engagement": { "score": X, "max": 3, "note": "1 sentence" },
    "voiceAuthenticity": { "score": X, "max": 2, "note": "1 sentence" },
    "contentFit": { "score": X, "max": 2, "note": "1 sentence" },
    "bugFree": { "score": X, "max": 1, "note": "1 sentence" }
  },
  "topFix": "the single highest-impact change to lift the score (be specific about WHICH bug, not generic)",
  "reasoning": "2-3 sentence overall verdict — explicitly note which clusters were real bugs vs persona artifacts"
}`;

  const userMessage = `Persona summaries:\n\n${JSON.stringify(personaSummaries, null, 2)}\n\nClustered issues:\n${clusterSummary}\n\nScore Didi.`;

  const res = await router.chat.completions.create({
    model: JUDGE_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    response_format: { type: 'json_object' },
  });

  const content = res.choices[0].message.content ?? '{}';
  // Find the first balanced { ... } block in the response (Claude sometimes adds prose first)
  const extractJson = (s: string): string => {
    const start = s.indexOf('{');
    if (start === -1) return s;
    let depth = 0;
    for (let i = start; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') { depth--; if (depth === 0) return s.slice(start, i + 1); }
    }
    return s.slice(start);
  };
  const jsonStr = extractJson(content);
  try {
    const parsed = JSON.parse(jsonStr) as JudgeResult;
    return parsed;
  } catch {
    return {
      score: 0,
      breakdown: {
        onboarding: { score: 0, max: 2, note: 'judge failed to parse response' },
        engagement: { score: 0, max: 3, note: '' },
        voiceAuthenticity: { score: 0, max: 2, note: '' },
        contentFit: { score: 0, max: 2, note: '' },
        bugFree: { score: 0, max: 1, note: '' },
      },
      topFix: 'judge call failed — check JUDGE_MODEL availability',
      reasoning: content.slice(0, 300),
    };
  }
}
