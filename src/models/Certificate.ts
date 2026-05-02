import mongoose, { Document, Schema } from 'mongoose';

export interface ICertificate extends Document {
  userId: mongoose.Types.ObjectId;
  cefrLevel: string;
  issuedAt: Date;
  verificationCode: string;
  pdfUrl?: string;
  imageUrl?: string;
}

const CertificateSchema = new Schema<ICertificate>({
  userId:           { type: Schema.Types.ObjectId, ref: 'User', required: true },
  cefrLevel:        { type: String, required: true },
  issuedAt:         { type: Date, default: Date.now },
  verificationCode: { type: String, required: true, unique: true },
  pdfUrl:           { type: String },
  imageUrl:         { type: String },
});

export const Certificate = mongoose.model<ICertificate>('Certificate', CertificateSchema);
