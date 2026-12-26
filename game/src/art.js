// Pre-baked Native 1280x720 HD-2D Procedural Art Engine for Fuse & Sigil (Milestone 2.5).
// Generates anti-aliased HD-2D offscreen textures ONCE at startup and bakes each room ONCE on entry.
// ZERO createRadialGradient calls ever happen inside the per-frame render loop!

import {
  HD_WIDTH,
  HD_HEIGHT,
  WORLD_HD_W,
  WORLD_HD_H,
  RENDER_SCALE,
  ARENA_X,
  ARENA_Y,
  ARENA_W,
  ARENA_H,
  ARENA_ROWS,
  ARENA_COLS,
  NORTH_WALL_ROWS,
  SOUTH_WALL_ROWS,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  TILE_SIZE,
  COLORS,
  PORTAL_X,
  PORTAL_Y,
  PRIMARY_BY_ID,
} from './constants.js';
import {
  bakeBiomeRoomCanvas,
  applyEclipseOverlayHD,
  getLanternStandSprite,
  getBarrelSprite,
  getPrismCrystalSprite,
  getEnemyArchetypeSprite,
} from './art_biomes.js';

export {
  getLanternStandSprite,
  getBarrelSprite,
  getPrismCrystalSprite,
  getEnemyArchetypeSprite,
};

const S = RENDER_SCALE; // 2x native HD world density

function makeOffscreen(w, h, smooth = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = smooth;
  return { canvas: c, ctx };
}

function hash2D(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function traceRoundedPoly(ctx, pts, radius = 4) {
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const dx1 = prev.x - curr.x;
    const dy1 = prev.y - curr.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len1 = Math.hypot(dx1, dy1) || 1;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const r = Math.min(radius, len1 * 0.38, len2 * 0.38);
    const sx = curr.x + (dx1 / len1) * r;
    const sy = curr.y + (dy1 / len1) * r;
    const ex = curr.x + (dx2 / len2) * r;
    const ey = curr.y + (dy2 / len2) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
    ctx.quadraticCurveTo(curr.x, curr.y, ex, ey);
  }
  ctx.closePath();
}

// =========================================================================
// 1. CACHED SOFT GLOW SPRITES (128x128 radial gradient map, zero GC per frame)
// =========================================================================
const glowCache = new Map();

export function getGlowSprite(hexColor) {
  const key = String(hexColor || '#ffffff').toLowerCase();
  const cached = glowCache.get(key);
  if (cached) return cached;

  const size = 128;
  const half = size / 2;
  const { canvas, ctx } = makeOffscreen(size, size, true);
  const { r, g, b } = hexToRgb(key);

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(
    0.14,
    `rgba(${Math.min(255, r + 95)}, ${Math.min(255, g + 95)}, ${Math.min(255, b + 95)}, 0.88)`
  );
  grad.addColorStop(0.36, `rgba(${r}, ${g}, ${b}, 0.50)`);
  grad.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, 0.15)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  glowCache.set(key, canvas);
  return canvas;
}

export function drawGlow(ctx, x, y, radius, hexColor, alpha = 1, composite = 'lighter') {
  if (alpha <= 0.005 || radius <= 0.5) return;
  const sprite = getGlowSprite(hexColor);
  const prevComp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalCompositeOperation = composite;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalCompositeOperation = prevComp;
  ctx.globalAlpha = prevAlpha;
}

// =========================================================================
// 2. SUBTLE STONE GRAIN TEXTURE PATTERN (baked once, zero per-frame cost)
// =========================================================================
let cachedGrainCanvas = null;
function getStoneGrainCanvas() {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const size = 128;
  const { canvas, ctx } = makeOffscreen(size, size, true);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = hash2D(x, y, 9103);
      const h2 = hash2D(x >> 1, y >> 1, 4421);
      const val = h * 0.55 + h2 * 0.45;
      const idx = (y * size + x) * 4;
      if (val > 0.56) {
        data[idx] = 200;
        data[idx + 1] = 212;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round((val - 0.56) * 32);
      } else if (val < 0.44) {
        data[idx] = 6;
        data[idx + 1] = 8;
        data[idx + 2] = 18;
        data[idx + 3] = Math.round((0.44 - val) * 42);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedGrainCanvas = canvas;
  return canvas;
}

// =========================================================================
// 3. SCULPTED HD STONE COLUMNS (64x96 native HD cached sprite, Y-sorted)
// =========================================================================
const pillarCache = new Map();

export function getPillarSprite(variant = 0) {
  const key = variant % 3;
  if (pillarCache.has(key)) return pillarCache.get(key);

  // Native 64x96 sprite anchored onto a 40x40 HD (20x20 logical) collision footprint:
  // offset (-12, -52) seats the stepped plinth cleanly over (pillar.x*2, pillar.y*2)
  const { canvas, ctx } = makeOffscreen(64, 96, true);
  const outline = '#090c1a';

  // Helper for rounded rect
  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };

  // --- A. Grounded Multi-Tiered Square Plinth Base (y = 66..93) ---
  // Bottom wide plinth slab
  rr(4, 79, 56, 14, 2.5);
  ctx.fillStyle = outline;
  ctx.fill();

  const plinthGrad1 = ctx.createLinearGradient(5, 80, 58, 92);
  plinthGrad1.addColorStop(0, '#5a68a0');
  plinthGrad1.addColorStop(0.28, '#3a446e');
  plinthGrad1.addColorStop(0.75, '#232a48');
  plinthGrad1.addColorStop(1, '#161a30');
  rr(5.5, 80.5, 53, 11, 1.5);
  ctx.fillStyle = plinthGrad1;
  ctx.fill();

  // Lit top bevel on lower plinth
  ctx.strokeStyle = 'rgba(176, 196, 255, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(6.5, 81.2);
  ctx.lineTo(54, 81.2);
  ctx.stroke();

  // Under-shadow lip on plinth base
  ctx.fillStyle = 'rgba(8, 10, 22, 0.65)';
  ctx.fillRect(6, 89.2, 52, 2.2);

  // Upper stepped plinth molding
  rr(9, 71, 46, 10, 2);
  ctx.fillStyle = outline;
  ctx.fill();

  const plinthGrad2 = ctx.createLinearGradient(10, 72, 53, 80);
  plinthGrad2.addColorStop(0, '#6a7bb5');
  plinthGrad2.addColorStop(0.32, '#434f80');
  plinthGrad2.addColorStop(0.78, '#283052');
  plinthGrad2.addColorStop(1, '#1a2038');
  rr(10.5, 72.5, 43, 7, 1.2);
  ctx.fillStyle = plinthGrad2;
  ctx.fill();

  ctx.strokeStyle = 'rgba(200, 214, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(11.5, 73.2);
  ctx.lineTo(50, 73.2);
  ctx.stroke();

  // Sculpted cylindrical torus ring at shaft foot
  rr(12.5, 65, 39, 8.5, 4);
  ctx.fillStyle = outline;
  ctx.fill();
  const torusGrad = ctx.createLinearGradient(13, 0, 51, 0);
  torusGrad.addColorStop(0, '#2a3254');
  torusGrad.addColorStop(0.24, '#7d8ec9');
  torusGrad.addColorStop(0.45, '#596799');
  torusGrad.addColorStop(0.78, '#242b48');
  torusGrad.addColorStop(1, '#313b61');
  rr(14, 66.5, 36, 5.5, 2.8);
  ctx.fillStyle = torusGrad;
  ctx.fill();

  // --- B. Smooth Cylindrical Fluted Marble/Slate Shaft (y = 26..66) ---
  const sx = 14.5;
  const sw = 35;
  const sy = 26;
  const sh = 41;

  // Outline silhouette with subtle classical entasis taper
  ctx.beginPath();
  ctx.moveTo(sx - 1.5, sy);
  ctx.lineTo(sx + sw + 1.5, sy);
  ctx.quadraticCurveTo(sx + sw + 2.8, sy + sh * 0.55, sx + sw + 1.8, sy + sh);
  ctx.lineTo(sx - 1.8, sy + sh);
  ctx.quadraticCurveTo(sx - 2.8, sy + sh * 0.55, sx - 1.5, sy);
  ctx.closePath();
  ctx.fillStyle = outline;
  ctx.fill();

  // Clip shaft body for smooth gradients, flutes & weather chips
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + sw, sy);
  ctx.quadraticCurveTo(sx + sw + 1.2, sy + sh * 0.55, sx + sw + 0.3, sy + sh);
  ctx.lineTo(sx - 0.3, sy + sh);
  ctx.quadraticCurveTo(sx - 1.2, sy + sh * 0.55, sx, sy);
  ctx.closePath();
  ctx.clip();

  // Rich cylindrical key-light shading (top-left warm-slate + deep indigo core + cool moon rim)
  const cylGrad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
  cylGrad.addColorStop(0.0, '#2c355c');
  cylGrad.addColorStop(0.18, '#6a7bb5');
  cylGrad.addColorStop(0.32, '#8b9cd6');
  cylGrad.addColorStop(0.48, '#556396');
  cylGrad.addColorStop(0.72, '#2a3254');
  cylGrad.addColorStop(0.88, '#1a2038');
  cylGrad.addColorStop(1.0, '#36426e'); // cool moon bounce rim
  ctx.fillStyle = cylGrad;
  ctx.fillRect(sx - 2, sy, sw + 4, sh);

  // 6 Crisp vertical carved flutes with recessed shadow + sunlit ridge edge
  const fluteCount = 6;
  for (let i = 0; i < fluteCount; i++) {
    const fx = sx + 2.5 + (i * (sw - 5)) / (fluteCount - 0.2);
    const fw = 3.2;
    const fGrad = ctx.createLinearGradient(fx, 0, fx + fw, 0);
    fGrad.addColorStop(0.0, 'rgba(12, 15, 32, 0.52)');
    fGrad.addColorStop(0.45, 'rgba(20, 25, 48, 0.22)');
    fGrad.addColorStop(0.78, 'rgba(190, 208, 255, 0.16)');
    fGrad.addColorStop(1.0, 'rgba(12, 15, 32, 0.35)');
    ctx.fillStyle = fGrad;
    ctx.fillRect(fx, sy + 2, fw, sh - 4);
  }

  // Deep ambient shadow beneath the overhanging capital
  const underCapAO = ctx.createLinearGradient(0, sy, 0, sy + 12);
  underCapAO.addColorStop(0, 'rgba(8, 10, 22, 0.72)');
  underCapAO.addColorStop(1, 'rgba(8, 10, 22, 0)');
  ctx.fillStyle = underCapAO;
  ctx.fillRect(sx - 2, sy, sw + 4, 12);

  // Subtle vertical contact shadow near plinth torus
  const lowerAO = ctx.createLinearGradient(0, sy + sh - 8, 0, sy + sh);
  lowerAO.addColorStop(0, 'rgba(8, 10, 22, 0)');
  lowerAO.addColorStop(1, 'rgba(8, 10, 22, 0.48)');
  ctx.fillStyle = lowerAO;
  ctx.fillRect(sx - 2, sy + sh - 8, sw + 4, 8);

  // Engraved subtle weathered cracks per variant
  ctx.strokeStyle = 'rgba(10, 12, 26, 0.78)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (key === 0) {
    ctx.moveTo(21, 51);
    ctx.lineTo(25, 53.5);
    ctx.lineTo(27, 58);
    ctx.moveTo(41, 35);
    ctx.lineTo(38.5, 39);
  } else if (key === 1) {
    ctx.moveTo(36, 36);
    ctx.lineTo(41, 38.5);
    ctx.lineTo(39, 44);
    ctx.moveTo(19, 55);
    ctx.lineTo(22.5, 59);
  } else {
    ctx.moveTo(17, 58);
    ctx.lineTo(24, 56.5);
    ctx.lineTo(27, 60.5);
    ctx.moveTo(38, 46);
    ctx.lineTo(42, 49);
    ctx.lineTo(40.5, 54);
  }
  ctx.stroke();

  // Subtle sunlit chip highlight beside crack
  ctx.strokeStyle = 'rgba(195, 212, 255, 0.30)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (key === 0) {
    ctx.moveTo(20.5, 50.2);
    ctx.lineTo(24.5, 52.5);
  } else if (key === 1) {
    ctx.moveTo(35.8, 35);
    ctx.lineTo(40.5, 37.4);
  } else {
    ctx.moveTo(17, 57);
    ctx.lineTo(23.5, 55.6);
  }
  ctx.stroke();

  ctx.restore();

  // Engraved Bronze/Gold Mid-Collar Band (signature HD-2D accent!)
  const collarY = 44.5;
  rr(12.5, collarY - 1, 39, 6.2, 2.5);
  ctx.fillStyle = outline;
  ctx.fill();
  const bronzeGrad = ctx.createLinearGradient(13, 0, 51, 0);
  bronzeGrad.addColorStop(0.0, '#6e4e1c');
  bronzeGrad.addColorStop(0.24, '#e6b84c');
  bronzeGrad.addColorStop(0.38, '#fff0ad');
  bronzeGrad.addColorStop(0.62, '#c78e2c');
  bronzeGrad.addColorStop(0.88, '#543912');
  bronzeGrad.addColorStop(1.0, '#9c7128');
  rr(13.8, collarY + 0.2, 36.4, 3.8, 1.8);
  ctx.fillStyle = bronzeGrad;
  ctx.fill();
  // tiny carved bronze rivets
  ctx.fillStyle = '#3b260b';
  for (let rx = 19; rx <= 45; rx += 8.6) {
    ctx.beginPath();
    ctx.arc(rx, collarY + 2.1, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Upper gold astragal ring directly beneath capital
  const astY = 26;
  rr(13, astY - 1, 38, 4.6, 2);
  ctx.fillStyle = outline;
  ctx.fill();
  rr(14, astY, 36, 2.6, 1.2);
  ctx.fillStyle = bronzeGrad;
  ctx.fill();

  // --- C. Ornate Overhanging Stepped Capital (y = 2..26) ---
  // Flared echinus necking molding
  ctx.beginPath();
  ctx.moveTo(8, 16.5);
  ctx.lineTo(56, 16.5);
  ctx.quadraticCurveTo(53.5, 24.5, 49.5, 26.5);
  ctx.lineTo(14.5, 26.5);
  ctx.quadraticCurveTo(10.5, 24.5, 8, 16.5);
  ctx.closePath();
  ctx.fillStyle = outline;
  ctx.fill();

  const echGrad = ctx.createLinearGradient(9, 17, 55, 26);
  echGrad.addColorStop(0.0, '#788ac7');
  echGrad.addColorStop(0.32, '#4d5c94');
  echGrad.addColorStop(0.76, '#262d4d');
  echGrad.addColorStop(1.0, '#181c33');
  ctx.beginPath();
  ctx.moveTo(10, 17.8);
  ctx.lineTo(54, 17.8);
  ctx.quadraticCurveTo(52, 23.6, 48.2, 25.2);
  ctx.lineTo(15.8, 25.2);
  ctx.quadraticCurveTo(12, 23.6, 10, 17.8);
  ctx.closePath();
  ctx.fillStyle = echGrad;
  ctx.fill();

  // Carved dentils along echinus
  for (let dx = 14; dx <= 46; dx += 8) {
    ctx.fillStyle = 'rgba(10, 12, 28, 0.55)';
    ctx.fillRect(dx, 19.5, 3.8, 4.2);
    ctx.fillStyle = 'rgba(182, 200, 255, 0.2)';
    ctx.fillRect(dx - 1, 19.5, 1, 3.6);
  }

  // Overhanging wide beveled square abacus slab
  rr(2.5, 2.5, 59, 17, 2.5);
  ctx.fillStyle = outline;
  ctx.fill();

  // Abacus top face
  const topGrad = ctx.createLinearGradient(4, 3, 59, 14);
  topGrad.addColorStop(0.0, '#7f91cf');
  topGrad.addColorStop(0.38, '#55649e');
  topGrad.addColorStop(0.85, '#343e69');
  topGrad.addColorStop(1.0, '#232a47');
  rr(4, 4, 56, 10.5, 1.5);
  ctx.fillStyle = topGrad;
  ctx.fill();

  // Abacus vertical front face
  const frontGrad = ctx.createLinearGradient(4, 13, 60, 18);
  frontGrad.addColorStop(0.0, '#445185');
  frontGrad.addColorStop(0.5, '#2b3459');
  frontGrad.addColorStop(1.0, '#191f38');
  ctx.fillStyle = frontGrad;
  ctx.fillRect(4, 13.5, 56, 4.6);

  // Crisp top-left bevel highlight
  ctx.strokeStyle = 'rgba(218, 228, 255, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(5.5, 4.8);
  ctx.lineTo(58.5, 4.8);
  ctx.moveTo(5.2, 4.8);
  ctx.lineTo(5.2, 13.5);
  ctx.stroke();

  // Mid-edge bevel divider line
  ctx.strokeStyle = 'rgba(182, 198, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(4, 13.5);
  ctx.lineTo(60, 13.5);
  ctx.stroke();

  // Warm gold corner accents + center crest stud on abacus front
  const studs = [
    { x: 9, y: 10.2, w: 6, h: 4 },
    { x: 28, y: 10.2, w: 8, h: 4 },
    { x: 49, y: 10.2, w: 6, h: 4 },
  ];
  for (const st of studs) {
    ctx.fillStyle = '#191206';
    rr(st.x - 0.8, st.y - 0.8, st.w + 1.6, st.h + 1.6, 1.2);
    ctx.fill();
    const sg = ctx.createLinearGradient(st.x, st.y, st.x, st.y + st.h);
    sg.addColorStop(0, '#fff0b3');
    sg.addColorStop(0.55, '#e0b34f');
    sg.addColorStop(1, '#8c631c');
    rr(st.x, st.y, st.w, st.h, 0.8);
    ctx.fillStyle = sg;
    ctx.fill();
  }

  // --- D. Tiny Crumbled Rubble Pebbles Around Plinth Base ---
  const pebbles =
    key === 0
      ? [
          { x: 3.5, y: 90.5, rx: 3.2, ry: 2.0 },
          { x: 58.5, y: 89.2, rx: 4.0, ry: 2.4 },
          { x: 53.5, y: 92.8, rx: 2.2, ry: 1.4 },
        ]
      : key === 1
        ? [
            { x: 5.5, y: 92.2, rx: 3.6, ry: 2.1 },
            { x: 57.5, y: 91.0, rx: 3.1, ry: 1.9 },
          ]
        : [
            { x: 4.5, y: 92.0, rx: 2.8, ry: 1.8 },
            { x: 60.0, y: 92.0, rx: 3.2, ry: 1.9 },
            { x: 11.5, y: 93.4, rx: 2.0, ry: 1.3 },
          ];
  for (const pb of pebbles) {
    ctx.fillStyle = '#0c0f1e';
    ctx.beginPath();
    ctx.ellipse(pb.x, pb.y + 0.8, pb.rx + 0.6, pb.ry + 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475485';
    ctx.beginPath();
    ctx.ellipse(pb.x - 0.3, pb.y, pb.rx, pb.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7b8bc4';
    ctx.beginPath();
    ctx.ellipse(pb.x - pb.rx * 0.35, pb.y - pb.ry * 0.3, pb.rx * 0.45, pb.ry * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  pillarCache.set(key, canvas);
  return canvas;
}

// =========================================================================
// 4. ORNATE HD PAPER LANTERN SPRITE (32x44 native HD)
// =========================================================================
const lanternCache = new Map();

export function getLanternSprite(colorHex) {
  const key = String(colorHex).toLowerCase();
  if (lanternCache.has(key)) return lanternCache.get(key);

  const { canvas, ctx } = makeOffscreen(32, 44, true);
  const { r, g, b } = hexToRgb(key);

  // Hanging dark silk cord
  ctx.strokeStyle = '#382a33';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(16, 7);
  ctx.stroke();

  // Bottom crimson-gold swaying tassel
  ctx.strokeStyle = '#b52838';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(16, 32);
  ctx.lineTo(16, 40);
  ctx.stroke();
  ctx.strokeStyle = '#ff6b78';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(15.2, 33);
  ctx.lineTo(15.2, 41);
  ctx.stroke();
  ctx.fillStyle = '#e6b84c';
  ctx.beginPath();
  ctx.arc(16, 32.5, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Outer silhouette shadow + paper lantern body
  ctx.fillStyle = '#1f0d16';
  ctx.beginPath();
  ctx.ellipse(16, 19.5, 11.2, 11.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous radial paper glow inside lantern (baked once!)
  const bodyGrad = ctx.createRadialGradient(14.5, 18.5, 1, 16, 19.5, 12.2);
  bodyGrad.addColorStop(0.0, '#fff9d6');
  bodyGrad.addColorStop(0.32, `rgb(${Math.min(255, r + 95)}, ${Math.min(255, g + 95)}, ${Math.min(255, b + 65)})`);
  bodyGrad.addColorStop(0.72, `rgb(${r}, ${g}, ${b})`);
  bodyGrad.addColorStop(1.0, `rgb(${Math.max(20, r - 110)}, ${Math.max(12, g - 95)}, ${Math.max(18, b - 75)})`);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(16, 19.5, 9.8, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Curved silk bamboo ribs across paper body
  ctx.strokeStyle = 'rgba(46, 16, 18, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(16, 19.5, 9.8, 10.5, 0, 0, Math.PI * 2);
  ctx.moveTo(6.5, 15.5);
  ctx.quadraticCurveTo(16, 17.8, 25.5, 15.5);
  ctx.moveTo(6.5, 23.5);
  ctx.quadraticCurveTo(16, 25.8, 25.5, 23.5);
  ctx.stroke();

  // Curved wooden/gold top & bottom caps
  for (const cy of [8.2, 30.8]) {
    ctx.fillStyle = '#180f18';
    ctx.beginPath();
    ctx.roundRect(8.5, cy - 2.4, 15, 4.8, 2);
    ctx.fill();
    const capGrad = ctx.createLinearGradient(9, 0, 23, 0);
    capGrad.addColorStop(0, '#855c1d');
    capGrad.addColorStop(0.45, '#f0c35e');
    capGrad.addColorStop(1, '#614114');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(9.5, cy - 1.4, 13, 2.8, 1.2);
    ctx.fill();
  }

  lanternCache.set(key, canvas);
  return canvas;
}

// =========================================================================
// 5. HD-2D FIREWORK WIZARD (72x72 native HD: 4 walk + 2 idle + dash)
// =========================================================================
const wizardCache = new Map();

function renderWizardCanvas(coreHex, frameType, flashWhite = false) {
  const { canvas, ctx } = makeOffscreen(72, 72, true);
  const { r: cr, g: cg, b: cb } = hexToRgb(coreHex);

  const bob =
    frameType === 'idleB' ? 1.8 :
    frameType === 'walk1' || frameType === 'walk3' ? -2.2 :
    0;
  const cloakSway =
    frameType === 'idleB' ? 2.4 :
    frameType === 'walk0' ? -2.8 :
    frameType === 'walk1' ? -1.4 :
    frameType === 'walk2' ? 2.6 :
    frameType === 'walk3' ? 1.6 :
    frameType === 'dash' ? -7.5 :
    0;
  const legStep =
    frameType === 'walk0' ? -4.8 :
    frameType === 'walk2' ? 4.8 :
    frameType === 'dash' ? -3.5 :
    0;
  const leanX = frameType === 'dash' ? 4.2 : 0;

  ctx.save();
  ctx.translate(leanX, bob);

  const solid = (col) => (flashWhite ? '#ffffff' : col);
  const outline = '#090817';

  // --- Boots ---
  const bootY = 56.5 - bob * 0.65;
  for (const side of [-1, 1]) {
    const bx = 36 + side * 8.2 + side * legStep * 0.72;
    ctx.fillStyle = solid(outline);
    ctx.beginPath();
    ctx.roundRect(bx - 5.2, bootY - 1, 10.4, 8.5, 3);
    ctx.fill();
    ctx.fillStyle = solid('#292447');
    ctx.beginPath();
    ctx.roundRect(bx - 3.8, bootY + 0.3, 7.6, 5.8, 2);
    ctx.fill();
    if (!flashWhite) {
      ctx.fillStyle = '#58508c';
      ctx.fillRect(bx - 2.4, bootY + 0.8, 4.4, 1.5);
    }
  }

  // --- Rear Flowing Cape Hem (with subtle rim-light glow matching CORE!) ---
  const capeHemL = 17 + cloakSway * 1.15;
  const capeHemR = 55 + cloakSway * 0.75;
  const traceCape = (expand = 0) => {
    ctx.beginPath();
    ctx.moveTo(23 - expand, 36);
    ctx.quadraticCurveTo(17 - expand + cloakSway * 0.55, 48, capeHemL - expand, 58 + expand * 0.4);
    ctx.quadraticCurveTo(28 + cloakSway * 0.5, 61.5 + expand * 0.4, 36 + cloakSway * 0.35, 58.5 + expand * 0.4);
    ctx.quadraticCurveTo(46 + cloakSway * 0.4, 62 + expand * 0.4, capeHemR + expand, 57.5 + expand * 0.4);
    ctx.quadraticCurveTo(55 + expand + cloakSway * 0.35, 47, 49 + expand, 36);
    ctx.closePath();
  };

  traceCape(2.2);
  ctx.fillStyle = solid(outline);
  ctx.fill();

  if (flashWhite) {
    traceCape(0);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else {
    traceCape(0);
    const cloakGrad = ctx.createLinearGradient(16, 35, 56, 59);
    cloakGrad.addColorStop(0.0, '#364494');
    cloakGrad.addColorStop(0.32, '#202659');
    cloakGrad.addColorStop(0.75, '#15193d');
    cloakGrad.addColorStop(1.0, '#0d1029');
    ctx.fillStyle = cloakGrad;
    ctx.fill();

    // Inner deep cloak fold shadow
    ctx.strokeStyle = 'rgba(8, 10, 26, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(27, 42);
    ctx.quadraticCurveTo(25 + cloakSway * 0.6, 50, 24 + cloakSway * 0.9, 57.5);
    ctx.moveTo(45, 42);
    ctx.quadraticCurveTo(47 + cloakSway * 0.4, 50, 48 + cloakSway * 0.65, 57);
    ctx.stroke();

    // Ornate gold embroidered cape hem
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(capeHemL + 2, 56.5);
    ctx.quadraticCurveTo(28 + cloakSway * 0.5, 59.5, 36 + cloakSway * 0.35, 56.8);
    ctx.quadraticCurveTo(46 + cloakSway * 0.4, 60.0, capeHemR - 2, 56.0);
    ctx.stroke();

    // Subtle rim-light edge glow matching the active CORE color!
    ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.68)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(23, 36);
    ctx.quadraticCurveTo(17 + cloakSway * 0.55, 48, capeHemL, 57.5);
    ctx.moveTo(49, 36);
    ctx.quadraticCurveTo(55 + cloakSway * 0.35, 47, capeHemR, 57);
    ctx.stroke();
  }

  // --- Center Arcane Tabard & Leather Belt with Gold Clasp ---
  ctx.fillStyle = solid('#2b2059');
  ctx.beginPath();
  ctx.roundRect(30.5, 38, 11, 20, 2.5);
  ctx.fill();
  if (!flashWhite) {
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#4c3a94';
    ctx.fillRect(34.5, 40, 3, 16);
  }

  // Leather belt
  ctx.fillStyle = solid(outline);
  ctx.beginPath();
  ctx.roundRect(21.5, 44.5, 29, 5.2, 2);
  ctx.fill();
  if (!flashWhite) {
    ctx.fillStyle = '#4f2c24';
    ctx.fillRect(23, 45.6, 26, 3.0);
    // Gold belt buckle clasp
    ctx.fillStyle = '#090817';
    ctx.beginPath();
    ctx.roundRect(31.2, 43.8, 9.6, 6.6, 1.5);
    ctx.fill();
    const claspG = ctx.createLinearGradient(32, 44, 40, 50);
    claspG.addColorStop(0, '#fff2b8');
    claspG.addColorStop(0.5, '#e6b145');
    claspG.addColorStop(1, '#8c6118');
    ctx.fillStyle = claspG;
    ctx.beginPath();
    ctx.roundRect(32.5, 44.8, 7, 4.6, 1);
    ctx.fill();
  }

  // --- Layered Shoulder Mantle / Capelet ---
  ctx.beginPath();
  ctx.moveTo(18, 35.5);
  ctx.quadraticCurveTo(36, 31.5, 54, 35.5);
  ctx.quadraticCurveTo(56.5 + cloakSway * 0.25, 43.5, 50.5, 44.8);
  ctx.quadraticCurveTo(36, 40.2, 21.5, 44.8);
  ctx.quadraticCurveTo(15.5 + cloakSway * 0.25, 43.5, 18, 35.5);
  ctx.closePath();
  ctx.fillStyle = solid(outline);
  ctx.fill();

  if (!flashWhite) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(19.8, 36.2);
    ctx.quadraticCurveTo(36, 32.8, 52.2, 36.2);
    ctx.quadraticCurveTo(54 + cloakSway * 0.2, 42, 49.4, 43);
    ctx.quadraticCurveTo(36, 38.6, 22.6, 43);
    ctx.quadraticCurveTo(18 + cloakSway * 0.2, 42, 19.8, 36.2);
    ctx.closePath();
    const mantleG = ctx.createLinearGradient(18, 33, 52, 43);
    mantleG.addColorStop(0.0, '#4f62bd');
    mantleG.addColorStop(0.45, '#2b3675');
    mantleG.addColorStop(1.0, '#161c42');
    ctx.fillStyle = mantleG;
    ctx.fill();
    // Crisp top shoulder rim highlight
    ctx.strokeStyle = 'rgba(182, 200, 255, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(20, 36.8);
    ctx.quadraticCurveTo(32, 33.4, 46, 35.2);
    ctx.stroke();
    ctx.restore();
  }

  // --- Fluttering Crimson-Gold Scarf ---
  const scarfX = 11 + cloakSway * 0.85;
  ctx.fillStyle = solid(outline);
  ctx.beginPath();
  ctx.moveTo(25, 34);
  ctx.quadraticCurveTo(16 + cloakSway * 0.5, 34, scarfX, 41.5);
  ctx.quadraticCurveTo(15 + cloakSway * 0.5, 43.5, 27, 39.5);
  ctx.closePath();
  ctx.fill();
  if (!flashWhite) {
    ctx.fillStyle = '#a83254';
    ctx.beginPath();
    ctx.moveTo(25, 35.2);
    ctx.quadraticCurveTo(17 + cloakSway * 0.5, 35.5, scarfX + 2.5, 40.6);
    ctx.quadraticCurveTo(17 + cloakSway * 0.5, 41.6, 26.5, 38.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = solid(outline);
  ctx.beginPath();
  ctx.roundRect(22.5, 32, 27, 6.8, 3.4);
  ctx.fill();
  if (!flashWhite) {
    const scarfG = ctx.createLinearGradient(23, 33, 49, 38);
    scarfG.addColorStop(0, '#d64770');
    scarfG.addColorStop(0.55, '#992647');
    scarfG.addColorStop(1, '#5e1429');
    ctx.fillStyle = scarfG;
    ctx.beginPath();
    ctx.roundRect(24, 33.2, 24, 4.4, 2.2);
    ctx.fill();
  }

  // --- Shadowy Face Beneath Hat Brim ---
  ctx.fillStyle = solid(outline);
  ctx.beginPath();
  ctx.ellipse(36, 28.8, 12.2, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!flashWhite) {
    ctx.fillStyle = '#110d24';
    ctx.beginPath();
    ctx.ellipse(36, 29.2, 10.6, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Expressive Bright Glowing Eyes (tinted subtly toward CORE color!) ---
  if (!flashWhite) {
    const eyeGlow = ctx.createRadialGradient(31, 29.6, 0.5, 31, 29.6, 7.5);
    eyeGlow.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.65)`);
    eyeGlow.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    ctx.fillStyle = eyeGlow;
    ctx.fillRect(23, 22, 16, 15);
    const eyeGlow2 = ctx.createRadialGradient(41, 29.6, 0.5, 41, 29.6, 7.5);
    eyeGlow2.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.65)`);
    eyeGlow2.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    ctx.fillStyle = eyeGlow2;
    ctx.fillRect(33, 22, 16, 15);

    for (const ex of [30.8, 41.2]) {
      ctx.fillStyle = coreHex;
      ctx.beginPath();
      ctx.ellipse(ex, 29.6, 3.3, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex - 0.3, 29.2, 1.8, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Sweeping Curved Pointed Wizard Hat with Folded Tip & Gold Band ---
  // Wide shadowed brim
  const traceBrim = (exp = 0) => {
    ctx.beginPath();
    ctx.ellipse(36, 25.2, 26.5 + exp, 7.6 + exp * 0.55, -0.04, 0, Math.PI * 2);
  };
  traceBrim(1.8);
  ctx.fillStyle = solid(outline);
  ctx.fill();

  if (flashWhite) {
    traceBrim(0);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else {
    traceBrim(0);
    const brimG = ctx.createLinearGradient(10, 18, 62, 32);
    brimG.addColorStop(0.0, '#5a46ad');
    brimG.addColorStop(0.45, '#2b205e');
    brimG.addColorStop(0.88, '#140e30');
    brimG.addColorStop(1.0, `rgba(${cr}, ${cg}, ${cb}, 0.45)`);
    ctx.fillStyle = brimG;
    ctx.fill();

    // Deep under-brim shadow casting darkness across forehead
    ctx.fillStyle = 'rgba(7, 5, 18, 0.58)';
    ctx.beginPath();
    ctx.ellipse(36, 27.6, 17, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp rim highlight along front-left brim arc
    ctx.strokeStyle = 'rgba(182, 168, 255, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(36, 25.2, 25.5, 6.8, -0.04, Math.PI * 0.92, Math.PI * 1.72);
    ctx.stroke();
  }

  // Curved conical crown with folded jaunty tip
  const tipX = 11.5 + cloakSway * 0.35;
  const tipY = 12 + Math.abs(cloakSway) * 0.15;
  const traceCrown = (exp = 0) => {
    ctx.beginPath();
    ctx.moveTo(21.5 - exp, 23.5);
    ctx.quadraticCurveTo(22.5 - exp, 9 - exp, 30.5, 4.5 - exp);
    ctx.quadraticCurveTo(21 - exp, 2.5 - exp, tipX - exp, tipY);
    ctx.quadraticCurveTo(18 + exp, 10 + exp, 24.5, 10.5);
    ctx.quadraticCurveTo(38 + exp, 10 - exp, 50.5 + exp, 23.5);
    ctx.quadraticCurveTo(36, 27 + exp * 0.4, 21.5 - exp, 23.5);
    ctx.closePath();
  };

  traceCrown(1.8);
  ctx.fillStyle = solid(outline);
  ctx.fill();

  if (flashWhite) {
    traceCrown(0);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else {
    traceCrown(0);
    const crownG = ctx.createLinearGradient(12, 4, 52, 24);
    crownG.addColorStop(0.0, '#6c55c9');
    crownG.addColorStop(0.32, '#41318a');
    crownG.addColorStop(0.76, '#231a4f');
    crownG.addColorStop(1.0, '#140e30');
    ctx.fillStyle = crownG;
    ctx.fill();

    // Subtle folded hat crease
    ctx.strokeStyle = 'rgba(10, 7, 26, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(24.5, 11.2);
    ctx.quadraticCurveTo(33, 14.2, 41, 16.5);
    ctx.stroke();

    // Rim highlight curving toward tip
    ctx.strokeStyle = `rgba(${Math.min(255, cr + 110)}, ${Math.min(255, cg + 110)}, ${Math.min(255, cb + 110)}, 0.55)`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(49.5, 22.8);
    ctx.quadraticCurveTo(38.5, 11.5, 28, 7.5);
    ctx.stroke();

    // Embossed gold hat band & glowing CORE sigil clasp
    ctx.strokeStyle = '#090817';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(21.5, 21.8);
    ctx.quadraticCurveTo(36, 25.4, 50.5, 21.8);
    ctx.stroke();

    const bandG = ctx.createLinearGradient(22, 0, 50, 0);
    bandG.addColorStop(0.0, '#9c6e1e');
    bandG.addColorStop(0.38, '#fff0ad');
    bandG.addColorStop(0.65, '#e0ad42');
    bandG.addColorStop(1.0, '#6e4c14');
    ctx.strokeStyle = bandG;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(22.2, 21.8);
    ctx.quadraticCurveTo(36, 25.2, 49.8, 21.8);
    ctx.stroke();

    // Center diamond clasp stone glowing with CORE color
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.moveTo(36, 18.2);
    ctx.lineTo(41, 23.2);
    ctx.lineTo(36, 28.2);
    ctx.lineTo(31, 23.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = coreHex;
    ctx.beginPath();
    ctx.moveTo(36, 20.0);
    ctx.lineTo(39.1, 23.2);
    ctx.lineTo(36, 26.4);
    ctx.lineTo(32.9, 23.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(35.2, 22.3, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Tiny golden star tassel hanging from folded tip
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tipX + 0.5, tipY + 0.5);
    ctx.lineTo(tipX - 0.8, tipY + 6.5);
    ctx.stroke();
    ctx.fillStyle = '#ffe57a';
    ctx.beginPath();
    ctx.arc(tipX - 0.8, tipY + 7.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvas;
}

export function getWizardSprite(colorHex, frameType = 'idleA', flashWhite = false) {
  const resolvedHex = (PRIMARY_BY_ID[colorHex] && PRIMARY_BY_ID[colorHex].hex) || colorHex || COLORS.yellow;
  const key = `${resolvedHex}_${frameType}_${flashWhite ? 'w' : 'n'}`;
  if (wizardCache.has(key)) return wizardCache.get(key);
  const sprite = renderWizardCanvas(resolvedHex, frameType, flashWhite);
  wizardCache.set(key, sprite);
  return sprite;
}

export function getWizardAfterimageSprite() {
  const key = 'afterimage_hd_indigo_gold';
  if (wizardCache.has(key)) return wizardCache.get(key);
  const base = renderWizardCanvas('#ffe066', 'dash', false);
  const { canvas, ctx } = makeOffscreen(72, 72, true);
  ctx.drawImage(base, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  const grad = ctx.createLinearGradient(0, 0, 0, 72);
  grad.addColorStop(0.0, 'rgba(255, 218, 102, 0.90)');
  grad.addColorStop(0.55, 'rgba(130, 108, 255, 0.84)');
  grad.addColorStop(1.0, 'rgba(66, 78, 199, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 72, 72);
  wizardCache.set(key, canvas);
  return canvas;
}

// =========================================================================
// 6. TRANSLUCENT GLOWING HD-2D SLIMES (56x56 native HD cached per color)
// =========================================================================
const slimeCache = new Map();

function renderSlimeCanvas(colorInfo, frameType, flashWhite = false) {
  const { canvas, ctx } = makeOffscreen(56, 56, true);
  const { r, g, b } = hexToRgb(colorInfo.hex);

  let rx = 18.2;
  let ry = 14.8;
  let cy = 33.8;
  if (frameType === 'breathe') {
    rx = 19.6;
    ry = 13.0;
    cy = 35.4;
  } else if (frameType === 'squish') {
    rx = 21.6;
    ry = 10.6;
    cy = 38.2;
  } else if (frameType === 'deepSquish') {
    rx = 23.0;
    ry = 9.0;
    cy = 40.2;
  } else if (frameType === 'air') {
    rx = 14.8;
    ry = 19.0;
    cy = 28.6;
  }

  const cx = 28;
  const flatBottom = frameType === 'air' ? 0.92 : 0.62;

  const traceDome = (sx = 0, sy = 0) => {
    const rxx = rx + sx;
    const ryy = ry + sy;
    const base = cy + ryy * flatBottom;
    ctx.beginPath();
    ctx.moveTo(cx - rxx, cy + ryy * 0.14);
    ctx.bezierCurveTo(
      cx - rxx,
      cy - ryy * 1.05,
      cx + rxx,
      cy - ryy * 1.05,
      cx + rxx,
      cy + ryy * 0.14
    );
    ctx.bezierCurveTo(
      cx + rxx * 0.98,
      base + ryy * 0.16,
      cx - rxx * 0.98,
      base + ryy * 0.16,
      cx - rxx,
      cy + ryy * 0.14
    );
    ctx.closePath();
  };

  if (flashWhite) {
    traceDome(1.2, 1.2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    return canvas;
  }

  // Darker colored outer rim outline
  traceDome(1.4, 1.4);
  ctx.fillStyle = `rgb(${Math.max(12, Math.floor(r * 0.25))}, ${Math.max(10, Math.floor(g * 0.22))}, ${Math.max(24, Math.floor(b * 0.34))})`;
  ctx.fill();

  // Clip smooth translucent gelatinous dome interior
  ctx.save();
  traceDome(0, 0);
  ctx.clip();

  // Multi-stop glass-like body gradient (radiant inner neon core -> rich rim)
  const bodyG = ctx.createRadialGradient(
    cx - rx * 0.15,
    cy - ry * 0.08,
    rx * 0.08,
    cx,
    cy + ry * 0.08,
    rx * 1.12
  );
  bodyG.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  bodyG.addColorStop(0.22, colorInfo.coreHex);
  bodyG.addColorStop(0.56, `rgba(${r}, ${g}, ${b}, 0.88)`);
  bodyG.addColorStop(0.88, `rgba(${Math.floor(r * 0.62)}, ${Math.floor(g * 0.56)}, ${Math.floor(b * 0.72)}, 0.94)`);
  bodyG.addColorStop(1.0, `rgba(${Math.floor(r * 0.34)}, ${Math.floor(g * 0.30)}, ${Math.floor(b * 0.44)}, 0.98)`);
  ctx.fillStyle = bodyG;
  ctx.fillRect(0, 0, 56, 56);

  // Soft darker internal pool at base for heavy juicy grounding
  const baseAO = ctx.createLinearGradient(0, cy + ry * 0.18, 0, cy + ry * flatBottom + 3);
  baseAO.addColorStop(0, 'rgba(10, 8, 26, 0)');
  baseAO.addColorStop(1, 'rgba(10, 8, 26, 0.42)');
  ctx.fillStyle = baseAO;
  ctx.fillRect(0, cy, 56, 30);

  // Suspended internal jelly bubbles
  const bubbles = [
    { x: cx + rx * 0.42, y: cy - ry * 0.25, br: 2.3 },
    { x: cx - rx * 0.46, y: cy + ry * 0.16, br: 1.8 },
    { x: cx + rx * 0.22, y: cy + ry * 0.34, br: 1.3 },
  ];
  for (const bb of bubbles) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.beginPath();
    ctx.arc(bb.x, bb.y, bb.br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(bb.x - bb.br * 0.35, bb.y - bb.br * 0.35, bb.br * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy crescent specular highlight on upper-left dome
  ctx.save();
  ctx.translate(cx - rx * 0.42, cy - ry * 0.46);
  ctx.rotate(-0.58);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.3, ry * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Secondary micro specular dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(cx - rx * 0.16, cy - ry * 0.72, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Lower-right cool bounce rim highlight
  ctx.strokeStyle = `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 110)}, 0.42)`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, rx * 0.84, 0.15, 0.85);
  ctx.stroke();

  ctx.restore();

  // Note: expressive catchlit eyes are drawn live in src/sprites.js so they smoothly track the wizard!
  return canvas;
}

export function getSlimeSprite(colorInfo, frameType = 'idle', flashWhite = false) {
  const key = `${colorInfo.id}_${frameType}_${flashWhite ? 'w' : 'n'}`;
  if (slimeCache.has(key)) return slimeCache.get(key);
  const sprite = renderSlimeCanvas(colorInfo, frameType, flashWhite);
  slimeCache.set(key, sprite);
  return sprite;
}

// =========================================================================
// 7. PRE-BAKED NATIVE 1920x1160 HD-2D PALACE COURTYARD ROOM (960x580 logical)
// =========================================================================
export function bakeRoomCanvas(arena) {
  if (arena.biomeId && arena.biomeId !== 'palace_courtyard') {
    const custom = bakeBiomeRoomCanvas(arena);
    if (custom) return custom;
  }

  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 7919 + 42;

  const fx0 = FLOOR_MIN_X * S; // 40
  const fx1 = FLOOR_MAX_X * S; // 1880
  const fy0 = FLOOR_MIN_Y * S; // 120
  const fy1 = FLOOR_MAX_Y * S; // 1040
  const fw = fx1 - fx0;        // 1840
  const fh = fy1 - fy0;        // 920

  // Deep obsidian void behind margins
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // ---- A. Noble Courtyard Flagstone Floor (large varied slate-indigo slabs!) ----
  // Soft recessed mortar bed underneath
  ctx.fillStyle = '#111528';
  ctx.fillRect(fx0, fy0, fw, fh);

  const rowHeights = [60, 56, 64, 60, 56, 64, 60, 60];
  const widthChoices = [84, 112, 72, 96, 120, 88, 104];
  let curY = fy0;
  let rIdx = 0;

  while (curY < fy1) {
    const rh = Math.min(rowHeights[rIdx % rowHeights.length], fy1 - curY);
    const stagger = rIdx % 3 === 1 ? -46 : rIdx % 3 === 2 ? -22 : 0;
    let curX = fx0 + stagger;
    let cIdx = 0;

    while (curX < fx1) {
      const h = hash2D(cIdx + 7, rIdx + 11, seed + 13);
      const h2 = hash2D(cIdx * 3, rIdx * 5, seed + 409);
      const h3 = hash2D(cIdx * 7, rIdx * 2, seed + 887);
      const rawW = widthChoices[Math.floor(h * widthChoices.length)];
      const sx = Math.max(fx0, curX);
      const ex = Math.min(fx1, curX + rawW);
      const sw = ex - sx;

      if (sw >= 16 && rh >= 16) {
        const gap = 2.6;
        const x = sx + gap * 0.5;
        const y = curY + gap * 0.5;
        const w = sw - gap;
        const hgt = rh - gap;

        // Slight organic corner chips on selected slabs
        const chipTL = h2 > 0.78 ? 5 : 2;
        const chipTR = h3 > 0.84 ? 4.5 : 1.5;
        const chipBR = h < 0.16 ? 5.5 : 2;
        const chipBL = h2 < 0.18 ? 4 : 1.5;

        const pts = [
          { x: x + chipTL, y },
          { x: x + w - chipTR, y },
          { x: x + w, y: y + chipTR },
          { x: x + w, y: y + hgt - chipBR },
          { x: x + w - chipBR, y: y + hgt },
          { x: x + chipBL, y: y + hgt },
          { x, y: y + hgt - chipBL },
          { x, y: y + chipTL },
        ];

        // Rich slate-indigo tone variation (cool-blue / subtly warm stone balance)
        const delta = Math.round((h - 0.5) * 14);
        const warmShift = h2 > 0.7 ? 4 : h2 < 0.25 ? -3 : 0;
        const sr = 27 + delta + warmShift;
        const sg = 32 + delta + Math.floor(warmShift * 0.5);
        const sb = 56 + delta - Math.floor(warmShift * 0.5);

        ctx.save();
        traceRoundedPoly(ctx, pts, 3.2);
        const slabGrad = ctx.createLinearGradient(x, y, x + w, y + hgt);
        slabGrad.addColorStop(0.0, `rgb(${sr + 7}, ${sg + 8}, ${sb + 12})`);
        slabGrad.addColorStop(0.55, `rgb(${sr}, ${sg}, ${sb})`);
        slabGrad.addColorStop(1.0, `rgb(${Math.max(10, sr - 7)}, ${Math.max(12, sg - 8)}, ${Math.max(22, sb - 10)})`);
        ctx.fillStyle = slabGrad;
        ctx.fill();

        // Subtle beveled top-left lit edge & bottom-right shadow seam
        ctx.clip();
        ctx.strokeStyle = 'rgba(156, 178, 242, 0.16)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x, y + hgt - 3);
        ctx.lineTo(x, y + 1);
        ctx.lineTo(x + w - 2, y + 1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(8, 10, 22, 0.48)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x + w - 1, y + 2);
        ctx.lineTo(x + w - 1, y + hgt - 1);
        ctx.lineTo(x + 2, y + hgt - 1);
        ctx.stroke();

        // Occasional subtle inner stone blotch/sheen
        if (h3 > 0.35) {
          ctx.fillStyle = h3 > 0.65 ? 'rgba(190, 208, 255, 0.045)' : 'rgba(10, 12, 26, 0.10)';
          ctx.beginPath();
          ctx.ellipse(
            x + w * (0.25 + h2 * 0.5),
            y + hgt * (0.25 + h * 0.5),
            w * 0.32,
            hgt * 0.28,
            h * Math.PI,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // Occasional hairline weathered cracks
        if (h < 0.26) {
          ctx.strokeStyle = 'rgba(9, 11, 24, 0.68)';
          ctx.lineWidth = 1.2;
          ctx.lineCap = 'round';
          const cx0 = x + w * (0.2 + h2 * 0.55);
          const cy0 = y + hgt * (0.2 + h3 * 0.5);
          ctx.beginPath();
          ctx.moveTo(cx0, cy0);
          ctx.lineTo(cx0 + (h2 - 0.5) * 28, cy0 + 10);
          ctx.lineTo(cx0 + (h3 - 0.3) * 32, cy0 + 22);
          ctx.stroke();
        }

        // Subtle damp mossy tinting near courtyard corners & wall bases
        const distWallX = Math.min(sx - fx0, fx1 - ex);
        const distWallY = Math.min(curY - fy0, fy1 - (curY + rh));
        if ((distWallX < 120 && distWallY < 100 && h > 0.32) || (distWallY < 42 && h2 > 0.68)) {
          ctx.fillStyle = 'rgba(34, 72, 74, 0.26)';
          ctx.beginPath();
          ctx.ellipse(x + w * 0.3, y + hgt * 0.85, w * 0.42, 16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(66, 114, 96, 0.14)';
          ctx.beginPath();
          ctx.ellipse(x + w * 0.26, y + hgt * 0.82, w * 0.25, 9, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
      curX += rawW;
      cIdx++;
    }
    curY += rh;
    rIdx++;
  }

  // Apply fine procedural stone grain noise overlay across the courtyard floor (baked once!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx0, fy0, fw, fh);
  ctx.clip();
  const grainPat = ctx.createPattern(getStoneGrainCanvas(), 'repeat');
  if (grainPat) {
    ctx.fillStyle = grainPat;
    ctx.fillRect(fx0, fy0, fw, fh);
  }
  ctx.restore();

  // Scattered small stone debris near perimeter wall bases
  for (let i = 0; i < 48; i++) {
    const h = hash2D(i, 71, seed + 223);
    const h2 = hash2D(i, 19, seed + 511);
    const side = i % 4;
    let rx = fx0 + 14 + h * (fw - 28);
    let ry = fy0 + 10 + h2 * 30;
    if (side === 1) ry = fy1 - 10 - h2 * 26;
    else if (side === 2) {
      rx = fx0 + 8 + h2 * 30;
      ry = fy0 + 18 + h * (fh - 36);
    } else if (side === 3) {
      rx = fx1 - 10 - h2 * 30;
      ry = fy0 + 18 + h * (fh - 36);
    }
    const pr = 2.0 + h * 2.8;
    ctx.fillStyle = 'rgba(7, 9, 18, 0.65)';
    ctx.beginPath();
    ctx.ellipse(rx + 1, ry + 1.5, pr + 0.8, pr * 0.65, h * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#465282';
    ctx.beginPath();
    ctx.ellipse(rx, ry, pr, pr * 0.6, h * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 208, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(rx - pr * 0.3, ry - pr * 0.2, pr * 0.4, pr * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- B. Upgraded Central Carved Arcane Stone Medallion + Moonlight Wash ----
  const medX = WORLD_HD_W / 2;
  const medY = (fy0 + fy1) / 2;
  drawCourtyardMedallionHD(ctx, medX, medY, seed);
  // Soft cool moonlight wash over the center of the courtyard
  drawGlow(ctx, medX, medY, 340, '#9fbaff', 0.14, 'lighter');
  drawGlow(ctx, medX - 44, medY - 28, 210, '#d1e4ff', 0.08, 'lighter');

  // ---- C. Deep Ambient Occlusion Shadow Gradients Along All 4 Arena Walls ----
  const aoN = ctx.createLinearGradient(0, fy0, 0, fy0 + 48);
  aoN.addColorStop(0.0, 'rgba(5, 6, 15, 0.72)');
  aoN.addColorStop(0.35, 'rgba(5, 6, 15, 0.36)');
  aoN.addColorStop(1.0, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = aoN;
  ctx.fillRect(fx0, fy0, fw, 48);

  const aoW = ctx.createLinearGradient(fx0, 0, fx0 + 42, 0);
  aoW.addColorStop(0.0, 'rgba(5, 6, 15, 0.62)');
  aoW.addColorStop(0.42, 'rgba(5, 6, 15, 0.28)');
  aoW.addColorStop(1.0, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = aoW;
  ctx.fillRect(fx0, fy0, 42, fh);

  const aoE = ctx.createLinearGradient(fx1, 0, fx1 - 36, 0);
  aoE.addColorStop(0.0, 'rgba(5, 6, 15, 0.56)');
  aoE.addColorStop(0.45, 'rgba(5, 6, 15, 0.22)');
  aoE.addColorStop(1.0, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = aoE;
  ctx.fillRect(fx1 - 36, fy0, 36, fh);

  const aoS = ctx.createLinearGradient(0, fy1, 0, fy1 - 34);
  aoS.addColorStop(0.0, 'rgba(5, 6, 15, 0.58)');
  aoS.addColorStop(0.48, 'rgba(5, 6, 15, 0.22)');
  aoS.addColorStop(1.0, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = aoS;
  ctx.fillRect(fx0, fy1 - 34, fw, 34);

  // ---- D. Tall 3/4 North Wall with Curved Gothic/Imperial Arches & Pilasters ----
  const wallTopY = ARENA_Y * S + 40; // 40 (top margin leaves room above 48px HUD)
  const wallBottomY = FLOOR_MIN_Y * S; // 120
  const wallH = wallBottomY - wallTopY; // 80

  const northWallG = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  northWallG.addColorStop(0.0, '#2e375e');
  northWallG.addColorStop(0.3, '#222847');
  northWallG.addColorStop(1.0, '#161b33');
  ctx.fillStyle = northWallG;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);

  // Refined running-bond masonry courses
  const brickH = 16;
  for (let row = 0; row < 5; row++) {
    const by = wallTopY + row * brickH;
    const off = row % 2 === 0 ? 0 : 20;
    for (let bx = -20; bx < WORLD_HD_W + 20; bx += 40) {
      const rx = bx + off;
      const h = hash2D(rx, row, seed + 301);
      ctx.fillStyle = h > 0.65 ? 'rgba(92, 108, 168, 0.14)' : h < 0.25 ? 'rgba(8, 10, 22, 0.26)' : 'rgba(52, 62, 102, 0.08)';
      ctx.fillRect(rx + 1.5, by + 1.5, 37, brickH - 3);
      ctx.fillStyle = 'rgba(165, 184, 248, 0.11)';
      ctx.fillRect(rx + 1.5, by + 1.5, 37, 1.5);
      ctx.fillStyle = 'rgba(10, 12, 24, 0.68)';
      ctx.fillRect(rx, by, 1.5, brickH);
    }
    ctx.fillStyle = 'rgba(10, 12, 24, 0.72)';
    ctx.fillRect(0, by + brickH - 1.5, WORLD_HD_W, 1.5);
  }

  // Carved overhanging stone parapet cornice ledge along top
  const corniceG = ctx.createLinearGradient(0, wallTopY, 0, wallTopY + 20);
  corniceG.addColorStop(0.0, '#6a7bb8');
  corniceG.addColorStop(0.28, '#465285');
  corniceG.addColorStop(0.8, '#283052');
  corniceG.addColorStop(1.0, '#13172b');
  ctx.fillStyle = corniceG;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, 20);
  ctx.fillStyle = 'rgba(220, 232, 255, 0.28)';
  ctx.fillRect(0, wallTopY + 1, WORLD_HD_W, 2);
  ctx.fillStyle = 'rgba(8, 10, 22, 0.7)';
  ctx.fillRect(0, wallTopY + 18, WORLD_HD_W, 3.5);

  // Carved stone wall pilasters spaced symmetrically across full WORLD_HD_W
  const pilasterXs = [56, 304, 552, 796, 1096, 1340, 1588, 1836];
  for (const px of pilasterXs) {
    ctx.fillStyle = '#0c0f1f';
    ctx.fillRect(px - 2, wallTopY + 16, 32, wallH - 14);
    const pg = ctx.createLinearGradient(px, 0, px + 28, 0);
    pg.addColorStop(0.0, '#5a6aa3');
    pg.addColorStop(0.32, '#3d4978');
    pg.addColorStop(0.8, '#222947');
    pg.addColorStop(1.0, '#171c33');
    ctx.fillStyle = pg;
    ctx.fillRect(px, wallTopY + 18, 28, wallH - 18);
    // Subtle carved recessed flute channel
    ctx.fillStyle = 'rgba(10, 12, 26, 0.4)';
    ctx.fillRect(px + 9, wallTopY + 26, 4, wallH - 32);
    ctx.fillRect(px + 15, wallTopY + 26, 4, wallH - 32);
    // Pilaster capital & bronze stud emblem
    ctx.fillStyle = '#6c7db8';
    ctx.fillRect(px - 2, wallTopY + 18, 32, 5.5);
    ctx.fillStyle = '#14182b';
    ctx.fillRect(px - 2, wallTopY + 23.5, 32, 2);
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.roundRect(px + 11, wallTopY + 38, 6, 10, 1.5);
    ctx.fill();
    ctx.fillStyle = '#fff0b3';
    ctx.fillRect(px + 12, wallTopY + 39.5, 2, 3);
  }

  // 6 Smoothly Curved Gothic/Imperial Recessed Stone Archways flanking the central portal
  const archCenters = [194, 442, 688, 1232, 1478, 1726];
  for (const ax of archCenters) {
    drawRecessedArchwayHD(ctx, ax, wallBottomY);
  }

  // Grand central Exit Portal Archway frame with carved golden rune trim
  drawPortalArchFrameHD(ctx, PORTAL_X * S, PORTAL_Y * S);

  // ---- E. Side Walls & South Parapet ----
  drawSideWallsAndParapetHD(ctx, seed);

  // ---- F. Hanging Lantern Brackets & Rich Baked Warm Amber-Red Bounce Light ----
  for (let i = 0; i < arena.lanterns.length; i++) {
    const l = arena.lanterns[i];
    const lx = l.x * S;
    const ly = l.y * S;

    // Warm bounce light baked directly onto adjacent masonry & upper flagstones
    drawGlow(ctx, lx, ly, 128, '#ff5d2a', 0.28, 'lighter');
    drawGlow(ctx, lx, ly + 42, 108, '#ff9138', 0.16, 'lighter');
    drawGlow(ctx, lx, ly, 52, '#ffde8a', 0.24, 'lighter');

    // Ornate curved wrought-iron wall scroll bracket
    ctx.strokeStyle = '#14111c';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lx, ly - 24);
    ctx.lineTo(lx, ly - 15);
    ctx.moveTo(lx - 10, ly - 23);
    ctx.quadraticCurveTo(lx, ly - 28, lx + 10, ly - 23);
    ctx.stroke();

    ctx.strokeStyle = '#5c4d66';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx - 9, ly - 23);
    ctx.quadraticCurveTo(lx, ly - 27, lx + 9, ly - 23);
    ctx.stroke();
  }

  // ---- G. Soft Angled Diagonal Column Ground Shadows & Seated AO ----
  for (let i = 0; i < arena.pillars.length; i++) {
    const p = arena.pillars[i];
    const bx = p.x * S - 4;
    const by = p.y * S + 2;
    const bw = p.w * S + 8;
    const bh = p.h * S - 2;

    // Outer soft diagonal cast shadow (toward bottom-right from top-left moonlight)
    const shGrad = ctx.createLinearGradient(bx + bw * 0.4, by + bh * 0.2, bx + bw + 50, by + bh + 28);
    shGrad.addColorStop(0.0, 'rgba(5, 6, 16, 0.56)');
    shGrad.addColorStop(0.55, 'rgba(5, 6, 16, 0.26)');
    shGrad.addColorStop(1.0, 'rgba(5, 6, 16, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.moveTo(bx + bw - 2, by + 4);
    ctx.lineTo(bx + bw + 52, by + 34);
    ctx.lineTo(bx + bw + 34, by + bh + 26);
    ctx.lineTo(bx + 12, by + bh + 20);
    ctx.lineTo(bx, by + bh);
    ctx.closePath();
    ctx.fill();

    // Tighter dense shadow hugging the plinth base
    ctx.fillStyle = 'rgba(5, 6, 15, 0.56)';
    ctx.beginPath();
    ctx.ellipse(p.x * S + p.w, p.y * S + p.h * S + 1, p.w * S * 0.72, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

function drawCourtyardMedallionHD(ctx, cx, cy, seed) {
  ctx.save();
  const rOuter = 134;
  const rMid = 94;
  const rInner = 46;

  // Recessed outer carved stone groove
  ctx.strokeStyle = 'rgba(7, 9, 20, 0.72)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  // Outer beveled slate ring
  ctx.strokeStyle = '#384473';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter - 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(182, 202, 255, 0.20)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter - 5, Math.PI * 0.9, Math.PI * 1.85);
  ctx.stroke();

  // Subtle sunken inlaid floor base
  ctx.fillStyle = 'rgba(19, 24, 46, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter - 5, 0, Math.PI * 2);
  ctx.fill();

  // Subtle radial slab segments inside medallion
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(9, 12, 26, 0.45)' : 'rgba(130, 148, 215, 0.08)';
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * (rOuter - 5), cy + Math.sin(a) * (rOuter - 5));
    ctx.stroke();
  }

  // Middle carved gold-bronze compass ring
  ctx.strokeStyle = 'rgba(209, 168, 79, 0.34)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, rMid, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(12, 15, 32, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rMid - 6, 0, Math.PI * 2);
  ctx.stroke();

  // Engraved compass ticks & 8-point arcane rays
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const isMajor = i % 3 === 0;
    const r0 = isMajor ? rMid - 10 : rMid - 4;
    const r1 = isMajor ? rMid + 10 : rMid + 4;
    ctx.strokeStyle = isMajor ? 'rgba(222, 180, 88, 0.35)' : 'rgba(124, 144, 214, 0.22)';
    ctx.lineWidth = isMajor ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const isCardinal = i % 2 === 0;
    const r0 = rInner + 4;
    const r1 = isCardinal ? rOuter - 8 : rMid + 22;

    ctx.strokeStyle = isCardinal ? 'rgba(219, 178, 86, 0.28)' : 'rgba(120, 140, 212, 0.20)';
    ctx.lineWidth = isCardinal ? 2.8 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    // Crisp engraved diamond rune pip
    const pr = rMid + (isCardinal ? 22 : 0);
    const dx = cx + Math.cos(a) * pr;
    const dy = cy + Math.sin(a) * pr;
    ctx.fillStyle = isCardinal ? 'rgba(232, 190, 96, 0.42)' : 'rgba(110, 140, 215, 0.30)';
    ctx.beginPath();
    ctx.moveTo(dx, dy - 4.5);
    ctx.lineTo(dx + 4.5, dy);
    ctx.lineTo(dx, dy + 4.5);
    ctx.lineTo(dx - 4.5, dy);
    ctx.closePath();
    ctx.fill();
  }

  // Center inlaid arcane sigil (echoes Fuse & Sigil's 4-point star emblem)
  ctx.fillStyle = '#141930';
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 168, 232, 0.32)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(219, 178, 86, 0.25)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rInner - 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(232, 190, 96, 0.26)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? 31 : 9.5;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Tiny weathered cracks crossing the medallion
  ctx.strokeStyle = 'rgba(8, 10, 22, 0.68)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const dir = hash2D(seed, 12, 7) > 0.5 ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(cx + dir * 32, cy + 18);
  ctx.lineTo(cx + dir * 56, cy + 32);
  ctx.lineTo(cx + dir * 74, cy + 28);
  ctx.moveTo(cx - dir * 68, cy - 42);
  ctx.lineTo(cx - dir * 52, cy - 58);
  ctx.stroke();

  ctx.restore();
}

function drawRecessedArchwayHD(ctx, cx, bottomY) {
  const w = 60;
  const h = 58;
  const left = cx - w / 2;
  const right = cx + w / 2;
  const springY = bottomY - 30;
  const apexY = bottomY - h;

  const traceGothicArch = (inset = 0) => {
    const l = left + inset;
    const r = right - inset;
    const ay = apexY + inset * 0.9;
    ctx.beginPath();
    ctx.moveTo(l, bottomY);
    ctx.lineTo(l, springY);
    ctx.quadraticCurveTo(l, ay + 12, cx, ay);
    ctx.quadraticCurveTo(r, ay + 12, r, springY);
    ctx.lineTo(r, bottomY);
    ctx.closePath();
  };

  // Outer dark outline
  traceGothicArch(-12);
  ctx.fillStyle = '#0d1020';
  ctx.fill();

  // Carved beveled stone arch surround
  traceGothicArch(-10);
  const frameG = ctx.createLinearGradient(left - 10, apexY - 8, right + 10, bottomY);
  frameG.addColorStop(0.0, '#6272ad');
  frameG.addColorStop(0.45, '#394473');
  frameG.addColorStop(1.0, '#1d2440');
  ctx.fillStyle = frameG;
  ctx.fill();

  // Subtle radial voussoir joints around the curved Gothic arch
  ctx.save();
  traceGothicArch(-10);
  ctx.clip();
  ctx.strokeStyle = 'rgba(10, 12, 26, 0.58)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (Math.PI * i) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 26, springY + Math.sin(a) * 24);
    ctx.lineTo(cx + Math.cos(a) * 44, springY + Math.sin(a) * 42);
    ctx.stroke();
  }
  ctx.restore();

  // Deep shadowy arched recess
  traceGothicArch(0);
  const recG = ctx.createLinearGradient(0, apexY, 0, bottomY);
  recG.addColorStop(0.0, '#05060d');
  recG.addColorStop(1.0, '#0e1124');
  ctx.fillStyle = recG;
  ctx.fill();

  // Wrought-iron portcullis bars clipped cleanly inside the Gothic arch
  ctx.save();
  traceGothicArch(0);
  ctx.clip();
  for (let bx = cx - 22; bx <= cx + 22; bx += 11) {
    ctx.fillStyle = '#181e36';
    ctx.fillRect(bx - 1.5, apexY, 3, h);
    // Faint cool metallic specular highlight on left edge of bar
    ctx.fillStyle = 'rgba(148, 172, 232, 0.25)';
    ctx.fillRect(bx - 1.2, apexY, 1, h);
  }
  // Horizontal iron crossbars
  for (const ry of [bottomY - 14, bottomY - 30]) {
    ctx.fillStyle = '#181e36';
    ctx.fillRect(left, ry, w, 3.2);
    ctx.fillStyle = 'rgba(148, 172, 232, 0.2)';
    ctx.fillRect(left, ry, w, 1);
  }
  // Subtle inner arch depth shadow
  ctx.strokeStyle = 'rgba(4, 5, 12, 0.85)';
  ctx.lineWidth = 4;
  traceGothicArch(1.5);
  ctx.stroke();
  ctx.restore();

  // Carved keystone highlight at arch apex
  ctx.fillStyle = '#0e1124';
  ctx.beginPath();
  ctx.roundRect(cx - 7.5, apexY - 11.5, 15, 11.5, 2);
  ctx.fill();
  ctx.fillStyle = '#798ac7';
  ctx.beginPath();
  ctx.roundRect(cx - 6, apexY - 10, 12, 8.5, 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(220, 232, 255, 0.45)';
  ctx.fillRect(cx - 5, apexY - 9.2, 10, 1.8);
}

function drawPortalArchFrameHD(ctx, cx, bottomY) {
  const traceArch = (w, h) => {
    const l = cx - w / 2;
    const r = cx + w / 2;
    const springY = bottomY - h * 0.56;
    const apexY = bottomY - h;
    ctx.beginPath();
    ctx.moveTo(l, bottomY);
    ctx.lineTo(l, springY);
    ctx.quadraticCurveTo(l, apexY + 12, cx, ayOffset(apexY));
    ctx.quadraticCurveTo(r, apexY + 12, r, springY);
    ctx.lineTo(r, bottomY);
    ctx.closePath();
  };
  const ayOffset = (y) => y;

  // Massive outer frame outline
  traceArch(136, 79);
  ctx.fillStyle = '#090b17';
  ctx.fill();

  // Carved beveled Imperial stone frame
  traceArch(130, 76);
  const pfG = ctx.createLinearGradient(cx - 65, bottomY - 76, cx + 65, bottomY);
  pfG.addColorStop(0.0, '#6a7cb8');
  pfG.addColorStop(0.4, '#3d487a');
  pfG.addColorStop(1.0, '#1e2440');
  ctx.fillStyle = pfG;
  ctx.fill();

  // Ornate carved golden rune trim around the archway
  traceArch(112, 69);
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Subtle carved rune dashes along gold border
  traceArch(104, 65);
  ctx.strokeStyle = 'rgba(255, 232, 150, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Deep doorway void
  traceArch(88, 60);
  ctx.fillStyle = '#05060e';
  ctx.fill();

  // Ornate golden central keystone crest
  ctx.fillStyle = '#120e07';
  ctx.beginPath();
  ctx.moveTo(cx, bottomY - 82);
  ctx.lineTo(cx + 12, bottomY - 72);
  ctx.lineTo(cx + 8, bottomY - 58);
  ctx.lineTo(cx - 8, bottomY - 58);
  ctx.lineTo(cx - 12, bottomY - 72);
  ctx.closePath();
  ctx.fill();
  const keyG = ctx.createLinearGradient(cx - 8, bottomY - 80, cx + 8, bottomY - 60);
  keyG.addColorStop(0, '#fff2b8');
  keyG.addColorStop(0.55, '#e0b044');
  keyG.addColorStop(1, '#8c6018');
  ctx.fillStyle = keyG;
  ctx.beginPath();
  ctx.moveTo(cx, bottomY - 79);
  ctx.lineTo(cx + 9.5, bottomY - 71);
  ctx.lineTo(cx + 6.5, bottomY - 60);
  ctx.lineTo(cx - 6.5, bottomY - 60);
  ctx.lineTo(cx - 9.5, bottomY - 71);
  ctx.closePath();
  ctx.fill();

  // Stepped stone threshold apron
  ctx.fillStyle = '#252c4d';
  ctx.beginPath();
  ctx.roundRect(cx - 56, bottomY - 1, 112, 11, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(182, 200, 255, 0.28)';
  ctx.fillRect(cx - 54, bottomY, 108, 2);
  ctx.fillStyle = 'rgba(6, 8, 18, 0.72)';
  ctx.fillRect(cx - 56, bottomY + 9, 112, 2.5);
}

function drawSideWallsAndParapetHD(ctx, seed) {
  const ts = TILE_SIZE * S; // 40px
  const wallTopY = FLOOR_MIN_Y * S; // 120
  const maxRow = ARENA_ROWS - SOUTH_WALL_ROWS + 1;

  // Left & Right side walls along full height
  for (let r = NORTH_WALL_ROWS; r < maxRow; r++) {
    const ty = ARENA_Y * S + r * ts;

    // Left wall
    const lg = ctx.createLinearGradient(0, 0, ts, 0);
    lg.addColorStop(0, '#2a3357');
    lg.addColorStop(0.68, '#384370');
    lg.addColorStop(0.76, '#5c6ba3');
    lg.addColorStop(0.84, '#1b213d');
    lg.addColorStop(1, '#101426');
    ctx.fillStyle = lg;
    ctx.fillRect(0, ty, ts, ts);
    ctx.fillStyle = 'rgba(10, 12, 24, 0.7)';
    ctx.fillRect(0, ty + ts - 2, ts, 2);

    // Right wall
    const rx = ARENA_W * S - ts;
    const rg = ctx.createLinearGradient(rx, 0, rx + ts, 0);
    rg.addColorStop(0, '#101426');
    rg.addColorStop(0.16, '#1b213d');
    rg.addColorStop(0.24, '#5c6ba3');
    rg.addColorStop(0.32, '#343f69');
    rg.addColorStop(1, '#232b4a');
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ty, ts, ts);
    ctx.fillStyle = 'rgba(10, 12, 24, 0.7)';
    ctx.fillRect(rx, ty + ts - 2, ts, 2);
  }

  // Soft vertical wall edge trim line
  ctx.fillStyle = 'rgba(200, 214, 255, 0.16)';
  ctx.fillRect(ts - 11, wallTopY, 2, (maxRow - NORTH_WALL_ROWS) * ts);
  ctx.fillRect(ARENA_W * S - ts + 9, wallTopY, 2, (maxRow - NORTH_WALL_ROWS) * ts);

  // South parapet wall
  const sy = FLOOR_MAX_Y * S;
  const sg = ctx.createLinearGradient(0, sy, 0, sy + ts);
  sg.addColorStop(0.0, '#111529');
  sg.addColorStop(0.12, '#5c6ba3');
  sg.addColorStop(0.22, '#384370');
  sg.addColorStop(0.75, '#222947');
  sg.addColorStop(1.0, '#101426');
  ctx.fillStyle = sg;
  ctx.fillRect(0, sy, ARENA_W * S, ts);

  for (let c = 0; c < ARENA_COLS; c++) {
    const bx = c * ts;
    const h = hash2D(c, 99, seed);
    ctx.fillStyle = 'rgba(10, 12, 24, 0.65)';
    ctx.fillRect(bx, sy + 4, 2, ts - 4);
    if (h > 0.62) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(bx + 6, sy + 10, 24, 4);
    }
  }
}

// =========================================================================
// 8. LIVE ANIMATED EXIT PORTAL (Native 1280x720 HD Swirling Vortex)
// =========================================================================
export function drawExitPortal(ctx, cx, bottomY, time, open) {
  const x = cx * S;
  const by = bottomY * S;

  if (!open) {
    // Dormant dark iron portcullis bars + faint unlit rune crest
    for (let bx = x - 34; bx <= x + 34; bx += 17) {
      ctx.fillStyle = '#181d36';
      ctx.fillRect(bx - 2, by - 55, 4, 55);
      ctx.fillStyle = 'rgba(150, 174, 232, 0.22)';
      ctx.fillRect(bx - 1.5, by - 55, 1.2, 55);
    }
    const pulse = 0.35 + Math.sin(time * 2.6) * 0.14;
    ctx.save();
    ctx.strokeStyle = `rgba(140, 162, 232, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, by - 26, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(110, 130, 199, ${pulse * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, by - 26, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Open Exit Portal: layered swirling HD arcane vortex inside the golden archway!
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const pulse = Math.sin(time * 5.2) * 3;
  // Outer violet swirl halo
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#5f2fe0';
  ctx.beginPath();
  ctx.ellipse(x, by - 27, 40 + pulse * 0.8, 25 + pulse * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Spinning outer rune arc segments
  ctx.strokeStyle = '#b84dff';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 3; i++) {
    const start = time * 2.4 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.ellipse(x, by - 27, 36, 22, 0, start, start + Math.PI * 0.48);
    ctx.stroke();
  }

  // Mid cyan vortex
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = '#39c5ff';
  ctx.beginPath();
  ctx.ellipse(x, by - 27, 29 + Math.cos(time * 6) * 2.4, 18.5, time * 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Inner spinning gold core ring
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#ffe042';
  ctx.beginPath();
  ctx.ellipse(x, by - 27, 17, 11, -time * 2.8, 0, Math.PI * 2);
  ctx.fill();

  // White-hot radiant center
  ctx.globalAlpha = 0.98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(x, by - 27, 9 + Math.sin(time * 9) * 1.6, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rising sparkling HD arcane motes inside vortex
  for (let i = 0; i < 12; i++) {
    const t = (time * 1.15 + i * 0.083) % 1;
    const sx = x + Math.sin(t * 7.5 + i * 2.1) * 28;
    const sy = by - 4 - t * 52;
    ctx.globalAlpha = (1 - t) * 0.95;
    ctx.fillStyle = i % 3 === 0 ? '#ffe042' : i % 2 === 0 ? '#39c5ff' : '#d2abff';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2 * (1 - t * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// =========================================================================
// 9. UNIFIED HIGH-CRAFT HD-2D WEAPON SPRITES (Single-Source 96x96 Caches)
// Shared identically across Title Cards, Bottom HUD Badge & In-Game Wizard!
// =========================================================================
const weaponSpriteCache = new Map();

function renderWeaponSprite96(magicId) {
  const { canvas, ctx } = makeOffscreen(96, 96, true);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (magicId === 'skyrocket') {
    // Ornate dark mahogany & inlaid gold wand wrapped with crimson silk ribbon,
    // carved brass emitter collar, sleek lacquered firework warhead tip & sizzling sparks.
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(-0.66); // Diagonal hero silhouette pointing toward upper-right

    // Grounded soft shadow silhouette backing
    ctx.strokeStyle = '#090714';
    ctx.lineWidth = 10.5;
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();

    // Decorative pommel cap & tiny tassel ring
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.arc(-36, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    const pomG = ctx.createLinearGradient(-41, -5, -31, 5);
    pomG.addColorStop(0, '#fff2b8');
    pomG.addColorStop(0.5, '#d9a441');
    pomG.addColorStop(1, '#6e4914');
    ctx.fillStyle = pomG;
    ctx.beginPath();
    ctx.arc(-36, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b52';
    ctx.beginPath();
    ctx.arc(-36, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Dark mahogany wand shaft
    const woodG = ctx.createLinearGradient(0, -4.5, 0, 4.5);
    woodG.addColorStop(0, '#9a5438');
    woodG.addColorStop(0.35, '#692d1e');
    woodG.addColorStop(0.8, '#3b150e');
    woodG.addColorStop(1, '#240b08');
    ctx.fillStyle = woodG;
    ctx.beginPath();
    ctx.roundRect(-33, -4, 42, 8, 2.5);
    ctx.fill();

    // Gold inlay filigree line along handle
    ctx.strokeStyle = '#f2c96b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-29, -1.6);
    ctx.lineTo(3, -1.6);
    ctx.stroke();

    // Crimson silk ribbon spiral wrapping the mahogany grip
    ctx.strokeStyle = '#8f1326';
    ctx.lineWidth = 4.2;
    for (let rx = -27; rx <= -5; rx += 8.5) {
      ctx.beginPath();
      ctx.moveTo(rx - 2, 4.6);
      ctx.lineTo(rx + 3.2, -4.6);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ff4b62';
    ctx.lineWidth = 1.6;
    for (let rx = -27; rx <= -5; rx += 8.5) {
      ctx.beginPath();
      ctx.moveTo(rx - 2.2, 4.2);
      ctx.lineTo(rx + 2.8, -4.2);
      ctx.stroke();
    }
    // Small fluttering ribbon tail
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(-26, 4);
    ctx.quadraticCurveTo(-30, 12, -37, 14);
    ctx.lineTo(-32, 9);
    ctx.quadraticCurveTo(-28, 7, -23, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e62e49';
    ctx.beginPath();
    ctx.moveTo(-25.5, 4);
    ctx.quadraticCurveTo(-29.5, 11, -35.5, 12.8);
    ctx.lineTo(-31.5, 8.6);
    ctx.quadraticCurveTo(-27.8, 6.8, -23.5, 4);
    ctx.closePath();
    ctx.fill();

    // Carved ornate brass emitter collar
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.roundRect(4, -9.2, 11, 18.4, 2.5);
    ctx.fill();
    const brassG = ctx.createLinearGradient(0, -8, 0, 8);
    brassG.addColorStop(0, '#fff4be');
    brassG.addColorStop(0.32, '#e6b145');
    brassG.addColorStop(0.74, '#9c681a');
    brassG.addColorStop(1, '#54350a');
    ctx.fillStyle = brassG;
    ctx.beginPath();
    ctx.roundRect(5.2, -7.8, 8.6, 15.6, 2);
    ctx.fill();
    // Carved flutes/rivets on collar
    ctx.fillStyle = '#472c09';
    ctx.fillRect(6.5, -5.8, 6, 1.4);
    ctx.fillRect(6.5, 4.4, 6, 1.4);
    ctx.fillStyle = '#ffdf78';
    ctx.fillRect(6.5, -1.0, 6, 2.0);

    // Sleek lacquered firework warhead & fins
    // Swept crimson stabilizers
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(12, -6); ctx.lineTo(5, -14.5); ctx.lineTo(18, -7); ctx.closePath();
    ctx.moveTo(12, 6); ctx.lineTo(5, 14.5); ctx.lineTo(18, 7); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b51d36';
    ctx.beginPath();
    ctx.moveTo(13, -6.2); ctx.lineTo(7.4, -12.6); ctx.lineTo(17, -6.6); ctx.closePath();
    ctx.moveTo(13, 6.2); ctx.lineTo(7.4, 12.6); ctx.lineTo(17, 6.6); ctx.closePath();
    ctx.fill();

    // Lacquered warhead body
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(13, -8.8);
    ctx.lineTo(27.5, -7.2);
    ctx.quadraticCurveTo(38, -4.5, 42, 0);
    ctx.quadraticCurveTo(38, 4.5, 27.5, 7.2);
    ctx.lineTo(13, 8.8);
    ctx.closePath();
    ctx.fill();

    const headG = ctx.createLinearGradient(0, -8, 0, 8);
    headG.addColorStop(0, '#ff8e9b');
    headG.addColorStop(0.28, '#ff334d');
    headG.addColorStop(0.72, '#a8132c');
    headG.addColorStop(1, '#5e0a1a');
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.moveTo(14.2, -7.2);
    ctx.lineTo(27, -5.8);
    ctx.quadraticCurveTo(35.5, -3.5, 39.2, 0);
    ctx.quadraticCurveTo(35.5, 3.5, 27, 5.8);
    ctx.lineTo(14.2, 7.2);
    ctx.closePath();
    ctx.fill();

    // Diagonal gold lacquer chevron stripe
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(18.5, -6.5); ctx.lineTo(22.5, -6.1);
    ctx.lineTo(19.5, 6.4); ctx.lineTo(15.5, 6.8);
    ctx.closePath();
    ctx.fill();

    // Glossy warhead specular streak
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(16, -4.2);
    ctx.lineTo(31, -2.5);
    ctx.stroke();

    // Sizzling incandescent spark cluster at tip (baked cleanly!)
    const tipGlow = ctx.createRadialGradient(40, 0, 0.5, 40, 0, 12);
    tipGlow.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    tipGlow.addColorStop(0.32, 'rgba(255, 224, 66, 0.85)');
    tipGlow.addColorStop(0.7, 'rgba(255, 80, 60, 0.35)');
    tipGlow.addColorStop(1, 'rgba(255, 60, 40, 0)');
    ctx.fillStyle = tipGlow;
    ctx.fillRect(28, -12, 24, 24);

    // Crisp white-hot star rays + embers
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 1.5;
    const rays = [[-3, -9], [7, -7], [9, 1], [6, 8], [-2, 9]];
    for (const [rx, ry] of rays) {
      ctx.beginPath();
      ctx.moveTo(40, 0);
      ctx.lineTo(40 + rx, ry);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(40, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  } else if (magicId === 'romancandle') {
    // Detailed lacquered dark-wood & banded brass pyrotechnic staff with carved arcane rings,
    // triple glowing golden-amber ember vents along the shaft, and flared ornate brass muzzle.
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(-0.62);

    // Thick dark outline base
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.roundRect(-41, -7.8, 72, 15.6, 4);
    ctx.fill();

    // End cap bronze ferrule
    const capG = ctx.createLinearGradient(0, -6.5, 0, 6.5);
    capG.addColorStop(0, '#fff0ad');
    capG.addColorStop(0.45, '#d9a441');
    capG.addColorStop(1, '#59390d');
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.roundRect(-39.5, -6.4, 7, 12.8, 2.5);
    ctx.fill();

    // Lacquered dark-wood pyrotechnic barrel
    const barrelG = ctx.createLinearGradient(0, -6.5, 0, 6.5);
    barrelG.addColorStop(0, '#7c5334');
    barrelG.addColorStop(0.32, '#472a19');
    barrelG.addColorStop(0.76, '#26140c');
    barrelG.addColorStop(1, '#140905');
    ctx.fillStyle = barrelG;
    ctx.fillRect(-33, -6.2, 62, 12.4);

    // Subtle lacquer top sheen line
    ctx.strokeStyle = 'rgba(255, 224, 175, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-31, -3.9);
    ctx.lineTo(25, -3.9);
    ctx.stroke();

    // Triple glowing golden-amber ember vents along the shaft
    for (const vx of [-21, -4, 13]) {
      // Recessed vent slit
      ctx.fillStyle = '#120806';
      ctx.beginPath();
      ctx.roundRect(vx - 4.2, -2.9, 8.4, 5.8, 2);
      ctx.fill();
      // Vent halo
      const vg = ctx.createRadialGradient(vx, 0, 0.5, vx, 0, 7);
      vg.addColorStop(0, 'rgba(255, 255, 210, 0.96)');
      vg.addColorStop(0.45, 'rgba(255, 200, 50, 0.85)');
      vg.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(vx, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      // White-hot ember slit core
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.roundRect(vx - 2.6, -1.4, 5.2, 2.8, 1);
      ctx.fill();
    }

    // Carved arcane banded brass rings separating vents
    for (const bx of [-28, -12.5, 4.5, 21.5]) {
      ctx.fillStyle = '#090714';
      ctx.beginPath();
      ctx.roundRect(bx - 1.2, -9.2, 6.8, 18.4, 2);
      ctx.fill();
      const rg = ctx.createLinearGradient(0, -8, 0, 8);
      rg.addColorStop(0, '#fff4be');
      rg.addColorStop(0.35, '#e6b145');
      rg.addColorStop(0.75, '#9c681a');
      rg.addColorStop(1, '#4f3309');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.roundRect(bx, -8, 4.4, 16, 1.5);
      ctx.fill();
      ctx.fillStyle = '#472c09';
      ctx.fillRect(bx + 1.4, -7.2, 1.4, 14.4);
    }

    // Flared ornate brass muzzle glowing hot with triple sparks
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(25, -8.5);
    ctx.lineTo(38, -12.8);
    ctx.quadraticCurveTo(42.5, 0, 38, 12.8);
    ctx.lineTo(25, 8.5);
    ctx.closePath();
    ctx.fill();

    const muzG = ctx.createLinearGradient(0, -12, 0, 12);
    muzG.addColorStop(0, '#fff5c4');
    muzG.addColorStop(0.3, '#e6b145');
    muzG.addColorStop(0.75, '#9c6518');
    muzG.addColorStop(1, '#4d2f07');
    ctx.fillStyle = muzG;
    ctx.beginPath();
    ctx.moveTo(26.2, -7.2);
    ctx.lineTo(36.5, -11.0);
    ctx.quadraticCurveTo(40.2, 0, 36.5, 11.0);
    ctx.lineTo(26.2, 7.2);
    ctx.closePath();
    ctx.fill();

    // Glowing furnace mouth interior
    const mGlow = ctx.createRadialGradient(38, 0, 0.5, 38, 0, 13);
    mGlow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    mGlow.addColorStop(0.35, 'rgba(255, 224, 66, 0.92)');
    mGlow.addColorStop(0.72, 'rgba(255, 120, 28, 0.45)');
    mGlow.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = mGlow;
    ctx.beginPath();
    ctx.arc(38, 0, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.ellipse(36.8, 0, 3.4, 7.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small triple flare sparks emerging from muzzle
    for (const [sx, sy, sr] of [[42, -9, 2.2], [44, 0, 2.8], [42, 9, 2.2]]) {
      ctx.fillStyle = '#ffe57a';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx - 0.4, sy - 0.4, sr * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // Mortar Grimoire: rich leather-bound open arcane spellbook with gold corner clasps,
    // embossed spine, glowing parchment pages with crisp tiny runes, crimson bookmark tassel,
    // and radiant hovering sapphire-cyan mortar orb crackling above the pages!
    ctx.save();
    ctx.translate(48, 56);

    // Subtle magical aura behind open pages
    const pageAura = ctx.createRadialGradient(0, -16, 4, 0, -16, 40);
    pageAura.addColorStop(0, 'rgba(92, 214, 255, 0.42)');
    pageAura.addColorStop(0.55, 'rgba(56, 130, 255, 0.16)');
    pageAura.addColorStop(1, 'rgba(20, 40, 120, 0)');
    ctx.fillStyle = pageAura;
    ctx.fillRect(-44, -54, 88, 76);

    // Outer dark leather book cover (open V-angle perspective)
    ctx.fillStyle = '#080714';
    ctx.beginPath();
    ctx.moveTo(-39, -12);
    ctx.lineTo(-2, -3);
    ctx.lineTo(2, -3);
    ctx.lineTo(39, -12);
    ctx.lineTo(37, 22);
    ctx.lineTo(3, 29);
    ctx.lineTo(-3, 29);
    ctx.lineTo(-37, 22);
    ctx.closePath();
    ctx.fill();

    // Rich royal midnight-indigo leather cover faces
    const covL = ctx.createLinearGradient(-36, -8, -2, 24);
    covL.addColorStop(0, '#364d9c');
    covL.addColorStop(0.6, '#1f2e66');
    covL.addColorStop(1, '#101838');
    ctx.fillStyle = covL;
    ctx.beginPath();
    ctx.moveTo(-36.5, -10);
    ctx.lineTo(-2.5, -1);
    ctx.lineTo(-2.5, 26.5);
    ctx.lineTo(-34.5, 19.5);
    ctx.closePath();
    ctx.fill();

    const covR = ctx.createLinearGradient(2, -2, 36, 22);
    covR.addColorStop(0, '#2a3d82');
    covR.addColorStop(0.6, '#1a2654');
    covR.addColorStop(1, '#0d1330');
    ctx.fillStyle = covR;
    ctx.beginPath();
    ctx.moveTo(2.5, -1);
    ctx.lineTo(36.5, -10);
    ctx.lineTo(34.5, 19.5);
    ctx.lineTo(2.5, 26.5);
    ctx.closePath();
    ctx.fill();

    // Embossed gold corner clasps
    const claspG = ctx.createLinearGradient(-36, -12, 36, 24);
    claspG.addColorStop(0, '#fff2b8');
    claspG.addColorStop(0.5, '#e0ac42');
    claspG.addColorStop(1, '#855b14');
    ctx.fillStyle = claspG;
    // Top-left & bottom-left
    ctx.beginPath(); ctx.moveTo(-37, -10); ctx.lineTo(-28, -7.8); ctx.lineTo(-36.2, -1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-35, 20); ctx.lineTo(-26, 22); ctx.lineTo(-35.8, 11); ctx.closePath(); ctx.fill();
    // Top-right & bottom-right
    ctx.beginPath(); ctx.moveTo(37, -10); ctx.lineTo(28, -7.8); ctx.lineTo(36.2, -1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(35, 20); ctx.lineTo(26, 22); ctx.lineTo(35.8, 11); ctx.closePath(); ctx.fill();

    // Thick stacked parchment page block sides
    ctx.fillStyle = '#c9bfab';
    ctx.beginPath();
    ctx.moveTo(-32.5, 15.5); ctx.lineTo(-2, 22.8); ctx.lineTo(-2, 25.4); ctx.lineTo(-33, 18.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b3a894';
    ctx.beginPath();
    ctx.moveTo(32.5, 15.5); ctx.lineTo(2, 22.8); ctx.lineTo(2, 25.4); ctx.lineTo(33, 18.2); ctx.closePath(); ctx.fill();

    // Curved open glowing parchment pages
    const pageG = ctx.createLinearGradient(-32, -8, 32, 18);
    pageG.addColorStop(0, '#fff9eb');
    pageG.addColorStop(0.42, '#f0e7d5');
    pageG.addColorStop(0.5, '#d6ccb8');
    pageG.addColorStop(0.62, '#f5eee0');
    pageG.addColorStop(1, '#fffaf0');
    ctx.fillStyle = pageG;
    // Left page
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.quadraticCurveTo(-17, -10, -32.5, -9);
    ctx.lineTo(-32, 16);
    ctx.quadraticCurveTo(-17, 13, -2, 22.5);
    ctx.closePath();
    ctx.fill();
    // Right page
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(17, -10, 32.5, -9);
    ctx.lineTo(32, 16);
    ctx.quadraticCurveTo(17, 13, 2, 22.5);
    ctx.closePath();
    ctx.fill();

    // Tiny crisp arcane runes inked on both pages
    ctx.strokeStyle = 'rgba(42, 74, 156, 0.72)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const ly = -2.5 + i * 4.6;
      ctx.beginPath();
      ctx.moveTo(-26, ly);
      ctx.lineTo(-8, ly + 1.8);
      ctx.stroke();
    }
    // Right page arcane diagram circle + rune ticks
    ctx.strokeStyle = 'rgba(32, 118, 199, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(17, 5.5, 8.2, 7.2, 0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(17, -1.5); ctx.lineTo(17, 12.5);
    ctx.moveTo(9, 5.5); ctx.lineTo(25, 5.5);
    ctx.stroke();
    ctx.fillStyle = '#39c5ff';
    ctx.beginPath(); ctx.arc(17, 5.5, 2.2, 0, Math.PI * 2); ctx.fill();

    // Embossed gold spine binding
    ctx.fillStyle = claspG;
    ctx.beginPath();
    ctx.roundRect(-3.4, -2, 6.8, 30, 2);
    ctx.fill();

    // Flowing crimson bookmark tassel hanging below spine
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(-2.5, 22);
    ctx.lineTo(3.5, 22);
    ctx.lineTo(6.5, 36);
    ctx.lineTo(0.5, 32.5);
    ctx.lineTo(-4.5, 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e02847';
    ctx.beginPath();
    ctx.moveTo(-1.2, 22.5);
    ctx.lineTo(2.4, 22.5);
    ctx.lineTo(4.8, 33.8);
    ctx.lineTo(0.5, 31.0);
    ctx.lineTo(-3.1, 33.8);
    ctx.closePath();
    ctx.fill();

    // Radiant hovering sapphire-cyan mortar orb crackling above the open pages!
    const oy = -23;
    const orbAura = ctx.createRadialGradient(0, oy, 2, 0, oy, 22);
    orbAura.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    orbAura.addColorStop(0.28, 'rgba(130, 232, 255, 0.90)');
    orbAura.addColorStop(0.58, 'rgba(42, 168, 255, 0.56)');
    orbAura.addColorStop(1, 'rgba(30, 90, 255, 0)');
    ctx.fillStyle = orbAura;
    ctx.beginPath();
    ctx.arc(0, oy, 22, 0, Math.PI * 2);
    ctx.fill();

    // Crackling curved arcane ring arcs around orb
    ctx.strokeStyle = '#9ef2ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, oy, 16, 6.2, -0.35, 0.1, Math.PI * 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#ffe585';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, oy, 14.5, 5.2, 0.48, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Solid crystalline sapphire-cyan core sphere
    const orbG = ctx.createRadialGradient(-3.5, oy - 3.5, 1.5, 0, oy, 11.5);
    orbG.addColorStop(0, '#ffffff');
    orbG.addColorStop(0.32, '#9cecff');
    orbG.addColorStop(0.7, '#229cff');
    orbG.addColorStop(1, '#1044a8');
    ctx.fillStyle = orbG;
    ctx.beginPath();
    ctx.arc(0, oy, 10.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-3.5, oy - 3.5, 3.6, 2.2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  return canvas;
}

export function getWeaponSpriteHD(magicId) {
  const key = magicId || 'skyrocket';
  if (weaponSpriteCache.has(key)) return weaponSpriteCache.get(key);
  const sprite = renderWeaponSprite96(key);
  weaponSpriteCache.set(key, sprite);
  return sprite;
}

export function drawWeaponIconHD(ctx, magicId, cx, cy, _color, _time = 0, scale = 1) {
  const sprite = getWeaponSpriteHD(magicId);
  const drawSize = 96 * scale;
  ctx.drawImage(sprite, cx - drawSize / 2, cy - drawSize / 2, drawSize, drawSize);
}

export function drawEquippedWeapon(ctx, cx, cy, angle, magicDef, time, recoil = 0) {
  const push = (Math.max(0, 1 - recoil) * 2.5 - 2.5) * S;
  const dist = 12.5 * S + push;
  const wx = cx + Math.cos(angle) * dist;
  const wy = cy + Math.sin(angle) * dist;
  const sprite = getWeaponSpriteHD(magicDef.id);
  const drawSize = magicDef.id === 'mortar' ? 50 : 54;

  ctx.save();
  ctx.translate(wx, wy);

  if (magicDef.id === 'mortar') {
    const bob = Math.sin(time * 6.0) * 2.8;
    ctx.translate(0, bob);
    // Subtle tilt toward aim while keeping the open grimoire readable
    ctx.rotate(Math.sin(angle) * 0.14);
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    // Animated hovering orb glow tinted subtly toward active CORE color
    drawGlow(ctx, 0, -drawSize * 0.19, 17 + Math.sin(time * 10) * 2, magicDef.color, 0.52, 'lighter');
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(Math.cos(time * 5.2) * 5, -drawSize * 0.19 + Math.sin(time * 5.2) * 3, 2.0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Rotate sprite so its upper-right diagonal tip aligns precisely with aim angle!
    const baseSpriteAngle = magicDef.id === 'skyrocket' ? -0.66 : -0.62;
    ctx.rotate(angle - baseSpriteAngle);
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

    // Animated sizzling muzzle spark tinted subtly toward active CORE color
    const tipDist = magicDef.id === 'skyrocket' ? drawSize * 0.42 : drawSize * 0.40;
    const tipX = Math.cos(baseSpriteAngle) * tipDist;
    const tipY = Math.sin(baseSpriteAngle) * tipDist;
    const pulse = 0.82 + Math.sin(time * 26) * 0.24;
    drawGlow(ctx, tipX, tipY, 16 * pulse, magicDef.color, 0.58, 'lighter');
    ctx.fillStyle = '#fff5bd';
    ctx.beginPath();
    ctx.arc(
      tipX + Math.sin(time * 39) * 1.4,
      tipY + Math.cos(time * 33) * 1.4,
      1.9 * pulse,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

// =========================================================================
// 10. CACHED HD MINI-ICONS (32x32 canvases for Passives, Actives, Utilities,
//     Cursed, Direction & Shape items — used in Reward Cards & RoR2 Bar!)
// =========================================================================
const itemIconCache = new Map();

function renderItemIcon32(itemId, colorHex = '#ffe042') {
  const { canvas, ctx } = makeOffscreen(32, 32, true);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const cx = 16;
  const cy = 16;

  // Soft backing glow baked once
  const bg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 15);
  const { r, g, b } = hexToRgb(colorHex);
  bg.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
  bg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 32, 32);

  ctx.strokeStyle = '#090814';
  ctx.lineWidth = 3.2;

  switch (itemId) {
    // --- Patch 4D-3: +22 New Passives ---
    case 'extended_fuse':
      // Long coiled golden-tan fuse spiral with bright lit tip
      ctx.strokeStyle = '#f4c97e'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(15, 17, 9, 0.2, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(15, 17, 4.8, 0.8, Math.PI * 2.2); ctx.stroke();
      ctx.fillStyle = '#ff5e3a'; ctx.beginPath(); ctx.arc(24, 14, 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9d6'; ctx.beginPath(); ctx.arc(24, 14, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'first_strike_fuse':
      // Piercing orange dagger/lance tip bursting from diamond glint
      ctx.fillStyle = '#ff7043';
      ctx.beginPath(); ctx.moveTo(27, 5); ctx.lineTo(13, 15); ctx.lineTo(17, 19); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffe085'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(15, 17); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(24, 8, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'lens_of_brilliance':
      // Gleaming crimson monocle / optic lens with specular glint
      ctx.fillStyle = '#401424'; ctx.beginPath(); ctx.arc(16, 16, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(16, 16, 7.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(16, 16, 9.6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(13, 13, 2.8, 1.5, -0.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'serrated_cinders':
      // Jagged crimson-ember bleeding shard / sawtooth blade
      ctx.fillStyle = '#e64a4a';
      ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(12, 16); ctx.lineTo(9, 13); ctx.lineTo(18, 9); ctx.lineTo(26, 6); ctx.lineTo(20, 17); ctx.lineTo(15, 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff9aa6'; ctx.beginPath(); ctx.arc(20, 23, 2.2, 0, Math.PI * 2); ctx.arc(25, 20, 1.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'cinder_brooch':
      // Ornate golden-amber hexagonal barrier brooch gem
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(26, 11); ctx.lineTo(26, 21); ctx.lineTo(16, 28); ctx.lineTo(6, 21); ctx.lineTo(6, 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff5c4';
      ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(22, 13); ctx.lineTo(22, 19); ctx.lineTo(16, 24); ctx.lineTo(10, 19); ctx.lineTo(10, 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(14, 13, 2.0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'adrenaline_wick':
      // Sweeping emerald-gold winged speed bolt
      ctx.strokeStyle = '#6cff9f'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(4, 22); ctx.quadraticCurveTo(14, 22, 19, 10); ctx.lineTo(28, 7); ctx.stroke();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(6, 15); ctx.lineTo(14, 15); ctx.moveTo(8, 26); ctx.lineTo(18, 26); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(27, 7, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'blast_apron':
      // Reinforced riveted steel/leather smith apron
      ctx.fillStyle = '#5c667e';
      ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(22, 6); ctx.lineTo(25, 26); ctx.lineTo(7, 26); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#cbd5e8'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#ffd04d'; ctx.fillRect(10, 12, 12, 2.4);
      ctx.fillStyle = '#dbe4f5'; ctx.beginPath(); ctx.arc(12, 21, 1.4, 0, Math.PI * 2); ctx.arc(20, 21, 1.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'blackpowder_gasoline':
      // Red fuel canister with bright orange flame lick
      ctx.fillStyle = '#cc2929'; ctx.beginPath(); ctx.roundRect(7, 11, 14, 16, 3); ctx.fill();
      ctx.fillStyle = '#ff6b2b'; ctx.beginPath(); ctx.moveTo(22, 22); ctx.quadraticCurveTo(28, 15, 23, 8); ctx.quadraticCurveTo(20, 14, 19, 19); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe042'; ctx.beginPath(); ctx.arc(22.5, 17, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#801515'; ctx.fillRect(10, 7, 8, 4);
      break;
    case 'bottle_rocket_pack':
      // Trio of bundled upward skyrockets
      for (const [rx, ry, col] of [[10, 10, '#ff5e3a'], [16, 6, '#ffe042'], [22, 11, '#ff8552']]) {
        ctx.fillStyle = '#f2e8cf'; ctx.fillRect(rx - 2, ry + 5, 4, 12);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(rx - 3.6, ry + 6); ctx.lineTo(rx, ry); ctx.lineTo(rx + 3.6, ry + 6); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#a67b4f'; ctx.fillRect(7, 17, 18, 3);
      break;
    case 'executioners_fuse':
      // Sharp crimson-silver guillotine executioner blade
      ctx.fillStyle = '#d4dce8';
      ctx.beginPath(); ctx.moveTo(7, 5); ctx.lineTo(25, 5); ctx.lineTo(25, 17); ctx.lineTo(7, 26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff2e55';
      ctx.beginPath(); ctx.moveTo(7, 23); ctx.lineTo(25, 14); ctx.lineTo(25, 18); ctx.lineTo(7, 27); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(9, 7, 12, 2);
      break;
    case 'solar_ring':
      // Fiery golden-orange molten ring band
      ctx.strokeStyle = '#ff8c24'; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.ellipse(cx, cy, 10.5, 8.2, -0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe866'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(cx, cy, 10.5, 8.2, -0.3, 0, Math.PI * 1.3); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(23, 10, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'frost_ring':
      // Glacial cyan-white crystal ring band
      ctx.strokeStyle = '#39c5ff'; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.ellipse(cx, cy, 10.5, 8.2, 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#e0faff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(cx, cy, 10.5, 8.2, 0.3, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(9, 10, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'frenzy_flint':
      // Twin blazing spark strikers crossing over ember glow
      ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.moveTo(6, 25); ctx.lineTo(25, 7); ctx.stroke();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(7, 8); ctx.lineTo(24, 25); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 16, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'tesla_coil':
      // Copper coil tower topped with glowing cyan electric sphere & mini arcs
      ctx.fillStyle = '#c4833d'; ctx.fillRect(12, 13, 8, 13);
      ctx.fillStyle = '#6e4716'; ctx.fillRect(9, 24, 14, 4);
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(11, 16); ctx.lineTo(21, 16); ctx.moveTo(11, 20); ctx.lineTo(21, 20); ctx.stroke();
      ctx.fillStyle = '#63f2ff'; ctx.beginPath(); ctx.arc(16, 9, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 9, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'blizzard_halo':
      // Swirling icy halo snowflake ring
      ctx.strokeStyle = '#88e5ff'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(16, 5); ctx.lineTo(16, 27); ctx.moveTo(5, 16); ctx.lineTo(27, 16);
      ctx.moveTo(8, 8); ctx.lineTo(24, 24); ctx.moveTo(24, 8); ctx.lineTo(8, 24); ctx.stroke();
      break;
    case 'chain_detonator':
      // Fiery linked shockwave starburst
      ctx.strokeStyle = '#ff4f38'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(11, 18, 6.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(21, 13, 6.2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffe042'; ctx.beginPath(); ctx.arc(16, 16, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 16, 2.0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'heavy_shell_casing':
      // Thick brass mortar casing with concussion ring
      ctx.fillStyle = '#d6a456'; ctx.beginPath(); ctx.roundRect(10, 6, 12, 19, 3); ctx.fill();
      ctx.fillStyle = '#ffe8a8'; ctx.fillRect(10, 9, 12, 3);
      ctx.fillStyle = '#5c3c14'; ctx.fillRect(8, 22, 16, 4);
      ctx.strokeStyle = '#ff9e3d'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(16, 16, 11.5, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'twin_fuse_chamber':
      // Twin glowing golden dash charge chevrons / cylinders
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.roundRect(6, 9, 8, 16, 3); ctx.roundRect(18, 9, 8, 16, 3); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(8, 11, 3, 6); ctx.fillRect(20, 11, 3, 6);
      ctx.fillStyle = '#ff5e3a'; ctx.beginPath(); ctx.arc(10, 7, 2.5, 0, Math.PI * 2); ctx.arc(22, 7, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'spark_clover':
      // Radiant 4-leaf emerald luck clover
      ctx.fillStyle = '#29e07c';
      for (const [lx, ly] of [[12, 11], [20, 11], [12, 19], [20, 19]]) {
        ctx.beginPath(); ctx.arc(lx, ly, 5.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#1b8a4e'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(16, 20); ctx.quadraticCurveTo(18, 26, 22, 29); ctx.stroke();
      ctx.fillStyle = '#e5ffe8'; ctx.beginPath(); ctx.arc(16, 15, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'ceremonial_rockets':
      // Three crimson-magenta spirit rockets radiating outward
      for (const ang of [-0.6, 0, 0.6]) {
        ctx.save(); ctx.translate(16, 22); ctx.rotate(ang);
        ctx.fillStyle = '#ff3d7f'; ctx.beginPath(); ctx.roundRect(-2.5, -14, 5, 11, 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-3, -13); ctx.lineTo(0, -18); ctx.lineTo(3, -13); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      break;
    case 'soulbound_fuse':
      // Cyan spirit hourglass / tethered glowing crystal link
      ctx.fillStyle = '#7ce2ff';
      ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(25, 16); ctx.lineTo(16, 28); ctx.lineTo(7, 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(16, 16, 5.5, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'shattering_prism':
      // Fractured violet-cyan prism shattering into shards
      ctx.fillStyle = '#e070ff';
      ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(27, 23); ctx.lineTo(5, 23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#090814'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(16, 5); ctx.lineTo(14, 15); ctx.lineTo(19, 17); ctx.lineTo(15, 24); ctx.stroke();
      ctx.fillStyle = '#9effff'; ctx.beginPath(); ctx.arc(24, 9, 2.2, 0, Math.PI * 2); ctx.arc(7, 12, 1.8, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Patch 4D-3: +3 New Directions ---
    case 'boomerang_arc':
      // Sweeping cyan crescent boomerang returning in an arc
      ctx.strokeStyle = '#45f5ff'; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(18, 17, 10.5, Math.PI * 0.72, Math.PI * 1.92); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(18, 17, 10.5, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(10, 24, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'rear_exhaust':
      // Back-firing opposing dual-thruster arrows
      ctx.strokeStyle = '#ff7847'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(4, 16); ctx.lineTo(28, 16); ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.moveTo(2, 16); ctx.lineTo(9, 11); ctx.lineTo(9, 21); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(30, 16); ctx.lineTo(23, 11); ctx.lineTo(23, 21); ctx.closePath(); ctx.fill();
      break;
    case 'split_volley':
      // Single shaft splitting mid-flight into two diverging neon bolts
      ctx.strokeStyle = '#ff9eed'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(5, 22); ctx.lineTo(15, 16); ctx.lineTo(25, 8); ctx.moveTo(15, 16); ctx.lineTo(27, 22); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(15, 16, 2.6, 0, Math.PI * 2); ctx.arc(26, 7, 2.2, 0, Math.PI * 2); ctx.arc(27, 22, 2.2, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Patch 4D-3: +3 New Shapes ---
    case 'saturn_ring':
      // Hollow golden shockwave planet ring
      ctx.strokeStyle = '#ffd470'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(cx, cy, 12.5, 5.2, -0.35, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#3b2e18'; ctx.beginPath(); ctx.arc(cx, cy, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffe8a8'; ctx.lineWidth = 1.8; ctx.stroke();
      break;
    case 'roman_fountain':
      // Spraying golden-orange vertical geyser arcs
      for (const s of [-9, -4, 0, 4, 9]) {
        ctx.strokeStyle = s === 0 ? '#fff3b8' : '#ff9e44'; ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.moveTo(16, 26); ctx.quadraticCurveTo(16 + s * 0.6, 10, 16 + s, 7 + Math.abs(s) * 0.4); ctx.stroke();
      }
      ctx.fillStyle = '#d6a456'; ctx.fillRect(11, 23, 10, 5);
      break;
    case 'singularity_shell':
      // Dark violet void core pulling inward neon rings
      ctx.strokeStyle = '#a56eff'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0.2, 2.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 11.5, 3.3, 5.2); ctx.stroke();
      ctx.fillStyle = '#0d041a'; ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e070ff'; ctx.lineWidth = 1.6; ctx.stroke();
      break;

    // --- Patch 4D-3: +3 New Actives ---
    case 'starfall_barrage':
      // Trio of bright vertical firework light pillars dropping down
      for (const [px, col] of [[9, '#ff4060'], [16, '#ffd466'], [23, '#5ce1ff']]) {
        ctx.fillStyle = col; ctx.fillRect(px - 2, 4, 4, 21);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(px - 0.8, 4, 1.6, 21);
        ctx.fillStyle = '#ffe8a8'; ctx.beginPath(); ctx.ellipse(px, 25, 4.2, 2.0, 0, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case 'chrono_spark':
      // Glowing cyan-gold arcane hourglass
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(23, 6); ctx.lineTo(16, 16); ctx.lineTo(23, 26); ctx.lineTo(9, 26); ctx.lineTo(16, 16); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#5ef2ff'; ctx.beginPath(); ctx.moveTo(11, 24); ctx.lineTo(21, 24); ctx.lineTo(16, 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9effff'; ctx.beginPath(); ctx.arc(16, 11, 2.2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'pyro_decoy':
      // Glowing magenta-pink wizard hologram silhouette
      ctx.strokeStyle = '#ff70e0'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(16, 25, 9, 3.2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff70e0';
      ctx.beginPath(); ctx.moveTo(10, 24); ctx.lineTo(16, 5); ctx.lineTo(22, 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 16, 2.4, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Patch 4D-3: +3 New Cursed ---
    case 'berserkers_match':
      // Blazing crimson cracked matchstick
      ctx.strokeStyle = '#a8643a'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(7, 26); ctx.lineTo(20, 13); ctx.stroke();
      ctx.fillStyle = '#ff385c'; ctx.beginPath(); ctx.arc(22, 11, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe042'; ctx.beginPath(); ctx.arc(22, 11, 3.0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'chaos_clockwork':
      // Cracked cyan-violet arcane gear with lightning slash
      ctx.strokeStyle = '#5ce1ff'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(cx, cy, 8.2, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.fillStyle = '#e03bff'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#ffe042'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(19, 8); ctx.lineTo(13, 16); ctx.lineTo(18, 16); ctx.lineTo(13, 24); ctx.stroke();
      break;
    case 'colossus_powder':
      // Massive heavy iron mortar bomb shell glowing fiery orange
      ctx.fillStyle = '#241824'; ctx.beginPath(); ctx.arc(16, 17, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff8c42'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#ff5a36'; ctx.beginPath(); ctx.arc(16, 17, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(21, 6, 3.0, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Passives ---
    case 'encore_spark':
      // Twin orbiting mini-star sparks
      ctx.fillStyle = '#FFE042';
      ctx.beginPath(); ctx.arc(11, 20, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff5c4'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(17, 15, 9, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(22, 5); ctx.lineTo(24, 10); ctx.lineTo(29, 12); ctx.lineTo(24, 14); ctx.lineTo(22, 19); ctx.lineTo(20, 14); ctx.lineTo(15, 12); ctx.lineTo(20, 10); ctx.closePath(); ctx.fill();
      break;
    case 'gunpowder_boots':
      // Boot silhouette + popping blast flame
      ctx.fillStyle = '#6b3e26';
      ctx.beginPath(); ctx.roundRect(10, 8, 9, 13, 2); ctx.roundRect(10, 17, 15, 6, 2.5); ctx.fill();
      ctx.fillStyle = '#ff8c24';
      ctx.beginPath(); ctx.arc(8, 22, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe042';
      ctx.beginPath(); ctx.arc(8, 22, 2.1, 0, Math.PI * 2); ctx.fill();
      break;
    case 'quick_match':
      // Burning fast fuse spark line
      ctx.strokeStyle = '#d9b57c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(5, 24); ctx.quadraticCurveTo(14, 24, 17, 14); ctx.quadraticCurveTo(19, 8, 24, 9); ctx.stroke();
      ctx.fillStyle = '#ff5e3a'; ctx.beginPath(); ctx.arc(24, 9, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9d6'; ctx.beginPath(); ctx.arc(24, 9, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'packed_shell':
      // Banded thick firework mortar shell
      ctx.fillStyle = '#2b1b24'; ctx.beginPath(); ctx.arc(16, 17, 9.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff3b4e'; ctx.beginPath(); ctx.arc(16, 17, 7.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.fillRect(9, 15.2, 14, 3.6);
      ctx.strokeStyle = '#fff0b3'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(16, 8); ctx.quadraticCurveTo(20, 4, 23, 6); ctx.stroke();
      break;
    case 'siphon_wick':
      // Emerald glowing heart-ember drop
      ctx.fillStyle = '#4dff6e';
      ctx.beginPath(); ctx.moveTo(16, 5); ctx.quadraticCurveTo(26, 15, 23, 22); ctx.quadraticCurveTo(16, 28, 9, 22); ctx.quadraticCurveTo(6, 15, 16, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.rect(14.6, 14, 2.8, 7.5); ctx.rect(12.2, 16.4, 7.5, 2.8); ctx.fill();
      break;
    case 'static_fuse':
      // Sharp lightning bolt
      ctx.fillStyle = '#ffe854';
      ctx.beginPath(); ctx.moveTo(19, 3); ctx.lineTo(8, 17); ctx.lineTo(15, 17); ctx.lineTo(12, 29); ctx.lineTo(25, 14); ctx.lineTo(17, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(18, 7); ctx.lineTo(11, 16); ctx.lineTo(16, 16); ctx.lineTo(15, 23); ctx.lineTo(21, 15); ctx.lineTo(16, 15); ctx.closePath(); ctx.fill();
      break;
    case 'echo_powder':
      // Concentric echo ripple rings
      for (const [rad, al] of [[12, 0.45], [8.5, 0.78], [5, 1]]) {
        ctx.strokeStyle = `rgba(184, 77, 255, ${al})`; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'chromatic_resonance':
      // Intersecting glowing prism triad
      ctx.strokeStyle = '#ff3b4e'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(13, 19, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe042'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(19, 19, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#39c5ff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(16, 12, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 16, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'blast_catalyst':
      // Alchemical diamond vial bursting amber
      ctx.fillStyle = '#ff9e3d';
      ctx.beginPath(); ctx.moveTo(16, 5); ctx.lineTo(26, 16); ctx.lineTo(16, 27); ctx.lineTo(6, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe885';
      ctx.beginPath(); ctx.moveTo(16, 9.5); ctx.lineTo(21.5, 16); ctx.lineTo(16, 22.5); ctx.lineTo(10.5, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(14, 13, 2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'overclocked_fuse':
      // Glowing winged golden hourglass / turbo dial
      ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff0b3';
      ctx.beginPath(); ctx.moveTo(16, 16); ctx.lineTo(22, 10); ctx.lineTo(17, 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff3b4e'; ctx.beginPath(); ctx.arc(cx, cy, 2.8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'pyro_shield':
      // Ornate arcane crest shield
      ctx.fillStyle = '#1e4280';
      ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(26, 8); ctx.quadraticCurveTo(25, 22, 16, 28); ctx.quadraticCurveTo(7, 22, 6, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6ed8ff'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#b3f2ff'; ctx.beginPath(); ctx.moveTo(16, 9); ctx.lineTo(20, 15); ctx.lineTo(16, 21); ctx.lineTo(12, 15); ctx.closePath(); ctx.fill();
      break;
    case 'spark_magnet':
      // Golden horseshoe magnet attracting spark
      ctx.strokeStyle = '#ffd452'; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(16, 15, 8.2, Math.PI, 0, true); ctx.stroke();
      ctx.fillStyle = '#ff3b52'; ctx.fillRect(6, 11, 4.4, 5.2);
      ctx.fillStyle = '#39c5ff'; ctx.fillRect(21.6, 11, 4.4, 5.2);
      ctx.fillStyle = '#fff9d6'; ctx.beginPath(); ctx.arc(16, 9, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'grand_convergence':
      // Orbital meteor sigil descending
      ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(16, 22, 11, 4.2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffe042';
      ctx.beginPath(); ctx.moveTo(16, 24); ctx.lineTo(11, 6); ctx.lineTo(21, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 20, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'infinite_encore':
      // Glowing magenta infinity loop
      ctx.strokeStyle = '#ff2ecc'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(11, 16, 6.2, 4.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(21, 16, 6.2, 4.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, 16, 2.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'masterwork_sigil':
      // Radiant gilded crown-star sigil
      ctx.fillStyle = '#ffd45e';
      ctx.beginPath(); ctx.moveTo(5, 22); ctx.lineTo(8, 10); ctx.lineTo(13, 15); ctx.lineTo(16, 6); ctx.lineTo(19, 15); ctx.lineTo(24, 10); ctx.lineTo(27, 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#45f5ff'; ctx.beginPath(); ctx.arc(16, 18, 2.8, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Actives ---
    case 'grand_finale':
      for (const [rx, ry, col] of [[9, 14, '#ff3b52'], [16, 8, '#ffe042'], [23, 15, '#39c5ff']]) {
        ctx.strokeStyle = col; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(rx, 26); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(rx, ry, 3.0, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case 'pinwheel_turret':
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * Math.PI / 2);
        ctx.fillStyle = i % 2 === 0 ? '#ffe042' : '#ff8c24';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -3, 11, 6); ctx.lineTo(3, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'black_powder_keg':
      ctx.fillStyle = '#6b3e26'; ctx.beginPath(); ctx.roundRect(8, 7, 16, 19, 4); ctx.fill();
      ctx.fillStyle = '#e6b145'; ctx.fillRect(8, 11, 16, 2.6); ctx.fillRect(8, 19, 16, 2.6);
      ctx.fillStyle = '#ff5a36'; ctx.beginPath(); ctx.arc(23, 7, 3.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'smoke_veil':
      ctx.fillStyle = '#a59eff';
      for (const [sx, sy, sr] of [[11, 18, 6], [17, 14, 7], [22, 19, 5.5]]) {
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#eceaff'; ctx.beginPath(); ctx.arc(16, 13, 3.8, 0, Math.PI * 2); ctx.fill();
      break;

    // --- Utilities ---
    case 'gamblers_flint':
      ctx.fillStyle = '#ffd04d';
      ctx.beginPath(); ctx.roundRect(7, 7, 18, 18, 4); ctx.fill();
      ctx.fillStyle = '#1d160a';
      for (const [dx, dy] of [[12, 12], [20, 12], [16, 16], [12, 20], [20, 20]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case 'censors_seal':
      ctx.fillStyle = '#cc2244'; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd0d8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(11, 11); ctx.lineTo(21, 21); ctx.moveTo(21, 11); ctx.lineTo(11, 21); ctx.stroke();
      break;
    case 'vital_ember':
      ctx.fillStyle = '#4dff88';
      ctx.beginPath(); ctx.arc(12, 13, 5.5, 0, Math.PI * 2); ctx.arc(20, 13, 5.5, 0, Math.PI * 2);
      ctx.moveTo(7, 15); ctx.lineTo(16, 26); ctx.lineTo(25, 15); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(11, 11, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'master_pyrotech_kit':
      ctx.fillStyle = '#5ef2ff'; ctx.beginPath(); ctx.roundRect(6, 11, 20, 14, 3); ctx.fill();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.roundRect(12, 6, 8, 5, 2); ctx.stroke();
      ctx.fillStyle = '#ffe066'; ctx.fillRect(14, 15, 4, 6);
      break;

    // --- Cursed (Volatile) ---
    case 'glass_mortar':
    case 'overpacked_powder':
    case 'short_fuse':
    case 'prism_overload':
    case 'greeds_spark':
    case 'lead_boots': {
      // Distinct ominous cracked-rune diamond skull-spark sigil tinted per curse
      ctx.fillStyle = '#240b2a';
      ctx.beginPath(); ctx.moveTo(16, 3); ctx.lineTo(28, 16); ctx.lineTo(16, 29); ctx.lineTo(4, 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = colorHex;
      ctx.beginPath(); ctx.arc(16, 14, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#120517';
      ctx.beginPath(); ctx.arc(13.8, 13.4, 1.6, 0, Math.PI * 2); ctx.arc(18.2, 13.4, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff2b55'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(12, 22); ctx.lineTo(16, 19); ctx.lineTo(20, 22); ctx.stroke();
      break;
    }

    // --- Directions (5 distinct unmistakable silhouettes!) ---
    case 'ricochet':
      // Angled bounce arrow ricocheting off bottom wall plate
      ctx.strokeStyle = '#6c7aa8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(5, 25); ctx.lineTo(27, 25); ctx.stroke();
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(6, 9); ctx.lineTo(16, 22); ctx.lineTo(25, 8); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(16, 22, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colorHex;
      ctx.beginPath(); ctx.moveTo(27, 5); ctx.lineTo(26, 13); ctx.lineTo(20, 9); ctx.closePath(); ctx.fill();
      break;
    case 'fan_spread':
      // Triple diverging arrows fanning upward from one origin
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.3;
      for (const [tx, ty] of [[7, 9], [16, 6], [25, 9]]) {
        ctx.beginPath(); ctx.moveTo(16, 26); ctx.lineTo(tx, ty); ctx.stroke();
        const a = Math.atan2(ty - 26, tx - 16);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * 2.5, ty + Math.sin(a) * 2.5);
        ctx.lineTo(tx + Math.cos(a + 2.4) * 5, ty + Math.sin(a + 2.4) * 5);
        ctx.lineTo(tx + Math.cos(a - 2.4) * 5, ty + Math.sin(a - 2.4) * 5);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffe085';
      ctx.beginPath(); ctx.arc(16, 26, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'orbital_spiral':
      // Glowing planet core with tilted orbiting ring & satellite dot
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(16, 16, 12.5, 5.2, -0.45, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
      ctx.fillStyle = '#2d184a';
      ctx.beginPath(); ctx.arc(16, 16, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colorHex;
      ctx.beginPath(); ctx.arc(16, 16, 5.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(14.2, 14.2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f0ccff'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(16, 16, 12.5, 5.2, -0.45, -0.05, Math.PI * 0.95); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(26.5, 11.2, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'piercing_fuse':
      // Razor lance piercing cleanly through a circular target ring
      ctx.strokeStyle = '#ff6b8a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(16, 16, 5.5, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(4, 24); ctx.lineTo(24, 8); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(28, 4); ctx.lineTo(25, 13); ctx.lineTo(19, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b3f2ff';
      ctx.beginPath(); ctx.arc(16, 16, 2.0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'seeker_tail':
      // Curved homing dart curving smoothly toward a locked target pip
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(5, 25); ctx.bezierCurveTo(6, 10, 17, 23, 23, 10); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(26, 6); ctx.lineTo(26, 14); ctx.lineTo(19, 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(25.5, 6.5, 4.2, 0, Math.PI * 2); ctx.stroke();
      break;

    // --- Shapes (5 distinct unmistakable firework silhouettes!) ---
    case 'chrysanthemum':
      // 360° radiating flower bloom with glowing petal tips
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        const px = cx + Math.cos(a) * 11.2;
        const py = cy + Math.sin(a) * 11.2;
        ctx.strokeStyle = i % 2 === 0 ? colorHex : '#ff9ee8';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'weeping_willow':
      // Drooping fountain of golden willow ember arcs
      ctx.strokeStyle = colorHex; ctx.lineWidth = 2.1;
      for (const s of [-10, -5, 5, 10]) {
        ctx.beginPath();
        ctx.moveTo(16, 7);
        ctx.quadraticCurveTo(16 + s * 1.15, 7, 16 + s, 26);
        ctx.stroke();
        ctx.fillStyle = '#fff3b8';
        ctx.beginPath(); ctx.arc(16 + s, 26, 1.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#fff3b8'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(16, 7); ctx.lineTo(16, 27); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(16, 7, 2.8, 0, Math.PI * 2); ctx.fill();
      break;
    case 'crossette':
      // 4-way split cross sparks with mini-cross forks at each tip
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const ex = cx + Math.cos(a) * 9.5;
        const ey = cy + Math.sin(a) * 9.5;
        ctx.strokeStyle = colorHex; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
        // Split sub-burst at tip
        const px = -Math.sin(a) * 3.8;
        const py = Math.cos(a) * 3.8;
        ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ex - px, ey - py); ctx.lineTo(ex + px, ey + py); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex, ey, 1.9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 'starburst':
      // Razor-sharp cross laser beams (+ and thin X flare)
      ctx.strokeStyle = colorHex; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(3, 16); ctx.lineTo(29, 16); ctx.moveTo(16, 3); ctx.lineTo(16, 29); ctx.stroke();
      ctx.strokeStyle = '#b3fff4'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(7, 7); ctx.lineTo(25, 25); ctx.moveTo(25, 7); ctx.lineTo(7, 25); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(16, 5); ctx.lineTo(18.5, 13.5); ctx.lineTo(27, 16); ctx.lineTo(18.5, 18.5); ctx.lineTo(16, 27); ctx.lineTo(13.5, 18.5); ctx.lineTo(5, 16); ctx.lineTo(13.5, 13.5); ctx.closePath(); ctx.fill();
      break;
    case 'crackle_cluster':
      // Triple staggered crackling pop bursts
      for (const [bx, by, br, col] of [[10, 11, 5.2, colorHex], [22, 13, 4.4, '#ffe042'], [15, 23, 5.0, '#ffffff']]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 === 0 ? br : br * 0.42;
          const a = (i * Math.PI) / 4;
          const x = bx + Math.cos(a) * rad;
          const y = by + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(bx, by, 1.5, 0, Math.PI * 2); ctx.fill();
      }
      break;

    // --- Generic fallback emblem ---
    default: {
      ctx.fillStyle = colorHex;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? 11.5 : 4.8;
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }

  return canvas;
}

export function getItemIconHD(itemId, colorHex = '#ffe042') {
  const key = `${itemId}_${colorHex}`;
  if (itemIconCache.has(key)) return itemIconCache.get(key);
  const sprite = renderItemIcon32(itemId, colorHex);
  itemIconCache.set(key, sprite);
  return sprite;
}

// =========================================================================
// 11. CACHED 120x120 HD-2D EVENT SANCTUARY STATION SPRITES (Patch 4B.2)
// Built ONCE on demand and cached forever — zero per-frame gradient allocations!
// =========================================================================
const sanctuarySpriteCache = new Map();

export function getSanctuarySpriteHD(stationId) {
  if (sanctuarySpriteCache.has(stationId)) return sanctuarySpriteCache.get(stationId);
  const { canvas, ctx } = makeOffscreen(120, 120, true);
  const cx = 60;

  if (stationId === 'merchant') {
    // Ornate dark-wood & crimson-striped silk pagoda stall on stone pedestal
    // Grounded stone plinth base
    ctx.fillStyle = '#090b16';
    ctx.beginPath(); ctx.ellipse(cx, 98, 48, 16, 0, 0, Math.PI * 2); ctx.fill();
    const plinthG = ctx.createLinearGradient(14, 84, 106, 110);
    plinthG.addColorStop(0, '#5a6696'); plinthG.addColorStop(0.5, '#2b3252'); plinthG.addColorStop(1, '#14182c');
    ctx.fillStyle = plinthG;
    ctx.beginPath(); ctx.ellipse(cx, 94, 44, 13.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 1.6; ctx.stroke();

    // Dark-wood stall back posts & brass finials
    for (const px of [24, 96]) {
      ctx.fillStyle = '#140c0a';
      ctx.fillRect(px - 4.5, 34, 9, 58);
      const postG = ctx.createLinearGradient(px - 3, 0, px + 3, 0);
      postG.addColorStop(0, '#6e4726'); postG.addColorStop(0.5, '#3d2214'); postG.addColorStop(1, '#24120a');
      ctx.fillStyle = postG;
      ctx.fillRect(px - 3, 35, 6, 56);
      // Brass collar bands
      ctx.fillStyle = '#e6b84c';
      ctx.fillRect(px - 3.8, 52, 7.6, 3);
      ctx.fillRect(px - 3.8, 84, 7.6, 3);
    }

    // Draped crimson back curtain inside stall
    const curtG = ctx.createLinearGradient(28, 38, 28, 72);
    curtG.addColorStop(0, '#4f0f20'); curtG.addColorStop(1, '#260812');
    ctx.fillStyle = curtG;
    ctx.fillRect(28, 38, 64, 34);
    ctx.strokeStyle = 'rgba(230, 184, 76, 0.35)'; ctx.lineWidth = 1;
    for (let dx = 36; dx <= 84; dx += 12) {
      ctx.beginPath(); ctx.moveTo(dx, 38); ctx.lineTo(dx, 70); ctx.stroke();
    }

    // Wooden counter displaying glowing firework rockets, scrolls & brass scales
    ctx.fillStyle = '#0d090a';
    ctx.beginPath(); ctx.roundRect(18, 62, 84, 34, 5); ctx.fill();
    const ctrG = ctx.createLinearGradient(20, 64, 100, 94);
    ctrG.addColorStop(0, '#5c341d'); ctrG.addColorStop(0.4, '#3d2214'); ctrG.addColorStop(1, '#21110a');
    ctx.fillStyle = ctrG;
    ctx.beginPath(); ctx.roundRect(20, 64, 80, 30, 4); ctx.fill();
    // Top wooden plank ledge
    const topG = ctx.createLinearGradient(16, 60, 104, 67);
    topG.addColorStop(0, '#8f5832'); topG.addColorStop(0.5, '#6e3f21'); topG.addColorStop(1, '#3d2214');
    ctx.fillStyle = topG;
    ctx.beginPath(); ctx.roundRect(16, 59, 88, 9, 3); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.5; ctx.stroke();
    // Decorative gold front panel inlay
    ctx.strokeStyle = '#e0b04c'; ctx.lineWidth = 1.4;
    ctx.strokeRect(27, 72, 66, 16);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.moveTo(cx, 74); ctx.lineTo(cx + 6, 80); ctx.lineTo(cx, 86); ctx.lineTo(cx - 6, 80); ctx.closePath(); ctx.fill();

    // Counter wares: firework rockets bundle (left), parchment scrolls (center), brass scales (right)
    // Rockets
    for (const [rx, col] of [[31, '#ff3b52'], [37, '#ffe042'], [43, '#39c5ff']]) {
      ctx.fillStyle = '#f2e8cf';
      ctx.fillRect(rx - 2, 48, 4, 12);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(rx - 3.5, 49); ctx.lineTo(rx, 41); ctx.lineTo(rx + 3.5, 49); ctx.closePath(); ctx.fill();
    }
    // Parchment scrolls
    ctx.fillStyle = '#ede0c4';
    ctx.beginPath(); ctx.roundRect(53, 52, 16, 7, 2.5); ctx.fill();
    ctx.strokeStyle = '#b52838'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(61, 52); ctx.lineTo(61, 59); ctx.stroke();
    ctx.fillStyle = '#dfd0af';
    ctx.beginPath(); ctx.roundRect(55, 46, 14, 6, 2.2); ctx.fill();
    // Brass balance scales
    ctx.strokeStyle = '#f0c35e'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(83, 60); ctx.lineTo(83, 44); ctx.moveTo(75, 47); ctx.lineTo(91, 47); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(75, 47); ctx.lineTo(73, 53); ctx.moveTo(75, 47); ctx.lineTo(77, 53);
    ctx.moveTo(91, 47); ctx.lineTo(89, 53); ctx.moveTo(91, 47); ctx.lineTo(93, 53); ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.ellipse(75, 53.5, 4, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(91, 53.5, 4, 1.8, 0, 0, Math.PI * 2); ctx.fill();

    // Sweeping Pagoda Awning (crimson & cream silk stripes + upturned eaves)
    ctx.beginPath();
    ctx.moveTo(8, 39);
    ctx.quadraticCurveTo(22, 24, 34, 16);
    ctx.lineTo(86, 16);
    ctx.quadraticCurveTo(98, 24, 112, 39);
    ctx.lineTo(106, 43);
    ctx.lineTo(14, 43);
    ctx.closePath();
    ctx.fillStyle = '#12080d'; ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(12, 38);
    ctx.quadraticCurveTo(24, 24, 35, 18);
    ctx.lineTo(85, 18);
    ctx.quadraticCurveTo(96, 24, 108, 38);
    ctx.closePath();
    ctx.clip();
    const stripeCount = 7;
    const sw = 98 / stripeCount;
    for (let s = 0; s < stripeCount; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#b81f38' : '#e8d7b2';
      ctx.fillRect(11 + s * sw, 16, sw + 1, 24);
    }
    const awnShade = ctx.createLinearGradient(0, 17, 0, 40);
    awnShade.addColorStop(0, 'rgba(255, 244, 214, 0.24)');
    awnShade.addColorStop(0.55, 'rgba(0,0,0,0)');
    awnShade.addColorStop(1, 'rgba(18, 6, 12, 0.42)');
    ctx.fillStyle = awnShade;
    ctx.fillRect(10, 16, 100, 24);
    ctx.restore();

    // Scalloped crimson/gold valance trim along awning lip
    ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(12, 38.5); ctx.lineTo(108, 38.5); ctx.stroke();
    for (let vx = 16; vx <= 104; vx += 11) {
      ctx.fillStyle = (Math.floor(vx / 11) % 2 === 0) ? '#b81f38' : '#d9a441';
      ctx.beginPath(); ctx.arc(vx + 5, 39.5, 4.6, 0, Math.PI); ctx.fill();
    }
    // Ornate pagoda roof ridge & golden finial
    ctx.fillStyle = '#e6b84c';
    ctx.beginPath(); ctx.roundRect(32, 13.5, 56, 5.5, 2.5); ctx.fill();
    ctx.strokeStyle = '#6e4716'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff0a8';
    ctx.beginPath(); ctx.arc(cx, 10.5, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c98e2c'; ctx.lineWidth = 1.4; ctx.stroke();
  } else if (stationId === 'campfire') {
    // Sculpted circular stone hearth ring with stacked charred logs & glowing coals (flames animated live!)
    ctx.fillStyle = '#080a14';
    ctx.beginPath(); ctx.ellipse(cx, 88, 49, 20, 0, 0, Math.PI * 2); ctx.fill();

    // Ash bed base inside ring
    const ashG = ctx.createRadialGradient(cx, 82, 4, cx, 82, 36);
    ashG.addColorStop(0, '#5c2818'); ashG.addColorStop(0.55, '#2b2024'); ashG.addColorStop(1, '#121422');
    ctx.fillStyle = ashG;
    ctx.beginPath(); ctx.ellipse(cx, 82, 38, 15.5, 0, 0, Math.PI * 2); ctx.fill();

    // 10 sculpted rounded hearth stones around perimeter
    const stoneCount = 10;
    for (let i = 0; i < stoneCount; i++) {
      const a = (i * Math.PI * 2) / stoneCount + 0.12;
      const sx = cx + Math.cos(a) * 38;
      const sy = 82 + Math.sin(a) * 14.5;
      const rw = 11.5 + (i % 2) * 2.5;
      const rh = 7.2 + (i % 3) * 1.1;
      ctx.fillStyle = '#090b16';
      ctx.beginPath(); ctx.ellipse(sx, sy + 1.5, rw + 1.5, rh + 1.5, a * 0.25, 0, Math.PI * 2); ctx.fill();
      const sg = ctx.createLinearGradient(sx - rw, sy - rh, sx + rw, sy + rh);
      sg.addColorStop(0, i < 6 ? '#7a82a8' : '#8a6860');
      sg.addColorStop(0.5, '#464d6d');
      sg.addColorStop(1, '#202438');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(sx, sy, rw, rh, a * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(220, 230, 255, 0.28)';
      ctx.beginPath(); ctx.ellipse(sx - 2, sy - 2.5, rw * 0.45, rh * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Stacked charred wooden logs crossed over coals
    const drawLog = (x1, y1, x2, y2) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#120a09'; ctx.lineWidth = 11.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#472a1c'; ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#6e4028'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(x1, y1 - 1.5); ctx.lineTo(x2, y2 - 1.5); ctx.stroke();
      // Charred end cap glowing faintly
      ctx.fillStyle = '#ff6b2b';
      ctx.beginPath(); ctx.arc(x2, y2, 3.2, 0, Math.PI * 2); ctx.fill();
    };
    drawLog(34, 86, 86, 72);
    drawLog(86, 86, 34, 72);
    drawLog(42, 74, 78, 84);
  } else {
    // Altar of Instability: carved obsidian-and-gold arcane pedestal with crimson-violet runes
    ctx.fillStyle = '#080612';
    ctx.beginPath(); ctx.ellipse(cx, 98, 48, 16.5, 0, 0, Math.PI * 2); ctx.fill();

    // Lower carved circular obsidian dais
    const daisG = ctx.createLinearGradient(16, 82, 104, 110);
    daisG.addColorStop(0, '#463466'); daisG.addColorStop(0.5, '#221738'); daisG.addColorStop(1, '#100a1c');
    ctx.fillStyle = daisG;
    ctx.beginPath(); ctx.ellipse(cx, 93, 44, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 1.6; ctx.stroke();

    // Stepped obsidian obelisk pedestal
    ctx.fillStyle = '#0b0714';
    ctx.beginPath();
    ctx.moveTo(32, 92); ctx.lineTo(39, 54); ctx.lineTo(81, 54); ctx.lineTo(88, 92); ctx.closePath();
    ctx.fill();
    const pedG = ctx.createLinearGradient(32, 54, 88, 92);
    pedG.addColorStop(0, '#3e2c5e'); pedG.addColorStop(0.42, '#1f1533'); pedG.addColorStop(1, '#120b20');
    ctx.fillStyle = pedG;
    ctx.beginPath();
    ctx.moveTo(35, 90); ctx.lineTo(41, 56); ctx.lineTo(79, 56); ctx.lineTo(85, 90); ctx.closePath();
    ctx.fill();

    // Gilded bronze trim bands & corner claws
    ctx.strokeStyle = '#e0b04c'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(34, 88); ctx.lineTo(86, 88); ctx.moveTo(39, 56); ctx.lineTo(81, 56); ctx.stroke();
    ctx.fillStyle = '#e6b84c';
    ctx.beginPath(); ctx.roundRect(35, 51, 50, 7, 2.5); ctx.fill();
    ctx.strokeStyle = '#4d3210'; ctx.lineWidth = 1; ctx.stroke();

    // Curved gold cradling prongs on pedestal top
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * 16, 52);
      ctx.quadraticCurveTo(cx + side * 26, 38, cx + side * 18, 28);
      ctx.stroke();
    }

    // Glowing crimson-violet carved rune inlay on pedestal face
    ctx.strokeStyle = '#e03bff'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx, 62); ctx.lineTo(cx + 8, 72); ctx.lineTo(cx, 82); ctx.lineTo(cx - 8, 72); ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ff2b55';
    ctx.beginPath(); ctx.arc(cx, 72, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 43, 85, 0.72)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(47, 68); ctx.lineTo(44, 78);
    ctx.moveTo(73, 68); ctx.lineTo(76, 78);
    ctx.stroke();
  }

  sanctuarySpriteCache.set(stationId, canvas);
  return canvas;
}

// Cached 48x48 crisp HD-2D blessing medallion icons for Ember Clearing & Altar
const sanctuaryIconCache = new Map();

export function getSanctuaryIconHD(iconId) {
  if (sanctuaryIconCache.has(iconId)) return sanctuaryIconCache.get(iconId);
  const { canvas, ctx } = makeOffscreen(48, 48, true);
  const cx = 24;
  const cy = 24;

  if (iconId === 'rest_chalice') {
    // Glowing emerald heart/flame chalice
    const aura = ctx.createRadialGradient(cx, 20, 2, cx, 20, 18);
    aura.addColorStop(0, 'rgba(220,255,235,0.85)');
    aura.addColorStop(0.5, 'rgba(77,255,155,0.4)');
    aura.addColorStop(1, 'rgba(77,255,155,0)');
    ctx.fillStyle = aura; ctx.fillRect(0, 0, 48, 48);
    // Chalice cup
    const cupG = ctx.createLinearGradient(12, 22, 36, 40);
    cupG.addColorStop(0, '#fff0b3'); cupG.addColorStop(0.5, '#d9a441'); cupG.addColorStop(1, '#7a5216');
    ctx.fillStyle = cupG;
    ctx.beginPath(); ctx.moveTo(13, 24); ctx.lineTo(35, 24); ctx.quadraticCurveTo(32, 34, 26, 35); ctx.lineTo(26, 40); ctx.lineTo(32, 42); ctx.lineTo(16, 42); ctx.lineTo(22, 40); ctx.lineTo(22, 35); ctx.quadraticCurveTo(16, 34, 13, 24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1f1606'; ctx.lineWidth = 1.2; ctx.stroke();
    // Emerald heart-flame rising from chalice
    ctx.fillStyle = '#18e878';
    ctx.beginPath();
    ctx.moveTo(cx, 27);
    ctx.bezierCurveTo(10, 20, 11, 8, 19, 8.5);
    ctx.quadraticCurveTo(cx, 9, cx, 13);
    ctx.quadraticCurveTo(cx, 9, 29, 8.5);
    ctx.bezierCurveTo(37, 8, 38, 20, cx, 27);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#072414'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#eafff3';
    ctx.fillRect(cx - 1.5, 13, 3, 9);
    ctx.fillRect(cx - 4.5, 16, 9, 3);
  } else if (iconId === 'forge_echo') {
    // Golden twin-prism anvil / mirror
    const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
    aura.addColorStop(0, 'rgba(255,248,184,0.85)');
    aura.addColorStop(0.5, 'rgba(255,208,77,0.35)');
    aura.addColorStop(1, 'rgba(255,208,77,0)');
    ctx.fillStyle = aura; ctx.fillRect(0, 0, 48, 48);
    // Anvil base
    ctx.fillStyle = '#3d4566';
    ctx.beginPath(); ctx.moveTo(10, 36); ctx.lineTo(38, 36); ctx.lineTo(34, 30); ctx.lineTo(14, 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#101424'; ctx.lineWidth = 1.4; ctx.stroke();
    // Twin overlapping golden echo prisms
    for (const [ox, col] of [[-6, '#ff9e3d'], [6, '#ffe066']]) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx + ox, 8); ctx.lineTo(cx + ox + 10, 20); ctx.lineTo(cx + ox, 32); ctx.lineTo(cx + ox - 10, 20); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#472a08'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(cx + ox, 13); ctx.lineTo(cx + ox + 4, 20); ctx.lineTo(cx + ox, 25); ctx.lineTo(cx + ox - 4, 20); ctx.closePath(); ctx.fill();
    }
  } else if (iconId === 'temper_shield') {
    // Radiant azure-gold arcane shield & vitality core
    const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
    aura.addColorStop(0, 'rgba(220,248,255,0.85)');
    aura.addColorStop(0.5, 'rgba(92,225,255,0.35)');
    aura.addColorStop(1, 'rgba(92,225,255,0)');
    ctx.fillStyle = aura; ctx.fillRect(0, 0, 48, 48);
    // Shield silhouette
    ctx.fillStyle = '#142a4a';
    ctx.beginPath(); ctx.moveTo(cx, 6); ctx.lineTo(38, 12); ctx.quadraticCurveTo(38, 30, cx, 42); ctx.quadraticCurveTo(10, 30, 10, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = '#5ce1ff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(34, 15); ctx.quadraticCurveTo(34, 28, cx, 38); ctx.quadraticCurveTo(14, 28, 14, 15); ctx.closePath(); ctx.stroke();
    // Plus heart crest inside
    ctx.fillStyle = '#45f5ff';
    ctx.fillRect(cx - 2.6, 15, 5.2, 16);
    ctx.fillRect(cx - 8, 20.4, 16, 5.2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, 23, 2.4, 0, Math.PI * 2); ctx.fill();
  } else {
    // Altar crimson-violet skull/prism crest
    ctx.fillStyle = '#e03bff';
    ctx.beginPath(); ctx.moveTo(cx, 6); ctx.lineTo(36, 22); ctx.lineTo(cx, 42); ctx.lineTo(12, 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.fillStyle = '#ff2b55';
    ctx.beginPath(); ctx.moveTo(cx, 12); ctx.lineTo(30, 22); ctx.lineTo(cx, 35); ctx.lineTo(18, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, 22, 4, 0, Math.PI * 2); ctx.fill();
  }

  sanctuaryIconCache.set(iconId, canvas);
  return canvas;
}
