// Pyrotechnic SFX Synthesizer — "Pyrotechnic Synesthesia" (Milestone 5A).
// Zero external assets. Queries MusicConductor.getSafeSfxFrequency() for ALL tonal content.
// Strict envelope floor (0.0001), priority-reserved voice slots, randomized noise offsets,
// stereo panning on P1/P2 bursts (sub-bass always centered), and safe <= 16ms secondary quantization.

import {
  AudioEngine,
  SAFE_FLOOR,
  safeFloor,
  safeSetValue,
  safeExpRamp,
} from './audio.js';
import { MusicConductor, midiToFreq } from './music.js';

const C6_MAX_HZ = midiToFreq(84); // Strict Peggle combo ceiling <= C6 (~1046.5 Hz)
const TONAL_MAX_HZ = 2500; // Upper cap for non-whistle tonal FM/proc voices
const WHISTLE_MAX_HZ = 1350; // Patch 5E/5F: strict <= 1350 Hz soft whistle ceiling
const WHISTLE_FLUTTER_MAX_HZ = 18; // Patch 5E: gentle ±18 Hz flutter
const WHISTLE_MAX_GAIN = 0.060; // Patch 5E/5F: strict <= 0.06 peak oscillator gain
const WHISTLE_JET_GAIN = 0.032; // Patch 5E/5F: soft airy noise jet gain
const WHISTLE_SKYROCKET_COOLDOWN = 0.85; // Patch 5E: discreet cadence on rapid fire
const WHISTLE_MORTAR_COOLDOWN = 0.25;
const WHISTLE_MAX_CONCURRENT = 3; // Patch 5E: whistles can never hoard even P2 budget

function randRate(min, max) {
  return min + Math.random() * (max - min);
}

const WARM_IDS = new Set(['red', 'red_lv2', 'red_lv3', 'orange', 'scarlet', 'amber', 'yellow', 'yellow_lv2', 'yellow_lv3']);
const COOL_IDS = new Set(['blue', 'blue_lv2', 'blue_lv3', 'turquoise', 'indigo', 'violet']);

function classifyColorFamily(colorId) {
  if (!colorId) return 'warm';
  if (COOL_IDS.has(colorId)) return 'cool';
  if (WARM_IDS.has(colorId)) return 'warm';
  return 'vivid'; // green, lime, magenta, prismatic
}

function disconnectSafe(node) {
  if (!node) return;
  try {
    if (typeof node.disconnect === 'function') node.disconnect();
  } catch {
    // ignore
  }
}

class FireworkSynthImpl {
  constructor() {
    this._comboStep = 0;
    this._lastComboTime = -10;
    this._castDegree = 0;
    this._procCounter = 0;
    this._romanShotCount = 0;
    this._lastSkyrocketWhistleTime = -10;
    this._lastMortarWhistleTime = -10;
    this._lastChorusWhistleTime = -10;
    this._lastPreviewBurstTime = -10;
    this._lastCrackleClusterTime = -10;
    this._lastSecondaryBurstTime = -10;
    this._lastCueTimes = {};
    this._activeWhistles = 0;
    this._paused = false;
  }

  _allowCue(key, minGap) {
    if (!AudioEngine.isReady()) return false;
    const now = AudioEngine.ctx.currentTime;
    const last = this._lastCueTimes[key];
    if (last !== undefined && now - last < minGap) return false;
    this._lastCueTimes[key] = now;
    return true;
  }

  setPaused(paused) {
    this._paused = Boolean(paused);
  }

  // Safe micro-quantization (<= 16ms) for SECONDARY bursts ONLY!
  getScheduledTime(isSecondary = false) {
    const ctx = AudioEngine.ctx;
    if (!ctx) return 0;
    const now = ctx.currentTime;
    if (!isSecondary || this._paused || MusicConductor.isTimeSlowed) {
      return now;
    }
    const delta = MusicConductor.nextSixteenthTime - now;
    if (delta > 0 && delta <= 0.016) {
      return MusicConductor.nextSixteenthTime;
    }
    return now;
  }

  getComboStep() {
    return this._comboStep;
  }

  _advanceCombo(now) {
    if (now - this._lastComboTime > 0.45) {
      this._comboStep = 0;
    } else {
      this._comboStep = Math.min(12, this._comboStep + 1);
    }
    this._lastComboTime = now;
    return this._comboStep;
  }

  resetCombo() {
    this._comboStep = 0;
    this._lastComboTime = -10;
  }

  _getTargetBus(busKind) {
    const n = AudioEngine.nodes;
    if (busKind === 'master') return n.masterIn;
    if (busKind === 'boom') return n.sfxBoomBus || n.sfxPrimaryBus || n.masterIn;
    if (busKind === 'secondary') return n.sfxSecondaryBoomBus || n.sfxProcsBus || n.masterIn;
    if (busKind === 'ui') return n.uiBus || n.masterIn;
    if (busKind === 'proc') return n.sfxProcsBus || n.masterIn;
    return n.sfxPrimaryBus || n.masterIn;
  }

  // Core oscillator voice primitive with guaranteed safe floor + cleanup
  _playTone({
    freq,
    endFreq = null,
    type = 'sine',
    gain = 0.2,
    attack = 0.005,
    duration = 0.16,
    startTime = null,
    bus = 'primary',
    pan = 0,
    filterType = null,
    filterFreq = 4000,
    filterEndFreq = null,
    filterQ = 0.9,
    openSkySend = 0,
    priority = 2,
    category = null,
    pool = null,
    useCrowdScale = true,
  }) {
    if (!AudioEngine.isReady()) return false;
    const isEnemy = pool === 'enemy' || (category && category.startsWith('enemy_'));
    const effPool = pool || (isEnemy ? 'enemy' : 'general');
    const release = AudioEngine.acquireIsolatedVoice(effPool, priority, duration + 0.04, category);
    if (!release) return false;

    const ctx = AudioEngine.ctx;
    const t = startTime !== null ? Math.max(ctx.currentTime, startTime) : ctx.currentTime;
    const dur = Math.max(0.02, duration);
    const atk = Math.max(0.002, Math.min(dur * 0.45, attack));
    const crowd = useCrowdScale ? AudioEngine.getCrowdScale(bus === 'primary' || bus === 'boom' || bus === 'master') : 1.0;
    const peak = safeFloor(gain * crowd);

    const osc = ctx.createOscillator();
    osc.type = type;
    safeSetValue(osc.frequency, safeFloor(freq), t);
    if (endFreq !== null) {
      safeExpRamp(osc.frequency, safeFloor(endFreq), t + dur);
    }

    let head = osc;
    let filter = null;
    if (filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.value = filterQ;
      safeSetValue(filter.frequency, safeFloor(filterFreq), t);
      if (filterEndFreq !== null) {
        safeExpRamp(filter.frequency, safeFloor(filterEndFreq), t + dur);
      }
      head.connect(filter);
      head = filter;
    }

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, peak, t + atk);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    head.connect(env);

    let out = env;
    let panner = null;
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      env.connect(panner);
      out = panner;
    }
    out.connect(this._getTargetBus(bus));

    // Patch 5D: Optional Open-Sky Distant Thunder send (aerial boom layers ONLY!)
    let skySendGain = null;
    if (openSkySend > 0 && AudioEngine.nodes.openSkyRumbleSend) {
      skySendGain = ctx.createGain();
      skySendGain.gain.value = openSkySend;
      out.connect(skySendGain);
      skySendGain.connect(AudioEngine.nodes.openSkyRumbleSend);
    }

    osc.onended = () => {
      disconnectSafe(osc);
      disconnectSafe(filter);
      disconnectSafe(env);
      disconnectSafe(panner);
      disconnectSafe(skySendGain);
      release();
    };
    osc.start(t);
    osc.stop(t + dur + 0.015);
    return true;
  }

  // Core 2-op FM bell/spark primitive
  _playFM({
    freq,
    ratio = 2.0,
    modDepth = 1.4,
    gain = 0.16,
    attack = 0.004,
    duration = 0.22,
    startTime = null,
    bus = 'primary',
    pan = 0,
    priority = 2,
    category = null,
    pool = null,
    useCrowdScale = true,
  }) {
    if (!AudioEngine.isReady()) return false;
    const isEnemy = pool === 'enemy' || (category && category.startsWith('enemy_'));
    const effPool = pool || (isEnemy ? 'enemy' : 'general');
    const release = AudioEngine.acquireIsolatedVoice(effPool, priority, duration + 0.04, category);
    if (!release) return false;

    const ctx = AudioEngine.ctx;
    const t = startTime !== null ? Math.max(ctx.currentTime, startTime) : ctx.currentTime;
    const dur = Math.max(0.025, duration);
    const atk = Math.max(0.002, Math.min(dur * 0.4, attack));
    const crowd = useCrowdScale ? AudioEngine.getCrowdScale(bus === 'primary' || bus === 'boom' || bus === 'master') : 1.0;
    const f0 = Math.max(40, Math.min(TONAL_MAX_HZ, freq));

    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    car.type = 'sine';
    mod.type = 'sine';
    safeSetValue(car.frequency, f0, t);
    safeSetValue(mod.frequency, safeFloor(f0 * ratio), t);
    safeSetValue(modGain.gain, safeFloor(f0 * modDepth), t);
    safeExpRamp(modGain.gain, Math.max(1, f0 * 0.06), t + dur * 0.8);

    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, safeFloor(gain * crowd), t + atk);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    mod.connect(modGain);
    modGain.connect(car.frequency);
    car.connect(env);

    let panner = null;
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      env.connect(panner);
      panner.connect(this._getTargetBus(bus));
    } else {
      env.connect(this._getTargetBus(bus));
    }

    car.onended = () => {
      disconnectSafe(car);
      disconnectSafe(mod);
      disconnectSafe(modGain);
      disconnectSafe(env);
      disconnectSafe(panner);
      release();
    };
    mod.start(t);
    car.start(t);
    mod.stop(t + dur + 0.015);
    car.stop(t + dur + 0.015);
    return true;
  }

  // Core noise burst primitive (randomized offset prevents comb-filtering!)
  _playNoise({
    noiseType = 'pink',
    filterType = 'bandpass',
    filterFreq = 1200,
    filterEndFreq = null,
    filterQ = 1.0,
    preHighpassHz = null,
    gain = 0.22,
    attack = 0.004,
    duration = 0.2,
    startTime = null,
    bus = 'primary',
    pan = 0,
    openSkySend = 0,
    priority = 2,
    category = null,
    pool = null,
    useCrowdScale = true,
  }) {
    if (!AudioEngine.isReady()) return false;
    const ns = AudioEngine.getNoiseSource(noiseType);
    if (!ns) return false;
    const isEnemy = pool === 'enemy' || (category && category.startsWith('enemy_'));
    const effPool = pool || (isEnemy ? 'enemy' : 'general');
    const release = AudioEngine.acquireIsolatedVoice(effPool, priority, duration + 0.04, category);
    if (!release) return false;

    const ctx = AudioEngine.ctx;
    const t = startTime !== null ? Math.max(ctx.currentTime, startTime) : ctx.currentTime;
    const dur = Math.max(0.02, duration);
    const atk = Math.max(0.0015, Math.min(dur * 0.45, attack));
    const crowd = useCrowdScale ? AudioEngine.getCrowdScale(bus === 'primary' || bus === 'boom' || bus === 'master') : 1.0;

    let head = ns.src;
    let preHP = null;
    if (preHighpassHz !== null && preHighpassHz > 0) {
      preHP = ctx.createBiquadFilter();
      preHP.type = 'highpass';
      preHP.Q.value = 0.7;
      safeSetValue(preHP.frequency, safeFloor(preHighpassHz), t);
      head.connect(preHP);
      head = preHP;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = filterQ;
    safeSetValue(filter.frequency, safeFloor(filterFreq), t);
    if (filterEndFreq !== null) {
      safeExpRamp(filter.frequency, safeFloor(filterEndFreq), t + dur);
    }

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, safeFloor(gain * crowd), t + atk);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    head.connect(filter);
    filter.connect(env);

    let out = env;
    let panner = null;
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      env.connect(panner);
      out = panner;
    }
    out.connect(this._getTargetBus(bus));

    // Patch 5D: Optional Open-Sky Distant Thunder send (aerial boom layers ONLY!)
    let skySendGain = null;
    if (openSkySend > 0 && AudioEngine.nodes.openSkyRumbleSend) {
      skySendGain = ctx.createGain();
      skySendGain.gain.value = openSkySend;
      out.connect(skySendGain);
      skySendGain.connect(AudioEngine.nodes.openSkyRumbleSend);
    }

    ns.src.onended = () => {
      disconnectSafe(ns.src);
      disconnectSafe(preHP);
      disconnectSafe(filter);
      disconnectSafe(env);
      disconnectSafe(panner);
      disconnectSafe(skySendGain);
      release();
    };
    ns.src.start(t, ns.offset, dur + 0.015);
    ns.src.stop(t + dur + 0.015);
    return true;
  }

  // Patch 5F: Pre-baked stereo Firework DSP Bank playback primitive!
  // Zero per-frame allocation, organic playbackRate variation, direct clean punch routing.
  _playBankSample({
    bankName,
    variant = -1,
    gain = 0.88,
    playbackRate = 1.0,
    startTime = null,
    bus = 'primary',
    pan = 0,
    filterType = null,
    filterFreq = 4000,
    filterEndFreq = null,
    filterQ = 0.7,
    priority = 1,
    category = null,
    pool = null,
    useCrowdScale = false,
    maxDuration = null,
  }) {
    if (!AudioEngine.isReady()) return false;
    const entry = AudioEngine.getBankSource(bankName, variant);
    if (!entry) return false;

    const rate = Math.max(0.4, Math.min(2.2, Number.isFinite(playbackRate) ? playbackRate : 1.0));
    const bufDur = (entry.buffer.duration || (entry.buffer.length / (entry.buffer.sampleRate || 44100))) / rate;
    const playDur = maxDuration !== null ? Math.min(bufDur, Math.max(0.05, maxDuration)) : bufDur;

    const effPool = pool || (bus === 'boom' ? 'boom' : bus === 'secondary' ? 'secondary' : 'general');
    const release = AudioEngine.acquireIsolatedVoice(effPool, priority, playDur + 0.04, category);
    if (!release) {
      disconnectSafe(entry.src);
      return false;
    }

    const ctx = AudioEngine.ctx;
    const t = startTime !== null ? Math.max(ctx.currentTime, startTime) : ctx.currentTime;
    const crowd = useCrowdScale ? AudioEngine.getCrowdScale(bus === 'primary' || bus === 'boom') : 1.0;
    const peak = safeFloor(gain * crowd);

    if (entry.src.playbackRate) {
      if (typeof entry.src.playbackRate.setValueAtTime === 'function') {
        entry.src.playbackRate.setValueAtTime(rate, t);
      } else {
        entry.src.playbackRate.value = rate;
      }
    }

    let head = entry.src;
    let filter = null;
    if (filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.value = filterQ;
      safeSetValue(filter.frequency, safeFloor(filterFreq), t);
      if (filterEndFreq !== null) {
        safeExpRamp(filter.frequency, safeFloor(filterEndFreq), t + playDur);
      }
      head.connect(filter);
      head = filter;
    }

    const env = ctx.createGain();
    safeSetValue(env.gain, peak, t);
    if (maxDuration !== null && maxDuration < bufDur) {
      const fadeStart = Math.max(t + 0.02, t + playDur - 0.045);
      safeSetValue(env.gain, peak, fadeStart);
      safeExpRamp(env.gain, SAFE_FLOOR, t + playDur);
    }
    head.connect(env);

    let out = env;
    let panner = null;
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      env.connect(panner);
      out = panner;
    }
    out.connect(this._getTargetBus(bus));

    entry.src.onended = () => {
      disconnectSafe(entry.src);
      disconnectSafe(filter);
      disconnectSafe(env);
      disconnectSafe(panner);
      release();
    };
    entry.src.start(t);
    entry.src.stop(t + playDur + 0.025);
    return true;
  }

  // =========================================================================
  // 1. THE 3 BASE MAGICS — Authentic Festival Launches (Patch 5F Stereo Bank)
  // =========================================================================
  playPrimaryCast(magicId, worldX, coreColorId = 'red', volleyCount = 1) {
    if (!AudioEngine.isReady()) return;
    const pan = AudioEngine.computePan(worldX);
    const t = AudioEngine.ctx.currentTime;

    if (magicId === 'skyrocket') {
      // Crisp pressurized propellant burst + occasional super-discreet soft whistle (<= 0.06, <= 1350 Hz)
      this._playNoise({
        noiseType: 'pink', filterType: 'lowpass', filterFreq: 1850, filterEndFreq: 680, filterQ: 0.72,
        gain: 0.46, attack: 0.002, duration: 0.042, startTime: t, bus: 'primary', pan, priority: 1, category: 'cast_primary',
      });
      this._playNoise({
        noiseType: 'pink', filterType: 'bandpass', filterFreq: 860, filterEndFreq: 1950, filterQ: 1.05,
        gain: 0.50, attack: 0.005, duration: 0.165, startTime: t, bus: 'primary', pan, priority: 1,
      });
      this.playRocketWhistle({ mode: 'skyrocket', worldX, pan, startTime: t });
      return;
    }

    if (magicId === 'romancandle') {
      // Snappy higher-pitched mortarTube "THOOM-POP!" staggered across multi-bolt volleys!
      this._romanShotCount = (this._romanShotCount || 0) + 1;
      const count = Math.max(1, Math.min(5, volleyCount | 0));
      for (let i = 0; i < count; i++) {
        const dt = i * 0.038;
        const scale = i === 0 ? 0.72 : 0.52;
        this._playBankSample({
          bankName: 'mortarTube',
          gain: scale,
          playbackRate: randRate(1.28, 1.42),
          startTime: t + dt,
          bus: 'boom',
          pan,
          priority: i === 0 ? 1 : 2,
          category: i === 0 ? 'cast_primary' : null,
          useCrowdScale: false,
        });
      }
      return;
    }

    // Mortar Grimoire: Deep, resonant mortarTube cannon launch + soft subtle arcing whistle (0.06 gain)!
    this._playBankSample({
      bankName: 'mortarTube',
      gain: 0.90,
      playbackRate: randRate(0.85, 0.95),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 1,
      category: 'cast_primary',
      useCrowdScale: false,
    });
    this.playRocketWhistle({ mode: 'mortar', worldX, pan, startTime: t + 0.03 });
    AudioEngine.duckMusic(0.76, 0.150);
  }

  // =========================================================================
  // 1B. DISCREET, SOFT, PLEASANT FIREWORK WHISTLE TEXTURE (Patch 5E/5F)
  // =========================================================================
  // Strictly unsaturated (routed to sfxProcsBus, bypasses WaveShaper!), P2 priority,
  // <= 1350 Hz peak ceiling, <= 0.060 oscillator gain, 0.032 airy jet, 20ms soft fade-in!
  playRocketWhistle(opts = {}) {
    if (!AudioEngine.isReady()) return false;
    const cfg = typeof opts === 'string' ? { mode: opts } : (opts || {});
    const mode = cfg.mode || 'skyrocket';
    const ctx = AudioEngine.ctx;
    const now = ctx.currentTime;
    const t = cfg.startTime !== undefined ? Math.max(now, cfg.startTime) : now;
    const pan = cfg.pan !== undefined ? cfg.pan : AudioEngine.computePan(cfg.worldX);

    if (mode === 'skyrocket') {
      if (t - this._lastSkyrocketWhistleTime < WHISTLE_SKYROCKET_COOLDOWN) {
        return false; // Discreet cadence: at most once every 0.85s while firing rapidly
      }
      this._lastSkyrocketWhistleTime = t;
      const jitter = 0.96 + Math.random() * 0.07;
      return this._playSingleWhistle({
        fStart: 580 * jitter,
        fPeak: Math.min(WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ, 1260 * jitter),
        fEnd: Math.min(WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ, 1140 * jitter),
        duration: 0.24,
        peakAt: 0.72,
        gain: 0.052,
        flutterHz: 18 + Math.random() * 5,
        flutterDepth: 14 + Math.random() * 4,
        startTime: t,
        pan,
        priority: 2,
      });
    }

    if (mode === 'mortar') {
      if (t - this._lastMortarWhistleTime < WHISTLE_MORTAR_COOLDOWN) {
        return false;
      }
      this._lastMortarWhistleTime = t;
      const jitter = 0.97 + Math.random() * 0.05;
      return this._playSingleWhistle({
        fStart: 540 * jitter,
        fPeak: Math.min(WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ, 1160 * jitter),
        fEnd: 680 * jitter,
        duration: 0.34,
        peakAt: 0.42,
        gain: 0.060,
        flutterHz: 18 + Math.random() * 5,
        flutterDepth: 14 + Math.random() * 4,
        startTime: t,
        pan,
        priority: 2,
      });
    }

    if (mode === 'chorus') {
      if (!cfg.bypassCooldown && t - this._lastChorusWhistleTime < 0.50) {
        return false;
      }
      this._lastChorusWhistleTime = t;
      const count = Math.max(2, Math.min(3, cfg.count || 3));
      let spawned = 0;
      let offset = 0;
      for (let i = 0; i < count; i++) {
        const fStart = 540 + Math.random() * 140;
        const fPeak = Math.min(WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ, 1060 + Math.random() * 230);
        const fEnd = Math.min(WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ, Math.max(660, fPeak * 0.72));
        const wPan = count === 1 ? pan : -0.45 + (i / (count - 1)) * 0.90;
        const ok = this._playSingleWhistle({
          fStart,
          fPeak,
          fEnd,
          duration: 0.28 + Math.random() * 0.08,
          peakAt: 0.54,
          gain: 0.056,
          flutterHz: 16 + Math.random() * 6,
          flutterDepth: 14 + Math.random() * 4,
          startTime: t + offset,
          pan: wPan,
          priority: 2,
        });
        if (ok) spawned++;
        offset += 0.070 + Math.random() * 0.040;
      }
      return spawned > 0;
    }

    return false;
  }

  // Internal soft pyrotechnic whistle primitive (Patch 5E):
  // Clean sine (<= 0.075 gain) + gentle Q=2.8 pinkNoise air-jet (0.04 gain)
  // + light ±18 Hz flutter LFO, 20ms soft fade-in, strictly <= 1400 Hz,
  // routed DIRECTLY to unsaturated sfxProcsBus (bypasses WaveShaper!),
  // strictly P2 priority, counts as 1 single voice!
  _playSingleWhistle({
    fStart = 580,
    fPeak = 1280,
    fEnd = 1180,
    duration = 0.24,
    peakAt = 0.65,
    gain = 0.055,
    flutterHz = 20,
    flutterDepth = 16,
    startTime = null,
    pan = 0,
  }) {
    if (!AudioEngine.isReady()) return false;
    if (this._activeWhistles >= WHISTLE_MAX_CONCURRENT) return false;
    const ns = AudioEngine.getNoiseSource('pink');
    // Strictly priority P2 — never P0 or P1 — counts as exactly 1 voice!
    const release = AudioEngine.acquireVoice(2, duration + 0.05);
    if (!release) return false;
    this._activeWhistles++;

    const ctx = AudioEngine.ctx;
    const t = startTime !== null ? Math.max(ctx.currentTime, startTime) : ctx.currentTime;
    const dur = Math.max(0.08, duration);
    const tPeak = t + dur * Math.max(0.18, Math.min(0.86, peakAt));
    const tEnd = t + dur;
    const atk = Math.min(dur * 0.35, 0.020); // Gentle 20ms soft fade-in attack
    const crowd = AudioEngine.getCrowdScale(false);

    const maxBaseHz = WHISTLE_MAX_HZ - WHISTLE_FLUTTER_MAX_HZ; // Guarantees freq + flutter <= 1400 Hz
    const fs = Math.min(maxBaseHz, Math.max(220, safeFloor(fStart)));
    const fp = Math.min(maxBaseHz, Math.max(220, safeFloor(fPeak)));
    const fe = Math.min(maxBaseHz, Math.max(220, safeFloor(fEnd)));
    const clampedGain = Math.min(WHISTLE_MAX_GAIN, safeFloor(gain));
    const oscPeak = Math.min(WHISTLE_MAX_GAIN, safeFloor(clampedGain * crowd));
    const jetPeak = Math.min(WHISTLE_JET_GAIN, safeFloor(WHISTLE_JET_GAIN * crowd));

    // Soft pure sine whistle voice (NO 2x harmonic screech!)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    safeSetValue(osc.frequency, fs, t);
    safeExpRamp(osc.frequency, fp, tPeak);
    safeExpRamp(osc.frequency, fe, tEnd);

    // Light ±18 Hz flutter LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    safeSetValue(lfo.frequency, Math.max(12, Math.min(28, flutterHz)), t);
    safeSetValue(lfoGain.gain, Math.max(0, Math.min(WHISTLE_FLUTTER_MAX_HZ, flutterDepth)), t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const toneEnv = ctx.createGain();
    safeSetValue(toneEnv.gain, SAFE_FLOOR, t);
    safeExpRamp(toneEnv.gain, oscPeak, t + atk);
    safeExpRamp(toneEnv.gain, safeFloor(oscPeak * 0.85), tPeak);
    safeExpRamp(toneEnv.gain, SAFE_FLOOR, tEnd);

    // Bypass punch saturator! Route strictly to clean unsaturated sfxProcsBus!
    let panner = null;
    let dest = this._getTargetBus('proc');
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      panner.connect(dest);
      dest = panner;
    }

    osc.connect(toneEnv);
    toneEnv.connect(dest);

    // Soft airy pinkNoise jet tracking the whistle contour (gentle Q = 2.8, 0.04 gain)
    let jetFilter = null;
    let jetEnv = null;
    if (ns) {
      jetFilter = ctx.createBiquadFilter();
      jetFilter.type = 'bandpass';
      jetFilter.Q.value = 2.8;
      safeSetValue(jetFilter.frequency, fs, t);
      safeExpRamp(jetFilter.frequency, fp, tPeak);
      safeExpRamp(jetFilter.frequency, fe, tEnd);
      lfoGain.connect(jetFilter.frequency);

      jetEnv = ctx.createGain();
      safeSetValue(jetEnv.gain, SAFE_FLOOR, t);
      safeExpRamp(jetEnv.gain, jetPeak, t + atk);
      safeExpRamp(jetEnv.gain, SAFE_FLOOR, tEnd);

      ns.src.connect(jetFilter);
      jetFilter.connect(jetEnv);
      jetEnv.connect(dest);
    }

    let cleaned = false;
    osc.onended = () => {
      if (cleaned) return;
      cleaned = true;
      this._activeWhistles = Math.max(0, this._activeWhistles - 1);
      disconnectSafe(osc);
      disconnectSafe(lfo);
      disconnectSafe(lfoGain);
      disconnectSafe(toneEnv);
      if (ns) disconnectSafe(ns.src);
      disconnectSafe(jetFilter);
      disconnectSafe(jetEnv);
      disconnectSafe(panner);
      release();
    };

    lfo.start(t);
    osc.start(t);
    if (ns) {
      ns.src.start(t, ns.offset, dur + 0.02);
      ns.src.stop(t + dur + 0.02);
    }
    lfo.stop(t + dur + 0.02);
    osc.stop(t + dur + 0.02);
    return true;
  }

  // =========================================================================
  // 2. FESTIVAL-GRADE STEREO AERIAL FIREWORK DETONATIONS (Patch 5G Clean Tails)
  // =========================================================================
  playDetonation(opts = {}) {
    return this.playFireworkBurst(opts);
  }

  // Patch 5H: Ultra-soft clean harmonic glint — 2 tiny warm pentatonic sine notes
  // (0.06-0.08 gain, 10ms soft attack, fading smoothly in 180ms) — ZERO hiss!
  _playStarryShimmer({
    startTime,
    pan = 0,
    coreId = null,
    ringId = null,
    sparksId = null,
    isSub = false,
    isHeavy = false,
  } = {}) {
    if (!AudioEngine.isReady()) return;
    const t = startTime;
    const deg = (this._procCounter++) % 5;
    const coreFam = classifyColorFamily(coreId);
    const accentFam = sparksId ? classifyColorFamily(sparksId) : ringId ? classifyColorFamily(ringId) : coreFam;

    const baseOct = coreFam === 'cool' ? 1 : 0;
    const f1 = Math.min(1180, MusicConductor.getSafeSfxFrequency(deg, baseOct));
    const gain1 = isSub ? 0.055 : isHeavy ? 0.078 : 0.068;

    this._playTone({
      freq: f1,
      endFreq: Math.max(180, f1 * 0.97),
      type: 'sine',
      gain: gain1,
      attack: 0.010,
      duration: 0.18,
      startTime: t + 0.045,
      bus: 'ui',
      pan,
      filterType: 'lowpass',
      filterFreq: coreFam === 'warm' ? 1850 : 2200,
      priority: isSub ? 3 : 2,
      useCrowdScale: true,
    });

    if (isSub) return;

    const deg2 = (ringId || sparksId) ? deg + 2 : deg + 3;
    const f2 = Math.min(1320, MusicConductor.getSafeSfxFrequency(deg2, 1));
    const gain2 = isHeavy ? 0.072 : 0.062;

    this._playTone({
      freq: f2,
      type: 'sine',
      gain: gain2,
      attack: 0.010,
      duration: 0.18,
      startTime: t + 0.095,
      bus: 'ui',
      pan: pan * 0.85,
      filterType: 'lowpass',
      filterFreq: accentFam === 'warm' ? 1950 : 2300,
      priority: 3,
      useCrowdScale: true,
    });
  }

  playFireworkBurst({
    worldX,
    magicKind = 'skyrocket',
    coreId = null,
    ringId = null,
    sparksId = null,
    isSub = false,
    isOverclocked = false,
    isCrit = false,
    isBoss = false,
  } = {}) {
    if (!AudioEngine.isReady()) return;
    const t = this.getScheduledTime(isSub);
    const pan = AudioEngine.computePan(worldX);
    const isMortar = magicKind === 'mortar';
    const isRoman = magicKind === 'romancandle';
    const isHeavy = isMortar || isCrit || isBoss;

    // Patch 5I: Protected Primary Explosion Boom (sfxBoomBus 1.38x, EXEMPT from densityScale!)
    // + Crisp Secondary/Split Explosions (sfxSecondaryBoomBus, 180 Hz HPF, max 4 voices!)
    if (isSub) {
      return this.playSecondaryBurst(worldX, magicKind);
    } else if (isHeavy) {
      // Tier 3: Heavy / Showstopper (Mortar, Criticals, Boss)
      this._playBankSample({
        bankName: 'aerialShellHeavy',
        gain: Math.min(1.10, 1.05 * (isOverclocked ? 1.04 : 1.0)),
        playbackRate: randRate(0.93, 1.05),
        startTime: t,
        bus: 'boom',
        pan: isMortar ? 0 : pan * 0.5,
        priority: 1,
        useCrowdScale: false,
      });
      if (isCrit || isBoss) {
        this._playBankSample({
          bankName: 'titaniumSalute',
          gain: 0.82,
          playbackRate: randRate(0.95, 1.05),
          startTime: t,
          bus: 'boom',
          pan: 0,
          priority: 1,
          useCrowdScale: false,
        });
      }
      // Barely-there warm golden waterfall glow ONLY on Mortar shells (filtered < 1800 Hz!)
      if (isMortar) {
        this._playBankSample({
          bankName: 'brocadeSizzle',
          gain: 0.075,
          playbackRate: randRate(0.94, 1.04),
          startTime: t + 0.09,
          bus: 'proc',
          pan: pan * 0.7,
          filterType: 'lowpass',
          filterFreq: 1650,
          filterQ: 0.7,
          priority: 3,
          useCrowdScale: true,
        });
      }
      // Bold chest-thump sidechain duck (-6.0 dB, 230ms recovery!)
      AudioEngine.duckMusic(0.50, 0.230);
    } else {
      // Tier 2: Medium / Primary (Skyrocket, Roman Candle main, Airburst, Saturn Ring, Starburst)
      this._playBankSample({
        bankName: 'aerialShellMed',
        gain: Math.min(1.04, (isRoman ? 0.88 : 0.96) * (isOverclocked ? 1.06 : 1.0)),
        playbackRate: isRoman ? randRate(1.00, 1.10) : randRate(0.94, 1.05),
        startTime: t,
        bus: 'boom',
        pan,
        priority: 1,
        useCrowdScale: false,
      });
      // Crisp sidechain duck (-2.6 dB, 140ms recovery!)
      AudioEngine.duckMusic(0.74, 0.140);
    }

    // Lush, velvety starry shimmer tinted by active CORE / RING / SPARKS color (ZERO static!)
    this._playStarryShimmer({
      startTime: t,
      pan,
      coreId,
      ringId,
      sparksId,
      isSub,
      isHeavy,
    });
  }

  // Patch 5I: Crisp Secondary & Split Projectile Explosions (sfxSecondaryBoomBus, 180 Hz HPF!)
  // Snappy rapid-fire cascade of smaller aerial festival pops (max 4 concurrent, minGap 0.055s)
  playSecondaryBurst(worldX, kind = 'crossette') {
    if (!AudioEngine.isReady()) return false;
    const now = AudioEngine.ctx.currentTime;
    const minGap = 0.055;
    let startTime = now;
    if (now - this._lastSecondaryBurstTime < minGap) {
      return false;
    }
    this._lastSecondaryBurstTime = startTime;
    const pan = AudioEngine.computePan(worldX);

    let rate = randRate(1.28, 1.48);
    let gain = 0.56;
    let maxDur = 0.28;
    if (kind === 'pierce') {
      rate = randRate(1.42, 1.55);
      gain = 0.50;
      maxDur = 0.26;
    } else if (kind === 'shard') {
      rate = randRate(1.40, 1.55);
      gain = 0.52;
      maxDur = 0.26;
    } else if (kind === 'bottle_rocket' || kind === 'ceremonial_rocket') {
      rate = randRate(1.25, 1.38);
      gain = 0.62;
      maxDur = 0.32;
    } else if (kind === 'rear_exhaust') {
      rate = randRate(1.25, 1.40);
      gain = 0.58;
      maxDur = 0.30;
    } else if (kind === 'roman_fountain') {
      rate = randRate(1.34, 1.52);
      gain = 0.52;
      maxDur = 0.27;
    } else if (kind === 'split_volley') {
      rate = randRate(1.30, 1.46);
      gain = 0.58;
      maxDur = 0.29;
    }

    return this._playBankSample({
      bankName: 'aerialShellMed',
      gain,
      playbackRate: rate,
      startTime,
      bus: 'secondary',
      pool: 'secondary',
      pan,
      maxDuration: maxDur,
      priority: 2,
      category: 'secondary_boom',
      useCrowdScale: false,
    });
  }

  // =========================================================================
  // 3. ALL 8 SHAPE SIGNATURES (Patch 5G Clean Silky Tails!)
  // =========================================================================
  playShape(shapeId, worldX) {
    if (!AudioEngine.isReady()) return;
    const t = this.getScheduledTime(true);
    const pan = AudioEngine.computePan(worldX);
    const deg = (this._procCounter++) % 5;

    switch (shapeId) {
      case 'chrysanthemum':
        // Barely-there warm brocadeSizzle glow (-55% Patch 5H, LP < 1800 Hz!)
        this._playBankSample({
          bankName: 'brocadeSizzle',
          gain: 0.075,
          playbackRate: randRate(0.95, 1.06),
          startTime: t + 0.05,
          bus: 'proc',
          pan,
          filterType: 'lowpass',
          filterFreq: 1650,
          filterQ: 0.7,
          priority: 2,
          category: 'burst_proc',
        });
        break;
      case 'weeping_willow':
        // Graceful ultra-soft brocadeSizzle waterfall glow (-55% Patch 5H, LP < 1800 Hz!)
        this._playBankSample({
          bankName: 'brocadeSizzle',
          gain: 0.085,
          playbackRate: randRate(0.88, 1.00),
          startTime: t + 0.06,
          bus: 'proc',
          pan,
          filterType: 'lowpass',
          filterFreq: 1600,
          filterQ: 0.7,
          priority: 2,
          category: 'crackle_pop',
        });
        break;
      case 'crossette':
        // Clean snappy aerial split pop on isolated secondary bus!
        this.playSecondaryBurst(worldX, 'crossette');
        this._playStarryShimmer({
          startTime: t + 0.04,
          pan,
          isSub: true,
        });
        break;
      case 'starburst': {
        const f = Math.min(1380, MusicConductor.getSafeSfxFrequency(deg + 2, 1));
        this._playTone({
          freq: f, endFreq: Math.max(240, f * 0.55), type: 'triangle',
          gain: 0.16, attack: 0.010, duration: 0.22, startTime: t, bus: 'ui', pan,
          filterType: 'lowpass', filterFreq: 2100, filterEndFreq: 860, priority: 2, category: 'burst_proc',
        });
        break;
      }
      case 'crackle_cluster': {
        // Exclusive soft festive pops (rate-limited >= 0.22s, 0.19 gain, BP 1300-2400 Hz!)
        const now = AudioEngine.ctx.currentTime;
        if (now - this._lastCrackleClusterTime < 0.22) break;
        this._lastCrackleClusterTime = now;
        this._playBankSample({
          bankName: 'dragonEggCrackle',
          gain: 0.19,
          playbackRate: randRate(0.94, 1.06),
          startTime: t + 0.04,
          bus: 'proc',
          pan,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterQ: 0.9,
          priority: 2,
          category: 'crackle_pop',
        });
        break;
      }
      case 'saturn_ring':
        this._playNoise({
          noiseType: 'pink', filterType: 'bandpass', filterFreq: 480, filterEndFreq: 1550, filterQ: 1.8,
          gain: 0.22, attack: 0.016, duration: 0.28, startTime: t, bus: 'proc', pan, priority: 2, category: 'burst_proc',
        });
        break;
      case 'roman_fountain':
        // Celebratory rounded dragonEggCrackle fountain (0.20 gain, BP 1300-2400 Hz) + warm glow
        this._playBankSample({
          bankName: 'dragonEggCrackle',
          gain: 0.20,
          playbackRate: randRate(0.98, 1.10),
          startTime: t + 0.03,
          bus: 'proc',
          pan,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterQ: 0.9,
          priority: 2,
          category: 'crackle_pop',
        });
        this._playBankSample({
          bankName: 'brocadeSizzle',
          gain: 0.070,
          playbackRate: randRate(1.00, 1.12),
          startTime: t + 0.08,
          bus: 'proc',
          pan,
          filterType: 'lowpass',
          filterFreq: 1650,
          filterQ: 0.7,
          maxDuration: 0.52,
          priority: 3,
        });
        break;
      case 'singularity_shell':
        // Reverse-suction pitch pull snapping into colossal heavy shell + salute implosion!
        this._playTone({
          freq: 360, endFreq: 95, type: 'sine', gain: 0.44, attack: 0.02, duration: 0.42,
          startTime: t, bus: 'proc', pan: 0, priority: 1,
        });
        this._playNoise({
          noiseType: 'brown', filterType: 'lowpass', filterFreq: 180, filterEndFreq: 950, filterQ: 1.6,
          gain: 0.40, attack: 0.24, duration: 0.42, startTime: t, bus: 'proc', pan: 0, priority: 2,
        });
        this._playBankSample({
          bankName: 'aerialShellHeavy',
          gain: 1.05,
          playbackRate: randRate(0.90, 0.98),
          startTime: t + 0.43,
          bus: 'boom',
          pan: 0,
          priority: 1,
          useCrowdScale: false,
        });
        this._playBankSample({
          bankName: 'titaniumSalute',
          gain: 0.72,
          playbackRate: randRate(0.94, 1.04),
          startTime: t + 0.43,
          bus: 'boom',
          pan: 0,
          priority: 1,
          useCrowdScale: false,
        });
        AudioEngine.duckMusic(0.50, 0.230);
        break;
      default:
        break;
    }
  }

  // =========================================================================
  // 4. PEGGLE COMBO ESCALATION (SPARKS PICKUPS & RoR2 PROC CHAINS)
  // =========================================================================
  playSparkPickup(worldX) {
    if (!AudioEngine.isReady()) return;
    // Crisp, subtle warm brass coin double-tap "ka-ching" (unmistakably shop money, never harsh!)
    const ctx = AudioEngine.ctx;
    const t = ctx.currentTime;
    const step = this._advanceCombo(t);
    const pitchRise = 1 + Math.min(0.14, step * 0.015);
    const pan = AudioEngine.computePan(worldX);

    // Tap 1: warm brass coin clink (~2100 Hz + subtle partial, 55ms decay)
    this._playTone({
      freq: 2100 * pitchRise, type: 'sine', gain: 0.18, attack: 0.002, duration: 0.055,
      startTime: t, bus: 'proc', pan, filterType: 'bandpass', filterFreq: 2200, filterQ: 1.2,
      priority: 2, category: 'pickup_spark', useCrowdScale: false,
    });
    this._playTone({
      freq: 2880 * pitchRise, type: 'triangle', gain: 0.06, attack: 0.002, duration: 0.042,
      startTime: t, bus: 'proc', pan, priority: 3, useCrowdScale: false,
    });

    // Tap 2 (+38ms): brighter "ching" partial (~3150 Hz, 65ms decay)
    this._playTone({
      freq: 3150 * pitchRise, type: 'sine', gain: 0.21, attack: 0.002, duration: 0.065,
      startTime: t + 0.038, bus: 'proc', pan, filterType: 'lowpass', filterFreq: 3800,
      priority: 2, useCrowdScale: false,
    });
    this._playTone({
      freq: 2100 * pitchRise * 1.25, type: 'sine', gain: 0.08, attack: 0.002, duration: 0.055,
      startTime: t + 0.038, bus: 'proc', pan, priority: 3, useCrowdScale: false,
    });
  }

  playProcChain(worldX, kind = 'lightning') {
    if (!AudioEngine.isReady()) return;
    const step = this._advanceCombo(AudioEngine.ctx.currentTime);
    const freq = Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(step, 1));
    const pan = AudioEngine.computePan(worldX);
    if (kind === 'lightning' || kind === 'tesla') {
      this._playFM({
        freq, ratio: 3.0, modDepth: 1.4, gain: 0.11, attack: 0.002, duration: 0.12,
        startTime: this.getScheduledTime(true), bus: 'proc', pan, priority: 2, category: 'burst_proc',
      });
    } else {
      this._playTone({
        freq, endFreq: Math.min(TONAL_MAX_HZ, freq * 1.25), type: 'triangle',
        gain: 0.10, attack: 0.003, duration: 0.13,
        startTime: this.getScheduledTime(true), bus: 'proc', pan, priority: 2, category: 'burst_proc',
      });
    }
  }

  // =========================================================================
  // 5. ALL 6 INTERACTIVE BIOME CUES
  // =========================================================================
  playLanternPop(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const f = Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency((this._procCounter++) % 5, 1));
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1400, filterQ: 1.2,
      gain: 0.18, duration: 0.12, bus: 'proc', pan, priority: 2,
    });
    this._playFM({ freq: f, ratio: 2.0, modDepth: 0.8, gain: 0.12, duration: 0.18, bus: 'proc', pan, priority: 2 });
  }

  playWaterZap(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const f1 = MusicConductor.getSafeSfxFrequency(0, 1);
    const f2 = MusicConductor.getSafeSfxFrequency(2, 1);
    this._playFM({ freq: f1, ratio: 3.0, modDepth: 1.8, gain: 0.13, duration: 0.24, bus: 'proc', pan, priority: 1 });
    this._playFM({ freq: f2, ratio: 2.5, modDepth: 1.5, gain: 0.11, duration: 0.22, bus: 'proc', pan, priority: 2 });
  }

  playBarrelExplosion(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const t = AudioEngine.ctx ? AudioEngine.ctx.currentTime : 0;
    this._playBankSample({
      bankName: 'aerialShellHeavy',
      gain: 1.05,
      playbackRate: randRate(0.93, 1.04),
      startTime: t,
      bus: 'boom',
      pan,
      priority: 1,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'titaniumSalute',
      gain: 0.82,
      playbackRate: randRate(0.96, 1.06),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 1,
      useCrowdScale: false,
    });
    this._playStarryShimmer({
      startTime: t,
      pan,
      coreId: 'orange',
      isHeavy: true,
    });
    AudioEngine.duckMusic(0.50, 0.230);
  }

  playCritImpact(worldX) {
    // Crisp titaniumSalute shockwave + warm harmonic flash for big Crits!
    const pan = AudioEngine.computePan(worldX);
    this._playBankSample({
      bankName: 'titaniumSalute',
      gain: 0.82,
      playbackRate: randRate(0.98, 1.10),
      bus: 'boom',
      pan: pan * 0.5,
      priority: 1,
      category: 'crit_impact',
      useCrowdScale: false,
    });
    const f = Math.min(820, MusicConductor.getSafeSfxFrequency(4, 1));
    this._playFM({
      freq: f, ratio: 2.0, modDepth: 0.75, gain: 0.16, attack: 0.004, duration: 0.16,
      bus: 'proc', pan, priority: 2,
    });
    AudioEngine.duckMusic(0.50, 0.230);
  }

  playBackfire(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const t = AudioEngine.ctx ? AudioEngine.ctx.currentTime : 0;
    this._playBankSample({
      bankName: 'aerialShellHeavy',
      gain: 1.02,
      playbackRate: randRate(0.94, 1.04),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'titaniumSalute',
      gain: 0.82,
      playbackRate: randRate(0.96, 1.06),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playFM({
      freq: Math.min(820, MusicConductor.getSafeSfxFrequency(4, 1)),
      ratio: 2.0, modDepth: 0.75, gain: 0.18, attack: 0.008, duration: 0.28,
      startTime: t + 0.02, bus: 'ui', pan, priority: 0, useCrowdScale: false,
    });
    AudioEngine.duckMusic(0.50, 0.230);
  }

  playOilIgnite(worldX) {
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 380, filterEndFreq: 1950, filterQ: 1.0,
      gain: 0.24, attack: 0.025, duration: 0.34, bus: 'proc', pan: AudioEngine.computePan(worldX), priority: 2,
    });
  }

  playPrismPing(worldX) {
    // Musical pentatonic crystal xylophone ping!
    const deg = (this._procCounter++) % 5;
    const f = Math.min(C6_MAX_HZ * 1.4, MusicConductor.getSafeSfxFrequency(deg, 2));
    this._playFM({
      freq: f, ratio: 3.0, modDepth: 0.45, gain: 0.14, attack: 0.002, duration: 0.26,
      bus: 'proc', pan: AudioEngine.computePan(worldX), priority: 2, category: 'burst_proc',
    });
  }

  playGaleWhoosh() {
    // Smooth frosty gale-wind rush (filtered pink noise, non-harsh LP 1350 Hz)
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 480, filterEndFreq: 1220, filterQ: 1.5,
      gain: 0.22, attack: 0.09, duration: 0.65, bus: 'primary', pan: 0, priority: 1,
    });
    this._playNoise({
      noiseType: 'brown', filterType: 'lowpass', filterFreq: 380, filterEndFreq: 680, filterQ: 0.7,
      gain: 0.16, attack: 0.10, duration: 0.60, bus: 'primary', pan: 0, priority: 2,
    });
  }

  playAbyssFall(worldX) {
    this._playTone({
      freq: 920, endFreq: 165, type: 'sine', gain: 0.16, attack: 0.01, duration: 0.44,
      bus: 'proc', pan: AudioEngine.computePan(worldX), priority: 2,
    });
  }

  playGrateFlare(worldX) {
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 540, filterEndFreq: 1600, filterQ: 1.2,
      gain: 0.15, attack: 0.015, duration: 0.24, bus: 'proc', pan: AudioEngine.computePan(worldX), priority: 2, category: 'burst_proc',
    });
  }

  playOvercharge() {
    // Triumphant golden chord (P0!)
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const degs = [0, 2, 4];
    for (let i = 0; i < degs.length; i++) {
      const f = Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(degs[i], 1));
      this._playFM({
        freq: f, ratio: 2.0, modDepth: 0.7, gain: 0.14, attack: 0.005, duration: 0.36,
        startTime: t + i * 0.032, bus: 'primary', pan: 0, priority: 0, useCrowdScale: false,
      });
    }
  }

  // =========================================================================
  // 6. COMPLETE ENEMY, ELITE, MINI-BOSS & 6 BIOME BOSS SFX SUITE (Patch 5H)
  // =========================================================================
  playEnemyWaveSpawn(waveNum = 1, worldX = undefined) {
    if (!this._allowCue('wave_spawn', 0.35)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = worldX !== undefined ? AudioEngine.computePan(worldX) : 0;
    const fStart = waveNum >= 2 ? 270 : 240;
    const fEnd = waveNum >= 2 ? 460 : 420;
    // Resonant arcane whoosh-swell (P1)
    this._playTone({
      freq: fStart, endFreq: fEnd, type: 'triangle', gain: 0.24, attack: 0.06, duration: 0.26,
      startTime: t, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 980, filterEndFreq: 1650,
      priority: 1, useCrowdScale: false,
    });
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 320, filterEndFreq: 960, filterQ: 1.4,
      gain: 0.16, attack: 0.07, duration: 0.26, startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return true;
  }

  playSlimeHop(worldX) {
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    // Soft wet/bouncy squelch-bloop: 160 -> 310 -> 190 Hz (90ms)
    const release = AudioEngine.acquireVoice(2, 0.14, 'enemy_slime');
    if (!release) return false;
    const ctx = AudioEngine.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    safeSetValue(osc.frequency, 160, t);
    safeExpRamp(osc.frequency, 310, t + 0.042);
    safeExpRamp(osc.frequency, 190, t + 0.090);
    const peak = safeFloor(0.16 * AudioEngine.getCrowdScale(false));
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, peak, t + 0.008);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.092);
    osc.connect(env);
    let panner = null;
    if (pan !== 0) {
      panner = AudioEngine.createPanner(pan);
      env.connect(panner);
      panner.connect(this._getTargetBus('proc'));
    } else {
      env.connect(this._getTargetBus('proc'));
    }
    osc.onended = () => {
      disconnectSafe(osc);
      disconnectSafe(env);
      disconnectSafe(panner);
      release();
    };
    osc.start(t);
    osc.stop(t + 0.11);
    return true;
  }

  playWispShot(worldX) {
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    // Crisp airy arcane bolt zap: 720 -> 380 Hz (75ms) + soft BP shimmer
    const ok = this._playTone({
      freq: 720, endFreq: 380, type: 'sine', gain: 0.14, attack: 0.004, duration: 0.075,
      startTime: t, bus: 'proc', pan, priority: 2, category: 'enemy_wisp',
    });
    if (!ok) return false;
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1450, filterEndFreq: 860, filterQ: 1.8,
      gain: 0.08, attack: 0.004, duration: 0.068, startTime: t, bus: 'proc', pan, priority: 3,
    });
    return true;
  }

  playBeetleTelegraph(worldX) {
    if (!this._allowCue('beetle_telegraph', 0.14)) return false;
    const pan = AudioEngine.computePan(worldX);
    // Unmistakable short carapace rev / rising warning trill: 220 -> 520 Hz (180ms, P1)
    return this._playTone({
      freq: 220, endFreq: 520, type: 'triangle', gain: 0.22, attack: 0.012, duration: 0.18,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 1200, filterEndFreq: 1650,
      priority: 1, useCrowdScale: false,
    });
  }

  playBeetleSlam(worldX, isWallSlam = false) {
    if (!AudioEngine.isReady()) return false;
    const pan = AudioEngine.computePan(worldX);
    // Heavy woody-chitin thump: 150 -> 58 Hz (110ms)
    const ok = this._playTone({
      freq: isWallSlam ? 150 : 138, endFreq: isWallSlam ? 52 : 58, type: 'triangle',
      gain: isWallSlam ? 0.28 : 0.20, attack: 0.004, duration: 0.11,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 540,
      priority: isWallSlam ? 1 : 2, category: 'enemy_beetle_slam',
    });
    if (ok && isWallSlam) {
      this._playNoise({
        noiseType: 'brown', filterType: 'lowpass', filterFreq: 420, filterQ: 0.8,
        gain: 0.20, attack: 0.003, duration: 0.12, bus: 'primary', pan, priority: 2,
      });
    }
    return ok;
  }

  playBomberImpRush(worldX) {
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    // Mischievous high chirp + brief soft fuse spark (minGap 0.30s)
    const ok = this._playTone({
      freq: 820, endFreq: 1120, type: 'sine', gain: 0.10, attack: 0.004, duration: 0.055,
      startTime: t, bus: 'proc', pan, priority: 3, category: 'enemy_bomber_rush',
    });
    if (!ok) return false;
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1520, filterQ: 1.6,
      gain: 0.06, attack: 0.005, duration: 0.085, startTime: t + 0.02, bus: 'proc', pan, priority: 3,
    });
    return true;
  }

  playImpDetonation(worldX) {
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    // Punchy mid-low enemy bomb pop: 210 -> 65 Hz + short filtered burst (P1, distinct from player fireworks!)
    const ok = this._playTone({
      freq: 210, endFreq: 65, type: 'triangle', gain: 0.34, attack: 0.004, duration: 0.17,
      startTime: t, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 680, priority: 1, useCrowdScale: false,
    });
    this._playNoise({
      noiseType: 'pink', filterType: 'lowpass', filterFreq: 1200, filterEndFreq: 260, filterQ: 0.85,
      gain: 0.26, attack: 0.004, duration: 0.155, startTime: t, bus: 'primary', pan, priority: 1,
    });
    return ok;
  }

  playSentinelCharge(worldX) {
    if (!this._allowCue('sentinel_charge', 0.18)) return false;
    const pan = AudioEngine.computePan(worldX);
    // Clean resonant arcane crystal hum: 380 -> 580 Hz (160ms, P1)
    return this._playTone({
      freq: 380, endFreq: 580, type: 'triangle', gain: 0.18, attack: 0.025, duration: 0.16,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 1550, priority: 1, useCrowdScale: false,
    });
  }

  playSentinelFire(worldX) {
    if (!AudioEngine.isReady()) return false;
    const pan = AudioEngine.computePan(worldX);
    // Tight rhythmic bolt pew-snap (minGap 0.12s)
    return this._playTone({
      freq: 660, endFreq: 280, type: 'sine', gain: 0.15, attack: 0.003, duration: 0.068,
      bus: 'proc', pan, priority: 2, category: 'enemy_sentinel_bolt',
    });
  }

  playWeaverMineDrop(worldX) {
    if (!AudioEngine.isReady()) return false;
    const pan = AudioEngine.computePan(worldX);
    // Crisp taut silky-crystal snap: 540 -> 320 Hz (65ms)
    return this._playTone({
      freq: 540, endFreq: 320, type: 'triangle', gain: 0.15, attack: 0.003, duration: 0.065,
      bus: 'proc', pan, filterType: 'lowpass', filterFreq: 1650, priority: 2, category: 'enemy_weaver_mine',
    });
  }

  playWeaverMineWarn(worldX) {
    if (!this._allowCue('weaver_warn', 0.14)) return false;
    const pan = AudioEngine.computePan(worldX);
    // Quick sharp warning tick: 880 Hz (45ms, P1)
    return this._playTone({
      freq: 880, endFreq: 860, type: 'sine', gain: 0.16, attack: 0.002, duration: 0.045,
      bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
  }

  playWeaverMinePop(worldX) {
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    const ok = this._playTone({
      freq: 260, endFreq: 92, type: 'triangle', gain: 0.26, attack: 0.003, duration: 0.135,
      startTime: t, bus: 'primary', pan, priority: 1,
    });
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 900, filterEndFreq: 260, filterQ: 1.1,
      gain: 0.18, attack: 0.003, duration: 0.11, startTime: t, bus: 'primary', pan, priority: 2,
    });
    return ok;
  }

  playEnemyHit(worldX, isCrit = false) {
    const pan = AudioEngine.computePan(worldX);
    // Short crisp organic thud-tick (pitched up on Crits, minGap 0.055s, P3, gain 0.14)
    return this._playTone({
      freq: isCrit ? 380 : 240,
      endFreq: isCrit ? 165 : 95,
      type: 'triangle',
      gain: 0.14,
      attack: 0.002,
      duration: isCrit ? 0.075 : 0.062,
      bus: 'proc',
      pan,
      filterType: 'lowpass',
      filterFreq: isCrit ? 1650 : 1150,
      priority: 3,
      category: 'enemy_hit',
    });
  }

  playEnemyDeath(worldX, archOrTier = 'slime', tierArg = undefined) {
    let arch = archOrTier || 'slime';
    let tier = tierArg;
    if (tier === undefined) {
      if (arch === 'common' || arch === 'elite' || arch === 'miniboss') {
        tier = arch;
        arch = 'slime';
      } else {
        tier = 'common';
      }
    }
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    const isMiniBoss = tier === 'miniboss';
    const isElite = tier === 'elite';
    const prio = isMiniBoss ? 1 : 2;
    const cat = isMiniBoss ? null : 'enemy_death';
    const fSafe = Math.min(920, MusicConductor.getSafeSfxFrequency((this._procCounter++) % 5, isMiniBoss ? 1 : 0));

    let ok = false;
    switch (arch) {
      case 'wisp':
        // Airy hollow puff-chime
        ok = this._playNoise({
          noiseType: 'pink', filterType: 'bandpass', filterFreq: 1120, filterEndFreq: 420, filterQ: 1.5,
          gain: isMiniBoss ? 0.30 : 0.24, duration: 0.15, startTime: t,
          bus: isMiniBoss ? 'primary' : 'proc', pan, priority: prio, category: cat,
        });
        if (ok) {
          this._playTone({
            freq: fSafe, endFreq: Math.max(180, fSafe * 0.72), type: 'sine', gain: 0.13,
            attack: 0.005, duration: 0.16, startTime: t, bus: 'proc', pan, priority: 3,
          });
        }
        break;
      case 'beetle':
        // Dry shell-crack thump: 340 -> 95 Hz
        ok = this._playTone({
          freq: 340, endFreq: 95, type: 'triangle', gain: isMiniBoss ? 0.30 : 0.27,
          attack: 0.003, duration: 0.11, startTime: t,
          bus: isMiniBoss ? 'primary' : 'proc', pan, filterType: 'lowpass', filterFreq: 1350,
          priority: prio, category: cat,
        });
        if (ok) {
          this._playNoise({
            noiseType: 'pink', filterType: 'lowpass', filterFreq: 1450, filterQ: 1.1,
            gain: 0.14, attack: 0.002, duration: 0.055, startTime: t, bus: 'proc', pan, priority: 3,
          });
        }
        break;
      case 'bomber_imp':
        // Brief fizzle-pop
        ok = this._playTone({
          freq: 290, endFreq: 90, type: 'sine', gain: 0.24, attack: 0.003, duration: 0.12,
          startTime: t, bus: isMiniBoss ? 'primary' : 'proc', pan, priority: prio, category: cat,
        });
        if (ok) {
          this._playNoise({
            noiseType: 'pink', filterType: 'bandpass', filterFreq: 1350, filterEndFreq: 380, filterQ: 1.2,
            gain: 0.16, attack: 0.003, duration: 0.11, startTime: t, bus: 'proc', pan, priority: 3,
          });
        }
        break;
      case 'sentinel':
      case 'weaver':
        // Crisp ceramic/crystal shatter chime tuned to MusicConductor.getSafeSfxFrequency!
        ok = this._playFM({
          freq: fSafe, ratio: 2.0, modDepth: 0.9, gain: isMiniBoss ? 0.26 : 0.22,
          attack: 0.003, duration: 0.19, startTime: t,
          bus: isMiniBoss ? 'primary' : 'proc', pan, priority: prio, category: cat,
        });
        if (ok) {
          this._playTone({
            freq: Math.min(1260, MusicConductor.getSafeSfxFrequency((this._procCounter) % 5, 1)),
            endFreq: fSafe, type: 'sine', gain: 0.11, attack: 0.004, duration: 0.15,
            startTime: t + 0.03, bus: 'ui', pan, priority: 3,
          });
        }
        break;
      case 'slime':
      default:
        // Juicy bubbly pop: 280 -> 110 Hz
        ok = this._playTone({
          freq: 280, endFreq: 110, type: 'sine', gain: isMiniBoss ? 0.30 : 0.26,
          attack: 0.003, duration: 0.125, startTime: t,
          bus: isMiniBoss ? 'primary' : 'proc', pan, priority: prio, category: cat,
        });
        break;
    }

    // Elite resonant metallic/arcane harmonic ring (P1)
    if (isElite) {
      this._playFM({
        freq: Math.min(820, MusicConductor.getSafeSfxFrequency(2, 1)),
        ratio: 2.0, modDepth: 0.85, gain: 0.16, attack: 0.006, duration: 0.28,
        startTime: t + 0.015, bus: 'primary', pan, priority: 1, useCrowdScale: false,
      });
    }

    // Mini-Boss dramatic deep gong-shatter (P1)
    if (isMiniBoss) {
      const root = Math.max(82, MusicConductor.getSafeSfxFrequency(0, -1));
      this._playFM({
        freq: root, ratio: 1.414, modDepth: 1.9, gain: 0.30, attack: 0.015, duration: 0.62,
        startTime: t, bus: 'primary', pan: 0, priority: 1, useCrowdScale: false,
      });
      this._playFM({
        freq: Math.min(920, MusicConductor.getSafeSfxFrequency(4, 1)),
        ratio: 2.0, modDepth: 0.8, gain: 0.18, attack: 0.008, duration: 0.34,
        startTime: t + 0.05, bus: 'ui', pan, priority: 1, useCrowdScale: false,
      });
    }
    return ok;
  }

  playMiniBossSpawn(worldX) {
    if (!this._allowCue('miniboss_spawn', 0.45)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    const root = Math.max(92, MusicConductor.getSafeSfxFrequency(0, -1));
    // Deep gong-shatter warning on Mini-Boss arrival (P1)
    this._playFM({
      freq: root, ratio: 1.414, modDepth: 1.8, gain: 0.28, attack: 0.02, duration: 0.56,
      startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    this._playTone({
      freq: MusicConductor.getSafeSfxFrequency(0, 0),
      endFreq: MusicConductor.getSafeSfxFrequency(4, 0),
      type: 'triangle', gain: 0.18, attack: 0.04, duration: 0.36,
      startTime: t + 0.06, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 1350,
      priority: 1, useCrowdScale: false,
    });
    return true;
  }

  playLootOrbDrop(worldX) {
    if (!this._allowCue('loot_orb_drop', 0.25)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    const f1 = Math.min(980, MusicConductor.getSafeSfxFrequency(2, 1));
    const f2 = Math.min(1180, MusicConductor.getSafeSfxFrequency(4, 1));
    // Bright shimmering beacon ping when Mini-Boss Loot Orb drops (P1)
    this._playFM({
      freq: f1, ratio: 2.0, modDepth: 0.5, gain: 0.17, attack: 0.008, duration: 0.30,
      startTime: t, bus: 'ui', pan, priority: 1, useCrowdScale: false,
    });
    this._playFM({
      freq: f2, ratio: 2.0, modDepth: 0.5, gain: 0.18, attack: 0.010, duration: 0.42,
      startTime: t + 0.09, bus: 'ui', pan, priority: 1, useCrowdScale: false,
    });
    return true;
  }

  // ---- 6 Biome Boss Signature Cues (P0 / P1) ----
  playBossLanternVolley(worldX) {
    if (!this._allowCue('boss_lantern_volley', 0.25)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 520, filterEndFreq: 1380, filterQ: 1.5,
      gain: 0.18, attack: 0.02, duration: 0.28, startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playFM({
      freq: Math.min(820, MusicConductor.getSafeSfxFrequency(3, 1)),
      ratio: 2.0, modDepth: 0.65, gain: 0.18, attack: 0.008, duration: 0.30,
      startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
  }

  playBossLanternSummon(worldX) {
    if (!this._allowCue('boss_lantern_summon', 0.35)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    return this._playFM({
      freq: Math.min(920, MusicConductor.getSafeSfxFrequency(4, 1)),
      ratio: 2.0, modDepth: 0.55, gain: 0.17, attack: 0.008, duration: 0.34,
      startTime: t, bus: 'ui', pan, priority: 1, useCrowdScale: false,
    });
  }

  playBossHydraSplash(worldX, isSurface = false) {
    if (!this._allowCue(isSurface ? 'boss_hydra_surface' : 'boss_hydra_dive', 0.22)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playNoise({
      noiseType: 'brown', filterType: 'lowpass',
      filterFreq: isSurface ? 320 : 920,
      filterEndFreq: isSurface ? 1150 : 240,
      filterQ: 0.9, gain: isSurface ? 0.32 : 0.26, attack: 0.02, duration: isSurface ? 0.36 : 0.30,
      startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playTone({
      freq: isSurface ? 92 : 165, endFreq: isSurface ? 185 : 62, type: 'triangle',
      gain: isSurface ? 0.26 : 0.22, attack: 0.015, duration: isSurface ? 0.32 : 0.24,
      startTime: t, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 560,
      priority: 1, useCrowdScale: false,
    });
  }

  playBossHydraZap(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const t = AudioEngine.ctx.currentTime;
    // Crisp electric SHORT-CIRCUIT! crack (P0)
    this._playFM({
      freq: Math.min(820, MusicConductor.getSafeSfxFrequency(1, 1)),
      ratio: 3.0, modDepth: 2.0, gain: 0.24, attack: 0.002, duration: 0.26,
      startTime: t, bus: 'primary', pan, priority: 0, useCrowdScale: false,
    });
    return this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1650, filterEndFreq: 680, filterQ: 1.3,
      gain: 0.20, attack: 0.002, duration: 0.14, startTime: t, bus: 'primary', pan, priority: 0, useCrowdScale: false,
    });
  }

  playBossFusewardenStep(worldX) {
    if (!this._allowCue('boss_fuse_step', 0.42)) return false;
    const pan = AudioEngine.computePan(worldX);
    return this._playTone({
      freq: 95, endFreq: 42, type: 'triangle', gain: 0.18, attack: 0.006, duration: 0.12,
      bus: 'proc', pan, filterType: 'lowpass', filterFreq: 280, priority: 2,
    });
  }

  playBossFusewardenSlam(worldX) {
    if (!this._allowCue('boss_fuse_slam', 0.25)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playTone({
      freq: 128, endFreq: 40, type: 'triangle', gain: 0.36, attack: 0.005, duration: 0.22,
      startTime: t, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 420, priority: 1, useCrowdScale: false,
    });
    return this._playNoise({
      noiseType: 'brown', filterType: 'lowpass', filterFreq: 520, filterEndFreq: 140, filterQ: 0.8,
      gain: 0.26, attack: 0.004, duration: 0.19, startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
  }

  playBossBarrelRoll(worldX) {
    if (!this._allowCue('boss_barrel_roll', 0.22)) return false;
    const pan = AudioEngine.computePan(worldX);
    // Wooden rolling barrel thud
    return this._playTone({
      freq: 190, endFreq: 82, type: 'triangle', gain: 0.24, attack: 0.004, duration: 0.13,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 680, priority: 1, useCrowdScale: false,
    });
  }

  playBossOilIgnite(worldX) {
    if (!this._allowCue('boss_oil_ignite', 0.28)) return false;
    const pan = AudioEngine.computePan(worldX);
    return this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 260, filterEndFreq: 1450, filterQ: 1.0,
      gain: 0.28, attack: 0.025, duration: 0.36, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
  }

  playBossArchonCharge(worldX) {
    if (!this._allowCue('boss_archon_charge', 0.28)) return false;
    const pan = AudioEngine.computePan(worldX);
    return this._playTone({
      freq: 420, endFreq: 760, type: 'triangle', gain: 0.18, attack: 0.04, duration: 0.40,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 1650, priority: 1, useCrowdScale: false,
    });
  }

  playBossArchonBeam(worldX) {
    if (!this._allowCue('boss_archon_beam', 0.25)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    const f = Math.min(920, MusicConductor.getSafeSfxFrequency(4, 1));
    this._playFM({
      freq: f, ratio: 2.0, modDepth: 1.1, gain: 0.22, attack: 0.010, duration: 0.34,
      startTime: t, bus: 'primary', pan, priority: 0, useCrowdScale: false,
    });
    return this._playTone({
      freq: 820, endFreq: 380, type: 'sine', gain: 0.16, attack: 0.01, duration: 0.30,
      startTime: t, bus: 'primary', pan, priority: 0, useCrowdScale: false,
    });
  }

  playBossArchonBlink(worldX) {
    if (!this._allowCue('boss_archon_blink', 0.22)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playTone({
      freq: 920, endFreq: 340, type: 'sine', gain: 0.16, attack: 0.006, duration: 0.16,
      startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1350, filterEndFreq: 520, filterQ: 1.6,
      gain: 0.12, attack: 0.006, duration: 0.15, startTime: t, bus: 'primary', pan, priority: 2,
    });
  }

  playBossRocSwoop(worldX) {
    if (!this._allowCue('boss_roc_swoop', 0.30)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 380, filterEndFreq: 1220, filterQ: 1.3,
      gain: 0.24, attack: 0.06, duration: 0.36, startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playTone({
      freq: 320, endFreq: 140, type: 'sine', gain: 0.14, attack: 0.02, duration: 0.28,
      startTime: t + 0.05, bus: 'primary', pan, priority: 2,
    });
  }

  playBossKilnRumble(worldX) {
    if (!this._allowCue('boss_kiln_rumble', 0.35)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playNoise({
      noiseType: 'brown', filterType: 'lowpass', filterFreq: 280, filterQ: 0.8,
      gain: 0.28, attack: 0.04, duration: 0.48, startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playTone({
      freq: 82, endFreq: 58, type: 'sawtooth', gain: 0.18, attack: 0.04, duration: 0.44,
      startTime: t, bus: 'primary', pan, filterType: 'lowpass', filterFreq: 220, priority: 1, useCrowdScale: false,
    });
  }

  playBossKilnMortar(worldX) {
    if (!this._allowCue('boss_kiln_mortar', 0.12)) return false;
    const pan = AudioEngine.computePan(worldX);
    return this._playTone({
      freq: 155, endFreq: 52, type: 'triangle', gain: 0.26, attack: 0.005, duration: 0.16,
      bus: 'primary', pan, filterType: 'lowpass', filterFreq: 520, priority: 1, useCrowdScale: false,
    });
  }

  playBossKilnImpEject(worldX) {
    if (!this._allowCue('boss_kiln_imp', 0.25)) return false;
    const t = AudioEngine.ctx.currentTime;
    const pan = AudioEngine.computePan(worldX);
    this._playTone({
      freq: 320, endFreq: 115, type: 'triangle', gain: 0.22, attack: 0.004, duration: 0.13,
      startTime: t, bus: 'primary', pan, priority: 1, useCrowdScale: false,
    });
    return this._playTone({
      freq: 760, endFreq: 1080, type: 'sine', gain: 0.12, attack: 0.004, duration: 0.08,
      startTime: t + 0.03, bus: 'proc', pan, priority: 2,
    });
  }

  playDash(worldX) {
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 720, filterEndFreq: 2600, filterQ: 1.4,
      gain: 0.40, attack: 0.006, duration: 0.18, bus: 'primary', pan: AudioEngine.computePan(worldX), priority: 1,
    });
  }

  playPlayerHurt() {
    // Patch 5I: Unmistakable P0 Immortal Player-Hurt Cue routed directly to masterIn!
    // Immune to densityScale, secondary caps, and enemy caps (gain 0.95)
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    // 1. Heavy body impact thump (185 -> 52 Hz)
    this._playTone({
      freq: 185, endFreq: 52, type: 'triangle', gain: 0.95, attack: 0.003, duration: 0.22,
      startTime: t, bus: 'master', pool: 'immortal', pan: 0,
      filterType: 'lowpass', filterFreq: 680, filterEndFreq: 160, priority: 0, useCrowdScale: false,
    });
    // 2. Sharp tactile armor/cloak crunch (pinkNoise BP 1100 Hz, 70ms)
    this._playNoise({
      noiseType: 'pink', filterType: 'bandpass', filterFreq: 1100, filterEndFreq: 420, filterQ: 1.0,
      gain: 0.72, attack: 0.002, duration: 0.070,
      startTime: t, bus: 'master', pool: 'immortal', pan: 0, priority: 0, useCrowdScale: false,
    });
    // 3. Brief tense dissonant warning pulse (minor-2nd stab 310 + 330 Hz decaying in 130ms)
    this._playTone({
      freq: 310, endFreq: 270, type: 'sawtooth', gain: 0.32, attack: 0.003, duration: 0.13,
      startTime: t, bus: 'master', pool: 'immortal', pan: 0,
      filterType: 'lowpass', filterFreq: 1200, priority: 0, useCrowdScale: false,
    });
    this._playTone({
      freq: 330, endFreq: 290, type: 'sawtooth', gain: 0.32, attack: 0.003, duration: 0.13,
      startTime: t, bus: 'master', pool: 'immortal', pan: 0,
      filterType: 'lowpass', filterFreq: 1200, priority: 0, useCrowdScale: false,
    });
    // Immediately duck BOTH music (to 0.38) AND sfxProcsBus for 190ms!
    AudioEngine.duckMusic(0.38, 0.19);
    AudioEngine.duckProcs(0.32, 0.19);
    return true;
  }

  playBarrierAbsorb() {
    // Lighter metallic amber clang when Cinder Brooch Barrier absorbs 100% of damage!
    if (!AudioEngine.isReady()) return false;
    const t = AudioEngine.ctx.currentTime;
    this._playFM({
      freq: 520, ratio: 2.75, modDepth: 1.1, gain: 0.24, attack: 0.002, duration: 0.16,
      startTime: t, bus: 'master', pool: 'immortal', pan: 0, priority: 0, useCrowdScale: false,
    });
    return true;
  }

  playShieldAbsorb() {
    const f = MusicConductor.getSafeSfxFrequency(2, 2);
    this._playFM({ freq: f, ratio: 3.0, modDepth: 0.9, gain: 0.28, duration: 0.28, bus: 'master', pool: 'immortal', priority: 0, useCrowdScale: false });
  }

  playExecute(worldX) {
    this._playTone({
      freq: 1650, endFreq: 420, type: 'sawtooth', gain: 0.18, attack: 0.002, duration: 0.16,
      bus: 'primary', pan: AudioEngine.computePan(worldX), filterType: 'highpass', filterFreq: 650, priority: 1,
    });
  }

  playShattered(worldX) {
    const pan = AudioEngine.computePan(worldX);
    const t = AudioEngine.ctx ? AudioEngine.ctx.currentTime : 0;
    // Thunderous clean ARMOR SHATTERED heavy shell + titanium salute + musical flash!
    this._playBankSample({
      bankName: 'aerialShellHeavy',
      gain: 1.04,
      playbackRate: randRate(0.93, 1.03),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'titaniumSalute',
      gain: 0.82,
      playbackRate: randRate(0.97, 1.06),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playFM({
      freq: Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(4, 2)),
      ratio: 3.0, modDepth: 0.65, gain: 0.16, attack: 0.008, duration: 0.28, bus: 'ui', pan, priority: 0, useCrowdScale: false,
    });
    AudioEngine.duckMusic(0.50, 0.230);
  }

  playVitalityPickup() {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const f1 = MusicConductor.getSafeSfxFrequency(0, 1);
    const f2 = MusicConductor.getSafeSfxFrequency(2, 1);
    this._playFM({ freq: f1, ratio: 2.0, modDepth: 0.4, gain: 0.13, duration: 0.20, startTime: t, bus: 'ui', priority: 1, useCrowdScale: false });
    this._playFM({ freq: f2, ratio: 2.0, modDepth: 0.4, gain: 0.14, duration: 0.28, startTime: t + 0.06, bus: 'ui', priority: 1, useCrowdScale: false });
  }

  playPortalOpen() {
    // Celebratory Room Cleared Mini-Salute: mortarTube -> aerialShellMed + brocadeSizzle + pentatonic chord!
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    this._playBankSample({
      bankName: 'mortarTube',
      gain: 0.82,
      playbackRate: randRate(0.96, 1.05),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'aerialShellMed',
      gain: 0.96,
      playbackRate: randRate(0.96, 1.06),
      startTime: t + 0.16,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'brocadeSizzle',
      gain: 0.088,
      playbackRate: randRate(0.96, 1.06),
      startTime: t + 0.24,
      bus: 'proc',
      pan: 0,
      filterType: 'lowpass',
      filterFreq: 1650,
      filterQ: 0.7,
      priority: 1,
    });
    const notes = [0, 2, 4, 5];
    for (let i = 0; i < notes.length; i++) {
      this._playFM({
        freq: Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(notes[i], 1)),
        ratio: 2.0, modDepth: 0.6, gain: 0.14, duration: 0.42, startTime: t + 0.18 + i * 0.065,
        bus: 'ui', priority: 0, useCrowdScale: false,
      });
    }
    AudioEngine.duckMusic(0.74, 0.140);
  }

  playTitleAmbientFirework(screenX = 320) {
    // Tasteful distant night-sky festival firework on Title Screen (unlocked & unmuted, ZERO ducking!)
    if (!AudioEngine.isReady()) return false;
    const s = AudioEngine.getSettings();
    if (s.muted || s.master <= 0 || s.sfx <= 0) return false;
    const norm = Math.max(-1, Math.min(1, ((Number.isFinite(screenX) ? screenX : 320) / 320) - 1));
    const pan = norm * 0.65;
    const t = AudioEngine.ctx.currentTime;
    this._playBankSample({
      bankName: 'aerialShellMed',
      gain: 0.28,
      playbackRate: randRate(0.90, 1.06),
      startTime: t,
      bus: 'primary',
      pan,
      filterType: 'lowpass',
      filterFreq: 1400,
      filterQ: 0.7,
      priority: 2,
    });
    this._playBankSample({
      bankName: 'brocadeSizzle',
      gain: 0.070,
      playbackRate: randRate(0.90, 1.06),
      startTime: t + 0.10,
      bus: 'proc',
      pan,
      filterType: 'lowpass',
      filterFreq: 1200,
      filterQ: 0.7,
      priority: 3,
    });
    return true;
  }

  playActiveTrigger(activeId) {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    if (activeId === 'grand_finale' || activeId === 'starfall_barrage') {
      // Deep mortarTube launch + discreet whistling chorus before thunderous festival shells!
      this._playBankSample({
        bankName: 'mortarTube',
        gain: 0.85,
        playbackRate: randRate(0.86, 0.94),
        startTime: t,
        bus: 'primary',
        pan: 0,
        priority: 1,
      });
      this.playRocketWhistle({ mode: 'chorus', count: 3, startTime: t + 0.04, bypassCooldown: true });
      if (activeId === 'grand_finale') {
        // Celebratory rounded dragonEggCrackle accent exclusively for Grand Finale (0.21 gain, BP 1300-2400 Hz)
        this._playBankSample({
          bankName: 'dragonEggCrackle',
          gain: 0.21,
          playbackRate: randRate(0.95, 1.06),
          startTime: t + 0.34,
          bus: 'proc',
          pan: 0,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterQ: 0.9,
          priority: 1,
        });
      }
      AudioEngine.duckMusic(0.50, 0.230);
    } else if (activeId === 'chrono_spark') {
      this._playTone({ freq: 1100, endFreq: 220, type: 'sine', gain: 0.22, duration: 0.48, startTime: t, bus: 'primary', priority: 1, useCrowdScale: false });
    } else {
      this._playFM({ freq: MusicConductor.getSafeSfxFrequency(2, 1), ratio: 2.0, modDepth: 0.75, gain: 0.16, duration: 0.22, startTime: t, bus: 'primary', priority: 1, useCrowdScale: false });
    }
  }

  playBossTelegraph() {
    const f = MusicConductor.getSafeSfxFrequency(0, 1);
    this._playTone({
      freq: f * 0.75, endFreq: f * 1.12, type: 'triangle', gain: 0.18, attack: 0.03, duration: 0.28,
      bus: 'primary', pan: 0, priority: 0, useCrowdScale: false,
    });
  }

  playBossPhase(phaseNum = 2) {
    // Thunderous festival heavy shell + titanium salute + ominous brass-gong (P0!)
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const root = MusicConductor.getSafeSfxFrequency(0, -1);
    this._playBankSample({
      bankName: 'aerialShellHeavy',
      gain: 0.98,
      playbackRate: phaseNum === 3 ? 0.90 : 0.96,
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playBankSample({
      bankName: 'titaniumSalute',
      gain: 0.76,
      playbackRate: randRate(0.95, 1.04),
      startTime: t,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playFM({
      freq: Math.max(65, root * (phaseNum === 3 ? 1.1 : 1.0)), ratio: 1.414, modDepth: 2.0,
      gain: 0.36, attack: 0.02, duration: 0.90, startTime: t, bus: 'primary', pan: 0, priority: 0, useCrowdScale: false,
    });
    AudioEngine.duckMusic(0.50, 0.230);
  }

  playBossDefeat(worldX = undefined) {
    // Staggering 5-shell festival Grand Finale (0ms, 140ms, 310ms, 520ms, 760ms) across stereo L/R!
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const basePan = worldX !== undefined ? AudioEngine.computePan(worldX) * 0.25 : 0;
    const cues = [
      { dt: 0.000, pan: -0.50 + basePan, mortar: true,  heavy: true,  salute: false, crackle: true,  brocade: false, rate: 0.94 },
      { dt: 0.140, pan:  0.48 + basePan, mortar: true,  heavy: true,  salute: true,  crackle: false, brocade: true,  rate: 1.04 },
      { dt: 0.310, pan: -0.22 + basePan, mortar: false, heavy: true,  salute: true,  crackle: true,  brocade: false, rate: 0.98 },
      { dt: 0.520, pan:  0.25 + basePan, mortar: true,  heavy: true,  salute: false, crackle: true,  brocade: true,  rate: 0.92 },
      { dt: 0.760, pan:  0.00 + basePan, mortar: false, heavy: true,  salute: true,  crackle: true,  brocade: true,  rate: 0.90 },
    ];
    const degs = [0, 2, 4, 5, 7];

    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      const clampedPan = Math.max(-0.65, Math.min(0.65, c.pan));
      if (c.mortar) {
        this._playBankSample({
          bankName: 'mortarTube',
          gain: 0.78,
          playbackRate: c.rate * 0.95,
          startTime: t + c.dt,
          bus: 'boom',
          pan: clampedPan,
          priority: 0,
          useCrowdScale: false,
        });
      }
      if (c.heavy) {
        this._playBankSample({
          bankName: 'aerialShellHeavy',
          gain: 1.05,
          playbackRate: c.rate,
          startTime: t + c.dt + (c.mortar ? 0.045 : 0),
          bus: 'boom',
          pan: clampedPan * 0.7,
          priority: 0,
          useCrowdScale: false,
        });
      }
      if (c.salute) {
        this._playBankSample({
          bankName: 'titaniumSalute',
          gain: 0.80,
          playbackRate: c.rate * 1.03,
          startTime: t + c.dt + (c.mortar ? 0.045 : 0),
          bus: 'boom',
          pan: clampedPan * 0.5,
          priority: 0,
          useCrowdScale: false,
        });
      }
      if (c.crackle) {
        this._playBankSample({
          bankName: 'dragonEggCrackle',
          gain: 0.21,
          playbackRate: randRate(0.94, 1.06),
          startTime: t + c.dt + 0.11,
          bus: 'proc',
          pan: clampedPan,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterQ: 0.9,
          priority: 0,
        });
      }
      if (c.brocade) {
        this._playBankSample({
          bankName: 'brocadeSizzle',
          gain: 0.088,
          playbackRate: randRate(0.94, 1.06),
          startTime: t + c.dt + 0.14,
          bus: 'proc',
          pan: clampedPan,
          filterType: 'lowpass',
          filterFreq: 1650,
          filterQ: 0.7,
          priority: 0,
        });
      }
      this._playFM({
        freq: Math.min(820, MusicConductor.getSafeSfxFrequency(degs[i], 0)),
        ratio: 2.0, modDepth: 0.60, gain: 0.18, attack: 0.014, duration: 0.40,
        startTime: t + c.dt + 0.03, bus: 'primary', pan: clampedPan, priority: 0, useCrowdScale: false,
      });
    }
    AudioEngine.duckMusic(0.50, 0.230);
  }

  // =========================================================================
  // 7. UI, REWARD, SANCTUARY & RUN ENDED CUES
  // =========================================================================
  playUiHover() {
    this._playTone({
      freq: 920, endFreq: 760, type: 'sine', gain: 0.045, attack: 0.002, duration: 0.032,
      bus: 'ui', priority: 3, useCrowdScale: false,
    });
  }

  playUiClick() {
    this._playTone({
      freq: 620, endFreq: 280, type: 'triangle', gain: 0.11, attack: 0.002, duration: 0.055,
      bus: 'ui', priority: 0, useCrowdScale: false,
    });
  }

  playRewardOpen() {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    [0, 2, 4].forEach((d, i) => {
      this._playFM({
        freq: MusicConductor.getSafeSfxFrequency(d, 1), ratio: 2.0, modDepth: 0.5, gain: 0.12,
        duration: 0.28, startTime: t + i * 0.05, bus: 'ui', priority: 0, useCrowdScale: false,
      });
    });
  }

  playRewardPick(rarity = 'common') {
    if (rarity === 'legendary') {
      this.playLegendaryChime();
      return;
    }
    if (rarity === 'cursed') {
      this.playCursedChime();
      return;
    }
    this._playFM({
      freq: MusicConductor.getSafeSfxFrequency(rarity === 'rare' ? 4 : 2, 1),
      ratio: 2.0, modDepth: 0.7, gain: 0.16, duration: 0.28, bus: 'ui', priority: 0, useCrowdScale: false,
    });
  }

  playLegendaryChime() {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const degs = [0, 2, 4, 5, 7];
    for (let i = 0; i < degs.length; i++) {
      this._playFM({
        freq: Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(degs[i], 1)),
        ratio: 2.0, modDepth: 0.8, gain: 0.15, duration: 0.45, startTime: t + i * 0.06,
        bus: 'ui', priority: 0, useCrowdScale: false,
      });
    }
  }

  playCursedChime() {
    // Eerie minor-sixth / inharmonic 1.414 FM chime!
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const root = MusicConductor.getSafeSfxFrequency(0, 0);
    const minorSixth = root * Math.pow(2, 8 / 12);
    this._playFM({ freq: root, ratio: 1.414, modDepth: 2.1, gain: 0.18, duration: 0.52, startTime: t, bus: 'ui', priority: 0, useCrowdScale: false });
    this._playFM({ freq: minorSixth, ratio: 1.414, modDepth: 1.8, gain: 0.14, duration: 0.56, startTime: t + 0.055, bus: 'ui', priority: 0, useCrowdScale: false });
  }

  playBan() {
    this._playTone({ freq: 260, endFreq: 130, type: 'sawtooth', gain: 0.12, duration: 0.14, bus: 'ui', filterType: 'lowpass', filterFreq: 800, priority: 0, useCrowdScale: false });
  }

  playReroll() {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    [3, 1, 4].forEach((d, i) => {
      this._playTone({
        freq: MusicConductor.getSafeSfxFrequency(d, 1), type: 'triangle', gain: 0.10, duration: 0.08,
        startTime: t + i * 0.035, bus: 'ui', priority: 0, useCrowdScale: false,
      });
    });
  }

  playMerchantBuy() {
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    this._playFM({ freq: MusicConductor.getSafeSfxFrequency(4, 1), ratio: 2.0, modDepth: 0.6, gain: 0.14, duration: 0.18, startTime: t, bus: 'ui', priority: 0, useCrowdScale: false });
    this._playFM({ freq: MusicConductor.getSafeSfxFrequency(5, 1), ratio: 2.0, modDepth: 0.6, gain: 0.15, duration: 0.24, startTime: t + 0.05, bus: 'ui', priority: 0, useCrowdScale: false });
  }

  playCampfire() {
    this._playNoise({
      noiseType: 'pink', filterType: 'lowpass', filterFreq: 950, filterEndFreq: 420, filterQ: 0.7,
      gain: 0.18, attack: 0.04, duration: 0.42, bus: 'ui', priority: 0, useCrowdScale: false,
    });
    this.playVitalityPickup();
  }

  playAltar() {
    this.playCursedChime();
  }

  playRunEnded() {
    // Poignant resolving minor cadence (P0!)
    if (!AudioEngine.isReady()) return;
    const t = AudioEngine.ctx.currentTime;
    const root = MusicConductor.getSafeSfxFrequency(0, 0);
    const notes = [root * Math.pow(2, 7 / 12), root * Math.pow(2, 3 / 12), root];
    notes.forEach((f, i) => {
      this._playTone({
        freq: f, type: 'triangle', gain: 0.16, attack: 0.025, duration: 0.52 + i * 0.14,
        startTime: t + i * 0.18, bus: 'ui', filterType: 'lowpass', filterFreq: 1400, priority: 0, useCrowdScale: false,
      });
    });
  }

  playPreviewChime() {
    // Live SFX test preview chime for the Audio Mixer slider!
    const f = Math.min(C6_MAX_HZ, MusicConductor.getSafeSfxFrequency(2, 1));
    this._playFM({
      freq: f, ratio: 2.0, modDepth: 0.6, gain: 0.16, attack: 0.004, duration: 0.22,
      bus: 'ui', priority: 0, category: 'pickup_spark', useCrowdScale: false,
    });
  }

  playFireworkPreview() {
    // Patch 5G: Clean, weighty aerialShellHeavy + soft silky starry shimmer (zero crackle!)
    if (!AudioEngine.isReady()) return false;
    const now = AudioEngine.ctx.currentTime;
    if (now - this._lastPreviewBurstTime < 0.35) return false;
    this._lastPreviewBurstTime = now;
    this._playBankSample({
      bankName: 'aerialShellHeavy',
      gain: 1.02,
      playbackRate: randRate(0.95, 1.05),
      startTime: now,
      bus: 'boom',
      pan: 0,
      priority: 0,
      useCrowdScale: false,
    });
    this._playStarryShimmer({
      startTime: now,
      pan: 0,
      coreId: 'yellow',
      ringId: 'blue',
      isHeavy: true,
    });
    AudioEngine.duckMusic(0.55, 0.200);
    return true;
  }
}

export const FireworkSynth = new FireworkSynthImpl();
