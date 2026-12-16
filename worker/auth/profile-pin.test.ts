import { describe, expect, it } from 'vitest';
import { hashProfilePin, PROFILE_PIN_ITERATIONS, verifyProfilePin } from './profile-pin';

describe('profile PIN hashing', () => {
  it('stores a salted PBKDF2 hash and verifies the correct PIN', async () => {
    const encoded = await hashProfilePin('0427');
    const parts = encoded.split('$');

    expect(parts).toHaveLength(5);
    expect(parts[0]).toBe('pbkdf2-sha256');
    expect(parts[1]).toBe('v=1');
    expect(parts[2]).toBe(`i=${PROFILE_PIN_ITERATIONS}`);
    expect(parts[3]).not.toBe('');
    expect(parts[4]).not.toBe('');
    await expect(verifyProfilePin('0427', encoded)).resolves.toBe(true);
    await expect(verifyProfilePin('0428', encoded)).resolves.toBe(false);
  });

  it('uses a fresh salt for each profile PIN hash', async () => {
    const first = await hashProfilePin('0427');
    const second = await hashProfilePin('0427');
    expect(first).not.toBe(second);
  });

  it('rejects malformed PINs and does not trust malformed hashes', async () => {
    await expect(hashProfilePin('427')).rejects.toThrow(/4–8 digits/);
    await expect(hashProfilePin('１２３４')).rejects.toThrow(/4–8 digits/);
    await expect(verifyProfilePin('0427', 'not-a-hash')).resolves.toBe(false);
    await expect(verifyProfilePin('042', 'not-a-hash')).resolves.toBe(false);
  });
});
