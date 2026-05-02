import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { sendText } from '../services/whatsapp';
import { handleOnboarding } from '../modules/onboarding';
import { handleLesson, deliverLesson } from '../modules/lesson';
import { handleRoleplay } from '../modules/roleplay';
import { handleSRS } from '../modules/srs';
import { handleWriting } from '../modules/writing';

const CONTINUE_WORDS = ['continue', 'next', 'agla', 'aage', 'start', 'shuru'];
const STOP_WORDS = ['stop', 'pause', 'ruko', 'ruk'];

export async function dispatch(user: IUser, state: IUserState, message: string): Promise<void> {
  const lower = message.trim().toLowerCase();

  // --- Control commands (work in any module after onboarding) ---
  if (state.module !== 'onboarding') {
    if (STOP_WORDS.includes(lower)) {
      await User.updateOne({ _id: user._id }, { paused: true });
      state.module = 'idle';
      state.awaiting = '';
      state.step = 0;
      state.turns.splice(0, state.turns.length);
      state.markModified('turns');
      state.data = {};
      state.markModified('data');
      await state.save();
      await sendText(user.phoneNumber, `⏸️ Paused. Type *continue* anytime to resume.`);
      return;
    }
    if (state.module === 'idle' && CONTINUE_WORDS.includes(lower)) {
      await User.updateOne({ _id: user._id }, { paused: false });
      user.paused = false;
      await deliverLesson(user, state);
      return;
    }
  }

  switch (state.module) {
    case 'onboarding':
      await handleOnboarding(user, state, message);
      break;

    case 'lesson':
    case 'comprehension':
      await handleLesson(user, state, message);
      break;

    case 'roleplay':
      await handleRoleplay(user, state, message);
      break;

    case 'srs':
      await handleSRS(user, state, message);
      break;

    case 'writing':
      await handleWriting(user, state, message);
      break;

    case 'idle':
    default:
      await sendText(
        user.phoneNumber,
        'Koi baat nahi! 😊 Aapka agla lesson jaldi aayega. Stay tuned!'
      );
  }
}
