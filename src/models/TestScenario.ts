import mongoose, { Document, Schema } from 'mongoose';

export interface ITestScenario extends Document {
  name: string;
  description: string;
  steps: string[];
  builtin: boolean;
  createdAt: Date;
}

const TestScenarioSchema = new Schema<ITestScenario>({
  name:        { type: String, required: true },
  description: { type: String, default: '' },
  steps:       { type: [String], required: true },
  builtin:     { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const TestScenario = mongoose.model<ITestScenario>('TestScenario', TestScenarioSchema);
