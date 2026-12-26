// Native 1280x720 HD-2D entity rendering helpers backed by pre-cached sprites in src/art.js.
// ALL input entity coordinates remain in the 640x360 logical space; multiplied by RENDER_SCALE (2x) here.

import {
  getWizardSprite,
  getWizardAfterimageSprite,
  getSlimeSprite,
  getEnemyArchetypeSprite,
  getPillarSprite,
  getPrismCrystalSprite,
  getLanternSprite,
  getLanternStandSprite,
  getBarrelSprite,
  drawEquippedWeapon,
  drawGlow,
} from './art.js';
import { RENDER_SCALE } from './constants.js';

const S = RENDER_SCALE; // 2x native HD density

export function drawPillar(ctx, pillar, time = 0) {
  if (pillar.isPrism) {
    const bob = Math.sin(time * 2.8 + (pillar.phase || 0)) * 5;
    const sprite = getPrismCrystalSprite(pillar.variant, pillar.flashTimer > 0);
    drawGlow(ctx, pillar.x * S + 20, pillar.y * S - 6 + bob, 48, '#5ce1ff', pillar.flashTimer > 0 ? 0.52 : 0.24, 'lighter');
    ctx.drawImage(sprite, Math.round(pillar.x * S - 12), Math.round(pillar.y * S - 52 + bob));
    return;
  }
  const sprite = getPillarSprite(pillar.variant);
  // 64x96 sculpted HD column anchored squarely onto 40x40 HD (20x20 logical) footprint
  ctx.drawImage(sprite, Math.round(pillar.x * S - 12), Math.round(pillar.y * S - 52));
}

export function drawBiomeHazardsGroundHD(ctx, arena, time) {
  if (!arena || !arena.features) return;
  const f = arena.features;

  // Sunken Gardens: subtle live water ripple rings & electrified cyan-gold pool shimmer
  if (arena.biomeId === 'sunken_gardens' && f.waterPools) {
    for (let i = 0; i < f.waterPools.length; i++) {
      const p = f.waterPools[i];
      const px = p.x * S, py = p.y * S, rx = p.rx * S, ry = p.ry * S;
      if (p.electrifiedTimer > 0) {
        const pulse = 0.55 + Math.sin(time * 42) * 0.35;
        drawGlow(ctx, px, py, Math.max(rx, ry) * 1.15, '#00f5ff', 0.36 * pulse, 'lighter');
        ctx.save();
        ctx.strokeStyle = Math.floor(time * 28) % 2 === 0 ? '#ffe854' : '#00f5ff';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(px, py, rx * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        const rip = (time * 0.45 + p.phase) % 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(170, 245, 255, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = (1 - rip) * 0.65;
        ctx.beginPath();
        ctx.ellipse(px, py, rx * (0.28 + rip * 0.6), ry * (0.28 + rip * 0.6), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Powder Arsenal: roaring ignited oil flames
  if (arena.biomeId === 'powder_arsenal' && f.oilPuddles) {
    for (let i = 0; i < f.oilPuddles.length; i++) {
      const o = f.oilPuddles[i];
      if (o.ignitedTimer <= 0) continue;
      const ox = o.x * S, oy = o.y * S, rx = o.rx * S, ry = o.ry * S;
      const ratio = Math.min(1, o.ignitedTimer / 2.5);
      drawGlow(ctx, ox, oy, Math.max(rx, ry) * 1.18, '#ff6e24', 0.40 * ratio, 'lighter');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 8; k++) {
        const a = k * 0.8 + o.phase;
        const fx = ox + Math.cos(a) * rx * 0.56;
        const fy = oy + Math.sin(a) * ry * 0.52;
        const fh = 16 + Math.sin(time * 22 + k * 2) * 8;
        ctx.fillStyle = k % 2 === 0 ? '#ff6a24' : '#ffe042';
        ctx.globalAlpha = 0.72 * ratio;
        ctx.beginPath();
        ctx.ellipse(fx, fy - fh * 0.35, 11, fh * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Cinder Foundry: cycling Thermal Iron Grates (4.0s dormant -> 1.4s warning -> 2.6s roaring flame eruption!)
  if (arena.biomeId === 'cinder_foundry' && f.thermalGrates) {
    for (let i = 0; i < f.thermalGrates.length; i++) {
      const g = f.thermalGrates[i];
      const gx = g.x * S, gy = g.y * S, gw = g.w * S, gh = g.h * S;
      const gcx = g.cx * S, gcy = g.cy * S;
      const phase = ((g.cycleTimer || 0) % 8.0 + 8.0) % 8.0;

      ctx.save();
      // 1. Recessed stone-iron pit & molten slag bed underneath iron bars
      if (g.state === 'active') {
        const roar = 0.85 + Math.sin(time * 24 + g.id * 1.7) * 0.15;
        // Wide warm furnace floor glow (cached drawGlow — ZERO createRadialGradient!)
        drawGlow(ctx, gcx, gcy, gw * 1.05 * roar, '#ff4d1a', 0.42, 'lighter');
        drawGlow(ctx, gcx, gcy - 22, gw * 0.72 * roar, '#ffae33', 0.30, 'lighter');

        // Blazing incandescent slag bed
        const bedGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
        bedGrad.addColorStop(0, '#ff8b1f');
        bedGrad.addColorStop(0.5, '#ffe05c');
        bedGrad.addColorStop(1, '#ff4d12');
        ctx.fillStyle = bedGrad;
        ctx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      } else if (g.state === 'warning') {
        // 1.4s Warning Telegraph: rapidly brightening slots + pulsing heat border
        const warnP = Math.max(0, Math.min(1, (phase - 4.0) / 1.4));
        const pulse = 0.55 + Math.sin(time * (18 + warnP * 20) + g.id) * 0.45;
        drawGlow(ctx, gcx, gcy, gw * (0.68 + warnP * 0.25), '#ff7b1c', (0.20 + warnP * 0.28) * pulse, 'lighter');
        ctx.fillStyle = `rgba(255, ${Math.round(92 + warnP * 85)}, 24, ${(0.28 + warnP * 0.48 + pulse * 0.14).toFixed(3)})`;
        ctx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      } else {
        // 4.0s Dormant: dark riveted grate with faint pulsing molten red deep beneath
        const emberPulse = 0.55 + Math.sin(time * 3.0 + g.id * 1.3) * 0.45;
        ctx.fillStyle = '#180d0d';
        ctx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
        ctx.fillStyle = `rgba(185, 36, 18, ${(0.18 + emberPulse * 0.16).toFixed(3)})`;
        ctx.fillRect(gx + 8, gy + 8, gw - 16, gh - 16);
      }

      // 2. Heavy riveted iron grate bars
      const barColor = g.state === 'active' ? '#5e2f20' : g.state === 'warning' ? '#4a2e26' : '#261f22';
      ctx.fillStyle = barColor;
      for (let bx = gx + 16; bx < gx + gw - 8; bx += 16) {
        ctx.fillRect(bx, gy + 2, 5.5, gh - 4);
      }
      ctx.fillRect(gx + 2, gy + gh / 2 - 3, gw - 4, 6);

      // Outer beveled iron rim
      ctx.strokeStyle = '#09070a';
      ctx.lineWidth = 7;
      ctx.strokeRect(gx - 1, gy - 1, gw + 2, gh + 2);
      ctx.strokeStyle = g.state === 'active' ? '#ffdf78' : g.state === 'warning' ? '#ff9d2e' : '#5e4b49';
      ctx.lineWidth = g.state === 'dormant' ? 3.2 : 4.2;
      ctx.strokeRect(gx, gy, gw, gh);

      // Corner rivets on iron frame
      ctx.fillStyle = g.state === 'active' ? '#fff2b8' : g.state === 'warning' ? '#ffd066' : '#856e6b';
      for (const [rx, ry] of [[gx + 5, gy + 5], [gx + gw - 5, gy + 5], [gx + 5, gy + gh - 5], [gx + gw - 5, gy + gh - 5]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. State-specific rising pre-ignition sparks OR roaring animated vertical flames (labaredas!)
      if (g.state === 'warning') {
        const warnP = Math.max(0, Math.min(1, (phase - 4.0) / 1.4));
        const pulse = 0.5 + Math.sin(time * 24 + g.id) * 0.5;
        // Pulsing outer warning heat border
        ctx.strokeStyle = `rgba(255, 174, 48, ${(0.45 + pulse * 0.55).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(gx - 6, gy - 6, gw + 12, gh + 12);
        ctx.setLineDash([]);

        // Rising pre-ignition ember sparks
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let s = 0; s < 8; s++) {
          const prog = ((time * (1.2 + warnP * 1.1) + s * 0.37 + g.id * 0.21) % 1);
          const sx = gx + 14 + ((s * 17) % Math.max(20, gw - 28)) + Math.sin(prog * 7 + s) * 4;
          const sy = gy + gh * 0.72 - prog * (28 + warnP * 28);
          ctx.globalAlpha = (1 - prog) * (0.45 + warnP * 0.55);
          ctx.fillStyle = s % 2 === 0 ? '#ff9d2e' : '#ffe875';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.1 + warnP * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Crisp subtle IGNITING warning cue
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 9.5px ui-monospace, "Consolas", monospace';
        ctx.fillStyle = 'rgba(10, 6, 8, 0.86)';
        ctx.fillText('IGNITING', gcx + 1, gy - 11);
        ctx.fillStyle = pulse > 0.5 ? '#ffe875' : '#ff9824';
        ctx.fillText('IGNITING', gcx, gy - 12);
      } else if (g.state === 'active') {
        // 9 layered, flickering vertical flame jets (labaredas!) rising right through the grate bars!
        const actP = Math.max(0, Math.min(1, (phase - 5.4) / 2.6));
        // Fast punchy flare-in at ignition, clean dip at end of burst
        const env = actP < 0.10 ? 0.35 + (actP / 0.10) * 0.65 : actP > 0.88 ? Math.max(0.25, (1 - actP) / 0.12) : 1.0;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const jetCount = 9;
        for (let k = 0; k < jetCount; k++) {
          const row = k % 2; // staggered front & back rows for lush 3/4 depth!
          const tCol = (k + 0.5) / jetCount;
          const jx = gx + 10 + tCol * (gw - 20);
          const jy = gy + (row === 0 ? gh * 0.44 : gh * 0.78);
          const wave1 = Math.sin(time * (15 + (k % 3) * 3.5) + k * 2.1 + g.id);
          const wave2 = Math.cos(time * (21 + (k % 4) * 2.8) + k * 1.3 + g.id * 0.7);
          const fh = (38 + (row === 0 ? 18 : 6) + wave1 * 12 + wave2 * 6) * env;
          const fw = (13 + (k % 3) * 3) * (0.9 + wave2 * 0.12);
          const sway = wave1 * 8.5 + wave2 * 4;

          // Outer crimson-orange swaying tongue
          ctx.globalAlpha = 0.82;
          ctx.fillStyle = '#ff3d14';
          ctx.beginPath();
          ctx.moveTo(jx - fw, jy + 3);
          ctx.quadraticCurveTo(jx - fw * 0.82 + sway * 0.35, jy - fh * 0.52, jx + sway, jy - fh);
          ctx.quadraticCurveTo(jx + fw * 0.82 + sway * 0.35, jy - fh * 0.48, jx + fw, jy + 3);
          ctx.closePath();
          ctx.fill();

          // Bright golden-amber middle flame
          const mfH = fh * 0.74;
          const mfW = fw * 0.66;
          ctx.globalAlpha = 0.90;
          ctx.fillStyle = '#ffaa24';
          ctx.beginPath();
          ctx.moveTo(jx - mfW, jy + 1);
          ctx.quadraticCurveTo(jx - mfW * 0.68 + sway * 0.25, jy - mfH * 0.55, jx + sway * 0.65, jy - mfH);
          ctx.quadraticCurveTo(jx + mfW * 0.68 + sway * 0.25, jy - mfH * 0.5, jx + mfW, jy + 1);
          ctx.closePath();
          ctx.fill();

          // Hot #FFF4B8 white-yellow dancing core
          const cfH = fh * 0.44;
          const cfW = fw * 0.38;
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = '#fff4b8';
          ctx.beginPath();
          ctx.moveTo(jx - cfW, jy);
          ctx.quadraticCurveTo(jx + sway * 0.22, jy - cfH * 0.6, jx + sway * 0.32, jy - cfH);
          ctx.quadraticCurveTo(jx + cfW * 0.7 + sway * 0.2, jy - cfH * 0.5, jx + cfW, jy);
          ctx.closePath();
          ctx.fill();
        }

        // Rising incandescent sparks above the roaring flames
        for (let s = 0; s < 10; s++) {
          const sp = ((time * (1.8 + (s % 3) * 0.35) + s * 0.29 + g.id * 0.17) % 1);
          const sx = gx + 12 + ((s * 19) % Math.max(24, gw - 24)) + Math.sin(sp * 9 + s) * 8;
          const sy = gy + gh * 0.5 - sp * (72 + (s % 3) * 18) * env;
          ctx.globalAlpha = (1 - sp) * 0.92;
          ctx.fillStyle = s % 3 === 0 ? '#fff4b8' : s % 2 === 0 ? '#ffae33' : '#ff551f';
          ctx.beginPath();
          ctx.arc(sx, sy, (2.6 - sp * 1.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }
}

export function drawLanternStandProp(ctx, stand, time) {
  if (!stand.alive) {
    // Scorched broken brass base stump
    ctx.fillStyle = 'rgba(8, 10, 20, 0.55)';
    ctx.beginPath(); ctx.ellipse(stand.x * S, stand.y * S + 4, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2b3b';
    ctx.beginPath(); ctx.ellipse(stand.x * S, stand.y * S + 2, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const sprite = getLanternStandSprite(stand.color);
  const pulse = 0.86 + Math.sin(time * 5 + stand.phase) * 0.14;
  drawGlow(ctx, stand.x * S, stand.y * S - 22, 46 * pulse, stand.color, 0.34, 'lighter');
  ctx.drawImage(sprite, Math.round(stand.x * S - 22), Math.round(stand.y * S - 52));
}

export function drawPowderBarrelProp(ctx, barrel, time) {
  if (!barrel.alive) {
    ctx.fillStyle = 'rgba(8, 6, 8, 0.6)';
    ctx.beginPath(); ctx.ellipse(barrel.x * S, barrel.y * S + 4, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const sprite = getBarrelSprite();
  const pulse = 0.75 + Math.sin(time * 16 + barrel.id) * 0.25;
  drawGlow(ctx, barrel.x * S + 16, barrel.y * S - 30, 16 * pulse, '#ffe042', 0.38, 'lighter');
  ctx.drawImage(sprite, Math.round(barrel.x * S - 22), Math.round(barrel.y * S - 42));
}

export function drawLanterns(ctx, lanterns, time) {
  for (let i = 0; i < lanterns.length; i++) {
    const l = lanterns[i];
    const sprite = getLanternSprite(l.color);
    const sway = Math.sin(time * 2.1 + l.phase) * 0.085;

    ctx.save();
    ctx.translate(l.x * S, (l.y - 9) * S);
    ctx.rotate(sway);
    ctx.drawImage(sprite, -16, 0);
    ctx.restore();
  }
}

export function drawLanternGlowsHD(ctx, lanterns, time) {
  for (let i = 0; i < lanterns.length; i++) {
    const l = lanterns[i];
    const flicker =
      0.85 + Math.sin(time * 5.0 + l.phase) * 0.1 + Math.sin(time * 13.7 + l.phase) * 0.05;
    const x = l.x * S;
    const y = l.y * S;
    // Rich warm amber-red flickering light pools spilling onto masonry & upper courtyard flagstones
    drawGlow(ctx, x, y, 108 * flicker, '#ff6230', 0.30 * flicker, 'lighter');
    drawGlow(ctx, x, y, 60 * flicker, '#ffba4d', 0.24 * flicker, 'lighter');
    drawGlow(ctx, x, y + 66, 118 * flicker, '#ff5c2b', 0.16 * flicker, 'lighter');
  }
}

export function drawWizard(ctx, player, time, magicDef, coreHex = null) {
  const px = player.x * S;
  const py = player.y * S;
  const moving = Math.abs(player.vx) > 4 || Math.abs(player.vy) > 4;
  const flipX = Math.cos(player.aimAngle) < 0;

  let frameType = 'idleA';
  if (player.dashTimer > 0) {
    frameType = 'dash';
  } else if (moving) {
    frameType = `walk${Math.floor(time * 9) % 4}`;
  } else if (Math.floor(time * 2.6) % 2 === 1) {
    frameType = 'idleB';
  }

  // Grounded soft oval contact shadow
  ctx.fillStyle = 'rgba(6, 7, 16, 0.56)';
  ctx.beginPath();
  ctx.ellipse(px, py + 15, 22, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const isHitWhite = player.hitFlash > 0.07;
  const isHitCrimson = player.hitFlash > 0 && player.hitFlash <= 0.07;
  const flashWhite = player.dashTimer > 0 || isHitWhite;
  const blinkAlpha = (player.invulnTimer > 0 && player.dashTimer <= 0 && player.hitFlash <= 0)
    ? (Math.floor(time * 22) % 2 === 0 ? 0.45 : 1.0)
    : 1.0;

  const eyeHex = coreHex || magicDef.color;
  const sprite = getWizardSprite(isHitCrimson ? '#FF1E38' : eyeHex, frameType, flashWhite || isHitCrimson);

  ctx.save();
  if (player.stealthTimer > 0) ctx.globalAlpha = 0.42;
  else if (blinkAlpha < 1.0) ctx.globalAlpha = blinkAlpha;
  ctx.translate(px, py - 14);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -36, -36);
  if (isHitCrimson) {
    // Vivid crimson silhouette flash overlay during second half of hitFlash
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 30, 56, 0.72)';
    ctx.fillRect(-36, -36, 72, 72);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  // Pyro Shield glowing arcane shell ring when charges > 0
  if (player.shieldCharges > 0) {
    const sPulse = 0.52 + Math.sin(time * 6.5) * 0.16;
    drawGlow(ctx, px, py - 10, 44, '#5ecbff', 0.22, 'lighter');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#7ce2ff';
    ctx.globalAlpha = sPulse;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py - 10, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // HD-2D equipped weapon rotating smoothly toward cursor (tip glow matches active CORE)
  ctx.save();
  if (player.stealthTimer > 0) ctx.globalAlpha = 0.48;
  drawEquippedWeapon(
    ctx,
    px,
    py - 6,
    player.aimAngle,
    { ...magicDef, color: eyeHex },
    time,
    player.recoil
  );
  ctx.restore();
}

export function drawWizardAfterimage(ctx, x, y, flipX, _colorId, alpha) {
  const sprite = getWizardAfterimageSprite();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.translate(x * S, (y - 7) * S);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -36, -36);
  ctx.restore();
}

// Lift dark pigments (e.g. Indigo #5E60CE) so crosshair/accents always pop over midnight arenas.
function boostLuminanceHex(hex, minLuma = 0.62) {
  const clean = String(hex || '#ffe866').replace('#', '');
  const full = clean.length === 3 ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2] : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#FFE866';
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (luma < minLuma) {
    const t = Math.min(0.68, (minLuma - luma) / Math.max(0.01, 1 - luma));
    r = Math.round(r + (255 - r) * t);
    g = Math.round(g + (255 - g) * t);
    b = Math.round(b + (255 - b) * t);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

// Helper: double-pass articulated limb segment (dark obsidian casing + bright core)
function drawArticulatedLimb(ctx, x0, y0, kx, ky, x1, y1, width, casingColor, fillColor, tipColor = null) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = casingColor;
  ctx.lineWidth = width + 2.8;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(kx, ky);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = fillColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(kx, ky);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  if (tipColor) {
    ctx.fillStyle = tipColor;
    ctx.beginPath();
    ctx.arc(x1, y1, width * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSlime(ctx, enemy, time) {
  const px = enemy.x * S;
  const py = enemy.y * S;
  const hopZ = (enemy.hopZ || 0) * S;
  const sc = enemy.scale || 1.0;
  const phase = Number.isFinite(enemy.walkPhase) ? enemy.walkPhase : 0;
  const facing = Number.isFinite(enemy.facingAngle) ? enemy.facingAngle : Math.PI / 2;
  const lookX = Number.isFinite(enemy.eyeLookX) ? enemy.eyeLookX : 0;
  const lookY = Number.isFinite(enemy.eyeLookY) ? enemy.eyeLookY : 1;
  const hitSq = Number.isFinite(enemy.hitSquash) ? enemy.hitSquash : 1.0;
  const hitTilt = Number.isFinite(enemy.hitTilt) ? enemy.hitTilt : 0;
  const flashWhite = enemy.hitFlash > 0;
  const casingCol = flashWhite ? '#ffffff' : '#090714';

  // Grounded contact shadow shrinks gently while airborne
  const shadowScale = Math.max(0.55, 1 - (enemy.hopZ || 0) * 0.03) * sc;
  ctx.fillStyle = 'rgba(6, 7, 16, 0.56)';
  ctx.beginPath();
  ctx.ellipse(px, py + 11 * Math.min(1.4, sc), 22 * shadowScale, 8.2 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Elite pulsing neon outer aura & Mini-Boss ornate glow
  if (enemy.tier === 'elite') {
    const ep = 0.72 + Math.sin(time * 7 + enemy.id) * 0.28;
    drawGlow(ctx, px, py - 8 * sc - hopZ, 44 * sc, enemy.colorHex, 0.34 * ep, 'lighter');
  } else if (enemy.tier === 'miniboss') {
    const mp = 0.8 + Math.sin(time * 6 + enemy.id) * 0.2;
    drawGlow(ctx, px, py - 10 * sc - hopZ, 54 * sc, enemy.colorHex, 0.44 * mp, 'lighter');
    ctx.save();
    ctx.strokeStyle = '#ffe066';
    ctx.globalAlpha = 0.62 * mp;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(px, py + 6 * sc, 28 * sc, 11 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Rich colored floor bounce light
  const windupBoost = enemy.state === 'windup' ? 0.48 : 0.30;
  drawGlow(ctx, px, py + 8, (enemy.state === 'windup' ? 48 : 40) * sc, enemy.colorHex, windupBoost, 'lighter');
  if (enemy.chillTimer > 0 || enemy.stasisTimer > 0) {
    drawGlow(ctx, px, py + 6, 40 * sc, '#39C5FF', 0.28, 'lighter');
  } else if (enemy.corrodeTimer > 0) {
    drawGlow(ctx, px, py + 6, 38 * sc, '#4DFF6E', 0.26, 'lighter');
  }

  // Compute universal impact squash-recoil + directional tilt around contact base (px, py - hopZ)
  let sqX = hitSq;
  let sqY = 1 / Math.max(0.55, hitSq);
  let extraTilt = hitTilt;
  let bodyBobY = 0;

  if (enemy.archetype === 'weaver') {
    // Subtle spider thorax bob while scuttling
    bodyBobY = Math.sin(phase * 2.0) * 2.2 * sc;
  } else if (enemy.archetype === 'wisp') {
    bodyBobY = Math.sin(time * 4.8 + enemy.id) * 3.5 * sc;
  } else if (enemy.archetype === 'sentinel') {
    bodyBobY = Math.sin(time * 3.4 + enemy.id) * 2.8 * sc;
  } else if (enemy.archetype === 'bomber_imp') {
    bodyBobY = Math.abs(Math.sin(phase)) * -4.2 * sc;
  } else if (enemy.archetype === 'beetle') {
    if (enemy.state === 'windup') {
      extraTilt += Math.sin(time * 52 + enemy.id) * 0.08;
    } else if (enemy.state === 'stun') {
      extraTilt += Math.sin(time * 28 + enemy.id) * 0.22; // dizzy head-shake!
    }
  } else if (!enemy.archetype || enemy.archetype === 'slime') {
    // Sharp juicy squash-and-stretch curve on Slime
    if (enemy.state === 'windup') {
      const crouch = 1 - Math.max(0, enemy.stateTimer / 0.28);
      sqX *= 1.12 + crouch * 0.24;
      sqY *= Math.max(0.60, 0.88 - crouch * 0.26);
    } else if ((enemy.hopZ || 0) > 1.5) {
      const airRatio = Math.min(1, (enemy.hopZ || 0) / (14 * sc));
      sqX *= 0.86 - airRatio * 0.08;
      sqY *= 1.16 + airRatio * 0.14;
    } else if ((enemy.landWobble || 0) > 0.02) {
      const wob = Math.sin(enemy.landWobble * Math.PI * 3.2) * enemy.landWobble * 0.22;
      sqX *= 1 + wob;
      sqY *= 1 - wob * 0.9;
    }
  }

  ctx.save();
  ctx.translate(px, py - hopZ + bodyBobY);
  ctx.rotate(extraTilt);
  ctx.scale(sqX, sqY);

  const arch = enemy.archetype || 'slime';

  if (arch === 'weaver') {
    // === 1. WEAVER — 8 Articulated Scuttling Spider Legs + Pulsing Abdomen + Tracking Eyes ===
    const curl = (enemy.hitFlash > 0 || enemy.stasisTimer > 0) ? 0.68 : 1.0;
    const bodySz = 64 * sc;
    const legCol = flashWhite ? '#ffffff' : enemy.colorHex;
    const legInner = flashWhite ? '#ffffff' : enemy.darkHex;

    // 8 legs (4 per side) with authentic alternating tetrapod arachnid gait
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      for (let l = 0; l < 4; l++) {
        // Alternating phase: pairs (0,2) opposite (1,3) mirrored per side
        const inGroupA = ((l + sideIdx) % 2) === 0;
        const gaitPhase = phase + (inGroupA ? 0 : Math.PI) + l * 0.45;
        const stride = Math.sin(gaitPhase) * 6.5 * sc * curl;
        const lift = Math.max(0, Math.cos(gaitPhase)) * 5.2 * sc * curl;

        const baseSpread = [-11, -3, 5, 13][l] * sc;
        const anchorX = side * 9 * sc;
        const anchorY = (-12 + baseSpread * 0.52);

        const kneeOut = (18 + (l === 1 || l === 2 ? 4 : 0)) * sc * curl;
        const footOut = (27 + (l === 1 || l === 2 ? 5 : 1)) * sc * curl;

        const kx = side * kneeOut + stride * 0.55;
        const ky = anchorY - (10 * sc) + baseSpread * 0.35 - lift * 0.8;
        const fx = side * footOut + stride;
        const fy = anchorY + (11 * sc) + baseSpread * 0.9 - lift;

        drawArticulatedLimb(ctx, anchorX, anchorY, kx, ky, fx, fy, 2.4 * sc, casingCol, legInner, legCol);
      }
    }

    // Pulsing lantern abdomen right before dropping a mine!
    const minePrep = enemy.attackTimer < 0.78 ? 1 - Math.max(0, enemy.attackTimer / 0.78) : 0;
    const abdPulse = minePrep > 0 ? 1 + minePrep * 0.35 + Math.sin(time * 24) * 0.14 : 1 + Math.sin(time * 4 + enemy.id) * 0.05;
    if (minePrep > 0) {
      drawGlow(ctx, 0, 2 * sc, 24 * sc * abdPulse, enemy.colorHex, 0.35 + minePrep * 0.35, 'lighter');
    }
    ctx.fillStyle = casingCol;
    ctx.beginPath();
    ctx.arc(0, 2 * sc, 7.2 * sc * abdPulse, 0, Math.PI * 2);
    ctx.fill();
    if (!flashWhite) {
      ctx.fillStyle = enemy.colorHex;
      ctx.beginPath();
      ctx.arc(0, 2 * sc, 5.2 * sc * abdPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-1.2 * sc, 0.8 * sc, 2.0 * sc, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cached HD hood/thorax body drawn cleanly on top of legs
    const sprite = getEnemyArchetypeSprite('weaver', enemy.colorInfo, flashWhite);
    ctx.drawImage(sprite, -bodySz / 2, -bodySz * 0.66, bodySz, bodySz);

    // Subtle player-tracking glowing triplet eyes!
    if (!flashWhite) {
      const exOff = lookX * 3.0 * sc;
      const eyOff = lookY * 2.2 * sc;
      const eyeY = -10.5 * sc;
      ctx.fillStyle = enemy.coreHex;
      ctx.beginPath();
      ctx.arc(-5.2 * sc + exOff, eyeY + eyOff, 2.5 * sc, 0, Math.PI * 2);
      ctx.arc(5.2 * sc + exOff, eyeY + eyOff, 2.5 * sc, 0, Math.PI * 2);
      ctx.arc(exOff, eyeY - 4.8 * sc + eyOff, 2.1 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5.2 * sc + exOff - 0.6, eyeY + eyOff - 0.6, 1.0 * sc, 0, Math.PI * 2);
      ctx.arc(5.2 * sc + exOff - 0.6, eyeY + eyOff - 0.6, 1.0 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arch === 'beetle') {
    // === 2. BEETLE — 6 Articulated Armored Legs + Snapping Mandibles + Smooth Facing Rotation ===
    const bodySz = 64 * sc;
    const isWindup = enemy.state === 'windup';
    const isCharge = enemy.state === 'charge';
    const rot = facing - Math.PI / 2; // sprite front faces +Y

    ctx.save();
    ctx.translate(0, -10 * sc);
    ctx.rotate(rot);

    // 6 articulated armored legs (3 per side)
    const legCol = flashWhite ? '#ffffff' : enemy.colorHex;
    const legBase = flashWhite ? '#ffffff' : '#261e30';
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      for (let l = 0; l < 3; l++) {
        const yAnch = [-9, 0, 9][l] * sc;
        let stride = 0;
        let out = 22 * sc;
        if (isCharge) {
          // Tuck legs slightly back during bull-rush!
          stride = -8 * sc;
          out = 19 * sc;
        } else if (isWindup) {
          // Frantic ground-scraping pawing animation!
          stride = Math.sin(phase * 1.4 + l * 1.8 + sideIdx * Math.PI) * 7.5 * sc;
          out = 24 * sc;
        } else {
          const alt = ((l + sideIdx) % 2 === 0) ? 0 : Math.PI;
          stride = Math.sin(phase + alt) * 6.0 * sc;
          out = 23 * sc;
        }
        const ax = side * 14 * sc;
        const kx = side * (out * 0.85) + 0;
        const ky = yAnch + stride * 0.45;
        const fx = side * out;
        const fy = yAnch + stride + (isCharge ? -5 * sc : 0);
        drawArticulatedLimb(ctx, ax, yAnch, kx, ky, fx, fy, 2.8 * sc, casingCol, legBase, legCol);
      }
    }

    // Animated snapping front horned mandibles (+Y side)
    const snap = isWindup
      ? 0.46 + Math.sin(time * 28 + enemy.id) * 0.16
      : isCharge
        ? 0.08
        : 0.24 + Math.sin(time * 6 + enemy.id) * 0.09;
    const hornCol = flashWhite ? '#ffffff' : enemy.coreHex;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 9 * sc, 11 * sc);
      ctx.rotate(side * -snap);
      ctx.fillStyle = casingCol;
      ctx.beginPath();
      ctx.moveTo(0, -2 * sc);
      ctx.lineTo(side * 6 * sc, 15 * sc);
      ctx.lineTo(side * -3 * sc, 6 * sc);
      ctx.closePath();
      ctx.fill();
      if (!flashWhite) {
        ctx.fillStyle = hornCol;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * 4 * sc, 12.5 * sc);
        ctx.lineTo(side * -1.8 * sc, 5 * sc);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const sprite = getEnemyArchetypeSprite('beetle', enemy.colorInfo, flashWhite);
    ctx.drawImage(sprite, -bodySz / 2, -bodySz / 2, bodySz, bodySz);
    ctx.restore();
  } else if (arch === 'bomber_imp') {
    // === 3. BOMBER IMP — Pumping Running Legs, Swinging Arms & Bobbing Overhead Spark Bomb ===
    const bodySz = 64 * sc;
    const flipX = enemy.vx < -4 ? -1 : enemy.vx > 4 ? 1 : (lookX < 0 ? -1 : 1);
    const lean = Math.min(0.24, Math.hypot(enemy.vx, enemy.vy) * 0.0018);
    const legSwing = Math.sin(phase) * 9 * sc;
    const armBob = Math.sin(phase * 2) * 3.2 * sc;
    const limbCol = flashWhite ? '#ffffff' : enemy.colorHex;

    ctx.save();
    ctx.scale(flipX, 1);
    ctx.rotate(lean);

    // Pumping running legs!
    drawArticulatedLimb(ctx, -4.5 * sc, -4 * sc, -5 * sc + legSwing * 0.5, 4 * sc, -6 * sc + legSwing, 10 * sc, 3.2 * sc, casingCol, limbCol);
    drawArticulatedLimb(ctx, 4.5 * sc, -4 * sc, 5 * sc - legSwing * 0.5, 4 * sc, 6 * sc - legSwing, 10 * sc, 3.2 * sc, casingCol, limbCol);

    // Cached imp body/head/horns
    const sprite = getEnemyArchetypeSprite('bomber_imp', enemy.colorInfo, flashWhite);
    ctx.drawImage(sprite, -bodySz / 2, -bodySz * 0.72, bodySz, bodySz);

    // Bobbing overhead spark bomb & arms lifting it!
    const bombY = -28 * sc + armBob;
    const bombX = Math.sin(phase) * 2.2 * sc;
    drawArticulatedLimb(ctx, -9 * sc, -11 * sc, -14 * sc, -20 * sc + armBob * 0.5, bombX - 10 * sc, bombY + 3 * sc, 2.8 * sc, casingCol, limbCol);
    drawArticulatedLimb(ctx, 9 * sc, -11 * sc, 14 * sc, -20 * sc + armBob * 0.5, bombX + 10 * sc, bombY + 3 * sc, 2.8 * sc, casingCol, limbCol);

    ctx.fillStyle = casingCol;
    ctx.beginPath();
    ctx.arc(bombX, bombY, 12.2 * sc, 0, Math.PI * 2);
    ctx.fill();
    if (!flashWhite) {
      ctx.fillStyle = '#242230';
      ctx.beginPath();
      ctx.arc(bombX, bombY, 10.0 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = enemy.colorHex;
      ctx.beginPath();
      ctx.arc(bombX, bombY, 4.6 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bombX - 3.6 * sc, bombY - 3.6 * sc, 2.3 * sc, 0, Math.PI * 2);
      ctx.fill();

      // Live sizzling white-gold fuse & spark!
      const sparkX = bombX + 7.5 * sc;
      const sparkY = bombY - 12 * sc;
      const flick = 0.75 + Math.sin(time * 42 + enemy.id) * 0.35;
      ctx.strokeStyle = '#d9b57c';
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.moveTo(bombX + 3 * sc, bombY - 9 * sc);
      ctx.quadraticCurveTo(bombX + 8 * sc, bombY - 13 * sc, sparkX, sparkY);
      ctx.stroke();
      drawGlow(ctx, sparkX, sparkY, 16 * sc * flick, '#ffe042', 0.65, 'lighter');
      ctx.fillStyle = '#ffe042';
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, 4.2 * sc * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, 2.0 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (arch === 'wisp') {
    // === 4. WISP — Smooth 4-Node Sinusoidal Trailing Flame Tail + Attack Core Flare ===
    const bodySz = 64 * sc;
    const speedMag = Math.hypot(enemy.vx, enemy.vy);
    const tailDirX = speedMag > 8 ? -enemy.vx / speedMag : -Math.cos(facing) * 0.35;
    const tailDirY = speedMag > 8 ? -enemy.vy / speedMag : 0.9;
    const perpX = -tailDirY;
    const perpY = tailDirX;

    // 4-node sinusoidal flame tail curving opposite movement vector
    if (!flashWhite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let n = 3; n >= 0; n--) {
        const t = (n + 1) / 4;
        const wave = Math.sin(time * 9.5 + enemy.id - n * 1.1) * (5 + n * 2.4) * sc;
        const nx = tailDirX * t * 24 * sc + perpX * wave;
        const ny = -8 * sc + tailDirY * t * 20 * sc + perpY * wave + n * 2.5 * sc;
        const nr = (10.5 - n * 2.1) * sc;
        ctx.fillStyle = n % 2 === 0 ? enemy.colorHex : enemy.coreHex;
        ctx.globalAlpha = 0.68 * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(nx, ny, nr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Expanding core flare during attack telegraph
    const flare = enemy.attackTimer < 0.55 ? 1 - Math.max(0, enemy.attackTimer / 0.55) : 0;
    if (flare > 0) {
      drawGlow(ctx, 0, -10 * sc, (28 + flare * 18) * sc, enemy.coreHex, 0.45 + flare * 0.4, 'lighter');
    }
    const sprite = getEnemyArchetypeSprite('wisp', enemy.colorInfo, flashWhite);
    ctx.drawImage(sprite, -bodySz / 2, -bodySz * 0.66, bodySz, bodySz);
  } else if (arch === 'sentinel') {
    // === 5. SENTINEL — Counter-Rotating Golden/Chromatic Arcane Rings & Floating Shards ===
    const bodySz = 64 * sc;
    const charging = enemy.attackTimer < 0.68 ? 1 - Math.max(0, enemy.attackTimer / 0.68) : 0;
    const spinSpeed = 1.6 + charging * 7.8;

    // Back half of outer arcane ring
    ctx.save();
    ctx.translate(0, -10 * sc);
    ctx.save();
    ctx.rotate(time * spinSpeed + enemy.id);
    ctx.strokeStyle = flashWhite ? '#ffffff' : '#ffe066';
    ctx.lineWidth = (2.2 + charging * 1.4) * sc;
    ctx.globalAlpha = 0.72 + charging * 0.28;
    ctx.beginPath();
    ctx.ellipse(0, 0, 29 * sc, 11 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating chromatic ring
    ctx.save();
    ctx.rotate(-time * spinSpeed * 1.45 + enemy.id);
    ctx.strokeStyle = flashWhite ? '#ffffff' : enemy.colorHex;
    ctx.lineWidth = (2.0 + charging * 1.2) * sc;
    ctx.globalAlpha = 0.8 + charging * 0.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22 * sc, 8.5 * sc, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    if (charging > 0) {
      drawGlow(ctx, 0, -10 * sc, (30 + charging * 16) * sc, enemy.colorHex, 0.4 + charging * 0.35, 'lighter');
    }

    const sprite = getEnemyArchetypeSprite('sentinel', enemy.colorInfo, flashWhite);
    ctx.drawImage(sprite, -bodySz / 2, -bodySz * 0.66, bodySz, bodySz);

    // 4 Floating orbiting corner shards
    if (!flashWhite) {
      for (let k = 0; k < 4; k++) {
        const a = time * (spinSpeed * 0.85) + (k * Math.PI) / 2 + enemy.id;
        const ox = Math.cos(a) * 28 * sc;
        const oy = -10 * sc + Math.sin(a) * 14 * sc;
        ctx.fillStyle = '#090714';
        ctx.beginPath(); ctx.moveTo(ox, oy - 5 * sc); ctx.lineTo(ox + 3.8 * sc, oy); ctx.lineTo(ox, oy + 5 * sc); ctx.lineTo(ox - 3.8 * sc, oy); ctx.closePath(); ctx.fill();
        ctx.fillStyle = k % 2 === 0 ? '#ffe066' : enemy.coreHex;
        ctx.beginPath(); ctx.moveTo(ox, oy - 3.5 * sc); ctx.lineTo(ox + 2.5 * sc, oy); ctx.lineTo(ox, oy + 3.5 * sc); ctx.lineTo(ox - 2.5 * sc, oy); ctx.closePath(); ctx.fill();
      }
    }
  } else {
    // === 6. SLIME — Cached Translucent Body + Sharpened Squash/Stretch + Tracking Eyes ===
    let frameType = 'idle';
    if (enemy.state === 'windup') {
      frameType = enemy.stateTimer < 0.14 ? 'deepSquish' : 'squish';
    } else if ((enemy.hopZ || 0) > 2.0) {
      frameType = 'air';
    } else {
      const cycle = Math.floor(time * 4.5 + enemy.animOffset) % 4;
      frameType = cycle === 1 || cycle === 3 ? 'breathe' : cycle === 2 ? 'squish' : 'idle';
    }
    const sprite = getSlimeSprite(enemy.colorInfo, frameType, flashWhite);
    const drawSz = 56 * sc;
    ctx.drawImage(sprite, -drawSz / 2, -drawSz * 0.60, drawSz, drawSz);

    // Crisp glossy catchlit eyes smoothly tracking the wizard!
    if (!flashWhite) {
      const baseEy = frameType === 'deepSquish' ? 6.6 * sc : frameType === 'squish' ? 5.2 * sc : frameType === 'air' ? -6.5 * sc : -1.0 * sc;
      const spread = (frameType === 'air' ? 5.2 : 7.0) * sc;
      const exShift = lookX * 3.2 * sc;
      const eyShift = lookY * 2.0 * sc;
      for (const side of [-1, 1]) {
        const ex = side * spread + exShift;
        const ey = baseEy + eyShift;
        ctx.fillStyle = '#120b24';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 2.7 * sc, 3.6 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = enemy.coreHex;
        ctx.beginPath();
        ctx.ellipse(ex + 0.3 * sc, ey + 1.8 * sc, 1.2 * sc, 0.8 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 0.8 * sc, ey - 1.3 * sc, 1.15 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore(); // end enemy body squash/tilt/animation transform

  // Mini-Boss ornate golden crown/halo hovering overhead!
  if (enemy.tier === 'miniboss') {
    const crownY = py - 38 * sc - hopZ + Math.sin(time * 5 + enemy.id) * 2.5;
    ctx.save();
    ctx.fillStyle = '#090714';
    ctx.beginPath();
    ctx.moveTo(px - 14, crownY + 8);
    ctx.lineTo(px - 16, crownY - 6);
    ctx.lineTo(px - 6, crownY + 1);
    ctx.lineTo(px, crownY - 11);
    ctx.lineTo(px + 6, crownY + 1);
    ctx.lineTo(px + 16, crownY - 6);
    ctx.lineTo(px + 14, crownY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe042';
    ctx.beginPath();
    ctx.moveTo(px - 12, crownY + 6);
    ctx.lineTo(px - 13, crownY - 3);
    ctx.lineTo(px - 6, crownY + 3);
    ctx.lineTo(px, crownY - 8);
    ctx.lineTo(px + 6, crownY + 3);
    ctx.lineTo(px + 13, crownY - 3);
    ctx.lineTo(px + 12, crownY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = enemy.colorHex;
    ctx.beginPath();
    ctx.arc(px, crownY + 1, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth HD-2D Status Visual Overlays
  if (enemy.stasisTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(94, 96, 206, 0.34)';
    ctx.strokeStyle = '#9bf6ff';
    ctx.lineWidth = 2.2;
    const fy = py - 10 - hopZ;
    ctx.beginPath();
    ctx.moveTo(px, fy - 24);
    ctx.lineTo(px + 20, fy - 8);
    ctx.lineTo(px + 16, fy + 16);
    ctx.lineTo(px - 16, fy + 16);
    ctx.lineTo(px - 20, fy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (enemy.chillTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(130, 232, 255, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, py + 7, 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (enemy.corrodeTimer > 0) {
    const bt = (time * 3 + enemy.animOffset) % 1;
    ctx.fillStyle = '#4DFF6E';
    ctx.beginPath();
    ctx.arc(px - 10 + Math.sin(time * 7 + enemy.id) * 6, py - 20 - bt * 16 - hopZ, 2.4, 0, Math.PI * 2);
    ctx.arc(px + 8, py - 12 - ((bt + 0.5) % 1) * 18 - hopZ, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (enemy.burnTimer > 0) {
    const flicker = Math.sin(time * 22 + enemy.id);
    ctx.fillStyle = flicker > 0 ? '#FF5E3A' : '#FFE042';
    ctx.beginPath();
    ctx.ellipse(px - 10, py - 22 - hopZ - (flicker > 0 ? 4 : 0), 3, 5.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flicker > 0 ? '#FFE042' : '#FF3B4E';
    ctx.beginPath();
    ctx.ellipse(px + 9, py - 18 - hopZ - (flicker > 0 ? 0 : 4), 2.8, 4.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (enemy.contagionTimer > 0) {
    const pulse = 0.55 + Math.sin(time * 12) * 0.35;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#B5FF2B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(px, py - 28 - hopZ, 10, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp HD HP bar only when damaged
  if (enemy.hp < enemy.maxHp) {
    const bw = 40;
    const bx = px - bw / 2;
    const by = py - 41 - hopZ;
    const ratio = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = 'rgba(7, 8, 15, 0.9)';
    ctx.beginPath();
    ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, 8.5, 3);
    ctx.fill();
    ctx.fillStyle = '#221c33';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 5.5, 2);
    ctx.fill();
    if (ratio > 0) {
      ctx.fillStyle = enemy.colorHex;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, bw * ratio), 5.5, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fillRect(bx + 1, by + 0.8, Math.max(0, bw * ratio - 2), 1.6);
    }
  }
}

export function drawCrosshairHD(ctx, hdX, hdY, color, time, isMortar = false, recoil = 0, opts = {}) {
  const x = Math.round(hdX);
  const y = Math.round(hdY);
  const accentCol = boostLuminanceHex(color || '#FFE866', 0.66);
  const kick = Math.max(0, recoil || 0) * 11;
  const pulse = isMortar ? Math.sin(time * 9) * 1.8 : 0;
  const innerR = (isMortar ? 14 : 11) + kick + pulse;
  const tickLen = isMortar ? 8 : 6.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Faint Aiming Sightline (Wizard muzzle -> partway toward crosshair, alternating dark-cased white dots)
  if (opts && Number.isFinite(opts.muzzleHdX) && Number.isFinite(opts.muzzleHdY)) {
    const dx = x - opts.muzzleHdX;
    const dy = y - opts.muzzleHdY;
    const dist = Math.hypot(dx, dy);
    if (dist > 64) {
      const maxLen = Math.min(dist - 34, Math.max(48, dist * 0.44));
      const ux = dx / dist;
      const uy = dy / dist;
      const step = 18;
      ctx.save();
      ctx.globalAlpha = 0.16;
      for (let d = 14; d <= maxLen; d += step) {
        const px = opts.muzzleHdX + ux * d;
        const py = opts.muzzleHdY + uy * d;
        ctx.fillStyle = '#06070D';
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(px, py, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Helper to stroke any path with Universal Double-Stroke (obsidian casing #06070D underneath crisp inner core)
  const doubleStroke = (pathFn, innerColor, innerWidth = 2, outerWidth = 4.5) => {
    ctx.strokeStyle = '#06070D';
    ctx.lineWidth = outerWidth;
    ctx.beginPath();
    pathFn();
    ctx.stroke();

    ctx.strokeStyle = innerColor;
    ctx.lineWidth = innerWidth;
    ctx.beginPath();
    pathFn();
    ctx.stroke();
  };

  // 2. Mortar Grimoire crisp high-contrast landing reticle ring
  if (isMortar) {
    const mRad = 32 + kick * 0.5 + pulse;
    ctx.save();
    ctx.setLineDash([7, 7]);
    doubleStroke(() => ctx.arc(x, y, mRad, 0, Math.PI * 2), accentCol, 2.0, 4.5);
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3. Vivid secondary accent ring (bright warm gold #FFE866 / boosted active CORE color)
  doubleStroke(() => ctx.arc(x, y, innerR + 1.5, 0, Math.PI * 2), accentCol, 1.8, 4.2);

  // 4. Subtle Pyro Dash cooldown arc around crosshair while recharging
  if (opts && opts.dashCooldown > 0 && opts.dashMaxCooldown > 0) {
    const pct = Math.max(0, Math.min(1, 1 - opts.dashCooldown / opts.dashMaxCooldown));
    const cdR = innerR + 9;
    const startA = -Math.PI / 2;
    const endA = startA + Math.PI * 2 * pct;
    doubleStroke(() => ctx.arc(x, y, cdR, startA, endA), '#FFE866', 2.0, 4.2);
  }

  // 5. Four crisp angled corner brackets / directional ticks (#06070D 4.5px -> #FFFFFF 2px)
  const bOff = innerR + 5.5;
  const bLen = tickLen;
  const drawBrackets = () => {
    // 4 cardinal precision ticks
    ctx.moveTo(x - innerR - bLen - 2, y); ctx.lineTo(x - innerR + 2, y);
    ctx.moveTo(x + innerR - 2, y); ctx.lineTo(x + innerR + bLen + 2, y);
    ctx.moveTo(x, y - innerR - bLen - 2); ctx.lineTo(x, y - innerR + 2);
    ctx.moveTo(x, y + innerR - 2); ctx.lineTo(x, y + innerR + bLen + 2);

    // 4 angled tactical corner brackets
    const d = bOff * 0.72;
    const arm = 4.6;
    ctx.moveTo(x - d - arm, y - d + 1.2); ctx.lineTo(x - d, y - d); ctx.lineTo(x - d + 1.2, y - d - arm);
    ctx.moveTo(x + d + arm, y - d + 1.2); ctx.lineTo(x + d, y - d); ctx.lineTo(x + d - 1.2, y - d - arm);
    ctx.moveTo(x - d - arm, y + d - 1.2); ctx.lineTo(x - d, y + d); ctx.lineTo(x - d + 1.2, y + d + arm);
    ctx.moveTo(x + d + arm, y + d - 1.2); ctx.lineTo(x + d, y + d); ctx.lineTo(x + d - 1.2, y + d + arm);
  };
  doubleStroke(drawBrackets, '#FFFFFF', 2.0, 4.5);

  // 6. Bright #FFFFFF precision center dot with crisp dark obsidian halo ring
  ctx.fillStyle = '#06070D';
  ctx.beginPath();
  ctx.arc(x, y, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
