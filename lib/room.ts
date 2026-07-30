/** Room codes, name hygiene, and the tiny bit of per-tab identity we keep. */

/** No O/0/I/1 — these get read aloud and typed on phones. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.replace(/[OIL]/g, '');
export const CODE_LENGTH = 4;

export function generateRoomCode(): string {
  const alphabet = CODE_ALPHABET;
  let out = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(CODE_LENGTH);
    crypto.getRandomValues(buf);
    for (let i = 0; i < CODE_LENGTH; i++) out += alphabet[buf[i] % alphabet.length];
  } else {
    for (let i = 0; i < CODE_LENGTH; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, CODE_LENGTH);
}

export function isValidCode(raw: string): boolean {
  const code = normalizeCode(raw);
  if (code.length !== CODE_LENGTH) return false;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return false;
  return true;
}

export const MAX_NAME_CHARS = 14;
export const MIN_MANAGERS = 2;
export const MAX_MANAGERS = 16;

/** Strip control characters, collapse whitespace, cap length. */
export function sanitizeName(raw: string): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_CHARS);
}

export function makeClientId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const ID_KEY = 'homunculus:clientId';

export function clientId(): string {
  if (typeof window === 'undefined') return 'ssr';
  let id = window.sessionStorage.getItem(ID_KEY);
  if (!id) {
    id = makeClientId();
    window.sessionStorage.setItem(ID_KEY, id);
  }
  return id;
}

export function hostKey(code: string): string {
  return `homunculus:host:${code}`;
}

export function nameKey(code: string): string {
  return `homunculus:name:${code}`;
}

export function rosterKey(code: string): string {
  return `homunculus:roster:${code}`;
}

export function snapshotKey(code: string): string {
  return `homunculus:snapshot:${code}`;
}
