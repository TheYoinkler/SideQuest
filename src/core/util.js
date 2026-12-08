// Small, dependency-free helpers shared by the hub (Node) and the browser.

export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

// Deterministic PRNG so seeded demo data looks the same every time.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export function uid(prefix, rng = Math.random, len = 8) {
  let s = '';
  for (let i = 0; i < len; i++) s += ID_ALPHABET[Math.floor(rng() * ID_ALPHABET.length)];
  return prefix ? `${prefix}-${s}` : s;
}

// Codes people read aloud or type: no 0/O, 1/I/L.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeCode(len, rng = Math.random) {
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return s;
}

export function pick(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randInt(min, max, rng = Math.random) {
  return Math.floor(min + rng() * (max - min + 1));
}

export function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'Someone';
}

export function deepClone(o) {
  return JSON.parse(JSON.stringify(o));
}
