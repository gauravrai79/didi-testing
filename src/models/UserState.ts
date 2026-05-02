import mongoose, { Document, Schema } from 'mongoose';

export type Module = 'idle' | 'onboarding' | 'lesson' | 'comprehension' | 'roleplay' | 'srs' | 'writing' | 'assessment';
export type LanguageMode = 'hindi' | 'bilingual' | 'english';

export interface ITurn {
  role: 'user' | 'didi';
  text: string;
  timestamp: Date;
}

export interface IUserState extends Document {
  userId: mongoose.Types.ObjectId;
  module: Module;
  scenario?: string;
  step: number;
  mode: LanguageMode;
  turns: ITurn[];
  awaiting: string;
  windowExpires?: Date;
  data: Record<string, unknown>;
  updatedAt: Date;
}

const TurnSchema = new Schema<ITurn>({
  role:      { type: String, enum: ['user', 'didi'], required: true },
  text:      { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const UserStateSchema = new Schema<IUserState>({
  userId:        { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  module:        { type: String, default: 'idle' },
  scenario:      { type: String },
  step:          { type: Number, default: 0 },
  mode:          { type: String, enum: ['hindi', 'bilingual', 'english'], default: 'hindi' },
  turns:         { type: [TurnSchema], default: [] },
  awaiting:      { type: String, default: '' },
  windowExpires: { type: Date },
  data:          { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true });

export const UserState = mongoose.model<IUserState>('UserState', UserStateSchema);
