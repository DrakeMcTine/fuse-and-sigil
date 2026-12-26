// Native 1280x720 HD-2D Architecture — Option B Expanded Arena (Patch 4D-1):
// - Viewport: 640x360 logical / 1280x720 HD display (fixed RENDER_SCALE = 2!)
// - World Room: 960x580 logical / 1920x1160 pre-baked HD canvas with smooth aim-lead camera
export const VIEWPORT_W = 640;
export const VIEWPORT_H = 360;
export const GAME_WIDTH = VIEWPORT_W;
export const GAME_HEIGHT = VIEWPORT_H;
export const HD_WIDTH = 1280;
export const HD_HEIGHT = 720;
export const RENDER_SCALE = 2; // Fixed constant — NEVER derived from WORLD_W!

export const WORLD_W = 960;
export const WORLD_H = 580;
export const WORLD_HD_W = WORLD_W * RENDER_SCALE; // 1920
export const WORLD_HD_H = WORLD_H * RENDER_SCALE; // 1160

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DELTA = 0.05;
export const HITSTOP_KILL = 0.025;

// Viewport-space HUD safe margins (match HD bars: 48px top, 72px bottom)
export const TOP_HUD_H = 24;
export const BOTTOM_HUD_H = 36;
export const HD_TOP_HUD_H = TOP_HUD_H * RENDER_SCALE; // 48px
export const HD_BOTTOM_HUD_H = BOTTOM_HUD_H * RENDER_SCALE; // 72px

// Expanded Courtyard Grid: 48 cols x 29 rows at 20px = 960x580
export const TILE_SIZE = 20;
export const ARENA_COLS = 48;
export const ARENA_ROWS = 29;
export const ARENA_X = 0;
export const ARENA_Y = 0;
export const ARENA_W = ARENA_COLS * TILE_SIZE; // 960
export const ARENA_H = ARENA_ROWS * TILE_SIZE; // 580

// Tall 3/4 North Wall occupies 3 rows (60px: top margin + 40px masonry face).
// South parapet occupies rows 26..28 (60px: 20px parapet + bottom HUD safe margin).
// East/West walls occupy 1 tile (20px) each.
export const NORTH_WALL_ROWS = 3;
export const SOUTH_WALL_ROWS = 3;
export const FLOOR_MIN_X = ARENA_X + TILE_SIZE; // 20
export const FLOOR_MAX_X = ARENA_X + ARENA_W - TILE_SIZE; // 940
export const FLOOR_MIN_Y = ARENA_Y + NORTH_WALL_ROWS * TILE_SIZE; // 60
export const FLOOR_MAX_Y = ARENA_Y + ARENA_H - SOUTH_WALL_ROWS * TILE_SIZE; // 520

export const PORTAL_X = WORLD_W / 2; // 480
export const PORTAL_Y = FLOOR_MIN_Y; // 60 (bottom edge of tall north wall)
export const PORTAL_W = 54;
export const PORTAL_H = 38;

export const PLAYER_SPAWN_X = WORLD_W / 2; // 480
export const PLAYER_SPAWN_Y = FLOOR_MAX_Y - 38; // 482

// Fixed-size object pool caps (strictly capped for rock-solid 60 FPS)
export const MAX_PARTICLES = 400;
export const MAX_PROJECTILES = 250;
export const MAX_ZONES = 40;
export const MAX_SCORCH = 24;
export const MAX_SCORCHES = MAX_SCORCH;
export const MAX_FLOOR_FLASHES = 24;
export const MAX_SPLATTERS = 56;
export const MAX_FLOATING_TEXTS = 48;
export const MAX_LIGHTNING_ARCS = 24;
export const MAX_LASER_RAYS = 32;
export const MAX_AMBIENT_MOTES = 34;
export const MAX_SPARKS = 60;
export const MAX_HEAL_EMBERS = 32;
export const MAX_TURRETS = 4;
export const MAX_KEGS = 4;
export const MAX_ENEMY_PROJECTILES = 120;
export const MAX_ENEMY_MINES = 18;
export const MAX_FALLING_VFX = 16;

export const COLORS = {
  bg: '#07080f',
  hudBg: '#090b15',
  hudBorder: '#c9a24b',
  hudText: '#eef1ff',
  hudMuted: '#9aa4cc',
  // Hue-shifted nocturnal stone palette (colored dark outlines, never pure black)
  outline: '#0c0e1c',
  floorA: '#171b2f',
  floorB: '#1c2138',
  floorMortar: '#0e1120',
  floorBevel: '#2a3154',
  wallFace: '#1e243d',
  wallFaceAlt: '#232a47',
  wallTop: '#2e3659',
  wallCapHi: '#424d7a',
  wallShadow: '#111426',
  pillarTop: '#3c4670',
  pillarTopHi: '#525e8f',
  pillarFace: '#252c4a',
  pillarFaceDark: '#191e36',
  pillarTrim: '#6371a8',
  red: '#FF3B52',
  yellow: '#FFE042',
  blue: '#39C5FF',
  white: '#FFFFFF',
  gold: '#FFC857',
  amber: '#FF9E3D',
  violet: '#9D6BFF',
};

export const PRIMARY_COLORS = [
  { id: 'red', name: 'Red', hex: COLORS.red, coreHex: '#FF9AA6', darkHex: '#8C172A' },
  { id: 'yellow', name: 'Yellow', hex: COLORS.yellow, coreHex: '#FFF6B0', darkHex: '#946C00' },
  { id: 'blue', name: 'Blue', hex: COLORS.blue, coreHex: '#B3ECFF', darkHex: '#0F5F8F' },
];

export const PRIMARY_BY_ID = {
  red: PRIMARY_COLORS[0],
  yellow: PRIMARY_COLORS[1],
  blue: PRIMARY_COLORS[2],
};

export const BASE_MAGICS = [
  {
    id: 'skyrocket',
    name: 'Skyrocket Wand',
    shortName: 'SKYROCKET',
    style: 'Straight Rocket',
    colorId: 'red',
    pigment: 'R',
    color: COLORS.red,
    desc: 'Punchy ignited rocket with spark tail; detonates hard on impact.',
    fireRate: 0.38,
    speed: 390,
    lifetime: 0.72,
    damage: 38,
    radius: 5,
    blastRadius: 38,
    knockback: 112,
  },
  {
    id: 'romancandle',
    name: 'Roman Candle Staff',
    shortName: 'ROMAN CANDLE',
    style: '3-Bolt Fan Volley',
    colorId: 'yellow',
    pigment: 'Y',
    color: COLORS.yellow,
    desc: 'Fires 3 crackling ember comets in a tight sweeping fan.',
    fireRate: 0.34,
    speed: 340,
    lifetime: 0.56,
    damage: 14,
    radius: 4.2,
    blastRadius: 26,
    spreadRad: 0.21,
    knockback: 80,
  },
  {
    id: 'mortar',
    name: 'Mortar Grimoire',
    shortName: 'MORTAR',
    style: 'Arcing Heavy Shell',
    colorId: 'blue',
    pigment: 'B',
    color: COLORS.blue,
    desc: 'Lobs a high-arc shell over pillars to detonate at your cursor.',
    fireRate: 0.6,
    damage: 42,
    radius: 6,
    blastRadius: 56,
    flightTime: 0.56,
    maxRange: 285,
    arcHeight: 78,
    knockback: 155,
  },
];

// Native 1280x720 coordinates for the editable Seed HTML <input> overlay
export const HD_SEED_INPUT_RECT = { x: 430, y: 176, w: 300, h: 42 };
