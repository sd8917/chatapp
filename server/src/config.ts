import 'dotenv/config';

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const port = Number(env.PORT || 5000);

const DEV_SECRET = 'dev-insecure-secret-change-me';
if (isProd && (!env.JWT_SECRET || env.JWT_SECRET === DEV_SECRET)) {
  throw new Error('JWT_SECRET must be set to a strong value in production');
}

const storageDriver = (env.STORAGE_DRIVER || (env.S3_BUCKET ? 's3' : 'local')).toLowerCase();

const logLevel = (env.LOG_LEVEL || (isProd ? 'info' : 'debug')).toLowerCase();
const logDir = env.LOG_DIR || 'logs';
const logFormat = (env.LOG_FORMAT || (isProd ? 'json' : 'pretty')).toLowerCase();

export const config = {
  isProd,
  port,
  mongoUri: env.MONGO_URI || 'mongodb://127.0.0.1:27017/chatapp',
  jwtSecret: env.JWT_SECRET || DEV_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  defaultCountry: env.DEFAULT_COUNTRY || 'IN',

  logging: {
    level: logLevel,
    dir: logDir,
    format: logFormat === 'json' ? 'json' : 'pretty',
    maxFileBytes: Number(env.LOG_MAX_BYTES || 10 * 1024 * 1024),
    maxFiles: Math.max(1, Number(env.LOG_MAX_FILES || 5)),
  },

  otp: {
    ttlMs: 5 * 60 * 1000,
    resendCooldownMs: 30 * 1000,
    maxAttempts: 5,
  },

  // AI custom moments (Gemini). Only the emails listed in AI_MOMENT_EMAILS can generate them.
  gemini: {
    apiKey: env.GEMINI_API_KEY || '',
    model: env.GEMINI_MODEL || 'gemini-2.5-flash',
    allowedEmails: (env.AI_MOMENT_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    generationsPerHour: Number(env.AI_MOMENTS_PER_HOUR || 20),
  },
  // GIF and sticker search (KLIPY, free key from https://partner.klipy.com). Leave empty to hide GIF search.
  klipy: {
    apiKey: env.KLIPY_API_KEY || '',
    /** How long search results are reused, so a testing key (100 requests/hour) goes further. */
    cacheMs: Number(env.KLIPY_CACHE_MINUTES || 30) * 60 * 1000,
  },

  // Free: 300 emails/day, no credit card, no domain needed (verify one sender email). https://www.brevo.com
  brevo: {
    apiKey: env.BREVO_API_KEY,
    senderEmail: env.BREVO_SENDER_EMAIL,
    senderName: env.BREVO_SENDER_NAME || 'Chat App',
  },

  smtp: {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM || 'Chat App <no-reply@example.com>',
  },

  twilio: {
    sid: env.TWILIO_ACCOUNT_SID,
    token: env.TWILIO_AUTH_TOKEN,
    from: env.TWILIO_FROM,
  },

  storage: {
    driver: storageDriver,
    maxImageBytes: Number(env.MAX_IMAGE_MB || 10) * 1024 * 1024,
    localDir: env.LOCAL_UPLOAD_DIR || 'uploads',
    s3: {
      bucket: env.S3_BUCKET,
      region: env.S3_REGION || 'ap-south-1',
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      publicBaseUrl: (env.S3_PUBLIC_BASE_URL || '').replace(/\/$/, ''),
    },
  },
};

if (config.storage.driver === 's3' && !config.storage.s3.bucket) {
  throw new Error('STORAGE_DRIVER=s3 requires S3_BUCKET');
}
