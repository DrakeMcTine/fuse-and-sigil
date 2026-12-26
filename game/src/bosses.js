// 6 Exclusive Interactive HD-2D Biome Bosses for Fuse & Sigil (Patch 4D-1 Overhaul).
// - Calibrated roguelite HP scaling (2,600 -> 5,600 -> 9,800 -> 15,500 -> 23,500 -> 34,000 -> 1.48x/boss)
// - ZERO artificial damage caps or phase-gate clamping: insane builds deal 100% of their real damage!
// - Knockback immunity & 45% Indigo Stasis slow resistance
// - Clean Phase II (66%) & Phase III (33%) transitions (0.55s dramatic shockwave + 2 Vitality Drops + Eclipse Elites)
// - Scaled dynamically for the 960x580 Option B arena (1920x1160 baked HD)
// Zero DOM dependencies inside simulation/update logic so Node.js tests run cleanly.
// Rendering uses cached drawGlow() — ZERO createRadialGradient calls in any per-frame loop!

import {
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  PORTAL_X,
  RENDER_SCALE,
  HD_WIDTH,
  WORLD_HD_W,
} from './constants.js';
import { drawGlow } from './art.js';
import { FireworkSynth } from './sfx.js';

const S = RENDER_SCALE;
const BOSS_SPAWN_DURATION = 1.0;

// Calibrated roguelite boss tier HP table (Rooms 5, 10, 15, 20, 25, 30)
export const BOSS_HP_TABLE = [2600, 5600, 9800, 15500, 23500, 34000];

// Strictly capped rage ember offsets for Phase III visual escalation
const RAGE_SPARKS = Array.from({ length: 12 }, (_, i) => ({
  angle: (i * Math.PI * 2) / 12,
  seed: i * 1.43,
  radius: 34 + (i % 3) * 14,
  speed: 1.1 + (i % 4) * 0.25,
}));

export const BOSS_DEFS = {
  palace_courtyard: {
    id: 'grand_lantern',
    biomeId: 'palace_courtyard',
    name: 'THE GRAND LANTERN',
    title: 'Imperial Pyre',
    colorHex: '#FF4054',
    coreHex: '#FFE066',
    darkHex: '#6B0D20',
    accentHex: '#FFD04D',
    radius: 28,
    roomNumberForTest: 5,
  },
  sunken_gardens: {
    id: 'mire_hydra',
    biomeId: 'sunken_gardens',
    name: 'MIRE HYDRA',
    title: 'Tidal Serpent',
    colorHex: '#2BFFB0',
    coreHex: '#A8FFF0',
    darkHex: '#0C4A42',
    accentHex: '#39C5FF',
    radius: 29,
    roomNumberForTest: 10,
  },
  powder_arsenal: {
    id: 'fusewarden',
    biomeId: 'powder_arsenal',
    name: 'THE FUSEWARDEN',
    title: 'Iron Powder Golem',
    colorHex: '#FF8C24',
    coreHex: '#FFE066',
    darkHex: '#3A2116',
    accentHex: '#8E99A8',
    radius: 30,
    roomNumberForTest: 15,
  },
  prism_observatory: {
    id: 'archon_refraction',
    biomeId: 'prism_observatory',
    name: 'ARCHON OF REFRACTION',
    title: 'Celestial Prism',
    colorHex: '#5CE1FF',
    coreHex: '#FFFFFF',
    darkHex: '#1D1840',
    accentHex: '#E070FF',
    radius: 28,
    roomNumberForTest: 20,
  },
  frozen_rooftops: {
    id: 'frostwind_roc',
    biomeId: 'frozen_rooftops',
    name: 'FROSTWIND ROC',
    title: 'Gale Sovereign',
    colorHex: '#8AD8FF',
    coreHex: '#FFFFFF',
    darkHex: '#1A2B4C',
    accentHex: '#B8ECFF',
    radius: 29,
    roomNumberForTest: 25,
  },
  cinder_foundry: {
    id: 'kiln_sovereign',
    biomeId: 'cinder_foundry',
    name: 'THE KILN SOVEREIGN',
    title: 'Molten Forgemaster',
    colorHex: '#FF5E3A',
    coreHex: '#FFE866',
    darkHex: '#3B1814',
    accentHex: '#FF9E3D',
    radius: 31,
    roomNumberForTest: 30,
  },
};

export function getBossDefForBiome(biomeId) {
  return BOSS_DEFS[biomeId] || BOSS_DEFS.palace_courtyard;
}

export function isBossRoom(roomIndex) {
  return roomIndex >= 5 && roomIndex % 5 === 0;
}

export function computeBossMaxHp(roomIndex, _isEclipse = false, greedStacks = 0) {
  const bossIndex = Math.max(0, Math.floor(Math.max(5, roomIndex) / 5) - 1); // 0=R5, 1=R10, ..., 5=R30, 6=R35...
  let base = bossIndex < BOSS_HP_TABLE.length
    ? BOSS_HP_TABLE[bossIndex]
    : Math.round(34000 * Math.pow(1.48, bossIndex - 5));
  if (greedStacks > 0) base *= (1 + greedStacks * 0.25);
  return Math.round(base);
}

export function createBossEntity(id, biomeId, roomIndex, arena, opts = {}) {
  const def = getBossDefForBiome(biomeId);
  const isEclipse = Boolean(arena && arena.isEclipse);
  const greedStacks = opts.greedStacks || 0;
  const cx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  const cy = FLOOR_MIN_Y + 86;
  const maxHp = computeBossMaxHp(roomIndex, isEclipse, greedStacks);

  return {
    id,
    isBoss: true,
    bossId: def.id,
    biomeId: def.biomeId,
    bossName: def.name,
    bossTitle: def.title,
    archetype: 'boss',
    tier: 'boss',
    scale: 1.2,
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    radius: def.radius,
    hp: maxHp,
    maxHp,
    colorInfo: {
      id: def.id,
      name: def.name,
      hex: def.colorHex,
      coreHex: def.coreHex,
      darkHex: def.darkHex,
    },
    colorId: def.id,
    colorHex: def.colorHex,
    coreHex: def.coreHex,
    darkHex: def.darkHex,
    accentHex: def.accentHex,
    spawning: true,
    spawnTimer: BOSS_SPAWN_DURATION,
    spawnDelay: 0,
    alive: true,
    isEclipse,
    // Phase tracking & Phase Gate Protection (66% & 33% HP)
    phase: 1,
    triggeredPhase66: false,
    triggeredPhase33: false,
    phaseShiftTimer: 0,
    phaseShockwave: 0,
    phaseBannerText: '',
    phaseBannerColor: '#ffe066',
    phaseBannerTimer: 0,
    // Shared combat & status timers
    hitFlash: 0,
    hitSquash: 1.0,
    hitTilt: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    burnDps: 0,
    chillTimer: 0,
    corrodeTimer: 0,
    contagionTimer: 0,
    contagionDamage: 0,
    stasisTimer: 0,
    ringStatusTimer: 0,
    lastPlayer: null,
    _countedKill: false,
    // Boss AI state machine
    animTime: 0,
    attackTimer: 1.25,
    secondaryTimer: 3.1,
    specialState: 'idle',
    specialTimer: 0,
    patternIndex: 0,
    targetX: cx,
    targetY: cy,
    // Boss-specific mechanics state
    invulnerable: false,
    armored: def.id === 'fusewarden',
    armorBrokenTimer: 0,
    submerged: false,
    divePoolIndex: -1,
    diveChainLeft: 0,
    shortCircuitTimer: 0,
    statusBadge: def.id === 'fusewarden' ? 'ARMORED' : '',
    statusBadgeColor: def.id === 'fusewarden' ? '#a5b4cc' : def.accentHex,
    // Active sub-entities managed cleanly by the boss
    lanternCooldown: 4.5,
    activeBeams: [],
    rollingBarrels: [],
    oilLines: [],
    mortars: [],
    galeDir: 0,
    galeTimer: 0,
    galeEdge: 'west',
    galeWarningTimer: 0,
    swoopChainLeft: 0,
    diveStartX: cx,
    diveStartY: cy,
    diveEndX: cx,
    diveEndY: cy,
    diveProgress: 0,
    grateWaveIndex: 0,
    hopZ: 0,
    facingAngle: Math.PI / 2,
    eyeLookX: 0,
    eyeLookY: 1,
    walkPhase: 0,
    _lastRoomIndex: roomIndex,
  };
}

// Compute incoming damage multiplier based on boss-exclusive counterplay mechanics
// NO artificial damage caps or phase-shift damage blocking!
export function getBossDamageModifier(boss, opts = {}) {
  if (!boss || !boss.alive) return { mult: 0, blocked: true, label: null };

  // Mire Hydra is invulnerable while submerged underwater (electrify pool to force it out!)
  if (boss.bossId === 'mire_hydra' && boss.submerged) {
    return { mult: 0, blocked: true, label: 'DIVING!' };
  }

  let mult = 1.0;
  let label = null;

  // Mire Hydra takes +50% damage for 3s after SHORT-CIRCUIT!
  if (boss.bossId === 'mire_hydra' && boss.shortCircuitTimer > 0) {
    mult *= 1.5;
    label = 'SHORT-CIRCUIT';
  }

  // The Fusewarden: ARMORED (50% reduction) vs ARMOR SHATTERED (1.75x damage for 5.5s!)
  if (boss.bossId === 'fusewarden') {
    if (opts.fromPowderBarrel) {
      boss.armored = false;
      boss.armorBrokenTimer = 5.5;
      boss.statusBadge = 'ARMOR BROKEN!';
      boss.statusBadgeColor = '#ffe042';
      boss.hitSquash = 1.42;
      return { mult: 1.75, blocked: false, label: 'ARMOR SHATTERED!' };
    }
    if (boss.armorBrokenTimer > 0) {
      mult *= 1.75;
    } else if (boss.armored) {
      mult *= 0.5;
    }
  }

  return { mult, blocked: false, label };
}

// Public dramatic Phase Transition trigger (never deletes or clamps the triggering hit's damage!)
export function triggerBossPhaseTransition(boss, phaseNum, arena, player, combat, helpers) {
  if (!boss || !boss.alive) return;
  if (phaseNum === 2 && boss.triggeredPhase66) return;
  if (phaseNum === 3 && boss.triggeredPhase33) return;

  if (phaseNum === 2) boss.triggeredPhase66 = true;
  if (phaseNum === 3) {
    boss.triggeredPhase66 = true;
    boss.triggeredPhase33 = true;
  }

  boss.phase = phaseNum;
  boss.phaseShiftTimer = 0.55;
  boss.phaseShockwave = 1.0;
  boss.invulnerable = false;
  boss.phaseBannerText = phaseNum === 2 ? 'PHASE II — ESCALATING!' : 'PHASE III — FINAL FINALE!';
  boss.phaseBannerColor = phaseNum === 2 ? '#ffe066' : '#ff4d6d';
  boss.phaseBannerTimer = 1.4;
  FireworkSynth.playBossPhase(phaseNum);

  // Brief hitstop + strong screen shake + shockwave!
  if (combat) {
    combat.triggerHitstop(0.055);
    combat.addShake(phaseNum === 3 ? 11.5 : 9.2, phaseNum === 3 ? 0.44 : 0.36);
    combat.spawnRing(boss.x, boss.y, 168, phaseNum === 3 ? '#ff3b52' : '#ffe066', 0.55);
    combat.spawnRing(boss.x, boss.y, 108, '#ffffff', 0.36);
    combat.spawnFloorFlash(boss.x, boss.y, 138, phaseNum === 3 ? '#ff3b52' : boss.coreHex, 0.48);
    combat.spawnBurst(boss.x, boss.y, phaseNum === 3 ? '#ff2e55' : boss.colorHex, '#fff4b8', 32, 205, 0.55, 68);
    combat.spawnFloatingText(boss.x, boss.y - 54, boss.phaseBannerText, boss.phaseBannerColor, true);
  }

  // Clear nearby enemy projectiles cleanly for fair phase breathing room
  if (helpers && helpers.clearEnemyProjectilesNear) {
    helpers.clearEnemyProjectilesNear(boss.x, boss.y, 210);
  }

  // Gentle non-damaging outward push on player so they never get trapped inside the boss
  if (player && player.alive) {
    const dx = player.x - boss.x;
    const dy = player.y - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 130) {
      player.kbVx += (dx / d) * 195;
      player.kbVy += (dy / d) * 195;
    }
  }

  // Reward aggressive play with 2 Vitality Drops (+12 HP each) at safe offsets!
  if (helpers && helpers.spawnHealEmber) {
    helpers.spawnHealEmber(boss.x - 24, boss.y + 18, 12, 'vitality');
    helpers.spawnHealEmber(boss.x + 24, boss.y + 18, 12, 'vitality');
  }

  // Loop 2+ Eclipse: each phase threshold summons 2 Secondary-tier Elites!
  if (boss.isEclipse && helpers && helpers.spawnEclipseElites) {
    helpers.spawnEclipseElites(boss, 2, arena);
    if (combat) combat.spawnFloatingText(boss.x, boss.y - 72, '+2 ECLIPSE ELITES!', '#ff70a6', true);
  }

  // Boss-specific phase shift flourish (dynamic midX for 960x580 arena!)
  const midX = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  if (boss.bossId === 'archon_refraction' && arena && arena.pillars && arena.pillars.length > 0) {
    const p = arena.pillars[phaseNum % arena.pillars.length];
    boss.x = Math.max(FLOOR_MIN_X + 42, Math.min(FLOOR_MAX_X - 42, p.x + p.w / 2 + (p.x > midX ? -54 : 54)));
    boss.y = Math.max(FLOOR_MIN_Y + 44, Math.min(FLOOR_MAX_Y - 44, p.y + p.h / 2));
    if (combat) combat.spawnRing(boss.x, boss.y, 114, '#5ce1ff', 0.36);
  } else if (boss.bossId === 'grand_lantern' && arena && arena.features) {
    spawnBossPaperLanterns(boss, arena, combat, phaseNum === 3 ? 6 : 5);
  }
}

// Called when Mire Hydra's diving pool gets electrified by Yellow pigment / Static Fuse!
export function shortCircuitHydra(boss, combat, pool) {
  if (!boss || !boss.alive || boss.bossId !== 'mire_hydra' || !boss.submerged) return false;
  boss.submerged = false;
  boss.diveChainLeft = 0;
  boss.invulnerable = boss.phaseShiftTimer > 0;
  boss.shortCircuitTimer = 3.0;
  boss.specialState = 'stunned';
  boss.specialTimer = 2.4;
  boss.statusBadge = 'SHORT-CIRCUIT!';
  boss.statusBadgeColor = '#00f5ff';
  if (pool) {
    boss.x = Math.max(FLOOR_MIN_X + 38, Math.min(FLOOR_MAX_X - 38, pool.x));
    boss.y = Math.max(FLOOR_MIN_Y + 38, Math.min(FLOOR_MAX_Y - 38, pool.y));
  }
  if (combat) {
    FireworkSynth.playBossHydraZap(boss.x);
    combat.spawnBurst(boss.x, boss.y, '#00f5ff', '#ffe854', 28, 190, 0.52, 68);
    combat.spawnFloatingText(boss.x, boss.y - 46, 'SHORT-CIRCUIT!', '#00f5ff', true);
    combat.addShake(6.5, 0.25);
  }
  return true;
}

// Called when a Powder Barrel explodes near The Fusewarden!
export function shatterFusewardenArmor(boss, bx, by, combat) {
  if (!boss || !boss.alive || boss.bossId !== 'fusewarden') return false;
  if (Math.hypot(boss.x - bx, boss.y - by) <= 116) {
    boss.armored = false;
    boss.armorBrokenTimer = 5.5;
    boss.hitSquash = 1.44;
    boss.statusBadge = 'ARMOR BROKEN!';
    boss.statusBadgeColor = '#ffe042';
    if (combat) {
      FireworkSynth.playShattered(boss.x);
      combat.spawnBurst(boss.x, boss.y, '#ffe042', '#ff5e3a', 26, 185, 0.46, 62);
      combat.spawnFloatingText(boss.x, boss.y - 46, 'ARMOR SHATTERED!', '#ffe042', true);
      combat.addShake(6.8, 0.24);
    }
    return true;
  }
  return false;
}

// Called when any Paper Lantern Stand pops during The Grand Lantern boss fight!
export function backfireGrandLantern(boss, sx, sy, combat, enemies, player) {
  if (!boss || !boss.alive || boss.bossId !== 'grand_lantern') return false;
  if (combat) {
    FireworkSynth.playBackfire(boss.x);
    combat.spawnLaserRay(sx, sy - 10, boss.x, boss.y, '#ffe066', 6.5);
    combat.spawnBurst(boss.x, boss.y, '#ff4054', '#ffe066', 24, 175, 0.42, 54);
    combat.spawnFloatingText(boss.x, boss.y - 44, 'BACKFIRE!', '#ffe066', true);
    combat.addShake(5.5, 0.2);
  }
  if (enemies && enemies.damageEnemy) {
    enemies.damageEnemy(boss, Math.max(85, Math.round(boss.maxHp * 0.045)), sx, sy, 0, combat, {
      colorHex: '#ffe066',
      depth: 3,
      player,
      isCrit: true,
    });
  }
  return true;
}

// Dramatic multi-pop firework finale death burst!
export function triggerBossDeathFinale(boss, combat) {
  FireworkSynth.playBossDefeat(boss ? boss.x : undefined);
  if (!combat) return;
  const cols = [boss.colorHex, boss.coreHex, boss.accentHex || '#ffe066', '#ff4054', '#45f5ff'];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    const ox = Math.cos(a) * (24 + (i % 2) * 20);
    const oy = Math.sin(a) * (18 + (i % 2) * 14);
    combat.spawnAmbientFirework(boss.x + ox, boss.y + oy, cols[i % cols.length], '#ffffff');
    combat.spawnBurst(boss.x + ox, boss.y + oy, cols[i % cols.length], '#ffffff', 24, 210, 0.72, 68);
  }
  combat.spawnFloorFlash(boss.x, boss.y, 165, boss.coreHex, 0.68);
  combat.spawnFloatingText(boss.x, boss.y - 44, 'BOSS DEFEATED!', '#ffe885', true);
  combat.addShake(12.0, 0.50);
}

// Helper: build crystal reflection bounce beam for Archon of Refraction
function buildRefractedBeamPath(boss, arena, aimCrystalIdx, maxBounces = 2) {
  const pillars = (arena && arena.pillars) || [];
  const path = [{ x: boss.x, y: boss.y }];
  if (pillars.length === 0) {
    path.push({ x: boss.x, y: FLOOR_MAX_Y - 12 });
    return path;
  }
  const firstIdx = aimCrystalIdx % pillars.length;
  const first = pillars[firstIdx];
  path.push({ x: first.x + first.w / 2, y: first.y + first.h / 2 });
  first.flashTimer = 0.75;

  const visited = new Set([firstIdx]);
  let currIdx = firstIdx;
  for (let b = 0; b < maxBounces; b++) {
    let bestIdx = -1;
    let bestDist = Infinity;
    const cx = pillars[currIdx].x + pillars[currIdx].w / 2;
    const cy = pillars[currIdx].y + pillars[currIdx].h / 2;
    for (let i = 0; i < pillars.length; i++) {
      if (visited.has(i)) continue;
      const nx = pillars[i].x + pillars[i].w / 2;
      const ny = pillars[i].y + pillars[i].h / 2;
      const d = Math.hypot(nx - cx, ny - cy);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    if (bestIdx === -1) break;
    visited.add(bestIdx);
    const nxt = pillars[bestIdx];
    nxt.flashTimer = 0.75;
    path.push({ x: nxt.x + nxt.w / 2, y: nxt.y + nxt.h / 2 });
    currIdx = bestIdx;
  }

  if (path.length >= 2) {
    const a = path[path.length - 2];
    const bPt = path[path.length - 1];
    const ang = Math.atan2(bPt.y - a.y, bPt.x - a.x) + 0.3;
    path.push({
      x: Math.max(FLOOR_MIN_X + 8, Math.min(FLOOR_MAX_X - 8, bPt.x + Math.cos(ang) * 440)),
      y: Math.max(FLOOR_MIN_Y + 8, Math.min(FLOOR_MAX_Y - 8, bPt.y + Math.sin(ang) * 420)),
    });
  }
  return path;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

function checkPhaseThresholds(boss, arena, player, combat, helpers) {
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  if (!boss.triggeredPhase66 && ratio <= 0.66) {
    triggerBossPhaseTransition(boss, 2, arena, player, combat, helpers);
  }
  if (!boss.triggeredPhase33 && ratio <= 0.33) {
    triggerBossPhaseTransition(boss, 3, arena, player, combat, helpers);
  }
}

export function updateBoss(boss, dt, arena, player, combat, helpers) {
  if (!boss || !boss.alive) return;
  boss.animTime += dt;

  // Tempo escalation: -22% cooldown in Phase II, -40% in Phase III!
  const phaseRate = boss.phase === 3 ? 1.667 : boss.phase === 2 ? 1.282 : 1.0;
  const eclipseMult = boss.isEclipse ? 1.2 : 1.0;
  // Indigo Stasis slows bosses by 45% (0.55x speed) instead of freezing motionless!
  const stasisMult = boss.stasisTimer > 0 ? 0.55 : 1.0;
  const chillMult = boss.chillTimer > 0 ? 0.72 : 1.0;
  const effRate = phaseRate * eclipseMult * stasisMult * chillMult;

  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.phaseBannerTimer > 0) boss.phaseBannerTimer = Math.max(0, boss.phaseBannerTimer - dt);
  if (boss.phaseShockwave > 0) boss.phaseShockwave = Math.max(0, boss.phaseShockwave - dt * 1.9);

  const sqDecay = Math.pow(0.0008, dt);
  boss.hitSquash = 1.0 + (boss.hitSquash - 1.0) * sqDecay;
  boss.hitTilt *= sqDecay;

  // Zero out knockback unconditionally (knockback immunity!)
  boss.kbVx = 0;
  boss.kbVy = 0;

  // Tick down special debuffs/states
  if (boss.shortCircuitTimer > 0) {
    boss.shortCircuitTimer = Math.max(0, boss.shortCircuitTimer - dt);
    if (boss.shortCircuitTimer <= 0 && boss.bossId === 'mire_hydra') {
      boss.statusBadge = '';
    }
  }
  if (boss.armorBrokenTimer > 0) {
    boss.armorBrokenTimer = Math.max(0, boss.armorBrokenTimer - dt);
    if (boss.armorBrokenTimer <= 0 && boss.bossId === 'fusewarden') {
      boss.armored = true;
      boss.statusBadge = 'ARMORED';
      boss.statusBadgeColor = '#a5b4cc';
      // Phase III Fusewarden spawns 2 Bomber Imps when armor regenerates!
      if (boss.phase >= 3 && helpers && helpers.spawnBomberImps) {
        helpers.spawnBomberImps(boss.x, boss.y + 22, 2, arena);
        if (combat) combat.spawnFloatingText(boss.x, boss.y - 48, 'ARMOR & IMPS!', '#ff9e3d', true);
      }
    }
  }

  // Spawn summon ritual (1.0s telegraph before boss begins fighting)
  if (boss.spawning) {
    boss.spawnTimer -= dt;
    if (boss.spawnTimer <= 0) {
      boss.spawning = false;
      if (combat) {
        combat.spawnBurst(boss.x, boss.y, boss.colorHex, boss.coreHex, 34, 195, 0.54, 76);
        combat.spawnFloorFlash(boss.x, boss.y, 110, boss.colorHex, 0.44);
        combat.addShake(6.5, 0.25);
      }
      if (boss.bossId === 'grand_lantern' && arena && arena.features) {
        spawnBossPaperLanterns(boss, arena, combat, 4);
      }
    }
    return;
  }

  // Dramatic shockwave transition window (0.55s) — does NOT block player damage!
  if (boss.phaseShiftTimer > 0) {
    boss.phaseShiftTimer = Math.max(0, boss.phaseShiftTimer - dt);
    boss.invulnerable = boss.bossId === 'mire_hydra' && boss.submerged;
    updateBossSubHazards(boss, dt, arena, player, combat, helpers);
    return;
  }
  boss.invulnerable = boss.bossId === 'mire_hydra' && boss.submerged;

  checkPhaseThresholds(boss, arena, player, combat, helpers);

  const dxP = player ? player.x - boss.x : 0;
  const dyP = player ? player.y - boss.y : 1;
  const distP = Math.hypot(dxP, dyP) || 1;
  const angP = Math.atan2(dyP, dxP);
  boss.eyeLookX = dxP / distP;
  boss.eyeLookY = dyP / distP;

  updateBossSubHazards(boss, dt, arena, player, combat, helpers);

  // Execute biome-exclusive Boss AI (never frozen by Indigo Stasis — slowed 45% via effRate!)
  if (boss.bossId === 'grand_lantern') {
    updateGrandLantern(boss, dt, effRate, arena, player, combat, helpers, angP);
  } else if (boss.bossId === 'mire_hydra') {
    updateMireHydra(boss, dt, effRate, arena, player, combat, helpers, angP);
  } else if (boss.bossId === 'fusewarden') {
    updateFusewarden(boss, dt, effRate, arena, player, combat, helpers, angP);
  } else if (boss.bossId === 'archon_refraction') {
    updateArchonRefraction(boss, dt, effRate, arena, player, combat, helpers, angP);
  } else if (boss.bossId === 'frostwind_roc') {
    updateFrostwindRoc(boss, dt, effRate, arena, player, combat, helpers, angP);
  } else if (boss.bossId === 'kiln_sovereign') {
    updateKilnSovereign(boss, dt, effRate, arena, player, combat, helpers, angP);
  }

  // Keep boss cleanly inside courtyard bounds
  if (!boss.submerged) {
    boss.x = Math.max(FLOOR_MIN_X + boss.radius + 8, Math.min(FLOOR_MAX_X - boss.radius - 8, boss.x));
    boss.y = Math.max(FLOOR_MIN_Y + boss.radius + 8, Math.min(FLOOR_MAX_Y - boss.radius - 8, boss.y));
  }

  // Contact damage check (18 dmg, skipped while submerged)
  if (player && player.alive && !boss.submerged && !(player.stealthTimer > 0)) {
    const d = Math.hypot(player.x - boss.x, player.y - boss.y);
    if (d < player.radius + boss.radius - 4 && helpers && helpers.damagePlayer) {
      helpers.damagePlayer(player, 18, boss.x, boss.y, combat, `${boss.bossName}`);
    }
  }
}

function updateBossSubHazards(boss, dt, arena, player, combat, helpers) {
  // 1. Archon of Refraction bouncing laser beams
  for (let i = boss.activeBeams.length - 1; i >= 0; i--) {
    const bm = boss.activeBeams[i];
    bm.timer -= dt;
    if (bm.state === 'telegraph' && bm.timer <= 0) {
      bm.state = 'fire';
      bm.timer = 0.58;
      if (combat) combat.addShake(4.8, 0.16);
      FireworkSynth.playBossArchonBeam(boss.x);
    } else if (bm.state === 'fire') {
      if (player && player.alive && helpers && helpers.damagePlayer) {
        for (let s = 0; s < bm.points.length - 1; s++) {
          const p0 = bm.points[s];
          const p1 = bm.points[s + 1];
          if (pointToSegmentDist(player.x, player.y, p0.x, p0.y, p1.x, p1.y) <= player.radius + 6) {
            helpers.damagePlayer(player, 20, p0.x, p0.y, combat, `${boss.bossName} Beam`);
            break;
          }
        }
      }
      if (bm.timer <= 0) boss.activeBeams.splice(i, 1);
    }
  }

  // 2. Fusewarden rolling lit Powder Barrels
  for (let i = boss.rollingBarrels.length - 1; i >= 0; i--) {
    const rb = boss.rollingBarrels[i];
    rb.life -= dt;
    rb.x += rb.vx * dt;
    rb.y += rb.vy * dt;
    rb.spin += dt * 9.5;
    const hitWall = rb.x <= FLOOR_MIN_X + 12 || rb.x >= FLOOR_MAX_X - 12 || rb.y <= FLOOR_MIN_Y + 12 || rb.y >= FLOOR_MAX_Y - 12;
    const hitPlayer = player && player.alive && Math.hypot(player.x - rb.x, player.y - rb.y) <= player.radius + rb.radius + 4;
    if (hitWall || hitPlayer || rb.life <= 0) {
      boss.rollingBarrels.splice(i, 1);
      if (combat) {
        combat.spawnBurst(rb.x, rb.y, '#ff5e3a', '#ffe042', 22, 175, 0.42, 52);
        combat.spawnFloorFlash(rb.x, rb.y, 74, '#ff8c24', 0.36);
        combat.addShake(5.4, 0.18);
      }
      if (player && player.alive && Math.hypot(player.x - rb.x, player.y - rb.y) <= 48 && helpers && helpers.damagePlayer) {
        helpers.damagePlayer(player, 18, rb.x, rb.y, combat, `${boss.bossName} Barrel`);
      }
      if (arena && arena.biomeId === 'powder_arsenal' && combat && combat.triggerPowderAt) {
        combat.triggerPowderAt(rb.x, rb.y, 50, arena, helpers && helpers.enemiesApi, 1);
      }
    }
  }

  // 3. Fusewarden sweeping oil-trail fire lines
  for (let i = boss.oilLines.length - 1; i >= 0; i--) {
    const ol = boss.oilLines[i];
    ol.timer -= dt;
    if (ol.state === 'telegraph' && ol.timer <= 0) {
      ol.state = 'burn';
      ol.timer = 1.9;
      FireworkSynth.playBossOilIgnite((ol.x1 + ol.x2) * 0.5);
    } else if (ol.state === 'burn') {
      if (player && player.alive && helpers && helpers.damagePlayer) {
        if (pointToSegmentDist(player.x, player.y, ol.x1, ol.y1, ol.x2, ol.y2) <= player.radius + 8.5) {
          helpers.damagePlayer(player, 14, ol.x1, ol.y1, combat, `${boss.bossName} Oil Trail`);
        }
      }
      if (ol.timer <= 0) boss.oilLines.splice(i, 1);
    }
  }

  // 4. Kiln Sovereign arcing incandescent mortars
  for (let i = boss.mortars.length - 1; i >= 0; i--) {
    const m = boss.mortars[i];
    m.elapsed += dt;
    const t = Math.min(1, m.elapsed / m.duration);
    m.x = m.startX + (m.targetX - m.startX) * t;
    m.y = m.startY + (m.targetY - m.startY) * t;
    m.z = Math.sin(t * Math.PI) * 90;
    if (t >= 1) {
      boss.mortars.splice(i, 1);
      if (combat) {
        combat.spawnBurst(m.targetX, m.targetY, '#ff5e3a', '#ffe866', 24, 175, 0.46, 48);
        combat.spawnFloorFlash(m.targetX, m.targetY, 68, '#ff5e3a', 0.36);
        combat.spawnScorch(m.targetX, m.targetY, 26, '#ff5e3a', 2.8);
        combat.addShake(4.8, 0.16);
      }
      if (player && player.alive && Math.hypot(player.x - m.targetX, player.y - m.targetY) <= 44 && helpers && helpers.damagePlayer) {
        helpers.damagePlayer(player, 19, m.targetX, m.targetY, combat, `${boss.bossName} Mortar`);
      }
    }
  }
}

function spawnBossPaperLanterns(boss, arena, combat, targetCount = 4) {
  if (!arena || !arena.features) return;
  const stands = arena.features.lanternStands || (arena.features.lanternStands = []);
  const aliveStands = stands.filter((s) => s.alive).length;
  const toAdd = Math.max(0, targetCount - aliveStands);
  const cx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  const cy = (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
  const cols = ['#ff4054', '#ffb347', '#ffe042', '#ff6e42'];
  for (let i = 0; i < toAdd; i++) {
    const a = boss.animTime + (Math.PI * 2 * (aliveStands + i)) / targetCount;
    const lx = Math.max(FLOOR_MIN_X + 36, Math.min(FLOOR_MAX_X - 36, cx + Math.cos(a) * 210));
    const ly = Math.max(FLOOR_MIN_Y + 36, Math.min(FLOOR_MAX_Y - 36, cy + Math.sin(a) * 120));
    stands.push({
      id: 900 + Math.floor(boss.animTime * 10) + i,
      x: lx,
      y: ly,
      radius: 11,
      alive: true,
      color: cols[i % cols.length],
      phase: i * 1.4,
      isBossLantern: true,
    });
    if (combat) combat.spawnRing(lx, ly, 26, '#ffe066', 0.28);
  }
}

// 1. Palace Courtyard — THE GRAND LANTERN (Imperial Pyre)
function updateGrandLantern(boss, dt, effRate, arena, _player, combat, helpers, angP) {
  const cx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  const cy = FLOOR_MIN_Y + 112;
  boss.x += (cx + Math.sin(boss.animTime * (boss.phase === 3 ? 1.05 : 0.72)) * 220 - boss.x) * Math.min(1, dt * 2.4);
  boss.y += (cy + Math.sin(boss.animTime * (boss.phase === 3 ? 2.1 : 1.4)) * 54 - boss.y) * Math.min(1, dt * 2.4);
  boss.hopZ = 8 + Math.sin(boss.animTime * 3.4) * 4;

  // Gently orbit boss-summoned lanterns faster in P3
  if (arena && arena.features && arena.features.lanternStands && boss.phase >= 2) {
    const orbitSpd = boss.phase === 3 ? 0.55 : 0.28;
    const ocx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
    const ocy = (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
    for (const s of arena.features.lanternStands) {
      if (!s.alive || !s.isBossLantern) continue;
      const a = Math.atan2((s.y - ocy) / 0.58, s.x - ocx) + orbitSpd * dt;
      s.x = Math.max(FLOOR_MIN_X + 34, Math.min(FLOOR_MAX_X - 34, ocx + Math.cos(a) * 215));
      s.y = Math.max(FLOOR_MIN_Y + 34, Math.min(FLOOR_MAX_Y - 34, ocy + Math.sin(a) * 125));
    }
  }

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = boss.phase === 3 ? 1.75 : boss.phase === 2 ? 2.05 : 2.35;
    boss.patternIndex = (boss.patternIndex + 1) % 3;
    FireworkSynth.playBossLanternVolley(boss.x);
    if (helpers && helpers.spawnEnemyProjectile) {
      if (boss.phase === 1) {
        // P1: Sweeping 12-bolt Chrysanthemum ring
        for (let i = 0; i < 12; i++) {
          const a = boss.animTime * 0.8 + (Math.PI * 2 * i) / 12;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 145, Math.sin(a) * 145, {
            color: i % 2 === 0 ? '#ff4054' : '#ffe042',
            coreColor: '#ffffff',
            damage: 14,
            radius: 5.2,
            sourceName: `${boss.bossName} Chrysanthemum`,
          });
        }
      } else if (boss.phase === 2) {
        // P2: Double staggered counter-rotating rings (14 each) + aimed 5-bolt fan!
        for (let i = 0; i < 14; i++) {
          const a1 = boss.animTime + (Math.PI * 2 * i) / 14;
          const a2 = -boss.animTime + (Math.PI * 2 * (i + 0.5)) / 14;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a1) * 148, Math.sin(a1) * 148, {
            color: '#ff4054', coreColor: '#ffffff', damage: 15, radius: 5.2,
            sourceName: `${boss.bossName} Ring`,
          });
          if (i % 2 === 0) {
            helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a2) * 116, Math.sin(a2) * 116, {
              color: '#ffe042', coreColor: '#ffffff', damage: 14, radius: 5.0,
              sourceName: `${boss.bossName} Counter-Ring`,
            });
          }
        }
        for (let f = -2; f <= 2; f++) {
          const fa = angP + f * 0.19;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(fa) * 182, Math.sin(fa) * 182, {
            color: '#ff8c24', coreColor: '#fff4b8', damage: 16, radius: 5.4,
            sourceName: `${boss.bossName} Fan`,
          });
        }
      } else {
        // P3: Rapid alternating ring + dense spiral streams
        const count = 16;
        for (let i = 0; i < count; i++) {
          const a = boss.animTime * 1.6 + (Math.PI * 2 * i) / count;
          const spd = i % 2 === 0 ? 168 : 124;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * spd, Math.sin(a) * spd, {
            color: i % 2 === 0 ? '#ff2e55' : '#ffe042',
            coreColor: '#ffffff',
            damage: 17,
            radius: 5.4,
            sourceName: `${boss.bossName} Finale`,
          });
        }
      }
      if (combat) combat.spawnRing(boss.x, boss.y, 58, '#ffe066', 0.30);
    }
  }

  boss.lanternCooldown -= dt * effRate;
  if (boss.lanternCooldown <= 0) {
    boss.lanternCooldown = 7.2;
    const cap = boss.phase === 3 ? 6 : boss.phase === 2 ? 5 : 4;
    spawnBossPaperLanterns(boss, arena, combat, cap);
    FireworkSynth.playBossLanternSummon(boss.x);
  }
}

// 2. Sunken Gardens — MIRE HYDRA (Tidal Serpent)
function updateMireHydra(boss, dt, effRate, arena, _player, combat, helpers, angP) {
  const pools = (arena && arena.features && arena.features.waterPools) || [];

  if (boss.specialState === 'stunned') {
    boss.specialTimer -= dt;
    if (boss.specialTimer <= 0) {
      boss.specialState = 'idle';
      boss.statusBadge = '';
    }
    return;
  }

  if (boss.submerged) {
    boss.specialTimer -= dt;
    if (boss.specialTimer <= 0) {
      boss.submerged = false;
      boss.invulnerable = false;
      boss.statusBadge = '';
      if (pools.length > 0) {
        const nextIdx = (boss.divePoolIndex + 1) % pools.length;
        boss.divePoolIndex = nextIdx;
        boss.x = pools[nextIdx].x;
        boss.y = pools[nextIdx].y;
      }
      FireworkSynth.playBossHydraSplash(boss.x, true);
      if (combat) {
        combat.spawnRing(boss.x, boss.y, 92, '#39c5ff', 0.38);
        combat.spawnBurst(boss.x, boss.y, '#2bffb0', '#c2f0ff', 24, 175, 0.44, 58);
        combat.addShake(5.4, 0.22);
        // P2+: leave brief toxic pool on landing!
        if (boss.phase >= 2) {
          combat.spawnZone('corrode', boss.x, boss.y, 44, '#4dff6e', '#c2ffce', 2.8, 8, 3);
        }
      }
      if (helpers && helpers.spawnEnemyProjectile) {
        const splashCount = boss.phase === 3 ? 12 : 10;
        for (let k = 0; k < splashCount; k++) {
          const a = (Math.PI * 2 * k) / splashCount;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 148, Math.sin(a) * 148, {
            color: k % 2 === 0 ? '#39c5ff' : '#4dff9b',
            coreColor: '#ffffff',
            damage: 15,
            radius: 5.2,
            chillOnHit: k % 2 === 0,
            sourceName: `${boss.bossName} Splash`,
          });
        }
      }
      // P3: double consecutive pool dives!
      if (boss.diveChainLeft > 0 && pools.length > 0) {
        boss.diveChainLeft--;
        boss.submerged = true;
        boss.invulnerable = true;
        boss.specialTimer = 1.7;
        boss.statusBadge = 'DOUBLE DIVE!';
        boss.statusBadgeColor = '#39c5ff';
      }
    }
    return;
  }

  boss.x += Math.sin(boss.animTime * 1.15) * 32 * dt;
  boss.y += Math.cos(boss.animTime * 0.9) * 18 * dt;

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = boss.phase === 3 ? 1.85 : 2.15;
    if (helpers && helpers.spawnEnemyProjectile) {
      const bolts = boss.phase === 3 ? 9 : boss.phase === 2 ? 7 : 5;
      const spread = boss.phase === 3 ? 0.16 : 0.2;
      for (let i = 0; i < bolts; i++) {
        const a = angP + (i - (bolts - 1) / 2) * spread;
        const isIce = i % 2 === 0;
        helpers.spawnEnemyProjectile(boss.x, boss.y - 6, Math.cos(a) * 176, Math.sin(a) * 176, {
          color: isIce ? '#39c5ff' : '#4dff6e',
          coreColor: '#ffffff',
          damage: boss.phase === 3 ? 17 : 14,
          radius: 5.2,
          chillOnHit: isIce,
          sourceName: `${boss.bossName} Fang`,
        });
      }
    }
  }

  boss.secondaryTimer -= dt * effRate;
  if (boss.secondaryTimer <= 0 && pools.length > 0) {
    boss.secondaryTimer = boss.phase === 3 ? 5.2 : 6.0;
    boss.submerged = true;
    boss.invulnerable = true;
    boss.specialTimer = boss.phase >= 2 ? 2.1 : 2.5;
    boss.diveChainLeft = boss.phase === 3 ? 1 : 0;
    boss.divePoolIndex = (boss.divePoolIndex + 1) % pools.length;
    boss.x = pools[boss.divePoolIndex].x;
    boss.y = pools[boss.divePoolIndex].y;
    boss.statusBadge = 'DIVING (SHOCK POOL!)';
    boss.statusBadgeColor = '#39c5ff';
    FireworkSynth.playBossHydraSplash(boss.x, false);
    if (combat) {
      combat.spawnRing(boss.x, boss.y, 64, '#39c5ff', 0.36);
      combat.spawnFloatingText(boss.x, boss.y - 28, 'SUBMERGED!', '#39c5ff', false);
    }
  }
}

// 3. Powder Arsenal — THE FUSEWARDEN (Iron Powder Golem)
function updateFusewarden(boss, dt, effRate, _arena, player, combat, helpers, angP) {
  const marchSpd = boss.phase === 3 ? 62 : boss.phase === 2 ? 54 : 44;
  const targetX = player ? (player.x * 0.52 + ((FLOOR_MIN_X + FLOOR_MAX_X) / 2) * 0.48) : boss.x;
  const targetY = player ? Math.max(FLOOR_MIN_Y + 46, Math.min(FLOOR_MAX_Y - 90, player.y - 68)) : boss.y;
  const dx = targetX - boss.x;
  const dy = targetY - boss.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 12) {
    boss.x += (dx / dist) * marchSpd * dt;
    boss.y += (dy / dist) * marchSpd * dt;
    boss.walkPhase += dt * (marchSpd * 0.12);
    FireworkSynth.playBossFusewardenStep(boss.x);
  }

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = boss.phase === 3 ? 2.25 : 2.65;
    const barrelCount = boss.phase >= 2 ? 3 : 2;
    const spd = 172 + boss.phase * 18;
    FireworkSynth.playBossBarrelRoll(boss.x);
    for (let i = 0; i < barrelCount; i++) {
      if (boss.rollingBarrels.length >= 6) break;
      const spread = (i - (barrelCount - 1) / 2) * 0.32;
      const a = angP + spread;
      boss.rollingBarrels.push({
        x: boss.x,
        y: boss.y + 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 11,
        life: 3.4,
        spin: 0,
      });
    }
    if (combat) combat.spawnBurst(boss.x, boss.y + 10, '#ff8c24', '#ffe042', 12, 110, 0.25, 22);
    // P2+: heavy cannon slam shockwave!
    if (boss.phase >= 2 && helpers && helpers.spawnEnemyProjectile) {
      FireworkSynth.playBossFusewardenSlam(boss.x);
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8 + boss.animTime * 0.4;
        helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 145, Math.sin(a) * 145, {
          color: '#ff5e3a', coreColor: '#ffe066', damage: 16, radius: 5.5,
          sourceName: `${boss.bossName} Slam`,
        });
      }
      if (combat) combat.addShake(5.5, 0.2);
    }
  }

  boss.secondaryTimer -= dt * effRate;
  if (boss.secondaryTimer <= 0) {
    boss.secondaryTimer = boss.phase === 3 ? 4.6 : 5.4;
    if (boss.phase >= 3) {
      // P3: dual crisscrossing oil fire trails!
      const ly = player ? Math.max(FLOOR_MIN_Y + 42, Math.min(FLOOR_MAX_Y - 42, player.y)) : (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
      const lx = player ? Math.max(FLOOR_MIN_X + 42, Math.min(FLOOR_MAX_X - 42, player.x)) : (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
      boss.oilLines.push({ x1: FLOOR_MIN_X + 18, y1: ly, x2: FLOOR_MAX_X - 18, y2: ly, state: 'telegraph', timer: 0.72 });
      boss.oilLines.push({ x1: lx, y1: FLOOR_MIN_Y + 18, x2: lx, y2: FLOOR_MAX_Y - 18, state: 'telegraph', timer: 0.72 });
    } else {
      const horizontal = boss.patternIndex++ % 2 === 0;
      if (horizontal) {
        const ly = player ? Math.max(FLOOR_MIN_Y + 42, Math.min(FLOOR_MAX_Y - 42, player.y)) : (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
        boss.oilLines.push({ x1: FLOOR_MIN_X + 18, y1: ly, x2: FLOOR_MAX_X - 18, y2: ly, state: 'telegraph', timer: 0.72 });
      } else {
        const lx = player ? Math.max(FLOOR_MIN_X + 42, Math.min(FLOOR_MAX_X - 42, player.x)) : (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
        boss.oilLines.push({ x1: lx, y1: FLOOR_MIN_Y + 18, x2: lx, y2: FLOOR_MAX_Y - 18, state: 'telegraph', timer: 0.72 });
      }
    }
  }
}

// 4. Prism Observatory — ARCHON OF REFRACTION (Celestial Prism)
function updateArchonRefraction(boss, dt, effRate, arena, _player, combat, helpers, angP) {
  const cx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  const cy = FLOOR_MIN_Y + 135;
  boss.x += (cx + Math.cos(boss.animTime * 0.75) * 195 - boss.x) * Math.min(1, dt * 1.9);
  boss.y += (cy + Math.sin(boss.animTime * 1.2) * 72 - boss.y) * Math.min(1, dt * 1.9);
  boss.hopZ = 10 + Math.sin(boss.animTime * 3.5) * 4;

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = boss.phase === 3 ? 2.5 : 3.2;
    if (boss.phase >= 2 && arena && arena.pillars && arena.pillars.length > 0) {
      // Teleport between crystals!
      const p = arena.pillars[boss.patternIndex % arena.pillars.length];
      boss.x = Math.max(FLOOR_MIN_X + 42, Math.min(FLOOR_MAX_X - 42, p.x + p.w / 2 + (p.x > cx ? -54 : 54)));
      boss.y = Math.max(FLOOR_MIN_Y + 44, Math.min(FLOOR_MAX_Y - 44, p.y + p.h / 2));
      FireworkSynth.playBossArchonBlink(boss.x);
      if (combat) combat.spawnRing(boss.x, boss.y, 78, '#5ce1ff', 0.28);
    }
    const bounces = boss.phase >= 2 ? 3 : 2;
    const path = buildRefractedBeamPath(boss, arena, boss.patternIndex++, bounces);
    boss.activeBeams.push({ points: path, state: 'telegraph', timer: 0.72 });
    FireworkSynth.playBossArchonCharge(boss.x);
    if (boss.phase === 3) {
      // P3: rotating 4-beam cross sweep (scaled to 460-480 logical px for 960x580!)
      const baseA = boss.animTime * 0.8;
      for (let c = 0; c < 4; c++) {
        const a = baseA + (c * Math.PI) / 2;
        boss.activeBeams.push({
          points: [
            { x: boss.x, y: boss.y },
            {
              x: Math.max(FLOOR_MIN_X + 8, Math.min(FLOOR_MAX_X - 8, boss.x + Math.cos(a) * 480)),
              y: Math.max(FLOOR_MIN_Y + 8, Math.min(FLOOR_MAX_Y - 8, boss.y + Math.sin(a) * 440)),
            },
          ],
          state: 'telegraph',
          timer: 0.75,
        });
      }
    }
    if (combat) combat.spawnRing(boss.x, boss.y, 50, '#5ce1ff', 0.26);
  }

  boss.secondaryTimer -= dt * effRate;
  if (boss.secondaryTimer <= 0) {
    boss.secondaryTimer = boss.phase === 3 ? 2.6 : 3.5;
    if (helpers && helpers.spawnEnemyProjectile) {
      const count = boss.phase >= 2 ? 12 : 8;
      for (let i = 0; i < count; i++) {
        const a = angP + (Math.PI * 2 * i) / count;
        helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 158, Math.sin(a) * 158, {
          color: i % 2 === 0 ? '#5ce1ff' : '#e070ff',
          coreColor: '#ffffff',
          damage: boss.phase === 3 ? 17 : 14,
          radius: 5.0,
          sourceName: `${boss.bossName} Prism Bolt`,
        });
      }
    }
  }
}

// 5. Frozen Rooftops — FROSTWIND ROC (Gale Sovereign)
function updateFrostwindRoc(boss, dt, effRate, _arena, player, combat, helpers, angP) {
  if (boss.specialState === 'gale_warn') {
    boss.galeWarningTimer -= dt;
    if (boss.galeWarningTimer <= 0) {
      boss.specialState = 'gale';
      boss.galeTimer = boss.phase >= 2 ? 2.6 : 2.1;
      boss.statusBadge = boss.galeDir > 0 ? 'GALE →' : '← GALE';
      boss.statusBadgeColor = '#90e0ff';
      FireworkSynth.playGaleWhoosh();
    }
    return;
  }

  if (boss.specialState === 'gale') {
    boss.galeTimer -= dt;
    const force = boss.phase === 3 ? 395 : boss.phase === 2 ? 345 : 295;
    if (player && player.alive && player.dashTimer <= 0) {
      player.kbVx += boss.galeDir * force * dt;
    }
    // P2+: icy feather fan volleys during gale!
    if (boss.phase >= 2 && Math.floor((boss.galeTimer + dt) * 1.4) !== Math.floor(boss.galeTimer * 1.4)) {
      if (helpers && helpers.spawnEnemyProjectile) {
        for (let f = -2; f <= 2; f++) {
          const a = angP + f * 0.2;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 175, Math.sin(a) * 175, {
            color: '#90e0ff', coreColor: '#ffffff', damage: 15, radius: 5.0, chillOnHit: true,
            sourceName: `${boss.bossName} Feather`,
          });
        }
      }
    }
    if (boss.galeTimer <= 0) {
      boss.specialState = 'idle';
      boss.galeDir = 0;
      boss.statusBadge = '';
    }
    return;
  }

  if (boss.specialState === 'swoop') {
    boss.diveProgress += dt * (1.35 * effRate);
    const t = Math.min(1, boss.diveProgress);
    boss.x = boss.diveStartX + (boss.diveEndX - boss.diveStartX) * t;
    boss.y = boss.diveStartY + (boss.diveEndY - boss.diveStartY) * t + Math.sin(t * Math.PI) * 62;

    const dropCount = boss.phase >= 2 ? 3 : 2;
    const step = 1 / (dropCount + 1);
    const dropIdx = Math.floor(t / step);
    if (dropIdx >= 1 && dropIdx <= dropCount && dropIdx > (boss._droppedCrossetteCount || 0)) {
      boss._droppedCrossetteCount = dropIdx;
      if (helpers && helpers.spawnEnemyProjectile) {
        const bolts = boss.phase === 3 ? 8 : 4;
        for (let k = 0; k < bolts; k++) {
          const a = Math.PI / 4 + (Math.PI * 2 * k) / bolts;
          helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 158, Math.sin(a) * 158, {
            color: '#90e0ff', coreColor: '#ffffff', damage: 15, radius: 5.4, chillOnHit: true,
            sourceName: `${boss.bossName} Crossette`,
          });
        }
      }
      if (combat) combat.spawnRing(boss.x, boss.y, 52, '#b8ecff', 0.28);
    }
    if (t >= 1) {
      if (boss.swoopChainLeft > 0) {
        boss.swoopChainLeft--;
        boss.diveStartX = boss.x;
        boss.diveStartY = boss.y;
        boss.galeEdge = boss.galeEdge === 'west' ? 'east' : 'west';
        boss.diveEndX = boss.galeEdge === 'west' ? FLOOR_MIN_X + 70 : FLOOR_MAX_X - 70;
        boss.diveEndY = FLOOR_MIN_Y + 96;
        boss.diveProgress = 0;
        boss._droppedCrossetteCount = 0;
      } else {
        boss.specialState = 'idle';
        boss.statusBadge = '';
      }
    }
    return;
  }

  const perchX = boss.galeEdge === 'west' ? FLOOR_MIN_X + 70 : FLOOR_MAX_X - 70;
  const perchY = (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2 - 22 + Math.sin(boss.animTime * 2) * 28;
  boss.x += (perchX - boss.x) * Math.min(1, dt * 2.8);
  boss.y += (perchY - boss.y) * Math.min(1, dt * 2.8);

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = 4.2;
    boss.patternIndex++;
    if (boss.patternIndex % 2 === 1) {
      boss.specialState = 'gale_warn';
      boss.galeDir = boss.galeEdge === 'west' ? 1 : -1;
      boss.galeWarningTimer = 0.65;
      boss.statusBadge = boss.galeDir > 0 ? 'GALE WARNING →' : '← GALE WARNING';
      boss.statusBadgeColor = '#b8ecff';
      if (combat) combat.spawnFloatingText(boss.x, boss.y - 48, 'GALE INCOMING!', '#90e0ff', true);
    } else {
      boss.specialState = 'swoop';
      boss.diveStartX = boss.x;
      boss.diveStartY = boss.y;
      boss.galeEdge = boss.galeEdge === 'west' ? 'east' : 'west';
      boss.diveEndX = boss.galeEdge === 'west' ? FLOOR_MIN_X + 70 : FLOOR_MAX_X - 70;
      boss.diveEndY = FLOOR_MIN_Y + 96;
      boss.diveProgress = 0;
      boss._droppedCrossetteCount = 0;
      boss.swoopChainLeft = boss.phase === 3 ? 1 : 0;
      boss.statusBadge = boss.phase === 3 ? 'DOUBLE SWOOP!' : 'SWOOP!';
      boss.statusBadgeColor = '#ffffff';
      FireworkSynth.playBossRocSwoop(boss.x);
    }
  }
}

// Helper: pick non-overlapping valid scatter target without clamping onto arena walls (Patch v1.0.1)
export function pickValidScatterTarget(originX, originY, minR, maxR, existingTargets = [], minSpacing = 58, rng = null, arena = null) {
  const rand = () => (rng && typeof rng.next === 'function' ? rng.next() : Math.random());
  const wallMargin = 40;
  const minX = FLOOR_MIN_X + wallMargin;
  const maxX = FLOOR_MAX_X - wallMargin;
  const minY = FLOOR_MIN_Y + wallMargin;
  const maxY = FLOOR_MAX_Y - wallMargin;

  const isInsidePillar = (x, y) => {
    if (!arena || !Array.isArray(arena.pillars)) return false;
    for (let i = 0; i < arena.pillars.length; i++) {
      const p = arena.pillars[i];
      if (x >= p.x - 16 && x <= p.x + p.w + 16 && y >= p.y - 16 && y <= p.y + p.h + 16) return true;
    }
    return false;
  };

  const minDistToExisting = (x, y) => {
    if (!existingTargets || existingTargets.length === 0) return Infinity;
    let best = Infinity;
    for (let i = 0; i < existingTargets.length; i++) {
      const t = existingTargets[i];
      const d = Math.hypot(x - (t.targetX ?? t.x), y - (t.targetY ?? t.y));
      if (d < best) best = d;
    }
    return best;
  };

  let bestCandidate = null;
  let bestDist = -1;
  const maxAttempts = 36;

  for (let a = 0; a < maxAttempts; a++) {
    let cx;
    let cy;
    if (a < 10) {
      // Spread outwards from player at desired radial band to cut off escape routes
      const ang = rand() * Math.PI * 2;
      const r = minR + rand() * Math.max(0, maxR - minR);
      cx = originX + Math.cos(ang) * r;
      cy = originY + Math.sin(ang) * r;
    } else if (a < 18) {
      // Wider arena spread biased toward open space around center/player
      const ang = rand() * Math.PI * 2;
      const r = maxR * (0.9 + rand() * 0.9);
      cx = originX + Math.cos(ang) * r;
      cy = originY + Math.sin(ang) * r;
    } else {
      // Fresh random valid point anywhere inside safe playable courtyard bounds
      cx = minX + rand() * (maxX - minX);
      cy = minY + rand() * (maxY - minY);
    }

    // Never clamp onto wall edges — discard out-of-bounds or pillar-buried candidates!
    if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;
    if (isInsidePillar(cx, cy)) continue;

    const dExist = minDistToExisting(cx, cy);
    if (dExist >= minSpacing) {
      return { x: cx, y: cy };
    }
    if (dExist > bestDist) {
      bestDist = dExist;
      bestCandidate = { x: cx, y: cy };
    }
  }

  if (bestCandidate) return bestCandidate;

  // Deterministic safe open-arena fallback (still strictly inside bounds, never wall-clamped)
  return {
    x: minX + rand() * (maxX - minX),
    y: minY + rand() * (maxY - minY),
  };
}

// 6. Cinder Foundry — THE KILN SOVEREIGN (Molten Forgemaster)
function updateKilnSovereign(boss, dt, effRate, arena, player, combat, helpers, _angP) {
  const cx = (FLOOR_MIN_X + FLOOR_MAX_X) / 2;
  const cy = FLOOR_MIN_Y + 88;
  boss.x += (cx + Math.sin(boss.animTime * 0.6) * 96 - boss.x) * Math.min(1, dt * 1.6);
  boss.y += (cy + Math.cos(boss.animTime * 0.95) * 22 - boss.y) * Math.min(1, dt * 1.6);

  boss.attackTimer -= dt * effRate;
  if (boss.attackTimer <= 0) {
    boss.attackTimer = boss.phase === 3 ? 2.55 : 2.95;
    if (arena && arena.features && arena.features.thermalGrates) {
      const grates = arena.features.thermalGrates;
      const parity = boss.grateWaveIndex++ % 2;
      for (let i = 0; i < grates.length; i++) {
        if (i % 2 === parity || (boss.phase === 3 && grates.length > 0)) {
          if (boss.phase === 3 && i % 2 !== parity) continue;
          grates[i].cycleTimer = 4.2;
          grates[i].state = 'warning';
        }
      }
      boss.statusBadge = boss.phase === 3 ? 'MOLTEN SURGE' : 'FORGE WAVE';
      boss.statusBadgeColor = '#ff8c24';
      FireworkSynth.playBossKilnRumble(boss.x);
    }
    const mortarCount = boss.phase === 3 ? 8 : boss.phase === 2 ? 6 : 4;
    FireworkSynth.playBossKilnMortar(boss.x);
    const baseTx = player ? player.x : PORTAL_X;
    const baseTy = player ? player.y : (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2;
    const volleyTargets = [];
    const blastRadius = 44;
    const minSpacing = Math.ceil(blastRadius * 1.32); // 59px >= 1.25 * 44 (55px)
    for (let i = 0; i < mortarCount; i++) {
      const isDirectLead = i === 0 && baseTx >= FLOOR_MIN_X + 40 && baseTx <= FLOOR_MAX_X - 40 && baseTy >= FLOOR_MIN_Y + 40 && baseTy <= FLOOR_MAX_Y - 40;
      const pos = isDirectLead
        ? { x: baseTx, y: baseTy }
        : pickValidScatterTarget(baseTx, baseTy, 56, 148, volleyTargets, minSpacing, null, arena);
      volleyTargets.push(pos);
      boss.mortars.push({
        startX: boss.x,
        startY: boss.y - 12,
        x: boss.x,
        y: boss.y - 12,
        z: 0,
        targetX: pos.x,
        targetY: pos.y,
        elapsed: 0,
        duration: 0.92 + (i % 3) * 0.14,
      });
    }
    // P3: fiery radial shockwave rings!
    if (boss.phase === 3 && helpers && helpers.spawnEnemyProjectile) {
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12 + boss.animTime;
        helpers.spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 148, Math.sin(a) * 148, {
          color: k % 2 === 0 ? '#ff5e3a' : '#ffe866', coreColor: '#ffffff', damage: 18, radius: 5.5,
          sourceName: `${boss.bossName} Shockwave`,
        });
      }
    }
  }

  boss.secondaryTimer -= dt * effRate;
  if (boss.secondaryTimer <= 0) {
    boss.secondaryTimer = 8.2;
    if (helpers && helpers.spawnBomberImps) {
      helpers.spawnBomberImps(boss.x, boss.y + 18, 2, arena);
      FireworkSynth.playBossKilnImpEject(boss.x);
      if (combat) combat.spawnFloatingText(boss.x, boss.y - 46, 'FORGE IMPS!', '#ff9e3d', true);
    }
  }
}

// =========================================================================
// NATIVE 1280x720 HD-2D ARTICULATED BOSS RENDERING (+20% scale & Phase Halos)
// (Zero createRadialGradient calls — uses cached drawGlow + crisp vector layers!)
// =========================================================================
export function drawBossHazardsHD(ctx, boss, time) {
  if (!boss || !boss.alive) return;
  ctx.save();

  // Gale wind streaks (Frostwind Roc) spanning full WORLD_HD_W (1920)
  if (boss.bossId === 'frostwind_roc' && boss.galeDir !== 0) {
    ctx.globalCompositeOperation = 'lighter';
    const isWarn = boss.specialState === 'gale_warn';
    const count = isWarn ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const sy = FLOOR_MIN_Y * S + ((i * 38 + 12) % ((FLOOR_MAX_Y - FLOOR_MIN_Y) * S));
      const spd = isWarn ? 280 : 860;
      const sxRaw = (time * spd * boss.galeDir + i * 217) % WORLD_HD_W;
      const sx = sxRaw < 0 ? sxRaw + WORLD_HD_W : sxRaw;
      ctx.strokeStyle = isWarn ? 'rgba(184, 236, 255, 0.28)' : 'rgba(184, 236, 255, 0.50)';
      ctx.lineWidth = isWarn ? 1.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + boss.galeDir * (isWarn ? 54 : 105), sy);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Archon of Refraction telegraphed / active laser lattices
  for (let i = 0; i < boss.activeBeams.length; i++) {
    const bm = boss.activeBeams[i];
    if (bm.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(bm.points[0].x * S, bm.points[0].y * S);
    for (let k = 1; k < bm.points.length; k++) {
      ctx.lineTo(bm.points[k].x * S, bm.points[k].y * S);
    }
    if (bm.state === 'telegraph') {
      ctx.strokeStyle = Math.floor(time * 22) % 2 === 0 ? 'rgba(92, 225, 255, 0.65)' : 'rgba(224, 112, 255, 0.52)';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([12, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = '#e070ff';
      ctx.lineWidth = 15;
      ctx.stroke();
      ctx.strokeStyle = '#5ce1ff';
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }
  }

  // Fusewarden oil fire trails
  for (let i = 0; i < boss.oilLines.length; i++) {
    const ol = boss.oilLines[i];
    ctx.beginPath();
    ctx.moveTo(ol.x1 * S, ol.y1 * S);
    ctx.lineTo(ol.x2 * S, ol.y2 * S);
    if (ol.state === 'telegraph') {
      ctx.strokeStyle = 'rgba(255, 140, 36, 0.55)';
      ctx.lineWidth = 16;
      ctx.setLineDash([14, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = '#ff5e24';
      ctx.lineWidth = 24;
      ctx.stroke();
      ctx.strokeStyle = '#ffe054';
      ctx.lineWidth = 10 + Math.sin(time * 26) * 4;
      ctx.stroke();
    }
  }

  // Fusewarden rolling lit barrels
  for (let i = 0; i < boss.rollingBarrels.length; i++) {
    const rb = boss.rollingBarrels[i];
    const rx = rb.x * S;
    const ry = rb.y * S;
    drawGlow(ctx, rx, ry, 28, '#ff8c24', 0.48, 'lighter');
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rb.spin);
    ctx.fillStyle = '#090714';
    ctx.beginPath(); ctx.roundRect(-20, -16, 40, 32, 6); ctx.fill();
    ctx.fillStyle = '#6b3e26';
    ctx.beginPath(); ctx.roundRect(-16, -12, 32, 24, 4); ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(-16, -5, 32, 4);
    ctx.fillRect(-16, 4, 32, 4);
    ctx.fillStyle = '#ff3b4e';
    ctx.beginPath(); ctx.arc(16, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Kiln Sovereign mortar landing rings & airborne shells
  for (let i = 0; i < boss.mortars.length; i++) {
    const m = boss.mortars[i];
    const tx = m.targetX * S;
    const ty = m.targetY * S;
    const progress = Math.min(1, m.elapsed / m.duration);
    ctx.strokeStyle = '#ff5e3a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tx, ty, 44 * S * 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(255, 94, 58, ${0.14 + progress * 0.34})`;
    ctx.beginPath(); ctx.arc(tx, ty, 44 * S * 0.5 * progress, 0, Math.PI * 2); ctx.fill();
    const mx = m.x * S;
    const my = (m.y - m.z) * S;
    drawGlow(ctx, mx, my, 30, '#ffe042', 0.62, 'lighter');
    ctx.fillStyle = '#ff5e3a';
    ctx.beginPath(); ctx.arc(mx, my, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(mx - 3, my - 3, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Expanding Phase-Shift shockwave ring
  if (boss.phaseShockwave > 0) {
    const prog = 1 - boss.phaseShockwave;
    const rad = Math.max(1, (20 + prog * 310));
    ctx.strokeStyle = boss.phase === 3 ? '#ff3b52' : '#ffe066';
    ctx.globalAlpha = boss.phaseShockwave;
    ctx.lineWidth = Math.max(1, boss.phaseShockwave * 10);
    ctx.beginPath();
    ctx.arc(boss.x * S, boss.y * S, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// Viewport-space Boss Phase Callout Banner (compact 24px gilded callout at y=102, fades swiftly in 1.4s)
export function drawBossPhaseBannerHD(ctx, boss) {
  if (!boss || !boss.alive || boss.phaseBannerTimer <= 0 || !boss.phaseBannerText) return;
  const norm = Math.max(0, Math.min(1, boss.phaseBannerTimer / 1.4));
  const fade = norm > 0.78 ? (1 - norm) / 0.22 : Math.min(1, norm * 2.2);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 24px "Georgia", "Palatino Linotype", serif';
  // Subtle dark halo behind gilded text
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(6, 6, 14, 0.82)';
  ctx.lineJoin = 'round';
  ctx.strokeText(boss.phaseBannerText, HD_WIDTH / 2, 102);
  ctx.fillStyle = 'rgba(6, 6, 14, 0.88)';
  ctx.fillText(boss.phaseBannerText, HD_WIDTH / 2 + 1.5, 103.5);
  ctx.fillStyle = boss.phaseBannerColor || '#ffe066';
  ctx.fillText(boss.phaseBannerText, HD_WIDTH / 2, 102);
  ctx.restore();
}

export function drawBossHD(ctx, boss, time) {
  if (!boss || !boss.alive) return;
  const px = boss.x * S;
  const py = boss.y * S;

  // Spawn summon ritual (1.0s telegraph before boss begins fighting)
  if (boss.spawning) {
    const prog = Math.max(0, Math.min(1, 1 - Math.max(0, boss.spawnTimer / BOSS_SPAWN_DURATION)));
    drawGlow(ctx, px, py, Math.max(1, 114 * (0.4 + prog * 0.6)), boss.colorHex, 0.48, 'lighter');
    ctx.save();
    ctx.strokeStyle = boss.coreHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(px, py + 14, Math.max(0.5, 96 * prog), Math.max(0.5, 44 * prog), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = boss.colorHex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(px, py + 14, Math.max(0.5, 74 * (1 - prog * 0.25)), Math.max(0.5, 32 * (1 - prog * 0.25)), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Mire Hydra submerged ripples only!
  if (boss.bossId === 'mire_hydra' && boss.submerged) {
    const rip = (time * 1.4) % 1;
    drawGlow(ctx, px, py, 72, '#39c5ff', 0.30, 'lighter');
    ctx.save();
    ctx.strokeStyle = '#90e0ff';
    ctx.lineWidth = 3.2;
    ctx.globalAlpha = 1 - rip;
    ctx.beginPath(); ctx.ellipse(px, py, Math.max(1, 28 + rip * 48), Math.max(1, 14 + rip * 24), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#0c4a42';
    ctx.beginPath(); ctx.ellipse(px, py, 26, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  const hopZ = (boss.hopZ || 0) * S;
  const phaseFlash = boss.phaseShiftTimer > 0 && Math.floor(time * 24) % 2 === 0;
  const flash = boss.hitFlash > 0 || phaseFlash;

  // Ground shadow (+20% boss presence!)
  ctx.fillStyle = 'rgba(5, 6, 14, 0.58)';
  ctx.beginPath(); ctx.ellipse(px, py + 30, 62, 22, 0, 0, Math.PI * 2); ctx.fill();

  // Visual Phase Escalation Halos
  if (boss.phase === 3) {
    // Fierce crimson-gold rage halo + rising ember sparks!
    const pulse3 = 0.92 + Math.sin(time * 11) * 0.14;
    drawGlow(ctx, px, py - hopZ, 168 * pulse3, '#ff2e55', 0.44, 'lighter');
    drawGlow(ctx, px, py - hopZ, 124 * pulse3, '#ffe066', 0.28, 'lighter');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < RAGE_SPARKS.length; i++) {
      const sp = RAGE_SPARKS[i];
      const life = (time * sp.speed + sp.seed) % 1;
      const sx = px + Math.cos(sp.angle + time * 1.4) * (sp.radius + 14);
      const sy = py - hopZ + 18 - life * 92;
      ctx.globalAlpha = (1 - life) * 0.85;
      ctx.fillStyle = i % 2 === 0 ? '#ffe066' : '#ff4d6d';
      ctx.beginPath(); ctx.arc(sx, sy, 3.0 * (1 - life * 0.4), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (boss.phase === 2) {
    // Pulsing colored inner aura for Phase II!
    const pulse2 = 0.9 + Math.sin(time * 7) * 0.12;
    drawGlow(ctx, px, py - hopZ, 148 * pulse2, boss.colorHex, 0.40, 'lighter');
    drawGlow(ctx, px, py - hopZ, 96 * pulse2, boss.coreHex, 0.22, 'lighter');
  } else {
    drawGlow(ctx, px, py - hopZ, 132, boss.colorHex, 0.30 + Math.sin(time * 5) * 0.06, 'lighter');
  }

  ctx.save();
  ctx.translate(px, py - hopZ);
  ctx.rotate(boss.hitTilt * 0.45);
  // +20% visual scale across ALL 6 bosses so they dominate the arena!
  ctx.scale(1.2 * boss.hitSquash, 1.2 / Math.max(0.6, boss.hitSquash));

  if (boss.bossId === 'grand_lantern') {
    const sway = Math.sin(time * 3.2) * 0.14;
    for (const tx of [-28, 0, 28]) {
      ctx.save();
      ctx.translate(tx, 34);
      ctx.rotate(sway + tx * 0.004);
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 24); ctx.stroke();
      ctx.fillStyle = '#ff4054';
      ctx.beginPath(); ctx.arc(0, 26, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#090714';
    ctx.beginPath(); ctx.ellipse(0, 0, 44, 38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#cc1e34';
    ctx.beginPath(); ctx.ellipse(0, 0, 40, 34, 0, 0, Math.PI * 2); ctx.fill();
    if (!flash) {
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 33, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 34, 0, 0, Math.PI * 2); ctx.stroke();
      drawGlow(ctx, 0, 0, 42, '#ffe066', 0.55, 'lighter');
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(0, 0, 14 + Math.sin(time * 8) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#24182a';
    ctx.beginPath(); ctx.moveTo(-58, -22); ctx.quadraticCurveTo(0, -56, 58, -22); ctx.lineTo(44, -14); ctx.lineTo(-44, -14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd04d';
    ctx.fillRect(-26, 28, 52, 8);
    ctx.fillRect(-10, -50, 20, 10);
  } else if (boss.bossId === 'mire_hydra') {
    for (let h = -1; h <= 1; h++) {
      const wave = Math.sin(time * 3.8 + h * 1.9) * 14;
      const hx = h * 34 + wave * 0.6;
      const hy = -28 - (h === 0 ? 18 : 0) + Math.cos(time * 4.2 + h) * 8;
      ctx.strokeStyle = '#090714'; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(h * 14, 18); ctx.quadraticCurveTo(h * 28 - wave, -4, hx, hy); ctx.stroke();
      ctx.strokeStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : h === 0 ? '#2bffb0' : '#39c5ff'; ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(h * 14, 18); ctx.quadraticCurveTo(h * 28 - wave, -4, hx, hy); ctx.stroke();
      ctx.fillStyle = '#090714';
      ctx.beginPath(); ctx.ellipse(hx, hy, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : h === 0 ? '#18b888' : '#2488cc';
      ctx.beginPath(); ctx.ellipse(hx, hy, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
      if (!flash) {
        ctx.fillStyle = '#ffe854';
        ctx.beginPath(); ctx.arc(hx - 5, hy - 2, 3, 0, Math.PI * 2); ctx.arc(hx + 5, hy - 2, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.strokeStyle = '#90e0ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 18, 42, 16, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (boss.bossId === 'fusewarden') {
    const stomp = Math.sin(boss.walkPhase) * 6;
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#2b2d3c';
    ctx.fillRect(-30, 14 + stomp, 22, 24);
    ctx.fillRect(8, 14 - stomp, 22, 24);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 46, -4);
      ctx.rotate(time * 2.2 * side);
      ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#3d4154';
      ctx.fillRect(-10, -14, 20, 28);
      ctx.fillStyle = '#ff8c24';
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#090714';
    ctx.beginPath(); ctx.roundRect(-42, -38, 84, 58, 12); ctx.fill();
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : boss.armored ? '#464d63' : '#3b2420';
    ctx.beginPath(); ctx.roundRect(-38, -34, 76, 50, 10); ctx.fill();
    if (!flash) {
      const coreCol = boss.armored ? '#ff8c24' : '#ffe042';
      drawGlow(ctx, 0, -6, boss.armored ? 30 : 54, coreCol, boss.armored ? 0.35 : 0.72, 'lighter');
      ctx.fillStyle = coreCol;
      ctx.beginPath(); ctx.arc(0, -6, boss.armored ? 12 : 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, -6, 7, 0, Math.PI * 2); ctx.fill();
      if (boss.armored) {
        ctx.strokeStyle = '#a5b4cc'; ctx.lineWidth = 4;
        ctx.strokeRect(-32, -28, 64, 38);
      }
    }
  } else if (boss.bossId === 'archon_refraction') {
    ctx.fillStyle = '#090714';
    ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(34, 0); ctx.lineTo(0, 44); ctx.lineTo(-34, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#251e4d';
    ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(28, 0); ctx.lineTo(0, 38); ctx.lineTo(-28, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 3; ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#5ce1ff';
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(14, 0); ctx.lineTo(0, 20); ctx.lineTo(-14, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, -2, 6, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const a = time * 2.2 + (Math.PI * 2 * i) / 3;
      const ox = Math.cos(a) * 52;
      const oy = Math.sin(a) * 24;
      ctx.fillStyle = i === 0 ? '#5ce1ff' : i === 1 ? '#e070ff' : '#ffe066';
      ctx.beginPath(); ctx.moveTo(ox, oy - 12); ctx.lineTo(ox + 8, oy); ctx.lineTo(ox, oy + 12); ctx.lineTo(ox - 8, oy); ctx.closePath(); ctx.fill();
    }
  } else if (boss.bossId === 'frostwind_roc') {
    const flap = Math.sin(time * 9.5) * 24;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#090714';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(side * 46, -42 + flap, side * 82, -6 + flap);
      ctx.lineTo(side * 48, 20 + flap * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#264475';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(side * 42, -34 + flap, side * 74, -4 + flap);
      ctx.lineTo(side * 42, 16 + flap * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#90e0ff'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#1b2b4a';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b8ecff'; ctx.lineWidth = 2.5; ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#90e0ff';
      ctx.beginPath(); ctx.arc(-9, -8, 5, 0, Math.PI * 2); ctx.arc(9, -8, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-9, -8, 2.2, 0, Math.PI * 2); ctx.arc(9, -8, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd04d';
      ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#4a2b20';
      ctx.fillRect(side * 42 - 10, -28, 20, 48);
      ctx.fillStyle = '#ff8c24';
      ctx.fillRect(side * 42 - 5, -20, 10, 12);
    }
    ctx.fillStyle = '#090714';
    ctx.beginPath(); ctx.roundRect(-42, -40, 84, 68, 16); ctx.fill();
    ctx.fillStyle = flash ? (phaseFlash ? '#fff6cc' : '#ffffff') : '#3a201b';
    ctx.beginPath(); ctx.roundRect(-38, -36, 76, 60, 13); ctx.fill();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 3.2; ctx.stroke();
    if (!flash) {
      drawGlow(ctx, 0, -24, 52, '#ff5e3a', 0.65, 'lighter');
      ctx.fillStyle = '#ff5e3a';
      ctx.beginPath(); ctx.ellipse(0, -24, 28, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe866';
      ctx.beginPath(); ctx.ellipse(0, -24, 18 + Math.sin(time * 8) * 3, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe866';
      for (let gx = -18; gx <= 18; gx += 12) {
        ctx.fillRect(gx - 3, 0, 6, 16);
      }
    }
  }

  ctx.restore();
}
