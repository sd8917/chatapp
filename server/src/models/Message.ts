import mongoose, { type Types } from 'mongoose';

export type MessageType = 'text' | 'image' | 'moment';

/** Full-screen animated surprises ("special moments"). */
export const MOMENT_KINDS = ['rose', 'letter', 'ride', 'proposal', 'celebrate', 'christmas', 'newyear', 'custom'] as const;
export type MomentKind = (typeof MOMENT_KINDS)[number];

export interface IMoment {
  kind: MomentKind;
  text: string; // the message shown in the animation
  imageKey?: string; // optional photo woven into the animation
  /** 'custom' only: the AI-generated scene (sanitized HTML, played in a sandbox) */
  html?: string;
}

/** The reactions people can add to a message. One reaction per person per message. */
export const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '🙏', '👍'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export interface IReaction {
  user: Types.ObjectId;
  emoji: ReactionEmoji;
}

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
  moment?: IMoment;
  clientId?: string; // lets the sender match its optimistic message
  replyTo?: Types.ObjectId; // the message this one replies to (same conversation)
  reactions: IReaction[];
  createdAt: Date;
  updatedAt: Date;
}

const { ObjectId } = mongoose.Schema.Types;

const messageSchema = new mongoose.Schema<IMessage>(
  {
    conversation: { type: ObjectId, ref: 'Conversation', required: true },
    sender: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['text', 'image', 'moment'], required: true },
    text: { type: String, maxlength: 4000, default: '' },
    image: {
      key: String,
      contentType: String,
      width: Number,
      height: Number,
    },
    moment: {
      kind: { type: String, enum: MOMENT_KINDS },
      text: { type: String, maxlength: 200 },
      imageKey: String,
      html: { type: String, maxlength: 60_000 },
    },
    clientId: { type: String },
    replyTo: { type: ObjectId, ref: 'Message' },
    reactions: {
      type: [
        {
          _id: false,
          user: { type: ObjectId, ref: 'User', required: true },
          emoji: { type: String, enum: REACTION_EMOJIS, required: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: -1 });

/** Fields loaded for the quoted message shown above a reply. */
/** Fields loaded for the quoted message of a reply (enough for its preview and thumbnail). */
export const REPLY_PREVIEW_FIELDS = 'sender type text image.key moment.kind moment.text';

export const Message = mongoose.model<IMessage>('Message', messageSchema);
