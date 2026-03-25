// utils.js — pure helper functions, no dependencies

const EPOCH = '2026-01-01';

/** Returns today's date as YYYY-MM-DD in UTC */
export function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

/** Returns how many days have elapsed since EPOCH (UTC) */
export function daysSinceEpoch() {
  const start = new Date(EPOCH).getTime();
  const now   = new Date(todayUTC()).getTime();
  return Math.floor((now - start) / 86400000);
}

/**
 * Weighted random pick from an object of { key: weight }.
 * Returns one key. All weights must be positive numbers.
 */
export function weightedRandom(weights) {
  const keys = Object.keys(weights);
  const total = keys.reduce((s, k) => s + weights[k], 0);
  let roll = Math.random() * total;
  for (const k of keys) {
    roll -= weights[k];
    if (roll <= 0) return k;
  }
  return keys[keys.length - 1]; // fallback
}

/** Returns a uniformly random element from an array */
export function randomPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Clamps a number between min and max */
export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Snap a value to the nearest multiple of gridSize */
export function snapToGrid(v, gridSize) {
  return Math.round(v / gridSize) * gridSize;
}
