import mongoose, { type HydratedDocument, type Types } from 'mongoose';

export interface IUser {
  _id: Types.ObjectId;
  // A user signs up with either an email or a phone number
  email?: string;
  phone?: string; // E.164, e.g. +919876543210
  name: string;
  about: string;
  avatarKey: string | null;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<IUser>;

const userSchema = new mongoose.Schema<IUser>(
  {
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    phone: { type: String, trim: true, unique: true, sparse: true },
    name: { type: String, trim: true, maxlength: 60, default: '' },
    about: { type: String, trim: true, maxlength: 140, default: '' },
    avatarKey: { type: String, default: null },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
