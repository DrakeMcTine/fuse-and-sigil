import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y, PRIMARY_BY_ID } from './constants.js';
import { resolveCircleCollisions } from './arena.js';
import {
  isPointOnIce,
  getEdgeGapAt,
  isOnActiveThermalGrate,
} from './biomes.js';
import { drawWizardAfterimage } from './sprites.js';
import { resolveLayerColor, PRIMARY_KEYS } from './colors.js';
import { ALL_ITEMS_BY_ID } from './items.js';
import { FireworkSynth } from './sfx.js';

const MOVE_SPEED = 158;
const DASH_SPEED = 445;
const DASH_DURATION = 0.22;
const DASH_COOLDOWN = 1.1;
const HIT_INVULN_DURATION = 0.6;
const MAX_HP = 100;

export function createDefaultModifiers() {
  return {
    ricochet: 0,
    fan_spread: 0,
    orbital_spiral: 0,
    piercing_fuse: 0,
    seeker_tail: 0,
    boomerang_arc: 0,
    rear_exhaust: 0,
    split_volley: 0,
    chrysanthemum: 0,
    weeping_willow: 0,
    crossette: 0,
    starburst: 0,
    crackle_cluster: 0,
    saturn_ring: 0,
    roman_fountain: 0,
    singularity_shell: 0,
  };
}

export function getProjectileLifetimeMult(player) {
  if (!player) return 1.0;
  const shortStacks = (player.cursed && player.cursed.short_fuse) || 0;
  const extStacks = (player.passives && player.passives.extended_fuse) || 0;
  const shortMult = shortStacks > 0 ? Math.max(0.3, Math.pow(0.55, shortStacks)) : 1.0; // -45% per stack
  const extMult = 1 + extStacks * 0.30; // +30% per stack
  return shortMult * extMult;
}

export function healPlayer(player, amount) {
  if (!player || !player.alive || amount <= 0) return 0;
  const mult = (player.cursed && player.cursed.berserkers_match > 0) ? 0.5 : 1.0;
  const eff = Math.max(1, Math.round(amount * mult));
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + eff);
  if ((player.hpTrail || 0) < player.hp) player.hpTrail = player.hp;
  return player.hp - before;
}

export function grantBarrier(player, amount) {
  if (!player || !player.alive || amount <= 0) return 0;
  const cap = Math.floor(player.maxHp * 0.5);
  const before = player.barrier || 0;
  player.barrier = Math.min(cap, before + amount);
  player.barrierDecayDelay = 3.0;
  return player.barrier - before;
}

export function createPlayer(magicDef) {
  const corePigment = magicDef.pigment || 'R';
  return {
    x: PLAYER_SPAWN_X,
    y: PLAYER_SPAWN_Y,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    radius: 8,
    hp: MAX_HP,
    maxHp: MAX_HP,
    hpTrail: MAX_HP,
    hpTrailHoldTimer: 0,
    hpBarShakeTimer: 0,
    hurtFlashTimer: 0,
    hurtFlashPeak: 0,
    hurtHeavy: false,
    barrier: 0,
    barrierDecayDelay: 0,
    aimAngle: -Math.PI / 2,
    magicDef,
    sigil: {
      core: [corePigment],
      ring: [],
      sparks: [],
    },
    modifiers: createDefaultModifiers(),
    // RoR2 progression & active state
    passives: {},
    cursed: {},
    activeId: null,
    activeCooldown: 0,
    activeMaxCooldown: 0,
    shieldCharges: 0,
    stealthTimer: 0,
    slowTimer: 0,
    dashOvercharged: false,
    grateBurnTimer: 0,
    shotCount: 0,
    roomDetonations: 0,
    dashPopperTimer: 0,
    sparks: 0,
    sparksCollectedTotal: 0,
    orbitAngle: 0,
    orbitHitCooldowns: new Map(),
    fireCooldown: 0,
    recoil: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashMaxCooldown: DASH_COOLDOWN,
    dashCharges: 1,
    maxDashCharges: 1,
    dashDirX: 0,
    dashDirY: -1,
    invulnTimer: 0,
    afterimageTimer: 0,
    afterimages: [],
    // Patch 4D-3 passive/active/cursed timers
    adrenalineTimer: 0,
    frenzyTimer: 0,
    frenzyStacks: 0,
    solarRingCd: 0,
    frostRingCd: 0,
    teslaTimer: 2.2,
    blizzardTimer: 0,
    blizzardStacks: 0,
    blizzardTickTimer: 0,
    chronoTimer: 0,
    chaosLightningTimer: 5.0,
    alive: true,
    hitFlash: 0,
    // Patch 4A.5 run telemetry
    foesSlain: 0,
    highestSingleHit: 0,
    lastDamageSource: 'Unknown Arcane Force',
    // Patch v1.0.1 live combat DPS tracker & item history mirror
    totalCombatDamage: 0,
    activeCombatTime: 0,
    dpsBuckets: new Float64Array(15),
    dpsBucketIndex: 0,
    dpsBucketElapsed: 0,
    itemHistory: [],
  };
}

// =========================================================================
// LIVE COMBAT AVG DPS TRACKER & POTENTIAL DPS CALCULATOR (Patch v1.0.1)
// Zero GC allocations inside per-hit/per-tick paths!
// =========================================================================
export function recordCombatDamage(player, amount) {
  if (!player || !Number.isFinite(amount) || amount <= 0) return;
  player.totalCombatDamage = (player.totalCombatDamage || 0) + amount;
  if (!player.dpsBuckets || typeof player.dpsBuckets.length !== 'number') {
    player.dpsBuckets = new Float64Array(15);
    player.dpsBucketIndex = 0;
    player.dpsBucketElapsed = 0;
  }
  const idx = (player.dpsBucketIndex | 0) % 15;
  player.dpsBuckets[idx] += amount;
}

export function tickCombatDpsTimer(player, dt) {
  if (!player || !Number.isFinite(dt) || dt <= 0) return;
  player.activeCombatTime = (player.activeCombatTime || 0) + dt;
  if (!player.dpsBuckets || typeof player.dpsBuckets.length !== 'number') {
    player.dpsBuckets = new Float64Array(15);
    player.dpsBucketIndex = 0;
    player.dpsBucketElapsed = 0;
  }
  player.dpsBucketElapsed = (player.dpsBucketElapsed || 0) + dt;
  while (player.dpsBucketElapsed >= 1.0) {
    player.dpsBucketElapsed -= 1.0;
    player.dpsBucketIndex = ((player.dpsBucketIndex | 0) + 1) % 15;
    player.dpsBuckets[player.dpsBucketIndex] = 0;
  }
}

export function getCombatDpsStats(player) {
  if (!player) {
    return { totalDamage: 0, activeTime: 0, runAvgDps: 0, recentAvgDps: 0, recentWindowSec: 1 };
  }
  const totalDamage = Number.isFinite(player.totalCombatDamage) ? Math.max(0, player.totalCombatDamage) : 0;
  const activeTime = Number.isFinite(player.activeCombatTime) ? Math.max(0, player.activeCombatTime) : 0;
  const runAvgDps = totalDamage > 0 ? totalDamage / Math.max(1, activeTime) : 0;

  let bucketSum = 0;
  if (player.dpsBuckets && player.dpsBuckets.length) {
    for (let i = 0; i < player.dpsBuckets.length; i++) {
      const v = player.dpsBuckets[i];
      if (Number.isFinite(v) && v > 0) bucketSum += v;
    }
  }
  const bucketElapsed = Number.isFinite(player.dpsBucketElapsed) ? Math.max(0, Math.min(1, player.dpsBucketElapsed)) : 0;
  // Smooth rolling window: 14 completed buckets + current in-progress fraction eliminates 1-second sawtooth dips
  const recentWindowSec = activeTime >= 14 ? (14 + bucketElapsed) : Math.max(1, activeTime);
  const recentAvgDps = bucketSum > 0 ? bucketSum / recentWindowSec : 0;

  return {
    totalDamage: Math.round(totalDamage),
    activeTime,
    runAvgDps: Number.isFinite(runAvgDps) ? runAvgDps : 0,
    recentAvgDps: Number.isFinite(recentAvgDps) ? recentAvgDps : 0,
    recentWindowSec,
  };
}

export function computeBuildStatsAndDps(player) {
  if (!player || !player.magicDef) {
    return {
      potentialDps: 0,
      dmgPerBolt: 0,
      fireRatePerSec: 0,
      effectiveCooldown: 0.38,
      blastRadiusPct: 100,
      fuseRangePct: 100,
      critChancePct: 0,
      moveSpeedPct: 100,
      dashCharges: 1,
      maxDashCharges: 1,
      procLuckRolls: 1,
      boltsPerCast: 1,
    };
  }

  const def = player.magicDef;
  const passives = player.passives || {};
  const cursed = player.cursed || {};
  const mods = player.modifiers || {};
  const core = resolveLayerColor('core', player.sigil.core, 0);
  const ring = resolveLayerColor('ring', player.sigil.ring, 0);
  const sparks = resolveLayerColor('sparks', player.sigil.sparks, 0);

  // Additive damage bucket (exact match to src/combat.js getAdditiveDamageBonus)
  const coreBonus = core && !core.empty ? Math.max(0, (core.potencyMult || 1) - 1) : 0;
  const glass = cursed.glass_mortar || 0;
  const magnet = passives.spark_magnet || 0;
  const berserk = cursed.berserkers_match || 0;
  const colossus = cursed.colossus_powder || 0;
  const sparksTotal = player.sparksCollectedTotal || 0;
  const missingHpRatio = player.maxHp > 0 ? Math.max(0, Math.min(1, 1 - player.hp / player.maxHp)) : 0;
  const additiveBonus =
    coreBonus +
    glass * 0.80 +
    (magnet > 0 ? magnet * Math.floor(sparksTotal / 15) * 0.01 : 0) +
    (berserk > 0 ? missingHpRatio * 0.90 * berserk : 0) +
    colossus * 0.45;
  const dmgMult = Math.max(0.1, 1 + additiveBonus);

  // Fire rate (exact match to src/combat.js fireWeapon)
  const yellowCount =
    (player.sigil.core.includes('Y') ? 1 : 0) +
    (player.sigil.ring.includes('Y') ? 1 : 0) +
    (player.sigil.sparks.includes('Y') ? 1 : 0);
  const quickStacks = passives.quick_match || 0;
  const shortStacks = cursed.short_fuse || 0;
  const adrenStacks = passives.adrenaline_wick || 0;
  const adrenBonus = (player.adrenalineTimer || 0) > 0 && adrenStacks > 0 ? 0.15 + (adrenStacks - 1) * 0.10 : 0;
  const frenzyBonus = (player.frenzyTimer || 0) > 0 ? (player.frenzyStacks || 0) * 0.10 : 0;
  const chronoBonus = (player.chronoTimer || 0) > 0 ? 0.50 : 0;
  const berserkFrBonus = berserk > 0 ? missingHpRatio * 0.50 * berserk : 0;
  const colossusFrPenalty = colossus > 0 ? Math.pow(0.72, Math.min(3, colossus)) : 1.0;

  const frPositive =
    (1 + quickStacks * 0.15 + adrenBonus + frenzyBonus + chronoBonus + berserkFrBonus) *
    (1 + shortStacks * 0.50) *
    colossusFrPenalty;
  const fireRateMult = Math.max(0.58, 1 - yellowCount * 0.1) / Math.max(0.25, frPositive);
  const effectiveCooldown = Math.max(0.06, def.fireRate * fireRateMult);
  const shotsPerSec = 1 / effectiveCooldown;

  // Bolts & Fan Spread
  const baseBolts = def.id === 'romancandle' ? 3 : 1;
  const fanStacks = mods.fan_spread || 0;
  const boltsPerCast = baseBolts + fanStacks;
  const fanDmgScale = fanStacks > 0 ? 0.72 : 1.0;
  const dmgPerBolt = Math.max(1, Math.round(def.damage * fanDmgScale * dmgMult));

  // Crit chance (Lens of Brilliance + Magenta core)
  const lensStacks = passives.lens_of_brilliance || 0;
  const critChance = Math.min(1.0, (core && core.id === 'magenta' ? 1.0 : 0) + lensStacks * 0.10);
  const critMult = 1 + critChance * 0.75;

  // Overclocked Fuse average multiplier across cycle
  const overStacks = passives.overclocked_fuse || 0;
  const overInterval = overStacks > 0 ? Math.max(2, 5 - (overStacks - 1)) : 0;
  const overAvgMult = overInterval > 0 ? 1 + (0.65 / Math.max(0.1, dmgMult)) / overInterval : 1.0;

  // Split Volley (splits into 2+ bolts at 58% dmg each, inheriting Shapes!)
  const splitStacks = mods.split_volley || 0;
  const splitCount = splitStacks > 0 ? Math.min(5, 2 + (splitStacks - 1)) : 1;
  const splitHitMult = splitStacks > 0 ? splitCount * 0.58 : 1.0;

  // Boomerang Arc return pass bonus
  const boomStacks = mods.boomerang_arc || 0;
  const boomMult = boomStacks > 0 ? (1 + boomStacks * 0.25) * 1.35 : 1.0;

  // Rear Exhaust optional propulsion bonus (weighted 0.5 single-target uptime)
  const rearStacks = mods.rear_exhaust || 0;
  const rearBolts = Math.min(5, rearStacks);
  const rearBonusDmgPerCast = rearBolts * Math.round(def.damage * fanDmgScale * 0.65 * dmgMult) * 0.5;

  // Primary projectile dmg per cast
  const directBoltDmgPerCast =
    boltsPerCast * dmgPerBolt * overAvgMult * splitHitMult * boomMult + rearBonusDmgPerCast;

  // 3-Layer Expected Damage per cast
  const baseForLayers = boltsPerCast * dmgPerBolt * splitHitMult;
  let coreLayerBonus = 0;
  let coreBurnDps = 0;
  if (core && !core.empty) {
    if (core.id === 'red' || core.id === 'red_lv2' || core.id === 'red_lv3' || core.id === 'scarlet') {
      coreBurnDps = core.id === 'scarlet' ? 20 : core.id === 'red_lv3' ? 22 : core.id === 'red_lv2' ? 14 : 9;
    } else if (core.id === 'yellow' || core.id === 'yellow_lv2' || core.id === 'yellow_lv3') {
      coreLayerBonus = baseForLayers * 0.35;
    } else if (core.id === 'orange') {
      coreLayerBonus = baseForLayers * 0.72;
    } else if (core.id === 'amber') {
      coreLayerBonus = baseForLayers * 0.65 * 1.5;
    } else if (core.id === 'turquoise') {
      coreLayerBonus = baseForLayers * 0.55;
    }
  }
  const chrysStacks = mods.chrysanthemum || 0;
  const ringMult = 1 + chrysStacks * 0.35;
  const ringLayerBonus = ring && !ring.empty ? baseForLayers * 0.35 * ringMult * 0.65 : 0;
  const chromResStacks = passives.chromatic_resonance || 0;
  const sparkChromBonus = ring && !ring.empty && chromResStacks > 0 ? 1 + 0.35 + (chromResStacks - 1) * 0.25 : 1.0;
  const sparkLayerBonus = sparks && !sparks.empty ? baseForLayers * 0.25 * sparkChromBonus * 0.8 : 0;

  // Shape Modifiers expected single-target bonus dmg per cast (scaled by Infinite Encore!)
  let shapeBonus = 0;
  if ((mods.crackle_cluster || 0) > 0) {
    const cnt = Math.min(7, 3 + (mods.crackle_cluster - 1));
    shapeBonus += baseForLayers * cnt * 0.30 * 0.65;
  }
  if ((mods.crossette || 0) > 0) {
    const cnt = Math.min(10, 4 + (mods.crossette - 1) * 2);
    shapeBonus += baseForLayers * cnt * 0.32 * 0.45;
  }
  if ((mods.starburst || 0) > 0) {
    shapeBonus += baseForLayers * (0.55 + mods.starburst * 0.14);
  }
  if ((mods.weeping_willow || 0) > 0) {
    shapeBonus += baseForLayers * 0.18 * (2.5 / 0.35) * 0.45;
  }
  if ((mods.saturn_ring || 0) > 0) {
    shapeBonus += baseForLayers * 0.45 * (1 + (mods.saturn_ring - 1) * 0.25);
  }
  if ((mods.roman_fountain || 0) > 0) {
    const cnt = Math.min(11, 5 + (mods.roman_fountain - 1) * 2);
    shapeBonus += baseForLayers * cnt * 0.25 * 0.40;
  }
  if ((mods.singularity_shell || 0) > 0) {
    shapeBonus += baseForLayers * 0.60 * (1 + (mods.singularity_shell - 1) * 0.30);
  }
  const infStacks = passives.infinite_encore || 0;
  if (infStacks > 0) {
    const infChance = Math.min(0.95, 0.35 + (infStacks - 1) * 0.20);
    shapeBonus *= 1 + infChance * 0.65;
  }

  // Passive on-hit / echo procs
  const echoStacks = passives.echo_powder || 0;
  const echoMult = echoStacks > 0 ? 1 + Math.min(0.95, 0.25 + (echoStacks - 1) * 0.20) * 0.80 : 1.0;
  const heavyStacks = passives.heavy_shell_casing || 0;
  const heavyBonus = heavyStacks > 0 ? baseForLayers * 0.35 : 0;
  const staticStacks = passives.static_fuse || 0;
  const staticChance = staticStacks > 0 ? Math.min(0.95, 0.20 + (staticStacks - 1) * 0.15) : 0;
  const staticBonus = staticChance * baseForLayers * 0.45;
  const brpStacks = passives.bottle_rocket_pack || 0;
  const brpBonus = brpStacks > 0 ? 0.12 * (2.2 + (brpStacks - 1) * 0.75) * def.damage * dmgMult * boltsPerCast : 0;

  // Periodic passive DPS sources
  const serStacks = passives.serrated_cinders || 0;
  const charBleedDps = serStacks > 0 ? Math.min(5, Math.ceil(serStacks * 1.4)) * 5 : 0;
  const teslaStacks = passives.tesla_coil || 0;
  const teslaDps = teslaStacks > 0 ? (22 * (1 + (teslaStacks - 1) * 0.35) * dmgMult) / 3.5 : 0;

  // Corrode / Vulnerability rough indicator (if Green layer owned, +25%)
  const corrodeMult = (core && core.id === 'green') || (ring && ring.id === 'green') ? 1.25 : 1.0;

  const perCastTotal =
    (directBoltDmgPerCast * echoMult +
      coreLayerBonus +
      ringLayerBonus +
      sparkLayerBonus +
      shapeBonus +
      heavyBonus +
      staticBonus +
      brpBonus) *
    critMult *
    corrodeMult;

  const rawPotentialDps = perCastTotal * shotsPerSec + coreBurnDps + charBleedDps + teslaDps;
  const potentialDps = Number.isFinite(rawPotentialDps) ? Math.max(1, Math.round(rawPotentialDps)) : 0;

  // Stat sheet readouts
  const packed = passives.packed_shell || 0;
  const blastRadiusPct = Math.round(((1 + packed * 0.18) * (1 + glass * 0.25) * (1 + colossus * 0.45)) * 100);
  const fuseRangePct = Math.round(getProjectileLifetimeMult(player) * 100);
  const hasYellowSpeed = yellowCount > 0;
  const leadStacks = cursed.lead_boots || 0;
  let moveMult = 1.0;
  if (hasYellowSpeed) moveMult *= 1.1;
  if (quickStacks > 0) moveMult *= 1 + quickStacks * 0.1;
  if ((player.adrenalineTimer || 0) > 0 && adrenStacks > 0) moveMult *= 1 + 0.22 + (adrenStacks - 1) * 0.10;
  if (leadStacks > 0) moveMult *= Math.max(0.5, Math.pow(0.8, leadStacks));

  return {
    potentialDps,
    dmgPerBolt,
    fireRatePerSec: Number.isFinite(shotsPerSec) ? shotsPerSec : 0,
    effectiveCooldown,
    blastRadiusPct,
    fuseRangePct,
    critChancePct: Math.round(critChance * 100),
    moveSpeedPct: Math.round(moveMult * 100),
    dashCharges: Math.max(0, Math.min(player.maxDashCharges || 1, player.dashCharges ?? 1)),
    maxDashCharges: Math.max(1, player.maxDashCharges || 1),
    procLuckRolls: 1 + Math.max(0, passives.spark_clover || 0),
    boltsPerCast,
  };
}

export function resetPlayerForRoom(player, x, y) {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  player.kbVx = 0;
  player.kbVy = 0;
  player.afterimages.length = 0;
  player.orbitHitCooldowns.clear();
  player.dashTimer = 0;
  player.stealthTimer = 0;
  player.slowTimer = 0;
  player.dashOvercharged = false;
  player.grateBurnTimer = 0;
  player.roomDetonations = 0;
  player.adrenalineTimer = 0;
  player.frenzyTimer = 0;
  player.frenzyStacks = 0;
  player.blizzardTimer = 0;
  player.blizzardStacks = 0;
  player.blizzardTickTimer = 0;
  player.chronoTimer = 0;
  player.teslaTimer = 2.0;
  player.chaosLightningTimer = 5.0;
  player.maxDashCharges = 1 + ((player.passives && player.passives.twin_fuse_chamber) || 0);
  player.dashCharges = player.maxDashCharges;
  player.dashCooldown = 0;
  player.barrier = Math.min(player.barrier || 0, Math.floor(player.maxHp * 0.5));
  player.shieldCharges = (player.passives && player.passives.pyro_shield) || 0;
  player.hpTrail = player.hp;
  player.hpTrailHoldTimer = 0;
  player.hpBarShakeTimer = 0;
  player.hurtFlashTimer = 0;

  // Curse: Prism Overload scrambles all 3 chromatic layers' pigment assignments each new room
  if (player.cursed && player.cursed.prism_overload > 0) {
    const slots = ['core', 'ring', 'sparks'];
    for (let s = 0; s < slots.length; s++) {
      const arr = player.sigil[slots[s]];
      for (let i = 0; i < arr.length; i++) {
        arr[i] = PRIMARY_KEYS[Math.floor(Math.random() * PRIMARY_KEYS.length)];
      }
    }
  }
}

export function triggerActiveFirework(player, targetX, targetY, combat, enemies) {
  if (!player || !player.alive || !player.activeId) return false;
  if (player.activeCooldown > 0) return false;

  const def = ALL_ITEMS_BY_ID.get(player.activeId);
  if (!def) return false;

  const cd = def.cooldown || 12;
  player.activeCooldown = cd;
  player.activeMaxCooldown = cd;
  FireworkSynth.playActiveTrigger(player.activeId);

  if (player.activeId === 'grand_finale') {
    combat.triggerGrandFinale(player, 12);
    combat.spawnFloatingText(player.x, player.y - 26, 'GRAND FINALE!', '#FFE042', true);
    combat.addShake(4.5, 0.22);
    return true;
  }

  if (player.activeId === 'pinwheel_turret') {
    combat.spawnPinwheelTurret(player, player.x, player.y, 6.0);
    combat.spawnRing(player.x, player.y, 26, '#FFE042', 0.24);
    combat.spawnFloatingText(player.x, player.y - 26, 'PINWHEEL!', '#FFE042', false);
    return true;
  }

  if (player.activeId === 'black_powder_keg') {
    combat.spawnPowderKeg(player, targetX, targetY);
    combat.spawnFloatingText(player.x, player.y - 26, 'KEG TOSSED!', '#FF8C24', false);
    return true;
  }

  if (player.activeId === 'smoke_veil') {
    player.stealthTimer = 3.0;
    player.dashCharges = player.maxDashCharges || 1;
    player.dashCooldown = 0;
    combat.spawnBurst(player.x, player.y, '#A59EFF', '#FFFFFF', 22, 130, 0.55, 42);
    combat.spawnFloorFlash(player.x, player.y, 68, '#A59EFF', 0.45);
    combat.spawnFloatingText(player.x, player.y - 26, 'SMOKE VEIL!', '#CFCBFF', false);
    if (enemies) {
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (e.alive && e.state === 'windup') e.state = 'idle';
      }
    }
    return true;
  }

  if (player.activeId === 'starfall_barrage') {
    if (combat.triggerStarfallBarrage) {
      combat.triggerStarfallBarrage(player, enemies, 6);
    }
    combat.spawnFloatingText(player.x, player.y - 26, 'STARFALL!', '#FFD466', true);
    combat.addShake(4.8, 0.22);
    return true;
  }

  if (player.activeId === 'chrono_spark') {
    player.chronoTimer = 4.0;
    combat.spawnRing(player.x, player.y, 180, '#5EF2FF', 0.48);
    combat.spawnFloorFlash(player.x, player.y, 140, '#5EF2FF', 0.45);
    combat.spawnFloatingText(player.x, player.y - 26, 'CHRONO SPARK!', '#9EFFFF', true);
    combat.addShake(3.2, 0.16);
    return true;
  }

  if (player.activeId === 'pyro_decoy') {
    if (combat.spawnPyroDecoy) {
      combat.spawnPyroDecoy(player, player.x, player.y, 4.0);
    }
    combat.spawnBurst(player.x, player.y, '#FF70E0', '#FFFFFF', 18, 120, 0.36, 32);
    combat.spawnFloatingText(player.x, player.y - 26, 'DECOY DEPLOYED!', '#FFB8F0', false);
    return true;
  }

  return false;
}

function triggerGamepadHurtRumble(heavy = false) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const pads = navigator.getGamepads();
    if (!pads) return;
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected && gp.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
        gp.vibrationActuator.playEffect('dual-rumble', {
          duration: 110,
          strongMagnitude: heavy ? 0.9 : 0.65,
          weakMagnitude: heavy ? 0.7 : 0.45,
        }).catch(() => {});
        break;
      }
    }
  } catch {
    // ignore unsupported rumble
  }
}

export function damagePlayer(player, amount, sourceX, sourceY, combat, enemies = null, sourceLabel = 'Enemy Attack') {
  if (!player.alive) return false;
  if (player.dashTimer > 0 || player.invulnTimer > 0) return false;

  // Passive: Pyro Shield absorbs a hit and bursts in a knockback ring! (NO crimson vignette!)
  if (player.shieldCharges > 0) {
    player.shieldCharges -= 1;
    player.invulnTimer = 0.5;
    FireworkSynth.playShieldAbsorb();
    if (combat) {
      combat.spawnBurst(player.x, player.y, '#5ECBFF', '#FFFFFF', 22, 175, 0.38, 60);
      combat.spawnRing(player.x, player.y, 72, '#FFE866', 0.30);
      combat.spawnFloorFlash(player.x, player.y, 78, '#5ECBFF', 0.32);
      combat.spawnFloatingText(player.x, player.y - 26, 'SHIELD BLOCKED!', '#7CE2FF', true);
      combat.addShake(5.0, 0.16);
    }
    if (enemies) {
      for (let i = 0; i < enemies.list.length; i++) {
        const e = enemies.list[i];
        if (!e.alive || e.spawning) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= 86) {
          e.kbVx += (dx / d) * 280;
          e.kbVy += (dy / d) * 280;
        }
      }
    }
    return false;
  }

  // Passive: Blast Apron flat incoming damage reduction (-3, -2/extra stack, min 1)
  const apronStacks = (player.passives && player.passives.blast_apron) || 0;
  let dmg = amount;
  if (apronStacks > 0) {
    dmg = Math.max(1, amount - (3 + (apronStacks - 1) * 2));
  }

  // Passive: Cinder Brooch temporary Barrier absorbs damage BEFORE Health!
  let barrierAbsorbed = 0;
  if ((player.barrier || 0) > 0) {
    barrierAbsorbed = Math.min(player.barrier, dmg);
    player.barrier -= barrierAbsorbed;
    dmg -= barrierAbsorbed;
  }

  // 100% absorbed by Barrier -> lighter amber-gold clang & NO crimson vignette!
  if (dmg <= 0) {
    player.invulnTimer = 0.42;
    FireworkSynth.playBarrierAbsorb();
    if (combat) {
      combat.spawnRing(player.x, player.y, 44, '#FFD166', 0.26);
      combat.spawnFloorFlash(player.x, player.y, 58, '#FFD166', 0.24);
      combat.spawnFloatingText(player.x, player.y - 24, `-${Math.ceil(barrierAbsorbed)} BARRIER`, '#FFD166', true);
      combat.addShake(4.2, 0.14);
    }
    return false;
  }

  const prevHp = player.hp;
  player.hp = Math.max(0, player.hp - dmg);
  player.hpTrail = Math.max(player.hpTrail || prevHp, prevHp);
  player.hpTrailHoldTimer = 0.22;
  player.hpBarShakeTimer = 0.28;
  const isHeavy = dmg >= 18;
  player.hurtFlashTimer = isHeavy ? 0.40 : 0.34;
  player.hurtFlashPeak = player.hurtFlashTimer;
  player.hurtHeavy = isHeavy;
  player.invulnTimer = HIT_INVULN_DURATION;
  player.hitFlash = 0.14;
  if (sourceLabel) player.lastDamageSource = sourceLabel;
  FireworkSynth.playPlayerHurt();
  triggerGamepadHurtRumble(isHeavy);

  const dx = player.x - sourceX;
  const dy = player.y - sourceY;
  const dist = Math.hypot(dx, dy) || 1;
  player.kbVx = (dx / dist) * 235;
  player.kbVy = (dy / dist) * 235;

  if (combat) {
    // Patch 5I: Tactile 55ms hitstop + punchy camera shake + crimson ring + bold -HP callout!
    combat.triggerHitstop(0.055);
    combat.addShake(isHeavy ? 14 : 11.5, isHeavy ? 0.30 : 0.24);
    combat.spawnRing(player.x, player.y, isHeavy ? 52 : 44, '#FF1E38', 0.28);
    combat.spawnBurst(player.x, player.y, '#ff1e38', '#ffe042', 18, 128, 0.34, 24);
    if (barrierAbsorbed > 0) {
      combat.spawnFloatingText(player.x, player.y - 38, `-${Math.ceil(barrierAbsorbed)} BARRIER`, '#FFD166', false);
    }
    combat.spawnFloatingText(player.x, player.y - 24, `-${Math.ceil(dmg)}`, '#FF3B5C', true, true);
  }

  if (player.hp <= 0) {
    player.alive = false;
    if (combat) {
      combat.addShake(15, 0.40);
      combat.spawnBurst(player.x, player.y, '#ffe042', '#ff3b52', 38, 195, 0.62, 58);
    }
  }
  return true;
}

export function updatePlayer(player, input, arena, combat, enemies, dt) {
  if (!player.alive) return;

  const passives = player.passives || {};
  const cursed = player.cursed || {};

  const masterworkStacks = passives.masterwork_sigil || 0;
  const chaosClockStacks = cursed.chaos_clockwork || 0;
  const chaosCdMult = chaosClockStacks > 0 ? Math.pow(1 / 0.55, Math.min(2, chaosClockStacks)) : 1.0; // -45% CD!
  const activeCdSpeed = (1 + masterworkStacks * 0.30) * chaosCdMult;
  const leadStacks = cursed.lead_boots || 0;
  const dashCdSpeed = (1 + leadStacks * 0.30) * chaosCdMult;

  // Sync max dash charges with Twin Fuse Chamber stacks
  player.maxDashCharges = 1 + (passives.twin_fuse_chamber || 0);
  if (!Number.isFinite(player.dashCharges)) player.dashCharges = player.maxDashCharges;
  player.dashMaxCooldown = DASH_COOLDOWN / dashCdSpeed;

  if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 5.8);
  if (player.activeCooldown > 0) player.activeCooldown = Math.max(0, player.activeCooldown - dt * activeCdSpeed);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.stealthTimer > 0) player.stealthTimer = Math.max(0, player.stealthTimer - dt);
  if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
  if (player.hurtFlashTimer > 0) player.hurtFlashTimer = Math.max(0, player.hurtFlashTimer - dt);
  if (player.hpBarShakeTimer > 0) player.hpBarShakeTimer = Math.max(0, player.hpBarShakeTimer - dt);
  // Reactive trailing damage chunk (holds 0.22s, then drains smoothly down to player.hp)
  if ((player.hpTrail || 0) > player.hp) {
    if ((player.hpTrailHoldTimer || 0) > 0) {
      player.hpTrailHoldTimer = Math.max(0, player.hpTrailHoldTimer - dt);
    } else {
      const drain = Math.max(24, player.maxHp * 0.65) * dt;
      player.hpTrail = Math.max(player.hp, player.hpTrail - drain);
    }
  } else {
    player.hpTrail = player.hp;
  }
  if (player.adrenalineTimer > 0) player.adrenalineTimer = Math.max(0, player.adrenalineTimer - dt);
  if (player.solarRingCd > 0) player.solarRingCd = Math.max(0, player.solarRingCd - dt);
  if (player.frostRingCd > 0) player.frostRingCd = Math.max(0, player.frostRingCd - dt);
  if (player.chronoTimer > 0) player.chronoTimer = Math.max(0, player.chronoTimer - dt);
  if (player.frenzyTimer > 0) {
    player.frenzyTimer = Math.max(0, player.frenzyTimer - dt);
    if (player.frenzyTimer <= 0) player.frenzyStacks = 0;
  }

  // Cinder Brooch barrier decay (starts slowly 3s after last kill)
  if ((player.barrier || 0) > 0) {
    if ((player.barrierDecayDelay || 0) > 0) {
      player.barrierDecayDelay = Math.max(0, player.barrierDecayDelay - dt);
    } else {
      player.barrier = Math.max(0, player.barrier - Math.max(2, player.maxHp * 0.05) * dt);
    }
  }

  // Multi-charge Pyro Dash recharge
  if (player.dashCharges < player.maxDashCharges) {
    if (player.dashCooldown > 0) {
      player.dashCooldown = Math.max(0, player.dashCooldown - dt * dashCdSpeed);
    }
    if (player.dashCooldown <= 0) {
      player.dashCharges = Math.min(player.maxDashCharges, player.dashCharges + 1);
      if (player.dashCharges < player.maxDashCharges) {
        player.dashCooldown = DASH_COOLDOWN;
      }
    }
  } else {
    player.dashCooldown = 0;
  }

  player.aimAngle = Math.atan2(input.mouseY - (player.y - 4), input.mouseX - player.x);

  let ix = 0;
  let iy = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) ix -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) ix += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) iy -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) iy += 1;

  // Blend analog Left Stick / D-Pad gamepad vector when present
  if (Number.isFinite(input.moveX) && Number.isFinite(input.moveY)) {
    ix += input.moveX;
    iy += input.moveY;
  }

  const inputLen = Math.hypot(ix, iy);
  if (inputLen > 1) {
    ix /= inputLen;
    iy /= inputLen;
  }

  // Trigger Pyro Dash (Space or Shift) using multi-charge pool
  if (input.dashPressed && player.dashTimer <= 0 && player.dashCharges > 0) {
    player.dashCharges -= 1;
    player.dashTimer = DASH_DURATION;
    if (player.dashCooldown <= 0) player.dashCooldown = DASH_COOLDOWN;
    player.invulnTimer = Math.max(player.invulnTimer, DASH_DURATION);
    player.afterimageTimer = 0;
    player.dashPopperTimer = 0;
    player.dashOvercharged = false;

    // Passive: Adrenaline Wick grants speed & fire rate boost after dashing!
    if ((passives.adrenaline_wick || 0) > 0) {
      player.adrenalineTimer = 2.5;
    }

    if (inputLen > 0) {
      player.dashDirX = ix / Math.min(1, inputLen);
      player.dashDirY = iy / Math.min(1, inputLen);
    } else {
      player.dashDirX = Math.cos(player.aimAngle);
      player.dashDirY = Math.sin(player.aimAngle);
    }

    const core = resolveLayerColor('core', player.sigil.core, 0);
    const col = core.empty ? PRIMARY_BY_ID[player.magicDef.colorId].hex : core.hex;
    combat.spawnBurst(player.x, player.y + 2, '#ffc857', col, 14, 115, 0.28, 22);
    combat.spawnFloorFlash(player.x, player.y + 2, 34, '#ffc857', 0.26);
    combat.addShake(2.5, 0.09);
    FireworkSynth.playDash(player.x);

    // Curse: Lead Boots launches 3 arcing mini-mortars on Pyro Dash!
    if (leadStacks > 0 && combat.spawnMiniMortar) {
      for (let m = 0; m < 3; m++) {
        const a = Math.atan2(player.dashDirY, player.dashDirX) + Math.PI + (m - 1) * 0.65;
        const dist = 42 + Math.random() * 28;
        combat.spawnMiniMortar(
          player,
          player.x,
          player.y,
          player.x + Math.cos(a) * dist,
          player.y + Math.sin(a) * dist,
          24 + leadStacks * 10
        );
      }
    }
  }
  input.dashPressed = false;

  // Movement speed scaling: Yellow layer + Quick Match + Adrenaline Wick + Smoke Veil - Lead Boots
  const hasYellowSpeed =
    player.sigil.core.includes('Y') ||
    player.sigil.ring.includes('Y') ||
    player.sigil.sparks.includes('Y');
  const quickStacks = passives.quick_match || 0;
  const adrenStacks = passives.adrenaline_wick || 0;
  let moveSpd = MOVE_SPEED;
  if (hasYellowSpeed) moveSpd *= 1.1;
  if (quickStacks > 0) moveSpd *= 1 + quickStacks * 0.1;
  if (player.adrenalineTimer > 0 && adrenStacks > 0) {
    moveSpd *= 1 + 0.22 + (adrenStacks - 1) * 0.10;
  }
  if (player.stealthTimer > 0) moveSpd *= 1.4;
  if (player.slowTimer > 0) moveSpd *= 0.75;
  if (leadStacks > 0) moveSpd *= Math.max(0.5, Math.pow(0.8, leadStacks));

  const onIce = arena && arena.biomeId === 'frozen_rooftops' && isPointOnIce(arena, player.x, player.y);

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * DASH_SPEED;
    player.vy = player.dashDirY * DASH_SPEED;

    // Cinder Foundry: Pyro Dashing across an active thermal grate shaves 2.5s off Active CD!
    if (!player.dashOvercharged && arena && arena.biomeId === 'cinder_foundry' && isOnActiveThermalGrate(arena, player.x, player.y)) {
      player.dashOvercharged = true;
      if (player.activeCooldown > 0) {
        player.activeCooldown = Math.max(0, player.activeCooldown - 2.5);
      }
      if (combat) {
        combat.spawnFloatingText(player.x, player.y - 26, 'OVERCHARGE! -2.5s CD', '#FFE066', true);
        combat.spawnBurst(player.x, player.y, '#FF5E3A', '#FFE042', 20, 165, 0.36, 40);
        combat.spawnFloorFlash(player.x, player.y, 56, '#FF8C24', 0.32);
      }
      FireworkSynth.playOvercharge();
    }

    // Passive: Gunpowder Boots drops crackling explosive poppers along Pyro Dash trail
    const bootsStacks = passives.gunpowder_boots || 0;
    if (bootsStacks > 0) {
      player.dashPopperTimer -= dt;
      if (player.dashPopperTimer <= 0) {
        player.dashPopperTimer = 0.065;
        combat.spawnZone(
          'crackle',
          player.x,
          player.y,
          22 + bootsStacks * 5,
          '#FF8C24',
          '#FFE042',
          0.32,
          14 + bootsStacks * 8,
          1
        );
      }
    }

    player.afterimageTimer -= dt;
    if (player.afterimageTimer <= 0) {
      player.afterimageTimer = 0.055;
      player.afterimages.push({
        x: player.x,
        y: player.y,
        flipX: Math.cos(player.aimAngle) < 0,
        colorId: player.magicDef.colorId,
        life: 0.22,
        maxLife: 0.22,
      });
      for (let k = 0; k < 2; k++) {
        combat.spawnStreak(
          player.x + (Math.random() - 0.5) * 10,
          player.y + (Math.random() - 0.5) * 10,
          -player.dashDirX * (55 + Math.random() * 45) + (Math.random() - 0.5) * 40,
          -player.dashDirY * (55 + Math.random() * 45) + (Math.random() - 0.5) * 40,
          k === 0 ? '#ffc857' : player.magicDef.color,
          0.24,
          1.8,
          30,
          0.91
        );
      }
    }
  } else if (onIce) {
    const lerp = 1 - Math.pow(0.06, dt);
    player.vx += (ix * moveSpd - player.vx) * lerp;
    player.vy += (iy * moveSpd - player.vy) * lerp;
  } else {
    player.vx = ix * moveSpd;
    player.vy = iy * moveSpd;
  }

  player.x += (player.vx + player.kbVx) * dt;
  player.y += (player.vy + player.kbVy) * dt;
  const kbDecay = Math.pow(onIce ? 0.08 : 0.001, dt);
  player.kbVx *= kbDecay;
  player.kbVy *= kbDecay;
  if (Math.hypot(player.kbVx, player.kbVy) < 3) {
    player.kbVx = 0;
    player.kbVy = 0;
  }

  // Frozen Rooftops: forgiving automatic arcane safety bounce on open abyssal gaps (-8 HP)
  if (arena && arena.biomeId === 'frozen_rooftops') {
    const gap = getEdgeGapAt(arena, player.x, player.y, player.radius);
    if (gap) {
      if (gap.side === 'west') { player.x += 26; player.kbVx = 240; }
      else if (gap.side === 'east') { player.x -= 26; player.kbVx = -240; }
      else { player.y -= 26; player.kbVy = -240; }
      if (player.invulnTimer <= 0) {
        player.hp = Math.max(1, player.hp - 8);
        player.lastDamageSource = 'Frozen Abyss';
        player.invulnTimer = 0.8;
        player.hitFlash = 0.16;
        if (combat) {
          combat.spawnFloatingText(player.x, player.y - 24, 'SAVED! -8', '#90E0FF', true);
          combat.spawnBurst(player.x, player.y, '#90E0FF', '#FFFFFF', 14, 120, 0.3, 28);
          combat.addShake(4.2, 0.14);
        }
        FireworkSynth.playAbyssFall(player.x);
      }
    }
  }

  // Cinder Foundry: Active thermal grates burn a non-dashing wizard (10 dmg every 0.65s)!
  if (arena && arena.biomeId === 'cinder_foundry' && player.dashTimer <= 0) {
    const activeGrate = isOnActiveThermalGrate(arena, player.x, player.y);
    if (activeGrate) {
      player.grateBurnTimer = (player.grateBurnTimer || 0) - dt;
      if (player.grateBurnTimer <= 0) {
        const hit = damagePlayer(player, 10, activeGrate.cx, activeGrate.cy, combat, enemies, 'Cinder Foundry Grate');
        if (hit) {
          player.grateBurnTimer = 0.65;
          if (combat) {
            for (let k = 0; k < 5; k++) {
              const a = Math.random() * Math.PI * 2;
              combat.spawnStreak(player.x, player.y, Math.cos(a) * 42, -26 - Math.random() * 28, k % 2 === 0 ? '#ff6a24' : '#706875', 0.34, 2.2, -10, 0.92);
            }
          }
        } else {
          player.grateBurnTimer = 0.12;
        }
      }
    } else {
      player.grateBurnTimer = 0;
    }
  } else if (player.grateBurnTimer > 0 && player.dashTimer > 0) {
    player.grateBurnTimer = 0;
  }

  resolveCircleCollisions(player, arena);

  // Passive: Tesla Coil — every 3.5s passively arcs chain lightning to 3 + 2*(stk-1) nearby foes!
  const teslaStacks = passives.tesla_coil || 0;
  if (teslaStacks > 0 && enemies && combat) {
    player.teslaTimer = (player.teslaTimer ?? 3.5) - dt;
    if (player.teslaTimer <= 0) {
      player.teslaTimer = 3.5;
      const targets = 3 + (teslaStacks - 1) * 2;
      const hitSet = new Set();
      let srcX = player.x;
      let srcY = player.y - 4;
      let anyHit = false;
      for (let t = 0; t < targets; t++) {
        const foe = enemies.findNearest(srcX, srcY, 195, hitSet);
        if (!foe) break;
        hitSet.add(foe.id);
        anyHit = true;
        combat.spawnLightningArc(srcX, srcY, foe.x, foe.y, '#63F2FF');
        enemies.damageEnemy(foe, Math.round(22 * (1 + (teslaStacks - 1) * 0.35)), srcX, srcY, 40, combat, {
          colorHex: '#63F2FF',
          depth: 1,
          player,
          procCoeff: 0.4,
          fromStaticFuse: true,
        });
        srcX = foe.x;
        srcY = foe.y;
      }
      if (anyHit) {
        combat.spawnRing(player.x, player.y, 38, '#63F2FF', 0.24);
        FireworkSynth.playProcChain(player.x, 'tesla');
      }
    }
  }

  // Passive: Blizzard Halo — kills expand swirling frost-spark aura around wizard (up to 5 stacks)
  const blizStacks = passives.blizzard_halo || 0;
  if (blizStacks > 0 && (player.blizzardTimer || 0) > 0 && enemies && combat) {
    player.blizzardTimer = Math.max(0, player.blizzardTimer - dt);
    const auraRad = 52 + (player.blizzardStacks || 1) * 14 + (blizStacks - 1) * 10;
    player.blizzardTickTimer = (player.blizzardTickTimer || 0) - dt;
    if (player.blizzardTickTimer <= 0) {
      player.blizzardTickTimer = 0.35;
      const auraDmg = Math.round((8 + (player.blizzardStacks || 1) * 4) * (1 + (blizStacks - 1) * 0.3));
      for (let j = 0; j < enemies.list.length; j++) {
        const e = enemies.list[j];
        if (!e.alive || e.spawning) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= auraRad + e.radius) {
          enemies.applyStatus(e, 'chill', 2.2, 1, combat);
          enemies.damageEnemy(e, auraDmg, player.x, player.y, 18, combat, {
            colorHex: '#88E5FF',
            depth: 2,
            player,
            procCoeff: 0.25,
            silentNumber: true,
          });
        }
      }
    }
    if (player.blizzardTimer <= 0) player.blizzardStacks = 0;
  }

  // Curse: Chaos Clockwork — unstable telegraphed lightning bolt strikes near wizard every 5.0s!
  if (chaosClockStacks > 0 && combat && combat.spawnChaosLightning) {
    player.chaosLightningTimer = (player.chaosLightningTimer ?? 5.0) - dt;
    if (player.chaosLightningTimer <= 0) {
      player.chaosLightningTimer = 5.0;
      const a = Math.random() * Math.PI * 2;
      const d = 16 + Math.random() * 52;
      combat.spawnChaosLightning(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, player, 0.8);
    }
  }

  // Orbital Spiral modifier: orbiting glowing firework orbs around wizard
  const orbCount = player.modifiers.orbital_spiral || 0;
  if (orbCount > 0) {
    player.orbitAngle += dt * (2.9 + orbCount * 0.28);
    for (const [eid, cd] of player.orbitHitCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) player.orbitHitCooldowns.delete(eid);
      else player.orbitHitCooldowns.set(eid, next);
    }

    if (enemies) {
      const orbRadius = 30;
      const coreColor = resolveLayerColor('core', player.sigil.core, 0).hex;
      for (let i = 0; i < orbCount; i++) {
        const a = player.orbitAngle + (Math.PI * 2 * i) / orbCount;
        const ox = player.x + Math.cos(a) * orbRadius;
        const oy = player.y - 3 + Math.sin(a) * orbRadius;

        for (let j = 0; j < enemies.list.length; j++) {
          const e = enemies.list[j];
          if (!e.alive || e.spawning) continue;
          if (player.orbitHitCooldowns.has(e.id)) continue;
          if (Math.hypot(e.x - ox, e.y - oy) <= e.radius + 7) {
            player.orbitHitCooldowns.set(e.id, 0.34);
            enemies.damageEnemy(e, 14, ox, oy, 85, combat, {
              colorHex: coreColor,
              depth: 1,
              player,
            });
            combat.spawnBurst(ox, oy, coreColor, '#ffffff', 6, 85, 0.2, 12);
          }
        }
      }
    }
  }

  for (let i = player.afterimages.length - 1; i >= 0; i--) {
    player.afterimages[i].life -= dt;
    if (player.afterimages[i].life <= 0) player.afterimages.splice(i, 1);
  }
}

export function drawPlayerAfterimages(ctx, player) {
  for (let i = 0; i < player.afterimages.length; i++) {
    const a = player.afterimages[i];
    const ratio = Math.max(0, a.life / a.maxLife);
    drawWizardAfterimage(ctx, a.x, a.y, a.flipX, a.colorId, ratio * 0.55);
  }
}
