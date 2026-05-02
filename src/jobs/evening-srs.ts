import cron from 'node-cron';
import { User } from '../models/User';
import { UserState } from '../models/UserState';
import { Vocabulary } from '../models/Vocabulary';
import { startSRS } from '../modules/srs';

export function startEveningSRS(): void {
  // Runs at 7pm IST every day
  cron.schedule('0 19 * * *', async () => {
    // Find onboarded users who have at least one due vocabulary word
    const usersWithDue = await Vocabulary.distinct('userId', {
      srsDueAt: { $lte: new Date() },
      graduated: false,
    });

    for (const userId of usersWithDue) {
      const user = await User.findById(userId);
      if (!user || !user.onboardedAt) continue;

      const state = await UserState.findOne({ userId });
      if (!state || state.module !== 'idle') continue;

      try {
        await startSRS(user, state);
      } catch (err) {
        console.error(`evening-srs: failed for ${user.phoneNumber}:`, err);
      }
    }
  }, { timezone: 'Asia/Kolkata' });
}
