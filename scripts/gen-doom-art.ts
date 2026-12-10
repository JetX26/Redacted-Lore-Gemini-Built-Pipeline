import path from 'node:path';
import { buildDoomV2ArtManifest } from '../episodes/doom-lore-60s/art/manifest';
import { generateOrLoadSceneArt, type SceneArtJob } from '../src/art/sceneArtGenerator';

async function runPool(jobs: SceneArtJob[], concurrency: number, rootDir: string, force: boolean) {
  let nextIdx = 0;
  const failures: Array<{ id: string; error: string }> = [];
  const workers = Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (nextIdx < jobs.length) {
      const idx = nextIdx++;
      const job = jobs[idx];
      try {
        const [res] = await generateOrLoadSceneArt([job], {
          rootDir,
          episodeId: 'doom-lore-60s',
          forceRegenerate: force,
        });
        console.log(`  [${res.mode.padEnd(16)}] ${res.id.padEnd(20)} -> ${path.relative(rootDir, res.outputPath)}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`  [FAILED          ] ${job.id.padEnd(20)} -> ${msg}`);
        failures.push({ id: job.id, error: msg });
      }
    }
  });
  await Promise.all(workers);
  if (failures.length > 0) {
    throw new Error(`${failures.length} job(s) failed: ${failures.map((f) => f.id).join(', ')}`);
  }
}

async function main() {
  const rootDir = path.resolve(process.cwd());
  const force = process.argv.includes('--force');
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyIds = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim())) : null;
  const concArg = process.argv.find((a) => a.startsWith('--concurrency='));
  const concurrency = concArg ? Math.max(1, Number(concArg.slice('--concurrency='.length)) || 1) : 3;

  const allJobs = buildDoomV2ArtManifest();
  const jobs = onlyIds ? allJobs.filter((j) => onlyIds.has(j.id)) : allJobs;

  console.log(`Running ${jobs.length} art job(s) (force=${force}, concurrency=${concurrency})...`);
  await runPool(jobs, concurrency, rootDir, force);
}

main().catch((err) => {
  console.error('[gen-doom-art] Failed:', err);
  process.exit(1);
});
