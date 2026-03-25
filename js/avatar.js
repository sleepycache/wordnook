// avatar.js — canvas layer compositing for the avatar

import * as Storage from './storage.js';

// Layer draw order (bottom to top)
const LAYER_ORDER = ['bottom', 'shoes', 'top', 'accessory', 'hat'];

let imageCache = {}; // src → HTMLImageElement
let wearablesData = [];

export function init(wearables) {
  wearablesData = wearables;
}

/** Load an image, using cache. Returns a promise. */
function loadImage(src) {
  if (imageCache[src]) return Promise.resolve(imageCache[src]);
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => { imageCache[src] = img; resolve(img); };
    img.onerror = () => {
      // Create a placeholder colored rectangle as fallback
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#c084fc44';
      ctx.fillRect(8, 8, 48, 48);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, 48, 48);
      const placeholder = new Image();
      placeholder.src = canvas.toDataURL();
      placeholder.onload = () => { imageCache[src] = placeholder; resolve(placeholder); };
    };
    img.src = src;
  });
}

/** Preload all wearable sprites + base body. Returns Promise. */
export function preloadAll() {
  const srcs = [
    'assets/avatar/base/body.png',
    'assets/avatar/expressions/neutral.png',
    'assets/avatar/expressions/happy.png',
    ...wearablesData.map(w => `assets/avatar/wearables/${w.sprite}`),
  ];
  return Promise.all(srcs.map(loadImage));
}

/**
 * Render the avatar onto a canvas element.
 * @param {HTMLCanvasElement} canvas
 * @param {'neutral'|'happy'} expression
 */
export async function render(canvas, expression = 'neutral') {
  const ctx      = canvas.getContext('2d');
  const equipped = Storage.getInventory().equipped;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw base body
  const body = await loadImage('assets/avatar/base/body.png');
  ctx.drawImage(body, 0, 0, canvas.width, canvas.height);

  // Draw each layer in order
  for (const slot of LAYER_ORDER) {
    const itemId = equipped[slot];
    if (!itemId) continue;
    const item = wearablesData.find(w => w.id === itemId);
    if (!item) continue;
    const img = await loadImage(`assets/avatar/wearables/${item.sprite}`);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  // Draw expression overlay
  const expr = await loadImage(`assets/avatar/expressions/${expression}.png`);
  ctx.drawImage(expr, 0, 0, canvas.width, canvas.height);
}

/** Equip an item (or unequip if already equipped). Re-renders the canvas. */
export function toggleEquip(itemId, canvas) {
  const inventory = Storage.getInventory();
  const item = wearablesData.find(w => w.id === itemId);
  if (!item) return;

  if (inventory.equipped[item.slot] === itemId) {
    inventory.equipped[item.slot] = null; // unequip
  } else {
    inventory.equipped[item.slot] = itemId; // equip
  }
  Storage.saveInventory(inventory);
  render(canvas);
}
