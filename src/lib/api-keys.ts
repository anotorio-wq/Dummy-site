import crypto from 'crypto';

export function generateApiKey(env: 'live' | 'test' = 'live'): {
  raw: string;
  hashed: string;
  prefix: string;
} {
  const random = crypto.randomBytes(32).toString('hex');
  const raw = `proveli_${env}_${random}`;
  const hashed = crypto.createHash('sha256').update(raw).digest('hex');
  const prefix = raw.slice(0, 16);
  return { raw, hashed, prefix };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function verifyApiKey(rawKey: string, storedHash: string): boolean {
  const hash = hashApiKey(rawKey);
  return crypto.timingSafeEqual(
    Buffer.from(hash, 'hex'),
    Buffer.from(storedHash, 'hex'),
  );
}
