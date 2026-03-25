// main.js — bootstrap, data loading, tab routing, wordle UI, gift box UI

import * as Storage   from './storage.js';
import * as Wordle    from './wordle.js';
import * as Reward    from './reward.js';
import * as Avatar    from './avatar.js';
import * as Room      from './room.js';
import * as Inventory from './inventory.js';
import * as Animator  from './animator.js';

// ─── Module-level wearables cache (needed by animator palette) ───────────────

let _wearables = [];

function syncAnimatorPalette() {
  Animator.setPalette(Storage.getInventory().equipped, _wearables);
}

// ─── Data loading ────────────────────────────────────────────────────────────

async function loadJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

async function bootstrap() {
  const [words, validGuesses, wearables, furniture, lootTable] = await Promise.all([
    loadJSON('data/words.json'),
    loadJSON('data/valid-guesses.json'),
    loadJSON('data/wearables.json'),
    loadJSON('data/furniture.json'),
    loadJSON('data/loot-tables.json'),
  ]);

  // Cache wearables for palette syncing
  _wearables = wearables;

  // Init all modules
  Wordle.init(words, validGuesses);
  Reward.init(lootTable, wearables, furniture);
  Avatar.init(wearables);
  Room.init(furniture);
  Inventory.init(wearables, furniture);

  // Preload sprites
  await Promise.all([Avatar.preloadAll(), Room.preloadAll()]);

  // Check if a new day started (resets puzzle state)
  Wordle.checkDayReset();

  // Check for pending gift from a previous session
  const wordleState = Storage.getWordle();
  if (wordleState.pendingGift) {
    const item = Reward.rollGift();
    showGiftModal(item);
  }

  // Init UI
  initTabs();
  await initWordle();
  initWardrobe();
  initRoom();
  initCollection();
  showTab('wordle');

  document.getElementById('loading').style.display = 'none';
  document.getElementById('app').style.display    = 'flex';
}

// ─── Tab routing ─────────────────────────────────────────────────────────────

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });
}

function showTab(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
  document.querySelector(`.tab-btn[data-tab="${name}"]`).classList.add('active');

  // Re-render canvases when switching to those tabs
  if (name === 'wordle') {
    Animator.setBackground((ctx, w, h) => Room.renderSync(ctx, w, h));
    Animator.refreshAvatar();
    syncAnimatorPalette();
  }
  if (name === 'wardrobe') {
    Avatar.render(document.getElementById('avatar-canvas'));
    renderWardrobeItems();
  }
  if (name === 'room') {
    Room.render(document.getElementById('room-canvas'));
    renderRoomTray();
  }
  if (name === 'collection') {
    renderCollection();
  }
}

// ─── Wordle UI ────────────────────────────────────────────────────────────────

const ROWS = 6;
const COLS = 5;
let currentInput = '';
let wordleTarget = '';

async function initWordle() {
  wordleTarget = Wordle.getDailyWord();
  buildGrid();
  buildKeyboard();

  // Start the room+avatar strip
  const roomCanvas = document.getElementById('wordle-room-canvas');
  await Animator.init(roomCanvas);
  Animator.setBackground((ctx, w, h) => Room.renderSync(ctx, w, h));
  syncAnimatorPalette();

  restoreGuesses();

  const wordle = Storage.getWordle();
  if (wordle.completed) {
    setWordleMessage(wordle.won
      ? `You got it! The word was "${wordleTarget.toUpperCase()}".`
      : `Out of guesses! The word was "${wordleTarget.toUpperCase()}".`
    );
    Animator.react(wordle.won ? 'win' : 'loss');
    lockInput();
  }

  document.addEventListener('keydown', onPhysicalKey);
}

function buildGrid() {
  const grid = document.getElementById('wordle-grid');
  grid.innerHTML = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      tile.id = `tile-${r}-${c}`;
      grid.appendChild(tile);
    }
  }
}

function restoreGuesses() {
  const { guesses } = Storage.getWordle();
  const kbState     = Wordle.getKeyboardState(guesses, wordleTarget);
  guesses.forEach((guess, row) => {
    const scored = Wordle.scoreGuess(guess, wordleTarget);
    scored.forEach(({ letter, result }, col) => {
      const tile = document.getElementById(`tile-${row}-${col}`);
      tile.textContent = letter.toUpperCase();
      tile.classList.add('revealed', result);
    });
  });
  applyKeyboardState(kbState);
}

function buildKeyboard() {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const kb   = document.getElementById('keyboard');
  kb.innerHTML = '';

  rows.forEach((row, ri) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';

    if (ri === 2) {
      rowEl.appendChild(makeKey('Enter', 'key-wide', () => submitWord()));
    }

    for (const ch of row) {
      rowEl.appendChild(makeKey(ch.toUpperCase(), 'key-letter', () => typeLetter(ch)));
    }

    if (ri === 2) {
      rowEl.appendChild(makeKey('⌫', 'key-wide', () => deleteLetter()));
    }

    kb.appendChild(rowEl);
  });
}

function makeKey(label, cls, handler) {
  const btn = document.createElement('button');
  btn.className = `key ${cls}`;
  btn.textContent = label;
  btn.dataset.key = label.toLowerCase();
  btn.addEventListener('click', handler);
  return btn;
}

function onPhysicalKey(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Enter')     submitWord();
  else if (e.key === 'Backspace') deleteLetter();
  else if (/^[a-zA-Z]$/.test(e.key)) typeLetter(e.key.toLowerCase());
}

function typeLetter(ch) {
  if (Storage.getWordle().completed) return;
  if (currentInput.length >= 5) return;
  currentInput += ch;
  updateCurrentRow();
}

function deleteLetter() {
  if (Storage.getWordle().completed) return;
  currentInput = currentInput.slice(0, -1);
  updateCurrentRow();
}

function updateCurrentRow() {
  const { guesses } = Storage.getWordle();
  const row = guesses.length;
  for (let c = 0; c < COLS; c++) {
    const tile = document.getElementById(`tile-${row}-${c}`);
    tile.textContent = currentInput[c]?.toUpperCase() ?? '';
    tile.classList.toggle('filled', !!currentInput[c]);
  }
}

function submitWord() {
  if (Storage.getWordle().completed) return;
  if (currentInput.length < 5) {
    shakeRow(Storage.getWordle().guesses.length);
    setWordleMessage('Not enough letters.');
    Animator.react('wrong');
    return;
  }

  const result = Wordle.submitGuess(currentInput, wordleTarget);
  if (!result.ok) {
    shakeRow(Storage.getWordle().guesses.length);
    setWordleMessage(result.error);
    Animator.react('wrong');
    return;
  }

  const row = Storage.getWordle().guesses.length - 1; // already saved
  revealRow(row, result.score);
  currentInput = '';

  const kbState = Wordle.getKeyboardState(Storage.getWordle().guesses, wordleTarget);
  applyKeyboardState(kbState);

  // Trigger avatar reaction after the flip animation finishes
  const revealDelay = COLS * 120 + 60;
  if (result.gameOver) {
    lockInput();
    setTimeout(() => {
      if (result.won) {
        Animator.react('win');
        setWordleMessage(`Brilliant! The word was "${wordleTarget.toUpperCase()}".`);
        const item = Reward.rollGift();
        setTimeout(() => showGiftModal(item), 600);
      } else {
        Animator.react('loss');
        setWordleMessage(`The word was "${wordleTarget.toUpperCase()}". Better luck tomorrow!`);
      }
    }, revealDelay);
  } else {
    setTimeout(() => {
      if (result.score.some(s => s.result === 'correct')) {
        Animator.react('correct');
      } else {
        Animator.react('wrong');
      }
    }, revealDelay);
    setWordleMessage('');
  }
}

function revealRow(row, scored) {
  scored.forEach(({ letter, result }, col) => {
    const tile = document.getElementById(`tile-${row}-${col}`);
    tile.textContent = letter.toUpperCase();
    setTimeout(() => {
      tile.classList.add('flip');
      setTimeout(() => {
        tile.classList.add('revealed', result);
        tile.classList.remove('flip');
      }, 150);
    }, col * 120);
  });
}

function shakeRow(row) {
  for (let c = 0; c < COLS; c++) {
    const tile = document.getElementById(`tile-${row}-${c}`);
    tile.classList.add('shake');
    tile.addEventListener('animationend', () => tile.classList.remove('shake'), { once: true });
  }
}

function applyKeyboardState(state) {
  for (const [letter, result] of Object.entries(state)) {
    const key = document.querySelector(`.key[data-key="${letter}"]`);
    if (!key) continue;
    key.classList.remove('correct', 'present', 'absent');
    key.classList.add(result);
  }
}

function setWordleMessage(msg) {
  document.getElementById('wordle-msg').textContent = msg;
}

function lockInput() {
  document.removeEventListener('keydown', onPhysicalKey);
}

// ─── Gift Box Modal ───────────────────────────────────────────────────────────

function showGiftModal(item) {
  const modal = document.getElementById('gift-modal');
  const box   = document.getElementById('gift-box-img');
  const reveal = document.getElementById('gift-reveal');
  const itemName = document.getElementById('gift-item-name');
  const itemDesc = document.getElementById('gift-item-desc');
  const itemRarity = document.getElementById('gift-item-rarity');

  modal.classList.remove('hidden');
  box.classList.remove('opened');
  reveal.classList.add('hidden');

  box.onclick = () => {
    box.classList.add('opened');
    setTimeout(() => {
      reveal.classList.remove('hidden');
      itemName.textContent   = item?.name        ?? 'Mystery Item';
      itemDesc.textContent   = item?.description ?? '';
      itemRarity.textContent = item?.rarity       ?? '';
      itemRarity.className   = `rarity-badge rarity-${item?.rarity ?? 'common'}`;
    }, 400);
  };

  document.getElementById('gift-claim-btn').onclick = () => {
    Reward.claimPendingGift(item);
    modal.classList.add('hidden');
    renderCollection();
  };
}

// ─── Wardrobe UI ─────────────────────────────────────────────────────────────

function initWardrobe() {
  // Avatar canvas is rendered when the tab is shown
}

function renderWardrobeItems() {
  const owned    = Inventory.getOwnedItems();
  const equipped = Storage.getInventory().equipped;
  const container = document.getElementById('wardrobe-items');
  container.innerHTML = '';

  const SLOTS = ['hat', 'top', 'bottom', 'shoes', 'accessory'];
  for (const slot of SLOTS) {
    const slotItems = owned
      .map(id => Inventory.getItemDef(id))
      .filter(item => item && item.category === 'wearable' && item.slot === slot);

    if (slotItems.length === 0) continue;

    const section = document.createElement('div');
    section.className = 'wardrobe-slot-section';
    section.innerHTML = `<h3>${slot.charAt(0).toUpperCase() + slot.slice(1)}</h3>`;

    const grid = document.createElement('div');
    grid.className = 'item-grid';

    for (const item of slotItems) {
      const card = document.createElement('div');
      card.className = 'item-card' + (equipped[slot] === item.id ? ' equipped' : '');
      card.title = `${item.name} — ${item.description}`;
      card.innerHTML = `
        <div class="item-sprite" style="background-image:url('assets/avatar/wearables/${item.sprite}')"></div>
        <span class="item-label">${item.name}</span>
        <span class="rarity-badge rarity-${item.rarity}">${item.rarity}</span>
      `;
      card.addEventListener('click', () => {
        Inventory.toggleEquip(item.id, document.getElementById('avatar-canvas'));
        syncAnimatorPalette();
        renderWardrobeItems();
      });
      grid.appendChild(card);
    }

    section.appendChild(grid);
    container.appendChild(section);
  }

  if (container.children.length === 0) {
    container.innerHTML = '<p class="empty-msg">No clothes yet — guess some words to earn items!</p>';
  }
}

// ─── Room UI ─────────────────────────────────────────────────────────────────

function initRoom() {
  const canvas = document.getElementById('room-canvas');
  Room.attachListeners(canvas);

  document.getElementById('clear-room-btn').addEventListener('click', () => {
    if (confirm('Remove all furniture from your room?')) {
      Room.clearRoom(canvas);
      renderRoomTray();
    }
  });
}

function renderRoomTray() {
  const owned = Inventory.getOwnedItems();
  const tray  = document.getElementById('room-tray');
  tray.innerHTML = '';

  const furnitureOwned = owned
    .map(id => Inventory.getItemDef(id))
    .filter(item => item && item.category === 'furniture');

  if (furnitureOwned.length === 0) {
    tray.innerHTML = '<p class="empty-msg">No furniture yet!</p>';
    return;
  }

  for (const item of furnitureOwned) {
    const card = document.createElement('div');
    card.className = 'tray-card';
    card.title = item.name;
    card.innerHTML = `
      <div class="item-sprite" style="background-image:url('assets/room/furniture/${item.sprite}')"></div>
      <span class="item-label">${item.name}</span>
    `;
    card.addEventListener('click', () => {
      document.querySelectorAll('.tray-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      Inventory.selectFurnitureForPlacement(item.id);
    });
    tray.appendChild(card);
  }
}

// ─── Collection UI ───────────────────────────────────────────────────────────

function initCollection() {}

function renderCollection() {
  const owned   = new Set(Inventory.getOwnedItems());
  const container = document.getElementById('collection-grid');
  container.innerHTML = '';

  // Import item data from modules (already loaded in memory via closure)
  // We'll fetch them from the global cache in Inventory
  const allWearables = Storage.getInventory(); // not ideal but we don't have direct access
  // Better: iterate owned items
  if (owned.size === 0) {
    container.innerHTML = '<p class="empty-msg">Your collection is empty. Guess words to earn items!</p>';
    return;
  }

  for (const id of owned) {
    const item = Inventory.getItemDef(id);
    if (!item) continue;
    const isWearable = item.category === 'wearable';
    const spritePath = isWearable
      ? `assets/avatar/wearables/${item.sprite}`
      : `assets/room/furniture/${item.sprite}`;

    const card = document.createElement('div');
    card.className = 'collection-card';
    card.innerHTML = `
      <div class="item-sprite" style="background-image:url('${spritePath}')"></div>
      <span class="item-label">${item.name}</span>
      <span class="rarity-badge rarity-${item.rarity}">${item.rarity}</span>
      <span class="item-category">${item.category}</span>
    `;
    container.appendChild(card);
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────

bootstrap().catch(err => {
  document.getElementById('loading').textContent = `Error: ${err.message}. Make sure you're running from a local HTTP server.`;
  console.error(err);
});
