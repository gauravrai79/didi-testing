import mongoose, { Document, Schema } from 'mongoose';

export interface IScoredVideo extends Document {
  videoId: string;
  title: string;
  transcript: string;
  cefrLevel: string;
  comprehensibilityScore: number;
  vocabularyWords: Array<{ word: string; l1Meaning: string }>;
  topic: string;
  scoredAt: Date;
}

const ScoredVideoSchema = new Schema<IScoredVideo>({
  videoId:               { type: String, required: true, unique: true },
  title:                 { type: String, required: true },
  transcript:            { type: String, required: true },
  cefrLevel:             { type: String, required: true },
  comprehensibilityScore:{ type: Number, required: true },
  vocabularyWords:       [{ word: String, l1Meaning: String }],
  topic:                 { type: String, default: '' },
  scoredAt:              { type: Date, default: Date.now },
});

ScoredVideoSchema.index({ cefrLevel: 1, comprehensibilityScore: -1 });

export const ScoredVideo = mongoose.model<IScoredVideo>('ScoredVideo', ScoredVideoSchema);
