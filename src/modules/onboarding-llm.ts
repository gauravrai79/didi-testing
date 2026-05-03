import fs from 'fs';
import path from 'path';
import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { sendText } from '../services/whatsapp';
import { callLLM, MODELS } from '../services/llm';

const MAX_ONBOARDING_TURNS = 18;  // safety cap — auto-complete with whatever we have

interface LLMOnboardingResponse {
  reply: string;
  updates: {
    name: string | null;
    motivation: string | null;
    cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | null;
    lessonHour: number | null;
  };
  complete: boolean;
}

function loadOnboardingPrompt(conversation: string, knownFacts: object): { system: string; user: string } {
  const xml = fs.readFileSync(path.join(__dirname, '../../prompts/onboarding-llm.xml'), 'utf8');
  const filled = xml
    .split('{{conversation}}').join(conversation)
    .split('{{known_facts}}').join(JSON.stringify(knownFacts, null, 2));
  const system = filled.match(/<system>([\s\S]*?)<\/system>/)?.[1]?.trim() ?? '';
  const user = filled.match(/<user>([\s\S]*?)<\/user>/)?.[1]?.trim() ?? '';
  return { system, user };
}

function parseLLMJson(raw: string): LLMOnboardingResponse | null {
  // Find first balanced { ... } block (LLMs sometimes add prose around JSON)
  const start = raw.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let end = -1;
  for (let i = start; i < raw.length; i++) {
    if (raw[i] === '{') depth++;
    else if (raw[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return {
      reply: typeof parsed.reply === 'string' ? parsed.reply : '',
      updates: {
        name: parsed.updates?.name ?? null,
        motivation: parsed.updates?.motivation ?? null,
        cefrLevel: ['A1', 'A2', 'B1', 'B2'].includes(parsed.updates?.cefrLevel) ? parsed.updates.cefrLevel : null,
        lessonHour: typeof parsed.updates?.lessonHour === 'number' ? parsed.updates.lessonHour : null,
      },
      complete: parsed.complete === true,
    };
  } catch {
    return null;
  }
}

export async function handleOnboardingLLM(user: IUser, state: IUserState, message: string): Promise<void> {
  const text = message.trim();

  // Initialize on first message
  if (state.turns.length === 0 && !text) return;

  // Append user's message to history
  state.turns.push({ role: 'user', text, timestamp: new Date() });

  // Build context for LLM
  const knownFacts = {
    name: user.name || null,
    motivation: user.motivation || null,
    cefrLevel: user.onboardedAt ? user.cefrLevel : null,
    lessonHour: user.onboardedAt ? user.lessonHour : null,
  };

  const conversation = state.turns
    .slice(-20)
    .map(t => `${t.role === 'user' ? (user.name || 'Student') : 'Didi'}: ${t.text}`)
    .join('\n');

  const { system, user: userPrompt } = loadOnboardingPrompt(conversation, knownFacts);

  let response: LLMOnboardingResponse | null = null;
  try {
    const raw = await callLLM({
      promptName: 'onboarding-llm',
      model: MODELS.sonnet,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userPrompt },
      ],
      userId: user._id as import('mongoose').Types.ObjectId,
    });
    response = parseLLMJson(raw);
  } catch (err) {
    console.error('onboarding LLM call failed:', err);
  }

  // Fallback if LLM call failed or returned garbage
  if (!response || !response.reply) {
    await sendText(user.phoneNumber, `Hmm, kuch problem ho gayi. Thodi der mein dobara try karein. 🙏`);
    state.turns.pop();  // don't keep the failed user message in history
    await state.save();
    return;
  }

  // Apply updates to User
  const userUpdates: Partial<IUser> = {};
  if (response.updates.name && !user.name) userUpdates.name = response.updates.name;
  if (response.updates.motivation && !user.motivation) userUpdates.motivation = response.updates.motivation;
  if (response.updates.cefrLevel) userUpdates.cefrLevel = response.updates.cefrLevel;
  if (response.updates.lessonHour && response.updates.lessonHour >= 5 && response.updates.lessonHour <= 22) {
    userUpdates.lessonHour = response.updates.lessonHour;
  }
  if (Object.keys(userUpdates).length > 0) {
    await User.updateOne({ _id: user._id }, userUpdates);
    Object.assign(user, userUpdates);
  }

  // Append Didi's reply to history
  state.turns.push({ role: 'didi', text: response.reply, timestamp: new Date() });

  // Determine completion: LLM said complete OR safety cap hit OR all 4 facts gathered
  const hasAllFacts = !!user.name && !!user.motivation && !!user.cefrLevel && !!user.lessonHour;
  const turnCount = state.turns.filter(t => t.role === 'user').length;
  const shouldComplete = response.complete || (hasAllFacts && turnCount >= 3) || turnCount >= MAX_ONBOARDING_TURNS;

  if (shouldComplete) {
    // Set defaults for any missing facts
    const finalUpdates: Partial<IUser> = { onboardedAt: new Date() };
    if (!user.cefrLevel || (user.cefrLevel === 'A1' && turnCount < 3)) finalUpdates.cefrLevel = user.cefrLevel || 'A1';
    if (!user.lessonHour || user.lessonHour === 8) finalUpdates.lessonHour = user.lessonHour || 8;
    await User.updateOne({ _id: user._id }, finalUpdates);

    state.module = 'idle';
    state.awaiting = '';
    state.step = 0;
    state.turns.splice(0, state.turns.length);
    state.data = {};
    state.markModified('data');
  }

  state.markModified('turns');
  await state.save();

  await sendText(user.phoneNumber, response.reply);
}
