import type { ElevenLabsCharAlignment } from './anchorParser';
import type { SilenceCapReport } from '../schema/timeline';
import { readWavPcm16, toMono, writeWavPcm16 } from '../audio/wavIo';

export interface SilenceCapOptions {
  inputWavPath: string;
  outputWavPath: string;
  alignment: ElevenLabsCharAlignment;
  /** Threshold above which an inter-word silence gets capped (default 420 ms) */
  maxSilenceMs?: number;
  /** Target silence duration for standard capped pauses (default 320 ms) */
  targetSilenceMs?: number;
  /** Minimum consonant-release pad after word end (35-50 ms, default 40 ms) */
  minReleasePadMs?: number;
  /** Maximum consonant-release pad search limit (default 50 ms) */
  maxReleasePadMs?: number;
  /** Low-RMS floor threshold in dBFS that release boundary must satisfy (default -45 dBFS) */
  lowRmsFloorDbfs?: number;
  /** Raised-cosine micro-crossfade across cut splices (10-15 ms, default 12 ms) */
  crossfadeMs?: number;
  /**
   * Optional per-character-index target cap overrides (e.g. preserving a 560 ms pre-lap
   * pause before a CUT_PRELAP anchor while still capping excess tail).
   */
  preserveGapTargetByNextCharIndex?: Record<number, number>;
}

export interface SilenceCapResult {
  cappedAlignment: ElevenLabsCharAlignment;
  report: SilenceCapReport;
}

interface CutEdit {
  gapIndex: number;
  origGapStartSample: number;
  origGapEndSample: number;
  /** First sample removed from original stream */
  cutStartSample: number;
  /** Exclusive end sample removed from original stream */
  cutEndSample: number;
  trimmedSamples: number;
  origGapMs: number;
  keptGapMs: number;
  releasePadMs: number;
  verifiedFloorDbfs: number;
  crossfadeSamples: number;
  crossfadeMs: number;
}

function measureWindowRmsDbfs(samples: Float32Array, centerSample: number, windowSamples: number): number {
  const half = Math.floor(windowSamples / 2);
  const start = Math.max(0, centerSample - half);
  const end = Math.min(samples.length, centerSample + half);
  if (end <= start) return -96;
  let sumSq = 0;
  for (let i = start; i < end; i++) {
    const v = samples[i];
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / (end - start));
  if (rms <= 1e-6) return -96;
  return 20 * Math.log10(rms);
}

/**
 * Sample-exact 48 kHz silence-capper:
 * - Verifies a 35-50 ms consonant-release pad sits against a low-RMS floor
 * - Clamps long inter-sentence silences cleanly
 * - Splices kept spans with 10-15 ms raised-cosine micro-crossfades (zero clicks)
 * - Remaps all character start/end timestamps using exact integer sample offsets
 */
export function capSilencesSampleExact(opts: SilenceCapOptions): SilenceCapResult {
  const wav = readWavPcm16(opts.inputWavPath);
  const sampleRate = wav.sampleRate;
  if (sampleRate !== 48000) {
    throw new Error(`silenceCapper requires 48 kHz input WAV, received ${sampleRate} Hz`);
  }

  const mono = toMono(wav);
  const maxSilenceMs = opts.maxSilenceMs ?? 420;
  const targetSilenceMs = opts.targetSilenceMs ?? 320;
  const minReleasePadMs = Math.max(35, Math.min(50, opts.minReleasePadMs ?? 40));
  const maxReleasePadMs = Math.max(minReleasePadMs, Math.min(50, opts.maxReleasePadMs ?? 50));
  const lowRmsFloorDbfs = opts.lowRmsFloorDbfs ?? -45;
  const crossfadeMs = Math.max(10, Math.min(15, opts.crossfadeMs ?? 12));
  const crossfadeSamples = Math.round((crossfadeMs / 1000) * sampleRate);
  const rmsWindowSamples = Math.round(0.01 * sampleRate); // 10 ms sliding RMS probe

  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = opts.alignment;

  // Identify contiguous non-whitespace word spans to locate exact inter-word gaps
  interface CharSpan {
    firstCharIdx: number;
    lastCharIdx: number;
    startSample: number;
    endSample: number;
  }

  const wordSpans: CharSpan[] = [];
  let curFirst = -1;
  let curStartSample = 0;
  let curEndSample = 0;

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    const isSpaceOrDash = /\s/.test(ch) || ch === '—';
    if (isSpaceOrDash) {
      if (curFirst >= 0) {
        wordSpans.push({
          firstCharIdx: curFirst,
          lastCharIdx: i - 1,
          startSample: curStartSample,
          endSample: curEndSample,
        });
        curFirst = -1;
      }
    } else {
      const s0 = Math.round(starts[i] * sampleRate);
      const s1 = Math.round(ends[i] * sampleRate);
      if (curFirst < 0) {
        curFirst = i;
        curStartSample = s0;
        curEndSample = s1;
      } else {
        curEndSample = Math.max(curEndSample, s1);
      }
    }
  }
  if (curFirst >= 0) {
    wordSpans.push({
      firstCharIdx: curFirst,
      lastCharIdx: characters.length - 1,
      startSample: curStartSample,
      endSample: curEndSample,
    });
  }

  const edits: CutEdit[] = [];

  for (let w = 0; w < wordSpans.length - 1; w++) {
    const prev = wordSpans[w];
    const next = wordSpans[w + 1];
    const gapStartSample = prev.endSample;
    const gapEndSample = next.startSample;
    const gapSamples = gapEndSample - gapStartSample;
    const gapMs = (gapSamples / sampleRate) * 1000;

    const customTargetMs = opts.preserveGapTargetByNextCharIndex?.[next.firstCharIdx];
    const effectiveTargetMs = customTargetMs ?? targetSilenceMs;
    const effectiveThresholdMs = Math.max(maxSilenceMs, effectiveTargetMs + 20);

    if (gapMs <= effectiveThresholdMs) continue;

    // Verify 35-50 ms consonant-release pad against low-RMS silence floor
    let chosenPadMs = minReleasePadMs;
    let verifiedFloorDbfs = measureWindowRmsDbfs(
      mono,
      gapStartSample + Math.round((chosenPadMs / 1000) * sampleRate),
      rmsWindowSamples
    );

    for (let padMs = minReleasePadMs; padMs <= maxReleasePadMs; padMs += 2) {
      const probeSample = gapStartSample + Math.round((padMs / 1000) * sampleRate);
      const dbfs = measureWindowRmsDbfs(mono, probeSample, rmsWindowSamples);
      chosenPadMs = padMs;
      verifiedFloorDbfs = dbfs;
      if (dbfs <= lowRmsFloorDbfs) {
        break;
      }
    }

    // Reserve release pad after prev word + pre-attack guard before next word + crossfade margin
    const releasePadSamples = Math.round((chosenPadMs / 1000) * sampleRate);
    const preAttackGuardSamples = Math.round(0.035 * sampleRate); // 35 ms clean pre-consonant lead-in
    const targetGapSamples = Math.round((effectiveTargetMs / 1000) * sampleRate);

    // Ensure cut region is well inside the verified quiet silence middle
    const earliestCut = gapStartSample + releasePadSamples;
    const latestCut = gapEndSample - preAttackGuardSamples;
    const maxRemovable = Math.max(0, latestCut - earliestCut - crossfadeSamples);
    const desiredTrim = Math.max(0, gapSamples - targetGapSamples);
    const trimmedSamples = Math.min(desiredTrim, maxRemovable);

    if (trimmedSamples <= crossfadeSamples) continue;

    const cutStartSample = earliestCut;
    const cutEndSample = cutStartSample + trimmedSamples;

    edits.push({
      gapIndex: edits.length,
      origGapStartSample: gapStartSample,
      origGapEndSample: gapEndSample,
      cutStartSample,
      cutEndSample,
      trimmedSamples,
      origGapMs: Number(gapMs.toFixed(2)),
      keptGapMs: Number((((gapSamples - trimmedSamples) / sampleRate) * 1000).toFixed(2)),
      releasePadMs: chosenPadMs,
      verifiedFloorDbfs: Number(verifiedFloorDbfs.toFixed(2)),
      crossfadeSamples,
      crossfadeMs,
    });
  }

  // Assemble sample-exact spliced PCM output with raised-cosine micro-crossfades
  const totalTrimmedSamples = edits.reduce((acc, e) => acc + e.trimmedSamples, 0);
  const outSamples = new Float32Array(Math.max(1, mono.length - totalTrimmedSamples));

  let srcPos = 0;
  let dstPos = 0;

  for (const edit of edits) {
    // Copy clean audio up to cutStartSample
    const preLen = Math.max(0, edit.cutStartSample - srcPos);
    if (preLen > 0) {
      outSamples.set(mono.subarray(srcPos, srcPos + preLen), dstPos);
      dstPos += preLen;
    }

    // Apply 10-15 ms equal-power / raised-cosine micro-crossfade across the splice boundary:
    // Blend tail of [cutStartSample .. cutStartSample + xf] with head of [cutEndSample .. cutEndSample + xf]
    const xf = Math.min(edit.crossfadeSamples, mono.length - edit.cutEndSample);
    for (let k = 0; k < xf; k++) {
      const alpha = 0.5 - 0.5 * Math.cos((Math.PI * k) / Math.max(1, xf - 1));
      const fadeOutSample = mono[edit.cutStartSample + k] ?? 0;
      const fadeInSample = mono[edit.cutEndSample + k] ?? 0;
      outSamples[dstPos + k] = fadeOutSample * (1 - alpha) + fadeInSample * alpha;
    }
    dstPos += xf;
    srcPos = edit.cutEndSample + xf;
  }

  // Copy final remainder
  const tailLen = Math.min(mono.length - srcPos, outSamples.length - dstPos);
  if (tailLen > 0) {
    outSamples.set(mono.subarray(srcPos, srcPos + tailLen), dstPos);
  }

  writeWavPcm16(opts.outputWavPath, outSamples, sampleRate, 1);

  // Exact integer sample-offset timestamp remapping for every character
  const remapSample = (origSample: number): number => {
    let shift = 0;
    for (const edit of edits) {
      if (origSample >= edit.cutEndSample) {
        shift += edit.trimmedSamples;
      } else if (origSample > edit.cutStartSample) {
        // Point fell inside removed silence; clamp to splice junction
        return edit.cutStartSample - shift;
      } else {
        break;
      }
    }
    return Math.max(0, origSample - shift);
  };

  const newStarts = starts.map((sec) => remapSample(Math.round(sec * sampleRate)) / sampleRate);
  const newEnds = ends.map((sec) => remapSample(Math.round(sec * sampleRate)) / sampleRate);

  const report: SilenceCapReport = {
    sampleRate,
    originalSamples: mono.length,
    cappedSamples: outSamples.length,
    originalDurationSec: Number((mono.length / sampleRate).toFixed(4)),
    cappedDurationSec: Number((outSamples.length / sampleRate).toFixed(4)),
    totalTrimmedSamples,
    totalTrimmedMs: Number(((totalTrimmedSamples / sampleRate) * 1000).toFixed(2)),
    edits: edits.map((e) => ({
      gapIndex: e.gapIndex,
      origGapStartSample: e.origGapStartSample,
      origGapEndSample: e.origGapEndSample,
      origGapMs: e.origGapMs,
      keptGapMs: e.keptGapMs,
      trimmedSamples: e.trimmedSamples,
      releasePadMs: e.releasePadMs,
      verifiedFloorDbfs: e.verifiedFloorDbfs,
      crossfadeMs: e.crossfadeMs,
    })),
  };

  return {
    cappedAlignment: {
      characters: [...characters],
      character_start_times_seconds: newStarts,
      character_end_times_seconds: newEnds,
    },
    report,
  };
}
