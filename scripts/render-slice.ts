import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CompiledTimelineSchema } from '../src/schema/timeline';
import { mixAndMasterStems, muxFinalBroadcastMp4 } from '../src/audio/stemMixer';

function main() {
  const rootDir = path.resolve(process.cwd());
  const episodeDir = path.join(rootDir, 'episodes', 'vertical-slice');
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems');
  const outDir = path.join(rootDir, 'output');
  fs.mkdirSync(outDir, { recursive: true });

  const timelinePath = path.join(episodeDir, 'compiled_timeline.json');
  if (!fs.existsSync(timelinePath)) {
    throw new Error(`Missing compiled timeline at ${timelinePath}. Run 'npx tsx scripts/compile.ts' first.`);
  }

  const timeline = CompiledTimelineSchema.parse(JSON.parse(fs.readFileSync(timelinePath, 'utf8')));
  const mutedVideoPath = path.join(cacheDir, 'vertical_slice_muted.mp4');
  const masterAudioPath = path.join(cacheDir, 'vertical_slice_master_48k.wav');
  const finalOutputPath = path.join(outDir, 'vertical_slice.mp4');

  const onlyMux = process.argv.includes('--only-mux');

  if (!onlyMux) {
    // 1. Render Remotion muted with --gl=angle at 1080p30
    const remotionCliJs = path.join(rootDir, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
    const renderArgs = [
      remotionCliJs,
      'render',
      'src/remotion/index.ts',
      'VerticalSlice',
      mutedVideoPath,
      '--gl=angle',
      '--muted',
      '--codec=h264',
      '--pixel-format=yuv420p',
      '--crf=16',
      '--overwrite',
    ];

    console.log(
      `[render-slice] Rendering ${timeline.totalFrames} frames (${timeline.totalDurationSec.toFixed(2)}s @ ${timeline.width}x${timeline.height} ${timeline.fps}fps, --muted --gl=angle)...`
    );
    const t0 = performance.now();
    const remotionRes = spawnSync(process.execPath, renderArgs, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: false,
    });
    const renderSec = (performance.now() - t0) / 1000;

    if (remotionRes.status !== 0) {
      throw new Error(`Remotion render failed with exit code ${remotionRes.status}`);
    }
    console.log(
      `[render-slice] Remotion video finished in ${renderSec.toFixed(2)} s (${(timeline.totalFrames / renderSec).toFixed(1)} effective FPS).`
    );
  } else {
    if (!fs.existsSync(mutedVideoPath)) {
      throw new Error(`--only-mux specified but missing muted video at ${mutedVideoPath}`);
    }
    console.log(`[render-slice] Reusing rendered muted video: ${mutedVideoPath}`);
  }

  // 2. Mix 4 WAV stems via FFmpeg with two-pass loudnorm=I=-11.5:TP=-1.0:LRA=3.0:linear=true
  console.log('[render-slice] Mixing 4 audio stems & running two-pass loudnorm mastering...');
  const mixReport = mixAndMasterStems({
    voWavPath: timeline.narration.cappedWavPath,
    musicWavPath: path.join(stemsDir, 'music.wav'),
    sfxWavPath: path.join(stemsDir, 'sfx.wav'),
    ambWavPath: path.join(stemsDir, 'amb.wav'),
    durationSec: timeline.totalDurationSec,
    workDir: cacheDir,
    outputMasterWavPath: masterAudioPath,
  });
  console.log(
    `[render-slice] Loudnorm Pass 1 measured: I=${mixReport.loudnormPass1.input_i} LUFS, TP=${mixReport.loudnormPass1.input_tp} dBTP, LRA=${mixReport.loudnormPass1.input_lra} LU`
  );

  // 3. Final broadcast mux normalizing yuvj420p -> TV-range yuv420p bt709 @ 30 fps
  console.log(`[render-slice] Muxing final broadcast MP4 -> ${finalOutputPath} (TV-range yuv420p bt709)...`);
  muxFinalBroadcastMp4({
    mutedVideoPath,
    masterAudioWavPath: masterAudioPath,
    outputMp4Path: finalOutputPath,
    fps: timeline.fps,
  });

  const bytes = fs.statSync(finalOutputPath).size;
  console.log(
    `[render-slice] DONE: ${finalOutputPath} (${(bytes / (1024 * 1024)).toFixed(2)} MB, ${timeline.fps} fps)`
  );
}

main();
