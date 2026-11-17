import { describe, expect, it } from 'vitest';
import { KeyCrypto, lastFour } from './key-crypto';

const SECRET = 'a-test-secret-that-is-at-least-32-characters-long';

describe('KeyCrypto', () => {
  it('round-trips a key', () => {
    const crypto = new KeyCrypto(SECRET);
    const stored = crypto.encrypt('sk-proj-super-secret-key-1234');
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain('super-secret');
    expect(crypto.decrypt(stored)).toBe('sk-proj-super-secret-key-1234');
  });

  it('uses a fresh IV every time (same key, different ciphertext)', () => {
    const crypto = new KeyCrypto(SECRET);
    expect(crypto.encrypt('same')).not.toBe(crypto.encrypt('same'));
  });

  it('refuses to decrypt with a different secret', () => {
    const stored = new KeyCrypto(SECRET).encrypt('sk-123456789');
    expect(new KeyCrypto(`${SECRET}-rotated`).decrypt(stored)).toBeNull();
  });

  it('detects tampering', () => {
    const crypto = new KeyCrypto(SECRET);
    const stored = crypto.encrypt('sk-123456789');
    const bytes = Buffer.from(stored.slice(3), 'base64');
    bytes[bytes.length - 1]! ^= 0xff;
    expect(crypto.decrypt(`v1:${bytes.toString('base64')}`)).toBeNull();
  });

  it('rejects unknown formats', () => {
    expect(new KeyCrypto(SECRET).decrypt('plaintext-key')).toBeNull();
  });

  it('shows only the last four characters', () => {
    expect(lastFour('  sk-proj-abc123xyz  ')).toBe('3xyz');
  });
});
