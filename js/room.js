// room.js — canvas room renderer + furniture placement

import * as Storage from './storage.js';
import { snapToGrid, clamp } from './utils.js';

const GRID = 8; // snap grid size in room-pixels

let imageCache  = {};
let furnitureData = [];
let roomCanvas  = null;

// Interaction state
let selectedItemId = null; // item from inventory tray selected for placement
let dragState = null;      // { layoutIndex, offsetX, offsetY }
let ghostPos  = null;      // { x, y } for placement preview

export function init(furniture) {
  furnitureData = furniture;
}

function loadImage(src) {
  if (imageCache[src]) return Promise.resolve(imageCache[src]);
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => { imageCache[src] = img; resolve(img); };
    img.onerror = () => {
      const c = document.createElement('canvas');
      c.width = 48; c.height = 48;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#86efac44';
      ctx.fillRect(2, 2, 44, 44);
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, 44, 44);
      const pl = new Image();
      pl.src = c.toDataURL();
      pl.onload = () => { imageCache[src] = pl; resolve(pl); };
    };
    img.src = src;
  });
}

export function preloadAll() {
  const srcs = [
    'assets/room/backgrounds/cozy-room.png',
    ...furnitureData.map(f => `assets/room/furniture/${f.sprite}`),
  ];
  return Promise.all(srcs.map(loadImage));
}

/** Render the room canvas from scratch */
export async function render(canvas) {
  roomCanvas = canvas;
  const ctx  = canvas.getContext('2d');
  const layout = Storage.getInventory().roomLayout;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background
  const bg = await loadImage('assets/room/backgrounds/cozy-room.png');
  ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);

  // Sort furniture by y for painter's-algorithm depth
  const sorted = [...layout].sort((a, b) => a.y - b.y);

  for (const placed of sorted) {
    const def = furnitureData.find(f => f.id === placed.itemId);
    if (!def) continue;
    const img = await loadImage(`assets/room/furniture/${def.sprite}`);
    ctx.drawImage(img, placed.x, placed.y, def.width, def.height);
  }

  // Draw ghost preview if placing
  if (selectedItemId && ghostPos) {
    const def = furnitureData.find(f => f.id === selectedItemId);
    if (def) {
      const img = await loadImage(`assets/room/furniture/${def.sprite}`);
      ctx.globalAlpha = 0.5;
      ctx.drawImage(img, ghostPos.x, ghostPos.y, def.width, def.height);
      ctx.globalAlpha = 1;
    }
  }
}

/** Convert a mouse/touch event to room canvas coordinates */
function eventToCanvas(e, canvas) {
  const rect  = canvas.getBoundingClientRect();
  const scaleX = canvas.width  / rect.width;
  const scaleY = canvas.height / rect.height;
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top)  * scaleY,
  };
}

/** Find the topmost placed item at the given room coordinates */
function hitTest(x, y, layout) {
  // Iterate in reverse (top of painter's order = last drawn)
  for (let i = layout.length - 1; i >= 0; i--) {
    const placed = layout[i];
    const def    = furnitureData.find(f => f.id === placed.itemId);
    if (!def) continue;
    if (x >= placed.x && x <= placed.x + def.width &&
        y >= placed.y && y <= placed.y + def.height) {
      return i;
    }
  }
  return -1;
}

/** Set the currently selected item from the inventory tray */
export function selectForPlacement(itemId) {
  selectedItemId = itemId;
  ghostPos = null;
  dragState = null;
}

export function clearSelection() {
  selectedItemId = null;
  ghostPos = null;
}

/** Attach mouse/touch event listeners to the room canvas */
export function attachListeners(canvas) {
  canvas.addEventListener('mousemove', e => onMove(e, canvas));
  canvas.addEventListener('touchmove', e => { e.preventDefault(); onMove(e, canvas); }, { passive: false });
  canvas.addEventListener('mousedown', e => onDown(e, canvas));
  canvas.addEventListener('touchstart', e => { e.preventDefault(); onDown(e, canvas); }, { passive: false });
  canvas.addEventListener('mouseup',   e => onUp(e, canvas));
  canvas.addEventListener('touchend',  e => onUp(e, canvas));
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); onRightClick(e, canvas); });
}

function onMove(e, canvas) {
  const { x, y } = eventToCanvas(e, canvas);

  if (dragState !== null) {
    // Dragging a placed item
    const inventory = Storage.getInventory();
    const def = furnitureData.find(f => f.id === inventory.roomLayout[dragState.index].itemId);
    if (def) {
      const nx = clamp(snapToGrid(x - dragState.offsetX, GRID), 0, canvas.width  - def.width);
      const ny = clamp(snapToGrid(y - dragState.offsetY, GRID), 0, canvas.height - def.height);
      inventory.roomLayout[dragState.index].x = nx;
      inventory.roomLayout[dragState.index].y = ny;
      Storage.saveInventory(inventory);
      render(canvas);
    }
    return;
  }

  if (selectedItemId) {
    const def = furnitureData.find(f => f.id === selectedItemId);
    if (def) {
      ghostPos = {
        x: clamp(snapToGrid(x - def.width / 2, GRID),  0, canvas.width  - def.width),
        y: clamp(snapToGrid(y - def.height / 2, GRID), 0, canvas.height - def.height),
      };
      render(canvas);
    }
  }
}

function onDown(e, canvas) {
  if (e.button === 2) return; // handled by contextmenu
  const { x, y } = eventToCanvas(e, canvas);

  if (selectedItemId) {
    // Place the item
    const def = furnitureData.find(f => f.id === selectedItemId);
    if (def) {
      const px = clamp(snapToGrid(x - def.width / 2, GRID),  0, canvas.width  - def.width);
      const py = clamp(snapToGrid(y - def.height / 2, GRID), 0, canvas.height - def.height);
      const inventory = Storage.getInventory();
      inventory.roomLayout.push({ itemId: selectedItemId, x: px, y: py });
      Storage.saveInventory(inventory);
      selectedItemId = null;
      ghostPos = null;
      render(canvas);
    }
    return;
  }

  // Start dragging an existing item
  const inventory = Storage.getInventory();
  const idx = hitTest(x, y, inventory.roomLayout);
  if (idx !== -1) {
    const placed = inventory.roomLayout[idx];
    dragState = { index: idx, offsetX: x - placed.x, offsetY: y - placed.y };
  }
}

function onUp(e, canvas) {
  if (dragState !== null) {
    dragState = null;
    render(canvas);
  }
}

function onRightClick(e, canvas) {
  const { x, y } = eventToCanvas(e, canvas);
  const inventory = Storage.getInventory();
  const idx = hitTest(x, y, inventory.roomLayout);
  if (idx !== -1) {
    inventory.roomLayout.splice(idx, 1);
    Storage.saveInventory(inventory);
    render(canvas);
  }
}

export function clearRoom(canvas) {
  const inventory = Storage.getInventory();
  inventory.roomLayout = [];
  Storage.saveInventory(inventory);
  render(canvas);
}

/**
 * Synchronous render into any ctx using cached images (call after preloadAll).
 * Scales the 320×240 room scene to fit the given width/height.
 */
export function renderSync(ctx, width, height) {
  const layout = Storage.getInventory().roomLayout;
  const bg = imageCache['assets/room/backgrounds/cozy-room.png'];
  if (bg) {
    ctx.drawImage(bg, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#1a0f0a';
    ctx.fillRect(0, 0, width, height);
  }

  const sx = width  / 320;
  const sy = height / 240;
  const sorted = [...layout].sort((a, b) => a.y - b.y);
  for (const placed of sorted) {
    const def = furnitureData.find(f => f.id === placed.itemId);
    if (!def) continue;
    const img = imageCache[`assets/room/furniture/${def.sprite}`];
    if (!img) continue;
    ctx.drawImage(img, placed.x * sx, placed.y * sy, def.width * sx, def.height * sy);
  }
}
