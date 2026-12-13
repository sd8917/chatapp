import { Router } from 'express';
import type { Server } from 'socket.io';
import { requireAuth } from '../middleware/auth.js';
import { User, THEME_ACCENTS, THEME_MODES } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { parseIdentifier, userQueryFor } from '../services/identifier.js';
import { serializeUser } from '../services/serialize.js';
import { exists, keyBelongsTo } from '../services/storage.js';

const router = Router();
router.use(requireAuth);

// Update my profile (name, about, avatar)
router.patch('/me', async (req, res) => {
  const { name, about, avatarKey, theme } = (req.body ?? {}) as {
    name?: unknown;
    about?: unknown;
    avatarKey?: unknown;
    theme?: { mode?: unknown; accent?: unknown };
  };
  const user = req.user;

  if (name !== undefined) {
    const clean = String(name).trim();
    if (!clean || clean.length > 60) {
      res.status(400).json({ error: 'Name must be 1–60 characters' });
      return;
    }
    user.name = clean;
  }
  if (about !== undefined) user.about = String(about).trim().slice(0, 140);
  if (avatarKey !== undefined) {
    if (avatarKey === null) user.avatarKey = null;
    else {
      if (!keyBelongsTo(avatarKey, req.userId, 'avatar') || !(await exists(avatarKey))) {
        res.status(400).json({ error: 'Invalid avatar upload' });
        return;
      }
      user.avatarKey = avatarKey;
    }
  }
  if (theme !== undefined) {
    const mode = THEME_MODES.find((m) => m === theme?.mode);
    const accent = THEME_ACCENTS.find((a) => a === theme?.accent);
    if (!mode || !accent) {
      res.status(400).json({ error: 'Unknown theme' });
      return;
    }
    user.theme = { mode, accent };
  }
  await user.save();

  res.json({ user: await serializeUser(user, { self: true }) });
  // A theme-only change doesn't affect what other people see
  if (name === undefined && about === undefined && avatarKey === undefined) return;

  // let people I chat with see the new name/photo
  const io = req.app.get('io') as Server;
  const convs = await Conversation.find({ participants: user._id }).select('participants').lean();
  const others = new Set(convs.flatMap((c) => c.participants.map(String)).filter((id) => id !== req.userId));
  const publicProfile = await serializeUser(user);
  for (const id of others) io.to(`user:${id}`).emit('user:updated', publicProfile);
});

// Find someone by their exact email or phone number
router.get('/lookup', async (req, res) => {
  const id = parseIdentifier(req.query.identifier);
  if (!id) {
    res.status(400).json({ error: 'Enter a valid email address or phone number' });
    return;
  }
  const user = await User.findOne(userQueryFor(id));
  if (!user) {
    res.status(404).json({ error: 'No one has signed up with that yet' });
    return;
  }
  res.json({ user: await serializeUser(user) });
});

export default router;
