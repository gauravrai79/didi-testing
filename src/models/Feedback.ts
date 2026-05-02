import mongoose, { Document, Schema } from 'mongoose';

export interface IFeedback extends Document {
  sessionId: string;
  testerName: string;
  messageId: string;
  rating: 'ok' | 'flag';
  note: string;
  createdAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>({
  sessionId:  { type: String, required: true, index: true },
  testerName: { type: String, default: '' },
  messageId:  { type: String, required: true },
  rating:     { type: String, enum: ['ok', 'flag'], required: true },
  note:       { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const Feedback = mongoose.model<IFeedback>('Feedback', FeedbackSchema);
