import mongoose, { Document, Schema } from 'mongoose';
import { ITurn } from './UserState';

export interface IRoleplaySession extends Document {
  userId: mongoose.Types.ObjectId;
  scenarioId: string;
  languageMode: string;
  turns: ITurn[];
  finalScore?: number;
  completedAt?: Date;
}

const TurnSchema = new Schema<ITurn>({
  role:      { type: String, enum: ['user', 'didi'], required: true },
  text:      { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const RoleplaySessionSchema = new Schema<IRoleplaySession>({
  userId:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
  scenarioId:   { type: String, required: true },
  languageMode: { type: String, required: true },
  turns:        { type: [TurnSchema], default: [] },
  finalScore:   { type: Number },
  completedAt:  { type: Date },
}, { timestamps: true });

export const RoleplaySession = mongoose.model<IRoleplaySession>('RoleplaySession', RoleplaySessionSchema);
