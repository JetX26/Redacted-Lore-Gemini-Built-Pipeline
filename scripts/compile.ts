import fs from 'node:fs';
import path from 'node:path';
import { verticalSliceEpisode } from '../episodes/vertical-slice/episode';
import { compileEpisodeTimeline } from '../src/compiler/syncCompiler';
import { generateBrassHeadsetPng } from '../src/audio/propArtGenerator';
import { generateAllAudioStems } from '../src/audio/synthPlaceholders';

async function main() {
  const rootDir = path.resolve(process.cwd());
  const episodeDir = path.join(rootDir, 'episodes', 'vertical-slice');
  const cacheDir = path.join(episodeDir, 'cache');
  const stemsDir = path.join(cacheDir, 'stems');
  fs.mkdirSync(stemsDir, { recursive: true });

  // 1. Ensure transparent shadow-casting brass_headset.png exists in both episode assets and Remotion public/
  const headsetEpisodePath = path.join(episodeDir, 'assets', 'brass_headset.png');
  const headsetPublicPath = path.join(rootDir, 'public', 'assets', 'brass_headset.png');
  if (!fs.existsSync(headsetEpisodePath) || !fs.existsSync(headsetPublicPath)) {
    console.log('[compile] Generating transparent 512x512 brass_headset.png...');
    generateBrassHeadsetPng([headsetEpisodePath, headsetPublicPath], 512);
  }

  // 2. Compile deterministic 30 fps timeline (anchorParser -> elevenlabs/local synth -> 48kHz silenceCapper -> syncCompiler)
  const timeline = await compileEpisodeTimeline({
    rootDir,
    cacheDir,
    episode: verticalSliceEpisode,
  });

  const timelineOutPath = path.join(episodeDir, 'compiled_timeline.json');
  fs.writeFileSync(timelineOutPath, JSON.stringify(timeline, null, 2), 'utf8');

  // 3. Generate procedural stereo stems (`music.wav`, `sfx.wav`, `amb.wav`) aligned to exact timeline frames
  const stems = generateAllAudioStems(timeline, stemsDir);

  console.log('\n=== PHASE 2A COMPILE SUMMARY ===');
  console.log(`Episode:      ${timeline.title} (${timeline.episodeId})`);
  console.log(`Format:       ${timeline.width}x${timeline.height} @ ${timeline.fps} fps`);
  console.log(`Duration:     ${timeline.totalDurationSec.toFixed(3)} s (${timeline.totalFrames} frames)`);
  console.log(`Voice Mode:   ${timeline.narration.providerMode}`);
  console.log(
    `Silence Cap:  ${timeline.narration.silenceCapReport.edits.length} pauses capped (-${timeline.narration.silenceCapReport.totalTrimmedMs} ms / -${timeline.narration.silenceCapReport.totalTrimmedSamples} samples @ 48 kHz)`
  );
  console.log(`Timeline:     ${timelineOutPath}`);
  console.log(`Stems:        VO=${path.relative(rootDir, stems.voWavPath)} | Music=${path.relative(rootDir, stems.musicWavPath)} | SFX=${path.relative(rootDir, stems.sfxWavPath)} | Amb=${path.relative(rootDir, stems.ambWavPath)}`);

  console.log('\n--- Shot Table ---');
  for (const s of timeline.shots) {
    const durSec = (s.durationFrames / timeline.fps).toFixed(2);
    console.log(
      `  ${s.id.padEnd(3)} | ${s.cutRule.padEnd(10)} | f${String(s.startFrame).padStart(4)}..${String(s.endFrame).padStart(4)} (${String(s.durationFrames).padStart(3)}f / ${durSec}s) | ${s.stateName.padEnd(16)} (${s.backdropLuminance.padEnd(5)}) | anchor=${s.startAnchorId}`
    );
  }

  if (timeline.preflightWarnings.length > 0) {
    console.log('\nPreflight Warnings:');
    for (const w of timeline.preflightWarnings) console.log(`  - ${w}`);
  } else {
    console.log('\nPreflight QA: ALL CHECKS PASSED (0 warnings).');
  }
}

main().catch((err) => {
  console.error('[compile] Failed:', err);
  process.exit(1);
});
