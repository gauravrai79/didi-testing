import { IUser, User } from '../models/User';
import { IUserState } from '../models/UserState';
import { sendText } from '../services/whatsapp';
import { handleOnboardingLLM } from '../modules/onboarding-llm';
import { handleLesson, deliverLesson } from '../modules/lesson';
import { handleRoleplay } from '../modules/roleplay';
import { handleSRS } from '../modules/srs';
import { handleWriting } from '../modules/writing';

const CONTINUE_WORDS = ['continue', 'next', 'agla', 'aage', 'start', 'shuru'];
const STOP_WORDS = ['stop', 'pause', 'ruko', 'ruk'];
// Soft exits — user signaled they're leaving but not formally pausing
const GOODBYE_PATTERNS = ['bye', 'goodbye', 'good bye', 'alvida', 'fir milenge', 'phir milenge',
  'see you', 'see ya', 'tata', 'good night', 'shubh ratri', 'thanks bye', 'baad mein', 'later'];

export async function dispatch(user: IUser, state: IUserState, message: string): Promise<void> {
  const lower = message.trim().toLowerCase();

  // --- Universal stop (works in ANY module, including onboarding) ---
  if (STOP_WORDS.includes(lower)) {
    await User.updateOne({ _id: user._id }, { paused: true });
    const wasOnboarding = state.module === 'onboarding';
    state.module = wasOnboarding ? 'onboarding' : 'idle';
    state.awaiting = '';
    state.step = 0;
    state.turns.splice(0, state.turns.length);
    state.markModified('turns');
    state.data = {};
    state.markModified('data');
    await state.save();
    const msg = wasOnboarding
      ? `Theek hai, koi baat nahi. 💕 Jab time mile, message karein — hum waapas wahi se shuru karenge.`
      : `⏸️ Paused. Type *continue* anytime to resume.`;
    await sendText(user.phoneNumber, msg);
    return;
  }

  // --- Continue (only from idle) ---
  if (state.module === 'idle' && CONTINUE_WORDS.includes(lower)) {
    await User.updateOne({ _id: user._id }, { paused: false });
    user.paused = false;
    await deliverLesson(user, state);
    return;
  }

  switch (state.module) {
    case 'onboarding':
      await handleOnboardingLLM(user, state, message);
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
      // User typed something while idle.
      if (user.paused) {
        await sendText(user.phoneNumber, `Aap paused hain. Type *continue* anytime to resume your lessons. 💕`);
        break;
      }
      // Detect goodbyes — don't shove a lesson at someone signing off.
      if (GOODBYE_PATTERNS.some(p => lower.includes(p))) {
        await sendText(user.phoneNumber, `Theek hai, baad mein milte hain ${user.name}! 💕 Type *continue* whenever you're ready for the next lesson.`);
        break;
      }
      // Otherwise they want to engage — deliver next lesson.
      await deliverLesson(user, state);
  }
}
