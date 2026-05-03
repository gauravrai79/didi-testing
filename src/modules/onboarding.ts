import { IUser, User } from '../models/User';
import { IUserState, UserState } from '../models/UserState';
import { sendText } from '../services/whatsapp';
import { parseOption } from '../utils/parseOption';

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
    await User.updateOne({ _id: user._id }, { motivation: text });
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
    const parsed = parseOption(text);
    const newDataBase = { ...(state.data as object), selfLevel: text };

    // Self-rated beginners and confident users skip the quiz — saves their time and ours.
    // Only "Thodi bahut aati hai" (option 2) needs the quiz to differentiate A1 vs A2.
    if (parsed === '1') {
      await User.updateOne({ _id: user._id }, { cefrLevel: 'A1' });
      await saveState(state, { awaiting: 'lesson_time', data: newDataBase });
      await sendText(
        user.phoneNumber,
        `Theek hai, hum bilkul shuruat se chalenge. 💕 Aap *A1* level se start karenge.\n\nAb ek baat aur — aap subah kitne baje ka lesson lena chahti hain?\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`
      );
      return;
    }
    if (parsed === '3') {
      await User.updateOne({ _id: user._id }, { cefrLevel: 'B1' });
      await saveState(state, { awaiting: 'lesson_time', data: newDataBase });
      await sendText(
        user.phoneNumber,
        `Bahut achha! 🎯 Aapko *B1* level par rakh rahi hoon — agar lessons easy lage to hum upgrade kar denge.\n\nAb ek baat aur — aap subah kitne baje ka lesson lena chahti hain?\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`
      );
      return;
    }

    // Option 2 or free-form → take the quiz to place precisely
    const ack = parsed === '2'
      ? `Theek hai, samajh gayi. 😊`
      : `Koi baat nahi! Quiz se hum khud pata laga lenge. 😊`;
    await saveState(state, { awaiting: 'quiz', step: 0, data: newDataBase });
    await sendText(
      user.phoneNumber,
      `${ack} Ab main 8 simple questions puchungi — yeh sirf aapka level samajhne ke liye hai, score nahi hoga. Relaxed rehen!\n\n${QUIZ[0].text}`
    );
    return;
  }

  if (state.awaiting === 'quiz') {
    const idx = state.step;
    const data = state.data as Record<string, unknown>;
    const parsed = parseOption(text);

    if (!parsed) {
      const invalidCount = ((data.quizInvalidCount as number) ?? 0) + 1;
      await saveState(state, { data: { ...data, quizInvalidCount: invalidCount } });

      if (invalidCount >= 3) {
        // Auto-skip with random plausible answer to avoid infinite loop
        const skippedAnswer = String(Math.floor(Math.random() * 4) + 1);
        await sendText(user.phoneNumber, `Koi baat nahi! Yeh question chhod dete hain. Aage badhte hain. 💕`);
        // fall through to record skipped answer
        const answers: string[] = Array.isArray(data.quizAnswers) ? [...(data.quizAnswers as string[])] : [];
        answers.push(skippedAnswer);
        const advanceData = { ...data, quizAnswers: answers, quizInvalidCount: 0 };
        if (idx < QUIZ.length - 1) {
          await saveState(state, { step: idx + 1, data: advanceData });
          await sendText(user.phoneNumber, QUIZ[idx + 1].text);
        } else {
          await finishQuiz(user, state, answers, advanceData);
        }
        return;
      }
      const hint = invalidCount === 1
        ? `Sirf 1, 2, 3 ya 4 type karein 😊\n\n${QUIZ[idx].text}`
        : `Koi pareshani hai? Sirf option ka number type karein — 1, 2, 3 ya 4. Agar samajh nahi aaya, type *stop* karein break ke liye. 💕\n\n${QUIZ[idx].text}`;
      await sendText(user.phoneNumber, hint);
      return;
    }

    const answers: string[] = Array.isArray(data.quizAnswers) ? [...(data.quizAnswers as string[])] : [];
    answers.push(parsed);
    const newData = { ...data, quizAnswers: answers, quizInvalidCount: 0 };

    if (idx < QUIZ.length - 1) {
      // More questions remaining
      await saveState(state, { step: idx + 1, data: newData });
      await sendText(user.phoneNumber, QUIZ[idx + 1].text);
    } else {
      await finishQuiz(user, state, answers, newData);
    }
    return;
  }

  if (state.awaiting === 'lesson_time') {
    const data = state.data as Record<string, unknown>;
    const parsedTime = parseOption(text);
    const hour = parsedTime ? LESSON_HOUR_MAP[parsedTime] : undefined;
    if (!hour) {
      const invalidCount = ((data.lessonTimeInvalidCount as number) ?? 0) + 1;
      await saveState(state, { data: { ...data, lessonTimeInvalidCount: invalidCount } });

      if (invalidCount >= 3) {
        // Auto-default to 8am after enough failed attempts
        await User.updateOne({ _id: user._id }, { lessonHour: 8, onboardedAt: new Date() });
        await saveState(state, { module: 'idle', awaiting: '', step: 0, data: {} });
        await sendText(
          user.phoneNumber,
          `Koi baat nahi! Default time set kar diya — kal subah 8 baje aapka pehla lesson aayega. Agar time badalna ho to baad mein bata dena. 💕\n\nMilenge! 💪`
        );
        return;
      }
      const hint = invalidCount === 1
        ? `Sirf 1, 2, 3 ya 4 type karein 😊\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`
        : `Sirf number choose karein:\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje\n\n(Agar break chahiye, type *stop*)`;
      await sendText(user.phoneNumber, hint);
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

async function finishQuiz(
  user: IUser,
  state: IUserState,
  answers: string[],
  data: Record<string, unknown>,
): Promise<void> {
  const correctCount = answers.filter((ans, i) => ans === QUIZ[i].correct).length;
  const cefrLevel = assignCefr(correctCount);

  await User.updateOne({ _id: user._id }, { cefrLevel });
  await saveState(state, { awaiting: 'lesson_time', data });
  await sendText(
    user.phoneNumber,
    `Shukriya! 🙏 Aap *${cefrLevel}* level par hain — ek achhi shuruat!\n\nAb ek baat aur — aap subah kitne baje ka lesson lena chahti hain?\n\n1) 7 baje\n2) 8 baje\n3) 9 baje\n4) 10 baje`
  );
}
