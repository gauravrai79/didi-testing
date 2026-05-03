import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  phoneNumber: string;
  name: string;
  l1Language: string;
  targetLanguage: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  xpTotal: number;
  streakDays: number;
  lessonHour: number;
  lessonScoreThreshold: number;
  paused: boolean;
  seenVideoIds: string[];
  motivation: string;
  selfLevel: string;
  onboardedAt?: Date;
  lastActiveAt?: Date;
}

const UserSchema = new Schema<IUser>({
  phoneNumber:    { type: String, required: true, unique: true },
  name:           { type: String, default: '' },
  l1Language:     { type: String, default: 'hindi' },
  targetLanguage: { type: String, default: 'english' },
  cefrLevel:      { type: String, enum: ['A1', 'A2', 'B1', 'B2'], default: 'A1' },
  xpTotal:        { type: Number, default: 0 },
  streakDays:     { type: Number, default: 0 },
  lessonHour:             { type: Number, default: 8 },
  lessonScoreThreshold:   { type: Number, default: 70 },
  paused:         { type: Boolean, default: false },
  seenVideoIds:   { type: [String], default: [] },
  motivation:     { type: String, default: '' },
  selfLevel:      { type: String, default: '' },
  onboardedAt:    { type: Date },
  lastActiveAt:   { type: Date },
}, { timestamps: true });

export const User = mongoose.model<IUser>('User', UserSchema);
