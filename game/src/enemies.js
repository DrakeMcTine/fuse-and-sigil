import {
  PRIMARY_COLORS,
  HITSTOP_KILL,
  RENDER_SCALE,
  MAX_SPARKS,
  MAX_HEAL_EMBERS,
  MAX_ENEMY_PROJECTILES,
  MAX_ENEMY_MINES,
  MAX_FALLING_VFX,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
} from './constants.js';
import { MAX_CHAIN_DEPTH } from './colors.js';
import { findValidSpawnPoint, resolveCircleCollisions, isPointBlocked } from './arena.js';
import {
  isPointInWater,
  isPointOnIce,
} from './biomes.js';
import { damagePlayer, healPlayer, grantBarrier, recordCombatDamage } from './player.js';
import { rollProcChance } from './items.js';
import { drawGlow } from './art.js';
import { FireworkSynth } from './sfx.js';
import {
  isBossRoom,
  createBossEntity,
  getBossDamageModifier,
  triggerBossPhaseTransition,
  shortCircuitHydra,
  shatterFusewardenArmor,
  backfireGrandLantern,
  triggerBossDeathFinale,
  updateBoss,
  pickValidScatterTarget,
  drawBossHazardsHD,
  drawBossPhaseBannerHD,
  drawBossHD,
} from './bosses.js';

const SUMMON_DURATION = 0.6;
const WAVE2_SUMMON_DURATION = 0.9;

// Curated 2–3 Archetype Tactical Squads (Patch 4D-1) — ends unreadable 6-archetype soup!
export const SQUAD_COMPOSITIONS = [
  { id: 'skirmishers', name: 'Skirmishers', minRoom: 1, archetypes: ['slime', 'wisp'] },
  { id: 'vanguard',    name: 'Vanguard',    minRoom: 2, archetypes: ['beetle', 'wisp'] },
  { id: 'demolition',  name: 'Demolition',  minRoom: 3, archetypes: ['bomber_imp', 'slime'] },
  { id: 'siege',       name: 'Siege',       minRoom: 4, archetypes: ['sentinel', 'beetle'] },
  { id: 'trapline',    name: 'Trapline',    minRoom: 4, archetypes: ['weaver', 'bomber_imp'] },
  { id: 'arcane_guard',name: 'Arcane Guard',minRoom: 4, archetypes: ['sentinel', 'wisp', 'slime'] },
  { id: 'ambush',      name: 'Ambush',      minRoom: 4, archetypes: ['weaver', 'beetle', 'wisp'] },
];

export function getWavePlan(roomIndex, isEclipse = false) {
  let wave1;
  let wave2;
  if (isEclipse || roomIndex >= 31) {
    wave1 = 9;
    wave2 = 8;
  } else if (roomIndex <= 2) {
    wave1 = 5;
    wave2 = 4;
  } else if (roomIndex <= 6) {
    wave1 = 6;
    wave2 = 5;
  } else if (roomIndex <= 15) {
    wave1 = 7;
    wave2 = 6;
  } else {
    wave1 = 8;
    wave2 = 7;
  }
  return { wave1, wave2, total: wave1 + wave2 };
}

export function pickSquadForRoom(roomIndex, isEclipse, rng) {
  const pool = isEclipse
    ? SQUAD_COMPOSITIONS
    : SQUAD_COMPOSITIONS.filter((s) => roomIndex >= s.minRoom);
  return (rng ? rng.pick(pool) : pool[0]) || SQUAD_COMPOSITIONS[0];
}

// =========================================================================
// CHROMATIC ENEMY MATRIX: 6 Archetypes × 3 Tiers (72 Unique Variations!)
// - Common (1.0x): 3 Primary Colors (Red, Yellow, Blue)         -> 6 × 3 = 18
// - Elite (1.35x): 3 Secondary Colors (Orange, Green, Violet)   -> 6 × 3 = 18
// - Mini-Boss (1.85x): 6 Tertiary Colors (Scarlet..Magenta)     -> 6 × 6 = 36
// Total = 72 unique variations!
// =========================================================================
export const ENEMY_ARCHETYPES = [
  'slime',
  'wisp',
  'beetle',
  'bomber_imp',
  'sentinel',
  'weaver',
];

export const ARCHETYPE_LABELS = {
  slime: 'SLIME',
  wisp: 'WISP',
  beetle: 'BEETLE',
  bomber_imp: 'BOMBER IMP',
  sentinel: 'SENTINEL',
  weaver: 'WEAVER',
};

export const COMMON_COLORS = PRIMARY_COLORS; // Red, Yellow, Blue

export const ELITE_COLORS = [
  { id: 'orange', name: 'Orange', hex: '#FF8C24', coreHex: '#FFD29E', darkHex: '#7D3B08' },
  { id: 'green', name: 'Green', hex: '#4DFF6E', coreHex: '#C2FFCE', darkHex: '#106B26' },
  { id: 'violet', name: 'Violet', hex: '#B84DFF', coreHex: '#E5B8FF', darkHex: '#4B147A' },
];

export const MINIBOSS_COLORS = [
  { id: 'scarlet', name: 'Scarlet', hex: '#FF1E38', coreHex: '#FFA3B0', darkHex: '#730A18' },
  { id: 'amber', name: 'Amber', hex: '#FFB703', coreHex: '#FFE799', darkHex: '#7A5200' },
  { id: 'lime', name: 'Lime', hex: '#B5FF2B', coreHex: '#E6FFB3', darkHex: '#426B00' },
  { id: 'turquoise', name: 'Turquoise', hex: '#00F5D4', coreHex: '#B3FFF4', darkHex: '#006659' },
  { id: 'indigo', name: 'Indigo', hex: '#5E60CE', coreHex: '#C2C3FA', darkHex: '#252666' },
  { id: 'magenta', name: 'Magenta', hex: '#FF2ECC', coreHex: '#FFB8ED', darkHex: '#750A5B' },
];

export const TIER_COLORS = {
  common: COMMON_COLORS,
  elite: ELITE_COLORS,
  miniboss: MINIBOSS_COLORS,
};

export const TIER_SCALE = {
  common: 1.0,
  elite: 1.35,
  miniboss: 1.85,
};

const BASE_ARCHETYPE_STATS = {
  slime:      { hp: 42, radius: 8.5, speed: 108, cd: 0.72 },
  wisp:       { hp: 36, radius: 8.0, speed: 64,  cd: 2.05 },
  beetle:     { hp: 58, radius: 9.5, speed: 248, cd: 2.15 },
  bomber_imp: { hp: 34, radius: 8.0, speed: 122, cd: 0.55 },
  sentinel:   { hp: 66, radius: 9.5, speed: 0,   cd: 2.25 },
  weaver:     { hp: 40, radius: 8.2, speed: 96,  cd: 2.85 },
};

function createEmptySpark() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, value: 1, life: 0, phase: 0, vacuumed: false };
}
function createEmptyEmber() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, heal: 3, kind: 'ember', life: 0, phase: 0 };
}

// Rebalanced Elite & Mini-Boss Spawn Config (Patch 4B.1 + Colossus Powder)
export function getSpawnConfig(roomIndex, isEclipse = false, colossusStacks = 0) {
  let eliteChance = 0;
  let maxElites = 0;

  if (isEclipse || roomIndex >= 31) {
    // Loop 2+ Eclipse (Rooms 31+): 28%-36% chance, hard cap 4
    eliteChance = Math.min(0.36, 0.28 + (Math.max(0, roomIndex - 31) / 29) * 0.08);
    maxElites = 4;
  } else if (roomIndex <= 3) {
    // Rooms 1-3: pure Primary Commons
    eliteChance = 0;
    maxElites = 0;
  } else if (roomIndex <= 5) {
    // Rooms 4-5: 8% chance, hard cap 1
    eliteChance = 0.08;
    maxElites = 1;
  } else if (roomIndex <= 10) {
    // Rooms 6-10: 12%-15% chance, hard cap 2
    eliteChance = 0.12 + ((roomIndex - 6) / 4) * 0.03;
    maxElites = 2;
  } else {
    // Rooms 11-30: 18%-24% chance, hard cap 3
    eliteChance = 0.18 + ((roomIndex - 11) / 19) * 0.06;
    maxElites = 3;
  }

  // Curse: Colossus Powder adds +20% Elite spawn chance per stack!
  if (colossusStacks > 0) {
    eliteChance = Math.min(0.90, eliteChance + colossusStacks * 0.20);
    maxElites = Math.max(maxElites, Math.min(6, maxElites + colossusStacks));
  }

  // Mini-Bosses: 0% in Rooms 1-5, Boss rooms (%5===0), and Event rooms (%10===9)
  const isBoss = roomIndex >= 5 && roomIndex % 5 === 0;
  const isEvent = roomIndex >= 9 && (roomIndex - 9) % 10 === 0;
  let miniBossChance = 0;
  if (roomIndex >= 6 && !isBoss && !isEvent) {
    const raw = 0.04 + Math.floor((roomIndex - 6) / 5) * 0.006;
    miniBossChance = Math.min(isEclipse ? 0.18 : 0.12, raw);
  }

  return { eliteChance, maxElites, miniBossChance, isBoss, isEvent };
}
const ARCHETYPE_TITLE = {
  slime: 'Slime',
  wisp: 'Wisp',
  beetle: 'Beetle',
  bomber_imp: 'Bomber Imp',
  sentinel: 'Sentinel',
  weaver: 'Weaver',
};

export function formatEnemyName(enemy) {
  if (!enemy) return 'Enemy';
  if (enemy.isBoss) return enemy.bossName || 'Boss';
  const tierPrefix = enemy.tier === 'miniboss' ? 'Mini-Boss ' : enemy.tier === 'elite' ? 'Elite ' : '';
  const colName = enemy.colorInfo ? enemy.colorInfo.name : '';
  const archName = ARCHETYPE_TITLE[enemy.archetype] || 'Foe';
  return `${tierPrefix}${colName ? colName + ' ' : ''}${archName}`.trim();
}

function createEmptyEnemyProjectile() {
  return {
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 4.5, damage: 10,
    color: '#ff3b52', coreColor: '#ffffff', life: 0, chillOnHit: false,
    isHeavy: false, fromMiniBoss: false, sourceName: 'Enemy Bolt',
  };
}
function createEmptyEnemyMine() {
  return {
    active: false, x: 0, y: 0, radius: 9, blastRadius: 34, damage: 12,
    color: '#b84dff', fuse: 4.0, maxFuse: 4.0, phase: 0, sourceName: 'Weaver Mine', _warned: false,
  };
}
function createEmptyFallingVfx() {
  return {
    active: false, x: 0, y: 0, vx: 0, vy: 0, colorHex: '#39c5ff',
    archetype: 'slime', scale: 1, life: 0, maxLife: 0.65, spin: 0,
  };
}

export function createEnemyInstance(id, archetype, tier, colorInfo, x, y, roomIndex, rng, opts = {}) {
  const base = BASE_ARCHETYPE_STATS[archetype] || BASE_ARCHETYPE_STATS.slime;
  const scale = TIER_SCALE[tier] || 1.0;
  const greedStacks = opts.greedStacks || 0;
  const isEclipse = Boolean(opts.isEclipse);
  const redTempo = tier === 'common' && colorInfo.id === 'red' ? 1.15 : 1.0;

  const tierHpMult = tier === 'miniboss' ? 4.8 : tier === 'elite' ? 2.15 : 1.0;
  const eclipseHpMult = isEclipse ? 1.38 : 1.0;
  const loopCount = Math.floor((Math.max(1, roomIndex) - 1) / 30);
  const endlessHpMult = roomIndex > 30 ? Math.pow(1.16, roomIndex - 30) : 1.0;
  const endlessSpdMult = Math.min(1.4, 1 + loopCount * 0.04);
  const hpMult = (1 + greedStacks * 0.25) * tierHpMult * eclipseHpMult * endlessHpMult;
  const spdMult = (1 + greedStacks * 0.15) * redTempo * (isEclipse ? 1.12 : 1.0) * endlessSpdMult;
  const hp = Math.round((base.hp + Math.floor((roomIndex - 1) * 7.5)) * hpMult);

  return {
    id,
    archetype,
    tier,
    scale,
    x,
    y,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    radius: Math.round(base.radius * (tier === 'miniboss' ? 1.65 : tier === 'elite' ? 1.25 : 1.0) * 10) / 10,
    hp,
    maxHp: hp,
    colorInfo,
    colorId: colorInfo.id,
    colorHex: colorInfo.hex,
    coreHex: colorInfo.coreHex,
    darkHex: colorInfo.darkHex,
    spawning: !opts.instant,
    spawnTimer: opts.instant ? 0 : (opts.spawnDuration || SUMMON_DURATION),
    spawnDuration: opts.spawnDuration || SUMMON_DURATION,
    spawnDelay: opts.instant ? 0 : (opts.spawnDelay || 0),
    state: 'idle', // 'idle' | 'windup' | 'hop' | 'charge' | 'stun'
    stateTimer: rng ? rng.range(0.35, 0.95) : 0.6,
    attackTimer: rng ? rng.range(0.65, base.cd) : base.cd * 0.7,
    attackCooldown: base.cd / redTempo,
    signatureTimer: tier === 'miniboss' ? 3.2 : 999,
    pulseCount: 0,
    hopDuration: 0.34,
    hopElapsed: 0,
    hopDirX: 0,
    hopDirY: 0,
    hopZ: 0,
    hopSpeed: base.speed * spdMult * (rng ? rng.range(0.94, 1.08) : 1.0),
    moveDirAngle: rng ? rng.range(0, Math.PI * 2) : 0,
    zigTimer: rng ? rng.range(0.4, 1.0) : 0.7,
    sentinelDiag: (id % 2) === 1,
    hitFlash: 0,
    animOffset: rng ? rng.range(0, 6) : 0,
    alive: true,
    // Status Effects
    burnTimer: 0,
    burnTickTimer: 0,
    burnDps: 0,
    chillTimer: 0,
    corrodeTimer: 0,
    contagionTimer: 0,
    contagionDamage: 0,
    stasisTimer: 0,
    ringStatusTimer: 0,
    // Patch 4D-3 status & RoR2 debuff fields
    charStacks: 0,
    charTimer: 0,
    charTickTimer: 0,
    prismHitCount: 0,
    shatteredTimer: 0,
    deepChillTimer: 0,
    // Last hit metadata for kill attribution
    lastPlayer: null,
    // Patch 4A.5 procedural animation & impact juice fields
    walkPhase: rng ? rng.range(0, Math.PI * 2) : 0,
    facingAngle: Math.PI / 2,
    prevX: x,
    prevY: y,
    hitSquash: 1.0,
    hitTilt: 0,
    prevState: 'idle',
    landWobble: 0,
    pawDustTimer: 0,
    eyeLookX: 0,
    eyeLookY: 1,
    _countedKill: false,
  };
}

export function createEnemyManager() {
  const list = [];
  const lootOrbs = [];
  let nextId = 1;

  const sparks = Array.from({ length: MAX_SPARKS }, createEmptySpark);
  let sparkCursor = 0;
  const healEmbers = Array.from({ length: MAX_HEAL_EMBERS }, createEmptyEmber);
  let emberCursor = 0;
  const projectiles = Array.from({ length: MAX_ENEMY_PROJECTILES }, createEmptyEnemyProjectile);
  let projCursor = 0;
  const mines = Array.from({ length: MAX_ENEMY_MINES }, createEmptyEnemyMine);
  let mineCursor = 0;
  const fallingVfx = Array.from({ length: MAX_FALLING_VFX }, createEmptyFallingVfx);
  let fallCursor = 0;

  let miniBossBanner = '';
  let miniBossBannerTimer = 0;
  let bossBanner = null;
  let bossBannerTimer = 0;
  let waveBanner = '';
  let waveBannerTimer = 0;
  let pendingWave2 = null;
  let currentWaveNumber = 1;
  let totalWavesInRoom = 1;
  let currentSquadName = '';
  let internalRoomsSinceMiniBoss = 3;

  function acquirePool(pool, getCursor, setCursor, cap) {
    let cursor = getCursor();
    for (let i = 0; i < cap; i++) {
      const idx = (cursor + i) % cap;
      if (!pool[idx].active) {
        setCursor((idx + 1) % cap);
        return pool[idx];
      }
    }
    const item = pool[cursor];
    setCursor((cursor + 1) % cap);
    return item;
  }

  function spawnSpark(x, y, value = 1) {
    const s = acquirePool(sparks, () => sparkCursor, (v) => (sparkCursor = v), MAX_SPARKS);
    const a = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * 52;
    s.active = true; s.x = x; s.y = y; s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd;
    s.value = value; s.life = 16; s.phase = Math.random() * Math.PI * 2; s.vacuumed = false;
  }

  // Room-clear global auto-vacuum (Patch v1.0.1)
  function vacuumAllSparks() {
    let count = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      s.vacuumed = true;
      s.life = Math.max(s.life, 10);
      count++;
    }
    return count;
  }

  // Guarantee zero lost gold when entering the exit portal while Sparks are still flying
  function collectAllRemainingSparks(player, combat = null) {
    if (!player) return 0;
    let total = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      s.active = false;
      s.vacuumed = false;
      total += s.value;
    }
    if (total > 0) {
      player.sparks = (player.sparks || 0) + total;
      player.sparksCollectedTotal = (player.sparksCollectedTotal || 0) + total;
      FireworkSynth.playSparkPickup(player.x);
      if (combat) {
        combat.spawnFloatingText(player.x, player.y - 26, `+${total} SPARKS`, '#FFE58F', false);
      }
    }
    return total;
  }

  function spawnHealEmber(x, y, heal = 6, kind = 'vitality') {
    const h = acquirePool(healEmbers, () => emberCursor, (v) => (emberCursor = v), MAX_HEAL_EMBERS);
    const a = Math.random() * Math.PI * 2;
    const spd = 22 + Math.random() * 40;
    h.active = true; h.x = x; h.y = y; h.vx = Math.cos(a) * spd; h.vy = Math.sin(a) * spd;
    h.heal = heal; h.kind = kind; h.life = 9999; h.phase = Math.random() * Math.PI * 2;
  }

  function spawnEnemyProjectile(x, y, vx, vy, opts = {}) {
    const p = acquirePool(projectiles, () => projCursor, (v) => (projCursor = v), MAX_ENEMY_PROJECTILES);
    p.active = true;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.radius = opts.radius || 4.5;
    p.damage = opts.damage || 10;
    p.color = opts.color || '#ff3b52';
    p.coreColor = opts.coreColor || '#ffffff';
    p.life = opts.life || 3.2;
    p.chillOnHit = Boolean(opts.chillOnHit);
    p.isHeavy = Boolean(opts.isHeavy);
    p.fromMiniBoss = Boolean(opts.fromMiniBoss);
    p.sourceName = opts.sourceName || 'Enemy Bolt';
    return p;
  }

  function spawnEnemyMine(x, y, color = '#b84dff', damage = 12, sourceName = 'Weaver Mine') {
    const m = acquirePool(mines, () => mineCursor, (v) => (mineCursor = v), MAX_ENEMY_MINES);
    m.active = true;
    m.x = Math.max(FLOOR_MIN_X + 14, Math.min(FLOOR_MAX_X - 14, x));
    m.y = Math.max(FLOOR_MIN_Y + 14, Math.min(FLOOR_MAX_Y - 14, y));
    m.radius = 9;
    m.blastRadius = 34;
    m.damage = damage;
    m.color = color;
    m.fuse = 4.0;
    m.maxFuse = 4.0;
    m.phase = Math.random() * Math.PI * 2;
    m.sourceName = sourceName;
    m._warned = false;
    return m;
  }

  function spawnFallingTumble(e) {
    const f = acquirePool(fallingVfx, () => fallCursor, (v) => (fallCursor = v), MAX_FALLING_VFX);
    f.active = true;
    f.x = e.x; f.y = e.y;
    f.vx = e.kbVx * 0.25; f.vy = 18;
    f.colorHex = e.colorHex;
    f.archetype = e.archetype;
    f.scale = e.scale || 1;
    f.life = 0.65; f.maxLife = 0.65; f.spin = 0;
  }

  function clearPickups() {
    for (let i = 0; i < MAX_SPARKS; i++) sparks[i].active = false;
    for (let i = 0; i < MAX_HEAL_EMBERS; i++) healEmbers[i].active = false;
    for (let i = 0; i < MAX_ENEMY_PROJECTILES; i++) projectiles[i].active = false;
    for (let i = 0; i < MAX_ENEMY_MINES; i++) mines[i].active = false;
    for (let i = 0; i < MAX_FALLING_VFX; i++) fallingVfx[i].active = false;
    lootOrbs.length = 0;
    miniBossBanner = '';
    miniBossBannerTimer = 0;
    bossBanner = null;
    bossBannerTimer = 0;
    waveBanner = '';
    waveBannerTimer = 0;
    pendingWave2 = null;
    currentWaveNumber = 1;
    totalWavesInRoom = 1;
    currentSquadName = '';
  }

  function getActiveMiniBoss() {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.alive && e.tier === 'miniboss') return e;
    }
    return null;
  }

  function getActiveBoss() {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.alive && e.isBoss) return e;
    }
    return null;
  }

  function spawnBiomeBoss(arena, roomIndex, player = null) {
    const greedStacks = (player && player.cursed && player.cursed.greeds_spark) || 0;
    const boss = createBossEntity(nextId++, arena.biomeId, roomIndex, arena, { greedStacks });
    list.push(boss);
    bossBanner = {
      kicker: boss.isEclipse ? `LOOP ${arena.loop || 2} · ECLIPSE BOSS` : 'BOSS ENCOUNTER',
      name: boss.bossName,
      title: boss.bossTitle,
      color: boss.colorHex,
    };
    bossBannerTimer = 2.8;
    return boss;
  }

  function spawnEclipseElites(boss, count, arena) {
    const roomIdx = boss._lastRoomIndex || 35;
    const placed = [];
    for (let i = 0; i < count; i++) {
      const pt = pickValidScatterTarget(boss.x, boss.y, 62, 118, placed, 46, null, arena);
      placed.push(pt);
      const arch = ENEMY_ARCHETYPES[(boss.phase + i) % ENEMY_ARCHETYPES.length];
      const col = ELITE_COLORS[(boss.phase + i) % ELITE_COLORS.length];
      list.push(createEnemyInstance(nextId++, arch, 'elite', col, pt.x, pt.y, roomIdx, null, {
        isEclipse: true,
        instant: true,
      }));
    }
  }

  function spawnBomberImps(x, y, count, arena) {
    const placed = [];
    for (let i = 0; i < count; i++) {
      const pt = pickValidScatterTarget(x, y, 36, 78, placed, 40, null, arena);
      placed.push(pt);
      const col = COMMON_COLORS[0]; // Red Bomber Imp
      list.push(createEnemyInstance(nextId++, 'bomber_imp', 'common', col, pt.x, pt.y, 20, null, {
        isEclipse: Boolean(arena && arena.isEclipse),
        instant: true,
      }));
    }
  }

  function notifyPowderBarrelExplosion(bx, by, combat) {
    const boss = getActiveBoss();
    if (boss && boss.bossId === 'fusewarden') {
      shatterFusewardenArmor(boss, bx, by, combat);
    }
  }

  function notifyLanternPopped(lx, ly, combat, player) {
    const boss = getActiveBoss();
    if (boss && boss.bossId === 'grand_lantern') {
      backfireGrandLantern(boss, lx, ly, combat, api, player);
    }
  }

  function spawnMiniBoss(runRng, roomIndex, arena, playerX, playerY, player = null, forcedArchetype = null, forcedColor = null) {
    const mbRng = runRng ? runRng.deriveSeed(roomIndex, `MINIBOSS_${nextId}`) : null;
    const arch = forcedArchetype || (mbRng ? mbRng.pick(ENEMY_ARCHETYPES) : ENEMY_ARCHETYPES[Math.floor(Math.random() * ENEMY_ARCHETYPES.length)]);
    const col = forcedColor || (mbRng ? mbRng.pick(MINIBOSS_COLORS) : MINIBOSS_COLORS[Math.floor(Math.random() * MINIBOSS_COLORS.length)]);
    const pos = mbRng ? findValidSpawnPoint(arena, mbRng, playerX, playerY, 96) : { x: (FLOOR_MIN_X + FLOOR_MAX_X) / 2, y: FLOOR_MIN_Y + 72 };
    const greedStacks = (player && player.cursed && player.cursed.greeds_spark) || 0;
    const mb = createEnemyInstance(nextId++, arch, 'miniboss', col, pos.x, pos.y, roomIndex, mbRng, {
      greedStacks,
      isEclipse: Boolean(arena && arena.isEclipse),
      instant: true,
    });
    list.push(mb);
    miniBossBanner = `MINI-BOSS: ${col.name.toUpperCase()} ${ARCHETYPE_LABELS[arch]}`;
    miniBossBannerTimer = 2.8;
    FireworkSynth.playMiniBossSpawn(mb.x);
    return mb;
  }

  function spawnWaveBatch(count, squad, roomIndex, arena, enemyRng, playerX, playerY, spawnCfg, greedStacks, isEclipse, eliteTracker, spawnDuration = SUMMON_DURATION, staggerDelay = 0.065) {
    const archPool = squad.archetypes;
    for (let i = 0; i < count; i++) {
      const pos = findValidSpawnPoint(arena, enemyRng, playerX, playerY, 128);
      const arch = enemyRng.pick(archPool);
      const canRollElite = spawnCfg.eliteChance > 0 && eliteTracker.count < spawnCfg.maxElites;
      const isElite = canRollElite && enemyRng.chance(spawnCfg.eliteChance);
      if (isElite) eliteTracker.count++;
      const tier = isElite ? 'elite' : 'common';
      const color = enemyRng.pick(isElite ? ELITE_COLORS : COMMON_COLORS);
      const e = createEnemyInstance(nextId++, arch, tier, color, pos.x, pos.y, roomIndex, enemyRng, {
        greedStacks,
        isEclipse,
        spawnDuration,
        spawnDelay: i * staggerDelay,
      });
      list.push(e);
    }
  }

  function spawnRoomEnemies(runRng, roomIndex, arena, playerX, playerY, player = null, opts = {}) {
    list.length = 0;
    clearPickups();
    const rs = opts.runState || null;
    if (roomIndex === 1 && !rs) {
      internalRoomsSinceMiniBoss = 3;
    }
    const getGap = () => (rs && Number.isFinite(rs.roomsSinceLastMiniBoss) ? rs.roomsSinceLastMiniBoss : internalRoomsSinceMiniBoss);
    const setGap = (v) => {
      internalRoomsSinceMiniBoss = v;
      if (rs) rs.roomsSinceLastMiniBoss = v;
    };

    if (opts.skipSpawn) {
      setGap(getGap() + 1);
      return;
    }
    if (opts.forceBoss || isBossRoom(roomIndex)) {
      setGap(getGap() + 1);
      spawnBiomeBoss(arena, roomIndex, player);
      return;
    }

    const enemyRng = runRng.deriveSeed(roomIndex, 'ENEMIES');
    const isEclipse = Boolean(arena && arena.isEclipse);
    const wavePlan = getWavePlan(roomIndex, isEclipse);
    const greedStacks = (player && player.cursed && player.cursed.greeds_spark) || 0;
    const colossusStacks = (player && player.cursed && player.cursed.colossus_powder) || 0;
    const squad = pickSquadForRoom(roomIndex, isEclipse, enemyRng);
    const spawnCfg = getSpawnConfig(roomIndex, isEclipse, colossusStacks);
    const eliteTracker = { count: 0 };

    currentWaveNumber = 1;
    totalWavesInRoom = 2;
    currentSquadName = squad.name;

    // Wave 1 spawns immediately (4–6 active foes, up to 7 in Eclipse)
    spawnWaveBatch(wavePlan.wave1, squad, roomIndex, arena, enemyRng, playerX, playerY, spawnCfg, greedStacks, isEclipse, eliteTracker, SUMMON_DURATION, 0.065);
    FireworkSynth.playEnemyWaveSpawn(1);

    // Queue Wave 2 reinforcement (spawns with 0.9s summon circles when <= 1 foe left, <= 2 in Eclipse)
    pendingWave2 = {
      count: wavePlan.wave2,
      squad,
      roomIndex,
      enemyRng,
      runRng,
      spawnCfg,
      greedStacks,
      isEclipse,
      eliteTracker,
      triggered: false,
    };

    // Mini-Boss rare spawn: 0% R1-5 / Boss / Event; 4% base +0.6%/5 rooms (cap 12% Loop 1 / 18% Eclipse)
    // Strict cooldown: at least 3 non-mini-boss rooms between spawns, strictly max 1 per room.
    const currentGap = getGap();
    if (spawnCfg.miniBossChance > 0 && currentGap >= 3 && enemyRng.chance(spawnCfg.miniBossChance)) {
      spawnMiniBoss(runRng, roomIndex, arena, playerX, playerY, player);
      setGap(0);
    } else {
      setGap(currentGap + 1);
    }
  }

  function aliveCount() {
    let n = 0;
    for (let i = 0; i < list.length; i++) if (list[i].alive) n++;
    return n;
  }

  function pendingWave2Count() {
    return pendingWave2 && !pendingWave2.triggered ? pendingWave2.count : 0;
  }

  function totalRemainingCount() {
    return aliveCount() + pendingWave2Count();
  }

  function getWaveInfo() {
    return {
      currentWave: currentWaveNumber,
      totalWaves: totalWavesInRoom,
      activeCount: aliveCount(),
      pendingCount: pendingWave2Count(),
      totalRemaining: totalRemainingCount(),
      squadName: currentSquadName,
    };
  }

  function countActiveStatuses(enemy) {
    let c = 0;
    if (enemy.burnTimer > 0) c++;
    if (enemy.chillTimer > 0 || (enemy.deepChillTimer || 0) > 0) c++;
    if (enemy.corrodeTimer > 0) c++;
    if (enemy.contagionTimer > 0) c++;
    if (enemy.stasisTimer > 0) c++;
    if ((enemy.charTimer || 0) > 0) c++;
    if ((enemy.shatteredTimer || 0) > 0) c++;
    return c;
  }

  function applyStatus(enemy, statusType, duration, power = 1, combat = null, isRingLayer = false) {
    if (!enemy || !enemy.alive || enemy.spawning) return;
    if (isRingLayer) enemy.ringStatusTimer = Math.max(enemy.ringStatusTimer || 0, duration);
    if (statusType === 'burn') {
      enemy.burnTimer = Math.max(enemy.burnTimer, duration);
      enemy.burnDps = Math.max(enemy.burnDps, power);
      if (enemy.burnTickTimer <= 0) enemy.burnTickTimer = 0.4;
    } else if (statusType === 'chill') {
      enemy.chillTimer = Math.max(enemy.chillTimer, duration);
    } else if (statusType === 'corrode') {
      enemy.corrodeTimer = Math.max(enemy.corrodeTimer, duration);
    } else if (statusType === 'contagion') {
      enemy.contagionTimer = Math.max(enemy.contagionTimer, duration);
      enemy.contagionDamage = Math.max(enemy.contagionDamage, power);
    } else if (statusType === 'stasis') {
      enemy.stasisTimer = Math.max(enemy.stasisTimer, duration);
      if (!enemy.isBoss) {
        enemy.vx = 0; enemy.vy = 0; enemy.hopZ = 0; enemy.state = 'idle';
      }
      if (combat) combat.spawnRing(enemy.x, enemy.y, 18 * enemy.scale, '#5E60CE', 0.22);
    }
  }

  function findNearest(x, y, maxDist, excludeIds = null) {
    let best = null, bestD = maxDist;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.spawning) continue;
      if (excludeIds && excludeIds.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function findHighestHpEnemy() {
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.spawning) continue;
      if (!best || e.hp > best.hp) best = e;
    }
    return best;
  }

  function pullEnemiesToward(x, y, radius, strength, dt) {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.spawning || e.isBoss) continue;
      const dx = x - e.x, dy = y - e.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d <= radius) {
        const pull = strength * (1 - d / (radius * 1.25)) * dt * (e.tier === 'miniboss' ? 0.55 : 1.0);
        e.x += (dx / d) * pull;
        e.y += (dy / d) * pull;
      }
    }
  }

  function clearEnemyProjectilesNear(x, y, radius = 190) {
    for (let i = 0; i < MAX_ENEMY_PROJECTILES; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      if (Math.hypot(p.x - x, p.y - y) <= radius) {
        p.active = false;
      }
    }
  }

  // Electrify a Sunken Gardens water pool -> shocks ALL enemies inside for 0.6s!
  function electrifyWaterPool(pool, arena, combat, player = null, bonusDmg = 18) {
    if (!pool || !arena) return;
    const wasActive = pool.electrifiedTimer > 0.25;
    pool.electrifiedTimer = 0.6;
    if (!wasActive && combat) {
      combat.spawnRing(pool.x, pool.y, Math.max(pool.rx, pool.ry) * 0.85, '#00F5FF', 0.28);
      combat.spawnFloorFlash(pool.x, pool.y, Math.max(pool.rx, pool.ry) * 1.25, '#FFE854', 0.28);
      FireworkSynth.playWaterZap(pool.x);
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.spawning) continue;
      if (e.isBoss && e.bossId === 'mire_hydra' && e.submerged && isPointInWater(arena, e.x, e.y) === pool) {
        shortCircuitHydra(e, combat, pool);
        continue;
      }
      if (isPointInWater(arena, e.x, e.y) === pool) {
        if (combat) combat.spawnLightningArc(pool.x, pool.y, e.x, e.y, '#00F5FF');
        damageEnemy(e, bonusDmg, pool.x, pool.y, 40, combat, {
          colorHex: '#00F5FF',
          depth: MAX_CHAIN_DEPTH,
          player,
          fromStaticFuse: true,
        });
      }
    }
  }

  function handleDeathEffects(enemy, combat, player, depth, effectiveMaxDepth, arena, skipImpBomb = false) {
    if (!enemy._countedKill) {
      enemy._countedKill = true;
      if (player) player.foesSlain = (player.foesSlain || 0) + 1;
    }
    const passives = (player && player.passives) || {};
    const cursed = (player && player.cursed) || {};
    const procMult = 1 + (cursed.overpacked_powder || 0) * 0.6;

    const hadContagion = enemy.contagionTimer > 0;
    const contagionDmg = enemy.contagionDamage || 22;

    // Boss defeat: dramatic firework finale + heavy Sparks shower!
    if (enemy.isBoss) {
      triggerBossDeathFinale(enemy, combat);
      for (let sd = 0; sd < 24; sd++) spawnSpark(enemy.x, enemy.y, 2);
      if (combat) combat.triggerHitstop(HITSTOP_KILL * 2);
      return;
    }

    // Mini-Boss drops radiant floating RoR2 Loot Orb!
    if (enemy.tier === 'miniboss') {
      let ox = Math.max(FLOOR_MIN_X + 20, Math.min(FLOOR_MAX_X - 20, enemy.x));
      let oy = Math.max(FLOOR_MIN_Y + 20, Math.min(FLOOR_MAX_Y - 20, enemy.y));
      if (arena && isPointBlocked(arena, ox, oy, 14)) {
        const safe = pickValidScatterTarget(ox, oy, 24, 68, [], 0, null, arena);
        ox = safe.x;
        oy = safe.y;
      }
      lootOrbs.push({
        x: ox,
        y: oy,
        phase: 0,
        collected: false,
      });
      FireworkSynth.playLootOrbDrop(enemy.x);
      if (combat) {
        combat.spawnBurst(enemy.x, enemy.y, '#FFE042', '#FFFFFF', 36, 210, 0.72, 68);
        combat.spawnFloatingText(enemy.x, enemy.y - 26, 'LOOT ORB!', '#FFE854', true);
        combat.addShake(7.0, 0.30);
      }
    }

    // Sparks shards
    const greedStacks = cursed.greeds_spark || 0;
    const baseSparks = enemy.tier === 'miniboss' ? 8 : enemy.tier === 'elite' ? 3 : 1 + (enemy.id % 2);
    const sparkDrops = Math.min(12, baseSparks * (1 + greedStacks));
    for (let sd = 0; sd < sparkDrops; sd++) spawnSpark(enemy.x, enemy.y, 1);

    // Natural Vitality Drops during combat (independent of Siphon Wick!)
    const hpRatio = player && player.maxHp > 0 ? player.hp / player.maxHp : 1;
    if (enemy.tier === 'miniboss') {
      spawnHealEmber(enemy.x - 10, enemy.y, 10, 'vitality');
      spawnHealEmber(enemy.x + 10, enemy.y, 10, 'vitality');
    } else if (enemy.tier === 'elite') {
      if (Math.random() < 0.18) {
        spawnHealEmber(enemy.x, enemy.y, 10, 'vitality');
        if (combat) combat.spawnRing(enemy.x, enemy.y, 20, '#4DFF9B', 0.24);
      }
    } else {
      // Common: 6% base, smart desperation assist gently nudges up to 10% below 40% HP
      const commonHealChance = hpRatio < 0.40 ? 0.10 : 0.06;
      if (Math.random() < commonHealChance) {
        spawnHealEmber(enemy.x, enemy.y, 6, 'vitality');
        if (combat) combat.spawnRing(enemy.x, enemy.y, 16, '#4DFF9B', 0.22);
      }
    }

    // Passive: Siphon Wick (uses centralized 57-Spark Clover luck helper!)
    const siphonStacks = passives.siphon_wick || 0;
    const cloverStacks = passives.spark_clover || 0;
    if (siphonStacks > 0) {
      const healChance = Math.min(0.95, (0.18 + (siphonStacks - 1) * 0.12) * procMult);
      if (rollProcChance(healChance, cloverStacks)) spawnHealEmber(enemy.x, enemy.y, 3, 'ember');
    }

    // Patch 4D-3 Kill Passives:
    if (player && player.alive) {
      // Cinder Brooch: +8 temporary Barrier HP (+6/extra stack, cap 50% Max HP)
      const broochStacks = passives.cinder_brooch || 0;
      if (broochStacks > 0) {
        grantBarrier(player, 8 + (broochStacks - 1) * 6);
      }

      // Soulbound Fuse: shave 1.5s (+0.8s/extra stack) off Active Firework cooldown
      const soulStacks = passives.soulbound_fuse || 0;
      if (soulStacks > 0 && player.activeCooldown > 0) {
        const shave = 1.5 + (soulStacks - 1) * 0.8;
        player.activeCooldown = Math.max(0, player.activeCooldown - shave);
      }

      // Blizzard Halo: expand swirling frost-spark aura around wizard (4.5s, up to 5 stacks)
      const blizStacks = passives.blizzard_halo || 0;
      if (blizStacks > 0) {
        player.blizzardTimer = 4.5;
        player.blizzardStacks = Math.min(5, (player.blizzardStacks || 0) + 1);
      }
    }

    if (combat) {
      combat.spawnBurst(enemy.x, enemy.y, enemy.colorHex, enemy.coreHex, 20, 148, 0.46, 28 * enemy.scale);
      combat.spawnSplatter(enemy.x, enemy.y + 4, enemy.colorHex, enemy.tier === 'miniboss' ? 10 : 6);
      combat.spawnFloorFlash(enemy.x, enemy.y + 2, 46 * enemy.scale, enemy.colorHex, 0.34);
      combat.addShake(enemy.tier === 'miniboss' ? 6.0 : 3.2, 0.14);
      combat.triggerHitstop(HITSTOP_KILL);

      // Blackpowder Gasoline: ignite ALL foes within 85 + 20*stack logical px with heavy Burn DoT!
      const gasStacks = passives.blackpowder_gasoline || 0;
      if (gasStacks > 0) {
        const gasRad = 85 + gasStacks * 20;
        const gasDps = 18 + (gasStacks - 1) * 10;
        combat.spawnRing(enemy.x, enemy.y, gasRad, '#FF6B2B', 0.34);
        combat.spawnFloorFlash(enemy.x, enemy.y, gasRad * 1.1, '#FF6B2B', 0.30);
        for (let j = 0; j < list.length; j++) {
          const o = list[j];
          if (!o.alive || o.spawning || o.id === enemy.id) continue;
          if (Math.hypot(o.x - enemy.x, o.y - enemy.y) <= gasRad + o.radius) {
            applyStatus(o, 'burn', 3.5, gasDps, combat);
          }
        }
      }

      // Chain Detonator: defeated enemies explode in a fiery lava shockwave ring!
      const chainDetStacks = passives.chain_detonator || 0;
      if (chainDetStacks > 0 && depth < effectiveMaxDepth) {
        const cdRad = 48 * (1 + (chainDetStacks - 1) * 0.20);
        const cdDmg = Math.round(28 * (1 + (chainDetStacks - 1) * 0.40));
        combat.spawnBurst(enemy.x, enemy.y, '#FF4F38', '#FFE042', 18, 165, 0.38, cdRad, 0.72);
        combat.spawnRing(enemy.x, enemy.y, cdRad * 1.1, '#FF8C24', 0.28);
        for (let j = 0; j < list.length; j++) {
          const o = list[j];
          if (!o.alive || o.spawning || o.id === enemy.id) continue;
          if (Math.hypot(o.x - enemy.x, o.y - enemy.y) <= cdRad + o.radius) {
            damageEnemy(o, cdDmg, enemy.x, enemy.y, 125, combat, {
              colorHex: '#FF4F38', depth: depth + 1, player, arena, procCoeff: 0.4,
            });
          }
        }
      }

      // Bomber Imp detonates on death (damages nearby enemies too!)
      if (!skipImpBomb && enemy.archetype === 'bomber_imp' && depth < effectiveMaxDepth) {
        detonateImpBomb(enemy, player, combat, depth + 1, arena);
      }

      // Elite Green releases toxic corrosive cloud on death
      if (enemy.tier === 'elite' && enemy.colorId === 'green') {
        combat.spawnZone('corrode', enemy.x, enemy.y, 44, '#4DFF6E', '#C2FFCE', 3.0, 5, MAX_CHAIN_DEPTH);
      }

      // Encore Spark
      const encoreStacks = passives.encore_spark || 0;
      if (encoreStacks > 0 && depth < effectiveMaxDepth && combat.spawnEncoreRocket) {
        for (let es = 0; es < Math.min(5, encoreStacks); es++) {
          combat.spawnEncoreRocket(enemy.x, enemy.y, player, depth + 1);
        }
      }

      // Ceremonial Rockets (Legendary): launch 3 seeking spirit-rockets (+1/stack, 0.5 proc coeff)
      const cereStacks = passives.ceremonial_rockets || 0;
      if (cereStacks > 0 && depth < effectiveMaxDepth && combat.spawnCeremonialRocket) {
        const count = Math.min(7, 3 + (cereStacks - 1));
        for (let cr = 0; cr < count; cr++) {
          combat.spawnCeremonialRocket(enemy.x, enemy.y, player, depth + 1);
        }
      }

      // Curse: Overpacked Powder
      if ((cursed.overpacked_powder || 0) > 0) {
        const ex = enemy.x, ey = enemy.y;
        combat.spawnBurst(ex, ey, '#FF2E78', '#FFE042', 18, 150, 0.38, 42);
        if (player && player.alive && Math.hypot(player.x - ex, player.y - ey) <= 44) {
          damagePlayer(player, 10, ex, ey, combat, api, 'Overpacked Powder Blast');
        }
      }

      // Contagion death burst
      if (hadContagion && depth < effectiveMaxDepth) {
        const ex = enemy.x, ey = enemy.y;
        combat.spawnBurst(ex, ey, '#B5FF2B', '#FFFFFF', 22, 165, 0.44, 52);
        for (let j = 0; j < list.length; j++) {
          const o = list[j];
          if (!o.alive || o.spawning) continue;
          if (Math.hypot(o.x - ex, o.y - ey) <= 58 + o.radius) {
            applyStatus(o, 'contagion', 4.5, contagionDmg, combat);
            damageEnemy(o, contagionDmg, ex, ey, 90, combat, {
              colorHex: '#B5FF2B', depth: depth + 1, player, arena,
            });
          }
        }
      }
    }
  }

  function detonateImpBomb(imp, player, combat, depth = 0, arena = null) {
    const bx = imp.x, by = imp.y;
    const rad = 42 * imp.scale;
    FireworkSynth.playImpDetonation(bx);
    combat.spawnBurst(bx, by, imp.colorHex, '#FFE042', 24, 175, 0.42, rad);
    combat.spawnFloorFlash(bx, by, rad * 1.4, '#FF8C24', 0.34);
    combat.addShake(4.2, 0.16);
    if (player && player.alive && Math.hypot(player.x - bx, player.y - by) <= rad) {
      damagePlayer(player, 14, bx, by, combat, api, `${formatEnemyName(imp)} Blast`);
    }
    // Bomber Imp blast damages nearby enemies too!
    for (let j = 0; j < list.length; j++) {
      const o = list[j];
      if (!o.alive || o.spawning || o.id === imp.id) continue;
      if (Math.hypot(o.x - bx, o.y - by) <= rad + o.radius) {
        damageEnemy(o, 22, bx, by, 145, combat, {
          colorHex: '#FF8C24', depth: Math.min(MAX_CHAIN_DEPTH, depth), player, arena,
        });
      }
    }
    // Chain ignite nearby oil/barrels if inside Powder Arsenal
    if (arena && arena.biomeId === 'powder_arsenal' && combat.triggerPowderAt) {
      combat.triggerPowderAt(bx, by, rad, arena, api, depth);
    }
  }

  function damageEnemy(enemy, amount, sourceX, sourceY, knockback, combat, opts = {}) {
    if (!enemy || !enemy.alive || enemy.spawning) return false;

    const depth = opts.depth || 0;
    const isCrit = Boolean(opts.isCrit);
    const ignoreCorrode = Boolean(opts.ignoreCorrode);
    const procCoeff = Number.isFinite(opts.procCoeff) ? opts.procCoeff : 1.0;
    const player = opts.player || enemy.lastPlayer || null;
    if (player) enemy.lastPlayer = player;
    const arena = opts.arena || null;

    const passives = (player && player.passives) || {};
    const cursed = (player && player.cursed) || {};
    const effectiveMaxDepth = Math.min(5, MAX_CHAIN_DEPTH + (cursed.overpacked_powder || 0));
    const procMult = 1 + (cursed.overpacked_powder || 0) * 0.6;
    const cloverStacks = passives.spark_clover || 0;

    // Additive Damage Bucket (Patch 4D-1 + 4D-3)
    let additiveSum = Number.isFinite(opts.additiveBonus) ? opts.additiveBonus : 0;
    if ((passives.blast_catalyst || 0) > 0 && countActiveStatuses(enemy) >= 2) {
      additiveSum += 0.25 + (passives.blast_catalyst - 1) * 0.20;
    }
    if (opts.isSparkHit && (passives.chromatic_resonance || 0) > 0 && enemy.ringStatusTimer > 0) {
      additiveSum += 0.35 + (passives.chromatic_resonance - 1) * 0.25;
    }
    // First-Strike Fuse: +35% (+25%/extra stack) additive dmg vs enemies above 85% HP
    const fsStacks = passives.first_strike_fuse || 0;
    if (fsStacks > 0 && enemy.hp > enemy.maxHp * 0.85) {
      additiveSum += 0.35 + (fsStacks - 1) * 0.25;
    }
    // Lens of Brilliance: +10% Crit chance per stack (cap 100%)
    let didCrit = isCrit;
    const lensStacks = passives.lens_of_brilliance || 0;
    if (!didCrit && lensStacks > 0 && !opts.ignoreCrit) {
      const critChance = Math.min(1.0, lensStacks * 0.10);
      if (Math.random() < critChance) didCrit = true;
    }
    // Frenzy Flint: Critical strikes grant +10% fire rate for 4s (max 3 + 2*stack)
    if (didCrit && player && (passives.frenzy_flint || 0) > 0) {
      const cap = 3 + 2 * passives.frenzy_flint;
      player.frenzyTimer = 4.0;
      player.frenzyStacks = Math.min(cap, (player.frenzyStacks || 0) + 1);
    }

    let finalDmg = amount * Math.max(0.1, 1 + additiveSum);

    if (enemy.isBoss) {
      const bMod = getBossDamageModifier(enemy, opts);
      if (bMod.blocked) {
        if (combat && bMod.label) {
          combat.spawnFloatingText(enemy.x, enemy.y - 34, bMod.label, '#90e0ff', false);
        }
        return false;
      }
      finalDmg *= bMod.mult;
      if (bMod.label && combat && bMod.label === 'ARMOR SHATTERED!') {
        combat.spawnFloatingText(enemy.x, enemy.y - 44, bMod.label, '#ffe042', true);
      }
    }
    if (!ignoreCorrode && enemy.corrodeTimer > 0) finalDmg *= 1.25;
    // Shattering Prism vulnerability multiplier (+50% + 20%/extra stack for 6s)
    const prismStacks = passives.shattering_prism || 0;
    if (prismStacks > 0 && (enemy.shatteredTimer || 0) > 0) {
      finalDmg *= 1 + 0.50 + (prismStacks - 1) * 0.20;
    }
    if (didCrit) {
      finalDmg *= 1.75;
      FireworkSynth.playCritImpact(enemy.x);
    }
    finalDmg = Math.max(1, Math.round(finalDmg));

    // Shattering Prism hit counter: every 5 hits shatters target's defenses!
    if (prismStacks > 0 && procCoeff > 0 && depth <= effectiveMaxDepth) {
      enemy.prismHitCount = (enemy.prismHitCount || 0) + 1;
      if (enemy.prismHitCount % 5 === 0) {
        enemy.shatteredTimer = 6.0;
        FireworkSynth.playShattered(enemy.x);
        if (combat) {
          combat.spawnRing(enemy.x, enemy.y, 26 * enemy.scale, '#E070FF', 0.28);
          combat.spawnFloatingText(enemy.x, enemy.y - 26 * enemy.scale, 'SHATTERED!', '#E070FF', true);
        }
      }
    }

    // NO artificial boss damage clamping — apply 100% of real damage!
    enemy.hp -= finalDmg;
    if (player && finalDmg > 0) {
      recordCombatDamage(player, finalDmg);
    }
    enemy.hitFlash = didCrit ? 0.14 : 0.095;
    enemy.hitSquash = enemy.isBoss ? (didCrit ? 1.18 : 1.10) : (didCrit ? 1.42 : 1.28);
    const tiltSign = sourceX <= enemy.x ? 1 : -1;
    enemy.hitTilt = enemy.isBoss ? tiltSign * 0.08 : tiltSign * (didCrit ? 0.32 : 0.20);
    if (player && finalDmg > (player.highestSingleHit || 0)) {
      player.highestSingleHit = finalDmg;
    }

    if (!enemy.isBoss && knockback !== 0) {
      const dx = enemy.x - sourceX;
      const dy = enemy.y - sourceY;
      const dist = Math.hypot(dx, dy) || 1;
      const kbResist = enemy.tier === 'miniboss' ? 0.35 : enemy.tier === 'elite' ? 0.72 : 1.0;
      enemy.kbVx += (dx / dist) * knockback * kbResist;
      enemy.kbVy += (dy / dist) * knockback * kbResist;
    }

    if (combat && !opts.silentNumber) {
      const txtColor = didCrit ? '#FFE854' : opts.colorHex || '#FFFFFF';
      combat.spawnFloatingText(
        enemy.x + (Math.random() - 0.5) * 8,
        enemy.y - 16 * enemy.scale - (enemy.hopZ || 0),
        didCrit ? `${finalDmg}!` : `${finalDmg}`,
        txtColor,
        didCrit
      );
      if (didCrit) {
        combat.spawnRing(enemy.x, enemy.y, 26, '#FF2ECC', 0.22);
        combat.spawnRing(enemy.x, enemy.y, 16, '#FFE042', 0.15);
      }
    }

    // ---- On-hit Procs (all scaled by procCoeff & clover luck!) ----
    // 1. Serrated Cinders: 22% (+14%/extra stack) -> stacking Char bleed DoT (5 dmg/s for 3s, up to 5x)
    const serStacks = passives.serrated_cinders || 0;
    if (serStacks > 0 && procCoeff > 0 && !opts.fromDoT) {
      const serChance = Math.min(0.95, (0.22 + (serStacks - 1) * 0.14) * procMult * procCoeff);
      if (rollProcChance(serChance, cloverStacks)) {
        enemy.charTimer = 3.0;
        enemy.charStacks = Math.min(5, (enemy.charStacks || 0) + 1);
        if ((enemy.charTickTimer || 0) <= 0) enemy.charTickTimer = 0.5;
      }
    }

    // 2. Bottle Rocket Pack: 12% on hit -> homing skyrocket (220% base bolt dmg + 75%/stack, 0.5 proc coeff)
    const brpStacks = passives.bottle_rocket_pack || 0;
    if (brpStacks > 0 && procCoeff > 0 && depth < effectiveMaxDepth && combat && combat.spawnBottleRocket && !opts.fromBottleRocket) {
      const brpChance = Math.min(0.95, 0.12 * procMult * procCoeff);
      if (rollProcChance(brpChance, cloverStacks)) {
        const boltDmg = (player && player.magicDef && player.magicDef.damage) || 24;
        combat.spawnBottleRocket(player ? player.x : enemy.x, player ? player.y : enemy.y, player, boltDmg, depth + 1);
      }
    }

    // 3. Solar Ring: heavy hits (>= 40 dmg) erupt molten fire vortex (6s internal CD, +45% dmg/stack)
    const solarStacks = passives.solar_ring || 0;
    if (solarStacks > 0 && finalDmg >= 40 && player && (player.solarRingCd || 0) <= 0 && combat && depth < effectiveMaxDepth) {
      player.solarRingCd = 6.0;
      const sDmg = Math.round(18 * (1 + (solarStacks - 1) * 0.45));
      combat.spawnZone('willow', enemy.x, enemy.y, 56, '#FFA62B', '#FFE885', 2.8, sDmg, depth + 1);
      combat.spawnRing(enemy.x, enemy.y, 56, '#FFA62B', 0.36);
      combat.spawnFloatingText(enemy.x, enemy.y - 30, 'SOLAR RING!', '#FFA62B', true);
    }

    // 4. Frost Ring: heavy hits (>= 40 dmg) trigger glacial ring burst slowing 65% for 2.5s + shatter dmg (6s CD)
    const frostStacks = passives.frost_ring || 0;
    if (frostStacks > 0 && finalDmg >= 40 && player && (player.frostRingCd || 0) <= 0 && combat && depth < effectiveMaxDepth) {
      player.frostRingCd = 6.0;
      const fDmg = Math.round(42 * (1 + (frostStacks - 1) * 0.45));
      combat.spawnRing(enemy.x, enemy.y, 72, '#5CE1FF', 0.36);
      combat.spawnFloorFlash(enemy.x, enemy.y, 76, '#5CE1FF', 0.30);
      combat.spawnFloatingText(enemy.x, enemy.y - 30, 'FROST RING!', '#5CE1FF', true);
      for (let j = 0; j < list.length; j++) {
        const o = list[j];
        if (!o.alive || o.spawning) continue;
        if (Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 72 + o.radius) {
          o.deepChillTimer = Math.max(o.deepChillTimer || 0, 2.5);
          if (o.id !== enemy.id) {
            damageEnemy(o, fDmg, enemy.x, enemy.y, 85, combat, {
              colorHex: '#5CE1FF', depth: depth + 1, player, procCoeff: 0.35, arena, ignoreCrit: true,
            });
          }
        }
      }
    }

    // 5. Passive: Static Fuse (uses 57-Spark Clover luck helper!)
    if ((passives.static_fuse || 0) > 0 && procCoeff > 0 && depth < effectiveMaxDepth && combat && !opts.fromStaticFuse) {
      const sfStacks = passives.static_fuse;
      const chance = Math.min(0.95, (0.20 + (sfStacks - 1) * 0.15) * procMult * procCoeff);
      if (rollProcChance(chance, cloverStacks)) {
        if (arena && arena.biomeId === 'sunken_gardens') {
          const pool = isPointInWater(arena, enemy.x, enemy.y);
          if (pool) electrifyWaterPool(pool, arena, combat, player, Math.max(10, Math.round(finalDmg * 0.5)));
        }
        const jumps = 1 + sfStacks;
        const hitSet = new Set([enemy.id]);
        FireworkSynth.playProcChain(enemy.x, 'lightning');
        let srcX = enemy.x, srcY = enemy.y;
        for (let j = 0; j < jumps; j++) {
          const next = findNearest(srcX, srcY, 92, hitSet);
          if (!next) break;
          hitSet.add(next.id);
          combat.spawnLightningArc(srcX, srcY, next.x, next.y, '#FFE854');
          damageEnemy(next, Math.max(6, Math.round(finalDmg * 0.45)), srcX, srcY, 35, combat, {
            colorHex: '#FFE854', depth: depth + 1, player, fromStaticFuse: true, arena,
          });
          srcX = next.x; srcY = next.y;
        }
      }
    }

    // 6. Executioner's Fuse: instantly executes Elites & Mini-Bosses below 15% HP (+5%/stack, cap 35%; NOT Biome Bosses!)
    const execStacks = passives.executioners_fuse || 0;
    if (execStacks > 0 && enemy.hp > 0 && !enemy.isBoss && (enemy.tier === 'elite' || enemy.tier === 'miniboss')) {
      const threshold = Math.min(0.35, 0.15 + (execStacks - 1) * 0.05);
      if (enemy.hp / Math.max(1, enemy.maxHp) <= threshold) {
        enemy.hp = 0;
        FireworkSynth.playExecute(enemy.x);
        if (combat) {
          combat.spawnFloatingText(enemy.x, enemy.y - 28 * enemy.scale, 'EXECUTE!', '#FF2E55', true);
          combat.spawnRing(enemy.x, enemy.y, 34 * enemy.scale, '#FF2E55', 0.26);
          combat.spawnFloorFlash(enemy.x, enemy.y, 52 * enemy.scale, '#FF2E55', 0.24);
        }
      }
    }

    if (enemy.isBoss && enemy.hp > 0) {
      const p2Hp = Math.ceil(enemy.maxHp * 0.66);
      const p3Hp = Math.ceil(enemy.maxHp * 0.33);
      let nextPhase = 0;
      if (!enemy.triggeredPhase33 && enemy.hp <= p3Hp) nextPhase = 3;
      else if (!enemy.triggeredPhase66 && enemy.hp <= p2Hp) nextPhase = 2;
      if (nextPhase > 0) {
        const bossHelpers = {
          spawnEnemyProjectile,
          spawnEclipseElites,
          spawnBomberImps,
          spawnHealEmber,
          clearEnemyProjectilesNear,
          damagePlayer: (pl, amt, sx, sy, cbt, src) => damagePlayer(pl, amt, sx, sy, cbt, api, src),
          enemiesApi: api,
        };
        triggerBossPhaseTransition(enemy, nextPhase, arena, player, combat, bossHelpers);
        return false;
      }
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      if (!enemy.isBoss) FireworkSynth.playEnemyDeath(enemy.x, enemy.archetype, enemy.tier);
      handleDeathEffects(enemy, combat, player, depth, effectiveMaxDepth, arena);
      return true;
    }
    FireworkSynth.playEnemyHit(enemy.x, didCrit);
    return false;
  }

  function clearAllEnemies(combat) {
    let any = false;
    // F2 clears BOTH active enemies and any pending Wave 2 cleanly!
    if (pendingWave2) {
      pendingWave2.triggered = true;
      pendingWave2 = null;
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      e.alive = false;
      any = true;
      handleDeathEffects(e, combat, e.lastPlayer, MAX_CHAIN_DEPTH, MAX_CHAIN_DEPTH, null);
    }
    if (combat && any) {
      combat.addShake(5, 0.2);
      combat.triggerHitstop(HITSTOP_KILL);
    }
  }

  // Scaled Signature Tertiary Attack for Mini-Bosses
  function fireMiniBossSignature(e, player, combat, arena = null) {
    const dx = player.x - e.x, dy = player.y - e.y;
    const baseAngle = Math.atan2(dy, dx);

    if (e.colorId === 'scarlet') {
      // Scarlet: Shockwave burst ring
      if (combat) {
        combat.spawnRing(e.x, e.y, 92, '#FF1E38', 0.38);
        combat.spawnRing(e.x, e.y, 64, '#FFE042', 0.26);
        combat.addShake(4.8, 0.18);
      }
      if (Math.hypot(dx, dy) <= 92) damagePlayer(player, 16, e.x, e.y, combat, api, `${formatEnemyName(e)} Shockwave`);
    } else if (e.colorId === 'amber') {
      // Amber: 6-shard fan volley
      for (let i = 0; i < 6; i++) {
        const a = baseAngle + (i - 2.5) * 0.22;
        spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 195, Math.sin(a) * 195, {
          color: '#FFB703', coreColor: '#FFF0B3', damage: 11, radius: 5, fromMiniBoss: true,
          sourceName: `${formatEnemyName(e)} Shard`,
        });
      }
    } else if (e.colorId === 'lime') {
      // Lime: Contagion radial burst
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 135, Math.sin(a) * 135, {
          color: '#B5FF2B', coreColor: '#FFFFFF', damage: 10, radius: 4.8, fromMiniBoss: true,
          sourceName: `${formatEnemyName(e)} Spore`,
        });
      }
      if (combat) combat.spawnZone('corrode', e.x, e.y, 48, '#B5FF2B', '#FFFFFF', 2.4, 0, MAX_CHAIN_DEPTH);
    } else if (e.colorId === 'turquoise') {
      // Turquoise: Frost Nova ring (slowing orbs)
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10;
        spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 125, Math.sin(a) * 125, {
          color: '#00F5D4', coreColor: '#FFFFFF', damage: 10, radius: 5, chillOnHit: true, fromMiniBoss: true,
          sourceName: `${formatEnemyName(e)} Frost Nova`,
        });
      }
      if (combat) combat.spawnRing(e.x, e.y, 72, '#00F5D4', 0.34);
    } else if (e.colorId === 'indigo') {
      // Indigo: Slow/Stasis zone & orbiting cross
      const mineTargets = [];
      for (let i = 0; i < 4; i++) {
        const pt = pickValidScatterTarget(e.x, e.y, 40, 72, mineTargets, 36, null, arena);
        mineTargets.push(pt);
        spawnEnemyMine(pt.x, pt.y, '#5E60CE', 14, `${formatEnemyName(e)} Mine`);
      }
      if (combat) combat.spawnRing(e.x, e.y, 78, '#5E60CE', 0.36);
    } else {
      // Magenta: Brief inward pull + heavy orb!
      if (player && player.alive && Math.hypot(dx, dy) < 180) {
        const d = Math.hypot(dx, dy) || 1;
        player.kbVx -= (dx / d) * 175;
        player.kbVy -= (dy / d) * 175;
      }
      spawnEnemyProjectile(e.x, e.y, Math.cos(baseAngle) * 165, Math.sin(baseAngle) * 165, {
        color: '#FF2ECC', coreColor: '#FFFFFF', damage: 18, radius: 8.5, isHeavy: true, fromMiniBoss: true,
        sourceName: `${formatEnemyName(e)} Heavy Orb`,
      });
      if (combat) combat.spawnRing(e.x, e.y, 68, '#FF2ECC', 0.32);
    }
  }

  function updatePickups(dt, player, combat) {
    const magnetRange = player && player.passives && player.passives.spark_magnet > 0 ? 900 : 78;
    const pullSpeed = player && player.passives && player.passives.spark_magnet > 0 ? 310 : 210;

    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      if (player && player.alive) {
        const dx = player.x - s.x, dy = player.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d < (s.vacuumed ? 18 : 13)) {
          s.active = false;
          s.vacuumed = false;
          player.sparks = (player.sparks || 0) + s.value;
          player.sparksCollectedTotal = (player.sparksCollectedTotal || 0) + s.value;
          FireworkSynth.playSparkPickup(s.x);
          if (combat) combat.spawnStreak(s.x, s.y, 0, -45, '#FFE066', 0.22, 1.8, 0, 0.9);
          continue;
        }
        if (s.vacuumed && d > 0.01) {
          // Fast global room-clear vacuum homing straight into the wizard!
          const vSpd = 560;
          s.vx = (dx / d) * vSpd;
          s.vy = (dy / d) * vSpd;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (combat && Math.random() < 0.35) {
            combat.spawnStreak(s.x, s.y, -s.vx * 0.08, -s.vy * 0.08, '#FFE066', 0.14, 1.3, 0, 0.9);
          }
          continue;
        }
        if (d < magnetRange && d > 0.01) {
          s.vx += (dx / d) * pullSpeed * 5 * dt;
          s.vy += (dy / d) * pullSpeed * 5 * dt;
        }
      }
      const damp = Math.pow(0.08, dt);
      s.vx *= damp; s.vy *= damp;
      s.x = Math.max(FLOOR_MIN_X + 6, Math.min(FLOOR_MAX_X - 6, s.x + s.vx * dt));
      s.y = Math.max(FLOOR_MIN_Y + 6, Math.min(FLOOR_MAX_Y - 6, s.y + s.vy * dt));
    }

    for (let i = 0; i < MAX_HEAL_EMBERS; i++) {
      const h = healEmbers[i];
      if (!h.active) continue;
      // Vitality Drops linger until the player leaves the room (only consumed when HP < maxHp)
      if (player && player.alive && player.hp < player.maxHp) {
        const dx = player.x - h.x, dy = player.y - h.y;
        const d = Math.hypot(dx, dy);
        if (d < 15) {
          h.active = false;
          const healed = healPlayer(player, h.heal);
          if (healed > 0) FireworkSynth.playVitalityPickup();
          if (combat && healed > 0) {
            combat.spawnFloatingText(player.x, player.y - 20, `+${healed} HP`, '#4DFF9B', h.heal >= 10);
            combat.spawnRing(player.x, player.y, 24, '#4DFF9B', 0.24);
          }
          continue;
        }
        if (d < 92 && d > 0.01) {
          h.vx += (dx / d) * 240 * 5 * dt;
          h.vy += (dy / d) * 240 * 5 * dt;
        }
      }
      const damp = Math.pow(0.08, dt);
      h.vx *= damp; h.vy *= damp;
      h.x = Math.max(FLOOR_MIN_X + 6, Math.min(FLOOR_MAX_X - 6, h.x + h.vx * dt));
      h.y = Math.max(FLOOR_MIN_Y + 6, Math.min(FLOOR_MAX_Y - 6, h.y + h.vy * dt));
    }

    // Animate RoR2 Loot Orbs & check pickup
    let collectedOrb = false;
    for (let i = lootOrbs.length - 1; i >= 0; i--) {
      const o = lootOrbs[i];
      o.phase += dt * 4;
      if (player && player.alive && Math.hypot(player.x - o.x, player.y - o.y) <= 22) {
        lootOrbs.splice(i, 1);
        collectedOrb = true;
      }
    }
    return collectedOrb;
  }

  function updateEnemyProjectilesAndMines(dt, arena, player, combat) {
    // Projectiles
    for (let i = 0; i < MAX_ENEMY_PROJECTILES; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      // Blocked by walls/pillars
      if (nx < FLOOR_MIN_X || nx > FLOOR_MAX_X || ny < FLOOR_MIN_Y || ny > FLOOR_MAX_Y) {
        p.active = false;
        if (combat) combat.spawnBurst(p.x, p.y, p.color, '#ffffff', 4, 65, 0.16, 8);
        continue;
      }
      let hitPillar = false;
      if (arena && arena.pillars) {
        for (let k = 0; k < arena.pillars.length; k++) {
          const pil = arena.pillars[k];
          if (nx >= pil.x - 2 && nx <= pil.x + pil.w + 2 && ny >= pil.y - 2 && ny <= pil.y + pil.h + 2) {
            hitPillar = true;
            break;
          }
        }
      }
      if (hitPillar) {
        p.active = false;
        if (combat) combat.spawnBurst(p.x, p.y, p.color, '#ffffff', 4, 65, 0.16, 8);
        continue;
      }
      p.x = nx; p.y = ny;

      if (player && player.alive && Math.hypot(player.x - p.x, player.y - p.y) <= player.radius + p.radius) {
        p.active = false;
        damagePlayer(player, p.damage, p.x, p.y, combat, api, p.sourceName || 'Enemy Bolt');
        if (p.chillOnHit) player.slowTimer = Math.max(player.slowTimer || 0, 1.2);
      }
    }

    // Mines (Weaver)
    for (let i = 0; i < MAX_ENEMY_MINES; i++) {
      const m = mines[i];
      if (!m.active) continue;
      m.fuse -= dt;
      const steppedOn = player && player.alive && Math.hypot(player.x - m.x, player.y - m.y) <= player.radius + m.radius + 4;
      if (!m._warned && (m.fuse <= 0.65 || steppedOn)) {
        m._warned = true;
        FireworkSynth.playWeaverMineWarn(m.x);
      }
      if (m.fuse <= 0 || steppedOn) {
        m.active = false;
        FireworkSynth.playWeaverMinePop(m.x);
        if (combat) {
          combat.spawnBurst(m.x, m.y, m.color, '#ffffff', 16, 130, 0.34, m.blastRadius);
          combat.spawnFloorFlash(m.x, m.y, m.blastRadius * 1.4, m.color, 0.28);
        }
        if (player && player.alive && Math.hypot(player.x - m.x, player.y - m.y) <= m.blastRadius) {
          damagePlayer(player, m.damage, m.x, m.y, combat, api, m.sourceName || 'Weaver Mine');
        }
      }
    }

    // Falling enemy tumble VFX (Frozen Rooftops abyssal knockback)
    for (let i = 0; i < MAX_FALLING_VFX; i++) {
      const f = fallingVfx[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) { f.active = false; continue; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 120 * dt;
      f.spin += dt * 11;
    }
  }

  function update(dt, arena, player, combat) {
    if (miniBossBannerTimer > 0) miniBossBannerTimer = Math.max(0, miniBossBannerTimer - dt);
    if (bossBannerTimer > 0) bossBannerTimer = Math.max(0, bossBannerTimer - dt);
    if (waveBannerTimer > 0) waveBannerTimer = Math.max(0, waveBannerTimer - dt);
    const timeScale = player && (player.chronoTimer || 0) > 0 ? 0.25 : 1.0;
    const effDt = dt * timeScale;
    const collectedLootOrb = updatePickups(dt, player, combat);
    updateEnemyProjectilesAndMines(effDt, arena, player, combat);

    // Trigger Wave 2 reinforcement automatically when <= 2 active foes remain from Wave 1!
    if (pendingWave2 && !pendingWave2.triggered) {
      const threshold = 2;
      if (aliveCount() <= threshold) {
        const w = pendingWave2;
        w.triggered = true;
        currentWaveNumber = 2;
        waveBanner = 'WAVE 2';
        waveBannerTimer = 1.85;
        const px = player ? player.x : (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
        const py = player ? player.y : (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
        spawnWaveBatch(w.count, w.squad, w.roomIndex, arena, w.enemyRng, px, py, w.spawnCfg, w.greedStacks, w.isEclipse, w.eliteTracker, WAVE2_SUMMON_DURATION, 0.05);
        FireworkSynth.playEnemyWaveSpawn(2);
        pendingWave2 = null;
      }
    }
    const stealthed = Boolean(player && player.stealthTimer > 0);
    const activeDecoy = combat && combat.getActiveDecoy ? combat.getActiveDecoy() : null;
    const targetEntity = activeDecoy || player;
    const bossHelpers = {
      spawnEnemyProjectile,
      spawnEclipseElites,
      spawnBomberImps,
      spawnHealEmber,
      clearEnemyProjectilesNear,
      damagePlayer: (pl, amt, sx, sy, cbt, src) => damagePlayer(pl, amt, sx, sy, cbt, api, src),
      enemiesApi: api,
    };

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;

      if (e.isBoss) {
        if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - effDt);
        if ((e.deepChillTimer || 0) > 0) e.deepChillTimer = Math.max(0, e.deepChillTimer - effDt);
        if (e.corrodeTimer > 0) e.corrodeTimer = Math.max(0, e.corrodeTimer - effDt);
        if (e.contagionTimer > 0) e.contagionTimer = Math.max(0, e.contagionTimer - effDt);
        if (e.stasisTimer > 0) e.stasisTimer = Math.max(0, e.stasisTimer - effDt);
        if (e.ringStatusTimer > 0) e.ringStatusTimer = Math.max(0, e.ringStatusTimer - effDt);
        if ((e.shatteredTimer || 0) > 0) e.shatteredTimer = Math.max(0, e.shatteredTimer - dt);
        if ((e.charTimer || 0) > 0) {
          e.charTimer = Math.max(0, e.charTimer - dt);
          e.charTickTimer = (e.charTickTimer || 0) - dt;
          if (e.charTickTimer <= 0) {
            e.charTickTimer = 0.5;
            damageEnemy(e, Math.max(2, Math.round((e.charStacks || 1) * 5 * 0.5)), e.x, e.y, 0, combat, {
              colorHex: '#E64A4A', depth: MAX_CHAIN_DEPTH, player, arena, fromDoT: true, ignoreCrit: true,
            });
            if (!e.alive) continue;
          }
        }
        if (e.burnTimer > 0) {
          e.burnTimer = Math.max(0, e.burnTimer - dt);
          e.burnTickTimer -= dt;
          if (e.burnTickTimer <= 0) {
            e.burnTickTimer = 0.45;
            damageEnemy(e, Math.max(2, Math.round(e.burnDps * 0.45)), e.x, e.y, 0, combat, {
              colorHex: '#FF7038', depth: MAX_CHAIN_DEPTH, player, arena, fromDoT: true, ignoreCrit: true,
            });
            if (!e.alive) continue;
          }
        }
        updateBoss(e, effDt, arena, targetEntity, combat, bossHelpers);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.spawning) {
        if (e.spawnDelay > 0) { e.spawnDelay -= dt; continue; }
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          e.spawning = false;
          if (combat) {
            combat.spawnBurst(e.x, e.y, e.colorHex, e.coreHex, 12, 82, 0.28, 18 * e.scale);
            combat.spawnFloorFlash(e.x, e.y + 2, 32 * e.scale, e.colorHex, 0.28);
          }
        }
        continue;
      }

      // Tick status timers
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - effDt);
      if ((e.deepChillTimer || 0) > 0) e.deepChillTimer = Math.max(0, e.deepChillTimer - effDt);
      if (e.corrodeTimer > 0) e.corrodeTimer = Math.max(0, e.corrodeTimer - effDt);
      if (e.contagionTimer > 0) e.contagionTimer = Math.max(0, e.contagionTimer - effDt);
      if (e.stasisTimer > 0) e.stasisTimer = Math.max(0, e.stasisTimer - effDt);
      if (e.ringStatusTimer > 0) e.ringStatusTimer = Math.max(0, e.ringStatusTimer - effDt);
      if ((e.shatteredTimer || 0) > 0) e.shatteredTimer = Math.max(0, e.shatteredTimer - dt);

      // Serrated Cinders stacking Char bleed DoT
      if ((e.charTimer || 0) > 0) {
        e.charTimer = Math.max(0, e.charTimer - dt);
        e.charTickTimer = (e.charTickTimer || 0) - dt;
        if (e.charTickTimer <= 0) {
          e.charTickTimer = 0.5;
          damageEnemy(e, Math.max(2, Math.round((e.charStacks || 1) * 5 * 0.5)), e.x, e.y, 0, combat, {
            colorHex: '#E64A4A', depth: MAX_CHAIN_DEPTH, player, arena, fromDoT: true, ignoreCrit: true,
          });
          if (!e.alive) continue;
        }
      }

      // Sunken Gardens: Water pools extinguish Burn!
      if (arena && arena.biomeId === 'sunken_gardens' && e.burnTimer > 0 && isPointInWater(arena, e.x, e.y)) {
        e.burnTimer = 0;
        if (combat) combat.spawnStreak(e.x, e.y - 8, 0, -32, '#9cecff', 0.22, 1.5, 0, 0.9);
      }

      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.45;
          const tickDmg = Math.max(2, Math.round(e.burnDps * 0.45));
          damageEnemy(e, tickDmg, e.x, e.y, 0, combat, {
            colorHex: '#FF7038', depth: MAX_CHAIN_DEPTH, player, arena,
          });
          if (!e.alive) continue;
        }
      }

      // Stasis freezes enemy solid
      if (e.stasisTimer > 0) {
        e.vx = 0; e.vy = 0; e.hopZ = 0;
      } else {
        const chillMult = (e.deepChillTimer || 0) > 0 ? 0.35 : e.chillTimer > 0 ? 0.65 : 1.0;
        const effChillMult = chillMult * timeScale;
        const dxP = targetEntity ? targetEntity.x - e.x : 0;
        const dyP = targetEntity ? targetEntity.y - e.y : -1;
        const distP = Math.hypot(dxP, dyP) || 1;
        const angP = Math.atan2(dyP, dxP);

        // Mini-Boss Signature Attack Timer
        if (e.tier === 'miniboss' && !stealthed) {
          e.signatureTimer -= dt * effChillMult;
          if (e.signatureTimer <= 0) {
            e.signatureTimer = 4.2;
            fireMiniBossSignature(e, player, combat, arena);
          }
        }

        // Elite Violet subtle vortex tug before attacking
        const violetTug = e.tier === 'elite' && e.colorId === 'violet';

        if (e.archetype === 'slime') {
          if (e.state === 'idle') {
            e.hopZ = 0; e.vx *= 0.85; e.vy *= 0.85;
            e.stateTimer -= dt * chillMult;
            if (e.stateTimer <= 0) {
              e.state = 'windup'; e.stateTimer = 0.28;
              if (stealthed) {
                const wa = Math.random() * Math.PI * 2;
                e.hopDirX = Math.cos(wa); e.hopDirY = Math.sin(wa);
              } else {
                e.hopDirX = dxP / distP; e.hopDirY = dyP / distP;
                if (violetTug && distP < 140) { player.kbVx -= (dxP / distP) * 95; player.kbVy -= (dyP / distP) * 95; }
              }
            }
          } else if (e.state === 'windup') {
            e.vx = 0; e.vy = 0; e.stateTimer -= dt * chillMult;
            if (e.stateTimer <= 0) {
              e.state = 'hop'; e.hopElapsed = 0;
              FireworkSynth.playSlimeHop(e.x);
            }
          } else if (e.state === 'hop') {
            e.hopElapsed += dt * chillMult;
            const t = Math.min(1, e.hopElapsed / e.hopDuration);
            e.hopZ = Math.sin(t * Math.PI) * 14 * e.scale;
            e.vx = e.hopDirX * e.hopSpeed * chillMult;
            e.vy = e.hopDirY * e.hopSpeed * chillMult;
            if (t >= 1) {
              e.state = 'idle'; e.stateTimer = 0.42 + (e.id % 3) * 0.14; e.hopZ = 0;
              if (combat && e.tier === 'elite' && e.colorId === 'orange') {
                combat.spawnZone('ember', e.x, e.y, 26, '#FF8C24', '#FFD29E', 1.1, 12, MAX_CHAIN_DEPTH);
              }
            }
          }
        } else if (e.archetype === 'wisp') {
          // Drifts at medium range & fires telegraphed straight orbs
          const targetDist = 148;
          const moveSign = distP < targetDist - 24 ? -0.6 : distP > targetDist + 24 ? 0.85 : 0;
          const strafe = Math.sin(e.animOffset + e.attackTimer * 1.8) * 0.65;
          e.vx = (Math.cos(angP) * moveSign - Math.sin(angP) * strafe) * e.hopSpeed * chillMult;
          e.vy = (Math.sin(angP) * moveSign + Math.cos(angP) * strafe) * e.hopSpeed * chillMult;
          e.hopZ = 6 + Math.sin(e.animOffset * 3.2) * 3;
          e.animOffset += dt;
          if (!stealthed) {
            e.attackTimer -= dt * chillMult;
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              const shots = e.colorId === 'yellow' ? 2 : 1;
              for (let s = 0; s < shots; s++) {
                const a = angP + (shots === 2 ? (s === 0 ? -0.1 : 0.1) : 0);
                spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 165, Math.sin(a) * 165, {
                  color: e.colorHex, coreColor: e.coreHex,
                  damage: e.tier === 'miniboss' ? 14 : 9,
                  chillOnHit: e.colorId === 'blue',
                  sourceName: `${formatEnemyName(e)} Bolt`,
                });
              }
              FireworkSynth.playWispShot(e.x);
              if (e.tier === 'elite' && e.colorId === 'orange' && combat) {
                combat.spawnZone('ember', e.x, e.y, 24, '#FF8C24', '#FFD29E', 1.1, 10, MAX_CHAIN_DEPTH);
              }
            }
          }
        } else if (e.archetype === 'beetle') {
          // Armored charger: pauses to paint telegraph lane (0.65s), then bull-rushes!
          if (e.state === 'idle') {
            e.vx = (dxP / distP) * 28 * chillMult;
            e.vy = (dyP / distP) * 28 * chillMult;
            e.attackTimer -= dt * chillMult;
            if (e.attackTimer <= 0 && !stealthed) {
              e.state = 'windup'; e.stateTimer = 0.65;
              e.hopDirX = dxP / distP; e.hopDirY = dyP / distP;
              e.vx = 0; e.vy = 0;
              FireworkSynth.playBeetleTelegraph(e.x);
            }
          } else if (e.state === 'windup') {
            e.vx = 0; e.vy = 0; e.stateTimer -= dt * chillMult;
            // Frantic pawing kicks up 1–2 pooled dust flecks behind Beetle during charge telegraph
            e.pawDustTimer -= dt;
            if (e.pawDustTimer <= 0 && combat) {
              e.pawDustTimer = 0.14;
              const backA = Math.atan2(-e.hopDirY, -e.hopDirX);
              const spread = (Math.random() - 0.5) * 0.9;
              const spd = 28 + Math.random() * 24;
              combat.spawnStreak(
                e.x - e.hopDirX * 8 + (Math.random() - 0.5) * 8,
                e.y - e.hopDirY * 6 + 4,
                Math.cos(backA + spread) * spd,
                Math.sin(backA + spread) * spd - 14,
                '#d6c7b2',
                0.22,
                1.6,
                55,
                0.88
              );
            }
            if (e.stateTimer <= 0) {
              e.state = 'charge'; e.stateTimer = 0.9;
              FireworkSynth.playBeetleSlam(e.x, false);
            }
          } else if (e.state === 'charge') {
            e.vx = e.hopDirX * e.hopSpeed * chillMult;
            e.vy = e.hopDirY * e.hopSpeed * chillMult;
            e.stateTimer -= dt;
            const hitWall = e.x <= FLOOR_MIN_X + e.radius + 2 || e.x >= FLOOR_MAX_X - e.radius - 2 ||
                            e.y <= FLOOR_MIN_Y + e.radius + 2 || e.y >= FLOOR_MAX_Y - e.radius - 2;
            if (hitWall || e.stateTimer <= 0) {
              e.state = 'stun'; e.stateTimer = hitWall ? 0.85 : 0.35;
              e.vx = 0; e.vy = 0;
              if (hitWall) {
                FireworkSynth.playBeetleSlam(e.x, true);
                if (combat) combat.addShake(2.8, 0.1);
              }
            }
          } else if (e.state === 'stun') {
            e.vx = 0; e.vy = 0; e.stateTimer -= dt;
            if (e.stateTimer <= 0) { e.state = 'idle'; e.attackTimer = e.attackCooldown; }
          }
        } else if (e.archetype === 'bomber_imp') {
          // Sprints aggressively & detonates on proximity
          e.vx = stealthed ? Math.cos(e.moveDirAngle) * e.hopSpeed * 0.5 : (dxP / distP) * e.hopSpeed * chillMult;
          e.vy = stealthed ? Math.sin(e.moveDirAngle) * e.hopSpeed * 0.5 : (dyP / distP) * e.hopSpeed * chillMult;
          if (!stealthed && distP < 120) {
            FireworkSynth.playBomberImpRush(e.x);
          }
          if (!stealthed && distP <= e.radius + (player ? player.radius : 8) + 14) {
            e.alive = false;
            detonateImpBomb(e, player, combat, 0, arena);
            handleDeathEffects(e, combat, e.lastPlayer || player, MAX_CHAIN_DEPTH, MAX_CHAIN_DEPTH, arena, true);
            continue;
          }
        } else if (e.archetype === 'sentinel') {
          // Stationary levitating totem firing clean + cross or X diagonal 4-bolt volleys
          e.vx = 0; e.vy = 0;
          e.hopZ = 5 + Math.sin(e.animOffset * 2.6) * 3;
          e.animOffset += dt;
          if (!stealthed) {
            const prevAtk = e.attackTimer;
            e.attackTimer -= dt * chillMult;
            if (prevAtk > 0.22 && e.attackTimer <= 0.22) {
              FireworkSynth.playSentinelCharge(e.x);
            }
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              e.sentinelDiag = !e.sentinelDiag;
              const offset = e.sentinelDiag ? Math.PI / 4 : 0;
              FireworkSynth.playSentinelFire(e.x);
              for (let k = 0; k < 4; k++) {
                const a = offset + (k * Math.PI) / 2;
                spawnEnemyProjectile(e.x, e.y, Math.cos(a) * 145, Math.sin(a) * 145, {
                  color: e.colorHex, coreColor: e.coreHex,
                  damage: e.tier === 'miniboss' ? 13 : 9,
                  chillOnHit: e.colorId === 'blue',
                  sourceName: `${formatEnemyName(e)} Volley`,
                });
              }
            }
          }
        } else if (e.archetype === 'weaver') {
          // Nimble zigzag glide dropping pulsing chromatic floor mines
          e.zigTimer -= dt;
          if (e.zigTimer <= 0) {
            e.zigTimer = 0.65;
            e.moveDirAngle = angP + (Math.random() - 0.5) * 1.9;
          }
          e.vx = Math.cos(e.moveDirAngle) * e.hopSpeed * chillMult;
          e.vy = Math.sin(e.moveDirAngle) * e.hopSpeed * chillMult;
          e.attackTimer -= dt * chillMult;
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            spawnEnemyMine(e.x, e.y, e.colorHex, e.tier === 'miniboss' ? 16 : 11, `${formatEnemyName(e)} Mine`);
            FireworkSynth.playWeaverMineDrop(e.x);
          }
        }
      }

      // Soft separation
      let sepX = 0, sepY = 0;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const o = list[j];
        if (!o.alive || o.spawning) continue;
        const dx = e.x - o.x, dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        const minDist = e.radius + o.radius + 2;
        if (d > 0.01 && d < minDist) {
          const push = (minDist - d) * 3.8;
          sepX += (dx / d) * push; sepY += (dy / d) * push;
        }
      }

      e.x += (e.vx * timeScale + e.kbVx + sepX) * dt;
      e.y += (e.vy * timeScale + e.kbVy + sepY) * dt;

      // Frozen Rooftops: slick ice lowers knockback damping!
      const onIce = arena && arena.biomeId === 'frozen_rooftops' && isPointOnIce(arena, e.x, e.y);
      const decay = Math.pow(onIce ? 0.14 : 0.002, dt);
      e.kbVx *= decay; e.kbVy *= decay;
      if (Math.hypot(e.kbVx, e.kbVy) < 3) { e.kbVx = 0; e.kbVy = 0; }

      // Frozen Rooftops: Abyssal Knockback instant kill!
      const kbMag = Math.hypot(e.kbVx, e.kbVy);
      const res = resolveCircleCollisions(e, arena, {
        allowGap: arena && arena.biomeId === 'frozen_rooftops' && kbMag > 45,
      });
      if (res && res.fellGap) {
        e.alive = false;
        spawnFallingTumble(e);
        FireworkSynth.playAbyssFall(e.x);
        if (combat) {
          combat.spawnFloatingText(e.x, e.y - 14, 'FALL!', '#90E0FF', true);
          combat.spawnBurst(e.x, e.y, '#90E0FF', '#FFFFFF', 10, 95, 0.28, 18);
        }
        handleDeathEffects(e, combat, e.lastPlayer || player, MAX_CHAIN_DEPTH, MAX_CHAIN_DEPTH, arena);
        continue;
      }

      if (player && player.alive && e.stasisTimer <= 0 && !stealthed) {
        const dist = Math.hypot(player.x - e.x, player.y - e.y);
        if (dist < player.radius + e.radius - 1) {
          damagePlayer(player, e.tier === 'miniboss' ? 16 : 12, e.x, e.y, combat, api, formatEnemyName(e));
          if (e.colorId === 'blue') player.slowTimer = Math.max(player.slowTimer || 0, 1.2);
        }
      }

      // ---- Patch 4A.5: Update procedural animation phase, facing, eye tracking & impact squash ----
      const movedX = e.x - (Number.isFinite(e.prevX) ? e.prevX : e.x);
      const movedY = e.y - (Number.isFinite(e.prevY) ? e.prevY : e.y);
      const movedDist = Math.hypot(movedX, movedY);
      e.prevX = e.x;
      e.prevY = e.y;

      const phaseRate = e.archetype === 'bomber_imp' ? 0.24 : e.archetype === 'beetle' ? 0.30 : 0.22;
      if (e.stasisTimer <= 0) {
        if (e.archetype === 'beetle' && e.state === 'windup') {
          e.walkPhase += dt * 28; // frantic pawing gait!
        } else if (movedDist > 0.05) {
          e.walkPhase += movedDist * phaseRate;
        } else {
          e.walkPhase += dt * 2.2;
        }
      }
      if (!Number.isFinite(e.walkPhase)) e.walkPhase = 0;

      // Smoothly orient facingAngle toward charge direction, movement velocity, or player
      let desiredAngle = e.facingAngle;
      if (e.archetype === 'beetle' && (e.state === 'windup' || e.state === 'charge')) {
        desiredAngle = Math.atan2(e.hopDirY || 1, e.hopDirX || 0);
      } else if (Math.hypot(e.vx, e.vy) > 6) {
        desiredAngle = Math.atan2(e.vy, e.vx);
      } else if (player) {
        desiredAngle = Math.atan2(player.y - e.y, player.x - e.x);
      }
      if (Number.isFinite(desiredAngle)) {
        let diff = desiredAngle - (Number.isFinite(e.facingAngle) ? e.facingAngle : Math.PI / 2);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnSpeed = e.archetype === 'beetle' && e.state === 'windup' ? 14 : 9;
        e.facingAngle = (Number.isFinite(e.facingAngle) ? e.facingAngle : Math.PI / 2) + diff * Math.min(1, dt * turnSpeed);
      }

      // Eye tracking direction toward wizard
      if (player) {
        const edx = player.x - e.x;
        const edy = player.y - e.y;
        const ed = Math.hypot(edx, edy) || 1;
        e.eyeLookX = edx / ed;
        e.eyeLookY = edy / ed;
      }

      // Slime landing wobble trigger
      if (e.archetype === 'slime' && e.prevState === 'hop' && e.state === 'idle') {
        e.landWobble = 1.0;
      }
      e.prevState = e.state;
      if (e.landWobble > 0) e.landWobble = Math.max(0, e.landWobble - dt * 3.8);

      // Decay universal hit squash & directional tilt back to neutral cleanly
      const sqDecay = Math.pow(0.0005, dt);
      e.hitSquash = 1.0 + ((Number.isFinite(e.hitSquash) ? e.hitSquash : 1.0) - 1.0) * sqDecay;
      if (Math.abs(e.hitSquash - 1.0) < 0.004) e.hitSquash = 1.0;
      e.hitTilt = (Number.isFinite(e.hitTilt) ? e.hitTilt : 0) * sqDecay;
      if (Math.abs(e.hitTilt) < 0.004) e.hitTilt = 0;
    }

    return { collectedLootOrb };
  }

  function drawSummonCircles(ctx) {
    ctx.save();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      // Bosses render their own dedicated spawn ritual inside drawBossHD
      if (!e.alive || !e.spawning || e.isBoss || e.spawnDelay > 0) continue;
      const dur = e.spawnDuration || SUMMON_DURATION;
      const progress = Math.max(0, Math.min(1, 1 - Math.max(0, e.spawnTimer / dur)));
      const r = Math.max(0.5, (18 - progress * 7) * RENDER_SCALE * (e.scale || 1));
      const innerRx = Math.max(0.5, r * progress);
      const innerRy = Math.max(0.5, r * 0.6 * progress);
      const px = e.x * RENDER_SCALE;
      const py = (e.y + 3) * RENDER_SCALE;
      drawGlow(ctx, px, py, r + 22, e.colorHex, 0.28 + progress * 0.28, 'lighter');
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.40 + progress * 0.52;
      ctx.strokeStyle = e.colorHex; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.22 + progress * 0.34;
      ctx.fillStyle = e.coreHex;
      ctx.beginPath(); ctx.ellipse(px, py, innerRx, innerRy, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Draw Beetle charge telegraph lanes + Weaver floor mines + Falling tumble VFX
  function drawEnemyTelegraphsHD(ctx, time) {
    const S = RENDER_SCALE;
    ctx.save();
    // Beetle telegraph lanes
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.spawning || e.archetype !== 'beetle' || e.state !== 'windup') continue;
      const ex = e.x * S, ey = e.y * S;
      const len = 180 * S;
      const flash = 0.45 + Math.sin(time * 28) * 0.25;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(Math.atan2(e.hopDirY, e.hopDirX));
      ctx.fillStyle = `rgba(255, 59, 82, ${flash * 0.28})`;
      ctx.fillRect(0, -e.radius * S * 0.9, len, e.radius * S * 1.8);
      ctx.strokeStyle = `rgba(255, 92, 110, ${flash})`;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(0, -e.radius * S * 0.9, len, e.radius * S * 1.8);
      ctx.restore();
    }

    // Weaver chromatic floor mines (crisp dark obsidian #06070D rim for top-layer readability!)
    for (let i = 0; i < MAX_ENEMY_MINES; i++) {
      const m = mines[i];
      if (!m.active) continue;
      const mx = m.x * S, my = m.y * S;
      const urgency = 1 - Math.max(0, m.fuse / m.maxFuse);
      const pulse = 0.55 + Math.sin(time * (8 + urgency * 24) + m.phase) * 0.35;
      drawGlow(ctx, mx, my, 24, m.color, 0.28 * pulse, 'lighter');
      ctx.strokeStyle = '#06070D';
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.ellipse(mx, my, 16, 11, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = m.color;
      ctx.globalAlpha = 0.55 + urgency * 0.45;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(mx, my, 16, 11, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#06070D';
      ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#181424';
      ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = urgency > 0.72 && Math.floor(time * 18) % 2 === 0 ? '#ffffff' : m.color;
      ctx.beginPath(); ctx.arc(mx, my, 4.8, 0, Math.PI * 2); ctx.fill();
    }

    // Falling enemies shrinking tumble VFX (Frozen Rooftops!)
    for (let i = 0; i < MAX_FALLING_VFX; i++) {
      const f = fallingVfx[i];
      if (!f.active) continue;
      const ratio = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.translate(f.x * S, f.y * S);
      ctx.rotate(f.spin);
      ctx.scale(ratio * f.scale, ratio * f.scale);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = f.colorHex;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEnemyProjectilesHD(ctx) {
    const S = RENDER_SCALE;
    ctx.save();
    for (let i = 0; i < MAX_ENEMY_PROJECTILES; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      const px = p.x * S, py = p.y * S, r = p.radius * S;
      drawGlow(ctx, px, py, r * 2.4, p.color, 0.42, 'lighter');
      // Crisp solid dark-obsidian outer rim (#06070D, ~2.8px) for effortless readability over fireworks!
      ctx.fillStyle = '#06070D';
      ctx.beginPath(); ctx.arc(px, py, r + 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px - 1.5, py - 1.5, r * 0.46, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Dedicated Top-Layer Enemy Danger Pass (Patch 4D-1):
  // Called AFTER player firework additive blooms so enemy threats are NEVER hidden behind bright flashes!
  function drawEnemyDangerTopPassHD(ctx, time) {
    drawEnemyTelegraphsHD(ctx, time);
    const boss = getActiveBoss();
    if (boss) drawBossHazardsHD(ctx, boss, time);
    drawEnemyProjectilesHD(ctx);
  }

  function drawPickupsHD(ctx, time) {
    const S = RENDER_SCALE;
    ctx.save();
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      const sx = s.x * S, sy = s.y * S + (s.vacuumed ? 0 : Math.sin(time * 7 + s.phase) * 3);
      if (s.vacuumed) {
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.65)';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - s.vx * 0.032 * S, sy - s.vy * 0.032 * S);
        ctx.stroke();
      }
      drawGlow(ctx, sx, sy, s.vacuumed ? 22 : 18, '#FFD452', s.vacuumed ? 0.56 : 0.42, 'lighter');
      ctx.fillStyle = '#FFE066';
      ctx.beginPath(); ctx.moveTo(sx, sy - 7); ctx.lineTo(sx + 5, sy); ctx.lineTo(sx, sy + 7); ctx.lineTo(sx - 5, sy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(sx, sy - 1.5, 2.0, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < MAX_HEAL_EMBERS; i++) {
      const h = healEmbers[i];
      if (!h.active) continue;
      const bob = Math.sin(time * 6 + h.phase) * 3.5;
      const pulse = 0.88 + Math.sin(time * 8 + h.phase) * 0.14;
      const hx = h.x * S;
      const hy = h.y * S + bob;

      if (h.kind === 'vitality') {
        // Distinct glowing emerald-green & white pulsing arcane heart/cross crystal!
        const isBig = h.heal >= 10;
        const sc = isBig ? 1.24 : 1.0;
        drawGlow(ctx, hx, hy, 28 * sc * pulse, '#18ff7c', 0.56, 'lighter');
        drawGlow(ctx, hx, hy, 14 * sc * pulse, '#e0fff0', 0.42, 'lighter');
        // Subtle pulsing ground halo ring
        ctx.save();
        ctx.strokeStyle = '#4dff9b';
        ctx.globalAlpha = 0.45 + Math.sin(time * 7 + h.phase) * 0.25;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(hx, h.y * S + 7, 11 * sc * pulse, 5.2 * sc * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        // Crisp dark casing + emerald arcane heart-crystal silhouette
        ctx.translate(hx, hy);
        ctx.scale(sc * pulse, sc * pulse);
        ctx.fillStyle = '#071a12';
        ctx.beginPath();
        ctx.moveTo(0, 10.5);
        ctx.bezierCurveTo(-11.5, 3.5, -12, -8, -4.5, -8.8);
        ctx.quadraticCurveTo(0, -9.2, 0, -4.5);
        ctx.quadraticCurveTo(0, -9.2, 4.5, -8.8);
        ctx.bezierCurveTo(12, -8, 11.5, 3.5, 0, 10.5);
        ctx.closePath();
        ctx.fill();
        // Vibrant emerald crystal body
        ctx.fillStyle = '#18e878';
        ctx.beginPath();
        ctx.moveTo(0, 8.2);
        ctx.bezierCurveTo(-9.2, 2.2, -9.6, -6.2, -3.8, -6.8);
        ctx.quadraticCurveTo(0, -7.2, 0, -3.2);
        ctx.quadraticCurveTo(0, -7.2, 3.8, -6.8);
        ctx.bezierCurveTo(9.6, -6.2, 9.2, 2.2, 0, 8.2);
        ctx.closePath();
        ctx.fill();
        // Luminous inner white cross (+)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-1.4, -3.8, 2.8, 8.6);
        ctx.fillRect(-4.3, -0.9, 8.6, 2.8);
        // Tiny upper-left facet highlight
        ctx.fillStyle = 'rgba(220, 255, 240, 0.85)';
        ctx.beginPath();
        ctx.arc(-3.6, -4.0, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Siphon Wick smaller +3 HP healing ember orb
        drawGlow(ctx, hx, hy, 18 * pulse, '#4DFF6E', 0.42, 'lighter');
        ctx.fillStyle = '#071a12';
        ctx.beginPath(); ctx.arc(hx, hy, 6.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4DFF6E';
        ctx.beginPath(); ctx.arc(hx, hy, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(hx - 1.0, hy - 3.0, 2.0, 6.0);
        ctx.fillRect(hx - 3.0, hy - 1.0, 6.0, 2.0);
      }
    }
    // Radiant floating RoR2 Loot Orbs dropped by Mini-Bosses!
    for (let i = 0; i < lootOrbs.length; i++) {
      const o = lootOrbs[i];
      const ox = o.x * S, oy = o.y * S - 10 + Math.sin(time * 5 + o.phase) * 6;
      const pulse = 0.85 + Math.sin(time * 8) * 0.15;
      drawGlow(ctx, ox, oy, 56 * pulse, '#45F5FF', 0.42, 'lighter');
      drawGlow(ctx, ox, oy, 34 * pulse, '#FFE042', 0.46, 'lighter');
      // Outer spinning halo
      ctx.strokeStyle = '#FFE042';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(ox, oy, 22, 10, time * 1.4, 0, Math.PI * 2); ctx.stroke();
      // Core crystal sphere
      ctx.fillStyle = '#090b18';
      ctx.beginPath(); ctx.arc(ox, oy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#45F5FF';
      ctx.beginPath(); ctx.arc(ox, oy, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(ox - 3, oy - 3, 4.2, 0, Math.PI * 2); ctx.fill();
      // Beacon label
      ctx.textAlign = 'center';
      ctx.font = '800 12px ui-monospace, "Consolas", monospace';
      ctx.fillStyle = 'rgba(7,8,15,0.85)';
      ctx.fillText('COLLECT LOOT ORB', ox + 1, oy - 29);
      ctx.fillStyle = '#FFE885';
      ctx.fillText('COLLECT LOOT ORB', ox, oy - 30);
    }
    ctx.restore();
  }

  const api = {
    list,
    sparks,
    healEmbers,
    projectiles,
    mines,
    lootOrbs,
    fallingVfx,
    getMiniBossBanner: () => (miniBossBannerTimer > 0 ? { text: miniBossBanner, alpha: Math.min(1, miniBossBannerTimer * 1.2) } : null),
    getBossBanner: () => (bossBannerTimer > 0 && bossBanner ? { ...bossBanner, alpha: Math.min(1, bossBannerTimer * 1.1) } : null),
    getWaveBanner: () => (waveBannerTimer > 0 && waveBanner ? { text: waveBanner, alpha: Math.min(1, waveBannerTimer * 1.2) } : null),
    getWaveInfo,
    getActiveMiniBoss,
    getActiveBoss,
    spawnRoomEnemies,
    spawnMiniBoss,
    spawnBiomeBoss,
    notifyPowderBarrelExplosion,
    notifyLanternPopped,
    drawBossHazardsHD,
    drawBossPhaseBannerHD,
    drawBossHD,
    aliveCount,
    totalRemainingCount,
    applyStatus,
    findNearest,
    findHighestHpEnemy,
    pullEnemiesToward,
    electrifyWaterPool,
    damageEnemy,
    clearAllEnemies,
    clearPickups,
    vacuumAllSparks,
    collectAllRemainingSparks,
    clearEnemyProjectilesNear,
    update,
    drawEnemyTelegraphsHD,
    drawEnemyProjectilesHD,
    drawEnemyDangerTopPassHD,
    drawPickupsHD,
    drawSummonCircles,
  };
  return api;
}
