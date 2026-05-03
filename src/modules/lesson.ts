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
import { parseOption } from '../utils/parseOption';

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

// Generate ONE open-ended question about the video. No MCQ, no pre-graded answers.
async function generateOpenQuestion(transcript: string, cefrLevel: string, name: string): Promise<string> {
  const sys = `You are Didi, a warm WhatsApp English tutor for Hindi-speaking women. Generate ONE simple open-ended question about the video transcript that a ${cefrLevel} learner can answer in 1-2 sentences (Hindi or English, either is fine). The question should check if she watched and understood the gist — NOT be a trick question. Output just the question text in warm Hinglish, no formatting, no preamble.`;
  const usr = `Video transcript:\n${transcript.slice(0, 3000)}\n\nGenerate one open-ended question for ${name} (CEFR ${cefrLevel}).`;
  const res = await llm.chat.completions.create({
    model: MODELS.flash,
    messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }],
  });
  return res.choices[0].message.content?.trim() ?? `Aapne video se kya seekha?`;
}

// Evaluate user's free-form answer against the video. Returns warm feedback in voice.
async function evaluateOpenAnswer(
  transcript: string, question: string, userAnswer: string, cefrLevel: string, name: string
): Promise<{ feedback: string; understood: boolean }> {
  const sys = `You are Didi, a warm WhatsApp English tutor. Evaluate ${name}'s answer to a comprehension question about a video. Be GENEROUS — even a partial answer in Hindi counts as understanding. Return JSON only:
{
  "understood": <true if she got the gist, false only if her answer is completely off-topic>,
  "feedback": "warm 1-2 sentence Hinglish reply that acknowledges what she said + briefly confirms or gently clarifies"
}`;
  const usr = `Video transcript: ${transcript.slice(0, 3000)}\n\nQuestion you asked: ${question}\n\n${name}'s answer: ${userAnswer}\n\nEvaluate.`;
  const res = await llm.chat.completions.create({
    model: MODELS.flash,
    messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }],
    response_format: { type: 'json_object' },
  });
  try {
    const parsed = JSON.parse(res.choices[0].message.content ?? '{}');
    return {
      understood: parsed.understood !== false,
      feedback: parsed.feedback || `Bahut achha try, ${name}! 💕`,
    };
  } catch {
    return { understood: true, feedback: `Bahut achha try, ${name}! 💕` };
  }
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
    // Generous matching: many ways a user might signal "I watched it"
    const doneKeywords = ['done', 'हो गया', 'ho gaya', 'dekh liya', 'dekha', 'complete', 'finish',
      'finished', '✅', 'ok', 'okay', 'achha', 'thik', 'theek', 'han', 'haan', 'yes', 'ji'];
    const isDone = doneKeywords.some(t => text.includes(t));
    if (!isDone) {
      const data = state.data as Record<string, unknown>;
      const invalidCount = ((data.doneInvalidCount as number) ?? 0) + 1;

      if (invalidCount >= 3) {
        // Auto-progress — assume they watched, move to questions
        await sendText(user.phoneNumber, `Theek hai, hum aage badhte hain! 💕`);
        await saveState(state, { data: { ...data, doneInvalidCount: 0 } });
        // fall through to question logic below by recursing with "done"
        return await handleLesson(user, state, 'done');
      }
      await saveState(state, { data: { ...data, doneInvalidCount: invalidCount } });
      const hint = invalidCount === 1
        ? `Video dekh lein aur phir *Done* type karein! 😊`
        : `Jab video dekh lein, sirf *Done* ya *OK* type karein 😊\n\n(Agar break chahiye, type *stop*)`;
      await sendText(user.phoneNumber, hint);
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

    // Open-ended question — LLM evaluates the answer (no MCQ, no graded-wrong bugs)
    const question = await generateOpenQuestion(video.transcript, user.cefrLevel, user.name);
    await saveState(state, { awaiting: 'open_q', data: { videoId, question } });
    await sendText(
      user.phoneNumber,
      `Bahut achha! 🎯 Ek chhota sa question:\n\n${question}\n\n*(Hindi ya English mein, jaise bhi aap chahein)*`
    );
    return;
  }

  if (state.awaiting === 'open_q') {
    const data = state.data as Record<string, unknown>;
    const videoId = data.videoId as string;
    const question = data.question as string;
    const video = await ScoredVideo.findOne({ videoId });
    if (!video) {
      await saveState(state, { module: 'idle', awaiting: '', step: 0, data: {} });
      await sendText(user.phoneNumber, `Lesson complete! 🎉`);
      await sendNextLessonPrompt(user);
      return;
    }

    const { feedback } = await evaluateOpenAnswer(video.transcript, question, message, user.cefrLevel, user.name);
    await sendText(user.phoneNumber, `${feedback}\n\n🎉 Bahut achha kiya!`);
    await startRoleplay(user, state);
  }
}
