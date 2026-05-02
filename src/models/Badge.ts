import mongoose, { Document, Schema } from 'mongoose';

export interface IBadge extends Document {
  userId: mongoose.Types.ObjectId;
  badgeKey: string;
  earnedAt: Date;
}

const BadgeSchema = new Schema<IBadge>({
  userId:   { type: Schema.Types.ObjectId, ref: 'User', required: true },
  badgeKey: { type: String, required: true },
  earnedAt: { type: Date, default: Date.now },
});

BadgeSchema.index({ userId: 1, badgeKey: 1 }, { unique: true });

export const Badge = mongoose.model<IBadge>('Badge', BadgeSchema);
