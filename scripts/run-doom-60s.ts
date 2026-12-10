import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';
import { buildDoomLore60sEpisode } from '../episodes/doom-lore-60s/episode';
import { resolveLiteralAssets } from '../src/director/assetResolver';
import { compileEpisodeTimeline } from '../src/compiler/syncCompiler';
import { runVisionQaAndAutoRepair } from '../src/qa/visionCritic';
import { generateAllAudioStems } from '../src/audio/synthPlaceholders';
import { mixAndMasterStems, muxFinalBroadcastMp4 } from '../src/audio/stemMixer';

async function main() {
  const rootDir = path.resolve(process.cwd());
  const qaOnly = process.argv.includes('--qa-only');
  const skipQa = process.argv.includes('--skip-qa');

  const episodeId = 'doom-lore-60s';
  const episodeDir = path.join(rootDir, 'episodes', episodeId);
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems');
  const qaDir = path.join(rootDir, 'qa', 'doom_lore_60s');
  const outputMp4 = path.join(rootDir, 'output', 'doom_lore_60s.mp4');

  fs.mkdirSync(stemsDir, { recursive: true });
  fs.mkdirSync(qaDir, { recursive: true });
  fs.mkdirSync(path.dirname(outputMp4), { recursive: true });

  console.log('\n================================================================');
  console.log('  REAL-VOICE 60s ALL-MODES TEST: THE LORE OF DR. DOOM');
  console.log('================================================================');

  // 1. Build hand-directed all-6-modes EpisodeSpec & verify exact script parity
  const rawScriptPath = path.join(episodeDir, 'script.txt');
  const rawScript = fs.readFileSync(rawScriptPath, 'utf8').replace(/\s+/g, ' ').trim();
  const baseEpisode = buildDoomLore60sEpisode();

  // 2. Resolve literal prop PNGs (cached/programmatic SDF)
  console.log('\n[1/5] Resolving Literal Prop Assets...');
  const resolved = await resolveLiteralAssets(baseEpisode, {
    rootDir,
    offline: true,
    forceRegenerateProps: [
      'iron_throne',
      'iron_robots',
      'kingdom_crown_banner',
      'stone_castle',
      'freezing_tent',
      'wooden_medicine_box',
      'crimson_demon_sigil',
      'doomstadt_banner',
    ],
  });
  for (const p of resolved.report.resolvedProps) {
    console.log(`  Prop: ${p.propId.padEnd(22)} (${p.mode}) -> ${p.assetPath}`);
  }

  // 3. Compile timeline with LIVE ElevenLabs voiceover (cached after 1 call!) + 48 kHz silence-capper + Hard Literal Validator
  console.log('\n[2/5] Synthesizing/Loading Live ElevenLabs Voiceover & Compiling Timeline...');
  let episode = resolved.episode;
  let timeline = await compileEpisodeTimeline({
    rootDir,
    cacheDir,
    episode,
  });

  // Verify cleanText matches rawScript verbatim
  if (timeline.narration.cleanText !== rawScript) {
    throw new Error(
      `Script parity mismatch!\nExpected: ${rawScript}\nActual:   ${timeline.narration.cleanText}`
    );
  }

  const cap = timeline.narration.silenceCapReport;
  const wordCount = timeline.narration.words.length;
  const spokenSpanSec =
    (timeline.narration.words[wordCount - 1]?.endSec ?? cap.cappedDurationSec) -
    (timeline.narration.words[0]?.startSec ?? 0);
  const wpm = (wordCount / Math.max(0.01, spokenSpanSec)) * 60;

  console.log(`  Provider Mode:     ${timeline.narration.providerMode}`);
  console.log(`  Word Count:        ${wordCount} words`);
  console.log(`  Raw VO Duration:   ${cap.originalDurationSec.toFixed(3)}s`);
  console.log(`  Capped Duration:   ${cap.cappedDurationSec.toFixed(3)}s (trimmed ${cap.totalTrimmedMs.toFixed(1)} ms across ${cap.edits.length} pause(s))`);
  console.log(`  Timeline Duration: ${timeline.totalDurationSec.toFixed(3)}s (${timeline.totalFrames} frames @ ${timeline.fps}fps)`);
  console.log(`  Actual Speech WPM: ${wpm.toFixed(1)} WPM`);
  console.log(`  Literal/Frustum/Continuity Validator: 0 ERRORS! (warnings: ${timeline.preflightWarnings.length})`);
  if (timeline.preflightWarnings.length > 0) {
    for (const w of timeline.preflightWarnings) console.log(`    [warn] ${w}`);
  }

  console.log('\n--- Compiled 19-Shot All-6-Modes Plan ---');
  for (const s of timeline.shots) {
    const durSec = (s.durationFrames / timeline.fps).toFixed(2);
    const propsStr = (s.shotProps ?? []).map((p) => `${p.propId}@${p.slot}`).join(', ') || '-';
    const actorsStr = s.actors.map((a) => `${a.characterId}:${a.variant}`).join(', ') || '(2D/env)';
    console.log(
      `  ${s.id.padEnd(3)} | ${s.setId.padEnd(19)} | ${s.stateName.padEnd(15)} | ${s.cameraPresetName.padEnd(15)} | ${durSec}s (${String(s.durationFrames).padStart(3)}f) | actors=[${actorsStr}] | props=[${propsStr}]`
    );
  }

  // Save episode & compiled timeline JSON
  fs.writeFileSync(path.join(episodeDir, 'directed_episode.json'), JSON.stringify(episode, null, 2), 'utf8');
  fs.writeFileSync(path.join(episodeDir, 'compiled_timeline.json'), JSON.stringify(timeline, null, 2), 'utf8');
  fs.writeFileSync(path.join(episodeDir, 'remotion_input_props.json'), JSON.stringify({ timeline }), 'utf8');

  // 4. Generate preview stills & qa/doom_lore_60s/audit_contact_sheet.png
  if (!skipQa) {
    console.log('\n[3/5] Running Vision-QA & Generating qa/doom_lore_60s/audit_contact_sheet.png...');
    const qaRes = await runVisionQaAndAutoRepair({
      rootDir,
      cacheDir,
      qaDir,
      episode,
      timeline,
      offline: true,
      maxRepairPasses: 2,
    });
    episode = qaRes.episode;
    timeline = qaRes.timeline;

    console.log(
      `  Vision-QA: ${qaRes.report.passedShots}/${qaRes.report.totalShots} shots PASSED (${qaRes.report.passesRun} pass(es), ${qaRes.report.repairsApplied.length} repair(s))`
    );
    console.log(`  Contact Sheet: ${qaRes.report.contactSheetPath}`);
    if (!qaRes.report.allPassed) {
      for (const s of qaRes.report.shots.filter((x) => !x.passed)) {
        console.log(`    [FAIL ${s.shotId}] ${s.notes}`);
      }
    }

    fs.writeFileSync(path.join(episodeDir, 'directed_episode.json'), JSON.stringify(episode, null, 2), 'utf8');
    fs.writeFileSync(path.join(episodeDir, 'compiled_timeline.json'), JSON.stringify(timeline, null, 2), 'utf8');
    fs.writeFileSync(path.join(episodeDir, 'remotion_input_props.json'), JSON.stringify({ timeline }), 'utf8');
  }

  if (qaOnly) {
    console.log('\n[--qa-only] Stopping after QA contact sheet for visual inspection.');
    return;
  }

  // 5. Generate 4-stem audio mix + Render 1080p30 frames via renderFrames() + system ffmpeg broadcast mux
  console.log('\n[4/5] Synthesizing 48 kHz Audio Stems (VO + Music + SFX + Ambience)...');
  const stems = generateAllAudioStems(timeline, stemsDir);

  console.log('\n[5/5] Rendering 1080p30 Video via renderFrames() + System FFmpeg Broadcast Mux...');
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
      if (renderedFrames === timeline.totalFrames || renderedFrames % 300 === 0) {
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
    throw new Error(`System FFmpeg video encode failed:\n${encRes.stderr}`);
  }
  fs.rmSync(framesDir, { recursive: true, force: true });

  const renderSec = (performance.now() - t0) / 1000;
  console.log(
    `  Rendered ${timeline.totalFrames} frames in ${renderSec.toFixed(2)}s (${(timeline.totalFrames / renderSec).toFixed(1)} effective FPS).`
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
  console.log(`\n=== DOOM LORE 60s EXPORT COMPLETE ===`);
  console.log(`  Output MP4:    ${path.relative(rootDir, outputMp4)} (${mb} MB, 1080p30 yuv420p tv bt709)`);
  console.log(`  Contact Sheet: qa/doom_lore_60s/audit_contact_sheet.png`);
}

main().catch((err) => {
  console.error('[run-doom-60s] Failed:', err);
  process.exit(1);
});
