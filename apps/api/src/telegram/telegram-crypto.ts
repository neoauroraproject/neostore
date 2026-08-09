import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

function tokenKey() {
  const secret = process.env.TELEGRAM_TOKEN_KEY || process.env.JWT_SECRET || 'dev-secret-change-me';
  return createHash('sha256').update(secret).digest();
}

/** Encrypt bot token for at-rest storage. Format: v1:ivHex:cipherHex */
export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${Buffer.concat([enc, tag]).toString('hex')}`;
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.startsWith('enc:')) return null; // legacy masked — not recoverable
  if (!stored.startsWith('v1:')) return stored; // plaintext legacy during migrate
  const [, ivHex, dataHex] = stored.split(':');
  if (!ivHex || !dataHex) return null;
  const buf = Buffer.from(dataHex, 'hex');
  const iv = Buffer.from(ivHex, 'hex');
  const tag = buf.subarray(buf.length - 16);
  const data = buf.subarray(0, buf.length - 16);
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export async function telegramApi(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok?: boolean; description?: string; result?: unknown };
  if (!res.ok || !json.ok) {
    throw new Error(json.description || `Telegram API ${method} failed`);
  }
  return json.result;
}
