// Imperial Brass & Obsidian Arcane — Reusable Stylized UI Theme Engine (Patch 4D-2).
// Acts like a Godot Theme / 9-slice style library for Canvas 2D.
// Startup-only cached 64x64 woven slate texture pattern — ZERO createRadialGradient calls anywhere!

import { drawGlow } from './art.js';

export const THEME = {
  // Obsidian & Midnight fills
  obsidianTop: '#161a30',
  obsidianBottom: '#0a0d1c',
  cardTop: '#1b203a',
  cardBottom: '#0d1022',
  crimsonTop: '#2b1024',
  crimsonBottom: '#120714',
  hudTop: '#14192e',
  hudBottom: '#070914',
  insetBg: 'rgba(6, 8, 18, 0.78)',
  // Antique Brass & Iron borders
  ironOuter: '#080912',
  brassLight: '#f3cf74',
  brassMid: '#c9a24b',
  brassDark: '#6e521c',
  silverTrim: '#8fa0cc',
  crimsonLight: '#ff6b8a',
  crimsonMid: '#c42449',
  crimsonDark: '#4f0c1f',
  // Text palette
  textBright: '#fff7e0',
  textMain: '#e8ecff',
  textMuted: '#99a4cc',
  textDim: '#626d94',
  // Fonts
  fontUI: '"Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  fontMono: 'ui-monospace, "Cascadia Mono", "Consolas", "Courier New", monospace',
  fontTitle: '"Georgia", "Palatino Linotype", "Book Antiqua", serif',
};

// Startup-only cached 64x64 woven obsidian-indigo slate texture (ZERO per-frame cost!)
let cachedTextureCanvas = null;
const cachedPatterns = new WeakMap();

function detHash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function getPanelTextureCanvas() {
  if (cachedTextureCanvas) return cachedTextureCanvas;
  if (typeof document === 'undefined') return null;

  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const pctx = c.getContext('2d');
  if (!pctx) return null;

  // Base subtle midnight slate fill
  pctx.fillStyle = 'rgba(18, 22, 42, 0.24)';
  pctx.fillRect(0, 0, size, size);

  // Subtle woven diagonal crosshatch
  pctx.strokeStyle = 'rgba(180, 198, 255, 0.045)';
  pctx.lineWidth = 1;
  pctx.beginPath();
  for (let i = -size; i < size * 2; i += 8) {
    pctx.moveTo(i, 0);
    pctx.lineTo(i + size, size);
    pctx.moveTo(i + size, 0);
    pctx.lineTo(i, size);
  }
  pctx.stroke();

  // Subtle slate grain speckles (deterministic, zero flicker)
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const h = detHash(x, y);
      if (h > 0.72) {
        pctx.fillStyle = 'rgba(215, 226, 255, 0.04)';
        pctx.fillRect(x, y, 2, 1);
      } else if (h < 0.22) {
        pctx.fillStyle = 'rgba(4, 6, 14, 0.08)';
        pctx.fillRect(x, y, 2, 2);
      }
    }
  }

  // Faint horizontal forged-metal brushing lines
  pctx.fillStyle = 'rgba(255, 232, 175, 0.02)';
  for (let y = 3; y < size; y += 8) {
    pctx.fillRect(0, y, size, 1);
  }

  cachedTextureCanvas = c;
  return c;
}

function getPanelPattern(ctx) {
  if (!ctx || typeof ctx.createPattern !== 'function') return null;
  let pat = cachedPatterns.get(ctx);
  if (pat !== undefined) return pat;
  const tex = getPanelTextureCanvas();
  if (!tex) return null;
  try {
    pat = ctx.createPattern(tex, 'repeat') || null;
  } catch {
    pat = null;
  }
  cachedPatterns.set(ctx, pat);
  return pat;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawDiamond(ctx, cx, cy, r, fill, stroke = null, strokeW = 1) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();
  }
}

export function drawThemeStar(ctx, cx, cy, outerR, innerR, color, filled = true) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

function drawCornerFiligree(ctx, x, y, w, h, color, size, inset) {
  const s = Math.max(4, Math.min(size, Math.min(w, h) * 0.25));
  const ix = x + inset;
  const iy = y + inset;
  const rx = x + w - inset;
  const ry = y + h - inset;

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'square';
  ctx.beginPath();
  // Top-left bracket
  ctx.moveTo(ix, iy + s);
  ctx.lineTo(ix, iy);
  ctx.lineTo(ix + s, iy);
  // Top-right bracket
  ctx.moveTo(rx - s, iy);
  ctx.lineTo(rx, iy);
  ctx.lineTo(rx, iy + s);
  // Bottom-right bracket
  ctx.moveTo(rx, ry - s);
  ctx.lineTo(rx, ry);
  ctx.lineTo(rx - s, ry);
  // Bottom-left bracket
  ctx.moveTo(ix + s, ry);
  ctx.lineTo(ix, ry);
  ctx.lineTo(ix, ry - s);
  ctx.stroke();

  // Tiny corner diamond rivets
  const rv = 2.4;
  drawDiamond(ctx, ix + 1, iy + 1, rv, color, THEME.ironOuter, 0.8);
  drawDiamond(ctx, rx - 1, iy + 1, rv, color, THEME.ironOuter, 0.8);
  drawDiamond(ctx, rx - 1, ry - 1, rv, color, THEME.ironOuter, 0.8);
  drawDiamond(ctx, ix + 1, ry - 1, rv, color, THEME.ironOuter, 0.8);
}

// =========================================================================
// 1. ORNATE ARCANE PANELS
// Variants: 'obsidian' | 'card' | 'crimson' | 'hudBar'
// =========================================================================
export function drawThemedPanel(ctx, x, y, w, h, opts = {}) {
  if (w <= 2 || h <= 2) return;
  const variant = opts.variant || 'obsidian';
  const radius = opts.radius !== undefined ? opts.radius : variant === 'hudBar' ? 0 : 12;
  const alpha = opts.alpha !== undefined ? opts.alpha : 0.96;

  let fillTop = opts.fillTop;
  let fillBottom = opts.fillBottom;
  let outerBorder = opts.outerBorder || THEME.ironOuter;
  let borderColor = opts.borderColor;
  let innerBorderColor = opts.innerBorderColor;
  let rivetColor = opts.rivetColor;
  let textureAlpha = opts.textureAlpha !== undefined ? opts.textureAlpha : 0.55;

  if (variant === 'crimson') {
    fillTop = fillTop || THEME.crimsonTop;
    fillBottom = fillBottom || THEME.crimsonBottom;
    borderColor = borderColor || THEME.crimsonLight;
    innerBorderColor = innerBorderColor || 'rgba(255, 68, 102, 0.42)';
    rivetColor = rivetColor || THEME.brassLight;
  } else if (variant === 'card') {
    fillTop = fillTop || THEME.cardTop;
    fillBottom = fillBottom || THEME.cardBottom;
    borderColor = borderColor || THEME.brassMid;
    innerBorderColor = innerBorderColor || 'rgba(243, 207, 116, 0.24)';
    rivetColor = rivetColor || borderColor;
  } else if (variant === 'hudBar') {
    fillTop = fillTop || THEME.hudTop;
    fillBottom = fillBottom || THEME.hudBottom;
    borderColor = borderColor || THEME.brassMid;
    innerBorderColor = innerBorderColor || 'rgba(243, 207, 116, 0.22)';
    rivetColor = rivetColor || THEME.brassLight;
    textureAlpha = opts.textureAlpha !== undefined ? opts.textureAlpha : 0.38;
  } else {
    fillTop = fillTop || THEME.obsidianTop;
    fillBottom = fillBottom || THEME.obsidianBottom;
    borderColor = borderColor || THEME.brassMid;
    innerBorderColor = innerBorderColor || 'rgba(243, 207, 116, 0.28)';
    rivetColor = rivetColor || THEME.brassLight;
  }

  ctx.save();

  // Optional soft outer drop shadow for floating modals/cards
  if (opts.shadow && variant !== 'hudBar') {
    ctx.save();
    ctx.globalAlpha = 0.45 * alpha;
    roundRectPath(ctx, x, y + 6, w, h, radius + 1);
    ctx.fillStyle = '#03040a';
    ctx.fill();
    ctx.restore();
  }

  // Outer chamfered dark iron rim
  ctx.globalAlpha = alpha;
  if (radius > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  const bgGrad = ctx.createLinearGradient(0, y, 0, y + h);
  bgGrad.addColorStop(0, fillTop);
  bgGrad.addColorStop(1, fillBottom);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Cached fine woven slate texture fill (clipped cleanly inside panel)
  const pat = getPanelPattern(ctx);
  if (pat && textureAlpha > 0) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = alpha * textureAlpha;
    ctx.fillStyle = pat;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  if (variant === 'hudBar') {
    const edgeSide = opts.edgeSide || 'bottom'; // 'bottom' for top HUD bar, 'top' for bottom HUD bar
    const trimY = edgeSide === 'top' ? y : y + h - 2;
    const sheenY = edgeSide === 'top' ? y + 2 : y + 1;
    // Inner metallic bevel highlight
    ctx.fillStyle = 'rgba(255, 240, 196, 0.08)';
    ctx.fillRect(x, sheenY, w, 1);
    // Double antique brass edge rail
    ctx.fillStyle = THEME.brassDark;
    ctx.fillRect(x, trimY, w, 2);
    ctx.fillStyle = borderColor;
    ctx.fillRect(x, edgeSide === 'top' ? y + 0.5 : y + h - 1.5, w, 1.2);
    // Subtle corner diamond accents along rail
    if (!opts.noRivets) {
      const ry = edgeSide === 'top' ? y + 1 : y + h - 1;
      drawDiamond(ctx, x + 16, ry, 3, THEME.brassLight, THEME.ironOuter, 0.8);
      drawDiamond(ctx, x + w - 16, ry, 3, THEME.brassLight, THEME.ironOuter, 0.8);
    }
    ctx.restore();
    return;
  }

  // Top bevel specular highlight & bottom inner shadow
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(0, radius - 1));
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 244, 210, 0.10)';
  ctx.fillRect(x + 2, y + 1, w - 4, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fillRect(x + 2, y + h - 4, w - 4, 3);
  ctx.restore();

  // Optional rarity top-crown accent strip for cards
  if (opts.topCrown) {
    const crownColor = opts.topCrownColor || borderColor;
    const crownW = Math.max(24, w - 44);
    const crownX = x + (w - crownW) / 2;
    roundRectPath(ctx, crownX, y + 1.5, crownW, 4, 2);
    ctx.fillStyle = crownColor;
    ctx.fill();
    drawDiamond(ctx, x + w / 2, y + 3.5, 4.2, THEME.textBright, crownColor, 1);
  }

  // Double-framed border: outer dark iron rim -> main brass/rarity line -> inner hairline
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = outerBorder;
  ctx.lineWidth = (opts.borderWidth || 2.0) + 1.8;
  ctx.stroke();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = opts.borderWidth || 2.0;
  ctx.stroke();

  const inset = opts.innerInset || (w > 120 && h > 80 ? 5.5 : 3.5);
  if (w > inset * 4 && h > inset * 4) {
    roundRectPath(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(1, radius - 3));
    ctx.strokeStyle = innerBorderColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Crisp corner filigree brackets & diamond rivets
  if (!opts.noRivets && w >= 64 && h >= 44) {
    const filSize = opts.filigreeSize || (w >= 400 ? 16 : w >= 180 ? 11 : 7);
    const filInset = opts.filigreeInset !== undefined ? opts.filigreeInset : (w >= 260 ? 4 : 2.5);
    drawCornerFiligree(ctx, x, y, w, h, rivetColor, filSize, filInset);
  }

  // Optional top-center diamond crest emblem
  if (opts.crest) {
    const cx = x + w / 2;
    const cy = y;
    const cRad = opts.crestRadius || 19;
    const crestRim = opts.crestColor || borderColor;
    const crestStar = opts.crestStarColor || THEME.brassLight;
    drawDiamond(ctx, cx, cy, cRad + 2, THEME.ironOuter, null);
    drawDiamond(ctx, cx, cy, cRad, '#0e0c1c', crestRim, 2.2);
    drawThemeStar(ctx, cx, cy, cRad * 0.62, cRad * 0.25, crestStar, true);
    drawThemeStar(ctx, cx, cy, cRad * 0.28, cRad * 0.11, THEME.textBright, true);
  }

  ctx.restore();
}

// =========================================================================
// 2. STYLIZED 4-STATE ARCANE BUTTONS
// Variants: 'primary' | 'secondary' | 'danger' | 'disabled'
// =========================================================================
export function drawThemedButton(ctx, x, y, w, h, label, opts = {}) {
  const disabled = Boolean(opts.disabled) || opts.variant === 'disabled';
  const variant = disabled ? 'disabled' : (opts.variant || 'secondary');
  const hovered = !disabled && Boolean(opts.hovered);
  const pressed = !disabled && Boolean(opts.pressed);
  const radius = opts.radius !== undefined ? opts.radius : 8;
  const pressOff = pressed ? 2 : 0;
  const by = y + pressOff;

  let fillTop;
  let fillBottom;
  let outerBorder;
  let innerTrim;
  let textColor;
  let pipColor = null;

  if (variant === 'primary') {
    fillTop = hovered ? '#4c3e7d' : '#352b5e';
    fillBottom = hovered ? '#291f48' : '#1b1533';
    outerBorder = hovered ? '#fff1b8' : (opts.borderColor || THEME.brassLight);
    innerTrim = hovered ? 'rgba(255, 241, 184, 0.55)' : 'rgba(201, 162, 75, 0.48)';
    textColor = hovered ? '#ffffff' : (opts.textColor || THEME.brassLight);
    pipColor = hovered ? '#ffffff' : THEME.brassLight;
  } else if (variant === 'danger') {
    fillTop = hovered ? '#7d1c39' : '#4a1426';
    fillBottom = hovered ? '#450d20' : '#240914';
    outerBorder = hovered ? '#ff9db2' : (opts.borderColor || '#d94568');
    innerTrim = hovered ? 'rgba(255, 165, 186, 0.45)' : 'rgba(255, 86, 120, 0.30)';
    textColor = hovered ? '#ffffff' : (opts.textColor || '#ffb0c2');
    pipColor = hovered ? '#ffd4de' : '#ff6b8a';
  } else if (variant === 'disabled') {
    fillTop = '#1e2130';
    fillBottom = '#11131e';
    outerBorder = 'rgba(102, 108, 134, 0.42)';
    innerTrim = 'rgba(255, 255, 255, 0.05)';
    textColor = '#667091';
  } else {
    fillTop = hovered ? '#2e3866' : '#1f2647';
    fillBottom = hovered ? '#1b2242' : '#11152b';
    outerBorder = hovered ? (opts.hoverBorderColor || THEME.brassLight) : (opts.borderColor || '#6f7ea8');
    innerTrim = hovered ? 'rgba(243, 207, 116, 0.38)' : 'rgba(180, 198, 255, 0.16)';
    textColor = hovered ? (opts.hoverTextColor || THEME.textBright) : (opts.textColor || THEME.textMain);
    pipColor = hovered ? THEME.brassLight : '#8c9bc4';
  }

  // Optional custom overrides for special themed buttons (e.g. +R/+Y/+B pigment chips)
  if (opts.fillTop) fillTop = opts.fillTop;
  if (opts.fillBottom) fillBottom = opts.fillBottom;
  if (opts.hoverTextColor && hovered) textColor = opts.hoverTextColor;
  if (opts.borderColor && !hovered && !disabled) outerBorder = opts.borderColor;
  if (opts.hoverBorderColor && hovered && !disabled) outerBorder = opts.hoverBorderColor;

  if (opts.glowColor && !disabled) {
    drawGlow(ctx, x + w / 2, by + h / 2, Math.max(w * 0.56, h * 1.4), opts.glowColor, hovered ? 0.28 : 0.13, 'lighter');
  } else if (variant === 'primary' && hovered) {
    drawGlow(ctx, x + w / 2, by + h / 2, Math.max(w * 0.54, h * 1.4), '#ffd46e', 0.26, 'lighter');
  }

  ctx.save();
  // Grounded drop shadow lip beneath button
  if (!disabled && !pressed) {
    roundRectPath(ctx, x, by + 2.5, w, h, radius);
    ctx.fillStyle = 'rgba(3, 4, 10, 0.72)';
    ctx.fill();
  }

  // Main gradient plate
  roundRectPath(ctx, x, by, w, h, radius);
  const grad = ctx.createLinearGradient(0, by, 0, by + h);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle cached woven texture
  const pat = getPanelPattern(ctx);
  if (pat && !disabled) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = pat;
    ctx.fillRect(x, by, w, h);
    // Glossy upper bevel stripe
    ctx.globalAlpha = hovered ? 0.20 : 0.12;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 2, by + 1, w - 4, Math.max(2, h * 0.34));
    ctx.restore();
  }

  // Dark iron outer rim + main beveled border
  roundRectPath(ctx, x, by, w, h, radius);
  ctx.strokeStyle = THEME.ironOuter;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.strokeStyle = outerBorder;
  ctx.lineWidth = hovered ? 2.0 : 1.5;
  ctx.stroke();

  // Inlaid inner trim line
  if (w >= 48 && h >= 24) {
    roundRectPath(ctx, x + 3, by + 3, w - 6, h - 6, Math.max(1, radius - 2));
    ctx.strokeStyle = innerTrim;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Side diamond pips on primary buttons (and wide secondary/danger buttons)
  if (pipColor && w >= 120 && h >= 32) {
    const pipR = h >= 46 ? 3.8 : 2.8;
    const pipOff = Math.min(18, h * 0.34);
    drawDiamond(ctx, x + pipOff, by + h / 2, pipR, pipColor, THEME.ironOuter, 0.8);
    drawDiamond(ctx, x + w - pipOff, by + h / 2, pipR, pipColor, THEME.ironOuter, 0.8);
  }

  // Crisp centered label text
  ctx.font = opts.font || `700 15px ${THEME.fontUI}`;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = 'middle';
  const tx = opts.align === 'left' ? x + 16 : x + w / 2;
  const ty = by + h / 2 + 0.5;
  ctx.fillStyle = 'rgba(4, 5, 12, 0.72)';
  ctx.fillText(label, tx + 1, ty + 1);
  ctx.fillStyle = textColor;
  ctx.fillText(label, tx, ty);

  ctx.restore();
}

// =========================================================================
// 3. STYLIZED RESOURCE BARS (HP, Barrier, Pyro Dash, Boss HP)
// =========================================================================
export function drawThemedBar(ctx, x, y, w, h, ratio, opts = {}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const radius = opts.radius !== undefined ? opts.radius : Math.min(6, h / 2);
  const bg = opts.bg || '#110d1b';
  const borderColor = opts.borderColor || THEME.brassMid;
  const fillTop = opts.fillTop || '#ff6379';
  const fillBottom = opts.fillBottom || '#b31b37';

  ctx.save();
  // Dark outer recessed groove
  roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, radius + 1);
  ctx.fillStyle = THEME.ironOuter;
  ctx.fill();

  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();

  // Fill bar with vertical sheen & glossy top specular stripe
  if (clamped > 0) {
    const innerW = Math.max(0, (w - 4) * clamped);
    if (innerW > 0.5) {
      roundRectPath(ctx, x + 2, y + 2, Math.max(Math.min(w - 4, 4), innerW), h - 4, Math.max(1, radius - 2));
      const fg = ctx.createLinearGradient(0, y + 2, 0, y + h - 2);
      fg.addColorStop(0, fillTop);
      fg.addColorStop(1, fillBottom);
      ctx.fillStyle = fg;
      ctx.fill();

      // Glossy top specular stripe
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(x + 2, y + 2, innerW, Math.max(2, (h - 4) * 0.32));
      ctx.restore();
    }
  }

  // Optional phase threshold ticks (e.g., [0.33, 0.66] for bosses)
  if (Array.isArray(opts.markers)) {
    ctx.fillStyle = opts.markerColor || THEME.brassLight;
    for (let i = 0; i < opts.markers.length; i++) {
      const mx = x + w * opts.markers[i];
      ctx.fillRect(mx - 1, y - 1, 2, h + 2);
    }
  }

  // Brass beveled frame
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = opts.borderWidth || 1.5;
  ctx.stroke();

  // Optional crisp metallic end-caps
  if (opts.endCaps && h >= 14) {
    drawDiamond(ctx, x, y + h / 2, 3.2, THEME.brassLight, THEME.ironOuter, 0.8);
    drawDiamond(ctx, x + w, y + h / 2, 3.2, THEME.brassLight, THEME.ironOuter, 0.8);
  }

  // Optional centered label
  if (opts.label) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = opts.font || `800 11px ${THEME.fontMono}`;
    ctx.fillStyle = 'rgba(5, 6, 12, 0.82)';
    ctx.fillText(opts.label, x + w / 2 + 1, y + h / 2 + 1.5);
    ctx.fillStyle = opts.labelColor || '#ffffff';
    ctx.fillText(opts.label, x + w / 2, y + h / 2 + 0.5);
  }

  ctx.restore();
}

// =========================================================================
// 4. ORNAMENTAL ENGRAVED GOLD DIVIDER RULE
// =========================================================================
export function drawThemedDivider(ctx, x, y, w, opts = {}) {
  const color = opts.color || THEME.brassMid;
  const starColor = opts.starColor || THEME.brassLight;
  const cx = x + w / 2;
  const starR = opts.starRadius || 5.5;

  ctx.save();
  const gLeft = ctx.createLinearGradient(x, y, cx - starR * 2, y);
  gLeft.addColorStop(0, 'rgba(201, 162, 75, 0)');
  gLeft.addColorStop(1, color);
  ctx.fillStyle = gLeft;
  ctx.fillRect(x, y - 0.75, Math.max(0, w / 2 - starR * 2), 1.5);

  const gRight = ctx.createLinearGradient(cx + starR * 2, y, x + w, y);
  gRight.addColorStop(0, color);
  gRight.addColorStop(1, 'rgba(201, 162, 75, 0)');
  ctx.fillStyle = gRight;
  ctx.fillRect(cx + starR * 2, y - 0.75, Math.max(0, w / 2 - starR * 2), 1.5);

  drawThemeStar(ctx, cx, y, starR, starR * 0.42, starColor, true);
  ctx.restore();
}
