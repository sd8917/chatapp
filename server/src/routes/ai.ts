import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import { canUseAiMoments, generateMomentScene } from '../services/aiMoments.js';

const router = Router();
router.use(requireAuth);

// Is AI available for me? (the picker only shows the option when it is)
router.get('/status', (req, res) => {
  res.json({ aiMoments: canUseAiMoments(req.user) });
});

const generateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => config.gemini.generationsPerHour,
  keyGenerator: (req) => req.userId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'You have made a lot of animations this hour. Take a break and try again soon 💕' },
});

// Generate a custom animated scene with Gemini (preview only – nothing is sent yet)
router.post('/moment-scene', (req, res, next) => {
  if (!canUseAiMoments(req.user)) {
    res.status(403).json({ error: 'AI moments are not enabled for your account.' });
    return;
  }
  next();
}, generateLimiter, async (req, res) => {
  const { idea, message, toName, withPhoto } = (req.body ?? {}) as Record<string, unknown>;
  const cleanIdea = String(idea ?? '').trim();
  const cleanMessage = String(message ?? '').trim();
  if (cleanIdea.length < 5 || cleanIdea.length > 600) {
    res.status(400).json({ error: 'Describe the scene in 5–600 characters.' });
    return;
  }
  if (cleanMessage.length > 200) {
    res.status(400).json({ error: 'Keep the message under 200 characters.' });
    return;
  }
  const html = await generateMomentScene({
    idea: cleanIdea,
    message: cleanMessage || 'I love you',
    fromName: req.user.name || 'Me',
    toName: String(toName ?? '').trim().slice(0, 60) || 'you',
    withPhoto: withPhoto === true,
    userId: req.userId,
  });
  res.json({ html });
});

export default router;
