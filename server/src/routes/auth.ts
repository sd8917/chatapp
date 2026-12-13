import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { User } from '../models/User.js';
import { parseIdentifier, userQueryFor, maskIdentifier } from '../services/identifier.js';
import { requestOtp, verifyOtp } from '../services/otp.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { serializeUser } from '../services/serialize.js';

const authLog = logger.child({ module: 'auth' });

const router = Router();

const otpRequestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const otpVerifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

const INVALID_ID = { error: 'Enter a valid email address or phone number' };

// Step 1: user enters email or phone -> we send a 6 digit code
router.post('/request-otp', otpRequestLimiter, async (req, res) => {
  const id = parseIdentifier(req.body?.identifier);
  if (!id) {
    res.status(400).json(INVALID_ID);
    return;
  }

  const { channel, code } = await requestOtp(id);
  res.json({
    ok: true,
    type: id.type,
    identifier: id.value,
    sentTo: maskIdentifier(id),
    channel,
    // Only when no email/SMS provider is configured, and never in production
    ...(channel === 'console' && !config.isProd ? { devCode: code } : {}),
  });
});

// Step 2: user enters the code -> account is created on first login, then we return a JWT
router.post('/verify-otp', otpVerifyLimiter, async (req, res) => {
  const id = parseIdentifier(req.body?.identifier);
  if (!id) {
    res.status(400).json(INVALID_ID);
    return;
  }

  await verifyOtp(id, req.body?.code);

  let user = await User.findOne(userQueryFor(id));
  const isNew = !user;
  if (!user) user = await User.create(userQueryFor(id));

  authLog.info('auth.otp_verified', { userId: String(user._id), type: id.type, isNew, requestId: req.requestId });
  res.json({ token: signToken(user._id), user: await serializeUser(user, { self: true }), isNew });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await serializeUser(req.user, { self: true }) });
});

export default router;
