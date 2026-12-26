// Native 1280x720 HD-2D Biome Bakers, Eclipse Motif, Biome Props & Enemy Archetype Sprites (Milestone 4A).
// ZERO createRadialGradient calls ever happen inside any per-frame update/render loop!
// Gradients are created exclusively inside one-time cache builders or bakeBiomeRoomCanvas().

import {
  WORLD_HD_W,
  WORLD_HD_H,
  RENDER_SCALE,
  ARENA_X,
  ARENA_Y,
  ARENA_W,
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
} from './constants.js';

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
  const full = clean.length === 3 ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2] : clean;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function drawBakedGlow(ctx, x, y, r, hex, alpha = 0.25) {
  const { r: rr, g, b } = hexToRgb(hex);
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${rr}, ${g}, ${b}, ${alpha})`);
  grad.addColorStop(0.55, `rgba(${rr}, ${g}, ${b}, ${alpha * 0.36})`);
  grad.addColorStop(1, `rgba(${rr}, ${g}, ${b}, 0)`);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, strength = 0.65) {
  const aoN = ctx.createLinearGradient(0, fy0, 0, fy0 + 48);
  aoN.addColorStop(0, `rgba(4, 6, 14, ${strength})`);
  aoN.addColorStop(1, 'rgba(4, 6, 14, 0)');
  ctx.fillStyle = aoN;
  ctx.fillRect(fx0, fy0, fw, 48);

  const aoW = ctx.createLinearGradient(fx0, 0, fx0 + 40, 0);
  aoW.addColorStop(0, `rgba(4, 6, 14, ${strength * 0.85})`);
  aoW.addColorStop(1, 'rgba(4, 6, 14, 0)');
  ctx.fillStyle = aoW;
  ctx.fillRect(fx0, fy0, 40, fh);

  const aoE = ctx.createLinearGradient(fx1, 0, fx1 - 36, 0);
  aoE.addColorStop(0, `rgba(4, 6, 14, ${strength * 0.8})`);
  aoE.addColorStop(1, 'rgba(4, 6, 14, 0)');
  ctx.fillStyle = aoE;
  ctx.fillRect(fx1 - 36, fy0, 36, fh);

  const aoS = ctx.createLinearGradient(0, fy1, 0, fy1 - 34);
  aoS.addColorStop(0, `rgba(4, 6, 14, ${strength * 0.8})`);
  aoS.addColorStop(1, 'rgba(4, 6, 14, 0)');
  ctx.fillStyle = aoS;
  ctx.fillRect(fx0, fy1 - 34, fw, 34);
}

function drawPortalFrameStyled(ctx, cx, bottomY, rimColor = '#d9a441', stoneHi = '#5c728a', stoneMid = '#324056', stoneDark = '#181f2e') {
  const traceArch = (w, h) => {
    const l = cx - w / 2;
    const r = cx + w / 2;
    const springY = bottomY - h * 0.56;
    const apexY = bottomY - h;
    ctx.beginPath();
    ctx.moveTo(l, bottomY);
    ctx.lineTo(l, springY);
    ctx.quadraticCurveTo(l, apexY + 12, cx, apexY);
    ctx.quadraticCurveTo(r, apexY + 12, r, springY);
    ctx.lineTo(r, bottomY);
    ctx.closePath();
  };

  traceArch(136, 79);
  ctx.fillStyle = '#080a14';
  ctx.fill();
  traceArch(130, 76);
  const g = ctx.createLinearGradient(cx - 65, bottomY - 76, cx + 65, bottomY);
  g.addColorStop(0, stoneHi);
  g.addColorStop(0.5, stoneMid);
  g.addColorStop(1, stoneDark);
  ctx.fillStyle = g;
  ctx.fill();
  traceArch(112, 69);
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  traceArch(88, 60);
  ctx.fillStyle = '#05060d';
  ctx.fill();

  // Keystone emblem
  ctx.fillStyle = rimColor;
  ctx.beginPath();
  ctx.moveTo(cx, bottomY - 80);
  ctx.lineTo(cx + 10, bottomY - 70);
  ctx.lineTo(cx + 6, bottomY - 58);
  ctx.lineTo(cx - 6, bottomY - 58);
  ctx.lineTo(cx - 10, bottomY - 70);
  ctx.closePath();
  ctx.fill();

  // Threshold apron
  ctx.fillStyle = stoneMid;
  ctx.beginPath();
  ctx.roundRect(cx - 56, bottomY - 1, 112, 11, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(cx - 54, bottomY, 108, 2);
}

function drawPillarShadows(ctx, pillars) {
  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i];
    if (p.isPrism) {
      // Softer glowing hover shadow beneath floating Prism Crystal
      ctx.fillStyle = 'rgba(6, 8, 20, 0.44)';
      ctx.beginPath();
      ctx.ellipse(p.x * S + p.w, p.y * S + p.h * S - 6, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      drawBakedGlow(ctx, p.x * S + p.w, p.y * S + p.h * S - 6, 44, '#5ce1ff', 0.22);
      continue;
    }
    const bx = p.x * S - 4;
    const by = p.y * S + 2;
    const bw = p.w * S + 8;
    const bh = p.h * S - 2;
    const shGrad = ctx.createLinearGradient(bx + bw * 0.4, by, bx + bw + 48, by + bh + 26);
    shGrad.addColorStop(0, 'rgba(4, 6, 14, 0.56)');
    shGrad.addColorStop(1, 'rgba(4, 6, 14, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.moveTo(bx + bw - 2, by + 4);
    ctx.lineTo(bx + bw + 50, by + 32);
    ctx.lineTo(bx + bw + 32, by + bh + 24);
    ctx.lineTo(bx + 12, by + bh + 20);
    ctx.lineTo(bx, by + bh);
    ctx.closePath();
    ctx.fill();
  }
}

function drawStandardBorderWalls(ctx, topHi, mid, dark, edgeGaps = null, moonBelow = false) {
  const ts = TILE_SIZE * S;
  const sy = FLOOR_MAX_Y * S;
  const maxRow = ARENA_ROWS - SOUTH_WALL_ROWS;

  for (let r = NORTH_WALL_ROWS; r < maxRow; r++) {
    const ty = ARENA_Y * S + r * ts;
    const wy = ty / S;

    const westOpen = edgeGaps && edgeGaps.some((g) => g.side === 'west' && wy + TILE_SIZE > g.y && wy < g.y + g.h);
    const eastOpen = edgeGaps && edgeGaps.some((g) => g.side === 'east' && wy + TILE_SIZE > g.y && wy < g.y + g.h);

    if (!westOpen) {
      const lg = ctx.createLinearGradient(0, 0, ts, 0);
      lg.addColorStop(0, mid);
      lg.addColorStop(0.7, topHi);
      lg.addColorStop(1, dark);
      ctx.fillStyle = lg;
      ctx.fillRect(0, ty, ts, ts);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, ty + ts - 2, ts, 2);
    } else if (moonBelow) {
      drawAbyssSkySlice(ctx, 0, ty, ts, ts, 'west');
    }

    if (!eastOpen) {
      const rx = ARENA_W * S - ts;
      const rg = ctx.createLinearGradient(rx, 0, rx + ts, 0);
      rg.addColorStop(0, dark);
      rg.addColorStop(0.3, topHi);
      rg.addColorStop(1, mid);
      ctx.fillStyle = rg;
      ctx.fillRect(rx, ty, ts, ts);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(rx, ty + ts - 2, ts, 2);
    } else if (moonBelow) {
      drawAbyssSkySlice(ctx, ARENA_W * S - ts, ty, ts, ts, 'east');
    }
  }

  // South parapet (split around open abyssal gaps on Frozen Rooftops!)
  const sg = ctx.createLinearGradient(0, sy, 0, sy + ts);
  sg.addColorStop(0, dark);
  sg.addColorStop(0.18, topHi);
  sg.addColorStop(0.72, mid);
  sg.addColorStop(1, '#080b16');
  for (let c = 0; c < ARENA_COLS; c++) {
    const bx = c * ts;
    const wx = bx / S;
    const southOpen = edgeGaps && edgeGaps.some((g) => g.side === 'south' && wx + TILE_SIZE > g.x && wx < g.x + g.w);
    if (!southOpen) {
      ctx.fillStyle = sg;
      ctx.fillRect(bx, sy, ts, ts);
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.fillRect(bx, sy + 2, 2, ts - 2);
    } else if (moonBelow) {
      drawAbyssSkySlice(ctx, bx, sy, ts, ts, 'south');
    }
  }
}

function drawAbyssSkySlice(ctx, x, y, w, h, side) {
  // Open gap revealing deep moonlit city far below
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, '#04060f');
  sky.addColorStop(1, '#0c1630');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // Tiny distant lit rooftop silhouettes far below
  ctx.fillStyle = '#070b18';
  ctx.fillRect(x + 2, y + h * 0.55, w * 0.42, h * 0.45);
  ctx.fillRect(x + w * 0.5, y + h * 0.4, w * 0.45, h * 0.6);
  ctx.fillStyle = 'rgba(255, 214, 128, 0.55)';
  ctx.fillRect(x + 8, y + h * 0.68, 4, 4);
  ctx.fillRect(x + w * 0.62, y + h * 0.56, 4, 5);
  ctx.fillRect(x + w * 0.78, y + h * 0.64, 3, 4);

  // Glowing warning frost lip marking the drop edge
  ctx.fillStyle = 'rgba(130, 224, 255, 0.72)';
  if (side === 'west') ctx.fillRect(x + w - 4, y, 4, h);
  else if (side === 'east') ctx.fillRect(x, y, 4, h);
  else ctx.fillRect(x, y, w, 4);
}

// =========================================================================
// ECLIPSE OVERLAY (Baked ONCE onto room canvas for Room 31+ Loop 2+ Eclipse)
// =========================================================================
export function applyEclipseOverlayHD(ctx, arena) {
  if (!arena || !arena.isEclipse) return;
  const fx0 = FLOOR_MIN_X * S;
  const fy0 = FLOOR_MIN_Y * S;
  const fw = (FLOOR_MAX_X - FLOOR_MIN_X) * S;
  const fh = (FLOOR_MAX_Y - FLOOR_MIN_Y) * S;
  const cx = WORLD_HD_W / 2;
  const cy = (fy0 + fy0 + fh) / 2;

  ctx.save();
  // Deep obsidian-crimson / indigo eclipse moonlight wash
  ctx.fillStyle = 'rgba(18, 5, 26, 0.40)';
  ctx.fillRect(0, ARENA_Y * S, WORLD_HD_W, WORLD_HD_H - ARENA_Y * S);

  const wash = ctx.createRadialGradient(cx, cy, 40, cx, cy, 840);
  wash.addColorStop(0, 'rgba(255, 52, 96, 0.14)');
  wash.addColorStop(0.5, 'rgba(116, 24, 148, 0.12)');
  wash.addColorStop(1, 'rgba(6, 4, 14, 0.44)');
  ctx.fillStyle = wash;
  ctx.fillRect(fx0, fy0, fw, fh);

  // Dramatic glowing Eclipse motif inlaid over the floor center
  ctx.globalCompositeOperation = 'lighter';
  drawBakedGlow(ctx, cx, cy, 178, '#ff2e63', 0.24);
  drawBakedGlow(ctx, cx, cy, 118, '#ffaa3b', 0.18);

  // Blazing eclipse corona ring
  ctx.strokeStyle = 'rgba(255, 92, 110, 0.56)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 212, 110, 0.42)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, 84, 0, Math.PI * 2);
  ctx.stroke();

  // Tilted crimson lunar ring arcs
  ctx.strokeStyle = 'rgba(204, 72, 255, 0.36)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 134, 62, -0.18, 0, Math.PI * 2);
  ctx.stroke();

  // Dark eclipsing core disc (subtle so combat clarity remains razor-sharp)
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(7, 4, 14, 0.48)';
  ctx.beginPath();
  ctx.arc(cx, cy, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// =========================================================================
// BIOME 2: SUNKEN GARDENS (Mossy slabs, stone bridges, vine arches, water pools)
// =========================================================================
function bakeSunkenGardens(arena) {
  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 6133 + 101;
  const fx0 = FLOOR_MIN_X * S, fx1 = FLOOR_MAX_X * S, fy0 = FLOOR_MIN_Y * S, fy1 = FLOOR_MAX_Y * S;
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const wallTopY = ARENA_Y * S + 40, wallBottomY = FLOOR_MIN_Y * S, wallH = wallBottomY - wallTopY;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // Mossy recessed bed
  ctx.fillStyle = '#0e1f1c';
  ctx.fillRect(fx0, fy0, fw, fh);

  // Weathered mossy stone paving slabs
  const rh = 60, rwList = [84, 108, 76, 96];
  for (let y = fy0, r = 0; y < fy1; y += rh, r++) {
    const off = (r % 2) * -42;
    for (let x = fx0 + off, c = 0; x < fx1; ) {
      const h = hash2D(c, r, seed);
      const w = rwList[Math.floor(h * rwList.length)];
      const sx = Math.max(fx0, x), ex = Math.min(fx1, x + w);
      const sw = ex - sx;
      if (sw > 14) {
        const moss = h > 0.56 ? 12 : 0;
        const g = ctx.createLinearGradient(sx, y, sx + sw, y + rh);
        g.addColorStop(0, `rgb(${28 + Math.round(h * 10)}, ${48 + moss}, ${46 + Math.round(h * 8)})`);
        g.addColorStop(1, `rgb(${18 + Math.round(h * 6)}, ${33 + Math.round(moss * 0.5)}, ${34})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(sx + 2, y + 2, sw - 4, rh - 4, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 224, 168, 0.14)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx + 4, y + 4);
        ctx.lineTo(sx + sw - 6, y + 4);
        ctx.stroke();
        // Organic moss tufts in mortar seams
        if (h > 0.48) {
          ctx.fillStyle = 'rgba(54, 134, 78, 0.45)';
          ctx.beginPath();
          ctx.ellipse(sx + sw * 0.25, y + rh - 3, 18, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      x += w;
      c++;
    }
  }

  // Ancient central stone bridge / cross-walkway guiding player toward portal
  const midX = WORLD_HD_W / 2;
  ctx.fillStyle = '#283d3b';
  ctx.fillRect(midX - 58, fy0, 116, fh);
  for (let y = fy0; y < fy1; y += 34) {
    ctx.fillStyle = '#324d4a';
    ctx.fillRect(midX - 54, y + 2, 108, 30);
    ctx.fillStyle = 'rgba(170, 240, 200, 0.14)';
    ctx.fillRect(midX - 54, y + 2, 108, 2);
    // Low stone bridge trim edge
    ctx.fillStyle = '#4c6e63';
    ctx.fillRect(midX - 58, y, 8, 34);
    ctx.fillRect(midX + 50, y, 8, 34);
  }

  // Bake organic dark reflective Water Pools + lily pads
  const pools = (arena.features && arena.features.waterPools) || [];
  for (const p of pools) {
    const px = p.x * S, py = p.y * S, rx = p.rx * S, ry = p.ry * S;
    // Recessed stone basin rim
    ctx.fillStyle = '#0c1c1e';
    ctx.beginPath();
    ctx.ellipse(px, py, rx + 8, ry + 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4c7366';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Deep reflective emerald-indigo water
    const wg = ctx.createRadialGradient(px - rx * 0.2, py - ry * 0.2, 8, px, py, Math.max(rx, ry));
    wg.addColorStop(0, '#226c7c');
    wg.addColorStop(0.55, '#123e4f');
    wg.addColorStop(1, '#091f2a');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle specular moonlight crescent reflection
    ctx.strokeStyle = 'rgba(160, 245, 255, 0.22)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.84, ry * 0.8, 0, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();

    // Lily pads & blossoms
    for (const l of p.lilies || []) {
      const lx = px + l.dx * S, ly = py + l.dy * S, lr = l.r * S;
      ctx.fillStyle = '#1b5c34';
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, lr, l.angle + 0.35, l.angle + Math.PI * 2 - 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38a35a';
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, lr * 0.78, l.angle + 0.4, l.angle + Math.PI * 2 - 0.4);
      ctx.closePath();
      ctx.fill();
      if (l.hasFlower) {
        ctx.fillStyle = '#ff9ecb';
        ctx.beginPath();
        ctx.arc(lx, ly, lr * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(lx, ly, lr * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, 0.62);

  // Carved vine-draped North Wall
  const ng = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  ng.addColorStop(0, '#2a473e');
  ng.addColorStop(1, '#122420');
  ctx.fillStyle = ng;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = 'rgba(8, 18, 14, 0.55)';
    ctx.fillRect(0, wallTopY + row * 16 + 14, WORLD_HD_W, 2);
  }
  // Overhanging mossy stone cornice
  ctx.fillStyle = '#3c6152';
  ctx.fillRect(0, wallTopY, WORLD_HD_W, 18);
  ctx.fillStyle = 'rgba(170, 255, 200, 0.22)';
  ctx.fillRect(0, wallTopY + 1, WORLD_HD_W, 2);

  // Draped hanging ivy vines across north wall
  for (let vx = 42; vx < WORLD_HD_W - 30; vx += 64) {
    if (Math.abs(vx - PORTAL_X * S) < 76) continue;
    const len = 34 + hash2D(vx, 7, seed) * 42;
    ctx.strokeStyle = '#1f5932';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(vx, wallTopY + 12);
    ctx.quadraticCurveTo(vx + 8, wallTopY + len * 0.5, vx - 4, wallTopY + len);
    ctx.stroke();
    for (let ly = wallTopY + 18; ly < wallTopY + len; ly += 11) {
      ctx.fillStyle = hash2D(vx, ly, seed) > 0.5 ? '#43a858' : '#2d7d42';
      ctx.beginPath();
      ctx.ellipse(vx + Math.sin(ly * 0.2) * 5, ly, 6.5, 3.6, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPortalFrameStyled(ctx, PORTAL_X * S, PORTAL_Y * S, '#6ef2a8', '#52806f', '#2c4a40', '#13241f');
  drawStandardBorderWalls(ctx, '#4d7362', '#263d34', '#0e1a16');

  for (const l of arena.lanterns) {
    drawBakedGlow(ctx, l.x * S, l.y * S, 96, l.color, 0.22);
  }
  drawPillarShadows(ctx, arena.pillars);
  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

// =========================================================================
// BIOME 3: POWDER ARSENAL (Timber floorboards, iron nails, crates, oil puddles)
// =========================================================================
function bakePowderArsenal(arena) {
  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 5417 + 202;
  const fx0 = FLOOR_MIN_X * S, fx1 = FLOOR_MAX_X * S, fy0 = FLOOR_MIN_Y * S, fy1 = FLOOR_MAX_Y * S;
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const wallTopY = ARENA_Y * S + 40, wallBottomY = FLOOR_MIN_Y * S, wallH = wallBottomY - wallTopY;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // Dark oiled timber floorboards with plank seams & iron nails
  const plankH = 24;
  for (let y = fy0, r = 0; y < fy1; y += plankH, r++) {
    const hRow = hash2D(r, 11, seed);
    const stagger = (r % 3) * 78;
    for (let x = fx0 - stagger, c = 0; x < fx1; ) {
      const h = hash2D(c, r, seed + 5);
      const pw = 180 + Math.floor(h * 70);
      const sx = Math.max(fx0, x), ex = Math.min(fx1, x + pw);
      const sw = ex - sx;
      if (sw > 10) {
        const shade = Math.round((h - 0.5) * 18 + (hRow - 0.5) * 10);
        ctx.fillStyle = `rgb(${56 + shade}, ${36 + Math.round(shade * 0.7)}, ${26 + Math.round(shade * 0.5)})`;
        ctx.fillRect(sx, y + 1, sw - 2, plankH - 2);
        // Subtle oiled wood grain streaks
        ctx.fillStyle = 'rgba(22, 12, 8, 0.25)';
        ctx.fillRect(sx + 6, y + 7, sw - 14, 1.5);
        ctx.fillRect(sx + 18, y + 15, sw - 28, 1.2);
        ctx.fillStyle = 'rgba(255, 200, 140, 0.08)';
        ctx.fillRect(sx + 1, y + 1, sw - 3, 2);
        // Iron plank nails at ends
        ctx.fillStyle = '#18141a';
        if (sx > fx0 + 4) {
          ctx.beginPath(); ctx.arc(sx + 6, y + 6, 1.8, 0, Math.PI * 2); ctx.arc(sx + 6, y + plankH - 6, 1.8, 0, Math.PI * 2); ctx.fill();
        }
        if (ex < fx1 - 4) {
          ctx.beginPath(); ctx.arc(ex - 8, y + 6, 1.8, 0, Math.PI * 2); ctx.arc(ex - 8, y + plankH - 6, 1.8, 0, Math.PI * 2); ctx.fill();
        }
      }
      x += pw;
      c++;
    }
    ctx.fillStyle = '#160d0a';
    ctx.fillRect(fx0, y, fw, 2);
  }

  // Subtle soot stains around arena
  for (let i = 0; i < 6; i++) {
    const sx = fx0 + hash2D(i, 3, seed) * fw;
    const sy = fy0 + hash2D(i, 9, seed) * fh;
    const sr = 38 + hash2D(i, 15, seed) * 44;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
    sg.addColorStop(0, 'rgba(8, 6, 8, 0.45)');
    sg.addColorStop(1, 'rgba(8, 6, 8, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Bake glossy black Oil Puddles (flames ignite these live!)
  const oils = (arena.features && arena.features.oilPuddles) || [];
  for (const o of oils) {
    const ox = o.x * S, oy = o.y * S, rx = o.rx * S, ry = o.ry * S;
    ctx.fillStyle = '#07060a';
    ctx.beginPath();
    ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#13101c';
    ctx.beginPath();
    ctx.ellipse(ox - 4, oy - 3, rx * 0.85, ry * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle iridescent oily specular sheen
    ctx.strokeStyle = 'rgba(130, 110, 210, 0.34)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(ox - 6, oy - 4, rx * 0.62, ry * 0.56, -0.1, Math.PI * 1.1, Math.PI * 1.62);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 180, 90, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ox + 6, oy + 4, rx * 0.45, ry * 0.4, 0.2, 0.2, 0.9);
    ctx.stroke();
  }

  drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, 0.7);

  // North timber & iron reinforced arsenal wall + ammo crates
  const ng = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  ng.addColorStop(0, '#473026');
  ng.addColorStop(1, '#1e120e');
  ctx.fillStyle = ng;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);
  // Heavy vertical timber beams with iron brackets
  for (let bx = 90; bx < WORLD_HD_W; bx += 160) {
    if (Math.abs(bx - PORTAL_X * S) < 88) continue;
    ctx.fillStyle = '#291812';
    ctx.fillRect(bx - 12, wallTopY, 24, wallH);
    ctx.fillStyle = '#634334';
    ctx.fillRect(bx - 10, wallTopY, 5, wallH);
    ctx.fillStyle = '#3b3742';
    ctx.fillRect(bx - 14, wallTopY + 18, 28, 7);
    ctx.fillRect(bx - 14, wallTopY + 56, 28, 7);
  }
  // Stacked decorative wooden ammo crates along north wall base
  for (const cx of [140, 260, 480, 720, 1210, 1450, 1660, 1790]) {
    ctx.fillStyle = '#120a08';
    ctx.fillRect(cx - 20, wallBottomY - 30, 40, 30);
    ctx.fillStyle = '#734a2d';
    ctx.fillRect(cx - 18, wallBottomY - 28, 36, 26);
    ctx.strokeStyle = '#3d2414';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(cx - 16, wallBottomY - 26, 32, 22);
    ctx.beginPath();
    ctx.moveTo(cx - 16, wallBottomY - 26);
    ctx.lineTo(cx + 16, wallBottomY - 4);
    ctx.stroke();
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(cx - 18, wallBottomY - 17, 36, 2.5);
  }

  drawPortalFrameStyled(ctx, PORTAL_X * S, PORTAL_Y * S, '#ff9d42', '#7a523c', '#4a2e22', '#20130d');
  drawStandardBorderWalls(ctx, '#694635', '#362119', '#160d0a');

  for (const l of arena.lanterns) {
    drawBakedGlow(ctx, l.x * S, l.y * S, 112, '#ff7733', 0.25);
  }
  drawPillarShadows(ctx, arena.pillars);
  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

// =========================================================================
// BIOME 4: PRISM OBSERVATORY (Obsidian marble, golden astrolabe, star windows)
// =========================================================================
function bakePrismObservatory(arena) {
  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 8821 + 303;
  const fx0 = FLOOR_MIN_X * S, fx1 = FLOOR_MAX_X * S, fy0 = FLOOR_MIN_Y * S, fy1 = FLOOR_MAX_Y * S;
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const wallTopY = ARENA_Y * S + 40, wallBottomY = FLOOR_MIN_Y * S, wallH = wallBottomY - wallTopY;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // Polished dark obsidian-marble tiles
  const tile = 60;
  for (let y = fy0, r = 0; y < fy1; y += tile, r++) {
    for (let x = fx0, c = 0; x < fx1; x += tile, c++) {
      const dark = (r + c) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + tile, y + tile);
      if (dark) {
        g.addColorStop(0, '#181a36');
        g.addColorStop(1, '#0e1024');
      } else {
        g.addColorStop(0, '#242952');
        g.addColorStop(1, '#151836');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, tile, tile);
      ctx.strokeStyle = 'rgba(218, 184, 102, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);

      // Subtle marble vein
      if (hash2D(c, r, seed) > 0.62) {
        ctx.strokeStyle = 'rgba(130, 184, 255, 0.08)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + tile - 8);
        ctx.quadraticCurveTo(x + tile * 0.45, y + tile * 0.35, x + tile - 6, y + 10);
        ctx.stroke();
      }
    }
  }

  // Grand inlaid golden celestial astrolabe rings centered dynamically on observatory floor
  const cx = WORLD_HD_W / 2, cy = (fy0 + fy1) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 194, 96, 0.44)';
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(cx, cy, 188, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(102, 224, 255, 0.34)';
  ctx.lineWidth = 2.0;
  ctx.beginPath(); ctx.arc(cx, cy, 134, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(232, 194, 96, 0.34)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy, 240, 118, -0.22, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, cy, 240, 118, 0.22, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    ctx.strokeStyle = 'rgba(232, 194, 96, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124);
    ctx.lineTo(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198);
    ctx.stroke();
  }
  drawBakedGlow(ctx, cx, cy, 260, '#6ed8ff', 0.14);
  ctx.restore();

  drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, 0.6);

  // North starlight observatory wall with tall arched night-sky windows
  const ng = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  ng.addColorStop(0, '#292954');
  ng.addColorStop(1, '#12122b');
  ctx.fillStyle = ng;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);
  for (const wx of [150, 360, 570, 780, 1140, 1350, 1560, 1770]) {
    ctx.fillStyle = '#040612';
    ctx.beginPath();
    ctx.moveTo(wx - 24, wallBottomY - 6);
    ctx.lineTo(wx - 24, wallTopY + 34);
    ctx.quadraticCurveTo(wx, wallTopY + 8, wx + 24, wallTopY + 34);
    ctx.lineTo(wx + 24, wallBottomY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d9b159';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Twinkling baked stars inside window
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = s === 0 ? '#a3f0ff' : '#ffffff';
      const sx = wx - 14 + hash2D(wx, s, seed) * 28;
      const sy = wallTopY + 24 + hash2D(s, wx, seed) * 34;
      ctx.beginPath(); ctx.arc(sx, sy, s === 0 ? 2 : 1.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawPortalFrameStyled(ctx, PORTAL_X * S, PORTAL_Y * S, '#5ce1ff', '#52599c', '#2c3163', '#141736');
  drawStandardBorderWalls(ctx, '#4d5394', '#262952', '#0f1024');

  for (const l of arena.lanterns) {
    drawBakedGlow(ctx, l.x * S, l.y * S, 96, l.color, 0.22);
  }
  drawPillarShadows(ctx, arena.pillars);
  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

// =========================================================================
// BIOME 5: FROZEN ROOFTOPS (Frosted blue-slate tiles, snow drifts, ice, gaps)
// =========================================================================
function bakeFrozenRooftops(arena) {
  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 4391 + 404;
  const fx0 = FLOOR_MIN_X * S, fx1 = FLOOR_MAX_X * S, fy0 = FLOOR_MIN_Y * S, fy1 = FLOOR_MAX_Y * S;
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const wallTopY = ARENA_Y * S + 40, wallBottomY = FLOOR_MIN_Y * S, wallH = wallBottomY - wallTopY;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // Frosted blue-slate scalloped roof tiles
  const tw = 64, th = 40;
  for (let y = fy0, r = 0; y < fy1; y += th, r++) {
    const off = (r % 2) * -32;
    for (let x = fx0 + off, c = 0; x < fx1; x += tw, c++) {
      const h = hash2D(c, r, seed);
      const sx = Math.max(fx0, x), ex = Math.min(fx1, x + tw);
      const sw = ex - sx;
      if (sw < 6) continue;
      const g = ctx.createLinearGradient(0, y, 0, y + th);
      g.addColorStop(0, `rgb(${42 + Math.round(h * 16)}, ${64 + Math.round(h * 18)}, ${104 + Math.round(h * 20)})`);
      g.addColorStop(1, `rgb(${24 + Math.round(h * 10)}, ${38 + Math.round(h * 12)}, ${68 + Math.round(h * 14)})`);
      ctx.fillStyle = g;
      ctx.fillRect(sx + 1, y + 1, sw - 2, th - 2);
      // Frost edge highlight on top lip
      ctx.fillStyle = h > 0.68 ? 'rgba(220, 242, 255, 0.34)' : 'rgba(182, 222, 255, 0.16)';
      ctx.fillRect(sx + 2, y + 1, sw - 4, 2.5);
    }
  }

  // Snow drifts banked in corners & edges
  const drifts = [
    [fx0 + 22, fy0 + 22, 92, 48],
    [fx1 - 22, fy0 + 22, 88, 46],
    [fx0 + 24, fy1 - 22, 84, 44],
    [fx1 - 24, fy1 - 22, 92, 46],
    [fx0 + 320, fy0 + 16, 68, 24],
    [fx1 - 310, fy0 + 18, 64, 22],
  ];
  for (const [dx, dy, rx, ry] of drifts) {
    ctx.fillStyle = 'rgba(170, 210, 240, 0.38)';
    ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(232, 246, 255, 0.56)';
    ctx.beginPath(); ctx.ellipse(dx - 8, dy - 6, rx * 0.65, ry * 0.58, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Shimmering Ice Patches (slick low-friction inertia!)
  const ice = (arena.features && arena.features.icePatches) || [];
  for (const p of ice) {
    const px = p.x * S, py = p.y * S, rx = p.rx * S, ry = p.ry * S;
    const ig = ctx.createRadialGradient(px - rx * 0.25, py - ry * 0.25, 4, px, py, Math.max(rx, ry));
    ig.addColorStop(0, 'rgba(205, 245, 255, 0.56)');
    ig.addColorStop(0.6, 'rgba(110, 208, 255, 0.42)');
    ig.addColorStop(1, 'rgba(72, 148, 215, 0.16)');
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(225, 250, 255, 0.6)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Diagonal ice sheen stripes
    ctx.save();
    ctx.beginPath(); ctx.ellipse(px, py, rx - 4, ry - 4, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let sx = px - rx; sx < px + rx; sx += 36) {
      ctx.beginPath();
      ctx.moveTo(sx, py + ry); ctx.lineTo(sx + 18, py + ry); ctx.lineTo(sx + 46, py - ry); ctx.lineTo(sx + 32, py - ry);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, 0.5);

  // North snowy slate parapet overlooking distant moonlit skyline
  const ng = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  ng.addColorStop(0, '#365480');
  ng.addColorStop(1, '#1a2844');
  ctx.fillStyle = ng;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);
  // Thick snow cap along top parapet cornice
  ctx.fillStyle = '#dceeff';
  ctx.fillRect(0, wallTopY, WORLD_HD_W, 11);
  ctx.fillStyle = '#9ac4e8';
  ctx.fillRect(0, wallTopY + 11, WORLD_HD_W, 4);

  drawPortalFrameStyled(ctx, PORTAL_X * S, PORTAL_Y * S, '#90e0ff', '#6d94c4', '#385178', '#18243b');
  // Draw border walls WITH open abyssal edge gaps showing distant city rooftops below!
  drawStandardBorderWalls(ctx, '#6e95c4', '#2c4166', '#111b30', (arena.features && arena.features.edgeGaps) || [], true);

  for (const l of arena.lanterns) {
    drawBakedGlow(ctx, l.x * S, l.y * S, 94, l.color, 0.20);
  }
  drawPillarShadows(ctx, arena.pillars);
  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

// =========================================================================
// BIOME 6: CINDER FOUNDRY (Riveted iron plates, bronze gears, furnace wall)
// =========================================================================
function bakeCinderFoundry(arena) {
  const { canvas, ctx } = makeOffscreen(WORLD_HD_W, WORLD_HD_H, true);
  const seed = arena.roomIndex * 7177 + 505;
  const fx0 = FLOOR_MIN_X * S, fx1 = FLOOR_MAX_X * S, fy0 = FLOOR_MIN_Y * S, fy1 = FLOOR_MAX_Y * S;
  const fw = fx1 - fx0, fh = fy1 - fy0;
  const wallTopY = ARENA_Y * S + 40, wallBottomY = FLOOR_MIN_Y * S, wallH = wallBottomY - wallTopY;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WORLD_HD_W, WORLD_HD_H);

  // Dark riveted iron floor plates
  const plateW = 100, plateH = 80;
  for (let y = fy0, r = 0; y < fy1; y += plateH, r++) {
    for (let x = fx0, c = 0; x < fx1; x += plateW, c++) {
      const h = hash2D(c, r, seed);
      const pw = Math.min(plateW, fx1 - x);
      const ph = Math.min(plateH, fy1 - y);
      const g = ctx.createLinearGradient(x, y, x + pw, y + ph);
      const base = 36 + Math.round((h - 0.5) * 10);
      g.addColorStop(0, `rgb(${base + 8}, ${base + 2}, ${base + 6})`);
      g.addColorStop(1, `rgb(${base - 10}, ${base - 12}, ${base - 10})`);
      ctx.fillStyle = g;
      ctx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
      ctx.strokeStyle = '#0e0b0d';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
      // Corner iron rivets
      ctx.fillStyle = '#5c4b4c';
      for (const [rx, ry] of [[x + 9, y + 9], [x + pw - 9, y + 9], [x + 9, y + ph - 9], [x + pw - 9, y + ph - 9]]) {
        ctx.beginPath(); ctx.arc(rx, ry, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Massive inlaid bronze gears in corners
  const drawGear = (gx, gy, r, teeth) => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.fillStyle = '#332418';
    ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5229';
    for (let i = 0; i < teeth; i++) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / teeth);
      ctx.fillRect(-8, -r - 8, 16, 16);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d49d4a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#1d1412';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  drawGear(fx0 + 74, fy0 + 74, 54, 12);
  drawGear(fx1 - 74, fy0 + 74, 54, 12);
  drawGear(fx0 + 74, fy1 - 68, 48, 10);
  drawGear(fx1 - 74, fy1 - 68, 48, 10);

  // Bake warm glowing molten channels under Thermal Grate seats
  const grates = (arena.features && arena.features.thermalGrates) || [];
  for (const g of grates) {
    const gx = g.x * S, gy = g.y * S, gw = g.w * S, gh = g.h * S;
    ctx.fillStyle = '#140b0a';
    ctx.beginPath(); ctx.roundRect(gx - 6, gy - 6, gw + 12, gh + 12, 8); ctx.fill();
    drawBakedGlow(ctx, g.cx * S, g.cy * S, 86, '#ff5222', 0.16);
  }

  drawAOEdges(ctx, fx0, fy0, fx1, fy1, fw, fh, 0.72);

  // Heavy industrial furnace north wall with glowing slag vents
  const ng = ctx.createLinearGradient(0, wallTopY, 0, wallBottomY);
  ng.addColorStop(0, '#4a322d');
  ng.addColorStop(1, '#1a1110');
  ctx.fillStyle = ng;
  ctx.fillRect(0, wallTopY, WORLD_HD_W, wallH);
  for (const vx of [170, 410, 650, 1270, 1510, 1750]) {
    ctx.fillStyle = '#100807';
    ctx.beginPath(); ctx.roundRect(vx - 30, wallTopY + 26, 60, 44, 12); ctx.fill();
    drawBakedGlow(ctx, vx, wallTopY + 52, 64, '#ff5c1a', 0.36);
    ctx.fillStyle = '#ff6a26';
    ctx.fillRect(vx - 20, wallTopY + 46, 40, 18);
    ctx.fillStyle = '#ffdd66';
    ctx.fillRect(vx - 16, wallTopY + 54, 32, 8);
    // Vertical furnace iron bars
    ctx.fillStyle = '#241816';
    for (let bx = vx - 18; bx <= vx + 18; bx += 12) {
      ctx.fillRect(bx, wallTopY + 28, 4, 40);
    }
  }

  drawPortalFrameStyled(ctx, PORTAL_X * S, PORTAL_Y * S, '#ff7733', '#7d5646', '#4a3129', '#1c1110');
  drawStandardBorderWalls(ctx, '#66483e', '#30201d', '#140c0c');

  for (const l of arena.lanterns) {
    drawBakedGlow(ctx, l.x * S, l.y * S, 110, '#ff6224', 0.28);
  }
  drawPillarShadows(ctx, arena.pillars);
  applyEclipseOverlayHD(ctx, arena);
  return canvas;
}

export function bakeBiomeRoomCanvas(arena) {
  switch (arena.biomeId) {
    case 'sunken_gardens': return bakeSunkenGardens(arena);
    case 'powder_arsenal': return bakePowderArsenal(arena);
    case 'prism_observatory': return bakePrismObservatory(arena);
    case 'frozen_rooftops': return bakeFrozenRooftops(arena);
    case 'cinder_foundry': return bakeCinderFoundry(arena);
    default: return null; // palace_courtyard uses existing baker in art.js + eclipse overlay
  }
}

// =========================================================================
// BIOME INTERACTIVE PROP SPRITES (Cached ONCE — zero per-frame gradients!)
// =========================================================================
const propCache = new Map();

export function getLanternStandSprite(colorHex = '#ffb347') {
  const key = `stand_${colorHex}`;
  if (propCache.has(key)) return propCache.get(key);
  const { canvas, ctx } = makeOffscreen(44, 62, true);
  // Dark iron stepped base
  ctx.fillStyle = '#090b14';
  ctx.beginPath(); ctx.ellipse(22, 54, 15, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3b425c';
  ctx.beginPath(); ctx.ellipse(22, 52, 12.5, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Pedestal pole
  ctx.fillStyle = '#18141a'; ctx.fillRect(19, 26, 6, 26);
  ctx.fillStyle = '#d9a441'; ctx.fillRect(20, 26, 3, 25);
  // Ornate paper lantern globe
  const { r, g, b } = hexToRgb(colorHex);
  ctx.fillStyle = '#1e0e14';
  ctx.beginPath(); ctx.ellipse(22, 19, 13, 12, 0, 0, Math.PI * 2); ctx.fill();
  const lg = ctx.createRadialGradient(20, 17, 1, 22, 19, 12);
  lg.addColorStop(0, '#fffce0');
  lg.addColorStop(0.45, `rgb(${Math.min(255, r + 60)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 40)})`);
  lg.addColorStop(1, colorHex);
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.ellipse(22, 19, 11, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e6b145';
  ctx.beginPath(); ctx.roundRect(14, 7, 16, 3.6, 1.5); ctx.fill();
  ctx.beginPath(); ctx.roundRect(14, 28, 16, 3.6, 1.5); ctx.fill();
  propCache.set(key, canvas);
  return canvas;
}

export function getBarrelSprite() {
  const key = 'powder_barrel';
  if (propCache.has(key)) return propCache.get(key);
  const { canvas, ctx } = makeOffscreen(44, 52, true);
  // Outline
  ctx.fillStyle = '#0e0706';
  ctx.beginPath(); ctx.roundRect(6, 10, 32, 36, 8); ctx.fill();
  // Rich oak barrel staves
  const bg = ctx.createLinearGradient(8, 0, 36, 0);
  bg.addColorStop(0, '#4f2818');
  bg.addColorStop(0.32, '#9c5230');
  bg.addColorStop(0.68, '#73371e');
  bg.addColorStop(1, '#36190e');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(8, 12, 28, 32, 7); ctx.fill();
  // Iron hoops
  ctx.fillStyle = '#2d2d38';
  ctx.fillRect(8, 18, 28, 4.5);
  ctx.fillRect(8, 33, 28, 4.5);
  // Crimson powder danger diamond
  ctx.fillStyle = '#ff3b4e';
  ctx.beginPath();
  ctx.moveTo(22, 22); ctx.lineTo(28, 27.5); ctx.lineTo(22, 33); ctx.lineTo(16, 27.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe042';
  ctx.beginPath(); ctx.arc(22, 27.5, 2.5, 0, Math.PI * 2); ctx.fill();
  // Top oval & short fuse
  ctx.fillStyle = '#5c2f1c';
  ctx.beginPath(); ctx.ellipse(22, 13, 12.5, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d9b57c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(22, 12); ctx.quadraticCurveTo(27, 6, 30, 7); ctx.stroke();
  ctx.fillStyle = '#ffe042'; ctx.beginPath(); ctx.arc(30, 7, 2.6, 0, Math.PI * 2); ctx.fill();
  propCache.set(key, canvas);
  return canvas;
}

export function getPrismCrystalSprite(variant = 0, flash = false) {
  const key = `prism_${variant % 3}_${flash ? 'w' : 'n'}`;
  if (propCache.has(key)) return propCache.get(key);
  const { canvas, ctx } = makeOffscreen(64, 96, true);
  const cx = 32;

  // Brass pedestal ring at base
  ctx.fillStyle = '#090b18';
  ctx.beginPath(); ctx.ellipse(cx, 82, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.ellipse(cx, 80, 17, 6.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b2042';
  ctx.beginPath(); ctx.ellipse(cx, 80, 11, 3.8, 0, 0, Math.PI * 2); ctx.fill();

  if (flash) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, 6); ctx.lineTo(cx + 22, 42); ctx.lineTo(cx, 74); ctx.lineTo(cx - 22, 42); ctx.closePath(); ctx.fill();
    propCache.set(key, canvas);
    return canvas;
  }

  // Glowing floating multi-faceted crystal prism
  const hueColors = variant % 3 === 0 ? ['#5ce1ff', '#b87dff', '#ffffff'] : variant % 3 === 1 ? ['#7df5ff', '#ff70e0', '#ffffff'] : ['#85f2e6', '#5e96ff', '#ffffff'];
  ctx.fillStyle = '#0c1026';
  ctx.beginPath();
  ctx.moveTo(cx, 4); ctx.lineTo(cx + 23, 40); ctx.lineTo(cx + 12, 68); ctx.lineTo(cx, 74); ctx.lineTo(cx - 12, 68); ctx.lineTo(cx - 23, 40);
  ctx.closePath(); ctx.fill();

  // Left bright facet
  ctx.fillStyle = hueColors[0];
  ctx.beginPath(); ctx.moveTo(cx, 8); ctx.lineTo(cx - 20, 40); ctx.lineTo(cx, 50); ctx.closePath(); ctx.fill();
  // Right cool violet facet
  ctx.fillStyle = hueColors[1];
  ctx.beginPath(); ctx.moveTo(cx, 8); ctx.lineTo(cx + 20, 40); ctx.lineTo(cx, 50); ctx.closePath(); ctx.fill();
  // Lower facets
  ctx.fillStyle = '#294899';
  ctx.beginPath(); ctx.moveTo(cx - 20, 40); ctx.lineTo(cx, 50); ctx.lineTo(cx, 70); ctx.lineTo(cx - 10, 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#472882';
  ctx.beginPath(); ctx.moveTo(cx + 20, 40); ctx.lineTo(cx, 50); ctx.lineTo(cx, 70); ctx.lineTo(cx + 10, 64); ctx.closePath(); ctx.fill();
  // Specular crisp white center highlight edge
  ctx.strokeStyle = hueColors[2];
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx, 66); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.moveTo(cx - 2, 14); ctx.lineTo(cx - 11, 37); ctx.lineTo(cx - 2, 34); ctx.closePath(); ctx.fill();

  propCache.set(key, canvas);
  return canvas;
}

// =========================================================================
// 5 NEW HD-2D ENEMY ARCHETYPE SPRITES (Cached per colorInfo.id + flash)
// =========================================================================
const archetypeCache = new Map();

export function getEnemyArchetypeSprite(archetype, colorInfo, flashWhite = false) {
  const key = `${archetype}_${colorInfo.id}_${flashWhite ? 'w' : 'n'}`;
  if (archetypeCache.has(key)) return archetypeCache.get(key);

  const { canvas, ctx } = makeOffscreen(64, 64, true);
  const cx = 32, cy = 34;
  const col = flashWhite ? '#ffffff' : colorInfo.hex;
  const core = flashWhite ? '#ffffff' : colorInfo.coreHex;
  const dark = flashWhite ? '#ffffff' : colorInfo.darkHex;
  const outline = flashWhite ? '#ffffff' : '#090714';

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (archetype === 'wisp') {
    // Floating ethereal flame spirit with wispy trailing tail & glowing eyes
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.quadraticCurveTo(50, 22, 46, 40);
    ctx.quadraticCurveTo(40, 56, 32, 60);
    ctx.quadraticCurveTo(22, 54, 18, 40);
    ctx.quadraticCurveTo(14, 22, cx, 6);
    ctx.closePath(); ctx.fill();

    if (!flashWhite) {
      const g = ctx.createRadialGradient(cx, 32, 2, cx, 34, 26);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, core);
      g.addColorStop(0.7, col);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = '#ffffff';
    }
    ctx.beginPath();
    ctx.moveTo(cx, 10);
    ctx.quadraticCurveTo(47, 24, 43, 39);
    ctx.quadraticCurveTo(38, 52, 32, 56);
    ctx.quadraticCurveTo(24, 50, 21, 39);
    ctx.quadraticCurveTo(17, 24, cx, 10);
    ctx.closePath(); ctx.fill();

    if (!flashWhite) {
      // Glowing slit eyes
      ctx.fillStyle = '#120820';
      ctx.beginPath(); ctx.ellipse(26, 33, 3.2, 4.4, -0.2, 0, Math.PI * 2); ctx.ellipse(38, 33, 3.2, 4.4, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(26, 32, 1.8, 0, Math.PI * 2); ctx.arc(38, 32, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (archetype === 'beetle') {
    // Horned armored carapace body ONLY — 6 articulated legs & snapping mandibles are drawn live in src/sprites.js!
    ctx.fillStyle = outline;
    ctx.beginPath(); ctx.ellipse(cx, cy, 19.5, 16.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(cx, cy, 17, 14.3, 0, 0, Math.PI * 2); ctx.fill();
    if (!flashWhite) {
      // Cylindrical highlight shell sheen
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.ellipse(cx - 4, cy - 5, 9, 5, -0.35, 0, Math.PI * 2); ctx.fill();
      // Glowing dorsal carapace stripes (aligned down toward +Y front)
      ctx.strokeStyle = col; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, 20); ctx.lineTo(cx, 46); ctx.stroke();
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, 12, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 12, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      // Bright eyes near front edge (+Y)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(25, 43, 2.5, 0, Math.PI * 2); ctx.arc(39, 43, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#120820';
      ctx.beginPath(); ctx.arc(25, 43.8, 1.1, 0, Math.PI * 2); ctx.arc(39, 43.8, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  } else if (archetype === 'bomber_imp') {
    // Scrawny horned pyromaniac imp torso/head ONLY — pumping legs, swinging arms & bobbing bomb drawn live in src/sprites.js!
    ctx.fillStyle = outline;
    // Little pointed horns
    ctx.beginPath();
    ctx.moveTo(23, 35); ctx.lineTo(18, 26); ctx.lineTo(28, 33); ctx.closePath();
    ctx.moveTo(41, 35); ctx.lineTo(46, 26); ctx.lineTo(36, 33); ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, 41, 12, 12.2, 0, 0, Math.PI * 2); ctx.fill();
    if (!flashWhite) {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.ellipse(cx, 41, 9.8, 10.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(cx, 38.5, 8.6, 7.6, 0, 0, Math.PI * 2); ctx.fill();
      // Horn tips
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(24, 34); ctx.lineTo(20, 28); ctx.lineTo(27, 33); ctx.closePath();
      ctx.moveTo(40, 34); ctx.lineTo(44, 28); ctx.lineTo(37, 33); ctx.closePath();
      ctx.fill();
      // Grinning eyes & feral smile
      ctx.fillStyle = '#ffe042';
      ctx.beginPath(); ctx.arc(28, 39, 2.5, 0, Math.PI * 2); ctx.arc(36, 39, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#120820';
      ctx.beginPath(); ctx.arc(28.5, 39, 1.0, 0, Math.PI * 2); ctx.arc(36.5, 39, 1.0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#120820'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(cx, 43.2, 4.2, 0.1, Math.PI - 0.1); ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(cx, 41, 11, 11.2, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (archetype === 'sentinel') {
    // Levitating carved stone & brass arcane totem with chromatic crystal core
    ctx.fillStyle = outline;
    ctx.beginPath(); ctx.roundRect(14, 10, 36, 44, 6); ctx.fill();
    if (!flashWhite) {
      const sg = ctx.createLinearGradient(16, 12, 48, 52);
      sg.addColorStop(0, '#5a668a');
      sg.addColorStop(0.5, '#2e3552');
      sg.addColorStop(1, '#191d33');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.roundRect(16, 12, 32, 40, 5); ctx.fill();
      // Ornate brass corner caps
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(15, 11, 34, 4.5);
      ctx.fillRect(15, 48.5, 34, 4.5);
      // Hollowed core chamber
      ctx.fillStyle = '#090a16';
      ctx.beginPath(); ctx.arc(cx, 32, 11.5, 0, Math.PI * 2); ctx.fill();
      // Radiant chromatic diamond core
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, 20); ctx.lineTo(cx + 10, 32); ctx.lineTo(cx, 44); ctx.lineTo(cx - 10, 32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(cx, 25); ctx.lineTo(cx + 5, 32); ctx.lineTo(cx, 39); ctx.lineTo(cx - 5, 32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, 32, 2.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.roundRect(16, 12, 32, 40, 5); ctx.fill();
    }
  } else {
    // 'weaver' — Hooded shadow-spider thorax/head/hood ONLY!
    // 8 articulated 2-segment scuttling legs, pulsing abdomen & tracking eyes are drawn live in src/sprites.js!
    ctx.fillStyle = outline;
    ctx.beginPath(); ctx.arc(cx, 33, 14.5, 0, Math.PI * 2); ctx.fill();
    if (!flashWhite) {
      // Shadow cloak hood & subtle bevel highlight
      ctx.fillStyle = '#1b142c';
      ctx.beginPath(); ctx.arc(cx, 33, 12.2, 0, Math.PI * 2); ctx.fill();
      // Glowing chromatic hood trim arc
      ctx.strokeStyle = col; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, 33, 11.6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      // Subtle silk sheen on top hood
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, 33, 9.5, Math.PI * 1.18, Math.PI * 1.78); ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, 33, 12.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  archetypeCache.set(key, canvas);
  return canvas;
}
