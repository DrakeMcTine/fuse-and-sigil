// Crisp Native HD 1280x720 HUD, Title & Loadout Screen, and Game Over Overlay.
// Rendered directly on the HD display canvas for razor-sharp typography and zero overlap.

import {
  HD_WIDTH,
  HD_HEIGHT,
  WORLD_W,
  WORLD_H,
  VIEWPORT_W,
  VIEWPORT_H,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  HD_TOP_HUD_H,
  HD_BOTTOM_HUD_H,
  BASE_MAGICS,
  COLORS,
  PRIMARY_BY_ID,
  HD_SEED_INPUT_RECT,
} from './constants.js';
import {
  drawThemedPanel,
  drawThemedButton,
  drawThemedBar,
  drawThemedDivider,
  drawDiamond,
} from './theme.js';
import { drawGlow, drawWeaponIconHD, getItemIconHD } from './art.js';
import {
  resolveLayerColor,
  previewAddPigment,
  PRIMARY_DEFS,
  SLOT_CAPS,
  DIRECTION_MODIFIERS,
  SHAPE_MODIFIERS,
} from './colors.js';
import { RARITY_COLORS, ALL_ITEMS_BY_ID, SLOT_SUBTITLES, getInventoryEntries } from './items.js';
import { getCombatDpsStats, computeBuildStatsAndDps } from './player.js';
import { AudioEngine } from './audio.js';
import { FireworkSynth } from './sfx.js';

const FONT_UI = '"Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = 'ui-monospace, "Cascadia Mono", "Consolas", "Courier New", monospace';
const FONT_TITLE = '"Georgia", "Palatino Linotype", "Book Antiqua", serif';

export const TITLE_LAYOUT = {
  seedInput: HD_SEED_INPUT_RECT,
  randomBtn: { x: 744, y: 176, w: 126, h: 42 },
  howToBtn: { x: HD_WIDTH - 432, y: 18, w: 132, h: 38 },
  creditsBtn: { x: HD_WIDTH - 290, y: 18, w: 102, h: 38 },
  audioBtn: { x: HD_WIDTH - 178, y: 18, w: 158, h: 38 },
  cards: [
    { x: 96, y: 248, w: 340, h: 288, index: 0 },
    { x: 470, y: 248, w: 340, h: 288, index: 1 },
    { x: 844, y: 248, w: 340, h: 288, index: 2 },
  ],
  startBtn: { x: 490, y: 564, w: 300, h: 56 },
};

export const HUD_AUDIO_BTN = { x: HD_WIDTH - 60, y: 10, w: 44, h: 28 };
export const HUD_BUILD_BTN = { x: 746, y: 10, w: 156, h: 28 };
export const HUD_SPARKS_RECT = { x: 910, y: 10, w: 112, h: 28 };

export const MUSIC_STYLE_OPTIONS = [
  { id: 'arcane', label: 'ARCANE' },
  { id: 'rock', label: 'ROCK' },
  { id: 'electronic', label: 'ELECTRONIC' },
];

export const PAUSE_LAYOUT = {
  panel: { x: 370, y: 40, w: 540, h: 640 },
  closeBtn: { x: 866, y: 56, w: 28, h: 28 },
  styleBtns: [
    { id: 'arcane', label: 'ARCANE', rect: { x: 422, y: 162, w: 138, h: 38 } },
    { id: 'rock', label: 'ROCK', rect: { x: 571, y: 162, w: 138, h: 38 } },
    { id: 'electronic', label: 'ELECTRONIC', rect: { x: 720, y: 162, w: 138, h: 38 } },
  ],
  sliders: [
    { channel: 'master', label: 'MASTER VOLUME', rect: { x: 422, y: 246, w: 436, h: 22 } },
    { channel: 'music', label: 'MUSIC VOLUME', rect: { x: 422, y: 308, w: 436, h: 22 } },
    { channel: 'sfx', label: 'SFX VOLUME', rect: { x: 422, y: 370, w: 436, h: 22 } },
  ],
  muteBtn: { x: 422, y: 410, w: 436, h: 36 },
  resumeBtn: { x: 422, y: 458, w: 436, h: 42 },
  buildBtn: { x: 422, y: 512, w: 210, h: 38 },
  howToBtn: { x: 648, y: 512, w: 210, h: 38 },
  retryBtn: { x: 422, y: 562, w: 210, h: 38 },
  titleBtn: { x: 648, y: 562, w: 210, h: 38 },
  creditsBtn: { x: 422, y: 612, w: 436, h: 36 },
};

export const HOWTO_LAYOUT = {
  panel: { x: 120, y: 66, w: 1040, h: 588 },
  closeIconBtn: { x: 1114, y: 84, w: 30, h: 30 },
  startBtn: { x: 470, y: 576, w: 340, h: 54 },
};

export const BUILD_INSPECT_LAYOUT = {
  panel: { x: 96, y: 48, w: 1088, h: 624 },
  closeIconBtn: { x: 1138, y: 64, w: 30, h: 30 },
  toggleArsenalBtn: { x: 126, y: 342, w: 138, h: 30 },
  toggleHistoryBtn: { x: 272, y: 342, w: 138, h: 30 },
  listArea: { x: 126, y: 382, w: 1028, h: 204 },
  detailBar: { x: 126, y: 594, w: 1028, h: 44 },
  closeBtn: { x: 984, y: 342, w: 170, h: 30 },
};

const TUTORIAL_STORAGE_KEY = 'fuse_sigil_seen_tutorial_v1';

export function hasSeenTutorial() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return true;
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markTutorialSeen() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function countTotalCollectedUpgrades(player, runState = null) {
  if (!player) return 0;
  let total = 0;
  const mods = player.modifiers || {};
  for (const k of Object.keys(mods)) total += Math.max(0, mods[k] | 0);
  const p = player.passives || {};
  for (const k of Object.keys(p)) total += Math.max(0, p[k] | 0);
  const c = player.cursed || {};
  for (const k of Object.keys(c)) total += Math.max(0, c[k] | 0);
  if (player.activeId) total += 1;
  // Also count extra pigment charges beyond starter 1 CORE charge
  if (player.sigil) {
    const pigCount = (player.sigil.core?.length || 0) + (player.sigil.ring?.length || 0) + (player.sigil.sparks?.length || 0);
    total += Math.max(0, pigCount - 1);
  }
  if (total === 0 && runState && Array.isArray(runState.itemHistory)) {
    return runState.itemHistory.length;
  }
  return total;
}

export function getInventoryStripRect(player) {
  const invEntries = getInventoryEntries(player);
  if (invEntries.length === 0) return null;
  const tile = 26;
  const gap = 4;
  const perRow = 24;
  const maxVisible = Math.min(invEntries.length, perRow);
  const overflowCount = invEntries.length - maxVisible;
  const by = HD_HEIGHT - HD_BOTTOM_HUD_H;
  const stripY = by - tile - 6;
  const slotCount = maxVisible + (overflowCount > 0 ? 1 : 0);
  const totalW = slotCount * tile + (slotCount - 1) * gap;
  const startX = Math.max(18, HD_WIDTH / 2 - totalW / 2);
  return { x: startX - 8, y: stripY - 4, w: totalW + 16, h: tile + 8 };
}

export const CREDITS_LAYOUT = {
  panel: { x: 200, y: 64, w: 880, h: 592 },
  closeIconBtn: { x: 1034, y: 82, w: 30, h: 30 },
  body: { x: 244, y: 156, w: 792, h: 414 },
  closeBtn: { x: 540, y: 590, w: 200, h: 44 },
};

export const BOOTSPLASH_DURATION = 3.0; // 0.5s fade-in + 2.0s hold + 0.5s fade-out
export const BOOTSPLASH_SKIP_LOCK = 0.4;

export function computeBootsplashAlpha(elapsed) {
  const t = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  if (t <= 0.5) return Math.max(0, Math.min(1, t / 0.5));
  if (t <= 2.5) return 1;
  if (t < BOOTSPLASH_DURATION) return Math.max(0, Math.min(1, (BOOTSPLASH_DURATION - t) / 0.5));
  return 0;
}

// Preload optional studio emblem once (falls back seamlessly to procedural gilded crest!)
let bootsplashLogoImg = null;
let bootsplashLogoState = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
function getBootsplashLogo() {
  if (bootsplashLogoState !== 'idle') {
    return bootsplashLogoState === 'ready' ? bootsplashLogoImg : null;
  }
  if (typeof Image === 'undefined') {
    bootsplashLogoState = 'failed';
    return null;
  }
  bootsplashLogoState = 'loading';
  const img = new Image();
  img.onload = () => {
    bootsplashLogoImg = img;
    bootsplashLogoState = img.naturalWidth > 0 ? 'ready' : 'failed';
  };
  img.onerror = () => {
    bootsplashLogoState = 'failed';
  };
  img.src = 'assets/McTine_Games512.png';
  return null;
}

// Kick off lazy preload in browser contexts without blocking startup
if (typeof Image !== 'undefined') {
  try { getBootsplashLogo(); } catch { /* ignore */ }
}

export const GAMEOVER_LAYOUT = {
  panel: { x: 170, y: 58, w: 940, h: 604 },
  copySeedBtn: { x: 404, y: 590, w: 96, h: 42 },
  retryBtn: { x: 522, y: 584, w: 312, h: 54 },
  menuBtn: { x: 850, y: 584, w: 228, h: 54 },
};

const BEST_ROOM_STORAGE_KEY = 'fuse_sigil_best_room';

export function readBestRoom() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return 0;
    const raw = parseInt(localStorage.getItem(BEST_ROOM_STORAGE_KEY) || '0', 10);
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

export function saveBestRoom(room) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(BEST_ROOM_STORAGE_KEY, String(Math.max(0, Math.floor(room || 0))));
  } catch {
    // ignore storage errors in private/restricted browsers
  }
}

export function formatRunTime(seconds) {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function buildRunSummary(state) {
  const player = state && state.player;
  const arena = state && state.arena;
  const roomReached = (state && state.roomIndex) || 1;
  const biomeName = (arena && arena.biomeName) || 'PALACE COURTYARD';
  const isEclipse = Boolean(roomReached >= 31 || (arena && arena.isEclipse));
  const loop = (arena && arena.loop) || Math.max(1, Math.floor((roomReached - 1) / 30) + 1);
  const foesSlain = (player && player.foesSlain) || (state && state.foesSlain) || 0;
  const runTimeSeconds = (state && Number.isFinite(state.runTimeSeconds) ? state.runTimeSeconds : 0);
  const sparksEarned = (player && (player.sparksCollectedTotal || player.sparks)) || 0;
  const highestSingleHit = (player && player.highestSingleHit) || 0;
  const lastDamageSource = (player && player.lastDamageSource) || 'Unknown Arcane Force';
  const bestRoom = (state && state.bestRoom) || roomReached;
  const isNewBest = Boolean(state && state.isNewBest);
  const seed = (state && state.seed) || 'SIGIL-0000';

  const core = player ? resolveLayerColor('core', player.sigil.core, 0) : resolveLayerColor('core', [], 0);
  const ring = player ? resolveLayerColor('ring', player.sigil.ring, 0) : resolveLayerColor('ring', [], 0);
  const sparks = player ? resolveLayerColor('sparks', player.sigil.sparks, 0) : resolveLayerColor('sparks', [], 0);
  const activeDef = player && player.activeId ? ALL_ITEMS_BY_ID.get(player.activeId) || null : null;

  // Collect full Arsenal: Directions, Shapes, Passives, and Cursed (Volatile) items
  const arsenal = [];
  if (player) {
    for (const md of DIRECTION_MODIFIERS) {
      const count = (player.modifiers && player.modifiers[md.id]) || 0;
      if (count > 0) arsenal.push({ id: md.id, name: md.name, count, color: md.color, isCursed: false, kind: 'DIRECTION' });
    }
    for (const md of SHAPE_MODIFIERS) {
      const count = (player.modifiers && player.modifiers[md.id]) || 0;
      if (count > 0) arsenal.push({ id: md.id, name: md.name, count, color: md.color, isCursed: false, kind: 'SHAPE' });
    }
    const inv = getInventoryEntries(player);
    for (const en of inv) {
      arsenal.push({
        id: en.id,
        name: en.def.name,
        count: en.count,
        color: en.def.color,
        isCursed: en.isCursed,
        kind: en.isCursed ? 'CURSED' : 'PASSIVE',
        rarity: en.def.rarity,
      });
    }
  }

  return {
    roomReached,
    biomeName,
    isEclipse,
    loop,
    foesSlain,
    runTimeSeconds,
    timeFormatted: formatRunTime(runTimeSeconds),
    sparksEarned,
    highestSingleHit,
    lastDamageSource,
    bestRoom,
    isNewBest,
    seed,
    magicDef: player ? player.magicDef : BASE_MAGICS[0],
    core,
    ring,
    sparks,
    activeDef,
    arsenal,
  };
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Cached nocturnal edge vignette (created ONCE — zero per-frame gradient allocations!)
let cachedVignette = null;
export function drawVignetteHD(ctx) {
  if (!cachedVignette) {
    cachedVignette = document.createElement('canvas');
    cachedVignette.width = HD_WIDTH;
    cachedVignette.height = HD_HEIGHT;
    const vctx = cachedVignette.getContext('2d');
    const grad = vctx.createRadialGradient(
      HD_WIDTH / 2,
      HD_HEIGHT / 2,
      HD_HEIGHT * 0.34,
      HD_WIDTH / 2,
      HD_HEIGHT / 2,
      HD_WIDTH * 0.62
    );
    grad.addColorStop(0, 'rgba(7, 8, 15, 0)');
    grad.addColorStop(0.75, 'rgba(7, 8, 15, 0.24)');
    grad.addColorStop(1, 'rgba(5, 6, 12, 0.62)');
    vctx.fillStyle = grad;
    vctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
  }
  ctx.drawImage(cachedVignette, 0, 0);
}

// Pre-cached crimson screen-edge damage vignette (Patch 5I — created ONCE at startup, ZERO per-frame gradients!)
let cachedHurtVignette = null;
function getHurtVignetteCanvas() {
  if (!cachedHurtVignette) {
    cachedHurtVignette = document.createElement('canvas');
    cachedHurtVignette.width = HD_WIDTH;
    cachedHurtVignette.height = HD_HEIGHT;
    const vctx = cachedHurtVignette.getContext('2d');
    const grad = vctx.createRadialGradient(
      HD_WIDTH / 2,
      HD_HEIGHT / 2,
      HD_HEIGHT * 0.26,
      HD_WIDTH / 2,
      HD_HEIGHT / 2,
      HD_WIDTH * 0.58
    );
    grad.addColorStop(0, 'rgba(255, 30, 56, 0)');
    grad.addColorStop(0.58, 'rgba(255, 30, 56, 0.14)');
    grad.addColorStop(0.84, 'rgba(255, 30, 56, 0.58)');
    grad.addColorStop(1, 'rgba(210, 12, 42, 0.92)');
    vctx.fillStyle = grad;
    vctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
  }
  return cachedHurtVignette;
}

export function drawHurtVignetteHD(ctx, player, time) {
  if (!player || !player.alive) return;
  const flashTimer = player.hurtFlashTimer || 0;
  const flashPeak = Math.max(0.01, player.hurtFlashPeak || 0.34);
  const lowHp = player.maxHp > 0 && (player.hp / player.maxHp) <= 0.25;

  let alpha = 0;
  if (flashTimer > 0) {
    const ratio = Math.max(0, Math.min(1, flashTimer / flashPeak));
    alpha = ratio * (player.hurtHeavy ? 0.78 : 0.68);
  }
  if (lowHp) {
    const pulse = 0.14 + (Math.sin(time * Math.PI * 2 * 1.3) * 0.5 + 0.5) * 0.14; // 0.14..0.28 @ ~1.3 Hz
    alpha = Math.max(alpha, pulse);
  }
  if (alpha <= 0.005) return;

  ctx.save();
  ctx.globalAlpha = Math.min(0.95, alpha);
  ctx.drawImage(getHurtVignetteCanvas(), 0, 0);

  // Subtle single/double-frame pale crimson full-screen flash on impact for instant 16ms catch!
  if (flashTimer > flashPeak - 0.036) {
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#FF5C72';
    ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
  }
  ctx.restore();
}

// Cached title sky background (created ONCE — fast single blit per frame!)
let cachedTitleSky = null;
const STAR_FIELD = Array.from({ length: 88 }, (_, i) => ({
  x: (i * 197 + 41) % HD_WIDTH,
  y: (i * 89 + 19) % 480,
  r: i % 11 === 0 ? 2.2 : i % 4 === 0 ? 1.5 : 1,
  phase: i * 1.43,
}));

function getTitleSkyCanvas() {
  if (cachedTitleSky) return cachedTitleSky;
  cachedTitleSky = document.createElement('canvas');
  cachedTitleSky.width = HD_WIDTH;
  cachedTitleSky.height = HD_HEIGHT;
  const sctx = cachedTitleSky.getContext('2d');

  // Deeper starlit nocturnal indigo gradient sky
  const sky = sctx.createLinearGradient(0, 0, 0, HD_HEIGHT);
  sky.addColorStop(0.0, '#04050c');
  sky.addColorStop(0.35, '#080b1d');
  sky.addColorStop(0.68, '#111634');
  sky.addColorStop(0.92, '#1b1d3d');
  sky.addColorStop(1.0, '#121329');
  sctx.fillStyle = sky;
  sctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  // Subtle indigo/magenta nebula wash baked once
  const neb1 = sctx.createRadialGradient(280, 175, 20, 280, 175, 340);
  neb1.addColorStop(0, 'rgba(90, 62, 168, 0.14)');
  neb1.addColorStop(0.55, 'rgba(46, 40, 110, 0.06)');
  neb1.addColorStop(1, 'rgba(10, 12, 24, 0)');
  sctx.fillStyle = neb1;
  sctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  const neb2 = sctx.createRadialGradient(990, 140, 14, 990, 140, 280);
  neb2.addColorStop(0, 'rgba(58, 130, 210, 0.13)');
  neb2.addColorStop(0.55, 'rgba(38, 62, 132, 0.05)');
  neb2.addColorStop(1, 'rgba(10, 12, 24, 0)');
  sctx.fillStyle = neb2;
  sctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  // Crescent moon disc (baked once)
  const mx = 1090;
  const my = 104;
  const moonAura = sctx.createRadialGradient(mx, my, 12, mx, my, 150);
  moonAura.addColorStop(0, 'rgba(220, 232, 255, 0.25)');
  moonAura.addColorStop(0.45, 'rgba(140, 170, 238, 0.08)');
  moonAura.addColorStop(1, 'rgba(10, 12, 24, 0)');
  sctx.fillStyle = moonAura;
  sctx.fillRect(mx - 150, my - 150, 300, 300);

  // Crescent moon disc cut out cleanly onto tiny offscreen canvas (eliminates opaque black circle!)
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 64;
  moonCanvas.height = 64;
  const mctx = moonCanvas.getContext('2d');
  mctx.fillStyle = '#e8eeff';
  mctx.beginPath();
  mctx.arc(32, 32, 24, 0, Math.PI * 2);
  mctx.fill();
  mctx.globalCompositeOperation = 'destination-out';
  mctx.beginPath();
  mctx.arc(22, 27, 22, 0, Math.PI * 2);
  mctx.fill();
  mctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(moonCanvas, mx - 32, my - 32);

  return cachedTitleSky;
}

function drawPagodaSilhouettesHD(ctx, time) {
  ctx.save();
  // Far misty mountain / palace roofline ridge
  ctx.fillStyle = '#0a0d1f';
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.lineTo(0, 560);
  ctx.quadraticCurveTo(180, 515, 360, 568);
  ctx.quadraticCurveTo(540, 535, 720, 564);
  ctx.quadraticCurveTo(940, 510, 1140, 558);
  ctx.lineTo(HD_WIDTH, 538);
  ctx.lineTo(HD_WIDTH, 620);
  ctx.closePath();
  ctx.fill();

  // Mid sweeping imperial palace roofline silhouette
  ctx.fillStyle = '#080b18';
  ctx.fillRect(0, 598, HD_WIDTH, 122);
  const drawRoof = (cx, baseY, w, h) => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.62, baseY);
    ctx.quadraticCurveTo(cx - w * 0.3, baseY - h * 0.25, cx, baseY - h);
    ctx.quadraticCurveTo(cx + w * 0.3, baseY - h * 0.25, cx + w * 0.62, baseY);
    ctx.closePath();
    ctx.fill();
  };
  drawRoof(260, 602, 230, 34);
  drawRoof(640, 602, 310, 42);
  drawRoof(1020, 602, 230, 34);

  // Ornate multi-tier palace pagoda towers flanking the courtyard
  const drawTower = (cx, baseY, scale) => {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#060812';

    // Tier 1
    ctx.fillRect(-48, -94, 96, 96);
    ctx.beginPath();
    ctx.moveTo(-78, -90);
    ctx.quadraticCurveTo(0, -116, 78, -90);
    ctx.lineTo(66, -78);
    ctx.lineTo(-66, -78);
    ctx.closePath();
    ctx.fill();

    // Tier 2
    ctx.fillRect(-37, -156, 74, 64);
    ctx.beginPath();
    ctx.moveTo(-64, -152);
    ctx.quadraticCurveTo(0, -178, 64, -152);
    ctx.lineTo(52, -140);
    ctx.lineTo(-52, -140);
    ctx.closePath();
    ctx.fill();

    // Tier 3
    ctx.fillRect(-25, -206, 50, 52);
    ctx.beginPath();
    ctx.moveTo(-48, -202);
    ctx.quadraticCurveTo(0, -228, 48, -202);
    ctx.lineTo(38, -190);
    ctx.lineTo(-38, -190);
    ctx.closePath();
    ctx.fill();

    // Spire
    ctx.fillRect(-3, -256, 6, 44);

    // Warm lit paper windows
    const flick = 0.8 + Math.sin(time * 3.1 + cx) * 0.14;
    ctx.fillStyle = `rgba(255, 198, 96, ${flick})`;
    ctx.fillRect(-10, -138, 20, 22);
    ctx.fillRect(-12, -70, 24, 28);
    ctx.fillStyle = `rgba(255, 228, 150, ${flick * 0.85})`;
    ctx.fillRect(-7, -188, 14, 15);
    ctx.restore();
  };

  drawTower(96, 626, 1.06);
  drawTower(1184, 626, 1.02);

  // Foreground courtyard parapet silhouette + warm flickering paper lanterns along parapet
  ctx.fillStyle = '#060812';
  ctx.fillRect(0, 622, HD_WIDTH, 98);
  ctx.fillStyle = '#1f2645';
  ctx.fillRect(0, 622, HD_WIDTH, 3);
  for (let x = 32; x < HD_WIDTH; x += 128) {
    ctx.fillStyle = '#090c1a';
    ctx.fillRect(x, 600, 14, 26);
    ctx.fillStyle = '#2d3761';
    ctx.fillRect(x, 600, 14, 2.5);
    // Warm flickering parapet lantern
    const flick = 0.82 + Math.sin(time * 4.4 + x * 0.1) * 0.18;
    const lx = x + 7;
    const ly = 594;
    drawGlow(ctx, lx, ly, 34 * flick, '#ff7838', 0.28 * flick, 'lighter');
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath();
    ctx.ellipse(lx, ly, 5.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath();
    ctx.arc(lx, ly - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRotatingTitleSigilHD(ctx, cx, cy, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  // Soft outer arcane halo
  drawGlow(ctx, 0, 0, 168, '#d9a441', 0.10, 'lighter');
  drawGlow(ctx, 0, 0, 108, '#9d6bff', 0.08, 'lighter');

  // Outer rotating rune ring
  ctx.save();
  ctx.rotate(time * 0.18);
  ctx.strokeStyle = 'rgba(255, 208, 92, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([8, 12]);
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.18)';
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 8 compass pips
  ctx.fillStyle = 'rgba(255, 224, 120, 0.28)';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 86, Math.sin(a) * 86, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Inner counter-rotating sacred star polygon
  ctx.save();
  ctx.rotate(-time * 0.25);
  ctx.strokeStyle = 'rgba(130, 198, 255, 0.16)';
  ctx.lineWidth = 1.6;
  for (let s = 0; s < 2; s++) {
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = (i * Math.PI) / 2 + s * (Math.PI / 4);
      const px = Math.cos(a) * 64;
      const py = Math.sin(a) * 64;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawHDButton(ctx, rect, label, opts = {}) {
  const {
    hovered = false,
    variant = 'secondary',
    disabled = false,
    pressed = false,
    fill = null,
    hoverFill = null,
    border = null,
    hoverBorder = null,
    textColor = null,
    hoverTextColor = null,
    glowColor = null,
    font = `700 18px ${FONT_UI}`,
    radius = 8,
  } = opts;

  drawThemedButton(ctx, rect.x, rect.y, rect.w, rect.h, label, {
    variant,
    hovered,
    disabled,
    pressed,
    fillTop: hovered && hoverFill ? hoverFill : fill || undefined,
    fillBottom: undefined,
    borderColor: border || undefined,
    hoverBorderColor: hoverBorder || undefined,
    textColor: textColor || undefined,
    hoverTextColor: hoverTextColor || undefined,
    glowColor,
    font,
    radius,
  });
}

export function drawTitleScreenHD(ctx, state, combat, time, mouseX, mouseY) {
  // 1. Cached nocturnal gradient sky
  ctx.drawImage(getTitleSkyCanvas(), 0, 0);

  // 2. Twinkling stars
  for (let i = 0; i < STAR_FIELD.length; i++) {
    const s = STAR_FIELD[i];
    const alpha = 0.26 + Math.sin(time * 2.2 + s.phase) * 0.24;
    ctx.fillStyle = `rgba(232, 238, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }

  // 3. Distant glowing palace pagoda silhouettes
  drawPagodaSilhouettesHD(ctx, time);

  // 4. Live animated additive firework bursts behind the UI!
  combat.drawEffectsHD(ctx, time, 0, 0);

  // 5. Rotating Arcane Sigil Crest + Gilded Title & Subtitle
  drawRotatingTitleSigilHD(ctx, HD_WIDTH / 2, 84, time);
  const titleGlowPulse = 0.20 + Math.sin(time * 2.8) * 0.06;
  drawGlow(ctx, HD_WIDTH / 2, 82, 290, COLORS.gold, titleGlowPulse, 'lighter');
  drawGlow(ctx, HD_WIDTH / 2, 82, 170, '#ff6e42', titleGlowPulse * 0.55, 'lighter');

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Deep drop shadow for gilded serif headline
  ctx.font = `700 68px ${FONT_TITLE}`;
  ctx.fillStyle = 'rgba(12, 8, 22, 0.85)';
  ctx.fillText('FUSE & SIGIL', HD_WIDTH / 2 + 3, 86);

  const goldGrad = ctx.createLinearGradient(0, 48, 0, 114);
  goldGrad.addColorStop(0, '#fff4b8');
  goldGrad.addColorStop(0.5, '#ffd45e');
  goldGrad.addColorStop(1, '#d98a2b');
  ctx.fillStyle = goldGrad;
  ctx.fillText('FUSE & SIGIL', HD_WIDTH / 2, 82);

  // Subtitle + ornamental engraved brass divider
  ctx.font = `600 18px ${FONT_UI}`;
  ctx.fillStyle = '#c8d2ff';
  ctx.fillText('INFINITE FIREWORK ROGUELITE', HD_WIDTH / 2, 132);
  ctx.restore();
  drawThemedDivider(ctx, HD_WIDTH / 2 - 210, 152, 420, { color: 'rgba(224, 178, 72, 0.72)' });

  // 6. Seed Input Bar (native HTML <input> sits precisely inside HD_SEED_INPUT_RECT)
  const sr = TITLE_LAYOUT.seedInput;
  ctx.save();
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5cf94';
  ctx.fillText('SEED', sr.x - 16, sr.y + sr.h / 2 + 1);
  ctx.restore();

  drawThemedPanel(ctx, sr.x, sr.y, sr.w, sr.h, {
    variant: 'obsidian',
    radius: 8,
    alpha: 0.96,
    borderColor: state.seedFocused ? COLORS.yellow : 'rgba(201, 162, 75, 0.62)',
    innerBorderColor: state.seedFocused ? 'rgba(255, 224, 66, 0.35)' : 'rgba(243, 207, 116, 0.16)',
    borderWidth: state.seedFocused ? 2.0 : 1.5,
    noRivets: true,
  });

  drawHDButton(ctx, TITLE_LAYOUT.randomBtn, 'RANDOM', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, TITLE_LAYOUT.randomBtn),
    hoverBorder: COLORS.blue,
    hoverTextColor: COLORS.blue,
    font: `700 14px ${FONT_MONO}`,
  });

  // 7. Three Polished Base Magic Selection Cards (with unified 96x96 HD sprites!)
  for (let i = 0; i < BASE_MAGICS.length; i++) {
    const def = BASE_MAGICS[i];
    const card = TITLE_LAYOUT.cards[i];
    const selected = state.selectedMagicIndex === i;
    const hovered = pointInRect(mouseX, mouseY, card);
    const colorInfo = PRIMARY_BY_ID[def.colorId];
    const liftY = selected ? -6 : hovered ? -4 : 0;
    const cy0 = card.y + liftY;

    if (selected || hovered) {
      drawGlow(
        ctx,
        card.x + card.w / 2,
        cy0 + card.h / 2,
        selected ? 215 : 185,
        def.color,
        selected ? 0.20 : 0.11,
        'lighter'
      );
    }

    ctx.save();
    drawThemedPanel(ctx, card.x, cy0, card.w, card.h, {
      variant: 'card',
      radius: 14,
      alpha: selected ? 0.97 : hovered ? 0.95 : 0.91,
      borderColor: selected
        ? def.color
        : hovered
          ? 'rgba(255, 214, 112, 0.92)'
          : 'rgba(201, 162, 75, 0.52)',
      innerBorderColor: selected ? 'rgba(255, 244, 210, 0.28)' : 'rgba(243, 207, 116, 0.16)',
      borderWidth: selected ? 2.6 : hovered ? 2.0 : 1.6,
      topCrown: true,
      topCrownColor: selected ? def.color : hovered ? '#ffd46e' : colorInfo.darkHex,
      shadow: true,
    });

    // Glowing Circular Medallion framing the crisp unified 96x96 HD weapon sprite
    const medX = card.x + card.w / 2;
    const medY = cy0 + 74;
    drawGlow(ctx, medX, medY, 64, def.color, selected ? 0.36 : 0.20, 'lighter');
    ctx.fillStyle = 'rgba(10, 12, 26, 0.92)';
    ctx.beginPath();
    ctx.arc(medX, medY, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = selected ? 2.2 : 1.5;
    ctx.strokeStyle = selected ? def.color : 'rgba(201, 162, 75, 0.45)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(medX, medY, 45, 0, Math.PI * 2);
    ctx.stroke();

    // Unified single-source 96x96 HD weapon sprite!
    drawWeaponIconHD(ctx, def.id, medX, medY, def.color, time, 0.94);

    // Weapon Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 22px ${FONT_UI}`;
    ctx.fillStyle = selected ? '#ffffff' : '#dce2ff';
    ctx.fillText(def.name, card.x + card.w / 2, cy0 + 142);

    // Starter Color Pip Readout Badge (shows 3 Core charge slots: [●][○][○])
    const bw = 166;
    const bh = 26;
    const bx = card.x + (card.w - bw) / 2;
    const by = cy0 + 162;
    roundRectPath(ctx, bx, by, bw, bh, 13);
    ctx.fillStyle = colorInfo.darkHex;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = def.color;
    ctx.stroke();

    // 3 tiny charge pips inside badge
    for (let p = 0; p < 3; p++) {
      const pipX = bx + 18 + p * 12;
      const pipY = by + bh / 2;
      ctx.beginPath();
      ctx.arc(pipX, pipY, 3.8, 0, Math.PI * 2);
      if (p === 0) {
        ctx.fillStyle = def.color;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(pipX - 1, pipY - 1, 1.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(10, 12, 24, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${colorInfo.name.toUpperCase()} CORE 1/3`, bx + 106, by + bh / 2 + 0.5);

    // Style & Playstyle Summary
    ctx.font = `700 13px ${FONT_UI}`;
    ctx.fillStyle = def.color;
    ctx.fillText(def.style.toUpperCase(), card.x + card.w / 2, cy0 + 206);

    ctx.font = `400 13px ${FONT_UI}`;
    ctx.fillStyle = '#aeb8e0';
    const descLines =
      def.id === 'skyrocket'
        ? ['Fast ignited rocket with spark tail.', 'Detonates hard on hit or walls.']
        : def.id === 'romancandle'
          ? ['Fires 3 crackling ember comets', 'in a crisp sweeping fan volley.']
          : ['Lobs a high-arc heavy shell over', 'pillars straight to your cursor.'];
    ctx.fillText(descLines[0], card.x + card.w / 2, cy0 + 228);
    ctx.fillText(descLines[1], card.x + card.w / 2, cy0 + 245);

    // Footer status strip
    if (selected) {
      roundRectPath(ctx, card.x + 2, cy0 + card.h - 28, card.w - 4, 26, 9);
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.font = `800 12px ${FONT_MONO}`;
      ctx.fillStyle = '#090a14';
      ctx.fillText('EQUIPPED', card.x + card.w / 2, cy0 + card.h - 14.5);
    } else {
      ctx.font = `600 12px ${FONT_MONO}`;
      ctx.fillStyle = hovered ? '#ffe07d' : '#5e6894';
      ctx.fillText('CLICK TO SELECT', card.x + card.w / 2, cy0 + card.h - 16);
    }
    ctx.restore();
  }

  // 8. Prominent Gilded START RUN Button
  const activeDef = BASE_MAGICS[state.selectedMagicIndex];
  drawHDButton(ctx, TITLE_LAYOUT.startBtn, 'START RUN', {
    variant: 'primary',
    hovered: pointInRect(mouseX, mouseY, TITLE_LAYOUT.startBtn),
    glowColor: activeDef.color,
    font: `800 22px ${FONT_UI}`,
    radius: 10,
  });

  // 9. Controls Hint & Studio Footer (dynamic Keyboard/Mouse vs Gamepad hints!)
  const isPad = Boolean(state.inputMode === 'gamepad');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = '#8b96c4';
  ctx.fillText(
    isPad
      ? 'LS/D-PAD SELECT  ·  A CONFIRM  ·  START AUDIO  ·  B CREDITS'
      : 'WASD MOVE  ·  LMB FIRE  ·  SPACE DASH  ·  1–3 SELECT WAND',
    HD_WIDTH / 2,
    648
  );

  ctx.font = `500 13px ${FONT_UI}`;
  ctx.fillStyle = '#7c87b5';
  ctx.fillText('McTine Games  |  v1.0.2', HD_WIDTH / 2, 682);
  ctx.restore();

  // Compact top-right HOW TO PLAY, CREDITS & AUDIO · STYLE buttons on Title Screen
  const hb = TITLE_LAYOUT.howToBtn;
  const hbHover = pointInRect(mouseX, mouseY, hb);
  drawThemedButton(ctx, hb.x, hb.y, hb.w, hb.h, 'HOW TO PLAY', {
    variant: 'secondary',
    hovered: hbHover,
    borderColor: 'rgba(201, 162, 75, 0.65)',
    hoverBorderColor: COLORS.blue,
    hoverTextColor: COLORS.blue,
    font: `800 11.5px ${FONT_MONO}`,
    radius: 8,
  });

  const cb = TITLE_LAYOUT.creditsBtn;
  const cbHover = pointInRect(mouseX, mouseY, cb);
  drawThemedButton(ctx, cb.x, cb.y, cb.w, cb.h, 'CREDITS', {
    variant: 'secondary',
    hovered: cbHover,
    borderColor: 'rgba(201, 162, 75, 0.65)',
    hoverBorderColor: COLORS.gold,
    font: `800 11.5px ${FONT_MONO}`,
    radius: 8,
  });

  const tab = TITLE_LAYOUT.audioBtn;
  const tabHover = pointInRect(mouseX, mouseY, tab);
  const audioSettings = AudioEngine.getSettings();
  const audioMuted = audioSettings.muted;
  const styleTag = (AudioEngine.getMusicStyle() || 'arcane').toUpperCase();
  const shortStyle = styleTag === 'ELECTRONIC' ? 'ELEC' : styleTag;
  drawThemedButton(ctx, tab.x, tab.y, tab.w, tab.h, '', {
    variant: 'secondary',
    hovered: tabHover,
    borderColor: audioMuted ? '#ff6b8a' : 'rgba(201, 162, 75, 0.65)',
    hoverBorderColor: audioMuted ? '#ff9db2' : COLORS.gold,
    radius: 8,
  });
  drawSpeakerIcon(ctx, tab.x + 20, tab.y + tab.h / 2, 7.5, audioMuted, tabHover ? '#ffffff' : audioMuted ? '#ff8a96' : '#f3cf74');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = tabHover ? '#ffffff' : audioMuted ? '#ff9eb2' : '#f3cf74';
  ctx.fillText(audioMuted ? 'AUDIO · MUTED' : `AUDIO · ${shortStyle}`, tab.x + 36, tab.y + tab.h / 2 + 0.5);
  ctx.restore();
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color, filled = false) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function drawHUDHD(ctx, gameState, player, arena, remainingEnemies, time, mouseX = -999, mouseY = -999, waveInfo = null) {
  // =====================================================================
  // TOP BAR (y = 0..48) — Forged Imperial Brass & Obsidian Rail
  // =====================================================================
  ctx.save();
  drawThemedPanel(ctx, 0, 0, HD_WIDTH, HD_TOP_HUD_H, {
    variant: 'hudBar',
    edgeSide: 'bottom',
    alpha: 0.94,
  });

  // Left: ROOM 1 · PALACE COURTYARD
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 18px ${FONT_UI}`;
  ctx.fillStyle = COLORS.gold;
  const roomText = `ROOM ${arena.roomIndex}`;
  ctx.fillText(roomText, 24, 24);
  const rw = ctx.measureText(roomText).width;

  ctx.font = `600 16px ${FONT_UI}`;
  ctx.fillStyle = '#5f6a99';
  ctx.fillText('·', 24 + rw + 10, 24);
  ctx.fillStyle = '#e5e9ff';
  ctx.fillText(arena.biomeName, 24 + rw + 26, 24);

  // Eclipse Loop badge (Room 31+ or toggled via Test Lab)
  if (arena.isEclipse) {
    const bw = ctx.measureText(arena.biomeName).width;
    const ex = 24 + rw + 26 + bw + 14;
    roundRectPath(ctx, ex, 12, 134, 24, 12);
    ctx.fillStyle = 'rgba(72, 14, 42, 0.94)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#ff4f79';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 10px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe085';
    ctx.fillText(`LOOP ${arena.loop || 2} · ECLIPSE`, ex + 67, 24.5);
    ctx.textAlign = 'left';
  }

  // Center: SEED: SIGIL-4821 monospace pill
  const seedLabel = `SEED: ${gameState.seed}`;
  ctx.font = `700 14px ${FONT_MONO}`;
  const pillW = Math.max(186, ctx.measureText(seedLabel).width + 32);
  const pillX = HD_WIDTH / 2 - pillW / 2;
  roundRectPath(ctx, pillX, 9, pillW, 30, 15);
  ctx.fillStyle = 'rgba(20, 24, 48, 0.9)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(130, 148, 215, 0.35)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c2cbff';
  ctx.fillText(seedLabel, HD_WIDTH / 2, 24.5);

  // Right: BUILD (N) [TAB] button + SPARKS Currency pill + FOES counter (or PORTAL OPEN!) + Audio button
  const upgradeCount = countTotalCollectedUpgrades(player, gameState && gameState.runState);
  const bb = HUD_BUILD_BTN;
  const bbHover = pointInRect(mouseX, mouseY, bb);
  drawThemedButton(ctx, bb.x, bb.y, bb.w, bb.h, `BUILD (${upgradeCount}) [TAB]`, {
    variant: 'secondary',
    hovered: bbHover,
    borderColor: bbHover ? '#ffe885' : 'rgba(201, 162, 75, 0.62)',
    hoverBorderColor: '#ffe885',
    textColor: bbHover ? '#ffffff' : '#ffe599',
    font: `800 10.5px ${FONT_MONO}`,
    radius: 6,
  });

  const sparksVal = (player && player.sparks) || 0;
  const spRect = HUD_SPARKS_RECT;
  const spHover = pointInRect(mouseX, mouseY, spRect);
  roundRectPath(ctx, spRect.x, spRect.y, spRect.w, spRect.h, 14);
  ctx.fillStyle = spHover ? 'rgba(66, 48, 22, 0.96)' : 'rgba(42, 32, 16, 0.92)';
  ctx.fill();
  ctx.lineWidth = spHover ? 1.6 : 1.2;
  ctx.strokeStyle = spHover ? '#ffe885' : 'rgba(255, 208, 77, 0.55)';
  ctx.stroke();
  drawGlow(ctx, spRect.x + 16, 24, 14, '#FFD452', 0.42, 'lighter');
  // Crisp tiny golden coin/diamond icon
  ctx.fillStyle = '#FFE066';
  ctx.beginPath();
  ctx.moveTo(spRect.x + 16, 16.5);
  ctx.lineTo(spRect.x + 21.5, 24);
  ctx.lineTo(spRect.x + 16, 31.5);
  ctx.lineTo(spRect.x + 10.5, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(spRect.x + 16, 22.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = `800 12.5px ${FONT_MONO}`;
  ctx.fillStyle = '#FFE58F';
  const spStr = `${sparksVal}`;
  ctx.fillText(spStr, spRect.x + 27, 24.5);
  const spNumW = ctx.measureText(spStr).width;
  ctx.font = `700 9.5px ${FONT_MONO}`;
  ctx.fillStyle = '#C9A24B';
  ctx.fillText('SPARKS', spRect.x + 31 + spNumW, 24.5);

  const rightTextX = HD_WIDTH - 72;
  ctx.textAlign = 'right';
  if (remainingEnemies > 0) {
    ctx.font = `800 16px ${FONT_UI}`;
    const showWave = waveInfo && waveInfo.totalWaves > 1;
    const foeText = showWave
      ? `W${waveInfo.currentWave}/${waveInfo.totalWaves} · FOES: ${remainingEnemies}`
      : `FOES: ${remainingEnemies}`;
    ctx.fillStyle = '#ff7080';
    ctx.fillText(foeText, rightTextX, 24);
    const fw = ctx.measureText(foeText).width;
    drawGlow(ctx, rightTextX - fw - 16, 24, 14, COLORS.red, 0.55, 'lighter');
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(rightTextX - fw - 16, 24, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd1d6';
    ctx.beginPath();
    ctx.arc(rightTextX - fw - 18, 22, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const pulse = Math.sin(time * 7) * 0.5 + 0.5;
    drawGlow(ctx, rightTextX - 66, 24, 58, COLORS.blue, 0.25 + pulse * 0.18, 'lighter');
    ctx.font = `800 18px ${FONT_UI}`;
    ctx.fillStyle = pulse > 0.5 ? COLORS.yellow : COLORS.blue;
    ctx.fillText('PORTAL OPEN!', rightTextX, 24);
  }

  // Compact Audio / Pause Quick Button tucked cleanly at top-right edge
  const ab = HUD_AUDIO_BTN;
  const abHover = pointInRect(mouseX, mouseY, ab);
  const abMuted = AudioEngine.getSettings().muted;
  drawThemedButton(ctx, ab.x, ab.y, ab.w, ab.h, '', {
    variant: 'secondary',
    hovered: abHover,
    borderColor: abMuted ? '#ff6b8a' : 'rgba(201, 162, 75, 0.58)',
    hoverBorderColor: abMuted ? '#ff9db2' : COLORS.gold,
    radius: 6,
  });
  drawSpeakerIcon(ctx, ab.x + ab.w / 2, ab.y + ab.h / 2, 7.5, abMuted, abHover ? '#ffffff' : abMuted ? '#ff8a96' : '#f3cf74');

  // =====================================================================
  // BOTTOM BAR (y = 648..720) — Forged Imperial Brass & Obsidian Rail
  // =====================================================================
  const by = HD_HEIGHT - HD_BOTTOM_HUD_H;
  drawThemedPanel(ctx, 0, by, HD_WIDTH, HD_BOTTOM_HUD_H, {
    variant: 'hudBar',
    edgeSide: 'top',
    alpha: 0.96,
  });

  // ---- Left Zone (x = 18..366): HP Bar (+ Barrier Overlay) + Pyro Dash Bar (+ Charge Pips) + Active Firework Slot ----
  const barrierVal = Math.max(0, Math.ceil(player.barrier || 0));
  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = barrierVal > 0 ? '#ffd166' : player.shieldCharges > 0 ? '#7ce2ff' : '#ff8a96';
  const hpHdr = barrierVal > 0
    ? `HP (+${barrierVal})`
    : player.shieldCharges > 0
      ? `HP (+${player.shieldCharges} SHLD)`
      : 'HEALTH';
  ctx.fillText(hpHdr, 18, by + 16);

  const hpShakeT = player.hpBarShakeTimer || 0;
  const hpShakeRatio = Math.max(0, Math.min(1, hpShakeT / 0.28));
  const hpJoltX = hpShakeT > 0 ? Math.sin(time * 95) * 5 * hpShakeRatio : 0;
  const hpJoltY = hpShakeT > 0 ? Math.cos(time * 110) * 3.5 * hpShakeRatio : 0;
  const hpX = 18 + hpJoltX;
  const hpY = by + 28 + hpJoltY;
  const hpW = 132;
  const hpH = 24;
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  const hpTrailRatio = Math.max(hpRatio, Math.min(1, (player.hpTrail !== undefined ? player.hpTrail : player.hp) / Math.max(1, player.maxHp)));
  const lowDanger = hpRatio > 0 && hpRatio <= 0.25;
  const lowBlink = lowDanger && Math.floor(time * 9) % 2 === 0;
  const hpBorderCol = hpShakeT > 0.12
    ? '#ffffff'
    : hpShakeT > 0
      ? '#ff3b5c'
      : lowDanger
        ? (Math.sin(time * Math.PI * 2 * 1.3) > 0 ? '#ff3b5c' : '#ff8a96')
        : barrierVal > 0
          ? '#ffd166'
          : player.shieldCharges > 0
            ? '#5ecbff'
            : 'rgba(201, 162, 75, 0.78)';

  drawThemedBar(ctx, hpX, hpY, hpW, hpH, hpRatio, {
    bg: '#160d1c',
    borderColor: hpBorderCol,
    fillTop: lowBlink ? '#ff99a5' : '#ff5e73',
    fillBottom: '#9e1732',
    label: barrierVal > 0 ? `${Math.ceil(player.hp)} +${barrierVal}` : `${Math.ceil(player.hp)}/${player.maxHp}`,
    font: `700 11px ${FONT_MONO}`,
    radius: 6,
    endCaps: true,
  });

  // Trailing white-amber damage chunk behind/between current HP and hpTrail!
  if (hpTrailRatio > hpRatio + 0.005) {
    const startPx = hpX + 2 + (hpW - 4) * hpRatio;
    const chunkW = Math.max(2, (hpW - 4) * (hpTrailRatio - hpRatio));
    ctx.save();
    ctx.fillStyle = hpShakeT > 0.10 ? '#fff6d6' : '#ffcf6b';
    ctx.fillRect(startPx, hpY + 3, chunkW, hpH - 6);
    // Re-draw crisp centered HP text above trailing chunk
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 11px ${FONT_MONO}`;
    const hpLbl = barrierVal > 0 ? `${Math.ceil(player.hp)} +${barrierVal}` : `${Math.ceil(player.hp)}/${player.maxHp}`;
    ctx.fillStyle = 'rgba(8, 6, 14, 0.9)';
    ctx.fillText(hpLbl, hpX + hpW / 2 + 1, hpY + hpH / 2 + 1.5);
    ctx.fillStyle = '#fff9d6';
    ctx.fillText(hpLbl, hpX + hpW / 2, hpY + hpH / 2 + 0.5);
    ctx.restore();
  }

  // Translucent gleaming golden-amber Barrier HP overlay on Health bar (*Cinder Brooch*)
  if (barrierVal > 0) {
    const barRatio = Math.max(0, Math.min(1, barrierVal / Math.max(1, player.maxHp)));
    const bw = Math.max(4, (hpW - 4) * barRatio);
    ctx.save();
    roundRectPath(ctx, hpX + 2, hpY + 2, bw, hpH - 4, 4);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.56)';
    ctx.fill();
    ctx.strokeStyle = '#fff5c4';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Re-draw crisp readout on top of barrier sheen
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(8, 6, 14, 0.9)';
    ctx.fillText(`${Math.ceil(player.hp)} +${barrierVal}`, hpX + hpW / 2 + 1, hpY + hpH / 2 + 1.5);
    ctx.fillStyle = '#fff9d6';
    ctx.fillText(`${Math.ceil(player.hp)} +${barrierVal}`, hpX + hpW / 2, hpY + hpH / 2 + 0.5);
    ctx.restore();
  }

  const dashX = 160;
  const dashY = by + 28;
  const dashW = 92;
  const dashH = 24;
  const maxCharges = Math.max(1, player.maxDashCharges || 1);
  const curCharges = Math.max(0, Math.min(maxCharges, player.dashCharges !== undefined ? player.dashCharges : 1));
  const dashMax = player.dashMaxCooldown || 1.1;
  const dashReady = curCharges > 0;
  const dashRatio = curCharges >= maxCharges ? 1 : Math.max(0, 1 - player.dashCooldown / dashMax);

  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = dashReady ? COLORS.gold : '#7782ad';
  ctx.fillText(maxCharges > 1 ? `DASH ${curCharges}/${maxCharges}` : 'DASH', dashX, by + 16);

  drawThemedBar(ctx, dashX, dashY, dashW, dashH, dashRatio, {
    bg: '#0f1324',
    borderColor: dashReady ? 'rgba(243, 207, 116, 0.85)' : 'rgba(110, 125, 180, 0.45)',
    fillTop: dashReady ? '#ffe285' : '#6375b8',
    fillBottom: dashReady ? '#c98824' : '#354173',
    label: dashReady ? 'SPACE' : `${player.dashCooldown.toFixed(1)}s`,
    labelColor: dashReady ? '#141021' : '#eef2ff',
    font: `800 10px ${FONT_MONO}`,
    radius: 6,
  });

  // Segmented charge pips along bottom edge of DASH bar when maxDashCharges > 1 (*Twin Fuse Chamber*)
  if (maxCharges > 1) {
    const pipGap = 3;
    const pipW = (dashW - 8 - pipGap * (maxCharges - 1)) / maxCharges;
    for (let c = 0; c < maxCharges; c++) {
      const px = dashX + 4 + c * (pipW + pipGap);
      ctx.fillStyle = c < curCharges ? '#ffe885' : 'rgba(20, 24, 44, 0.9)';
      ctx.fillRect(px, dashY + dashH - 4, pipW, 3);
    }
  }

  // Active Firework Slot (RMB / Q)
  const actX = 262;
  const actY = by + 10;
  const actW = 96;
  const actH = 52;
  const activeDef = player.activeId ? ALL_ITEMS_BY_ID.get(player.activeId) : null;
  const actReady = Boolean(activeDef && player.activeCooldown <= 0);
  const actCdRatio = activeDef && activeDef.cooldown > 0 ? Math.max(0, 1 - player.activeCooldown / activeDef.cooldown) : 0;

  drawThemedPanel(ctx, actX, actY, actW, actH, {
    variant: 'card',
    radius: 7,
    alpha: actReady ? 0.98 : 0.92,
    borderColor: activeDef ? (actReady ? activeDef.color : 'rgba(140, 152, 204, 0.45)') : 'rgba(201, 162, 75, 0.28)',
    borderWidth: actReady ? 1.8 : 1.3,
    noRivets: true,
  });

  if (activeDef) {
    if (actReady) drawGlow(ctx, actX + 22, actY + 26, 22, activeDef.color, 0.34, 'lighter');
    ctx.drawImage(getItemIconHD(activeDef.id, activeDef.color), actX + 6, actY + 10, 32, 32);
    // Cooldown bar overlay
    if (!actReady) {
      ctx.fillStyle = 'rgba(8, 10, 20, 0.58)';
      ctx.fillRect(actX + 2, actY + 2, actW - 4, (actH - 4) * (1 - actCdRatio));
    }
    ctx.textAlign = 'left';
    ctx.font = `800 9px ${FONT_MONO}`;
    ctx.fillStyle = actReady ? '#ffe885' : '#8b96c4';
    ctx.fillText('RMB / Q', actX + 42, actY + 16);
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = actReady ? activeDef.color : '#dce2ff';
    ctx.fillText(actReady ? 'READY!' : `${player.activeCooldown.toFixed(1)}s`, actX + 42, actY + 34);
  } else {
    ctx.textAlign = 'center';
    ctx.font = `700 9px ${FONT_MONO}`;
    ctx.fillStyle = '#5c668f';
    ctx.fillText('RMB / Q', actX + actW / 2, actY + 18);
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = '#4c567d';
    ctx.fillText('NO ACTIVE', actX + actW / 2, actY + 34);
  }

  // Subtle vertical divider
  ctx.fillStyle = 'rgba(130, 148, 215, 0.22)';
  ctx.fillRect(368, by + 12, 1, 48);

  // ---- Center Zone (x = 376..760): Independent 3-Layer Sigil Display ----
  const coreResolved = resolveLayerColor('core', player.sigil.core, time);
  const ringResolved = resolveLayerColor('ring', player.sigil.ring, time);
  const sparkResolved = resolveLayerColor('sparks', player.sigil.sparks, time);

  const drawChargePips = (cx, py, charges, maxCharges) => {
    const gap = 10;
    const startX = cx - ((maxCharges - 1) * gap) / 2;
    for (let i = 0; i < maxCharges; i++) {
      const px = startX + i * gap;
      const ch = charges[i];
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      if (ch && PRIMARY_DEFS[ch]) {
        ctx.fillStyle = PRIMARY_DEFS[ch].hex;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1d2340';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#4c5785';
        ctx.stroke();
      }
    }
  };

  const symY = by + 26;
  const coreX = 434;
  const ringX = 566;
  const starX = 696;

  // 1) CORE — Large filled glowing circle (max 3 charges)
  if (!coreResolved.empty) {
    drawGlow(ctx, coreX, symY, 26, coreResolved.hex, 0.42 + Math.sin(time * 5) * 0.08, 'lighter');
    ctx.fillStyle = coreResolved.darkHex;
    ctx.beginPath(); ctx.arc(coreX, symY, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = coreResolved.hex;
    ctx.beginPath(); ctx.arc(coreX, symY, 12.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(coreX - 3.8, symY - 3.8, 3.0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = '#485380';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(coreX, symY, 12.5, 0, Math.PI * 2); ctx.stroke();
  }
  drawChargePips(coreX, by + 48, coreResolved.charges, 3);
  ctx.textAlign = 'center';
  ctx.font = `700 10px ${FONT_MONO}`;
  ctx.fillStyle = coreResolved.empty ? '#6f7aa8' : coreResolved.hex;
  ctx.fillText(coreResolved.empty ? 'CORE' : coreResolved.name.toUpperCase(), coreX, by + 61);

  // 2) RING — Medium outlined glowing ring (max 2 charges)
  if (!ringResolved.empty) {
    drawGlow(ctx, ringX, symY, 22, ringResolved.hex, 0.36 + Math.sin(time * 4.5 + 1) * 0.07, 'lighter');
    ctx.strokeStyle = ringResolved.hex;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(ringX, symY, 11.2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(ringX, symY, 11.2, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = '#4d5885';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ringX, symY, 10.5, 0, Math.PI * 2); ctx.stroke();
  }
  drawChargePips(ringX, by + 48, ringResolved.charges, 2);
  ctx.font = `700 10px ${FONT_MONO}`;
  ctx.fillStyle = ringResolved.empty ? '#6f7aa8' : ringResolved.hex;
  ctx.fillText(ringResolved.empty ? 'RING' : ringResolved.name.toUpperCase(), ringX, by + 61);

  // 3) SPARKS — Small 4-point glowing star (max 1 charge)
  if (!sparkResolved.empty) {
    drawGlow(ctx, starX, symY, 20, sparkResolved.hex, 0.38 + Math.sin(time * 6 + 2) * 0.08, 'lighter');
    drawFourPointStar(ctx, starX, symY, 12.2, 4.6, sparkResolved.hex, true);
    drawFourPointStar(ctx, starX, symY, 5.2, 2.0, '#ffffff', true);
  } else {
    drawFourPointStar(ctx, starX, symY, 11, 4.2, '#4d5885', false);
  }
  drawChargePips(starX, by + 48, sparkResolved.charges, 1);
  ctx.font = `700 10px ${FONT_MONO}`;
  ctx.fillStyle = sparkResolved.empty ? '#6f7aa8' : sparkResolved.hex;
  ctx.fillText(sparkResolved.empty ? 'SPARKS' : sparkResolved.name.toUpperCase(), starX, by + 61);

  // Subtle vertical divider
  ctx.fillStyle = 'rgba(130, 148, 215, 0.22)';
  ctx.fillRect(760, by + 12, 1, 48);

  // ---- Right Zone (x = 774..1260): Unified Weapon Badge + Key Hints + Modifier Badges ----
  const def = player.magicDef;
  drawGlow(ctx, 796, by + 29, 26, def.color, 0.28, 'lighter');
  drawWeaponIconHD(ctx, def.id, 796, by + 29, def.color, time, 0.46);

  // Equipped Base Magic cleanly confined to left side of right zone
  ctx.textAlign = 'left';
  ctx.font = `700 14px ${FONT_UI}`;
  ctx.fillStyle = '#f0f3ff';
  ctx.fillText(def.name, 826, by + 19);

  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = def.color;
  ctx.fillText(def.style.toUpperCase(), 826, by + 34);

  // Key hints cleanly right-aligned (Production-safe + dynamic Gamepad prompts!)
  const isPadHud = Boolean(gameState && gameState.inputMode === 'gamepad');
  const isDebugHud = Boolean(gameState && gameState.debugMode);
  ctx.textAlign = 'right';
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = '#8b96c4';
  const hudHintText = isPadHud
    ? 'LS MOVE · RS AIM · RT FIRE · LT DASH · X ACTIVE · START PAUSE'
    : isDebugHud
      ? 'LMB · RMB/Q · SPACE · R · F2 · T: LAB · ESC'
      : 'LMB FIRE · RMB/Q ACTIVE · SPACE DASH · R RETRY · ESC PAUSE';
  ctx.fillText(hudHintText, HD_WIDTH - 18, by + 20);

  // Compact active Direction & Shape stack badges along bottom-right row
  const badges = [];
  const allModDefs = [...DIRECTION_MODIFIERS, ...SHAPE_MODIFIERS];
  for (let i = 0; i < allModDefs.length; i++) {
    const md = allModDefs[i];
    const count = (player.modifiers && player.modifiers[md.id]) || 0;
    if (count > 0) badges.push({ label: `${md.badge} x${count}`, color: md.color, def: md, count });
  }

  let bxCursor = 826;
  const badgeY = by + 48;
  const badgeH = 16;
  let hudTooltip = null;
  if (spHover) {
    hudTooltip = {
      x: spRect.x + spRect.w / 2,
      y: spRect.y + spRect.h + 10,
      below: true,
      title: 'SPARKS (SHOP CURRENCY)',
      tag: `${sparksVal} GOLD`,
      color: '#ffe066',
      body: 'Shop Currency: Spend Sparks at Event Sanctuaries in Rooms 9, 19, 29.',
    };
  }
  ctx.textAlign = 'center';
  ctx.font = `700 10px ${FONT_MONO}`;
  if (badges.length === 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5c668f';
    ctx.fillText(
      isDebugHud ? 'NO MODIFIERS  ·  PRESS [T] FOR TEST LAB' : 'NO MODIFIERS YET  ·  TAB: BUILD & DPS',
      bxCursor,
      badgeY + 8
    );
  } else {
    for (let i = 0; i < badges.length; i++) {
      const b = badges[i];
      const tw = ctx.measureText(b.label).width + 12;
      if (bxCursor + tw > HD_WIDTH - 16) break;
      const bRect = { x: bxCursor, y: badgeY, w: tw, h: badgeH };
      if (pointInRect(mouseX, mouseY, bRect)) {
        hudTooltip = {
          x: bRect.x + tw / 2,
          y: by - 12,
          below: false,
          title: `${b.def.name} (x${b.count})`,
          tag: b.def.category || 'MODIFIER',
          color: b.color,
          body: b.def.desc || '',
        };
      }
      roundRectPath(ctx, bxCursor, badgeY, tw, badgeH, 4);
      ctx.fillStyle = 'rgba(20, 24, 46, 0.95)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = b.color;
      ctx.stroke();
      ctx.fillStyle = b.color;
      ctx.fillText(b.label, bxCursor + tw / 2, badgeY + badgeH / 2 + 0.5);
      bxCursor += tw + 5;
    }
  }

  // Hover tooltips for Active Firework Box & CORE / RING / SPARKS orbs
  if (!hudTooltip && pointInRect(mouseX, mouseY, { x: actX, y: actY, w: actW, h: actH })) {
    hudTooltip = activeDef
      ? {
          x: actX + actW / 2,
          y: by - 12,
          below: false,
          title: activeDef.name,
          tag: `ACTIVE · ${activeDef.cooldown}s CD`,
          color: activeDef.color,
          body: activeDef.desc || activeDef.shortDesc || '',
        }
      : {
          x: actX + actW / 2,
          y: by - 12,
          below: false,
          title: 'Active Firework Slot',
          tag: 'RMB / Q',
          color: '#9aa4cc',
          body: 'Equip an Active Firework from rewards or Event Sanctuaries.',
        };
  }
  const layerHoverZones = [
    { key: 'core', cx: coreX, res: coreResolved, max: 3, role: 'SLOT 1: CORE · Main explosion power & blast' },
    { key: 'ring', cx: ringX, res: ringResolved, max: 2, role: 'SLOT 2: RING · Area control & status effect' },
    { key: 'sparks', cx: starX, res: sparkResolved, max: 1, role: 'SLOT 3: SPARKS · Secondary combo trigger' },
  ];
  if (!hudTooltip) {
    for (const lz of layerHoverZones) {
      if (pointInRect(mouseX, mouseY, { x: lz.cx - 56, y: by + 4, w: 112, h: 64 })) {
        hudTooltip = {
          x: lz.cx,
          y: by - 12,
          below: false,
          title: lz.res.empty ? `${lz.key.toUpperCase()} (EMPTY)` : `${lz.key.toUpperCase()}: ${lz.res.name.toUpperCase()} (${lz.res.count}/${lz.max})`,
          tag: lz.res.empty ? 'EMPTY' : 'SIGIL LAYER',
          color: lz.res.empty ? '#9aa4cc' : lz.res.hex,
          body: lz.res.empty ? lz.role : formatLayerSubtitle(lz.res, lz.role, ': '),
        };
        break;
      }
    }
  }

  // ---- RoR2-Style Compact Overflow-Safe Passive & Cursed Inventory Strip (24 slots/row, 26x26!) ----
  const invEntries = getInventoryEntries(player);
  if (invEntries.length > 0) {
    const tile = 26;
    const gap = 4;
    const perRow = 24;
    const maxVisible = Math.min(invEntries.length, perRow);
    const overflowCount = invEntries.length - maxVisible;
    const stripY = by - tile - 6;
    const slotCount = maxVisible + (overflowCount > 0 ? 1 : 0);
    const totalW = slotCount * tile + (slotCount - 1) * gap;
    const startX = Math.max(18, HD_WIDTH / 2 - totalW / 2);

    drawThemedPanel(ctx, startX - 8, stripY - 4, totalW + 16, tile + 8, {
      variant: 'obsidian',
      radius: 8,
      alpha: 0.84,
      borderColor: 'rgba(201, 162, 75, 0.42)',
      borderWidth: 1.2,
      noRivets: true,
    });

    let hoveredEntry = null;
    let hoveredRect = null;

    for (let i = 0; i < maxVisible; i++) {
      const en = invEntries[i];
      const tx = startX + i * (tile + gap);
      const ty = stripY;
      const rInfo = en.isCursed ? RARITY_COLORS.cursed : RARITY_COLORS[en.def.rarity] || RARITY_COLORS.common;
      const rect = { x: tx, y: ty, w: tile, h: tile };
      const isHover = pointInRect(mouseX, mouseY, rect);
      if (isHover) {
        hoveredEntry = en;
        hoveredRect = rect;
      }

      roundRectPath(ctx, tx, ty, tile, tile, 4);
      ctx.fillStyle = isHover ? 'rgba(32, 38, 68, 0.96)' : 'rgba(14, 18, 36, 0.92)';
      ctx.fill();
      ctx.lineWidth = isHover ? 1.8 : 1.2;
      ctx.strokeStyle = rInfo.border;
      ctx.stroke();

      ctx.drawImage(getItemIconHD(en.id, en.def.color), tx + 1, ty + 1, tile - 2, tile - 2);

      if (en.count > 1) {
        ctx.fillStyle = 'rgba(8, 10, 20, 0.94)';
        ctx.beginPath();
        ctx.roundRect(tx + tile - 14, ty + tile - 10, 14, 10, 2);
        ctx.fill();
        ctx.textAlign = 'right';
        ctx.font = `800 8px ${FONT_MONO}`;
        ctx.fillStyle = '#ffe58f';
        ctx.fillText(`x${en.count}`, tx + tile - 1, ty + tile - 4.5);
      }
    }

    // Overflow "+N" indicator if owning > 24 distinct Passives/Cursed items
    if (overflowCount > 0) {
      const ox = startX + maxVisible * (tile + gap);
      roundRectPath(ctx, ox, stripY, tile, tile, 4);
      ctx.fillStyle = 'rgba(28, 34, 62, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(243, 207, 116, 0.65)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `800 9px ${FONT_MONO}`;
      ctx.fillStyle = '#ffe58f';
      ctx.fillText(`+${overflowCount}`, ox + tile / 2, stripY + tile / 2 + 0.5);
    }

    // Crisp Hover Tooltip above hovered inventory icon
    if (hoveredEntry && hoveredRect) {
      const en = hoveredEntry;
      const rInfo = en.isCursed ? RARITY_COLORS.cursed : RARITY_COLORS[en.def.rarity] || RARITY_COLORS.common;
      const tw = 286;
      const th = en.isCursed ? 86 : 68;
      const tpx = Math.max(12, Math.min(HD_WIDTH - tw - 12, hoveredRect.x + tile / 2 - tw / 2));
      const tpy = hoveredRect.y - th - 10;

      drawThemedPanel(ctx, tpx, tpy, tw, th, {
        variant: en.isCursed ? 'crimson' : 'obsidian',
        radius: 8,
        alpha: 0.97,
        borderColor: rInfo.border,
        borderWidth: 1.6,
        shadow: true,
        noRivets: true,
      });

      ctx.textAlign = 'left';
      ctx.font = `800 13px ${FONT_UI}`;
      ctx.fillStyle = rInfo.text;
      ctx.fillText(`${en.def.name}${en.count > 1 ? ` (x${en.count})` : ''}`, tpx + 10, tpy + 18);

      ctx.textAlign = 'right';
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.fillStyle = rInfo.border;
      ctx.fillText(rInfo.label, tpx + tw - 10, tpy + 18);

      ctx.textAlign = 'left';
      ctx.font = `500 11px ${FONT_UI}`;
      if (en.isCursed) {
        ctx.fillStyle = '#7dffb3';
        ctx.fillText(`+ ${en.def.powerText}`, tpx + 10, tpy + 42);
        ctx.fillStyle = '#ff6b8a';
        ctx.fillText(`! ${en.def.curseText}`, tpx + 10, tpy + 62);
      } else {
        ctx.fillStyle = '#c8d2ff';
        ctx.fillText(en.def.shortDesc || en.def.desc, tpx + 10, tpy + 44, tw - 20);
      }
    }
  }

  // Render crisp generic HUD tooltip (SPARKS pill, CORE/RING/SPARKS orbs, Active slot, Mod badges)
  if (hudTooltip) {
    const tw = 310;
    const th = 72;
    const tpx = Math.max(12, Math.min(HD_WIDTH - tw - 12, hudTooltip.x - tw / 2));
    const tpy = hudTooltip.below
      ? hudTooltip.y
      : Math.max(HD_TOP_HUD_H + 8, hudTooltip.y - th - (invEntries.length > 0 ? 34 : 0));

    drawThemedPanel(ctx, tpx, tpy, tw, th, {
      variant: 'obsidian',
      radius: 8,
      alpha: 0.97,
      borderColor: hudTooltip.color || '#ffe066',
      borderWidth: 1.6,
      shadow: true,
      noRivets: true,
    });
    ctx.textAlign = 'left';
    ctx.font = `800 12.5px ${FONT_UI}`;
    ctx.fillStyle = hudTooltip.color || '#ffe58f';
    ctx.fillText(hudTooltip.title, tpx + 12, tpy + 19, tw - 108);
    ctx.textAlign = 'right';
    ctx.font = `700 9px ${FONT_MONO}`;
    ctx.fillStyle = '#c9a24b';
    ctx.fillText(hudTooltip.tag, tpx + tw - 12, tpy + 19);
    ctx.textAlign = 'left';
    ctx.font = `500 11px ${FONT_UI}`;
    ctx.fillStyle = '#dbe2ff';
    const wLines = wrapTextLines(ctx, hudTooltip.body, tw - 24);
    wLines.slice(0, 2).forEach((ln, li) => ctx.fillText(ln, tpx + 12, tpy + 40 + li * 15));
  }

  ctx.restore();
}

// =========================================================================
// REWARD SELECTION SCREEN OVERLAY (Milestone 3 — Portal-Triggered)
// =========================================================================
function getRewardLayout(count) {
  const n = Math.max(1, count);
  const gap = n >= 4 ? 18 : 28;
  const cardW = n >= 4 ? 276 : 330;
  const cardH = 408;
  const totalW = n * cardW + (n - 1) * gap;
  const startX = (HD_WIDTH - totalW) / 2;
  const startY = 148;

  const cards = [];
  for (let i = 0; i < n; i++) {
    const x = startX + i * (cardW + gap);
    cards.push({
      index: i,
      rect: { x, y: startY, w: cardW, h: cardH },
      banBtn: { x: x + 22, y: startY + cardH - 42, w: cardW - 44, h: 28 },
    });
  }

  return {
    cards,
    rerollBtn: { x: HD_WIDTH / 2 - 220, y: 584, w: 204, h: 46 },
  };
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const test = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = words[i];
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function handleRewardClick(hx, hy, choices, runState) {
  if (!Array.isArray(choices) || choices.length === 0) return { action: 'none' };
  const layout = getRewardLayout(choices.length);

  if (pointInRect(hx, hy, layout.rerollBtn) && runState && runState.rerolls > 0) {
    return { action: 'reroll' };
  }

  for (let i = 0; i < layout.cards.length; i++) {
    const c = layout.cards[i];
    if (pointInRect(hx, hy, c.banBtn)) {
      if (runState && runState.bans > 0) return { action: 'ban', index: i };
      return { action: 'none' };
    }
    if (pointInRect(hx, hy, c.rect)) {
      return { action: 'pick', index: i };
    }
  }
  return { action: 'none' };
}

// Sleek Corner Arcane Mini-Radar (Patch 4D-2)
// Compact 148x92 px tucked cleanly below the Top HUD bar in the top-right corner!
export function drawMiniRadarHD(ctx, camera, arena, player, enemies, portalOpen, portalX, portalY, time) {
  if (!arena) return;
  const rw = 148;
  const rh = 92;
  const rx = HD_WIDTH - 166; // 1114
  const ry = 62;
  const pad = 6;
  const ix = rx + pad;
  const iy = ry + pad;
  const iw = rw - pad * 2;
  const ih = rh - pad * 2;

  const toRX = (wx) => ix + Math.max(0, Math.min(1, wx / WORLD_W)) * iw;
  const toRY = (wy) => iy + Math.max(0, Math.min(1, wy / WORLD_H)) * ih;

  ctx.save();
  // Translucent dark-obsidian glass radar framed with thin antique brass
  drawThemedPanel(ctx, rx, ry, rw, rh, {
    variant: 'obsidian',
    radius: 7,
    alpha: 0.72,
    borderWidth: 1.5,
    innerInset: 3,
    filigreeSize: 7,
    filigreeInset: 2,
    shadow: true,
    textureAlpha: 0.25,
  });

  // Scaled arena floor bounds
  const fx = toRX(FLOOR_MIN_X);
  const fy = toRY(FLOOR_MIN_Y);
  const fw = toRX(FLOOR_MAX_X) - fx;
  const fh = toRY(FLOOR_MAX_Y) - fy;
  ctx.fillStyle = 'rgba(20, 26, 48, 0.48)';
  ctx.fillRect(fx, fy, fw, fh);
  ctx.strokeStyle = 'rgba(201, 162, 75, 0.32)';
  ctx.lineWidth = 1;
  ctx.strokeRect(fx, fy, fw, fh);

  // Subtle dark squares for pillars & prism crystals
  if (arena.pillars) {
    for (let i = 0; i < arena.pillars.length; i++) {
      const p = arena.pillars[i];
      const px = toRX(p.x);
      const py = toRY(p.y);
      const pw = Math.max(2.5, (p.w / WORLD_W) * iw);
      const ph = Math.max(2.5, (p.h / WORLD_H) * ih);
      ctx.fillStyle = p.isPrism ? 'rgba(92, 225, 255, 0.42)' : 'rgba(8, 10, 18, 0.78)';
      ctx.fillRect(px, py, pw, ph);
    }
  }

  // Faint dotted white rectangle showing current camera viewport
  if (camera) {
    const vx = toRX(camera.x);
    const vy = toRY(camera.y);
    const vw = (VIEWPORT_W / WORLD_W) * iw;
    const vh = (VIEWPORT_H / WORLD_H) * ih;
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1;
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.setLineDash([]);
    ctx.restore();
  }

  const pulse = 0.75 + Math.sin(time * 7) * 0.25;

  // Open Exit Portal pulsing cyan beacon at top-center
  if (portalOpen) {
    const px = toRX(portalX);
    const py = toRY(portalY);
    ctx.fillStyle = '#39C5FF';
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.beginPath();
    ctx.arc(px, py, 3.6 + pulse * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Loot Orbs (gold) & Vitality Drops (emerald)
  if (enemies) {
    if (enemies.healEmbers) {
      ctx.fillStyle = '#4DFF9B';
      for (let i = 0; i < enemies.healEmbers.length; i++) {
        const h = enemies.healEmbers[i];
        if (!h.active) continue;
        ctx.beginPath();
        ctx.arc(toRX(h.x), toRY(h.y), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (enemies.lootOrbs) {
      ctx.fillStyle = '#FFE042';
      for (let i = 0; i < enemies.lootOrbs.length; i++) {
        const o = enemies.lootOrbs[i];
        ctx.beginPath();
        ctx.arc(toRX(o.x), toRY(o.y), 2.8 + pulse * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Enemies (common red, elite orange/violet, miniboss/boss gold-rimmed crimson diamond)
    if (enemies.list) {
      for (let i = 0; i < enemies.list.length; i++) {
        const en = enemies.list[i];
        if (!en.alive) continue;
        const ex = toRX(en.x);
        const ey = toRY(en.y);
        if (en.isBoss || en.tier === 'miniboss') {
          drawDiamond(ctx, ex, ey, (en.isBoss ? 5.6 : 4.6) + pulse * 0.8, '#FF2E55', '#FFE066', 1.2);
        } else if (en.tier === 'elite') {
          const eCol = en.colorId === 'violet' ? '#C77DFF' : '#FF9F1C';
          ctx.fillStyle = eCol;
          ctx.beginPath();
          ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#FF4757';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Wizard dot (bright white with gold rim)
  if (player && player.alive) {
    const px = toRX(player.x);
    const py = toRY(player.y);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFD04D';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.restore();
}

// Upgraded High-Contrast Off-Screen Edge Indicators (Patch 4D-2)
// Tucked inside playable viewport edges (clear of Top 48px & Bottom 72px HUD bars!)
export function drawOffScreenIndicatorsHD(ctx, camera, player, enemies, portalOpen, portalX, portalY, time) {
  if (!camera) return;
  const minX = 28;
  const maxX = HD_WIDTH - 28;
  const minY = HD_TOP_HUD_H + 26; // 74
  const maxY = HD_HEIGHT - HD_BOTTOM_HUD_H - 26; // 622
  const cx = HD_WIDTH / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  const S = 2; // RENDER_SCALE

  const isOffScreen = (sx, sy, pad = 16) => sx < pad || sx > HD_WIDTH - pad || sy < HD_TOP_HUD_H + pad || sy > HD_HEIGHT - HD_BOTTOM_HUD_H - pad;

  const edgeDistance = (sx, sy) => {
    const dx = Math.max(0, -sx, sx - HD_WIDTH);
    const dy = Math.max(0, HD_TOP_HUD_H - sy, sy - (HD_HEIGHT - HD_BOTTOM_HUD_H));
    return Math.hypot(dx, dy);
  };

  const projectToEdge = (sx, sy) => {
    const dx = sx - cx;
    const dy = sy - cy;
    const ang = Math.atan2(dy, dx);
    const scaleX = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Infinity;
    const scaleY = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Infinity;
    const t = Math.min(scaleX, scaleY);
    return {
      x: Math.max(minX, Math.min(maxX, cx + dx * t)),
      y: Math.max(minY, Math.min(maxY, cy + dy * t)),
      ang,
    };
  };

  const drawChevron = (ex, ey, ang, color, size = 11, label = null, proximity = 1.0) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0.68, Math.min(1, 0.70 + proximity * 0.30));
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    // Thick #06070D dark casing for instant silhouette pop
    ctx.fillStyle = '#06070D';
    ctx.beginPath();
    ctx.moveTo(size + 4.5, 0);
    ctx.lineTo(-size - 2.5, -size * 0.90 - 3);
    ctx.lineTo(-size * 0.40, 0);
    ctx.lineTo(-size - 2.5, size * 0.90 + 3);
    ctx.closePath();
    ctx.fill();

    // Vivid inner fill
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size + 0.5, 0);
    ctx.lineTo(-size, -size * 0.76);
    ctx.lineTo(-size * 0.32, 0);
    ctx.lineTo(-size, size * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (label) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 9.5px ${FONT_MONO}`;
      const lx = Math.max(52, Math.min(HD_WIDTH - 52, ex - Math.cos(ang) * 28));
      const ly = Math.max(minY + 12, Math.min(maxY - 12, ey - Math.sin(ang) * 24));
      ctx.fillStyle = 'rgba(6, 7, 15, 0.92)';
      ctx.fillText(label, lx + 1, ly + 1);
      ctx.fillStyle = color;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    }
  };

  ctx.save();
  const pulse = 0.72 + Math.sin(time * 7) * 0.28;

  // 1. Open Exit Portal indicator (pulsing cyan-gold arrow labeled PORTAL)
  if (portalOpen) {
    const sx = (portalX - camera.x) * S;
    const sy = (portalY - camera.y) * S;
    if (isOffScreen(sx, sy, 20)) {
      const e = projectToEdge(sx, sy);
      drawGlow(ctx, e.x, e.y, 28, '#39c5ff', 0.38 * pulse, 'lighter');
      drawChevron(e.x, e.y, e.ang, Math.sin(time * 6) > 0 ? '#39c5ff' : '#ffe042', 13.5, 'PORTAL', 1);
    }
  }

  // 2. Mini-Boss Loot Orbs (bright gold star arrow)
  if (enemies && enemies.lootOrbs) {
    for (let i = 0; i < enemies.lootOrbs.length; i++) {
      const o = enemies.lootOrbs[i];
      const sx = (o.x - camera.x) * S;
      const sy = (o.y - camera.y) * S;
      if (isOffScreen(sx, sy, 18)) {
        const e = projectToEdge(sx, sy);
        drawGlow(ctx, e.x, e.y, 26, '#ffe042', 0.44 * pulse, 'lighter');
        drawChevron(e.x, e.y, e.ang, '#ffe042', 12.5, 'LOOT', 1);
      }
    }
  }

  // 3. Vitality Drops (emerald arrow when player.hp < player.maxHp)
  if (enemies && enemies.healEmbers && player && player.hp < player.maxHp) {
    for (let i = 0; i < enemies.healEmbers.length; i++) {
      const h = enemies.healEmbers[i];
      if (!h.active) continue;
      const sx = (h.x - camera.x) * S;
      const sy = (h.y - camera.y) * S;
      if (isOffScreen(sx, sy, 16)) {
        const e = projectToEdge(sx, sy);
        drawChevron(e.x, e.y, e.ang, '#4dff9b', 9.5, null, 0.85);
      }
    }
  }

  // 4. Enemies (larger vivid crimson/orange/gold chevrons brighter when closer!)
  if (enemies && enemies.list) {
    for (let i = 0; i < enemies.list.length; i++) {
      const en = enemies.list[i];
      if (!en.alive) continue;
      const sx = (en.x - camera.x) * S;
      const sy = (en.y - camera.y) * S;
      if (isOffScreen(sx, sy, 18)) {
        const e = projectToEdge(sx, sy);
        const dist = edgeDistance(sx, sy);
        const prox = Math.max(0, Math.min(1, 1 - dist / 420));
        if (en.isBoss) {
          drawGlow(ctx, e.x, e.y, 34, '#ff3b52', 0.46 * pulse, 'lighter');
          drawChevron(e.x, e.y, e.ang, Math.sin(time * 8) > 0 ? '#ff3b52' : '#ffd04d', 15.5, 'BOSS', 1);
        } else if (en.tier === 'miniboss') {
          drawGlow(ctx, e.x, e.y, 26, '#ffb703', 0.34 * pulse, 'lighter');
          drawChevron(e.x, e.y, e.ang, '#ffd04d', 13, null, prox);
        } else if (en.tier === 'elite') {
          drawChevron(e.x, e.y, e.ang, en.colorId === 'violet' ? '#d48aff' : '#ff9f1c', 12, null, prox);
        } else {
          drawChevron(e.x, e.y, e.ang, prox > 0.55 ? '#ff5768' : '#ff3b4e', 10.8 + prox * 1.4, null, prox);
        }
      }
    }
  }

  ctx.restore();
}

export function drawMiniBossHPBarHD(ctx, miniBoss, time) {
  if (!miniBoss || !miniBoss.alive) return;
  const bw = 460;
  const bh = 18;
  const bx = HD_WIDTH / 2 - bw / 2;
  const by = HD_TOP_HUD_H + 14;
  const ratio = Math.max(0, Math.min(1, miniBoss.hp / miniBoss.maxHp));
  const title = `${miniBoss.colorInfo.name.toUpperCase()} ${miniBoss.archetype.replace('_', ' ').toUpperCase()}`;

  ctx.save();
  drawGlow(ctx, HD_WIDTH / 2, by + bh / 2, 160, miniBoss.colorHex, 0.22 + Math.sin(time * 5) * 0.05, 'lighter');
  drawThemedPanel(ctx, bx - 10, by - 22, bw + 20, bh + 32, {
    variant: 'obsidian',
    radius: 8,
    alpha: 0.92,
    borderColor: miniBoss.colorHex,
    borderWidth: 1.8,
    shadow: true,
    filigreeSize: 8,
    filigreeInset: 2.5,
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = '#ffe885';
  ctx.fillText(`★ MINI-BOSS · ${title} ★`, HD_WIDTH / 2, by - 10);

  drawThemedBar(ctx, bx, by, bw, bh, ratio, {
    bg: '#181326',
    borderColor: miniBoss.colorHex,
    fillTop: miniBoss.coreHex || miniBoss.colorHex,
    fillBottom: miniBoss.darkHex || miniBoss.colorHex,
    label: `${Math.ceil(miniBoss.hp)} / ${miniBoss.maxHp}`,
    font: `700 10px ${FONT_MONO}`,
    radius: 5,
    endCaps: true,
  });
  ctx.restore();
}

let _bossBarAlpha = 1.0;

export function getBossBarAlpha() {
  return _bossBarAlpha;
}

export function drawBossHPBarHD(ctx, boss, time, player = null, camera = null) {
  if (!boss || !boss.alive) {
    _bossBarAlpha = 1.0;
    return;
  }

  // Slim compact layout tucked right below Top HUD bar: 440x30px total!
  const bw = 440;
  const bh = 30;
  const bx = HD_WIDTH / 2 - bw / 2; // 420
  const by = 54;
  const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));

  // Smart Proximity Fade: smoothly fade to alpha 0.42 if player OR boss enters top 140px near center bar!
  let nearBar = false;
  if (camera) {
    const S = 2;
    const bossSx = (boss.x - camera.x) * S;
    const bossSy = (boss.y - camera.y) * S;
    if (bossSy <= 140 && bossSx >= bx - 36 && bossSx <= bx + bw + 36) {
      nearBar = true;
    }
    if (player && player.alive) {
      const pSx = (player.x - camera.x) * S;
      const pSy = (player.y - camera.y) * S;
      if (pSy <= 140 && pSx >= bx - 30 && pSx <= bx + bw + 30) {
        nearBar = true;
      }
    }
  }
  const targetAlpha = nearBar ? 0.42 : 1.0;
  _bossBarAlpha += (targetAlpha - _bossBarAlpha) * 0.16;

  ctx.save();
  ctx.globalAlpha = _bossBarAlpha;

  // Sleek semi-transparent dark backdrop strip (alpha 0.58) — NO heavy opaque double-framed box!
  roundRectPath(ctx, bx - 8, by, bw + 16, bh, 6);
  ctx.fillStyle = 'rgba(8, 10, 20, 0.58)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(224, 178, 72, 0.42)';
  ctx.stroke();

  // Top line (11px crisp bold text with dark outline): Boss Name + [P1]/[P2]/[P3] left, badge + status pills right
  const textY = by + 9;
  const pTag = boss.phase === 3 ? '[P3]' : boss.phase === 2 ? '[P2]' : '[P1]';
  const pCol = boss.phase === 3 ? '#ff5e73' : boss.phase === 2 ? '#ffe066' : '#c2cbff';

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_UI}`;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(6, 7, 14, 0.9)';
  ctx.lineJoin = 'round';
  ctx.strokeText(boss.bossName, bx, textY);
  ctx.fillStyle = '#ffe8a8';
  ctx.fillText(boss.bossName, bx, textY);
  const nw = ctx.measureText(boss.bossName).width;

  ctx.font = `800 10px ${FONT_MONO}`;
  ctx.strokeText(pTag, bx + nw + 6, textY);
  ctx.fillStyle = pCol;
  ctx.fillText(pTag, bx + nw + 6, textY);

  // Right side inline: tiny status pills + compact mechanic badge
  let rx = bx + bw;
  const statuses = [];
  if (boss.burnTimer > 0) statuses.push({ label: 'BURN', col: '#ff5e3a' });
  if (boss.chillTimer > 0) statuses.push({ label: 'CHILL', col: '#39c5ff' });
  if (boss.corrodeTimer > 0) statuses.push({ label: 'CORR', col: '#4dff6e' });
  if (boss.contagionTimer > 0) statuses.push({ label: 'CONT', col: '#b5ff2b' });
  if (boss.stasisTimer > 0) statuses.push({ label: 'STAS', col: '#8a8eff' });

  ctx.textAlign = 'center';
  ctx.font = `800 8px ${FONT_MONO}`;
  for (let i = statuses.length - 1; i >= 0; i--) {
    const st = statuses[i];
    const pw = 30;
    const px = rx - pw;
    roundRectPath(ctx, px, textY - 5.5, pw, 11, 3);
    ctx.fillStyle = 'rgba(14, 18, 34, 0.86)';
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = st.col;
    ctx.stroke();
    ctx.fillStyle = st.col;
    ctx.fillText(st.label, px + pw / 2, textY + 0.3);
    rx = px - 4;
  }

  if (boss.statusBadge) {
    ctx.font = `800 9px ${FONT_MONO}`;
    const bTxt = boss.statusBadge.replace('ARMOR BROKEN!', 'SHATTERED!').replace('SHORT-CIRCUIT!', 'ZAPPED!');
    const sw = ctx.measureText(bTxt).width + 10;
    const sx = rx - sw;
    roundRectPath(ctx, sx, textY - 6, sw, 12, 6);
    ctx.fillStyle = 'rgba(20, 14, 30, 0.88)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = boss.statusBadgeColor || '#ffe042';
    ctx.stroke();
    ctx.fillStyle = boss.statusBadgeColor || '#ffe042';
    ctx.fillText(bTxt, sx + sw / 2, textY + 0.3);
  }

  // Bottom line: clean 10px-tall brass-rimmed crimson-gold HP bar with 66% / 33% ticks & centered HP readout
  const barY = by + 17;
  const barH = 10;
  drawThemedBar(ctx, bx, barY, bw, barH, ratio, {
    bg: 'rgba(16, 10, 22, 0.9)',
    borderColor: '#d9a441',
    fillTop: '#ff5268',
    fillBottom: '#9a1b2f',
    markers: [0.33, 0.66],
    markerColor: '#ffe8a8',
    label: `${Math.ceil(boss.hp)} / ${boss.maxHp}`,
    font: `800 8.5px ${FONT_MONO}`,
    radius: 4,
    borderWidth: 1.2,
  });

  ctx.restore();
}

export function drawRewardScreenHD(ctx, roomClearedNumber, choices, runState, player, mouseX, mouseY, time, customTitle = null, gpFocusIdx = -1) {
  const layout = getRewardLayout(choices.length);

  ctx.save();
  // Dimmed courtyard backdrop
  ctx.fillStyle = 'rgba(5, 7, 16, 0.80)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  // Header
  drawGlow(ctx, HD_WIDTH / 2, 74, 240, COLORS.gold, 0.14, 'lighter');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hdrTitle = customTitle || (roomClearedNumber >= 5 && roomClearedNumber % 5 === 0 ? `BOSS DEFEATED · ROOM ${roomClearedNumber}` : `ROOM ${roomClearedNumber} CLEARED`);
  ctx.font = `700 40px ${FONT_TITLE}`;
  ctx.fillStyle = 'rgba(8, 6, 16, 0.9)';
  ctx.fillText(hdrTitle, HD_WIDTH / 2 + 2, 68 + 2);
  const titleG = ctx.createLinearGradient(0, 44, 0, 88);
  titleG.addColorStop(0, '#fff4b8');
  titleG.addColorStop(1, '#e6b145');
  ctx.fillStyle = titleG;
  ctx.fillText(hdrTitle, HD_WIDTH / 2, 68);

  // Celebratory LEGENDARY POOL UNLOCKED! ribbon at Room 10 Boss reward!
  if (!customTitle && roomClearedNumber === 10) {
    const rx = HD_WIDTH / 2 - 178;
    const ry = 88;
    const rw = 356;
    const rh = 24;
    drawGlow(ctx, HD_WIDTH / 2, ry + rh / 2, 160, '#45f5ff', 0.25 + Math.sin(time * 6) * 0.08, 'lighter');
    roundRectPath(ctx, rx, ry, rw, rh, 12);
    ctx.fillStyle = 'rgba(20, 42, 68, 0.96)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = Math.sin(time * 6) > 0 ? '#45f5ff' : '#ff66e5';
    ctx.stroke();
    ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillStyle = '#9effff';
    ctx.fillText('★  LEGENDARY POOL UNLOCKED!  (25%)  ★', HD_WIDTH / 2, ry + rh / 2 + 0.5);
  }

  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillStyle = '#aebae8';
  ctx.fillText('CHOOSE YOUR UPGRADE  ·  [1–' + choices.length + '] PICK   ·   [E] REROLL', HD_WIDTH / 2, roomClearedNumber === 10 && !customTitle ? 127 : 114);
  drawThemedDivider(ctx, HD_WIDTH / 2 - 240, roomClearedNumber === 10 && !customTitle ? 139 : 131, 480, { color: 'rgba(224, 178, 72, 0.65)' });

  // Render Each Reward Card
  for (let i = 0; i < choices.length; i++) {
    const card = choices[i];
    const slotInfo = layout.cards[i];
    const r = slotInfo.rect;
    const isCursed = card.category === 'CURSED';
    const isLegendary = card.rarity === 'legendary';
    const rar = isCursed ? RARITY_COLORS.cursed : RARITY_COLORS[card.rarity] || RARITY_COLORS.common;
    const hovered = gpFocusIdx === i || (pointInRect(mouseX, mouseY, r) && !pointInRect(mouseX, mouseY, slotInfo.banBtn));
    const liftY = hovered ? -7 : 0;
    const cy0 = r.y + liftY;

    // Hover & rarity glow halo
    drawGlow(
      ctx,
      r.x + r.w / 2,
      cy0 + r.h / 2,
      hovered ? 210 : isCursed || isLegendary ? 175 : 130,
      isCursed ? '#ff2b55' : rar.glow,
      hovered ? 0.24 : isCursed || isLegendary ? 0.14 : 0.06,
      'lighter'
    );

    // Animated prismatic border sheen for Legendary & pulsing crimson-violet for Cursed
    const borderCol = isLegendary
      ? (Math.sin(time * 5 + i) > 0 ? '#45f5ff' : '#ff66e5')
      : isCursed
        ? (Math.sin(time * 7 + i) > 0 ? '#e03bff' : '#ff2b55')
        : rar.border;
    ctx.save();
    drawThemedPanel(ctx, r.x, cy0, r.w, r.h, {
      variant: isCursed ? 'crimson' : 'card',
      radius: 14,
      alpha: 0.96,
      borderColor: borderCol,
      innerBorderColor: isCursed ? 'rgba(255, 68, 102, 0.36)' : 'rgba(243, 207, 116, 0.22)',
      borderWidth: hovered ? 2.8 : isCursed || isLegendary ? 2.4 : 1.9,
      topCrown: true,
      topCrownColor: borderCol,
      shadow: true,
    });

    // Key shortcut pip (top-left)
    ctx.fillStyle = 'rgba(8, 10, 22, 0.9)';
    ctx.beginPath();
    ctx.roundRect(r.x + 12, cy0 + 12, 24, 22, 5);
    ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1}`, r.x + 24, cy0 + 23.5);

    // Top Category / Rarity Banner
    const topLabel =
      card.category === 'PIGMENT'
        ? card.slotBanner
        : isCursed
          ? 'VOLATILE / CURSED'
          : `${card.category}  ·  ${rar.label}`;
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = isCursed ? '#ff7096' : rar.text;
    ctx.textAlign = 'center';
    ctx.fillText(topLabel, r.x + r.w / 2 + 8, cy0 + 23.5);

    if (card.category === 'PIGMENT') {
      // Inline 1-line layer role subtitle directly under the slot header (Patch v1.0.1)
      const subText = card.slotSubtitle || SLOT_SUBTITLES[card.slot] || '';
      if (subText) {
        ctx.font = `600 10px ${FONT_UI}`;
        ctx.fillStyle = '#c8d6ff';
        ctx.fillText(subText, r.x + r.w / 2, cy0 + 44, r.w - 24);
      }

      // MANDATORY PIGMENT CARD CLARITY: slot-sized symbol + live fusion preview + charge pips!
      const symX = r.x + r.w / 2;
      const symY = cy0 + 114;
      drawGlow(ctx, symX, symY, 64, card.colorHex, 0.36, 'lighter');

      if (card.slot === 'core') {
        // Large Filled Circle (CORE)
        ctx.fillStyle = PRIMARY_DEFS[card.colorKey].darkHex;
        ctx.beginPath(); ctx.arc(symX, symY, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = card.colorHex;
        ctx.beginPath(); ctx.arc(symX, symY, 28, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(symX - 8, symY - 8, 6.5, 0, Math.PI * 2); ctx.fill();
      } else if (card.slot === 'ring') {
        // Medium Outlined Ring (RING)
        ctx.strokeStyle = card.colorHex;
        ctx.lineWidth = 8.5;
        ctx.beginPath(); ctx.arc(symX, symY, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.65;
        ctx.beginPath(); ctx.arc(symX, symY, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        // Small 4-Point Star (SPARKS)
        drawFourPointStar(ctx, symX, symY, 20, 7.5, card.colorHex, true);
        drawFourPointStar(ctx, symX, symY, 8.5, 3.2, '#ffffff', true);
      }

      // Card Title
      ctx.font = `800 20px ${FONT_UI}`;
      ctx.fillStyle = card.colorHex;
      ctx.fillText(card.name, r.x + r.w / 2, cy0 + 178);

      // Charge Pips Preview [●][●][+]
      const pipGap = 24;
      const pipStartX = r.x + r.w / 2 - ((card.maxCharges - 1) * pipGap) / 2;
      for (let p = 0; p < card.maxCharges; p++) {
        const px = pipStartX + p * pipGap;
        const py = cy0 + 210;
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        if (p < card.currentCharges.length) {
          ctx.fillStyle = PRIMARY_DEFS[card.currentCharges[p]].hex;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (p === card.currentCharges.length) {
          ctx.fillStyle = card.colorHex;
          ctx.fill();
          ctx.strokeStyle = '#ffe58f';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#090a14';
          ctx.font = `900 11px ${FONT_MONO}`;
          ctx.fillText('+', px, py + 0.5);
        } else {
          ctx.fillStyle = '#181c36';
          ctx.fill();
          ctx.strokeStyle = '#4c5785';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // Live Fusion Preview Box
      const boxX = r.x + 18;
      const boxY = cy0 + 236;
      const boxW = r.w - 36;
      const boxH = 112;
      roundRectPath(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fillStyle = 'rgba(8, 10, 22, 0.88)';
      ctx.fill();
      ctx.strokeStyle = card.previewAfterHex;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.fillStyle = '#9aa8d6';
      ctx.fillText('LIVE FUSION PREVIEW', r.x + r.w / 2, boxY + 18);

      ctx.font = `800 14px ${FONT_UI}`;
      ctx.fillStyle = card.previewAfterHex;
      ctx.fillText(`${card.previewBeforeName} + ${PRIMARY_DEFS[card.colorKey].name} → ${card.previewAfterName}`, r.x + r.w / 2, boxY + 42, boxW - 14);

      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillStyle = '#ffe58f';
      ctx.fillText(card.previewEffectName, r.x + r.w / 2, boxY + 66);

      ctx.font = `500 11px ${FONT_UI}`;
      ctx.fillStyle = '#c8d2ff';
      const lines = wrapTextLines(ctx, card.previewEffectDesc, boxW - 20);
      lines.slice(0, 2).forEach((ln, li) => ctx.fillText(ln, r.x + r.w / 2, boxY + 86 + li * 14));
    } else {
      // Standard / Passive / Active / Utility / Direction / Shape / Cursed Card
      const iconX = r.x + r.w / 2;
      const iconY = cy0 + 104;
      drawGlow(ctx, iconX, iconY, 54, card.colorHex, 0.34, 'lighter');
      ctx.fillStyle = 'rgba(8, 10, 22, 0.86)';
      ctx.beginPath();
      ctx.arc(iconX, iconY, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderCol;
      ctx.stroke();
      ctx.drawImage(getItemIconHD(card.id, card.colorHex), iconX - 28, iconY - 28, 56, 56);

      // Card Name
      ctx.font = `800 20px ${FONT_UI}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(card.name, r.x + r.w / 2, cy0 + 168, r.w - 28);

      // Current Stack / Active Cooldown Badge
      ctx.font = `700 11px ${FONT_MONO}`;
      if (card.category === 'ACTIVE') {
        ctx.fillStyle = '#ffe58f';
        ctx.fillText(`COOLDOWN: ${card.cooldown}s  ·  RMB / Q`, r.x + r.w / 2, cy0 + 194);
      } else if (card.stacks > 0) {
        ctx.fillStyle = rar.text;
        ctx.fillText(`OWNED: x${card.stacks}  →  x${card.stacks + 1}`, r.x + r.w / 2, cy0 + 194);
      } else {
        ctx.fillStyle = isCursed ? '#ff7096' : '#8b96c4';
        ctx.fillText(isCursed ? 'HIGH RISK · HIGH REWARD' : 'NEW UPGRADE', r.x + r.w / 2, cy0 + 194);
      }

      if (isCursed) {
        // Explicit POWER vs CURSE transparent separation
        const boxX = r.x + 18;
        const boxW = r.w - 36;
        roundRectPath(ctx, boxX, cy0 + 216, boxW, 60, 8);
        ctx.fillStyle = 'rgba(18, 46, 32, 0.85)';
        ctx.fill();
        ctx.strokeStyle = '#4dff9b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.font = `800 10px ${FONT_MONO}`;
        ctx.fillStyle = '#8cffbd';
        ctx.fillText('▲ POWER', r.x + r.w / 2, cy0 + 232);
        ctx.font = `600 12px ${FONT_UI}`;
        ctx.fillStyle = '#e5ffe8';
        wrapTextLines(ctx, card.powerText, boxW - 18).slice(0, 2).forEach((ln, li) => {
          ctx.fillText(ln, r.x + r.w / 2, cy0 + 250 + li * 15);
        });

        roundRectPath(ctx, boxX, cy0 + 286, boxW, 62, 8);
        ctx.fillStyle = 'rgba(56, 12, 28, 0.90)';
        ctx.fill();
        ctx.strokeStyle = '#ff2b55';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.font = `800 10px ${FONT_MONO}`;
        ctx.fillStyle = '#ff7096';
        ctx.fillText('▼ CURSE', r.x + r.w / 2, cy0 + 302);
        ctx.font = `600 12px ${FONT_UI}`;
        ctx.fillStyle = '#ffe5ea';
        wrapTextLines(ctx, card.curseText, boxW - 18).slice(0, 2).forEach((ln, li) => {
          ctx.fillText(ln, r.x + r.w / 2, cy0 + 320 + li * 15);
        });
      } else {
        const boxX = r.x + 18;
        const boxW = r.w - 36;
        roundRectPath(ctx, boxX, cy0 + 220, boxW, 120, 10);
        ctx.fillStyle = 'rgba(8, 10, 22, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 148, 215, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = `500 13px ${FONT_UI}`;
        ctx.fillStyle = '#dbe2ff';
        const lines = wrapTextLines(ctx, card.desc, boxW - 24);
        const startTextY = cy0 + 280 - ((lines.length - 1) * 18) / 2;
        lines.slice(0, 4).forEach((ln, li) => {
          ctx.fillText(ln, r.x + r.w / 2, startTextY + li * 18);
        });
      }
    }

    // Per-card BAN Button (styled 'danger' / 'disabled'!)
    const banEnabled = Boolean(runState && runState.bans > 0);
    const banHover = banEnabled && pointInRect(mouseX, mouseY, slotInfo.banBtn);
    const br = { ...slotInfo.banBtn, y: slotInfo.banBtn.y + liftY };
    drawHDButton(ctx, br, banEnabled ? 'BAN THIS CARD' : 'NO BANS LEFT', {
      variant: banEnabled ? 'danger' : 'disabled',
      hovered: banHover,
      disabled: !banEnabled,
      font: `800 11px ${FONT_MONO}`,
      radius: 6,
    });

    ctx.restore();
  }

  // Bottom Bar: REROLL (X), BANS: X, and Live 3-Layer Sigil Summary
  const canReroll = Boolean(runState && runState.rerolls > 0);
  const rerollLabel = gpFocusIdx >= 0
    ? `REROLL (${runState ? runState.rerolls : 0})  [Y]`
    : `REROLL (${runState ? runState.rerolls : 0})  [E]`;
  drawHDButton(ctx, layout.rerollBtn, rerollLabel, {
    variant: canReroll ? 'primary' : 'disabled',
    hovered: canReroll && pointInRect(mouseX, mouseY, layout.rerollBtn),
    disabled: !canReroll,
    font: `800 15px ${FONT_MONO}`,
    radius: 8,
  });

  // Bans Remaining Pill
  drawThemedPanel(ctx, HD_WIDTH / 2 + 2, 584, 150, 46, {
    variant: runState && runState.bans > 0 ? 'crimson' : 'obsidian',
    radius: 8,
    alpha: 0.94,
    borderColor: runState && runState.bans > 0 ? 'rgba(255, 92, 120, 0.7)' : 'rgba(90, 98, 130, 0.35)',
    borderWidth: 1.5,
    noRivets: true,
  });
  ctx.textAlign = 'center';
  ctx.font = `800 15px ${FONT_MONO}`;
  ctx.fillStyle = runState && runState.bans > 0 ? '#ffb0c2' : '#667099';
  ctx.fillText(`BANS: ${runState ? runState.bans : 0}`, HD_WIDTH / 2 + 77, 607.5);

  // Compact live 3-Layer Sigil Summary below bar
  if (player) {
    const core = resolveLayerColor('core', player.sigil.core, time);
    const ring = resolveLayerColor('ring', player.sigil.ring, time);
    const sparks = resolveLayerColor('sparks', player.sigil.sparks, time);
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = '#aeb8e0';
    ctx.fillText(
      `CURRENT SIGIL:  CORE [${core.empty ? 'EMPTY' : core.name.toUpperCase()} ${core.count}/3]  ·  RING [${ring.empty ? 'EMPTY' : ring.name.toUpperCase()} ${ring.count}/2]  ·  SPARKS [${sparks.empty ? 'EMPTY' : sparks.name.toUpperCase()} ${sparks.count}/1]`,
      HD_WIDTH / 2,
      654
    );
  }

  ctx.restore();
}

// =========================================================================
// TEMPORARY SANDBOX TEST LAB DRAWER ('T' Key) — Milestone 2 & 4A Testing Tool
// =========================================================================
const SANDBOX_PANEL = { x: 820, y: 44, w: 444, h: 632 };
const BIOME_BUTTON_IDS = [
  'palace_courtyard',
  'sunken_gardens',
  'powder_arsenal',
  'prism_observatory',
  'frozen_rooftops',
  'cinder_foundry',
];

function buildSandboxButtons() {
  const buttons = [];
  const px = SANDBOX_PANEL.x;
  const py = SANDBOX_PANEL.y;

  // Close button
  buttons.push({ id: 'close', rect: { x: px + SANDBOX_PANEL.w - 40, y: py + 10, w: 28, h: 24 }, label: '✕' });

  // 3 independent color layer rows: core (3), ring (2), sparks (1)
  const slots = ['core', 'ring', 'sparks'];
  slots.forEach((slot, sIdx) => {
    const ry = py + 54 + sIdx * 54;
    ['R', 'Y', 'B'].forEach((pig, pIdx) => {
      buttons.push({
        id: 'add_pigment',
        slot,
        pigment: pig,
        rect: { x: px + 148 + pIdx * 66, y: ry + 14, w: 58, h: 26 },
        label: `+${pig}`,
      });
    });
    buttons.push({
      id: 'clear_slot',
      slot,
      rect: { x: px + 350, y: ry + 14, w: 72, h: 26 },
      label: 'CLEAR',
    });
  });

  // Preset & Reset buttons
  buttons.push({
    id: 'preset_signature',
    rect: { x: px + 16, y: py + 220, w: 304, h: 28 },
    label: 'PRESET: MAGENTA + VIOLET + BLUE',
  });
  buttons.push({
    id: 'reset_all',
    rect: { x: px + 328, y: py + 220, w: 100, h: 28 },
    label: 'RESET ALL',
  });

  // 5 Direction Modifiers
  DIRECTION_MODIFIERS.forEach((md, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    buttons.push({
      id: 'add_mod',
      modId: md.id,
      rect: { x: px + 16 + col * 208, y: py + 272 + row * 29, w: 200, h: 24 },
      modDef: md,
    });
  });

  // 5 Shape Modifiers
  SHAPE_MODIFIERS.forEach((md, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    buttons.push({
      id: 'add_mod',
      modId: md.id,
      rect: { x: px + 16 + col * 208, y: py + 382 + row * 29, w: 200, h: 24 },
      modDef: md,
    });
  });

  // Milestone 4A: Biome & Enemy Debug Buttons (B1–B6, TOGGLE ECLIPSE, SPAWN MINI-BOSS)
  BIOME_BUTTON_IDS.forEach((biomeId, i) => {
    buttons.push({
      id: 'jump_biome',
      biomeId,
      rect: { x: px + 16 + i * 69, y: py + 498, w: 63, h: 32 },
      label: `B${i + 1}`,
    });
  });
  buttons.push({
    id: 'toggle_eclipse',
    rect: { x: px + 16, y: py + 538, w: 200, h: 34 },
    label: 'TOGGLE ECLIPSE',
  });
  buttons.push({
    id: 'spawn_miniboss',
    rect: { x: px + 224, y: py + 538, w: 204, h: 34 },
    label: 'SPAWN MINI-BOSS',
  });

  // Milestone 4B: Boss & Event Sanctuary Test Lab shortcuts
  buttons.push({
    id: 'boss_current_biome',
    rect: { x: px + 16, y: py + 580, w: 200, h: 36 },
    label: 'BOSS (CURRENT BIOME)',
  });
  buttons.push({
    id: 'event_room_9',
    rect: { x: px + 224, y: py + 580, w: 98, h: 36 },
    label: 'EVENT R9',
  });
  buttons.push({
    id: 'event_room_19',
    rect: { x: px + 330, y: py + 580, w: 98, h: 36 },
    label: 'EVENT R19',
  });

  return buttons;
}

const SANDBOX_BUTTONS = buildSandboxButtons();

export function handleSandboxClick(hx, hy, player) {
  if (!pointInRect(hx, hy, SANDBOX_PANEL)) return { inside: false, closed: false };

  for (let i = 0; i < SANDBOX_BUTTONS.length; i++) {
    const b = SANDBOX_BUTTONS[i];
    if (!pointInRect(hx, hy, b.rect)) continue;

    if (b.id === 'close') return { inside: true, closed: true };
    if (b.id === 'jump_biome') return { inside: true, closed: false, action: 'jump_biome', biomeId: b.biomeId };
    if (b.id === 'toggle_eclipse') return { inside: true, closed: false, action: 'toggle_eclipse' };
    if (b.id === 'spawn_miniboss') return { inside: true, closed: false, action: 'spawn_miniboss' };
    if (b.id === 'boss_current_biome') return { inside: true, closed: true, action: 'boss_current_biome' };
    if (b.id === 'event_room_9') return { inside: true, closed: true, action: 'event_room', roomIndex: 9 };
    if (b.id === 'event_room_19') return { inside: true, closed: true, action: 'event_room', roomIndex: 19 };

    if (b.id === 'add_pigment') {
      const cap = SLOT_CAPS[b.slot];
      const arr = player.sigil[b.slot];
      if (arr.length < cap) {
        arr.push(b.pigment);
      } else if (b.slot === 'sparks') {
        player.sigil.sparks = [b.pigment];
      }
      return { inside: true, closed: false };
    }

    if (b.id === 'clear_slot') {
      player.sigil[b.slot] = [];
      return { inside: true, closed: false };
    }

    if (b.id === 'preset_signature') {
      player.sigil.core = ['R', 'R', 'B']; // MAGENTA
      player.sigil.ring = ['R', 'B'];      // VIOLET
      player.sigil.sparks = ['B'];         // BLUE
      return { inside: true, closed: false };
    }

    if (b.id === 'reset_all') {
      player.sigil.core = [player.magicDef.pigment || 'R'];
      player.sigil.ring = [];
      player.sigil.sparks = [];
      for (const k of Object.keys(player.modifiers)) player.modifiers[k] = 0;
      return { inside: true, closed: false };
    }

    if (b.id === 'add_mod') {
      player.modifiers[b.modId] = Math.min(9, (player.modifiers[b.modId] || 0) + 1);
      return { inside: true, closed: false };
    }
  }

  return { inside: true, closed: false };
}

export function drawSandboxPanelHD(ctx, player, mouseX, mouseY, time, arena = null) {
  const px = SANDBOX_PANEL.x;
  const py = SANDBOX_PANEL.y;
  const pw = SANDBOX_PANEL.w;
  const ph = SANDBOX_PANEL.h;

  ctx.save();
  // Slight dim veil behind drawer
  ctx.fillStyle = 'rgba(5, 6, 12, 0.38)';
  ctx.fillRect(0, HD_TOP_HUD_H, HD_WIDTH, HD_HEIGHT - HD_TOP_HUD_H - HD_BOTTOM_HUD_H);

  drawThemedPanel(ctx, px, py, pw, ph, {
    variant: 'obsidian',
    radius: 12,
    alpha: 0.97,
    borderColor: 'rgba(224, 178, 72, 0.85)',
    borderWidth: 2.0,
    innerInset: 4.5,
    filigreeSize: 12,
    shadow: true,
  });

  // Header
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 14px ${FONT_UI}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('SANDBOX TEST LAB', px + 16, py + 21);
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = '#8b96c4';
  ctx.fillText('PAUSED  ·  [T] CLOSE', px + 178, py + 21);

  // Close button
  const closeBtn = SANDBOX_BUTTONS[0];
  drawHDButton(ctx, closeBtn.rect, closeBtn.label, {
    hovered: pointInRect(mouseX, mouseY, closeBtn.rect),
    font: `700 14px ${FONT_MONO}`,
    radius: 6,
  });

  // Check if hovering any pigment button to display live fusion preview
  let hoverPreview = null;
  for (let i = 0; i < SANDBOX_BUTTONS.length; i++) {
    const b = SANDBOX_BUTTONS[i];
    if (b.id === 'add_pigment' && pointInRect(mouseX, mouseY, b.rect)) {
      hoverPreview = previewAddPigment(b.slot, player.sigil[b.slot], b.pigment);
      break;
    }
  }

  // Layer rows
  const slotLabels = { core: 'CORE (max 3)', ring: 'RING (max 2)', sparks: 'SPARKS (max 1)' };
  ['core', 'ring', 'sparks'].forEach((slot, sIdx) => {
    const ry = py + 54 + sIdx * 54;
    const res = resolveLayerColor(slot, player.sigil[slot], time);

    roundRectPath(ctx, px + 14, ry, pw - 28, 48, 8);
    ctx.fillStyle = 'rgba(18, 22, 42, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = res.empty ? 'rgba(110, 125, 180, 0.28)' : res.hex;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = '#aeb7de';
    ctx.fillText(slotLabels[slot], px + 24, ry + 13);

    ctx.font = `800 12px ${FONT_UI}`;
    ctx.fillStyle = res.empty ? '#646e99' : res.hex;
    ctx.fillText(res.empty ? 'EMPTY' : res.name.toUpperCase(), px + 24, ry + 32);
  });

  const isEclipseActive = Boolean(arena && arena.isEclipse);
  const currentBiomeId = arena ? arena.biomeId : 'palace_courtyard';

  // Draw all buttons
  for (let i = 0; i < SANDBOX_BUTTONS.length; i++) {
    const b = SANDBOX_BUTTONS[i];
    const hovered = pointInRect(mouseX, mouseY, b.rect);
    if (b.id === 'add_pigment') {
      const def = PRIMARY_DEFS[b.pigment];
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: def.darkHex,
        hoverFill: def.hex,
        border: def.hex,
        hoverBorder: '#ffffff',
        textColor: '#ffffff',
        hoverTextColor: '#090a14',
        font: `800 12px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'clear_slot') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(26, 30, 54, 0.9)',
        hoverFill: 'rgba(72, 32, 48, 0.95)',
        border: 'rgba(140, 152, 204, 0.4)',
        hoverBorder: '#ff5c72',
        textColor: '#c7d0f5',
        hoverTextColor: '#ff9aa6',
        font: `700 11px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'preset_signature') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(66, 20, 74, 0.9)',
        hoverFill: 'rgba(116, 28, 128, 0.96)',
        border: '#FF2ECC',
        hoverBorder: '#FFE042',
        textColor: '#FFD6F7',
        hoverTextColor: '#FFFFFF',
        font: `800 11px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'reset_all') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(28, 32, 54, 0.9)',
        hoverFill: 'rgba(54, 34, 58, 0.95)',
        border: 'rgba(130, 148, 215, 0.45)',
        hoverBorder: '#ff8a96',
        textColor: '#d0d8ff',
        hoverTextColor: '#ff8a96',
        font: `700 11px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'add_mod') {
      const md = b.modDef;
      const count = player.modifiers[md.id] || 0;
      const label = count > 0 ? `+1 ${md.name}  (x${count})` : `+1 ${md.name}`;
      drawHDButton(ctx, b.rect, label, {
        hovered,
        fill: count > 0 ? 'rgba(30, 38, 68, 0.95)' : 'rgba(18, 22, 42, 0.9)',
        hoverFill: 'rgba(42, 52, 92, 0.98)',
        border: count > 0 ? md.color : 'rgba(115, 130, 185, 0.35)',
        hoverBorder: md.color,
        textColor: count > 0 ? md.color : '#c2cbff',
        hoverTextColor: '#ffffff',
        font: `700 10px ${FONT_UI}`,
        radius: 5,
      });
    } else if (b.id === 'jump_biome') {
      const active = b.biomeId === currentBiomeId;
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: active ? 'rgba(42, 74, 92, 0.96)' : 'rgba(18, 24, 44, 0.92)',
        hoverFill: 'rgba(54, 88, 120, 0.98)',
        border: active ? '#45f5ff' : 'rgba(130, 148, 215, 0.4)',
        hoverBorder: '#ffffff',
        textColor: active ? '#ffe885' : '#c2cbff',
        hoverTextColor: '#ffffff',
        font: `800 12px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'toggle_eclipse') {
      drawHDButton(ctx, b.rect, isEclipseActive ? 'ECLIPSE: ON' : 'TOGGLE ECLIPSE', {
        hovered,
        fill: isEclipseActive ? 'rgba(92, 18, 52, 0.96)' : 'rgba(28, 18, 42, 0.92)',
        hoverFill: 'rgba(128, 24, 72, 0.98)',
        border: isEclipseActive ? '#ff4f79' : 'rgba(184, 77, 255, 0.5)',
        hoverBorder: '#ffe066',
        textColor: isEclipseActive ? '#ffe085' : '#e0a8ff',
        hoverTextColor: '#ffffff',
        font: `800 11px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'spawn_miniboss') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(72, 34, 18, 0.94)',
        hoverFill: 'rgba(116, 48, 22, 0.98)',
        border: '#ffb703',
        hoverBorder: '#ffffff',
        textColor: '#ffe066',
        hoverTextColor: '#ffffff',
        font: `800 11px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'boss_current_biome') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(78, 16, 36, 0.96)',
        hoverFill: 'rgba(128, 24, 54, 0.98)',
        border: '#ff4054',
        hoverBorder: '#ffe066',
        textColor: '#ffe0a8',
        hoverTextColor: '#ffffff',
        font: `800 10.5px ${FONT_MONO}`,
        radius: 6,
      });
    } else if (b.id === 'event_room_9' || b.id === 'event_room_19') {
      drawHDButton(ctx, b.rect, b.label, {
        hovered,
        fill: 'rgba(32, 46, 28, 0.96)',
        hoverFill: 'rgba(48, 78, 42, 0.98)',
        border: b.id === 'event_room_19' ? '#45f5ff' : '#4dff9b',
        hoverBorder: '#ffffff',
        textColor: b.id === 'event_room_19' ? '#9effff' : '#a8ffcc',
        hoverTextColor: '#ffffff',
        font: `800 11px ${FONT_MONO}`,
        radius: 6,
      });
    }
  }

  // Live preview fusion line
  ctx.textAlign = 'center';
  ctx.font = `700 10px ${FONT_MONO}`;
  if (hoverPreview) {
    ctx.fillStyle = hoverPreview.canAdd ? hoverPreview.after.hex : '#ff8a96';
    ctx.fillText(hoverPreview.label, px + pw / 2, py + 41);
  } else {
    ctx.fillStyle = '#7c87b5';
    ctx.fillText('Hover +R / +Y / +B to preview RYB fusion', px + pw / 2, py + 41);
  }

  // Section labels
  ctx.textAlign = 'left';
  ctx.font = `800 10px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('DIRECTION MODIFIERS (CLICK TO STACK)', px + 16, py + 260);
  ctx.fillText('SHAPE MODIFIERS (CLICK TO STACK)', px + 16, py + 370);
  ctx.fillStyle = '#45f5ff';
  ctx.fillText('BIOME & ENEMY DEBUG (B1–B6 · ECLIPSE · MINI-BOSS)', px + 16, py + 485);

  ctx.restore();
}

// Deterministic ambient ember motes drifting upward behind the Run Ended modal
const GAMEOVER_EMBERS = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 173 + 53) % HD_WIDTH,
  speed: 22 + (i % 7) * 9,
  r: 1.6 + (i % 4) * 0.9,
  phase: i * 1.37,
  color: i % 5 === 0 ? '#ffe066' : i % 3 === 0 ? '#ff6e42' : '#ff3b52',
}));

export function drawGameOverHD(ctx, state, mouseX, mouseY) {
  const time = state.time || 0;
  const elapsed = Number.isFinite(state.gameoverTime) ? state.gameoverTime : 0.45;
  const rawP = Math.max(0, Math.min(1, elapsed / 0.45));
  const ease = 1 - Math.pow(1 - rawP, 3);
  const summary = state.gameoverSummary || buildRunSummary(state);

  ctx.save();
  // 1. Crimson-indigo nocturnal dimmed backdrop (fades in smoothly)
  ctx.fillStyle = `rgba(9, 4, 16, ${(0.82 * ease).toFixed(3)})`;
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
  drawGlow(ctx, HD_WIDTH / 2, 120, 420, '#ff2442', 0.14 * ease, 'lighter');
  drawGlow(ctx, HD_WIDTH / 2, HD_HEIGHT - 80, 380, '#4a1868', 0.16 * ease, 'lighter');

  // 2. Gently drifting upward glowing embers behind modal (zero allocations, zero per-frame gradients!)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < GAMEOVER_EMBERS.length; i++) {
    const em = GAMEOVER_EMBERS[i];
    const y = (HD_HEIGHT + 40 - ((time * em.speed + em.phase * 95) % (HD_HEIGHT + 80)));
    const x = em.x + Math.sin(time * 1.8 + em.phase) * 20;
    const flick = 0.55 + Math.sin(time * 5.2 + em.phase) * 0.35;
    ctx.globalAlpha = ease * flick * 0.55;
    ctx.fillStyle = em.color;
    ctx.beginPath();
    ctx.arc(x, y, em.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Ornate Modal Panel with smooth scale & fade entrance
  const panel = GAMEOVER_LAYOUT.panel;
  const px = panel.x;
  const py = panel.y;
  const pw = panel.w;
  const ph = panel.h;
  const cx = HD_WIDTH / 2;
  const cy = py + ph / 2;

  ctx.save();
  ctx.globalAlpha = ease;
  const scale = 0.90 + 0.10 * ease;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  drawGlow(ctx, cx, py + 70, 260, '#ff2e4d', 0.22, 'lighter');
  drawGlow(ctx, cx, py + 24, 100, '#ffd04d', 0.16, 'lighter');

  // Outer ornate Imperial Crimson-Brass frame with top diamond crest
  drawThemedPanel(ctx, px, py, pw, ph, {
    variant: 'crimson',
    radius: 16,
    alpha: 0.97,
    borderColor: 'rgba(232, 188, 82, 0.85)',
    innerBorderColor: 'rgba(255, 62, 92, 0.48)',
    borderWidth: 2.6,
    innerInset: 7,
    filigreeSize: 18,
    filigreeInset: 5,
    shadow: true,
    crest: true,
    crestRadius: 21,
    crestColor: '#ffd04d',
    crestStarColor: '#ff4d6d',
  });

  // ---- Header ----
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 48px ${FONT_TITLE}`;
  ctx.fillStyle = 'rgba(6, 4, 12, 0.9)';
  ctx.fillText('RUN ENDED', cx + 2, py + 58 + 2);
  const titleGrad = ctx.createLinearGradient(0, py + 32, 0, py + 82);
  titleGrad.addColorStop(0, '#ffe8a8');
  titleGrad.addColorStop(0.45, '#ff8e53');
  titleGrad.addColorStop(1, '#ff2e55');
  ctx.fillStyle = titleGrad;
  ctx.fillText('RUN ENDED', cx, py + 58);

  // Subtitle: FALLEN IN <BIOME NAME> · ROOM <X> (+ LOOP N ECLIPSE badge)
  const subText = `FALLEN IN ${summary.biomeName.toUpperCase()}  ·  ROOM ${summary.roomReached}`;
  ctx.font = `800 14px ${FONT_MONO}`;
  const subW = ctx.measureText(subText).width;
  if (summary.isEclipse) {
    const badgeW = 128;
    const totalW = subW + badgeW + 14;
    const sx = cx - totalW / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e5eaff';
    ctx.fillText(subText, sx, py + 100);
    const bx = sx + subW + 14;
    roundRectPath(ctx, bx, py + 89, badgeW, 22, 11);
    ctx.fillStyle = 'rgba(84, 14, 48, 0.96)';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#ff4f79';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 10px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe085';
    ctx.fillText(`LOOP ${summary.loop} ECLIPSE`, bx + badgeW / 2, py + 100.5);
  } else {
    ctx.fillStyle = '#e5eaff';
    ctx.fillText(subText, cx, py + 100);
  }

  ctx.textAlign = 'center';
  ctx.font = `600 14px ${FONT_UI}`;
  ctx.fillStyle = '#ffb3c0';
  ctx.fillText(`Defeated by ${summary.lastDamageSource}`, cx, py + 124);
  drawThemedDivider(ctx, px + 70, py + 140, pw - 140, { color: 'rgba(224, 178, 72, 0.72)', starColor: '#ff6b8a' });

  // ---- 4 Gleaming Stat Cards (Horizontal Row) ----
  const stats = [
    {
      label: 'ROOM REACHED',
      value: `${summary.roomReached}`,
      sub: summary.isNewBest ? `RECORD BROKEN!` : `BEST: ROOM ${summary.bestRoom}`,
      accent: '#ffd04d',
      isBest: summary.isNewBest,
    },
    {
      label: 'FOES SLAIN',
      value: `${summary.foesSlain}`,
      sub: summary.foesSlain === 1 ? 'ENEMY DEFEATED' : 'ENEMIES DEFEATED',
      accent: '#ff6b8a',
      isBest: false,
    },
    {
      label: 'TIME SURVIVED',
      value: summary.timeFormatted,
      sub: 'DURATION (MM:SS)',
      accent: '#5ce1ff',
      isBest: false,
    },
    {
      label: 'SPARKS EARNED',
      value: `${summary.sparksEarned}`,
      sub: `MAX HIT: ${summary.highestSingleHit}`,
      accent: '#ffe066',
      isBest: false,
    },
  ];

  const cardGap = 16;
  const cardW = (pw - 64 - cardGap * 3) / 4;
  const cardH = 104;
  const cardY = py + 152;
  for (let i = 0; i < stats.length; i++) {
    const st = stats[i];
    const sx = px + 32 + i * (cardW + cardGap);
    if (st.isBest) {
      drawGlow(ctx, sx + cardW / 2, cardY + cardH / 2, 110, '#ffd04d', 0.24 + Math.sin(time * 7) * 0.08, 'lighter');
    }
    drawThemedPanel(ctx, sx, cardY, cardW, cardH, {
      variant: 'card',
      radius: 10,
      alpha: 0.96,
      borderColor: st.isBest ? '#ffe066' : 'rgba(201, 162, 75, 0.45)',
      borderWidth: st.isBest ? 2.2 : 1.4,
      topCrown: true,
      topCrownColor: st.accent,
      noRivets: true,
      shadow: st.isBest,
    });

    ctx.textAlign = 'center';
    ctx.font = `800 10px ${FONT_MONO}`;
    ctx.fillStyle = '#aeb8e0';
    ctx.fillText(st.label, sx + cardW / 2, cardY + 22);

    ctx.font = `800 32px ${FONT_MONO}`;
    ctx.fillStyle = st.accent;
    ctx.fillText(st.value, sx + cardW / 2, cardY + 57);

    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = st.isBest ? '#ffe885' : '#8b96c4';
    ctx.fillText(st.sub, sx + cardW / 2, cardY + 86);

    // Pulsing golden NEW BEST! ribbon on Room Reached card
    if (st.isBest) {
      const pulse = 0.9 + Math.sin(time * 8) * 0.1;
      const rw = 86;
      const rh = 20;
      const rx = sx + cardW - rw + 8;
      const ry = cardY - 10;
      ctx.save();
      ctx.translate(rx + rw / 2, ry + rh / 2);
      ctx.scale(pulse, pulse);
      roundRectPath(ctx, -rw / 2, -rh / 2, rw, rh, 10);
      ctx.fillStyle = '#ffd04d';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.font = `900 10px ${FONT_MONO}`;
      ctx.fillStyle = '#181004';
      ctx.fillText('NEW BEST!', 0, 0.5);
      ctx.restore();
    }
  }

  // ---- Final Build Showcase Panel (Two Clean Columns) ----
  const showY = py + 276;
  const showH = 228;
  const leftW = 412;
  const rightW = pw - 64 - leftW - 18;
  const leftX = px + 32;
  const rightX = leftX + leftW + 18;

  // Left Column: Final Magic & Sigil
  drawThemedPanel(ctx, leftX, showY, leftW, showH, {
    variant: 'card',
    radius: 12,
    alpha: 0.95,
    borderColor: 'rgba(201, 162, 75, 0.48)',
    borderWidth: 1.5,
    filigreeSize: 10,
  });

  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('FINAL MAGIC & 3-LAYER SIGIL', leftX + 18, showY + 20);

  // Base Magic Weapon icon + name
  const mDef = summary.magicDef;
  drawGlow(ctx, leftX + 48, showY + 60, 32, mDef.color, 0.30, 'lighter');
  ctx.fillStyle = 'rgba(10, 12, 26, 0.9)';
  ctx.beginPath();
  ctx.arc(leftX + 48, showY + 60, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = mDef.color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawWeaponIconHD(ctx, mDef.id, leftX + 48, showY + 60, mDef.color, time, 0.48);

  ctx.font = `700 17px ${FONT_UI}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(mDef.name, leftX + 86, showY + 52);
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = mDef.color;
  ctx.fillText(mDef.style.toUpperCase(), leftX + 86, showY + 71);

  // 3-Layer Sigil icons + charge pips + resolved names
  const sigRowY = showY + 114;
  const sigCols = [
    { key: 'core', label: 'CORE', res: summary.core, max: 3, x: leftX + 76 },
    { key: 'ring', label: 'RING', res: summary.ring, max: 2, x: leftX + 206 },
    { key: 'sparks', label: 'SPARKS', res: summary.sparks, max: 1, x: leftX + 336 },
  ];
  for (const sc of sigCols) {
    if (!sc.res.empty) {
      drawGlow(ctx, sc.x, sigRowY, 24, sc.res.hex, 0.34, 'lighter');
      if (sc.key === 'core') {
        ctx.fillStyle = sc.res.darkHex;
        ctx.beginPath(); ctx.arc(sc.x, sigRowY, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = sc.res.hex;
        ctx.beginPath(); ctx.arc(sc.x, sigRowY, 11.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(sc.x - 3.2, sigRowY - 3.2, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (sc.key === 'ring') {
        ctx.strokeStyle = sc.res.hex;
        ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.arc(sc.x, sigRowY, 11, 0, Math.PI * 2); ctx.stroke();
      } else {
        drawFourPointStar(ctx, sc.x, sigRowY, 12, 4.4, sc.res.hex, true);
        drawFourPointStar(ctx, sc.x, sigRowY, 5, 1.8, '#ffffff', true);
      }
    } else if (sc.key === 'sparks') {
      drawFourPointStar(ctx, sc.x, sigRowY, 10, 3.8, '#4d5885', false);
    } else {
      ctx.strokeStyle = '#4d5885';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sc.x, sigRowY, 11, 0, Math.PI * 2); ctx.stroke();
    }

    // Charge pips
    const pGap = 10;
    const pStart = sc.x - ((sc.max - 1) * pGap) / 2;
    for (let p = 0; p < sc.max; p++) {
      const ch = sc.res.charges[p];
      ctx.beginPath();
      ctx.arc(pStart + p * pGap, sigRowY + 21, 3.2, 0, Math.PI * 2);
      if (ch && PRIMARY_DEFS[ch]) {
        ctx.fillStyle = PRIMARY_DEFS[ch].hex;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#181c36';
        ctx.fill();
        ctx.strokeStyle = '#4c5785';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.textAlign = 'center';
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = sc.res.empty ? '#6f7aa8' : sc.res.hex;
    ctx.fillText(sc.res.empty ? sc.label : sc.res.name.toUpperCase(), sc.x, sigRowY + 35);
  }

  // Divider + Equipped Active Firework row
  ctx.fillStyle = 'rgba(130, 148, 215, 0.22)';
  ctx.fillRect(leftX + 18, showY + 166, leftW - 36, 1);

  if (summary.activeDef) {
    const ad = summary.activeDef;
    drawGlow(ctx, leftX + 42, showY + 196, 22, ad.color, 0.30, 'lighter');
    ctx.drawImage(getItemIconHD(ad.id, ad.color), leftX + 26, showY + 180, 32, 32);
    ctx.textAlign = 'left';
    ctx.font = `800 10px ${FONT_MONO}`;
    ctx.fillStyle = '#aeb8e0';
    ctx.fillText('ACTIVE FIREWORK', leftX + 68, showY + 186);
    ctx.font = `700 14px ${FONT_UI}`;
    ctx.fillStyle = ad.color;
    ctx.fillText(`${ad.name} (${ad.cooldown}s CD)`, leftX + 68, showY + 205);
  } else {
    ctx.textAlign = 'left';
    ctx.font = `800 10px ${FONT_MONO}`;
    ctx.fillStyle = '#6f7aa8';
    ctx.fillText('ACTIVE FIREWORK', leftX + 20, showY + 186);
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.fillStyle = '#4c567d';
    ctx.fillText('NONE EQUIPPED', leftX + 20, showY + 205);
  }

  // Right Column: Collected Arsenal Grid (Directions + Shapes + Passives + Cursed)
  drawThemedPanel(ctx, rightX, showY, rightW, showH, {
    variant: 'card',
    radius: 12,
    alpha: 0.95,
    borderColor: 'rgba(201, 162, 75, 0.48)',
    borderWidth: 1.5,
    filigreeSize: 10,
  });

  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(`COLLECTED ARSENAL (${summary.arsenal.length})`, rightX + 18, showY + 20);

  if (summary.arsenal.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = '#606b99';
    ctx.fillText('NO ITEMS COLLECTED', rightX + rightW / 2, showY + showH / 2 + 4);
    ctx.font = `500 11px ${FONT_UI}`;
    ctx.fillStyle = '#485278';
    ctx.fillText('Clear rooms to build your pyrotechnic arsenal!', rightX + rightW / 2, showY + showH / 2 + 26);
  } else {
    const tile = 44;
    const gap = 8;
    const cols = Math.floor((rightW - 36 + gap) / (tile + gap));
    const maxItems = Math.min(summary.arsenal.length, cols * 3);
    const startX = rightX + 18;
    const startY = showY + 38;

    for (let i = 0; i < maxItems; i++) {
      const it = summary.arsenal[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = startX + col * (tile + gap);
      const ty = startY + row * (tile + gap + 4);

      if (it.isCursed) {
        drawGlow(ctx, tx + tile / 2, ty + tile / 2, 28, '#e03bff', 0.30, 'lighter');
      }

      roundRectPath(ctx, tx, ty, tile, tile, 7);
      ctx.fillStyle = it.isCursed ? 'rgba(46, 12, 36, 0.96)' : 'rgba(12, 16, 32, 0.94)';
      ctx.fill();
      ctx.lineWidth = it.isCursed ? 2.0 : 1.4;
      ctx.strokeStyle = it.isCursed ? '#ff2b55' : (it.color || 'rgba(130,148,215,0.45)');
      ctx.stroke();

      ctx.drawImage(getItemIconHD(it.id, it.color), tx + 4, ty + 4, tile - 8, tile - 8);

      if (it.count > 1) {
        ctx.fillStyle = 'rgba(8, 10, 20, 0.95)';
        ctx.beginPath();
        ctx.roundRect(tx + tile - 20, ty + tile - 14, 20, 14, 3);
        ctx.fill();
        ctx.textAlign = 'right';
        ctx.font = `800 10px ${FONT_MONO}`;
        ctx.fillStyle = '#ffe58f';
        ctx.fillText(`x${it.count}`, tx + tile - 2, ty + tile - 6.5);
      }
    }

    if (summary.arsenal.length > maxItems) {
      ctx.textAlign = 'right';
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.fillStyle = '#aeb8e0';
      ctx.fillText(`+${summary.arsenal.length - maxItems} MORE`, rightX + rightW - 18, showY + showH - 16);
    }
  }

  // ---- Bottom Row: Seed Pill + COPY Button + RETRY + NEW RUN ----
  const seedPillX = px + 32;
  const seedPillY = 590;
  const seedPillW = 194;
  const seedPillH = 42;
  roundRectPath(ctx, seedPillX, seedPillY, seedPillW, seedPillH, 8);
  ctx.fillStyle = 'rgba(18, 22, 42, 0.95)';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(201, 162, 75, 0.45)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(`SEED: ${summary.seed}`, seedPillX + seedPillW / 2, seedPillY + seedPillH / 2 + 0.5);

  const copied = (state.copyFlashTimer || 0) > 0;
  const gpOverIdx = state.inputMode === 'gamepad' && Number.isFinite(state.gpGameOverIdx) ? state.gpGameOverIdx : -1;
  drawHDButton(ctx, GAMEOVER_LAYOUT.copySeedBtn, copied ? 'COPIED!' : 'COPY', {
    hovered: gpOverIdx === 0 || pointInRect(mouseX, mouseY, GAMEOVER_LAYOUT.copySeedBtn),
    fill: copied ? 'rgba(20, 74, 48, 0.96)' : 'rgba(26, 32, 60, 0.95)',
    hoverFill: copied ? 'rgba(24, 92, 58, 0.98)' : 'rgba(42, 52, 92, 0.98)',
    border: copied ? '#4dff9b' : 'rgba(130, 148, 215, 0.55)',
    hoverBorder: copied ? '#ffffff' : COLORS.gold,
    textColor: copied ? '#8cffbd' : '#dfe6ff',
    hoverTextColor: '#ffffff',
    font: `800 12px ${FONT_MONO}`,
    radius: 8,
  });

  drawHDButton(ctx, GAMEOVER_LAYOUT.retryBtn, 'RETRY SAME SEED (R)', {
    variant: 'primary',
    hovered: gpOverIdx === 1 || pointInRect(mouseX, mouseY, GAMEOVER_LAYOUT.retryBtn),
    glowColor: '#ff3b52',
    font: `800 17px ${FONT_UI}`,
    radius: 10,
  });

  drawHDButton(ctx, GAMEOVER_LAYOUT.menuBtn, 'NEW RUN / MENU', {
    variant: 'secondary',
    hovered: gpOverIdx === 2 || pointInRect(mouseX, mouseY, GAMEOVER_LAYOUT.menuBtn),
    hoverBorder: COLORS.blue,
    hoverTextColor: COLORS.blue,
    font: `700 15px ${FONT_UI}`,
    radius: 10,
  });

  ctx.restore();
  ctx.restore();
}

// =========================================================================
// ARCANE PAUSE & AUDIO MIXER MODAL (Milestone 5A)
// =========================================================================
export function drawSpeakerIcon(ctx, cx, cy, size = 8, muted = false, color = '#f3cf74') {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, size * 0.2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Speaker cone body
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.85, cy - size * 0.34);
  ctx.lineTo(cx - size * 0.36, cy - size * 0.34);
  ctx.lineTo(cx + size * 0.12, cy - size * 0.78);
  ctx.lineTo(cx + size * 0.12, cy + size * 0.78);
  ctx.lineTo(cx - size * 0.36, cy + size * 0.34);
  ctx.lineTo(cx - size * 0.85, cy + size * 0.34);
  ctx.closePath();
  ctx.fill();

  if (muted) {
    // Crisp mute cross
    ctx.strokeStyle = '#ff6b8a';
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.38, cy - size * 0.40);
    ctx.lineTo(cx + size * 0.96, cy + size * 0.40);
    ctx.moveTo(cx + size * 0.96, cy - size * 0.40);
    ctx.lineTo(cx + size * 0.38, cy + size * 0.40);
    ctx.stroke();
  } else {
    // Sound wave arcs
    ctx.beginPath();
    ctx.arc(cx + size * 0.12, cy, size * 0.44, -Math.PI * 0.34, Math.PI * 0.34);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + size * 0.12, cy, size * 0.78, -Math.PI * 0.36, Math.PI * 0.36);
    ctx.stroke();
  }
  ctx.restore();
}

function ratioFromSliderRect(hx, rect) {
  return Math.max(0, Math.min(1, (hx - rect.x) / Math.max(1, rect.w)));
}

export function handlePausePointerDown(hx, hy, inRun = true) {
  const L = PAUSE_LAYOUT;
  if (pointInRect(hx, hy, L.closeBtn) || !pointInRect(hx, hy, L.panel)) {
    FireworkSynth.playUiClick();
    return { action: 'resume', draggingChannel: null };
  }

  // MUSIC STYLE selector row (ARCANE / ROCK / ELECTRONIC)
  for (let i = 0; i < L.styleBtns.length; i++) {
    const sb = L.styleBtns[i];
    if (pointInRect(hx, hy, sb.rect)) {
      const next = AudioEngine.setMusicStyle(sb.id);
      FireworkSynth.playUiClick();
      return { action: 'set_music_style', musicStyle: next, draggingChannel: null };
    }
  }

  for (let i = 0; i < L.sliders.length; i++) {
    const s = L.sliders[i];
    const hit = { x: s.rect.x - 10, y: s.rect.y - 12, w: s.rect.w + 20, h: s.rect.h + 24 };
    if (pointInRect(hx, hy, hit)) {
      const val = ratioFromSliderRect(hx, s.rect);
      AudioEngine.setVolume(s.channel, val);
      if (s.channel === 'sfx') FireworkSynth.playFireworkPreview();
      return { action: 'drag', draggingChannel: s.channel, value: val };
    }
  }

  if (pointInRect(hx, hy, L.muteBtn)) {
    const muted = AudioEngine.toggleMute();
    if (!muted) FireworkSynth.playUiClick();
    return { action: 'toggle_mute', muted, draggingChannel: null };
  }

  if (pointInRect(hx, hy, L.resumeBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'resume', draggingChannel: null };
  }

  if (pointInRect(hx, hy, L.creditsBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'credits', draggingChannel: null };
  }

  if (pointInRect(hx, hy, L.howToBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'howto', draggingChannel: null };
  }

  if (inRun && pointInRect(hx, hy, L.buildBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'build', draggingChannel: null };
  }

  if (inRun && pointInRect(hx, hy, L.retryBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'retry', draggingChannel: null };
  }

  if (inRun && pointInRect(hx, hy, L.titleBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'title', draggingChannel: null };
  }

  return { action: 'none', draggingChannel: null };
}

export function handlePausePointerMove(hx, draggingChannel) {
  if (!draggingChannel) return false;
  const s = PAUSE_LAYOUT.sliders.find((sl) => sl.channel === draggingChannel);
  if (!s) return false;
  AudioEngine.setVolume(s.channel, ratioFromSliderRect(hx, s.rect));
  if (draggingChannel === 'sfx') {
    FireworkSynth.playFireworkPreview();
  }
  return true;
}

export function handlePausePointerUp(draggingChannel) {
  if (draggingChannel === 'sfx') {
    FireworkSynth.playFireworkPreview();
  }
  return null;
}

export function drawPauseModalHD(ctx, mouseX, mouseY, time, inRun = true, draggingChannel = null, gpFocusIdx = -1) {
  const L = PAUSE_LAYOUT;
  const p = L.panel;
  const settings = AudioEngine.getSettings();

  ctx.save();
  // Dim backdrop softly behind modal
  ctx.fillStyle = 'rgba(5, 6, 14, 0.72)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  drawGlow(ctx, p.x + p.w / 2, p.y + 44, 210, COLORS.gold, 0.14 + Math.sin(time * 3.0) * 0.03, 'lighter');
  drawThemedPanel(ctx, p.x, p.y, p.w, p.h, {
    variant: 'obsidian',
    radius: 16,
    alpha: 0.98,
    borderColor: '#d9b25f',
    innerBorderColor: 'rgba(243, 207, 116, 0.28)',
    borderWidth: 2.4,
    crest: true,
    crestRadius: 18,
    crestColor: '#f3cf74',
    shadow: true,
  });

  // Close [X] button
  drawThemedButton(ctx, L.closeBtn.x, L.closeBtn.y, L.closeBtn.w, L.closeBtn.h, '✕', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, L.closeBtn),
    font: `700 13px ${FONT_UI}`,
    radius: 6,
  });

  // Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 30px ${FONT_TITLE}`;
  ctx.fillStyle = '#fff0b8';
  ctx.fillText(inRun ? 'PAUSED & MIXER' : 'AUDIO MIXER', p.x + p.w / 2, p.y + 44);
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = '#9ea8cf';
  ctx.fillText('PYROTECHNIC SYNESTHESIA  ·  100% PROCEDURAL AUDIO', p.x + p.w / 2, p.y + 70);
  drawThemedDivider(ctx, p.x + 48, p.y + 86, p.w - 96);

  // MUSIC STYLE Selector Row (ARCANE · ROCK · ELECTRONIC)
  const activeStyle = AudioEngine.getMusicStyle();
  const styleRowFocused = gpFocusIdx === 0;
  ctx.textAlign = 'left';
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.fillStyle = styleRowFocused ? '#ffffff' : '#dce2ff';
  ctx.fillText('MUSIC STYLE', L.styleBtns[0].rect.x, L.styleBtns[0].rect.y - 16);

  ctx.textAlign = 'right';
  ctx.fillStyle = styleRowFocused ? '#ffe89e' : '#f3cf74';
  ctx.fillText(
    styleRowFocused ? `LIVE: ${activeStyle.toUpperCase()}  ◀ ▶` : `LIVE: ${activeStyle.toUpperCase()}`,
    L.styleBtns[2].rect.x + L.styleBtns[2].rect.w,
    L.styleBtns[0].rect.y - 16
  );

  for (let i = 0; i < L.styleBtns.length; i++) {
    const sb = L.styleBtns[i];
    const isActive = activeStyle === sb.id;
    const isHover = pointInRect(mouseX, mouseY, sb.rect);
    if (isActive) {
      drawGlow(ctx, sb.rect.x + sb.rect.w / 2, sb.rect.y + sb.rect.h / 2, 74, COLORS.gold, 0.24, 'lighter');
    }
    drawThemedButton(ctx, sb.rect.x, sb.rect.y, sb.rect.w, sb.rect.h, sb.label, {
      variant: isActive ? 'primary' : 'secondary',
      hovered: isHover || (styleRowFocused && isActive),
      borderColor: isActive ? '#fff0b8' : styleRowFocused ? 'rgba(243, 207, 116, 0.85)' : 'rgba(201, 162, 75, 0.50)',
      font: `800 12px ${FONT_MONO}`,
      radius: 8,
    });
    if (isActive) {
      const dotX = sb.rect.x + 14;
      const dotY = sb.rect.y + sb.rect.h / 2;
      drawGlow(ctx, dotX, dotY, 10, '#ffffff', 0.45, 'lighter');
      ctx.fillStyle = '#090b16';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawThemedDivider(ctx, p.x + 64, p.y + 180, p.w - 128, { color: 'rgba(201, 162, 75, 0.45)', starRadius: 3.5 });

  // 3 Interactive Draggable Sliders (drawThemedBar style!)
  for (let i = 0; i < L.sliders.length; i++) {
    const s = L.sliders[i];
    const val = settings[s.channel] ?? 0;
    const pct = Math.round(val * 100);
    const isDrag = draggingChannel === s.channel;
    const hit = { x: s.rect.x - 10, y: s.rect.y - 12, w: s.rect.w + 20, h: s.rect.h + 24 };
    const hovered = isDrag || gpFocusIdx === (i + 1) || pointInRect(mouseX, mouseY, hit);

    const fillTop = s.channel === 'master' ? '#ffe07d' : s.channel === 'music' ? '#6be0ff' : '#ff8c42';
    const fillBottom = s.channel === 'master' ? '#b87d1a' : s.channel === 'music' ? '#1e6e9c' : '#9c3614';

    ctx.textAlign = 'left';
    ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillStyle = hovered ? '#ffffff' : '#dce2ff';
    ctx.fillText(s.label, s.rect.x, s.rect.y - 12);

    ctx.textAlign = 'right';
    ctx.fillStyle = settings.muted ? '#7d86a8' : fillTop;
    ctx.fillText(settings.muted ? `${pct}% (MUTED)` : `${pct}%`, s.rect.x + s.rect.w, s.rect.y - 12);

    drawThemedBar(ctx, s.rect.x, s.rect.y, s.rect.w, s.rect.h, val, {
      bg: '#0c1020',
      borderColor: hovered ? '#fff0b8' : 'rgba(201, 162, 75, 0.65)',
      fillTop: settings.muted ? '#555d78' : fillTop,
      fillBottom: settings.muted ? '#30364a' : fillBottom,
      radius: 11,
      borderWidth: hovered ? 2.0 : 1.4,
    });

    // Crisp draggable diamond thumb handle
    const thumbX = s.rect.x + Math.max(8, Math.min(s.rect.w - 8, val * s.rect.w));
    const thumbY = s.rect.y + s.rect.h / 2;
    if (hovered && !settings.muted) {
      drawGlow(ctx, thumbX, thumbY, 18, fillTop, 0.45, 'lighter');
    }
    drawDiamond(ctx, thumbX, thumbY, hovered ? 11 : 9.5, settings.muted ? '#8891b0' : '#fff7e0', '#0a0d1c', 2);
  }

  // Mute All [M] Toggle
  drawThemedButton(ctx, L.muteBtn.x, L.muteBtn.y, L.muteBtn.w, L.muteBtn.h,
    settings.muted ? 'UNMUTE ALL  [M]' : 'MUTE ALL  [M]',
    {
      variant: settings.muted ? 'danger' : 'secondary',
      hovered: gpFocusIdx === 4 || pointInRect(mouseX, mouseY, L.muteBtn),
      borderColor: settings.muted ? '#ff6b8a' : 'rgba(201, 162, 75, 0.62)',
      font: `800 13px ${FONT_MONO}`,
      radius: 8,
    }
  );

  // Resume Button
  drawThemedButton(ctx, L.resumeBtn.x, L.resumeBtn.y, L.resumeBtn.w, L.resumeBtn.h,
    inRun ? 'RESUME  [ESC]' : 'CLOSE MIXER  [ESC]',
    {
      variant: 'primary',
      hovered: gpFocusIdx === 5 || pointInRect(mouseX, mouseY, L.resumeBtn),
      font: `800 15px ${FONT_UI}`,
      radius: 9,
    }
  );

  if (inRun) {
    drawThemedButton(ctx, L.buildBtn.x, L.buildBtn.y, L.buildBtn.w, L.buildBtn.h, 'BUILD & STATS [TAB]', {
      variant: 'secondary',
      hovered: gpFocusIdx === 6 || pointInRect(mouseX, mouseY, L.buildBtn),
      hoverBorderColor: COLORS.gold,
      font: `700 11.5px ${FONT_MONO}`,
      radius: 8,
    });
    drawThemedButton(ctx, L.howToBtn.x, L.howToBtn.y, L.howToBtn.w, L.howToBtn.h, 'HOW TO PLAY', {
      variant: 'secondary',
      hovered: gpFocusIdx === 7 || pointInRect(mouseX, mouseY, L.howToBtn),
      hoverBorderColor: COLORS.blue,
      font: `700 11.5px ${FONT_MONO}`,
      radius: 8,
    });
    drawThemedButton(ctx, L.retryBtn.x, L.retryBtn.y, L.retryBtn.w, L.retryBtn.h, 'RETRY SEED (R)', {
      variant: 'secondary',
      hovered: gpFocusIdx === 8 || pointInRect(mouseX, mouseY, L.retryBtn),
      hoverBorderColor: COLORS.yellow,
      font: `700 12.5px ${FONT_MONO}`,
      radius: 8,
    });
    drawThemedButton(ctx, L.titleBtn.x, L.titleBtn.y, L.titleBtn.w, L.titleBtn.h, 'RETURN TO TITLE', {
      variant: 'danger',
      hovered: gpFocusIdx === 9 || pointInRect(mouseX, mouseY, L.titleBtn),
      font: `700 12.5px ${FONT_MONO}`,
      radius: 8,
    });
  } else {
    drawThemedButton(ctx, L.howToBtn.x - 113, L.howToBtn.y, 436, L.howToBtn.h, 'HOW TO PLAY', {
      variant: 'secondary',
      hovered: gpFocusIdx === 7 || pointInRect(mouseX, mouseY, { x: L.buildBtn.x, y: L.howToBtn.y, w: 436, h: L.howToBtn.h }),
      hoverBorderColor: COLORS.blue,
      font: `700 12px ${FONT_MONO}`,
      radius: 8,
    });
    ctx.textAlign = 'center';
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillStyle = '#7c87b5';
    ctx.fillText('PRESS M ANYWHERE TO TOGGLE MUTE', p.x + p.w / 2, p.y + 542);
  }

  // Standard McTine Games CREDITS & LICENSES button inside Pause Menu
  drawThemedButton(ctx, L.creditsBtn.x, L.creditsBtn.y, L.creditsBtn.w, L.creditsBtn.h, 'CREDITS & LICENSES', {
    variant: 'secondary',
    hovered: gpFocusIdx === 10 || pointInRect(mouseX, mouseY, L.creditsBtn),
    hoverBorderColor: COLORS.gold,
    font: `700 12px ${FONT_MONO}`,
    radius: 8,
  });

  ctx.restore();
}

export function drawMuteToastHD(ctx, toastText, timer) {
  if (!toastText || timer <= 0) return;
  const alpha = Math.min(1, timer * 2.2);
  const w = Math.max(186, toastText.length * 9 + 40);
  const h = 34;
  const x = HD_WIDTH / 2 - w / 2;
  const y = 62;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawThemedPanel(ctx, x, y, w, h, {
    variant: 'obsidian',
    radius: 17,
    alpha: 0.94,
    borderColor: toastText.includes('MUTED') && !toastText.includes('UNMUTED') ? '#ff6b8a' : '#f3cf74',
    noRivets: true,
    shadow: true,
  });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.fillStyle = toastText.includes('MUTED') && !toastText.includes('UNMUTED') ? '#ff9eb2' : '#ffe89e';
  ctx.fillText(toastText, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
}

// =========================================================================
// 3-SECOND McTINE GAMES BOOTSPLASH (Milestone 5B / v1.0.0)
// Pure #000000 background, 520x520 emblem OR refined gilded procedural fallback
// Exact timing: 0.5s fade-in -> 2.0s hold -> 0.5s fade-out (3.0s total)
// =========================================================================
export function drawBootsplashHD(ctx, elapsed) {
  const alpha = computeBootsplashAlpha(elapsed);
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  if (alpha <= 0.001) {
    ctx.restore();
    return;
  }

  ctx.globalAlpha = alpha;
  const logo = getBootsplashLogo();
  const cx = HD_WIDTH / 2;
  const cy = HD_HEIGHT / 2;

  if (logo && logo.complete && logo.naturalWidth > 0) {
    const size = 520; // ~72% of 720px viewport height, preserving 1:1 aspect ratio
    ctx.drawImage(logo, cx - size / 2, cy - size / 2, size, size);
  } else {
    // Refined gilded procedural McTine Games emblem fallback (never a broken image!)
    drawGlow(ctx, cx, cy - 28, 220, '#d9a441', 0.24, 'lighter');
    drawGlow(ctx, cx, cy - 28, 120, '#ff7838', 0.14, 'lighter');

    // Outer double octagonal brass crest ring
    ctx.strokeStyle = '#c9a24b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(243, 207, 116, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 86, 0, Math.PI * 2);
    ctx.stroke();

    // Central diamond & stylized 8-point star firework crest
    drawDiamond(ctx, cx, cy - 36, 62, '#14111f', '#f3cf74', 2.4);
    drawFourPointStar(ctx, cx, cy - 36, 46, 15, '#ffd45e', true);
    drawFourPointStar(ctx, cx, cy - 36, 20, 7, '#fff7dc', true);

    // Subtle engraved "MG" monogram dots flanking crest
    drawDiamond(ctx, cx - 122, cy - 36, 6, '#f3cf74', '#000000', 1);
    drawDiamond(ctx, cx + 122, cy - 36, 6, '#f3cf74', '#000000', 1);

    // Gilded Serif Wordmark
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const wordGrad = ctx.createLinearGradient(0, cy + 88, 0, cy + 144);
    wordGrad.addColorStop(0, '#fff4c2');
    wordGrad.addColorStop(0.5, '#ffd45e');
    wordGrad.addColorStop(1, '#c98824');
    ctx.font = `700 48px ${FONT_TITLE}`;
    ctx.fillStyle = wordGrad;
    ctx.fillText('McTine Games', cx, cy + 114);

    drawThemedDivider(ctx, cx - 165, cy + 150, 330, { color: 'rgba(224, 178, 72, 0.78)' });

    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.fillStyle = '#aeb8e0';
    ctx.fillText('PRESENTS  ·  FUSE & SIGIL', cx, cy + 174);
  }

  ctx.restore();
}

// =========================================================================
// STANDARD ENGLISH "CREDITS & LICENSES" MODAL (Milestone 5B / v1.0.0)
// Scrollable 4-section studio layout separated by drawThemedDivider lines
// =========================================================================
const CREDITS_SECTIONS = [
  {
    title: 'Fuse & Sigil v1.0.2 · McTine Games',
    lines: [
      'Created by Drake McTine (McTine Games) for the Weekly AI Game Jam #7 (Theme: Fireworks).',
      'Game design, creative direction, combat architecture, balancing, and playtesting by Drake McTine.',
    ],
  },
  {
    title: 'AI Disclosure',
    lines: [
      'Built with transparent AI assistance: Google Gemini & Antigravity assisted with modular HTML5/ES JavaScript coding, procedural HD-2D Canvas art & VFX pipelines, procedural Web Audio API synthesis, debugging, and English copy.',
      'Studio emblem (McTine_Games512.png) is original McTine Games branding.',
    ],
  },
  {
    title: 'Third-Party Assets',
    lines: [
      'None. Zero external sprite sheets, tilesets, fonts, or audio files are used: 100% of graphics, rooms, icons, music, and firework sound effects are synthesized procedurally in code.',
    ],
  },
  {
    title: 'Technology & Licenses',
    lines: [
      'Built with Vanilla HTML5 Canvas 2D, Standard ES Modules JavaScript, Web Audio API, and Gamepad API (zero commercial engine and zero third-party runtime libraries).',
      'Fuse & Sigil © 2026 Drake McTine / McTine Games. All rights reserved.',
    ],
  },
];

export const CREDITS_MAX_SCROLL = 180;

export function handleCreditsPointerDown(hx, hy) {
  const L = CREDITS_LAYOUT;
  if (pointInRect(hx, hy, L.closeBtn) || pointInRect(hx, hy, L.closeIconBtn) || !pointInRect(hx, hy, L.panel)) {
    FireworkSynth.playUiClick();
    return { action: 'close' };
  }
  return { action: 'none' };
}

export function drawCreditsModalHD(ctx, scrollY, mouseX, mouseY, time, gpCloseFocus = false) {
  const L = CREDITS_LAYOUT;
  const p = L.panel;
  const b = L.body;
  const clampedScroll = Math.max(0, Math.min(CREDITS_MAX_SCROLL, Number.isFinite(scrollY) ? scrollY : 0));

  ctx.save();
  ctx.fillStyle = 'rgba(4, 5, 12, 0.84)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  drawGlow(ctx, p.x + p.w / 2, p.y + 42, 240, COLORS.gold, 0.14 + Math.sin(time * 2.6) * 0.03, 'lighter');
  drawThemedPanel(ctx, p.x, p.y, p.w, p.h, {
    variant: 'obsidian',
    radius: 16,
    alpha: 0.98,
    borderColor: '#d9b25f',
    innerBorderColor: 'rgba(243, 207, 116, 0.28)',
    borderWidth: 2.5,
    crest: true,
    crestRadius: 19,
    crestColor: '#f3cf74',
    shadow: true,
  });

  // Top-right close icon button
  drawThemedButton(ctx, L.closeIconBtn.x, L.closeIconBtn.y, L.closeIconBtn.w, L.closeIconBtn.h, '✕', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, L.closeIconBtn),
    font: `700 14px ${FONT_UI}`,
    radius: 6,
  });

  // Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 34px ${FONT_TITLE}`;
  ctx.fillStyle = '#fff0b8';
  ctx.fillText('CREDITS & LICENSES', p.x + p.w / 2, p.y + 46);
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = '#9ea8cf';
  ctx.fillText('WEEKLY AI GAME JAM #7  ·  SCROLL WITH WHEEL / ARROWS / STICK', p.x + p.w / 2, p.y + 72);
  drawThemedDivider(ctx, p.x + 56, p.y + 88, p.w - 112);

  // Inner scrollable framed viewport
  drawThemedPanel(ctx, b.x - 12, b.y - 10, b.w + 24, b.h + 20, {
    variant: 'card',
    radius: 10,
    alpha: 0.72,
    borderColor: 'rgba(201, 162, 75, 0.35)',
    borderWidth: 1.2,
    noRivets: true,
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();

  let cursorY = b.y + 22 - clampedScroll;
  const maxTextW = b.w - 36;

  for (let s = 0; s < CREDITS_SECTIONS.length; s++) {
    const sec = CREDITS_SECTIONS[s];
    ctx.textAlign = 'left';
    ctx.font = `700 20px ${FONT_TITLE}`;
    ctx.fillStyle = '#ffe599';
    ctx.fillText(sec.title, b.x + 12, cursorY);
    cursorY += 28;

    ctx.font = `500 14.5px ${FONT_UI}`;
    ctx.fillStyle = '#dce2ff';
    for (let li = 0; li < sec.lines.length; li++) {
      const wrapped = wrapTextLines(ctx, sec.lines[li], maxTextW);
      for (let wi = 0; wi < wrapped.length; wi++) {
        ctx.fillText(wrapped[wi], b.x + 14, cursorY);
        cursorY += 21;
      }
      cursorY += 6;
    }

    if (s < CREDITS_SECTIONS.length - 1) {
      drawThemedDivider(ctx, b.x + 18, cursorY + 4, b.w - 36, { color: 'rgba(201, 162, 75, 0.56)', starRadius: 4.5 });
      cursorY += 28;
    }
  }
  ctx.restore();

  // Subtle brass scrollbar track on right side of body
  const contentHeight = Math.max(b.h + 1, cursorY + clampedScroll - b.y + 24);
  if (contentHeight > b.h) {
    const trackX = b.x + b.w + 2;
    const trackY = b.y + 4;
    const trackH = b.h - 8;
    roundRectPath(ctx, trackX, trackY, 5, trackH, 2.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();

    const thumbH = Math.max(36, (b.h / contentHeight) * trackH);
    const ratio = clampedScroll / CREDITS_MAX_SCROLL;
    const thumbY = trackY + ratio * (trackH - thumbH);
    roundRectPath(ctx, trackX, thumbY, 5, thumbH, 2.5);
    ctx.fillStyle = '#d9b25f';
    ctx.fill();
  }

  // Crisp CLOSE button
  drawThemedButton(ctx, L.closeBtn.x, L.closeBtn.y, L.closeBtn.w, L.closeBtn.h, 'CLOSE  [ESC]', {
    variant: 'primary',
    hovered: gpCloseFocus || pointInRect(mouseX, mouseY, L.closeBtn),
    font: `800 14px ${FONT_MONO}`,
    radius: 9,
  });

  ctx.restore();
}

// =========================================================================
// 1-SCREEN "HOW TO PLAY" PRIMER MODAL (Patch v1.0.1)
// Shown once automatically before the player's first run & via Title/Pause
// =========================================================================
export function handleHowToPlayClick(hx, hy) {
  const L = HOWTO_LAYOUT;
  if (pointInRect(hx, hy, L.startBtn) || pointInRect(hx, hy, L.closeIconBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'ignite' };
  }
  return { action: 'none' };
}

export function drawHowToPlayModalHD(ctx, mouseX, mouseY, time, startMode = true) {
  const L = HOWTO_LAYOUT;
  const p = L.panel;
  const cx = HD_WIDTH / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.86)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  drawGlow(ctx, cx, p.y + 42, 260, COLORS.gold, 0.16 + Math.sin(time * 2.8) * 0.03, 'lighter');
  drawThemedPanel(ctx, p.x, p.y, p.w, p.h, {
    variant: 'obsidian',
    radius: 16,
    alpha: 0.98,
    borderColor: '#d9b25f',
    innerBorderColor: 'rgba(243, 207, 116, 0.28)',
    borderWidth: 2.5,
    crest: true,
    crestRadius: 19,
    crestColor: '#f3cf74',
    shadow: true,
  });

  drawThemedButton(ctx, L.closeIconBtn.x, L.closeIconBtn.y, L.closeIconBtn.w, L.closeIconBtn.h, '✕', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, L.closeIconBtn),
    font: `700 14px ${FONT_UI}`,
    radius: 6,
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 34px ${FONT_TITLE}`;
  ctx.fillStyle = '#fff0b8';
  ctx.fillText('HOW TO PLAY', cx, p.y + 48);
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillStyle = '#9ea8cf';
  ctx.fillText('FUSE & SIGIL  ·  QUICK FIELD GUIDE', cx, p.y + 74);
  drawThemedDivider(ctx, p.x + 56, p.y + 92, p.w - 112);

  // 3 Crisp Themed Columns
  const colGap = 20;
  const colW = (p.w - 72 - colGap * 2) / 3;
  const colH = 382;
  const colY = p.y + 110;

  // --- Column 1: 3-Layer Fireworks ---
  const c1x = p.x + 36;
  drawThemedPanel(ctx, c1x, colY, colW, colH, {
    variant: 'card', radius: 12, alpha: 0.94, borderColor: 'rgba(255, 112, 130, 0.52)', borderWidth: 1.6, noRivets: true,
  });
  ctx.textAlign = 'center';
  ctx.font = `800 13px ${FONT_MONO}`;
  ctx.fillStyle = '#ffe58f';
  ctx.fillText('1 · 3-LAYER FIREWORKS', c1x + colW / 2, colY + 26);

  const layers = [
    { kind: 'core', label: 'CORE (max 3)', sub: 'Main blast payload & power', col: '#FF3B52' },
    { kind: 'ring', label: 'RING (max 2)', sub: 'Area control & status effect', col: '#FFE042' },
    { kind: 'sparks', label: 'SPARKS (max 1)', sub: 'Secondary combo finisher', col: '#39C5FF' },
  ];
  layers.forEach((ly, idx) => {
    const ry = colY + 86 + idx * 82;
    const rx = c1x + 48;
    drawGlow(ctx, rx, ry, 28, ly.col, 0.34, 'lighter');
    if (ly.kind === 'core') {
      ctx.fillStyle = '#8C172A';
      ctx.beginPath(); ctx.arc(rx, ry, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ly.col;
      ctx.beginPath(); ctx.arc(rx, ry, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(rx - 4, ry - 4, 3.2, 0, Math.PI * 2); ctx.fill();
    } else if (ly.kind === 'ring') {
      ctx.strokeStyle = ly.col; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(rx, ry, 14, 0, Math.PI * 2); ctx.stroke();
    } else {
      drawFourPointStar(ctx, rx, ry, 15, 5.5, ly.col, true);
      drawFourPointStar(ctx, rx, ry, 6.5, 2.4, '#ffffff', true);
    }
    ctx.textAlign = 'left';
    ctx.font = `800 13.5px ${FONT_UI}`;
    ctx.fillStyle = ly.col;
    ctx.fillText(ly.label, c1x + 80, ry - 9);
    ctx.font = `500 12px ${FONT_UI}`;
    ctx.fillStyle = '#dbe2ff';
    ctx.fillText(ly.sub, c1x + 80, ry + 11, colW - 94);
  });
  ctx.textAlign = 'center';
  ctx.font = `600 11.5px ${FONT_UI}`;
  ctx.fillStyle = '#b4c0eb';
  wrapTextLines(ctx, 'Fuse Red, Yellow, and Blue pigments in any slot to evolve stronger hybrid colors and Prismatic blasts.', colW - 34)
    .forEach((ln, i) => ctx.fillText(ln, c1x + colW / 2, colY + 320 + i * 17));

  // --- Column 2: Upgrades & Shop Gold ---
  const c2x = c1x + colW + colGap;
  drawThemedPanel(ctx, c2x, colY, colW, colH, {
    variant: 'card', radius: 12, alpha: 0.94, borderColor: 'rgba(255, 208, 77, 0.56)', borderWidth: 1.6, noRivets: true,
  });
  ctx.textAlign = 'center';
  ctx.font = `800 13px ${FONT_MONO}`;
  ctx.fillStyle = '#ffe58f';
  ctx.fillText('2 · UPGRADES & SHOP GOLD', c2x + colW / 2, colY + 26);

  const tips2 = [
    { hdr: 'CLEAR ROOMS', col: '#4DFF9B', txt: 'Enter the open Portal to pick 1 of 3 upgrade cards: Passives, Directions, Shapes, or Actives.' },
    { hdr: 'SPARKS = SHOP GOLD', col: '#FFE066', txt: 'Sparks auto-collect when a room clears. Spend them at Event Sanctuaries in Rooms 9, 19, and 29.' },
    { hdr: 'INSPECT YOUR BUILD', col: '#5CE1FF', txt: 'Press [TAB] anytime to review your past items, live Avg Combat DPS, and Potential DPS calculator.' },
  ];
  tips2.forEach((tp, idx) => {
    const ty = colY + 68 + idx * 102;
    roundRectPath(ctx, c2x + 18, ty, colW - 36, 86, 8);
    ctx.fillStyle = 'rgba(10, 14, 28, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = tp.col;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillStyle = tp.col;
    ctx.fillText(tp.hdr, c2x + 30, ty + 21);
    ctx.font = `500 12px ${FONT_UI}`;
    ctx.fillStyle = '#dbe2ff';
    wrapTextLines(ctx, tp.txt, colW - 60).slice(0, 3).forEach((ln, li) => {
      ctx.fillText(ln, c2x + 30, ty + 42 + li * 16);
    });
  });

  // --- Column 3: Controls & Biomes ---
  const c3x = c2x + colW + colGap;
  drawThemedPanel(ctx, c3x, colY, colW, colH, {
    variant: 'card', radius: 12, alpha: 0.94, borderColor: 'rgba(92, 225, 255, 0.52)', borderWidth: 1.6, noRivets: true,
  });
  ctx.textAlign = 'center';
  ctx.font = `800 13px ${FONT_MONO}`;
  ctx.fillStyle = '#9effff';
  ctx.fillText('3 · CONTROLS & BIOMES', c3x + colW / 2, colY + 26);

  const controls = [
    ['WASD / LS', 'Move wizard'],
    ['MOUSE / RS', 'Aim wand'],
    ['LMB / RT', 'Fire firework'],
    ['SPACE / LT', 'Pyro Dash (i-frames)'],
    ['RMB, Q / X', 'Active Firework'],
    ['TAB / SELECT', 'Build & DPS stats'],
    ['M / ESC', 'Mute · Pause / Mixer'],
  ];
  controls.forEach(([k, v], idx) => {
    const cy = colY + 62 + idx * 30;
    ctx.textAlign = 'left';
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe58f';
    ctx.fillText(k, c3x + 20, cy);
    ctx.textAlign = 'right';
    ctx.font = `500 11.5px ${FONT_UI}`;
    ctx.fillStyle = '#dbe2ff';
    ctx.fillText(v, c3x + colW - 20, cy);
  });

  roundRectPath(ctx, c3x + 18, colY + 282, colW - 36, 82, 8);
  ctx.fillStyle = 'rgba(22, 18, 36, 0.88)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#ff9e3d';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = '#ffb86b';
  ctx.fillText('BIOME HAZARDS', c3x + colW / 2, colY + 300);
  ctx.font = `500 11.5px ${FONT_UI}`;
  ctx.fillStyle = '#e5e9ff';
  wrapTextLines(ctx, 'Exploit lanterns, conductive pools, powder barrels, prism crystals, icy gaps, and flaming foundry grates!', colW - 56)
    .slice(0, 3)
    .forEach((ln, li) => ctx.fillText(ln, c3x + colW / 2, colY + 320 + li * 16));

  // Bold IGNITE! CTA button
  const btnLabel = startMode ? 'IGNITE!  [SPACE / CLICK]' : 'GOT IT!  [ESC / CLICK]';
  drawThemedButton(ctx, L.startBtn.x, L.startBtn.y, L.startBtn.w, L.startBtn.h, btnLabel, {
    variant: 'primary',
    hovered: pointInRect(mouseX, mouseY, L.startBtn),
    glowColor: '#ffe042',
    font: `800 18px ${FONT_UI}`,
    radius: 10,
  });

  ctx.restore();
}

// =========================================================================
// BUILD & STATS INSPECTOR MODAL (GameState.BUILD_INSPECT · Patch v1.0.1)
// Top-Left: Active Sigil · Top-Right: Avg & Potential DPS · Bottom: Past Items
// =========================================================================
function formatLayerSubtitle(res, fallbackRole = '', sep = ' · ') {
  if (!res || res.empty) return fallbackRole || 'Empty layer';
  const name = res.effectName ? String(res.effectName).trim() : '';
  const desc = String(res.desc || res.effectDesc || '').trim();
  if (name && desc) return `${name}${sep}${desc}`;
  return name || desc || fallbackRole || 'Active layer';
}

function buildArsenalGridItems(player) {
  const items = [];
  if (!player) return items;
  for (const md of DIRECTION_MODIFIERS) {
    const count = (player.modifiers && player.modifiers[md.id]) || 0;
    if (count > 0) {
      items.push({
        id: md.id,
        name: md.name,
        category: 'DIRECTION',
        count,
        color: md.color,
        desc: md.desc,
        rarity: 'uncommon',
        isCursed: false,
      });
    }
  }
  for (const md of SHAPE_MODIFIERS) {
    const count = (player.modifiers && player.modifiers[md.id]) || 0;
    if (count > 0) {
      items.push({
        id: md.id,
        name: md.name,
        category: 'SHAPE',
        count,
        color: md.color,
        desc: md.desc,
        rarity: 'rare',
        isCursed: false,
      });
    }
  }
  const inv = getInventoryEntries(player);
  for (const en of inv) {
    items.push({
      id: en.id,
      name: en.def.name,
      category: en.isCursed ? 'CURSED' : 'PASSIVE',
      count: en.count,
      color: en.def.color,
      desc: en.isCursed ? `+ ${en.def.powerText}  |  ! ${en.def.curseText}` : (en.def.desc || en.def.shortDesc),
      rarity: en.isCursed ? 'cursed' : en.def.rarity,
      isCursed: en.isCursed,
    });
  }
  return items;
}

export function handleBuildInspectPointerDown(hx, hy, player, runState, viewMode = 'arsenal', scrollY = 0) {
  const L = BUILD_INSPECT_LAYOUT;
  if (pointInRect(hx, hy, L.closeIconBtn) || pointInRect(hx, hy, L.closeBtn) || !pointInRect(hx, hy, L.panel)) {
    FireworkSynth.playUiClick();
    return { action: 'close' };
  }
  if (pointInRect(hx, hy, L.toggleArsenalBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'view', viewMode: 'arsenal' };
  }
  if (pointInRect(hx, hy, L.toggleHistoryBtn)) {
    FireworkSynth.playUiClick();
    return { action: 'view', viewMode: 'history' };
  }
  // Select item tile/row inside listArea
  const la = L.listArea;
  if (pointInRect(hx, hy, la)) {
    if (viewMode === 'arsenal') {
      const items = buildArsenalGridItems(player);
      const tile = 54;
      const gap = 10;
      const cols = Math.floor((la.w - 28 + gap) / (tile + gap));
      const startX = la.x + 14;
      const startY = la.y + 12 - Math.max(0, scrollY);
      for (let i = 0; i < items.length; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const r = { x: startX + col * (tile + gap), y: startY + row * (tile + gap), w: tile, h: tile };
        if (pointInRect(hx, hy, r)) {
          return { action: 'select', item: items[i] };
        }
      }
    } else {
      const hist = (runState && Array.isArray(runState.itemHistory)) ? runState.itemHistory : ((player && player.itemHistory) || []);
      const rowH = 30;
      const startY = la.y + 10 - Math.max(0, scrollY);
      for (let i = 0; i < hist.length; i++) {
        const r = { x: la.x + 12, y: startY + i * rowH, w: la.w - 24, h: rowH - 4 };
        if (pointInRect(hx, hy, r)) {
          const h = hist[i];
          return { action: 'select', item: { name: `R${h.room} · ${h.name}`, category: h.category, color: h.color, desc: h.detail || h.category, count: 1 } };
        }
      }
    }
  }
  return { action: 'none' };
}

export function drawBuildInspectorModalHD(ctx, player, runState, opts = {}) {
  const {
    mouseX = -999,
    mouseY = -999,
    time = 0,
    viewMode = 'arsenal',
    scrollY = 0,
    selectedItem = null,
    roomIndex = 1,
  } = opts;

  const L = BUILD_INSPECT_LAYOUT;
  const p = L.panel;
  const avg = getCombatDpsStats(player);
  const calc = computeBuildStatsAndDps(player);
  const hist = (runState && Array.isArray(runState.itemHistory)) ? runState.itemHistory : ((player && player.itemHistory) || []);
  const arsenalItems = buildArsenalGridItems(player);
  const totalCount = countTotalCollectedUpgrades(player, runState);

  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.82)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  drawGlow(ctx, p.x + p.w / 2, p.y + 42, 260, COLORS.gold, 0.14, 'lighter');
  drawThemedPanel(ctx, p.x, p.y, p.w, p.h, {
    variant: 'obsidian',
    radius: 16,
    alpha: 0.98,
    borderColor: '#d9b25f',
    innerBorderColor: 'rgba(243, 207, 116, 0.28)',
    borderWidth: 2.4,
    crest: true,
    crestRadius: 18,
    crestColor: '#f3cf74',
    shadow: true,
  });

  drawThemedButton(ctx, L.closeIconBtn.x, L.closeIconBtn.y, L.closeIconBtn.w, L.closeIconBtn.h, '✕', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, L.closeIconBtn),
    font: `700 14px ${FONT_UI}`,
    radius: 6,
  });

  // Header
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 28px ${FONT_TITLE}`;
  ctx.fillStyle = '#fff0b8';
  ctx.fillText('BUILD & STATS INSPECTOR', p.x + 30, p.y + 38);
  ctx.textAlign = 'right';
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.fillStyle = '#9ea8cf';
  ctx.fillText(`ROOM ${roomIndex}  ·  ${totalCount} UPGRADES  ·  PAUSED`, L.closeIconBtn.x - 16, p.y + 38);
  drawThemedDivider(ctx, p.x + 30, p.y + 62, p.w - 60);

  // ---- Zone 1 (Top-Left): Active Firework Sigil ----
  const z1 = { x: p.x + 30, y: p.y + 76, w: 468, h: 204 };
  drawThemedPanel(ctx, z1.x, z1.y, z1.w, z1.h, {
    variant: 'card', radius: 12, alpha: 0.95, borderColor: 'rgba(201, 162, 75, 0.45)', borderWidth: 1.4, noRivets: true,
  });
  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('ACTIVE FIREWORK SIGIL', z1.x + 16, z1.y + 18);

  if (player) {
    const def = player.magicDef;
    drawGlow(ctx, z1.x + 42, z1.y + 56, 26, def.color, 0.30, 'lighter');
    drawWeaponIconHD(ctx, def.id, z1.x + 42, z1.y + 56, def.color, time, 0.48);
    ctx.font = `700 16px ${FONT_UI}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(def.name, z1.x + 76, z1.y + 47);
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillStyle = def.color;
    ctx.fillText(def.style.toUpperCase(), z1.x + 76, z1.y + 65);

    const activeDef = player.activeId ? ALL_ITEMS_BY_ID.get(player.activeId) : null;
    ctx.textAlign = 'right';
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = activeDef ? activeDef.color : '#667099';
    ctx.fillText(
      activeDef ? `ACTIVE: ${activeDef.name.toUpperCase()} (${activeDef.cooldown}s)` : 'ACTIVE: NONE',
      z1.x + z1.w - 16,
      z1.y + 56
    );

    const layerDefs = [
      { key: 'core', label: 'CORE', max: 3, role: 'Main blast payload' },
      { key: 'ring', label: 'RING', max: 2, role: 'Area & status effect' },
      { key: 'sparks', label: 'SPARKS', max: 1, role: 'Combo trigger' },
    ];
    layerDefs.forEach((ld, i) => {
      const ly = z1.y + 92 + i * 34;
      const res = resolveLayerColor(ld.key, player.sigil[ld.key], time);
      ctx.textAlign = 'left';
      ctx.fillStyle = res.empty ? '#485380' : res.hex;
      if (ld.key === 'core') {
        ctx.beginPath(); ctx.arc(z1.x + 28, ly + 4, 8, 0, Math.PI * 2); ctx.fill();
      } else if (ld.key === 'ring') {
        ctx.strokeStyle = res.empty ? '#485380' : res.hex; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(z1.x + 28, ly + 4, 7.5, 0, Math.PI * 2); ctx.stroke();
      } else {
        drawFourPointStar(ctx, z1.x + 28, ly + 4, 8, 3, res.empty ? '#485380' : res.hex, !res.empty);
      }
      ctx.font = `800 11px ${FONT_MONO}`;
      ctx.fillStyle = res.empty ? '#6f7aa8' : res.hex;
      ctx.fillText(`${ld.label} (${res.count}/${ld.max}): ${res.empty ? 'EMPTY' : res.name.toUpperCase()}`, z1.x + 46, ly - 1);
      ctx.font = `500 10.5px ${FONT_UI}`;
      ctx.fillStyle = '#aeb8e0';
      ctx.fillText(res.empty ? ld.role : formatLayerSubtitle(res, ld.role, ' · '), z1.x + 46, ly + 13, z1.w - 64);
    });
  }

  // ---- Zone 2 (Top-Right): Live Stats & DPS Calculator ----
  const z2 = { x: z1.x + z1.w + 18, y: z1.y, w: p.w - 60 - z1.w - 18, h: 204 };
  drawThemedPanel(ctx, z2.x, z2.y, z2.w, z2.h, {
    variant: 'card', radius: 12, alpha: 0.95, borderColor: 'rgba(92, 225, 255, 0.45)', borderWidth: 1.4, noRivets: true,
  });
  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT_MONO}`;
  ctx.fillStyle = '#5ce1ff';
  ctx.fillText('LIVE STATS & DPS CALCULATOR', z2.x + 16, z2.y + 18);

  // Dual Highlighted DPS Readout Boxes
  const boxW = (z2.w - 44) / 2;
  const boxH = 68;
  const boxY = z2.y + 32;

  // Box A: AVG COMBAT DPS
  roundRectPath(ctx, z2.x + 16, boxY, boxW, boxH, 9);
  ctx.fillStyle = 'rgba(20, 32, 46, 0.95)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#4dff9b';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `800 10px ${FONT_MONO}`;
  ctx.fillStyle = '#8cffbd';
  ctx.fillText('AVG COMBAT DPS (15s)', z2.x + 28, boxY + 16);
  ctx.font = `800 26px ${FONT_MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.round(avg.recentAvgDps)}`, z2.x + 28, boxY + 42);
  ctx.textAlign = 'right';
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = '#9cdbb8';
  ctx.fillText(`RUN: ${Math.round(avg.runAvgDps)}`, z2.x + 16 + boxW - 12, boxY + 38);
  ctx.fillText(`DMG: ${avg.totalDamage}`, z2.x + 16 + boxW - 12, boxY + 54);

  // Box B: POTENTIAL DPS
  const pbx = z2.x + 16 + boxW + 12;
  roundRectPath(ctx, pbx, boxY, boxW, boxH, 9);
  ctx.fillStyle = 'rgba(38, 28, 18, 0.95)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#ffd04d';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `800 10px ${FONT_MONO}`;
  ctx.fillStyle = '#ffe58f';
  ctx.fillText('POTENTIAL DPS', pbx + 12, boxY + 16);
  ctx.font = `800 26px ${FONT_MONO}`;
  ctx.fillStyle = '#ffe066';
  ctx.fillText(`${calc.potentialDps}`, pbx + 12, boxY + 42);
  ctx.font = `500 9px ${FONT_UI}`;
  ctx.fillStyle = '#c9b484';
  ctx.fillText('Single-target est. (AoE scales with crowds)', pbx + 12, boxY + 59, boxW - 22);

  // Compact 2-Column Live Stat Sheet
  const statRows = [
    ['Dmg / Bolt', `${calc.dmgPerBolt} (x${calc.boltsPerCast})`],
    ['Fire Rate', `${calc.fireRatePerSec.toFixed(2)} /s`],
    ['Blast Radius', `${calc.blastRadiusPct}%`],
    ['Fuse Range', `${calc.fuseRangePct}%`],
    ['Crit Chance', `${calc.critChancePct}%`],
    ['Move Speed', `${calc.moveSpeedPct}%`],
    ['Dash Charges', `${calc.dashCharges}/${calc.maxDashCharges}`],
    ['Proc Luck', `${calc.procLuckRolls}x roll${calc.procLuckRolls > 1 ? 's' : ''}`],
  ];
  const sColW = (z2.w - 48) / 2;
  statRows.forEach(([label, val], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = z2.x + 18 + col * (sColW + 16);
    const sy = z2.y + 118 + row * 21;
    ctx.textAlign = 'left';
    ctx.font = `600 11px ${FONT_UI}`;
    ctx.fillStyle = '#9ea8cf';
    ctx.fillText(label, sx, sy);
    ctx.textAlign = 'right';
    ctx.font = `800 11.5px ${FONT_MONO}`;
    ctx.fillStyle = '#eef2ff';
    ctx.fillText(val, sx + sColW, sy);
  });

  // ---- Zone 3 (Bottom): Obvious Past-Items Display (ARSENAL | HISTORY) ----
  drawThemedButton(ctx, L.toggleArsenalBtn.x, L.toggleArsenalBtn.y, L.toggleArsenalBtn.w, L.toggleArsenalBtn.h,
    `ARSENAL (${arsenalItems.length})`,
    {
      variant: viewMode === 'arsenal' ? 'primary' : 'secondary',
      hovered: pointInRect(mouseX, mouseY, L.toggleArsenalBtn),
      font: `800 11px ${FONT_MONO}`,
      radius: 7,
    }
  );
  drawThemedButton(ctx, L.toggleHistoryBtn.x, L.toggleHistoryBtn.y, L.toggleHistoryBtn.w, L.toggleHistoryBtn.h,
    `HISTORY (${hist.length})`,
    {
      variant: viewMode === 'history' ? 'primary' : 'secondary',
      hovered: pointInRect(mouseX, mouseY, L.toggleHistoryBtn),
      font: `800 11px ${FONT_MONO}`,
      radius: 7,
    }
  );
  drawThemedButton(ctx, L.closeBtn.x, L.closeBtn.y, L.closeBtn.w, L.closeBtn.h, 'CLOSE  [TAB / ESC]', {
    variant: 'secondary',
    hovered: pointInRect(mouseX, mouseY, L.closeBtn),
    hoverBorderColor: COLORS.gold,
    font: `800 11px ${FONT_MONO}`,
    radius: 7,
  });

  const la = L.listArea;
  drawThemedPanel(ctx, la.x, la.y, la.w, la.h, {
    variant: 'card', radius: 10, alpha: 0.90, borderColor: 'rgba(201, 162, 75, 0.38)', borderWidth: 1.3, noRivets: true,
  });

  let hoveredDetail = selectedItem;
  ctx.save();
  ctx.beginPath();
  ctx.rect(la.x + 2, la.y + 2, la.w - 4, la.h - 4);
  ctx.clip();

  if (viewMode === 'arsenal') {
    if (arsenalItems.length === 0) {
      ctx.textAlign = 'center';
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillStyle = '#606b99';
      ctx.fillText('NO ITEMS COLLECTED YET', la.x + la.w / 2, la.y + la.h / 2 - 8);
      ctx.font = `500 12px ${FONT_UI}`;
      ctx.fillStyle = '#4f5a85';
      ctx.fillText('Clear rooms to stack Passives, Directions, Shapes, and Relics.', la.x + la.w / 2, la.y + la.h / 2 + 16);
    } else {
      const tile = 54;
      const gap = 10;
      const cols = Math.floor((la.w - 28 + gap) / (tile + gap));
      const startX = la.x + 14;
      const startY = la.y + 12 - Math.max(0, scrollY);
      for (let i = 0; i < arsenalItems.length; i++) {
        const it = arsenalItems[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const tx = startX + col * (tile + gap);
        const ty = startY + row * (tile + gap);
        const r = { x: tx, y: ty, w: tile, h: tile };
        const isHov = pointInRect(mouseX, mouseY, r) && pointInRect(mouseX, mouseY, la);
        if (isHov) hoveredDetail = it;
        const rInfo = it.isCursed ? RARITY_COLORS.cursed : RARITY_COLORS[it.rarity] || RARITY_COLORS.common;
        roundRectPath(ctx, tx, ty, tile, tile, 8);
        ctx.fillStyle = isHov ? 'rgba(38, 46, 78, 0.98)' : (it.isCursed ? 'rgba(46, 12, 36, 0.96)' : 'rgba(12, 16, 32, 0.94)');
        ctx.fill();
        ctx.lineWidth = isHov ? 2.2 : 1.5;
        ctx.strokeStyle = isHov ? '#ffe885' : rInfo.border;
        ctx.stroke();

        ctx.drawImage(getItemIconHD(it.id, it.color), tx + 6, ty + 6, tile - 12, tile - 12);

        if (it.count > 1) {
          ctx.fillStyle = 'rgba(8, 10, 20, 0.96)';
          ctx.beginPath();
          ctx.roundRect(tx + tile - 22, ty + tile - 15, 22, 15, 3);
          ctx.fill();
          ctx.textAlign = 'right';
          ctx.font = `800 10px ${FONT_MONO}`;
          ctx.fillStyle = '#ffe58f';
          ctx.fillText(`x${it.count}`, tx + tile - 3, ty + tile - 7);
        }
      }
    }
  } else {
    // Chronological Room-by-Room Past-Items History (R1 · R2 · R3...)
    if (hist.length === 0) {
      ctx.textAlign = 'center';
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillStyle = '#606b99';
      ctx.fillText('NO PICKUP HISTORY YET', la.x + la.w / 2, la.y + la.h / 2 - 8);
      ctx.font = `500 12px ${FONT_UI}`;
      ctx.fillStyle = '#4f5a85';
      ctx.fillText('Every upgrade, pigment, shop purchase, and blessing is logged here.', la.x + la.w / 2, la.y + la.h / 2 + 16);
    } else {
      const rowH = 30;
      const startY = la.y + 10 - Math.max(0, scrollY);
      for (let i = 0; i < hist.length; i++) {
        const h = hist[i];
        const ry = startY + i * rowH;
        const r = { x: la.x + 12, y: ry, w: la.w - 24, h: rowH - 4 };
        const isHov = pointInRect(mouseX, mouseY, r) && pointInRect(mouseX, mouseY, la);
        if (isHov) {
          hoveredDetail = {
            name: `R${h.room} · ${h.name}`,
            category: h.category,
            color: h.color,
            desc: h.detail || h.category,
            count: 1,
          };
        }
        roundRectPath(ctx, r.x, r.y, r.w, r.h, 6);
        ctx.fillStyle = isHov ? 'rgba(34, 42, 72, 0.96)' : (i % 2 === 0 ? 'rgba(14, 18, 36, 0.86)' : 'rgba(20, 24, 46, 0.72)');
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.font = `800 11px ${FONT_MONO}`;
        ctx.fillStyle = '#ffe58f';
        ctx.fillText(`R${h.room}`, r.x + 10, r.y + r.h / 2 + 0.5);
        ctx.fillStyle = h.color || '#ffffff';
        ctx.font = `700 12px ${FONT_UI}`;
        ctx.fillText(h.name, r.x + 56, r.y + r.h / 2 + 0.5);
        ctx.font = `700 10px ${FONT_MONO}`;
        ctx.fillStyle = '#8b96c4';
        ctx.fillText(`[${h.category}]`, r.x + 300, r.y + r.h / 2 + 0.5);
        ctx.font = `500 11.5px ${FONT_UI}`;
        ctx.fillStyle = '#c8d2ff';
        ctx.fillText(h.detail || '', r.x + 412, r.y + r.h / 2 + 0.5, r.w - 424);
      }
    }
  }
  ctx.restore();

  // Bottom Item Detail Bar
  const db = L.detailBar;
  drawThemedPanel(ctx, db.x, db.y, db.w, db.h, {
    variant: 'obsidian', radius: 8, alpha: 0.96,
    borderColor: hoveredDetail ? (hoveredDetail.color || COLORS.gold) : 'rgba(201, 162, 75, 0.35)',
    borderWidth: 1.4, noRivets: true,
  });
  ctx.textAlign = 'left';
  if (hoveredDetail) {
    ctx.font = `800 13px ${FONT_UI}`;
    ctx.fillStyle = hoveredDetail.color || '#ffe58f';
    ctx.fillText(
      `${hoveredDetail.name}${hoveredDetail.count > 1 ? ` (x${hoveredDetail.count})` : ''} · ${hoveredDetail.category}`,
      db.x + 16,
      db.y + 15
    );
    ctx.font = `500 11.5px ${FONT_UI}`;
    ctx.fillStyle = '#dbe2ff';
    ctx.fillText(hoveredDetail.desc || '', db.x + 16, db.y + 32, db.w - 32);
  } else {
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = '#7c87b5';
    ctx.fillText(
      'HOVER OR CLICK ANY ITEM ABOVE TO INSPECT DETAILS  ·  SCROLL WITH WHEEL OR ARROWS',
      db.x + 16,
      db.y + db.h / 2 + 0.5
    );
  }

  ctx.restore();
}
