import mongoose, { Document, Schema } from 'mongoose';

export interface IWebMessage extends Document {
  sessionId: string;
  text: string;
  createdAt: Date;
}

const WebMessageSchema = new Schema<IWebMessage>({
  sessionId: { type: String, required: true, index: true },
  text:      { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const WebMessage = mongoose.model<IWebMessage>('WebMessage', WebMessageSchema);
