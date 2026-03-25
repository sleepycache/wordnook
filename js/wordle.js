// wordle.js — daily word selection, guess validation, color feedback

import * as Storage from './storage.js';
import { todayUTC, daysSinceEpoch } from './utils.js';

let wordList = [];
let validGuesses = new Set();

export async function init(words, guesses) {
  wordList = words.map(w => w.toLowerCase().trim()).filter(w => w.length === 5);
  // Valid guesses = answer pool + extra guesses list
  validGuesses = new Set([...wordList, ...guesses.map(w => w.toLowerCase().trim())]);
}

/** The word for today, derived deterministically from the date */
export function getDailyWord() {
  const idx = daysSinceEpoch() % wordList.length;
  return wordList[idx];
}

/**
 * Check if today's puzzle state needs a reset.
 * If the last played date differs from today, clear puzzle state.
 */
export function checkDayReset() {
  const today = todayUTC();
  const wordle = Storage.getWordle();
  if (wordle.lastPlayedDate !== today) {
    Storage.saveWordle({
      lastPlayedDate: today,
      guesses: [],
      completed: false,
      won: false,
      pendingGift: null,
    });
    return true; // was reset
  }
  return false;
}

/** Returns true if the word is in the valid guess dictionary */
export function isValidWord(word) {
  return validGuesses.has(word.toLowerCase());
}

/**
 * Score a guess against the target.
 * Returns array of 5 objects: { letter, result }
 * result is one of: 'correct' | 'present' | 'absent'
 */
export function scoreGuess(guess, target) {
  guess  = guess.toLowerCase();
  target = target.toLowerCase();

  const result = Array(5).fill(null).map((_, i) => ({
    letter: guess[i],
    result: 'absent',
  }));

  // Track unmatched target letters for 'present' detection
  const targetRemaining = target.split('');

  // Pass 1: mark correct (green)
  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i].result = 'correct';
      targetRemaining[i] = null; // consumed
    }
  }

  // Pass 2: mark present (yellow) — only for letters not already correct
  for (let i = 0; i < 5; i++) {
    if (result[i].result === 'correct') continue;
    const j = targetRemaining.indexOf(guess[i]);
    if (j !== -1) {
      result[i].result = 'present';
      targetRemaining[j] = null; // consume so we don't double-count
    }
  }

  return result;
}

/**
 * Submit a guess. Returns:
 *   { ok: false, error: string }  if invalid
 *   { ok: true, score, won, gameOver } if accepted
 */
export function submitGuess(guess, target) {
  guess = guess.toLowerCase().trim();

  if (guess.length !== 5) return { ok: false, error: 'Word must be 5 letters.' };
  if (!isValidWord(guess))  return { ok: false, error: 'Not a valid word.' };

  const wordle = Storage.getWordle();
  if (wordle.completed) return { ok: false, error: 'Puzzle already complete.' };

  const score    = scoreGuess(guess, target);
  const won      = score.every(s => s.result === 'correct');
  const newGuesses = [...wordle.guesses, guess];
  const gameOver = won || newGuesses.length >= 6;

  // Persist state
  const stats = Storage.getStats();

  const updatedWordle = {
    ...wordle,
    guesses: newGuesses,
    completed: gameOver,
    won,
  };

  if (gameOver) {
    updatedWordle.lastPlayedDate = todayUTC();
    // Update stats
    stats.totalPlays++;
    if (won) {
      stats.totalWins++;
      stats.currentStreak++;
      stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
      stats.guessDistribution[newGuesses.length - 1]++;
      updatedWordle.pendingGift = true; // triggers gift box
    } else {
      stats.currentStreak = 0;
    }
    Storage.saveStats(stats);
  }

  Storage.saveWordle(updatedWordle);

  return { ok: true, score, won, gameOver, guessCount: newGuesses.length };
}

/** Returns the keyboard letter state map based on all guesses so far */
export function getKeyboardState(guesses, target) {
  const state = {}; // letter → 'correct' | 'present' | 'absent'
  for (const guess of guesses) {
    const scored = scoreGuess(guess, target);
    for (const { letter, result } of scored) {
      // Don't downgrade a letter from correct → present/absent
      if (state[letter] === 'correct') continue;
      if (state[letter] === 'present' && result === 'absent') continue;
      state[letter] = result;
    }
  }
  return state;
}
