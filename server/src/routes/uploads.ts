import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { createUpload, verifyLocalUploadToken, localPathFor, checkLocalSignature } from '../services/storage.js';

export const uploadsRouter = Router();

const presignLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });

// Step 1: ask the server where to upload. Returns { key, url, fields }.
// With S3 the browser uploads directly to the bucket (the file never passes through this server).
uploadsRouter.post('/presign', requireAuth, presignLimiter, async (req, res) => {
  const { contentType, size, purpose = 'message' } = (req.body ?? {}) as Record<string, unknown>;
  res.json(await createUpload({ userId: req.userId, contentType, size: Number(size), purpose }));
});

// Local driver only: receives the file that would otherwise go to S3.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.storage.maxImageBytes, files: 1 },
});

uploadsRouter.post('/local', upload.single('file'), async (req, res) => {
  if (config.storage.driver !== 'local') {
    res.status(404).end();
    return;
  }

  let ticket;
  try {
    ticket = verifyLocalUploadToken(req.body?.token);
  } catch {
    res.status(403).json({ error: 'Upload link expired. Please try again.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'No file received' });
    return;
  }
  if (req.file.mimetype !== ticket.contentType) {
    res.status(400).json({ error: 'File type mismatch' });
    return;
  }

  const dest = localPathFor(ticket.key);
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.promises.writeFile(dest, req.file.buffer, { flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new HttpError('Upload already used', 409);
    throw e;
  }
  res.status(204).end();
});

// Local driver only: serves images through signed, expiring links.
export const mediaRouter = Router();

mediaRouter.get('/*key', (req, res) => {
  if (config.storage.driver !== 'local') {
    res.status(404).end();
    return;
  }
  const raw = (req.params as { key: string | string[] }).key;
  const key = Array.isArray(raw) ? raw.join('/') : raw;
  if (!checkLocalSignature(key, req.query.exp, req.query.sig)) {
    res.status(403).end();
    return;
  }

  let file: string;
  try {
    file = localPathFor(key);
  } catch {
    res.status(400).end();
    return;
  }
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(file, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});
