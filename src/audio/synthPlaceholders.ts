import path from 'node:path';
import type { SfxId } from '../schema/episode';
import type { CompiledTimeline } from '../schema/timeline';
import { writeWavPcm16 } from './wavIo';

const SAMPLE_RATE = 48000;

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Adds a warm acoustic piano / felt piano note into stereo interleaved buffer.
 */
function addPianoNote(
  buf: Float32Array,
  startSec: number,
  durSec: number,
  midi: number,
  vel: number,
  pan = 0
): void {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.round(durSec * SAMPLE_RATE);
  const totalFrames = buf.length / 2;
  const f0 = midiToHz(midi);
  const gainL = vel * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = vel * Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len && s0 + i < totalFrames; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.012);
    const decay = Math.exp(-t * (1.7 + f0 / 900));
    const release = i > len - 2400 ? (len - i) / 2400 : 1;
    const env = attack * decay * release;

    // Warm felt-piano harmonic stack with gentle detune shimmer
    const sig =
      0.62 * Math.sin(2 * Math.PI * f0 * t) +
      0.22 * Math.sin(2 * Math.PI * f0 * 2.001 * t) * Math.exp(-t * 2.2) +
      0.09 * Math.sin(2 * Math.PI * f0 * 3.003 * t) * Math.exp(-t * 3.6) +
      0.04 * Math.sin(2 * Math.PI * f0 * 4.006 * t) * Math.exp(-t * 5.0);

    const idx = (s0 + i) * 2;
    buf[idx] += sig * env * gainL;
    buf[idx + 1] += sig * env * gainR;
  }
}

/**
 * Adds a pizzicato plucked string / acoustic guitar tick into stereo buffer.
 */
function addPluckNote(
  buf: Float32Array,
  startSec: number,
  midi: number,
  vel: number,
  pan = 0
): void {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const len = Math.round(0.45 * SAMPLE_RATE);
  const totalFrames = buf.length / 2;
  const f0 = midiToHz(midi);
  const gainL = vel * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = vel * Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len && s0 + i < totalFrames; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 8.5);
    const sig =
      0.68 * Math.sin(2 * Math.PI * f0 * t) +
      0.24 * Math.sin(2 * Math.PI * f0 * 2 * t) * Math.exp(-t * 10) +
      0.08 * Math.sin(2 * Math.PI * f0 * 3 * t) * Math.exp(-t * 14);
    const idx = (s0 + i) * 2;
    buf[idx] += sig * env * gainL;
    buf[idx + 1] += sig * env * gainR;
  }
}

/**
 * Adds a brooding bowed cello / dark synth bass pad span into stereo buffer.
 */
function addTensionDrone(
  buf: Float32Array,
  startSec: number,
  endSec: number,
  midi: number,
  vel: number
): void {
  const s0 = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const s1 = Math.min(buf.length / 2, Math.round(endSec * SAMPLE_RATE));
  const f0 = midiToHz(midi);
  const fadeSamples = Math.min(Math.round(0.25 * SAMPLE_RATE), Math.floor((s1 - s0) / 3));

  for (let i = s0; i < s1; i++) {
    const local = i - s0;
    const rem = s1 - i;
    const t = i / SAMPLE_RATE;
    let env = 1;
    if (local < fadeSamples) env = local / Math.max(1, fadeSamples);
    else if (rem < fadeSamples) env = rem / Math.max(1, fadeSamples);

    const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 4.8 * t);
    const lfo = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.45 * t);
    const sigL =
      0.55 * Math.sin(2 * Math.PI * f0 * vib * t) +
      0.28 * Math.sin(2 * Math.PI * f0 * 2 * vib * t) +
      0.12 * Math.sin(2 * Math.PI * f0 * 3 * t);
    const sigR =
      0.55 * Math.sin(2 * Math.PI * f0 * 1.003 * vib * t + 0.4) +
      0.28 * Math.sin(2 * Math.PI * f0 * 2.004 * vib * t + 0.8) +
      0.12 * Math.sin(2 * Math.PI * f0 * 3 * t);

    const idx = i * 2;
    buf[idx] += sigL * env * lfo * vel;
    buf[idx + 1] += sigR * env * lfo * vel;
  }
}

/**
 * Simple stereo Schroeder-style tap delay reverb for cohesive prestige score glue.
 */
function applySubtleHallReverb(buf: Float32Array, wet = 0.22): void {
  const frames = buf.length / 2;
  const tap1 = Math.round(0.037 * SAMPLE_RATE);
  const tap2 = Math.round(0.067 * SAMPLE_RATE);
  const tap3 = Math.round(0.113 * SAMPLE_RATE);
  const copy = new Float32Array(buf);

  for (let i = tap3; i < frames; i++) {
    const idx = i * 2;
    const revL =
      copy[(i - tap1) * 2 + 1] * 0.45 +
      copy[(i - tap2) * 2] * 0.32 +
      copy[(i - tap3) * 2 + 1] * 0.2;
    const revR =
      copy[(i - tap1) * 2] * 0.45 +
      copy[(i - tap2) * 2 + 1] * 0.32 +
      copy[(i - tap3) * 2] * 0.2;
    buf[idx] = buf[idx] * (1 - wet * 0.35) + revL * wet;
    buf[idx + 1] = buf[idx + 1] * (1 - wet * 0.35) + revR * wet;
  }
}

/**
 * Renders a single procedural fallback music cue span into an isolated stereo 48 kHz Float32Array
 * covering the full timeline. Used as a clean fallback whenever no Lyria 3 WAV exists for a trackId.
 */
export function synthesizeProceduralMusicCueSpan(
  cueMood: string,
  startSec: number,
  endSec: number,
  totalFrames: number
): Float32Array {
  const cueBuf = new Float32Array(totalFrames * 2);

  if (cueMood === 'M1') {
    // Ethereal pastel dreamscape chimes & warm celesta pad (F major / D minor suspended)
    addTensionDrone(cueBuf, startSec, endSec, 53, 0.22); // F3 warm pad
    addTensionDrone(cueBuf, startSec, endSec, 60, 0.16); // C4 fifth pad
    const stepSec = 0.42;
    const arp = [69, 72, 76, 79, 76, 72];
    let step = 0;
    for (let t = startSec; t < endSec; t += stepSec) {
      addPianoNote(cueBuf, t, 1.8, arp[step % arp.length], 0.24, step % 2 === 0 ? -0.35 : 0.35);
      step++;
    }
    applySubtleHallReverb(cueBuf, 0.38);
  } else if (cueMood === 'M6' || cueMood === 'M7') {
    // Imperious regal brass/organ throne motif (D minor royal chords)
    addTensionDrone(cueBuf, startSec, endSec, 38, 0.4); // Deep D2 pedal
    addTensionDrone(cueBuf, startSec, endSec, 45, 0.25); // A2 fifth
    addTensionDrone(cueBuf, startSec, endSec, 50, 0.18); // D3 octave
    const beatSec = 60 / 88;
    const royalChords = [
      [50, 57, 62, 65], // Dm
      [46, 53, 58, 62], // Bbmaj
      [48, 55, 60, 64], // Cmaj
      [45, 52, 57, 61], // A7
    ];
    let bar = 0;
    for (let t = startSec; t < endSec; t += beatSec * 2) {
      const ch = royalChords[bar % royalChords.length];
      addPianoNote(cueBuf, t, beatSec * 2.4, ch[0], 0.32, -0.3);
      addPianoNote(cueBuf, t, beatSec * 2.2, ch[2], 0.25, 0.15);
      addPianoNote(cueBuf, t + 0.03, beatSec * 2.0, ch[3], 0.22, 0.35);
      bar++;
    }
    applySubtleHallReverb(cueBuf, 0.32);
  } else if (cueMood === 'M3') {
    // Warm academic chamber piano + gentle plucked strings (D major / B minor academic pulse @ 104 BPM)
    const beatSec = 60 / 104;
    const chords = [
      [50, 57, 62, 66], // Dmaj
      [45, 52, 57, 61], // Amaj
      [47, 54, 59, 62], // Bmin
      [43, 50, 55, 59], // Gmaj
    ];
    let beat = 0;
    for (let t = startSec; t < endSec; t += beatSec / 2) {
      const chord = chords[Math.floor(beat / 4) % chords.length];
      if (beat % 4 === 0) {
        addPianoNote(cueBuf, t, beatSec * 3.5, chord[0], 0.32, -0.25);
        addPianoNote(cueBuf, t + 0.02, beatSec * 3.2, chord[2], 0.24, 0.2);
        addPianoNote(cueBuf, t + 0.04, beatSec * 3.0, chord[3], 0.2, 0.35);
      }
      const pluckNote = chord[beat % chord.length] + 12;
      addPluckNote(cueBuf, t, pluckNote, beat % 2 === 0 ? 0.19 : 0.12, (beat % 2 === 0 ? -1 : 1) * 0.35);
      beat++;
    }
    applySubtleHallReverb(cueBuf, 0.24);
  } else if (cueMood === 'M4' || cueMood === 'M5') {
    // Brooding lab/occult tension: low sustained D minor cello drone + urgent rhythmic minor piano ostinato
    addTensionDrone(cueBuf, startSec, endSec, 38, 0.36); // D2 cello drone
    addTensionDrone(cueBuf, startSec, endSec, 45, 0.2); // A2 fifth tension
    const eighthSec = 60 / 122 / 2;
    const ostinato = [62, 65, 69, 65, 64, 67, 70, 67];
    let step = 0;
    for (let t = startSec; t < endSec; t += eighthSec) {
      const note = ostinato[step % ostinato.length];
      const accent = step % 4 === 0 ? 0.28 : 0.16;
      addPianoNote(cueBuf, t, eighthSec * 2.2, note, accent, step % 2 === 0 ? -0.3 : 0.3);
      if (step % 4 === 0) {
        addPluckNote(cueBuf, t, 38 + (step % 8 === 0 ? 0 : 3), 0.26, 0);
      }
      step++;
    }
    applySubtleHallReverb(cueBuf, 0.26);
  } else {
    // Sparse minor solo piano coda (M2 or custom underscore fallback)
    const motif: Array<[number, number, number]> = [
      [0.05, 62, 2.4],
      [0.65, 65, 2.2],
      [1.35, 64, 2.0],
      [2.05, 57, 2.8],
      [2.85, 62, 2.6],
      [3.65, 60, 2.5],
      [4.45, 57, 3.2],
      [5.2, 50, 3.8],
    ];
    for (const [dt, midi, dur] of motif) {
      if (startSec + dt < endSec) {
        addPianoNote(cueBuf, startSec + dt, dur, midi, 0.32, -0.1);
      }
    }
    addPianoNote(cueBuf, startSec + 0.05, 4.0, 38, 0.28, -0.2);
    applySubtleHallReverb(cueBuf, 0.34);
  }

  return cueBuf;
}

/**
 * Synthesizes the full procedural stereo music stem (`music.wav`) honoring all cue transitions,
 * including the exact 0f 15 ms hard-drop rug-pull on S9 (`EXPELLED`) and sparse minor solo piano
 * coda on S10!
 */
export function generateMusicStem(timeline: CompiledTimeline, outPath: string): void {
  const totalFrames = Math.ceil(timeline.totalDurationSec * SAMPLE_RATE);
  const stereo = new Float32Array(totalFrames * 2);
  const cues = timeline.audioPlan.musicCues;

  for (let c = 0; c < cues.length; c++) {
    const cue = cues[c];
    const startSec = cue.startSec;
    const nextCue = cues[c + 1];
    const endSec = nextCue ? nextCue.startSec : timeline.totalDurationSec;
    const spanSec = Math.max(0, endSec - startSec);
    if (spanSec <= 0.01 || cue.mood === 'SILENCE') continue;

    // Render this cue into an isolated buffer so crossfades & 15 ms hard-drops are razor-accurate
    const cueStartSample = Math.max(0, Math.round(startSec * SAMPLE_RATE));
    const cueEndSample = Math.min(totalFrames, Math.round(endSec * SAMPLE_RATE));
    const cueBuf = synthesizeProceduralMusicCueSpan(cue.mood, startSec, endSec, totalFrames);

    // Apply cue envelope: smooth fade-in and EITHER smooth fade-out OR razor-sharp 15 ms hard-drop!
    const fadeInSamples = Math.max(
      1,
      Math.round(((cue.transition === 'start' ? 120 : cue.fadeMs) / 1000) * SAMPLE_RATE)
    );
    const nextIsHardDrop = nextCue?.transition === 'hard_drop';
    const fadeOutMs = nextIsHardDrop ? nextCue.fadeMs : nextCue ? nextCue.fadeMs : 600;
    const fadeOutSamples = Math.max(1, Math.round((fadeOutMs / 1000) * SAMPLE_RATE));
    const gainLin = dbToLinear(cue.gainDb + 15); // Base stem headroom calibrated for stemMixer (-19 dB target)

    // For hard_drop, truncate strictly at cueEndSample with exact 15 ms tail inside [cueEndSample - fadeOutSamples .. cueEndSample]
    const effectiveEndSample = nextIsHardDrop
      ? cueEndSample
      : Math.min(totalFrames, cueEndSample + Math.round((fadeOutMs / 2000) * SAMPLE_RATE));

    for (let i = cueStartSample; i < effectiveEndSample; i++) {
      const local = i - cueStartSample;
      let env = 1;
      if (local < fadeInSamples) {
        env *= local / fadeInSamples;
      }
      const rem = effectiveEndSample - i;
      if (rem < fadeOutSamples) {
        env *= rem / fadeOutSamples;
      }
      const idx = i * 2;
      stereo[idx] += cueBuf[idx] * env * gainLin;
      stereo[idx + 1] += cueBuf[idx + 1] * env * gainLin;
    }
  }

  for (let i = 0; i < stereo.length; i++) {
    stereo[i] = Math.tanh(stereo[i]);
  }
  writeWavPcm16(outPath, stereo, SAMPLE_RATE, 2);
}

/**
 * Generates individual clean procedural SFX waveforms (48 kHz mono Float32Array) with crisp transients.
 */
function synthesizeSfxSample(id: SfxId): Float32Array {
  const rng = createRng(id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));

  if (id === 'paper_rustle') {
    const len = Math.round(0.24 * SAMPLE_RATE);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng() * 2 - 1;
      lp = lp * 0.78 + n * 0.22;
      const hp = n - lp;
      const env = Math.sin(Math.min(1, t / 0.24) * Math.PI) * (0.7 + 0.3 * Math.sin(t * 42));
      out[i] = hp * env * 0.58;
    }
    return out;
  }

  if (id === 'metal_clink') {
    const len = Math.round(0.22 * SAMPLE_RATE);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.min(1, t / 0.002) * Math.exp(-t * 18);
      out[i] =
        (0.55 * Math.sin(2 * Math.PI * 2480 * t) +
          0.3 * Math.sin(2 * Math.PI * 3920 * t) +
          0.15 * Math.sin(2 * Math.PI * 5610 * t)) *
        env *
        0.65;
    }
    return out;
  }

  if (id === 'hiss_canister') {
    const len = Math.round(0.55 * SAMPLE_RATE);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng() * 2 - 1;
      lp = lp * 0.65 + n * 0.35;
      const hp = n - lp;
      const env = Math.min(1, t / 0.04) * Math.exp(-t * 3.8);
      out[i] = (hp * 0.72 + Math.sin(2 * Math.PI * 3400 * t) * 0.08) * env * 0.7;
    }
    return out;
  }

  if (id === 'door_creak') {
    const len = Math.round(0.35 * SAMPLE_RATE);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const f = 220 + 140 * Math.sin(t * 11) + t * 180;
      const env = Math.sin(Math.min(1, t / 0.35) * Math.PI);
      out[i] = (0.65 * Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.02 * t)) * env * 0.42;
    }
    return out;
  }

  if (id === 'alarm_chirp') {
    const len = Math.round(0.28 * SAMPLE_RATE);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const gate = t < 0.11 || t > 0.15 ? 1 : 0;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 5.5) * gate;
      out[i] = (0.75 * Math.sin(2 * Math.PI * 980 * t) + 0.25 * Math.sin(2 * Math.PI * 1470 * t)) * env * 0.6;
    }
    return out;
  }

  if (id === 'ui_pop') {
    const len = Math.round(0.11 * SAMPLE_RATE);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const f = 520 + 680 * Math.exp(-t * 36);
      const env = Math.min(1, t / 0.003) * Math.exp(-t * 34);
      out[i] = (0.75 * Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t)) * env * 0.72;
    }
    return out;
  }

  if (id === 'pen_scratch') {
    const len = Math.round(0.18 * SAMPLE_RATE);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng() * 2 - 1;
      // High-pass crisp marker/felt-pen stroke texture
      lp = lp * 0.72 + n * 0.28;
      const hp = n - lp;
      const sweep = 0.65 + 0.35 * Math.sin(t * Math.PI * 18);
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 11) * sweep;
      out[i] = (hp * 0.7 + 0.15 * Math.sin(2 * Math.PI * (1800 + 600 * t) * t)) * env * 0.65;
    }
    return out;
  }

  if (id === 'cloth_whoosh') {
    const len = Math.round(0.32 * SAMPLE_RATE);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const norm = i / len;
      const n = rng() * 2 - 1;
      const cutoff = 0.12 + 0.48 * Math.sin(norm * Math.PI);
      lp = lp + cutoff * (n - lp);
      const env = Math.sin(norm * Math.PI) * Math.pow(1 - norm, 0.35);
      out[i] = lp * env * 0.82;
    }
    return out;
  }

  if (id === 'lever_clunk') {
    const len = Math.round(0.24 * SAMPLE_RATE);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      // Mechanical brass switch throw click + heavy damped metallic clunk
      const click = (rng() * 2 - 1) * Math.exp(-t * 140) * 0.55;
      const thud = Math.sin(2 * Math.PI * (145 * Math.exp(-t * 14) + 55) * t) * Math.exp(-t * 22) * 0.85;
      const ring = Math.sin(2 * Math.PI * 920 * t) * Math.exp(-t * 32) * 0.22;
      out[i] = Math.tanh((click + thud + ring) * 1.2) * 0.85;
    }
    return out;
  }

  if (id === 'emerald_blast') {
    const len = Math.round(1.15 * SAMPLE_RATE);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng() * 2 - 1;
      lp = lp * 0.88 + n * 0.12;
      // Sharp arcane crack + deep chest-punch sub boom + electric sizzle tail
      const crack = n * Math.exp(-t * 48) * 0.85;
      const subBoom = Math.sin(2 * Math.PI * (115 * Math.exp(-t * 7) + 38) * t) * Math.exp(-t * 4.5) * 0.95;
      const rumble = lp * Math.exp(-t * 2.8) * 0.72;
      const arcaneRing = Math.sin(2 * Math.PI * (640 + 180 * Math.sin(t * 28)) * t) * Math.exp(-t * 5.2) * 0.24;
      out[i] = Math.tanh((crack + subBoom + rumble + arcaneRing) * 1.15) * 0.92;
    }
    return out;
  }

  // stamp_thunk: crisp wooden desk impact THUNK!
  const len = Math.round(0.26 * SAMPLE_RATE);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const slap = (rng() * 2 - 1) * Math.exp(-t * 110) * 0.65;
    const woodBody =
      (Math.sin(2 * Math.PI * (165 * Math.exp(-t * 18) + 68) * t) * 0.85 +
        Math.sin(2 * Math.PI * 310 * t) * 0.25) *
      Math.exp(-t * 24);
    out[i] = Math.tanh((slap + woodBody) * 1.35) * 0.9;
  }
  return out;
}

/**
 * Generates frame-locked stereo SFX stem (`sfx.wav`) honoring exact ms triggers and
 * hard-muting any events inside zero-SFX vacuum spans.
 */
export function generateSfxStem(timeline: CompiledTimeline, outPath: string): void {
  const totalFrames = Math.ceil(timeline.totalDurationSec * SAMPLE_RATE);
  const stereo = new Float32Array(totalFrames * 2);

  for (const ev of timeline.audioPlan.sfxEvents) {
    if (ev.mutedByVacuum) continue;
    const mono = synthesizeSfxSample(ev.id);
    const s0 = Math.max(0, Math.round(ev.triggerSec * SAMPLE_RATE));
    const gain = dbToLinear(ev.gainDb + 10);

    for (let i = 0; i < mono.length && s0 + i < totalFrames; i++) {
      const sample = mono[i] * gain;
      const idx = (s0 + i) * 2;
      stereo[idx] += sample;
      stereo[idx + 1] += sample;
    }
  }

  // Enforce hard-zero vacuum across declared zeroSfxVacuumSpans (with 15 ms smooth fade into vacuum)
  for (const vac of timeline.audioPlan.zeroSfxVacuumSpans) {
    const vStart = Math.max(0, Math.round(vac.startSec * SAMPLE_RATE));
    const vEnd = Math.min(totalFrames, Math.round(vac.endSec * SAMPLE_RATE));
    const fadeSamples = Math.round(0.015 * SAMPLE_RATE);
    for (let i = vStart; i < vEnd; i++) {
      const local = i - vStart;
      const mult = local < fadeSamples ? 1 - local / fadeSamples : 0;
      stereo[i * 2] *= mult;
      stereo[i * 2 + 1] *= mult;
    }
  }

  for (let i = 0; i < stereo.length; i++) {
    stereo[i] = Math.tanh(stereo[i]);
  }
  writeWavPcm16(outPath, stereo, SAMPLE_RATE, 2);
}

/**
 * Generates continuous inhabited environmental ambience (`amb.wav`):
 * - `dorm_day`: subtle warm university room tone + soft outside-window campus breeze
 * - `coil_surge`: faint 60 Hz/120 Hz copper-coil electrical hum + crackle bed
 * - `aftermath_breeze`: quiet hushed hallway room tone + distant breeze
 * Crossfaded smoothly (250 ms) across state spans so there are zero clicks or dead-air voids.
 */
export function generateAmbienceStem(timeline: CompiledTimeline, outPath: string): void {
  const totalFrames = Math.ceil(timeline.totalDurationSec * SAMPLE_RATE);
  const stereo = new Float32Array(totalFrames * 2);
  const rngL = createRng(90210);
  const rngR = createRng(90211);

  let pinkL = 0;
  let pinkR = 0;
  let breezeL = 0;
  let breezeR = 0;

  // Precompute per-sample mood weights with 250 ms smooth transitions
  const spans = timeline.audioPlan.ambienceSpans;
  const xfadeSec = 0.25;

  for (let i = 0; i < totalFrames; i++) {
    const t = i / SAMPLE_RATE;

    // Warm filtered pink/brown noise for inhabited room tone
    const nL = rngL() * 2 - 1;
    const nR = rngR() * 2 - 1;
    pinkL = pinkL * 0.965 + nL * 0.035;
    pinkR = pinkR * 0.965 + nR * 0.035;
    breezeL = breezeL * 0.992 + nL * 0.008;
    breezeR = breezeR * 0.992 + nR * 0.008;

    const breezeMod = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.16 * t);
    const roomToneL = pinkL * 0.22 + breezeL * 0.35 * breezeMod;
    const roomToneR = pinkR * 0.22 + breezeR * 0.35 * breezeMod;

    // Subtle electrical coil hum (60 Hz + 120 Hz + 180 Hz)
    const coilHum =
      0.045 * Math.sin(2 * Math.PI * 60 * t) +
      0.025 * Math.sin(2 * Math.PI * 120 * t) +
      0.012 * Math.sin(2 * Math.PI * 180 * t) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 6.5 * t));

    // Determine active ambience mood weight with smooth boundary crossfade
    let coilWeight = 0;
    let breezeWeight = 1;
    for (const sp of spans) {
      if (t >= sp.startSec - xfadeSec && t <= sp.endSec + xfadeSec) {
        let w = 1;
        if (t < sp.startSec) w = 1 - (sp.startSec - t) / xfadeSec;
        else if (t > sp.endSec) w = 1 - (t - sp.endSec) / xfadeSec;
        w = Math.max(0, Math.min(1, w));
        if (sp.mood === 'coil_surge') {
          coilWeight = Math.max(coilWeight, w);
        } else if (sp.mood === 'aftermath_breeze') {
          breezeWeight = Math.max(breezeWeight, 0.85 * w);
        } else if (sp.mood === 'street_wind' || sp.mood === 'outdoor_breeze') {
          breezeWeight = Math.max(breezeWeight, 1.15 * w);
        } else if (sp.mood === 'office_hum' || sp.mood === 'mind_drone') {
          breezeWeight = Math.max(breezeWeight, 0.72 * w);
        }
      }
    }

    const baseGain = 0.18;
    stereo[i * 2] = (roomToneL * breezeWeight + coilHum * coilWeight) * baseGain;
    stereo[i * 2 + 1] = (roomToneR * breezeWeight + coilHum * coilWeight) * baseGain;
  }

  writeWavPcm16(outPath, stereo, SAMPLE_RATE, 2);
}

export interface GeneratedAudioStems {
  voWavPath: string;
  musicWavPath: string;
  sfxWavPath: string;
  ambWavPath: string;
}

/**
 * Generates all 3 procedural companion stems (`music.wav`, `sfx.wav`, `amb.wav`) alongside the
 * sample-capped `vo.wav` stem in `outDir`.
 */
export function generateAllAudioStems(timeline: CompiledTimeline, outDir: string): GeneratedAudioStems {
  const musicWavPath = path.join(outDir, 'music.wav');
  const sfxWavPath = path.join(outDir, 'sfx.wav');
  const ambWavPath = path.join(outDir, 'amb.wav');

  generateMusicStem(timeline, musicWavPath);
  generateSfxStem(timeline, sfxWavPath);
  generateAmbienceStem(timeline, ambWavPath);

  return {
    voWavPath: timeline.narration.cappedWavPath,
    musicWavPath,
    sfxWavPath,
    ambWavPath,
  };
}
