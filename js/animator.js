// animator.js — 8-bit walk cycle using the composited avatar sprite

import * as Avatar from './avatar.js';

// ── Constants ───────────────────────────────────────────────────────────────

const FPS      = 8;
const FRAME_MS = 1000 / FPS;   // 125 ms per animation frame

// Avatar is rendered at 64×64 internally, displayed at 48×48
const AV   = 64;
const DISP = 48;

// Walk bob table — sprite lifts 2 px on frames 1 & 3 (mid-stride)
const WALK_BOB = [0, -2, 0, -2];

// Discrete jump arc in px above ground (8 frames @ 8 fps)
const JUMP_ARC = [0, 6, 12, 16, 16, 12, 6, 0];

// ── State ───────────────────────────────────────────────────────────────────

let canvas     = null;
let ctx        = null;
let offscreen  = null;   // composited avatar canvas (64×64)
let bgRenderFn = null;

let state      = 'idle';
let stateTimer = 0;
let lastTs     = null;
let rafId      = null;

let frameCount = 0;
let frameAccum = 0;

let x  = 60;
let vx = 0.022;  // px/ms (~22 px/s)

// Brief "face the camera" moment when reversing direction
let turning    = false;
let turnFrames = 0;
const TURN_HOLD = 3;

// ── Public API ──────────────────────────────────────────────────────────────

export async function init(canvasEl) {
  canvas = canvasEl;
  ctx    = canvasEl.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  offscreen        = document.createElement('canvas');
  offscreen.width  = AV;
  offscreen.height = AV;
  await refreshAvatar('neutral');
  startLoop();
}

export async function refreshAvatar(expression = 'neutral') {
  if (!offscreen) return;
  await Avatar.render(offscreen, expression);
}

export function setBackground(fn) { bgRenderFn = fn; }

// kept so existing callers don't break — no longer needed
export function setPalette() {}

export function react(newState) {
  state      = newState;
  stateTimer = 0;
  refreshAvatar(newState === 'win' ? 'happy' : 'neutral');
}

export function stop() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
}

// ── Loop ─────────────────────────────────────────────────────────────────────

function startLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  lastTs = null;
  const loop = ts => {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(ts - lastTs, 80);
    lastTs   = ts;

    stateTimer += dt;
    frameAccum += dt;
    if (frameAccum >= FRAME_MS) {
      frameCount++;
      frameAccum -= FRAME_MS;
      if (turning && --turnFrames <= 0) turning = false;
    }

    tick(dt);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

// ── Tick ─────────────────────────────────────────────────────────────────────

function tick(dt) {
  if (bgRenderFn) {
    bgRenderFn(ctx, canvas.width, canvas.height);
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  const groundY = canvas.height - DISP;
  const wf      = frameCount % 4;

  let charX      = x;
  let charY      = groundY + WALK_BOB[wf];
  let facingLeft = vx < 0;
  let speed      = 1;

  // During turning, always show the front face (no flip)
  if (turning) facingLeft = false;

  switch (state) {
    case 'idle':
      break;

    case 'correct': {
      const ji = Math.min(Math.floor(stateTimer / FRAME_MS), JUMP_ARC.length - 1);
      charY = groundY - JUMP_ARC[ji];
      if (stateTimer > JUMP_ARC.length * FRAME_MS) react('idle');
      break;
    }

    case 'wrong': {
      // Face camera, shake discretely left/right
      facingLeft = false;
      charX += (Math.floor(stateTimer / FRAME_MS) % 2 === 0) ? -5 : 5;
      charY  = groundY;
      if (stateTimer > 500) react('idle');
      break;
    }

    case 'win':
      speed = 2.2;
      charY = groundY + ((wf % 2 === 0) ? -6 : 0);
      break;

    case 'loss':
      speed = 0.35;
      charY = groundY + 2;   // slight slouch
      break;
  }

  x += vx * speed * dt;
  clampX();

  // Shadow ellipse
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(charX + DISP / 2, canvas.height - 2, DISP / 2 - 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw avatar — flip horizontally when walking left
  ctx.save();
  ctx.translate(charX + DISP / 2, charY + DISP / 2);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(offscreen, -DISP / 2, -DISP / 2, DISP, DISP);
  ctx.restore();
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function clampX() {
  const max = canvas.width - DISP - 4;
  if (x > max) { x = max; vx *= -1; startTurn(); }
  if (x < 4)   { x = 4;   vx *= -1; startTurn(); }
}

function startTurn() {
  if (turning) return;
  turning    = true;
  turnFrames = TURN_HOLD;
}
