import express, { type ErrorRequestHandler } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { closeLogger, logger } from './logger.js';
import { requestLogger } from './middleware/requestLogger.js';
import { initSocket } from './socket.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import conversationRoutes from './routes/conversations.js';
import aiRoutes from './routes/ai.js';
import gifRoutes from './routes/gifs.js';
import { uploadsRouter, mediaRouter } from './routes/uploads.js';
import { emailProvider, smsProvider } from './services/otp.js';

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);
const io = initSocket(server);
app.set('io', io);
app.set('trust proxy', 1); // correct client IPs for rate limiting behind nginx / a load balancer
app.use(requestLogger);

app.use(cors({ origin: config.clientOrigins, credentials: true }));
app.use(express.json({ limit: '100kb' }));

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.get('/api/health', (req, res) => res.json({ ok: true, storage: config.storage.driver }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/uploads', uploadsRouter);
app.use('/api/ai', aiRoutes);
app.use('/api/gifs', gifRoutes);
app.use('/media', mediaRouter);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built React app (npm run build in /client) – handy for ngrok / production
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(clientDist)) {
  const assetsDir = path.join(clientDist, 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir, { maxAge: '365d', immutable: true }));
  }
  app.use(express.static(clientDist, { maxAge: 0, etag: true }));
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Errors (Express 5 forwards rejected promises here automatically)
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Image is too large' });
    return;
  }
  const status: number = err?.status || 500;
  if (status >= 500) {
    logger.error('http.unhandled_error', {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status,
      userId: req.userId,
      err,
    });
  }
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
};
app.use(errorHandler);

mongoose.connection.on('disconnected', () => logger.warn('mongo.disconnected'));
mongoose.connection.on('reconnected', () => logger.info('mongo.reconnected'));
mongoose.connection.on('error', (err) => logger.error('mongo.error', { err }));

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('server.shutting_down', { signal });

  const forceExit = setTimeout(() => process.exit(1), 5000);
  forceExit.unref();

  try {
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (server.listening) {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
    await mongoose.disconnect();
    logger.info('server.stopped', { signal });
  } catch (err) {
    logger.error('server.shutdown_error', { signal, err });
  } finally {
    await closeLogger();
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('process.unhandled_rejection', { err: reason instanceof Error ? reason : new Error(String(reason)) });
});
process.on('uncaughtException', (err) => {
  logger.error('process.uncaught_exception', { err });
  void shutdown('uncaughtException');
});

async function start(): Promise<void> {
  await mongoose.connect(config.mongoUri);
  logger.info('mongo.connected');
  server.listen(config.port, () => {
    logger.info('server.started', {
      url: `http://localhost:${config.port}`,
      port: config.port,
      env: config.isProd ? 'production' : 'development',
      storageDriver: config.storage.driver,
      emailProvider: emailProvider() ?? 'console',
      smsProvider: smsProvider() ?? 'console',
      logLevel: config.logging.level,
      logDir: config.logging.dir,
    });
  });
}

start().catch(async (err: Error) => {
  logger.error('server.start_failed', { err });
  await closeLogger();
  process.exit(1);
});
