import crypto from 'node:crypto';
import { normalizePhoneNumber } from '../shared/phone.ts';

export type OtpPurpose = 'password_reset' | 'phone_verify';

interface StoredOtpRecord {
  salt: string;
  digestHex: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  sendWindowStart: number;
  sendCount: number;
}

const OTP_SECRET =
  process.env.OTP_SECRET ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

const OTP_TTL_MS = 1000 * 60 * 10; // 10 minutes
const RESEND_COOLDOWN_MS = 1000 * 30; // 30 seconds
const RATE_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const MAX_SENDS_PER_WINDOW = 5;
const MAX_VERIFY_ATTEMPTS = 5;

const otpStore = new Map<string, StoredOtpRecord>();

function makeStoreKey(purpose: OtpPurpose, normalizedPhone: string): string {
  return `${purpose}:${normalizedPhone}`;
}

function hashOtp(code: string, salt: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${salt}:${code}`)
    .digest('hex');
}

export function maskMobileNumber(rawOrNormalized: string): string {
  const norm = normalizePhoneNumber(rawOrNormalized);
  if (norm.length <= 5) return norm;
  const start = norm.slice(0, 4);
  const end = norm.slice(-3);
  return `+${start} •••• ${end}`;
}

export interface SmsDispatchResult {
  deliveryMode: 'sms' | 'preview';
  smsProvider?: string;
  previewOtp?: string;
}

async function dispatchSmsViaGateway(
  normalizedPhone: string,
  code: string,
  purpose: OtpPurpose
): Promise<{ sent: boolean; provider?: string }> {
  const message =
    purpose === 'password_reset'
      ? `tasco verification code: ${code}. Use this code within 10 minutes to reset your password.`
      : `tasco verification code: ${code}. Use this code within 10 minutes to verify your mobile number.`;

  // 1. Text.lk (Sri Lanka SMS Gateway)
  const textLkToken = process.env.TEXT_LK_API_TOKEN?.trim();
  if (textLkToken) {
    const senderId = process.env.TEXT_LK_SENDER_ID?.trim() || 'tasco';
    const resp = await fetch('https://app.text.lk/api/v3/sms/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${textLkToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        recipient: normalizedPhone,
        sender_id: senderId,
        type: 'plain',
        message,
      }),
    });
    if (!resp.ok) {
      throw new Error('Unable to deliver SMS via Text.lk right now. Please try again.');
    }
    return { sent: true, provider: 'Text.lk' };
  }

  // 2. Notify.lk (Sri Lanka SMS Gateway)
  const notifyUserId = process.env.NOTIFY_LK_USER_ID?.trim();
  const notifyApiKey = process.env.NOTIFY_LK_API_KEY?.trim();
  if (notifyUserId && notifyApiKey) {
    const senderId = process.env.NOTIFY_LK_SENDER_ID?.trim() || 'NotifyDEMO';
    const params = new URLSearchParams({
      user_id: notifyUserId,
      api_key: notifyApiKey,
      sender_id: senderId,
      to: normalizedPhone,
      message,
    });
    const resp = await fetch(`https://app.notify.lk/api/v1/send?${params.toString()}`, {
      method: 'POST',
    });
    if (!resp.ok) {
      throw new Error('Unable to deliver SMS via Notify.lk right now. Please try again.');
    }
    return { sent: true, provider: 'Notify.lk' };
  }

  // 3. Twilio Programmable SMS
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  if (twilioSid && twilioAuth && twilioFrom) {
    const authHeader = Buffer.from(`${twilioSid}:${twilioAuth}`, 'utf8').toString('base64');
    const form = new URLSearchParams({
      To: normalizedPhone.startsWith('+') ? normalizedPhone : `+${normalizedPhone}`,
      From: twilioFrom,
      Body: message,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );
    if (!resp.ok) {
      throw new Error('Unable to deliver SMS via Twilio right now. Please try again.');
    }
    return { sent: true, provider: 'Twilio' };
  }

  return { sent: false };
}

export async function issueMobileOtp(
  rawPhone: string,
  purpose: OtpPurpose
): Promise<SmsDispatchResult & { expiresInSeconds: number; maskedPhone: string }> {
  const normalized = normalizePhoneNumber(rawPhone);
  if (!normalized || normalized.length < 9) {
    throw new Error('Please enter a valid mobile number');
  }

  const key = makeStoreKey(purpose, normalized);
  const now = Date.now();
  const existing = otpStore.get(key);

  if (existing) {
    const elapsedSinceSend = now - existing.lastSentAt;
    if (elapsedSinceSend < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsedSinceSend) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting another OTP`);
    }
    if (now - existing.sendWindowStart < RATE_WINDOW_MS && existing.sendCount >= MAX_SENDS_PER_WINDOW) {
      throw new Error('Too many OTP requests. Please try again in 15 minutes.');
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const digestHex = hashOtp(code, salt);

  const withinWindow = existing && now - existing.sendWindowStart < RATE_WINDOW_MS;
  otpStore.set(key, {
    salt,
    digestHex,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: now,
    sendWindowStart: withinWindow ? existing.sendWindowStart : now,
    sendCount: withinWindow ? existing.sendCount + 1 : 1,
  });

  const dispatch = await dispatchSmsViaGateway(normalized, code, purpose);
  const maskedPhone = maskMobileNumber(normalized);

  if (dispatch.sent) {
    return {
      deliveryMode: 'sms',
      smsProvider: dispatch.provider,
      expiresInSeconds: OTP_TTL_MS / 1000,
      maskedPhone,
    };
  }

  // Never send the code back to the caller on a public server
  if ((process.env.NODE_ENV === 'production' || 'Deno' in globalThis)) {
    otpStore.delete(key);
    throw new Error('SMS service is not set up yet. Please contact support.');
  }

  return {
    deliveryMode: 'preview',
    previewOtp: code,
    expiresInSeconds: OTP_TTL_MS / 1000,
    maskedPhone,
  };
}

export function verifyMobileOtp(rawPhone: string, code: string, purpose: OtpPurpose): boolean {
  const normalized = normalizePhoneNumber(rawPhone);
  const cleanedCode = code.replace(/\D/g, '');
  if (!normalized || cleanedCode.length !== 6) {
    throw new Error('Please enter the 6-digit OTP code');
  }

  const key = makeStoreKey(purpose, normalized);
  const record = otpStore.get(key);
  if (!record) {
    throw new Error('No active OTP found. Please request a new code.');
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(key);
    throw new Error('This OTP has expired. Please request a new code.');
  }
  if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(key);
    throw new Error('Too many incorrect OTP attempts. Please request a new code.');
  }

  const candidateHex = hashOtp(cleanedCode, record.salt);
  const expectedBuf = Buffer.from(record.digestHex, 'hex');
  const candidateBuf = Buffer.from(candidateHex, 'hex');
  const matches =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!matches) {
    record.attempts += 1;
    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpStore.delete(key);
      throw new Error('Too many incorrect OTP attempts. Please request a new code.');
    }
    throw new Error('Incorrect OTP code. Please check and try again.');
  }

  otpStore.delete(key);
  return true;
}
