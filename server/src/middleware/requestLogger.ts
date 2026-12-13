import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../logger.js';

const httpLog = logger.child({ module: 'http' });

function pickRequestId(req: Request): string {
  const incoming = req.header('x-request-id');
  if (incoming && incoming.length <= 64 && /^[\w.-]+$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = pickRequestId(req);
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startNs = process.hrtime.bigint();
  let logged = false;

  const logCompletion = (aborted: boolean) => {
    if (logged) return;
    logged = true;

    const durationMs = Number(((Number(process.hrtime.bigint() - startNs)) / 1e6).toFixed(2));
    const status = res.statusCode;
    const meta: Record<string, unknown> = {
      requestId,
      method: req.method,
      path: req.path,
      status,
      durationMs,
      ip: req.ip,
      userId: req.userId,
      userAgent: req.get('user-agent'),
    };
    const contentLength = res.getHeader('content-length');
    if (contentLength !== undefined) meta.contentLength = contentLength;
    if (aborted) meta.aborted = true;

    if (req.path === '/api/health' && status < 400) {
      httpLog.debug('http.health', meta);
    } else if (status >= 500) {
      httpLog.error('http.request', meta);
    } else if (status >= 400) {
      httpLog.warn('http.request', meta);
    } else {
      httpLog.info('http.request', meta);
    }
  };

  res.on('finish', () => logCompletion(false));
  res.on('close', () => {
    if (!res.writableFinished) logCompletion(true);
  });

  next();
}
