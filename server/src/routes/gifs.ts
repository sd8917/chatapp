import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { gifsEnabled, searchGifs, type GifKind } from '../services/gifs.js';

const router = Router();
router.use(requireAuth);

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  keyGenerator: (req) => req.userId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Slow down a little and try again.' },
});

// Is GIF search set up? (the picker shows a note when it isn't)
router.get('/status', (_req, res) => {
  res.json({ enabled: gifsEnabled(), provider: 'klipy' });
});

// GET /api/gifs?kind=gifs|stickers&q=cat&page=1 – trending when q is empty
router.get('/', searchLimiter, async (req, res) => {
  const kind: GifKind = req.query.kind === 'stickers' ? 'stickers' : 'gifs';
  const result = await searchGifs({
    kind,
    query: typeof req.query.q === 'string' ? req.query.q : '',
    page: Number(req.query.page) || 1,
    locale: typeof req.query.locale === 'string' ? req.query.locale : undefined,
    userId: req.userId,
  });
  res.json(result);
});

export default router;
