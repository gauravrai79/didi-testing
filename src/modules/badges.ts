import { IUser, User } from '../models/User';
import { Badge } from '../models/Badge';
import { Vocabulary } from '../models/Vocabulary';
import { sendText } from '../services/whatsapp';

interface BadgeDef {
  key: string;
  message: string;
}

const BADGE_DEFS: BadgeDef[] = [
  { key: 'first_lesson',   message: '🏅 *Badge earned: Pehla Kadam!*\nAapne apna pehla lesson complete kiya! Bahut achha!' },
  { key: 'first_roleplay', message: '🏅 *Badge earned: Baat-cheet Expert!*\nAapne pehla roleplay complete kiya! Kamaal ki baat!' },
  { key: 'streak_3',       message: '🔥 *Badge earned: 3-Day Streak!*\nTeen din lagataar — aap serious hain! 💪' },
  { key: 'streak_7',       message: '🔥 *Badge earned: Hafta Champion!*\nPura hafta! Aap meri favourite student hain! 🌟' },
  { key: 'words_10',       message: '📚 *Badge earned: Shabdkosh Shuruat!*\nDas naye words seekhe! Aapka vocabulary badh raha hai!' },
  { key: 'words_50',       message: '📚 *Badge earned: Shabdkosh Star!*\nPachaas words! Aap ek living dictionary hain! 🎉' },
  { key: 'xp_100',         message: '⭐ *Badge earned: 100 XP Club!*\nSo XP! Aap bahut mehnat kar rahi hain!' },
  { key: 'xp_500',         message: '⭐ *Badge earned: 500 XP Legend!*\nPaanch sau XP! Aap legendary hain! 🚀' },
];

async function award(user: IUser, key: string): Promise<string | null> {
  const def = BADGE_DEFS.find(b => b.key === key);
  if (!def) return null;

  try {
    await Badge.create({ userId: user._id, badgeKey: key });
    return def.message;
  } catch {
    return null; // duplicate key — already earned
  }
}

export async function updateStreak(user: IUser): Promise<void> {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (user.lastActiveAt) {
    const last = new Date(user.lastActiveAt);
    const lastDay = new Date(last.getFullYear(), last.getMonth(), last.getDate());
    const diffDays = Math.round((today.getTime() - lastDay.getTime()) / 86400000);

    if (diffDays === 0) {
      // Already active today — no streak change, just update timestamp
      await User.updateOne({ _id: user._id }, { lastActiveAt: now });
      return;
    } else if (diffDays === 1) {
      await User.updateOne({ _id: user._id }, { $inc: { streakDays: 1 }, lastActiveAt: now });
      user.streakDays += 1;
    } else {
      await User.updateOne({ _id: user._id }, { streakDays: 1, lastActiveAt: now });
      user.streakDays = 1;
    }
  } else {
    await User.updateOne({ _id: user._id }, { streakDays: 1, lastActiveAt: now });
    user.streakDays = 1;
  }
}

export async function checkAndAwardBadges(user: IUser, event: 'lesson' | 'roleplay' | 'srs'): Promise<void> {
  const earned: string[] = [];

  if (event === 'lesson') {
    const msg = await award(user, 'first_lesson');
    if (msg) earned.push(msg);
  }
  if (event === 'roleplay') {
    const msg = await award(user, 'first_roleplay');
    if (msg) earned.push(msg);
  }

  // Streak badges
  if (user.streakDays >= 3) {
    const msg = await award(user, 'streak_3');
    if (msg) earned.push(msg);
  }
  if (user.streakDays >= 7) {
    const msg = await award(user, 'streak_7');
    if (msg) earned.push(msg);
  }

  // Vocabulary count badges
  const wordCount = await Vocabulary.countDocuments({ userId: user._id });
  if (wordCount >= 10) {
    const msg = await award(user, 'words_10');
    if (msg) earned.push(msg);
  }
  if (wordCount >= 50) {
    const msg = await award(user, 'words_50');
    if (msg) earned.push(msg);
  }

  // XP badges — reload from DB to get fresh total
  const fresh = await User.findById(user._id).select('xpTotal').lean();
  const xp = fresh?.xpTotal ?? 0;
  if (xp >= 100) {
    const msg = await award(user, 'xp_100');
    if (msg) earned.push(msg);
  }
  if (xp >= 500) {
    const msg = await award(user, 'xp_500');
    if (msg) earned.push(msg);
  }

  for (const msg of earned) {
    await sendText(user.phoneNumber, msg);
  }
}
