// Interactive Event Sanctuary Rooms (Rooms 9, 19, 29, 39...) for Fuse & Sigil (Patch 4B.2).
// Features:
// - Strict "Pick ONE Sanctuary Station" Commitment Lock (browse freely before committing!)
// - Pre-cached 120x120 HD-2D floor props with subtle animations & pooled ember motes
// - Ornate RUN-ENDED-grade double-bordered obsidian-and-gold modals
// Zero DOM dependencies inside simulation/purchase/choice logic for clean Node.js automated tests.
// Rendering uses cached drawGlow() — ZERO createRadialGradient calls in any per-frame loop!

import {
  HD_WIDTH,
  HD_HEIGHT,
  RENDER_SCALE,
  FLOOR_MIN_X,
  FLOOR_MAX_X,
  FLOOR_MIN_Y,
  FLOOR_MAX_Y,
  COLORS,
} from './constants.js';
import {
  PASSIVE_ITEMS,
  ACTIVE_ITEMS,
  UTILITY_ITEMS,
  CURSED_ITEMS,
  ALL_ITEMS_BY_ID,
  RARITY_COLORS,
  applyRewardCard,
  recordItemHistory,
  syncRunProgressionFromPlayer,
} from './items.js';
import {
  drawGlow,
  getItemIconHD,
  getSanctuarySpriteHD,
  getSanctuaryIconHD,
} from './art.js';
import { resolveLayerColor, PRIMARY_DEFS } from './colors.js';
import {
  drawThemedPanel,
  drawThemedButton,
  drawThemedDivider,
} from './theme.js';
import { FireworkSynth } from './sfx.js';

const S = RENDER_SCALE;
const FONT_UI = '"Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = 'ui-monospace, "Cascadia Mono", "Consolas", "Courier New", monospace';
const FONT_TITLE = '"Georgia", "Palatino Linotype", "Book Antiqua", serif';

const SANCTUARY_CX = (FLOOR_MIN_X + FLOOR_MAX_X) / 2; // 480
const SANCTUARY_CY = (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2; // 290

export const SANCTUARY_STATIONS = [
  { id: 'merchant', label: 'GUNPOWDER MERCHANT', sub: 'SHOP · SPARKS', x: SANCTUARY_CX - 170, y: SANCTUARY_CY, radius: 32, color: '#FFD04D' },
  { id: 'campfire', label: 'EMBER CLEARING', sub: '1 FREE CHOICE', x: SANCTUARY_CX, y: SANCTUARY_CY, radius: 32, color: '#FF7838' },
  { id: 'altar', label: 'ALTAR OF INSTABILITY', sub: 'BLOOD OFFERING', x: SANCTUARY_CX + 170, y: SANCTUARY_CY, radius: 32, color: '#E03BFF' },
];

export const RARITY_COST = {
  common: 40,
  uncommon: 65,
  rare: 100,
  legendary: 160,
};

// Strictly capped static ember mote configs rising from the Ember Clearing hearth
const CAMPFIRE_EMBERS = Array.from({ length: 14 }, (_, i) => ({
  seed: i * 1.91,
  speed: 18 + (i % 5) * 7,
  drift: 10 + (i % 4) * 5,
  size: i % 3 === 0 ? 2.4 : 1.7,
  color: i % 4 === 0 ? '#fff0a8' : i % 2 === 0 ? '#ff9e3d' : '#ff5e24',
}));

export function isEventSanctuaryRoom(roomIndex) {
  return roomIndex >= 9 && (roomIndex - 9) % 10 === 0;
}

export function isStationSealed(sanctuary, stationId) {
  if (!sanctuary) return false;
  if (sanctuary.committedStationId && sanctuary.committedStationId !== stationId) {
    return true;
  }
  return false;
}

export function canOpenStation(sanctuary, stationId) {
  if (!sanctuary) return false;
  return !isStationSealed(sanctuary, stationId);
}

export function getStationDefById(stationId) {
  return SANCTUARY_STATIONS.find((s) => s.id === stationId) || null;
}

function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function pickShopItem(pool, roomIndex, rng, usedIds) {
  const allowLeg = roomIndex >= 19;
  const filtered = pool.filter((it) => {
    if (usedIds.has(it.id)) return false;
    if (it.rarity === 'legendary' && !allowLeg) return false;
    return true;
  });
  if (filtered.length === 0) return null;
  if (allowLeg && rng.chance(0.28)) {
    const legs = filtered.filter((it) => it.rarity === 'legendary');
    if (legs.length > 0) return rng.pick(legs);
  }
  return rng.pick(filtered);
}

// Create deterministic Sanctuary state for Rooms 9, 19, 29...
export function createSanctuaryState(runRng, roomIndex, player) {
  const evRng = runRng.deriveSeed(roomIndex, 'SANCTUARY');
  const usedIds = new Set();

  // 1. Merchant wares (3 items + Reroll/Ban tokens + 3 Layer Purge buttons)
  const pools = [PASSIVE_ITEMS, ACTIVE_ITEMS, UTILITY_ITEMS];
  const shopItems = [];
  for (let i = 0; i < 3; i++) {
    const pool = pools[i % pools.length];
    const picked = pickShopItem(pool, roomIndex, evRng, usedIds) || pickShopItem(PASSIVE_ITEMS, roomIndex, evRng, usedIds);
    if (!picked) continue;
    usedIds.add(picked.id);
    const cost = RARITY_COST[picked.rarity] || 65;
    shopItems.push({
      id: picked.id,
      name: picked.name,
      category: picked.category,
      rarity: picked.rarity,
      color: picked.color,
      shortDesc: picked.shortDesc || picked.desc,
      cost,
      sold: false,
    });
  }

  // 2. Campfire Forge Echo preview (random owned Passive, or Uncommon Passive if none owned)
  const ownedPassives = Object.entries((player && player.passives) || {})
    .filter(([, count]) => count > 0)
    .map(([id]) => ALL_ITEMS_BY_ID.get(id))
    .filter(Boolean);
  const uncommonFallback = PASSIVE_ITEMS.filter((it) => it.rarity === 'uncommon');
  const echoItem = ownedPassives.length > 0
    ? evRng.pick(ownedPassives)
    : evRng.pick(uncommonFallback);

  // 3. Altar of Instability (2 deterministic Cursed offers + Room 19+ Eclipse Legendary)
  const cursedCopy = [...CURSED_ITEMS];
  for (let i = cursedCopy.length - 1; i > 0; i--) {
    const j = Math.floor(evRng.next() * (i + 1));
    const tmp = cursedCopy[i];
    cursedCopy[i] = cursedCopy[j];
    cursedCopy[j] = tmp;
  }
  const cursedOffers = cursedCopy.slice(0, 2);
  const legPool = [...PASSIVE_ITEMS, ...UTILITY_ITEMS].filter((it) => it.rarity === 'legendary');
  const eclipseLegendary = roomIndex >= 19 ? evRng.pick(legPool) : null;

  return {
    roomIndex,
    activeModal: null, // null | 'merchant' | 'campfire' | 'altar'
    committedStationId: null, // null until player spends/claims at ONE station!
    merchant: {
      items: shopItems,
      rerollSold: false,
      banSold: false,
      tokenCost: 45,
      purgeCost: 35,
      purgedSlots: { core: false, ring: false, sparks: false },
    },
    campfire: {
      used: false,
      echoItem,
      echoIsFallback: ownedPassives.length === 0,
    },
    altar: {
      used: false,
      cursedOffers,
      eclipseUnlocked: roomIndex >= 19,
      eclipseLegendary,
    },
    feedbackMsg: '',
    feedbackColor: '#ffe066',
    feedbackTimer: 0,
  };
}

// =========================================================================
// PURE GAMEPLAY ACTIONS (Testable cleanly in Node.js!)
// =========================================================================
function spendSparks(player, runState, amount) {
  const cur = (player && player.sparks) || 0;
  if (cur < amount) return false;
  player.sparks = cur - amount;
  if (runState) runState.sparks = player.sparks;
  return true;
}

function commitStation(sanctuary, stationId) {
  if (!sanctuary.committedStationId) {
    sanctuary.committedStationId = stationId;
  }
}

export function buyMerchantItem(sanctuary, index, player, runState) {
  if (!canOpenStation(sanctuary, 'merchant')) return { ok: false, reason: 'sealed' };
  const item = sanctuary && sanctuary.merchant.items[index];
  if (!item || item.sold) return { ok: false, reason: 'sold' };
  if (!spendSparks(player, runState, item.cost)) return { ok: false, reason: 'sparks' };
  item.sold = true;
  commitStation(sanctuary, 'merchant');
  applyRewardCard(runState, player, { id: item.id, category: item.category }, sanctuary.roomIndex);
  sanctuary.feedbackMsg = `PURCHASED ${item.name.toUpperCase()}!`;
  sanctuary.feedbackColor = '#8cffbd';
  sanctuary.feedbackTimer = 2.0;
  FireworkSynth.playMerchantBuy();
  return { ok: true, item };
}

export function buyMerchantToken(sanctuary, tokenType, player, runState) {
  if (!canOpenStation(sanctuary, 'merchant')) return { ok: false, reason: 'sealed' };
  const m = sanctuary.merchant;
  if (tokenType === 'reroll') {
    if (m.rerollSold) return { ok: false, reason: 'sold' };
    if (!spendSparks(player, runState, m.tokenCost)) return { ok: false, reason: 'sparks' };
    m.rerollSold = true;
    commitStation(sanctuary, 'merchant');
    runState.rerolls = (runState.rerolls || 0) + 1;
    recordItemHistory(runState, player, {
      room: sanctuary.roomIndex,
      id: 'merchant_reroll',
      name: '+1 Reroll Token',
      category: 'UTILITY',
      detail: 'Purchased from Gunpowder Merchant.',
      color: '#ffe066',
      rarity: 'uncommon',
    });
    sanctuary.feedbackMsg = '+1 REROLL TOKEN!';
    sanctuary.feedbackColor = '#ffe066';
    sanctuary.feedbackTimer = 1.8;
    FireworkSynth.playMerchantBuy();
    return { ok: true };
  }
  if (tokenType === 'ban') {
    if (m.banSold) return { ok: false, reason: 'sold' };
    if (!spendSparks(player, runState, m.tokenCost)) return { ok: false, reason: 'sparks' };
    m.banSold = true;
    commitStation(sanctuary, 'merchant');
    runState.bans = (runState.bans || 0) + 1;
    recordItemHistory(runState, player, {
      room: sanctuary.roomIndex,
      id: 'merchant_ban',
      name: '+1 Ban Token',
      category: 'UTILITY',
      detail: 'Purchased from Gunpowder Merchant.',
      color: '#ff9aa6',
      rarity: 'uncommon',
    });
    sanctuary.feedbackMsg = '+1 BAN TOKEN!';
    sanctuary.feedbackColor = '#ff9aa6';
    sanctuary.feedbackTimer = 1.8;
    FireworkSynth.playMerchantBuy();
    return { ok: true };
  }
  return { ok: false, reason: 'invalid' };
}

export function purgeSigilLayer(sanctuary, slot, player, runState) {
  if (!canOpenStation(sanctuary, 'merchant')) return { ok: false, reason: 'sealed' };
  if (!['core', 'ring', 'sparks'].includes(slot)) return { ok: false, reason: 'invalid' };
  const m = sanctuary.merchant;
  if (!player.sigil[slot] || player.sigil[slot].length === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (!spendSparks(player, runState, m.purgeCost)) return { ok: false, reason: 'sparks' };
  player.sigil[slot] = [];
  m.purgedSlots[slot] = true;
  commitStation(sanctuary, 'merchant');
  recordItemHistory(runState, player, {
    room: sanctuary.roomIndex,
    id: `purge_${slot}`,
    name: `Purged ${slot.toUpperCase()} Layer`,
    category: 'UTILITY',
    detail: `Cleared ${slot.toUpperCase()} charges to re-enable Pigment draws.`,
    color: '#5ce1ff',
    rarity: 'common',
  });
  if (runState) syncRunProgressionFromPlayer(runState, player);
  sanctuary.feedbackMsg = `${slot.toUpperCase()} LAYER PURGED!`;
  sanctuary.feedbackColor = '#5ce1ff';
  sanctuary.feedbackTimer = 2.0;
  FireworkSynth.playMerchantBuy();
  return { ok: true, slot };
}

export function chooseCampfireOption(sanctuary, option, player, runState) {
  if (!canOpenStation(sanctuary, 'campfire')) return { ok: false, reason: 'sealed' };
  if (!sanctuary || sanctuary.campfire.used) return { ok: false, reason: 'used' };
  if (option === 'rest') {
    const rawHeal = Math.round(player.maxHp * 0.5);
    const heal = (player.cursed && player.cursed.berserkers_match > 0) ? Math.max(1, Math.round(rawHeal * 0.5)) : rawHeal;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    sanctuary.campfire.used = true;
    commitStation(sanctuary, 'campfire');
    recordItemHistory(runState, player, {
      room: sanctuary.roomIndex,
      id: 'campfire_rest',
      name: 'Ember Rest',
      category: 'UTILITY',
      detail: `Restored +${heal} HP at Ember Clearing.`,
      color: '#4dff9b',
      rarity: 'common',
    });
    sanctuary.feedbackMsg = `RESTORED +${heal} HP!`;
    sanctuary.feedbackColor = '#4dff9b';
    sanctuary.feedbackTimer = 2.2;
    FireworkSynth.playCampfire();
    return { ok: true, heal };
  }
  if (option === 'echo') {
    const echo = sanctuary.campfire.echoItem;
    if (echo) {
      applyRewardCard(runState, player, { id: echo.id, category: 'PASSIVE' }, sanctuary.roomIndex);
      sanctuary.campfire.used = true;
      commitStation(sanctuary, 'campfire');
      sanctuary.feedbackMsg = `FORGED ${echo.name.toUpperCase()}!`;
      sanctuary.feedbackColor = '#ffe066';
      sanctuary.feedbackTimer = 2.2;
      FireworkSynth.playCampfire();
      return { ok: true, item: echo };
    }
    return { ok: false, reason: 'none' };
  }
  if (option === 'temper') {
    player.maxHp += 25;
    const rawHeal = 25;
    const heal = (player.cursed && player.cursed.berserkers_match > 0) ? Math.max(1, Math.round(rawHeal * 0.5)) : rawHeal;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    if (runState) syncRunProgressionFromPlayer(runState, player);
    sanctuary.campfire.used = true;
    commitStation(sanctuary, 'campfire');
    recordItemHistory(runState, player, {
      room: sanctuary.roomIndex,
      id: 'campfire_temper',
      name: 'Temper Vitality',
      category: 'UTILITY',
      detail: `+25 Max HP & restored +${heal} HP.`,
      color: '#4dff88',
      rarity: 'uncommon',
    });
    sanctuary.feedbackMsg = `+25 MAX HP & +${heal} HP!`;
    sanctuary.feedbackColor = '#4dff88';
    sanctuary.feedbackTimer = 2.2;
    FireworkSynth.playCampfire();
    return { ok: true };
  }
  return { ok: false, reason: 'invalid' };
}

export function payAltarBloodCost(player, pct) {
  const cost = Math.floor(player.hp * pct);
  const nextHp = Math.max(1, player.hp - cost);
  const paid = player.hp - nextHp;
  player.hp = nextHp;
  return paid;
}

export function chooseAltarOption(sanctuary, option, player, runState, cursedIndex = 0) {
  if (!canOpenStation(sanctuary, 'altar')) return { ok: false, reason: 'sealed' };
  if (!sanctuary || sanctuary.altar.used) return { ok: false, reason: 'used' };
  if (option === 'blood') {
    const offer = sanctuary.altar.cursedOffers[cursedIndex];
    if (!offer) return { ok: false, reason: 'invalid' };
    const paid = payAltarBloodCost(player, 0.30);
    applyRewardCard(runState, player, { id: offer.id, category: 'CURSED' }, sanctuary.roomIndex);
    sanctuary.altar.used = true;
    commitStation(sanctuary, 'altar');
    sanctuary.feedbackMsg = `SACRIFICED ${paid} HP → ${offer.name.toUpperCase()}!`;
    sanctuary.feedbackColor = '#ff7096';
    sanctuary.feedbackTimer = 2.4;
    FireworkSynth.playAltar();
    return { ok: true, paid, item: offer };
  }
  if (option === 'eclipse') {
    if (!sanctuary.altar.eclipseUnlocked || !sanctuary.altar.eclipseLegendary) {
      return { ok: false, reason: 'locked' };
    }
    const leg = sanctuary.altar.eclipseLegendary;
    const paid = payAltarBloodCost(player, 0.40);
    applyRewardCard(runState, player, { id: leg.id, category: leg.category }, sanctuary.roomIndex);
    sanctuary.altar.used = true;
    commitStation(sanctuary, 'altar');
    sanctuary.feedbackMsg = `SACRIFICED ${paid} HP → ${leg.name.toUpperCase()}!`;
    sanctuary.feedbackColor = '#45f5ff';
    sanctuary.feedbackTimer = 2.4;
    FireworkSynth.playLegendaryChime();
    return { ok: true, paid, item: leg };
  }
  return { ok: false, reason: 'invalid' };
}

export function getNearestStation(player, maxDist = 56, sanctuary = null) {
  if (!player) return null;
  let best = null;
  let bestD = maxDist;
  for (let i = 0; i < SANCTUARY_STATIONS.length; i++) {
    const st = SANCTUARY_STATIONS[i];
    if (sanctuary && isStationSealed(sanctuary, st.id)) continue;
    const d = Math.hypot(player.x - st.x, player.y - st.y);
    if (d < bestD) { bestD = d; best = st; }
  }
  return best;
}

export function getStationAtWorldPoint(wx, wy, sanctuary = null) {
  for (let i = 0; i < SANCTUARY_STATIONS.length; i++) {
    const st = SANCTUARY_STATIONS[i];
    if (Math.hypot(wx - st.x, wy - st.y) <= st.radius + 14) {
      if (sanctuary && isStationSealed(sanctuary, st.id)) return null;
      return st;
    }
  }
  return null;
}

// Clear/suppress intrusive biome hazards underneath Sanctuary stations so props sit cleanly on the floor
export function clearHazardsUnderSanctuary(arena) {
  if (!arena || !arena.features) return;
  const f = arena.features;
  const isNearAnyStation = (x, y, pad = 54) => {
    for (let i = 0; i < SANCTUARY_STATIONS.length; i++) {
      const st = SANCTUARY_STATIONS[i];
      if (Math.hypot(x - st.x, y - st.y) <= st.radius + pad) return true;
    }
    return false;
  };
  if (Array.isArray(f.icePatches)) {
    f.icePatches = f.icePatches.filter((p) => !isNearAnyStation(p.x, p.y, Math.max(p.rx || 36, p.ry || 24) * 0.85));
  }
  if (Array.isArray(f.waterPools)) {
    f.waterPools = f.waterPools.filter((p) => !isNearAnyStation(p.x, p.y, Math.max(p.rx || 36, p.ry || 24) * 0.85));
  }
  if (Array.isArray(f.oilPuddles)) {
    f.oilPuddles = f.oilPuddles.filter((p) => !isNearAnyStation(p.x, p.y, Math.max(p.rx || 36, p.ry || 24) * 0.85));
  }
  if (Array.isArray(f.thermalGrates)) {
    f.thermalGrates = f.thermalGrates.filter((g) => !isNearAnyStation(g.cx || g.x + g.w / 2, g.cy || g.y + g.h / 2, 54));
  }
  if (Array.isArray(f.lanternStands)) {
    f.lanternStands = f.lanternStands.filter((l) => !isNearAnyStation(l.x, l.y, 38));
  }
  if (Array.isArray(f.powderBarrels)) {
    f.powderBarrels = f.powderBarrels.filter((b) => !isNearAnyStation(b.x, b.y, 38));
  }
  // Also keep pillars clear of the 3 stations so players can walk right up cleanly
  if (Array.isArray(arena.pillars)) {
    arena.pillars = arena.pillars.filter((p) => !isNearAnyStation(p.x + p.w / 2, p.y + p.h / 2, 42));
  }
}

// =========================================================================
// RENDERING: TOP-CENTER SANCTUARY BANNER + 3 HD-2D FLOOR PROPS
// =========================================================================
export function drawSanctuaryBannerHD(ctx, sanctuary, time) {
  if (!sanctuary) return;
  const committed = sanctuary.committedStationId ? getStationDefById(sanctuary.committedStationId) : null;
  const label = committed
    ? `COMMITTED: ${committed.label}  ·  PORTAL OPEN`
    : 'SANCTUARY  ·  CHOOSE ONE STATION';
  const accent = committed ? committed.color : '#ffe066';
  const bw = committed ? 560 : 410;
  const bh = 30;
  const bx = HD_WIDTH / 2 - bw / 2;
  const by = 60;

  ctx.save();
  drawGlow(ctx, HD_WIDTH / 2, by + bh / 2, bw * 0.42, accent, 0.14 + Math.sin(time * 3.5) * 0.04, 'lighter');
  drawThemedPanel(ctx, bx, by, bw, bh, {
    variant: 'obsidian',
    radius: 15,
    alpha: 0.94,
    borderColor: accent,
    innerBorderColor: 'rgba(243, 207, 116, 0.25)',
    borderWidth: 1.6,
    noRivets: true,
    shadow: true,
  });

  // Flanking tiny diamond pips
  drawFourPointStar(ctx, bx + 18, by + bh / 2, 5.5, 2.2, accent);
  drawFourPointStar(ctx, bx + bw - 18, by + bh / 2, 5.5, 2.2, accent);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.fillStyle = committed ? '#f4f7ff' : '#ffe8a8';
  ctx.fillText(label, HD_WIDTH / 2, by + bh / 2 + 0.5);
  ctx.restore();
}

export function drawSanctuaryStationsHD(ctx, sanctuary, player, time, hoverStationId = null) {
  if (!sanctuary) return;
  const near = getNearestStation(player, 62, sanctuary);

  for (let i = 0; i < SANCTUARY_STATIONS.length; i++) {
    const st = SANCTUARY_STATIONS[i];
    const sx = st.x * S;
    const sy = st.y * S;
    const sealed = isStationSealed(sanctuary, st.id);
    const isUsed = (st.id === 'campfire' && sanctuary.campfire.used) || (st.id === 'altar' && sanctuary.altar.used);
    const isInactive = sealed || isUsed;
    const isNear = !sealed && ((near && near.id === st.id) || hoverStationId === st.id);
    const pulse = 0.88 + Math.sin(time * 3.6 + i * 1.9) * 0.12;

    ctx.save();
    // Soft ground contact shadow & warm ambient additive pool
    ctx.fillStyle = 'rgba(4, 5, 12, 0.58)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 28, 56, 19, 0, 0, Math.PI * 2); ctx.fill();

    if (st.id === 'campfire' && !isInactive) {
      // Wide warm circular firelight pool illuminating stones around hearth
      drawGlow(ctx, sx, sy + 16, 148 * pulse, '#ff7838', isNear ? 0.44 : 0.30, 'lighter');
      drawGlow(ctx, sx, sy + 6, 86 * pulse, '#ffd04d', 0.28, 'lighter');
    } else if (st.id === 'altar' && !isInactive) {
      drawGlow(ctx, sx, sy + 12, 124 * pulse, '#b84dff', isNear ? 0.40 : 0.26, 'lighter');
      // Swirling dark-magenta sigil ring on the floor
      ctx.save();
      ctx.translate(sx, sy + 28);
      ctx.scale(1, 0.34);
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = 'rgba(224, 59, 255, 0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = 'rgba(255, 43, 85, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      drawGlow(ctx, sx, sy + 6, (isInactive ? 52 : isNear ? 128 : 96) * pulse, isInactive ? '#444a66' : st.color, isInactive ? 0.10 : isNear ? 0.38 : 0.24, 'lighter');
    }

    // Subtle interactive selection halo on stone floor when standing near / hovering
    if (isNear && !isUsed) {
      ctx.strokeStyle = st.color;
      ctx.globalAlpha = 0.7 + Math.sin(time * 7) * 0.25;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(sx, sy + 28, 54, 18, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Draw pre-cached 120x120 HD-2D Sanctuary Prop Sprite
    if (isInactive) ctx.globalAlpha = 0.42;
    const sprite = getSanctuarySpriteHD(st.id);
    ctx.drawImage(sprite, sx - 60, sy - 70, 120, 120);
    ctx.globalAlpha = 1;

    // Live per-station subtle animations!
    if (st.id === 'merchant' && !sealed) {
      // Swinging warm lantern hanging from left eave
      const sway = Math.sin(time * 2.6) * 0.14;
      ctx.save();
      ctx.translate(sx - 40, sy - 28);
      ctx.rotate(sway);
      ctx.strokeStyle = '#382a24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 10); ctx.stroke();
      drawGlow(ctx, 0, 16, 30 * pulse, '#ffb84d', 0.46, 'lighter');
      ctx.fillStyle = '#ff6a33';
      ctx.beginPath(); ctx.ellipse(0, 16, 5.5, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath(); ctx.arc(0, 15, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Right-side balancing hanging charm lantern
      ctx.save();
      ctx.translate(sx + 40, sy - 28);
      ctx.rotate(-sway * 0.8);
      ctx.strokeStyle = '#382a24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 10); ctx.stroke();
      drawGlow(ctx, 0, 16, 30 * pulse, '#ffb84d', 0.46, 'lighter');
      ctx.fillStyle = '#ff6a33';
      ctx.beginPath(); ctx.ellipse(0, 16, 5.5, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath(); ctx.arc(0, 15, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (st.id === 'campfire') {
      if (!isInactive) {
        // Layered flickering golden-orange flames
        const fh1 = 30 + Math.sin(time * 13) * 6;
        const fh2 = 22 + Math.cos(time * 17) * 5;
        ctx.fillStyle = '#ff4f24';
        ctx.beginPath();
        ctx.moveTo(sx - 18, sy + 14);
        ctx.quadraticCurveTo(sx - 12, sy - fh1 * 0.7, sx - 2, sy - fh1 - 6);
        ctx.quadraticCurveTo(sx + 10, sy - fh1 * 0.65, sx + 18, sy + 14);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#ff9e3d';
        ctx.beginPath();
        ctx.moveTo(sx - 12, sy + 13);
        ctx.quadraticCurveTo(sx - 4, sy - fh2 * 0.85, sx + 2, sy - fh2 - 2);
        ctx.quadraticCurveTo(sx + 11, sy - fh2 * 0.7, sx + 12, sy + 13);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#fff2a8';
        ctx.beginPath();
        ctx.moveTo(sx - 6, sy + 12);
        ctx.quadraticCurveTo(sx, sy - fh2 * 0.58, sx + 6, sy + 12);
        ctx.closePath(); ctx.fill();

        // Rising pooled ember motes (zero per-frame allocations!)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let e = 0; e < CAMPFIRE_EMBERS.length; e++) {
          const em = CAMPFIRE_EMBERS[e];
          const life = (time * em.speed * 0.04 + em.seed) % 1;
          const ex = sx + Math.sin(life * 6.2 + em.seed) * em.drift;
          const ey = sy + 4 - life * 64;
          ctx.globalAlpha = (1 - life) * 0.85;
          ctx.fillStyle = em.color;
          ctx.beginPath(); ctx.arc(ex, ey, em.size * (1 - life * 0.45), 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } else {
        // Dimmed smoldering coals
        ctx.fillStyle = sealed ? '#3a222a' : '#7a2e1e';
        ctx.beginPath(); ctx.ellipse(sx, sy + 10, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (st.id === 'altar' && !isInactive) {
      // Bobbing jagged crimson-violet crystal shard hovering above pedestal prongs
      const bob = Math.sin(time * 4.2) * 5;
      const cy0 = sy - 46 + bob;
      drawGlow(ctx, sx, cy0, 38 * pulse, '#ff2b55', 0.55, 'lighter');
      ctx.fillStyle = '#0e0618';
      ctx.beginPath(); ctx.moveTo(sx, cy0 - 20); ctx.lineTo(sx + 13, cy0); ctx.lineTo(sx, cy0 + 20); ctx.lineTo(sx - 13, cy0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff2b55';
      ctx.beginPath(); ctx.moveTo(sx, cy0 - 16); ctx.lineTo(sx + 10, cy0); ctx.lineTo(sx, cy0 + 16); ctx.lineTo(sx - 10, cy0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e03bff';
      ctx.beginPath(); ctx.moveTo(sx, cy0 - 16); ctx.lineTo(sx + 10, cy0); ctx.lineTo(sx, cy0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd4ff';
      ctx.beginPath(); ctx.arc(sx - 2.2, cy0 - 4, 2.8, 0, Math.PI * 2); ctx.fill();
    }

    // Subtle crossed arcane seal lock overlay when sealed by choosing another station
    if (sealed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 86, 118, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - 28, sy - 22); ctx.lineTo(sx + 28, sy + 18);
      ctx.moveTo(sx + 28, sy - 22); ctx.lineTo(sx - 28, sy + 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(18, 12, 26, 0.92)';
      ctx.beginPath(); ctx.arc(sx, sy - 2, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 112, 150, 0.85)'; ctx.lineWidth = 2; ctx.stroke();
      // Tiny padlock keyhole glyph
      ctx.fillStyle = '#ff8a96';
      ctx.fillRect(sx - 4, sy - 3, 8, 6);
      ctx.strokeStyle = '#ff8a96'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(sx, sy - 4, 3, Math.PI, 0); ctx.stroke();
      ctx.restore();
    }

    // Floating crisp station nameplate & status pill
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(6, 8, 16, 0.92)';
    ctx.fillText(st.label, sx + 1, sy - 82);
    ctx.fillStyle = isInactive ? '#747c99' : st.color;
    ctx.fillText(st.label, sx, sy - 83);

    const subText = sealed
      ? 'SEALED — CHOICE MADE'
      : isUsed
        ? (st.id === 'campfire' ? 'CLAIMED' : 'OFFERING SEALED')
        : isNear
          ? '[E] / CLICK TO OPEN'
          : st.sub;
    ctx.font = `700 9.5px ${FONT_MONO}`;
    const pillW = Math.max(96, ctx.measureText(subText).width + 16);
    roundRectPath(ctx, sx - pillW / 2, sy - 73, pillW, 17, 8.5);
    ctx.fillStyle = sealed ? 'rgba(42, 16, 26, 0.90)' : isNear ? 'rgba(24, 28, 52, 0.94)' : 'rgba(9, 11, 22, 0.82)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = sealed ? 'rgba(255, 86, 118, 0.55)' : isNear ? '#ffffff' : 'rgba(201, 162, 75, 0.32)';
    ctx.stroke();
    ctx.fillStyle = sealed ? '#ff8a96' : isUsed ? '#78809c' : isNear ? '#ffffff' : '#c2cbff';
    ctx.fillText(subText, sx, sy - 64.5);
    ctx.restore();
  }

  // Floating feedback banner after purchase/offering
  if (sanctuary.feedbackTimer > 0 && sanctuary.feedbackMsg) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, sanctuary.feedbackTimer * 1.4);
    ctx.textAlign = 'center';
    ctx.font = `800 18px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(6, 8, 16, 0.92)';
    ctx.fillText(sanctuary.feedbackMsg, HD_WIDTH / 2 + 2, 116);
    ctx.fillStyle = sanctuary.feedbackColor;
    ctx.fillText(sanctuary.feedbackMsg, HD_WIDTH / 2, 114);
    ctx.restore();
  }
}

// =========================================================================
// RUN-ENDED-GRADE ORNATE EVENT MODALS
// =========================================================================
const MODAL_RECT = { x: 150, y: 74, w: 980, h: 556 };
const CLOSE_BTN = { x: MODAL_RECT.x + MODAL_RECT.w - 50, y: MODAL_RECT.y + 18, w: 32, h: 32 };

function getMerchantRects() {
  const x0 = MODAL_RECT.x + 34;
  const y0 = MODAL_RECT.y + 114;
  const itemRects = [0, 1, 2].map((i) => ({ x: x0 + i * 310, y: y0, w: 292, h: 214 }));
  const rerollBtn = { x: x0, y: y0 + 234, w: 448, h: 54 };
  const banBtn = { x: x0 + 464, y: y0 + 234, w: 448, h: 54 };
  const purgeBtns = ['core', 'ring', 'sparks'].map((slot, i) => ({
    slot,
    rect: { x: x0 + i * 310, y: y0 + 324, w: 292, h: 86 },
  }));
  return { itemRects, rerollBtn, banBtn, purgeBtns };
}

function getCampfireRects() {
  const x0 = MODAL_RECT.x + 36;
  const y0 = MODAL_RECT.y + 128;
  return [
    { option: 'rest', rect: { x: x0, y: y0, w: 290, h: 368 } },
    { option: 'echo', rect: { x: x0 + 309, y: y0, w: 290, h: 368 } },
    { option: 'temper', rect: { x: x0 + 618, y: y0, w: 290, h: 368 } },
  ];
}

function getAltarRects(eclipseUnlocked) {
  const x0 = MODAL_RECT.x + 38;
  const y0 = MODAL_RECT.y + 132;
  if (eclipseUnlocked) {
    return {
      blood: [
        { idx: 0, rect: { x: x0, y: y0, w: 288, h: 364 } },
        { idx: 1, rect: { x: x0 + 308, y: y0, w: 288, h: 364 } },
      ],
      eclipse: { x: x0 + 616, y: y0, w: 288, h: 364 },
    };
  }
  return {
    blood: [
      { idx: 0, rect: { x: x0 + 82, y: y0, w: 356, h: 364 } },
      { idx: 1, rect: { x: x0 + 466, y: y0, w: 356, h: 364 } },
    ],
    eclipse: null,
  };
}

export function handleSanctuaryModalClick(hx, hy, sanctuary, player, runState) {
  if (!sanctuary || !sanctuary.activeModal) return { handled: false };
  if (pointInRect(hx, hy, CLOSE_BTN) || !pointInRect(hx, hy, MODAL_RECT)) {
    sanctuary.activeModal = null;
    return { handled: true, closed: true };
  }

  if (sanctuary.activeModal === 'merchant') {
    const rects = getMerchantRects();
    for (let i = 0; i < rects.itemRects.length; i++) {
      if (pointInRect(hx, hy, rects.itemRects[i])) {
        buyMerchantItem(sanctuary, i, player, runState);
        return { handled: true };
      }
    }
    if (pointInRect(hx, hy, rects.rerollBtn)) {
      buyMerchantToken(sanctuary, 'reroll', player, runState);
      return { handled: true };
    }
    if (pointInRect(hx, hy, rects.banBtn)) {
      buyMerchantToken(sanctuary, 'ban', player, runState);
      return { handled: true };
    }
    for (const pb of rects.purgeBtns) {
      if (pointInRect(hx, hy, pb.rect)) {
        purgeSigilLayer(sanctuary, pb.slot, player, runState);
        return { handled: true };
      }
    }
  } else if (sanctuary.activeModal === 'campfire') {
    const rects = getCampfireRects();
    for (const r of rects) {
      if (pointInRect(hx, hy, r.rect)) {
        const res = chooseCampfireOption(sanctuary, r.option, player, runState);
        if (res.ok) sanctuary.activeModal = null;
        return { handled: true, closed: res.ok };
      }
    }
  } else if (sanctuary.activeModal === 'altar') {
    const rects = getAltarRects(sanctuary.altar.eclipseUnlocked);
    for (const b of rects.blood) {
      if (pointInRect(hx, hy, b.rect)) {
        const res = chooseAltarOption(sanctuary, 'blood', player, runState, b.idx);
        if (res.ok) sanctuary.activeModal = null;
        return { handled: true, closed: res.ok };
      }
    }
    if (rects.eclipse && pointInRect(hx, hy, rects.eclipse)) {
      const res = chooseAltarOption(sanctuary, 'eclipse', player, runState);
      if (res.ok) sanctuary.activeModal = null;
      return { handled: true, closed: res.ok };
    }
  }

  return { handled: true };
}

function drawOrnateModalFrame(ctx, mx, my, mw, mh, outerBorder, innerBorder, crestCol, starCol, time, variant = 'obsidian') {
  const cx = mx + mw / 2;
  drawGlow(ctx, cx, my + 48, 280, crestCol, 0.16 + Math.sin(time * 3) * 0.04, 'lighter');
  drawThemedPanel(ctx, mx, my, mw, mh, {
    variant,
    radius: 16,
    alpha: 0.97,
    borderColor: outerBorder,
    innerBorderColor: innerBorder,
    borderWidth: 2.5,
    innerInset: 7,
    filigreeSize: 18,
    filigreeInset: 5,
    shadow: true,
    crest: true,
    crestRadius: 20,
    crestColor: outerBorder,
    crestStarColor: starCol,
  });
}

export function drawSanctuaryModalHD(ctx, sanctuary, player, runState, mouseX, mouseY, time) {
  if (!sanctuary || !sanctuary.activeModal) return;
  const mx = MODAL_RECT.x;
  const my = MODAL_RECT.y;
  const mw = MODAL_RECT.w;
  const mh = MODAL_RECT.h;
  const mode = sanctuary.activeModal;

  ctx.save();
  // Rich dark dimmed overlay
  ctx.fillStyle = mode === 'altar' ? 'rgba(10, 4, 18, 0.84)' : 'rgba(5, 6, 14, 0.82)';
  ctx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  if (mode === 'merchant') {
    drawOrnateModalFrame(ctx, mx, my, mw, mh, 'rgba(224, 178, 72, 0.92)', 'rgba(255, 208, 77, 0.36)', '#ffd04d', '#ffd04d', time, 'obsidian');
  } else if (mode === 'campfire') {
    drawOrnateModalFrame(ctx, mx, my, mw, mh, 'rgba(224, 178, 72, 0.92)', 'rgba(255, 120, 56, 0.44)', '#ff7838', '#ff7838', time, 'obsidian');
  } else {
    drawOrnateModalFrame(ctx, mx, my, mw, mh, 'rgba(224, 59, 255, 0.88)', 'rgba(255, 43, 85, 0.52)', '#e03bff', '#ff2b55', time, 'crimson');
  }

  // Close button ([X] — closes without locking if nothing spent/claimed!)
  const closeHover = pointInRect(mouseX, mouseY, CLOSE_BTN);
  drawThemedButton(ctx, CLOSE_BTN.x, CLOSE_BTN.y, CLOSE_BTN.w, CLOSE_BTN.h, '✕', {
    variant: closeHover ? 'danger' : 'secondary',
    hovered: closeHover,
    font: `700 15px ${FONT_MONO}`,
    radius: 7,
  });

  if (mode === 'merchant') {
    const m = sanctuary.merchant;
    ctx.textAlign = 'center';
    ctx.font = `700 32px ${FONT_TITLE}`;
    ctx.fillStyle = '#ffe8a8';
    ctx.fillText('GUNPOWDER MERCHANT', mx + mw / 2, my + 44);
    ctx.font = `700 12px ${FONT_MONO}`;
    const lockNote = sanctuary.committedStationId === 'merchant'
      ? 'COMMITTED  ·  BUY AS MANY WARES AS YOU WISH'
      : 'BROWSING FREE  ·  FIRST PURCHASE SEALS CAMPFIRE & ALTAR';
    ctx.fillStyle = '#c8d2ff';
    ctx.fillText(lockNote, mx + mw / 2 - 80, my + 74);

    // Sparks balance pill
    const spX = mx + mw - 236;
    const spY = my + 60;
    roundRectPath(ctx, spX, spY, 174, 28, 14);
    ctx.fillStyle = 'rgba(42, 30, 14, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe066';
    ctx.fillText(`✦ ${player.sparks || 0} SPARKS`, spX + 87, spY + 14.5);

    // Engraved ornamental header divider
    drawThemedDivider(ctx, mx + 34, my + 96, mw - 68, { color: 'rgba(224, 178, 72, 0.72)' });

    const rects = getMerchantRects();
    for (let i = 0; i < m.items.length; i++) {
      const it = m.items[i];
      const r = rects.itemRects[i];
      const canBuy = !it.sold && (player.sparks || 0) >= it.cost;
      const hover = canBuy && pointInRect(mouseX, mouseY, r);
      const liftY = hover ? -5 : 0;
      const ry = r.y + liftY;
      const rar = RARITY_COLORS[it.rarity] || RARITY_COLORS.common;

      if (hover) drawGlow(ctx, r.x + r.w / 2, ry + r.h / 2, 145, rar.glow || rar.border, 0.22, 'lighter');
      drawThemedPanel(ctx, r.x, ry, r.w, r.h, {
        variant: 'card',
        radius: 12,
        alpha: it.sold ? 0.65 : 0.96,
        borderColor: it.sold ? '#3a4058' : rar.border,
        innerBorderColor: it.sold ? 'rgba(80,86,110,0.2)' : 'rgba(243, 207, 116, 0.24)',
        borderWidth: hover ? 2.5 : 1.7,
        topCrown: !it.sold,
        topCrownColor: rar.border,
        shadow: !it.sold,
        noRivets: it.sold,
      });

      // Glowing medallion framing getItemIconHD
      const medX = r.x + r.w / 2;
      const medY = ry + 48;
      if (!it.sold) drawGlow(ctx, medX, medY, 36, it.color, 0.26, 'lighter');
      ctx.fillStyle = 'rgba(10, 12, 24, 0.92)';
      ctx.beginPath(); ctx.arc(medX, medY, 28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = it.sold ? '#3a4058' : rar.border; ctx.lineWidth = 1.5; ctx.stroke();
      if (it.sold) ctx.globalAlpha = 0.4;
      ctx.drawImage(getItemIconHD(it.id, it.color), medX - 20, medY - 20, 40, 40);
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center';
      ctx.font = `800 16px ${FONT_UI}`;
      ctx.fillStyle = it.sold ? '#606880' : '#ffffff';
      ctx.fillText(it.name, medX, ry + 96);
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.fillStyle = it.sold ? '#50566b' : rar.text;
      ctx.fillText(`${it.category} · ${rar.label}`, medX, ry + 116);
      ctx.font = `500 12px ${FONT_UI}`;
      ctx.fillStyle = it.sold ? '#50566b' : '#c8d2ff';
      ctx.fillText(it.shortDesc, medX, ry + 142, r.w - 28);

      // Crisp rounded price pill
      const pillW = 136;
      const pillH = 28;
      roundRectPath(ctx, medX - pillW / 2, ry + 168, pillW, pillH, 14);
      ctx.fillStyle = it.sold ? 'rgba(24, 26, 38, 0.9)' : canBuy ? 'rgba(54, 38, 14, 0.95)' : 'rgba(56, 18, 28, 0.9)';
      ctx.fill();
      ctx.strokeStyle = it.sold ? '#3c425a' : canBuy ? '#ffd04d' : '#ff6b8a';
      ctx.lineWidth = 1.3; ctx.stroke();
      ctx.font = `800 12px ${FONT_MONO}`;
      ctx.fillStyle = it.sold ? '#606880' : canBuy ? '#ffe066' : '#ff8a96';
      ctx.fillText(it.sold ? 'SOLD' : `${it.cost} SPARKS`, medX, ry + 182.5);
    }

    // Horizontal Token Row (+1 Reroll, +1 Ban)
    for (const [key, r, sold, title] of [
      ['reroll', rects.rerollBtn, m.rerollSold, `+1 REROLL TOKEN  (Owned: ${runState.rerolls || 0})`],
      ['ban', rects.banBtn, m.banSold, `+1 BAN TOKEN  (Owned: ${runState.bans || 0})`],
    ]) {
      const canBuy = !sold && (player.sparks || 0) >= m.tokenCost;
      const hover = canBuy && pointInRect(mouseX, mouseY, r);
      drawThemedPanel(ctx, r.x, r.y, r.w, r.h, {
        variant: 'card',
        radius: 10,
        alpha: sold ? 0.62 : 0.95,
        borderColor: sold ? '#3a4058' : hover ? '#fff1b8' : key === 'reroll' ? '#ffd04d' : '#ff7096',
        borderWidth: hover ? 2.2 : 1.5,
        noRivets: sold,
      });
      ctx.textAlign = 'left';
      ctx.font = `800 12.5px ${FONT_MONO}`;
      ctx.fillStyle = sold ? '#606880' : '#ffffff';
      ctx.fillText(sold ? 'SOLD OUT' : title, r.x + 20, r.y + r.h / 2 + 0.5);
      // Right price pill inside token button
      if (!sold) {
        roundRectPath(ctx, r.x + r.w - 116, r.y + 13, 100, 28, 14);
        ctx.fillStyle = canBuy ? 'rgba(54, 38, 14, 0.95)' : 'rgba(56, 18, 28, 0.9)';
        ctx.fill();
        ctx.strokeStyle = canBuy ? '#ffd04d' : '#ff6b8a'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = `800 11px ${FONT_MONO}`;
        ctx.fillStyle = canBuy ? '#ffe066' : '#ff8a96';
        ctx.fillText(`${m.tokenCost} SPARKS`, r.x + r.w - 66, r.y + 27.5);
      }
    }

    // 3-Slot Layer Purge Tray with Live CORE / RING / SPARKS Symbols
    ctx.textAlign = 'left';
    ctx.font = `800 11px ${FONT_MONO}`;
    ctx.fillStyle = '#5ce1ff';
    ctx.fillText(`LAYER PURGE TRAY  ·  ${m.purgeCost} SPARKS EACH  (RETURNS PIGMENTS TO REWARD POOL)`, mx + 34, my + 422);
    for (const pb of rects.purgeBtns) {
      const res = resolveLayerColor(pb.slot, player.sigil[pb.slot], time);
      const canPurge = !res.empty && (player.sparks || 0) >= m.purgeCost;
      const hover = canPurge && pointInRect(mouseX, mouseY, pb.rect);
      const r = pb.rect;
      drawThemedPanel(ctx, r.x, r.y, r.w, r.h, {
        variant: 'card',
        radius: 10,
        alpha: res.empty ? 0.72 : 0.95,
        borderColor: res.empty ? '#3a4058' : hover ? '#a8f0ff' : '#5ce1ff',
        borderWidth: hover ? 2.2 : 1.4,
        noRivets: res.empty,
      });

      // Live Layer Symbol on the left
      const symX = r.x + 42;
      const symY = r.y + r.h / 2;
      if (!res.empty) drawGlow(ctx, symX, symY, 24, res.hex, 0.34, 'lighter');
      if (pb.slot === 'core') {
        ctx.fillStyle = res.empty ? '#161a2e' : res.darkHex;
        ctx.beginPath(); ctx.arc(symX, symY, 15, 0, Math.PI * 2); ctx.fill();
        if (!res.empty) {
          ctx.fillStyle = res.hex;
          ctx.beginPath(); ctx.arc(symX, symY, 11.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(symX - 3, symY - 3, 2.5, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.strokeStyle = '#4c5472'; ctx.lineWidth = 1.6; ctx.stroke();
        }
      } else if (pb.slot === 'ring') {
        ctx.strokeStyle = res.empty ? '#4c5472' : res.hex;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(symX, symY, 13, 0, Math.PI * 2); ctx.stroke();
      } else {
        drawFourPointStar(ctx, symX, symY, 13.5, 4.8, res.empty ? '#4c5472' : res.hex);
        if (!res.empty) drawFourPointStar(ctx, symX, symY, 5.5, 2.0, '#ffffff');
      }

      ctx.textAlign = 'left';
      ctx.font = `800 13px ${FONT_MONO}`;
      ctx.fillStyle = res.empty ? '#606880' : '#ffffff';
      ctx.fillText(`PURGE ${pb.slot.toUpperCase()}`, r.x + 74, r.y + 26);
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.fillStyle = res.empty ? '#4f5870' : res.hex;
      ctx.fillText(res.empty ? 'EMPTY LAYER' : res.name.toUpperCase(), r.x + 74, r.y + 47);
      // Tiny charge pips showing what charges are inside
      for (let p = 0; p < res.charges.length; p++) {
        const ch = res.charges[p];
        ctx.beginPath();
        ctx.arc(r.x + 80 + p * 12, r.y + 66, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = PRIMARY_DEFS[ch] ? PRIMARY_DEFS[ch].hex : '#ffffff';
        ctx.fill();
      }
      if (!res.empty) {
        ctx.textAlign = 'right';
        ctx.font = `800 10.5px ${FONT_MONO}`;
        ctx.fillStyle = canPurge ? '#ffe066' : '#ff8a96';
        ctx.fillText(`${m.purgeCost} SPK`, r.x + r.w - 14, r.y + 66);
      }
    }
  } else if (mode === 'campfire') {
    const cf = sanctuary.campfire;
    ctx.textAlign = 'center';
    ctx.font = `700 32px ${FONT_TITLE}`;
    ctx.fillStyle = '#ffd2a6';
    ctx.fillText('EMBER CLEARING', mx + mw / 2, my + 44);
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = cf.used ? '#8c94b0' : '#c8d2ff';
    ctx.fillText(
      cf.used
        ? 'BLESSING CLAIMED  ·  HEARTH COALS RESTING'
        : 'CHOOSE 1 FREE BLESSING  ·  SEALS MERCHANT & ALTAR',
      mx + mw / 2,
      my + 74
    );
    drawThemedDivider(ctx, mx + 36, my + 98, mw - 72, { color: 'rgba(224, 178, 72, 0.72)', starColor: '#ff9e3d' });

    const rects = getCampfireRects();
    const cards = [
      {
        title: 'REST BY THE EMBERS',
        col: '#4dff9b',
        iconId: 'rest_chalice',
        sub: `HEAL +${Math.round(player.maxHp * 0.5)} HP  (50% MAX)`,
        desc: 'Restore your vitality beside the',
        desc2: 'warm stone hearth and lanterns.',
      },
      {
        title: 'FORGE ECHO',
        col: '#ffe066',
        iconId: 'forge_echo',
        sub: cf.echoItem ? `DUPLICATE: ${cf.echoItem.name.toUpperCase()}` : 'RANDOM UNCOMMON PASSIVE',
        desc: cf.echoIsFallback ? 'No passives owned yet — grants' : 'Forges an exact duplicate copy',
        desc2: cf.echoIsFallback ? 'a bonus Uncommon Passive!' : 'of this owned Passive item!',
        previewItem: cf.echoItem,
      },
      {
        title: 'TEMPER VITALITY',
        col: '#5ce1ff',
        iconId: 'temper_shield',
        sub: '+25 MAX HP & HEAL +25',
        desc: 'Permanently fortifies your wizard',
        desc2: 'against future biome bosses.',
      },
    ];

    for (let i = 0; i < rects.length; i++) {
      const r = rects[i].rect;
      const c = cards[i];
      const hover = !cf.used && pointInRect(mouseX, mouseY, r);
      const liftY = hover ? -6 : 0;
      const ry = r.y + liftY;

      if (hover) drawGlow(ctx, r.x + r.w / 2, ry + r.h / 2, 180, c.col, 0.24, 'lighter');
      drawThemedPanel(ctx, r.x, ry, r.w, r.h, {
        variant: 'card',
        radius: 14,
        alpha: cf.used ? 0.65 : 0.96,
        borderColor: cf.used ? '#40465e' : hover ? '#fff1b8' : c.col,
        borderWidth: hover ? 2.5 : 1.8,
        topCrown: !cf.used,
        topCrownColor: c.col,
        shadow: !cf.used,
        noRivets: cf.used,
      });

      // Glowing Circular Medallion with custom HD-2D blessing illustration!
      const medX = r.x + r.w / 2;
      const medY = ry + 78;
      if (!cf.used) drawGlow(ctx, medX, medY, 54, c.col, 0.32, 'lighter');
      ctx.fillStyle = 'rgba(10, 12, 26, 0.94)';
      ctx.beginPath(); ctx.arc(medX, medY, 44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = cf.used ? '#40465e' : c.col; ctx.lineWidth = 2.0; ctx.stroke();
      ctx.drawImage(getSanctuaryIconHD(c.iconId), medX - 28, medY - 28, 56, 56);

      ctx.textAlign = 'center';
      ctx.font = `800 18px ${FONT_UI}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(c.title, medX, ry + 152, r.w - 26);

      ctx.font = `700 11.5px ${FONT_MONO}`;
      ctx.fillStyle = c.col;
      ctx.fillText(c.sub, medX, ry + 184, r.w - 24);

      // For Forge Echo: show exact preview pill with item icon!
      if (c.previewItem) {
        roundRectPath(ctx, r.x + 26, ry + 204, r.w - 52, 42, 8);
        ctx.fillStyle = 'rgba(42, 34, 18, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#ffd04d'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.drawImage(getItemIconHD(c.previewItem.id, c.previewItem.color), r.x + 36, ry + 209, 32, 32);
        ctx.textAlign = 'left';
        ctx.font = `700 12px ${FONT_UI}`;
        ctx.fillStyle = '#ffe8a8';
        ctx.fillText(c.previewItem.name, r.x + 76, ry + 220, r.w - 114);
        ctx.font = `600 9.5px ${FONT_MONO}`;
        ctx.fillStyle = '#c8d2ff';
        ctx.fillText(c.previewItem.shortDesc || '', r.x + 76, ry + 236, r.w - 114);
        ctx.textAlign = 'center';
      } else {
        ctx.font = `500 12.5px ${FONT_UI}`;
        ctx.fillStyle = '#c8d2ff';
        ctx.fillText(c.desc, medX, ry + 224);
        ctx.fillText(c.desc2, medX, ry + 244);
      }

      // Free claim button strip
      drawThemedButton(ctx, r.x + 34, ry + 298, r.w - 68, 38, cf.used ? 'CLAIMED' : 'CLAIM BLESSING (FREE)', {
        variant: cf.used ? 'disabled' : 'primary',
        hovered: hover,
        disabled: cf.used,
        borderColor: c.col,
        font: `800 12px ${FONT_MONO}`,
        radius: 10,
      });
    }
  } else if (mode === 'altar') {
    const al = sanctuary.altar;
    ctx.textAlign = 'center';
    ctx.font = `700 32px ${FONT_TITLE}`;
    ctx.fillStyle = '#f5b8ff';
    ctx.fillText('ALTAR OF INSTABILITY', mx + mw / 2, my + 44);
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillStyle = '#ff8a96';
    ctx.fillText(
      al.used
        ? 'OFFERING SEALED  ·  ALTAR SATISFIED'
        : `CURRENT HP: ${Math.ceil(player.hp)} / ${player.maxHp}  ·  ALL BLOOD COSTS ARE NON-LETHAL  ·  SEALS MERCHANT & CAMPFIRE`,
      mx + mw / 2,
      my + 74
    );
    drawThemedDivider(ctx, mx + 38, my + 98, mw - 76, { color: 'rgba(224, 59, 255, 0.72)', starColor: '#ff4d6d' });

    const rects = getAltarRects(al.eclipseUnlocked);
    for (const b of rects.blood) {
      const offer = al.cursedOffers[b.idx];
      const r = b.rect;
      const hover = !al.used && pointInRect(mouseX, mouseY, r);
      const liftY = hover ? -6 : 0;
      const ry = r.y + liftY;
      const hpCost = Math.floor(player.hp * 0.30);
      const hpAfter = Math.max(1, Math.ceil(player.hp) - hpCost);

      if (hover) drawGlow(ctx, r.x + r.w / 2, ry + r.h / 2, 180, '#ff2b55', 0.28, 'lighter');
      drawThemedPanel(ctx, r.x, ry, r.w, r.h, {
        variant: 'crimson',
        radius: 14,
        alpha: al.used ? 0.65 : 0.97,
        borderColor: hover ? '#ff9db2' : '#ff2b55',
        borderWidth: hover ? 2.6 : 1.9,
        topCrown: !al.used,
        topCrownColor: '#e03bff',
        shadow: !al.used,
      });

      const medX = r.x + r.w / 2;
      drawGlow(ctx, medX, ry + 62, 42, '#ff2b55', 0.34, 'lighter');
      ctx.fillStyle = 'rgba(18, 6, 18, 0.94)';
      ctx.beginPath(); ctx.arc(medX, ry + 62, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e03bff'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.drawImage(getItemIconHD(offer.id, offer.color), medX - 24, ry + 38, 48, 48);

      ctx.textAlign = 'center';
      ctx.font = `800 10px ${FONT_MONO}`;
      ctx.fillStyle = '#ff7096';
      ctx.fillText('BLOOD VOLATILITY  ·  CURSED', medX, ry + 114);
      ctx.font = `800 19px ${FONT_UI}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(offer.name, medX, ry + 140);

      // Clear REWARD panel
      roundRectPath(ctx, r.x + 20, ry + 162, r.w - 40, 74, 8);
      ctx.fillStyle = 'rgba(12, 10, 22, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 43, 85, 0.4)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.font = `700 11px ${FONT_UI}`;
      ctx.fillStyle = '#8cffbd';
      ctx.fillText(`+ ${offer.powerText}`, medX, ry + 188, r.w - 56);
      ctx.fillStyle = '#ff7096';
      ctx.fillText(`! ${offer.curseText}`, medX, ry + 214, r.w - 56);

      // Clear COST preview panel
      roundRectPath(ctx, r.x + 20, ry + 250, r.w - 40, 44, 8);
      ctx.fillStyle = 'rgba(64, 14, 28, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#ff5c72'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.font = `800 10.5px ${FONT_MONO}`;
      ctx.fillStyle = '#ffe085';
      ctx.fillText(`COST: -${hpCost} HP (30% · NON-LETHAL)`, medX, ry + 266);
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.fillStyle = '#ffb3c0';
      ctx.fillText(`HP REMAINING: ${hpAfter} / ${player.maxHp}`, medX, ry + 283);

      drawThemedButton(ctx, r.x + 30, ry + 308, r.w - 60, 36, al.used ? 'SEALED' : 'ACCEPT OFFERING', {
        variant: al.used ? 'disabled' : 'danger',
        hovered: hover,
        disabled: al.used,
        font: `800 11.5px ${FONT_MONO}`,
        radius: 10,
      });
    }

    if (rects.eclipse && al.eclipseLegendary) {
      const leg = al.eclipseLegendary;
      const r = rects.eclipse;
      const hover = !al.used && pointInRect(mouseX, mouseY, r);
      const liftY = hover ? -6 : 0;
      const ry = r.y + liftY;
      const hpCost = Math.floor(player.hp * 0.40);
      const hpAfter = Math.max(1, Math.ceil(player.hp) - hpCost);
      const pulseCol = Math.sin(time * 6) > 0 ? '#45f5ff' : '#ff66e5';

      if (hover) drawGlow(ctx, r.x + r.w / 2, ry + r.h / 2, 185, pulseCol, 0.28, 'lighter');
      drawThemedPanel(ctx, r.x, ry, r.w, r.h, {
        variant: 'card',
        radius: 14,
        alpha: al.used ? 0.65 : 0.97,
        borderColor: pulseCol,
        innerBorderColor: 'rgba(69, 245, 255, 0.34)',
        borderWidth: hover ? 2.8 : 2.1,
        topCrown: !al.used,
        topCrownColor: pulseCol,
        shadow: !al.used,
      });

      const medX = r.x + r.w / 2;
      drawGlow(ctx, medX, ry + 62, 44, '#45f5ff', 0.36, 'lighter');
      ctx.fillStyle = 'rgba(10, 16, 32, 0.94)';
      ctx.beginPath(); ctx.arc(medX, ry + 62, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pulseCol; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.drawImage(getItemIconHD(leg.id, leg.color), medX - 24, ry + 38, 48, 48);

      ctx.textAlign = 'center';
      ctx.font = `800 10px ${FONT_MONO}`;
      ctx.fillStyle = '#9effff';
      ctx.fillText('ECLIPSE OFFERING  ·  LEGENDARY', medX, ry + 114);
      ctx.font = `800 19px ${FONT_UI}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(leg.name, medX, ry + 140);

      roundRectPath(ctx, r.x + 20, ry + 162, r.w - 40, 74, 8);
      ctx.fillStyle = 'rgba(10, 14, 28, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(69, 245, 255, 0.4)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.font = `600 11.5px ${FONT_UI}`;
      ctx.fillStyle = '#e0f8ff';
      ctx.fillText(leg.shortDesc, medX, ry + 200, r.w - 56);

      roundRectPath(ctx, r.x + 20, ry + 250, r.w - 40, 44, 8);
      ctx.fillStyle = 'rgba(20, 42, 64, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#45f5ff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.font = `800 10.5px ${FONT_MONO}`;
      ctx.fillStyle = '#9effff';
      ctx.fillText(`COST: -${hpCost} HP (40% · NON-LETHAL)`, medX, ry + 266);
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.fillStyle = '#cbeeff';
      ctx.fillText(`HP REMAINING: ${hpAfter} / ${player.maxHp}`, medX, ry + 283);

      drawThemedButton(ctx, r.x + 30, ry + 308, r.w - 60, 36, al.used ? 'SEALED' : 'CLAIM LEGENDARY', {
        variant: al.used ? 'disabled' : 'primary',
        hovered: hover,
        disabled: al.used,
        borderColor: '#45f5ff',
        font: `800 11.5px ${FONT_MONO}`,
        radius: 10,
      });
    }
  }

  ctx.restore();
}
