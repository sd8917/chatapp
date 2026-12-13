import mongoose, { type HydratedDocument, type Types } from 'mongoose';
import type { MessageType } from './Message.js';

export interface ILastMessage {
  type?: MessageType;
  text?: string;
  sender?: Types.ObjectId;
  createdAt?: Date;
}

export interface IConversation {
  _id: Types.ObjectId;
  participants: Types.ObjectId[];
  // sorted participant ids joined with ":" – guarantees one direct chat per pair
  participantKey: string;
  lastMessage?: ILastMessage;
  lastMessageAt: Date;
  // userId -> time that user last read this conversation
  lastReadAt: Map<string, Date>;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationDoc = HydratedDocument<IConversation>;

const { ObjectId } = mongoose.Schema.Types;

const conversationSchema = new mongoose.Schema<IConversation>(
  {
    participants: [{ type: ObjectId, ref: 'User', required: true }],
    participantKey: { type: String, required: true, unique: true },
    lastMessage: {
      type: { type: String },
      text: String,
      sender: { type: ObjectId, ref: 'User' },
      createdAt: Date,
    },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    lastReadAt: { type: Map, of: Date, default: {} },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export const Conversation = mongoose.model<IConversation>('Conversation', conversationSchema);

export const makeParticipantKey = (ids: Array<Types.ObjectId | string>): string =>
  ids.map(String).sort().join(':');
