/**
 * Wipes all per-user data from MongoDB. Keeps ScoredVideo (curated videos).
 * Requires typing "RESET" to confirm.
 *
 * Usage: npx tsx scripts/reset-db.ts
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import readline from 'readline';
import { User } from '../src/models/User';
import { UserState } from '../src/models/UserState';
import { Session } from '../src/models/Session';
import { RoleplaySession } from '../src/models/RoleplaySession';
import { Vocabulary } from '../src/models/Vocabulary';
import { AweSubmission } from '../src/models/AweSubmission';
import { Certificate } from '../src/models/Certificate';
import { Badge } from '../src/models/Badge';
import { LlmLog } from '../src/models/LlmLog';
import { ScoredVideo } from '../src/models/ScoredVideo';

const TO_WIPE = [
  { name: 'users', model: User },
  { name: 'userstates', model: UserState },
  { name: 'sessions', model: Session },
  { name: 'roleplaysessions', model: RoleplaySession },
  { name: 'vocabulary', model: Vocabulary },
  { name: 'awesubmissions', model: AweSubmission },
  { name: 'certificates', model: Certificate },
  { name: 'badges', model: Badge },
  { name: 'llmlogs', model: LlmLog },
];

function ask(q: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(res => rl.question(q, ans => { rl.close(); res(ans); }));
}

async function run(): Promise<void> {
  await mongoose.connect(process.env.MONGODB_URI!);

  console.log(`\nDatabase: ${mongoose.connection.name}\n${'─'.repeat(50)}`);
  console.log('About to delete from these collections:');

  let total = 0;
  for (const { name, model } of TO_WIPE) {
    const count = await model.countDocuments();
    total += count;
    console.log(`  ${name.padEnd(20)} ${count} docs`);
  }

  const kept = await ScoredVideo.countDocuments();
  console.log(`\nKEEPING: scoredvideos (${kept} docs)`);
  console.log(`${'─'.repeat(50)}`);
  console.log(`Total docs to delete: ${total}`);

  if (total === 0) {
    console.log('\nNothing to delete. Exiting.');
    await mongoose.disconnect();
    return;
  }

  const ans = await ask(`\nType RESET to confirm deletion: `);
  if (ans.trim() !== 'RESET') {
    console.log('Cancelled.');
    await mongoose.disconnect();
    return;
  }

  console.log('\nDeleting...');
  for (const { name, model } of TO_WIPE) {
    const res = await model.deleteMany({});
    console.log(`  ${name.padEnd(20)} ${res.deletedCount} deleted`);
  }

  console.log('\nDone. ScoredVideo collection untouched.');
  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });
