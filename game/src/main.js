import {
  VIEWPORT_W,
  VIEWPORT_H,
  GAME_WIDTH,
  GAME_HEIGHT,
  WORLD_W,
  WORLD_H,
  WORLD_HD_W,
  WORLD_HD_H,
  HD_WIDTH,
  HD_HEIGHT,
  RENDER_SCALE,
  FIXED_DT,
  MAX_FRAME_DELTA,
  BASE_MAGICS,
  PRIMARY_COLORS,
  PORTAL_X,
  PORTAL_Y,
  COLORS,
} from './constants.js';
import { createRNG, randomSeedString, sanitizeSeed } from './rng.js';
import {
  generateArena,
  createAmbientMotes,
  setAmbientMotePalette,
  updateAmbientMotes,
  drawAmbientMotesHD,
} from './arena.js';
import { resolveLayerColor } from './colors.js';
import { bakeRoomCanvas, drawExitPortal, drawGlow } from './art.js';
import {
  drawPillar,
  drawBiomeHazardsGroundHD,
  drawLanternStandProp,
  drawPowderBarrelProp,
  drawLanterns,
  drawLanternGlowsHD,
  drawWizard,
  drawSlime,
  drawCrosshairHD,
} from './sprites.js';
import {
  createPlayer,
  resetPlayerForRoom,
  updatePlayer,
  triggerActiveFirework,
  tickCombatDpsTimer,
  drawPlayerAfterimages,
} from './player.js';
import {
  createRunProgression,
  syncRunProgressionFromPlayer,
  generateRewardChoices,
  generateMiniBossRewardChoices,
  banCard,
  rerollAll,
  applyRewardCard,
} from './items.js';
import { createCombatSystem } from './combat.js';
import { createEnemyManager } from './enemies.js';
import { getBossDefForBiome } from './bosses.js';
import {
  isEventSanctuaryRoom,
  createSanctuaryState,
  clearHazardsUnderSanctuary,
  getNearestStation,
  getStationAtWorldPoint,
  drawSanctuaryBannerHD,
  drawSanctuaryStationsHD,
  drawSanctuaryModalHD,
  handleSanctuaryModalClick,
} from './events.js';
import {
  TITLE_LAYOUT,
  GAMEOVER_LAYOUT,
  HUD_AUDIO_BTN,
  HUD_BUILD_BTN,
  MUSIC_STYLE_OPTIONS,
  pointInRect,
  readBestRoom,
  saveBestRoom,
  buildRunSummary,
  getInventoryStripRect,
  hasSeenTutorial,
  markTutorialSeen,
  drawTitleScreenHD,
  drawHUDHD,
  drawMiniRadarHD,
  drawOffScreenIndicatorsHD,
  drawMiniBossHPBarHD,
  drawBossHPBarHD,
  drawRewardScreenHD,
  handleRewardClick,
  drawGameOverHD,
  drawVignetteHD,
  drawHurtVignetteHD,
  handleSandboxClick,
  drawSandboxPanelHD,
  drawPauseModalHD,
  handlePausePointerDown,
  handlePausePointerMove,
  handlePausePointerUp,
  drawMuteToastHD,
  BOOTSPLASH_DURATION,
  BOOTSPLASH_SKIP_LOCK,
  drawBootsplashHD,
  CREDITS_MAX_SCROLL,
  handleCreditsPointerDown,
  drawCreditsModalHD,
  handleHowToPlayClick,
  drawHowToPlayModalHD,
  handleBuildInspectPointerDown,
  drawBuildInspectorModalHD,
} from './ui.js';
import { AudioEngine } from './audio.js';
import { MusicConductor } from './music.js';
import { FireworkSynth } from './sfx.js';
import { GamepadInput } from './gamepad.js';

// Production-Safe Debug Gate (default false; auto-enabled via ?debug=1 or Ctrl+Shift+D)
function detectInitialDebugMode() {
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      return /[?&]debug=1\b/.test(window.location.search);
    }
  } catch { /* ignore */ }
  return false;
}

// Primary Native 1280x720 HD-2D Display Canvas (direct rendering — zero upscaled intermediate buffer!)
const hdCanvas = document.getElementById('game');
const hdCtx = hdCanvas.getContext('2d', { alpha: false });
hdCtx.imageSmoothingEnabled = true;

const seedInput = document.getElementById('seed-input');

const combat = createCombatSystem();
const enemies = createEnemyManager();

const input = {
  keys: new Set(),
  mouseWorldX: GAME_WIDTH / 2,
  mouseWorldY: GAME_HEIGHT / 2,
  mouseHdX: HD_WIDTH / 2,
  mouseHdY: HD_HEIGHT / 2,
  mouseDown: false,
  dashPressed: false,
};

const state = {
  mode: 'bootsplash', // 'bootsplash' | 'title' | 'playing' | 'reward' | 'transition' | 'gameover'
  bootsplashTimer: 0,
  selectedMagicIndex: 0,
  seed: sanitizeSeed(seedInput.value || 'SIGIL-4821'),
  seedFocused: false,
  runRng: null,
  rewardRng: null,
  runState: null,
  rewardChoices: [],
  rewardContext: 'portal', // 'portal' | 'miniboss'
  forceEclipse: undefined,
  roomIndex: 1,
  arena: null,
  bakedRoomCanvas: null,
  ambientMotes: createAmbientMotes(),
  camera: { x: 0, y: 0 },
  player: null,
  portalOpen: false,
  portalCelebrateFired: false,
  sanctuary: null,
  transitionTimer: 0,
  bannerTimer: 0,
  ambientTimer: 0.25,
  sandboxOpen: false,
  time: 0,
  // Patch 4A.5 telemetry & Game Over state
  runTimeSeconds: 0,
  gameoverTime: 0,
  copyFlashTimer: 0,
  bestRoom: readBestRoom(),
  isNewBest: false,
  gameoverSummary: null,
  // Milestone 5A Pause / Audio Mixer state
  paused: false,
  draggingSlider: null,
  muteToastText: '',
  muteToastTimer: 0,
  // Milestone 5B Release Polish state
  creditsOpen: false,
  creditsScrollY: 0,
  // Patch v1.0.1 How-To-Play & Build Inspector state
  howToPlayOpen: false,
  howToPlayStartAfter: false,
  buildInspectOpen: false,
  buildViewMode: 'arsenal',
  buildScrollY: 0,
  buildSelectedItem: null,
  debugMode: detectInitialDebugMode(),
  inputMode: 'kbm',
  gpRewardIdx: 0,
  gpPauseIdx: 5,
  gpGameOverIdx: 1,
  gpSliderRepeat: 0,
  gpSanctuaryIdx: 0,
};

function syncZoneMode() {
  // Calm 850 Hz low-pass Zone Mode ONLY for Reward Screen, Event Sanctuary Modals, Credits, Build Inspector, How-To-Play, and Game Over!
  // Title Screen plays brightly and energetically; Pause/Audio Mixer opens filter to 9500 Hz live preview!
  const previewOpen = Boolean(state.paused && !state.creditsOpen && !state.howToPlayOpen && !state.buildInspectOpen);
  const inZone = !previewOpen && (
    state.mode === 'bootsplash' ||
    state.mode === 'reward' ||
    state.mode === 'gameover' ||
    state.creditsOpen ||
    state.howToPlayOpen ||
    state.buildInspectOpen ||
    Boolean(state.sanctuary && state.sanctuary.activeModal)
  );
  MusicConductor.setZoneMode(inZone, previewOpen);
}

function openHowToPlay(startAfter = false) {
  state.howToPlayOpen = true;
  state.howToPlayStartAfter = Boolean(startAfter);
  input.mouseDown = false;
  input.keys.clear();
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function closeHowToPlay() {
  const shouldStart = state.howToPlayStartAfter;
  state.howToPlayOpen = false;
  state.howToPlayStartAfter = false;
  if (shouldStart) {
    markTutorialSeen();
    startRun(null, { bypassTutorial: true });
    return;
  }
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function openBuildInspector() {
  if (!state.player) return;
  state.buildInspectOpen = true;
  state.buildScrollY = 0;
  state.buildSelectedItem = null;
  state.paused = false;
  state.sandboxOpen = false;
  input.mouseDown = false;
  input.keys.clear();
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function closeBuildInspector() {
  state.buildInspectOpen = false;
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function finishBootsplash() {
  if (state.mode !== 'bootsplash') return;
  state.mode = 'title';
  state.ambientTimer = 0.2;
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function openCreditsModal() {
  state.creditsOpen = true;
  state.creditsScrollY = 0;
  input.mouseDown = false;
  input.keys.clear();
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function closeCreditsModal() {
  state.creditsOpen = false;
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function showToast(text, duration = 1.8) {
  state.muteToastText = text;
  state.muteToastTimer = duration;
}

function setPaused(nextPaused) {
  state.paused = Boolean(nextPaused);
  if (!state.paused) state.draggingSlider = null;
  state.gpPauseIdx = 5; // Default focus on Resume
  FireworkSynth.setPaused(state.paused);
  input.mouseDown = false;
  input.keys.clear();
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function toggleMuteWithToast() {
  AudioEngine.unlock();
  const muted = AudioEngine.toggleMute();
  showToast(muted ? 'AUDIO MUTED' : 'AUDIO UNMUTED', 1.6);
  if (!muted) FireworkSynth.playUiClick();
}

function isAnyModalOpen() {
  if (state.mode !== 'playing' && state.mode !== 'transition') return true;
  if (state.sandboxOpen) return true;
  if (state.sanctuary && state.sanctuary.activeModal) return true;
  if (state.paused) return true;
  if (state.creditsOpen) return true;
  if (state.howToPlayOpen) return true;
  if (state.buildInspectOpen) return true;
  return false;
}

function syncCanvasCursorAndSeedUI() {
  const onTitle = state.mode === 'title' && !state.paused && !state.creditsOpen && !state.howToPlayOpen;
  seedInput.classList.toggle('visible', onTitle);
  const inActiveCombat = !isAnyModalOpen();
  hdCanvas.classList.toggle('in-game', inActiveCombat);
  hdCanvas.style.cursor = inActiveCombat ? 'none' : 'default';
}

function clampCamera(cx, cy) {
  const maxX = Math.max(0, WORLD_W - VIEWPORT_W);
  const maxY = Math.max(0, WORLD_H - VIEWPORT_H);
  return {
    x: Math.max(0, Math.min(maxX, cx)),
    y: Math.max(0, Math.min(maxY, cy)),
  };
}

function snapCameraToPlayer() {
  if (!state.player) {
    state.camera = clampCamera((WORLD_W - VIEWPORT_W) / 2, (WORLD_H - VIEWPORT_H) / 2);
    return;
  }
  state.camera = clampCamera(state.player.x - VIEWPORT_W / 2, state.player.y - VIEWPORT_H / 2);
}

function toCoords(clientX, clientY) {
  const rect = hdCanvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return {
      wx: state.camera.x + VIEWPORT_W / 2,
      wy: state.camera.y + VIEWPORT_H / 2,
      hx: HD_WIDTH / 2,
      hy: HD_HEIGHT / 2,
    };
  }
  const hx = Math.max(0, Math.min(HD_WIDTH, ((clientX - rect.left) / rect.width) * HD_WIDTH));
  const hy = Math.max(0, Math.min(HD_HEIGHT, ((clientY - rect.top) / rect.height) * HD_HEIGHT));
  const vpX = hx / RENDER_SCALE;
  const vpY = hy / RENDER_SCALE;
  return {
    hx,
    hy,
    wx: vpX + state.camera.x,
    wy: vpY + state.camera.y,
  };
}

function loadRoom(roomIndex, resetHp = false, opts = {}) {
  state.roomIndex = roomIndex;
  const arenaOpts = {};
  if (opts.forceBiomeId) arenaOpts.forceBiomeId = opts.forceBiomeId;
  if (opts.forceEclipse !== undefined) arenaOpts.forceEclipse = opts.forceEclipse;
  else if (state.forceEclipse !== undefined) arenaOpts.forceEclipse = state.forceEclipse;

  const isEvent = Boolean(opts.forceEvent || isEventSanctuaryRoom(roomIndex));
  state.arena = generateArena(state.runRng, roomIndex, arenaOpts);
  if (isEvent) {
    clearHazardsUnderSanctuary(state.arena);
  }
  setAmbientMotePalette(state.ambientMotes, state.arena.motePalette);
  // Pre-bake static native 1280x720 room canvas ONCE on entry!
  state.bakedRoomCanvas = bakeRoomCanvas(state.arena);
  state.portalOpen = false;
  state.portalCelebrateFired = false;
  state.sanctuary = null;
  state.bannerTimer = 1.65;
  combat.clearProjectiles();
  combat.clearRoomEffects();

  if (resetHp || !state.player) {
    state.player = createPlayer(BASE_MAGICS[state.selectedMagicIndex]);
    state.runState = createRunProgression();
    state.player.itemHistory = state.runState.itemHistory;
    syncRunProgressionFromPlayer(state.runState, state.player);
  }
  if (state.runState) state.runState.currentRoom = roomIndex;
  resetPlayerForRoom(state.player, state.arena.spawnX, state.arena.spawnY);
  snapCameraToPlayer();
  if (state.runState) syncRunProgressionFromPlayer(state.runState, state.player);

  if (isEvent) {
    state.portalOpen = true;
    state.portalCelebrateFired = true;
    enemies.spawnRoomEnemies(state.runRng, roomIndex, state.arena, state.player.x, state.player.y, state.player, {
      skipSpawn: true,
      runState: state.runState,
    });
    state.sanctuary = createSanctuaryState(state.runRng, roomIndex, state.player);
  } else {
    enemies.spawnRoomEnemies(state.runRng, roomIndex, state.arena, state.player.x, state.player.y, state.player, {
      forceBoss: Boolean(opts.forceBoss),
      runState: state.runState,
    });
  }

  combat.spawnRing(state.player.x, state.player.y, 28, state.player.magicDef.color, 0.3);
  combat.spawnFloorFlash(state.player.x, state.player.y, 44, state.player.magicDef.color, 0.36);
  MusicConductor.setSeed(state.seed);
  MusicConductor.setBiome(state.arena.biomeId, state.arena.isEclipse);
  MusicConductor.setIntensity(isEvent ? 0 : 1);
  syncZoneMode();
}

function openRewardScreen(context = 'portal') {
  if (!state.runState) state.runState = createRunProgression();
  syncRunProgressionFromPlayer(state.runState, state.player);
  state.rewardContext = context;
  // Master Pyrotech's Kit recovers +1 free Reroll after every Boss room (5, 10, 15...)
  if (context === 'portal' && state.roomIndex % 5 === 0 && state.runState.masterPyrotechCount > 0) {
    state.runState.rerolls += state.runState.masterPyrotechCount;
  }
  state.rewardRng = state.runRng.deriveSeed(state.roomIndex, context === 'miniboss' ? 'MINIBOSS_REWARD' : 'REWARD');
  state.rewardChoices = context === 'miniboss'
    ? generateMiniBossRewardChoices(state.runState, state.roomIndex, state.rewardRng)
    : generateRewardChoices(state.runState, state.roomIndex, state.rewardRng);
  input.mouseDown = false;
  input.keys.clear();
  state.mode = 'reward';
  FireworkSynth.playRewardOpen();
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function pickRewardChoice(index) {
  const card = state.rewardChoices[index];
  if (!card) return;
  applyRewardCard(state.runState, state.player, card, state.roomIndex);
  FireworkSynth.playRewardPick(card.rarity || (card.category === 'CURSED' ? 'cursed' : 'common'));
  state.rewardChoices = [];
  if (state.rewardContext === 'miniboss') {
    combat.spawnBurst(state.player.x, state.player.y, card.colorHex || '#45f5ff', '#ffffff', 24, 155, 0.42, 36);
    state.rewardContext = 'portal';
    state.mode = 'playing';
  } else {
    combat.spawnBurst(PORTAL_X, PORTAL_Y, card.colorHex || '#ffe042', '#ffffff', 24, 155, 0.42, 36);
    state.mode = 'transition';
    state.transitionTimer = 0.28;
  }
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function startRun(customSeed = null, opts = {}) {
  const bypassTutorial = Boolean(opts && opts.bypassTutorial);
  const fromTitle = state.mode === 'title';
  if (fromTitle && !bypassTutorial && !hasSeenTutorial()) {
    state.seed = sanitizeSeed(customSeed !== null ? customSeed : seedInput.value);
    seedInput.value = state.seed;
    seedInput.blur();
    state.seedFocused = false;
    AudioEngine.unlock();
    FireworkSynth.playUiClick();
    openHowToPlay(true);
    return;
  }
  const seedStr = sanitizeSeed(customSeed !== null ? customSeed : seedInput.value);
  state.seed = seedStr;
  seedInput.value = seedStr;
  seedInput.blur();
  state.seedFocused = false;
  state.runRng = createRNG(seedStr);
  state.forceEclipse = undefined;
  state.rewardContext = 'portal';
  state.runTimeSeconds = 0;
  state.gameoverTime = 0;
  state.copyFlashTimer = 0;
  state.isNewBest = false;
  state.gameoverSummary = null;
  state.bestRoom = readBestRoom();
  state.paused = false;
  state.buildInspectOpen = false;
  state.howToPlayOpen = false;
  state.howToPlayStartAfter = false;
  state.draggingSlider = null;
  FireworkSynth.setPaused(false);
  FireworkSynth.resetCombo();
  AudioEngine.unlock();
  FireworkSynth.playUiClick();
  MusicConductor.setSeed(seedStr);
  combat.clearAll();
  state.mode = 'playing';
  loadRoom(1, true);
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
  hdCanvas.focus();
}

function returnToTitle() {
  state.mode = 'title';
  state.paused = false;
  state.sandboxOpen = false;
  state.buildInspectOpen = false;
  state.sanctuary = null;
  state.rewardChoices = [];
  state.rewardContext = 'portal';
  state.forceEclipse = undefined;
  state.draggingSlider = null;
  FireworkSynth.setPaused(false);
  state.portalOpen = false;
  combat.clearAll();
  enemies.list.length = 0;
  enemies.clearPickups();
  state.ambientTimer = 0.2;
  MusicConductor.setBiome('palace_courtyard', false);
  MusicConductor.setIntensity(0);
  MusicConductor.setTimeSlowed(false);
  syncZoneMode();
  syncCanvasCursorAndSeedUI();
}

function handleCanvasClick(hx, hy) {
  if (state.mode === 'title') {
    if (pointInRect(hx, hy, TITLE_LAYOUT.howToBtn)) {
      AudioEngine.unlock();
      FireworkSynth.playUiClick();
      openHowToPlay(false);
      return;
    }
    if (pointInRect(hx, hy, TITLE_LAYOUT.creditsBtn)) {
      AudioEngine.unlock();
      FireworkSynth.playUiClick();
      openCreditsModal();
      return;
    }
    if (pointInRect(hx, hy, TITLE_LAYOUT.audioBtn)) {
      AudioEngine.unlock();
      FireworkSynth.playUiClick();
      setPaused(true);
      return;
    }
    if (pointInRect(hx, hy, TITLE_LAYOUT.randomBtn)) {
      AudioEngine.unlock();
      FireworkSynth.playUiClick();
      const nextSeed = randomSeedString();
      state.seed = nextSeed;
      seedInput.value = nextSeed;
      const col = PRIMARY_COLORS[Math.floor(Math.random() * PRIMARY_COLORS.length)];
      combat.spawnAmbientFirework(
        (TITLE_LAYOUT.randomBtn.x + TITLE_LAYOUT.randomBtn.w / 2) / RENDER_SCALE,
        (TITLE_LAYOUT.randomBtn.y + TITLE_LAYOUT.randomBtn.h / 2) / RENDER_SCALE,
        col.hex,
        col.coreHex
      );
      return;
    }

    for (let i = 0; i < TITLE_LAYOUT.cards.length; i++) {
      if (pointInRect(hx, hy, TITLE_LAYOUT.cards[i])) {
        AudioEngine.unlock();
        FireworkSynth.playUiClick();
        state.selectedMagicIndex = i;
        const card = TITLE_LAYOUT.cards[i];
        const def = BASE_MAGICS[i];
        combat.spawnAmbientFirework(
          (card.x + card.w / 2) / RENDER_SCALE,
          (card.y + 72) / RENDER_SCALE,
          def.color,
          '#ffffff'
        );
        return;
      }
    }

    if (pointInRect(hx, hy, TITLE_LAYOUT.startBtn)) {
      startRun();
      return;
    }
    return;
  }

  if (state.mode === 'gameover') {
    if (pointInRect(hx, hy, GAMEOVER_LAYOUT.copySeedBtn)) {
      state.copyFlashTimer = 1.5;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(state.seed).catch(() => {});
        }
      } catch {
        // clipboard unavailable in restricted contexts
      }
      return;
    }
    if (pointInRect(hx, hy, GAMEOVER_LAYOUT.retryBtn)) {
      startRun(state.seed);
      return;
    }
    if (pointInRect(hx, hy, GAMEOVER_LAYOUT.menuBtn)) {
      returnToTitle();
      return;
    }
  }
}

// ---- Input Listeners ----
seedInput.addEventListener('focus', () => {
  state.seedFocused = true;
});
seedInput.addEventListener('blur', () => {
  state.seedFocused = false;
  state.seed = sanitizeSeed(seedInput.value);
  seedInput.value = state.seed;
});
seedInput.addEventListener('input', () => {
  const cleaned = seedInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (cleaned !== seedInput.value) seedInput.value = cleaned;
  state.seed = sanitizeSeed(cleaned);
});
seedInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    startRun();
  }
});

window.addEventListener('mousemove', (e) => {
  GamepadInput.markKeyboardMouse();
  const c = toCoords(e.clientX, e.clientY);
  input.mouseHdX = c.hx;
  input.mouseHdY = c.hy;
  input.mouseWorldX = c.wx;
  input.mouseWorldY = c.wy;
  if (state.paused && state.draggingSlider) {
    handlePausePointerMove(c.hx, state.draggingSlider);
  }
});

window.addEventListener('wheel', (e) => {
  if (state.creditsOpen) {
    state.creditsScrollY = Math.max(0, Math.min(CREDITS_MAX_SCROLL, state.creditsScrollY + e.deltaY * 0.65));
  } else if (state.buildInspectOpen) {
    state.buildScrollY = Math.max(0, Math.min(600, state.buildScrollY + e.deltaY * 0.65));
  }
}, { passive: true });

hdCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

hdCanvas.addEventListener('mousedown', (e) => {
  GamepadInput.markKeyboardMouse();
  const c = toCoords(e.clientX, e.clientY);
  input.mouseHdX = c.hx;
  input.mouseHdY = c.hy;
  input.mouseWorldX = c.wx;
  input.mouseWorldY = c.wy;

  // Bootsplash skip on click after 0.4s (unlocks Web Audio!)
  if (state.mode === 'bootsplash') {
    AudioEngine.unlock();
    if (state.bootsplashTimer >= BOOTSPLASH_SKIP_LOCK) finishBootsplash();
    return;
  }

  // Right-click triggers equipped Active Firework during gameplay
  if (e.button === 2) {
    if (state.mode === 'playing' && !state.sandboxOpen && state.player && state.player.alive) {
      triggerActiveFirework(state.player, input.mouseWorldX, input.mouseWorldY, combat, enemies);
    }
    return;
  }

  if (e.button !== 0) return;

  AudioEngine.unlock();

  // Handle How-To-Play modal clicks
  if (state.howToPlayOpen) {
    const hr = handleHowToPlayClick(c.hx, c.hy);
    if (hr.action === 'ignite') closeHowToPlay();
    return;
  }

  // Handle Build & Stats Inspector modal clicks
  if (state.buildInspectOpen) {
    const br = handleBuildInspectPointerDown(
      c.hx,
      c.hy,
      state.player,
      state.runState,
      state.buildViewMode,
      state.buildScrollY
    );
    if (br.action === 'close') closeBuildInspector();
    else if (br.action === 'view') {
      state.buildViewMode = br.viewMode;
      state.buildScrollY = 0;
      state.buildSelectedItem = null;
    } else if (br.action === 'select') {
      state.buildSelectedItem = br.item;
    }
    return;
  }

  // Handle Credits & Licenses modal clicks first
  if (state.creditsOpen) {
    const cr = handleCreditsPointerDown(c.hx, c.hy);
    if (cr.action === 'close') closeCreditsModal();
    return;
  }

  // Handle Arcane Pause & Audio Mixer modal clicks/slider drags
  if (state.paused) {
    const inRun = state.mode !== 'title';
    const res = handlePausePointerDown(c.hx, c.hy, inRun);
    state.draggingSlider = res.draggingChannel || null;
    if (res.action === 'resume') {
      setPaused(false);
    } else if (res.action === 'credits') {
      openCreditsModal();
    } else if (res.action === 'howto') {
      openHowToPlay(false);
    } else if (res.action === 'build' && inRun) {
      openBuildInspector();
    } else if (res.action === 'retry' && inRun) {
      startRun(state.seed);
    } else if (res.action === 'title' && inRun) {
      returnToTitle();
    } else if (res.action === 'toggle_mute') {
      showToast(res.muted ? 'AUDIO MUTED' : 'AUDIO UNMUTED', 1.6);
    } else if (res.action === 'set_music_style' && res.musicStyle) {
      showToast(`MUSIC STYLE: ${res.musicStyle.toUpperCase()}`, 1.6);
    }
    return;
  }

  // Top HUD BUILD (N) [TAB] & Audio/Pause quick buttons during active run
  if ((state.mode === 'playing' || state.mode === 'transition') && pointInRect(c.hx, c.hy, HUD_BUILD_BTN)) {
    FireworkSynth.playUiClick();
    openBuildInspector();
    return;
  }
  if ((state.mode === 'playing' || state.mode === 'transition') && pointInRect(c.hx, c.hy, HUD_AUDIO_BTN)) {
    FireworkSynth.playUiClick();
    setPaused(true);
    return;
  }
  // Clicking Bottom HUD item strip also opens Build Inspector
  if (state.mode === 'playing' && !isAnyModalOpen() && state.player) {
    const stripRect = getInventoryStripRect(state.player);
    if (stripRect && pointInRect(c.hx, c.hy, stripRect)) {
      FireworkSynth.playUiClick();
      openBuildInspector();
      return;
    }
  }

  if (state.mode === 'title' || state.mode === 'gameover') {
    handleCanvasClick(c.hx, c.hy);
    return;
  }
  if (state.mode === 'reward') {
    const res = handleRewardClick(c.hx, c.hy, state.rewardChoices, state.runState);
    if (res.action === 'pick') {
      pickRewardChoice(res.index);
    } else if (res.action === 'ban') {
      FireworkSynth.playBan();
      banCard(state.runState, state.rewardChoices, res.index, state.roomIndex, state.rewardRng);
    } else if (res.action === 'reroll') {
      const next = rerollAll(state.runState, state.roomIndex, state.rewardRng);
      if (next) {
        FireworkSynth.playReroll();
        state.rewardChoices = next;
      }
    }
    return;
  }
  if (state.sandboxOpen) {
    const res = handleSandboxClick(c.hx, c.hy, state.player);
    if (state.runState) syncRunProgressionFromPlayer(state.runState, state.player);
    if (res.action === 'jump_biome') {
      loadRoom(state.roomIndex, false, { forceBiomeId: res.biomeId });
      return;
    }
    if (res.action === 'toggle_eclipse') {
      state.forceEclipse = !(state.arena && state.arena.isEclipse);
      loadRoom(state.roomIndex, false, { forceBiomeId: state.arena.biomeId, forceEclipse: state.forceEclipse });
      return;
    }
    if (res.action === 'spawn_miniboss') {
      const mb = enemies.spawnMiniBoss(state.runRng, state.roomIndex, state.arena, state.player.x, state.player.y, state.player);
      combat.spawnBurst(mb.x, mb.y, mb.colorHex, '#FFFFFF', 22, 160, 0.42, 42);
      combat.addShake(5.0, 0.22);
      return;
    }
    if (res.action === 'boss_current_biome') {
      const bId = state.arena ? state.arena.biomeId : 'palace_courtyard';
      const bDef = getBossDefForBiome(bId);
      state.sandboxOpen = false;
      loadRoom(bDef.roomNumberForTest, false, { forceBiomeId: bId, forceBoss: true });
      syncCanvasCursorAndSeedUI();
      return;
    }
    if (res.action === 'event_room') {
      if (state.player && (state.player.sparks || 0) < 200) {
        state.player.sparks = 200;
        if (state.runState) state.runState.sparks = 200;
      }
      state.sandboxOpen = false;
      loadRoom(res.roomIndex, false, { forceEvent: true });
      syncCanvasCursorAndSeedUI();
      return;
    }
    if (res.closed) {
      state.sandboxOpen = false;
      syncCanvasCursorAndSeedUI();
    }
    if (res.inside) return;
  }
  if (state.mode === 'playing' && state.sanctuary) {
    if (state.sanctuary.activeModal) {
      handleSanctuaryModalClick(c.hx, c.hy, state.sanctuary, state.player, state.runState);
      syncZoneMode();
      syncCanvasCursorAndSeedUI();
      return;
    }
    const clickedStation = getStationAtWorldPoint(c.wx, c.wy, state.sanctuary);
    if (clickedStation) {
      state.sanctuary.activeModal = clickedStation.id;
      FireworkSynth.playUiClick();
      input.mouseDown = false;
      input.keys.clear();
      syncZoneMode();
      syncCanvasCursorAndSeedUI();
      return;
    }
  }
  input.mouseDown = true;
  hdCanvas.focus();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    input.mouseDown = false;
    if (state.draggingSlider) {
      state.draggingSlider = handlePausePointerUp(state.draggingSlider);
    }
  }
});

window.addEventListener('blur', () => {
  input.keys.clear();
  input.mouseDown = false;
});

window.addEventListener('keydown', (e) => {
  GamepadInput.markKeyboardMouse();
  if (state.mode === 'title' && document.activeElement === seedInput) {
    return;
  }

  AudioEngine.unlock();

  // Production-Safe Secret Dev Toggle: Ctrl + Shift + D
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyD' && !e.repeat) {
    e.preventDefault();
    state.debugMode = !state.debugMode;
    if (!state.debugMode) state.sandboxOpen = false;
    showToast(state.debugMode ? 'DEV TOOLS ENABLED (F2 / T)' : 'DEV TOOLS DISABLED', 2.2);
    syncCanvasCursorAndSeedUI();
    return;
  }

  // Bootsplash skip on any key after 0.4s
  if (state.mode === 'bootsplash') {
    if (state.bootsplashTimer >= BOOTSPLASH_SKIP_LOCK) finishBootsplash();
    return;
  }

  // How-To-Play modal keyboard close / start
  if (state.howToPlayOpen) {
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') && !e.repeat) {
      e.preventDefault();
      FireworkSynth.playUiClick();
      closeHowToPlay();
    }
    return;
  }

  // Build & Stats Inspector keyboard toggle & scroll
  if (state.buildInspectOpen) {
    if ((e.code === 'Tab' || e.code === 'KeyI' || e.code === 'Escape') && !e.repeat) {
      e.preventDefault();
      FireworkSynth.playUiClick();
      closeBuildInspector();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      state.buildScrollY = Math.min(600, state.buildScrollY + 42);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      state.buildScrollY = Math.max(0, state.buildScrollY - 42);
    }
    return;
  }

  // Credits modal keyboard scrolling & Esc close
  if (state.creditsOpen) {
    if (e.code === 'Escape' && !e.repeat) {
      FireworkSynth.playUiClick();
      closeCreditsModal();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      state.creditsScrollY = Math.min(CREDITS_MAX_SCROLL, state.creditsScrollY + 42);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      state.creditsScrollY = Math.max(0, state.creditsScrollY - 42);
    }
    return;
  }

  // Instant [M] Mute Toggle anywhere (except when typing in Seed input)
  if (e.code === 'KeyM' && !e.repeat) {
    toggleMuteWithToast();
    return;
  }

  // When paused, Esc resumes, R retries in-run
  if (state.paused) {
    if (e.code === 'Escape' && !e.repeat) {
      FireworkSynth.playUiClick();
      setPaused(false);
    } else if (e.code === 'KeyR' && !e.repeat && state.mode !== 'title') {
      startRun(state.seed);
    }
    return;
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  if (state.mode === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      state.selectedMagicIndex = (state.selectedMagicIndex + BASE_MAGICS.length - 1) % BASE_MAGICS.length;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.selectedMagicIndex = (state.selectedMagicIndex + 1) % BASE_MAGICS.length;
    } else if (e.code === 'Digit1') state.selectedMagicIndex = 0;
    else if (e.code === 'Digit2') state.selectedMagicIndex = 1;
    else if (e.code === 'Digit3') state.selectedMagicIndex = 2;
    else if (e.code === 'Enter' || e.code === 'Space') {
      startRun();
    }
    return;
  }

  if (state.mode === 'reward') {
    if (e.code === 'Digit1') pickRewardChoice(0);
    else if (e.code === 'Digit2') pickRewardChoice(1);
    else if (e.code === 'Digit3') pickRewardChoice(2);
    else if (e.code === 'Digit4') pickRewardChoice(3);
    else if (e.code === 'KeyE' && !e.repeat) {
      const next = rerollAll(state.runState, state.roomIndex, state.rewardRng);
      if (next) state.rewardChoices = next;
    }
    return;
  }

  if (state.mode === 'gameover') {
    if (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space') {
      startRun(state.seed);
    } else if (e.code === 'Escape') {
      returnToTitle();
    }
    return;
  }

  if (e.code === 'Tab' || e.code === 'KeyI') {
    if (!e.repeat && state.mode === 'playing' && !state.sandboxOpen && state.player) {
      e.preventDefault();
      FireworkSynth.playUiClick();
      openBuildInspector();
      return;
    }
  }
  if (e.code === 'KeyQ' && !e.repeat && state.mode === 'playing' && !state.sandboxOpen && state.player && state.player.alive) {
    triggerActiveFirework(state.player, input.mouseWorldX, input.mouseWorldY, combat, enemies);
    return;
  }

  if (e.code === 'KeyT' && !e.repeat && state.mode === 'playing') {
    if (!state.debugMode) return; // Blocked in production release build!
    state.sandboxOpen = !state.sandboxOpen;
    input.mouseDown = false;
    input.keys.clear();
    syncCanvasCursorAndSeedUI();
    return;
  }
  if (e.code === 'Escape' && state.sanctuary && state.sanctuary.activeModal) {
    state.sanctuary.activeModal = null;
    syncZoneMode();
    syncCanvasCursorAndSeedUI();
    return;
  }
  if (e.code === 'KeyE' && !e.repeat && state.mode === 'playing' && state.sanctuary && !state.sandboxOpen) {
    if (state.sanctuary.activeModal) {
      state.sanctuary.activeModal = null;
    } else {
      const near = getNearestStation(state.player, 64, state.sanctuary);
      if (near) {
        state.sanctuary.activeModal = near.id;
        FireworkSynth.playUiClick();
        input.mouseDown = false;
        input.keys.clear();
      }
    }
    syncZoneMode();
    syncCanvasCursorAndSeedUI();
    return;
  }
  if (e.code === 'Escape' && state.sandboxOpen) {
    state.sandboxOpen = false;
    syncCanvasCursorAndSeedUI();
    return;
  }
  if (e.code === 'Escape' && !e.repeat && state.mode === 'playing') {
    FireworkSynth.playUiClick();
    setPaused(true);
    return;
  }
  if (e.code === 'KeyR' && !e.repeat) {
    state.sandboxOpen = false;
    startRun(state.seed);
    return;
  }
  if (e.code === 'F2' && !e.repeat) {
    if (!state.debugMode) return; // Blocked in production release build!
    e.preventDefault();
    enemies.clearAllEnemies(combat);
    return;
  }
  if (state.sandboxOpen) return;
  if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
    input.dashPressed = true;
  }

  input.keys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  input.keys.delete(e.code);
});

// ---- Fixed Timestep Simulation (60Hz) ----
function handleGamepadMenus(gp, dt) {
  if (!gp || !gp.connected) return false;
  if (state.mode === 'bootsplash') {
    if (gp.anyButtonPressed && state.bootsplashTimer >= BOOTSPLASH_SKIP_LOCK) {
      AudioEngine.unlock();
      finishBootsplash();
    }
    return true;
  }
  if (state.howToPlayOpen) {
    if (gp.confirmPressed || gp.backPressed || gp.pausePressed) {
      FireworkSynth.playUiClick();
      closeHowToPlay();
    }
    return true;
  }
  if (state.buildInspectOpen) {
    if (gp.navDownHeld) state.buildScrollY = Math.min(600, state.buildScrollY + 210 * dt);
    if (gp.navUpHeld) state.buildScrollY = Math.max(0, state.buildScrollY - 210 * dt);
    if (gp.navLeftPressed) { state.buildViewMode = 'arsenal'; state.buildScrollY = 0; }
    if (gp.navRightPressed) { state.buildViewMode = 'history'; state.buildScrollY = 0; }
    if (gp.selectPressed || gp.backPressed || gp.pausePressed) {
      FireworkSynth.playUiClick();
      closeBuildInspector();
    }
    return true;
  }
  if (state.creditsOpen) {
    if (gp.navDownHeld) state.creditsScrollY = Math.min(CREDITS_MAX_SCROLL, state.creditsScrollY + 210 * dt);
    if (gp.navUpHeld) state.creditsScrollY = Math.max(0, state.creditsScrollY - 210 * dt);
    if (gp.backPressed || gp.confirmPressed || gp.pausePressed) {
      FireworkSynth.playUiClick();
      closeCreditsModal();
    }
    return true;
  }
  if (state.paused) {
    const inRun = state.mode !== 'title';
    const order = inRun ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 1, 2, 3, 4, 5, 7, 10];
    let pos = Math.max(0, order.indexOf(state.gpPauseIdx));
    if (gp.navDownPressed) {
      pos = (pos + 1) % order.length;
      state.gpPauseIdx = order[pos];
      FireworkSynth.playUiHover();
    } else if (gp.navUpPressed) {
      pos = (pos + order.length - 1) % order.length;
      state.gpPauseIdx = order[pos];
      FireworkSynth.playUiHover();
    }
    const idx = state.gpPauseIdx;
    if (idx === 0) {
      // Live switch MUSIC STYLE with D-Pad / Stick Left-Right!
      const ids = MUSIC_STYLE_OPTIONS.map((o) => o.id);
      const curIdx = Math.max(0, ids.indexOf(AudioEngine.getMusicStyle()));
      if (gp.navLeftPressed) {
        const next = AudioEngine.setMusicStyle(ids[(curIdx + ids.length - 1) % ids.length]);
        FireworkSynth.playUiClick();
        showToast(`MUSIC STYLE: ${next.toUpperCase()}`, 1.6);
      } else if (gp.navRightPressed) {
        const next = AudioEngine.setMusicStyle(ids[(curIdx + 1) % ids.length]);
        FireworkSynth.playUiClick();
        showToast(`MUSIC STYLE: ${next.toUpperCase()}`, 1.6);
      }
    } else if (idx >= 1 && idx <= 3) {
      const ch = idx === 1 ? 'master' : idx === 2 ? 'music' : 'sfx';
      if (gp.navLeftHeld || gp.navRightHeld) {
        state.gpSliderRepeat -= dt;
        if (state.gpSliderRepeat <= 0) {
          state.gpSliderRepeat = 0.045;
          const cur = AudioEngine.getSettings()[ch] || 0;
          const delta = gp.navRightHeld ? 0.04 : -0.04;
          AudioEngine.setVolume(ch, Math.max(0, Math.min(1, cur + delta)));
          if (ch === 'sfx') FireworkSynth.playFireworkPreview();
        }
      } else {
        state.gpSliderRepeat = 0;
      }
    }
    if (gp.confirmPressed) {
      if (idx === 0) {
        const ids = MUSIC_STYLE_OPTIONS.map((o) => o.id);
        const curIdx = Math.max(0, ids.indexOf(AudioEngine.getMusicStyle()));
        const next = AudioEngine.setMusicStyle(ids[(curIdx + 1) % ids.length]);
        FireworkSynth.playUiClick();
        showToast(`MUSIC STYLE: ${next.toUpperCase()}`, 1.6);
      } else if (idx === 4) {
        const muted = AudioEngine.toggleMute();
        showToast(muted ? 'AUDIO MUTED' : 'AUDIO UNMUTED', 1.6);
      } else if (idx === 5) {
        FireworkSynth.playUiClick();
        setPaused(false);
      } else if (idx === 6 && inRun) {
        FireworkSynth.playUiClick();
        openBuildInspector();
      } else if (idx === 7) {
        FireworkSynth.playUiClick();
        openHowToPlay(false);
      } else if (idx === 8 && inRun) {
        startRun(state.seed);
      } else if (idx === 9 && inRun) {
        returnToTitle();
      } else if (idx === 10) {
        FireworkSynth.playUiClick();
        openCreditsModal();
      }
    } else if (gp.backPressed || gp.pausePressed) {
      FireworkSynth.playUiClick();
      setPaused(false);
    }
    return true;
  }
  if (state.mode === 'title') {
    if (gp.navLeftPressed) state.selectedMagicIndex = (state.selectedMagicIndex + BASE_MAGICS.length - 1) % BASE_MAGICS.length;
    if (gp.navRightPressed) state.selectedMagicIndex = (state.selectedMagicIndex + 1) % BASE_MAGICS.length;
    if (gp.confirmPressed) startRun();
    if (gp.backPressed) openCreditsModal();
    if (gp.pausePressed) setPaused(true);
    return true;
  }
  if (state.mode === 'reward') {
    const n = state.rewardChoices.length || 1;
    state.gpRewardIdx = Math.max(0, Math.min(n - 1, state.gpRewardIdx));
    if (gp.navLeftPressed) state.gpRewardIdx = (state.gpRewardIdx + n - 1) % n;
    if (gp.navRightPressed) state.gpRewardIdx = (state.gpRewardIdx + 1) % n;
    if (gp.confirmPressed) pickRewardChoice(state.gpRewardIdx);
    if (gp.rerollPressed && state.runState && state.runState.rerolls > 0) {
      const next = rerollAll(state.runState, state.roomIndex, state.rewardRng);
      if (next) {
        FireworkSynth.playReroll();
        state.rewardChoices = next;
      }
    }
    if (gp.banPressed && state.runState && state.runState.bans > 0) {
      FireworkSynth.playBan();
      banCard(state.runState, state.rewardChoices, state.gpRewardIdx, state.roomIndex, state.rewardRng);
    }
    return true;
  }
  if (state.mode === 'gameover') {
    if (gp.navLeftPressed) state.gpGameOverIdx = (state.gpGameOverIdx + 2) % 3;
    if (gp.navRightPressed) state.gpGameOverIdx = (state.gpGameOverIdx + 1) % 3;
    if (gp.confirmPressed) {
      if (state.gpGameOverIdx === 0) {
        state.copyFlashTimer = 1.5;
      } else if (state.gpGameOverIdx === 1) {
        startRun(state.seed);
      } else {
        returnToTitle();
      }
    } else if (gp.backPressed) {
      returnToTitle();
    }
    return true;
  }
  return false;
}

function update(dt) {
  state.time += dt;
  const gp = GamepadInput.poll(dt);
  state.inputMode = GamepadInput.getInputMode();

  if (state.muteToastTimer > 0) {
    state.muteToastTimer = Math.max(0, state.muteToastTimer - dt);
  }

  // 3.0s McTine Games Bootsplash
  if (state.mode === 'bootsplash') {
    state.bootsplashTimer += dt;
    handleGamepadMenus(gp, dt);
    if (state.bootsplashTimer >= BOOTSPLASH_DURATION) {
      finishBootsplash();
    }
    return;
  }

  if (state.howToPlayOpen || state.buildInspectOpen || state.creditsOpen || state.paused) {
    handleGamepadMenus(gp, dt);
    return;
  }

  if (state.mode === 'title') {
    handleGamepadMenus(gp, dt);
    state.ambientTimer -= dt;
    if (state.ambientTimer <= 0) {
      state.ambientTimer = 0.55 + Math.random() * 0.75;
      const fx = 52 + Math.random() * (GAME_WIDTH - 104);
      const fy = 36 + Math.random() * 145;
      const c1 = PRIMARY_COLORS[Math.floor(Math.random() * PRIMARY_COLORS.length)];
      const c2 = PRIMARY_COLORS[Math.floor(Math.random() * PRIMARY_COLORS.length)];
      const c3 = PRIMARY_COLORS[Math.floor(Math.random() * PRIMARY_COLORS.length)];
      // Multi-layered 3-color celebratory firework burst!
      combat.spawnAmbientFirework(fx, fy, c1.hex, c2.coreHex);
      combat.spawnRing(fx, fy, 42 + Math.random() * 16, c3.hex, 0.44);
      for (let k = 0; k < 10; k++) {
        const a = (Math.PI * 2 * k) / 10 + 0.15;
        combat.spawnStreak(fx, fy, Math.cos(a) * 145, Math.sin(a) * 145, k % 2 === 0 ? c2.hex : c3.hex, 0.58, 2.0, 48, 0.93);
      }
      FireworkSynth.playTitleAmbientFirework(fx);
    }
    combat.update(dt, null, null);
    return;
  }

  if (state.mode === 'reward') {
    handleGamepadMenus(gp, dt);
    updateAmbientMotes(state.ambientMotes, dt * 0.35);
    combat.update(dt, state.arena, null);
    return;
  }

  // Subtle 25ms hitstop freeze-frame on enemy kills for punchy game feel
  if (state.sandboxOpen) {
    updateAmbientMotes(state.ambientMotes, dt * 0.4);
    return;
  }

  if (combat.consumeHitstop(dt)) {
    return;
  }

  updateAmbientMotes(state.ambientMotes, dt);

  if (state.mode === 'transition') {
    state.transitionTimer -= dt;
    combat.update(dt, state.arena, null);
    if (state.transitionTimer <= 0) {
      loadRoom(state.roomIndex + 1, false);
      state.mode = 'playing';
      syncCanvasCursorAndSeedUI();
    }
    return;
  }

  if (state.mode === 'gameover') {
    handleGamepadMenus(gp, dt);
    state.gameoverTime = (state.gameoverTime || 0) + dt;
    if (state.copyFlashTimer > 0) state.copyFlashTimer = Math.max(0, state.copyFlashTimer - dt);
    combat.update(dt, state.arena, null);
    return;
  }

  state.runTimeSeconds = (state.runTimeSeconds || 0) + dt;
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.sanctuary && state.sanctuary.feedbackTimer > 0) {
    state.sanctuary.feedbackTimer = Math.max(0, state.sanctuary.feedbackTimer - dt);
  }
  if (state.sanctuary && state.sanctuary.activeModal) {
    if (gp.backPressed || gp.pausePressed) {
      state.sanctuary.activeModal = null;
      syncZoneMode();
      syncCanvasCursorAndSeedUI();
    }
    combat.update(dt, state.arena, null);
    return;
  }

  // Gamepad Pause (Start), Build Inspector (Select/Back), Active Firework (X/Y) & Sanctuary Interact (A/X)
  if (gp.selectPressed && state.player) {
    FireworkSynth.playUiClick();
    openBuildInspector();
    return;
  }
  if (gp.pausePressed) {
    FireworkSynth.playUiClick();
    setPaused(true);
    return;
  }
  if (state.sanctuary && gp.interactPressed) {
    const near = getNearestStation(state.player, 64, state.sanctuary);
    if (near) {
      state.sanctuary.activeModal = near.id;
      FireworkSynth.playUiClick();
      input.mouseDown = false;
      input.keys.clear();
      syncZoneMode();
      syncCanvasCursorAndSeedUI();
      return;
    }
  }

  // Sync mouse world coordinates & stereo pan view with live camera position
  AudioEngine.setCameraView(state.camera.x, VIEWPORT_W);
  if (state.inputMode === 'gamepad' && state.player) {
    const virt = GamepadInput.getVirtualAimPoint(
      state.player.x,
      state.player.y,
      state.player.magicDef.id === 'mortar'
    );
    input.mouseWorldX = virt.x;
    input.mouseWorldY = virt.y;
    input.mouseHdX = (virt.x - state.camera.x) * RENDER_SCALE;
    input.mouseHdY = (virt.y - state.camera.y) * RENDER_SCALE;
  } else {
    const vpMouseX = input.mouseHdX / RENDER_SCALE;
    const vpMouseY = input.mouseHdY / RENDER_SCALE;
    input.mouseWorldX = vpMouseX + state.camera.x;
    input.mouseWorldY = vpMouseY + state.camera.y;
  }

  const playerInput = {
    keys: input.keys,
    moveX: gp.connected ? gp.moveX : 0,
    moveY: gp.connected ? gp.moveY : 0,
    mouseX: input.mouseWorldX,
    mouseY: input.mouseWorldY,
    dashPressed: input.dashPressed || gp.dashPressed,
  };
  updatePlayer(state.player, playerInput, state.arena, combat, enemies, dt);
  input.dashPressed = false;

  if (gp.activePressed && state.player.alive) {
    triggerActiveFirework(state.player, input.mouseWorldX, input.mouseWorldY, combat, enemies);
  }

  // Smooth Aim-Lead Camera (12% of player->cursor vector, clamped to 48 logical px)
  const rawLeadX = (input.mouseWorldX - state.player.x) * 0.12;
  const rawLeadY = (input.mouseWorldY - state.player.y) * 0.12;
  const leadMag = Math.hypot(rawLeadX, rawLeadY);
  const maxLead = 48;
  const leadScale = leadMag > maxLead ? maxLead / leadMag : 1;
  const leadX = rawLeadX * leadScale;
  const leadY = rawLeadY * leadScale;
  const camTarget = clampCamera(
    state.player.x - VIEWPORT_W / 2 + leadX,
    state.player.y - VIEWPORT_H / 2 + leadY
  );
  const camLerp = 1 - Math.exp(-8 * dt);
  state.camera = clampCamera(
    state.camera.x + (camTarget.x - state.camera.x) * camLerp,
    state.camera.y + (camTarget.y - state.camera.y) * camLerp
  );
  if (state.inputMode === 'gamepad' && state.player) {
    input.mouseHdX = (input.mouseWorldX - state.camera.x) * RENDER_SCALE;
    input.mouseHdY = (input.mouseWorldY - state.camera.y) * RENDER_SCALE;
  } else {
    input.mouseWorldX = input.mouseHdX / RENDER_SCALE + state.camera.x;
    input.mouseWorldY = input.mouseHdY / RENDER_SCALE + state.camera.y;
  }

  if ((input.mouseDown || gp.fireHeld) && state.player.alive) {
    combat.fireWeapon(state.player, input.mouseWorldX, input.mouseWorldY, state.time);
  }

  combat.update(dt, state.arena, enemies);
  const enemyUpdateRes = enemies.update(dt, state.arena, state.player, combat);

  // Live Avg Combat DPS timer ticks ONLY during active combat with live enemies (Patch v1.0.1)
  if (state.player && state.player.alive && !state.sanctuary && !state.portalOpen && enemies.aliveCount() > 0) {
    tickCombatDpsTimer(state.player, dt);
  }

  if (enemyUpdateRes && enemyUpdateRes.collectedLootOrb && state.player.alive) {
    openRewardScreen('miniboss');
    return;
  }

  if (!state.player.alive) {
    const prevBest = readBestRoom();
    if (state.roomIndex > prevBest) {
      state.bestRoom = state.roomIndex;
      state.isNewBest = true;
      saveBestRoom(state.roomIndex);
    } else {
      state.bestRoom = prevBest;
      state.isNewBest = false;
    }
    state.gameoverTime = 0;
    state.copyFlashTimer = 0;
    state.gameoverSummary = buildRunSummary(state);
    state.mode = 'gameover';
    input.mouseDown = false;
    FireworkSynth.playRunEnded();
    MusicConductor.setIntensity(0);
    MusicConductor.setTimeSlowed(false);
    syncZoneMode();
    syncCanvasCursorAndSeedUI();
    return;
  }

  // Adaptive Vertical Music Intensity & Chrono Spark Time-Warp Wash
  if (state.player) {
    MusicConductor.setTimeSlowed((state.player.chronoTimer || 0) > 0);
  }
  const activeBossForMusic = enemies.getActiveBoss();
  const waveInfoForMusic = enemies.getWaveInfo();
  const lowHpMusic = state.player && state.player.maxHp > 0 && (state.player.hp / state.player.maxHp) <= 0.30;
  if (state.sanctuary || state.portalOpen || waveInfoForMusic.totalRemaining === 0) {
    MusicConductor.setIntensity(0);
  } else if (activeBossForMusic || lowHpMusic || (state.arena && state.arena.isEclipse && waveInfoForMusic.currentWave >= 2)) {
    MusicConductor.setIntensity(3);
  } else if (waveInfoForMusic.currentWave >= 2) {
    MusicConductor.setIntensity(2);
  } else {
    MusicConductor.setIntensity(1);
  }

  // Check room clear -> ignite exit portal & auto-vacuum ALL remaining Sparks (Patch v1.0.1)
  if (!state.sanctuary && enemies.totalRemainingCount() === 0 && !state.portalOpen) {
    state.portalOpen = true;
    enemies.vacuumAllSparks();
    if (!state.portalCelebrateFired) {
      state.portalCelebrateFired = true;
      FireworkSynth.playPortalOpen();
      combat.spawnAmbientFirework(PORTAL_X, PORTAL_Y - 12, '#39c5ff', '#ffe042');
      combat.spawnAmbientFirework(PORTAL_X - 58, PORTAL_Y + 12, '#ffe042', '#ffffff');
      combat.spawnAmbientFirework(PORTAL_X + 58, PORTAL_Y + 12, '#ff3b52', '#ffe042');
      combat.addShake(4.8, 0.24);
    }
  }

  // Walk into ignited portal -> credit any mid-flight Sparks & open Reward Screen
  if (state.portalOpen) {
    const dx = Math.abs(state.player.x - PORTAL_X);
    const dy = state.player.y - PORTAL_Y;
    if (dx < 24 && dy >= -4 && dy < 20) {
      enemies.collectAllRemainingSparks(state.player, combat);
      if (state.runState) state.runState.sparks = state.player.sparks;
      combat.spawnBurst(PORTAL_X, PORTAL_Y, '#39c5ff', '#ffe042', 28, 165, 0.45, 42);
      if (state.sanctuary) {
        state.mode = 'transition';
        state.transitionTimer = 0.28;
      } else {
        openRewardScreen();
      }
    }
  }
}

// ---- Direct Native 1280x720 HD-2D Render Pipeline (zero upscaled intermediate buffer!) ----
function render() {
  hdCtx.imageSmoothingEnabled = true;

  if (state.mode === 'bootsplash') {
    drawBootsplashHD(hdCtx, state.bootsplashTimer);
    return;
  }

  if (state.mode === 'title') {
    drawTitleScreenHD(hdCtx, state, combat, state.time, input.mouseHdX, input.mouseHdY);
    drawVignetteHD(hdCtx);
    if (state.paused) {
      drawPauseModalHD(
        hdCtx,
        input.mouseHdX,
        input.mouseHdY,
        state.time,
        false,
        state.draggingSlider,
        state.inputMode === 'gamepad' ? state.gpPauseIdx : -1
      );
    }
    if (state.creditsOpen) {
      drawCreditsModalHD(hdCtx, state.creditsScrollY, input.mouseHdX, input.mouseHdY, state.time, state.inputMode === 'gamepad');
    }
    if (state.howToPlayOpen) {
      drawHowToPlayModalHD(hdCtx, input.mouseHdX, input.mouseHdY, state.time, state.howToPlayStartAfter);
    }
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  const shake = combat.getShakeOffset();
  const ox = shake.x * RENDER_SCALE;
  const oy = shake.y * RENDER_SCALE;

  hdCtx.fillStyle = COLORS.bg;
  hdCtx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);

  hdCtx.save();
  hdCtx.translate(
    Math.round((-state.camera.x) * RENDER_SCALE + ox),
    Math.round((-state.camera.y) * RENDER_SCALE + oy)
  );

  // --- STEP 1: Crop-blit ONLY visible camera rect of pre-baked 1920x1160 room canvas! ---
  const cropPad = 20;
  const cropX = Math.max(0, Math.floor(state.camera.x * RENDER_SCALE - cropPad));
  const cropY = Math.max(0, Math.floor(state.camera.y * RENDER_SCALE - cropPad));
  const cropX2 = Math.min(WORLD_HD_W, Math.ceil(state.camera.x * RENDER_SCALE + HD_WIDTH + cropPad));
  const cropY2 = Math.min(WORLD_HD_H, Math.ceil(state.camera.y * RENDER_SCALE + HD_HEIGHT + cropPad));
  hdCtx.drawImage(
    state.bakedRoomCanvas,
    cropX, cropY, cropX2 - cropX, cropY2 - cropY,
    cropX, cropY, cropX2 - cropX, cropY2 - cropY
  );

  // --- STEP 2: Draw animated HD exit portal, biome hazards & ground decals/zones ---
  drawExitPortal(hdCtx, PORTAL_X, PORTAL_Y, state.time, state.portalOpen);
  drawBiomeHazardsGroundHD(hdCtx, state.arena, state.time);
  combat.drawGroundEffectsHD(hdCtx, state.time);
  enemies.drawSummonCircles(hdCtx);
  enemies.drawPickupsHD(hdCtx, state.time);
  if (state.sanctuary) {
    const hoverSt = getStationAtWorldPoint(input.mouseWorldX, input.mouseWorldY, state.sanctuary);
    drawSanctuaryStationsHD(hdCtx, state.sanctuary, state.player, state.time, hoverSt ? hoverSt.id : null);
  }

  // --- STEP 3: Y-sort sculpted HD columns/prisms, interactive props, enemies, wizard & lanterns ---
  const renderables = [];
  for (let i = 0; i < state.arena.pillars.length; i++) {
    const p = state.arena.pillars[i];
    renderables.push({ type: 'pillar', y: p.sortY, obj: p });
  }
  if (state.arena.features) {
    const stands = state.arena.features.lanternStands || [];
    for (let i = 0; i < stands.length; i++) {
      renderables.push({ type: 'stand', y: stands[i].y, obj: stands[i] });
    }
    const barrels = state.arena.features.powderBarrels || [];
    for (let i = 0; i < barrels.length; i++) {
      renderables.push({ type: 'barrel', y: barrels[i].y, obj: barrels[i] });
    }
  }
  if (state.player && state.player.alive) {
    renderables.push({ type: 'player', y: state.player.y, obj: state.player });
  }
  for (let i = 0; i < enemies.list.length; i++) {
    const e = enemies.list[i];
    if (e.alive && (!e.spawning || e.isBoss)) {
      renderables.push({ type: 'slime', y: e.y, obj: e });
    }
  }
  renderables.sort((a, b) => a.y - b.y);

  drawPlayerAfterimages(hdCtx, state.player);

  const liveCore = state.player ? resolveLayerColor('core', state.player.sigil.core, state.time) : null;
  const liveCoreHex = liveCore && !liveCore.empty ? liveCore.hex : state.player ? state.player.magicDef.color : '#FFE042';

  for (let i = 0; i < renderables.length; i++) {
    const r = renderables[i];
    if (r.type === 'pillar') drawPillar(hdCtx, r.obj, state.time);
    else if (r.type === 'stand') drawLanternStandProp(hdCtx, r.obj, state.time);
    else if (r.type === 'barrel') drawPowderBarrelProp(hdCtx, r.obj, state.time);
    else if (r.type === 'player') drawWizard(hdCtx, r.obj, state.time, r.obj.magicDef, liveCoreHex);
    else if (r.obj && r.obj.isBoss) enemies.drawBossHD(hdCtx, r.obj, state.time);
    else drawSlime(hdCtx, r.obj, state.time);
  }

  drawLanterns(hdCtx, state.arena.lanterns, state.time);
  combat.drawProjectilesHD(hdCtx, state.player);

  // --- STEP 4: Additive Bloom / Dynamic Floor Bounce Light & Tapered HD Spark Streaks ---
  drawLanternGlowsHD(hdCtx, state.arena.lanterns, state.time);

  if (state.portalOpen) {
    const px = PORTAL_X * RENDER_SCALE;
    const py = (PORTAL_Y - 12) * RENDER_SCALE;
    const pPulse = 0.88 + Math.sin(state.time * 6) * 0.12;
    drawGlow(hdCtx, px, py, 108 * pPulse, '#39c5ff', 0.36, 'lighter');
    drawGlow(hdCtx, px, py + 28, 88 * pPulse, '#9d6bff', 0.24, 'lighter');
    drawGlow(hdCtx, px, py + 12, 48 * pPulse, '#ffe042', 0.28, 'lighter');
  }

  // Subtle player ground aura matching active resolved CORE color
  if (state.player && state.player.alive) {
    drawGlow(
      hdCtx,
      state.player.x * RENDER_SCALE,
      (state.player.y + 4) * RENDER_SCALE,
      54,
      liveCoreHex,
      0.20,
      'lighter'
    );
  }

  drawAmbientMotesHD(hdCtx, state.ambientMotes, state.time, 0, 0);
  combat.drawBlizzardHaloHD(hdCtx, state.player, state.time);
  combat.drawEffectsHD(hdCtx, state.time, 0, 0);

  // --- STEP 4.5: DEDICATED TOP-LAYER ENEMY DANGER PASS (always visible above fireworks!) ---
  enemies.drawEnemyDangerTopPassHD(hdCtx, state.time);

  hdCtx.restore();

  // --- STEP 5: Viewport/Screen Pass (zero camera offset) ---
  combat.drawTimeWashHD(hdCtx, state.player, HD_WIDTH, HD_HEIGHT);
  drawVignetteHD(hdCtx);
  drawHurtVignetteHD(hdCtx, state.player, state.time);

  // Crisp Off-Screen Edge Indicators (clear of Top/Bottom HUD bars)
  if (state.mode === 'playing' && !isAnyModalOpen()) {
    drawOffScreenIndicatorsHD(hdCtx, state.camera, state.player, enemies, state.portalOpen, PORTAL_X, PORTAL_Y, state.time);
  }

  // Brief room entry banner (native crisp HD typography)
  if (state.mode === 'playing' && state.bannerTimer > 0) {
    const alpha = Math.min(1, state.bannerTimer * 1.2);
    const label = state.sanctuary
      ? `SANCTUARY  ·  ROOM ${state.roomIndex}  ·  ${state.arena.biomeName}`
      : `ROOM ${state.roomIndex}  ·  ${state.arena.biomeName}`;
    hdCtx.save();
    hdCtx.globalAlpha = alpha;
    hdCtx.textAlign = 'center';
    hdCtx.textBaseline = 'middle';
    hdCtx.font = '700 28px "Georgia", "Palatino Linotype", serif';
    hdCtx.fillStyle = 'rgba(7, 8, 15, 0.85)';
    hdCtx.fillText(label, HD_WIDTH / 2 + 2, 168 + 2);
    hdCtx.fillStyle = state.sanctuary ? '#8cffbd' : '#ffe885';
    hdCtx.fillText(label, HD_WIDTH / 2, 168);
    hdCtx.restore();
  }

  // Crisp room transition fade
  if (state.mode === 'transition') {
    const t = Math.max(0, state.transitionTimer / 0.28);
    hdCtx.fillStyle = `rgba(7, 8, 15, ${(1 - t) * 0.94})`;
    hdCtx.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
  }

  const waveInfo = enemies.getWaveInfo();
  drawHUDHD(hdCtx, state, state.player, state.arena, waveInfo.totalRemaining, state.time, input.mouseHdX, input.mouseHdY, waveInfo);

  // Sleek corner Arcane Mini-Radar during active rooms (hidden behind modals/Title Screen!)
  if (state.mode === 'playing' && !isAnyModalOpen()) {
    drawMiniRadarHD(hdCtx, state.camera, state.arena, state.player, enemies, state.portalOpen, PORTAL_X, PORTAL_Y, state.time);
  }

  // Subtle WAVE 2 reinforcement callout banner
  const waveBanner = enemies.getWaveBanner();
  if (waveBanner && state.mode === 'playing') {
    hdCtx.save();
    hdCtx.globalAlpha = waveBanner.alpha;
    hdCtx.textAlign = 'center';
    hdCtx.textBaseline = 'middle';
    hdCtx.font = '800 22px "Georgia", "Palatino Linotype", serif';
    hdCtx.fillStyle = 'rgba(7, 8, 15, 0.9)';
    hdCtx.fillText(waveBanner.text, HD_WIDTH / 2 + 2, 114 + 2);
    hdCtx.fillStyle = '#ff9e3d';
    hdCtx.fillText(waveBanner.text, HD_WIDTH / 2, 114);
    hdCtx.restore();
  }

  // Top-center Sanctuary status banner
  if (state.sanctuary && state.mode === 'playing' && !state.sanctuary.activeModal) {
    drawSanctuaryBannerHD(hdCtx, state.sanctuary, state.time);
  }

  // Top-Center Slim Boss HP Bar (with smart proximity fade!), Phase Banner, & Entrance Banner
  const activeBoss = enemies.getActiveBoss();
  if (activeBoss && state.mode === 'playing') {
    drawBossHPBarHD(hdCtx, activeBoss, state.time, state.player, state.camera);
    enemies.drawBossPhaseBannerHD(hdCtx, activeBoss);
  }
  const bossBanner = enemies.getBossBanner();
  if (bossBanner && state.mode === 'playing') {
    hdCtx.save();
    hdCtx.globalAlpha = bossBanner.alpha;
    hdCtx.textAlign = 'center';
    hdCtx.textBaseline = 'middle';
    hdCtx.font = '800 13px ui-monospace, "Consolas", monospace';
    hdCtx.fillStyle = '#ff8a96';
    hdCtx.fillText(bossBanner.kicker, HD_WIDTH / 2, 198);
    hdCtx.font = '800 34px "Georgia", "Palatino Linotype", serif';
    hdCtx.fillStyle = 'rgba(7, 8, 15, 0.92)';
    hdCtx.fillText(bossBanner.name, HD_WIDTH / 2 + 2, 228 + 2);
    hdCtx.fillStyle = '#ffe8a8';
    hdCtx.fillText(bossBanner.name, HD_WIDTH / 2, 228);
    hdCtx.font = '600 15px "Segoe UI", sans-serif';
    hdCtx.fillStyle = bossBanner.color;
    hdCtx.fillText(bossBanner.title.toUpperCase(), HD_WIDTH / 2, 256);
    hdCtx.restore();
  }

  // Top-Center Mini-Boss HP Bar & Announcement Banner
  const activeMB = enemies.getActiveMiniBoss();
  if (activeMB && !activeBoss && state.mode === 'playing') {
    drawMiniBossHPBarHD(hdCtx, activeMB, state.time);
  }
  const mbBanner = enemies.getMiniBossBanner();
  if (mbBanner && state.mode === 'playing') {
    hdCtx.save();
    hdCtx.globalAlpha = mbBanner.alpha;
    hdCtx.textAlign = 'center';
    hdCtx.textBaseline = 'middle';
    hdCtx.font = '800 24px "Georgia", "Palatino Linotype", serif';
    hdCtx.fillStyle = 'rgba(7, 8, 15, 0.9)';
    hdCtx.fillText(mbBanner.text, HD_WIDTH / 2 + 2, 224 + 2);
    hdCtx.fillStyle = '#ff70e0';
    hdCtx.fillText(mbBanner.text, HD_WIDTH / 2, 224);
    hdCtx.restore();
  }

  if (state.mode === 'reward') {
    drawRewardScreenHD(
      hdCtx,
      state.roomIndex,
      state.rewardChoices,
      state.runState,
      state.player,
      input.mouseHdX,
      input.mouseHdY,
      state.time,
      state.rewardContext === 'miniboss' ? 'MINI-BOSS LOOT ORB' : null,
      state.inputMode === 'gamepad' ? state.gpRewardIdx : -1
    );
    return;
  }

  if (state.sanctuary && state.sanctuary.activeModal && state.mode === 'playing') {
    drawSanctuaryModalHD(hdCtx, state.sanctuary, state.player, state.runState, input.mouseHdX, input.mouseHdY, state.time);
    return;
  }

  if (state.sandboxOpen && state.mode === 'playing') {
    drawSandboxPanelHD(hdCtx, state.player, input.mouseHdX, input.mouseHdY, state.time, state.arena);
    return;
  }

  if (state.mode === 'gameover') {
    drawGameOverHD(hdCtx, state, input.mouseHdX, input.mouseHdY);
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  if (state.buildInspectOpen) {
    drawBuildInspectorModalHD(hdCtx, state.player, state.runState, {
      mouseX: input.mouseHdX,
      mouseY: input.mouseHdY,
      time: state.time,
      viewMode: state.buildViewMode,
      scrollY: state.buildScrollY,
      selectedItem: state.buildSelectedItem,
      roomIndex: state.roomIndex,
    });
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  if (state.howToPlayOpen) {
    drawHowToPlayModalHD(hdCtx, input.mouseHdX, input.mouseHdY, state.time, state.howToPlayStartAfter);
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  if (state.creditsOpen) {
    drawCreditsModalHD(hdCtx, state.creditsScrollY, input.mouseHdX, input.mouseHdY, state.time, state.inputMode === 'gamepad');
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  if (state.paused) {
    drawPauseModalHD(
      hdCtx,
      input.mouseHdX,
      input.mouseHdY,
      state.time,
      true,
      state.draggingSlider,
      state.inputMode === 'gamepad' ? state.gpPauseIdx : -1
    );
    drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
    return;
  }

  if (state.mode === 'playing' && !isAnyModalOpen()) {
    const muzzleWorldX = state.player.x + Math.cos(state.player.aimAngle) * 16;
    const muzzleWorldY = state.player.y - 3 + Math.sin(state.player.aimAngle) * 16;
    const muzzleX = (muzzleWorldX - state.camera.x) * RENDER_SCALE;
    const muzzleY = (muzzleWorldY - state.camera.y) * RENDER_SCALE;
    drawCrosshairHD(
      hdCtx,
      input.mouseHdX,
      input.mouseHdY,
      liveCoreHex,
      state.time,
      state.player.magicDef.id === 'mortar',
      state.player.recoil,
      {
        muzzleHdX: muzzleX,
        muzzleHdY: muzzleY,
        dashCooldown: state.player.dashCooldown,
        dashMaxCooldown: state.player.dashMaxCooldown,
      }
    );
  }
  drawMuteToastHD(hdCtx, state.muteToastText, state.muteToastTimer);
}

// ---- Main Loop ----
let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const clampedDt = Math.min(MAX_FRAME_DELTA, Math.max(0, rawDt));
  accumulator += clampedDt;

  while (accumulator >= FIXED_DT) {
    update(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  render();
  requestAnimationFrame(frame);
}

syncCanvasCursorAndSeedUI();
requestAnimationFrame(frame);
