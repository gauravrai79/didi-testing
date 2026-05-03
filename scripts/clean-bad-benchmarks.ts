import 'dotenv/config';
import mongoose from 'mongoose';
import { Benchmark } from '../src/models/Benchmark';

async function run(): Promise<void> {
  await mongoose.connect(process.env.MONGODB_URI!);
  const result = await Benchmark.deleteMany({ score: 0 });
  console.log(`Deleted ${result.deletedCount} failed benchmarks`);
  const remaining = await Benchmark.find().sort({ runAt: 1 }).lean();
  console.log(`Remaining: ${remaining.length}`);
  for (const r of remaining) console.log(`  ${r.runAt.toISOString()} score=${r.score} notes=${r.notes}`);
  await mongoose.disconnect();
}

run().catch(e => { console.error(e); process.exit(1); });
