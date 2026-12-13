import type { NextFunction, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Types } from 'mongoose';
import { config } from '../config.js';
import { User, type UserDoc } from '../models/User.js';

export function signToken(userId: Types.ObjectId | string): string {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

export async function userFromToken(token: unknown): Promise<UserDoc | null> {
  if (typeof token !== 'string' || !token) return null;
  const payload = jwt.verify(token, config.jwtSecret);
  if (typeof payload === 'string' || !payload.sub) return null;
  return User.findById(payload.sub);
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: 'Not signed in' });
    return;
  }
  try {
    const user = await userFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    req.user = user;
    req.userId = String(user._id);
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}
