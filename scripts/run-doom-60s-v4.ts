import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';
import { buildDoomLore60sV4Episode } from '../episodes/doom-lore-60s/episodeV4';
import { sliceAllAvailablePartSheets } from '../src/art/partSheetSlicer';
import { generateDynamicLyriaMusicCues } from '../src/audio/lyriaMusicGenerator';
import {
  buildDynamicMusicStem,
  mixAndMasterStems,
  muxFinalBroadcastMp4,
} from '../src/audio/stemMixer';
import { generateAmbienceStem, generateSfxStem } from '../src/audio/synthPlaceholders';
import { compileEpisodeTimeline } from '../src/compiler/syncCompiler';
import { runVisionQaAndAutoRepair } from '../src/qa/visionCritic';

async function main() {
  const rootDir = path.resolve(process.cwd());
  const compileOnly = process.argv.includes('--compile-only');
  const qaOnly = process.argv.includes('--qa-only');
  const skipQa = process.argv.includes('--skip-qa');
  const musicOnly = process.argv.includes('--music-only');
  const musicCacheOnly = process.argv.includes('--music-cache-only');

  const episodeId = 'doom-lore-60s';
  const episodeDir = path.join(rootDir, 'episodes', episodeId);
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems_v4');
  const qaDir = path.join(rootDir, 'qa', 'doom_lore_60s_v4');
  const outputMp4 = path.join(rootDir, 'output', 'doom_lore_60s_v4.mp4');

  fs.mkdirSync(stemsDir, { recursive: true });
  fs.mkdirSync(qaDir, { recursive: true });
  fs.mkdirSync(path.dirname(outputMp4), { recursive: true });

  console.log('\n============================================================================');
  console.log('  PHASE 2E 24fps CAST + CALIBRATED PROPORTIONS + ENV FX + LYRIA 3 -> v4.mp4');
  console.log('  GUARDRAILS: $0 Images | $0 ElevenLabs VO (cached) | Lyria 3 Cached Cues');
  console.log('============================================================================');

  // 1. Slice any available 2x2 Exploded Part Sheets locally ($0)
  console.log('\n[1/6] Slicing Available Exploded Part Sheets -> public/episodes/doom-lore-60s/art/puppets/...');
  const sliced = sliceAllAvailablePartSheets(rootDir, episodeId);
  const slicedIds = Object.keys(sliced);
  console.log(`  Sliced Puppet25D Rigs Ready (${slicedIds.length}): ${slicedIds.join(', ') || '(none)'}`);

  // Ensure carried props (e.g. wooden_medicine_box.png) are mirrored into public/assets/props/
  const medBoxSrc = path.join(rootDir, 'assets', 'props', 'wooden_medicine_box.png');
  const medBoxPub = path.join(rootDir, 'public', 'assets', 'props', 'wooden_medicine_box.png');
  if (fs.existsSync(medBoxSrc) && !fs.existsSync(medBoxPub)) {
    fs.mkdirSync(path.dirname(medBoxPub), { recursive: true });
    fs.copyFileSync(medBoxSrc, medBoxPub);
    console.log('  Mirrored assets/props/wooden_medicine_box.png -> public/assets/props/');
  }

  // 2. Build 24 fps V4 EpisodeSpec & compile timeline reusing cached live ElevenLabs VO
  console.log('\n[2/6] Compiling Native 24 fps V4 Timeline (100% Cached Live ElevenLabs VO)...');
  const rawScriptPath = path.join(episodeDir, 'script.txt');
  const rawScript = fs.readFileSync(rawScriptPath, 'utf8').replace(/\s+/g, ' ').trim();

  const built = buildDoomLore60sV4Episode(rootDir);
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
  console.log(`  Dynamic Music Cues: ${built.musicCueCount} scenario tracks declared in episode.musicCues[]`);
  console.log(`  Validator Errors:   0 (warnings: ${timeline.preflightWarnings.length})`);

  for (const s of timeline.shots) {
    const durSec = (s.durationFrames / timeline.fps).toFixed(2);
    const modeTag = s.parallaxStage
      ? `PUPPET25D(${s.parallaxStage.puppets.map((p) => p.id).join('+')})`
      : s.illustratedScene
        ? 'ILLUSTRATED+FX'
        : s.setKind.toUpperCase();
    console.log(
      `  ${s.id.padEnd(4)} | ${modeTag.padEnd(28)} | ${s.startFrame.toString().padStart(4)}..${s.endFrame.toString().padStart(4)} (${durSec}s) | ${s.spokenClause ?? ''}`
    );
  }

  fs.writeFileSync(path.join(episodeDir, 'compiled_timeline_v4.json'), JSON.stringify(timeline, null, 2), 'utf8');
  fs.writeFileSync(path.join(episodeDir, 'remotion_input_props_v4.json'), JSON.stringify({ timeline }), 'utf8');

  if (compileOnly) {
    console.log('\n[--compile-only] Native 24 fps V4 timeline verified cleanly.');
    return;
  }

  // 3. Dynamic Lyria 3 Music Generation (calls POST /v1beta/interactions ONLY for uncached cues)
  if (!qaOnly) {
    console.log(`\n[3/6] Resolving Dynamic Lyria 3 Scenario Music (${episode.musicCues?.length ?? 0} cues)...`);
    const lyriaReport = await generateDynamicLyriaMusicCues({
      rootDir,
      musicCues: episode.musicCues ?? [],
      cacheOnly: musicCacheOnly,
    });
    console.log(
      `  Lyria 3 Summary: generated=${lyriaReport.generatedCount}, cached=${lyriaReport.cachedCount}, failed=${lyriaReport.failedTrackIds.length}`
    );

    if (musicOnly) {
      console.log('\n[--music-only] Lyria 3 cues resolved and cached cleanly.');
      return;
    }

    // 4. Build dynamic 4-stem audio mix (Dynamic Lyria WAVs + SFX + Ambience + Cached VO)
    console.log('\n[4/6] Building 48 kHz Audio Stems (Dynamic Lyria Music + SFX + Ambience)...');
    const musicWavPath = path.join(stemsDir, 'music.wav');
    const sfxWavPath = path.join(stemsDir, 'sfx.wav');
    const ambWavPath = path.join(stemsDir, 'amb.wav');

    const musicStemReport = buildDynamicMusicStem({
      timeline,
      outPath: musicWavPath,
      workDir: stemsDir,
      lyriaTracksById: lyriaReport.tracksById,
    });
    generateSfxStem(timeline, sfxWavPath);
    generateAmbienceStem(timeline, ambWavPath);

    console.log(
      `  Dynamic Music Stem: lyriaSpans=${musicStemReport.lyriaCueSpansUsed}, proceduralFallbacks=${musicStemReport.proceduralFallbackSpansUsed}, silenceHardDrops=${musicStemReport.silenceDropSpans}`
    );
    console.log(`  Resolved Lyria Track IDs: ${musicStemReport.resolvedTrackIds.join(', ') || '(none)'}`);

    // 5. Render QA contact sheet (strictly offline=true -> ZERO Gemini Vision API spend!)
    if (!skipQa) {
      console.log('\n[5/6] Generating qa/doom_lore_60s_v4/audit_contact_sheet.png (offline pixel verifier)...');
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

    // 6. Render 1080p24 frames via Remotion + system FFmpeg broadcast mux
    console.log('\n[6/6] Rendering 1080p24 Video + Broadcast Linear Loudnorm Mux...');
    const mutedVideoPath = path.join(cacheDir, `${episodeId}_v4_muted.mp4`);
    const masterAudioPath = path.join(cacheDir, `${episodeId}_v4_master_48k.wav`);
    const framesDir = path.join(cacheDir, 'frames_v4');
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
      musicWavPath,
      sfxWavPath,
      ambWavPath,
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
    console.log(`\n=== DOOM LORE 60s v4 (24fps CAST + ENV FX + LYRIA 3) EXPORT COMPLETE ===`);
    console.log(`  Output MP4:    ${path.relative(rootDir, outputMp4)} (${mb} MB, 1080p24 yuv420p tv bt709)`);
    console.log(`  Contact Sheet: qa/doom_lore_60s_v4/audit_contact_sheet.png`);
    return;
  }

  // --qa-only path: render QA contact sheet immediately without waiting for full video render
  console.log('\n[QA-ONLY] Generating qa/doom_lore_60s_v4/audit_contact_sheet.png (offline pixel verifier)...');
  const qaRes = await runVisionQaAndAutoRepair({
    rootDir,
    cacheDir,
    qaDir,
    episode,
    timeline,
    offline: true,
    maxRepairPasses: 1,
  });
  console.log(`  Vision-QA: ${qaRes.report.passedShots}/${qaRes.report.totalShots} shots PASSED`);
  console.log(`  Contact Sheet: ${qaRes.report.contactSheetPath}`);
}

main().catch((err) => {
  console.error('[run-doom-60s-v4] Failed:', err);
  process.exit(1);
});
