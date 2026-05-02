import fs from 'fs';
import path from 'path';
import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { AweSubmission } from '../models/AweSubmission';
import { Vocabulary } from '../models/Vocabulary';
import { sendText } from '../services/whatsapp';
import { callLLM, MODELS } from '../services/llm';
import { sendNextLessonPrompt } from '../utils/prompts';
import { updateStreak, checkAndAwardBadges } from './badges';

interface AwePrompt {
  type: string;
  text: string;
}

const AWE_PROMPTS: Record<string, AwePrompt[]> = {
  A1: [
    { type: 'narrative',   text: 'Aaj subah aapne kya kiya? 3-4 sentences mein English mein likhein.' },
    { type: 'functional',  text: 'Apne ghar ki 5 cheezein English mein likhein jo aapko market se chahiye hain.' },
  ],
  A2: [
    { type: 'functional',  text: 'Doctor ko ek short message likhein ki aap appointment lena chahti hain.' },
    { type: 'formal',      text: "Apne bachhe ki teacher ko ek note likhein ki woh kal absent rahega. Reason bhi batayein." },
  ],
  B1: [
    { type: 'formal',      text: 'Apne manager ko ek email likhein ki aap kal sick leave le rahi hain.' },
    { type: 'reflective',  text: 'Aap English kyun seekh rahi hain? Apne goals aur progress ke baare mein 4-5 sentences likhein.' },
  ],
};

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

async function evaluateAwe(
  submission: string,
  promptText: string,
  user: IUser
): Promise<{ task: number; grammar: number; vocabulary: number; coherence: number; total: number; strength: string; improvement: string }> {
  const { system, userMsg } = (() => {
    const p = loadPrompt('awe-evaluate', {
      cefr_level: user.cefrLevel,
      name: user.name,
      l1_language: user.l1Language,
      prompt_text: promptText,
      submission,
    });
    return { system: p.system, userMsg: p.user };
  })();

  const xml = await callLLM({
    promptName: 'awe-evaluate',
    model: MODELS.haiku,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
    userId: user._id as import('mongoose').Types.ObjectId,
  });
  const task       = Math.min(5, Math.max(0, parseInt(xml.match(/<task>(\d+)<\/task>/)?.[1] ?? '2')));
  const grammar    = Math.min(5, Math.max(0, parseInt(xml.match(/<grammar>(\d+)<\/grammar>/)?.[1] ?? '2')));
  const vocabulary = Math.min(5, Math.max(0, parseInt(xml.match(/<vocabulary>(\d+)<\/vocabulary>/)?.[1] ?? '2')));
  const coherence  = Math.min(5, Math.max(0, parseInt(xml.match(/<coherence>(\d+)<\/coherence>/)?.[1] ?? '2')));
  const total = task + grammar + vocabulary + coherence;
  const strength    = xml.match(/<strength>([\s\S]*?)<\/strength>/)?.[1]?.trim() ?? 'Aapne likha, that is great!';
  const improvement = xml.match(/<improvement>([\s\S]*?)<\/improvement>/)?.[1]?.trim() ?? '';
  return { task, grammar, vocabulary, coherence, total, strength, improvement };
}

function xpForAwe(total: number): number {
  if (total >= 16) return 20;
  if (total >= 12) return 15;
  if (total >= 8)  return 10;
  return 5;
}

// ── Regular AWE writing task ─────────────────────────────────────────────────

export async function startWriting(user: IUser, state: IUserState): Promise<void> {
  const prompts = AWE_PROMPTS[user.cefrLevel] ?? AWE_PROMPTS['A1'];
  const prompt = prompts[Math.floor(Math.random() * prompts.length)];

  state.module = 'writing';
  state.scenario = 'awe';
  state.awaiting = 'response';
  state.step = 0;
  state.data = { promptType: prompt.type, promptText: prompt.text };
  state.markModified('data');
  await state.save();

  await sendText(
    user.phoneNumber,
    `✍️ *Writing Practice!*\n\n${prompt.text}\n\nApna jawab type karein — koi bhi length theek hai! 😊`
  );
}

// ── Story Boss (Saturday) ────────────────────────────────────────────────────

export async function startStoryBoss(user: IUser, state: IUserState): Promise<void> {
  // Fetch up to 5 recent graduated or high-interval words for the story
  const words = await Vocabulary.find({ userId: user._id })
    .sort({ srsCorrectCount: -1 })
    .limit(5)
    .lean();

  const vocabList = words.length > 0
    ? words.map(w => `${w.word} (${w.l1Meaning})`).join(', ')
    : 'appointment, medicine, teacher, bank, shopping';

  const { system, user: userMsg } = loadPrompt('tprs-story', {
    cefr_level: user.cefrLevel,
    name: user.name,
    l1_language: user.l1Language,
    vocab_words: vocabList,
  });

  const xml = await callLLM({
    promptName: 'tprs-story',
    model: MODELS.haiku,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
    userId: user._id as import('mongoose').Types.ObjectId,
  });
  const storyText = xml.match(/<text>([\s\S]*?)<\/text>/)?.[1]?.trim() ?? '';
  const qMatches = [...xml.matchAll(/<question>([\s\S]*?)<\/question>/g)];
  const questions = qMatches.flatMap(qm => {
    const qXml = qm[1];
    const text = qXml.match(/<text>([\s\S]*?)<\/text>/)?.[1]?.trim();
    const options = [...qXml.matchAll(/<option id="\d+">(.*?)<\/option>/g)].map(m => m[1]);
    const correct = parseInt(qXml.match(/<correct>(\d+)<\/correct>/)?.[1] ?? '0');
    if (!text || options.length !== 4 || !correct) return [];
    return [{ text, options, correct }];
  });

  if (!storyText || questions.length < 3) {
    await sendText(user.phoneNumber, `Aaj ki Story Boss thodi der mein aayegi! 📖`);
    return;
  }

  state.module = 'writing';
  state.scenario = 'story_boss';
  state.awaiting = 'story_q1';
  state.step = 0;
  state.data = { storyText, questions, xpEarned: 0 };
  state.markModified('data');
  await state.save();

  const q = questions[0];
  const optText = q.options.map((o, i) => `${i + 1}) ${o}`).join('\n');

  await sendText(user.phoneNumber, `📖 *Story Boss — Saturday Special!*\n\nPehle yeh kahani padhein:\n\n${storyText}`);
  await sendText(user.phoneNumber, `Ab kuch questions:\n\nQ1: ${q.text}\n\n${optText}`);
}

// ── Shared handler ───────────────────────────────────────────────────────────

export async function handleWriting(user: IUser, state: IUserState, message: string): Promise<void> {
  const text = message.trim();

  if (state.scenario === 'awe') {
    await handleAweResponse(user, state, text);
  } else if (state.scenario === 'story_boss') {
    await handleStoryBoss(user, state, text);
  }
}

async function handleAweResponse(user: IUser, state: IUserState, text: string): Promise<void> {
  const data = state.data as Record<string, unknown>;
  const promptText = data.promptText as string;
  const promptType = data.promptType as string;

  const scores = await evaluateAwe(text, promptText, user);
  const xp = xpForAwe(scores.total);

  await AweSubmission.create({
    userId: user._id,
    promptType,
    promptText,
    submissionText: text,
    scores: { task: scores.task, grammar: scores.grammar, vocabulary: scores.vocabulary, coherence: scores.coherence },
    total: scores.total,
    feedback: { strength: scores.strength, improvement: scores.improvement },
    xpEarned: xp,
  });

  await User.updateOne({ _id: user._id }, { $inc: { xpTotal: xp } });

  state.module = 'idle';
  state.awaiting = '';
  state.step = 0;
  state.data = {};
  state.markModified('data');
  await state.save();

  let msg = `✍️ *Writing Score: ${scores.total}/20*\n\n`;
  msg += `Task: ${scores.task}/5 · Grammar: ${scores.grammar}/5 · Vocab: ${scores.vocabulary}/5 · Flow: ${scores.coherence}/5\n\n`;
  msg += `✅ *Strength:* ${scores.strength}\n`;
  if (scores.improvement) msg += `💪 *Tip:* ${scores.improvement}\n`;
  msg += `\n⭐ *+${xp} XP* earned!`;

  await sendText(user.phoneNumber, msg);
  await checkAndAwardBadges(user, 'lesson');
  await sendNextLessonPrompt(user);
}

async function handleStoryBoss(user: IUser, state: IUserState, text: string): Promise<void> {
  const data = state.data as Record<string, unknown>;
  const questions = data.questions as Array<{ text: string; options: string[]; correct: number }>;
  let xpEarned = (data.xpEarned as number) || 0;

  if (state.awaiting === 'story_q1' || state.awaiting === 'story_q2' || state.awaiting === 'story_q3') {
    const qIndex = state.awaiting === 'story_q1' ? 0 : state.awaiting === 'story_q2' ? 1 : 2;

    if (!['1', '2', '3', '4'].includes(text)) {
      await sendText(user.phoneNumber, `Sirf 1, 2, 3 ya 4 type karein 😊`);
      return;
    }

    const q = questions[qIndex];
    const isCorrect = parseInt(text) === q.correct;
    const feedback = isCorrect
      ? `✅ Sahi!`
      : `Sahi jawab: *${q.correct}) ${q.options[q.correct - 1]}*`;

    xpEarned += isCorrect ? 5 : 2;

    if (qIndex < 2) {
      const nextAwaiting = qIndex === 0 ? 'story_q2' : 'story_q3';
      const nextQ = questions[qIndex + 1];
      const optText = nextQ.options.map((o, i) => `${i + 1}) ${o}`).join('\n');

      state.awaiting = nextAwaiting;
      state.data = { ...data, xpEarned };
      state.markModified('data');
      await state.save();

      await sendText(user.phoneNumber, `${feedback}\n\nQ${qIndex + 2}: ${nextQ.text}\n\n${optText}`);
    } else {
      // All 3 questions done — ask for retell
      state.awaiting = 'retell';
      state.data = { ...data, xpEarned };
      state.markModified('data');
      await state.save();

      await sendText(user.phoneNumber, `${feedback}\n\n📝 *Ab aap apni bhasha mein yeh kahani retell karein!*\nJitna yaad ho, apne words mein likhein. 😊`);
    }
    return;
  }

  if (state.awaiting === 'retell') {
    const storyText = data.storyText as string;
    const retellPrompt = `Retell this story in your own words:\n\n${storyText}`;
    const scores = await evaluateAwe(text, retellPrompt, user);
    const xpForRetell = xpForAwe(scores.total);
    const totalXp = xpEarned + xpForRetell;

    await AweSubmission.create({
      userId: user._id,
      promptType: 'story_boss',
      promptText: retellPrompt,
      submissionText: text,
      scores: { task: scores.task, grammar: scores.grammar, vocabulary: scores.vocabulary, coherence: scores.coherence },
      total: scores.total,
      feedback: { strength: scores.strength, improvement: scores.improvement },
      xpEarned: totalXp,
    });

    await User.updateOne({ _id: user._id }, { $inc: { xpTotal: totalXp } });
    await updateStreak(user);

    state.module = 'idle';
    state.awaiting = '';
    state.step = 0;
    state.data = {};
    state.markModified('data');
    await state.save();

    let msg = `🎉 *Story Boss Complete!*\n\n`;
    msg += `✍️ *Retell Score: ${scores.total}/20*\n`;
    msg += `Task: ${scores.task}/5 · Grammar: ${scores.grammar}/5 · Vocab: ${scores.vocabulary}/5 · Flow: ${scores.coherence}/5\n\n`;
    msg += `✅ ${scores.strength}\n`;
    if (scores.improvement) msg += `💪 ${scores.improvement}\n`;
    msg += `\n⭐ *+${totalXp} XP* earned! Kamaal ki baat! 🌟`;

    await sendText(user.phoneNumber, msg);
    await checkAndAwardBadges(user, 'lesson');
    await sendNextLessonPrompt(user);
  }
}
