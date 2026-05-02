import mongoose, { Document, Schema } from 'mongoose';

export interface IVocabulary extends Document {
  userId: mongoose.Types.ObjectId;
  word: string;
  l1Meaning: string;
  exampleSentence: string;
  pronunciation: string;
  srsInterval: number;
  srsEaseFactor: number;
  srsDueAt: Date;
  srsCorrectCount: number;
  graduated: boolean;
}

const VocabularySchema = new Schema<IVocabulary>({
  userId:          { type: Schema.Types.ObjectId, ref: 'User', required: true },
  word:            { type: String, required: true },
  l1Meaning:       { type: String, required: true },
  exampleSentence: { type: String, default: '' },
  pronunciation:   { type: String, default: '' },
  srsInterval:     { type: Number, default: 1 },
  srsEaseFactor:   { type: Number, default: 2.5 },
  srsDueAt:        { type: Date, default: Date.now },
  srsCorrectCount: { type: Number, default: 0 },
  graduated:       { type: Boolean, default: false },
}, { timestamps: true });

VocabularySchema.index({ userId: 1, srsDueAt: 1 });

export const Vocabulary = mongoose.model<IVocabulary>('Vocabulary', VocabularySchema);
