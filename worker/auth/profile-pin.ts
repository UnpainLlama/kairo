const FORMAT = 'pbkdf2-sha256';
const VERSION = 1;
export const PROFILE_PIN_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const PIN_PATTERN = /^[0-9]{4,8}$/;

export async function hashProfilePin(pin: string): Promise<string> {
  if (!PIN_PATTERN.test(pin)) throw new RangeError('Profile PIN must contain 4–8 digits.');
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await derive(pin, salt);
  return [FORMAT, `v=${VERSION}`, `i=${PROFILE_PIN_ITERATIONS}`, encodeBase64Url(salt), encodeBase64Url(derived)].join('$');
}

export async function verifyProfilePin(pin: string, encodedHash: string): Promise<boolean> {
  if (typeof pin !== 'string' || !PIN_PATTERN.test(pin) || typeof encodedHash !== 'string') return false;
  const parts = encodedHash.split('$');
  if (parts.length !== 5 || parts[0] !== FORMAT || parts[1] !== `v=${VERSION}` ||
      parts[2] !== `i=${PROFILE_PIN_ITERATIONS}`) return false;
  const salt = decodeBase64Url(parts[3]);
  const expected = decodeBase64Url(parts[4]);
  if (!salt || salt.length !== SALT_BYTES || !expected || expected.length !== HASH_BYTES) return false;
  return constantTimeEqual(await derive(pin, salt), expected);
}

async function derive(pin: string, salt: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PROFILE_PIN_ITERATIONS },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return encodeBase64Url(bytes) === value ? bytes : null;
  } catch { return null; }
}
