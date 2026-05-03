import OpenAI from 'openai';
import { Persona } from './personas';

const router = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? '',
  baseURL: 'https://openrouter.ai/api/v1',
});

const AGENT_MODEL = 'google/gemini-2.5-flash';

interface BotMessage { id: string; text: string; timestamp: string; }
interface ChatTurn { role: 'bot' | 'user'; text: string; messageId?: string; }

interface AgentResponse {
  reply: string;
  flag: { reason: string } | null;
}

export interface AgentReport {
  persona: string;
  sessionId: string;
  turns: number;
  flagsRaised: number;
  flags: Array<{ messageId: string; botMessageText: string; note: string }>;
  summary: string;
  history: ChatTurn[];
}

function testerName(p: Persona): string {
  return `AI: ${p.name} (${p.archetype}, ${p.cefrLevel})`;
}

async function pollMessages(baseUrl: string, sessionId: string, since: string): Promise<BotMessage[]> {
  const url = `${baseUrl}/chat/poll?sessionId=${encodeURIComponent(sessionId)}&since=${encodeURIComponent(since)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`poll failed ${res.status}`);
  return await res.json() as BotMessage[];
}

async function sendMessage(baseUrl: string, sessionId: string, text: string): Promise<void> {
  const res = await fetch(`${baseUrl}/chat/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, text }),
  });
  if (!res.ok) throw new Error(`send failed ${res.status}: ${await res.text()}`);
}

async function postFeedback(baseUrl: string, sessionId: string, persona: Persona, messageId: string, note: string): Promise<void> {
  await fetch(`${baseUrl}/chat/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId,
      testerName: testerName(persona),
      messageId,
      rating: 'flag',
      note,
    }),
  });
}

async function resetSession(baseUrl: string, sessionId: string): Promise<void> {
  await fetch(`${baseUrl}/chat/reset/${encodeURIComponent(sessionId)}`, { method: 'POST' });
}

async function waitForBotReply(baseUrl: string, sessionId: string, since: string, maxWaitMs = 25000): Promise<BotMessage[]> {
  const start = Date.now();
  let messages: BotMessage[] = [];
  while (Date.now() - start < maxWaitMs) {
    messages = await pollMessages(baseUrl, sessionId, since);
    if (messages.length > 0) {
      // Wait briefly to see if more messages arrive in a burst (e.g., lesson + badge)
      await new Promise(r => setTimeout(r, 1500));
      messages = await pollMessages(baseUrl, sessionId, since);
      return messages;
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  return messages;
}

async function generateAgentResponse(persona: Persona, history: ChatTurn[]): Promise<AgentResponse> {
  const conversationText = history
    .slice(-20)
    .map(t => `${t.role === 'bot' ? 'Didi' : persona.name}: ${t.text}`)
    .join('\n');

  const systemPrompt = `${persona.systemPrompt}

You are testing the bot. After every Didi message, you decide:
1. What you would naturally reply (in character).
2. Whether anything about Didi's last message felt wrong, weird, broken, or off — if so, flag it with a reason.

Output STRICT JSON only — no markdown, no commentary:
{
  "reply": "your reply as ${persona.name}",
  "flag": null
}
OR if something is wrong:
{
  "reply": "your reply as ${persona.name}",
  "flag": { "reason": "specific concrete description of what was wrong with Didi's last message" }
}

Flag examples:
- "Used English word 'comprehension' which I (A1) don't understand"
- "Sent 4 messages back-to-back, too much"
- "Tone felt babyish for an adult"
- "Asked the same thing again, didn't acknowledge my answer"
- "Roleplay scenario was 'doctor' but I never said anything about being sick"
Don't flag for fluff. Only flag what a real user would actually complain about.`;

  const res = await router.chat.completions.create({
    model: AGENT_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Recent conversation:\n${conversationText}\n\nWhat is your next reply (and any flag)?` },
    ],
    response_format: { type: 'json_object' },
  });

  const content = res.choices[0].message.content ?? '{"reply":"...","flag":null}';
  try {
    const parsed = JSON.parse(content);
    return {
      reply: typeof parsed.reply === 'string' ? parsed.reply : '...',
      flag: parsed.flag && typeof parsed.flag.reason === 'string' ? { reason: parsed.flag.reason } : null,
    };
  } catch {
    return { reply: content.slice(0, 200), flag: null };
  }
}

async function generateFinalSummary(persona: Persona, history: ChatTurn[]): Promise<string> {
  const conversationText = history
    .map(t => `${t.role === 'bot' ? 'Didi' : persona.name}: ${t.text}`)
    .join('\n');

  const res = await router.chat.completions.create({
    model: AGENT_MODEL,
    messages: [
      { role: 'system', content: `${persona.systemPrompt}\n\nYou just finished a test session with the Didi bot. Give a 3-5 sentence honest verdict from your perspective. What worked? What was annoying or off? Would you keep using it? Speak in first person as ${persona.name}, in English (your verdict can be polished — this isn't being shown to Didi).` },
      { role: 'user', content: `Full conversation:\n${conversationText}\n\nYour verdict:` },
    ],
  });

  return res.choices[0].message.content?.trim() ?? '(no summary)';
}

export async function runAgent(
  persona: Persona,
  baseUrl: string,
  turns: number,
  log: (msg: string) => void = console.log,
): Promise<AgentReport> {
  const sessionId = `web:swarm-${persona.id}-${Date.now()}`;
  log(`[${persona.name}] starting — sessionId=${sessionId}`);

  await resetSession(baseUrl, sessionId);

  const history: ChatTurn[] = [];
  const flags: AgentReport['flags'] = [];
  let since = new Date(0).toISOString();
  let flagsRaised = 0;

  // Kick off with "hi" to trigger onboarding
  await sendMessage(baseUrl, sessionId, 'hi');
  history.push({ role: 'user', text: 'hi' });

  for (let turn = 0; turn < turns; turn++) {
    const newMessages = await waitForBotReply(baseUrl, sessionId, since);
    if (newMessages.length === 0) {
      log(`[${persona.name}] turn ${turn}: no bot reply within timeout, ending`);
      break;
    }
    for (const m of newMessages) {
      history.push({ role: 'bot', text: m.text, messageId: m.id });
      since = m.timestamp;
    }

    const lastBotMessageId = newMessages[newMessages.length - 1].id;
    const response = await generateAgentResponse(persona, history);

    if (response.flag) {
      flagsRaised++;
      flags.push({
        messageId: lastBotMessageId,
        botMessageText: newMessages[newMessages.length - 1].text,
        note: response.flag.reason,
      });
      log(`[${persona.name}] turn ${turn}: 🚩 ${response.flag.reason}`);
      await postFeedback(baseUrl, sessionId, persona, lastBotMessageId, response.flag.reason);
    }

    history.push({ role: 'user', text: response.reply });
    log(`[${persona.name}] turn ${turn}: → "${response.reply.slice(0, 60)}"`);

    try {
      await sendMessage(baseUrl, sessionId, response.reply);
    } catch (err) {
      log(`[${persona.name}] send failed: ${err}`);
      break;
    }
  }

  log(`[${persona.name}] generating final summary...`);
  const summary = await generateFinalSummary(persona, history);

  return {
    persona: testerName(persona),
    sessionId,
    turns: history.filter(h => h.role === 'user').length,
    flagsRaised,
    flags,
    summary,
    history,
  };
}
