import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { IVocabulary, Vocabulary } from '../models/Vocabulary';
import { sendText } from '../services/whatsapp';
import { sm2 } from '../utils/sm2';
import { updateStreak, checkAndAwardBadges } from './badges';

const CARDS_PER_SESSION = 5;
const XP_CORRECT = 5;
const XP_WRONG = 2;

interface CardRef {
  id: string;
  word: string;
  l1Meaning: string;
  exampleSentence: string;
  pronunciation: string;
}

function cardMessage(card: CardRef, index: number, total: number): string {
  let msg = `📚 *SRS Review* — ${index + 1}/${total}\n\n`;
  msg += `*${card.l1Meaning}*\n`;
  if (card.pronunciation) msg += `🗣️ ${card.pronunciation}\n`;
  msg += `\n👆 Iska English word kya hai?`;
  return msg;
}

export async function startSRS(user: IUser, state: IUserState): Promise<void> {
  const due = await Vocabulary.find({
    userId: user._id,
    srsDueAt: { $lte: new Date() },
    graduated: false,
  })
    .sort({ srsDueAt: 1 })
    .limit(CARDS_PER_SESSION)
    .lean();

  if (due.length === 0) {
    await sendText(user.phoneNumber, `📚 Aaj ke liye koi SRS review nahi hai. Kal phir aayenge! 😊`);
    return;
  }

  const cards: CardRef[] = due.map(v => ({
    id: (v._id as object).toString(),
    word: v.word,
    l1Meaning: v.l1Meaning,
    exampleSentence: v.exampleSentence,
    pronunciation: v.pronunciation,
  }));

  state.module = 'srs';
  state.awaiting = 'answer';
  state.step = 0;
  state.data = { cards, currentIndex: 0, xpEarned: 0 };
  state.markModified('data');
  await state.save();

  await sendText(user.phoneNumber, `🌙 *Evening Review!* Aaj ${cards.length} words review karte hain.\n\n"Skip" type karein agar koi word yaad na aaye.`);
  await sendText(user.phoneNumber, cardMessage(cards[0], 0, cards.length));
}

export async function handleSRS(user: IUser, state: IUserState, message: string): Promise<void> {
  const text = message.trim().toLowerCase();
  const data = state.data as Record<string, unknown>;
  const cards = data.cards as CardRef[];
  const currentIndex = data.currentIndex as number;
  const xpEarned = (data.xpEarned as number) || 0;

  const card = cards[currentIndex];
  const isSkip = ['skip', 'nahi pata', 'dont know', "don't know", 'pass'].includes(text);
  const isCorrect = !isSkip && text === card.word.toLowerCase();

  // Update SM-2 in DB
  const vocab = await Vocabulary.findById(card.id);
  if (vocab) {
    const quality = isCorrect ? 4 : 1;
    const { interval, easeFactor, nextDue } = sm2(quality, vocab.srsInterval, vocab.srsEaseFactor, vocab.srsCorrectCount);
    vocab.srsInterval = interval;
    vocab.srsEaseFactor = easeFactor;
    vocab.srsDueAt = nextDue;
    if (isCorrect) {
      vocab.srsCorrectCount += 1;
      if (vocab.srsCorrectCount >= 10) vocab.graduated = true;
    } else {
      vocab.srsCorrectCount = 0;
    }
    await vocab.save();
  }

  const xpThisTurn = isCorrect ? XP_CORRECT : XP_WRONG;
  const newXp = xpEarned + xpThisTurn;

  let feedback: string;
  if (isCorrect) {
    feedback = `✅ Sahi! *${card.word}*`;
    if (card.exampleSentence) feedback += `\n📖 "${card.exampleSentence}"`;
    feedback += `\n+${xpThisTurn} XP`;
  } else {
    feedback = `❌ Sahi jawab: *${card.word}*`;
    if (card.exampleSentence) feedback += `\n📖 "${card.exampleSentence}"`;
    feedback += `\nKoi baat nahi, agli baar yaad rahega! 💪`;
  }

  await sendText(user.phoneNumber, feedback);

  const nextIndex = currentIndex + 1;

  if (nextIndex >= cards.length) {
    // Session complete
    await User.updateOne({ _id: user._id }, { $inc: { xpTotal: newXp } });
    await updateStreak(user);

    state.module = 'idle';
    state.awaiting = '';
    state.step = 0;
    state.data = {};
    state.markModified('data');
    await state.save();

    await sendText(
      user.phoneNumber,
      `🎉 *Review complete!*\n\n${cards.length} words done!\n⭐ *+${newXp} XP* earned!\n\nKal phir milenge! 🌙`
    );
    await checkAndAwardBadges(user, 'srs');
  } else {
    state.data = { cards, currentIndex: nextIndex, xpEarned: newXp };
    state.markModified('data');
    await state.save();

    await sendText(user.phoneNumber, cardMessage(cards[nextIndex], nextIndex, cards.length));
  }
}
