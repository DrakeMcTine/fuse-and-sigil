// 6 Interactive HD-2D Biomes + Deterministic Seed Rotation + Loop 2+ Eclipse (Milestone 4A).
// Zero DOM dependencies so it runs identically in browser and Node.js automated verification.

import {
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  PORTAL_X,
  PORTAL_Y,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Y,
  TILE_SIZE,
  ARENA_X,
  ARENA_Y,
  ARENA_COLS,
  ARENA_ROWS,
  NORTH_WALL_ROWS,
} from './constants.js';
import { createRNGFromRawKey } from './rng.js';

export const BIOME_ORDER = [
  'palace_courtyard',
  'sunken_gardens',
  'powder_arsenal',
  'prism_observatory',
  'frozen_rooftops',
  'cinder_foundry',
];

export const BIOME_DEFS = {
  palace_courtyard: {
    id: 'palace_courtyard',
    index: 1,
    code: 'B1',
    name: 'PALACE COURTYARD',
    shortName: 'COURTYARD',
    accent: '#ffd45e',
    motePalette: ['#ffd88a', '#ff9860', '#a9c4ff', '#ffe9a8'],
    eclipseMotePalette: ['#ff6e7f', '#d94dff', '#ffbd69', '#8a5cff'],
    lanternPalette: ['#ff5252', '#ffb347', '#ffe042'],
    floorBase: '#1b2038',
    wallTint: '#252c4d',
    mechanic: 'Paper Lantern Stands burst into bonus mini-fireworks when struck.',
  },
  sunken_gardens: {
    id: 'sunken_gardens',
    index: 2,
    code: 'B2',
    name: 'SUNKEN GARDENS',
    shortName: 'GARDENS',
    accent: '#4dff9b',
    motePalette: ['#6eff9e', '#b8ff7a', '#4df0ff', '#d8ffd1'],
    eclipseMotePalette: ['#52ffbd', '#d44dff', '#7a9dff', '#ff70a6'],
    lanternPalette: ['#5effa3', '#a6ff4d', '#ffd45e'],
    floorBase: '#142428',
    wallTint: '#1c3330',
    mechanic: 'Water pools extinguish fire & conduct Yellow/Static lightning!',
  },
  powder_arsenal: {
    id: 'powder_arsenal',
    index: 3,
    code: 'B3',
    name: 'POWDER ARSENAL',
    shortName: 'ARSENAL',
    accent: '#ff8c24',
    motePalette: ['#ff9d42', '#ffd46e', '#ff6438', '#c4b8a8'],
    eclipseMotePalette: ['#ff4769', '#ff9e2c', '#d147ff', '#ff7043'],
    lanternPalette: ['#ff6a33', '#ffa62b', '#ff4747'],
    floorBase: '#241a16',
    wallTint: '#2e211c',
    mechanic: 'Oil ignites in roaring flames; Barrels chain-detonate!',
  },
  prism_observatory: {
    id: 'prism_observatory',
    index: 4,
    code: 'B4',
    name: 'PRISM OBSERVATORY',
    shortName: 'OBSERVATORY',
    accent: '#5ce1ff',
    motePalette: ['#85e8ff', '#d4a8ff', '#fff2b8', '#ffffff'],
    eclipseMotePalette: ['#ff66e5', '#5cf2ff', '#b87dff', '#ff96c8'],
    lanternPalette: ['#5ce1ff', '#b87dff', '#ffe07d'],
    floorBase: '#111124',
    wallTint: '#1b1938',
    mechanic: 'Floating Prism Crystals reflect & split shots into +1 bonus bolt!',
  },
  frozen_rooftops: {
    id: 'frozen_rooftops',
    index: 5,
    code: 'B5',
    name: 'FROZEN ROOFTOPS',
    shortName: 'ROOFTOPS',
    accent: '#90e0ff',
    motePalette: ['#cceeff', '#ffffff', '#8ad8ff', '#b8d4ff'],
    eclipseMotePalette: ['#a8c8ff', '#e58aff', '#75d8ff', '#ff7aa2'],
    lanternPalette: ['#70d6ff', '#c2f0ff', '#ffb36b'],
    floorBase: '#18243a',
    wallTint: '#22324f',
    mechanic: 'Slick ice inertia; shove foes off open parapet gaps for instant kills!',
  },
  cinder_foundry: {
    id: 'cinder_foundry',
    index: 6,
    code: 'B6',
    name: 'CINDER FOUNDRY',
    shortName: 'FOUNDRY',
    accent: '#ff5e3a',
    motePalette: ['#ff7a33', '#ffd24d', '#ff4733', '#ffaa5e'],
    eclipseMotePalette: ['#ff2e63', '#ff8c24', '#c44dff', '#ffe066'],
    lanternPalette: ['#ff5722', '#ff9800', '#ff3b3b'],
    floorBase: '#1c1518',
    wallTint: '#2b2024',
    mechanic: 'Cycling Thermal Grates burn foes; Dash across active grates to OVERCHARGE Active CD!',
  },
};

export function getBiomeDef(biomeId) {
  return BIOME_DEFS[biomeId] || BIOME_DEFS.palace_courtyard;
}

// Deterministic biome rotation per seed:
// Rooms 1–5 are ALWAYS Palace Courtyard; Rooms 6–30 shuffle the remaining 5 biomes.
export function getBiomeSequence(runSeed) {
  const rng = createRNGFromRawKey(`${runSeed}::BIOME_ORDER`, runSeed);
  const rest = BIOME_ORDER.slice(1);
  // Fisher-Yates shuffle
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = rest[i];
    rest[i] = rest[j];
    rest[j] = tmp;
  }
  return ['palace_courtyard', ...rest];
}

export function getBiomeForRoom(roomIndex, runSeed, forceEclipse = false) {
  const safeRoom = Math.max(1, roomIndex | 0);
  const seq = getBiomeSequence(runSeed || 'SIGIL-4821');
  const loop = Math.floor((safeRoom - 1) / 30) + 1;
  const isEclipse = Boolean(forceEclipse || loop >= 2);
  const slot = Math.floor(((safeRoom - 1) % 30) / 5); // 0..5
  const biomeId = seq[slot] || 'palace_courtyard';
  return {
    biomeId,
    biome: BIOME_DEFS[biomeId],
    loop: isEclipse && loop < 2 ? 2 : loop,
    isEclipse,
    sequence: seq,
  };
}

// Helper: check clearance from player spawn, exit portal, and pillars
function isClearOfProps(x, y, rad, pillars, existing = [], minSep = 26) {
  if (x - rad < FLOOR_MIN_X + 10 || x + rad > FLOOR_MAX_X - 10) return false;
  if (y - rad < FLOOR_MIN_Y + 12 || y + rad > FLOOR_MAX_Y - 12) return false;
  if (Math.hypot(x - PLAYER_SPAWN_X, y - PLAYER_SPAWN_Y) < 52 + rad) return false;
  if (Math.hypot(x - PORTAL_X, y - PORTAL_Y) < 56 + rad) return false;
  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i];
    const cx = Math.max(p.x, Math.min(x, p.x + p.w));
    const cy = Math.max(p.y, Math.min(y, p.y + p.h));
    if (Math.hypot(x - cx, y - cy) < rad + 10) return false;
  }
  for (let i = 0; i < existing.length; i++) {
    const o = existing[i];
    const or = o.rx || o.radius || 18;
    if (Math.hypot(x - o.x, y - o.y) < rad + or + minSep) return false;
  }
  return true;
}

function findFeatureSpot(rng, rad, pillars, existing, minSep = 26) {
  for (let a = 0; a < 50; a++) {
    const x = rng.range(FLOOR_MIN_X + rad + 22, FLOOR_MAX_X - rad - 22);
    const y = rng.range(FLOOR_MIN_Y + rad + 22, FLOOR_MAX_Y - rad - 22);
    if (isClearOfProps(x, y, rad, pillars, existing, minSep)) return { x, y };
  }
  return null;
}

export function pointInEllipse(px, py, ex, ey, rx, ry) {
  if (rx <= 0 || ry <= 0) return false;
  const dx = (px - ex) / rx;
  const dy = (py - ey) / ry;
  return dx * dx + dy * dy <= 1.0;
}

export function pointInRectArea(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// Generate deterministic interactive props & hazards for each biome
export function generateBiomeFeatures(biomeId, roomRng, pillars, roomIndex) {
  const features = {
    lanternStands: [], // palace_courtyard: 2–4 breakable paper lantern stands
    waterPools: [],    // sunken_gardens: 2–3 conductive water pools
    oilPuddles: [],    // powder_arsenal: 2–3 ignitable oil puddles
    powderBarrels: [], // powder_arsenal: 3–5 chain-detonating barrels
    icePatches: [],    // frozen_rooftops: 2–3 slick ice patches
    edgeGaps: [],      // frozen_rooftops: 2–3 open abyssal edge gaps on W/E/S walls
    thermalGrates: [], // cinder_foundry: 3–4 cycling thermal grates
  };

  if (biomeId === 'palace_courtyard') {
    const count = roomRng.int(4, 6);
    for (let i = 0; i < count; i++) {
      const spot = findFeatureSpot(roomRng, 12, pillars, features.lanternStands, 72);
      if (!spot) break;
      features.lanternStands.push({
        id: i,
        x: spot.x,
        y: spot.y,
        radius: 10,
        alive: true,
        color: roomRng.pick(['#ff5252', '#ffb347', '#ffe042']),
        phase: roomRng.range(0, Math.PI * 2),
      });
    }
  } else if (biomeId === 'sunken_gardens') {
    const count = roomRng.int(3, 4);
    for (let i = 0; i < count; i++) {
      const rx = roomRng.range(56, 80);
      const ry = roomRng.range(34, 48);
      const spot = findFeatureSpot(roomRng, rx * 0.72, pillars, features.waterPools, 34);
      if (!spot) continue;
      // Check overlap with pillars softly — water pools can wrap under edges nicely
      const lilyCount = roomRng.int(2, 5);
      const lilies = [];
      for (let l = 0; l < lilyCount; l++) {
        const a = roomRng.range(0, Math.PI * 2);
        const d = roomRng.range(0.18, 0.65);
        lilies.push({
          dx: Math.cos(a) * rx * d,
          dy: Math.sin(a) * ry * d,
          r: roomRng.range(5, 8.5),
          angle: roomRng.range(0, Math.PI * 2),
          hasFlower: l === 0 && roomRng.chance(0.55),
        });
      }
      features.waterPools.push({
        id: i,
        x: spot.x,
        y: spot.y,
        rx,
        ry,
        electrifiedTimer: 0,
        shockTickTimer: 0,
        lilies,
        phase: roomRng.range(0, Math.PI * 2),
      });
    }
  } else if (biomeId === 'powder_arsenal') {
    const oilCount = roomRng.int(3, 4);
    for (let i = 0; i < oilCount; i++) {
      const rx = roomRng.range(52, 72);
      const ry = roomRng.range(30, 42);
      const spot = findFeatureSpot(roomRng, rx * 0.68, pillars, features.oilPuddles, 32);
      if (!spot) continue;
      features.oilPuddles.push({
        id: i,
        x: spot.x,
        y: spot.y,
        rx,
        ry,
        ignitedTimer: 0,
        tickTimer: 0,
        phase: roomRng.range(0, Math.PI * 2),
      });
    }
    const barrelCount = roomRng.int(5, 7);
    for (let i = 0; i < barrelCount; i++) {
      let spot = null;
      // Place barrels close to oil puddles for rewarding chain reactions!
      if (i < features.oilPuddles.length) {
        const oil = features.oilPuddles[i];
        const a = roomRng.range(0, Math.PI * 2);
        const bx = Math.max(FLOOR_MIN_X + 26, Math.min(FLOOR_MAX_X - 26, oil.x + Math.cos(a) * (oil.rx * 0.78)));
        const by = Math.max(FLOOR_MIN_Y + 26, Math.min(FLOOR_MAX_Y - 26, oil.y + Math.sin(a) * (oil.ry * 0.78)));
        if (isClearOfProps(bx, by, 12, pillars, features.powderBarrels, 24)) {
          spot = { x: bx, y: by };
        }
      }
      if (!spot) spot = findFeatureSpot(roomRng, 12, pillars, features.powderBarrels, 40);
      if (!spot) continue;
      features.powderBarrels.push({
        id: i,
        x: spot.x,
        y: spot.y,
        radius: 10,
        alive: true,
        fuseFlash: 0,
      });
    }
  } else if (biomeId === 'frozen_rooftops') {
    const iceCount = roomRng.int(3, 4);
    for (let i = 0; i < iceCount; i++) {
      const rx = roomRng.range(62, 86);
      const ry = roomRng.range(36, 52);
      const spot = findFeatureSpot(roomRng, rx * 0.65, pillars, features.icePatches, 30);
      if (!spot) continue;
      features.icePatches.push({
        id: i,
        x: spot.x,
        y: spot.y,
        rx,
        ry,
        phase: roomRng.range(0, Math.PI * 2),
      });
    }
    // 2–3 Open Abyssal Edge Gaps derived proportionally from FLOOR_MIN/MAX_X/Y (zero hardcoded coords!)
    const floorW = FLOOR_MAX_X - FLOOR_MIN_X;
    const floorH = FLOOR_MAX_Y - FLOOR_MIN_Y;
    const sideGapH = Math.round(floorH * 0.19);
    const southGapW = Math.round(floorW * 0.12);
    const gapCount = roomRng.int(2, 3);
    const candidates = [
      { side: 'west',  x: FLOOR_MIN_X - 20, y: Math.round(FLOOR_MIN_Y + floorH * 0.20), w: 22, h: sideGapH },
      { side: 'east',  x: FLOOR_MAX_X - 2,  y: Math.round(FLOOR_MIN_Y + floorH * 0.20), w: 22, h: sideGapH },
      { side: 'west',  x: FLOOR_MIN_X - 20, y: Math.round(FLOOR_MIN_Y + floorH * 0.60), w: 22, h: sideGapH },
      { side: 'east',  x: FLOOR_MAX_X - 2,  y: Math.round(FLOOR_MIN_Y + floorH * 0.60), w: 22, h: sideGapH },
      { side: 'south', x: Math.round(FLOOR_MIN_X + floorW * 0.18), y: FLOOR_MAX_Y - 2, w: southGapW, h: 22 },
      { side: 'south', x: Math.round(FLOOR_MAX_X - floorW * 0.18 - southGapW), y: FLOOR_MAX_Y - 2, w: southGapW, h: 22 },
    ];
    // Deterministic shuffle
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(roomRng.next() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }
    for (let i = 0; i < gapCount && i < candidates.length; i++) {
      features.edgeGaps.push({ id: i, ...candidates[i] });
    }
  } else if (biomeId === 'cinder_foundry') {
    const count = roomRng.int(5, 6);
    for (let i = 0; i < count; i++) {
      const w = 68;
      const h = 48;
      const spot = findFeatureSpot(roomRng, 40, pillars, features.thermalGrates, 42);
      if (!spot) continue;
      // Cycle: 4.0s dormant -> 1.4s warning -> 2.6s active (total 8.0s)
      features.thermalGrates.push({
        id: i,
        x: spot.x - w / 2,
        y: spot.y - h / 2,
        cx: spot.x,
        cy: spot.y,
        w,
        h,
        radius: 38,
        cycleTimer: (i * 1.4 + roomIndex * 0.7) % 8.0,
        state: 'dormant', // 'dormant' | 'warning' | 'active'
        tickTimer: 0,
      });
    }
  }

  return features;
}

// Helper for thermal grate cycle state (4.0s dormant -> 1.4s warning -> 2.6s active)
export function getThermalGrateState(cycleTimer) {
  const t = ((cycleTimer % 8.0) + 8.0) % 8.0;
  if (t < 4.0) return 'dormant';
  if (t < 5.4) return 'warning';
  return 'active';
}

export function isPointInWater(arena, x, y) {
  if (!arena || !arena.features || !arena.features.waterPools) return null;
  const pools = arena.features.waterPools;
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i];
    if (pointInEllipse(x, y, p.x, p.y, p.rx, p.ry)) return p;
  }
  return null;
}

export function isPointInOil(arena, x, y) {
  if (!arena || !arena.features || !arena.features.oilPuddles) return null;
  const puddles = arena.features.oilPuddles;
  for (let i = 0; i < puddles.length; i++) {
    const p = puddles[i];
    if (pointInEllipse(x, y, p.x, p.y, p.rx, p.ry)) return p;
  }
  return null;
}

export function isPointOnIce(arena, x, y) {
  if (!arena || !arena.features || !arena.features.icePatches) return false;
  const patches = arena.features.icePatches;
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    if (pointInEllipse(x, y, p.x, p.y, p.rx, p.ry)) return true;
  }
  return false;
}

export function getEdgeGapAt(arena, x, y, radius = 0) {
  if (!arena || !arena.features || !arena.features.edgeGaps) return null;
  const gaps = arena.features.edgeGaps;
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    if (g.side === 'west' && x - radius <= FLOOR_MIN_X + 2 && y >= g.y + 4 && y <= g.y + g.h - 4) return g;
    if (g.side === 'east' && x + radius >= FLOOR_MAX_X - 2 && y >= g.y + 4 && y <= g.y + g.h - 4) return g;
    if (g.side === 'south' && y + radius >= FLOOR_MAX_Y - 2 && x >= g.x + 4 && x <= g.x + g.w - 4) return g;
  }
  return null;
}

export function isOnActiveThermalGrate(arena, x, y) {
  if (!arena || !arena.features || !arena.features.thermalGrates) return null;
  const grates = arena.features.thermalGrates;
  for (let i = 0; i < grates.length; i++) {
    const g = grates[i];
    if (g.state === 'active' && pointInRectArea(x, y, g)) return g;
  }
  return null;
}

// Re-export geometry constants used by arena/tests
export { ARENA_X, ARENA_Y, ARENA_COLS, ARENA_ROWS, NORTH_WALL_ROWS, TILE_SIZE };
