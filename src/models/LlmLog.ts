import mongoose, { Document, Schema } from 'mongoose';

export interface ILlmLog extends Document {
  userId?: mongoose.Types.ObjectId;
  promptName: string;
  llmModel: string;
  input: string;   // JSON-stringified messages array
  output: string;  // raw LLM response text
  latencyMs: number;
  createdAt: Date;
}

const LlmLogSchema = new Schema<ILlmLog>({
  userId:     { type: Schema.Types.ObjectId, ref: 'User' },
  promptName: { type: String, required: true },
  llmModel:   { type: String, required: true },
  input:      { type: String, required: true },
  output:     { type: String, required: true },
  latencyMs:  { type: Number, required: true },
}, { timestamps: true });

LlmLogSchema.index({ promptName: 1, createdAt: -1 });
LlmLogSchema.index({ llmModel: 1, createdAt: -1 });
LlmLogSchema.index({ userId: 1, createdAt: -1 });

// TTL: auto-delete logs older than 30 days to keep the collection lean
LlmLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const LlmLog = mongoose.model<ILlmLog>('LlmLog', LlmLogSchema);
