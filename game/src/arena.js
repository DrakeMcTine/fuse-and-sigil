import {
  ARENA_X,
  ARENA_Y,
  ARENA_COLS,
  ARENA_ROWS,
  NORTH_WALL_ROWS,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  TILE_SIZE,
  COLORS,
  PORTAL_X,
  PORTAL_Y,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Y,
  MAX_AMBIENT_MOTES,
  RENDER_SCALE,
} from './constants.js';

import {
  getBiomeForRoom,
  getBiomeDef,
  generateBiomeFeatures,
  getEdgeGapAt,
} from './biomes.js';

// Symmetric / balanced tactical pillar patterns inside 48x29 interior (cols [2..45], rows [4..24]).
// Generous flanking lanes, courtyard wings, center cover rings & alcoves; always keeps
// top-center Exit Portal (col 24, row 3) and bottom-center Player Spawn (col 24, row 24) clear.
const PILLAR_PATTERNS = [
  // Courtyard Wings (4)
  [
    [12, 10],
    [35, 10],
    [12, 19],
    [35, 19],
  ],
  // Center Cover Ring (4)
  [
    [18, 11],
    [29, 11],
    [18, 18],
    [29, 18],
  ],
  // Diagonal Lanes (6)
  [
    [11, 9],
    [36, 9],
    [19, 14],
    [28, 14],
    [11, 20],
    [36, 20],
  ],
  // Flanking Alcoves (6)
  [
    [9, 11],
    [9, 18],
    [38, 11],
    [38, 18],
    [20, 9],
    [27, 9],
  ],
  // Grand Colonnade (6)
  [
    [10, 8],
    [37, 8],
    [15, 14],
    [32, 14],
    [10, 21],
    [37, 21],
  ],
  // Royal Crossway (6)
  [
    [14, 9],
    [33, 9],
    [23, 14],
    [10, 16],
    [37, 16],
    [16, 21],
  ],
  // Observatory Octet (8 — trimmed to 7 for Prism Crystals!)
  [
    [10, 9],
    [37, 9],
    [19, 11],
    [28, 11],
    [12, 17],
    [35, 17],
    [23, 19],
  ],
];

function isInSafeZone(col, row) {
  const cx = ARENA_X + col * TILE_SIZE + TILE_SIZE / 2;
  const cy = ARENA_Y + row * TILE_SIZE + TILE_SIZE / 2;
  const distSpawn = Math.hypot(cx - PLAYER_SPAWN_X, cy - PLAYER_SPAWN_Y);
  const distPortal = Math.hypot(cx - PORTAL_X, cy - PORTAL_Y);
  return distSpawn < 74 || distPortal < 82;
}

export function generateArena(runRng, roomIndex, opts = {}) {
  const roomRng = runRng.deriveSeed(roomIndex, 'ARENA');
  const resolved = getBiomeForRoom(roomIndex, runRng.seed, Boolean(opts.forceEclipse));
  const biomeId = opts.forceBiomeId || resolved.biomeId;
  const biome = getBiomeDef(biomeId);
  const isEclipse = Boolean(opts.forceEclipse !== undefined ? opts.forceEclipse : resolved.isEclipse);
  const loop = isEclipse && resolved.loop < 2 ? 2 : resolved.loop;

  const tiles = [];

  for (let r = 0; r < ARENA_ROWS; r++) {
    const row = [];
    for (let c = 0; c < ARENA_COLS; c++) {
      const isBorder =
        r < NORTH_WALL_ROWS ||
        r === ARENA_ROWS - 1 ||
        c === 0 ||
        c === ARENA_COLS - 1;
      row.push(isBorder ? 1 : 0);
    }
    tiles.push(row);
  }

  // Pick deterministic pillar pattern without immediate repetition
  const patternIndex = (roomRng.int(0, PILLAR_PATTERNS.length - 1) + roomIndex) % PILLAR_PATTERNS.length;
  const pattern = PILLAR_PATTERNS[patternIndex];
  const pillars = [];

  const isPrismBiome = biomeId === 'prism_observatory';
  const maxPillars = isPrismBiome ? Math.min(7, Math.max(5, pattern.length)) : pattern.length;

  for (let i = 0; i < pattern.length && pillars.length < maxPillars; i++) {
    const [c, r] = pattern[i];
    if (c <= 1 || c >= ARENA_COLS - 2 || r <= NORTH_WALL_ROWS || r >= ARENA_ROWS - 4) continue;
    if (isInSafeZone(c, r)) continue;
    tiles[r][c] = 2;
    pillars.push({
      x: ARENA_X + c * TILE_SIZE,
      y: ARENA_Y + r * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      col: c,
      row: r,
      sortY: ARENA_Y + (r + 1) * TILE_SIZE - 2,
      variant: (i + roomIndex) % 3,
      isPrism: isPrismBiome,
      phase: roomRng.range(0, Math.PI * 2),
      flashTimer: 0,
    });
  }

  // Ensure Prism Observatory always has 5–7 well-spaced crystals across the whole 960x580 arena
  if (isPrismBiome && pillars.length < 5) {
    const fallbacks = [[12, 10], [35, 10], [23, 14], [12, 19], [35, 19], [23, 9], [23, 20]];
    for (let i = 0; i < fallbacks.length && pillars.length < 5; i++) {
      const [c, r] = fallbacks[i];
      if (tiles[r][c] !== 0 || isInSafeZone(c, r)) continue;
      tiles[r][c] = 2;
      pillars.push({
        x: ARENA_X + c * TILE_SIZE,
        y: ARENA_Y + r * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        col: c,
        row: r,
        sortY: ARENA_Y + (r + 1) * TILE_SIZE - 2,
        variant: (i + roomIndex) % 3,
        isPrism: true,
        phase: roomRng.range(0, Math.PI * 2),
        flashTimer: 0,
      });
    }
  }

  // Generate biome-exclusive interactive props & hazards
  const features = generateBiomeFeatures(biomeId, roomRng, pillars, roomIndex);

  // Hanging ornate lanterns spaced dynamically along full 960x580 North Wall & side walls
  const lanternPalette = isEclipse ? ['#ff4f79', '#c44dff', '#ffb347'] : biome.lanternPalette;
  const floorW = FLOOR_MAX_X - FLOOR_MIN_X;
  const floorH = FLOOR_MAX_Y - FLOOR_MIN_Y;
  const northXFracs = [0.07, 0.19, 0.31, 0.42, 0.58, 0.69, 0.81, 0.93];
  const sideYFracs = [0.22, 0.50, 0.78];
  const rawLanterns = [];
  for (let i = 0; i < northXFracs.length; i++) {
    rawLanterns.push({
      x: Math.round(FLOOR_MIN_X + floorW * northXFracs[i]),
      y: FLOOR_MIN_Y - 18,
      color: lanternPalette[i % lanternPalette.length],
      phase: roomRng.range(0, Math.PI * 2),
    });
  }
  for (let i = 0; i < sideYFracs.length; i++) {
    const sy = Math.round(FLOOR_MIN_Y + floorH * sideYFracs[i]);
    rawLanterns.push({
      x: FLOOR_MIN_X - 4,
      y: sy,
      color: roomRng.pick(lanternPalette),
      phase: roomRng.range(0, Math.PI * 2),
    });
    rawLanterns.push({
      x: FLOOR_MAX_X + 4,
      y: sy,
      color: roomRng.pick(lanternPalette),
      phase: roomRng.range(0, Math.PI * 2),
    });
  }
  const lanterns = rawLanterns.filter((l) => {
    if (biomeId !== 'frozen_rooftops' || !features.edgeGaps) return true;
    for (let i = 0; i < features.edgeGaps.length; i++) {
      const g = features.edgeGaps[i];
      if (g.side === 'west' && l.x < FLOOR_MIN_X + 20 && l.y >= g.y - 10 && l.y <= g.y + g.h + 10) return false;
      if (g.side === 'east' && l.x > FLOOR_MAX_X - 20 && l.y >= g.y - 10 && l.y <= g.y + g.h + 10) return false;
    }
    return true;
  });

  return {
    roomIndex,
    biomeId,
    biome,
    biomeName: biome.name,
    isEclipse,
    loop,
    motePalette: isEclipse ? biome.eclipseMotePalette : biome.motePalette,
    tiles,
    pillars,
    lanterns,
    features,
    spawnX: PLAYER_SPAWN_X,
    spawnY: PLAYER_SPAWN_Y,
    portalX: PORTAL_X,
    portalY: PORTAL_Y,
  };
}

export function isPointBlocked(arena, x, y, radius = 0) {
  if (
    x - radius < FLOOR_MIN_X ||
    x + radius > FLOOR_MAX_X ||
    y - radius < FLOOR_MIN_Y ||
    y + radius > FLOOR_MAX_Y
  ) {
    return true;
  }
  for (let i = 0; i < arena.pillars.length; i++) {
    const p = arena.pillars[i];
    const cx = Math.max(p.x, Math.min(x, p.x + p.w));
    const cy = Math.max(p.y, Math.min(y, p.y + p.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

export function resolveCircleCollisions(entity, arena, opts = {}) {
  const r = entity.radius;
  const minX = FLOOR_MIN_X + r;
  const maxX = FLOOR_MAX_X - r;
  const minY = FLOOR_MIN_Y + r;
  const maxY = FLOOR_MAX_Y - r;
  const allowGap = Boolean(opts.allowGap && arena.biomeId === 'frozen_rooftops');
  let fellGap = null;

  if (allowGap) {
    fellGap = getEdgeGapAt(arena, entity.x, entity.y, r);
    if (fellGap) {
      return { fellGap };
    }
  }

  if (entity.x < minX) entity.x = minX;
  else if (entity.x > maxX) entity.x = maxX;

  if (entity.y < minY) entity.y = minY;
  else if (entity.y > maxY) entity.y = maxY;

  // Slide smoothly against sculpted courtyard pillars
  for (let i = 0; i < arena.pillars.length; i++) {
    const p = arena.pillars[i];
    const cx = Math.max(p.x, Math.min(entity.x, p.x + p.w));
    const cy = Math.max(p.y, Math.min(entity.y, p.y + p.h));
    const dx = entity.x - cx;
    const dy = entity.y - cy;
    const distSq = dx * dx + dy * dy;

    if (distSq < r * r) {
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = r - dist;
        entity.x += (dx / dist) * overlap;
        entity.y += (dy / dist) * overlap;
      } else {
        const dLeft = Math.abs(entity.x - p.x);
        const dRight = Math.abs(p.x + p.w - entity.x);
        const dTop = Math.abs(entity.y - p.y);
        const dBottom = Math.abs(p.y + p.h - entity.y);
        const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dLeft) entity.x = p.x - r;
        else if (m === dRight) entity.x = p.x + p.w + r;
        else if (m === dTop) entity.y = p.y - r;
        else entity.y = p.y + p.h + r;
      }
    }
  }
  return { fellGap: null };
}

export function getHitPillar(arena, x, y, radius = 0) {
  if (!arena || !arena.pillars) return null;
  for (let i = 0; i < arena.pillars.length; i++) {
    const p = arena.pillars[i];
    const cx = Math.max(p.x, Math.min(x, p.x + p.w));
    const cy = Math.max(p.y, Math.min(y, p.y + p.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < radius * radius) return p;
  }
  return null;
}

export function findValidSpawnPoint(arena, rng, playerX, playerY, minDistFromPlayer = 112) {
  for (let attempt = 0; attempt < 48; attempt++) {
    const col = rng.int(2, ARENA_COLS - 3);
    const row = rng.int(NORTH_WALL_ROWS + 1, ARENA_ROWS - 5);
    if (arena.tiles[row][col] !== 0) continue;
    const x = ARENA_X + col * TILE_SIZE + TILE_SIZE / 2 + rng.range(-4, 4);
    const y = ARENA_Y + row * TILE_SIZE + TILE_SIZE / 2 + rng.range(-4, 4);
    if (Math.hypot(x - playerX, y - playerY) < minDistFromPlayer) continue;
    if (Math.hypot(x - PORTAL_X, y - PORTAL_Y) < 48) continue;
    if (!isPointBlocked(arena, x, y, 12)) return { x, y };
  }
  return { x: PORTAL_X, y: FLOOR_MIN_Y + 46 };
}

// =========================================================================
// Pooled Ambient Drifting Dust Motes & Faint Courtyard Embers (22 motes)
// =========================================================================
export function createAmbientMotes(palette = null) {
  const pal = palette || ['#ffd88a', '#ff9860', '#a9c4ff', '#ffe9a8'];
  return Array.from({ length: MAX_AMBIENT_MOTES }, (_, i) => ({
    x: FLOOR_MIN_X + Math.random() * (FLOOR_MAX_X - FLOOR_MIN_X),
    y: FLOOR_MIN_Y + Math.random() * (FLOOR_MAX_Y - FLOOR_MIN_Y),
    vx: (Math.random() - 0.5) * 9,
    vy: -4 - Math.random() * 7,
    phase: Math.random() * Math.PI * 2,
    size: i % 5 === 0 ? 2.4 : 1.5,
    color: pal[i % pal.length],
    alphaBase: i % 4 === 0 ? 0.55 : 0.34,
  }));
}

export function setAmbientMotePalette(motes, palette) {
  if (!motes || !palette || palette.length === 0) return;
  for (let i = 0; i < motes.length; i++) {
    motes[i].color = palette[i % palette.length];
  }
}

export function updateAmbientMotes(motes, dt) {
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i];
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.y < FLOOR_MIN_Y - 12) {
      m.y = FLOOR_MAX_Y - 2;
      m.x = FLOOR_MIN_X + Math.random() * (FLOOR_MAX_X - FLOOR_MIN_X);
    }
    if (m.x < FLOOR_MIN_X) m.x = FLOOR_MAX_X - 2;
    else if (m.x > FLOOR_MAX_X) m.x = FLOOR_MIN_X + 2;
  }
}

export function drawAmbientMotesHD(ctx, motes, time, ox = 0, oy = 0) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i];
    const driftX = Math.sin(time * 0.9 + m.phase) * 7;
    const twinkle = 0.55 + Math.sin(time * 2.8 + m.phase * 1.7) * 0.45;
    const hx = m.x * RENDER_SCALE + ox + driftX;
    const hy = m.y * RENDER_SCALE + oy;
    ctx.globalAlpha = m.alphaBase * twinkle;
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(hx, hy, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
