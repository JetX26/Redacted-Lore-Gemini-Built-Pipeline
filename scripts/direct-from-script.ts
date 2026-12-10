import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';
import { directFromRawScript } from '../src/director/scriptDirector';
import { resolveLiteralAssets } from '../src/director/assetResolver';
import { compileEpisodeTimeline } from '../src/compiler/syncCompiler';
import { runVisionQaAndAutoRepair } from '../src/qa/visionCritic';
import { generateAllAudioStems } from '../src/audio/synthPlaceholders';
import { mixAndMasterStems, muxFinalBroadcastMp4 } from '../src/audio/stemMixer';

function getArgValue(prefix: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

async function main() {
  const rootDir = path.resolve(process.cwd());
  const offline = process.argv.includes('--offline');
  const skipRender = process.argv.includes('--skip-render');

  const scriptPath = path.resolve(
    rootDir,
    getArgValue('--script=') ?? path.join('episodes', 'auto-directed', 'script.txt')
  );
  const title = getArgValue('--title=') ?? 'The Bellwether Cipher';
  const episodeId = getArgValue('--id=') ?? 'auto-directed';
  const outputMp4 = path.resolve(
    rootDir,
    getArgValue('--out=') ?? path.join('output', 'auto_directed_test.mp4')
  );

  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Missing raw narration script at ${scriptPath}`);
  }

  const rawScript = fs.readFileSync(scriptPath, 'utf8').trim();
  const episodeDir = path.join(rootDir, 'episodes', episodeId);
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems');
  const qaDir = path.join(rootDir, 'qa', 'auto_directed');
  fs.mkdirSync(stemsDir, { recursive: true });
  fs.mkdirSync(qaDir, { recursive: true });
  fs.mkdirSync(path.dirname(outputMp4), { recursive: true });

  console.log('\n==============================================================');
  console.log('  PHASE 2B: NARRATION-TO-SCENE LITERAL ACCURACY PIPELINE');
  console.log('==============================================================');
  console.log(`Script: ${path.relative(rootDir, scriptPath)}`);
  console.log(`Mode:   ${offline ? '$0 Offline Deterministic Mode' : 'Auto (Live Gemini if GEMINI_API_KEY set, else $0 Offline)'}`);

  // 1. Clause-Level Script Director + WorldStateLedger
  console.log('\n[1/6] Running Script Director & WorldStateLedger...');
  const directed = await directFromRawScript({
    rawScript,
    episodeId,
    title,
    rootDir,
    offline,
  });
  console.log(
    `  Director Mode: ${directed.directorMode} | Beats: ${directed.beatCount} shots (avg ${directed.avgWordsPerBeat} words/shot)`
  );

  // 2. On-Demand Literal Asset Resolver (2D templates, JSON cast/variants, transparent Prop25D PNGs)
  console.log('\n[2/6] Running On-Demand Literal Asset Resolver...');
  const resolved = await resolveLiteralAssets(directed.episode, {
    rootDir,
    offline,
  });
  console.log(`  2D Text/Doc Templates: ${resolved.report.routed2DTemplates.join(', ') || 'none'}`);
  console.log(
    `  Auto Cast/Variants:    chars=[${resolved.report.generatedCharacters.join(', ')}] variants=[${resolved.report.generatedVariants.join(', ')}]`
  );
  for (const p of resolved.report.resolvedProps) {
    console.log(`  Prop Asset:            ${p.propId.padEnd(24)} (${p.mode}) -> ${p.assetPath}`);
  }

  // 3. Deterministic Sync Compiler + Hard Compile-Time Literal Binding & 3D Frustum Validator
  console.log('\n[3/6] Compiling Timeline & Running Hard Literal/Frustum/Continuity Validator...');
  let episode = resolved.episode;
  let timeline = await compileEpisodeTimeline({
    rootDir,
    cacheDir,
    episode,
  });
  console.log(
    `  Compiled: ${timeline.totalDurationSec.toFixed(2)}s (${timeline.totalFrames} frames @ ${timeline.fps}fps) | 0 literal/frustum/continuity errors!`
  );

  console.log('\n--- Auto-Directed Shot Plan ---');
  for (const s of timeline.shots) {
    const durSec = (s.durationFrames / timeline.fps).toFixed(2);
    const propsStr = (s.shotProps ?? []).map((p) => `${p.propId}@${p.slot}`).join(', ') || '-';
    const actorsStr = s.actors.map((a) => `${a.characterId}:${a.variant}`).join(', ') || '(2D/env)';
    console.log(
      `  ${s.id.padEnd(3)} | ${s.setId.padEnd(16)} | ${s.stateName.padEnd(15)} | ${s.cameraPresetName.padEnd(15)} | ${durSec}s | actors=[${actorsStr}] | props=[${propsStr}]`
    );
  }

  // 4. Closed-Loop Multimodal Vision-QA & Targeted Auto-Repair (2 preview stills/shot)
  console.log('\n[4/6] Running Closed-Loop Vision-QA & Auto-Repair (2 stills/shot)...');
  const qaRes = await runVisionQaAndAutoRepair({
    rootDir,
    cacheDir,
    qaDir,
    episode,
    timeline,
    offline,
    maxRepairPasses: 2,
  });
  episode = qaRes.episode;
  timeline = qaRes.timeline;

  console.log(
    `  Vision-QA Result: ${qaRes.report.passedShots}/${qaRes.report.totalShots} shots PASSED (${qaRes.report.passesRun} pass(es), ${qaRes.report.repairsApplied.length} repair(s), mode=${qaRes.report.evaluatorMode})`
  );
  console.log(`  Audit Report:     qa/auto_directed/literal_audit_report.json`);
  console.log(`  Contact Sheet:    ${qaRes.report.contactSheetPath}`);
  if (!qaRes.report.allPassed) {
    const failed = qaRes.report.shots.filter((s) => !s.passed).map((s) => `${s.shotId}: ${s.notes}`);
    throw new Error(`Vision-QA failed after repair passes:\n  ${failed.join('\n  ')}`);
  }

  // Persist final auto-directed episode spec, compiled timeline, and Remotion inputProps JSON
  const episodeJsonPath = path.join(episodeDir, 'directed_episode.json');
  const timelineJsonPath = path.join(episodeDir, 'compiled_timeline.json');
  const remotionPropsPath = path.join(episodeDir, 'remotion_input_props.json');
  fs.writeFileSync(episodeJsonPath, JSON.stringify(episode, null, 2), 'utf8');
  fs.writeFileSync(timelineJsonPath, JSON.stringify(timeline, null, 2), 'utf8');
  fs.writeFileSync(remotionPropsPath, JSON.stringify({ timeline }), 'utf8');

  // 5. Generate aligned 48 kHz procedural audio stems
  console.log('\n[5/6] Synthesizing 48 kHz Audio Stems (VO + Music + SFX + Ambience)...');
  const stems = generateAllAudioStems(timeline, stemsDir);
  console.log(
    `  Stems ready: VO=${path.relative(rootDir, stems.voWavPath)} | Music=${path.relative(rootDir, stems.musicWavPath)}`
  );

  if (skipRender) {
    console.log('\n[--skip-render] Skipping final MP4 render.');
    return;
  }

  // 6. Render 1080p30 frames via @remotion/renderer (`renderFrames`, gl: 'angle') + System FFmpeg H.264 encode + Broadcast Mux
  console.log(`\n[6/6] Rendering Final 1080p30 Video -> ${path.relative(rootDir, outputMp4)}...`);
  const mutedVideoPath = path.join(cacheDir, `${episodeId}_muted.mp4`);
  const masterAudioPath = path.join(cacheDir, `${episodeId}_master_48k.wav`);
  const framesDir = path.join(cacheDir, 'frames');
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
    jpegQuality: 92,
    muted: true,
    concurrency: 6,
    inputProps: { timeline },
    chromiumOptions: { gl: 'angle' },
    onStart: ({ frameCount }) => {
      console.log(`  Rendering ${frameCount} frames @ ${timeline.width}x${timeline.height} ${timeline.fps}fps (gl=angle)...`);
    },
    onFrameUpdate: (renderedFrames) => {
      if (renderedFrames === timeline.totalFrames || renderedFrames % 250 === 0) {
        console.log(`  Rendered ${renderedFrames}/${timeline.totalFrames} frames...`);
      }
    },
  });

  // Detect exact zero-padded frame pattern (`element-%04d.jpeg`, etc.) and encode with system FFmpeg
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
    throw new Error(`System FFmpeg video encode failed:\n${encRes.stderr}`);
  }
  fs.rmSync(framesDir, { recursive: true, force: true });

  const renderSec = (performance.now() - t0) / 1000;
  console.log(
    `  Remotion + FFmpeg rendered ${timeline.totalFrames} frames in ${renderSec.toFixed(2)}s (${(timeline.totalFrames / renderSec).toFixed(1)} effective FPS).`
  );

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
  console.log(`\n=== PHASE 2B PROOF COMPLETE ===`);
  console.log(`  Output MP4:    ${path.relative(rootDir, outputMp4)} (${mb} MB, 1080p30 bt709)`);
  console.log(`  Audit Report:  qa/auto_directed/literal_audit_report.json`);
  console.log(`  Contact Sheet: qa/auto_directed/audit_contact_sheet.png`);
}

main().catch((err) => {
  console.error('[direct-from-script] Failed:', err);
  process.exit(1);
});
