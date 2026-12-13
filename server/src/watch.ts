/**
 * Watch together: both people play the same video in their own browser and the server keeps
 * play / pause / position in sync over Socket.IO. No screen sharing – each side streams the
 * video directly from YouTube (or the video's own URL).
 *
 * Sessions live in memory: one per conversation, gone after a server restart or 6 idle hours.
 */
import type { Server, Socket } from 'socket.io';

export type VideoSource = { kind: 'youtube'; videoId: string; vertical: boolean } | { kind: 'file'; url: string };

export interface WatchSession {
  conversationId: string;
  url: string;
  source: VideoSource;
  playing: boolean;
  /** seconds into the video at `updatedAt` */
  position: number;
  updatedAt: number;
  startedBy: { id: string; name: string };
}

const sessions = new Map<string, WatchSession>();
const IDLE_MS = 6 * 60 * 60 * 1000;

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be']);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const FILE_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)$/i;

/** Works out what kind of video a pasted link is. Returns null if it can't be played in sync. */
export function parseVideoUrl(raw: unknown): VideoSource | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase();
  if (YT_HOSTS.has(host)) {
    const parts = url.pathname.split('/').filter(Boolean);
    let id: string | null = null;
    let vertical = false;
    if (host.endsWith('youtu.be')) id = parts[0] ?? null;
    else if (parts[0] === 'watch') id = url.searchParams.get('v');
    else if (parts[0] === 'shorts') {
      id = parts[1] ?? null;
      vertical = true;
    } else if (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') id = parts[1] ?? null;
    return id && YT_ID.test(id) ? { kind: 'youtube', videoId: id, vertical } : null;
  }

  if (FILE_EXT.test(url.pathname)) return { kind: 'file', url: url.toString() };
  return null;
}

/** Current position, counting the time that has passed while playing. */
const currentPosition = (s: WatchSession, now = Date.now()) =>
  s.playing ? s.position + (now - s.updatedAt) / 1000 : s.position;

/** What clients receive: position is "now", so clients don't need synchronised clocks. */
const snapshot = (s: WatchSession) => ({
  conversationId: s.conversationId,
  url: s.url,
  source: s.source,
  playing: s.playing,
  position: Math.max(0, currentPosition(s)),
  startedBy: s.startedBy,
});

function getSession(conversationId: string): WatchSession | undefined {
  const s = sessions.get(conversationId);
  if (s && Date.now() - s.updatedAt > IDLE_MS && !s.playing) {
    sessions.delete(conversationId);
    return undefined;
  }
  return s;
}

type Membership = (conversationId: unknown, userId: string) => Promise<{ participants: unknown[] } | null>;

export function registerWatchHandlers(
  io: Server,
  socket: Socket,
  userId: string,
  getName: () => Promise<string>,
  conversationFor: Membership,
): void {
  const toParticipants = (participants: unknown[], event: string, payload: unknown, exceptSelf = false) => {
    for (const p of participants) {
      const room = io.to(`user:${String(p)}`);
      (exceptSelf ? room.except(socket.id) : room).emit(event, payload);
    }
  };

  // Start (or replace) the video for this chat
  socket.on('watch:start', async ({ conversationId, url } = {}) => {
    const conv = await conversationFor(conversationId, userId);
    if (!conv) return;
    const source = parseVideoUrl(url);
    if (!source) {
      const instagram = typeof url === 'string' && /instagram\.com/i.test(url);
      socket.emit('watch:error', {
        conversationId,
        message: instagram
          ? "Instagram reels can't be watched in sync: Instagram doesn't let other apps control its player. Try a YouTube Short instead."
          : 'Paste a YouTube video or Shorts link, or a direct .mp4 / .webm video link.',
      });
      return;
    }
    const session: WatchSession = {
      conversationId,
      url: String(url).trim(),
      source,
      playing: false,
      position: 0,
      updatedAt: Date.now(),
      startedBy: { id: userId, name: await getName() },
    };
    sessions.set(conversationId, session);
    toParticipants(conv.participants, 'watch:state', { state: snapshot(session), by: userId, started: true });
  });

  // Someone pressed play / pause or jumped to another point
  socket.on('watch:control', async ({ conversationId, playing, position } = {}) => {
    const session = typeof conversationId === 'string' ? getSession(conversationId) : undefined;
    if (!session || typeof playing !== 'boolean' || typeof position !== 'number' || !Number.isFinite(position)) return;
    const conv = await conversationFor(conversationId, userId);
    if (!conv) return;
    session.playing = playing;
    session.position = Math.max(0, Math.min(position, 24 * 3600));
    session.updatedAt = Date.now();
    toParticipants(conv.participants, 'watch:state', { state: snapshot(session), by: userId }, true);
  });

  // Ask for the current state (when opening a chat, or the "Sync" button)
  socket.on('watch:get', async ({ conversationId } = {}) => {
    const conv = await conversationFor(conversationId, userId);
    if (!conv) return;
    const session = getSession(conversationId);
    if (session) socket.emit('watch:state', { state: snapshot(session), by: null });
    else socket.emit('watch:ended', { conversationId, by: null });
  });

  socket.on('watch:end', async ({ conversationId } = {}) => {
    const conv = await conversationFor(conversationId, userId);
    if (!conv || !sessions.delete(conversationId)) return;
    toParticipants(conv.participants, 'watch:ended', { conversationId, by: userId });
  });
}

/** for tests */
export const _sessions = sessions;
