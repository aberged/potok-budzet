// Short random ids for categories, accounts, parties and recurring items. They
// stay when a name changes, so transactions keep pointing at what they were for.

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

export function newId(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

/** An id as data may hold one: 1 to 40 letters, digits, `_` or `-`. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value);
}
