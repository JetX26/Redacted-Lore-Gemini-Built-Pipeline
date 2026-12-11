import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { CompiledTimeline } from '../schema/timeline';
import { ensureLoopedCueWav, type LyriaTrackResult } from './lyriaMusicGenerator';
import { synthesizeProceduralMusicCueSpan } from './synthPlaceholders';
import { readWavPcm16, writeWavPcm16 } from './wavIo';

const SAMPLE_RATE = 48000;

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export interface BuildDynamicMusicStemOptions {
  timeline: CompiledTimeline;
  outPath: string;
  workDir: string;
  /** Registry of cached/generated Lyria 3 48 kHz stereo WAVs keyed by trackId */
  lyriaTracksById?: Record<string, LyriaTrackResult>;
}

export interface DynamicMusicStemReport {
  musicWavPath: string;
  lyriaCueSpansUsed: number;
  proceduralFallbackSpansUsed: number;
  silenceDropSpans: number;
  resolvedTrackIds: string[];
}

/**
 * Dynamically builds the full stereo 48 kHz `music.wav` stem from ANY number of scenario cues
 * in `timeline.audioPlan.musicCues`:
 * - Resolves any `cue.trackId` from `lyriaTracksById` (automatically looping with crossfade if span > clip length)
 * - Falls back to procedural synthesis ONLY when no Lyria WAV exists for a given `trackId`
 * - Enforces smooth 300 ms crossfades on mood pivots and exact 0f (15 ms) hard-drop rug-pulls on SILENCE / hard_drop
 */
export function buildDynamicMusicStem(opts: BuildDynamicMusicStemOptions): DynamicMusicStemReport {
  const { timeline, outPath, workDir, lyriaTracksById = {} } = opts;
  const totalFrames = Math.ceil(timeline.totalDurationSec * SAMPLE_RATE);
  const stereo = new Float32Array(totalFrames * 2);
  const cues = timeline.audioPlan.musicCues;

  let lyriaCueSpansUsed = 0;
  let proceduralFallbackSpansUsed = 0;
  let silenceDropSpans = 0;
  const resolvedTrackIds: string[] = [];

  for (let c = 0; c < cues.length; c++) {
    const cue = cues[c];
    const startSec = cue.startSec;
    const nextCue = cues[c + 1];
    const endSec = nextCue ? nextCue.startSec : timeline.totalDurationSec;
    const spanSec = Math.max(0, endSec - startSec);

    if (spanSec <= 0.01 || cue.mood === 'SILENCE' || cue.trackId === 'silence_hard_drop') {
      silenceDropSpans++;
      continue;
    }

    const cueStartSample = Math.max(0, Math.round(startSec * SAMPLE_RATE));
    const cueEndSample = Math.min(totalFrames, Math.round(endSec * SAMPLE_RATE));

    // Smooth crossfade OR razor-exact 15 ms hard-drop rug-pull!
    const fadeInMs = cue.transition === 'start' ? 140 : Math.max(15, cue.fadeMs || 300);
    const fadeInSamples = Math.max(1, Math.round((fadeInMs / 1000) * SAMPLE_RATE));
    const nextIsHardDrop = nextCue?.transition === 'hard_drop' || nextCue?.mood === 'SILENCE';
    const fadeOutMs = nextIsHardDrop
      ? Math.max(10, nextCue?.fadeMs ?? 15)
      : nextCue
        ? Math.max(120, nextCue.fadeMs || 300)
        : 650;
    const fadeOutSamples = Math.max(1, Math.round((fadeOutMs / 1000) * SAMPLE_RATE));

    const effectiveEndSample = nextIsHardDrop
      ? cueEndSample
      : Math.min(totalFrames, cueEndSample + Math.round((fadeOutMs / 2000) * SAMPLE_RATE));
    const neededSamples = Math.max(1, effectiveEndSample - cueStartSample);
    const neededSec = neededSamples / SAMPLE_RATE;

    const lyriaTrack = lyriaTracksById[cue.trackId];

    if (lyriaTrack && fs.existsSync(lyriaTrack.wavPath)) {
      const loopedPath = ensureLoopedCueWav(
        lyriaTrack.wavPath,
        neededSec,
        path.join(workDir, `looped_${cue.trackId}_${c}.wav`),
        lyriaTrack.loopCrossfadeMs
      );
      const wav = readWavPcm16(loopedPath);
      const wavFrames = Math.floor(wav.samples.length / wav.channels);

      // Lyria clips are loudness-normalized to -16 LUFS; adjust gently around -19 dB reference cue gainDb
      const relGainLin = dbToLinear((cue.gainDb ?? -19) + 19);

      for (let i = cueStartSample; i < effectiveEndSample; i++) {
        const local = i - cueStartSample;
        const srcFrame = local % Math.max(1, wavFrames);
        let env = 1;
        if (local < fadeInSamples) {
          env *= Math.sin((local / fadeInSamples) * (Math.PI / 2));
        }
        const rem = effectiveEndSample - i;
        if (rem < fadeOutSamples) {
          env *= Math.sin((rem / fadeOutSamples) * (Math.PI / 2));
        }

        const sL = wav.channels >= 2 ? wav.samples[srcFrame * wav.channels] : wav.samples[srcFrame];
        const sR = wav.channels >= 2 ? wav.samples[srcFrame * wav.channels + 1] : sL;
        const outIdx = i * 2;
        stereo[outIdx] += sL * env * relGainLin;
        stereo[outIdx + 1] += sR * env * relGainLin;
      }

      lyriaCueSpansUsed++;
      if (!resolvedTrackIds.includes(cue.trackId)) resolvedTrackIds.push(cue.trackId);
    } else {
      // Clean procedural fallback if no Lyria WAV exists for this trackId
      const cueBuf = synthesizeProceduralMusicCueSpan(cue.mood, startSec, endSec, totalFrames);
      const gainLin = dbToLinear((cue.gainDb ?? -19) + 15);
      for (let i = cueStartSample; i < effectiveEndSample; i++) {
        const local = i - cueStartSample;
        let env = 1;
        if (local < fadeInSamples) env *= local / fadeInSamples;
        const rem = effectiveEndSample - i;
        if (rem < fadeOutSamples) env *= rem / fadeOutSamples;
        const idx = i * 2;
        stereo[idx] += cueBuf[idx] * env * gainLin;
        stereo[idx + 1] += cueBuf[idx + 1] * env * gainLin;
      }
      proceduralFallbackSpansUsed++;
    }
  }

  for (let i = 0; i < stereo.length; i++) {
    stereo[i] = Math.tanh(stereo[i]);
  }
  writeWavPcm16(outPath, stereo, SAMPLE_RATE, 2);

  return {
    musicWavPath: outPath,
    lyriaCueSpansUsed,
    proceduralFallbackSpansUsed,
    silenceDropSpans,
    resolvedTrackIds,
  };
}

export interface StemMixOptions {
  voWavPath: string;
  musicWavPath: string;
  sfxWavPath: string;
  ambWavPath: string;
  durationSec: number;
  workDir: string;
  outputMasterWavPath: string;
}

export interface LoudnormMeasured {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

export interface StemMixReport {
  preMasterWavPath: string;
  masterWavPath: string;
  loudnormPass1: LoudnormMeasured;
  targetLoudness: { I: number; TP: number; LRA: number; linear: boolean };
}

function runFfmpeg(args: string[], label: string): { stdout: string; stderr: string } {
  const res = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 });
  if (res.status !== 0) {
    throw new Error(`FFmpeg failed during ${label} (code ${res.status}):\n${res.stderr}`);
  }
  return { stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

/**
 * Deterministic 4-stem FFmpeg audio mix & broadcast mastering pipeline:
 * 1. Stem 1 (VO): HPF 80 Hz -> presence +1.5 dB @ 3 kHz -> broadcast compressor -> split for gentle glue sidechain
 * 2. Stem 2 (Music): Parked steady at -19 dB below VO with anti-pumping gentle sidechain glue (ratio 2:1, release 500 ms)
 * 3. Stem 3 (SFX): Frame-locked transients at -12 dB relative bus level
 * 4. Stem 4 (Ambience): Continuous inhabited room tone at -25 dB relative bus level
 * 5. Two-pass FFmpeg loudnorm=I=-11.5:TP=-1.0:LRA=3.0:linear=true
 */
export function mixAndMasterStems(opts: StemMixOptions): StemMixReport {
  fs.mkdirSync(opts.workDir, { recursive: true });
  fs.mkdirSync(path.dirname(opts.outputMasterWavPath), { recursive: true });

  const preMasterWavPath = path.join(opts.workDir, 'mix_premaster_48k.wav');
  const dur = opts.durationSec.toFixed(4);

  // Stage 1: Mix 4 stems cleanly with anti-pumping sidechain glue and gentle bus limiter
  const filterComplex = [
    // Pad VO cleanly to full timeline duration, stereoize, EQ + broadcast compression
    `[0:a]apad=whole_dur=${dur},atrim=0:${dur},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=80,equalizer=f=3000:width_type=o:width=1.4:g=1.5,acompressor=threshold=-18dB:ratio=3.5:attack=10:release=120:makeup=2,asplit=2[vo_mix][vo_sc]`,
    // Music stem parked cleanly (-19 dB relative bed) with gentle anti-pumping sidechain glue (max ~3 dB duck, 500 ms release)
    `[1:a]apad=whole_dur=${dur},atrim=0:${dur},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-19dB[mus_pre]`,
    `[mus_pre][vo_sc]sidechaincompress=threshold=0.06:ratio=2.0:attack=35:release=500:makeup=1[mus_ducked]`,
    // SFX stem
    `[2:a]apad=whole_dur=${dur},atrim=0:${dur},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-10dB[sfx_bus]`,
    // Ambience room tone stem (-24 dB subliminal world-grounding)
    `[3:a]apad=whole_dur=${dur},atrim=0:${dur},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-22dB[amb_bus]`,
    // Sum all 4 stems without auto-attenuation, then transparent bus peak limiter
    `[vo_mix][mus_ducked][sfx_bus][amb_bus]amix=inputs=4:duration=first:normalize=0,alimiter=limit=0.92:attack=5:release=60[mixout]`,
  ].join(';');

  runFfmpeg(
    [
      '-y',
      '-i',
      opts.voWavPath,
      '-i',
      opts.musicWavPath,
      '-i',
      opts.sfxWavPath,
      '-i',
      opts.ambWavPath,
      '-filter_complex',
      filterComplex,
      '-map',
      '[mixout]',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s24le',
      preMasterWavPath,
    ],
    '4-stem premaster mix'
  );

  // Stage 2: Loudnorm Pass 1 (measure exact integrated loudness, true peak, LRA, threshold, target offset)
  const pass1 = runFfmpeg(
    [
      '-y',
      '-i',
      preMasterWavPath,
      '-af',
      'loudnorm=I=-11.5:TP=-1.0:LRA=3.0:print_format=json',
      '-f',
      'null',
      '-',
    ],
    'loudnorm pass 1 analysis'
  );

  const jsonMatch = pass1.stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!jsonMatch) {
    throw new Error(`Failed to parse FFmpeg loudnorm Pass 1 JSON:\n${pass1.stderr}`);
  }
  const measured = JSON.parse(jsonMatch[0]) as LoudnormMeasured;

  // Stage 3: Loudnorm Pass 2 (linear=true broadcast mastering + true-peak ceiling guard for AAC encoding)
  const pass2Filter = [
    `loudnorm=I=-11.5:TP=-1.0:LRA=3.0:linear=true`,
    `measured_I=${measured.input_i}`,
    `measured_TP=${measured.input_tp}`,
    `measured_LRA=${measured.input_lra}`,
    `measured_thresh=${measured.input_thresh}`,
    `offset=${measured.target_offset}`,
  ].join(':') + ',alimiter=limit=0.87:attack=2:release=50:level=false';

  runFfmpeg(
    [
      '-y',
      '-i',
      preMasterWavPath,
      '-af',
      pass2Filter,
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s24le',
      opts.outputMasterWavPath,
    ],
    'loudnorm pass 2 linear master'
  );

  return {
    preMasterWavPath,
    masterWavPath: opts.outputMasterWavPath,
    loudnormPass1: measured,
    targetLoudness: { I: -11.5, TP: -1.0, LRA: 3.0, linear: true },
  };
}

/**
 * Final broadcast mux: normalizes Remotion video (yuvj420p -> TV-range yuv420p bt709 @ target fps)
 * and muxes mastered 48 kHz AAC-LC stereo audio with +faststart.
 */
export function muxFinalBroadcastMp4(opts: {
  mutedVideoPath: string;
  masterAudioWavPath: string;
  outputMp4Path: string;
  fps: number;
}): void {
  fs.mkdirSync(path.dirname(opts.outputMp4Path), { recursive: true });

  runFfmpeg(
    [
      '-y',
      '-i',
      opts.mutedVideoPath,
      '-i',
      opts.masterAudioWavPath,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      'scale=1920:1080:in_range=full:out_range=tv,format=yuv420p',
      '-r',
      String(opts.fps),
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level:v',
      '4.1',
      '-crf',
      '18',
      '-preset',
      'medium',
      '-pix_fmt',
      'yuv420p',
      '-color_range',
      'tv',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-shortest',
      '-movflags',
      '+faststart',
      opts.outputMp4Path,
    ],
    'final broadcast MP4 mux & bt709 color normalization'
  );
}
