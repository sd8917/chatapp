import mongoose, { type Types } from 'mongoose';

export type MessageType = 'text' | 'image';

export interface IMessageImage {
  key: string; // object key in S3 / local storage
  contentType?: string;
  width?: number;
  height?: number;
}

export interface IMessage {
  _id: Types.ObjectId;
  conversation: Types.ObjectId;
  sender: Types.ObjectId;
  type: MessageType;
  text: string; // message body or image caption
  image?: IMessageImage;
  clientId?: string; // lets the sender match its optimistic message
  replyTo?: Types.ObjectId; // the message this one replies to (same conversation)
  createdAt: Date;
  updatedAt: Date;
}

const { ObjectId } = mongoose.Schema.Types;

const messageSchema = new mongoose.Schema<IMessage>(
  {
    conversation: { type: ObjectId, ref: 'Conversation', required: true },
    sender: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['text', 'image'], required: true },
    text: { type: String, maxlength: 4000, default: '' },
    image: {
      key: String,
      contentType: String,
      width: Number,
      height: Number,
    },
    clientId: { type: String },
    replyTo: { type: ObjectId, ref: 'Message' },
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: -1 });

/** Fields loaded for the quoted message shown above a reply. */
export const REPLY_PREVIEW_FIELDS = 'sender type text';

export const Message = mongoose.model<IMessage>('Message', messageSchema);
