// Core Procedural Web Audio Engine — "Pyrotechnic Synesthesia" (Milestone 5A).
// Zero external assets. Headless-safe for Node.js mock verification.
// Strict envelope floor (0.0001), priority-reserved voice budget (hard cap 20),
// pre-allocated noise/crackle buffers, single shared Moorer reverb, and serial master chain.

export const AUDIO_STORAGE_KEY = 'fuse_sigil_audio_v1';
export const SAFE_FLOOR = 0.0001;
export const MAX_SFX_VOICES = 20;
export const MAX_BOOM_VOICES = 10;
export const MAX_SECONDARY_VOICES = 4;
export const MAX_ENEMY_VOICES = 6;

export const VALID_MUSIC_STYLES = ['arcane', 'rock', 'electronic'];

export const VOICE_PRIORITY_CAPS = {
  0: 20, // P0 (Immortal): Player hurt, boss phase/telegraph, UI click, chimes, portal, OVERCHARGE!
  1: 18, // P1 (High): Primary cast, mortar blast, mini-boss/boss cues, active fireworks
  2: 14, // P2 (Medium): Proc chains, crossette/crackle/fountain sub-bursts, biome pops
  3: 11, // P3 (Low): Common enemy hits, willow embers, tiny crackle tails
};

export const CATEGORY_MIN_GAPS = {
  cast_primary: 0.045,
  burst_proc: 0.055,
  secondary_boom: 0.055,
  crackle_pop: 0.038,
  enemy_hit: 0.055,
  enemy_death: 0.065,
  enemy_slime: 0.22,
  enemy_wisp: 0.14,
  enemy_bomber_rush: 0.30,
  enemy_sentinel_bolt: 0.12,
  enemy_weaver_mine: 0.14,
  enemy_beetle_slam: 0.16,
  pickup_spark: 0.035,
  crit_impact: 0.065,
};

// Patch 5E: Disciplined music trim so aerial firework explosions have clean headroom above all 3 styles.
export const MUSIC_INTERNAL_TRIM = 1.05;

export const DEFAULT_AUDIO_SETTINGS = {
  master: 0.90,
  music: 0.78,
  sfx: 0.92,
  muted: false,
  musicStyle: 'arcane',
};

function clamp01(v) {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export function safeFloor(v) {
  if (!Number.isFinite(v) || v <= SAFE_FLOOR) return SAFE_FLOOR;
  return v;
}

export function safeSetValue(param, value, time, floor = SAFE_FLOOR) {
  if (!param || typeof param.setValueAtTime !== 'function') return;
  const safeVal = Number.isFinite(value) ? value : floor;
  param.setValueAtTime(safeVal, Math.max(0, time));
}

export function safeExpRamp(param, value, endTime) {
  if (!param || typeof param.exponentialRampToValueAtTime !== 'function') return;
  const v = safeFloor(value);
  param.exponentialRampToValueAtTime(v, Math.max(0.001, endTime));
}

export function safeLinearRamp(param, value, endTime) {
  if (!param || typeof param.linearRampToValueAtTime !== 'function') return;
  const v = Number.isFinite(value) ? value : 0;
  param.linearRampToValueAtTime(v, Math.max(0, endTime));
}

export function safeSetTarget(param, value, startTime, timeConstant) {
  if (!param || typeof param.setTargetAtTime !== 'function') return;
  const v = Number.isFinite(value) ? value : 0;
  param.setTargetAtTime(v, Math.max(0, startTime), Math.max(0.001, timeConstant));
}

function sanitizeMusicStyle(style) {
  const s = typeof style === 'string' ? style.toLowerCase() : '';
  return VALID_MUSIC_STYLES.includes(s) ? s : 'arcane';
}

function loadSettings() {
  const base = { ...DEFAULT_AUDIO_SETTINGS };
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (Number.isFinite(parsed.master)) base.master = clamp01(parsed.master);
          if (Number.isFinite(parsed.music)) base.music = clamp01(parsed.music);
          if (Number.isFinite(parsed.sfx)) base.sfx = clamp01(parsed.sfx);
          if (typeof parsed.muted === 'boolean') base.muted = parsed.muted;
          if (typeof parsed.musicStyle === 'string') base.musicStyle = sanitizeMusicStyle(parsed.musicStyle);
        }
      }
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return base;
}

function saveSettings(settings) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({
        master: clamp01(settings.master),
        music: clamp01(settings.music),
        sfx: clamp01(settings.sfx),
        muted: Boolean(settings.muted),
        musicStyle: sanitizeMusicStyle(settings.musicStyle),
      }));
    }
  } catch {
    // Ignore storage access errors
  }
}

// Generate 2.5s mono white noise buffer
function buildWhiteNoise(ctx, durationSec = 2.5) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

// Generate 2.5s mono pink noise buffer (7-stage Paul Kellet filter, -3 dB/oct)
function buildPinkNoise(ctx, durationSec = 2.5) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, out));
  }
  return buf;
}

// Generate 2.5s mono brown noise buffer (leaky integrator)
function buildBrownNoise(ctx, durationSec = 2.5) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    data[i] = Math.max(-1, Math.min(1, last * 3.5));
  }
  return buf;
}

// Generate 0.45s sparse Poisson crackle buffer (3-7ms exponential-decay impulses with Poisson gaps)
function buildPoissonCrackle(ctx, durationSec = 0.45, densityHz = 28) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let pos = Math.floor(sr * 0.008);
  while (pos < len - 16) {
    const impLen = Math.floor(sr * (0.003 + Math.random() * 0.004));
    const amp = 0.45 + Math.random() * 0.55;
    const polarity = Math.random() < 0.5 ? -1 : 1;
    for (let j = 0; j < impLen && pos + j < len; j++) {
      const env = Math.exp((-j / Math.max(1, impLen)) * 5.2);
      const grain = (Math.random() * 0.65 + 0.35) * polarity;
      data[pos + j] = Math.max(-1, Math.min(1, data[pos + j] + grain * env * amp));
    }
    const u = Math.max(0.0001, 1 - Math.random());
    const gapSec = -Math.log(u) / densityHz;
    pos += Math.max(impLen + Math.floor(sr * 0.006), Math.floor(sr * gapSec));
  }
  return buf;
}

// Generate single shared 0.85s stereo Moorer-style impulse response (sample-wise decaying LP)
function buildReverbIR(ctx, durationSec = 0.85) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lpState = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.8);
      const white = Math.random() * 2 - 1;
      // Smooth sample-wise decaying low-pass so tail warms gracefully like open night air
      const alpha = 0.58 * (1 - t * 0.72) + 0.08;
      lpState += alpha * (white - lpState);
      data[i] = lpState * env * 0.88;
    }
  }
  return buf;
}

// =========================================================================
// PATCH 5G: 14-SAMPLE PRE-BAKED STEREO FIREWORK DSP BANK (ONCE AT UNLOCK)
// =========================================================================
// Zero per-frame allocation. Decorrelated stereo Float32Arrays (L !== R).
// Smooth raised-cosine edge fades (3ms in / 45ms+ out), clean 0.78 peak headroom,
// velvety 2-pole LP rolling sky tails, rounded Hann sparkle pops, silky pink sizzle.

export const FIREWORK_BANK_SPEC = {
  mortarTube:       { count: 2, durationSec: 0.26 },
  aerialShellMed:   { count: 3, durationSec: 0.95 },
  aerialShellHeavy: { count: 3, durationSec: 1.50 },
  titaniumSalute:   { count: 2, durationSec: 1.15 },
  dragonEggCrackle: { count: 2, durationSec: 0.78 },
  brocadeSizzle:    { count: 2, durationSec: 0.85 },
};

function createFastRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) * 4.656612875e-10) - 1; // [-1, 1)
  };
}

function normalizeStereoPeak(left, right, targetPeak = 0.78) {
  const len = left.length;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const lv = left[i];
    const rv = right[i];
    const al = lv < 0 ? -lv : lv;
    const ar = rv < 0 ? -rv : rv;
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  if (!(peak > 1e-6 && peak < 1e9)) {
    peak = 0;
    for (let i = 0; i < len; i++) {
      let lv = left[i];
      let rv = right[i];
      if (!Number.isFinite(lv)) { lv = 0; left[i] = 0; }
      if (!Number.isFinite(rv)) { rv = 0; right[i] = 0; }
      const al = lv < 0 ? -lv : lv;
      const ar = rv < 0 ? -rv : rv;
      if (al > peak) peak = al;
      if (ar > peak) peak = ar;
    }
  }
  if (peak > 1e-6) {
    const scale = targetPeak / peak;
    for (let i = 0; i < len; i++) {
      left[i] *= scale;
      right[i] *= scale;
    }
  }
}

// Smooth anti-click windowing: >= 3ms raised-cosine fade-in, >= 45ms raised-cosine fade-out.
function applyEdgeFades(left, right, sr, fadeInMs = 3, fadeOutMs = 45) {
  const len = left.length;
  const inMs = Math.max(3, fadeInMs);
  const outMs = Math.max(45, fadeOutMs);
  const inSamples = Math.min(Math.floor(len * 0.25), Math.max(2, Math.floor((sr * inMs) / 1000)));
  const outSamples = Math.min(Math.floor(len * 0.45), Math.max(2, Math.floor((sr * outMs) / 1000)));
  for (let i = 0; i < inSamples; i++) {
    const g = 0.5 * (1 - Math.cos((Math.PI * i) / inSamples)); // exact 0 at i = 0
    left[i] *= g;
    right[i] *= g;
  }
  const outDenom = Math.max(1, outSamples - 1);
  for (let i = 0; i < outSamples; i++) {
    const g = 0.5 * (1 + Math.cos((Math.PI * i) / outDenom)); // exact 0 at i = outSamples - 1
    const idx = len - outSamples + i;
    left[idx] *= g;
    right[idx] *= g;
  }
}

function fastTanh(x) {
  if (x >= 3) return 1;
  if (x <= -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

function svfCoeff(freqHz, sr) {
  const clamped = Math.max(20, Math.min(sr * 0.22, freqHz));
  return 2 * Math.sin((Math.PI * clamped) / sr);
}

// 1. mortarTube (2 stereo variations, 0.26s): hollow cylindrical launch tube "THOOMP!"
function genMortarTube(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * FIREWORK_BANK_SPEC.mortarTube.durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rngL = createFastRng(0x10110 + variantIdx * 7919);
  const rngR = createFastRng(0x20220 + variantIdx * 7919);

  const fVar = 1 + (variantIdx - 0.5) * 0.06;
  const fStart = 145 * fVar;
  const fEnd = 54 * fVar;
  const sweepSamples = Math.max(1, Math.floor(sr * 0.090));
  const sweepRatio = Math.pow(fEnd / fStart, 1 / sweepSamples);

  const formantHz = (232 + variantIdx * 10);
  const fFormant = svfCoeff(formantHz, sr);
  const qFormant = 0.26; // resonant damped tube (~Q 3.8)
  let bLowL = 0, bBandL = 0, bLowR = 0, bBandR = 0;
  let lpPuffL = 0, lpPuffR = 0;

  let freq = fStart;
  let phase = 0;
  let phaseFormant = 0;
  const dt = 1 / sr;
  const fIncFormant = (2 * Math.PI * formantHz) * dt;
  const puffAlphaStart = Math.min(0.45, (2 * Math.PI * 1350) / sr);
  const puffAlphaEnd = Math.min(0.12, (2 * Math.PI * 240) / sr);

  const bodyDecay = Math.exp(-dt / 0.072);
  const formantDecay = Math.exp(-dt / 0.052);
  const puffDecay = Math.exp(-dt / 0.058);
  let bodyEnv = 0;
  let formantEnv = 0;
  let puffEnv = 0;
  const atkSamples = Math.max(1, Math.floor(sr * 0.004));

  for (let i = 0; i < len; i++) {
    const tSec = i * dt;
    if (i < atkSamples) {
      const a = (i + 1) / atkSamples;
      bodyEnv = a;
      formantEnv = a;
      puffEnv = a;
    } else {
      bodyEnv *= bodyDecay;
      formantEnv *= formantDecay;
      puffEnv *= puffDecay;
    }

    if (i < sweepSamples) freq *= sweepRatio;
    phase += (2 * Math.PI * freq) * dt;
    phaseFormant += fIncFormant;

    // Hollow tube fundamental + soft-saturated second harmonic + cardboard resonance
    const coreRaw = Math.sin(phase) * 0.92 + Math.sin(phase * 2.0 + 0.3) * 0.24;
    const coreBody = fastTanh(coreRaw * 1.45) * bodyEnv;
    const resSine = Math.sin(phaseFormant) * 0.42 * formantEnv;

    // Tight pressurized air puff (decorrelated L/R)
    const wL = rngL();
    const wR = rngR();
    const pAlpha = puffAlphaStart + (puffAlphaEnd - puffAlphaStart) * Math.min(1, tSec / 0.14);
    lpPuffL += pAlpha * (wL - lpPuffL);
    lpPuffR += pAlpha * (wR - lpPuffR);

    // Filter puff through tube formant SVF for unmistakable hollow cardboard launch
    const hpL = lpPuffL - bLowL - qFormant * bBandL;
    bBandL += fFormant * hpL;
    bLowL += fFormant * bBandL;

    const hpR = lpPuffR - bLowR - qFormant * bBandR;
    bBandR += fFormant * hpR;
    bLowR += fFormant * bBandR;

    const airL = (lpPuffL * 0.48 + bBandL * 0.42) * puffEnv;
    const airR = (lpPuffR * 0.48 + bBandR * 0.42) * puffEnv;

    L[i] = coreBody * 0.85 + resSine * 0.96 + airL * 0.65;
    R[i] = coreBody * 0.85 + resSine * 1.04 + airR * 0.65;
  }

  applyEdgeFades(L, R, sr, 3, 45);
  normalizeStereoPeak(L, R, 0.78);
  return buf;
}

// 2. aerialShellMed (3 stereo variations, 0.95s): punchy boom + velvety 2-pole LP sky tail
function genAerialShellMed(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * FIREWORK_BANK_SPEC.aerialShellMed.durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const dt = 1 / sr;
  const vVar = 1 + (variantIdx - 1) * 0.045;
  const fStart = 155 * vVar;
  const fEnd = 44 * vVar;
  const bodySamples = Math.max(1, Math.floor(sr * 0.165));
  const bodyRatio = Math.pow(fEnd / fStart, 1 / bodySamples);
  const thumpStart = Math.floor(sr * 0.006);
  const thunderStart = Math.floor(sr * 0.095);

  // Clean warm break transient (160-1400 Hz, zero gritty clipping!)
  let trLpL = 0, trHpL = 0, trLpR = 0, trHpR = 0;
  const trLpAlpha = Math.min(0.28, 1 - Math.exp((-2 * Math.PI * 1400) / sr));
  const trHpAlpha = Math.min(0.06, 1 - Math.exp((-2 * Math.PI * 165) / sr));

  // Velvety open-sky tail (independent L/R brown/warm turbulence through 2-pole cascaded LP 530 -> 110 Hz)
  let brL = 0, brR = 0, pkL = 0, pkR = 0;
  let thLp1L = 0, thLp2L = 0, thLp1R = 0, thLp2R = 0;
  const thRollDecay = Math.exp(-dt / 0.30);
  const swellFreqL = 2.1 + variantIdx * 0.28;
  const swellFreqR = 2.65 + variantIdx * 0.24;
  const hillDelayS = 0.22 + variantIdx * 0.03;

  let freq = fStart;
  let phase = 0;
  let transEnv = 0;
  let bodyEnv = 0;
  let thEnv = 0;
  const trDecay = Math.exp(-dt / 0.011);
  const bodyDecay = Math.exp(-dt / 0.060);
  const trEndSample = Math.floor(sr * 0.042);
  const trAtkSample = Math.max(2, Math.floor(sr * 0.0032));
  const bodyEndSample = Math.floor(sr * 0.26);
  const thAtkSample = Math.max(1, Math.floor(sr * 0.055));
  const twoPiDt = 2 * Math.PI * dt;
  const thRatio = Math.pow(110 / 530, 8 / (sr * 0.78));
  let thFc = 530;
  let thAlpha = 1 - Math.exp(-twoPiDt * thFc);
  let billowL = 0.78;
  let billowR = 0.78;
  let sL = (0x31337 + variantIdx * 104729) >>> 0;
  let sR = (0x41447 + variantIdx * 104729) >>> 0;

  for (let i = 0; i < len; i++) {
    sL ^= sL << 13; sL ^= sL >>> 17; sL ^= sL << 5;
    sR ^= sR << 13; sR ^= sR >>> 17; sR ^= sR << 5;
    const wL = ((sL >>> 0) * 4.656612875e-10) - 1;
    const wR = ((sR >>> 0) * 4.656612875e-10) - 1;

    // 0-42ms: Warm rounded shell-break burst (no harsh high-frequency snap)
    let crackL = 0, crackR = 0;
    if (i < trEndSample) {
      transEnv = i < trAtkSample ? 0.5 * (1 - Math.cos((Math.PI * i) / trAtkSample)) : transEnv * trDecay;
      trLpL += trLpAlpha * (wL - trLpL);
      trHpL += trHpAlpha * (trLpL - trHpL);
      trLpR += trLpAlpha * (wR - trLpR);
      trHpR += trHpAlpha * (trLpR - trHpR);
      crackL = (trLpL - trHpL) * transEnv * 1.15;
      crackR = (trLpR - trHpR) * transEnv * 1.15;
    }

    // 6-180ms: Punchy chest-thump body (155 -> 44 Hz warm resonant sub-punch, +2.5 dB Patch 5H)
    let punchL = 0, punchR = 0;
    if (i >= thumpStart && i < bodyEndSample) {
      const bi = i - thumpStart;
      bodyEnv = bi < 220 ? 0.5 * (1 - Math.cos((Math.PI * bi) / 220)) : bodyEnv * bodyDecay;
      if (bi < bodySamples) freq *= bodyRatio;
      phase += twoPiDt * freq;
      const sub = Math.sin(phase) + Math.sin(phase * 2.0) * 0.36 + Math.sin(phase * 3.0) * 0.10;
      const sat = fastTanh(sub * 1.72) * bodyEnv;
      punchL = sat + Math.sin(phase * 2.0 + 0.14) * 0.05 * bodyEnv;
      punchR = sat + Math.sin(phase * 2.0 - 0.14) * 0.05 * bodyEnv;
    }

    // 95-950ms: Velvety decorrelated stereo sky tail (2-pole cascaded LP 530 -> 110 Hz, ZERO grit!)
    let thunderL = 0, thunderR = 0;
    if (i >= thunderStart) {
      const ti = i - thunderStart;
      thEnv = ti < thAtkSample ? 0.5 * (1 - Math.cos((Math.PI * ti) / thAtkSample)) : thEnv * thRollDecay;
      if ((ti & 7) === 0) {
        const tt = ti * dt;
        if (tt < 0.78) {
          thFc *= thRatio;
          if (thFc < 110) thFc = 110;
          thAlpha = 1 - Math.exp(-twoPiDt * thFc);
        }
        const dL = (tt - hillDelayS) * 7.5;
        const dR = (tt - (hillDelayS + 0.07)) * 7.0;
        billowL = 0.78 + 0.14 * Math.sin(2 * Math.PI * swellFreqL * tt + variantIdx) + 0.16 * Math.exp(-(dL * dL));
        billowR = 0.78 + 0.14 * Math.sin(2 * Math.PI * swellFreqR * tt + 1.3 + variantIdx) + 0.16 * Math.exp(-(dR * dR));
      }
      brL = (brL + 0.042 * wL) * 0.974;
      brR = (brR + 0.042 * wR) * 0.974;
      pkL = (pkL + 0.12 * wL) * 0.88;
      pkR = (pkR + 0.12 * wR) * 0.88;
      const srcL = brL * 3.8 + pkL * 0.55;
      const srcR = brR * 3.8 + pkR * 0.55;

      thLp1L += thAlpha * (srcL - thLp1L);
      thLp2L += thAlpha * (thLp1L - thLp2L);
      thLp1R += thAlpha * (srcR - thLp1R);
      thLp2R += thAlpha * (thLp1R - thLp2R);

      thunderL = thLp2L * thEnv * billowL * 1.45;
      thunderR = thLp2R * thEnv * billowR * 1.45;
    }

    L[i] = crackL * 0.74 + punchL * 1.34 + thunderL * 0.70;
    R[i] = crackR * 0.74 + punchR * 1.34 + thunderR * 0.70;
  }

  applyEdgeFades(L, R, sr, 3, 45);
  normalizeStereoPeak(L, R, 0.88);
  return buf;
}

// 3. aerialShellHeavy (3 stereo variations, 1.50s): colossal 8-inch boom + velvety rolling horizon tail
function genAerialShellHeavy(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * FIREWORK_BANK_SPEC.aerialShellHeavy.durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const dt = 1 / sr;
  const vVar = 1 + (variantIdx - 1) * 0.04;
  const fStart = 135 * vVar;
  const fEnd = 36 * vVar;
  const bodySamples = Math.max(1, Math.floor(sr * 0.220));
  const bodyRatio = Math.pow(fEnd / fStart, 1 / bodySamples);
  const thumpStart = Math.floor(sr * 0.008);
  const secondPeakSample = Math.floor(sr * 0.015);
  const thunderStart = Math.floor(sr * 0.115);

  let trLpL = 0, trHpL = 0, trLpR = 0, trHpR = 0;
  const trLpAlpha = Math.min(0.26, 1 - Math.exp((-2 * Math.PI * 1300) / sr));
  const trHpAlpha = Math.min(0.05, 1 - Math.exp((-2 * Math.PI * 130) / sr));

  let brL = 0, brR = 0, pkL = 0, pkR = 0;
  let thLp1L = 0, thLp2L = 0, thLp1R = 0, thLp2R = 0;
  const thRollDecay = Math.exp(-dt / 0.46);
  const bodyDecay = Math.exp(-dt / 0.084);
  const p1Decay = Math.exp(-dt / 0.009);
  const p2Decay = Math.exp(-dt / 0.014);

  let freq = fStart;
  let phase = 0;
  let bodyEnv = 0;
  let thEnv = 0;
  let p1Env = 0;
  let p2Env = 0;
  const twoPiDt = 2 * Math.PI * dt;
  const crackEndSample = Math.floor(sr * 0.072);
  const bodyEndSample = Math.floor(sr * 0.38);
  const thAtkSample = Math.max(1, Math.floor(sr * 0.068));
  const thRatio = Math.pow(110 / 500, 8 / (sr * 1.25));
  let thFc = 500;
  let thAlpha = 1 - Math.exp(-twoPiDt * thFc);
  let billowL = 0.76;
  let billowR = 0.76;
  const bFreqL = 2 * Math.PI * (1.55 + variantIdx * 0.18);
  const bFreqR = 2 * Math.PI * (1.95 + variantIdx * 0.16);
  let sL = (0x52521 + variantIdx * 131071) >>> 0;
  let sR = (0x63631 + variantIdx * 131071) >>> 0;

  for (let i = 0; i < len; i++) {
    sL ^= sL << 13; sL ^= sL >>> 17; sL ^= sL << 5;
    sR ^= sR << 13; sR ^= sR >>> 17; sR ^= sR << 5;
    const wL = ((sL >>> 0) * 4.656612875e-10) - 1;
    const wR = ((sR >>> 0) * 4.656612875e-10) - 1;

    // 0-72ms: Warm double-peak black-powder break transient (zero harsh clipping)
    let crackL = 0, crackR = 0;
    if (i < crackEndSample) {
      p1Env = i < 120 ? 0.5 * (1 - Math.cos((Math.PI * i) / 120)) : p1Env * p1Decay;
      if (i >= secondPeakSample) {
        const si = i - secondPeakSample;
        p2Env = si < 140 ? 0.5 * (1 - Math.cos((Math.PI * si) / 140)) : p2Env * p2Decay;
      }
      const cEnv = p1Env * 0.60 + p2Env * 1.00;
      trLpL += trLpAlpha * (wL - trLpL);
      trHpL += trHpAlpha * (trLpL - trHpL);
      trLpR += trLpAlpha * (wR - trLpR);
      trHpR += trHpAlpha * (trLpR - trHpR);
      crackL = (trLpL - trHpL) * cEnv * 1.10;
      crackR = (trLpR - trHpR) * cEnv * 1.10;
    }

    // 8-220ms: Massive warm resonant chest slam (135 -> 36 Hz, +2.5 dB Patch 5H)
    let slamL = 0, slamR = 0;
    if (i >= thumpStart && i < bodyEndSample) {
      const bi = i - thumpStart;
      bodyEnv = bi < 260 ? 0.5 * (1 - Math.cos((Math.PI * bi) / 260)) : bodyEnv * bodyDecay;
      if (bi < bodySamples) freq *= bodyRatio;
      phase += twoPiDt * freq;
      const rich = Math.sin(phase) * 1.06 + Math.sin(phase * 2.0) * 0.42 + Math.sin(phase * 3.0) * 0.14;
      const sat = fastTanh(rich * 1.82) * bodyEnv;
      slamL = sat + Math.sin(phase * 2.0 + 0.16) * 0.06 * bodyEnv;
      slamR = sat + Math.sin(phase * 2.0 - 0.16) * 0.06 * bodyEnv;
    }

    // 115-1500ms: Silky, wide rolling stereo horizon thunder (2-pole LP 500 -> 110 Hz, ZERO grit!)
    let thunderL = 0, thunderR = 0;
    if (i >= thunderStart) {
      const ti = i - thunderStart;
      thEnv = ti < thAtkSample ? 0.5 * (1 - Math.cos((Math.PI * ti) / thAtkSample)) : thEnv * thRollDecay;
      if ((ti & 7) === 0) {
        const tt = ti * dt;
        if (tt < 1.25) {
          thFc *= thRatio;
          if (thFc < 110) thFc = 110;
          thAlpha = 1 - Math.exp(-twoPiDt * thFc);
        }
        const aL = (tt - 0.34) * 5.2, bL2 = (tt - 0.78) * 4.2;
        const aR = (tt - 0.44) * 5.0, bR2 = (tt - 0.90) * 3.9;
        billowL = 0.76 + 0.14 * Math.sin(bFreqL * tt) + 0.18 * Math.exp(-(aL * aL)) + 0.10 * Math.exp(-(bL2 * bL2));
        billowR = 0.76 + 0.14 * Math.sin(bFreqR * tt + 1.4) + 0.18 * Math.exp(-(aR * aR)) + 0.10 * Math.exp(-(bR2 * bR2));
      }
      brL = (brL + 0.036 * wL) * 0.978;
      brR = (brR + 0.036 * wR) * 0.978;
      pkL = (pkL + 0.10 * wL) * 0.90;
      pkR = (pkR + 0.10 * wR) * 0.90;
      const srcL = brL * 4.1 + pkL * 0.50;
      const srcR = brR * 4.1 + pkR * 0.50;

      thLp1L += thAlpha * (srcL - thLp1L);
      thLp2L += thAlpha * (thLp1L - thLp2L);
      thLp1R += thAlpha * (srcR - thLp1R);
      thLp2R += thAlpha * (thLp1R - thLp2R);

      thunderL = thLp2L * thEnv * billowL * 1.55;
      thunderR = thLp2R * thEnv * billowR * 1.55;
    }

    L[i] = crackL * 0.72 + slamL * 1.40 + thunderL * 0.72;
    R[i] = crackR * 0.72 + slamR * 1.40 + thunderR * 0.72;
  }

  applyEdgeFades(L, R, sr, 3, 70);
  normalizeStereoPeak(L, R, 0.88);
  return buf;
}

// 4. titaniumSalute (2 stereo variations, 1.15s): clean crisp punch + velvety rolling sky tail
function genTitaniumSalute(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * FIREWORK_BANK_SPEC.titaniumSalute.durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const dt = 1 / sr;
  const vVar = 1 + (variantIdx - 0.5) * 0.05;
  const fStart = 168 * vVar;
  const fEnd = 38 * vVar;
  const bodySamples = Math.max(1, Math.floor(sr * 0.195));
  const bodyRatio = Math.pow(fEnd / fStart, 1 / bodySamples);

  // Clean crisp shockwave transient (220-2800 Hz, ZERO hard-clipped static hiss!)
  let sLpL = 0, sHpL = 0, sLpR = 0, sHpR = 0;
  const sLpAlpha = Math.min(0.42, 1 - Math.exp((-2 * Math.PI * 2800) / sr));
  const sHpAlpha = Math.min(0.06, 1 - Math.exp((-2 * Math.PI * 220) / sr));

  // Velvety 2-pole LP rolling sky thunder states (540 -> 110 Hz)
  let brL = 0, brR = 0, pkL = 0, pkR = 0;
  let thLp1L = 0, thLp2L = 0, thLp1R = 0, thLp2R = 0;
  const crackDecay = Math.exp(-dt / 0.0095);
  const bodyDecay = Math.exp(-dt / 0.072);
  const thDecay = Math.exp(-dt / 0.36);
  const rDelay = Math.floor(sr * 0.0012);

  let freq = fStart;
  let phase = 0;
  let crackEnv = 0;
  let bodyEnv = 0;
  let thEnv = 0;
  const twoPiDt = 2 * Math.PI * dt;
  const crackEndSample = Math.floor(sr * 0.048);
  const bodyEndSample = Math.floor(sr * 0.32);
  const thStartSample = Math.floor(sr * 0.085);
  const thAtkSample = Math.max(1, Math.floor(sr * 0.048));
  const thRatio = Math.pow(110 / 540, 8 / (sr * 0.96));
  let thFc = 540;
  let thAlpha = 1 - Math.exp(-twoPiDt * thFc);
  let bL = 0.82, bR = 0.82;
  let sL = (0x74741 + variantIdx * 65521) >>> 0;
  let sR = (0x85851 + variantIdx * 65521) >>> 0;

  for (let i = 0; i < len; i++) {
    sL ^= sL << 13; sL ^= sL >>> 17; sL ^= sL << 5;
    sR ^= sR << 13; sR ^= sR >>> 17; sR ^= sR << 5;
    const wL = ((sL >>> 0) * 4.656612875e-10) - 1;
    const wR = ((sR >>> 0) * 4.656612875e-10) - 1;

    // 0-48ms: Crisp clean shockwave pop (no raw white-noise distortion)
    let crackL = 0, crackR = 0;
    if (i < crackEndSample) {
      crackEnv = i < 120 ? 0.5 * (1 - Math.cos((Math.PI * i) / 120)) : crackEnv * crackDecay;
      sLpL += sLpAlpha * (wL - sLpL);
      sHpL += sHpAlpha * (sLpL - sHpL);
      sLpR += sLpAlpha * (wR - sLpR);
      sHpR += sHpAlpha * (sLpR - sHpR);
      const cEnvR = i >= rDelay ? crackEnv : crackEnv * 0.55;
      crackL = (sLpL - sHpL) * crackEnv * 1.32;
      crackR = (sLpR - sHpR) * cEnvR * 1.32;
    }

    // Roaring room-shaking clean boom body (+2.5 dB Patch 5H punch body!)
    let boomL = 0, boomR = 0;
    if (i < bodyEndSample) {
      bodyEnv = i < 200 ? 0.5 * (1 - Math.cos((Math.PI * i) / 200)) : bodyEnv * bodyDecay;
      if (i < bodySamples) freq *= bodyRatio;
      phase += twoPiDt * freq;
      const sat = fastTanh((Math.sin(phase) * 1.10 + Math.sin(phase * 2.0) * 0.44 + Math.sin(phase * 3.0) * 0.12) * 1.90) * bodyEnv;
      boomL = sat;
      boomR = sat;
    }

    // Velvety rolling stereo sky thunder (2-pole LP 540 -> 110 Hz, ZERO waveshaping/grit)
    let thunderL = 0, thunderR = 0;
    if (i >= thStartSample) {
      const ti = i - thStartSample;
      thEnv = ti < thAtkSample ? 0.5 * (1 - Math.cos((Math.PI * ti) / thAtkSample)) : thEnv * thDecay;
      if ((ti & 7) === 0) {
        const tt = ti * dt;
        if (tt < 0.96) {
          thFc *= thRatio;
          if (thFc < 110) thFc = 110;
          thAlpha = 1 - Math.exp(-twoPiDt * thFc);
        }
        bL = 0.82 + 0.14 * Math.sin(2 * Math.PI * 2.4 * tt);
        bR = 0.82 + 0.14 * Math.sin(2 * Math.PI * 2.9 * tt + 1.6);
      }
      brL = (brL + 0.040 * wL) * 0.976;
      brR = (brR + 0.040 * wR) * 0.976;
      pkL = (pkL + 0.11 * wL) * 0.89;
      pkR = (pkR + 0.11 * wR) * 0.89;
      thLp1L += thAlpha * ((brL * 3.9 + pkL * 0.52) - thLp1L);
      thLp2L += thAlpha * (thLp1L - thLp2L);
      thLp1R += thAlpha * ((brR * 3.9 + pkR * 0.52) - thLp1R);
      thLp2R += thAlpha * (thLp1R - thLp2R);
      thunderL = thLp2L * thEnv * bL * 1.48;
      thunderR = thLp2R * thEnv * bR * 1.48;
    }

    L[i] = crackL * 0.84 + boomL * 1.35 + thunderL * 0.68;
    R[i] = crackR * 0.84 + boomR * 1.35 + thunderR * 0.68;
  }

  applyEdgeFades(L, R, sr, 3, 55);
  normalizeStereoPeak(L, R, 0.88);
  return buf;
}

// 5. dragonEggCrackle (2 stereo variations, 0.78s): 10-14 soft, rounded, well-spaced Hann sparkle-pops
// Strictly filtered between 1400-2800 Hz, ZERO raw 4ms spikes!
function genDragonEggCrackle(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const durSec = FIREWORK_BANK_SPEC.dragonEggCrackle.durationSec;
  const len = Math.max(1, Math.floor(sr * durSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rng = createFastRng(0x96961 + variantIdx * 49157);
  const dt = 1 / sr;

  const popCount = 11 + variantIdx * 2; // 11 and 13 (strictly inside 10-14!)
  const usableStart = 0.025;
  const usableSpan = durSec - 0.115; // leaves clean tail before 45ms fade-out
  const slotSpan = usableSpan / popCount;

  for (let p = 0; p < popCount; p++) {
    // Evenly stratified slots with gentle jitter so pops are playful & distinct, never static!
    const jitter = ((rng() + 1) * 0.5) * 0.58 * slotSpan;
    const bloomT = usableStart + p * slotSpan + jitter;
    const startIdx = Math.floor(bloomT * sr);

    const popMs = 12 + ((rng() + 1) * 0.5) * 6; // strictly 12-18ms
    const popLen = Math.max(32, Math.floor((sr * popMs) / 1000));
    const popFreq = 1320 + ((rng() + 1) * 0.5) * 1040; // Patch 5H: rounder bandpass 1300-2400 Hz
    const fStart = popFreq * 1.04;
    const fEnd = popFreq * 0.94;

    // Resonant SVF bandpass centered inside [1300, 2400] Hz
    const fCoeff = svfCoeff(popFreq, sr);
    const qDamp = 0.22; // soft, rounded festive sparkle-pop (~Q 4.5)
    let svfLow = 0;
    let svfBand = 0;

    // Natural playful bloom amplitude curve
    const progress = p / Math.max(1, popCount - 1);
    const clusterWeight = 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, progress * 0.92 + 0.08));
    const amp = (0.58 + ((rng() + 1) * 0.5) * 0.42) * clusterWeight;

    // Constant-power stereo pan [-0.82, +0.82]
    const pan = rng() * 0.82;
    const angle = (pan + 1) * (Math.PI / 4);
    const gL = Math.cos(angle) * amp;
    const gR = Math.sin(angle) * amp;

    let ph = 0;
    const denom = Math.max(1, popLen - 1);
    for (let j = 0; j < popLen && startIdx + j < len; j++) {
      const idx = startIdx + j;
      const frac = j / denom;
      // Smooth Hann window (exact 0 at start & end, zero click!)
      const hann = 0.5 * (1 - Math.cos(2 * Math.PI * frac));
      const curHz = fStart + (fEnd - fStart) * frac;
      ph += 2 * Math.PI * curHz * dt;
      const exc = Math.sin(ph) * 0.82 + rng() * 0.18;
      const hp = exc - svfLow - qDamp * svfBand;
      svfBand += fCoeff * hp;
      svfLow += fCoeff * svfBand;
      const sig = (Math.sin(ph) * 0.44 + svfBand * 0.48) * hann;
      L[idx] += sig * gL;
      R[idx] += sig * gR;
    }
  }

  applyEdgeFades(L, R, sr, 3, 45);
  normalizeStereoPeak(L, R, 0.78);
  return buf;
}

// 6. brocadeSizzle (2 stereo variations, 0.85s): silky warm airy golden waterfall
// True 7-stage Paul Kellet pink noise -> sweeping BP 1600 -> 750 Hz (Q=0.8), zero crackles > 3.2 kHz
function genBrocadeSizzle(ctx, variantIdx) {
  const sr = ctx.sampleRate || 44100;
  const durSec = FIREWORK_BANK_SPEC.brocadeSizzle.durationSec;
  const len = Math.max(1, Math.floor(sr * durSec));
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const dt = 1 / sr;
  const rngL = createFastRng(0xa7a71 + variantIdx * 32749);
  const rngR = createFastRng(0xb8b81 + variantIdx * 32749);

  // Independent L/R 7-stage Paul Kellet pink noise states
  let b0L = 0, b1L = 0, b2L = 0, b3L = 0, b4L = 0, b5L = 0, b6L = 0;
  let b0R = 0, b1R = 0, b2R = 0, b3R = 0, b4R = 0, b5R = 0, b6R = 0;

  // Sweeping SVF bandpass 1150 -> 520 Hz (Q = 0.85 => damp ~1.18) — Patch 5H zero hiss!
  const qDamp = 1.18;
  let lowL = 0, bandL = 0, lowR = 0, bandR = 0;
  // Warm post-safety 1-pole LP at 1650 Hz guaranteeing zero white-noise hiss or radio static
  const safeLpAlpha = Math.min(0.32, 1 - Math.exp((-2 * Math.PI * 1650) / sr));
  let safeL = 0, safeR = 0;

  const fcRatio = Math.pow(520 / 1150, 8 / len);
  let fc = 1150;
  let fCoeff = svfCoeff(fc, sr);

  const atkSamples = Math.max(2, Math.floor(sr * 0.055));
  const mainDecay = Math.exp(-dt / 0.34);
  let mainEnv = 0;
  let shimL = 0.92;
  let shimR = 0.92;
  const sFreqL = 2 * Math.PI * (3.2 + variantIdx * 0.6);
  const sFreqR = 2 * Math.PI * (4.1 + variantIdx * 0.5);

  for (let i = 0; i < len; i++) {
    mainEnv = i < atkSamples
      ? 0.5 * (1 - Math.cos((Math.PI * i) / atkSamples))
      : mainEnv * mainDecay;

    const wL = rngL();
    b0L = 0.99886 * b0L + wL * 0.0555179;
    b1L = 0.99332 * b1L + wL * 0.0750759;
    b2L = 0.96900 * b2L + wL * 0.1538520;
    b3L = 0.86650 * b3L + wL * 0.3104856;
    b4L = 0.55000 * b4L + wL * 0.5329522;
    b5L = -0.7616 * b5L - wL * 0.0168980;
    const pinkL = (b0L + b1L + b2L + b3L + b4L + b5L + b6L + wL * 0.5362) * 0.16;
    b6L = wL * 0.115926;

    const wR = rngR();
    b0R = 0.99886 * b0R + wR * 0.0555179;
    b1R = 0.99332 * b1R + wR * 0.0750759;
    b2R = 0.96900 * b2R + wR * 0.1538520;
    b3R = 0.86650 * b3R + wR * 0.3104856;
    b4R = 0.55000 * b4R + wR * 0.5329522;
    b5R = -0.7616 * b5R - wR * 0.0168980;
    const pinkR = (b0R + b1R + b2R + b3R + b4R + b5R + b6R + wR * 0.5362) * 0.16;
    b6R = wR * 0.115926;

    if ((i & 7) === 0) {
      const t = i * dt;
      fc *= fcRatio;
      if (fc < 520) fc = 520;
      fCoeff = svfCoeff(fc, sr);
      shimL = 0.92 + 0.08 * Math.sin(sFreqL * t);
      shimR = 0.92 + 0.08 * Math.sin(sFreqR * t + 1.2);
    }

    const hpL = pinkL - lowL - qDamp * bandL;
    bandL += fCoeff * hpL;
    lowL += fCoeff * bandL;

    const hpR = pinkR - lowR - qDamp * bandR;
    bandR += fCoeff * hpR;
    lowR += fCoeff * bandR;

    safeL += safeLpAlpha * (bandL - safeL);
    safeR += safeLpAlpha * (bandR - safeR);

    L[i] = safeL * shimL * mainEnv;
    R[i] = safeR * shimR * mainEnv;
  }

  applyEdgeFades(L, R, sr, 3, 45);
  normalizeStereoPeak(L, R, 0.78);
  return buf;
}

function buildFireworkBank(ctx) {
  const t0 = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
  const bank = {
    mortarTube: [genMortarTube(ctx, 0), genMortarTube(ctx, 1)],
    aerialShellMed: [genAerialShellMed(ctx, 0), genAerialShellMed(ctx, 1), genAerialShellMed(ctx, 2)],
    aerialShellHeavy: [genAerialShellHeavy(ctx, 0), genAerialShellHeavy(ctx, 1), genAerialShellHeavy(ctx, 2)],
    titaniumSalute: [genTitaniumSalute(ctx, 0), genTitaniumSalute(ctx, 1)],
    dragonEggCrackle: [genDragonEggCrackle(ctx, 0), genDragonEggCrackle(ctx, 1)],
    brocadeSizzle: [genBrocadeSizzle(ctx, 0), genBrocadeSizzle(ctx, 1)],
  };
  const t1 = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
  return { bank, genMs: Math.max(0, t1 - t0) };
}

// 1024-sample tanh soft clipper curve (oversample: 'none')
export function buildSoftClipCurve(samples = 1024, drive = 1.15) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// Patch 5C: Dedicated warm punch soft-saturator curve (Math.tanh(x * 1.65), oversample: 'none')
export function buildWarmPunchCurve(samples = 1024, drive = 1.65) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// Patch 5D: Asymmetric Tube Overdrive WaveShaper curve for Rock Guitar Amp Bus (oversample: 'none')
export function buildGuitarOverdriveCurve(samples = 1024) {
  const curve = new Float32Array(samples);
  const posNorm = Math.tanh(3.9);
  const negNorm = Math.tanh(2.8);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (x >= 0) {
      curve[i] = Math.tanh(x * 3.9) / posNorm;
    } else {
      curve[i] = (Math.tanh(x * 2.8) / negNorm) * 0.91;
    }
  }
  return curve;
}

function disconnectSafe(node) {
  if (!node) return;
  try {
    if (typeof node.disconnect === 'function') node.disconnect();
  } catch {
    // Already disconnected
  }
}

class AudioEngineImpl {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.unlocked = false;
    this.suspendedByHidden = false;
    this.zoneModeActive = false;
    this.previewModeActive = false;
    this.settings = loadSettings();

    // Pre-allocated buffers
    this.buffers = {
      whiteNoise: null,
      pinkNoise: null,
      brownNoise: null,
      poissonCrackle: [],
    };
    // Patch 5F: 14-sample Pre-Baked Stereo Firework DSP Bank
    this.fireworkBank = {
      mortarTube: [],
      aerialShellMed: [],
      aerialShellHeavy: [],
      titaniumSalute: [],
      dragonEggCrackle: [],
      brocadeSizzle: [],
    };
    this.fireworkBankGenMs = 0;

    // Buses & master chain nodes
    this.nodes = {
      musicBus: null,
      musicComp: null,
      musicLowPass: null,
      musicVolGain: null,
      musicDuckGain: null,
      sfxBoomBus: null,
      boomGuardHPF: null,
      boomPunchEQ: null,
      sfxSecondaryBoomBus: null,
      secondaryHPF: null,
      sfxPrimaryBus: null,
      sfxPunchShaper: null,
      sfxProcsBus: null,
      sfxProcsDuckGain: null,
      dynProcHPF: null,
      sfxAntiFatigueLPF: null,
      sfxVolGain: null,
      uiBus: null,
      uiVolGain: null,
      reverbSendHPF: null,
      reverbNode: null,
      reverbReturnGain: null,
      // Patch 5D: Open-Air Atmospheric Delay for distant aerial firework thunder (NO room reverb!)
      openSkyRumbleSend: null,
      openSkyLPF: null,
      openSkyDelayL: null,
      openSkyDelayR: null,
      openSkyPanL: null,
      openSkyPanR: null,
      openSkyFeedback: null,
      openSkyReturnGain: null,
      // Patch 5D: Dedicated 3-Band Tube Guitar Amp & Cabinet Bus (created ONCE at startup!)
      guitarAmpIn: null,
      guitarPreGain: null,
      guitarWaveShaper: null,
      guitarLowShelf: null,
      guitarMidGrowl: null,
      guitarCabinetLPF: null,
      guitarAmpOut: null,
      masterIn: null,
      masterSafeHPF: null,
      glueCompressor: null,
      trimGain: null,
      masterLimiter: null,
      softClipper: null,
      masterVolGain: null,
    };

    // Voice & rate-limiting tracking (Patch 5I: 3 strictly isolated SFX tiers!)
    this.activeSfxVoices = 0;
    this.peakSfxVoices = 0;
    this.activeBoomVoices = 0;
    this.peakBoomVoices = 0;
    this.activeSecondaryVoices = 0;
    this.peakSecondaryVoices = 0;
    this.activeEnemyVoices = 0;
    this.peakEnemyVoices = 0;
    this.droppedVoices = 0;
    this.rateLimitedCount = 0;
    this.categoryLastTime = new Map();

    // Callbacks wired by MusicConductor
    this._onUnlockCallbacks = [];
    this._onVisibilityCallbacks = [];
    this._onStyleCallbacks = [];
    this._listenersAttached = false;
    this._cameraCenterX = 320;
    this._viewportHalfW = 320;
  }

  onUnlock(cb) {
    if (typeof cb !== 'function') return;
    this._onUnlockCallbacks.push(cb);
    if (this.initialized) {
      try { cb(this.ctx); } catch { /* ignore */ }
    }
  }

  onVisibilityChange(cb) {
    if (typeof cb === 'function') {
      this._onVisibilityCallbacks.push(cb);
    }
  }

  onMusicStyleChange(cb) {
    if (typeof cb === 'function') {
      this._onStyleCallbacks.push(cb);
    }
  }

  attachBrowserListeners() {
    if (this._listenersAttached || typeof window === 'undefined') return;
    this._listenersAttached = true;

    const gestureUnlock = () => {
      this.unlock();
      if (this.unlocked && typeof window.removeEventListener === 'function') {
        window.removeEventListener('pointerdown', gestureUnlock, true);
        window.removeEventListener('keydown', gestureUnlock, true);
      }
    };
    window.addEventListener('pointerdown', gestureUnlock, true);
    window.addEventListener('keydown', gestureUnlock, true);

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          this.suspendedByHidden = true;
          if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
            this.ctx.suspend().catch(() => {});
          }
          for (const cb of this._onVisibilityCallbacks) {
            try { cb(true, this.ctx); } catch { /* ignore */ }
          }
        } else {
          this.suspendedByHidden = false;
          if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
            this.ctx.resume().catch(() => {});
          }
          for (const cb of this._onVisibilityCallbacks) {
            try { cb(false, this.ctx); } catch { /* ignore */ }
          }
        }
      });
    }
  }

  initWithContext(ctx) {
    if (!ctx) return false;
    if (this.initialized && this.ctx === ctx) return true;

    this.ctx = ctx;
    this.activeSfxVoices = 0;
    this.peakSfxVoices = 0;
    this.activeBoomVoices = 0;
    this.peakBoomVoices = 0;
    this.activeSecondaryVoices = 0;
    this.peakSecondaryVoices = 0;
    this.activeEnemyVoices = 0;
    this.peakEnemyVoices = 0;
    this.droppedVoices = 0;
    this.rateLimitedCount = 0;
    this.categoryLastTime.clear();

    // 1. Pre-allocate startup buffers ONCE
    this.buffers.whiteNoise = buildWhiteNoise(ctx, 2.5);
    this.buffers.pinkNoise = buildPinkNoise(ctx, 2.5);
    this.buffers.brownNoise = buildBrownNoise(ctx, 2.5);
    this.buffers.poissonCrackle = [
      buildPoissonCrackle(ctx, 0.45, 26),
      buildPoissonCrackle(ctx, 0.45, 34),
    ];

    // Patch 5F: Pre-bake 14-sample Stereo Firework DSP Bank ONCE at unlock (< 30ms!)
    const builtBank = buildFireworkBank(ctx);
    this.fireworkBank = builtBank.bank;
    this.fireworkBankGenMs = builtBank.genMs;

    // 2. Build Master Anti-Clipping Chain (EXACT serial order -> ctx.destination)
    const n = this.nodes;
    n.masterIn = ctx.createGain();
    n.masterIn.gain.value = 1.0;

    // Step 1: masterSafeHPF (42 Hz, Q=0.7)
    n.masterSafeHPF = ctx.createBiquadFilter();
    n.masterSafeHPF.type = 'highpass';
    n.masterSafeHPF.frequency.value = 42;
    n.masterSafeHPF.Q.value = 0.7;

    // Step 2: glueCompressor (generous threshold & slower attack so explosion transients punch cleanly)
    n.glueCompressor = ctx.createDynamicsCompressor();
    n.glueCompressor.threshold.value = -8;
    n.glueCompressor.knee.value = 12;
    n.glueCompressor.ratio.value = 2.6;
    n.glueCompressor.attack.value = 0.008;
    n.glueCompressor.release.value = 0.14;

    // Step 3: trimGain (0.92 — strong headroom with Master Limiter guaranteeing < 0 dBFS!)
    n.trimGain = ctx.createGain();
    n.trimGain.gain.value = 0.92;

    // Step 4: masterLimiter
    n.masterLimiter = ctx.createDynamicsCompressor();
    n.masterLimiter.threshold.value = -1.5;
    n.masterLimiter.knee.value = 0;
    n.masterLimiter.ratio.value = 20;
    n.masterLimiter.attack.value = 0.001;
    n.masterLimiter.release.value = 0.06;

    // Step 5: softClipper (1024-sample tanh(x * 1.15), oversample: 'none')
    n.softClipper = ctx.createWaveShaper();
    n.softClipper.oversample = 'none';
    n.softClipper.curve = buildSoftClipCurve(1024, 1.15);

    // Step 6: masterVolGain -> destination
    n.masterVolGain = ctx.createGain();
    n.masterVolGain.gain.value = this.settings.muted ? 0 : this.settings.master;

    n.masterIn.connect(n.masterSafeHPF);
    n.masterSafeHPF.connect(n.glueCompressor);
    n.glueCompressor.connect(n.trimGain);
    n.trimGain.connect(n.masterLimiter);
    n.masterLimiter.connect(n.softClipper);
    n.softClipper.connect(n.masterVolGain);
    n.masterVolGain.connect(ctx.destination);

    // 3. Single Shared Procedural Moorer Reverb (0.85s stereo IR, 280 Hz HPF send)
    n.reverbSendHPF = ctx.createBiquadFilter();
    n.reverbSendHPF.type = 'highpass';
    n.reverbSendHPF.frequency.value = 280;
    n.reverbSendHPF.Q.value = 0.7;

    n.reverbNode = ctx.createConvolver();
    n.reverbNode.buffer = buildReverbIR(ctx, 0.85);

    n.reverbReturnGain = ctx.createGain();
    n.reverbReturnGain.gain.value = 1.0;

    n.reverbSendHPF.connect(n.reverbNode);
    n.reverbNode.connect(n.reverbReturnGain);
    n.reverbReturnGain.connect(n.masterIn);

    const connectReverbSend = (src, amount) => {
      const send = ctx.createGain();
      send.gain.value = amount;
      src.connect(send);
      send.connect(n.reverbSendHPF);
      return send;
    };

    // 4. Separate Buses (music, sfxPrimary, sfxProcs, ui)
    // Music bus: musicBus -> musicComp (Patch 5F ceiling headroom!) -> musicLowPass -> musicVolGain -> musicDuckGain -> masterIn
    // Light clean reverb send ONLY for music pads/leads and UI chimes (ZERO explosion room reverb!).
    n.musicBus = ctx.createGain();
    n.musicBus.gain.value = 1.0;

    // Dedicated Music Ceiling Compressor leaving +5 dB clean headroom for Firework impacts!
    n.musicComp = ctx.createDynamicsCompressor();
    n.musicComp.threshold.value = -14;
    n.musicComp.knee.value = 10;
    n.musicComp.ratio.value = 4.0;
    n.musicComp.attack.value = 0.008;
    n.musicComp.release.value = 0.16;

    n.musicLowPass = ctx.createBiquadFilter();
    n.musicLowPass.type = 'lowpass';
    n.musicLowPass.frequency.value = this._targetMusicCutoff();
    n.musicLowPass.Q.value = 0.65;

    n.musicVolGain = ctx.createGain();
    n.musicVolGain.gain.value = this.settings.music * MUSIC_INTERNAL_TRIM;

    n.musicDuckGain = ctx.createGain();
    n.musicDuckGain.gain.value = 1.0;

    n.musicBus.connect(n.musicComp);
    n.musicComp.connect(n.musicLowPass);
    n.musicLowPass.connect(n.musicVolGain);
    n.musicVolGain.connect(n.musicDuckGain);
    n.musicDuckGain.connect(n.masterIn);
    connectReverbSend(n.musicDuckGain, 0.12);

    // Patch 5D: Dedicated 3-Band Tube Guitar Amp & Cabinet Bus (created ONCE at startup!)
    // guitarAmpIn -> preGain (2.2) -> Asymmetric Tube WaveShaper -> LowShelf (+4 dB @ 140 Hz)
    //   -> Mid-Growl Peaking (+5 dB @ 950 Hz, Q = 1.1) -> Steep Cabinet LP (2850 Hz, Q = 0.8) -> guitarAmpOut -> musicBus
    n.guitarAmpIn = ctx.createGain();
    n.guitarAmpIn.gain.value = 1.0;

    n.guitarPreGain = ctx.createGain();
    n.guitarPreGain.gain.value = 2.2;

    n.guitarWaveShaper = ctx.createWaveShaper();
    n.guitarWaveShaper.oversample = 'none';
    n.guitarWaveShaper.curve = buildGuitarOverdriveCurve(1024);

    n.guitarLowShelf = ctx.createBiquadFilter();
    n.guitarLowShelf.type = 'lowshelf';
    n.guitarLowShelf.frequency.value = 140;
    n.guitarLowShelf.gain.value = 4.0;

    n.guitarMidGrowl = ctx.createBiquadFilter();
    n.guitarMidGrowl.type = 'peaking';
    n.guitarMidGrowl.frequency.value = 950;
    n.guitarMidGrowl.Q.value = 1.1;
    n.guitarMidGrowl.gain.value = 5.0;

    n.guitarCabinetLPF = ctx.createBiquadFilter();
    n.guitarCabinetLPF.type = 'lowpass';
    n.guitarCabinetLPF.frequency.value = 2850;
    n.guitarCabinetLPF.Q.value = 0.8;

    n.guitarAmpOut = ctx.createGain();
    n.guitarAmpOut.gain.value = 1.0;

    n.guitarAmpIn.connect(n.guitarPreGain);
    n.guitarPreGain.connect(n.guitarWaveShaper);
    n.guitarWaveShaper.connect(n.guitarLowShelf);
    n.guitarLowShelf.connect(n.guitarMidGrowl);
    n.guitarMidGrowl.connect(n.guitarCabinetLPF);
    n.guitarCabinetLPF.connect(n.guitarAmpOut);
    n.guitarAmpOut.connect(n.musicBus);

    // Patch 5I: 3 Strictly Isolated SFX Tiers!
    // Tier 1: sfxBoomBus (1.38x) -> 55 Hz guard HPF -> 220 Hz +3.5 dB punch EQ -> sfxVolGain -> masterIn
    // COMPLETELY EXEMPT from densityScale attenuation and NEVER blocked by enemy or secondary voices!
    n.sfxVolGain = ctx.createGain();
    n.sfxVolGain.gain.value = this.settings.sfx;
    n.sfxVolGain.connect(n.masterIn);

    n.sfxBoomBus = ctx.createGain();
    n.sfxBoomBus.gain.value = 1.38;

    n.boomGuardHPF = ctx.createBiquadFilter();
    n.boomGuardHPF.type = 'highpass';
    n.boomGuardHPF.frequency.value = 55;
    n.boomGuardHPF.Q.value = 0.7;

    n.boomPunchEQ = ctx.createBiquadFilter();
    n.boomPunchEQ.type = 'peaking';
    n.boomPunchEQ.frequency.value = 220;
    n.boomPunchEQ.Q.value = 0.85;
    n.boomPunchEQ.gain.value = 3.5;

    n.sfxBoomBus.connect(n.boomGuardHPF);
    n.boomGuardHPF.connect(n.boomPunchEQ);
    n.boomPunchEQ.connect(n.sfxVolGain);

    // Tier 2: sfxSecondaryBoomBus -> 180 Hz HPF -> sfxVolGain -> masterIn
    // Keeps split/secondary bursts crisp & snappy with ZERO sub-bass pileup or compressor pumping!
    n.sfxSecondaryBoomBus = ctx.createGain();
    n.sfxSecondaryBoomBus.gain.value = 1.0;

    n.secondaryHPF = ctx.createBiquadFilter();
    n.secondaryHPF.type = 'highpass';
    n.secondaryHPF.frequency.value = 180;
    n.secondaryHPF.Q.value = 0.7;

    n.sfxSecondaryBoomBus.connect(n.secondaryHPF);
    n.secondaryHPF.connect(n.sfxVolGain);

    n.sfxPrimaryBus = ctx.createGain();
    n.sfxPrimaryBus.gain.value = 1.00;
    n.sfxPunchShaper = null;
    n.sfxPrimaryBus.connect(n.sfxVolGain);

    // Tier 3: SFX Procs & Enemy bus: sfxProcsBus -> sfxProcsDuckGain -> dynProcHPF -> sfxAntiFatigueLPF -> sfxVolGain
    // Patch 5D: DRY! Disconnected from indoor room reverb so crackles & sparks stay crisp in open air!
    n.sfxProcsBus = ctx.createGain();
    n.sfxProcsBus.gain.value = 1.0;

    n.sfxProcsDuckGain = ctx.createGain();
    n.sfxProcsDuckGain.gain.value = 1.0;

    n.dynProcHPF = ctx.createBiquadFilter();
    n.dynProcHPF.type = 'highpass';
    n.dynProcHPF.frequency.value = 110;
    n.dynProcHPF.Q.value = 0.7;

    n.sfxAntiFatigueLPF = ctx.createBiquadFilter();
    n.sfxAntiFatigueLPF.type = 'lowpass';
    n.sfxAntiFatigueLPF.frequency.value = 11500;
    n.sfxAntiFatigueLPF.Q.value = 0.7;

    n.sfxProcsBus.connect(n.sfxProcsDuckGain);
    n.sfxProcsDuckGain.connect(n.dynProcHPF);
    n.dynProcHPF.connect(n.sfxAntiFatigueLPF);
    n.sfxAntiFatigueLPF.connect(n.sfxVolGain);

    // Patch 5E: Dedicated Open-Sky Distant Thunder Tail (dual-tap atmospheric delay)
    // Aerial boom layers ONLY send (~0.35) into openSkyRumbleSend:
    //   openSkyLPF (500 Hz, Q = 0.6) -> 115ms Left-biased & 225ms Right-biased taps
    //   subtle feedback (0.22) routed back through the dark 500 Hz LPF -> sfxVolGain!
    n.openSkyRumbleSend = ctx.createGain();
    n.openSkyRumbleSend.gain.value = 1.0;

    n.openSkyLPF = ctx.createBiquadFilter();
    n.openSkyLPF.type = 'lowpass';
    n.openSkyLPF.frequency.value = 500;
    n.openSkyLPF.Q.value = 0.6;

    n.openSkyReturnGain = ctx.createGain();
    n.openSkyReturnGain.gain.value = 0.90;

    n.openSkyRumbleSend.connect(n.openSkyLPF);
    n.openSkyReturnGain.connect(n.sfxVolGain);

    if (typeof ctx.createDelay === 'function') {
      n.openSkyDelayL = ctx.createDelay(0.6);
      n.openSkyDelayL.delayTime.value = 0.115;

      n.openSkyDelayR = ctx.createDelay(0.6);
      n.openSkyDelayR.delayTime.value = 0.225;

      n.openSkyPanL = this.createPanner(-0.52);
      n.openSkyPanR = this.createPanner(0.52);

      n.openSkyFeedback = ctx.createGain();
      n.openSkyFeedback.gain.value = 0.22;

      n.openSkyLPF.connect(n.openSkyDelayL);
      n.openSkyLPF.connect(n.openSkyDelayR);

      n.openSkyDelayL.connect(n.openSkyPanL);
      n.openSkyPanL.connect(n.openSkyReturnGain);

      n.openSkyDelayR.connect(n.openSkyPanR);
      n.openSkyPanR.connect(n.openSkyReturnGain);

      // Rolling open-sky feedback loop through dark 420 Hz LPF
      n.openSkyDelayR.connect(n.openSkyFeedback);
      n.openSkyFeedback.connect(n.openSkyLPF);
    } else {
      n.openSkyLPF.connect(n.openSkyReturnGain);
    }

    // UI bus: uiBus -> uiVolGain -> masterIn (+10% light clean reverb for UI chimes ONLY)
    n.uiBus = ctx.createGain();
    n.uiBus.gain.value = 1.0;

    n.uiVolGain = ctx.createGain();
    n.uiVolGain.gain.value = this.settings.sfx;

    n.uiBus.connect(n.uiVolGain);
    n.uiVolGain.connect(n.masterIn);
    connectReverbSend(n.uiVolGain, 0.10);

    this.initialized = true;
    this.unlocked = true;

    // 5. Chromium Compressor Warm-Up (inaudible 20 Hz pulse @ 1e-5 for 50ms)
    this._runWarmupPulse();

    for (const cb of this._onUnlockCallbacks) {
      try { cb(ctx); } catch { /* ignore */ }
    }
    return true;
  }

  _runWarmupPulse() {
    const ctx = this.ctx;
    if (!ctx || !this.nodes.masterIn) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      safeSetValue(osc.frequency, 20, t);
      safeSetValue(g.gain, 1e-5, t);
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.05);
      osc.connect(g);
      g.connect(this.nodes.masterIn);
      osc.onended = () => {
        disconnectSafe(osc);
        disconnectSafe(g);
      };
      osc.start(t);
      osc.stop(t + 0.065);
    } catch {
      // Ignore if mock lacks oscillator warmup
    }
  }

  unlock() {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended' && !this.suspendedByHidden && typeof this.ctx.resume === 'function') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      return this.initWithContext(ctx);
    } catch {
      return false;
    }
  }

  isReady() {
    return Boolean(this.initialized && this.ctx && this.ctx.state !== 'closed');
  }

  get currentTime() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ---- Volume & Mute Persistence ----
  getSettings() {
    return { ...this.settings };
  }

  setVolume(channel, value) {
    const v = clamp01(value);
    if (channel !== 'master' && channel !== 'music' && channel !== 'sfx') return;
    this.settings[channel] = v;
    saveSettings(this.settings);
    this._applyVolumes();
  }

  setMuted(muted) {
    this.settings.muted = Boolean(muted);
    saveSettings(this.settings);
    this._applyVolumes();
    return this.settings.muted;
  }

  toggleMute() {
    return this.setMuted(!this.settings.muted);
  }

  getMusicStyle() {
    return sanitizeMusicStyle(this.settings.musicStyle);
  }

  setMusicStyle(style) {
    const next = sanitizeMusicStyle(style);
    this.settings.musicStyle = next;
    saveSettings(this.settings);
    for (const cb of this._onStyleCallbacks) {
      try { cb(next); } catch { /* ignore */ }
    }
    return next;
  }

  _applyVolumes() {
    if (!this.ctx || !this.initialized) return;
    const t = this.ctx.currentTime;
    const masterTarget = this.settings.muted ? 0 : this.settings.master;
    safeSetTarget(this.nodes.masterVolGain.gain, masterTarget, t, 0.018);
    safeSetTarget(this.nodes.musicVolGain.gain, this.settings.music * MUSIC_INTERNAL_TRIM, t, 0.025);
    safeSetTarget(this.nodes.sfxVolGain.gain, this.settings.sfx, t, 0.02);
    safeSetTarget(this.nodes.uiVolGain.gain, this.settings.sfx, t, 0.02);
  }

  // ---- Camera Pan Helper ----
  setCameraView(cameraX, viewportW = 640) {
    this._viewportHalfW = Math.max(1, viewportW / 2);
    this._cameraCenterX = (Number.isFinite(cameraX) ? cameraX : 0) + this._viewportHalfW;
  }

  computePan(worldX) {
    if (!Number.isFinite(worldX)) return 0;
    const norm = (worldX - this._cameraCenterX) / this._viewportHalfW;
    return Math.max(-0.65, Math.min(0.65, norm * 0.65));
  }

  // ---- Voice Budget, Rate Limiting & Acoustic Crowd Scaling ----
  canSpawnVoice(priority = 2, category = null) {
    if (!this.isReady() || this.settings.muted || this.settings.master <= 0 || this.settings.sfx <= 0) {
      return false;
    }
    const p = Math.max(0, Math.min(3, priority | 0));
    const cap = VOICE_PRIORITY_CAPS[p] ?? MAX_SFX_VOICES;
    if (this.activeSfxVoices >= cap || this.activeSfxVoices >= MAX_SFX_VOICES) {
      this.droppedVoices++;
      return false;
    }
    if (category && Object.prototype.hasOwnProperty.call(CATEGORY_MIN_GAPS, category)) {
      const now = this.ctx.currentTime;
      const last = this.categoryLastTime.get(category);
      if (last !== undefined && now - last < CATEGORY_MIN_GAPS[category]) {
        this.rateLimitedCount++;
        return false;
      }
      this.categoryLastTime.set(category, now);
    }
    return true;
  }

  getCrowdScale(isPrimary = false) {
    if (isPrimary) {
      // Patch 5I: Primary firework explosions & player booms are 100% EXEMPT from densityScale!
      return 1.0;
    }
    // Patch 5I: densityScale applies ONLY to enemy SFX & minor proc ticks based on enemy voices!
    return Math.max(0.48, 1 / Math.pow(Math.max(1, this.activeEnemyVoices - 1), 0.34));
  }

  getPrimaryCrowdScale() {
    return 1.0;
  }

  _updateDynamicProcHPF() {
    if (!this.ctx || !this.nodes.dynProcHPF) return;
    const v = this.activeEnemyVoices;
    const targetHz = v >= 5 ? 320 : v >= 3 ? 200 : 110;
    safeSetTarget(this.nodes.dynProcHPF.frequency, targetHz, this.ctx.currentTime, 0.045);
  }

  _checkCategoryGap(category) {
    if (!category || !Object.prototype.hasOwnProperty.call(CATEGORY_MIN_GAPS, category)) return true;
    const now = this.ctx.currentTime;
    const last = this.categoryLastTime.get(category);
    if (last !== undefined && now - last < CATEGORY_MIN_GAPS[category]) {
      this.rateLimitedCount++;
      return false;
    }
    this.categoryLastTime.set(category, now);
    return true;
  }

  // Dedicated isolated pool acquirer: pool = 'boom' | 'secondary' | 'enemy' | 'immortal' | 'general'
  acquireIsolatedVoice(pool = 'general', priority = 2, durationSec = 0.25, category = null) {
    if (!this.isReady() || this.settings.muted || this.settings.master <= 0 || this.settings.sfx <= 0) {
      return null;
    }
    if (pool === 'immortal') {
      // P0 Immortal (e.g., playPlayerHurt): NEVER blocked by enemy, secondary, or boom caps!
      return () => {};
    }
    if (pool === 'boom') {
      if (this.activeBoomVoices >= MAX_BOOM_VOICES) {
        this.droppedVoices++;
        return null;
      }
      if (!this._checkCategoryGap(category)) return null;
      this.activeBoomVoices++;
      if (this.activeBoomVoices > this.peakBoomVoices) this.peakBoomVoices = this.activeBoomVoices;
      let released = false;
      let safetyTimer = null;
      const release = () => {
        if (released) return;
        released = true;
        if (safetyTimer !== null && typeof clearTimeout === 'function') {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        this.activeBoomVoices = Math.max(0, this.activeBoomVoices - 1);
      };
      if (typeof setTimeout === 'function' && Number.isFinite(durationSec) && durationSec > 0) {
        const ms = Math.max(40, Math.ceil((durationSec + 0.08) * 1000));
        safetyTimer = setTimeout(release, ms);
        if (safetyTimer && typeof safetyTimer.unref === 'function') safetyTimer.unref();
      }
      return release;
    }
    if (pool === 'secondary') {
      if (this.activeSecondaryVoices >= MAX_SECONDARY_VOICES) {
        this.droppedVoices++;
        return null;
      }
      if (!this._checkCategoryGap(category)) return null;
      this.activeSecondaryVoices++;
      if (this.activeSecondaryVoices > this.peakSecondaryVoices) this.peakSecondaryVoices = this.activeSecondaryVoices;
      let released = false;
      let safetyTimer = null;
      const release = () => {
        if (released) return;
        released = true;
        if (safetyTimer !== null && typeof clearTimeout === 'function') {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        this.activeSecondaryVoices = Math.max(0, this.activeSecondaryVoices - 1);
      };
      if (typeof setTimeout === 'function' && Number.isFinite(durationSec) && durationSec > 0) {
        const ms = Math.max(40, Math.ceil((durationSec + 0.08) * 1000));
        safetyTimer = setTimeout(release, ms);
        if (safetyTimer && typeof safetyTimer.unref === 'function') safetyTimer.unref();
      }
      return release;
    }
    if (pool === 'enemy') {
      if (this.activeEnemyVoices >= MAX_ENEMY_VOICES) {
        this.droppedVoices++;
        return null;
      }
      if (!this._checkCategoryGap(category)) return null;
      this.activeEnemyVoices++;
      if (this.activeEnemyVoices > this.peakEnemyVoices) this.peakEnemyVoices = this.activeEnemyVoices;
      this._updateDynamicProcHPF();
      let released = false;
      let safetyTimer = null;
      const release = () => {
        if (released) return;
        released = true;
        if (safetyTimer !== null && typeof clearTimeout === 'function') {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        this.activeEnemyVoices = Math.max(0, this.activeEnemyVoices - 1);
        this._updateDynamicProcHPF();
      };
      if (typeof setTimeout === 'function' && Number.isFinite(durationSec) && durationSec > 0) {
        const ms = Math.max(40, Math.ceil((durationSec + 0.08) * 1000));
        safetyTimer = setTimeout(release, ms);
        if (safetyTimer && typeof safetyTimer.unref === 'function') safetyTimer.unref();
      }
      return release;
    }
    return this.acquireVoice(priority, durationSec, category);
  }

  // Register a general voice slot; returns a release() function that is idempotent
  acquireVoice(priority = 2, durationSec = 0.25, category = null) {
    if (!this.canSpawnVoice(priority, category)) return null;
    this.activeSfxVoices = Math.min(MAX_SFX_VOICES, this.activeSfxVoices + 1);
    if (this.activeSfxVoices > this.peakSfxVoices) {
      this.peakSfxVoices = this.activeSfxVoices;
    }
    this._updateDynamicProcHPF();

    let released = false;
    let safetyTimer = null;
    const release = () => {
      if (released) return;
      released = true;
      if (safetyTimer !== null && typeof clearTimeout === 'function') {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      this._updateDynamicProcHPF();
    };

    if (typeof setTimeout === 'function' && Number.isFinite(durationSec) && durationSec > 0) {
      const ms = Math.max(40, Math.ceil((durationSec + 0.08) * 1000));
      safetyTimer = setTimeout(release, ms);
      if (safetyTimer && typeof safetyTimer.unref === 'function') safetyTimer.unref();
    }
    return release;
  }

  // ---- Musical Sidechain Ducking & SFX Procs Ducking ----
  duckMusic(targetGain = 0.68, recoverSec = 0.25) {
    if (!this.isReady() || !this.nodes.musicDuckGain) return;
    const t = this.ctx.currentTime;
    const g = this.nodes.musicDuckGain.gain;
    const safeTarget = Math.max(0.25, Math.min(1.0, targetGain));
    const rec = Math.max(0.06, recoverSec);
    if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(t);
    safeSetTarget(g, safeTarget, t, 0.006);
    safeSetTarget(g, 1.0, t + 0.016, rec * 0.36);
  }

  duckProcs(targetGain = 0.32, recoverSec = 0.19) {
    if (!this.isReady() || !this.nodes.sfxProcsDuckGain) return;
    const t = this.ctx.currentTime;
    const g = this.nodes.sfxProcsDuckGain.gain;
    const safeTarget = Math.max(0.10, Math.min(1.0, targetGain));
    const rec = Math.max(0.05, recoverSec);
    if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(t);
    safeSetTarget(g, safeTarget, t, 0.005);
    safeSetTarget(g, 1.0, t + 0.025, rec * 0.36);
  }

  _targetMusicCutoff() {
    if (this.previewModeActive) return 9500; // Audio Mixer Live Preview: keep filter open!
    if (this.zoneModeActive) return 850;     // Calm Reward / Sanctuary Zone Mode
    return 18000;
  }

  setZoneMode(active, previewOpen = undefined) {
    this.zoneModeActive = Boolean(active);
    if (previewOpen !== undefined) {
      this.previewModeActive = Boolean(previewOpen);
    }
    if (!this.isReady() || !this.nodes.musicLowPass) return;
    const t = this.ctx.currentTime;
    const targetHz = this._targetMusicCutoff();
    const tc = (this.zoneModeActive && !this.previewModeActive) ? 0.09 : 0.075;
    safeSetTarget(this.nodes.musicLowPass.frequency, targetHz, t, tc);
  }

  setPreviewMode(active) {
    this.previewModeActive = Boolean(active);
    if (!this.isReady() || !this.nodes.musicLowPass) return;
    const t = this.ctx.currentTime;
    safeSetTarget(this.nodes.musicLowPass.frequency, this._targetMusicCutoff(), t, 0.065);
  }

  // ---- Pre-Baked Stereo Firework Bank Helper (Patch 5F) ----
  getFireworkBuffer(name, variantIdx = -1) {
    const list = this.fireworkBank && this.fireworkBank[name];
    if (!Array.isArray(list) || list.length === 0) return null;
    const idx = (variantIdx >= 0 && variantIdx < list.length)
      ? variantIdx
      : Math.floor(Math.random() * list.length);
    return { buffer: list[idx], variantIdx: idx };
  }

  getBankSource(name, variantIdx = -1) {
    if (!this.ctx) return null;
    const entry = this.getFireworkBuffer(name, variantIdx);
    if (!entry || !entry.buffer) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = false;
    return { src, buffer: entry.buffer, variantIdx: entry.variantIdx };
  }

  // ---- Noise Buffer Helper (Randomized Offset Prevents Comb-Filtering!) ----
  getNoiseSource(type = 'pink') {
    if (!this.ctx) return null;
    let buf = this.buffers.pinkNoise;
    let maxOffset = 1.4;
    if (type === 'white') {
      buf = this.buffers.whiteNoise;
    } else if (type === 'brown') {
      buf = this.buffers.brownNoise;
    } else if (type === 'crackle') {
      const list = this.buffers.poissonCrackle;
      buf = list[Math.floor(Math.random() * list.length)] || this.buffers.pinkNoise;
      maxOffset = 0.12;
    }
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    return { src, offset: Math.random() * maxOffset };
  }

  // Create stereo panner safely (falls back to passthrough GainNode if mock lacks createStereoPanner)
  createPanner(pan = 0) {
    const clamped = Math.max(-0.65, Math.min(0.65, pan));
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamped;
      return p;
    }
    const g = this.ctx.createGain();
    g.gain.value = 1.0;
    return g;
  }

  // Reset voice state cleanly (used in tests or teardown)
  resetStats() {
    this.activeSfxVoices = 0;
    this.peakSfxVoices = 0;
    this.activeBoomVoices = 0;
    this.peakBoomVoices = 0;
    this.activeSecondaryVoices = 0;
    this.peakSecondaryVoices = 0;
    this.activeEnemyVoices = 0;
    this.peakEnemyVoices = 0;
    this.droppedVoices = 0;
    this.rateLimitedCount = 0;
    this.categoryLastTime.clear();
  }
}

export const AudioEngine = new AudioEngineImpl();
AudioEngine.attachBrowserListeners();
