import { IUser } from '../models/User';
import { sendText } from '../services/whatsapp';

export async function sendNextLessonPrompt(user: IUser): Promise<void> {
  await sendText(
    user.phoneNumber,
    `➡️ Type *continue* for the next lesson, or *stop* to pause.`
  );
}
