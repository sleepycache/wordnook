// storage.js — single source of truth for all localStorage access

const KEY = 'cozyWordle';

const DEFAULTS = () => ({
  version: 1,
  wordle: {
    lastPlayedDate: null,
    guesses: [],
    completed: false,
    won: false,
    pendingGift: null,
  },
  stats: {
    currentStreak: 0,
    maxStreak: 0,
    totalWins: 0,
    totalPlays: 0,
    guessDistribution: [0, 0, 0, 0, 0, 0],
  },
  inventory: {
    ownedItems: [],
    equipped: { hat: null, top: null, bottom: null, shoes: null, accessory: null },
    roomLayout: [],
  },
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS();
    const data = JSON.parse(raw);
    // Merge with defaults to handle missing keys from old saves
    return deepMerge(DEFAULTS(), data);
  } catch {
    return DEFAULTS();
  }
}

function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save state:', e);
  }
}

function deepMerge(target, source) {
  const out = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] !== null && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      out[key] = deepMerge(target[key] ?? {}, source[key]);
    } else {
      out[key] = source[key];
    }
  }
  return out;
}

// Convenience getters/setters
export function getAll() { return load(); }
export function saveAll(state) { save(state); }

export function getWordle() { return load().wordle; }
export function saveWordle(wordleState) {
  const s = load(); s.wordle = wordleState; save(s);
}

export function getStats() { return load().stats; }
export function saveStats(statsState) {
  const s = load(); s.stats = statsState; save(s);
}

export function getInventory() { return load().inventory; }
export function saveInventory(inventoryState) {
  const s = load(); s.inventory = inventoryState; save(s);
}

export function clearPendingGift() {
  const s = load(); s.wordle.pendingGift = null; save(s);
}

export function debugReset() {
  localStorage.removeItem(KEY);
}
