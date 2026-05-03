import mongoose, { Document, Schema } from 'mongoose';

export interface IBenchmark extends Document {
  runAt: Date;
  score: number;
  breakdown: Record<string, { score: number; max: number; note: string }>;
  clusters: Array<{
    id: string;
    title: string;
    severity: string;
    count: number;
    rootCause: string;
    suggestedFix: string;
  }>;
  totalFlags: number;
  agentCount: number;
  notes: string;     // freeform: what was changed since last run
  topFix: string;
  reasoning: string;
  reportFile: string;
  createdAt: Date;
}

const BenchmarkSchema = new Schema<IBenchmark>({
  runAt:       { type: Date, required: true },
  score:       { type: Number, required: true },
  breakdown:   { type: Schema.Types.Mixed, default: {} },
  clusters:    { type: Schema.Types.Mixed, default: [] },
  totalFlags:  { type: Number, default: 0 },
  agentCount:  { type: Number, default: 0 },
  notes:       { type: String, default: '' },
  topFix:      { type: String, default: '' },
  reasoning:   { type: String, default: '' },
  reportFile:  { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const Benchmark = mongoose.model<IBenchmark>('Benchmark', BenchmarkSchema);
