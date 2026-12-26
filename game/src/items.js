// Complete Reward Director & Item Catalog for Fuse & Sigil (Patch 4D-3: 39 -> 73 Upgrades).
// Zero DOM dependencies so it runs identically in browser and Node.js automated tests.

import {
  SLOT_CAPS,
  PRIMARY_KEYS,
  PRIMARY_DEFS,
  DIRECTION_MODIFIERS,
  SHAPE_MODIFIERS,
  previewAddPigment,
} from './colors.js';

export const CATEGORIES = [
  'PIGMENT',
  'DIRECTION',
  'SHAPE',
  'PASSIVE',
  'ACTIVE',
  'UTILITY',
  'CURSED',
];

export const RARITY_COLORS = {
  common: { id: 'common', label: 'COMMON', border: '#c4cede', glow: '#9cb0d1', bg: 'rgba(30, 36, 58, 0.94)', text: '#dfe6f5' },
  uncommon: { id: 'uncommon', label: 'UNCOMMON', border: '#4dff9b', glow: '#29e07c', bg: 'rgba(18, 42, 34, 0.94)', text: '#8cffbd' },
  rare: { id: 'rare', label: 'RARE', border: '#ffd04d', glow: '#ffb020', bg: 'rgba(46, 36, 18, 0.94)', text: '#ffe58f' },
  legendary: { id: 'legendary', label: 'LEGENDARY', border: '#45f5ff', glow: '#ff66e5', bg: 'rgba(20, 34, 54, 0.96)', text: '#9effff' },
  cursed: { id: 'cursed', label: 'VOLATILE', border: '#e03bff', glow: '#ff2b55', bg: 'rgba(42, 14, 38, 0.96)', text: '#ff7096' },
};

// Central 57-Spark Clover luck helper used by ALL chance-based procs
export function rollProcChance(baseChance, cloverStacks = 0, rng = null) {
  const p = Math.max(0, Math.min(1, Number.isFinite(baseChance) ? baseChance : 0));
  if (p <= 0) return false;
  if (p >= 1) return true;
  const rolls = 1 + Math.max(0, Math.floor(cloverStacks || 0));
  for (let i = 0; i < rolls; i++) {
    const r = rng ? rng.next() : Math.random();
    if (r < p) return true;
  }
  return false;
}

// =========================================================================
// 1. ALL ITEM DEFINITIONS (73 Non-Pigment Upgrades!)
//    - 37 Passives (12 Common / 10 Uncommon / 8 Rare / 7 Legendary)
//    -  8 Directions (3 Common / 3 Uncommon / 2 Rare)
//    -  8 Shapes (3 Common / 3 Uncommon / 2 Rare)
//    -  7 Actives
//    -  4 Utilities
//    -  9 Cursed (Volatile)
// =========================================================================

// 37 Stackable Risk of Rain 2-style Passives
export const PASSIVE_ITEMS = [
  // ---- Common (12) ----
  {
    id: 'encore_spark',
    name: 'Encore Spark',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FFE042',
    badge: 'ENC',
    shortDesc: 'Kills launch 1 homing mini-firework (+1/stack).',
    desc: 'Defeated enemies launch 1 homing mini-firework (+1 per stack, respects MAX_CHAIN_DEPTH).',
  },
  {
    id: 'gunpowder_boots',
    name: 'Gunpowder Boots',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FF8C24',
    badge: 'GPB',
    shortDesc: 'Pyro Dash drops explosive poppers (+dmg/rad).',
    desc: 'Pyro Dash drops a trail of crackling explosive poppers (+damage and radius per stack).',
  },
  {
    id: 'quick_match',
    name: 'Quick Match',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FF5E3A',
    badge: 'QKM',
    shortDesc: '+15% fire rate & +10% move speed per stack.',
    desc: 'Grants +15% fire rate and +10% movement speed per stack.',
  },
  {
    id: 'packed_shell',
    name: 'Packed Shell',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FF3B4E',
    badge: 'PKS',
    shortDesc: '+18% explosion radius across all 3 layers.',
    desc: 'Grants +18% explosion radius across CORE, RING, and SPARKS per stack.',
  },
  {
    id: 'siphon_wick',
    name: 'Siphon Wick',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#4DFF6E',
    badge: 'SPW',
    shortDesc: '18% (+12%/stack) chance kills drop +3 HP ember.',
    desc: 'Kills have 18% chance (+12% per stack) to drop a healing ember restoring +3 HP.',
  },
  {
    id: 'extended_fuse',
    name: 'Extended Fuse',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#F4C97E',
    badge: 'EXF',
    shortDesc: '+30% fuse range & +15% airburst radius/stack.',
    desc: 'Grants +30% projectile fuse duration/range and +15% mid-air airburst blast radius per stack.',
  },
  {
    id: 'first_strike_fuse',
    name: 'First-Strike Fuse',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FF7043',
    badge: 'FSF',
    shortDesc: '+35% (+25%/stack) dmg vs foes above 85% HP.',
    desc: 'Deals +35% additive damage (+25% per extra stack) to enemies above 85% HP.',
  },
  {
    id: 'lens_of_brilliance',
    name: 'Lens of Brilliance',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FF5A79',
    badge: 'LEN',
    shortDesc: '+10% Critical Strike chance (1.75x) per stack.',
    desc: 'Grants +10% Critical Strike chance per stack (1.75x damage, capped at 100%).',
  },
  {
    id: 'serrated_cinders',
    name: 'Serrated Cinders',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#E64A4A',
    badge: 'SRT',
    shortDesc: '22% (+14%/stack) on hit: stacking Char bleed.',
    desc: '22% chance on hit (+14%/stack, proc coeff scaled) to apply stacking Char DoT (5 dmg/s for 3s, up to 5x).',
  },
  {
    id: 'cinder_brooch',
    name: 'Cinder Brooch',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#FFD166',
    badge: 'BRH',
    shortDesc: 'Kills grant +8 Barrier HP (+6/stack, 50% cap).',
    desc: 'Defeating an enemy grants +8 temporary Barrier HP (+6/stack, cap 50% Max HP, decays slowly after 3s).',
  },
  {
    id: 'adrenaline_wick',
    name: 'Adrenaline Wick',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#6CFF9F',
    badge: 'ADR',
    shortDesc: 'After Dash: +22% speed & +15% fire rate (2.5s).',
    desc: 'After Pyro Dash, gain +22% move speed and +15% fire rate for 2.5s (+10% both per extra stack).',
  },
  {
    id: 'blast_apron',
    name: 'Blast Apron',
    category: 'PASSIVE',
    rarity: 'common',
    color: '#9BA8C7',
    badge: 'APR',
    shortDesc: 'Flat -3 incoming damage (-2/stack, min 1).',
    desc: 'Reinforced leather apron reduces all incoming hit damage by flat -3 (-2 per extra stack, minimum 1).',
  },

  // ---- Uncommon (10) ----
  {
    id: 'static_fuse',
    name: 'Static Fuse',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FFE854',
    badge: 'STF',
    shortDesc: '20% (+15%/stack) on hit: chain lightning.',
    desc: '20% chance on hit (+15% per stack) to arc chain lightning (1 + stack jumps).',
  },
  {
    id: 'echo_powder',
    name: 'Echo Powder',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#B84DFF',
    badge: 'ECH',
    shortDesc: '25% (+20%/stack) CORE re-detonates after 0.3s.',
    desc: '25% chance (+20% per stack) for CORE blasts to echo a second blast 0.3s later.',
  },
  {
    id: 'chromatic_resonance',
    name: 'Chromatic Resonance',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#39C5FF',
    badge: 'CHR',
    shortDesc: '+35% (+25%/stack) SPARKS dmg vs RING foes.',
    desc: 'SPARKS hitting an enemy affected by a RING status deal +35% bonus damage (+25%/stack).',
  },
  {
    id: 'blast_catalyst',
    name: 'Blast Catalyst',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FF9E3D',
    badge: 'BCL',
    shortDesc: '+25% (+20%/stack) dmg vs 2+ status foes.',
    desc: 'Enemies afflicted with 2+ elemental statuses take +25% additive damage (+20%/stack).',
  },
  {
    id: 'blackpowder_gasoline',
    name: 'Blackpowder Gasoline',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FF6B2B',
    badge: 'GAS',
    shortDesc: 'Kills ignite nearby foes with heavy Burn DoT.',
    desc: 'Defeated enemies ignite ALL foes within 85 + 20*stack logical px with heavy Burn DoT + fiery flare.',
  },
  {
    id: 'bottle_rocket_pack',
    name: 'Bottle Rocket Pack',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FF8552',
    badge: 'BRP',
    shortDesc: '12% on hit: homing skyrocket (220% bolt dmg).',
    desc: '12% chance on hit (proc coeff scaled) to launch a homing skyrocket dealing 220% base bolt dmg (+75%/stack).',
  },
  {
    id: 'executioners_fuse',
    name: "Executioner's Fuse",
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FF2E55',
    badge: 'EXE',
    shortDesc: 'Executes Elites/Mini-Bosses under 15% HP.',
    desc: 'Instantly executes Elites & Mini-Bosses below 15% HP (+5%/stack, cap 35%; does not insta-kill full Bosses).',
  },
  {
    id: 'solar_ring',
    name: 'Solar Ring',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FFA62B',
    badge: 'SLR',
    shortDesc: 'Heavy hits (40+) erupt molten fire vortex (6s CD).',
    desc: 'Heavy hits (>= 40 dmg) erupt a swirling molten fire vortex dealing rapid Burn DoT (6s CD, +45% dmg/stack).',
  },
  {
    id: 'frost_ring',
    name: 'Frost Ring',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#5CE1FF',
    badge: 'FRR',
    shortDesc: 'Heavy hits (40+) burst glacial slow + shatter.',
    desc: 'Heavy hits (>= 40 dmg) trigger a glacial ring slowing 65% for 2.5s + shatter dmg (6s CD, +45% dmg/stack).',
  },
  {
    id: 'frenzy_flint',
    name: 'Frenzy Flint',
    category: 'PASSIVE',
    rarity: 'uncommon',
    color: '#FF5470',
    badge: 'FRZ',
    shortDesc: 'Crits grant +10% fire rate (4s, stacks 3+2/stk).',
    desc: 'Critical strikes grant +10% fire rate for 4s, stacking up to 3 + 2*stack times.',
  },

  // ---- Rare (8) ----
  {
    id: 'overclocked_fuse',
    name: 'Overclocked Fuse',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#FFB703',
    badge: 'OVF',
    shortDesc: 'Every 5th shot (-1/stack, min 2): super blast!',
    desc: 'Every 5th shot (-1 interval per extra stack, min 2) fires at 1.45x scale & +65% additive dmg.',
  },
  {
    id: 'pyro_shield',
    name: 'Pyro Shield',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#5ECBFF',
    badge: 'PSH',
    shortDesc: '+1 hit-absorbing knockback shield per room.',
    desc: 'Start every room with 1 shield charge per stack that blocks a hit and bursts outward.',
  },
  {
    id: 'spark_magnet',
    name: 'Spark Magnet',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#FFD452',
    badge: 'MGN',
    shortDesc: 'Room-wide Spark pull; +1% dmg per 15 Sparks.',
    desc: 'Pulls Sparks across the whole room & grants +1% additive dmg per 15 Sparks collected (+1%/stack).',
  },
  {
    id: 'tesla_coil',
    name: 'Tesla Coil',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#63F2FF',
    badge: 'TSL',
    shortDesc: 'Every 3.5s, arcs lightning to 3 nearby foes.',
    desc: 'Passively arcs bright chain lightning from the wizard to 3 nearby foes every 3.5s (+2 targets/stack).',
  },
  {
    id: 'blizzard_halo',
    name: 'Blizzard Halo',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#88E5FF',
    badge: 'BLZ',
    shortDesc: 'Kills widen a chilling frost aura (4.5s, 5x).',
    desc: 'Kills expand a swirling frost-spark aura around the wizard (4.5s duration, up to 5 stacks, damages & chills).',
  },
  {
    id: 'chain_detonator',
    name: 'Chain Detonator',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#FF4F38',
    badge: 'CHD',
    shortDesc: 'Kills explode in a fiery lava shockwave ring.',
    desc: 'Defeated enemies explode in a lava shockwave ring (+20% radius & +40% dmg/stack, respects MAX_CHAIN_DEPTH).',
  },
  {
    id: 'heavy_shell_casing',
    name: 'Heavy Shell Casing',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#D6A456',
    badge: 'HSC',
    shortDesc: 'Primary hits trigger +35% core AoE concussion.',
    desc: 'Every primary projectile impact creates a secondary AoE concussion blast (+35% core dmg, 40+10*stack px).',
  },
  {
    id: 'twin_fuse_chamber',
    name: 'Twin Fuse Chamber',
    category: 'PASSIVE',
    rarity: 'rare',
    color: '#FFE066',
    badge: 'TFC',
    shortDesc: '+1 extra Pyro Dash charge per stack.',
    desc: 'Grants +1 extra Pyro Dash charge per stack so you can chain consecutive dashes smoothly.',
  },

  // ---- Legendary (7 — Locked until Room 10+!) ----
  {
    id: 'grand_convergence',
    name: 'Grand Convergence',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#00F5D4',
    badge: 'GRC',
    shortDesc: 'Every 5 blasts (-1/stack): orbital 3-layer mortar.',
    desc: 'Every 5 detonations (-1/extra stack, min 2) drops a huge 3-layer mortar on the toughest foe.',
  },
  {
    id: 'infinite_encore',
    name: 'Infinite Encore',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#FF2ECC',
    badge: 'INF',
    shortDesc: 'Shapes have 35% (+20%/stack) echo burst chance.',
    desc: 'All active Shapes gain 35% chance (+20% per stack) to echo a second burst (depth-safe).',
  },
  {
    id: 'masterwork_sigil',
    name: 'Masterwork Sigil',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#FFF0A8',
    badge: 'MWS',
    shortDesc: '+1 to all owned Dir/Shape & +30% Active CDR.',
    desc: 'Immediately grants +1 stack to every owned Direction & Shape + +30% Active cooldown speed.',
  },
  {
    id: 'spark_clover',
    name: '57-Spark Clover',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#4DFF88',
    badge: 'CLV',
    shortDesc: 'Re-rolls failed procs (+1/stk) & boosts rarity.',
    desc: 'Re-rolls failed random proc checks (+1 extra roll/stack) AND adds +4% Rare / +2% Legendary reward odds.',
  },
  {
    id: 'ceremonial_rockets',
    name: 'Ceremonial Rockets',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#FF3D7F',
    badge: 'CRM',
    shortDesc: 'Kills launch 3 seeking spirit-rockets (+1/stk).',
    desc: 'Defeated enemies launch 3 seeking spirit-rockets (+1/stack, 0.5 proc coeff, respects MAX_CHAIN_DEPTH).',
  },
  {
    id: 'soulbound_fuse',
    name: 'Soulbound Fuse',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#7CE2FF',
    badge: 'SBF',
    shortDesc: 'Kills shave 1.5s (+0.8s/stk) off Active CD.',
    desc: 'Every enemy kill reduces your Active Firework cooldown by 1.5s (+0.8s per extra stack).',
  },
  {
    id: 'shattering_prism',
    name: 'Shattering Prism',
    category: 'PASSIVE',
    rarity: 'legendary',
    color: '#E070FF',
    badge: 'SHP',
    shortDesc: '5 hits on a target shatter it (+50% vuln, 6s).',
    desc: 'Hitting the same target 5 times shatters its defenses (SHATTERED! +50% vulnerability for 6s, +20%/stack).',
  },
];

// 7 Active Fireworks (1 equippable slot: RMB / Q)
export const ACTIVE_ITEMS = [
  {
    id: 'grand_finale',
    name: 'Grand Finale',
    category: 'ACTIVE',
    rarity: 'rare',
    cooldown: 14,
    color: '#FF4060',
    badge: 'FIN',
    shortDesc: '14s CD · Rains 12 mortars with ALL layers.',
    desc: 'Rains 12 rapid mortars across the arena using ALL current CORE, RING, SPARKS & Shape modifiers.',
  },
  {
    id: 'pinwheel_turret',
    name: 'Pinwheel Turret',
    category: 'ACTIVE',
    rarity: 'uncommon',
    cooldown: 12,
    color: '#FFE042',
    badge: 'PNW',
    shortDesc: '12s CD · Spins 6s spraying 360° color bolts.',
    desc: 'Plants a spinning pyrotechnic wheel for 6s spraying sparkling 360° bolts in your current colors.',
  },
  {
    id: 'black_powder_keg',
    name: 'Black Powder Keg',
    category: 'ACTIVE',
    rarity: 'uncommon',
    cooldown: 10,
    color: '#FF8C24',
    badge: 'KEG',
    shortDesc: '10s CD · Shoot it for a massive 2.5x blast!',
    desc: 'Tosses a volatile keg toward cursor; any firework hitting it triggers a 2.5x amplified blast.',
  },
  {
    id: 'smoke_veil',
    name: 'Smoke Veil',
    category: 'ACTIVE',
    rarity: 'rare',
    cooldown: 11,
    color: '#A59EFF',
    badge: 'SMK',
    shortDesc: '11s CD · 3s stealth, +40% speed, dash reset.',
    desc: 'Releases dense arcane smoke granting invisibility, +40% speed for 3s & instant dash reset.',
  },
  {
    id: 'starfall_barrage',
    name: 'Starfall Barrage',
    category: 'ACTIVE',
    rarity: 'rare',
    cooldown: 13,
    color: '#FFD466',
    badge: 'STRF',
    shortDesc: '13s CD · Drops 6 vertical firework light-pillars.',
    desc: 'Locks onto up to 6 living foes (focuses Bosses) and drops dazzling vertical CORE & RING firework pillars.',
  },
  {
    id: 'chrono_spark',
    name: 'Chrono Spark',
    category: 'ACTIVE',
    rarity: 'rare',
    cooldown: 14,
    color: '#5EF2FF',
    badge: 'CHR',
    shortDesc: '14s CD · 4s slow-mo (25% foes, +50% fire rate).',
    desc: 'Distorts time for 4.0s — slows all enemies & enemy projectiles to 25% speed while boosting fire rate +50%.',
  },
  {
    id: 'pyro_decoy',
    name: 'Pyro Decoy',
    category: 'ACTIVE',
    rarity: 'uncommon',
    cooldown: 11,
    color: '#FF70E0',
    badge: 'DCY',
    shortDesc: '11s CD · Hologram taunts foes 4s, then booms!',
    desc: 'Deploys a glowing wizard decoy that taunts nearby foes for 4.0s before detonating in a huge 3-layer blast.',
  },
];

// 4 Utility Cards
export const UTILITY_ITEMS = [
  {
    id: 'gamblers_flint',
    name: "Gambler's Flint",
    category: 'UTILITY',
    rarity: 'rare',
    color: '#FFD04D',
    badge: 'RRL',
    shortDesc: '+2 Rerolls immediately.',
    desc: 'Grants +2 Rerolls to redraw reward choices whenever you want a stronger combo.',
  },
  {
    id: 'censors_seal',
    name: "Censor's Seal",
    category: 'UTILITY',
    rarity: 'rare',
    color: '#FF6B8A',
    badge: 'BAN',
    shortDesc: '+2 Bans immediately.',
    desc: 'Grants +2 Bans to permanently remove unwanted items or pigment pairs from this run.',
  },
  {
    id: 'vital_ember',
    name: 'Vital Ember',
    category: 'UTILITY',
    rarity: 'uncommon',
    color: '#4DFF88',
    badge: 'VTL',
    shortDesc: '+25 Max HP & heal 25 HP.',
    desc: 'Permanently increases Max HP by +25 and immediately restores 25 HP.',
  },
  {
    id: 'master_pyrotech_kit',
    name: "Master Pyrotech's Kit",
    category: 'UTILITY',
    rarity: 'legendary',
    color: '#5EF2FF',
    badge: 'KIT',
    shortDesc: '+2 Rerolls, +2 Bans & +1 Reroll/Boss.',
    desc: 'Grants +2 Rerolls, +2 Bans, and recovers +1 free Reroll after every Boss room (5, 10, 15...).',
  },
];

// 9 Cursed (Volatile Tier) Items
export const CURSED_ITEMS = [
  {
    id: 'glass_mortar',
    name: 'Glass Mortar',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#E03BFF',
    badge: 'GLM',
    powerText: '+80% additive dmg & +25% blast radius.',
    curseText: 'Halves Max HP (stackable, min 10 HP).',
    desc: 'Grants +80% additive damage and +25% radius, but cuts Max HP in half.',
  },
  {
    id: 'overpacked_powder',
    name: 'Overpacked Powder',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#FF2E78',
    badge: 'OVP',
    powerText: '+60% proc chance & +1 effective chain depth.',
    curseText: 'Enemies explode on death (can hurt you!).',
    desc: 'Boosts proc chances & chain depth, but dying foes blast nearby space.',
  },
  {
    id: 'short_fuse',
    name: 'Short Fuse',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#FF5A36',
    badge: 'SHF',
    powerText: '+50% fire rate & +30% projectile speed.',
    curseText: 'Cuts projectile range & flight time by 45%.',
    desc: 'Blistering fire rate and speed, but projectiles detonate at much shorter range.',
  },
  {
    id: 'prism_overload',
    name: 'Prism Overload',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#C74DFF',
    badge: 'PRO',
    powerText: 'Every shot triggers +1 extra random color effect.',
    curseText: 'Scrambles all 3 layers every new room.',
    desc: 'Wild random bonus color effect per shot, but re-rolls your pigment layout each room.',
  },
  {
    id: 'greeds_spark',
    name: "Greed's Spark",
    category: 'CURSED',
    rarity: 'cursed',
    color: '#FFB703',
    badge: 'GRD',
    powerText: '+100% Sparks drops & +1 reward choice card.',
    curseText: 'Enemies gain +25% HP & +15% speed/stack.',
    desc: 'Doubles Spark drops and reveals a 4th reward card, but empowers enemies.',
  },
  {
    id: 'lead_boots',
    name: 'Lead Boots',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#9A6BFF',
    badge: 'LDB',
    powerText: 'Pyro Dash drops 3 mini-mortars & +30% Dash CDR.',
    curseText: '-20% base movement speed per stack.',
    desc: 'Turns Pyro Dash into a mortar strike with faster recharge, but slows walking.',
  },
  {
    id: 'berserkers_match',
    name: "Berserker's Match",
    category: 'CURSED',
    rarity: 'cursed',
    color: '#FF385C',
    badge: 'BSK',
    powerText: 'Up to +90% additive dmg & +50% fire rate as HP drops.',
    curseText: 'All healing received is halved (50%).',
    desc: 'Low HP ignites tremendous damage & fire rate, but cuts all healing in half.',
  },
  {
    id: 'chaos_clockwork',
    name: 'Chaos Clockwork',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#5CE1FF',
    badge: 'CCK',
    powerText: '-45% Active Firework & Pyro Dash cooldowns.',
    curseText: 'Unstable lightning strikes near you every 5.0s.',
    desc: 'Dramatically slashes cooldowns, but calls unstable bolts that hit BOTH foes and you.',
  },
  {
    id: 'colossus_powder',
    name: 'Colossus Powder',
    category: 'CURSED',
    rarity: 'cursed',
    color: '#FF8C42',
    badge: 'COL',
    powerText: '+65% proj size, +45% radius & +45% additive dmg.',
    curseText: '-28% fire rate & +20% Elite spawn chance.',
    desc: 'Fires massive devastating shells, at the cost of slower shots and more Elites.',
  },
];

// Direction & Shape modifier rarities — Balanced 3 Common / 3 Uncommon / 2 Rare each!
export const DIRECTION_RARITY_BY_ID = {
  ricochet: 'common',
  piercing_fuse: 'common',
  boomerang_arc: 'common',
  fan_spread: 'uncommon',
  seeker_tail: 'uncommon',
  rear_exhaust: 'uncommon',
  orbital_spiral: 'rare',
  split_volley: 'rare',
};

export const SHAPE_RARITY_BY_ID = {
  chrysanthemum: 'common',
  saturn_ring: 'common',
  roman_fountain: 'common',
  weeping_willow: 'uncommon',
  crackle_cluster: 'uncommon',
  singularity_shell: 'uncommon',
  crossette: 'rare',
  starburst: 'rare',
};

// Fast lookup maps
export const ALL_ITEMS_BY_ID = new Map();
for (const m of DIRECTION_MODIFIERS) {
  ALL_ITEMS_BY_ID.set(m.id, {
    ...m,
    category: 'DIRECTION',
    rarity: DIRECTION_RARITY_BY_ID[m.id] || 'common',
    shortDesc: m.desc,
  });
}
for (const m of SHAPE_MODIFIERS) {
  ALL_ITEMS_BY_ID.set(m.id, {
    ...m,
    category: 'SHAPE',
    rarity: SHAPE_RARITY_BY_ID[m.id] || 'uncommon',
    shortDesc: m.desc,
  });
}
for (const it of PASSIVE_ITEMS) ALL_ITEMS_BY_ID.set(it.id, it);
for (const it of ACTIVE_ITEMS) ALL_ITEMS_BY_ID.set(it.id, it);
for (const it of UTILITY_ITEMS) ALL_ITEMS_BY_ID.set(it.id, it);
for (const it of CURSED_ITEMS) ALL_ITEMS_BY_ID.set(it.id, it);

// =========================================================================
// 2. RUN STATE FACTORY
// =========================================================================
export function createRunProgression() {
  return {
    rerolls: 1,
    bans: 1,
    bannedKeys: new Set(),
    recentOfferIds: [], // Rolling queue of last 3 reward screens' offered item IDs
    passives: {},
    cursed: {},
    activeId: null,
    activeCooldown: 0,
    activeMaxCooldown: 0,
    sparks: 0,
    sparksCollectedTotal: 0,
    masterPyrotechCount: 0,
    roomsSinceLastMiniBoss: 3,
    currentRoom: 1,
    itemHistory: [],
    sigil: {
      core: [],
      ring: [],
      sparks: [],
    },
    modifiers: {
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
    },
  };
}

export function syncRunProgressionFromPlayer(runState, player) {
  if (!runState || !player) return;
  runState.sigil = {
    core: [...player.sigil.core],
    ring: [...player.sigil.ring],
    sparks: [...player.sigil.sparks],
  };
  runState.modifiers = { ...player.modifiers };
  runState.passives = { ...player.passives };
  runState.cursed = { ...player.cursed };
  runState.activeId = player.activeId || null;
  runState.sparks = player.sparks || 0;
  runState.sparksCollectedTotal = player.sparksCollectedTotal || 0;
}

export function getRewardChoiceCount(runState) {
  const greedStacks = (runState.cursed && runState.cursed.greeds_spark) || 0;
  return greedStacks > 0 ? 4 : 3;
}

function getRecentOfferSet(runState) {
  const set = new Set();
  const queue = (runState && Array.isArray(runState.recentOfferIds)) ? runState.recentOfferIds : [];
  for (let i = 0; i < queue.length; i++) {
    const screen = queue[i];
    if (Array.isArray(screen)) {
      for (let j = 0; j < screen.length; j++) set.add(screen[j]);
    } else if (typeof screen === 'string') {
      set.add(screen);
    }
  }
  return set;
}

function recordRecentOffers(runState, choices) {
  if (!runState || !Array.isArray(choices)) return;
  if (!Array.isArray(runState.recentOfferIds)) runState.recentOfferIds = [];
  const ids = choices.map((c) => c.id).filter(Boolean);
  runState.recentOfferIds.push(ids);
  while (runState.recentOfferIds.length > 3) {
    runState.recentOfferIds.shift();
  }
}

// =========================================================================
// 3. ELIGIBILITY HELPERS & FRESHNESS-WEIGHTED SELECTION
// =========================================================================
function isBanned(runState, banKey) {
  return runState.bannedKeys && runState.bannedKeys.has(banKey);
}

function getPigmentCandidates(runState) {
  const sigil = runState.sigil || { core: [], ring: [], sparks: [] };
  const candidates = [];
  const slots = ['core', 'ring', 'sparks'];
  for (let s = 0; s < slots.length; s++) {
    const slot = slots[s];
    const charges = sigil[slot] || [];
    if (charges.length >= SLOT_CAPS[slot]) continue;
    for (let c = 0; c < PRIMARY_KEYS.length; c++) {
      const colorKey = PRIMARY_KEYS[c];
      const banKey = `PIGMENT:${colorKey}:${slot}`;
      if (isBanned(runState, banKey)) continue;
      candidates.push({ colorKey, slot, banKey, id: `pigment_${colorKey.toLowerCase()}_${slot}` });
    }
  }
  return candidates;
}

function getDirectionCandidates(runState) {
  return DIRECTION_MODIFIERS
    .filter((d) => !isBanned(runState, d.id))
    .map((d) => ({ ...d, rarity: DIRECTION_RARITY_BY_ID[d.id] || 'common' }));
}

function getShapeCandidates(runState) {
  return SHAPE_MODIFIERS
    .filter((s) => !isBanned(runState, s.id))
    .map((s) => ({ ...s, rarity: SHAPE_RARITY_BY_ID[s.id] || 'uncommon' }));
}

function getPassiveCandidates(runState, roomNumber) {
  return PASSIVE_ITEMS.filter((it) => {
    if (isBanned(runState, it.id)) return false;
    if (it.rarity === 'legendary' && roomNumber < 10) return false;
    return true;
  });
}

function getActiveCandidates(runState) {
  const all = ACTIVE_ITEMS.filter((it) => !isBanned(runState, it.id));
  const unequipped = all.filter((it) => it.id !== runState.activeId);
  return unequipped.length > 0 ? unequipped : all;
}

function getUtilityCandidates(runState, roomNumber) {
  return UTILITY_ITEMS.filter((it) => {
    if (isBanned(runState, it.id)) return false;
    if (it.rarity === 'legendary' && roomNumber < 10) return false;
    return true;
  });
}

function getCursedCandidates(runState) {
  return CURSED_ITEMS.filter((it) => !isBanned(runState, it.id));
}

function getBuildFoundationStatus(runState) {
  const sigil = runState.sigil || { core: [], ring: [], sparks: [] };
  const mods = runState.modifiers || {};
  const maxTotal = SLOT_CAPS.core + SLOT_CAPS.ring + SLOT_CAPS.sparks; // 6
  const currentTotal =
    (sigil.core ? sigil.core.length : 0) +
    (sigil.ring ? sigil.ring.length : 0) +
    (sigil.sparks ? sigil.sparks.length : 0);
  const missingPigments = Math.max(0, maxTotal - currentTotal);

  let dirOwned = 0;
  for (const d of DIRECTION_MODIFIERS) dirOwned += mods[d.id] || 0;
  let shapeOwned = 0;
  for (const s of SHAPE_MODIFIERS) shapeOwned += mods[s.id] || 0;

  return {
    missingPigments,
    pigmentsFull: missingPigments === 0,
    hasDirection: dirOwned > 0,
    hasShape: shapeOwned > 0,
    incomplete: missingPigments > 0 || dirOwned === 0 || shapeOwned === 0,
  };
}

function weightedPick(entries, rng) {
  let total = 0;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].weight > 0) total += entries[i].weight;
  }
  if (total <= 0) return null;
  let roll = rng.next() * total;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.weight <= 0) continue;
    roll -= e.weight;
    if (roll <= 0) return e.value;
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].weight > 0) return entries[i].value;
  }
  return null;
}

// Exact rarity curve with 57-Spark Clover luck boost (+4% Rare / +2% Legendary per stack when unlocked)
export function rollTargetRarity(roomNumber, rng, cloverStacks = 0) {
  const isBoss = roomNumber >= 10 && roomNumber % 5 === 0;
  const luck = Math.max(0, cloverStacks || 0);
  const r = rng.next();

  // Legendaries strictly 0% in Rooms 1–9
  if (roomNumber >= 10) {
    const baseLeg = isBoss
      ? (roomNumber === 10 ? 0.25 : 0.30)
      : Math.min(0.15, 0.04 + 0.005 * (roomNumber - 10));
    const legChance = Math.min(0.65, baseLeg + luck * 0.02);
    if (r < legChance) return 'legendary';

    const rem = (r - legChance) / Math.max(0.0001, 1 - legChance);
    const rareBoost = luck * 0.04;
    if (roomNumber === 10) {
      const rareCut = Math.min(0.60, 0.15 + rareBoost);
      const uncCut = Math.min(0.95 - rareCut, 0.35);
      if (rem < Math.max(0.05, 1 - rareCut - uncCut)) return 'common';
      if (rem < Math.max(0.05, 1 - rareCut)) return 'uncommon';
      return 'rare';
    }
    // Rooms 11+
    const rareCut = Math.min(0.65, 0.30 + rareBoost);
    const uncCut = Math.min(0.95 - rareCut, 0.35);
    if (rem < Math.max(0.05, 1 - rareCut - uncCut)) return 'common';
    if (rem < Math.max(0.05, 1 - rareCut)) return 'uncommon';
    return 'rare';
  }

  // Rooms 1–4: 75% Common / 22% Uncommon / 3% Rare (+4% Rare/clover stack)
  if (roomNumber <= 4) {
    const rareCut = Math.min(0.55, 0.03 + luck * 0.04);
    const uncCut = 0.22;
    const comCut = Math.max(0.15, 1 - rareCut - uncCut);
    if (r < comCut) return 'common';
    if (r < comCut + uncCut) return 'uncommon';
    return 'rare';
  }

  // Rooms 5–9: 50% Common / 35% Uncommon / 15% Rare (+4% Rare/clover stack)
  const rareCut = Math.min(0.60, 0.15 + luck * 0.04);
  const uncCut = 0.35;
  const comCut = Math.max(0.10, 1 - rareCut - uncCut);
  if (r < comCut) return 'common';
  if (r < comCut + uncCut) return 'uncommon';
  return 'rare';
}

function pickWeightedFresh(list, category, runState, recentSet, rng) {
  if (!list || list.length === 0) return null;
  const passives = (runState && runState.passives) || {};
  const entries = list.map((it) => {
    let w = 1.0;
    // Cross-room freshness penalty: 0.15x if seen in last 3 reward screens
    if (recentSet && recentSet.has(it.id)) w *= 0.15;
    // Discovery bias: 1.5x bonus for unowned PASSIVE items
    if (category === 'PASSIVE' && !(passives[it.id] > 0)) w *= 1.5;
    return { value: it, weight: w };
  });
  return weightedPick(entries, rng) || rng.pick(list);
}

function pickByRarity(candidates, targetRarity, rng, roomNumber, category = '', runState = null, recentSet = null) {
  if (!candidates || candidates.length === 0) return null;
  // Strictly enforce no legendary before Room 10 even during fallback
  const filtered = candidates.filter((c) => roomNumber >= 10 || c.rarity !== 'legendary');
  if (filtered.length === 0) return null;

  const exact = filtered.filter((c) => c.rarity === targetRarity);
  if (exact.length > 0) return pickWeightedFresh(exact, category, runState, recentSet, rng);

  // Fallback ladder closest to target rarity
  const order =
    targetRarity === 'legendary'
      ? ['rare', 'uncommon', 'common']
      : targetRarity === 'rare'
        ? ['uncommon', 'common', 'legendary']
        : targetRarity === 'uncommon'
          ? ['common', 'rare', 'legendary']
          : ['uncommon', 'rare', 'legendary'];

  for (let i = 0; i < order.length; i++) {
    const match = filtered.filter((c) => c.rarity === order[i] && (roomNumber >= 10 || c.rarity !== 'legendary'));
    if (match.length > 0) return pickWeightedFresh(match, category, runState, recentSet, rng);
  }
  return pickWeightedFresh(filtered, category, runState, recentSet, rng);
}

// =========================================================================
// 4. CARD BUILDERS
// =========================================================================
export const SLOT_SUBTITLES = {
  core: 'SLOT 1: CORE · Main explosion power & blast',
  ring: 'SLOT 2: RING · Area control & status effect',
  sparks: 'SLOT 3: SPARKS · Secondary combo trigger',
};

function buildPigmentCard(runState, pair) {
  const sigil = runState.sigil || { core: [], ring: [], sparks: [] };
  const currentCharges = sigil[pair.slot] || [];
  const pDef = PRIMARY_DEFS[pair.colorKey];
  const preview = previewAddPigment(pair.slot, currentCharges, pair.colorKey);
  const slotIndex = pair.slot === 'core' ? 1 : pair.slot === 'ring' ? 2 : 3;
  const maxCap = SLOT_CAPS[pair.slot];

  return {
    id: `pigment_${pair.colorKey.toLowerCase()}_${pair.slot}`,
    banKey: pair.banKey,
    category: 'PIGMENT',
    rarity: 'common',
    slot: pair.slot,
    slotIndex,
    slotBanner: `SLOT ${slotIndex}: ${pair.slot.toUpperCase()}`,
    slotSubtitle: SLOT_SUBTITLES[pair.slot] || '',
    colorKey: pair.colorKey,
    colorHex: pDef.hex,
    name: `+ ${pDef.name.toUpperCase()} PIGMENT`,
    maxCharges: maxCap,
    currentCharges: [...currentCharges],
    nextCharges: [...preview.nextCharges],
    previewLabel: preview.label,
    previewBeforeName: preview.before.empty ? 'Empty' : preview.before.name,
    previewAfterName: preview.after.name.toUpperCase(),
    previewAfterHex: preview.after.hex,
    previewEffectName: preview.after.effectName,
    previewEffectDesc: preview.after.desc,
    shortDesc: `${preview.before.empty ? 'Empty' : preview.before.name} + ${pDef.name} → ${preview.after.name.toUpperCase()}`,
    desc: preview.after.desc,
  };
}

function buildGenericCard(category, item, runState) {
  let stacks = 0;
  if (category === 'DIRECTION' || category === 'SHAPE') {
    stacks = (runState.modifiers && runState.modifiers[item.id]) || 0;
  } else if (category === 'PASSIVE') {
    stacks = (runState.passives && runState.passives[item.id]) || 0;
  } else if (category === 'CURSED') {
    stacks = (runState.cursed && runState.cursed[item.id]) || 0;
  }

  return {
    id: item.id,
    banKey: item.id,
    category,
    rarity: item.rarity || (category === 'CURSED' ? 'cursed' : 'common'),
    name: item.name,
    colorHex: item.color || (category === 'CURSED' ? '#e03bff' : '#ffffff'),
    badge: item.badge || item.name.slice(0, 3).toUpperCase(),
    stacks,
    cooldown: item.cooldown || 0,
    powerText: item.powerText || '',
    curseText: item.curseText || '',
    shortDesc: item.shortDesc || item.desc,
    desc: item.desc,
  };
}

function getEligibleCategories(runState, roomNumber, excludeSet, passiveCount = 0, maxPassives = 1) {
  const map = {};
  const foundation = getBuildFoundationStatus(runState);
  const add = (cat, items) => {
    if (excludeSet.has(cat)) return;
    if (items && items.length > 0) map[cat] = items;
  };
  // Automatically drop PIGMENT weight to 0 once 3/3 Core, 2/2 Ring, 1/1 Sparks are full
  if (!foundation.pigmentsFull) {
    add('PIGMENT', getPigmentCandidates(runState));
  }
  add('DIRECTION', getDirectionCandidates(runState));
  add('SHAPE', getShapeCandidates(runState));
  if (passiveCount < maxPassives) {
    const pItems = getPassiveCandidates(runState, roomNumber);
    if (pItems.length > 0) map.PASSIVE = pItems;
  }
  add('ACTIVE', getActiveCandidates(runState));
  add('UTILITY', getUtilityCandidates(runState, roomNumber));
  return map;
}

function createCardFromCategory(category, eligibleMap, runState, roomNumber, rng, usedItemIds = null, recentSet = null) {
  if (category === 'PIGMENT') {
    const pairs = eligibleMap.PIGMENT || [];
    if (pairs.length === 0) return null;
    const sigil = runState.sigil || { core: [], ring: [], sparks: [] };
    const weightedPairs = pairs.map((pair) => {
      const len = (sigil[pair.slot] || []).length;
      let w = len === 0 ? 1.8 : 1.0;
      if (recentSet && recentSet.has(pair.id)) w *= 0.15;
      return { value: pair, weight: w };
    });
    const picked = weightedPick(weightedPairs, rng) || rng.pick(pairs);
    return buildPigmentCard(runState, picked);
  }

  let pool = eligibleMap[category] || [];
  if (usedItemIds && usedItemIds.size > 0) {
    const filtered = pool.filter((it) => !usedItemIds.has(it.id));
    if (filtered.length > 0) pool = filtered;
  }
  const cloverStacks = (runState && runState.passives && runState.passives.spark_clover) || 0;
  const targetRarity = rollTargetRarity(roomNumber, rng, cloverStacks);
  const picked = pickByRarity(pool, targetRarity, rng, roomNumber, category, runState, recentSet);
  if (!picked) return null;
  return buildGenericCard(category, picked, runState);
}

function rollLateGameCategory(eligibleMap, runState, roomNumber, rng) {
  const foundation = getBuildFoundationStatus(runState);
  const avail = Object.keys(eligibleMap);
  if (avail.length === 0) return null;

  const entries = [];
  if (eligibleMap.PASSIVE) {
    entries.push({ value: 'PASSIVE', weight: roomNumber >= 11 ? 3.2 : 2.2 });
  }
  if (eligibleMap.DIRECTION) entries.push({ value: 'DIRECTION', weight: 1.35 });
  if (eligibleMap.SHAPE) entries.push({ value: 'SHAPE', weight: 1.35 });
  if (eligibleMap.ACTIVE) entries.push({ value: 'ACTIVE', weight: runState.activeId ? 0.65 : 1.15 });
  if (eligibleMap.UTILITY) entries.push({ value: 'UTILITY', weight: 0.9 });
  if (eligibleMap.PIGMENT && !foundation.pigmentsFull) {
    entries.push({ value: 'PIGMENT', weight: 1.1 });
  }
  return weightedPick(entries, rng) || rng.pick(avail);
}

// =========================================================================
// 5. PUBLIC REWARD DIRECTOR API (Patch 4D-3 Overhaul)
// =========================================================================
export function generateRewardChoices(runState, roomNumber, rng, count = null) {
  const targetCount = Math.max(1, count ?? getRewardChoiceCount(runState));
  const usedCategories = new Set();
  const usedItemIds = new Set();
  const choices = [];
  const foundation = getBuildFoundationStatus(runState);
  const recentSet = getRecentOfferSet(runState);
  const foundationOpen = roomNumber <= 8 && foundation.incomplete;
  let passiveCount = 0;

  if (foundationOpen) {
    // -----------------------------------------------------------------
    // STRUCTURED FOUNDATION MODE (Rooms 1–8 while foundation incomplete)
    // Slot 1: Foundation Anchor (PIGMENT 1.6x while < 6 charges, or missing DIR/SHAPE)
    // Slot 2: GUARANTEED PASSIVE from Room 1 onward!
    // Slot 3: Wildcard / Synergy (DIR, SHAPE, ACTIVE, UTILITY — no Slot 1 dup)
    // Slot 4: (Greed's Spark) remaining unused category or distinct PASSIVE
    // -----------------------------------------------------------------
    for (let slotIdx = 0; slotIdx < targetCount; slotIdx++) {
      let chosenCat = null;
      const eligibleMap = getEligibleCategories(runState, roomNumber, usedCategories, passiveCount, slotIdx >= 3 ? 2 : 1);

      if (slotIdx === 0) {
        const anchorEntries = [];
        if (eligibleMap.PIGMENT && !foundation.pigmentsFull) {
          anchorEntries.push({ value: 'PIGMENT', weight: 1.6 });
        }
        if (eligibleMap.DIRECTION && !foundation.hasDirection) {
          anchorEntries.push({ value: 'DIRECTION', weight: 1.2 });
        }
        if (eligibleMap.SHAPE && !foundation.hasShape) {
          anchorEntries.push({ value: 'SHAPE', weight: 1.2 });
        }
        // Fallback if missing items are all banned
        if (anchorEntries.length === 0) {
          if (eligibleMap.DIRECTION) anchorEntries.push({ value: 'DIRECTION', weight: 1.0 });
          if (eligibleMap.SHAPE) anchorEntries.push({ value: 'SHAPE', weight: 1.0 });
          if (eligibleMap.ACTIVE) anchorEntries.push({ value: 'ACTIVE', weight: 0.8 });
          if (eligibleMap.UTILITY) anchorEntries.push({ value: 'UTILITY', weight: 0.7 });
        }
        chosenCat = weightedPick(anchorEntries, rng);
      } else if (slotIdx === 1) {
        // GUARANTEED PASSIVE on Slot 2!
        const pPool = getPassiveCandidates(runState, roomNumber);
        if (pPool.length > 0) {
          chosenCat = 'PASSIVE';
          eligibleMap.PASSIVE = pPool;
        }
      } else if (slotIdx === 2) {
        const wildcardEntries = [];
        if (eligibleMap.DIRECTION) wildcardEntries.push({ value: 'DIRECTION', weight: 1.25 });
        if (eligibleMap.SHAPE) wildcardEntries.push({ value: 'SHAPE', weight: 1.25 });
        if (eligibleMap.ACTIVE) wildcardEntries.push({ value: 'ACTIVE', weight: runState.activeId ? 0.65 : 1.15 });
        if (eligibleMap.UTILITY) wildcardEntries.push({ value: 'UTILITY', weight: 0.85 });
        chosenCat = weightedPick(wildcardEntries, rng);
      } else {
        // Slot 4 (Greed's Spark): unused category or distinct PASSIVE
        chosenCat = rollLateGameCategory(eligibleMap, runState, roomNumber, rng);
      }

      if (!chosenCat) {
        const pPool = getPassiveCandidates(runState, roomNumber);
        if (pPool.length > 0) {
          const card = createCardFromCategory('PASSIVE', { PASSIVE: pPool }, runState, roomNumber, rng, usedItemIds, recentSet);
          if (card) {
            choices.push(card);
            usedItemIds.add(card.id);
            passiveCount++;
          }
        }
        continue;
      }

      const card = createCardFromCategory(chosenCat, eligibleMap, runState, roomNumber, rng, usedItemIds, recentSet);
      if (card) {
        if (chosenCat === 'PASSIVE') passiveCount++;
        else usedCategories.add(chosenCat);
        usedItemIds.add(card.id);
        choices.push(card);
      }
    }
  } else {
    // -----------------------------------------------------------------
    // LATE-GAME RoR2 LOOP (Foundation complete OR Room 9+)
    // - PIGMENT automatically 0 once 3/2/1 slots full (re-enabled if purged!)
    // - Up to 2 DISTINCT PASSIVE cards per screen (different item IDs)
    // - DIR / SHAPE / ACTIVE / UTILITY strictly non-duplicated
    // - CURSED strictly max 1 per screen
    // -----------------------------------------------------------------
    const maxPassives = 2;
    for (let slotIdx = 0; slotIdx < targetCount; slotIdx++) {
      const eligibleMap = getEligibleCategories(runState, roomNumber, usedCategories, passiveCount, maxPassives);
      const chosenCat = rollLateGameCategory(eligibleMap, runState, roomNumber, rng);

      if (!chosenCat) {
        const pPool = getPassiveCandidates(runState, roomNumber);
        if (pPool.length > 0) {
          const card = createCardFromCategory('PASSIVE', { PASSIVE: pPool }, runState, roomNumber, rng, usedItemIds, recentSet);
          if (card) {
            choices.push(card);
            usedItemIds.add(card.id);
            passiveCount++;
          }
        }
        continue;
      }

      const card = createCardFromCategory(chosenCat, eligibleMap, runState, roomNumber, rng, usedItemIds, recentSet);
      if (card) {
        if (chosenCat === 'PASSIVE') passiveCount++;
        else usedCategories.add(chosenCat);
        usedItemIds.add(card.id);
        choices.push(card);
      }
    }
  }

  // Dedicated independent Cursed (Volatile) roll:
  // 1% Room 1 -> +1%/room -> 30% cap. Max 1 CURSED per screen.
  // While foundationOpen, NEVER replaces Slot 1 (index 0) OR guaranteed PASSIVE Slot 2 (index 1)!
  const cursedChance = Math.min(0.30, Math.max(0.01, roomNumber * 0.01));
  const cursedPool = getCursedCandidates(runState);
  if (cursedPool.length > 0 && choices.length > 0 && rng.next() < cursedChance) {
    const eligibleIndices = [];
    for (let i = 0; i < choices.length; i++) {
      if (foundationOpen && (i === 0 || i === 1)) continue;
      if (i === 0 && foundation.incomplete) continue;
      eligibleIndices.push(i);
    }
    if (eligibleIndices.length > 0) {
      const replaceIdx = rng.pick(eligibleIndices);
      const pickedCurse = pickWeightedFresh(cursedPool, 'CURSED', runState, recentSet, rng);
      choices[replaceIdx] = buildGenericCard('CURSED', pickedCurse, runState);
    }
  }

  // Record final offered IDs into rolling 3-screen freshness queue
  recordRecentOffers(runState, choices);
  return choices;
}

// Replace ONLY the banned card slot while preserving all other cards & anti-duplicate lock
export function banCard(runState, choices, cardIndex, roomNumber, rng) {
  if (!runState || runState.bans <= 0 || !Array.isArray(choices)) return null;
  const target = choices[cardIndex];
  if (!target) return null;

  runState.bannedKeys.add(target.banKey);
  runState.bans -= 1;

  const usedCategories = new Set();
  const usedItemIds = new Set();
  let passiveCount = 0;
  for (let i = 0; i < choices.length; i++) {
    if (i === cardIndex) continue;
    const cat = choices[i].category;
    if (cat === 'PASSIVE') passiveCount++;
    else usedCategories.add(cat);
    usedItemIds.add(choices[i].id);
  }

  const foundation = getBuildFoundationStatus(runState);
  const foundationOpen = roomNumber <= 8 && foundation.incomplete;
  const maxPassives = foundationOpen ? 1 : 2;
  const recentSet = getRecentOfferSet(runState);
  const eligibleMap = getEligibleCategories(runState, roomNumber, usedCategories, passiveCount, maxPassives);
  let nextCat = rollLateGameCategory(eligibleMap, runState, roomNumber, rng);
  let replacement = null;

  if (nextCat) {
    replacement = createCardFromCategory(nextCat, eligibleMap, runState, roomNumber, rng, usedItemIds, recentSet);
  }

  if (!replacement && !usedCategories.has('CURSED') && !(cardIndex === 0 && foundation.incomplete)) {
    const cursedPool = getCursedCandidates(runState);
    if (cursedPool.length > 0) {
      replacement = buildGenericCard('CURSED', pickWeightedFresh(cursedPool, 'CURSED', runState, recentSet, rng), runState);
    }
  }

  if (!replacement) {
    const passivePool = getPassiveCandidates(runState, roomNumber);
    if (passivePool.length > 0) {
      replacement = createCardFromCategory('PASSIVE', { PASSIVE: passivePool }, runState, roomNumber, rng, usedItemIds, recentSet);
    }
  }

  if (replacement) {
    choices[cardIndex] = replacement;
  } else {
    choices.splice(cardIndex, 1);
  }
  return replacement;
}

export function rerollAll(runState, roomNumber, rng, count = null) {
  if (!runState || runState.rerolls <= 0) return null;
  runState.rerolls -= 1;
  return generateRewardChoices(runState, roomNumber, rng, count);
}

// Bonus Mini-Boss RoR2 Loot Orb reward screen:
// Strictly restricted to PASSIVE, ACTIVE, and UTILITY (full 73-item catalog, honoring bans & freshness).
export function generateMiniBossRewardChoices(runState, roomNumber, rng) {
  const allowed = ['PASSIVE', 'ACTIVE', 'UTILITY'];
  const usedCategories = new Set();
  const usedItemIds = new Set();
  const recentSet = getRecentOfferSet(runState);
  const choices = [];

  for (let slot = 0; slot < 3; slot++) {
    const eligibleMap = {};
    if (!usedCategories.has('PASSIVE')) {
      const p = getPassiveCandidates(runState, roomNumber);
      if (p.length > 0) eligibleMap.PASSIVE = p;
    }
    if (!usedCategories.has('ACTIVE')) {
      const a = getActiveCandidates(runState);
      if (a.length > 0) eligibleMap.ACTIVE = a;
    }
    if (!usedCategories.has('UTILITY')) {
      const u = getUtilityCandidates(runState, roomNumber);
      if (u.length > 0) eligibleMap.UTILITY = u;
    }

    const avail = allowed.filter((c) => eligibleMap[c] && eligibleMap[c].length > 0);
    let chosenCat = avail.length > 0 ? avail[slot % avail.length] : null;
    if (avail.length > 0 && !eligibleMap[chosenCat]) {
      chosenCat = rng.pick(avail);
    }

    if (!chosenCat) {
      const p = getPassiveCandidates(runState, roomNumber);
      if (p.length > 0) {
        const card = createCardFromCategory('PASSIVE', { PASSIVE: p }, runState, roomNumber, rng, usedItemIds, recentSet);
        if (card) {
          choices.push(card);
          usedItemIds.add(card.id);
        }
      }
      continue;
    }

    const card = createCardFromCategory(chosenCat, eligibleMap, runState, roomNumber, rng, usedItemIds, recentSet);
    if (card) {
      usedCategories.add(chosenCat);
      usedItemIds.add(card.id);
      choices.push(card);
    }
  }
  recordRecentOffers(runState, choices);
  return choices;
}

// =========================================================================
// 6. APPLY CHOSEN REWARD CARD TO PLAYER & RUN STATE
// =========================================================================
// Record acquired item/pigment/blessing in chronological run history (Patch v1.0.1)
export function recordItemHistory(runState, player, entry) {
  if (!entry) return;
  const item = {
    room: Number.isFinite(entry.room) ? entry.room : ((runState && runState.currentRoom) || 1),
    id: entry.id || 'unknown',
    name: entry.name || 'Upgrade',
    category: entry.category || 'PASSIVE',
    detail: entry.detail || '',
    color: entry.color || '#ffe066',
    rarity: entry.rarity || 'common',
  };
  if (runState) {
    if (!Array.isArray(runState.itemHistory)) runState.itemHistory = [];
    runState.itemHistory.push(item);
  }
  if (player) {
    if (!Array.isArray(player.itemHistory)) player.itemHistory = [];
    if (runState && player.itemHistory === runState.itemHistory) return;
    player.itemHistory.push(item);
  }
}

export function applyRewardCard(runState, player, card, roomNumber = null) {
  if (!card || !runState) return;
  const room = Number.isFinite(roomNumber) ? roomNumber : (runState.currentRoom || 1);

  if (card.category === 'PIGMENT') {
    const arr = player ? player.sigil[card.slot] : runState.sigil[card.slot];
    const cap = SLOT_CAPS[card.slot];
    if (arr && arr.length < cap) {
      arr.push(card.colorKey);
    }
    const pDef = PRIMARY_DEFS[card.colorKey];
    recordItemHistory(runState, player, {
      room,
      id: `pigment_${card.slot}_${card.colorKey}`,
      name: `${pDef ? pDef.name : card.colorKey} → ${String(card.slot || '').toUpperCase()}`,
      category: 'PIGMENT',
      detail: card.previewEffectName || `Added ${pDef ? pDef.name : card.colorKey} to ${String(card.slot || '').toUpperCase()}`,
      color: (pDef && pDef.hex) || card.colorHex || '#ffe066',
      rarity: 'common',
    });
    if (player) syncRunProgressionFromPlayer(runState, player);
    return;
  }

  if (card.category === 'DIRECTION' || card.category === 'SHAPE') {
    const def = ALL_ITEMS_BY_ID.get(card.id);
    if (player) {
      player.modifiers[card.id] = (player.modifiers[card.id] || 0) + 1;
      syncRunProgressionFromPlayer(runState, player);
    } else {
      runState.modifiers[card.id] = (runState.modifiers[card.id] || 0) + 1;
    }
    recordItemHistory(runState, player, {
      room,
      id: card.id,
      name: (def && def.name) || card.name || card.id,
      category: card.category,
      detail: (def && (def.shortDesc || def.desc)) || card.desc || '',
      color: (def && def.color) || card.colorHex || '#ffe066',
      rarity: (def && def.rarity) || card.rarity || 'common',
    });
    return;
  }

  if (card.category === 'PASSIVE') {
    const def = ALL_ITEMS_BY_ID.get(card.id);
    const targetPassives = player ? player.passives : runState.passives;
    targetPassives[card.id] = (targetPassives[card.id] || 0) + 1;

    // Special immediate effect: Masterwork Sigil grants +1 stack to every currently owned Direction & Shape
    if (card.id === 'masterwork_sigil') {
      const mods = player ? player.modifiers : runState.modifiers;
      for (const k of Object.keys(mods)) {
        if (mods[k] > 0) mods[k] += 1;
      }
    }

    // Pyro Shield gives +1 shield immediately when picked mid-run
    if (card.id === 'pyro_shield' && player) {
      player.shieldCharges = (player.shieldCharges || 0) + 1;
    }

    // Twin Fuse Chamber immediately grants +1 dash charge capacity & current charge
    if (card.id === 'twin_fuse_chamber' && player) {
      player.maxDashCharges = 1 + (targetPassives.twin_fuse_chamber || 0);
      player.dashCharges = Math.min(player.maxDashCharges, (player.dashCharges || 0) + 1);
    }

    recordItemHistory(runState, player, {
      room,
      id: card.id,
      name: (def && def.name) || card.name || card.id,
      category: 'PASSIVE',
      detail: (def && (def.shortDesc || def.desc)) || card.desc || '',
      color: (def && def.color) || card.colorHex || '#4dff9b',
      rarity: (def && def.rarity) || card.rarity || 'common',
    });
    if (player) syncRunProgressionFromPlayer(runState, player);
    return;
  }

  if (card.category === 'ACTIVE') {
    const def = ALL_ITEMS_BY_ID.get(card.id);
    runState.activeId = card.id;
    runState.activeCooldown = 0;
    runState.activeMaxCooldown = def ? def.cooldown : 12;
    if (player) {
      player.activeId = card.id;
      player.activeCooldown = 0;
      player.activeMaxCooldown = runState.activeMaxCooldown;
    }
    recordItemHistory(runState, player, {
      room,
      id: card.id,
      name: (def && def.name) || card.name || card.id,
      category: 'ACTIVE',
      detail: (def && (def.shortDesc || def.desc)) || card.desc || '',
      color: (def && def.color) || card.colorHex || '#ffe066',
      rarity: (def && def.rarity) || card.rarity || 'rare',
    });
    return;
  }

  if (card.category === 'UTILITY') {
    const def = ALL_ITEMS_BY_ID.get(card.id);
    if (card.id === 'gamblers_flint') {
      runState.rerolls += 2;
    } else if (card.id === 'censors_seal') {
      runState.bans += 2;
    } else if (card.id === 'vital_ember') {
      if (player) {
        player.maxHp += 25;
        const healAmt = (player.cursed && player.cursed.berserkers_match > 0) ? 13 : 25;
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
      }
    } else if (card.id === 'master_pyrotech_kit') {
      runState.rerolls += 2;
      runState.bans += 2;
      runState.masterPyrotechCount = (runState.masterPyrotechCount || 0) + 1;
    }
    recordItemHistory(runState, player, {
      room,
      id: card.id,
      name: (def && def.name) || card.name || card.id,
      category: 'UTILITY',
      detail: (def && (def.shortDesc || def.desc)) || card.desc || '',
      color: (def && def.color) || card.colorHex || '#5ef2ff',
      rarity: (def && def.rarity) || card.rarity || 'rare',
    });
    if (player) syncRunProgressionFromPlayer(runState, player);
    return;
  }

  if (card.category === 'CURSED') {
    const def = ALL_ITEMS_BY_ID.get(card.id);
    const targetCursed = player ? player.cursed : runState.cursed;
    targetCursed[card.id] = (targetCursed[card.id] || 0) + 1;

    if (card.id === 'glass_mortar' && player) {
      player.maxHp = Math.max(10, Math.floor(player.maxHp / 2));
      player.hp = Math.min(player.hp, player.maxHp);
      if (player.barrier) player.barrier = Math.min(player.barrier, Math.floor(player.maxHp * 0.5));
    }
    recordItemHistory(runState, player, {
      room,
      id: card.id,
      name: (def && def.name) || card.name || card.id,
      category: 'CURSED',
      detail: def ? `${def.powerText} / ${def.curseText}` : (card.desc || ''),
      color: (def && def.color) || card.colorHex || '#e03bff',
      rarity: 'cursed',
    });
    if (player) syncRunProgressionFromPlayer(runState, player);
  }
}

// Helper for inventory strip ordering (Passives + Cursed)
export function getInventoryEntries(player) {
  if (!player) return [];
  const entries = [];
  const pEntries = Object.entries(player.passives || {}).filter(([, c]) => c > 0);
  for (const [id, count] of pEntries) {
    const def = ALL_ITEMS_BY_ID.get(id);
    if (def) entries.push({ id, count, def, isCursed: false });
  }
  const cEntries = Object.entries(player.cursed || {}).filter(([, c]) => c > 0);
  for (const [id, count] of cEntries) {
    const def = ALL_ITEMS_BY_ID.get(id);
    if (def) entries.push({ id, count, def, isCursed: true });
  }
  return entries;
}
