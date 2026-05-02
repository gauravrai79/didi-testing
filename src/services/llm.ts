import OpenAI from 'openai';
import mongoose from 'mongoose';

export const llm = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY ?? '',
});

export const MODELS = {
  sonnet: 'gpt-4o-mini',
  haiku:  'gpt-4o-mini',
  flash:  'gpt-4o-mini',
} as const;

export type ModelKey = keyof typeof MODELS;

type Message = { role: string; content: string };

export async function callLLM(params: {
  promptName: string;
  model: string;
  messages: Message[];
  userId?: mongoose.Types.ObjectId;
}): Promise<string> {
  const { promptName, model, messages, userId } = params;
  const start = Date.now();

  const res = await llm.chat.completions.create({
    model,
    messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
  });

  const output = res.choices[0].message.content ?? '';
  const latencyMs = Date.now() - start;

  // Lazy import to avoid circular dependency at module load time
  import('../models/LlmLog').then(({ LlmLog }) => {
    LlmLog.create({ userId, promptName, llmModel: model, input: JSON.stringify(messages), output, latencyMs })
      .catch(() => { /* log failures are non-fatal */ });
  });

  return output;
}
