import cron from 'node-cron';
import { User } from '../models/User';
import { UserState } from '../models/UserState';
import { startStoryBoss } from '../modules/writing';

export function startSaturdayStory(): void {
  // Runs at 9am IST every Saturday
  cron.schedule('0 9 * * 6', async () => {
    const users = await User.find({ onboardedAt: { $exists: true } });

    for (const user of users) {
      const state = await UserState.findOne({ userId: user._id });
      if (!state || state.module !== 'idle') continue;

      try {
        await startStoryBoss(user, state);
      } catch (err) {
        console.error(`saturday-story: failed for ${user.phoneNumber}:`, err);
      }
    }
  }, { timezone: 'Asia/Kolkata' });
}
