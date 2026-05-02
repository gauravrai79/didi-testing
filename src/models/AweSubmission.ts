import mongoose, { Document, Schema } from 'mongoose';

export interface IAweSubmission extends Document {
  userId: mongoose.Types.ObjectId;
  promptType: string;
  promptText: string;
  submissionText: string;
  scores: { task: number; grammar: number; vocabulary: number; coherence: number };
  total: number;
  feedback: { strength: string; improvement: string };
  xpEarned: number;
  createdAt: Date;
}

const AweSubmissionSchema = new Schema<IAweSubmission>({
  userId:         { type: Schema.Types.ObjectId, ref: 'User', required: true },
  promptType:     { type: String, required: true },
  promptText:     { type: String, required: true },
  submissionText: { type: String, required: true },
  scores: {
    task:       { type: Number, min: 0, max: 5, required: true },
    grammar:    { type: Number, min: 0, max: 5, required: true },
    vocabulary: { type: Number, min: 0, max: 5, required: true },
    coherence:  { type: Number, min: 0, max: 5, required: true },
  },
  total:    { type: Number, required: true },
  feedback: {
    strength:    { type: String, default: '' },
    improvement: { type: String, default: '' },
  },
  xpEarned: { type: Number, default: 0 },
}, { timestamps: true });

AweSubmissionSchema.index({ userId: 1, createdAt: -1 });

export const AweSubmission = mongoose.model<IAweSubmission>('AweSubmission', AweSubmissionSchema);
