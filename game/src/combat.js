import {
  MAX_PARTICLES,
  MAX_PROJECTILES,
  MAX_ZONES,
  MAX_SCORCH,
  MAX_FLOOR_FLASHES,
  MAX_SPLATTERS,
  MAX_FLOATING_TEXTS,
  MAX_LIGHTNING_ARCS,
  MAX_LASER_RAYS,
  MAX_TURRETS,
  MAX_KEGS,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  RENDER_SCALE,
} from './constants.js';
import { MAX_CHAIN_DEPTH, resolveLayerColor, getPrismaticHex } from './colors.js';
import { isPointBlocked, getHitPillar } from './arena.js';
import {
  isPointInWater,
  isPointInOil,
  getThermalGrateState,
  pointInRectArea,
} from './biomes.js';
import { drawGlow } from './art.js';
import { getProjectileLifetimeMult, damagePlayer } from './player.js';
import { rollProcChance } from './items.js';
import { FireworkSynth } from './sfx.js';

const MAX_DELAYED_EVENTS = 64;
const MAX_DECOYS = 2;
const MAX_SATURN_RINGS = 16;
const MAX_SINGULARITIES = 10;
const MAX_STARFALLS = 16;
const MAX_CHAOS_STRIKES = 6;

function createEmptyParticle() {
  return {
    active: false,
    kind: 'streak', // 'streak' | 'ring' | 'flash'
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0,
    size: 1.5,
    color: '#ffffff',
    gravity: 0,
    drag: 0.92,
    maxRadius: 0,
    twinkle: 0,
  };
}

function createEmptyProjectile() {
  return {
    active: false,
    kind: 'skyrocket', // 'skyrocket' | 'romancandle' | 'mortar' | 'crossette' | 'shard'
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    startX: 0,
    startY: 0,
    targetX: 0,
    targetY: 0,
    elapsed: 0,
    flightTime: 0,
    arcHeight: 0,
    startZ: 0,
    z: 0,
    radius: 5,
    blastRadius: 34,
    damage: 24,
    knockback: 110,
    color: '#ff3b52',
    coreColor: '#ffffff',
    life: 0,
    baseLife: 0,
    trailTimer: 0,
    ignoresWalls: false,
    // Milestone 2 & 3 chromatic & modifier payload
    bouncesLeft: 0,
    bounceCount: 0,
    piercesLeft: 0,
    pierceCount: 0,
    additiveBonus: 0,
    procCoeff: 1.0,
    spiralRate: 0,
    seekerRate: 0,
    chainDepth: 0,
    hitIds: null,
    coreSnap: null,
    ringSnap: null,
    sparkSnap: null,
    modsSnap: null,
    playerRef: null,
    isPrismatic: false,
    isOverclocked: false,
    isEcho: false,
    isConvergence: false,
    isSparkHit: false,
    prismBounces: 0,
    prismSplitCount: 0,
    // Patch 4D-3 Direction fields
    boomerangStacks: 0,
    boomerangReturning: false,
    splitPending: false,
    splitStacks: 0,
    hasSplit: false,
    isSplitChild: false,
    isSubShot: false,
    subKind: null,
  };
}

function createEmptyZone() {
  return {
    active: false,
    kind: 'vortex', // 'vortex' | 'ember' | 'corrode' | 'willow' | 'crackle'
    x: 0,
    y: 0,
    radius: 36,
    color: '#B84DFF',
    coreColor: '#ffffff',
    life: 0,
    maxLife: 1.2,
    tickTimer: 0,
    damage: 10,
    depth: 0,
    spin: 0,
    detonated: false,
  };
}

function createEmptyFloatingText() {
  return {
    active: false,
    x: 0,
    y: 0,
    vy: -26,
    text: '',
    color: '#ffffff',
    isCrit: false,
    life: 0,
    maxLife: 0.55,
  };
}

function createEmptyLightningArc() {
  return {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    color: '#FFE042',
    life: 0,
    maxLife: 0.16,
    seed: 0,
  };
}

function createEmptyLaserRay() {
  return {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    color: '#00F5D4',
    life: 0,
    maxLife: 0.2,
    width: 3.5,
  };
}

function createEmptyScorch() {
  return {
    active: false,
    x: 0,
    y: 0,
    radius: 12,
    color: '#ffc857',
    life: 0,
    maxLife: 3.5,
    embers: Array.from({ length: 6 }, () => ({ dx: 0, dy: 0, r: 1.5, phase: 0 })),
  };
}

function createEmptyFlash() {
  return { active: false, x: 0, y: 0, radius: 40, color: '#ffffff', life: 0, maxLife: 0.3 };
}

function createEmptySplatter() {
  return { active: false, x: 0, y: 0, r: 2, color: '#ff3b52', life: 0, maxLife: 3.2 };
}

function createEmptyTurret() {
  return {
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 6,
    angle: 0,
    fireTimer: 0,
    playerRef: null,
    color: '#FFE042',
    ringColor: '#FF8C24',
    sparkColor: '#39C5FF',
  };
}

function createEmptyKeg() {
  return {
    active: false,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    targetX: 0,
    targetY: 0,
    elapsed: 0,
    flightTime: 0.28,
    z: 0,
    life: 16,
    radius: 13,
    playerRef: null,
    detonated: false,
  };
}

export function createCombatSystem() {
  const particles = Array.from({ length: MAX_PARTICLES }, createEmptyParticle);
  let particleCursor = 0;

  const projectiles = Array.from({ length: MAX_PROJECTILES }, createEmptyProjectile);
  let projectileCursor = 0;

  const zones = Array.from({ length: MAX_ZONES }, createEmptyZone);
  let zoneCursor = 0;

  const floatingTexts = Array.from({ length: MAX_FLOATING_TEXTS }, createEmptyFloatingText);
  let textCursor = 0;

  const lightningArcs = Array.from({ length: MAX_LIGHTNING_ARCS }, createEmptyLightningArc);
  let arcCursor = 0;

  const laserRays = Array.from({ length: MAX_LASER_RAYS }, createEmptyLaserRay);
  let rayCursor = 0;

  const scorches = Array.from({ length: MAX_SCORCH }, createEmptyScorch);
  let scorchCursor = 0;

  const floorFlashes = Array.from({ length: MAX_FLOOR_FLASHES }, createEmptyFlash);
  let flashCursor = 0;

  const splatters = Array.from({ length: MAX_SPLATTERS }, createEmptySplatter);
  let splatterCursor = 0;

  const turrets = Array.from({ length: MAX_TURRETS }, createEmptyTurret);
  let turretCursor = 0;

  const kegs = Array.from({ length: MAX_KEGS }, createEmptyKeg);
  let kegCursor = 0;

  // Patch 4D-3 strictly capped pools
  const decoys = Array.from({ length: MAX_DECOYS }, () => ({
    active: false, x: 0, y: 0, life: 0, maxLife: 4.0, playerRef: null, color: '#FF70E0', phase: 0,
  }));
  let decoyCursor = 0;

  const saturnRings = Array.from({ length: MAX_SATURN_RINGS }, () => ({
    active: false, x: 0, y: 0, radius: 8, maxRadius: 86, prevRadius: 0, damage: 12,
    color: '#FFD470', life: 0, maxLife: 0.42, hitIds: null, playerRef: null, depth: 1,
  }));
  let saturnCursor = 0;

  const singularities = Array.from({ length: MAX_SINGULARITIES }, () => ({
    active: false, x: 0, y: 0, radius: 78, life: 0, maxLife: 0.55, damage: 24,
    color: '#A56EFF', playerRef: null, depth: 1, spin: 0,
  }));
  let singCursor = 0;

  const starfalls = Array.from({ length: MAX_STARFALLS }, () => ({
    active: false, x: 0, y: 0, delay: 0, life: 0, maxLife: 0.42, struck: false,
    damage: 44, radius: 42, coreColor: '#FFD466', ringColor: '#FF4060', playerRef: null,
  }));
  let starfallCursor = 0;

  const chaosStrikes = Array.from({ length: MAX_CHAOS_STRIKES }, () => ({
    active: false, x: 0, y: 0, timer: 0.8, maxTimer: 0.8, radius: 38, playerRef: null,
  }));
  let chaosCursor = 0;

  const delayedEvents = [];
  let activeArenaRef = null;

  let shakeTimer = 0;
  let shakeDuration = 0.001;
  let shakeIntensity = 0;
  let hitstopTimer = 0;

  function queueDelayedEvent(delay, fn) {
    if (delayedEvents.length >= MAX_DELAYED_EVENTS) return;
    delayedEvents.push({ timer: delay, fn });
  }

  function getEffectiveMaxDepth(player) {
    const ovp = (player && player.cursed && player.cursed.overpacked_powder) || 0;
    return Math.min(5, MAX_CHAIN_DEPTH + ovp);
  }

  function getProcChanceMult(player) {
    const ovp = (player && player.cursed && player.cursed.overpacked_powder) || 0;
    return 1 + ovp * 0.6;
  }

  // Additive Damage Bucket (Patch 4D-1 + 4D-3): consolidates percentage bonuses into ONE clean sum!
  function getAdditiveDamageBonus(player, core = null, isOverclocked = false) {
    if (!player) return 0;
    const coreBonus = core && !core.empty ? Math.max(0, (core.potencyMult || 1) - 1) : 0;
    const glass = (player.cursed && player.cursed.glass_mortar) || 0;
    const magnet = (player.passives && player.passives.spark_magnet) || 0;
    const berserk = (player.cursed && player.cursed.berserkers_match) || 0;
    const colossus = (player.cursed && player.cursed.colossus_powder) || 0;
    const sparksTotal = player.sparksCollectedTotal || 0;
    const glassBonus = glass * 0.80;
    const magnetBonus = magnet > 0 ? magnet * Math.floor(sparksTotal / 15) * 0.01 : 0;
    const overclockBonus = isOverclocked ? 0.65 : 0;
    const missingHpRatio = player.maxHp > 0 ? Math.max(0, Math.min(1, 1 - player.hp / player.maxHp)) : 0;
    const berserkBonus = berserk > 0 ? missingHpRatio * 0.90 * berserk : 0;
    const colossusBonus = colossus * 0.45;
    return coreBonus + glassBonus + magnetBonus + overclockBonus + berserkBonus + colossusBonus;
  }

  function getDamageMult(player) {
    return 1 + getAdditiveDamageBonus(player, null, false);
  }

  function getBlastRadiusMult(player) {
    if (!player) return 1;
    const packed = (player.passives && player.passives.packed_shell) || 0;
    const glass = (player.cursed && player.cursed.glass_mortar) || 0;
    const colossus = (player.cursed && player.cursed.colossus_powder) || 0;
    return (1 + packed * 0.18) * (1 + glass * 0.25) * (1 + colossus * 0.45);
  }

  function acquire(pool, getCursor, setCursor, cap) {
    let cursor = getCursor();
    for (let n = 0; n < cap; n++) {
      const idx = (cursor + n) % cap;
      if (!pool[idx].active) {
        setCursor((idx + 1) % cap);
        return pool[idx];
      }
    }
    const item = pool[cursor];
    setCursor((cursor + 1) % cap);
    return item;
  }

  const acquireParticle = () => acquire(particles, () => particleCursor, (v) => (particleCursor = v), MAX_PARTICLES);
  const acquireProjectile = () => {
    const p = acquire(projectiles, () => projectileCursor, (v) => (projectileCursor = v), MAX_PROJECTILES);
    p.startX = 0;
    p.startY = 0;
    p.targetX = 0;
    p.targetY = 0;
    p.elapsed = 0;
    p.flightTime = 0;
    p.arcHeight = 0;
    p.startZ = 0;
    p.z = 0;
    p.baseLife = 0;
    p.trailTimer = 0;
    p.ignoresWalls = false;
    p.bouncesLeft = 0;
    p.bounceCount = 0;
    p.piercesLeft = 0;
    p.pierceCount = 0;
    p.additiveBonus = 0;
    p.procCoeff = 1.0;
    p.spiralRate = 0;
    p.seekerRate = 0;
    p.chainDepth = 0;
    p.hitIds = null;
    p.coreSnap = null;
    p.ringSnap = null;
    p.sparkSnap = null;
    p.modsSnap = null;
    p.playerRef = null;
    p.isPrismatic = false;
    p.isOverclocked = false;
    p.isEcho = false;
    p.isConvergence = false;
    p.isSparkHit = false;
    p.prismBounces = 0;
    p.prismSplitCount = 0;
    p.boomerangStacks = 0;
    p.boomerangReturning = false;
    p.splitPending = false;
    p.splitStacks = 0;
    p.hasSplit = false;
    p.isSplitChild = false;
    p.isSubShot = false;
    p.subKind = null;
    return p;
  };
  const acquireZone = () => acquire(zones, () => zoneCursor, (v) => (zoneCursor = v), MAX_ZONES);
  const acquireText = () => acquire(floatingTexts, () => textCursor, (v) => (textCursor = v), MAX_FLOATING_TEXTS);
  const acquireArc = () => acquire(lightningArcs, () => arcCursor, (v) => (arcCursor = v), MAX_LIGHTNING_ARCS);
  const acquireRay = () => acquire(laserRays, () => rayCursor, (v) => (rayCursor = v), MAX_LASER_RAYS);
  const acquireScorch = () => acquire(scorches, () => scorchCursor, (v) => (scorchCursor = v), MAX_SCORCH);
  const acquireFlash = () => acquire(floorFlashes, () => flashCursor, (v) => (flashCursor = v), MAX_FLOOR_FLASHES);
  const acquireSplatter = () => acquire(splatters, () => splatterCursor, (v) => (splatterCursor = v), MAX_SPLATTERS);
  const acquireTurret = () => acquire(turrets, () => turretCursor, (v) => (turretCursor = v), MAX_TURRETS);
  const acquireKeg = () => acquire(kegs, () => kegCursor, (v) => (kegCursor = v), MAX_KEGS);
  const acquireDecoy = () => acquire(decoys, () => decoyCursor, (v) => (decoyCursor = v), MAX_DECOYS);
  const acquireSaturn = () => acquire(saturnRings, () => saturnCursor, (v) => (saturnCursor = v), MAX_SATURN_RINGS);
  const acquireSingularity = () => acquire(singularities, () => singCursor, (v) => (singCursor = v), MAX_SINGULARITIES);
  const acquireStarfall = () => acquire(starfalls, () => starfallCursor, (v) => (starfallCursor = v), MAX_STARFALLS);
  const acquireChaosStrike = () => acquire(chaosStrikes, () => chaosCursor, (v) => (chaosCursor = v), MAX_CHAOS_STRIKES);

  function addShake(intensity, duration = 0.14) {
    if (intensity >= shakeIntensity || shakeTimer <= 0) {
      shakeIntensity = intensity;
      shakeDuration = Math.max(0.01, duration);
      shakeTimer = shakeDuration;
    }
  }

  function triggerHitstop(duration = 0.025) {
    hitstopTimer = Math.max(hitstopTimer, duration);
  }

  function consumeHitstop(dt) {
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return true;
    }
    return false;
  }

  function getShakeOffset() {
    if (shakeTimer <= 0) return { x: 0, y: 0 };
    const ratio = shakeTimer / shakeDuration;
    const mag = shakeIntensity * ratio;
    return {
      x: (Math.random() * 2 - 1) * mag,
      y: (Math.random() * 2 - 1) * mag,
    };
  }

  function spawnStreak(x, y, vx, vy, color, life = 0.36, size = 2.0, gravity = 68, drag = 0.92) {
    const p = acquireParticle();
    p.active = true;
    p.kind = 'streak';
    p.x = x;
    p.y = y;
    p.px = x;
    p.py = y;
    p.vx = vx;
    p.vy = vy;
    p.color = color;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.gravity = gravity;
    p.drag = drag;
    p.maxRadius = 0;
    p.twinkle = Math.random() * 25;
  }

  function spawnRing(x, y, maxRadius, color, life = 0.24) {
    const p = acquireParticle();
    p.active = true;
    p.kind = 'ring';
    p.x = x;
    p.y = y;
    p.px = x;
    p.py = y;
    p.vx = 0;
    p.vy = 0;
    p.color = color;
    p.life = life;
    p.maxLife = life;
    p.size = 1;
    p.gravity = 0;
    p.drag = 1;
    p.maxRadius = maxRadius;
  }

  function spawnFlashCore(x, y, radius, life = 0.055) {
    const p = acquireParticle();
    p.active = true;
    p.kind = 'flash';
    p.x = x;
    p.y = y;
    p.px = x;
    p.py = y;
    p.vx = 0;
    p.vy = 0;
    p.color = '#ffffff';
    p.life = life;
    p.maxLife = life;
    p.maxRadius = radius;
  }

  function spawnFloatingText(x, y, text, color = '#ffffff', isCrit = false, isPlayerHurt = false) {
    const t = acquireText();
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = isPlayerHurt ? -48 : isCrit ? -42 : -28;
    t.text = text;
    t.color = color;
    t.isCrit = isCrit;
    t.isPlayerHurt = Boolean(isPlayerHurt);
    t.life = isPlayerHurt ? 0.85 : isCrit ? 0.68 : 0.48;
    t.maxLife = t.life;
  }

  function spawnLightningArc(x1, y1, x2, y2, color = '#FFE042') {
    const a = acquireArc();
    a.active = true;
    a.x1 = x1;
    a.y1 = y1;
    a.x2 = x2;
    a.y2 = y2;
    a.color = color;
    a.life = 0.17;
    a.maxLife = 0.17;
    a.seed = Math.random() * 100;
  }

  function spawnLaserRay(x1, y1, x2, y2, color = '#00F5D4', width = 3.8) {
    const r = acquireRay();
    r.active = true;
    r.x1 = x1;
    r.y1 = y1;
    r.x2 = x2;
    r.y2 = y2;
    r.color = color;
    r.life = 0.22;
    r.maxLife = 0.22;
    r.width = width;
  }

  function spawnZone(kind, x, y, radius, color, coreColor, life, damage = 10, depth = 0) {
    const z = acquireZone();
    z.active = true;
    z.kind = kind;
    z.x = Math.max(FLOOR_MIN_X + 8, Math.min(FLOOR_MAX_X - 8, x));
    z.y = Math.max(FLOOR_MIN_Y + 8, Math.min(FLOOR_MAX_Y - 8, y));
    z.radius = radius;
    z.color = color;
    z.coreColor = coreColor;
    z.life = life;
    z.maxLife = life;
    z.tickTimer = kind === 'ember' ? life : 0.12;
    z.damage = damage;
    z.depth = depth;
    z.spin = Math.random() * Math.PI * 2;
    z.detonated = false;
    return z;
  }

  function spawnFloorFlash(x, y, radius, color, life = 0.32) {
    const f = acquireFlash();
    f.active = true;
    f.x = x;
    f.y = y;
    f.radius = radius;
    f.color = color;
    f.life = life;
    f.maxLife = life;
  }

  function spawnScorch(x, y, radius, color = '#ff9e3d', life = 3.5) {
    const s = acquireScorch();
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = radius;
    s.color = color;
    s.life = life;
    s.maxLife = life;
    for (let i = 0; i < s.embers.length; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = radius * (0.25 + Math.random() * 0.65);
      s.embers[i].dx = Math.cos(a) * dist;
      s.embers[i].dy = Math.sin(a) * dist * 0.72;
      s.embers[i].r = 1.4 + Math.random() * 1.6;
      s.embers[i].phase = Math.random() * Math.PI * 2;
    }
  }

  function spawnSplatter(x, y, color, count = 6) {
    for (let i = 0; i < count; i++) {
      const sp = acquireSplatter();
      const angle = Math.random() * Math.PI * 2;
      const dist = 3 + Math.random() * 14;
      sp.active = true;
      sp.x = Math.max(FLOOR_MIN_X + 3, Math.min(FLOOR_MAX_X - 3, x + Math.cos(angle) * dist));
      sp.y = Math.max(FLOOR_MIN_Y + 3, Math.min(FLOOR_MAX_Y - 3, y + Math.sin(angle) * dist * 0.72));
      sp.r = 1.6 + Math.random() * 2.4;
      sp.color = color;
      sp.life = 2.6 + Math.random() * 1.4;
      sp.maxLife = sp.life;
    }
  }

  function spawnBurst(x, y, colorHex, coreHex = '#ffffff', count = 18, speed = 155, life = 0.46, ringRadius = 0, flashAlphaScale = 1.0) {
    spawnFlashCore(x, y, Math.max(10, ringRadius * 0.65 || 14) * flashAlphaScale, 0.055 * (flashAlphaScale < 0.8 ? 0.75 : 1.0));
    if (ringRadius > 0) {
      spawnRing(x, y, ringRadius, colorHex, 0.25);
      if (flashAlphaScale >= 0.85) {
        spawnRing(x, y, ringRadius * 0.56, '#ffffff', 0.14);
      }
    }
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const spd = speed * (0.38 + Math.random() * 0.78);
      const isWhite = flashAlphaScale >= 0.85 && i % 6 === 0;
      const isCore = i % 3 === 0;
      const isGold = i % 5 === 0;
      const col = isWhite ? '#ffffff' : isGold ? '#ffe285' : isCore ? coreHex : colorHex;
      spawnStreak(
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        col,
        life * (0.58 + Math.random() * 0.62),
        isWhite ? 2.4 : 1.8,
        74,
        0.915
      );
    }
  }

  function spawnAmbientFirework(x, y, colorHex, coreHex = '#ffe042') {
    spawnFlashCore(x, y, 22, 0.065);
    spawnRing(x, y, 36 + Math.random() * 20, colorHex, 0.36);
    spawnFloorFlash(x, y, 78, colorHex, 0.42);
    const count = 24 + Math.floor(Math.random() * 12);
    const baseSpeed = 105 + Math.random() * 68;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
      const spd = baseSpeed * (0.52 + Math.random() * 0.56);
      const col = i % 5 === 0 ? '#ffffff' : i % 3 === 0 ? coreHex : colorHex;
      spawnStreak(
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        col,
        0.65 + Math.random() * 0.55,
        i % 4 === 0 ? 2.4 : 1.7,
        58,
        0.935
      );
    }
  }

  // Trigger a Yellow Chain Spark jumping to 1-2 nearby enemies
  function triggerChainLightning(x, y, colorHex, damage, maxJumps, enemies, depth) {
    if (!enemies || depth > MAX_CHAIN_DEPTH) return;
    const hit = new Set();
    let srcX = x;
    let srcY = y;
    for (let j = 0; j < maxJumps; j++) {
      const target = enemies.findNearest(srcX, srcY, 96, hit);
      if (!target) break;
      hit.add(target.id);
      spawnLightningArc(srcX, srcY, target.x, target.y, colorHex);
      enemies.damageEnemy(target, damage, srcX, srcY, 55, api, {
        colorHex,
        depth: depth + 1,
      });
      srcX = target.x;
      srcY = target.y;
    }
  }

  // Apply primary/secondary/tertiary chromatic color effect for a given layer
  // Clear 3-layer roles (Patch 4D-1): CORE 100% (1.0 proc) | RING 35% (0.5 proc) | SPARKS 25% (0.4 proc)
  function applyLayerEffect(layer, x, y, radius, baseDmg, enemies, depth, isRingLayer = false, playerRef = null, isSparkHit = false, additiveBonus = 0) {
    if (!layer || layer.empty) return;
    const maxD = getEffectiveMaxDepth(playerRef);
    const id = layer.id;
    const layerRoleMult = isSparkHit ? 0.25 : isRingLayer ? 0.35 : 1.0;
    const layerProcCoeff = isSparkHit ? 0.4 : isRingLayer ? 0.5 : 1.0;
    const chrysStacks = (isRingLayer && playerRef && playerRef.modifiers && playerRef.modifiers.chrysanthemum) || 0;
    const statusPotencyMult = 1 + chrysStacks * 0.35; // Chrysanthemum boosts RING status potency/duration +35%/stack!
    const dmg = Math.max(3, Math.round(baseDmg * layerRoleMult));

    // Prismatic Chaos Spectrum picks 2 random primary/secondary effects!
    if (id === 'prismatic') {
      const pool = ['red', 'yellow', 'blue', 'orange', 'green', 'violet'];
      const pick1 = pool[Math.floor(Math.random() * pool.length)];
      let pick2 = pool[Math.floor(Math.random() * pool.length)];
      if (pick2 === pick1) pick2 = pool[(pool.indexOf(pick1) + 2) % pool.length];
      applyLayerEffect({ id: pick1, hex: getPrismaticHex(Math.random() * 10), coreHex: '#ffffff', potencyMult: 1.0 }, x, y, radius, baseDmg, enemies, depth, isRingLayer, playerRef, isSparkHit, additiveBonus);
      applyLayerEffect({ id: pick2, hex: getPrismaticHex(Math.random() * 10), coreHex: '#ffffff', potencyMult: 1.0 }, x, y, radius, baseDmg, enemies, depth, isRingLayer, playerRef, isSparkHit, additiveBonus);
      // Extra rainbow streak ring
      for (let i = 0; i < 14; i++) {
        const a = (Math.PI * 2 * i) / 14;
        spawnStreak(x, y, Math.cos(a) * 165, Math.sin(a) * 165, getPrismaticHex(i * 0.45), 0.45, 2.2, 48, 0.92);
      }
      return;
    }

    // Pure Lv.1/2/3 Red — Burn
    if (id === 'red' || id === 'red_lv2' || id === 'red_lv3' || id === 'scarlet') {
      const baseBurn = id === 'scarlet' ? 20 : id === 'red_lv3' ? 22 : id === 'red_lv2' ? 14 : 9;
      const burnDps = Math.round(baseBurn * statusPotencyMult);
      const burnDur = 2.5 * statusPotencyMult;
      if (enemies) {
        for (let i = 0; i < enemies.list.length; i++) {
          const e = enemies.list[i];
          if (!e.alive || e.spawning) continue;
          if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius + 6) {
            enemies.applyStatus(e, 'burn', burnDur, burnDps, api, isRingLayer);
            if (isSparkHit) {
              enemies.damageEnemy(e, dmg, x, y, 25, api, {
                colorHex: layer.hex,
                depth: depth + 1,
                player: playerRef,
                isSparkHit: true,
                additiveBonus,
                procCoeff: layerProcCoeff,
              });
            }
          }
        }
      }
      if (id === 'scarlet') {
        spawnRing(x, y, radius * 1.35, '#FF1E38', 0.34);
        spawnRing(x, y, radius * 0.95, '#FFE042', 0.24);
        addShake(5.8, 0.22);
      }
      return;
    }

    // Pure Lv.1/2/3 Yellow — Chain Spark lightning arcs
    if (id === 'yellow' || id === 'yellow_lv2' || id === 'yellow_lv3') {
      const jumps = id === 'yellow_lv3' ? 3 : 2;
      triggerChainLightning(x, y, layer.hex, dmg, jumps, enemies, depth);
      return;
    }

    // Pure Lv.1/2/3 Blue — Chill (-35% speed for 2.5s+)
    if (id === 'blue' || id === 'blue_lv2' || id === 'blue_lv3') {
      const chillDur = (id === 'blue_lv3' ? 3.5 : 2.5) * statusPotencyMult;
      if (enemies) {
        for (let i = 0; i < enemies.list.length; i++) {
          const e = enemies.list[i];
          if (!e.alive || e.spawning) continue;
          if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius + 10) {
            enemies.applyStatus(e, 'chill', chillDur, 1, api, isRingLayer);
            if (isSparkHit) {
              enemies.damageEnemy(e, dmg, x, y, 25, api, {
                colorHex: layer.hex,
                depth: depth + 1,
                player: playerRef,
                isSparkHit: true,
                additiveBonus,
                procCoeff: layerProcCoeff,
              });
            }
          }
        }
      }
      return;
    }

    // Orange — Explosive Embers (re-detonates after 1.2s; boosted by Chrysanthemum on RING!)
    if (id === 'orange') {
      const emberDmg = Math.max(8, Math.round(baseDmg * (isRingLayer ? 0.35 : 0.72) * statusPotencyMult));
      spawnZone('ember', x, y, Math.max(30, radius * 0.95), '#FF8C24', '#FFD29E', 1.2, emberDmg, depth + 1);
      return;
    }

    // Green — Corrosive Smoke cloud (+25% damage taken; longer & deadlier with Chrysanthemum on RING!)
    if (id === 'green') {
      spawnZone('corrode', x, y, Math.max(38, radius * 1.1), '#4DFF6E', '#C2FFCE', 2.8 * statusPotencyMult, Math.max(3, Math.round(baseDmg * 0.14 * statusPotencyMult)), depth + 1);
      return;
    }

    // Violet — Swirling Vortex Pull ring pulling enemies inward! (stronger pull with Chrysanthemum on RING!)
    if (id === 'violet') {
      spawnZone('vortex', x, y, Math.max(46, radius * 1.32), '#B84DFF', '#E5B8FF', 1.15 * statusPotencyMult, 0, depth + 1);
      if (enemies) enemies.pullEnemiesToward(x, y, Math.max(62, radius * 1.7), 165 * statusPotencyMult, 0.14);
      return;
    }

    // Amber (2Y + 1R) — Shrapnel Burst (6 fast piercing neon shards outward)
    if (id === 'amber' && depth < maxD) {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.15;
        const sh = acquireProjectile();
        sh.active = true;
        sh.kind = 'shard';
        sh.x = x;
        sh.y = y;
        sh.px = x;
        sh.py = y;
        sh.vx = Math.cos(a) * 320;
        sh.vy = Math.sin(a) * 320;
        sh.angle = a;
        sh.z = 0;
        sh.radius = 3.5;
        sh.blastRadius = 16;
        sh.damage = Math.max(10, Math.round(baseDmg * 0.65));
        sh.knockback = 60;
        sh.color = '#FFB703';
        sh.coreColor = '#FFFFFF';
        sh.life = 0.42;
        sh.trailTimer = 0;
        sh.ignoresWalls = false;
        sh.bouncesLeft = 0;
        sh.bounceCount = 0;
        sh.piercesLeft = 3;
        sh.pierceCount = 0;
        sh.additiveBonus = additiveBonus;
        sh.procCoeff = 0.4;
        sh.spiralRate = 0;
        sh.seekerRate = 0;
        sh.chainDepth = depth + 1;
        sh.hitIds = new Set();
        sh.coreSnap = null;
        sh.ringSnap = null;
        sh.sparkSnap = null;
        sh.modsSnap = null;
        sh.isPrismatic = false;
      }
      return;
    }

    // Lime (2Y + 1B) — Contagion mark
    if (id === 'lime' && enemies) {
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius + 10) {
          enemies.applyStatus(e, 'contagion', 5.0, Math.max(18, Math.round(baseDmg * 0.95)), api);
        }
      }
      return;
    }

    // Turquoise (2B + 1Y) — Frost Shatter bonus AoE damage vs Chilled or Corroded
    if (id === 'turquoise' && enemies) {
      let shattered = false;
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius + 14) {
          if (e.chillTimer > 0 || e.corrodeTimer > 0) {
            shattered = true;
            enemies.damageEnemy(e, Math.round(baseDmg * 1.15), x, y, 130, api, {
              colorHex: '#00F5D4',
              depth: depth + 1,
            });
            spawnBurst(e.x, e.y, '#00F5D4', '#FFFFFF', 10, 145, 0.3, 24);
          } else {
            enemies.applyStatus(e, 'chill', 2.5, 1, api);
          }
        }
      }
      if (shattered) {
        addShake(4.2, 0.14);
      }
      return;
    }

    // Indigo (2B + 1R) — Stasis Field (slight pull + freeze solid 1.2s)
    if (id === 'indigo' && enemies) {
      enemies.pullEnemiesToward(x, y, radius + 34, 140, 0.18);
      spawnRing(x, y, radius + 12, '#5E60CE', 0.36);
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius + 12) {
          enemies.applyStatus(e, 'stasis', 1.2, 1, api);
        }
      }
      return;
    }

    // Magenta (2R + 1B) — Critical Implosion (inward pull handled in detonation + crit burst)
    if (id === 'magenta') {
      if (enemies) enemies.pullEnemiesToward(x, y, radius + 44, 210, 0.18);
      spawnRing(x, y, radius * 1.15, '#FF2ECC', 0.28);
      spawnRing(x, y, radius * 0.65, '#FFE042', 0.18);
    }
  }

  function fireWeapon(player, targetX, targetY, time = 0) {
    if (player.fireCooldown > 0 || !player.alive) return false;
    const def = player.magicDef;
    const core = resolveLayerColor('core', player.sigil.core, time);
    const ring = resolveLayerColor('ring', player.sigil.ring, time);
    const sparks = resolveLayerColor('sparks', player.sigil.sparks, time);
    const mods = player.modifiers;

    // Yellow speed/fire-rate bonus + Quick Match + Adrenaline Wick + Frenzy Flint + Chrono Spark + Berserker's Match + Short Fuse - Colossus Powder
    const yellowCount =
      (player.sigil.core.includes('Y') ? 1 : 0) +
      (player.sigil.ring.includes('Y') ? 1 : 0) +
      (player.sigil.sparks.includes('Y') ? 1 : 0);
    const passives = player.passives || {};
    const cursed = player.cursed || {};
    const quickStacks = passives.quick_match || 0;
    const shortStacks = cursed.short_fuse || 0;
    const adrenStacks = passives.adrenaline_wick || 0;
    const adrenBonus = (player.adrenalineTimer || 0) > 0 && adrenStacks > 0 ? 0.15 + (adrenStacks - 1) * 0.10 : 0;
    const frenzyBonus = (player.frenzyTimer || 0) > 0 ? (player.frenzyStacks || 0) * 0.10 : 0;
    const chronoBonus = (player.chronoTimer || 0) > 0 ? 0.50 : 0;
    const missingHp = player.maxHp > 0 ? Math.max(0, Math.min(1, 1 - player.hp / player.maxHp)) : 0;
    const berserkFrBonus = (cursed.berserkers_match || 0) > 0 ? missingHp * 0.50 * cursed.berserkers_match : 0;
    const colossusStacks = cursed.colossus_powder || 0;
    const colossusSizeMult = 1 + colossusStacks * 0.65;
    const colossusFrPenalty = colossusStacks > 0 ? Math.pow(0.72, Math.min(3, colossusStacks)) : 1.0;

    const frPositive =
      (1 + quickStacks * 0.15 + adrenBonus + frenzyBonus + chronoBonus + berserkFrBonus) *
      (1 + shortStacks * 0.50) *
      colossusFrPenalty;
    const fireRateMult = Math.max(0.58, 1 - yellowCount * 0.1) / Math.max(0.25, frPositive);
    const speedMult = 1 + shortStacks * 0.30;
    const lifetimeMult = getProjectileLifetimeMult(player);

    // Overclocked Fuse: every 5th shot (-1 per extra stack, min 2) fires at 1.8x scale/damage!
    player.shotCount = (player.shotCount || 0) + 1;
    const overStacks = (player.passives && player.passives.overclocked_fuse) || 0;
    const overInterval = overStacks > 0 ? Math.max(2, 5 - (overStacks - 1)) : 0;
    const isOverclocked = overInterval > 0 && player.shotCount % overInterval === 0;
    const additiveBonus = getAdditiveDamageBonus(player, core, isOverclocked);
    const radScale = getBlastRadiusMult(player) * (isOverclocked ? 1.32 : 1.0);
    const fanBonus = mods.fan_spread || 0;
    const fanDmgScale = fanBonus > 0 ? 0.72 : 1.0; // Meaningful Fan Spread trade-off!

    const angle = player.aimAngle;
    const muzzleX = player.x + Math.cos(angle) * 16;
    const muzzleY = player.y - 3 + Math.sin(angle) * 16;

    player.fireCooldown = Math.max(0.06, def.fireRate * fireRateMult);
    player.recoil = isOverclocked ? 1.35 : 1;

    const projColor = core.empty ? def.color : core.hex;
    const projCore = core.empty ? '#ffffff' : core.coreHex;

    // Snapshot layers & modifiers onto projectile so combos resolve crisply even if swapped later
    const coreSnap = { ...core };
    const ringSnap = ring.empty ? null : { ...ring };
    const sparkSnap = sparks.empty ? null : { ...sparks };
    const modsSnap = { ...mods };

    // Crisp muzzle flash + tiny sparks
    spawnFlashCore(muzzleX, muzzleY, 9, 0.04);
    spawnFloorFlash(muzzleX, muzzleY, 24, projColor, 0.16);
    for (let i = 0; i < 4; i++) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const spd = 65 + Math.random() * 75;
      spawnStreak(muzzleX, muzzleY, Math.cos(a) * spd, Math.sin(a) * spd, i === 0 ? '#ffffff' : projCore, 0.16, 1.5, 45, 0.9);
    }

    const spiralRate = mods.orbital_spiral > 0 ? 2.4 + mods.orbital_spiral * 0.9 : 0;
    const seekerRate = mods.seeker_tail > 0 ? 2.8 + mods.seeker_tail * 2.2 : 0;
    const bounces = mods.ricochet || 0;
    const pierces = mods.piercing_fuse || 0;

    function launchLinear(a, kind, life, opts = {}) {
      const pr = acquireProjectile();
      const spawnX = opts.isRear ? player.x + Math.cos(a) * 14 : muzzleX;
      const spawnY = opts.isRear ? player.y - 3 + Math.sin(a) * 14 : muzzleY;
      pr.active = true;
      pr.kind = kind;
      pr.x = spawnX;
      pr.y = spawnY;
      pr.px = spawnX;
      pr.py = spawnY;
      const linearSpeed = def.speed || 350;
      pr.vx = Math.cos(a) * linearSpeed * speedMult * (opts.speedScale || 1);
      pr.vy = Math.sin(a) * linearSpeed * speedMult * (opts.speedScale || 1);
      pr.angle = a;
      pr.z = 0;
      pr.radius = def.radius * (isOverclocked ? 1.45 : 1) * colossusSizeMult * (opts.isRear ? 0.92 : 1);
      pr.blastRadius = def.blastRadius * (core.radiusMult || 1) * radScale * (opts.isRear ? 0.85 : 1);
      pr.damage = Math.round(def.damage * fanDmgScale * (opts.dmgScale || 1));
      pr.additiveBonus = additiveBonus;
      pr.procCoeff = opts.procCoeff !== undefined ? opts.procCoeff : 1.0;
      pr.knockback = (core.id === 'scarlet' ? def.knockback * 1.65 : def.knockback) * (opts.isRear ? 1.75 : 1);
      pr.color = projColor;
      pr.coreColor = projCore;
      pr.baseLife = life * lifetimeMult;
      pr.life = pr.baseLife;
      pr.trailTimer = 0;
      pr.ignoresWalls = false;
      pr.bouncesLeft = opts.isRear ? 0 : bounces;
      pr.bounceCount = 0;
      pr.piercesLeft = opts.isRear ? 0 : pierces;
      pr.pierceCount = 0;
      pr.spiralRate = opts.isRear ? 0 : spiralRate;
      pr.seekerRate = opts.isRear ? 0 : seekerRate;
      pr.chainDepth = opts.isRear ? 1 : 0;
      pr.hitIds = (pierces > 0 || (mods.boomerang_arc || 0) > 0) ? new Set() : null;
      pr.coreSnap = coreSnap;
      pr.ringSnap = opts.isRear ? null : ringSnap;
      pr.sparkSnap = opts.isRear ? null : sparkSnap;
      pr.modsSnap = opts.isRear ? null : modsSnap;
      pr.playerRef = player;
      pr.isPrismatic = core.isPrismatic;
      pr.isOverclocked = isOverclocked;
      pr.isEcho = false;
      pr.isConvergence = false;
      pr.isSparkHit = false;
      pr.boomerangStacks = opts.isRear ? 0 : (mods.boomerang_arc || 0);
      pr.boomerangReturning = false;
      pr.splitPending = !opts.isRear && (mods.split_volley || 0) > 0;
      pr.splitStacks = mods.split_volley || 0;
      pr.hasSplit = false;
      pr.isSplitChild = false;
      pr.isSubShot = Boolean(opts.isRear);
      pr.subKind = opts.isRear ? 'rear_exhaust' : null;
    }

    if (def.id === 'skyrocket') {
      const count = 1 + fanBonus;
      const spreadStep = 0.17;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spreadStep;
        launchLinear(angle + offset, 'skyrocket', def.lifetime || 0.72);
      }
      FireworkSynth.playPrimaryCast('skyrocket', player.x, core.id || 'red', count);
      addShake(1.6, 0.06);
    } else if (def.id === 'romancandle') {
      const count = 3 + fanBonus;
      const spreadStep = count > 4 ? 0.14 : def.spreadRad;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spreadStep;
        launchLinear(angle + offset, 'romancandle', def.lifetime || 0.56);
      }
      FireworkSynth.playPrimaryCast('romancandle', player.x, core.id || 'yellow', count);
      addShake(1.9, 0.07);
    } else if (def.id === 'mortar') {
      const count = 1 + fanBonus;
      FireworkSynth.playPrimaryCast('mortar', player.x, core.id || 'blue', count);
      const dx = targetX - muzzleX;
      const dy = targetY - muzzleY;
      const rawDist = Math.hypot(dx, dy);
      const maxMortarDist = (def.maxRange || 285) * lifetimeMult;
      const dist = Math.min(maxMortarDist, rawDist * (shortStacks > 0 ? Math.max(0.3, Math.pow(0.55, shortStacks)) : 1.0));
      const baseAngle = rawDist > 0.01 ? Math.atan2(dy, dx) : angle;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.22;
        const shotAngle = baseAngle + offset;
        const tx = Math.max(FLOOR_MIN_X + 10, Math.min(FLOOR_MAX_X - 10, muzzleX + Math.cos(shotAngle) * dist));
        const ty = Math.max(FLOOR_MIN_Y + 10, Math.min(FLOOR_MAX_Y - 10, muzzleY + Math.sin(shotAngle) * dist));
        const pr = acquireProjectile();
        pr.active = true;
        pr.kind = 'mortar';
        pr.x = muzzleX;
        pr.y = muzzleY;
        pr.px = muzzleX;
        pr.py = muzzleY;
        pr.angle = shotAngle;
        pr.startX = muzzleX;
        pr.startY = muzzleY;
        pr.targetX = tx;
        pr.targetY = ty;
        pr.elapsed = 0;
        pr.flightTime = Math.max(0.18, def.flightTime / Math.min(1.8, speedMult));
        pr.arcHeight = def.arcHeight;
        pr.startZ = 0;
        pr.z = 0;
        pr.radius = def.radius * (isOverclocked ? 1.4 : 1) * colossusSizeMult;
        pr.blastRadius = def.blastRadius * (core.radiusMult || 1) * radScale;
        pr.damage = Math.round(def.damage * fanDmgScale);
        pr.additiveBonus = additiveBonus;
        pr.procCoeff = 1.0;
        pr.knockback = core.id === 'scarlet' ? def.knockback * 1.65 : def.knockback;
        pr.color = projColor;
        pr.coreColor = projCore;
        pr.life = pr.flightTime + 0.1;
        pr.trailTimer = 0;
        pr.ignoresWalls = true;
        pr.bouncesLeft = bounces;
        pr.bounceCount = 0;
        pr.piercesLeft = pierces;
        pr.pierceCount = 0;
        pr.spiralRate = spiralRate;
        pr.seekerRate = seekerRate;
        pr.chainDepth = 0;
        pr.hitIds = null;
        pr.coreSnap = coreSnap;
        pr.ringSnap = ringSnap;
        pr.sparkSnap = sparkSnap;
        pr.modsSnap = modsSnap;
        pr.playerRef = player;
        pr.isPrismatic = core.isPrismatic;
        pr.isOverclocked = isOverclocked;
        pr.isEcho = false;
        pr.isConvergence = false;
        pr.isSparkHit = false;
        pr.boomerangStacks = mods.boomerang_arc || 0;
        pr.boomerangReturning = false;
        pr.splitPending = (mods.split_volley || 0) > 0;
        pr.splitStacks = mods.split_volley || 0;
        pr.hasSplit = false;
        pr.isSplitChild = false;
        pr.isSubShot = false;
        pr.subKind = null;
      }
      addShake(2.2, 0.09);
    }

    // Direction modifier: Backfire Booster (rear_exhaust) fires high-knockback rockets straight behind!
    const rearStacks = mods.rear_exhaust || 0;
    if (rearStacks > 0) {
      const rearAngle = angle + Math.PI;
      for (let r = 0; r < Math.min(5, rearStacks); r++) {
        const off = (r - (rearStacks - 1) / 2) * 0.22;
        launchLinear(rearAngle + off, 'skyrocket', 0.48, {
          isRear: true,
          dmgScale: 0.65,
          speedScale: 0.92,
          procCoeff: 0.6,
        });
      }
    }

    return true;
  }

  function spawnEncoreRocket(x, y, player, depth = 1) {
    if (!player) return;
    const maxD = getEffectiveMaxDepth(player);
    if (depth > maxD) return;
    const core = resolveLayerColor('core', player.sigil.core, 0);
    const pr = acquireProjectile();
    const a = Math.random() * Math.PI * 2;
    pr.active = true;
    pr.kind = 'crossette';
    pr.x = x;
    pr.y = y;
    pr.px = x;
    pr.py = y;
    pr.vx = Math.cos(a) * 210;
    pr.vy = Math.sin(a) * 210;
    pr.angle = a;
    pr.z = 0;
    pr.radius = 3.5;
    pr.blastRadius = 24 * getBlastRadiusMult(player);
    pr.damage = Math.round(16 * getDamageMult(player));
    pr.knockback = 65;
    pr.color = core.empty ? '#FFE042' : core.hex;
    pr.coreColor = '#FFFFFF';
    pr.life = 0.85;
    pr.trailTimer = 0;
    pr.ignoresWalls = false;
    pr.bouncesLeft = 0;
    pr.bounceCount = 0;
    pr.piercesLeft = 0;
    pr.pierceCount = 0;
    pr.additiveBonus = 0;
    pr.procCoeff = 0.5;
    pr.spiralRate = 0;
    pr.seekerRate = 6.2; // Strong homing!
    pr.chainDepth = depth;
    pr.hitIds = null;
    pr.coreSnap = core.empty ? null : { ...core };
    pr.ringSnap = null;
    pr.sparkSnap = null;
    pr.modsSnap = null;
    pr.playerRef = player;
    pr.isPrismatic = core.isPrismatic;
    pr.isOverclocked = false;
    pr.isEcho = false;
    pr.isConvergence = false;
    pr.isSparkHit = false;
  }

  function spawnMiniMortar(player, startX, startY, targetX, targetY, baseDmg = 34, isFullLayer = false, isConvergence = false) {
    if (!player) return;
    const tx = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, targetX));
    const ty = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, targetY));
    const core = resolveLayerColor('core', player.sigil.core, 0);
    const ring = isFullLayer ? resolveLayerColor('ring', player.sigil.ring, 0) : null;
    const sparks = isFullLayer ? resolveLayerColor('sparks', player.sigil.sparks, 0) : null;
    const pr = acquireProjectile();
    pr.active = true;
    pr.kind = 'mortar';
    pr.x = startX;
    pr.y = startY;
    pr.px = startX;
    pr.py = startY;
    pr.startX = startX;
    pr.startY = startY;
    pr.targetX = tx;
    pr.targetY = ty;
    pr.elapsed = 0;
    pr.flightTime = isConvergence ? 0.42 : 0.48;
    pr.arcHeight = isConvergence ? 118 : 62;
    pr.z = 0;
    pr.radius = isConvergence ? 7.5 : 5;
    pr.blastRadius = (isConvergence ? 68 : 42) * getBlastRadiusMult(player);
    pr.damage = Math.round(baseDmg * getDamageMult(player));
    pr.knockback = 135;
    pr.color = core.empty ? '#FFE042' : core.hex;
    pr.coreColor = core.empty ? '#FFFFFF' : core.coreHex;
    pr.life = pr.flightTime + 0.1;
    pr.trailTimer = 0;
    pr.ignoresWalls = true;
    pr.bouncesLeft = 0;
    pr.bounceCount = 0;
    pr.piercesLeft = 0;
    pr.pierceCount = 0;
    pr.additiveBonus = 0;
    pr.procCoeff = 0.7;
    pr.spiralRate = 0;
    pr.seekerRate = 0;
    pr.chainDepth = isConvergence ? 1 : 0;
    pr.hitIds = null;
    pr.coreSnap = core.empty ? null : { ...core };
    pr.ringSnap = ring && !ring.empty ? { ...ring } : null;
    pr.sparkSnap = sparks && !sparks.empty ? { ...sparks } : null;
    pr.modsSnap = isFullLayer ? { ...player.modifiers } : null;
    pr.playerRef = player;
    pr.isPrismatic = core.isPrismatic;
    pr.isOverclocked = isConvergence;
    pr.isEcho = false;
    pr.isConvergence = isConvergence;
    pr.isSparkHit = false;
  }

  function triggerGrandFinale(player, count = 12) {
    for (let i = 0; i < count; i++) {
      const delay = i * 0.12;
      queueDelayedEvent(delay, () => {
        if (!player || !player.alive) return;
        const tx = FLOOR_MIN_X + 36 + Math.random() * (FLOOR_MAX_X - FLOOR_MIN_X - 72);
        const ty = FLOOR_MIN_Y + 32 + Math.random() * (FLOOR_MAX_Y - FLOOR_MIN_Y - 64);
        spawnMiniMortar(player, player.x, player.y - 10, tx, ty, 38, true, true);
      });
    }
  }

  function spawnPinwheelTurret(player, x, y, duration = 6.0) {
    const t = acquireTurret();
    const core = resolveLayerColor('core', player.sigil.core, 0);
    const ring = resolveLayerColor('ring', player.sigil.ring, 0);
    const sparks = resolveLayerColor('sparks', player.sigil.sparks, 0);
    t.active = true;
    t.x = x;
    t.y = y;
    t.life = duration;
    t.maxLife = duration;
    t.angle = 0;
    t.fireTimer = 0.08;
    t.playerRef = player;
    t.color = core.empty ? '#FFE042' : core.hex;
    t.ringColor = ring.empty ? '#FF8C24' : ring.hex;
    t.sparkColor = sparks.empty ? '#39C5FF' : sparks.hex;
  }

  function spawnPowderKeg(player, targetX, targetY) {
    const k = acquireKeg();
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const dist = Math.min(220, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    k.active = true;
    k.startX = player.x;
    k.startY = player.y;
    k.x = player.x;
    k.y = player.y;
    k.targetX = Math.max(FLOOR_MIN_X + 18, Math.min(FLOOR_MAX_X - 18, player.x + Math.cos(a) * dist));
    k.targetY = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, player.y + Math.sin(a) * dist));
    k.elapsed = 0;
    k.flightTime = 0.28;
    k.z = 0;
    k.life = 18;
    k.radius = 14;
    k.playerRef = player;
    k.detonated = false;
  }

  // Patch 4D-3: Bottle Rocket Pack homing skyrocket (220% base bolt dmg + 75%/extra stack, 0.5 proc coeff)
  function spawnBottleRocket(x, y, player, baseDmg = 24, depth = 1) {
    if (!player) return;
    const maxD = getEffectiveMaxDepth(player);
    if (depth > maxD) return;
    FireworkSynth.playRocketWhistle({ mode: 'chorus', count: 3, worldX: x });
    const stacks = (player.passives && player.passives.bottle_rocket_pack) || 1;
    const dmgMult = 2.2 + (stacks - 1) * 0.75;
    const pr = acquireProjectile();
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
    pr.active = true;
    pr.kind = 'skyrocket';
    pr.x = x; pr.y = y; pr.px = x; pr.py = y;
    pr.vx = Math.cos(a) * 265; pr.vy = Math.sin(a) * 265; pr.angle = a;
    pr.z = 0; pr.radius = 4.2;
    pr.blastRadius = 30 * getBlastRadiusMult(player);
    pr.damage = Math.max(12, Math.round(baseDmg * dmgMult));
    pr.additiveBonus = getAdditiveDamageBonus(player, null, false);
    pr.procCoeff = 0.5;
    pr.knockback = 85;
    pr.color = '#FF8552'; pr.coreColor = '#FFF5C4';
    pr.baseLife = 1.05; pr.life = 1.05; pr.trailTimer = 0; pr.ignoresWalls = false;
    pr.bouncesLeft = 0; pr.bounceCount = 0; pr.piercesLeft = 0; pr.pierceCount = 0;
    pr.spiralRate = 0; pr.seekerRate = 7.2; pr.chainDepth = depth; pr.hitIds = null;
    pr.coreSnap = null; pr.ringSnap = null; pr.sparkSnap = null; pr.modsSnap = null;
    pr.playerRef = player; pr.isPrismatic = false; pr.isOverclocked = false;
    pr.isEcho = false; pr.isConvergence = false; pr.isSparkHit = false;
    pr.boomerangStacks = 0; pr.boomerangReturning = false; pr.splitPending = false; pr.splitStacks = 0; pr.isSubShot = true; pr.subKind = 'bottle_rocket';
  }

  // Patch 4D-3: Ceremonial Rockets seeking spirit-rocket (0.5 proc coeff, MAX_CHAIN_DEPTH safe)
  function spawnCeremonialRocket(x, y, player, depth = 1) {
    if (!player) return;
    const maxD = getEffectiveMaxDepth(player);
    if (depth > maxD) return;
    FireworkSynth.playRocketWhistle({ mode: 'chorus', count: 3, worldX: x });
    const core = resolveLayerColor('core', player.sigil.core, 0);
    const pr = acquireProjectile();
    const a = Math.random() * Math.PI * 2;
    pr.active = true;
    pr.kind = 'crossette';
    pr.x = x; pr.y = y; pr.px = x; pr.py = y;
    pr.vx = Math.cos(a) * 235; pr.vy = Math.sin(a) * 235; pr.angle = a;
    pr.z = 0; pr.radius = 3.8;
    pr.blastRadius = 28 * getBlastRadiusMult(player);
    pr.damage = Math.max(18, Math.round(32));
    pr.additiveBonus = getAdditiveDamageBonus(player, core, false);
    pr.procCoeff = 0.5;
    pr.knockback = 75;
    pr.color = '#FF3D7F'; pr.coreColor = '#FFFFFF';
    pr.baseLife = 1.25; pr.life = 1.25; pr.trailTimer = 0; pr.ignoresWalls = false;
    pr.bouncesLeft = 0; pr.bounceCount = 0; pr.piercesLeft = 0; pr.pierceCount = 0;
    pr.spiralRate = 0; pr.seekerRate = 7.8; pr.chainDepth = depth; pr.hitIds = null;
    pr.coreSnap = core.empty ? null : { ...core }; pr.ringSnap = null; pr.sparkSnap = null; pr.modsSnap = null;
    pr.playerRef = player; pr.isPrismatic = false; pr.isOverclocked = false;
    pr.isEcho = false; pr.isConvergence = false; pr.isSparkHit = false;
    pr.boomerangStacks = 0; pr.boomerangReturning = false; pr.splitPending = false; pr.splitStacks = 0; pr.isSubShot = true; pr.subKind = 'ceremonial_rocket';
  }

  // Patch 4D-3: Saturn Ring expanding hollow kinetic shockwave
  function spawnSaturnRing(x, y, maxRadius, color, damage, playerRef, depth = 1) {
    const sr = acquireSaturn();
    sr.active = true;
    sr.x = x; sr.y = y;
    sr.radius = 10; sr.prevRadius = 0;
    sr.maxRadius = maxRadius;
    sr.color = color || '#FFD470';
    sr.damage = Math.max(4, Math.round(damage));
    sr.life = 0.42; sr.maxLife = 0.42;
    sr.hitIds = new Set();
    sr.playerRef = playerRef;
    sr.depth = depth;
  }

  // Patch 4D-3: Singularity Shell 0.55s violet gravity core implosion
  function spawnSingularity(x, y, radius, damage, playerRef, depth = 1) {
    const sg = acquireSingularity();
    sg.active = true;
    sg.x = Math.max(FLOOR_MIN_X + 16, Math.min(FLOOR_MAX_X - 16, x));
    sg.y = Math.max(FLOOR_MIN_Y + 16, Math.min(FLOOR_MAX_Y - 16, y));
    sg.radius = radius;
    sg.damage = Math.max(8, Math.round(damage));
    sg.life = 0.55; sg.maxLife = 0.55;
    sg.color = '#A56EFF';
    sg.playerRef = playerRef;
    sg.depth = depth;
    sg.spin = Math.random() * Math.PI * 2;
  }

  // Patch 4D-3: Starfall Barrage vertical firework light-pillars
  function triggerStarfallBarrage(player, enemies, count = 6) {
    if (!player) return;
    const core = resolveLayerColor('core', player.sigil.core, 0);
    const ring = resolveLayerColor('ring', player.sigil.ring, 0);
    const living = enemies ? enemies.list.filter((e) => e.alive && !e.spawning) : [];
    const boss = living.find((e) => e.isBoss);
    const baseDmg = Math.max(36, Math.round((player.magicDef.damage || 24) * 2.2));
    for (let i = 0; i < count; i++) {
      let tx;
      let ty;
      if (boss) {
        const a = (Math.PI * 2 * i) / count;
        tx = boss.x + Math.cos(a) * (i === 0 ? 0 : 28);
        ty = boss.y + Math.sin(a) * (i === 0 ? 0 : 20);
      } else if (living.length > 0) {
        const foe = living[i % living.length];
        tx = foe.x; ty = foe.y;
      } else {
        tx = FLOOR_MIN_X + 80 + Math.random() * (FLOOR_MAX_X - FLOOR_MIN_X - 160);
        ty = FLOOR_MIN_Y + 80 + Math.random() * (FLOOR_MAX_Y - FLOOR_MIN_Y - 160);
      }
      const sf = acquireStarfall();
      sf.active = true;
      sf.x = Math.max(FLOOR_MIN_X + 18, Math.min(FLOOR_MAX_X - 18, tx));
      sf.y = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, ty));
      sf.delay = i * 0.14;
      sf.life = 0.42; sf.maxLife = 0.42;
      sf.struck = false;
      sf.damage = baseDmg;
      sf.radius = 48 * getBlastRadiusMult(player);
      sf.coreColor = core.empty ? '#FFD466' : core.hex;
      sf.ringColor = ring.empty ? '#FF4060' : ring.hex;
      sf.playerRef = player;
    }
  }

  // Patch 4D-3: Pyro Decoy hologram taunting enemies for 4.0s before huge 3-layer blast
  function spawnPyroDecoy(player, x, y, duration = 4.0) {
    const d = acquireDecoy();
    d.active = true;
    d.x = x; d.y = y;
    d.life = duration; d.maxLife = duration;
    d.playerRef = player;
    d.color = '#FF70E0';
    d.phase = 0;
  }

  function getActiveDecoy() {
    for (let i = 0; i < MAX_DECOYS; i++) {
      if (decoys[i].active) return decoys[i];
    }
    return null;
  }

  // Patch 4D-3: Chaos Clockwork unstable telegraphed lightning bolt (damages BOTH foes and player!)
  function spawnChaosLightning(x, y, player, telegraph = 0.8) {
    const cs = acquireChaosStrike();
    cs.active = true;
    cs.x = Math.max(FLOOR_MIN_X + 16, Math.min(FLOOR_MAX_X - 16, x));
    cs.y = Math.max(FLOOR_MIN_Y + 16, Math.min(FLOOR_MAX_Y - 16, y));
    cs.timer = telegraph; cs.maxTimer = telegraph;
    cs.radius = 40;
    cs.playerRef = player;
  }

  // Patch 4D-3: Expose additive bonus helper for enemies.js
  function getPlayerAdditiveBonus(player, core = null) {
    return getAdditiveDamageBonus(player, core, false);
  }

  function detonateKeg(k, triggerPr, enemies) {
    if (!k.active || k.detonated) return;
    k.detonated = true;
    k.active = false;
    const player = k.playerRef;
    const core = triggerPr && triggerPr.coreSnap ? triggerPr.coreSnap : (player ? resolveLayerColor('core', player.sigil.core, 0) : null);
    const col = core && !core.empty ? core.hex : '#FF8C24';
    const baseDmg = triggerPr ? triggerPr.damage : 42;
    const rad = Math.round(92 * getBlastRadiusMult(player));
    const dmg = Math.round(baseDmg * 2.5);

    spawnBurst(k.x, k.y, col, '#FFE042', 36, 240, 0.65, rad);
    spawnBurst(k.x, k.y, '#FF8C24', '#FFFFFF', 24, 175, 0.45, rad * 0.65);
    spawnFloorFlash(k.x, k.y, rad * 1.65, col, 0.52);
    spawnScorch(k.x, k.y, rad * 0.48, '#FF8C24', 3.5);
    spawnFloatingText(k.x, k.y - 22, '2.5X KABOOM!', '#FFE854', true);
    addShake(7.5, 0.28);
    FireworkSynth.playBarrelExplosion(k.x);

    if (enemies) {
      for (let j = 0; j < enemies.list.length; j++) {
        const e = enemies.list[j];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - k.x, e.y - k.y) <= rad + e.radius) {
          enemies.damageEnemy(e, dmg, k.x, k.y, 185, api, {
            isCrit: true,
            colorHex: col,
            depth: 1,
            player,
          });
        }
      }
    }
  }

  function triggerShapeModifiers(pr, x, y, coreColor, coreHex, mods, enemies, isEncoreEcho = false) {
    if (!mods) return;
    const depth = pr.chainDepth || 0;
    const maxD = getEffectiveMaxDepth(pr.playerRef);
    const amp = pr.isOverclocked ? 1.35 : 1.0;

    // 1. Chrysanthemum: crisp symmetrical 360° bloom of long glowing firework streaks
    if (mods.chrysanthemum > 0) {
      FireworkSynth.playShape('chrysanthemum', x);
      const stacks = mods.chrysanthemum;
      const rayCount = Math.min(28, 16 + stacks * 4);
      const speed = (175 + stacks * 22) * amp;
      for (let i = 0; i < rayCount; i++) {
        const a = (Math.PI * 2 * i) / rayCount;
        spawnStreak(
          x,
          y,
          Math.cos(a) * speed,
          Math.sin(a) * speed,
          i % 2 === 0 ? coreColor : '#FFFFFF',
          0.56,
          2.2,
          28,
          0.935
        );
      }
      spawnRing(x, y, pr.blastRadius * (1.2 + stacks * 0.22), coreColor, 0.34);
    }

    // 2. Weeping Willow: slow-falling lingering embers burning on the floor for 2.5s (18% core dmg/tick)
    if (mods.weeping_willow > 0) {
      FireworkSynth.playShape('weeping_willow', x);
      const count = Math.min(3, 1 + Math.floor(mods.weeping_willow / 2));
      for (let i = 0; i < count; i++) {
        const ox = count === 1 ? 0 : (Math.random() - 0.5) * 32;
        const oy = count === 1 ? 0 : (Math.random() - 0.5) * 20;
        spawnZone('willow', x + ox, y + oy, (30 + mods.weeping_willow * 5) * amp, '#FFB703', '#FFF0B3', 2.5, Math.max(3, Math.round(pr.damage * 0.18)), depth + 1);
      }
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10;
        spawnStreak(x, y, Math.cos(a) * 65, Math.sin(a) * 40 - 30, '#FFD466', 0.65, 2.0, 120, 0.94);
      }
    }

    // 3. Crossette: splits into 4 mini sub-projectiles (32% core dmg, 0.4 proc coeff, respects maxD)
    if (mods.crossette > 0 && depth < maxD) {
      FireworkSynth.playShape('crossette', x);
      const subCount = Math.min(10, 4 + (mods.crossette - 1) * 2);
      for (let i = 0; i < subCount; i++) {
        const a = (Math.PI * 2 * i) / subCount + Math.PI / subCount;
        const sub = acquireProjectile();
        sub.active = true;
        sub.kind = 'crossette';
        sub.x = x + Math.cos(a) * 6;
        sub.y = y + Math.sin(a) * 6;
        sub.px = sub.x;
        sub.py = sub.y;
        sub.vx = Math.cos(a) * 205;
        sub.vy = Math.sin(a) * 205;
        sub.angle = a;
        sub.z = 0;
        sub.radius = 3.2;
        sub.blastRadius = 24 * amp;
        sub.damage = Math.max(4, Math.round(pr.damage * 0.32));
        sub.additiveBonus = pr.additiveBonus || 0;
        sub.procCoeff = 0.4;
        sub.knockback = 65;
        sub.color = pr.sparkSnap ? pr.sparkSnap.hex : coreColor;
        sub.coreColor = '#FFFFFF';
        sub.life = 0.22;
        sub.trailTimer = 0;
        sub.ignoresWalls = false;
        sub.bouncesLeft = 0;
        sub.bounceCount = 0;
        sub.piercesLeft = 0;
        sub.pierceCount = 0;
        sub.spiralRate = 0;
        sub.seekerRate = 0;
        sub.chainDepth = depth + 1;
        sub.hitIds = null;
        sub.coreSnap = pr.coreSnap;
        sub.ringSnap = null;
        sub.sparkSnap = pr.sparkSnap;
        sub.modsSnap = null; // Prevents runaway exponential split trees while keeping depth safe
        sub.playerRef = pr.playerRef;
        sub.isPrismatic = pr.isPrismatic;
        sub.isOverclocked = false;
        sub.isEcho = false;
        sub.isConvergence = false;
        sub.isSparkHit = false;
      }
    }

    // 4. Starburst: room-slicing rays (+ cross; +X diagonal at stack 2+)
    // CRITICAL FIX (Patch 4D-1): single hitIds Set across ALL rays so no boss takes 8x simultaneous hits!
    if (mods.starburst > 0) {
      FireworkSynth.playShape('starburst', x);
      const stacks = mods.starburst;
      const len = (115 + stacks * 28) * amp;
      const angles = stacks >= 2
        ? [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4]
        : [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
      const rayDmg = Math.max(8, Math.round(pr.damage * (0.55 + stacks * 0.14)));
      const rayColor = pr.sparkSnap ? pr.sparkSnap.hex : '#00F5D4';
      const rayHitIds = new Set();

      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const x2 = x + Math.cos(a) * len;
        const y2 = y + Math.sin(a) * len;
        spawnLaserRay(x, y, x2, y2, rayColor, 3.2 + stacks * 0.6);

        if (enemies) {
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning || rayHitIds.has(e.id)) continue;
            const ex = e.x - x;
            const ey = e.y - y;
            const proj = ex * dx + ey * dy;
            if (proj < 0 || proj > len) continue;
            const perp = Math.abs(ex * -dy + ey * dx);
            if (perp <= e.radius + 6) {
              rayHitIds.add(e.id);
              enemies.damageEnemy(e, rayDmg, x, y, 70, api, {
                colorHex: rayColor,
                depth: depth + 1,
                player: pr.playerRef,
                additiveBonus: pr.additiveBonus || 0,
                procCoeff: 0.65,
              });
            }
          }
        }
      }
    }

    // 5. Crackle Cluster: 3 rapid sequential staggered micro-explosions (30% core dmg, 0.35 proc coeff)
    if (mods.crackle_cluster > 0 && depth < maxD) {
      FireworkSynth.playShape('crackle_cluster', x);
      const count = Math.min(7, 3 + (mods.crackle_cluster - 1));
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const dist = 16 + Math.random() * 22;
        const delay = 0.14 + i * 0.11;
        spawnZone('crackle', x + Math.cos(a) * dist, y + Math.sin(a) * dist, 24 * amp, coreColor, coreHex, delay, Math.max(4, Math.round(pr.damage * 0.30)), depth + 1);
      }
    }

    // 6. Saturn Ring (Patch 4D-3): hollow expanding kinetic shockwave ring (45% core dmg + knockback)
    if (mods.saturn_ring > 0) {
      FireworkSynth.playShape('saturn_ring', x);
      const srStacks = mods.saturn_ring;
      spawnSaturnRing(x, y, (82 + srStacks * 18) * amp, '#FFD470', Math.max(5, Math.round(pr.damage * 0.45 * (1 + (srStacks - 1) * 0.25))), pr.playerRef, depth + 1);
    }

    // 7. Roman Fountain (Patch 4D-3): sprays 5 short arcing ember bursts (+2/stack, 25% core dmg, 0.35 proc coeff)
    if (mods.roman_fountain > 0 && depth < maxD) {
      FireworkSynth.playShape('roman_fountain', x);
      const fCount = Math.min(11, 5 + (mods.roman_fountain - 1) * 2);
      for (let i = 0; i < fCount; i++) {
        const a = (Math.PI * 2 * i) / fCount + Math.random() * 0.35;
        const dist = 28 + Math.random() * 34;
        const tx = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, x + Math.cos(a) * dist));
        const ty = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, y + Math.sin(a) * dist));
        const em = acquireProjectile();
        em.active = true; em.kind = 'mortar';
        em.x = x; em.y = y; em.px = x; em.py = y;
        em.startX = x; em.startY = y; em.targetX = tx; em.targetY = ty;
        em.elapsed = 0; em.flightTime = 0.32 + Math.random() * 0.14; em.arcHeight = 36 + Math.random() * 18; em.z = 0;
        em.radius = 3.2; em.blastRadius = 22 * amp;
        em.damage = Math.max(4, Math.round(pr.damage * 0.25));
        em.additiveBonus = pr.additiveBonus || 0;
        em.procCoeff = 0.35; em.knockback = 55;
        em.color = '#FF9E44'; em.coreColor = '#FFF3B8';
        em.life = em.flightTime + 0.1; em.trailTimer = 0; em.ignoresWalls = true;
        em.bouncesLeft = 0; em.bounceCount = 0; em.piercesLeft = 0; em.pierceCount = 0;
        em.spiralRate = 0; em.seekerRate = 0; em.chainDepth = depth + 1; em.hitIds = null;
        em.coreSnap = null; em.ringSnap = null; em.sparkSnap = null; em.modsSnap = null;
        em.playerRef = pr.playerRef; em.isPrismatic = false; em.isOverclocked = false;
        em.isEcho = false; em.isConvergence = false; em.isSparkHit = false;
        em.boomerangStacks = 0; em.boomerangReturning = false; em.splitPending = false; em.splitStacks = 0; em.isSubShot = true; em.subKind = 'roman_fountain';
      }
    }

    // 8. Singularity Shell (Patch 4D-3): 0.55s violet gravity core pulling foes before imploding (60% core dmg)
    if (mods.singularity_shell > 0 && depth < maxD) {
      FireworkSynth.playShape('singularity_shell', x);
      const sgStacks = mods.singularity_shell;
      spawnSingularity(x, y, (68 + sgStacks * 16) * amp, Math.max(8, Math.round(pr.damage * 0.60 * (1 + (sgStacks - 1) * 0.3))), pr.playerRef, depth + 1);
    }

    // Legendary Passive: Infinite Encore (35% + 20%/extra stack chance for a second shape burst — clover luck!)
    const infStacks = (pr.playerRef && pr.playerRef.passives && pr.playerRef.passives.infinite_encore) || 0;
    const cloverStacks = (pr.playerRef && pr.playerRef.passives && pr.playerRef.passives.spark_clover) || 0;
    if (!isEncoreEcho && infStacks > 0 && depth + 1 < maxD) {
      const chance = Math.min(0.95, (0.35 + (infStacks - 1) * 0.20) * getProcChanceMult(pr.playerRef));
      if (rollProcChance(chance, cloverStacks)) {
        queueDelayedEvent(0.22, () => {
          triggerShapeModifiers({ ...pr, chainDepth: depth + 1 }, x, y, coreColor, coreHex, mods, enemies, true);
        });
      }
    }
  }

  function triggerPowderAt(x, y, rad, arena, enemies, depth = 0) {
    if (!arena || !arena.features || depth > MAX_CHAIN_DEPTH) return;
    // Ignite Oil Puddles into roaring flames for 2.5s
    const oils = arena.features.oilPuddles || [];
    for (let i = 0; i < oils.length; i++) {
      const o = oils[i];
      if (Math.hypot(x - o.x, y - o.y) <= rad + Math.max(o.rx, o.ry) * 0.85) {
        if (o.ignitedTimer <= 0.1) {
          spawnFloatingText(o.x, o.y - 16, 'IGNITED!', '#FF8C24', false);
          FireworkSynth.playOilIgnite(o.x);
        }
        o.ignitedTimer = 2.5;
      }
    }
    // Chain-detonate Powder Barrels respecting MAX_CHAIN_DEPTH!
    const barrels = arena.features.powderBarrels || [];
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b.alive) continue;
      if (Math.hypot(x - b.x, y - b.y) <= rad + b.radius + 6) {
        b.alive = false;
        const bRad = 72;
        spawnBurst(b.x, b.y, '#FF5E3A', '#FFE042', 30, 210, 0.56, bRad);
        spawnFloorFlash(b.x, b.y, bRad * 1.5, '#FF8C24', 0.42);
        spawnScorch(b.x, b.y, bRad * 0.45, '#FF8C24', 3.5);
        spawnFloatingText(b.x, b.y - 20, 'BOOM!', '#FFE042', true);
        addShake(6.2, 0.24);
        FireworkSynth.playBarrelExplosion(b.x);
        if (enemies) {
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - b.x, e.y - b.y) <= bRad + e.radius) {
              enemies.applyStatus(e, 'burn', 2.8, 16, api);
              enemies.damageEnemy(e, 52, b.x, b.y, 175, api, {
                colorHex: '#FF8C24', depth: depth + 1, arena, fromPowderBarrel: true,
              });
            }
          }
          if (enemies.notifyPowderBarrelExplosion) {
            enemies.notifyPowderBarrelExplosion(b.x, b.y, api);
          }
        }
        if (depth + 1 <= MAX_CHAIN_DEPTH) {
          triggerPowderAt(b.x, b.y, bRad, arena, enemies, depth + 1);
        }
      }
    }
  }

  function hasYellowInSnap(pr) {
    if (!pr) return false;
    const isY = (snap) => snap && (snap.id === 'yellow' || snap.id === 'yellow_lv2' || snap.id === 'yellow_lv3' || snap.id === 'amber' || snap.id === 'lime' || snap.id === 'turquoise' || snap.id === 'prismatic');
    return Boolean(isY(pr.coreSnap) || isY(pr.ringSnap) || isY(pr.sparkSnap));
  }

  function popLanternStand(stand, enemies, playerRef) {
    if (!stand || !stand.alive) return;
    stand.alive = false;
    const rad = 58;
    spawnBurst(stand.x, stand.y - 10, stand.color, '#FFFFFF', 26, 175, 0.48, rad);
    spawnFloorFlash(stand.x, stand.y, rad * 1.45, stand.color, 0.36);
    spawnFloatingText(stand.x, stand.y - 24, 'POP!', '#FFE885', true);
    addShake(3.8, 0.14);
    FireworkSynth.playLanternPop(stand.x);
    if (enemies) {
      for (let j = 0; j < enemies.list.length; j++) {
        const e = enemies.list[j];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - stand.x, e.y - stand.y) <= rad + e.radius) {
          enemies.damageEnemy(e, 34, stand.x, stand.y, 130, api, {
            colorHex: stand.color, depth: 1, player: playerRef, arena: activeArenaRef,
          });
        }
      }
      if (enemies.notifyLanternPopped) {
        enemies.notifyLanternPopped(stand.x, stand.y, api, playerRef);
      }
    }
  }

  function detonateProjectile(pr, enemies, isAirburst = false) {
    pr.active = false;
    const isMortar = pr.kind === 'mortar';
    const isCandle = pr.kind === 'romancandle';
    const isSplitChild = Boolean(pr.isSplitChild);
    const isSub = pr.kind === 'crossette' || pr.kind === 'shard' || (pr.isSubShot && !isSplitChild);
    const useSecondaryAudio = pr.kind === 'crossette' || pr.kind === 'shard' || pr.isSubShot;

    const core = pr.coreSnap;
    const ring = pr.ringSnap;
    const sparks = pr.sparkSnap;
    const mods = pr.modsSnap;
    const playerRef = pr.playerRef || null;
    const maxD = getEffectiveMaxDepth(playerRef);
    const extStacks = (playerRef && playerRef.passives && playerRef.passives.extended_fuse) || 0;
    const airburstBonus = isAirburst && !isSub && extStacks > 0 ? (1 + extStacks * 0.15) : 1.0;
    const effBlastRadius = pr.blastRadius * airburstBonus;

    const coreColor = pr.isPrismatic ? getPrismaticHex(Math.random() * 8) : (core ? core.hex : pr.color);
    const coreInner = core ? core.coreHex : pr.coreColor;
    if (useSecondaryAudio) {
      FireworkSynth.playSecondaryBurst(pr.x, pr.subKind || pr.kind);
    } else {
      FireworkSynth.playFireworkBurst({
        worldX: pr.x,
        magicKind: pr.kind,
        coreId: core ? core.id : null,
        ringId: ring ? ring.id : null,
        sparksId: sparks ? sparks.id : null,
        isSub: false,
        isOverclocked: Boolean(pr.isOverclocked),
        isCrit: Boolean(core && core.id === 'magenta'),
        isBoss: Boolean(pr.isConvergence),
      });
    }
    const isMagentaCrit = core && core.id === 'magenta';
    const chrysBonus = mods && mods.chrysanthemum ? 1 + mods.chrysanthemum * 0.22 : 1;
    const projAddBonus = pr.additiveBonus || 0;
    const projProcCoeff = Number.isFinite(pr.procCoeff) ? pr.procCoeff : 1.0;

    // Detonate nearby Black Powder Kegs!
    for (let ki = 0; ki < MAX_KEGS; ki++) {
      const k = kegs[ki];
      if (k.active && !k.detonated && Math.hypot(k.x - pr.x, k.y - pr.y) <= pr.blastRadius + k.radius) {
        detonateKeg(k, pr, enemies);
      }
    }

    // Interactive Biome Detonation Triggers!
    if (activeArenaRef && activeArenaRef.features) {
      // Palace Courtyard: Paper Lantern Stands
      if (activeArenaRef.biomeId === 'palace_courtyard') {
        const stands = activeArenaRef.features.lanternStands || [];
        for (let si = 0; si < stands.length; si++) {
          const st = stands[si];
          if (st.alive && Math.hypot(st.x - pr.x, st.y - pr.y) <= pr.blastRadius + st.radius) {
            popLanternStand(st, enemies, playerRef);
          }
        }
      }
      // Sunken Gardens: Yellow hits electrify connected Water Pool for 0.6s!
      if (activeArenaRef.biomeId === 'sunken_gardens' && hasYellowInSnap(pr) && enemies && enemies.electrifyWaterPool) {
        const pool = isPointInWater(activeArenaRef, pr.x, pr.y);
        if (pool) {
          enemies.electrifyWaterPool(pool, activeArenaRef, api, playerRef, Math.max(12, Math.round(pr.damage * 0.6)));
        }
      }
      // Powder Arsenal: Chain-detonate barrels & ignite oil puddles!
      if (activeArenaRef.biomeId === 'powder_arsenal') {
        triggerPowderAt(pr.x, pr.y, pr.blastRadius, activeArenaRef, enemies, pr.chainDepth || 0);
      }
    }

    // ------------------------------------------------------------------
    // SEQUENTIAL 3-LAYER VISUAL SPECTACLE (Matching Concept Art!)
    // ------------------------------------------------------------------
    // 1. FIRST — RING (Outer Swirling Energy Wave if equipped)
    if (ring && !isSub) {
      const ringRad = effBlastRadius * 1.18 * chrysBonus;
      spawnRing(pr.x, pr.y, ringRad, ring.hex, 0.36);
      spawnFloorFlash(pr.x, pr.y, ringRad * 1.55, ring.hex, 0.42);
      applyLayerEffect(ring, pr.x, pr.y, ringRad, pr.damage, enemies, pr.chainDepth, true, playerRef, false, projAddBonus);
    }

    // 2. CORE — Intense White-Hot Flash (softened on secondary sub-explosions!) + Saturated Neon Blast
    const count = isSub ? 10 : isMortar ? 28 : isCandle ? 14 : 22;
    const spd = isSub ? 118 : isMortar ? 195 : isCandle ? 126 : 165;
    const life = isSub ? 0.28 : isMortar ? 0.58 : isCandle ? 0.32 : 0.46;

    spawnBurst(pr.x, pr.y, coreColor, coreInner, count, spd, life, effBlastRadius, isSplitChild ? 0.78 : isSub ? 0.55 : 1.0);
    spawnFloorFlash(pr.x, pr.y, effBlastRadius * 1.85, coreColor, isMortar ? 0.48 : isSub ? 0.22 : 0.34);
    if (!isCandle && !isSub) {
      spawnScorch(pr.x, pr.y, isMortar ? effBlastRadius * 0.46 : effBlastRadius * 0.34, coreColor, 3.5);
    }
    addShake(isSub ? 1.1 : isMortar ? 5.2 : isCandle ? 1.8 : 3.0, isMortar ? 0.18 : 0.09);

    // Core AoE damage + Magenta Critical Implosion pull & 1.75x crit!
    if (enemies) {
      if (isMagentaCrit) {
        enemies.pullEnemiesToward(pr.x, pr.y, effBlastRadius + 46, 220, 0.18);
      }
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        const dist = Math.hypot(e.x - pr.x, e.y - pr.y);
        if (dist <= effBlastRadius + e.radius) {
          enemies.damageEnemy(e, pr.damage, pr.x, pr.y, isMagentaCrit ? 40 : pr.knockback, api, {
            isCrit: isMagentaCrit,
            colorHex: coreColor,
            depth: pr.chainDepth,
            player: playerRef,
            additiveBonus: projAddBonus,
            procCoeff: projProcCoeff,
          });
        }
      }
    }

    // Passive: Heavy Shell Casing — primary projectile impact creates secondary AoE concussion blast!
    const heavyStacks = (playerRef && playerRef.passives && playerRef.passives.heavy_shell_casing) || 0;
    if (!isSub && heavyStacks > 0 && enemies && pr.chainDepth < maxD) {
      const concRad = 40 + heavyStacks * 10;
      const concDmg = Math.max(6, Math.round(pr.damage * 0.35));
      spawnRing(pr.x, pr.y, concRad, '#D6A456', 0.24);
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= concRad + e.radius) {
          enemies.damageEnemy(e, concDmg, pr.x, pr.y, 125, api, {
            colorHex: '#D6A456',
            depth: pr.chainDepth + 1,
            player: playerRef,
            additiveBonus: projAddBonus,
            procCoeff: 0.3,
            silentNumber: true,
          });
        }
      }
    }

    if (core && !isSub) {
      applyLayerEffect(core, pr.x, pr.y, effBlastRadius, pr.damage, enemies, pr.chainDepth, false, playerRef, false, projAddBonus);
    }

    // Curse: Prism Overload triggers +1 extra random color effect per shot!
    const prismStacks = (playerRef && playerRef.cursed && playerRef.cursed.prism_overload) || 0;
    if (prismStacks > 0 && !isSub && pr.chainDepth < maxD) {
      const rPool = ['red', 'yellow', 'blue', 'orange', 'green', 'violet'];
      const pick = rPool[Math.floor(Math.random() * rPool.length)];
      applyLayerEffect(
        { id: pick, hex: getPrismaticHex(Math.random() * 8), coreHex: '#FFFFFF', potencyMult: 1.0 },
        pr.x, pr.y, effBlastRadius, pr.damage, enemies, pr.chainDepth + 1, false, playerRef, false, projAddBonus
      );
    }

    // 3. AFTER-BURST — SPARKS (Fast tapered glowing spark streaks + status effect)
    if (sparks && !isSub) {
      const sparkCount = isMortar ? 14 : 9;
      for (let i = 0; i < sparkCount; i++) {
        const a = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.25;
        const sp = 148 + Math.random() * 88;
        spawnStreak(pr.x, pr.y, Math.cos(a) * sp, Math.sin(a) * sp, i % 3 === 0 ? '#FFFFFF' : sparks.hex, 0.38 + Math.random() * 0.2, 2.0, 44, 0.91);
      }
      applyLayerEffect(sparks, pr.x, pr.y, effBlastRadius * 1.1, pr.damage, enemies, pr.chainDepth, false, playerRef, true, projAddBonus);
    }

    // 4. Shape Modifiers (all 8 Shapes!)
    if (mods && !isSub) {
      triggerShapeModifiers({ ...pr, blastRadius: effBlastRadius }, pr.x, pr.y, coreColor, coreInner, mods, enemies, false);
    }

    // 4b. Direction modifier: Mortar + Piercing Fuse fires forward piercing fuse-shards on impact
    if (isMortar && !isSub && (pr.piercesLeft || 0) > 0 && pr.chainDepth < maxD) {
      const shardCount = Math.min(4, pr.piercesLeft);
      const baseA = Number.isFinite(pr.angle) ? pr.angle : 0;
      const spreadStep = shardCount === 1 ? 0 : 0.24;
      for (let s = 0; s < shardCount; s++) {
        const a = baseA + (s - (shardCount - 1) / 2) * spreadStep;
        const sh = acquireProjectile();
        sh.active = true;
        sh.kind = 'shard';
        sh.x = pr.x;
        sh.y = pr.y;
        sh.px = pr.x;
        sh.py = pr.y;
        sh.vx = Math.cos(a) * 320;
        sh.vy = Math.sin(a) * 320;
        sh.angle = a;
        sh.z = 0;
        sh.radius = 3.5;
        sh.blastRadius = 16;
        sh.damage = Math.max(8, Math.round(pr.damage * 0.45));
        sh.knockback = 60;
        sh.color = '#39C5FF';
        sh.coreColor = '#FFFFFF';
        sh.baseLife = 0.42;
        sh.life = 0.42;
        sh.piercesLeft = 2;
        sh.additiveBonus = projAddBonus;
        sh.procCoeff = 0.4;
        sh.chainDepth = pr.chainDepth + 1;
        sh.hitIds = new Set();
        sh.playerRef = playerRef;
        sh.isSubShot = true;
        sh.subKind = 'piercing_fuse';
      }
    }

    // Passive: Echo Powder (25% + 20%/extra stack chance CORE re-detonates 0.3s later — clover luck!)
    const echoStacks = (playerRef && playerRef.passives && playerRef.passives.echo_powder) || 0;
    const cloverStacks = (playerRef && playerRef.passives && playerRef.passives.spark_clover) || 0;
    if (!pr.isEcho && !isSub && echoStacks > 0 && pr.chainDepth < maxD) {
      const echoChance = Math.min(0.95, (0.25 + (echoStacks - 1) * 0.20) * getProcChanceMult(playerRef));
      if (rollProcChance(echoChance, cloverStacks)) {
        const ex = pr.x;
        const ey = pr.y;
        const er = effBlastRadius * 0.92;
        const ed = Math.round(pr.damage * 0.8);
        const eDepth = pr.chainDepth + 1;
        queueDelayedEvent(0.3, () => {
          spawnBurst(ex, ey, coreColor, '#FFFFFF', 18, 155, 0.38, er);
          spawnRing(ex, ey, er * 1.25, '#B84DFF', 0.28);
          spawnFloorFlash(ex, ey, er * 1.5, coreColor, 0.28);
          if (enemies) {
            for (let j = 0; j < enemies.list.length; j++) {
              const e = enemies.list[j];
              if (!e.alive || e.spawning) continue;
              if (Math.hypot(e.x - ex, e.y - ey) <= er + e.radius) {
                enemies.damageEnemy(e, ed, ex, ey, 95, api, {
                  colorHex: coreColor,
                  depth: eDepth,
                  player: playerRef,
                });
              }
            }
          }
        });
      }
    }

    // Legendary Passive: Grand Convergence (every 5 blasts, -1/extra stack, min 2 -> automated 3-layer mortar!)
    const convStacks = (playerRef && playerRef.passives && playerRef.passives.grand_convergence) || 0;
    if (!pr.isConvergence && !isSub && convStacks > 0 && playerRef && enemies) {
      playerRef.roomDetonations = (playerRef.roomDetonations || 0) + 1;
      const interval = Math.max(2, 5 - (convStacks - 1));
      if (playerRef.roomDetonations % interval === 0) {
        const target = enemies.findHighestHpEnemy && enemies.findHighestHpEnemy();
        if (target) {
          spawnMiniMortar(playerRef, target.x, FLOOR_MIN_Y + 4, target.x, target.y, 58, true, true);
          spawnRing(target.x, target.y, 34, '#00F5D4', 0.35);
        }
      }
    }
  }

  function clearProjectiles() {
    for (let i = 0; i < MAX_PROJECTILES; i++) projectiles[i].active = false;
    for (let i = 0; i < MAX_ZONES; i++) zones[i].active = false;
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) lightningArcs[i].active = false;
    for (let i = 0; i < MAX_LASER_RAYS; i++) laserRays[i].active = false;
    for (let i = 0; i < MAX_TURRETS; i++) turrets[i].active = false;
    for (let i = 0; i < MAX_KEGS; i++) kegs[i].active = false;
    for (let i = 0; i < MAX_DECOYS; i++) decoys[i].active = false;
    for (let i = 0; i < MAX_SATURN_RINGS; i++) saturnRings[i].active = false;
    for (let i = 0; i < MAX_SINGULARITIES; i++) singularities[i].active = false;
    for (let i = 0; i < MAX_STARFALLS; i++) starfalls[i].active = false;
    for (let i = 0; i < MAX_CHAOS_STRIKES; i++) chaosStrikes[i].active = false;
    delayedEvents.length = 0;
  }

  function clearRoomEffects() {
    for (let i = 0; i < MAX_SCORCH; i++) scorches[i].active = false;
    for (let i = 0; i < MAX_FLOOR_FLASHES; i++) floorFlashes[i].active = false;
    for (let i = 0; i < MAX_SPLATTERS; i++) splatters[i].active = false;
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) floatingTexts[i].active = false;
  }

  function clearAll() {
    clearProjectiles();
    clearRoomEffects();
    for (let i = 0; i < MAX_PARTICLES; i++) particles[i].active = false;
    shakeTimer = 0;
    shakeIntensity = 0;
    hitstopTimer = 0;
  }

  function update(dt, arena, enemies) {
    activeArenaRef = arena || null;
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer === 0) shakeIntensity = 0;
    }

    // Tick interactive biome hazard timers
    if (arena && arena.pillars) {
      for (let i = 0; i < arena.pillars.length; i++) {
        if (arena.pillars[i].flashTimer > 0) arena.pillars[i].flashTimer = Math.max(0, arena.pillars[i].flashTimer - dt);
      }
    }
    if (arena && arena.features) {
      // Sunken Gardens: electrified water pools tick shock visuals
      if (arena.biomeId === 'sunken_gardens') {
        const pools = arena.features.waterPools || [];
        for (let i = 0; i < pools.length; i++) {
          const p = pools[i];
          if (p.electrifiedTimer > 0) {
            p.electrifiedTimer = Math.max(0, p.electrifiedTimer - dt);
            p.shockTickTimer -= dt;
            if (p.shockTickTimer <= 0 && enemies) {
              p.shockTickTimer = 0.2;
              for (let j = 0; j < enemies.list.length; j++) {
                const e = enemies.list[j];
                if (e.alive && !e.spawning && isPointInWater(arena, e.x, e.y) === p) {
                  spawnLightningArc(p.x + (Math.random() - 0.5) * p.rx, p.y + (Math.random() - 0.5) * p.ry, e.x, e.y, '#00F5FF');
                }
              }
            }
          }
        }
      }
      // Powder Arsenal: ignited oil puddles burn enemies for 2.5s
      if (arena.biomeId === 'powder_arsenal') {
        const oils = arena.features.oilPuddles || [];
        for (let i = 0; i < oils.length; i++) {
          const o = oils[i];
          if (o.ignitedTimer > 0) {
            o.ignitedTimer = Math.max(0, o.ignitedTimer - dt);
            o.tickTimer -= dt;
            if (o.tickTimer <= 0 && enemies) {
              o.tickTimer = 0.35;
              for (let j = 0; j < enemies.list.length; j++) {
                const e = enemies.list[j];
                if (!e.alive || e.spawning) continue;
                if (isPointInOil(arena, e.x, e.y) === o) {
                  enemies.applyStatus(e, 'burn', 2.0, 14, api);
                  enemies.damageEnemy(e, 9, o.x, o.y, 0, api, {
                    colorHex: '#FF8C24', depth: MAX_CHAIN_DEPTH, arena,
                  });
                }
              }
            }
          }
        }
      }
      // Cinder Foundry: deterministic Thermal Grates (4.0s dormant -> 1.4s warning -> 2.6s active)
      if (arena.biomeId === 'cinder_foundry') {
        const grates = arena.features.thermalGrates || [];
        for (let i = 0; i < grates.length; i++) {
          const g = grates[i];
          const prevState = g.state;
          g.cycleTimer = (g.cycleTimer + dt) % 8.0;
          g.state = getThermalGrateState(g.cycleTimer);
          if (prevState !== 'active' && g.state === 'active') {
            FireworkSynth.playGrateFlare(g.cx);
          }
          if (g.state === 'active' && enemies) {
            g.tickTimer -= dt;
            if (g.tickTimer <= 0) {
              g.tickTimer = 0.25; // 7 dmg * 4 ticks/s = 28 dmg/s rapid Burn!
              for (let j = 0; j < enemies.list.length; j++) {
                const e = enemies.list[j];
                if (!e.alive || e.spawning) continue;
                if (pointInRectArea(e.x, e.y, g)) {
                  enemies.applyStatus(e, 'burn', 2.2, 18, api);
                  enemies.damageEnemy(e, 7, g.cx, g.cy, 0, api, {
                    colorHex: '#FF5E3A', depth: MAX_CHAIN_DEPTH, arena,
                  });
                }
              }
            }
          }
        }
      }
    }

    // Process capped delayed action queue (Echo Powder, Grand Finale mortars, Infinite Encore)
    for (let i = delayedEvents.length - 1; i >= 0; i--) {
      delayedEvents[i].timer -= dt;
      if (delayedEvents[i].timer <= 0) {
        const fn = delayedEvents[i].fn;
        delayedEvents.splice(i, 1);
        fn();
      }
    }

    // Update Pinwheel Turrets (Active)
    for (let i = 0; i < MAX_TURRETS; i++) {
      const t = turrets[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) { t.active = false; continue; }
      t.angle += dt * 7.8;
      t.fireTimer -= dt;
      if (t.fireTimer <= 0) {
        t.fireTimer = 0.14;
        for (let arm = 0; arm < 2; arm++) {
          const a = t.angle + arm * Math.PI;
          const pr = acquireProjectile();
          pr.active = true;
          pr.kind = 'romancandle';
          pr.x = t.x + Math.cos(a) * 10;
          pr.y = t.y + Math.sin(a) * 10;
          pr.px = pr.x;
          pr.py = pr.y;
          pr.vx = Math.cos(a) * 265;
          pr.vy = Math.sin(a) * 265;
          pr.angle = a;
          pr.z = 0;
          pr.radius = 4;
          pr.blastRadius = 24;
          pr.damage = Math.round(14 * getDamageMult(t.playerRef));
          pr.knockback = 60;
          pr.color = arm === 0 ? t.color : t.sparkColor;
          pr.coreColor = '#FFFFFF';
          pr.life = 0.72;
          pr.trailTimer = 0;
          pr.ignoresWalls = false;
          pr.bouncesLeft = 0;
          pr.bounceCount = 0;
          pr.piercesLeft = 0;
          pr.pierceCount = 0;
          pr.additiveBonus = 0;
          pr.procCoeff = 0.45;
          pr.spiralRate = 0;
          pr.seekerRate = 0;
          pr.chainDepth = 1;
          pr.hitIds = null;
          pr.coreSnap = t.playerRef ? resolveLayerColor('core', t.playerRef.sigil.core, 0) : null;
          pr.ringSnap = null;
          pr.sparkSnap = null;
          pr.modsSnap = null;
          pr.playerRef = t.playerRef;
          pr.isPrismatic = false;
          pr.isOverclocked = false;
          pr.isEcho = false;
          pr.isConvergence = false;
          pr.isSparkHit = false;
        }
      }
    }

    // Update Black Powder Kegs (Active)
    for (let i = 0; i < MAX_KEGS; i++) {
      const k = kegs[i];
      if (!k.active) continue;
      k.life -= dt;
      if (k.life <= 0) { k.active = false; continue; }
      if (k.elapsed < k.flightTime) {
        k.elapsed += dt;
        const p = Math.min(1, k.elapsed / k.flightTime);
        k.x = k.startX + (k.targetX - k.startX) * p;
        k.y = k.startY + (k.targetY - k.startY) * p;
        k.z = Math.sin(p * Math.PI) * 38;
      } else {
        k.z = 0;
      }
    }

    // Update projectiles
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = projectiles[i];
      if (!pr.active) continue;

      pr.px = pr.x;
      pr.py = pr.y - pr.z;

      if (pr.kind === 'mortar') {
        const safeFlight = Math.max(0.05, pr.flightTime || 0.56);
        pr.elapsed += dt;
        const t = Math.min(1, pr.elapsed / safeFlight);

        // Direction modifier: Seeker Tail gently leads mortar target toward nearest foe near landing zone
        if (pr.seekerRate > 0 && enemies && !pr.boomerangReturning) {
          const seekRange = 115 + Math.min(90, pr.seekerRate * 10);
          const target = enemies.findNearest(pr.targetX, pr.targetY, seekRange, null);
          if (target) {
            const dxT = target.x - pr.targetX;
            const dyT = target.y - pr.targetY;
            const dT = Math.hypot(dxT, dyT);
            if (dT > 1) {
              const step = Math.min(dT, (46 + pr.seekerRate * 18) * dt);
              pr.targetX = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, pr.targetX + (dxT / dT) * step));
              pr.targetY = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, pr.targetY + (dyT / dT) * step));
            }
          }
        }

        const fdx = pr.targetX - pr.startX;
        const fdy = pr.targetY - pr.startY;
        const fDist = Math.hypot(fdx, fdy);
        const flightAngle = fDist > 0.01 ? Math.atan2(fdy, fdx) : (Number.isFinite(pr.angle) ? pr.angle : 0);
        pr.angle = flightAngle;

        // Direction modifier: Orbital Spiral adds a gentle lateral curve that cleanly returns to target at t=1
        let curveX = 0;
        let curveY = 0;
        if (pr.spiralRate > 0) {
          const spiralAmp = Math.min(24, pr.spiralRate * 5.0);
          const offsetMag = Math.sin(t * Math.PI * 2) * spiralAmp;
          curveX = -Math.sin(flightAngle) * offsetMag;
          curveY = Math.cos(flightAngle) * offsetMag;
        }

        pr.x = pr.startX + fdx * t + curveX;
        pr.y = pr.startY + fdy * t + curveY;
        const startZ = Number.isFinite(pr.startZ) ? pr.startZ : 0;
        pr.z = Math.max(0, startZ * (1 - t) + Math.sin(t * Math.PI) * pr.arcHeight);

        // Direction modifier: Twin-Tail Split (split_volley) splits arcing mortar cleanly at mid-arc apex!
        if (pr.splitPending && !pr.hasSplit && t >= 0.48) {
          pr.splitPending = false;
          pr.hasSplit = true;
          const maxD = getEffectiveMaxDepth(pr.playerRef);
          if ((pr.chainDepth || 0) < maxD) {
            const splitCount = Math.min(5, 2 + ((pr.splitStacks || 1) - 1));
            const halfSpread = Math.min(56, 42 + Math.max(0, splitCount - 2) * 6);
            const perpX = -Math.sin(flightAngle);
            const perpY = Math.cos(flightAngle);
            const childFlight = Math.max(0.24, safeFlight * (1 - t) * 1.15);
            const childStartX = pr.x;
            const childStartY = pr.y;
            const childStartZ = pr.z;
            const childDmg = Math.max(6, Math.round(pr.damage * 0.58));

            for (let s = 0; s < splitCount; s++) {
              const frac = splitCount === 1 ? 0 : (s / (splitCount - 1)) * 2 - 1;
              const perpOffset = frac * halfSpread;
              const tx = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, pr.targetX + perpX * perpOffset));
              const ty = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, pr.targetY + perpY * perpOffset));
              const child = acquireProjectile();
              Object.assign(child, pr, {
                active: true,
                kind: 'mortar',
                x: childStartX,
                y: childStartY,
                px: childStartX,
                py: childStartY - childStartZ,
                startX: childStartX,
                startY: childStartY,
                targetX: tx,
                targetY: ty,
                elapsed: 0,
                flightTime: childFlight,
                arcHeight: 26,
                startZ: childStartZ,
                z: childStartZ,
                life: childFlight + 0.1,
                angle: Math.hypot(tx - childStartX, ty - childStartY) > 0.01
                  ? Math.atan2(ty - childStartY, tx - childStartX)
                  : flightAngle,
                radius: Math.max(4, pr.radius * 0.86),
                blastRadius: pr.blastRadius * 0.92,
                damage: childDmg,
                procCoeff: 0.5,
                spiralRate: 0,
                splitPending: false,
                splitStacks: 0,
                hasSplit: true,
                boomerangStacks: 0,
                boomerangReturning: false,
                hitIds: null,
                modsSnap: pr.modsSnap ? { ...pr.modsSnap } : null,
                coreSnap: pr.coreSnap ? { ...pr.coreSnap } : null,
                ringSnap: pr.ringSnap ? { ...pr.ringSnap } : null,
                sparkSnap: pr.sparkSnap ? { ...pr.sparkSnap } : null,
                chainDepth: (pr.chainDepth || 0) + 1,
                isSplitChild: true,
                isSubShot: true,
                subKind: 'split_volley',
              });
            }

            FireworkSynth.playSecondaryBurst(pr.x, 'split_volley');
            spawnBurst(pr.x, pr.y - pr.z, '#FF9EED', '#FFFFFF', 8, 95, 0.18, 14, 0.55);
            pr.active = false;
            continue;
          }
        }

        pr.trailTimer -= dt;
        if (pr.trailTimer <= 0) {
          pr.trailTimer = 0.022;
          spawnStreak(
            pr.x + (Math.random() - 0.5) * 3,
            pr.y - pr.z + (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 28,
            (Math.random() - 0.5) * 24 + 18,
            Math.random() < 0.35 ? '#ffffff' : pr.coreColor,
            0.24,
            1.6,
            40,
            0.92
          );
        }

        if (t >= 1) {
          const landX = Math.max(FLOOR_MIN_X + 10, Math.min(FLOOR_MAX_X - 10, pr.targetX));
          const landY = Math.max(FLOOR_MIN_Y + 10, Math.min(FLOOR_MAX_Y - 10, pr.targetY));
          const bouncesBefore = pr.bouncesLeft || 0;
          const bounceCountBefore = pr.bounceCount || 0;
          const boomStacksBefore = pr.boomerangStacks || 0;
          const boomReturningBefore = Boolean(pr.boomerangReturning);
          const snapCopy = {
            damage: pr.damage,
            blastRadius: pr.blastRadius,
            radius: pr.radius,
            knockback: pr.knockback,
            additiveBonus: pr.additiveBonus || 0,
            color: pr.color,
            coreColor: pr.coreColor,
            arcHeight: pr.arcHeight,
            flightTime: safeFlight,
            chainDepth: pr.chainDepth || 0,
            seekerRate: pr.seekerRate || 0,
            playerRef: pr.playerRef,
            isPrismatic: pr.isPrismatic,
            isOverclocked: pr.isOverclocked,
            modsSnap: pr.modsSnap ? { ...pr.modsSnap } : null,
            coreSnap: pr.coreSnap ? { ...pr.coreSnap } : null,
            ringSnap: pr.ringSnap ? { ...pr.ringSnap } : null,
            sparkSnap: pr.sparkSnap ? { ...pr.sparkSnap } : null,
          };

          pr.x = landX;
          pr.y = landY;
          pr.z = 0;
          detonateProjectile(pr, enemies);

          // Direction modifier: Ricochet skip-bounces mortar forward (+25% dmg per bounce, never re-splits)
          if (bouncesBefore > 0) {
            const skipDist = 72;
            let vxDir = Math.cos(flightAngle);
            let vyDir = Math.sin(flightAngle);
            let bx = landX + vxDir * skipDist;
            let by = landY + vyDir * skipDist;
            if (arena && isPointBlocked(arena, bx, by, snapCopy.radius * 0.65)) {
              const blockX = isPointBlocked(arena, bx, landY, snapCopy.radius * 0.65);
              const blockY = isPointBlocked(arena, landX, by, snapCopy.radius * 0.65);
              if (blockX) vxDir = -vxDir;
              if (blockY) vyDir = -vyDir;
              if (!blockX && !blockY) {
                vxDir = -vxDir;
                vyDir = -vyDir;
              }
              bx = landX + vxDir * skipDist;
              by = landY + vyDir * skipDist;
            }
            bx = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, bx));
            by = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, by));
            const skipFlight = Math.max(0.24, Math.min(0.36, snapCopy.flightTime * 0.58));
            const bounce = acquireProjectile();
            bounce.active = true;
            bounce.kind = 'mortar';
            bounce.x = landX;
            bounce.y = landY;
            bounce.px = landX;
            bounce.py = landY;
            bounce.startX = landX;
            bounce.startY = landY;
            bounce.targetX = bx;
            bounce.targetY = by;
            bounce.angle = Math.atan2(by - landY, bx - landX);
            bounce.elapsed = 0;
            bounce.flightTime = skipFlight;
            bounce.arcHeight = Math.max(24, Math.min(42, snapCopy.arcHeight * 0.45));
            bounce.startZ = 0;
            bounce.z = 0;
            bounce.radius = Math.max(4, snapCopy.radius * 0.92);
            bounce.blastRadius = snapCopy.blastRadius;
            bounce.damage = Math.max(8, Math.round(snapCopy.damage * 1.25));
            bounce.additiveBonus = snapCopy.additiveBonus;
            bounce.procCoeff = 0.6;
            bounce.knockback = snapCopy.knockback;
            bounce.color = snapCopy.color;
            bounce.coreColor = snapCopy.coreColor;
            bounce.life = skipFlight + 0.1;
            bounce.trailTimer = 0;
            bounce.ignoresWalls = true;
            bounce.bouncesLeft = bouncesBefore - 1;
            bounce.bounceCount = bounceCountBefore + 1;
            bounce.piercesLeft = 0;
            bounce.pierceCount = 0;
            bounce.spiralRate = 0;
            bounce.seekerRate = snapCopy.seekerRate;
            bounce.chainDepth = snapCopy.chainDepth;
            bounce.hitIds = null;
            bounce.coreSnap = snapCopy.coreSnap;
            bounce.ringSnap = snapCopy.ringSnap;
            bounce.sparkSnap = snapCopy.sparkSnap;
            bounce.modsSnap = snapCopy.modsSnap;
            bounce.playerRef = snapCopy.playerRef;
            bounce.isPrismatic = snapCopy.isPrismatic;
            bounce.isOverclocked = snapCopy.isOverclocked;
            bounce.isEcho = false;
            bounce.isConvergence = false;
            bounce.isSparkHit = false;
            bounce.boomerangStacks = boomStacksBefore;
            bounce.boomerangReturning = boomReturningBefore;
            bounce.splitPending = false;
            bounce.splitStacks = 0;
            bounce.hasSplit = true;
            bounce.isSplitChild = true;
            bounce.isSubShot = true;
            bounce.subKind = 'ricochet';
            spawnBurst(landX, landY, '#FFE042', '#FFFFFF', 6, 85, 0.16, 12, 0.5);
          } else if (boomStacksBefore > 0 && !boomReturningBefore && snapCopy.playerRef && snapCopy.playerRef.alive) {
            // Direction modifier: Boomerang Fuse lobs one return arc back toward the wizard!
            const retX = Math.max(FLOOR_MIN_X + 12, Math.min(FLOOR_MAX_X - 12, snapCopy.playerRef.x));
            const retY = Math.max(FLOOR_MIN_Y + 12, Math.min(FLOOR_MAX_Y - 12, snapCopy.playerRef.y));
            const retFlight = 0.44;
            const ret = acquireProjectile();
            ret.active = true;
            ret.kind = 'mortar';
            ret.x = landX;
            ret.y = landY;
            ret.px = landX;
            ret.py = landY;
            ret.startX = landX;
            ret.startY = landY;
            ret.targetX = retX;
            ret.targetY = retY;
            ret.angle = Math.atan2(retY - landY, retX - landX);
            ret.elapsed = 0;
            ret.flightTime = retFlight;
            ret.arcHeight = 46;
            ret.startZ = 0;
            ret.z = 0;
            ret.radius = Math.max(4, snapCopy.radius * 0.92);
            ret.blastRadius = snapCopy.blastRadius * 0.92;
            ret.damage = Math.max(8, Math.round(snapCopy.damage * (1 + boomStacksBefore * 0.25)));
            ret.additiveBonus = snapCopy.additiveBonus;
            ret.procCoeff = 0.55;
            ret.knockback = snapCopy.knockback;
            ret.color = '#45F5FF';
            ret.coreColor = '#FFFFFF';
            ret.life = retFlight + 0.1;
            ret.trailTimer = 0;
            ret.ignoresWalls = true;
            ret.bouncesLeft = 0;
            ret.bounceCount = 0;
            ret.piercesLeft = 0;
            ret.pierceCount = 0;
            ret.spiralRate = 0;
            ret.seekerRate = 0;
            ret.chainDepth = snapCopy.chainDepth;
            ret.hitIds = null;
            ret.coreSnap = snapCopy.coreSnap;
            ret.ringSnap = snapCopy.ringSnap;
            ret.sparkSnap = snapCopy.sparkSnap;
            ret.modsSnap = snapCopy.modsSnap;
            ret.playerRef = snapCopy.playerRef;
            ret.isPrismatic = snapCopy.isPrismatic;
            ret.isOverclocked = false;
            ret.isEcho = false;
            ret.isConvergence = false;
            ret.isSparkHit = false;
            ret.boomerangStacks = boomStacksBefore;
            ret.boomerangReturning = true;
            ret.splitPending = false;
            ret.splitStacks = 0;
            ret.hasSplit = true;
            ret.isSplitChild = true;
            ret.isSubShot = true;
            ret.subKind = 'boomerang';
          }
        }
        continue;
      }

      pr.life -= dt;
      if (pr.life <= 0) {
        if (pr.kind === 'shard') pr.active = false;
        else detonateProjectile(pr, enemies, true); // mid-air airburst!
        continue;
      }

      // Direction modifier: Twin-Tail Split (split_volley) splits mid-flight into 2+ angled bolts!
      // Fixed synergy (v1.0.1): split children inherit ALL owned SHAPE, RING, and SPARKS effects,
      // set hasSplit=true so they NEVER infinitely re-split, and increment chainDepth for MAX_CHAIN_DEPTH safety.
      if (pr.splitPending && !pr.hasSplit && pr.baseLife > 0 && pr.life <= pr.baseLife * 0.56) {
        pr.splitPending = false;
        pr.hasSplit = true;
        const maxD = getEffectiveMaxDepth(pr.playerRef);
        if ((pr.chainDepth || 0) < maxD) {
          const splitCount = Math.min(5, 2 + ((pr.splitStacks || 1) - 1));
          const spd = Math.hypot(pr.vx, pr.vy) || 260;
          const step = 0.28;
          const childLife = Math.max(0.18, pr.life * 0.92);
          for (let s = 0; s < splitCount; s++) {
            const off = (s - (splitCount - 1) / 2) * step;
            const sa = pr.angle + off;
            const child = acquireProjectile();
            Object.assign(child, pr, {
              active: true,
              x: pr.x, y: pr.y, px: pr.x, py: pr.y,
              vx: Math.cos(sa) * spd, vy: Math.sin(sa) * spd, angle: sa,
              damage: Math.max(6, Math.round(pr.damage * 0.58)),
              procCoeff: 0.5,
              life: childLife,
              baseLife: Math.max(0.24, childLife),
              splitPending: false,
              splitStacks: 0,
              hasSplit: true,
              boomerangReturning: false,
              hitIds: (pr.piercesLeft > 0 || (pr.boomerangStacks || 0) > 0) ? new Set() : null,
              modsSnap: pr.modsSnap ? { ...pr.modsSnap } : null,
              coreSnap: pr.coreSnap ? { ...pr.coreSnap } : null,
              ringSnap: pr.ringSnap ? { ...pr.ringSnap } : null,
              sparkSnap: pr.sparkSnap ? { ...pr.sparkSnap } : null,
              chainDepth: (pr.chainDepth || 0) + 1,
              isSplitChild: true,
              isSubShot: true,
              subKind: 'split_volley',
            });
          }
          FireworkSynth.playSecondaryBurst(pr.x, 'split_volley');
          spawnBurst(pr.x, pr.y, '#FF9EED', '#FFFFFF', 6, 90, 0.16, 12, 0.5);
          pr.active = false;
          continue;
        }
      }

      // Direction modifier: Boomerang Fuse (boomerang_arc) curves back toward the wizard!
      if (pr.boomerangStacks > 0 && pr.baseLife > 0 && pr.playerRef && pr.playerRef.alive) {
        if (!pr.boomerangReturning && pr.life <= pr.baseLife * 0.55) {
          pr.boomerangReturning = true;
          pr.life = Math.max(pr.life, pr.baseLife * 0.52);
          if (pr.hitIds) pr.hitIds.clear();
          pr.piercesLeft = Math.max(pr.piercesLeft, 2);
          pr.damage = Math.round(pr.damage * (1 + pr.boomerangStacks * 0.25));
        }
        if (pr.boomerangReturning) {
          const desired = Math.atan2(pr.playerRef.y - pr.y, pr.playerRef.x - pr.x);
          let diff = desired - pr.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 9.2 * dt;
          pr.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
          const spd = Math.hypot(pr.vx, pr.vy) || 260;
          pr.vx = Math.cos(pr.angle) * spd;
          pr.vy = Math.sin(pr.angle) * spd;
          if (Math.hypot(pr.playerRef.x - pr.x, pr.playerRef.y - pr.y) <= 18) {
            detonateProjectile(pr, enemies, true);
            continue;
          }
        }
      }

      // Direction modifier: Orbital Spiral curve
      if (pr.spiralRate > 0) {
        const spd = Math.hypot(pr.vx, pr.vy);
        pr.angle += pr.spiralRate * dt;
        pr.vx = Math.cos(pr.angle) * spd;
        pr.vy = Math.sin(pr.angle) * spd;
      }

      // Direction modifier: Seeker Tail homing (250 logical px range for 960x580 arena!)
      if (pr.seekerRate > 0 && enemies) {
        const target = enemies.findNearest(pr.x, pr.y, 250, pr.hitIds);
        if (target) {
          const desired = Math.atan2(target.y - pr.y, target.x - pr.x);
          let diff = desired - pr.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = pr.seekerRate * dt;
          pr.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
          const spd = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(pr.angle) * spd;
          pr.vy = Math.sin(pr.angle) * spd;
        }
      }

      const nextX = pr.x + pr.vx * dt;
      const nextY = pr.y + pr.vy * dt;

      // Wall & pillar collision with Direction modifier: Ricochet + Prism Observatory crystal refraction!
      if (arena && isPointBlocked(arena, nextX, nextY, pr.radius * 0.65)) {
        const hitPil = getHitPillar(arena, nextX, nextY, pr.radius * 0.65);
        if (hitPil && hitPil.isPrism && (pr.prismBounces || 0) < 2) {
          hitPil.flashTimer = 0.16;
          pr.prismBounces = (pr.prismBounces || 0) + 1;
          FireworkSynth.playPrismPing(pr.x);
          const blockX = isPointBlocked(arena, nextX, pr.y, pr.radius * 0.65);
          const blockY = isPointBlocked(arena, pr.x, nextY, pr.radius * 0.65);
          if (blockX) pr.vx = -pr.vx;
          if (blockY) pr.vy = -pr.vy;
          if (!blockX && !blockY) { pr.vx = -pr.vx; pr.vy = -pr.vy; }
          pr.angle = Math.atan2(pr.vy, pr.vx);
          spawnBurst(pr.x, pr.y, '#5CE1FF', '#FFFFFF', 7, 110, 0.22, 14);
          // Refract / split into +1 bonus angled bolt (capped once per projectile to prevent infinite loops!)
          if ((pr.prismSplitCount || 0) < 1 && (pr.chainDepth || 0) < MAX_CHAIN_DEPTH) {
            pr.prismSplitCount = 1;
            const split = acquireProjectile();
            const sa = pr.angle + 0.36;
            const spd = Math.hypot(pr.vx, pr.vy);
            Object.assign(split, pr, {
              active: true,
              x: pr.x + Math.cos(sa) * 6,
              y: pr.y + Math.sin(sa) * 6,
              px: pr.x,
              py: pr.y,
              vx: Math.cos(sa) * spd,
              vy: Math.sin(sa) * spd,
              angle: sa,
              damage: Math.max(8, Math.round(pr.damage * 0.85)),
              life: Math.min(0.95, pr.life + 0.18),
              color: '#5CE1FF',
              coreColor: '#FFFFFF',
              hitIds: null,
              prismBounces: 2,
              prismSplitCount: 1,
              chainDepth: (pr.chainDepth || 0) + 1,
            });
          }
          continue;
        }
        if (pr.bouncesLeft > 0) {
          pr.bouncesLeft -= 1;
          pr.bounceCount = (pr.bounceCount || 0) + 1;
          // Bank-shot reward: +25% damage per bounce + modest +0.15s fuse bonus (capped cleanly!)
          pr.damage = Math.round(pr.damage * 1.25);
          const cap = Math.max(0.95, (pr.baseLife || 0.72) + 0.75);
          pr.life = Math.min(cap, pr.life + 0.15);
          const blockX = isPointBlocked(arena, nextX, pr.y, pr.radius * 0.65);
          const blockY = isPointBlocked(arena, pr.x, nextY, pr.radius * 0.65);
          if (blockX) pr.vx = -pr.vx;
          if (blockY) pr.vy = -pr.vy;
          if (!blockX && !blockY) {
            pr.vx = -pr.vx;
            pr.vy = -pr.vy;
          }
          pr.angle = Math.atan2(pr.vy, pr.vx);
          spawnBurst(pr.x, pr.y, '#FFE042', '#FFFFFF', 5, 80, 0.16, 10);
          continue;
        }
        if (pr.kind === 'shard') pr.active = false;
        else detonateProjectile(pr, enemies);
        continue;
      }

      pr.x = nextX;
      pr.y = nextY;

      // Tail sparks
      pr.trailTimer -= dt;
      if (pr.trailTimer <= 0) {
        pr.trailTimer = pr.kind === 'skyrocket' ? 0.018 : 0.028;
        spawnStreak(
          pr.x - Math.cos(pr.angle) * 5 + (Math.random() - 0.5) * 2,
          pr.y - Math.sin(pr.angle) * 5 + (Math.random() - 0.5) * 2,
          -pr.vx * 0.16 + (Math.random() - 0.5) * 42,
          -pr.vy * 0.16 + (Math.random() - 0.5) * 42,
          pr.isPrismatic ? getPrismaticHex(Math.random() * 8) : Math.random() < 0.35 ? '#ffe07d' : pr.color,
          pr.kind === 'skyrocket' ? 0.22 : 0.15,
          1.35,
          38,
          0.9
        );
      }

      // Check collision with interactive Courtyard Lantern Stands & Powder Barrels
      if (arena && arena.features) {
        if (arena.biomeId === 'palace_courtyard') {
          const stands = arena.features.lanternStands || [];
          let popped = false;
          for (let si = 0; si < stands.length; si++) {
            const st = stands[si];
            if (st.alive && Math.hypot(st.x - pr.x, st.y - pr.y) <= st.radius + pr.radius + 3) {
              popLanternStand(st, enemies, pr.playerRef);
              popped = true;
              break;
            }
          }
          if (popped && pr.piercesLeft <= 0) { pr.active = false; continue; }
        }
        if (arena.biomeId === 'powder_arsenal') {
          const barrels = arena.features.powderBarrels || [];
          let hitB = false;
          for (let bi = 0; bi < barrels.length; bi++) {
            const b = barrels[bi];
            if (b.alive && Math.hypot(b.x - pr.x, b.y - pr.y) <= b.radius + pr.radius + 3) {
              triggerPowderAt(b.x, b.y, b.radius + 4, arena, enemies, pr.chainDepth || 0);
              hitB = true;
              break;
            }
          }
          if (hitB) { pr.active = false; continue; }
        }
      }

      // Check collision with active Black Powder Kegs
      let hitKeg = false;
      for (let ki = 0; ki < MAX_KEGS; ki++) {
        const k = kegs[ki];
        if (!k.active || k.detonated) continue;
        if (Math.hypot(k.x - pr.x, k.y - pr.y) <= k.radius + pr.radius + 4) {
          detonateKeg(k, pr, enemies);
          pr.active = false;
          hitKeg = true;
          break;
        }
      }
      if (hitKeg) continue;

      // Enemy collision with Direction modifier: Piercing Fuse
      if (enemies) {
        for (let j = 0; j < enemies.list.length; j++) {
          const e = enemies.list[j];
          if (!e.alive || e.spawning) continue;
          if (pr.hitIds && pr.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius + 1.5) {
            if (pr.piercesLeft > 0) {
              pr.piercesLeft -= 1;
              if (!pr.hitIds) pr.hitIds = new Set();
              pr.hitIds.add(e.id);
              const pierceMult = 1 + (pr.pierceCount || 0) * 0.15; // +15% momentum dmg per pierced enemy!
              enemies.damageEnemy(e, Math.round(pr.damage * pierceMult), pr.x, pr.y, pr.knockback * 0.7, api, {
                colorHex: pr.color,
                depth: pr.chainDepth,
                player: pr.playerRef,
                additiveBonus: pr.additiveBonus || 0,
                procCoeff: Number.isFinite(pr.procCoeff) ? pr.procCoeff : 1.0,
              });
              pr.pierceCount = (pr.pierceCount || 0) + 1;
              FireworkSynth.playSecondaryBurst(pr.x, 'pierce');
              spawnBurst(pr.x, pr.y, pr.color, '#FFFFFF', 6, 95, 0.18, 12, 0.6);
              break;
            } else {
              if (pr.kind === 'shard') {
                FireworkSynth.playSecondaryBurst(pr.x, 'shard');
                enemies.damageEnemy(e, pr.damage, pr.x, pr.y, pr.knockback, api, {
                  colorHex: pr.color,
                  depth: pr.chainDepth,
                  player: pr.playerRef,
                  additiveBonus: pr.additiveBonus || 0,
                  procCoeff: 0.4,
                });
                pr.active = false;
              } else {
                detonateProjectile(pr, enemies);
              }
              break;
            }
          }
        }
      }
    }

    // Update Active Ground Zones (Vortex, Ember, Corrode, Willow, Crackle)
    for (let i = 0; i < MAX_ZONES; i++) {
      const z = zones[i];
      if (!z.active) continue;
      z.life -= dt;
      z.spin += dt * (z.kind === 'vortex' ? 5.2 : 1.6);

      if (z.kind === 'vortex' && enemies) {
        enemies.pullEnemiesToward(z.x, z.y, z.radius * 1.25, 138, dt);
      } else if ((z.kind === 'ember' || z.kind === 'willow') && arena && arena.biomeId === 'sunken_gardens' && isPointInWater(arena, z.x, z.y)) {
        // Sunken Gardens: Water pools extinguish Orange/Willow ground fire zones!
        z.active = false;
        z.detonated = true;
        spawnStreak(z.x, z.y, 0, -28, '#9cecff', 0.24, 1.8, 0, 0.9);
        continue;
      } else if (z.kind === 'corrode' && enemies) {
        z.tickTimer -= dt;
        if (z.tickTimer <= 0) {
          z.tickTimer = 0.25;
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              enemies.applyStatus(e, 'corrode', 1.4, 1, api);
              if (z.damage > 0) {
                enemies.damageEnemy(e, z.damage, z.x, z.y, 0, api, {
                  colorHex: '#4DFF6E',
                  depth: MAX_CHAIN_DEPTH,
                  silentNumber: true,
                });
              }
            }
          }
        }
      } else if (z.kind === 'willow' && enemies) {
        z.tickTimer -= dt;
        if (z.tickTimer <= 0) {
          z.tickTimer = 0.35;
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              enemies.damageEnemy(e, z.damage, z.x, z.y, 0, api, {
                colorHex: '#FFB703',
                depth: MAX_CHAIN_DEPTH,
              });
            }
          }
        }
      }

      if (z.life <= 0) {
        z.active = false;
        if ((z.kind === 'ember' || z.kind === 'crackle') && !z.detonated) {
          z.detonated = true;
          const isCrackle = z.kind === 'crackle';
          spawnBurst(z.x, z.y, z.color, z.coreColor, isCrackle ? 10 : 14, isCrackle ? 120 : 140, isCrackle ? 0.28 : 0.34, z.radius, isCrackle ? 0.55 : 0.85);
          spawnFloorFlash(z.x, z.y, z.radius * 1.45, z.color, isCrackle ? 0.20 : 0.28);
          addShake(z.kind === 'ember' ? 3.8 : 1.6, 0.10);
          if (enemies) {
            for (let j = 0; j < enemies.list.length; j++) {
              const e = enemies.list[j];
              if (!e.alive || e.spawning) continue;
              if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
                enemies.damageEnemy(e, z.damage, z.x, z.y, 110, api, {
                  colorHex: z.color,
                  depth: z.depth,
                  procCoeff: isCrackle ? 0.35 : 0.5,
                });
              }
            }
          }
        }
      }
    }

    // Update particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'streak') {
        p.px = p.x;
        p.py = p.y;
        const dragPow = Math.pow(p.drag, dt * 60);
        p.vx *= dragPow;
        p.vy *= dragPow;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    // Update floating damage texts, lightning arcs, laser rays
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      const t = floatingTexts[i];
      if (!t.active) continue;
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.18, dt);
      if (t.life <= 0) t.active = false;
    }
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) {
      const a = lightningArcs[i];
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }
    for (let i = 0; i < MAX_LASER_RAYS; i++) {
      const r = laserRays[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }

    // Decay scorches, flashes, splatters
    for (let i = 0; i < MAX_SCORCH; i++) {
      const s = scorches[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) s.active = false;
    }
    for (let i = 0; i < MAX_FLOOR_FLASHES; i++) {
      const f = floorFlashes[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }
    for (let i = 0; i < MAX_SPLATTERS; i++) {
      const sp = splatters[i];
      if (!sp.active) continue;
      sp.life -= dt;
      if (sp.life <= 0) sp.active = false;
    }

    // ---- Patch 4D-3 Pool Updates ----
    // 1. Pyro Decoys (taunt for 4.0s -> huge 3-layer blast!)
    for (let i = 0; i < MAX_DECOYS; i++) {
      const d = decoys[i];
      if (!d.active) continue;
      d.life -= dt;
      d.phase += dt * 6;
      if (d.life <= 0) {
        d.active = false;
        const pl = d.playerRef;
        const core = pl ? resolveLayerColor('core', pl.sigil.core, 0) : null;
        const ring = pl ? resolveLayerColor('ring', pl.sigil.ring, 0) : null;
        const sparks = pl ? resolveLayerColor('sparks', pl.sigil.sparks, 0) : null;
        const rad = 88 * getBlastRadiusMult(pl);
        const col = core && !core.empty ? core.hex : '#FF70E0';
        spawnBurst(d.x, d.y, col, '#FFFFFF', 32, 220, 0.58, rad);
        spawnFloorFlash(d.x, d.y, rad * 1.5, col, 0.48);
        spawnFloatingText(d.x, d.y - 24, 'DECOY BOOM!', '#FFB8F0', true);
        addShake(7.2, 0.28);
        FireworkSynth.playBarrelExplosion(d.x);
        if (enemies) {
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - d.x, e.y - d.y) <= rad + e.radius) {
              enemies.damageEnemy(e, 72, d.x, d.y, 195, api, {
                colorHex: col, depth: 1, player: pl, additiveBonus: getAdditiveDamageBonus(pl, core, false), procCoeff: 0.7, isCrit: true,
              });
            }
          }
          if (ring && !ring.empty) applyLayerEffect(ring, d.x, d.y, rad * 1.15, 72, enemies, 1, true, pl, false, 0);
          if (sparks && !sparks.empty) applyLayerEffect(sparks, d.x, d.y, rad * 1.1, 72, enemies, 1, false, pl, true, 0);
        }
      }
    }

    // 2. Saturn Rings (hollow expanding kinetic shockwave rings)
    for (let i = 0; i < MAX_SATURN_RINGS; i++) {
      const sr = saturnRings[i];
      if (!sr.active) continue;
      sr.life -= dt;
      sr.prevRadius = sr.radius;
      const prog = 1 - Math.max(0, sr.life / sr.maxLife);
      sr.radius = 10 + (sr.maxRadius - 10) * (1 - Math.pow(1 - prog, 2.0));
      if (enemies) {
        for (let j = 0; j < enemies.list.length; j++) {
          const e = enemies.list[j];
          if (!e.alive || e.spawning) continue;
          if (sr.hitIds && sr.hitIds.has(e.id)) continue;
          const dist = Math.hypot(e.x - sr.x, e.y - sr.y);
          if (dist >= sr.prevRadius - e.radius - 10 && dist <= sr.radius + e.radius + 8) {
            if (sr.hitIds) sr.hitIds.add(e.id);
            enemies.damageEnemy(e, sr.damage, sr.x, sr.y, 160, api, {
              colorHex: sr.color, depth: sr.depth, player: sr.playerRef, procCoeff: 0.35, silentNumber: true,
            });
          }
        }
      }
      if (sr.life <= 0) sr.active = false;
    }

    // 3. Singularity Shells (0.55s violet gravity core pulling enemies tightly -> implode!)
    for (let i = 0; i < MAX_SINGULARITIES; i++) {
      const sg = singularities[i];
      if (!sg.active) continue;
      sg.life -= dt;
      sg.spin += dt * 7.5;
      if (enemies) enemies.pullEnemiesToward(sg.x, sg.y, sg.radius, 260, dt);
      if (sg.life <= 0) {
        sg.active = false;
        spawnBurst(sg.x, sg.y, '#A56EFF', '#FFFFFF', 22, 190, 0.42, sg.radius * 0.72);
        spawnFloorFlash(sg.x, sg.y, sg.radius * 1.15, '#A56EFF', 0.34);
        addShake(3.6, 0.14);
        if (enemies) {
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - sg.x, e.y - sg.y) <= sg.radius * 0.75 + e.radius) {
              enemies.damageEnemy(e, sg.damage, sg.x, sg.y, -40, api, {
                colorHex: '#A56EFF', depth: sg.depth, player: sg.playerRef, procCoeff: 0.4,
              });
            }
          }
        }
      }
    }

    // 4. Starfall Barrage vertical firework light-pillars
    for (let i = 0; i < MAX_STARFALLS; i++) {
      const sf = starfalls[i];
      if (!sf.active) continue;
      if (sf.delay > 0) { sf.delay -= dt; continue; }
      if (!sf.struck) {
        sf.struck = true;
        spawnBurst(sf.x, sf.y, sf.coreColor, '#FFFFFF', 20, 175, 0.44, sf.radius);
        spawnRing(sf.x, sf.y, sf.radius * 1.15, sf.ringColor, 0.32);
        spawnFloorFlash(sf.x, sf.y, sf.radius * 1.5, sf.coreColor, 0.38);
        addShake(3.4, 0.12);
        if (enemies) {
          const pl = sf.playerRef;
          const core = pl ? resolveLayerColor('core', pl.sigil.core, 0) : null;
          const ring = pl ? resolveLayerColor('ring', pl.sigil.ring, 0) : null;
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - sf.x, e.y - sf.y) <= sf.radius + e.radius) {
              enemies.damageEnemy(e, sf.damage, sf.x, sf.y, 110, api, {
                colorHex: sf.coreColor, depth: 1, player: pl,
                additiveBonus: getAdditiveDamageBonus(pl, core, false), procCoeff: 0.75,
              });
            }
          }
          if (ring && !ring.empty) applyLayerEffect(ring, sf.x, sf.y, sf.radius * 1.1, sf.damage, enemies, 1, true, pl, false, 0);
        }
      }
      sf.life -= dt;
      if (sf.life <= 0) sf.active = false;
    }

    // 5. Chaos Clockwork telegraphed unstable lightning bolts (hits BOTH foes and player!)
    for (let i = 0; i < MAX_CHAOS_STRIKES; i++) {
      const cs = chaosStrikes[i];
      if (!cs.active) continue;
      cs.timer -= dt;
      if (cs.timer <= 0) {
        cs.active = false;
        spawnLightningArc(cs.x, cs.y - 160, cs.x, cs.y, '#5CE1FF');
        spawnBurst(cs.x, cs.y, '#5CE1FF', '#FFFFFF', 22, 175, 0.38, cs.radius);
        spawnFloorFlash(cs.x, cs.y, cs.radius * 1.6, '#5CE1FF', 0.32);
        addShake(5.0, 0.18);
        if (enemies) {
          for (let j = 0; j < enemies.list.length; j++) {
            const e = enemies.list[j];
            if (!e.alive || e.spawning) continue;
            if (Math.hypot(e.x - cs.x, e.y - cs.y) <= cs.radius + e.radius) {
              enemies.damageEnemy(e, 55, cs.x, cs.y, 130, api, {
                colorHex: '#5CE1FF', depth: 2, player: cs.playerRef, procCoeff: 0.4,
              });
            }
          }
        }
        const pl = cs.playerRef;
        if (pl && pl.alive && Math.hypot(pl.x - cs.x, pl.y - cs.y) <= cs.radius + pl.radius) {
          damagePlayer(pl, 16, cs.x, cs.y, api, enemies, 'Chaos Clockwork Bolt');
        }
      }
    }
  }

  // ---- Native 1280x720 HD Ground Effects (Scorch/Ember Marks, Splatters, Zones, Mortar Reticles) ----
  function drawGroundEffectsHD(ctx, time) {
    const S = RENDER_SCALE;

    // 1. Pooled temporary scorch soot rings + fading glowing ember flecks (3.5s fade)
    for (let i = 0; i < MAX_SCORCH; i++) {
      const s = scorches[i];
      if (!s.active) continue;
      const ratio = Math.max(0, s.life / s.maxLife);
      const sx = s.x * S;
      const sy = s.y * S;
      const sr = s.radius * S;

      ctx.save();
      // Soft dark soot ring halo
      ctx.globalAlpha = ratio * 0.24;
      ctx.fillStyle = '#060710';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.18, sr * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner denser soot center
      ctx.globalAlpha = ratio * 0.38;
      ctx.fillStyle = '#05060d';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 0.78, sr * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny faint fading glowing ember flecks anchored on stone floor
      if (ratio > 0.12) {
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < s.embers.length; k++) {
          const em = s.embers[k];
          const flicker = 0.55 + Math.sin(time * 9 + em.phase) * 0.45;
          ctx.globalAlpha = ratio * 0.72 * flicker;
          ctx.fillStyle = k % 2 === 0 ? s.color : '#ffe07d';
          ctx.beginPath();
          ctx.arc(sx + em.dx * S, sy + em.dy * S, em.r * (0.7 + ratio * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        if (ratio > 0.62) {
          drawGlow(ctx, sx, sy, sr * 0.9, s.color, (ratio - 0.62) * 0.42, 'lighter');
        }
      }
      ctx.restore();
    }

    // 2. Glossy slime death splatter droplets
    for (let i = 0; i < MAX_SPLATTERS; i++) {
      const sp = splatters[i];
      if (!sp.active) continue;
      const ratio = Math.max(0, sp.life / sp.maxLife);
      const sx = sp.x * S;
      const sy = sp.y * S;
      const sr = sp.r * S;
      ctx.globalAlpha = ratio * 0.56;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.2, sr * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = ratio * 0.4;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(sx - sr * 0.35, sy - sr * 0.25, sr * 0.32, sr * 0.16, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 3. Active Ground Zones (Vortex, Ember, Corrode, Willow, Crackle) with generous floor bounce light
    for (let i = 0; i < MAX_ZONES; i++) {
      const z = zones[i];
      if (!z.active) continue;
      const ratio = Math.max(0, z.life / z.maxLife);
      const zx = z.x * S;
      const zy = z.y * S;
      const zr = z.radius * S;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (z.kind === 'vortex') {
        drawGlow(ctx, zx, zy, zr * 1.48, z.color, ratio * 0.38, 'lighter');
        drawGlow(ctx, zx, zy, zr * 0.72, '#ffffff', ratio * 0.16, 'lighter');
        ctx.strokeStyle = z.color;
        ctx.globalAlpha = ratio * 0.88;
        ctx.lineWidth = 3.6;
        for (let a = 0; a < 3; a++) {
          const start = z.spin + (a * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.ellipse(zx, zy, zr * (0.60 + a * 0.15), zr * (0.40 + a * 0.11), 0, start, start + Math.PI * 0.88);
          ctx.stroke();
        }
      } else if (z.kind === 'ember') {
        const pulse = 0.5 + Math.sin(time * 24) * 0.25;
        drawGlow(ctx, zx, zy, zr * 1.42, '#FF8C24', 0.32 + pulse * 0.16, 'lighter');
        ctx.strokeStyle = '#FF8C24';
        ctx.globalAlpha = 0.76;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.ellipse(zx, zy, zr, zr * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FFE042';
        ctx.globalAlpha = 0.90;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(zx, zy, zr * ratio, zr * 0.72 * ratio, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.kind === 'corrode') {
        drawGlow(ctx, zx, zy, zr * 1.4, '#4DFF6E', ratio * 0.32, 'lighter');
        ctx.fillStyle = '#4DFF6E';
        ctx.globalAlpha = ratio * 0.22;
        ctx.beginPath();
        ctx.ellipse(zx, zy, zr, zr * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B5FF2B';
        ctx.globalAlpha = ratio * 0.56;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(zx, zy, zr * 0.85, zr * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.kind === 'willow') {
        drawGlow(ctx, zx, zy, zr * 1.32, '#FFB703', ratio * 0.32, 'lighter');
        for (let k = 0; k < 6; k++) {
          const ex = zx + Math.cos(k * 1.1 + z.spin * 0.12) * zr * 0.58;
          const ey = zy + Math.sin(k * 1.5 + z.spin * 0.12) * zr * 0.42;
          ctx.fillStyle = k % 2 === 0 ? '#FFE885' : '#FF9E3D';
          ctx.globalAlpha = ratio * 0.90;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (z.kind === 'crackle') {
        drawGlow(ctx, zx, zy, 24, z.color, 0.24, 'lighter');
        ctx.strokeStyle = z.color;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(zx, zy, (4 + ratio * 10) * S, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 4. Mortar target reticles & airborne ground shadows
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = projectiles[i];
      if (!pr.active || pr.kind !== 'mortar') continue;
      const t = Math.min(1, pr.elapsed / pr.flightTime);
      const pulse = 0.32 + t * 0.46 + Math.sin(time * 24) * 0.08;
      const tx = pr.targetX * S;
      const ty = pr.targetY * S;
      const br = pr.blastRadius * S;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, tx, ty, br * 0.9, pr.color, 0.18 + t * 0.16, 'lighter');

      // High-contrast double-stroked mortar ground landing reticle ring
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(6, 7, 13, 0.72)';
      ctx.globalAlpha = Math.min(0.9, pulse + 0.18);
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(tx, ty, br * (0.9 + t * 0.1), 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(tx, ty, br * (0.9 + t * 0.1), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = pulse * 0.85;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(6, br * (1 - t)), 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = pulse * 0.72;
      ctx.beginPath();
      ctx.moveTo(tx - 10, ty);
      ctx.lineTo(tx + 10, ty);
      ctx.moveTo(tx, ty - 10);
      ctx.lineTo(tx, ty + 10);
      ctx.stroke();

      // Airborne shell ground shadow + soft colored bounce light below arc
      drawGlow(ctx, pr.x * S, pr.y * S, 42, pr.color, 0.16, 'lighter');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.46;
      ctx.fillStyle = '#06070f';
      const shR = (6 - Math.sin(t * Math.PI) * 1.6) * S;
      ctx.beginPath();
      ctx.ellipse(pr.x * S, pr.y * S, shR, shR * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Active Pinwheel Turrets
    for (let i = 0; i < MAX_TURRETS; i++) {
      const t = turrets[i];
      if (!t.active) continue;
      const tx = t.x * S;
      const ty = t.y * S;
      drawGlow(ctx, tx, ty, 38, t.color, 0.34, 'lighter');
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(t.angle);
      for (let a = 0; a < 4; a++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = a % 2 === 0 ? t.color : t.ringColor;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(14, -5, 18, 8);
        ctx.lineTo(5, 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Active Black Powder Kegs
    for (let i = 0; i < MAX_KEGS; i++) {
      const k = kegs[i];
      if (!k.active) continue;
      const kx = k.x * S;
      const ky = (k.y - k.z) * S;
      ctx.save();
      ctx.fillStyle = 'rgba(6, 7, 16, 0.5)';
      ctx.beginPath();
      ctx.ellipse(kx, k.y * S + 10, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      drawGlow(ctx, kx, ky - 14, 22, '#FF5E3A', 0.4 + Math.sin(time * 24) * 0.15, 'lighter');
      ctx.fillStyle = '#120a08';
      ctx.beginPath();
      ctx.roundRect(kx - 15, ky - 19, 30, 34, 7);
      ctx.fill();
      ctx.fillStyle = '#733f24';
      ctx.beginPath();
      ctx.roundRect(kx - 12.5, ky - 16.5, 25, 29, 5);
      ctx.fill();
      ctx.fillStyle = '#e6b145';
      ctx.fillRect(kx - 13, ky - 9, 26, 4);
      ctx.fillRect(kx - 13, ky + 4, 26, 4);
      ctx.fillStyle = '#FFE042';
      ctx.beginPath();
      ctx.arc(kx + 8, ky - 18, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Patch 4D-3: Pyro Decoys (glowing holographic wizard)
    for (let i = 0; i < MAX_DECOYS; i++) {
      const d = decoys[i];
      if (!d.active) continue;
      const dx = d.x * S;
      const dy = d.y * S;
      const urgency = d.life < 1.0 ? 0.55 + Math.sin(time * 28) * 0.45 : 0.72 + Math.sin(time * 8) * 0.18;
      drawGlow(ctx, dx, dy, 54, '#FF70E0', 0.36 * urgency, 'lighter');
      ctx.save();
      ctx.globalAlpha = 0.72 * urgency;
      ctx.strokeStyle = '#FF70E0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(dx, dy + 10, 26, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Stylized hologram silhouette (pointed hat + cloak)
      ctx.fillStyle = d.life < 0.7 && Math.floor(time * 16) % 2 === 0 ? '#FFFFFF' : '#FF70E0';
      ctx.beginPath();
      ctx.moveTo(dx - 16, dy + 10);
      ctx.lineTo(dx - 8, dy - 14);
      ctx.lineTo(dx, dy - 38);
      ctx.lineTo(dx + 8, dy - 14);
      ctx.lineTo(dx + 16, dy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 8. Patch 4D-3: Saturn Rings (expanding hollow kinetic shockwaves)
    for (let i = 0; i < MAX_SATURN_RINGS; i++) {
      const sr = saturnRings[i];
      if (!sr.active) continue;
      const ratio = Math.max(0, sr.life / sr.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ratio * 0.88;
      ctx.strokeStyle = sr.color;
      ctx.lineWidth = 5.5 * ratio + 1.5;
      ctx.beginPath();
      ctx.arc(sr.x * S, sr.y * S, sr.radius * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.0 * ratio;
      ctx.beginPath();
      ctx.arc(sr.x * S, sr.y * S, sr.radius * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Patch 4D-3: Singularity Cores
    for (let i = 0; i < MAX_SINGULARITIES; i++) {
      const sg = singularities[i];
      if (!sg.active) continue;
      const sx = sg.x * S;
      const sy = sg.y * S;
      const prog = 1 - Math.max(0, sg.life / sg.maxLife);
      drawGlow(ctx, sx, sy, sg.radius * S * 0.9, '#A56EFF', 0.42, 'lighter');
      ctx.save();
      ctx.strokeStyle = '#E070FF';
      ctx.lineWidth = 3.0;
      for (let a = 0; a < 3; a++) {
        const st = sg.spin + (a * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(8, sg.radius * S * (0.85 - prog * 0.55) * (0.65 + a * 0.14)), st, st + 1.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#0B0418';
      ctx.beginPath();
      ctx.arc(sx, sy, 14 + prog * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // 10. Patch 4D-3: Chaos Clockwork Lightning Telegraph Circles
    for (let i = 0; i < MAX_CHAOS_STRIKES; i++) {
      const cs = chaosStrikes[i];
      if (!cs.active) continue;
      const p = 1 - Math.max(0, cs.timer / cs.maxTimer);
      const cx = cs.x * S;
      const cy = cs.y * S;
      const cr = cs.radius * S;
      ctx.save();
      ctx.strokeStyle = '#5CE1FF';
      ctx.lineWidth = 2.8;
      ctx.globalAlpha = 0.6 + p * 0.4;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(92, 225, 255, 0.22)';
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, cr * p), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // ---- Native 1280x720 HD Projectiles + Orbital Spiral Orbs ----
  function drawProjectilesHD(ctx, player = null) {
    const S = RENDER_SCALE;
    ctx.save();

    // Draw player's orbiting spiral orbs if equipped
    if (player && player.alive && player.modifiers && player.modifiers.orbital_spiral > 0) {
      const count = player.modifiers.orbital_spiral;
      const coreHex = resolveLayerColor('core', player.sigil.core, 0).hex;
      for (let i = 0; i < count; i++) {
        const a = player.orbitAngle + (Math.PI * 2 * i) / count;
        const ox = (player.x + Math.cos(a) * 30) * S;
        const oy = (player.y - 3 + Math.sin(a) * 30) * S;
        drawGlow(ctx, ox, oy, 28, coreHex, 0.56, 'lighter');
        ctx.fillStyle = coreHex;
        ctx.beginPath();
        ctx.arc(ox, oy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox - 2, oy - 2, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = projectiles[i];
      if (!pr.active) continue;
      const px = pr.x * S;
      const py = (pr.y - pr.z) * S;

      // Soft ground light bounce cast by airborne projectiles onto stone flagstones
      if (pr.kind !== 'mortar') {
        drawGlow(ctx, pr.x * S, (pr.y + 4) * S, pr.kind === 'skyrocket' ? 46 : 34, pr.color, 0.16, 'lighter');
      }

      if (pr.kind === 'skyrocket') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pr.angle);
        ctx.fillStyle = '#090814';
        ctx.beginPath();
        ctx.roundRect(-15, -7, 30, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#e0ad42';
        ctx.fillRect(-13.5, -5.2, 5.5, 10.4);
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.roundRect(-8, -5, 15, 10, 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(6, -5);
        ctx.lineTo(15, 0);
        ctx.lineTo(6, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'romancandle' || pr.kind === 'crossette') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pr.angle);
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(3, 0, 4.8, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'shard') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pr.angle);
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-8, -5.2);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-8, 5.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-3, -2.4);
        ctx.lineTo(-3, 2.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const heightScale = 1 + (pr.z / 78) * 0.44;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(heightScale, heightScale);
        ctx.fillStyle = '#090b17';
        ctx.beginPath();
        ctx.arc(0, 0, 12.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(0, 0, 10.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pr.coreColor;
        ctx.beginPath();
        ctx.arc(-2, -2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-3, -3, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // ---- HD Display Layer Additive Bloom, Sparks, Lightning, Laser Rays & Damage Numbers ----
  function drawEffectsHD(ctx, time, offsetX = 0, offsetY = 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Generous dynamic colored floor bounce light pools (cached radial glow sprites)
    for (let i = 0; i < MAX_FLOOR_FLASHES; i++) {
      const f = floorFlashes[i];
      if (!f.active) continue;
      const ratio = Math.max(0, f.life / f.maxLife);
      drawGlow(
        ctx,
        f.x * RENDER_SCALE + offsetX,
        f.y * RENDER_SCALE + offsetY,
        f.radius * RENDER_SCALE * (0.9 + (1 - ratio) * 0.3),
        f.color,
        ratio * 0.50,
        'lighter'
      );
    }

    // 2. Projectile additive bloom & comet tails
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const pr = projectiles[i];
      if (!pr.active) continue;
      const hx = pr.x * RENDER_SCALE + offsetX;
      const hy = (pr.y - pr.z) * RENDER_SCALE + offsetY;
      const bloomR = pr.kind === 'mortar' ? 32 : pr.kind === 'skyrocket' ? 24 : pr.kind === 'shard' ? 14 : 18;
      drawGlow(ctx, hx, hy, bloomR, pr.color, 0.52, 'lighter');

      if (pr.kind !== 'mortar') {
        const tailLen = pr.kind === 'skyrocket' ? 22 : pr.kind === 'shard' ? 18 : 14;
        const tx = hx - Math.cos(pr.angle) * tailLen;
        const ty = hy - Math.sin(pr.angle) * tailLen;
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = pr.coreColor;
        ctx.lineWidth = pr.kind === 'skyrocket' ? 3.5 : 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
    }

    // 3. Starburst Laser-Spark Rays
    ctx.lineCap = 'round';
    for (let i = 0; i < MAX_LASER_RAYS; i++) {
      const r = laserRays[i];
      if (!r.active) continue;
      const ratio = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * ratio * RENDER_SCALE * 0.7;
      ctx.beginPath();
      ctx.moveTo(r.x1 * RENDER_SCALE + offsetX, r.y1 * RENDER_SCALE + offsetY);
      ctx.lineTo(r.x2 * RENDER_SCALE + offsetX, r.y2 * RENDER_SCALE + offsetY);
      ctx.stroke();

      ctx.globalAlpha = ratio;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.2, r.width * ratio * 0.45);
      ctx.beginPath();
      ctx.moveTo(r.x1 * RENDER_SCALE + offsetX, r.y1 * RENDER_SCALE + offsetY);
      ctx.lineTo(r.x2 * RENDER_SCALE + offsetX, r.y2 * RENDER_SCALE + offsetY);
      ctx.stroke();
    }

    // 4. Jagged Yellow Chain Spark Lightning Arcs
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) {
      const a = lightningArcs[i];
      if (!a.active) continue;
      const ratio = Math.max(0, a.life / a.maxLife);
      const sx = a.x1 * RENDER_SCALE + offsetX;
      const sy = a.y1 * RENDER_SCALE + offsetY;
      const ex = a.x2 * RENDER_SCALE + offsetX;
      const ey = a.y2 * RENDER_SCALE + offsetY;
      const segs = 5;

      const drawBolt = (col, lw) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        for (let s = 1; s < segs; s++) {
          const t = s / segs;
          const jx = sx + (ex - sx) * t + Math.sin(a.seed + s * 7.3 + time * 40) * 14;
          const jy = sy + (ey - sy) * t + Math.cos(a.seed + s * 5.9 + time * 35) * 14;
          ctx.lineTo(jx, jy);
        }
        ctx.lineTo(ex, ey);
        ctx.stroke();
      };
      ctx.globalAlpha = ratio * 0.9;
      drawBolt(a.color, 5.2 * ratio);
      ctx.globalAlpha = ratio;
      drawBolt('#FFFFFF', 2.1 * ratio);
    }

    // 5. Multi-stage Firework Particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      const hx = p.x * RENDER_SCALE + offsetX;
      const hy = p.y * RENDER_SCALE + offsetY;

      if (p.kind === 'flash') {
        drawGlow(ctx, hx, hy, p.maxRadius * RENDER_SCALE * 1.05, '#ffffff', ratio * 0.72, 'lighter');
      } else if (p.kind === 'ring') {
        const progress = 1 - ratio;
        const r = (4 + p.maxRadius * (1 - Math.pow(1 - progress, 2.3))) * RENDER_SCALE;
        ctx.globalAlpha = ratio * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, ratio * 5.2);
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Richer tapered velocity spark streaks with pure #FFFFFF hot head + neon tail
        const hpx = p.px * RENDER_SCALE + offsetX;
        const hpy = p.py * RENDER_SCALE + offsetY;
        const twinkle = ratio < 0.48 ? 0.52 + Math.sin(time * 52 + p.twinkle) * 0.48 : 1;
        const alpha = Math.min(1, ratio * 1.25) * twinkle;

        const dx = hx - hpx;
        const dy = hy - hpy;
        const segLen = Math.hypot(dx, dy);
        const tailX = hx - dx * 3.1;
        const tailY = hy - dy * 3.1;
        const nx = segLen > 0.01 ? -dy / segLen : 0;
        const ny = segLen > 0.01 ? dx / segLen : 1;
        const halfW = Math.max(0.9, p.size * (0.55 + ratio * 0.72));

        // Saturated tapered neon streak triangle
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(hx + nx * halfW, hy + ny * halfW);
        ctx.lineTo(hx - nx * halfW, hy - ny * halfW);
        ctx.closePath();
        ctx.fill();

        // Crisp pure #FFFFFF hot head core
        if (ratio > 0.28) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = Math.min(1, alpha * 1.05);
          ctx.beginPath();
          ctx.arc(hx, hy, Math.max(1.2, halfW * 0.9), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();

    // 6. Crisp Floating Damage & CRIT Numbers (source-over for readability)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      const t = floatingTexts[i];
      if (!t.active) continue;
      const ratio = Math.max(0, t.life / t.maxLife);
      const hx = t.x * RENDER_SCALE + offsetX;
      const hy = t.y * RENDER_SCALE + offsetY;
      ctx.globalAlpha = Math.min(1, ratio * 1.5);
      if (t.isPlayerHurt) {
        ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#06070D';
        ctx.lineJoin = 'round';
        ctx.strokeText(t.text, hx, hy);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, hx, hy);
      } else {
        ctx.font = t.isCrit ? '900 18px "Segoe UI", system-ui, sans-serif' : '700 13px ui-monospace, "Consolas", monospace';
        ctx.fillStyle = 'rgba(7, 8, 15, 0.85)';
        ctx.fillText(t.text, hx + 1.5, hy + 1.5);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, hx, hy);
      }
    }
    ctx.restore();

    // 7. Patch 4D-3: Starfall Barrage vertical firework light-pillars
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAX_STARFALLS; i++) {
      const sf = starfalls[i];
      if (!sf.active || sf.delay > 0 || !sf.struck) continue;
      const ratio = Math.max(0, sf.life / sf.maxLife);
      const sx = sf.x * RENDER_SCALE + offsetX;
      const sy = sf.y * RENDER_SCALE + offsetY;
      const halfW = (sf.radius * 0.48) * ratio * RENDER_SCALE;
      ctx.globalAlpha = ratio * 0.72;
      ctx.fillStyle = sf.ringColor;
      ctx.fillRect(sx - halfW * 1.35, sy - 640, halfW * 2.7, 640);
      ctx.globalAlpha = ratio * 0.90;
      ctx.fillStyle = sf.coreColor;
      ctx.fillRect(sx - halfW * 0.85, sy - 640, halfW * 1.7, 640);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx - halfW * 0.35, sy - 640, halfW * 0.7, 640);
    }
    ctx.restore();
  }

  // Patch 4D-3: Blizzard Halo swirling frost-spark aura around wizard
  function drawBlizzardHaloHD(ctx, player, time) {
    if (!player || !player.alive || (player.blizzardTimer || 0) <= 0) return;
    const blizStacks = (player.passives && player.passives.blizzard_halo) || 1;
    const auraRad = (52 + (player.blizzardStacks || 1) * 14 + (blizStacks - 1) * 10) * RENDER_SCALE;
    const px = player.x * RENDER_SCALE;
    const py = player.y * RENDER_SCALE;
    const alpha = Math.min(1, player.blizzardTimer * 0.8);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, px, py, auraRad * 0.92, '#88E5FF', 0.22 * alpha, 'lighter');
    ctx.strokeStyle = '#88E5FF';
    ctx.globalAlpha = 0.58 * alpha;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(px, py + 6, auraRad, auraRad * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    const spin = time * 3.8;
    for (let i = 0; i < 6; i++) {
      const a = spin + (Math.PI * 2 * i) / 6;
      const fx = px + Math.cos(a) * auraRad * 0.88;
      const fy = py + 6 + Math.sin(a) * auraRad * 0.54;
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.85 * alpha;
      ctx.beginPath(); ctx.arc(fx, fy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Patch 4D-3: Chrono Spark subtle cyan-gold screen time wash overlay
  function drawTimeWashHD(ctx, player, width, height) {
    if (!player || (player.chronoTimer || 0) <= 0) return;
    const a = Math.min(0.16, (player.chronoTimer / 4.0) * 0.20 + 0.04);
    ctx.save();
    ctx.fillStyle = `rgba(94, 242, 255, ${a.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = `rgba(255, 224, 120, ${(a * 2.2).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.restore();
  }

  const api = {
    particles,
    projectiles,
    zones,
    decoys,
    saturnRings,
    singularities,
    starfalls,
    chaosStrikes,
    addShake,
    triggerHitstop,
    consumeHitstop,
    getShakeOffset,
    spawnStreak,
    spawnRing,
    spawnBurst,
    spawnFloatingText,
    spawnLightningArc,
    spawnLaserRay,
    spawnZone,
    spawnFloorFlash,
    spawnScorch,
    spawnSplatter,
    spawnAmbientFirework,
    spawnEncoreRocket,
    spawnBottleRocket,
    spawnCeremonialRocket,
    spawnMiniMortar,
    triggerGrandFinale,
    triggerStarfallBarrage,
    spawnPinwheelTurret,
    spawnPowderKeg,
    spawnPyroDecoy,
    getActiveDecoy,
    spawnChaosLightning,
    getPlayerAdditiveBonus,
    fireWeapon,
    triggerPowderAt,
    clearProjectiles,
    clearRoomEffects,
    clearAll,
    update,
    drawGroundEffectsHD,
    drawProjectilesHD,
    drawEffectsHD,
    drawBlizzardHaloHD,
    drawTimeWashHD,
  };

  return api;
}
