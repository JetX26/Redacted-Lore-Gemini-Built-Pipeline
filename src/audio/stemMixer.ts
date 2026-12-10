import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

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
    `[1:a]apad=whole_dur=${dur},atrim=0:${dur},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-18dB[mus_pre]`,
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
