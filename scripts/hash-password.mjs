// Creates the ADMIN_PASSWORD_HASH value for the admin login. The password is
// read without echo and never written anywhere; only the hash is printed.
//   npm run admin:hash-password
import { createInterface } from 'node:readline';
import { webcrypto } from 'node:crypto';

function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Print the prompt, but not the typed characters.
    rl._writeToOutput = (text) => { if (text.includes(question)) process.stdout.write(text); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

const password = await ask('סיסמה חדשה לאדמין: ');
const again = await ask('הקלידו שוב: ');
if (password !== again) { console.error('הסיסמאות אינן זהות.'); process.exit(1); }
if (password.length < 12) { console.error('נא לבחור סיסמה באורך 12 תווים לפחות.'); process.exit(1); }

const iterations = 100000;
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = new Uint8Array(await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
console.log(['', 'ADMIN_PASSWORD_HASH=' + ['pbkdf2-sha256', iterations, b64(salt), b64(bits)].join('$')].join('\n'));
