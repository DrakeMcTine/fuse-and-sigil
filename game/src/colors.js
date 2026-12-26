// Independent 3-Layer Chromatic System (3 Core · 2 Ring · 1 Sparks) for Fuse & Sigil.
// Full RYB Neon Color Wheel + Pure Lv2/Lv3 Escalations + Direction & Shape Definitions.
// Cleanly exports resolveLayerColor & previewAddPigment ready for Milestone 3's Reward Director.

export const SLOT_CAPS = {
  core: 3,
  ring: 2,
  sparks: 1,
};

export const MAX_CHAIN_DEPTH = 3;

export const PRIMARY_KEYS = ['R', 'Y', 'B'];

export const PRIMARY_DEFS = {
  R: {
    key: 'R',
    id: 'red',
    name: 'Red',
    hex: '#FF3B4E',
    coreHex: '#FFA1AB',
    darkHex: '#7A1424',
    effectName: 'Burn',
    desc: 'High impact damage + Burn DoT over 2.5s.',
  },
  Y: {
    key: 'Y',
    id: 'yellow',
    name: 'Yellow',
    hex: '#FFE042',
    coreHex: '#FFF6B8',
    darkHex: '#8C6600',
    effectName: 'Chain Spark',
    desc: 'Bonus speed feel + lightning arc jumping to 1-2 foes.',
  },
  B: {
    key: 'B',
    id: 'blue',
    name: 'Blue',
    hex: '#39C5FF',
    coreHex: '#B8EDFF',
    darkHex: '#0E5682',
    effectName: 'Chill',
    desc: 'Slows enemy move speed by 35% for 2.5s.',
  },
};

export const COLOR_RECIPES = {
  // Primary (1 charge)
  R: {
    id: 'red',
    name: 'Red',
    hex: '#FF3B4E',
    coreHex: '#FFA1AB',
    darkHex: '#7A1424',
    tier: 'primary',
    level: 1,
    effectName: 'Burn',
    desc: 'High impact damage + Burn DoT over 2.5s.',
  },
  Y: {
    id: 'yellow',
    name: 'Yellow',
    hex: '#FFE042',
    coreHex: '#FFF6B8',
    darkHex: '#8C6600',
    tier: 'primary',
    level: 1,
    effectName: 'Chain Spark',
    desc: 'Jagged lightning arc jumps to 1-2 nearby foes.',
  },
  B: {
    id: 'blue',
    name: 'Blue',
    hex: '#39C5FF',
    coreHex: '#B8EDFF',
    darkHex: '#0E5682',
    tier: 'primary',
    level: 1,
    effectName: 'Chill',
    desc: 'Chills foes (-35% move speed for 2.5s).',
  },

  // Secondary (2 charges)
  RY: {
    id: 'orange',
    name: 'Orange',
    hex: '#FF8C24',
    coreHex: '#FFD29E',
    darkHex: '#7D3B08',
    tier: 'secondary',
    level: 1,
    effectName: 'Explosive Embers',
    desc: 'Leaves a glowing ember zone that re-detonates after 1.2s.',
  },
  YB: {
    id: 'green',
    name: 'Green',
    hex: '#4DFF6E',
    coreHex: '#C2FFCE',
    darkHex: '#106B26',
    tier: 'secondary',
    level: 1,
    effectName: 'Corrosive Smoke',
    desc: 'Neon-green cloud applies +30% damage taken.',
  },
  RB: {
    id: 'violet',
    name: 'Violet',
    hex: '#B84DFF',
    coreHex: '#E5B8FF',
    darkHex: '#4B147A',
    tier: 'secondary',
    level: 1,
    effectName: 'Vortex Pull',
    desc: 'Swirling vortex ring pulls nearby foes tightly inward.',
  },

  // Pure Lv.2 (2x same primary: +50% potency/radius)
  RR: {
    id: 'red_lv2',
    name: 'Red Lv.2',
    hex: '#FF2E44',
    coreHex: '#FFC2C9',
    darkHex: '#941225',
    tier: 'pure2',
    level: 2,
    baseKey: 'R',
    effectName: 'Burn+',
    desc: '+50% potency & radius. Intense scorching flames.',
  },
  YY: {
    id: 'yellow_lv2',
    name: 'Yellow Lv.2',
    hex: '#FFEA3D',
    coreHex: '#FFFAD1',
    darkHex: '#A67A00',
    tier: 'pure2',
    level: 2,
    baseKey: 'Y',
    effectName: 'Chain Spark+',
    desc: '+50% potency & radius. Stronger arcing bolts.',
  },
  BB: {
    id: 'blue_lv2',
    name: 'Blue Lv.2',
    hex: '#36D1FF',
    coreHex: '#D1F6FF',
    darkHex: '#0C6699',
    tier: 'pure2',
    level: 2,
    baseKey: 'B',
    effectName: 'Chill+',
    desc: '+50% potency & radius. Deep biting frost.',
  },

  // Tertiary (3 charges — CORE only)
  RRY: {
    id: 'scarlet',
    name: 'Scarlet',
    hex: '#FF1E38',
    coreHex: '#FFA3B0',
    darkHex: '#730A18',
    tier: 'tertiary',
    level: 3,
    effectName: 'Supernova',
    desc: 'Massive shockwave + heavy knockback + strong Burn.',
  },
  RYY: {
    id: 'amber',
    name: 'Amber',
    hex: '#FFB703',
    coreHex: '#FFE799',
    darkHex: '#7A5200',
    tier: 'tertiary',
    level: 3,
    effectName: 'Shrapnel Burst',
    desc: 'Fires 6 fast piercing neon shards outward.',
  },
  YYB: {
    id: 'lime',
    name: 'Lime',
    hex: '#B5FF2B',
    coreHex: '#E6FFB3',
    darkHex: '#426B00',
    tier: 'tertiary',
    level: 3,
    effectName: 'Contagion',
    desc: 'Marks foes; on death they explode spreading AoE + marks.',
  },
  YBB: {
    id: 'turquoise',
    name: 'Turquoise',
    hex: '#00F5D4',
    coreHex: '#B3FFF4',
    darkHex: '#006659',
    tier: 'tertiary',
    level: 3,
    effectName: 'Frost Shatter',
    desc: 'Heavy AoE shatter damage vs Chilled or Corroded foes.',
  },
  RBB: {
    id: 'indigo',
    name: 'Indigo',
    hex: '#5E60CE',
    coreHex: '#C2C3FA',
    darkHex: '#252666',
    tier: 'tertiary',
    level: 3,
    effectName: 'Stasis Field',
    desc: 'Slight inward pull + freezes foes solid for 1.2s.',
  },
  RRB: {
    id: 'magenta',
    name: 'Magenta',
    hex: '#FF2ECC',
    coreHex: '#FFB8ED',
    darkHex: '#750A5B',
    tier: 'tertiary',
    level: 3,
    effectName: 'Critical Implosion',
    desc: 'Short inward pull + guaranteed 2.0x Critical burst!',
  },
  RYB: {
    id: 'prismatic',
    name: 'Prismatic',
    hex: '#FF66E5',
    coreHex: '#FFFFFF',
    darkHex: '#59238C',
    tier: 'prismatic',
    level: 3,
    isPrismatic: true,
    effectName: 'Chaos Spectrum',
    desc: 'Triggers 2 random color effects + rainbow burst.',
  },

  // Pure Lv.3 (3x same primary: +120% potency, larger radius, white-hot aura)
  RRR: {
    id: 'red_lv3',
    name: 'Red Lv.3',
    hex: '#FF1F38',
    coreHex: '#FFFFFF',
    darkHex: '#A80E23',
    tier: 'pure3',
    level: 3,
    baseKey: 'R',
    effectName: 'White-Hot Burn',
    desc: '+120% potency & huge radius. Solar blaze aura.',
  },
  YYY: {
    id: 'yellow_lv3',
    name: 'Yellow Lv.3',
    hex: '#FFF04D',
    coreHex: '#FFFFFF',
    darkHex: '#B58900',
    tier: 'pure3',
    level: 3,
    baseKey: 'Y',
    effectName: 'Tempest Arc',
    desc: '+120% potency & huge radius. Blinding storm chain.',
  },
  BBB: {
    id: 'blue_lv3',
    name: 'Blue Lv.3',
    hex: '#38E0FF',
    coreHex: '#FFFFFF',
    darkHex: '#0A74AD',
    tier: 'pure3',
    level: 3,
    baseKey: 'B',
    effectName: 'Absolute Zero',
    desc: '+120% potency & huge radius. Glacial nova aura.',
  },
};

export function normalizePigment(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase();
  if (s === 'R' || s === 'RED') return 'R';
  if (s === 'Y' || s === 'YELLOW') return 'Y';
  if (s === 'B' || s === 'BLUE') return 'B';
  return null;
}

function canonicalKey(charges) {
  let r = 0;
  let y = 0;
  let b = 0;
  for (let i = 0; i < charges.length; i++) {
    const p = normalizePigment(charges[i]);
    if (p === 'R') r++;
    else if (p === 'Y') y++;
    else if (p === 'B') b++;
  }
  return 'R'.repeat(r) + 'Y'.repeat(y) + 'B'.repeat(b);
}

// Smooth rainbow cycling for Prismatic (1R + 1Y + 1B)
const PRISMATIC_STOPS = [
  '#FF3B4E', // Red
  '#FF8C24', // Orange
  '#FFE042', // Yellow
  '#4DFF6E', // Green
  '#39C5FF', // Blue
  '#B84DFF', // Violet
  '#FF2ECC', // Magenta
];

export function getPrismaticHex(time = 0) {
  const idx = ((time * 2.4) % PRISMATIC_STOPS.length + PRISMATIC_STOPS.length) % PRISMATIC_STOPS.length;
  return PRISMATIC_STOPS[Math.floor(idx)];
}

export function resolveLayerColor(slot, charges = [], time = 0) {
  const maxCharges = SLOT_CAPS[slot] || 1;
  const clean = [];
  if (Array.isArray(charges)) {
    for (let i = 0; i < charges.length && clean.length < maxCharges; i++) {
      const p = normalizePigment(charges[i]);
      if (p) clean.push(p);
    }
  }

  if (clean.length === 0) {
    return {
      id: 'empty',
      name: 'Empty',
      hex: '#576496',
      coreHex: '#929ec9',
      darkHex: '#1b2038',
      tier: 'empty',
      level: 0,
      effectName: 'None',
      desc: `Slot accepts up to ${maxCharges} pigment charge${maxCharges > 1 ? 's' : ''}.`,
      effectDesc: `Slot accepts up to ${maxCharges} pigment charge${maxCharges > 1 ? 's' : ''}.`,
      charges: [],
      count: 0,
      maxCharges,
      empty: true,
      isPrismatic: false,
      potencyMult: 1,
      radiusMult: 1,
      keyCode: '',
    };
  }

  const keyCode = canonicalKey(clean);
  const recipe = COLOR_RECIPES[keyCode] || COLOR_RECIPES.R;
  const hex = recipe.isPrismatic ? getPrismaticHex(time) : recipe.hex;
  // Smooth calibrated CORE tier potency curve (Patch 4D-1):
  // Primary 1.0x | Secondary 1.12x | Pure Lv.2 1.30x | Tertiary/Prismatic 1.25x | Pure Lv.3 1.65x
  const potencyMult =
    recipe.tier === 'pure3' ? 1.65 :
    recipe.tier === 'pure2' ? 1.30 :
    recipe.tier === 'tertiary' || recipe.tier === 'prismatic' ? 1.25 :
    recipe.tier === 'secondary' ? 1.12 :
    1.0;
  const radiusMult = recipe.tier === 'pure3' ? 1.38 : recipe.tier === 'pure2' ? 1.22 : recipe.id === 'scarlet' ? 1.44 : recipe.tier === 'tertiary' || recipe.tier === 'prismatic' ? 1.18 : 1.0;

  return {
    ...recipe,
    effectDesc: recipe.desc,
    hex,
    charges: clean,
    count: clean.length,
    maxCharges,
    empty: false,
    isPrismatic: Boolean(recipe.isPrismatic),
    potencyMult,
    radiusMult,
    keyCode,
  };
}

// Clean preview helper ready for Milestone 3's Reward Director & Sandbox Tester
export function previewAddPigment(slot, currentCharges = [], primaryKey) {
  const maxCharges = SLOT_CAPS[slot] || 1;
  const pigment = normalizePigment(primaryKey);
  const before = resolveLayerColor(slot, currentCharges);

  if (!pigment) {
    return { canAdd: false, full: false, before, after: before, label: before.name, nextCharges: before.charges };
  }

  if (before.count >= maxCharges) {
    return {
      canAdd: false,
      full: true,
      before,
      after: before,
      label: `${slot.toUpperCase()} FULL (${before.name})`,
      nextCharges: before.charges,
    };
  }

  const nextCharges = [...before.charges, pigment];
  const after = resolveLayerColor(slot, nextCharges);
  const pigName = PRIMARY_DEFS[pigment].name;
  const label = before.empty
    ? `${pigName} -> ${after.name.toUpperCase()} (${after.effectName})`
    : `${before.name} + ${pigName} -> ${after.name.toUpperCase()} (${after.effectName})`;

  return {
    canAdd: true,
    full: false,
    before,
    after,
    label,
    nextCharges,
  };
}

// All 8 Stackable Direction Modifiers (3 Common / 3 Uncommon / 2 Rare)
export const DIRECTION_MODIFIERS = [
  {
    id: 'ricochet',
    name: 'Ricochet',
    badge: 'RIC',
    color: '#FFE042',
    desc: '+1 wall/pillar bounce per stack (+25% dmg per bounce).',
  },
  {
    id: 'fan_spread',
    name: 'Fan Spread',
    badge: 'FAN',
    color: '#FF8C24',
    desc: '+1 extra projectile per stack in a symmetrical arc.',
  },
  {
    id: 'orbital_spiral',
    name: 'Orbital Spiral',
    badge: 'ORB',
    color: '#B84DFF',
    desc: 'Curving spiral shots + 1 orbiting damage orb per stack.',
  },
  {
    id: 'piercing_fuse',
    name: 'Piercing Fuse',
    badge: 'PRC',
    color: '#39C5FF',
    desc: '+1 enemy pierce per stack with mini spark pop.',
  },
  {
    id: 'seeker_tail',
    name: 'Seeker Tail',
    badge: 'SEK',
    color: '#4DFF6E',
    desc: 'Gently homes toward nearest foe (stronger per stack).',
  },
  {
    id: 'boomerang_arc',
    name: 'Boomerang Fuse',
    badge: 'BMR',
    color: '#45F5FF',
    desc: 'Curves back toward the wizard near fuse end (+25% return dmg/stack).',
  },
  {
    id: 'rear_exhaust',
    name: 'Backfire Booster',
    badge: 'BCK',
    color: '#FF7847',
    desc: 'Fires 1 high-knockback rocket straight behind (+1/stack, 65% core dmg).',
  },
  {
    id: 'split_volley',
    name: 'Twin-Tail Split',
    badge: 'SPL',
    color: '#FF9EED',
    desc: 'Splits mid-flight into 2 angled bolts (+1/stack, 58% dmg, 0.5 proc coeff).',
  },
];

// All 8 Stackable Shape Modifiers (3 Common / 3 Uncommon / 2 Rare)
export const SHAPE_MODIFIERS = [
  {
    id: 'chrysanthemum',
    name: 'Chrysanthemum',
    badge: 'CHR',
    color: '#FF2ECC',
    desc: '+22% RING radius & +35% RING status potency/duration per stack.',
  },
  {
    id: 'weeping_willow',
    name: 'Weeping Willow',
    badge: 'WIL',
    color: '#FFB703',
    desc: 'Slow-falling lingering embers burn ground for 2.5s.',
  },
  {
    id: 'crossette',
    name: 'Crossette',
    badge: 'CRS',
    color: '#FF3B4E',
    desc: 'Splits into 4 sub-projectiles (+2/stack, max depth 3).',
  },
  {
    id: 'starburst',
    name: 'Starburst',
    badge: 'STR',
    color: '#00F5D4',
    desc: 'Fires 4 piercing neon rays (+ cross; +X diagonal at x2).',
  },
  {
    id: 'crackle_cluster',
    name: 'Crackle Cluster',
    badge: 'CRK',
    color: '#B5FF2B',
    desc: '3 staggered micro-explosions (+1/stack) with white flashes.',
  },
  {
    id: 'saturn_ring',
    name: 'Saturn Ring',
    badge: 'SAT',
    color: '#FFD470',
    desc: 'Hollow expanding shockwave ring scorches (45% core dmg) & pushes foes back.',
  },
  {
    id: 'roman_fountain',
    name: 'Roman Fountain',
    badge: 'FNT',
    color: '#FF9E44',
    desc: 'Sprays 5 short arcing ember bursts (+2/stack, 25% core dmg, 0.35 proc coeff).',
  },
  {
    id: 'singularity_shell',
    name: 'Singularity Shell',
    badge: 'SNG',
    color: '#A56EFF',
    desc: '0.55s violet gravity core pulls foes tightly together before imploding (60% core dmg).',
  },
];
