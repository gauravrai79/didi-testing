import { IUser, User } from '../models/User';
import { IUserState, UserState } from '../models/UserState';
import { sendText } from '../services/whatsapp';

const QUIZ: Array<{ text: string; correct: string }> = [
  {
    text: '❓ Q1/8: "Dog" ka Hindi mein matlab kya hai?\n\n1) कुत्ता\n2) बिल्ली\n3) गाय\n4) मछली',
    correct: '1',
  },
  {
    text: '❓ Q2/8: Sahi sentence chunein:\n\n1) I am happy\n2) I is happy\n3) I are happy\n4) I be happy',
    correct: '1',
  },
  {
    text: '❓ Q3/8: "Good morning" ka matlab?\n\n1) शुभ प्रभात\n2) शुभ रात्रि\n3) नमस्ते\n4) धन्यवाद',
    correct: '1',
  },
  {
    text: '❓ Q4/8: Khali jagah bharein: She ___ to school every day.\n\n1) go\n2) goes\n3) going\n4) gone',
    correct: '2',
  },
  {
    text: '❓ Q5/8: "I went to the market" — yeh sentence kab ki baat kar raha hai?\n\n1) Abhi\n2) Baad mein\n3) Pehle\n4) Har roz',
    correct: '3',
  },
  {
    text: '❓ Q6/8: Sahi sentence kaun sa hai?\n\n1) He don\'t like tea\n2) He doesn\'t like tea\n3) He not like tea\n4) He isn\'t like tea',
    correct: '2',
  },
  {
    text: '❓ Q7/8: "Although it was raining, she went for a walk." — iska matlab?\n\n1) Baarish mein bhi woh bahar gayi\n2) Baarish ki wajah se woh ruki\n3) Woh baarish mein bheeg gayi\n4) Woh ghar par rahi',
    correct: '1',
  },
  {
    text: '❓ Q8/8: Sahi sentence chunein:\n\n1) I have saw this movie\n2) I have seen this movie\n3) I seen this movie\n4) I had see this movie',
    correct: '2',
  },
];

const LESSON_HOUR_MAP: Record<string, number> = {
  '1': 7,
  '2': 8,
  '3': 9,
  '4': 10,
};

function assignCefr(correctCount: number): 'A1' | 'A2' | 'B1' {
  if (correctCount <= 2) return 'A1';
  if (correctCount <= 5) return 'A2';
  return 'B1';
}

async function saveState(
  state: IUserState,
  updates: Partial<Pick<IUserState, 'awaiting' | 'step' | 'module' | 'data'>>
): Promise<void> {
  Object.assign(state, updates);
  if ('data' in updates) state.markModified('data');
  await state.save();
}

export async function handleOnboarding(
  user: IUser,
  state: IUserState,
  message: string
): Promise<void> {
  const text = message.trim();

  // First message — send greeting and ask for name
  if (!state.awaiting) {
    await saveState(state, { awaiting: 'name' });
    await sendText(
      user.phoneNumber,
      `Namaste! 🙏 Main aapki Didi hoon — aapki English seekhne mein madad karungi.\n\nPehle, mujhe apna naam batayein? 😊`
    );
    return;
  }

  if (state.awaiting === 'name') {
    const name = text || 'Dost';
    await User.updateOne({ _id: user._id }, { name });
    user.name = name;
    await saveState(state, { awaiting: 'motivation' });
    await sendText(
      user.phoneNumber,
      `Bahut achha ${name}! 😊\n\nAap English kyun seekhna chahti hain?\n\n1) Job ke liye\n2) Bachon ke liye\n3) Confidence ke liye\n4) Kuch aur`
    );
    return;
  }

  if (state.awaiting === 'motivation') {
    const data = { ...(state.data as Record<string, unknown>), motivation: text };
    await saveState(state, { awaiting: 'self_level', data });

    const lower = text.toLowerCase();
    const isUncertain = ['pata nahi', 'pata nai', "don't know", 'dont know', 'idk', 'kuch nahi', 'kya pata', 'nahi pata']
      .some(p => lower.includes(p));
    const ack = isUncertain
      ? `Koi baat nahi ${user.name}! 💕 English aapki har jagah help karegi — ghar mein, kaam mein, bachhon ke saath. Hum saath mein seekhenge.`
      : `Bahut achha! 💕 Yeh ek strong reason hai.`;

    await sendText(
      user.phoneNumber,
      `${ack}\n\nAb batayein, aapki English abhi kaisi hai?\n\n1) Bilkul nahi aati\n2) Thodi bahut aati hai\n3) Theek-thaak aati hai`
    );
    return;
  }

  if (state.awaiting === 'self_level') {
    const isOption = ['1', '2', '3'].includes(text);
    const ack = isOption
      ? `Theek hai, samajh gayi. 😊`
      : `Koi baat nahi! Quiz se hum khud pata laga lenge. 😊`;
    await saveState(state, { awaiting: 'quiz', step: 0, data: { ...(state.data as object), selfLevel: text } });
    await sendText(
      user.phoneNumber,
      `${ack} Ab main 8 simple questions puchungi — yeh sirf aapka level samajhne ke liye hai, score nahi hoga. Relaxed rehen!\n\n${QUIZ[0].text}`
    );
    return;
  }

  if (state.awaiting === 'quiz') {
    const idx = state.step;

    if (!['1', '2', '3', '4'].includes(text)) {
      await sendText(user.phoneNumber, `Sirf 1, 2, 3 ya 4 type karein 😊\n\n${QUIZ[idx].text}`);
      return;
    }

    const data = state.data as Record<string, unknown>;
    const answers: string[] = Array.isArray(data.quizAnswers) ? [...(data.quizAnswers as string[])] : [];
    answers.push(text);
    const newData = { ...data, quizAnswers: answers };

    if (idx < QUIZ.length - 1) {
      // More questions remaining
      await saveState(state, { step: idx + 1, data: newData });
      await sendText(user.phoneNumber, QUIZ[idx + 1].text);
    } else {
      // Quiz complete — evaluate
      const correctCount = answers.filter((ans, i) => ans === QUIZ[i].correct).length;
      const cefrLevel = assignCefr(correctCount);

      await User.updateOne({ _id: user._id }, { cefrLevel });
      await saveState(state, { awaiting: 'lesson_time', data: newData });
      await sendText(
        user.phoneNumber,
        `Shukriya! 🙏 Aap *${cefrLevel}* level par hain — ek achhi shuruat!\n\nAb ek baat aur — aap subah kitne baje ka lesson lena chahti hain?\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`
      );
    }
    return;
  }

  if (state.awaiting === 'lesson_time') {
    const hour = LESSON_HOUR_MAP[text];
    if (!hour) {
      await sendText(user.phoneNumber, `Sirf 1, 2, 3 ya 4 type karein 😊\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`);
      return;
    }

    await User.updateOne({ _id: user._id }, { lessonHour: hour, onboardedAt: new Date() });
    await saveState(state, { module: 'idle', awaiting: '', step: 0, data: {} });
    await sendText(
      user.phoneNumber,
      `Bahut achha ${user.name}! 🎉\n\nAap bilkul ready hain. Kal subah ${hour} baje aapka pehla lesson aayega.\n\nMilenge! 💪`
    );
  }
}
