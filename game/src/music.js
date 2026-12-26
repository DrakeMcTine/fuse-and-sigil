// Harmonic Conductor & 3 Composed 8-Bar Music Styles — Patch 5D
// Zero external audio files. Chris Wilson "Tale of Two Clocks" lookahead scheduler (128 steps = 8 bars).
// Each style has its OWN hand-authored 8-bar composition (Motif A / Motif B per biome),
// OWN drum kit, OWN instrument chain, and OWN unmistakable musical identity:
//   - 'arcane':     Imperial Taiko Matsuri & Plucked Koto (Hirajōshi, 118-132 BPM)
//   - 'rock':       Heavy Metal Gallop & Twin Harmonized Lead Guitars (Natural Minor, 140-150 BPM)
//   - 'electronic': 1980s Outrun / Darksynth (Night Drive i-VI-III-VII & Phrygian i-bII-i-VII, 126-138 BPM)

import {
  AudioEngine,
  SAFE_FLOOR,
  safeFloor,
  safeSetValue,
  safeExpRamp,
  safeSetTarget,
} from './audio.js';

export const BIOME_MUSIC_PROFILES = {
  palace_courtyard: {
    id: 'palace_courtyard',
    rootMidi: 50, // D3
    bpmDelta: -3, // Slightly stately
    motifIndex: 0, // Motif A
    mood: 'imperial',
    sfxScaleOffsets: [0, 3, 5, 7, 10], // Minor pentatonic — zero half-step clash w/ Hirajōshi or Phrygian!
  },
  sunken_gardens: {
    id: 'sunken_gardens',
    rootMidi: 52, // E3
    bpmDelta: -5, // Calm drifting waters
    motifIndex: 1, // Motif B
    mood: 'aquatic',
    sfxScaleOffsets: [0, 3, 5, 7, 10],
  },
  powder_arsenal: {
    id: 'powder_arsenal',
    rootMidi: 54, // F#3
    bpmDelta: 2,
    motifIndex: 0,
    mood: 'industrial',
    sfxScaleOffsets: [0, 3, 5, 7, 10],
  },
  prism_observatory: {
    id: 'prism_observatory',
    rootMidi: 55, // G3
    bpmDelta: 0,
    motifIndex: 1,
    mood: 'celestial',
    sfxScaleOffsets: [0, 3, 5, 7, 10],
  },
  frozen_rooftops: {
    id: 'frozen_rooftops',
    rootMidi: 57, // A3
    bpmDelta: 4,
    motifIndex: 0,
    mood: 'synthwave',
    sfxScaleOffsets: [0, 3, 5, 7, 10],
  },
  cinder_foundry: {
    id: 'cinder_foundry',
    rootMidi: 48, // C3
    bpmDelta: 6, // Driving furnace tempo
    motifIndex: 1,
    mood: 'heroic',
    sfxScaleOffsets: [0, 3, 5, 7, 10],
  },
};

export const SCALES = {
  hirajoshi: [0, 2, 3, 7, 8],          // D, E, F, A, Bb (dramatic half-steps & major-3rd leaps!)
  naturalMinor: [0, 2, 3, 5, 7, 8, 10], // Classic Action-Metal Natural Minor
  phrygian: [0, 1, 3, 5, 7, 8, 10],     // Menacing Darksynth Phrygian (i - bII - i - VII)
};

// =========================================================================
// STYLE 1 — ARCANE: Imperial Taiko Matsuri & Plucked Koto (8 bars x 16 steps)
// Hirajōshi degree encoding: null = rest, 0..4 = lower octave (D4..Bb4),
//   5..9 = upper octave (D5..Bb5 capped <= 880 Hz!),
//   note string '2^' means expressive quick grace-note bend from half-step below!
// =========================================================================
const MATSURI_CHU_DAIKO = [1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1];
const MATSURI_CHU_ACCENT = [1.0, 0, 0, 0, 0.85, 0, 0.48, 0.72, 0.92, 0, 0, 0, 0.82, 0, 0.50, 0.76];
const MATSURI_SHIME_KA = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0];

const ARCANE_MOTIF_A = [
  // Section A (Bars 1-2): Iconic D-E-F-A-Bb festival statement
  [0, null, 1, null, '2^', null, null, 3, 3, null, '4^', null, 3, null, 2, null],
  [2, null, 1, null, 0, null, null, null, 3, null, 2, null, 1, null, 0, null],
  // Section A' (Bars 3-4): Rising response + Bar-4 mini-turnaround
  [0, null, 2, null, 3, null, '4^', null, 5, null, 3, null, 2, null, 1, null],
  [2, null, 3, null, 2, null, 1, null, 0, null, 1, null, 2, 3, 2, null],
  // Section B (Bars 5-6): Soaring upper Koto leap (F->A->D->Bb!)
  [5, null, null, 4, 3, null, 2, null, 3, null, '4^', null, 5, null, null, null],
  [4, null, 3, null, 2, null, 3, null, 1, null, 2, null, 0, null, null, null],
  // Climax + Bar-8 Turnaround (Bars 7-8)
  [3, null, 5, null, 4, null, 3, null, 5, null, 4, null, 3, null, 2, null],
  ['4^', null, 3, null, 2, null, 1, null, 2, null, 3, null, 1, null, 0, null],
];

const ARCANE_MOTIF_B = [
  // Section A (Bars 1-2): Dramatic low-to-high lantern sweep
  [0, null, null, 0, 3, null, 2, null, 1, null, '2^', null, 3, null, null, null],
  [4, null, 3, null, 2, null, 1, null, 0, null, 2, null, 1, null, 0, null],
  // Section A' (Bars 3-4)
  [2, null, 3, null, 5, null, 4, null, 3, null, 2, null, 3, null, null, null],
  [4, null, 3, null, 2, null, 0, null, 1, null, '2^', null, 3, 2, 1, null],
  // Section B (Bars 5-6)
  [3, null, 4, null, 5, null, null, 4, 3, null, 2, null, 3, null, 4, null],
  [5, null, 4, null, 3, null, 2, null, 1, null, '2^', null, 0, null, null, null],
  // Climax + Bar-8 Turnaround (Bars 7-8)
  [0, null, 3, null, '4^', null, 5, null, 4, null, 3, null, 2, null, 3, null],
  [5, null, 3, null, 4, null, 2, null, 3, null, 1, null, 2, null, 0, null],
];

// Shakuhachi flute swells (barNum -> [midiDegreeOffset, sustainSteps])
const ARCANE_FLUTE_A = { 0: 0, 2: 3, 4: 4, 6: 3 };
const ARCANE_FLUTE_B = { 0: 3, 2: 2, 4: 5, 6: 4 };

// =========================================================================
// STYLE 2 — ROCK: Heavy Metal Gallop & Twin Harmonized Lead Guitars (8 bars)
// =========================================================================
// Classic metal gallop: 1 · 3 4 | 5 · 7 8 | 9 · 11 12 | 13 · 15 16
const ROCK_GALLOP_STEPS = new Set([0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]);

// Motif A: i5 -> VII5 -> VI5 -> V5 (classic Iron Maiden epic march!)
const ROCK_CHORDS_A = [0, 6, 5, 4, 0, 6, 5, 4];
// Motif B: i5 -> VI5 -> VII5 -> i5 (driving heroic battle riff!)
const ROCK_CHORDS_B = [0, 5, 6, 0, 0, 5, 6, 4];

// Twin harmonized lead melody (Natural Minor scale degrees, null = rest; harmony plays +2 diatonic 3rd!)
const ROCK_LEAD_A = [
  // Section A (Bars 1-2)
  [4, null, null, null, 3, null, 2, null, 4, null, null, null, 2, null, 1, null],
  [2, null, null, null, 1, null, 0, null, 2, null, 1, null, 0, null, null, null],
  // Section A' (Bars 3-4)
  [5, null, null, null, 4, null, 3, null, 5, null, 4, null, 3, null, 2, null],
  [4, null, 3, null, 2, null, 3, null, 4, null, null, null, null, null, null, null], // Bar 4 drum tom fill room!
  // Section B (Bars 5-6): Soaring chorus climb
  [7, null, null, null, 6, null, 5, null, 4, null, 5, null, 6, null, null, null],
  [6, null, null, null, 5, null, 4, null, 3, null, 4, null, 5, null, null, null],
  // Climax + Bar-8 turnaround (Bars 7-8)
  [7, null, 6, null, 5, null, 4, null, 5, null, 4, null, 3, null, 2, null],
  [4, null, null, null, 3, null, 2, null, 1, null, 0, null, null, null, null, null], // Bar 8 descending toms!
];

const ROCK_LEAD_B = [
  // Section A (Bars 1-2)
  [0, null, 2, null, 4, null, null, null, 5, null, 4, null, 2, null, null, null],
  [3, null, 2, null, 1, null, 0, null, 2, null, null, null, 4, null, null, null],
  // Section A' (Bars 3-4)
  [4, null, 5, null, 6, null, null, null, 7, null, 6, null, 5, null, 4, null],
  [5, null, 4, null, 3, null, 2, null, 4, null, null, null, null, null, null, null],
  // Section B (Bars 5-6)
  [7, null, null, null, 4, null, 5, null, 6, null, null, null, 5, null, 4, null],
  [6, null, null, null, 5, null, 4, null, 2, null, 3, null, 4, null, null, null],
  // Climax + Bar-8 turnaround (Bars 7-8)
  [7, null, 5, null, 6, null, 4, null, 5, null, 3, null, 4, null, 2, null],
  [3, null, 2, null, 1, null, 0, null, 4, null, null, null, null, null, null, null],
];

// =========================================================================
// STYLE 3 — ELECTRONIC: 1980s Outrun / Darksynth (8 bars x 16 steps)
// =========================================================================
// Normal Rooms: Night Drive (i - VI - III - VII -> Am - F - C - G transposed)
const ELEC_CHORDS_NIGHT = [0, 5, 2, 6, 0, 5, 2, 6];
// Bosses & Loop 2+ Eclipse: Darksynth Phrygian (i - bII - i - VII -> Am - Bb - Am - G transposed)
const ELEC_CHORDS_DARK = [0, 1, 0, 6, 0, 1, 0, 6];

// Voice-led smooth analog pad voicings (relative semitones from rootMidi, moving only 1-2 notes per bar!)
const VOICE_LED_NIGHT_PADS = [
  [0, 3, 7],   // i   (A C E)
  [-4, 0, 5],  // VI  (F A C -> only E->F moves!)
  [-5, 0, 4],  // III (E? Wait: C E G -> G(-5), C(0), E(4) -> only F->G & A->C? Actually C(0), E(4), G(-5) moves 1 note from F A C!)
  [-5, -1, 2], // VII (G B D -> G stays, C->B, E->D)
];
const VOICE_LED_DARK_PADS = [
  [0, 3, 7],   // i   (A C E)
  [1, 5, 8],   // bII (Bb D F)
  [0, 3, 7],   // i   (A C E)
  [-2, 2, 7],  // VII (G B D)
];

// Authored 2-beat melodic bass walk-downs at end of Bars 4 & 8 (steps 8..15 semitone offsets)
const ELEC_WALKDOWN_NIGHT = [10, 10, 8, 8, 7, 7, 5, 3]; // Smooth descent back into i!
const ELEC_WALKDOWN_DARK = [10, 8, 7, 5, 3, 1, 1, 0];   // Menacing Phrygian half-step drop into i!

// Catchy 8-bar neon synthwave lead melodies (scale degrees, null = rest)
const ELEC_LEAD_A = [
  // Section A (Bars 1-2)
  [4, null, null, 4, 2, null, 4, null, 5, null, null, null, 4, null, 2, null],
  [3, null, null, 3, 0, null, 3, null, 2, null, null, null, null, null, null, null],
  // Section A' (Bars 3-4)
  [4, null, 5, null, 6, null, 4, null, 7, null, null, null, 6, null, 4, null],
  [5, null, 4, null, 2, null, 3, null, 4, null, null, null, null, null, null, null],
  // Section B (Bars 5-6)
  [7, null, null, 6, 4, null, null, 4, 5, null, 6, null, 7, null, null, null],
  [6, null, null, 4, 3, null, 2, null, 4, null, null, null, 2, null, null, null],
  // Climax + Bar-8 turnaround (Bars 7-8)
  [7, null, 6, null, 4, null, 5, null, 6, null, 4, null, 3, null, 2, null],
  [4, null, 2, null, 3, null, 1, null, 0, null, null, null, null, null, null, null],
];

const ELEC_LEAD_B = [
  // Section A (Bars 1-2)
  [0, null, 2, null, 4, null, null, 4, 2, null, 4, null, 5, null, null, null],
  [3, null, 2, null, 0, null, null, 2, 3, null, 4, null, 2, null, null, null],
  // Section A' (Bars 3-4)
  [4, null, 6, null, 7, null, null, 6, 5, null, 4, null, 2, null, null, null],
  [3, null, 4, null, 5, null, 4, null, 2, null, null, null, null, null, null, null],
  // Section B (Bars 5-6)
  [7, null, 7, null, 6, null, 4, null, 5, null, 5, null, 4, null, 2, null],
  [6, null, 6, null, 4, null, 2, null, 3, null, 4, null, 0, null, null, null],
  // Climax + Bar-8 turnaround (Bars 7-8)
  [4, null, 5, null, 6, null, 7, null, 6, null, 5, null, 4, null, 2, null],
  [3, null, 2, null, 1, null, 0, null, null, null, null, null, null, null, null, null],
];

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Deterministic Bjorklund Euclidean rhythm generator (kept exported for compatibility)
export function euclidean(pulses, steps) {
  const s = Math.max(1, Math.floor(steps || 16));
  const p = Math.max(0, Math.min(s, Math.floor(pulses || 0)));
  if (p === 0) return new Array(s).fill(false);
  if (p === s) return new Array(s).fill(true);
  const pattern = new Array(s);
  for (let i = 0; i < s; i++) {
    pattern[i] = Math.floor(((i + 1) * p) / s) > Math.floor((i * p) / s);
  }
  return pattern;
}

function disconnectSafe(node) {
  if (!node) return;
  try {
    if (typeof node.disconnect === 'function') node.disconnect();
  } catch {
    // ignore
  }
}

class MusicConductorImpl {
  constructor() {
    this.biomeId = 'palace_courtyard';
    this.profile = BIOME_MUSIC_PROFILES.palace_courtyard;
    this.style = AudioEngine.getMusicStyle(); // 'arcane' | 'rock' | 'electronic'
    this.isEclipse = false;
    this.isTimeSlowed = false;
    this.zoneMode = false;
    this.previewMode = false;
    this.intensity = 0; // 0: Title/Sanctuary/Cleared, 1: Wave 1, 2: Active Combat, 3: Boss/Eclipse Heavy
    this.seed = 'SIGIL-4821';

    this.bpm = this._computeStyleBpm(this.profile);
    this.beatDuration = 60 / this.bpm;
    this.sixteenthDuration = this.beatDuration / 4;
    this.nextSixteenthTime = 0;
    this.stepIndex = 0; // 0..127 (full 8-bar composition!)
    this.currentBar = 0;
    this.currentChordDegree = 0;
    this.currentRootMidi = this.profile.rootMidi;

    // Scheduler state
    this._timerId = null;
    this._running = false;
    this._pausedByHidden = false;
    this._nodesReady = false;

    // Band-limited PeriodicWaves
    this._warmWave = null;
    this._bassWave = null;
    this._sawWave = null;

    // Stem buses & stereo dotted-eighth delay
    this._timeWarpLPF = null;
    this._padBus = null;
    this._bassBus = null;
    this._arpBus = null;
    this._leadBus = null;
    this._drumBus = null;
    this._guitarSendBus = null;

    this._delayL = null;
    this._delayR = null;
    this._delayLPF = null;
    this._delayFeedback = null;
    this._delayWet = null;

    // Lightweight per-session telemetry counters (great for verification!)
    this.telemetry = this._freshTelemetry();

    AudioEngine.onUnlock((ctx) => {
      this._initNodes(ctx);
      this.start();
    });
    AudioEngine.onVisibilityChange((hidden, ctx) => {
      this._pausedByHidden = hidden;
      if (!hidden && ctx) {
        this.resync(ctx.currentTime + 0.05);
      }
    });
    AudioEngine.onMusicStyleChange((nextStyle) => {
      this._applyStyleChange(nextStyle);
    });
  }

  _freshTelemetry() {
    return {
      taikoOdaiko: 0,
      taikoChu: 0,
      taikoRim: 0,
      kotoPlucks: 0,
      fluteSwells: 0,
      rockGallops: 0,
      rockPowerChords: 0,
      rockTwinLeads: 0,
      rockToms: 0,
      rockDoubleKick: 0,
      elecFourFloor: 0,
      elecGatedSnare: 0,
      elecOctaveBass: 0,
      elecArpBass: 0,
      elecWalkdown: 0,
      elecLeads: 0,
      elecPhrygian: 0,
    };
  }

  resetTelemetry() {
    this.telemetry = this._freshTelemetry();
  }

  _initNodes(ctx) {
    if (!ctx || !AudioEngine.nodes.musicBus || this._nodesReady) return;

    if (typeof ctx.createPeriodicWave === 'function') {
      const n = 17;
      const realPad = new Float32Array(n);
      const imagPad = new Float32Array(n);
      const realBass = new Float32Array(n);
      const imagBass = new Float32Array(n);
      const realSaw = new Float32Array(n);
      const imagSaw = new Float32Array(n);
      for (let k = 1; k < n; k++) {
        const amp = 1 / Math.pow(k, 1.32);
        imagPad[k] = k % 2 === 1 ? amp : amp * 0.55;
        imagBass[k] = 1 / Math.pow(k, 1.12);
        imagSaw[k] = 1 / Math.pow(k, 1.02);
      }
      this._warmWave = ctx.createPeriodicWave(realPad, imagPad, { disableNormalization: false });
      this._bassWave = ctx.createPeriodicWave(realBass, imagBass, { disableNormalization: false });
      this._sawWave = ctx.createPeriodicWave(realSaw, imagSaw, { disableNormalization: false });
    }

    this._timeWarpLPF = ctx.createBiquadFilter();
    this._timeWarpLPF.type = 'lowpass';
    this._timeWarpLPF.frequency.value = this.isTimeSlowed ? 980 : 14000;
    this._timeWarpLPF.Q.value = 0.7;
    this._timeWarpLPF.connect(AudioEngine.nodes.musicBus);

    this._padBus = ctx.createGain();
    this._padBus.gain.value = 0.34;
    this._padBus.connect(this._timeWarpLPF);

    this._bassBus = ctx.createGain();
    this._bassBus.gain.value = 0.48;
    this._bassBus.connect(this._timeWarpLPF);

    this._arpBus = ctx.createGain();
    this._arpBus.gain.value = 0.34;
    this._arpBus.connect(this._timeWarpLPF);

    this._leadBus = ctx.createGain();
    this._leadBus.gain.value = 0.34;
    this._leadBus.connect(this._timeWarpLPF);

    this._drumBus = ctx.createGain();
    this._drumBus.gain.value = this._targetDrumGain();
    this._drumBus.connect(this._timeWarpLPF);

    // Connect Rock guitars directly into AudioEngine's startup 3-Band Tube Guitar Amp & Cabinet Bus!
    this._guitarSendBus = ctx.createGain();
    this._guitarSendBus.gain.value = this.style === 'rock' ? 0.38 : SAFE_FLOOR;
    if (AudioEngine.nodes.guitarAmpIn) {
      this._guitarSendBus.connect(AudioEngine.nodes.guitarAmpIn);
    } else {
      this._guitarSendBus.connect(this._timeWarpLPF);
    }

    // Stereo dotted-eighth feedback delay (warm 2.0 kHz LP inside feedback loop)
    if (typeof ctx.createDelay === 'function') {
      this._delayL = ctx.createDelay(1.2);
      this._delayL.delayTime.value = Math.min(1.0, this.beatDuration * 0.75);
      this._delayR = ctx.createDelay(1.2);
      this._delayR.delayTime.value = Math.min(1.0, this.beatDuration * 0.50);

      this._delayLPF = ctx.createBiquadFilter();
      this._delayLPF.type = 'lowpass';
      this._delayLPF.frequency.value = 2050;
      this._delayLPF.Q.value = 0.55;

      this._delayFeedback = ctx.createGain();
      this._delayFeedback.gain.value = 0.32;

      this._delayWet = ctx.createGain();
      this._delayWet.gain.value = 0.28;

      const panL = AudioEngine.createPanner(-0.5);
      const panR = AudioEngine.createPanner(0.5);

      this._arpBus.connect(this._delayL);
      this._leadBus.connect(this._delayL);
      this._delayL.connect(this._delayLPF);
      this._delayLPF.connect(panL);
      panL.connect(this._delayWet);

      this._delayLPF.connect(this._delayR);
      this._delayR.connect(panR);
      panR.connect(this._delayWet);

      this._delayR.connect(this._delayFeedback);
      this._delayFeedback.connect(this._delayL);

      this._delayWet.connect(this._timeWarpLPF);
    }

    this._nodesReady = true;
    this._applyStemGains();
  }

  _effectiveIntensity() {
    if (this.previewMode) return Math.max(2, this.intensity);
    return this.intensity;
  }

  _targetDrumGain() {
    const eff = this._effectiveIntensity();
    const isCalmZone = this.zoneMode && !this.previewMode;
    let base = 0.50;
    if (this.style === 'rock') {
      base = eff === 0 ? 0.38 : eff === 1 ? 0.50 : eff === 2 ? 0.62 : 0.70;
    } else if (this.style === 'electronic') {
      base = eff === 0 ? 0.40 : eff === 1 ? 0.52 : eff === 2 ? 0.64 : 0.70;
    } else {
      // Imperial Taiko ensemble leads clearly from Title (0) & Room 1 (1) upward!
      base = eff === 0 ? 0.58 : eff === 1 ? 0.66 : eff === 2 ? 0.70 : 0.76;
    }
    return isCalmZone ? base * 0.28 : base;
  }

  _applyStemGains() {
    if (!this._nodesReady || !AudioEngine.ctx) return;
    const t = AudioEngine.ctx.currentTime;
    const tc = 0.12;
    const eff = this._effectiveIntensity();

    safeSetTarget(this._padBus.gain, this.style === 'electronic' ? 0.34 : this.style === 'arcane' ? 0.30 : 0.18, t, tc);
    safeSetTarget(this._bassBus.gain, eff === 0 ? 0.38 : eff === 1 ? 0.46 : eff === 3 ? 0.58 : 0.52, t, tc);
    safeSetTarget(this._arpBus.gain, this.style === 'arcane' ? (eff === 0 ? 0.48 : eff === 1 ? 0.50 : 0.46) : 0.28, t, tc);
    safeSetTarget(this._leadBus.gain, eff >= 2 ? (eff === 3 ? 0.36 : 0.30) : (this.style === 'electronic' ? 0.18 : 0.14), t, tc);
    safeSetTarget(this._drumBus.gain, this._targetDrumGain(), t, tc);

    if (this._guitarSendBus) {
      const gTarget = this.style === 'rock'
        ? (eff === 0 ? 0.30 : eff === 1 ? 0.36 : eff === 3 ? 0.46 : 0.40)
        : SAFE_FLOOR;
      safeSetTarget(this._guitarSendBus.gain, gTarget, t, tc);
    }

    if (this._timeWarpLPF) {
      safeSetTarget(this._timeWarpLPF.frequency, this.isTimeSlowed ? 980 : 14000, t, 0.12);
    }
    if (AudioEngine.nodes.guitarCabinetLPF) {
      safeSetTarget(AudioEngine.nodes.guitarCabinetLPF.frequency, this.isTimeSlowed ? 1050 : 2850, t, 0.12);
    }
    if (this._delayL && this._delayR) {
      safeSetTarget(this._delayL.delayTime, Math.min(1.0, this.beatDuration * 0.75), t, 0.12);
      safeSetTarget(this._delayR.delayTime, Math.min(1.0, this.beatDuration * 0.50), t, 0.12);
    }
  }

  _computeStyleBpm(p) {
    const delta = (p && Number.isFinite(p.bpmDelta)) ? p.bpmDelta : 0; // -5 .. +6
    const ecl = this.isEclipse ? 3 : 0;
    if (this.style === 'rock') {
      // Strictly 140-150 BPM!
      return Math.max(140, Math.min(150, Math.round(144 + delta + ecl * 0.6)));
    }
    if (this.style === 'electronic') {
      // Strictly 126-138 BPM!
      return Math.max(126, Math.min(138, Math.round(131 + delta + ecl * 0.6)));
    }
    // ARCANE Imperial Taiko Matsuri: strictly 118-132 BPM!
    return Math.max(118, Math.min(132, Math.round(125 + delta + ecl * 0.6)));
  }

  _updateTempo() {
    this.bpm = this._computeStyleBpm(this.profile);
    this.beatDuration = 60 / this.bpm;
    this.sixteenthDuration = this.beatDuration / 4;
    this.currentRootMidi = this.profile.rootMidi;
  }

  // ---- Public API ----
  setSeed(seedStr) {
    this.seed = String(seedStr || 'SIGIL-4821');
  }

  setBiome(biomeId, isEclipse = false) {
    const nextProfile = BIOME_MUSIC_PROFILES[biomeId] || BIOME_MUSIC_PROFILES.palace_courtyard;
    const eclipseFlag = Boolean(isEclipse);
    if (nextProfile.id === this.biomeId && eclipseFlag === this.isEclipse) return;
    this.biomeId = nextProfile.id;
    this.profile = nextProfile;
    this.isEclipse = eclipseFlag;
    this._updateTempo();
    this._applyStemGains();
  }

  setIntensity(level) {
    const next = Math.max(0, Math.min(3, level | 0));
    if (next === this.intensity) return;
    this.intensity = next;
    this._applyStemGains();
  }

  _applyStyleChange(nextStyle) {
    const s = nextStyle === 'rock' || nextStyle === 'electronic' ? nextStyle : 'arcane';
    if (s === this.style) return;
    this.style = s;
    this._updateTempo();
    this._applyStemGains();
  }

  setStyle(style) {
    const s = AudioEngine.setMusicStyle(style);
    this._applyStyleChange(s);
    return s;
  }

  getStyle() {
    return this.style;
  }

  setPreviewMode(active) {
    this.previewMode = Boolean(active);
    AudioEngine.setPreviewMode(this.previewMode);
    this._applyStemGains();
  }

  setZoneMode(active, previewOpen = undefined) {
    this.zoneMode = Boolean(active);
    if (previewOpen !== undefined) this.previewMode = Boolean(previewOpen);
    AudioEngine.setZoneMode(this.zoneMode, this.previewMode);
    this._applyStemGains();
  }

  setTimeSlowed(active) {
    const next = Boolean(active);
    if (next === this.isTimeSlowed) return;
    this.isTimeSlowed = next;
    this._applyStemGains();
  }

  // Strictly consonant 5-note minor pentatonic scale matched to active root
  // (ZERO clashes with Hirajōshi or Phrygian half-steps!)
  getSafeSfxFrequency(degreeIndex = 0, octaveOffset = 0) {
    const offsets = this.profile.sfxScaleOffsets || [0, 3, 5, 7, 10];
    const len = offsets.length;
    const idx = Math.floor(degreeIndex || 0);
    const wrapped = ((idx % len) + len) % len;
    const degOct = Math.floor(idx / len);
    const midi = this.currentRootMidi + offsets[wrapped] + (degOct + (octaveOffset || 0)) * 12;
    return midiToFreq(midi);
  }

  _degreeToMidi(scaleArr, degree, octaveOffset = 0) {
    const len = scaleArr.length;
    const idx = Math.floor(degree || 0);
    const wrapped = ((idx % len) + len) % len;
    const oct = Math.floor(idx / len);
    return this.profile.rootMidi + scaleArr[wrapped] + (oct + octaveOffset) * 12;
  }

  resync(nextTime = null) {
    const ctx = AudioEngine.ctx;
    if (!ctx) return;
    this.nextSixteenthTime = nextTime !== null ? nextTime : ctx.currentTime + 0.05;
  }

  start() {
    if (this._running || !AudioEngine.isReady()) return;
    this._running = true;
    this.nextSixteenthTime = AudioEngine.ctx.currentTime + 0.05;
    this._scheduleLoop();
  }

  stop() {
    this._running = false;
    if (this._timerId !== null && typeof clearTimeout === 'function') {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }

  _scheduleLoop() {
    if (!this._running) return;
    const ctx = AudioEngine.ctx;
    if (ctx && !this._pausedByHidden && ctx.state === 'running') {
      if (this.nextSixteenthTime < ctx.currentTime - 0.15) {
        this.nextSixteenthTime = ctx.currentTime + 0.04;
      }
      while (this.nextSixteenthTime < ctx.currentTime + 0.100) {
        this._scheduleStep(this.stepIndex, this.nextSixteenthTime);
        this.nextSixteenthTime += this.sixteenthDuration;
        this.stepIndex = (this.stepIndex + 1) % 128; // Full 8-bar loop!
      }
    }
    if (typeof setTimeout === 'function') {
      this._timerId = setTimeout(() => this._scheduleLoop(), 25);
      if (this._timerId && typeof this._timerId.unref === 'function') this._timerId.unref();
    }
  }

  // Public step helper (callable deterministically by headless Node tests!)
  stepOnce(overrideTime = null) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._nodesReady) return false;
    const t = overrideTime !== null ? overrideTime : this.nextSixteenthTime || ctx.currentTime;
    this._scheduleStep(this.stepIndex, t);
    this.nextSixteenthTime = t + this.sixteenthDuration;
    this.stepIndex = (this.stepIndex + 1) % 128;
    return true;
  }

  _scheduleStep(globalStep, t) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._nodesReady) return;
    const step128 = ((globalStep % 128) + 128) % 128;
    const barNum = Math.floor(step128 / 16); // 0..7
    const stepInBar = step128 % 16;          // 0..15
    this.currentBar = barNum;
    const eff = this._effectiveIntensity();
    const useB = this.profile.motifIndex === 1;

    if (this.style === 'rock') {
      this._scheduleRockStep(stepInBar, barNum, useB, eff, t);
      return;
    }
    if (this.style === 'electronic') {
      this._scheduleElectronicStep(stepInBar, barNum, useB, eff, t);
      return;
    }
    this._scheduleArcaneStep(stepInBar, barNum, useB, eff, t);
  }

  // =========================================================================
  // STYLE 1 — ARCANE: Imperial Taiko Matsuri & Plucked Koto (Hirajōshi)
  // =========================================================================
  _scheduleArcaneStep(stepInBar, barNum, useB, eff, t) {
    const s16 = this.sixteenthDuration;

    // 1. Sustaining Fifth Drone (Root + 5th) across every 2 bars
    if (stepInBar === 0 && barNum % 2 === 0) {
      this._playFifthDrone(this.profile.rootMidi - 12, t, s16 * 31.2, eff === 0 ? 0.14 : 0.18);
    }

    // 2. Warm Shakuhachi Bamboo Flute Swells on dramatic long notes
    const fluteMap = useB ? ARCANE_FLUTE_B : ARCANE_FLUTE_A;
    if (stepInBar === 0 && Object.prototype.hasOwnProperty.call(fluteMap, barNum)) {
      const fDeg = fluteMap[barNum];
      const fMidi = this._degreeToMidi(SCALES.hirajoshi, fDeg, 1);
      this._playBambooFlute(Math.min(820, midiToFreq(fMidi)), t, s16 * 14.5, eff >= 2 ? 0.16 : 0.12);
    }

    // 3. Plucked Koto / Shamisen playing authored 8-bar Hirajōshi melody!
    const motif = useB ? ARCANE_MOTIF_B : ARCANE_MOTIF_A;
    const rawNote = motif[barNum][stepInBar];
    if (rawNote !== null && rawNote !== undefined) {
      const hasBend = typeof rawNote === 'string' && rawNote.endsWith('^');
      const deg = hasBend ? parseInt(rawNote, 10) : rawNote;
      const midi = this._degreeToMidi(SCALES.hirajoshi, deg, 1);
      const freq = Math.min(880, Math.max(196, midiToFreq(midi)));
      const accent = (stepInBar === 0 || stepInBar === 4 || stepInBar === 8) ? 0.38 : 0.31;
      this._playKotoPluck(freq, t, 0.40, accent, hasBend);
    }

    // 4. Dedicated 3-Piece Taiko Drum Kit (ZERO generic EDM drums!)
    // Bar-8 Yama-oroshi rolling thunder crescendo into Bar 1!
    const isBar8Roll = (barNum === 7 && stepInBar >= 8) || (eff === 3 && barNum === 3 && stepInBar >= 12);
    if (isBar8Roll) {
      const rollPos = barNum === 7 ? (stepInBar - 8) / 7 : (stepInBar - 12) / 3;
      const rollScale = 0.38 + rollPos * 0.68;
      this._playChuDaiko(t, rollScale);
      if (stepInBar === 12 || stepInBar === 14 || stepInBar === 15) {
        this._playOdaiko(t, 0.55 + rollPos * 0.45);
      }
      return;
    }

    // Ōdaiko (Giant Bass Taiko): deep booming anchors immediately audible on Title & Room 1!
    if (
      stepInBar === 0 ||
      (eff === 0 && stepInBar === 8 && barNum % 2 === 0) ||
      (eff === 1 && stepInBar === 8) ||
      (eff >= 2 && stepInBar === 8 && (barNum === 2 || barNum === 4 || barNum === 6)) ||
      (eff === 3 && stepInBar === 8)
    ) {
      this._playOdaiko(t, stepInBar === 0 ? 1.0 : eff === 0 ? 0.76 : 0.84);
    }

    // Chū-daiko (Mid Festival Drum): DON · do-ko · DON · do-ko!
    if (MATSURI_CHU_DAIKO[stepInBar]) {
      const acc = MATSURI_CHU_ACCENT[stepInBar] * (eff === 0 ? 0.78 : eff === 1 ? 0.94 : 1.0);
      this._playChuDaiko(t, acc);
    }

    // Shime-daiko & Wooden Rim (KA / KA-RA) — dry hardwood rim-clicks, NEVER hi-hat beep!
    if (MATSURI_SHIME_KA[stepInBar] && (eff >= 1 || stepInBar === 2 || stepInBar === 10)) {
      this._playWoodenRimKa(t, (stepInBar === 11 ? 0.72 : 1.0) * (eff === 0 ? 0.16 : 0.24));
    }

    // Extra Boss Intensity (3): driving syncopated low Taiko tension!
    if (eff === 3 && (stepInBar === 3 || stepInBar === 11)) {
      this._playChuDaiko(t, 0.58);
    }
  }

  _playOdaiko(t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.taikoOdaiko++;

    // Deep resonant giant bass drum (115 -> 44 Hz)
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    safeSetValue(osc.frequency, 115, t);
    safeExpRamp(osc.frequency, 44, t + 0.18);
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.78 * scale, t + 0.012);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.42);
    osc.connect(env);
    env.connect(this._drumBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(env); };
    osc.start(t);
    osc.stop(t + 0.45);

    // Soft wooden mallet transient
    const ns = AudioEngine.getNoiseSource('pink');
    if (ns) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const g = ctx.createGain();
      safeSetValue(g.gain, SAFE_FLOOR, t);
      safeExpRamp(g.gain, 0.26 * scale, t + 0.006);
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.055);
      ns.src.connect(lp); lp.connect(g); g.connect(this._drumBus);
      ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(lp); disconnectSafe(g); };
      ns.src.start(t, ns.offset, 0.07);
      ns.src.stop(t + 0.075);
    }
  }

  _playChuDaiko(t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.taikoChu++;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    safeSetValue(osc.frequency, 185, t);
    safeExpRamp(osc.frequency, 92, t + 0.095);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.46 * scale, t + 0.008);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.18);
    osc.connect(lp); lp.connect(env); env.connect(this._drumBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(lp); disconnectSafe(env); };
    osc.start(t);
    osc.stop(t + 0.20);
  }

  _playWoodenRimKa(t, amp = 0.22) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.taikoRim++;

    // Short woody triangle body (420 Hz)
    const body = ctx.createOscillator();
    const bEnv = ctx.createGain();
    body.type = 'triangle';
    safeSetValue(body.frequency, 420, t);
    safeExpRamp(body.frequency, 310, t + 0.032);
    safeSetValue(bEnv.gain, SAFE_FLOOR, t);
    safeExpRamp(bEnv.gain, amp * 0.85, t + 0.004);
    safeExpRamp(bEnv.gain, SAFE_FLOOR, t + 0.042);
    body.connect(bEnv); bEnv.connect(this._drumBus);
    body.onended = () => { disconnectSafe(body); disconnectSafe(bEnv); };
    body.start(t);
    body.stop(t + 0.055);

    // Dry resonant hardwood rim click (BP 1100 Hz)
    const ns = AudioEngine.getNoiseSource('pink');
    if (ns) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      safeSetValue(g.gain, SAFE_FLOOR, t);
      safeExpRamp(g.gain, amp, t + 0.004);
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.036);
      ns.src.connect(bp); bp.connect(g); g.connect(this._drumBus);
      ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(bp); disconnectSafe(g); };
      ns.src.start(t, ns.offset, 0.048);
      ns.src.stop(t + 0.052);
    }
  }

  _playKotoPluck(freq, t, dur = 0.38, amp = 0.30, graceBend = false) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._arpBus) return;
    this.telemetry.kotoPlucks++;
    const f0 = Math.min(880, Math.max(196, freq));

    const osc = ctx.createOscillator();
    if (this._sawWave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(this._sawWave);
    } else {
      osc.type = 'triangle';
    }
    if (graceBend) {
      // Expressive Japanese koto half-step upward pitch-bend grace note!
      safeSetValue(osc.frequency, safeFloor(f0 * 0.94387), t);
      safeExpRamp(osc.frequency, f0, t + 0.042);
    } else {
      safeSetValue(osc.frequency, f0, t);
    }

    // Fast bright harmonic pluck sweeping LP 3400 -> 700 Hz in 120ms, warm resonant tail 380ms!
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.25;
    safeSetValue(filter.frequency, 3400, t);
    safeExpRamp(filter.frequency, 700, t + 0.120);

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.010); // Crisp yet non-beepy 10ms pluck attack
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this._arpBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(filter); disconnectSafe(env); };
    osc.start(t);
    osc.stop(t + dur + 0.025);
  }

  _playFifthDrone(rootMidi, t, dur, amp = 0.16) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._padBus) return;
    const intervals = [0, 7]; // Open sustaining Fifth drone (Root + 5th)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 720;
    lp.Q.value = 0.7;
    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.35);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    lp.connect(env); env.connect(this._padBus);

    const oscs = [];
    for (let i = 0; i < intervals.length; i++) {
      const o = ctx.createOscillator();
      if (this._warmWave && typeof o.setPeriodicWave === 'function') o.setPeriodicWave(this._warmWave);
      else o.type = 'triangle';
      safeSetValue(o.frequency, Math.max(41, midiToFreq(rootMidi + intervals[i])), t);
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.04);
      oscs.push(o);
    }
    oscs[0].onended = () => {
      for (const o of oscs) disconnectSafe(o);
      disconnectSafe(lp); disconnectSafe(env);
    };
  }

  _playBambooFlute(freq, t, dur, amp = 0.14) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._leadBus) return;
    this.telemetry.fluteSwells++;
    const f0 = Math.min(820, Math.max(220, freq));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    safeSetValue(osc.frequency, f0, t);

    // Gentle breathy shakuhachi vibrato
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.type = 'sine';
    safeSetValue(lfo.frequency, 4.8, t);
    safeSetValue(lfoG.gain, f0 * 0.011, t);
    lfo.connect(lfoG); lfoG.connect(osc.frequency);

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + Math.min(0.28, dur * 0.32));
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    osc.connect(env); env.connect(this._leadBus);

    // Faint breathy bandpass pinkNoise air stream
    const ns = AudioEngine.getNoiseSource('pink');
    let bp = null;
    let bEnv = null;
    if (ns) {
      bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f0 * 1.15;
      bp.Q.value = 3.2;
      bEnv = ctx.createGain();
      safeSetValue(bEnv.gain, SAFE_FLOOR, t);
      safeExpRamp(bEnv.gain, amp * 0.36, t + Math.min(0.22, dur * 0.3));
      safeExpRamp(bEnv.gain, SAFE_FLOOR, t + dur);
      ns.src.connect(bp); bp.connect(bEnv); bEnv.connect(this._leadBus);
      ns.src.start(t, ns.offset, dur + 0.03);
      ns.src.stop(t + dur + 0.03);
    }

    osc.onended = () => {
      disconnectSafe(osc); disconnectSafe(lfo); disconnectSafe(lfoG); disconnectSafe(env);
      if (ns) disconnectSafe(ns.src);
      disconnectSafe(bp); disconnectSafe(bEnv);
    };
    lfo.start(t); osc.start(t);
    lfo.stop(t + dur + 0.03); osc.stop(t + dur + 0.03);
  }

  // =========================================================================
  // STYLE 2 — ROCK: Heavy Metal Gallop & Twin Harmonized Lead Guitars
  // =========================================================================
  _scheduleRockStep(stepInBar, barNum, useB, eff, t) {
    const s16 = this.sixteenthDuration;
    const prog = useB ? ROCK_CHORDS_B : ROCK_CHORDS_A;
    const chordDeg = prog[barNum];
    const chugMidi = Math.max(40, Math.min(52, this._degreeToMidi(SCALES.naturalMinor, chordDeg, -1)));
    const isGallop = ROCK_GALLOP_STEPS.has(stepInBar);
    const isTomFill = (barNum === 3 || barNum === 7) && stepInBar >= 10;

    // 1. Classic Metal Gallop Rhythm Guitar (tight 75ms palm-muted chugs + ringing open 360ms Power Chords!)
    if (stepInBar === 0) {
      // Ringing open Power Chord (Root + 5th + Octave, 360ms) anchoring phrase!
      this._playGuitarPowerChord(chugMidi, t, 0.36, 0.34, true);
    } else if (isGallop && !isTomFill && (eff >= 1 || stepInBar !== 15)) {
      this._playGuitarGallopChug(chugMidi, t, 0.075, stepInBar % 4 === 0 ? 0.28 : 0.22);
    }

    // 2. Gritty Picked Rock Bass doubling the gallop root tightly
    if ((stepInBar === 0 || isGallop) && !isTomFill) {
      this._playRockBass(chugMidi, t, stepInBar === 0 ? s16 * 2.2 : s16 * 0.95, stepInBar % 4 === 0 ? 0.48 : 0.36);
    }

    // 3. Twin Harmonized Lead Guitars (combat intensity >= 2 & Bosses!)
    if (eff >= 2) {
      const leadArr = useB ? ROCK_LEAD_B : ROCK_LEAD_A;
      const deg = leadArr[barNum][stepInBar];
      if (deg !== null && deg !== undefined) {
        const fLead = Math.min(840, Math.max(220, midiToFreq(this._degreeToMidi(SCALES.naturalMinor, deg, 1))));
        const fHarm = Math.min(880, Math.max(246, midiToFreq(this._degreeToMidi(SCALES.naturalMinor, deg + 2, 1)))); // Diatonic 3rd!
        const holdSteps = (stepInBar === 0 || stepInBar === 8) ? 3.8 : 2.1;
        this._playTwinLeadGuitars(fLead, fHarm, t, s16 * holdSteps, eff === 3 ? 0.22 : 0.18);
      }
    }

    // 4. Dedicated Heavy Metal Drum Kit (Gallop Kick / Boss 16th Double-Kick / Snare / Ride / Descending Tom Fills!)
    if (isTomFill) {
      // Unmistakable descending High -> Mid -> Floor Tom fill (260 -> 170 -> 105 Hz)!
      const tomSeq = {
        10: 260, 11: 245,
        12: 175, 13: 162,
        14: 112, 15: 102,
      };
      if (tomSeq[stepInBar]) {
        this._playMetalTom(tomSeq[stepInBar], t, 0.85 + (stepInBar - 10) * 0.04);
      }
      if (stepInBar === 12) this._playMetalSnare(t, 0.78);
      return;
    }

    // Metal Kick: locked to gallop normally, relentless 16th-note Double-Kick on Boss fights (intensity 3)!
    if (eff === 3 || (eff >= 1 && isGallop) || (eff === 0 && (stepInBar === 0 || stepInBar === 3 || stepInBar === 8 || stepInBar === 11))) {
      this._playMetalKick(t, stepInBar % 4 === 0 ? 1.0 : 0.82, eff === 3);
    }

    // Chunky Metal Snare on beats 2 & 4 (steps 4 & 12)
    if (stepInBar === 4 || stepInBar === 12) {
      this._playMetalSnare(t, eff === 0 ? 0.78 : 1.0);
    }

    // Driving 8th-note Ride / Crash Cymbal (HP 6200 Hz, silky controlled volume)
    if (stepInBar % 2 === 0) {
      const isCrash = stepInBar === 0 && (barNum === 0 || barNum === 4 || eff === 3);
      this._playMetalCymbal(t, isCrash ? 0.056 : 0.034, isCrash);
    }
  }

  _playGuitarPowerChord(rootMidi, t, dur = 0.36, amp = 0.32, includeOctave = true) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._guitarSendBus) return;
    this.telemetry.rockPowerChords++;
    const intervals = includeOctave ? [0, 7, 12] : [0, 7];
    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.010);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    env.connect(this._guitarSendBus);

    const oscs = [];
    for (let i = 0; i < intervals.length; i++) {
      const osc = ctx.createOscillator();
      if (this._sawWave && typeof osc.setPeriodicWave === 'function') osc.setPeriodicWave(this._sawWave);
      else osc.type = 'sawtooth';
      safeSetValue(osc.frequency, midiToFreq(rootMidi + intervals[i]), t);
      if (osc.detune) safeSetValue(osc.detune, (i - 1) * 4.5, t);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      oscs.push(osc);
    }
    oscs[0].onended = () => {
      for (const o of oscs) disconnectSafe(o);
      disconnectSafe(env);
    };
  }

  _playGuitarGallopChug(rootMidi, t, dur = 0.075, amp = 0.25) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._guitarSendBus) return;
    this.telemetry.rockGallops++;
    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.005);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    env.connect(this._guitarSendBus);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    if (this._sawWave && typeof o1.setPeriodicWave === 'function') {
      o1.setPeriodicWave(this._sawWave);
      o2.setPeriodicWave(this._sawWave);
    } else {
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
    }
    safeSetValue(o1.frequency, midiToFreq(rootMidi), t);
    safeSetValue(o2.frequency, midiToFreq(rootMidi + 7), t);
    o1.connect(env); o2.connect(env);
    o1.onended = () => { disconnectSafe(o1); disconnectSafe(o2); disconnectSafe(env); };
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.015); o2.stop(t + dur + 0.015);
  }

  _playTwinLeadGuitars(fLead, fHarm, t, dur = 0.30, amp = 0.20) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._guitarSendBus) return;
    this.telemetry.rockTwinLeads++;

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.014); // Singing non-beepy attack!
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    env.connect(this._guitarSendBus);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    if (this._sawWave && typeof o1.setPeriodicWave === 'function') {
      o1.setPeriodicWave(this._sawWave);
      o2.setPeriodicWave(this._sawWave);
    } else {
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
    }
    safeSetValue(o1.frequency, Math.min(880, fLead), t);
    safeSetValue(o2.frequency, Math.min(880, fHarm), t);

    // Gentle 5.5 Hz guitar vibrato shared across both harmonized guitars
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.type = 'sine';
    safeSetValue(lfo.frequency, 5.5, t);
    safeSetValue(lfoG.gain, Math.max(2.5, fLead * 0.012), t);
    lfo.connect(lfoG);
    lfoG.connect(o1.frequency);
    lfoG.connect(o2.frequency);

    const hGain = ctx.createGain();
    safeSetValue(hGain.gain, 0.78, t);

    o1.connect(env);
    o2.connect(hGain); hGain.connect(env);

    o1.onended = () => {
      disconnectSafe(o1); disconnectSafe(o2); disconnectSafe(hGain);
      disconnectSafe(lfo); disconnectSafe(lfoG); disconnectSafe(env);
    };
    lfo.start(t); o1.start(t); o2.start(t);
    lfo.stop(t + dur + 0.02); o1.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }

  _playRockBass(midi, t, dur, amp = 0.44) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._bassBus) return;
    const osc = ctx.createOscillator();
    if (this._bassWave && typeof osc.setPeriodicWave === 'function') osc.setPeriodicWave(this._bassWave);
    else osc.type = 'sawtooth';
    safeSetValue(osc.frequency, Math.max(41, midiToFreq(midi - 12)), t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.6;
    safeSetValue(lp.frequency, 1180, t);
    safeExpRamp(lp.frequency, 260, t + dur);

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.008);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    osc.connect(lp); lp.connect(env); env.connect(this._bassBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(lp); disconnectSafe(env); };
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  _playMetalKick(t, scale = 1.0, isDoubleKick = false) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    if (isDoubleKick) this.telemetry.rockDoubleKick++;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    safeSetValue(osc.frequency, 165, t);
    safeExpRamp(osc.frequency, 46, t + 0.082);
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.72 * scale, t + 0.004);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.16);
    osc.connect(env); env.connect(this._drumBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(env); };
    osc.start(t); osc.stop(t + 0.18);

    // Punchy beater click
    const ns = AudioEngine.getNoiseSource('pink');
    if (ns) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 1.4;
      const g = ctx.createGain();
      safeSetValue(g.gain, SAFE_FLOOR, t);
      safeExpRamp(g.gain, 0.22 * scale, t + 0.0025);
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.022);
      ns.src.connect(bp); bp.connect(g); g.connect(this._drumBus);
      ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(bp); disconnectSafe(g); };
      ns.src.start(t, ns.offset, 0.032); ns.src.stop(t + 0.036);
    }
  }

  _playMetalSnare(t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    const body = ctx.createOscillator();
    const bEnv = ctx.createGain();
    body.type = 'triangle';
    safeSetValue(body.frequency, 215, t);
    safeExpRamp(body.frequency, 128, t + 0.065);
    safeSetValue(bEnv.gain, SAFE_FLOOR, t);
    safeExpRamp(bEnv.gain, 0.44 * scale, t + 0.004);
    safeExpRamp(bEnv.gain, SAFE_FLOOR, t + 0.115);
    body.connect(bEnv); bEnv.connect(this._drumBus);
    body.onended = () => { disconnectSafe(body); disconnectSafe(bEnv); };
    body.start(t); body.stop(t + 0.13);

    const ns = AudioEngine.getNoiseSource('pink');
    if (ns) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1650; bp.Q.value = 0.72;
      const g = ctx.createGain();
      safeSetValue(g.gain, SAFE_FLOOR, t);
      safeExpRamp(g.gain, 0.38 * scale, t + 0.004);
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.14);
      ns.src.connect(bp); bp.connect(g); g.connect(this._drumBus);
      ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(bp); disconnectSafe(g); };
      ns.src.start(t, ns.offset, 0.16); ns.src.stop(t + 0.17);
    }
  }

  _playMetalTom(startHz, t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.rockToms++;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    safeSetValue(osc.frequency, safeFloor(startHz), t);
    safeExpRamp(osc.frequency, safeFloor(startHz * 0.52), t + 0.12);
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.58 * scale, t + 0.005);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.22);
    osc.connect(env); env.connect(this._drumBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(env); };
    osc.start(t); osc.stop(t + 0.24);
  }

  _playMetalCymbal(t, amp = 0.034, isCrash = false) {
    const ctx = AudioEngine.ctx;
    const ns = AudioEngine.getNoiseSource('pink');
    if (!ctx || !ns || !this._drumBus) return;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    hp.Q.value = 0.7;
    const env = ctx.createGain();
    const dur = isCrash ? 0.34 : 0.085;
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.006);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    ns.src.connect(hp); hp.connect(env); env.connect(this._drumBus);
    ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(hp); disconnectSafe(env); };
    ns.src.start(t, ns.offset, dur + 0.02); ns.src.stop(t + dur + 0.025);
  }

  // =========================================================================
  // STYLE 3 — ELECTRONIC: 1980s Outrun / Darksynth (Zero Swing!)
  // =========================================================================
  _scheduleElectronicStep(stepInBar, barNum, useB, eff, t) {
    const s16 = this.sixteenthDuration;
    const isDark = eff >= 3 || this.isEclipse; // Bosses & Loop 2+ Eclipse -> Darksynth Phrygian!
    const scale = isDark ? SCALES.phrygian : SCALES.naturalMinor;
    const prog = isDark ? ELEC_CHORDS_DARK : ELEC_CHORDS_NIGHT;
    const chordDeg = prog[barNum];
    const chordRootMidi = this._degreeToMidi(scale, chordDeg, -1); // Bass register!
    if (isDark && stepInBar === 0) this.telemetry.elecPhrygian++;

    // 1. Lush Voice-Led Analog Pad Chords (±6 cents, warm LP 1600 Hz) — moves only 1-2 notes per bar!
    if (stepInBar === 0) {
      const voicingTable = isDark ? VOICE_LED_DARK_PADS : VOICE_LED_NIGHT_PADS;
      const voicing = voicingTable[barNum % 4];
      this._playAnalogPad(voicing, t, s16 * 15.6, isDark ? 0.16 : 0.14);
    }

    // 2. Heavy Punchy Four-on-the-Floor Kick (steps 0, 4, 8, 12)
    if (stepInBar % 4 === 0) {
      this._playElectroKick(t, eff === 0 ? 0.84 : 1.0);
    }

    // 3. Iconic 1980s Gated-Reverb Snare on 2 & 4 (steps 4 & 12, cuts cleanly at 180ms!)
    if (stepInBar === 4 || stepInBar === 12) {
      this._playGatedSnare(t, eff === 0 ? 0.72 : 1.0);
    }

    // 4. Crisp syncopated 16th offbeat electronic hi-hats
    if (stepInBar % 4 === 2) {
      this._playElectroHat(t, true, eff === 0 ? 0.044 : 0.060);
    } else if (eff >= 1 && (stepInBar === 3 || stepInBar === 7 || stepInBar === 11 || stepInBar === 14 || stepInBar === 15)) {
      this._playElectroHat(t, false, eff === 3 ? 0.038 : 0.026);
    }

    // 5. Machine-Tight Bass:
    //    - Menu / Wave 1 (eff 0-1): Octave Bass (R2 - R3 8th notes)
    //    - Combat / Boss / Preview (eff >= 2): Pounding 16th-note Synthwave Arp Bass (R2 - 5th - R3 - 5th)
    //      with authored 2-beat melodic walk-down at end of Bars 4 & 8!
    const isWalkdown = (barNum === 3 || barNum === 7) && stepInBar >= 8;
    if (isWalkdown && eff >= 1) {
      const wd = isDark ? ELEC_WALKDOWN_DARK : ELEC_WALKDOWN_NIGHT;
      const wdMidi = this.profile.rootMidi - 12 + wd[stepInBar - 8];
      this.telemetry.elecWalkdown++;
      this._playSynthwaveBass(wdMidi, t, s16 * 0.94, isDark ? 1.12 : 0.96, isDark);
    } else if (eff <= 1) {
      if (stepInBar % 2 === 0) {
        this.telemetry.elecOctaveBass++;
        const octOff = (stepInBar % 4 === 2) ? 12 : 0; // R2 - R3 octave pulse!
        this._playSynthwaveBass(chordRootMidi + octOff, t, s16 * 1.75, stepInBar % 4 === 0 ? 0.80 : 1.0, isDark);
      }
    } else {
      this.telemetry.elecArpBass++;
      // R2 - 5th - R3 - 5th
      const pat = [0, 7, 12, 7];
      const semi = pat[stepInBar % 4];
      const amp = stepInBar % 4 === 0 ? 0.72 : stepInBar % 4 === 2 ? 1.08 : 0.88; // Sidechain feel!
      this._playSynthwaveBass(chordRootMidi + semi, t, s16 * 0.90, amp, isDark);
    }

    // 6. Singing 8-bar Neon Synthwave Lead Melody (1.5 octaves above bass, warm LP 2300 Hz!)
    if (eff >= 2 || (eff === 0 && stepInBar % 8 === 0)) {
      const leadArr = useB ? ELEC_LEAD_B : ELEC_LEAD_A;
      const deg = leadArr[barNum][stepInBar];
      if (deg !== null && deg !== undefined) {
        const midi = this._degreeToMidi(scale, deg, 1);
        const freq = Math.min(860, Math.max(220, midiToFreq(midi)));
        const durSteps = (stepInBar === 0 || stepInBar === 8) ? 3.8 : 2.1;
        this._playSynthwaveLead(freq, t, s16 * durSteps, eff === 3 ? 0.25 : 0.20, isDark);
      }
    }
  }

  _playAnalogPad(semitones, t, dur, amp = 0.14) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._padBus) return;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    safeSetValue(lp.frequency, 1600, t);
    lp.Q.value = 0.85;
    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.16);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    lp.connect(env); env.connect(this._padBus);

    const oscs = [];
    for (let i = 0; i < semitones.length; i++) {
      const o1 = ctx.createOscillator();
      if (this._sawWave && typeof o1.setPeriodicWave === 'function') o1.setPeriodicWave(this._sawWave);
      else o1.type = 'sawtooth';
      safeSetValue(o1.frequency, Math.min(620, midiToFreq(this.profile.rootMidi + semitones[i])), t);
      if (o1.detune) safeSetValue(o1.detune, (i === 0 ? -6 : i === 2 ? 6 : 0), t); // ±6 cents analog detune!
      o1.connect(lp);
      o1.start(t); o1.stop(t + dur + 0.03);
      oscs.push(o1);
    }
    oscs[0].onended = () => {
      for (const o of oscs) disconnectSafe(o);
      disconnectSafe(lp); disconnectSafe(env);
    };
  }

  _playElectroKick(t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.elecFourFloor++;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    safeSetValue(osc.frequency, 165, t);
    safeExpRamp(osc.frequency, 44, t + 0.088);
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.78 * scale, t + 0.005);
    safeExpRamp(env.gain, SAFE_FLOOR, t + 0.21);
    osc.connect(env); env.connect(this._drumBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(env); };
    osc.start(t); osc.stop(t + 0.23);
  }

  // Iconic 1980s Gated-Reverb Snare: pinkNoise burst + 195 Hz punch cutting cleanly at 180ms!
  _playGatedSnare(t, scale = 1.0) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._drumBus) return;
    this.telemetry.elecGatedSnare++;

    // 195 Hz body punch
    const body = ctx.createOscillator();
    const bEnv = ctx.createGain();
    body.type = 'triangle';
    safeSetValue(body.frequency, 195, t);
    safeExpRamp(body.frequency, 125, t + 0.09);
    safeSetValue(bEnv.gain, SAFE_FLOOR, t);
    safeExpRamp(bEnv.gain, 0.44 * scale, t + 0.004);
    safeExpRamp(bEnv.gain, SAFE_FLOOR, t + 0.14);
    body.connect(bEnv); bEnv.connect(this._drumBus);
    body.onended = () => { disconnectSafe(body); disconnectSafe(bEnv); };
    body.start(t); body.stop(t + 0.16);

    // Gated pinkNoise wash cutting cleanly at 180ms!
    const ns = AudioEngine.getNoiseSource('pink');
    if (ns) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1480; bp.Q.value = 0.65;
      const g = ctx.createGain();
      safeSetValue(g.gain, SAFE_FLOOR, t);
      safeExpRamp(g.gain, 0.36 * scale, t + 0.005);
      safeSetValue(g.gain, 0.30 * scale, t + 0.145); // Hold gate open!
      safeExpRamp(g.gain, SAFE_FLOOR, t + 0.180);    // Clean hard gate close at 180ms!
      ns.src.connect(bp); bp.connect(g); g.connect(this._drumBus);
      ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(bp); disconnectSafe(g); };
      ns.src.start(t, ns.offset, 0.195); ns.src.stop(t + 0.20);
    }
  }

  _playElectroHat(t, isOpen = false, amp = 0.04) {
    const ctx = AudioEngine.ctx;
    const ns = AudioEngine.getNoiseSource('pink');
    if (!ctx || !ns || !this._drumBus) return;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = isOpen ? 5800 : 6600;
    hp.Q.value = 0.75;
    const env = ctx.createGain();
    const dur = isOpen ? 0.095 : 0.032;
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.004);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);
    ns.src.connect(hp); hp.connect(env); env.connect(this._drumBus);
    ns.src.onended = () => { disconnectSafe(ns.src); disconnectSafe(hp); disconnectSafe(env); };
    ns.src.start(t, ns.offset, dur + 0.015); ns.src.stop(t + dur + 0.02);
  }

  _playSynthwaveBass(midi, t, dur, ampScale = 1.0, isDark = false) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._bassBus) return;
    const osc = ctx.createOscillator();
    if (this._sawWave && typeof osc.setPeriodicWave === 'function') osc.setPeriodicWave(this._sawWave);
    else osc.type = 'sawtooth';
    safeSetValue(osc.frequency, Math.max(41, midiToFreq(midi)), t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = isDark ? 4.4 : 2.6; // Snarling filter resonance in Darksynth Phrygian!
    safeSetValue(lp.frequency, isDark ? 1950 : 1450, t);
    safeExpRamp(lp.frequency, isDark ? 185 : 220, t + dur);

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, 0.36 * ampScale, t + 0.008);
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    osc.connect(lp); lp.connect(env); env.connect(this._bassBus);
    osc.onended = () => { disconnectSafe(osc); disconnectSafe(lp); disconnectSafe(env); };
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  _playSynthwaveLead(freq, t, dur, amp = 0.22, isDark = false) {
    const ctx = AudioEngine.ctx;
    if (!ctx || !this._leadBus) return;
    this.telemetry.elecLeads++;
    const f0 = Math.min(860, Math.max(220, freq));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    if (this._sawWave && typeof o1.setPeriodicWave === 'function') {
      o1.setPeriodicWave(this._sawWave);
      o2.setPeriodicWave(this._sawWave);
    } else {
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
    }
    safeSetValue(o1.frequency, f0, t);
    safeSetValue(o2.frequency, f0, t);
    if (o1.detune) safeSetValue(o1.detune, -6, t);
    if (o2.detune) safeSetValue(o2.detune, 6, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = isDark ? 2.6 : 1.4;
    safeSetValue(lp.frequency, 2300, t);
    safeExpRamp(lp.frequency, 880, t + dur);

    const env = ctx.createGain();
    safeSetValue(env.gain, SAFE_FLOOR, t);
    safeExpRamp(env.gain, amp, t + 0.014); // Warm singing attack >= 10ms
    safeExpRamp(env.gain, SAFE_FLOOR, t + dur);

    o1.connect(lp); o2.connect(lp);
    lp.connect(env); env.connect(this._leadBus);
    o1.onended = () => { disconnectSafe(o1); disconnectSafe(o2); disconnectSafe(lp); disconnectSafe(env); };
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }
}

export const MusicConductor = new MusicConductorImpl();
