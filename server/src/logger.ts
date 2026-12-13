import fs from 'fs';
import path from 'path';
import { config } from './config.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED_KEYS = new Set([
  'password',
  'pass',
  'token',
  'secret',
  'jwtsecret',
  'authorization',
  'cookie',
  'awssecretaccesskey',
  'apikey',
  'code',
]);

function normalizeLevel(raw: string): LogLevel {
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') return raw;
  return 'info';
}

const minLevel = LEVEL_PRIORITY[normalizeLevel(config.logging.level)];

function sanitizeValue(value: unknown, seen = new WeakSet<object>(), depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();

  if (value instanceof Error) {
    const errObj: Record<string, unknown> = {
      name: value.name,
      message: value.message,
    };
    const withMeta = value as Error & { code?: unknown; status?: unknown };
    if (withMeta.code !== undefined) errObj.code = withMeta.code;
    if (withMeta.status !== undefined) errObj.status = withMeta.status;
    if (value.stack) errObj.stack = value.stack;
    return errObj;
  }

  if (typeof value !== 'object') return String(value);
  if (seen.has(value)) return '[Circular]';
  if (depth >= 5) return '[MaxDepth]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else if (val !== undefined) {
      out[key] = sanitizeValue(val, seen, depth + 1);
    }
  }
  return out;
}

class RotatingFileWriter {
  private readonly filePath: string;
  private readonly maxBytes: number;
  private readonly maxFiles: number;
  private stream: fs.WriteStream | null = null;
  private currentBytes = 0;
  private disabled = false;

  constructor(filePath: string, maxBytes: number, maxFiles: number) {
    this.filePath = filePath;
    this.maxBytes = maxBytes;
    this.maxFiles = maxFiles;
    this.openStream();
  }

  private openStream(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      if (fs.existsSync(this.filePath)) {
        this.currentBytes = fs.statSync(this.filePath).size;
      } else {
        this.currentBytes = 0;
      }
      this.stream = fs.createWriteStream(this.filePath, { flags: 'a', encoding: 'utf8' });
      this.stream.on('error', () => {
        this.disabled = true;
        this.stream = null;
      });
    } catch {
      this.disabled = true;
      this.stream = null;
    }
  }

  private rotate(): void {
    try {
      this.stream?.end();
      this.stream = null;

      for (let i = this.maxFiles - 1; i >= 1; i -= 1) {
        const src = i === 1 ? this.filePath : `${this.filePath}.${i - 1}`;
        const dst = `${this.filePath}.${i}`;
        if (fs.existsSync(src)) {
          fs.renameSync(src, dst);
        }
      }
    } catch {
      // Ignore rotation failures so application logging remains non-fatal
    } finally {
      this.openStream();
    }
  }

  write(line: string): void {
    if (this.disabled || !this.stream) return;
    const byteLen = Buffer.byteLength(line, 'utf8');
    if (this.maxBytes > 0 && this.currentBytes + byteLen > this.maxBytes) {
      this.rotate();
    }
    if (this.stream && !this.disabled) {
      this.stream.write(line);
      this.currentBytes += byteLen;
    }
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.stream) {
        resolve();
        return;
      }
      const s = this.stream;
      this.stream = null;
      s.end(() => resolve());
    });
  }
}

const resolvedLogDir = path.resolve(process.cwd(), config.logging.dir);
const appLogWriter = new RotatingFileWriter(
  path.join(resolvedLogDir, 'app.log'),
  config.logging.maxFileBytes,
  config.logging.maxFiles
);
const errorLogWriter = new RotatingFileWriter(
  path.join(resolvedLogDir, 'error.log'),
  config.logging.maxFileBytes,
  config.logging.maxFiles
);

function formatPretty(record: Record<string, unknown>): string {
  const { ts, level, msg, pid: _pid, ...rest } = record;
  const metaKeys = Object.keys(rest);
  const meta = metaKeys.length > 0 ? ` ${JSON.stringify(rest)}` : '';
  return `[${ts}] ${String(level).toUpperCase().padEnd(5)} ${msg}${meta}\n`;
}

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
  child(bindings: Record<string, unknown>): Logger;
}

function createLogger(bindings: Record<string, unknown> = {}): Logger {
  const write = (level: LogLevel, msg: string, meta?: Record<string, unknown>) => {
    if (LEVEL_PRIORITY[level] < minLevel) return;

    const cleanBindings = sanitizeValue(bindings) as Record<string, unknown>;
    const cleanMeta = meta ? (sanitizeValue(meta) as Record<string, unknown>) : {};
    const record: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level,
      pid: process.pid,
      msg,
      ...cleanBindings,
      ...cleanMeta,
    };

    const jsonLine = `${JSON.stringify(record)}\n`;
    const consoleLine = config.logging.format === 'pretty' ? formatPretty(record) : jsonLine;

    if (level === 'error') {
      process.stderr.write(consoleLine);
      errorLogWriter.write(jsonLine);
    } else {
      process.stdout.write(consoleLine);
    }
    appLogWriter.write(jsonLine);
  };

  return {
    debug: (msg, meta) => write('debug', msg, meta),
    info: (msg, meta) => write('info', msg, meta),
    warn: (msg, meta) => write('warn', msg, meta),
    error: (msg, meta) => write('error', msg, meta),
    child: (extra) => createLogger({ ...bindings, ...extra }),
  };
}

export const logger = createLogger();

export async function closeLogger(): Promise<void> {
  await Promise.all([appLogWriter.close(), errorLogWriter.close()]);
}
