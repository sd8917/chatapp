import type { Server as HttpServer } from 'http';
import { Server, type Socket } from 'socket.io';
import mongoose from 'mongoose';
import { config } from './config.js';
import { logger } from './logger.js';
import { userFromToken } from './middleware/auth.js';
import { User } from './models/User.js';
import { Conversation } from './models/Conversation.js';
import { addConnection, removeConnection } from './presence.js';
import { registerWatchHandlers } from './watch.js';

const socketLog = logger.child({ module: 'socket' });

interface SocketData {
  userId: string;
  name: string;
  callRoom: string | null;
}

type AppSocket = Socket<Record<string, (...args: any[]) => void>, Record<string, (...args: any[]) => void>, Record<string, never>, SocketData>;

async function conversationFor(conversationId: unknown, userId: string) {
  if (typeof conversationId !== 'string' || !mongoose.isValidObjectId(conversationId)) return null;
  return Conversation.findOne({ _id: conversationId, participants: userId }).select('participants').lean();
}

async function broadcastPresence(io: Server, userId: string, online: boolean, lastSeenAt?: Date) {
  const convs = await Conversation.find({ participants: userId }).select('participants').lean();
  const others = new Set(convs.flatMap((c) => c.participants.map(String)).filter((id) => id !== userId));
  for (const id of others) io.to(`user:${id}`).emit('presence', { userId, online, lastSeenAt });
}

export function initSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, credentials: true },
    maxHttpBufferSize: 1e6,
  });

  const handshakeRequestId = (socket: Socket): string | undefined => {
    const raw = socket.handshake.headers['x-request-id'];
    return Array.isArray(raw) ? raw[0] : raw;
  };

  // Every socket must carry a valid login token
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(socket.handshake.auth?.token);
      if (!user) throw new Error('no user');
      socket.data.userId = String(user._id);
      socket.data.name = user.name;
      socket.data.callRoom = null;
      next();
    } catch {
      socketLog.warn('socket.auth_failed', {
        socketId: socket.id,
        ip: socket.handshake.address,
        requestId: handshakeRequestId(socket),
      });
      next(new Error('unauthorized'));
    }
  });

  function leaveCall(socket: AppSocket) {
    const room = socket.data.callRoom;
    if (!room) return;
    socket.to(room).emit('call:peer-left', socket.id);
    socket.leave(room);
    socket.data.callRoom = null;
    socketLog.info('call.left', { room, userId: socket.data.userId, socketId: socket.id });
  }

  io.on('connection', (socket: AppSocket) => {
    const { userId } = socket.data;
    socket.join(`user:${userId}`);
    socketLog.info('socket.connected', {
      socketId: socket.id,
      userId,
      transport: socket.conn.transport.name,
      requestId: handshakeRequestId(socket),
    });
    if (addConnection(userId)) {
      socketLog.debug('presence.online', { userId });
      broadcastPresence(io, userId, true).catch((err) =>
        socketLog.error('presence.broadcast_failed', { userId, online: true, err })
      );
    }

    // ---------- Chat ----------
    socket.on('typing', async ({ conversationId, isTyping } = {}) => {
      const conv = await conversationFor(conversationId, userId);
      if (!conv) return;
      for (const p of conv.participants) {
        if (String(p) !== userId) {
          io.to(`user:${p}`).emit('typing', { conversationId, userId, isTyping: !!isTyping });
        }
      }
    });

    // ---------- Watch together (synced playback, see watch.ts) ----------
    registerWatchHandlers(
      io,
      socket,
      userId,
      async () => (await User.findById(userId).select('name').lean())?.name || 'Someone',
      conversationFor,
    );

    // ---------- Video calls (WebRTC signaling) ----------
    // A call room is tied to a conversation, so only its participants can join.
    socket.on('call:invite', async ({ conversationId } = {}) => {
      const conv = await conversationFor(conversationId, userId);
      if (!conv) return;
      socketLog.info('call.invite', { conversationId, fromUserId: userId });
      const me = await User.findById(userId).select('name').lean();
      for (const p of conv.participants) {
        if (String(p) !== userId) {
          io.to(`user:${p}`).emit('call:invite', { conversationId, from: { id: userId, name: me?.name || 'Someone' } });
        }
      }
    });

    socket.on('call:join', async (conversationId: unknown) => {
      const conv = await conversationFor(conversationId, userId);
      if (!conv) {
        socketLog.warn('call.join_denied', { conversationId, userId, socketId: socket.id });
        socket.emit('call:error', 'You cannot join this call');
        return;
      }
      leaveCall(socket);
      const room = `call:${conversationId}`;
      const peers = [...(io.sockets.adapter.rooms.get(room) ?? [])];
      socket.join(room);
      socket.data.callRoom = room;
      socketLog.info('call.joined', { conversationId, userId, socketId: socket.id, existingPeers: peers.length });
      socket.to(room).emit('call:peer-joined', { peerId: socket.id, userId });
      socket.emit('call:peers', peers);
    });

    socket.on('call:signal', ({ to, data } = {}) => {
      const room = socket.data.callRoom;
      if (room && typeof to === 'string' && io.sockets.adapter.rooms.get(room)?.has(to)) {
        socketLog.debug('call.signal', { room, from: socket.id, to });
        io.to(to).emit('call:signal', { from: socket.id, data });
      }
    });

    socket.on('call:leave', () => leaveCall(socket));
    socket.on('disconnecting', () => leaveCall(socket));
    socket.on('error', (err) => socketLog.error('socket.error', { socketId: socket.id, userId, err }));

    socket.on('disconnect', async (reason) => {
      socketLog.info('socket.disconnected', { socketId: socket.id, userId, reason });
      if (removeConnection(userId)) {
        const lastSeenAt = new Date();
        await User.updateOne({ _id: userId }, { lastSeenAt }).catch((err) =>
          socketLog.error('presence.last_seen_update_failed', { userId, err })
        );
        socketLog.debug('presence.offline', { userId });
        broadcastPresence(io, userId, false, lastSeenAt).catch((err) =>
          socketLog.error('presence.broadcast_failed', { userId, online: false, err })
        );
      }
    });
  });

  return io;
}
