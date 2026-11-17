import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM encryption for users' API keys at rest.
 *
 * Format: "v1:" + base64(iv[12] | authTag[16] | ciphertext). The version prefix
 * leaves room to rotate algorithms or secrets later. GCM authenticates the data,
 * so a tampered ciphertext (or the wrong secret) fails to decrypt instead of
 * returning garbage.
 */
const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class KeyCrypto {
  private readonly key: Buffer;

  constructor(secret: string) {
    // Derive a fixed 32-byte key from the configured secret.
    this.key = createHash('sha256').update(`kyd-byok:${secret}`).digest();
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${VERSION}:${Buffer.concat([iv, tag, ciphertext]).toString('base64')}`;
  }

  /** Returns null when the value can't be decrypted (wrong secret, tampering, bad format). */
  decrypt(stored: string): string | null {
    const [version, payload] = stored.split(':', 2);
    if (version !== VERSION || !payload) return null;
    try {
      const raw = Buffer.from(payload, 'base64');
      const iv = raw.subarray(0, IV_BYTES);
      const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
      const ciphertext = raw.subarray(IV_BYTES + TAG_BYTES);
      const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}

/** "sk-proj-abc123xyz" -> "3xyz": all that's ever shown back to the user. */
export function lastFour(key: string): string {
  return key.trim().slice(-4);
}
