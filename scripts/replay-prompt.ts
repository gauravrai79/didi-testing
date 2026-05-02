/**
 * Prompt replay harness — replays saved LLM inputs through the current prompt files.
 * Useful for iterating on prompts without needing a live WhatsApp conversation.
 *
 * Usage:
 *   npx tsx scripts/replay-prompt.ts --prompt roleplay-turn
 *   npx tsx scripts/replay-prompt.ts --prompt awe-evaluate --limit 5
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { LlmLog } from '../src/models/LlmLog';
import { llm } from '../src/services/llm';

const args = process.argv.slice(2);
const promptName = args[args.indexOf('--prompt') + 1];
const limit = args.includes('--limit') ? parseInt(args[args.indexOf('--limit') + 1]) : 3;

if (!promptName) {
  console.error('Usage: npx tsx scripts/replay-prompt.ts --prompt <promptName> [--limit N]');
  process.exit(1);
}

async function run(): Promise<void> {
  await mongoose.connect(process.env.MONGODB_URI!);
  console.log(`\nReplaying last ${limit} logs for prompt: "${promptName}"\n${'─'.repeat(60)}`);

  const logs = await LlmLog.find({ promptName })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  if (logs.length === 0) {
    console.log('No logs found for this prompt.');
    await mongoose.disconnect();
    return;
  }

  for (let i = 0; i < logs.length; i++) {
    const log = logs[i];
    console.log(`\n[${i + 1}/${logs.length}] Log ID: ${log._id}  Created: ${log.createdAt.toISOString()}`);
    console.log(`Model: ${log.llmModel}  Latency: ${log.latencyMs}ms`);

    const messages = JSON.parse(log.input) as Array<{ role: string; content: string }>;

    // Show the user message (last message in array)
    const userMsg = messages[messages.length - 1]?.content ?? '';
    console.log(`\nUser input (last message):\n${userMsg.slice(0, 300)}${userMsg.length > 300 ? '...' : ''}`);

    console.log(`\n── ORIGINAL OUTPUT ──\n${log.output.slice(0, 500)}${log.output.length > 500 ? '...' : ''}`);

    // Replay with current prompt (same messages, same model)
    try {
      const res = await llm.chat.completions.create({
        model: log.llmModel,
        messages: messages as Parameters<typeof llm.chat.completions.create>[0]['messages'],
      });
      const newOutput = res.choices[0].message.content ?? '';
      console.log(`\n── NEW OUTPUT ──\n${newOutput.slice(0, 500)}${newOutput.length > 500 ? '...' : ''}`);
    } catch (err) {
      console.error('Replay failed:', err);
    }

    console.log(`\n${'─'.repeat(60)}`);
  }

  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });
