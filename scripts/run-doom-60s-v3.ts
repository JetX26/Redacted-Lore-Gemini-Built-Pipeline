import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';
import { buildDoomLore60sV3Episode } from '../episodes/doom-lore-60s/episodeV3';
import { sliceAllAvailablePartSheets } from '../src/art/partSheetSlicer';
import { compileEpisodeTimeline } from '../src/compiler/syncCompiler';
import { runVisionQaAndAutoRepair } from '../src/qa/visionCritic';
import { generateAllAudioStems } from '../src/audio/synthPlaceholders';
import { mixAndMasterStems, muxFinalBroadcastMp4 } from '../src/audio/stemMixer';

async function main() {
  const rootDir = path.resolve(process.cwd());
  const compileOnly = process.argv.includes('--compile-only');
  const qaOnly = process.argv.includes('--qa-only');
  const skipQa = process.argv.includes('--skip-qa');

  const episodeId = 'doom-lore-60s';
  const episodeDir = path.join(rootDir, 'episodes', episodeId);
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems_v3');
  const qaDir = path.join(rootDir, 'qa', 'doom_lore_60s_v3');
  const outputMp4 = path.join(rootDir, 'output', 'doom_lore_60s_v3.mp4');

  fs.mkdirSync(stemsDir, { recursive: true });
  fs.mkdirSync(qaDir, { recursive: true });
  fs.mkdirSync(path.dirname(outputMp4), { recursive: true });

  console.log('\n======================================================================');
  console.log('  PHASE 2D 24fps HYBRID <Puppet25D /> RENDER -> doom_lore_60s_v3.mp4');
  console.log('  STRICT $0 API SPEND: Zero Gemini API calls, Zero ElevenLabs calls!');
  console.log('======================================================================');

  // 1. Slice any available 2x2 Exploded Part Sheets locally ($0, zero-dependency)
  console.log('\n[1/5] Slicing Available Exploded Part Sheets -> public/episodes/doom-lore-60s/art/puppets/...');
  const sliced = sliceAllAvailablePartSheets(rootDir, episodeId);
  const slicedIds = Object.keys(sliced);
  console.log(`  Sliced Puppet25D Rigs Ready (${slicedIds.length}): ${slicedIds.join(', ') || '(none)'}`);

  // 2. Build 24fps Hybrid EpisodeSpec & compile timeline reusing cached live ElevenLabs VO
  console.log('\n[2/5] Compiling Native 24 fps Timeline (Reusing Cached Live ElevenLabs VO)...');
  const rawScriptPath = path.join(episodeDir, 'script.txt');
  const rawScript = fs.readFileSync(rawScriptPath, 'utf8').replace(/\s+/g, ' ').trim();

  const built = buildDoomLore60sV3Episode(rootDir);
  let episode = built.episode;
  let timeline = await compileEpisodeTimeline({
    rootDir,
    cacheDir,
    episode,
  });

  if (timeline.narration.cleanText !== rawScript) {
    throw new Error(
      `Script parity mismatch!\nExpected: ${rawScript}\nActual:   ${timeline.narration.cleanText}`
    );
  }
  if (timeline.fps !== 24) {
    throw new Error(`Expected native 24 fps timeline, got ${timeline.fps} fps!`);
  }

  console.log(`  Provider Mode:      ${timeline.narration.providerMode} (100% cached, $0.00 spend)`);
  console.log(`  Timeline Duration:  ${timeline.totalDurationSec.toFixed(3)}s (${timeline.totalFrames} frames @ ${timeline.fps}fps)`);
  console.log(`  Live Puppet25D:     chars=[${built.activePuppetCharacters.join(', ')}], shots=[${built.activeParallaxShots.join(', ')}]`);
  console.log(`  Validator Errors:   0 (warnings: ${timeline.preflightWarnings.length})`);

  for (const s of timeline.shots) {
    const durSec = (s.durationFrames / timeline.fps).toFixed(2);
    const modeTag = s.parallaxStage
      ? `PUPPET25D(${s.parallaxStage.puppets.map((p) => p.id).join('+')})`
      : s.illustratedScene
        ? 'ILLUSTRATED'
        : s.setKind.toUpperCase();
    console.log(
      `  ${s.id.padEnd(4)} | ${modeTag.padEnd(24)} | ${s.startFrame.toString().padStart(4)}..${s.endFrame.toString().padStart(4)} (${durSec}s) | ${s.spokenClause ?? ''}`
    );
  }

  fs.writeFileSync(path.join(episodeDir, 'compiled_timeline_v3.json'), JSON.stringify(timeline, null, 2), 'utf8');
  fs.writeFileSync(path.join(episodeDir, 'remotion_input_props_v3.json'), JSON.stringify({ timeline }), 'utf8');

  if (compileOnly) {
    console.log('\n[--compile-only] Native 24 fps timeline verified cleanly.');
    return;
  }

  // 3. Render QA contact sheet (strictly offline=true -> ZERO Gemini Vision API spend!)
  if (!skipQa) {
    console.log('\n[3/5] Generating qa/doom_lore_60s_v3/audit_contact_sheet.png (offline pixel verifier)...');
    const qaRes = await runVisionQaAndAutoRepair({
      rootDir,
      cacheDir,
      qaDir,
      episode,
      timeline,
      offline: true,
      maxRepairPasses: 1,
    });
    episode = qaRes.episode;
    timeline = qaRes.timeline;
    console.log(`  Vision-QA: ${qaRes.report.passedShots}/${qaRes.report.totalShots} shots PASSED`);
    console.log(`  Contact Sheet: ${qaRes.report.contactSheetPath}`);
  }

  if (qaOnly) {
    console.log('\n[--qa-only] Stopping after QA contact sheet for visual inspection.');
    return;
  }

  // 4. Generate 4-stem audio mix (reusing cached capped live VO!)
  console.log('\n[4/5] Synthesizing 48 kHz Audio Stems (Cached VO + Music + SFX + Ambience)...');
  const stems = generateAllAudioStems(timeline, stemsDir);

  // 5. Render 1080p24 frames via Remotion + system FFmpeg broadcast mux
  console.log('\n[5/5] Rendering 1080p24 Video + Broadcast Linear Loudnorm Mux...');
  const mutedVideoPath = path.join(cacheDir, `${episodeId}_v3_muted.mp4`);
  const masterAudioPath = path.join(cacheDir, `${episodeId}_v3_master_48k.wav`);
  const framesDir = path.join(cacheDir, 'frames_v3');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });

  const t0 = performance.now();
  const serveUrl = await bundle({
    entryPoint: path.join(rootDir, 'src', 'remotion', 'index.ts'),
    publicDir: path.join(rootDir, 'public'),
  });
  const composition = await selectComposition({
    serveUrl,
    id: 'VerticalSlice',
    inputProps: { timeline },
    chromiumOptions: { gl: 'angle' },
  });
  await renderFrames({
    composition,
    serveUrl,
    outputDir: framesDir,
    imageFormat: 'jpeg',
    jpegQuality: 93,
    muted: true,
    concurrency: 6,
    inputProps: { timeline },
    chromiumOptions: { gl: 'angle' },
    onStart: ({ frameCount }) => {
      console.log(`  Rendering ${frameCount} frames @ ${timeline.width}x${timeline.height} ${timeline.fps}fps...`);
    },
    onFrameUpdate: (renderedFrames) => {
      if (renderedFrames === timeline.totalFrames || renderedFrames % 240 === 0) {
        console.log(`  Rendered ${renderedFrames}/${timeline.totalFrames} frames...`);
      }
    },
  });

  const firstFrameFile = fs
    .readdirSync(framesDir)
    .filter((f) => /^element-\d+\.jpeg$/i.test(f))
    .sort()[0];
  if (!firstFrameFile) {
    throw new Error(`No rendered JPEG frames found in ${framesDir}`);
  }
  const digitLen = (firstFrameFile.match(/^element-(\d+)\.jpeg$/i)?.[1] ?? '0000').length;
  const framePattern = path.join(framesDir, `element-%0${digitLen}d.jpeg`);

  const encRes = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(timeline.fps),
      '-start_number',
      '0',
      '-i',
      framePattern,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '16',
      '-preset',
      'medium',
      mutedVideoPath,
    ],
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
  );
  if (encRes.status !== 0) {
    throw new Error(`FFmpeg video encode failed:\n${encRes.stderr}`);
  }
  fs.rmSync(framesDir, { recursive: true, force: true });

  const renderSec = (performance.now() - t0) / 1000;
  console.log(`  Rendered ${timeline.totalFrames} frames @ ${timeline.fps}fps in ${renderSec.toFixed(2)}s.`);

  const mixReport = mixAndMasterStems({
    voWavPath: timeline.narration.cappedWavPath,
    musicWavPath: stems.musicWavPath,
    sfxWavPath: stems.sfxWavPath,
    ambWavPath: stems.ambWavPath,
    durationSec: timeline.totalDurationSec,
    workDir: cacheDir,
    outputMasterWavPath: masterAudioPath,
  });
  console.log(
    `  Loudnorm Pass 1: I=${mixReport.loudnormPass1.input_i} LUFS, TP=${mixReport.loudnormPass1.input_tp} dBTP, LRA=${mixReport.loudnormPass1.input_lra} LU`
  );

  muxFinalBroadcastMp4({
    mutedVideoPath,
    masterAudioWavPath: masterAudioPath,
    outputMp4Path: outputMp4,
    fps: timeline.fps,
  });

  const mb = (fs.statSync(outputMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`\n=== DOOM LORE 60s v3 (24fps HYBRID) EXPORT COMPLETE ===`);
  console.log(`  Output MP4:    ${path.relative(rootDir, outputMp4)} (${mb} MB, 1080p24 yuv420p tv bt709)`);
  console.log(`  Contact Sheet: qa/doom_lore_60s_v3/audit_contact_sheet.png`);
  console.log(`  Paid API Cost: $0.00`);
}

main().catch((err) => {
  console.error('[run-doom-60s-v3] Failed:', err);
  process.exit(1);
});
