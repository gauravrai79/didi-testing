import fs from 'fs';
import path from 'path';
import cron from 'node-cron';
import { User } from '../models/User';
import { Vocabulary } from '../models/Vocabulary';
import { AweSubmission } from '../models/AweSubmission';
import { sendText } from '../services/whatsapp';
import { llm, MODELS } from '../services/llm';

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

async function runAdaptive(user: typeof User.prototype): Promise<void> {
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Compute SRS correct rate this week
  const recentVocab = await Vocabulary.find({ userId: user._id }).lean();
  const srsRate = recentVocab.length > 0
    ? (recentVocab.filter(v => v.srsCorrectCount > 0).length / recentVocab.length).toFixed(2)
    : 'unknown';

  // Compute comprehension correct rate from recent AweSubmissions is not ideal;
  // use writing scores as a proxy for engagement quality
  const recentAwe = await AweSubmission.find({ userId: user._id, createdAt: { $gte: oneWeekAgo } }).lean();
  const comprRate = recentAwe.length > 0
    ? (recentAwe.reduce((sum, s) => sum + s.total, 0) / (recentAwe.length * 20)).toFixed(2)
    : 'unknown';

  const { system, user: userMsg } = loadPrompt('adaptive', {
    cefr_level: user.cefrLevel,
    name: user.name,
    current_threshold: String(user.lessonScoreThreshold ?? 70),
    streak_days: String(user.streakDays),
    total_xp: String(user.xpTotal),
    srs_correct_rate: srsRate,
    comprehension_correct_rate: comprRate,
  });

  const res = await llm.chat.completions.create({
    model: MODELS.haiku,
    messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
  });

  const xml = res.choices[0].message.content ?? '';
  const newThreshold = parseInt(xml.match(/<threshold>(\d+)<\/threshold>/)?.[1] ?? '70');
  const clamped = Math.min(90, Math.max(55, newThreshold));

  await User.updateOne({ _id: user._id }, { lessonScoreThreshold: clamped });
}

async function sendWeeklyCard(user: typeof User.prototype): Promise<void> {
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const newWords = await Vocabulary.countDocuments({ userId: user._id, createdAt: { $gte: oneWeekAgo } });
  const totalWords = await Vocabulary.countDocuments({ userId: user._id });
  const recentAwe = await AweSubmission.find({ userId: user._id, createdAt: { $gte: oneWeekAgo } }).lean();
  const bestWriting = recentAwe.length > 0 ? Math.max(...recentAwe.map(s => s.total)) : null;

  let card = `🌟 *Hafta Review — ${user.name}*\n`;
  card += `━━━━━━━━━━━━━━━━\n`;
  card += `🔥 Streak: *${user.streakDays} din*\n`;
  card += `⭐ Total XP: *${user.xpTotal}*\n`;
  card += `📚 New words this week: *${newWords}*\n`;
  card += `📖 Total vocabulary: *${totalWords} words*\n`;
  if (bestWriting !== null) card += `✍️ Best writing score: *${bestWriting}/20*\n`;
  card += `━━━━━━━━━━━━━━━━\n`;

  if (user.streakDays >= 7) {
    card += `🏆 Kamaal! Poore hafta consistent rahi hain!\n`;
  } else if (user.streakDays >= 3) {
    card += `💪 Bahut achha! Is hafta bhi aise hi karte rahein!\n`;
  } else {
    card += `😊 Kal se phir shuruat karein — aap kar sakti hain!\n`;
  }

  await sendText(user.phoneNumber, card);
}

export function startSundayCard(): void {
  // Runs at 8am IST every Sunday
  cron.schedule('0 8 * * 0', async () => {
    const users = await User.find({ onboardedAt: { $exists: true } });

    for (const user of users) {
      try {
        await runAdaptive(user);
        await sendWeeklyCard(user);
      } catch (err) {
        console.error(`sunday-card: failed for ${user.phoneNumber}:`, err);
      }
    }
  }, { timezone: 'Asia/Kolkata' });
}
