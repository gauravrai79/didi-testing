import fs from 'fs';
import path from 'path';
import { IUser, User } from '../models/User';
import { IUserState, ITurn } from '../models/UserState';
import { sendText } from '../services/whatsapp';
import { callLLM, MODELS } from '../services/llm';
import { captureVocab } from '../utils/vocab';
import { sendNextLessonPrompt } from '../utils/prompts';
import { updateStreak, checkAndAwardBadges } from './badges';
import { startWriting } from './writing';

interface Scenario {
  id: string;
  label: string;
  didiRole: string;
  meeraGoal: string;
  context: string;
}

const SCENARIOS: Record<string, Scenario> = {
  doctor_visit: {
    id: 'doctor_visit',
    label: 'Doctor Visit',
    didiRole: 'a friendly doctor at a small neighbourhood clinic',
    meeraGoal: 'describe your symptoms (headache and fever for 2 days) and get medical advice',
    context: 'Meera has had a headache and fever for 2 days. She visits a doctor at a clinic.',
  },
  parent_teacher: {
    id: 'parent_teacher',
    label: 'Parent-Teacher Meeting',
    didiRole: "a primary school class teacher during a parent-teacher meeting",
    meeraGoal: "ask about your child's progress and understand what help they need at home",
    context: "Meera is a parent at a school meeting to discuss her child's academic performance.",
  },
  bank_visit: {
    id: 'bank_visit',
    label: 'Bank Visit',
    didiRole: 'a helpful bank customer service employee',
    meeraGoal: 'open a savings account and ask about the required documents',
    context: 'Meera wants to open a savings account at a bank for the first time.',
  },
  job_interview: {
    id: 'job_interview',
    label: 'Job Interview',
    didiRole: 'a friendly HR manager interviewing for a data entry position',
    meeraGoal: 'introduce yourself and answer basic interview questions in English',
    context: 'Meera is attending her first job interview for a data entry position.',
  },
  daily_shopping: {
    id: 'daily_shopping',
    label: 'Daily Shopping',
    didiRole: 'a shopkeeper at a busy general store',
    meeraGoal: 'ask for items, inquire about prices, and complete a purchase in English',
    context: 'Meera is buying groceries and household items at a general store.',
  },
};

const SCENARIO_IDS = Object.keys(SCENARIOS);
const MAX_TURNS = 8;

function loadPrompt(name: string, vars: Record<string, string>): { system: string; user: string } {
  const xml = fs.readFileSync(path.join(__dirname, '../../prompts', `${name}.xml`), 'utf8');
  let filled = xml;
  for (const [k, v] of Object.entries(vars)) {
    filled = filled.split(`{{${k}}}`).join(v);
  }
  const system = filled.match(/<system>([\s\S]*?)<\/system>/)?.[1]?.trim() ?? '';
  const user = filled.match(/<user>([\s\S]*?)<\/user>/)?.[1]?.trim() ?? '';
  return { system, user };
}

function formatHistory(turns: ITurn[]): string {
  if (turns.length === 0) return '(conversation just started)';
  const recent = turns.slice(-12);
  const lines: string[] = [];
  for (const t of recent) {
    lines.push(`${t.role === 'user' ? 'Meera' : 'Didi'}: ${t.text}`);
  }
  return lines.join('\n');
}

export async function startRoleplay(user: IUser, state: IUserState): Promise<void> {
  const scenarioId = SCENARIO_IDS[Math.floor(Math.random() * SCENARIO_IDS.length)];
  const scenario = SCENARIOS[scenarioId];

  const { system, user: userMsg } = loadPrompt('roleplay-init', {
    cefr_level: user.cefrLevel,
    name: user.name,
    l1_language: user.l1Language,
    mode: state.mode,
    didi_role: scenario.didiRole,
    meera_goal: scenario.meeraGoal,
    scenario_context: scenario.context,
  });

  const xml = await callLLM({
    promptName: 'roleplay-init',
    model: MODELS.sonnet,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
    userId: user._id as import('mongoose').Types.ObjectId,
  });
  const initMessage =
    xml.match(/<message>([\s\S]*?)<\/message>/)?.[1]?.trim() ??
    'Haan, aiye! Kaisi madad kar sakti hoon?';

  await sendText(
    user.phoneNumber,
    `🎭 *Ek choti si practice!*\n\n` +
    `Scenario: *${scenario.label}*\n` +
    `Aapka goal: ${scenario.meeraGoal}\n\n` +
    `"Hindi" type karein agar Hindi mein baat karni ho.\n` +
    `"Repeat" type karein agar dobara sunna ho.\n\n` +
    `Chaliye shuru karte hain! 👇`
  );
  await sendText(user.phoneNumber, initMessage);

  // Clear turns from previous phases, start fresh
  state.turns.splice(0, state.turns.length);
  state.turns.push({ role: 'didi', text: initMessage, timestamp: new Date() });
  state.markModified('turns');
  state.module = 'roleplay';
  state.awaiting = 'turn';
  state.step = 0;
  state.data = { scenario: scenarioId, xpEarned: 0 };
  state.markModified('data');
  await state.save();
}

export async function handleRoleplay(user: IUser, state: IUserState, message: string): Promise<void> {
  const text = message.trim();
  const lower = text.toLowerCase();

  // --- Special commands ---
  if (['hindi', 'हिंदी', 'hinglish'].includes(lower)) {
    state.mode = 'hindi';
    await state.save();
    const last = [...state.turns].reverse().find(t => t.role === 'didi');
    await sendText(user.phoneNumber, 'Theek hai! Ab Hinglish mein baat karenge. 😊');
    if (last) await sendText(user.phoneNumber, last.text);
    return;
  }
  if (['english', 'only english', 'sirf english'].includes(lower)) {
    state.mode = 'english';
    await state.save();
    const last = [...state.turns].reverse().find(t => t.role === 'didi');
    await sendText(user.phoneNumber, 'OK! English only from now. 😊');
    if (last) await sendText(user.phoneNumber, last.text);
    return;
  }
  if (['bilingual', 'dono', 'दोनों'].includes(lower)) {
    state.mode = 'bilingual';
    await state.save();
    const last = [...state.turns].reverse().find(t => t.role === 'didi');
    await sendText(user.phoneNumber, 'Achha! Ab main dono Hindi aur English mein bolugi. 😊');
    if (last) await sendText(user.phoneNumber, last.text);
    return;
  }
  if (['repeat', 'फिर बोलो', 'again', 'dobara'].includes(lower)) {
    const last = [...state.turns].reverse().find(t => t.role === 'didi');
    if (last) await sendText(user.phoneNumber, last.text);
    return;
  }

  // --- Normal turn ---
  const data = state.data as Record<string, unknown>;
  const scenarioId = (data.scenario as string) ?? 'doctor_visit';
  const scenario = SCENARIOS[scenarioId] ?? SCENARIOS['doctor_visit'];
  const history = formatHistory(state.turns);

  const { system, user: userMsg } = loadPrompt('roleplay-turn', {
    cefr_level: user.cefrLevel,
    name: user.name,
    l1_language: user.l1Language,
    mode: state.mode,
    didi_role: scenario.didiRole,
    meera_goal: scenario.meeraGoal,
    scenario_context: scenario.context,
    conversation_history: history,
    user_message: text,
  });

  const xml = await callLLM({
    promptName: 'roleplay-turn',
    model: MODELS.sonnet,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
    userId: user._id as import('mongoose').Types.ObjectId,
  });
  const response = xml.match(/<response>([\s\S]*?)<\/response>/)?.[1]?.trim() ?? 'Haan, batayein?';
  const correction = xml.match(/<correction>([\s\S]*?)<\/correction>/)?.[1]?.trim() ?? '';
  const xp = Math.min(12, Math.max(3, parseInt(xml.match(/<xp>(\d+)<\/xp>/)?.[1] ?? '5')));
  const vocabEnglish = xml.match(/<vocab_word>[\s\S]*?<english>(.*?)<\/english>/)?.[1]?.trim() ?? '';
  const vocabHindi = xml.match(/<vocab_word>[\s\S]*?<hindi>(.*?)<\/hindi>/)?.[1]?.trim() ?? '';

  const newXp = ((data.xpEarned as number) || 0) + xp;
  const newStep = state.step + 1;

  // Record turns
  state.turns.push({ role: 'user', text, timestamp: new Date() });
  state.turns.push({ role: 'didi', text: response, timestamp: new Date() });
  state.markModified('turns');
  state.step = newStep;
  state.data = { ...data, xpEarned: newXp };
  state.markModified('data');
  await state.save();

  await sendText(user.phoneNumber, response);
  if (correction) {
    await sendText(user.phoneNumber, `💡 *Correction:* ${correction}`);
  }

  if (vocabEnglish && vocabHindi) {
    captureVocab(
      user._id as import('mongoose').Types.ObjectId,
      [{ word: vocabEnglish, l1Meaning: vocabHindi }],
      user.cefrLevel
    ).catch(err => console.error('vocab capture failed:', err));
  }

  if (newStep >= MAX_TURNS) {
    await doDebrief(user, state, scenario, newXp);
  }
}

async function doDebrief(user: IUser, state: IUserState, scenario: Scenario, totalXp: number): Promise<void> {
  const history = formatHistory(state.turns);

  const { system, user: userMsg } = loadPrompt('debrief', {
    cefr_level: user.cefrLevel,
    name: user.name,
    l1_language: user.l1Language,
    scenario_label: scenario.label,
    conversation_history: history,
    xp_from_turns: String(totalXp),
  });

  const xml = await callLLM({
    promptName: 'debrief',
    model: MODELS.sonnet,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
    userId: user._id as import('mongoose').Types.ObjectId,
  });
  const strength = xml.match(/<strength>([\s\S]*?)<\/strength>/)?.[1]?.trim() ?? `Aapne bahut achha try kiya!`;
  const improvement = xml.match(/<improvement>([\s\S]*?)<\/improvement>/)?.[1]?.trim() ?? '';
  const newPhrase = xml.match(/<new_phrase>([\s\S]*?)<\/new_phrase>/)?.[1]?.trim() ?? '';

  await User.updateOne({ _id: user._id }, { $inc: { xpTotal: totalXp } });
  await updateStreak(user);

  state.module = 'idle';
  state.awaiting = '';
  state.step = 0;
  state.turns.splice(0, state.turns.length);
  state.markModified('turns');
  state.data = {};
  state.markModified('data');
  await state.save();

  let msg = `🎉 *Roleplay complete, ${user.name}!*\n\n`;
  msg += `✅ *Aapne achha kiya:* ${strength}\n\n`;
  if (improvement) msg += `💪 *Agli baar:* ${improvement}\n\n`;
  if (newPhrase) msg += `📝 *Naya phrase:* ${newPhrase}\n\n`;
  msg += `⭐ *+${totalXp} XP* earned! Bahut achha!`;

  await sendText(user.phoneNumber, msg);
  await checkAndAwardBadges(user, 'roleplay');

  // Mon/Wed/Fri: follow debrief with a writing task
  const day = new Date().getDay(); // 0=Sun,1=Mon,2=Tue,3=Wed,4=Thu,5=Fri,6=Sat
  if ([1, 3, 5].includes(day)) {
    await startWriting(user, state);
  } else {
    await sendNextLessonPrompt(user);
  }
}
