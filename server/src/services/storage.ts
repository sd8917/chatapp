/**
 * Image storage. Two drivers with the same interface:
 *  - s3:    browser uploads straight to the bucket with a presigned POST,
 *           images are served with short-lived presigned GET URLs (bucket stays private)
 *  - local: files are saved under ./uploads on this server (good for development)
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { S3Client, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { config } from '../config.js';
import { HttpError } from '../errors.js';

const { storage } = config;

export const ALLOWED_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const;

export type ImageContentType = keyof typeof ALLOWED_TYPES;
export type UploadPurpose = 'message' | 'avatar';

const PREFIX: Record<UploadPurpose, string> = { message: 'messages', avatar: 'avatars' };
const URL_TTL_SEC = 60 * 60; // viewing links are valid for ~1 hour

export interface UploadTarget {
  key: string;
  url: string;
  fields: Record<string, string>;
}

interface LocalUploadTicket {
  key: string;
  contentType: ImageContentType;
  purpose: 'upload';
}

export const localRoot = path.resolve(storage.localDir);

let s3: S3Client | null = null;
if (storage.driver === 's3') {
  s3 = new S3Client({
    region: storage.s3.region,
    endpoint: storage.s3.endpoint,
    forcePathStyle: storage.s3.forcePathStyle,
    credentials:
      storage.s3.accessKeyId && storage.s3.secretAccessKey
        ? { accessKeyId: storage.s3.accessKeyId, secretAccessKey: storage.s3.secretAccessKey }
        : undefined, // falls back to the default AWS credential chain (IAM role, ~/.aws, ...)
  });
} else {
  fs.mkdirSync(localRoot, { recursive: true });
}

const isImageType = (t: unknown): t is ImageContentType => typeof t === 'string' && t in ALLOWED_TYPES;
const isPurpose = (p: unknown): p is UploadPurpose => p === 'message' || p === 'avatar';

export function validateImage(contentType: unknown, size: number): asserts contentType is ImageContentType {
  if (!isImageType(contentType)) throw new HttpError('Only JPEG, PNG, WebP and GIF images are allowed');
  if (!Number.isFinite(size) || size <= 0) throw new HttpError('Invalid file size');
  if (size > storage.maxImageBytes) {
    throw new HttpError(`Image is too large (max ${Math.round(storage.maxImageBytes / 1048576)} MB)`);
  }
}

export function keyBelongsTo(key: unknown, userId: string, purpose: UploadPurpose): key is string {
  return typeof key === 'string' && key.startsWith(`${PREFIX[purpose]}/${userId}/`) && !key.includes('..');
}

/** Returns { key, url, fields } – the browser POSTs a multipart form with `fields` + `file`. */
export async function createUpload(opts: {
  userId: string;
  contentType: unknown;
  size: number;
  purpose: unknown;
}): Promise<UploadTarget> {
  const { userId, contentType, size, purpose } = opts;
  if (!isPurpose(purpose)) throw new HttpError('Invalid upload purpose');
  validateImage(contentType, size);

  const key = `${PREFIX[purpose]}/${userId}/${Date.now()}-${crypto.randomUUID()}.${ALLOWED_TYPES[contentType]}`;

  if (s3) {
    const { url, fields } = await createPresignedPost(s3, {
      Bucket: storage.s3.bucket!,
      Key: key,
      Conditions: [
        ['content-length-range', 1, storage.maxImageBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Fields: { 'Content-Type': contentType },
      Expires: 600,
    });
    return { key, url, fields };
  }

  const ticket: LocalUploadTicket = { key, contentType, purpose: 'upload' };
  const token = jwt.sign(ticket, config.jwtSecret, { expiresIn: '10m' });
  return { key, url: '/api/uploads/local', fields: { token } };
}

/** Used by the local upload endpoint to check the signed upload ticket. */
export function verifyLocalUploadToken(token: unknown): LocalUploadTicket {
  if (typeof token !== 'string') throw new Error('missing token');
  const payload = jwt.verify(token, config.jwtSecret);
  if (typeof payload === 'string' || payload.purpose !== 'upload' || typeof payload.key !== 'string') {
    throw new Error('bad token');
  }
  return payload as unknown as LocalUploadTicket;
}

export function localPathFor(key: string): string {
  const full = path.resolve(localRoot, key);
  if (!full.startsWith(localRoot + path.sep)) throw new HttpError('Invalid key');
  return full;
}

export async function exists(key: string | null | undefined): Promise<boolean> {
  if (!key) return false;
  if (s3) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: storage.s3.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
  return fs.existsSync(localPathFor(key));
}

// URLs are cached so the same image keeps the same URL for a while –
// that way the browser cache actually works.
const urlCache = new Map<string, { url: string; validUntil: number }>();

export async function getMediaUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  if (s3 && storage.s3.publicBaseUrl) return `${storage.s3.publicBaseUrl}/${key}`;

  const cached = urlCache.get(key);
  if (cached && cached.validUntil > Date.now() + 5 * 60 * 1000) return cached.url;

  let url: string;
  const validUntil = Date.now() + URL_TTL_SEC * 1000;
  if (s3) {
    url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: storage.s3.bucket, Key: key }), {
      expiresIn: URL_TTL_SEC,
    });
  } else {
    const exp = Math.floor(validUntil / 1000);
    url = `/media/${key}?exp=${exp}&sig=${signLocal(key, exp)}`;
  }

  if (urlCache.size > 5000) urlCache.clear();
  urlCache.set(key, { url, validUntil });
  return url;
}

export function signLocal(key: string, exp: number | string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(`${key}:${exp}`).digest('base64url');
}

export function checkLocalSignature(key: string, exp: unknown, sig: unknown): boolean {
  if (typeof exp !== 'string' || typeof sig !== 'string' || Number(exp) * 1000 < Date.now()) return false;
  const expected = Buffer.from(signLocal(key, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}
