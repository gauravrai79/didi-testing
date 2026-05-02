import fs from 'fs';
import path from 'path';
import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { startRoleplay } from './roleplay';
import { captureVocab } from '../utils/vocab';
import { updateStreak, checkAndAwardBadges } from './badges';
import { IScoredVideo, ScoredVideo } from '../models/ScoredVideo';
import { sendText } from '../services/whatsapp';
import { searchVideos, getVideoTitle, getTranscript } from '../services/youtube';
import { llm, MODELS } from '../services/llm';
import { sendNextLessonPrompt } from '../utils/prompts';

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

async function scoreTranscript(
  transcript: string,
  cefrLevel: string,
  l1Language: string
): Promise<{ score: number; words: Array<{ english: string; hindi: string }> }> {
  const { system, user } = loadPrompt('content-score', { cefr_level: cefrLevel, l1_language: l1Language, transcript });
  const res = await llm.chat.completions.create({
    model: MODELS.flash,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  const xml = res.choices[0].message.content ?? '';
  const score = parseInt(xml.match(/<score>(\d+)<\/score>/)?.[1] ?? '0');
  const words = [...xml.matchAll(/<word><english>(.*?)<\/english><hindi>(.*?)<\/hindi><\/word>/g)]
    .map(m => ({ english: m[1], hindi: m[2] }));
  return { score, words };
}

async function generateQuestions(
  transcript: string,
  cefrLevel: string,
  name: string
): Promise<Array<{ text: string; options: string[]; correct: number }>> {
  const { system, user } = loadPrompt('comprehension', { cefr_level: cefrLevel, name, transcript });
  const res = await llm.chat.completions.create({
    model: MODELS.flash,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  const xml = res.choices[0].message.content ?? '';
  return [...xml.matchAll(/<question>([\s\S]*?)<\/question>/g)].flatMap(qm => {
    const qXml = qm[1];
    const text = qXml.match(/<text>([\s\S]*?)<\/text>/)?.[1]?.trim();
    const options = [...qXml.matchAll(/<option id="\d+">(.*?)<\/option>/g)].map(m => m[1]);
    const correct = parseInt(qXml.match(/<correct>(\d+)<\/correct>/)?.[1] ?? '0');
    if (!text || options.length !== 4 || !correct) return [];
    return [{ text, options, correct }];
  });
}

async function findOrFetchVideo(
  cefrLevel: string,
  l1Language: string,
  threshold: number,
  seenVideoIds: string[],
): Promise<IScoredVideo | null> {
  // Prefer an unseen video above threshold, picked at random
  const unseen = await ScoredVideo.find({
    cefrLevel,
    comprehensibilityScore: { $gte: threshold },
    videoId: { $nin: seenVideoIds },
  });
  if (unseen.length > 0) {
    return unseen[Math.floor(Math.random() * unseen.length)];
  }

  // No unseen above threshold — try discovering new ones from the curated list
  const videoIds = searchVideos(cefrLevel);
  let best: IScoredVideo | null = null;

  for (const videoId of videoIds) {
    if (await ScoredVideo.exists({ videoId })) continue;
    const [title, transcript] = await Promise.all([getVideoTitle(videoId), getTranscript(videoId)]);
    if (!transcript || transcript.length < 100) continue;

    const { score, words } = await scoreTranscript(transcript, cefrLevel, l1Language);
    const doc = await ScoredVideo.create({
      videoId,
      title,
      transcript,
      cefrLevel,
      comprehensibilityScore: score,
      vocabularyWords: words.map(w => ({ word: w.english, l1Meaning: w.hindi })),
    });

    if (!best || doc.comprehensibilityScore > best.comprehensibilityScore) best = doc;
    if (score >= threshold) break;
  }
  if (best) return best;

  // Last resort — every cached video has been seen. Pick the highest-scored one again.
  return ScoredVideo.findOne({ cefrLevel, comprehensibilityScore: { $gte: threshold } })
    .sort({ comprehensibilityScore: -1 });
}

async function saveState(
  state: IUserState,
  updates: Partial<Pick<IUserState, 'awaiting' | 'step' | 'module' | 'data'>>
): Promise<void> {
  Object.assign(state, updates);
  if ('data' in updates) state.markModified('data');
  await state.save();
}

export async function deliverLesson(user: IUser, state: IUserState): Promise<void> {
  const threshold = user.lessonScoreThreshold ?? 70;
  const video = await findOrFetchVideo(user.cefrLevel, user.l1Language, threshold, user.seenVideoIds ?? []);

  if (!video) {
    await sendText(user.phoneNumber, `Aaj ke liye koi suitable video nahi mili. Kal phir koshish karenge! 🙏`);
    await sendNextLessonPrompt(user);
    return;
  }

  await User.updateOne({ _id: user._id }, { $addToSet: { seenVideoIds: video.videoId } });

  const vocabText = video.vocabularyWords
    .map((w, i) => `${i + 1}. *${w.word}* — ${w.l1Meaning}`)
    .join('\n');

  await sendText(
    user.phoneNumber,
    `Namaste ${user.name}! 🌞 Aaj ka lesson tayaar hai!\n\n` +
    `🎬 *Video:* https://youtu.be/${video.videoId}\n\n` +
    `📚 *Aaj ke naye words:*\n${vocabText}\n\n` +
    `Video dekh lein, phir *Done* type karein! ✅`
  );

  await saveState(state, { module: 'lesson', awaiting: 'done', step: 0, data: { videoId: video.videoId } });

  await updateStreak(user);
  await checkAndAwardBadges(user, 'lesson');

  // Fire-and-forget vocab capture so it doesn't block lesson delivery
  captureVocab(
    user._id as import('mongoose').Types.ObjectId,
    video.vocabularyWords.map(w => ({ word: w.word, l1Meaning: w.l1Meaning })),
    user.cefrLevel
  ).catch(err => console.error('vocab capture failed:', err));
}

export async function handleLesson(user: IUser, state: IUserState, message: string): Promise<void> {
  const text = message.trim().toLowerCase();

  if (state.awaiting === 'done') {
    const isDone = ['done', 'हो गया', 'ho gaya', 'dekh liya', 'complete', 'finish', '✅'].some(t =>
      text.includes(t)
    );
    if (!isDone) {
      await sendText(user.phoneNumber, `Video dekh lein aur phir *Done* type karein! 😊`);
      return;
    }

    const videoId = (state.data as Record<string, unknown>).videoId as string;
    const video = await ScoredVideo.findOne({ videoId });

    if (!video) {
      await saveState(state, { module: 'idle', awaiting: '', step: 0, data: {} });
      await sendText(user.phoneNumber, `Bahut achha! 🎉 Kal phir milenge!`);
      await sendNextLessonPrompt(user);
      return;
    }

    const questions = await generateQuestions(video.transcript, user.cefrLevel, user.name);

    if (questions.length < 2) {
      await saveState(state, { module: 'idle', awaiting: '', step: 0, data: {} });
      await sendText(user.phoneNumber, `Bahut achha! Lesson complete! 🎉 Kal phir milenge!`);
      await sendNextLessonPrompt(user);
      return;
    }

    const q = questions[0];
    const optText = q.options.map((o, i) => `${i + 1}) ${o}`).join('\n');
    await saveState(state, { awaiting: 'q1', data: { videoId, questions } });
    await sendText(user.phoneNumber, `Bahut achha! 🎯 Ab 2 quick questions:\n\nQ1: ${q.text}\n\n${optText}`);
    return;
  }

  if (state.awaiting === 'q1') {
    if (!['1', '2', '3', '4'].includes(text)) {
      await sendText(user.phoneNumber, `Sirf 1, 2, 3 ya 4 type karein 😊`);
      return;
    }

    const data = state.data as Record<string, unknown>;
    const questions = data.questions as Array<{ text: string; options: string[]; correct: number }>;
    const q1 = questions[0];
    const isCorrect = parseInt(text) === q1.correct;
    const feedback = isCorrect
      ? `Bilkul sahi! ✅`
      : `Sahi jawab *${q1.correct}) ${q1.options[q1.correct - 1]}* tha. Koi baat nahi! 😊`;

    const q2 = questions[1];
    const optText = q2.options.map((o, i) => `${i + 1}) ${o}`).join('\n');
    await saveState(state, { awaiting: 'q2', data: { ...data, q1Correct: isCorrect } });
    await sendText(user.phoneNumber, `${feedback}\n\nQ2: ${q2.text}\n\n${optText}`);
    return;
  }

  if (state.awaiting === 'q2') {
    if (!['1', '2', '3', '4'].includes(text)) {
      await sendText(user.phoneNumber, `Sirf 1, 2, 3 ya 4 type karein 😊`);
      return;
    }

    const data = state.data as Record<string, unknown>;
    const questions = data.questions as Array<{ text: string; options: string[]; correct: number }>;
    const q2 = questions[1];
    const isCorrect = parseInt(text) === q2.correct;
    const feedback = isCorrect
      ? `Sahi! ✅ Aap bahut achha kar rahi hain!`
      : `Sahi jawab *${q2.correct}) ${q2.options[q2.correct - 1]}* tha. Agli baar! 😊`;

    await sendText(user.phoneNumber, `${feedback}\n\n🎉 Questions complete! Bahut achha kiya!`);
    await startRoleplay(user, state);
  }
}
