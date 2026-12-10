import fs from 'node:fs';
import path from 'node:path';
import { synthesizeNarrationWithTimestamps } from '../src/compiler/elevenlabs';

async function main() {
  const rootDir = path.resolve(process.cwd());
  const episodeDir = path.join(rootDir, 'episodes', 'doom-lore-60s');
  const cacheDir = path.join(episodeDir, 'cache');
  const rawScript = fs.readFileSync(path.join(episodeDir, 'script.txt'), 'utf8').replace(/\s+/g, ' ').trim();

  const res = await synthesizeNarrationWithTimestamps({
    rootDir,
    cacheDir,
    cleanText: rawScript,
    voiceId: 'env_default',
    modelId: 'eleven_multilingual_v2',
    speed: 1.04,
    stability: 0.58,
    style: 0.18,
  });

  const chars = res.alignment.characters.length;
  const rawDur = res.alignment.character_end_times_seconds[chars - 1] ?? 0;
  console.log(`Provider Mode: ${res.providerMode}`);
  console.log(`Characters:    ${chars}`);
  console.log(`Raw Duration:  ${rawDur.toFixed(3)}s`);
  console.log(`Cached WAV:    ${path.relative(rootDir, res.rawWavPath)}`);
  console.log(`Alignment:     ${path.relative(rootDir, res.alignmentPath)}`);
}

main().catch((err) => {
  console.error('[synth-doom-voice] Failed:', err);
  process.exit(1);
});
