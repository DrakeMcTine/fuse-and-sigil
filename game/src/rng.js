// Deterministic mulberry32 PRNG seeded from alphanumeric strings (e.g., "SIGIL-4821").

function hashString(str) {
  const s = String(str ?? 'SIGIL-4821').toUpperCase();
  let h1 = 0xdeadbeef ^ s.length;
  let h2 = 0x41c6ce57 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

function mulberry32(seedInt) {
  let state = seedInt >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sanitizeSeed(raw) {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'SIGIL-4821';
}

export function randomSeedString() {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `SIGIL-${digits}`;
}

function buildRNGInstance(seedLabel, rawHashKey) {
  const seedInt = hashString(rawHashKey);
  const gen = mulberry32(seedInt);

  return {
    seed: seedLabel,
    rawKey: rawHashKey,
    seedInt,

    next() {
      return gen();
    },

    range(min, max) {
      return min + (max - min) * gen();
    },

    int(min, max) {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      if (hi <= lo) return lo;
      return lo + Math.floor(gen() * (hi - lo + 1));
    },

    pick(arr) {
      if (!arr || arr.length === 0) return undefined;
      return arr[Math.floor(gen() * arr.length)];
    },

    chance(prob) {
      return gen() < prob;
    },

    deriveSeed(roomIndex, salt = '') {
      const fullKey = `${seedLabel}::R${roomIndex}${salt ? `::${salt}` : ''}`;
      return createRNGFromRawKey(fullKey, seedLabel);
    },
  };
}

// Hash the FULL raw key directly without sanitizeSeed truncation or colon-stripping.
export function createRNGFromRawKey(rawKey, displaySeed = null) {
  const fullKey = String(rawKey ?? 'SIGIL-4821').toUpperCase();
  return buildRNGInstance(displaySeed !== null ? displaySeed : fullKey, fullKey);
}

export function createRNG(seedString) {
  const seed = sanitizeSeed(seedString);
  return buildRNGInstance(seed, seed);
}
