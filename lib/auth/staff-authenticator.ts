import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { verify } from 'otplib';
import type { NooklieD1 } from '@/lib/database/d1';

const period = 30;

type Enrollment = {
  enrollment_id: string;
  secret_cipher: string;
  setup_expires_at: number;
  enabled_at: number | null;
  last_counter: number;
};

function encryptionKey() {
  const configured = process.env.MFA_ENCRYPTION_KEY ?? '';
  const key = /^[a-f0-9]{64}$/i.test(configured) ? Buffer.from(configured, 'hex') :
    /^[A-Za-z0-9+/_-]{43}=?$/.test(configured) ? Buffer.from(configured, 'base64') : null;
  if (key?.length !== 32) throw Error('Authenticator encryption is unavailable.');
  return key;
}

function associatedData(userId: string, enrollmentId: string) {
  return Buffer.from('nooklie-staff-totp:v1:' + userId + ':' + enrollmentId);
}

export function encryptStaffAuthenticator(secret: string, userId: string, enrollmentId: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce);
  cipher.setAAD(associatedData(userId, enrollmentId));
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64url');
}

export function staffAuthenticator(db: NooklieD1, userId: string) {
  return db.prepare(`SELECT enrollment_id,secret_cipher,setup_expires_at,enabled_at,last_counter
    FROM auth_staff_totp WHERE user_id=?`).bind(userId).first<Enrollment>();
}

export async function staffAuthenticatorCounter(enrollment: Enrollment, userId: string, token: unknown) {
  if (typeof token !== 'string' || !/^\d{6}$/.test(token)) return null;
  const encrypted = Buffer.from(enrollment.secret_cipher, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), encrypted.subarray(0, 12));
  decipher.setAAD(associatedData(userId, enrollment.enrollment_id));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  const secret = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]).toString('utf8');
  const epoch = Math.floor(Date.now() / 1000);
  const checked = await verify({ secret, token, epoch, period, epochTolerance: [period, 0] });
  if (!checked.valid || !('timeStep' in checked)) return null;
  const counter = checked.timeStep;
  return counter > enrollment.last_counter ? counter : null;
}
