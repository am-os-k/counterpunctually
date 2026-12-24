// The personal code: 24 letters and digits that open your synced progress. No name, no password.
//
// 23 characters are random (115 bits, far too many to guess) and the last one catches typing mistakes.
// The code itself never leaves the device. Two things are made from it: the name of your copy on the
// server, and the key that encrypts it. So the server can't read what it keeps.

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O and U, which are easy to misread

const checkLetter = (code) => LETTERS[[...code].reduce((sum, c) => (sum * 3 + LETTERS.indexOf(c)) % 32, 7)];

// 23 or more unpredictable bytes -> a code.
export function codeFrom(random) {
  const code = [...random.slice(0, 23)].map((n) => LETTERS[n % 32]).join('');
  return code + checkLetter(code);
}

export const makeCode = () => codeFrom(crypto.getRandomValues(new Uint8Array(23)));

// What someone typed -> the code, or null when it can't be right.
export function readCode(text) {
  const code = text.toUpperCase().replace(/[\s-]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1');
  if (code.length !== 24 || [...code].some((c) => !LETTERS.includes(c))) return null;
  return checkLetter(code.slice(0, 23)) === code[23] ? code : null;
}

export const showCode = (code) => code.match(/.{4}/g).join('-');

const bytes = (text) => new TextEncoder().encode(text);
const toBase64 = (data) => { let s = ''; for (const b of data) s += String.fromCharCode(b); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

// Everything that is made from a code: { id, seal(text), open(data) }
export async function openCode(code) {
  const base = await crypto.subtle.importKey('raw', bytes(code), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const recipe = (use) => ({ name: 'HKDF', hash: 'SHA-256', salt: bytes('counterpunctually'), info: bytes(use) });
  const id = [...new Uint8Array(await crypto.subtle.deriveBits(recipe('id'), base, 128))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.deriveKey(recipe('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return {
    id,
    async seal(text) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(text)));
      return toBase64(new Uint8Array([...iv, ...sealed]));
    },
    async open(data) {
      const all = fromBase64(data);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)));
    },
  };
}
