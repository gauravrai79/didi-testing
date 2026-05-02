import mongoose, { Document, Schema } from 'mongoose';

export type ModuleType = 'lesson' | 'roleplay' | 'srs' | 'writing' | 'assessment';

export interface ISession extends Document {
  userId: mongoose.Types.ObjectId;
  moduleType: ModuleType;
  startedAt: Date;
  completedAt?: Date;
  xpEarned: number;
  metadata: Record<string, unknown>;
}

const SessionSchema = new Schema<ISession>({
  userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
  moduleType:  { type: String, enum: ['lesson', 'roleplay', 'srs', 'writing', 'assessment'], required: true },
  startedAt:   { type: Date, default: Date.now },
  completedAt: { type: Date },
  xpEarned:    { type: Number, default: 0 },
  metadata:    { type: Schema.Types.Mixed, default: {} },
});

SessionSchema.index({ userId: 1, startedAt: -1 });

export const Session = mongoose.model<ISession>('Session', SessionSchema);
