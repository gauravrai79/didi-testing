import cron from 'node-cron';
import { User } from '../models/User';
import { UserState } from '../models/UserState';
import { deliverLesson } from '../modules/lesson';

export function startMorningNudge(): void {
  // Runs at the top of every hour, IST
  cron.schedule('0 * * * *', async () => {
    const hour = new Date().getHours();

    const users = await User.find({
      lessonHour: hour,
      onboardedAt: { $exists: true },
      paused: { $ne: true },
    });

    for (const user of users) {
      const state = await UserState.findOne({ userId: user._id });
      if (!state || state.module !== 'idle') continue;
      try {
        await deliverLesson(user, state);
      } catch (err) {
        console.error(`morning-nudge: failed for ${user.phoneNumber}:`, err);
      }
    }
  }, { timezone: 'Asia/Kolkata' });
}
