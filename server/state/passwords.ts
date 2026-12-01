/**
 * PBKDF2-SHA256 password hashes, using WebCrypto only so the same code runs in
 * Cloudflare Workers/Durable Objects and Node. 100,000 iterations is the
 * maximum Cloudflare's WebCrypto accepts. Format:
 *   pbkdf2-sha256$<iterations>$<salt base64>$<hash base64>
 */
const ITERATIONS = 100_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
type Bytes = Uint8Array<ArrayBuffer>;

function fromBase64(value: string): Bytes {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derive(password: string, salt: Bytes, iterations: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Constant-time comparison of equal-length byte arrays. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hashPassword(password: string, iterations = ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

/** False for a wrong password or a malformed hash. Always performs a full derivation. */
export async function verifyPassword(password: string, encoded: string | undefined): Promise<boolean> {
  const [scheme, iterationsText, saltText, hashText] = (encoded ?? '').split('$');
  const iterations = Number(iterationsText);
  let salt: Bytes = new Uint8Array(16);
  let expected: Bytes = new Uint8Array(32);
  let valid = scheme === 'pbkdf2-sha256' && Number.isInteger(iterations) && iterations >= 10_000 && iterations <= ITERATIONS;
  try {
    if (valid) { salt = fromBase64(saltText); expected = fromBase64(hashText); }
  } catch { valid = false; }
  // Derive even when the stored hash is unusable, so timing does not reveal it.
  const actual = await derive(password, salt, valid ? iterations : ITERATIONS);
  return timingSafeEqual(actual, expected) && valid;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
