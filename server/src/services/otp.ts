import crypto from 'crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { logger } from '../logger.js';
import { Otp } from '../models/Otp.js';
import type { Identifier } from './identifier.js';

const otpLog = logger.child({ module: 'otp' });

export type OtpChannel = 'email' | 'sms' | 'console';

const hashCode = (identifier: string, code: string): string =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${identifier}:${code}`).digest('hex');

let mailer: Transporter | null = null;
function getMailer(): Transporter | null {
  if (!config.smtp.host) return null;
  mailer ??= nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return mailer;
}

async function sendSms(to: string, body: string): Promise<void> {
  const { sid, token, from } = config.twilio;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from ?? '', Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio error ${res.status}: ${await res.text()}`);
}

const emailText = (code: string) => `Your Chat App verification code is ${code}. It expires in 5 minutes.`;
const emailHtml = (code: string) =>
  `<div style="font-family:Arial,sans-serif;max-width:420px">
     <p>Your Chat App verification code is</p>
     <p style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:12px 0">${code}</p>
     <p style="color:#666">It expires in 5 minutes. If you didn't try to sign in, you can ignore this email.</p>
   </div>`;

/** Brevo transactional email API (free plan: 300 emails/day). */
async function sendWithBrevo(to: string, code: string): Promise<void> {
  const { apiKey, senderEmail, senderName } = config.brevo;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey!, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: senderEmail, name: senderName },
      to: [{ email: to }],
      subject: `${code} is your verification code`,
      textContent: emailText(code),
      htmlContent: emailHtml(code),
    }),
  });
  if (!res.ok) throw new Error(`Brevo error ${res.status}: ${await res.text()}`);
}

export const emailProvider = (): 'brevo' | 'smtp' | null =>
  config.brevo.apiKey && config.brevo.senderEmail ? 'brevo' : config.smtp.host ? 'smtp' : null;

export const smsProvider = (): 'twilio' | null =>
  config.twilio.sid && config.twilio.token && config.twilio.from ? 'twilio' : null;

/** Sends the code and returns which channel was used. */
async function deliver(id: Identifier, code: string): Promise<OtpChannel> {
  try {
    if (id.type === 'email') {
      const provider = emailProvider();
      if (provider === 'brevo') {
        await sendWithBrevo(id.value, code);
        otpLog.info('otp.sent', { channel: 'email', provider: 'brevo' });
        return 'email';
      }
      if (provider === 'smtp') {
        await getMailer()!.sendMail({
          from: config.smtp.from,
          to: id.value,
          subject: `${code} is your verification code`,
          text: emailText(code),
          html: emailHtml(code),
        });
        otpLog.info('otp.sent', { channel: 'email', provider: 'smtp' });
        return 'email';
      }
    } else if (smsProvider()) {
      await sendSms(id.value, `Your Chat App verification code is ${code}. It expires in 5 minutes.`);
      otpLog.info('otp.sent', { channel: 'sms', provider: 'twilio' });
      return 'sms';
    }
  } catch (err) {
    otpLog.error('otp.delivery_failed', { identifierType: id.type, err });
    throw new HttpError("We couldn't send the code right now. Please try again in a minute.", 502);
  }

  // Development fallback: nothing configured, print it.
  otpLog.info('otp.sent', { channel: 'console', identifierType: id.type });
  if (!config.isProd) console.log(`\n🔐  OTP for ${id.value}: ${code}\n`);
  return 'console';
}

export async function requestOtp(id: Identifier): Promise<{ channel: OtpChannel; code: string }> {
  const existing = await Otp.findOne({ identifier: id.value });
  if (existing && Date.now() - existing.updatedAt.getTime() < config.otp.resendCooldownMs) {
    throw new HttpError('Please wait a few seconds before requesting another code', 429);
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await Otp.findOneAndUpdate(
    { identifier: id.value },
    {
      codeHash: hashCode(id.value, code),
      attempts: 0,
      expiresAt: new Date(Date.now() + config.otp.ttlMs),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  let channel: OtpChannel;
  try {
    channel = await deliver(id, code);
  } catch (err) {
    await Otp.deleteOne({ identifier: id.value }); // let the user retry immediately
    throw err;
  }
  return { channel, code };
}

export async function verifyOtp(id: Identifier, code: unknown): Promise<void> {
  const otp = await Otp.findOne({ identifier: id.value });
  if (!otp || otp.expiresAt < new Date()) throw new HttpError('Code expired. Please request a new one.');
  if (otp.attempts >= config.otp.maxAttempts) {
    await otp.deleteOne();
    throw new HttpError('Too many wrong attempts. Please request a new code.', 429);
  }

  const expected = Buffer.from(otp.codeHash, 'hex');
  const actual = Buffer.from(hashCode(id.value, String(code ?? '').trim()), 'hex');
  if (!crypto.timingSafeEqual(expected, actual)) {
    otp.attempts += 1;
    await otp.save();
    throw new HttpError('Incorrect code');
  }

  await otp.deleteOne();
}
