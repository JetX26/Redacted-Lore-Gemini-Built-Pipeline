import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(process.cwd());
const OUT_DIR = path.join(ROOT, 'output');
const OUT_FILE = path.join(OUT_DIR, 'gpu_benchmark_120f.mp4');
const FRAMES = 120;
const FPS = 24;
const FULL_EPISODE_MINUTES = 25;
const FULL_EPISODE_FRAMES = FULL_EPISODE_MINUTES * 60 * FPS; // 36,000 frames

fs.mkdirSync(OUT_DIR, { recursive: true });

const remotionCliJs = path.join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');

const args = [
  remotionCliJs,
  'render',
  'src/remotion/index.ts',
  'GpuBenchmark',
  OUT_FILE,
  '--gl=angle',
  '--muted',
  '--codec=h264',
  '--pixel-format=yuv420p',
  '--crf=18',
  '--overwrite',
  '--log=verbose',
];

console.log(`Starting Step 0 GPU Benchmark (${FRAMES} frames @ 1920x1080, ${FPS}fps, --gl=angle, --muted)...`);
const startMs = performance.now();

const res = spawnSync(process.execPath, args, {
  cwd: ROOT,
  encoding: 'utf8',
  shell: false,
});

const elapsedSec = (performance.now() - startMs) / 1000;
const combinedOutput = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;

if (res.status !== 0) {
  console.error(combinedOutput);
  process.exit(res.status ?? 1);
}

// Parse Remotion's render-phase timing if present (e.g. "Rendered 120/120" / "time to render")
const probeMatch = combinedOutput.match(/\[WEBGL_PROBE\][^\r\n]*/);
const effectiveTotalFps = FRAMES / elapsedSec;
const est25MinTotalMins = FULL_EPISODE_FRAMES / effectiveTotalFps / 60;

// Print compact tail of Remotion log for transparency
const importantLines = combinedOutput
  .split(/\r?\n/)
  .filter((l) => /WEBGL_PROBE|Bundled|Rendered|Encoded|time|angle|SwiftShader|NVIDIA|AMD|Intel|Direct3D|D3D|concurrency/i.test(l))
  .slice(-25);

console.log('\n--- Key Remotion Log Lines ---');
console.log(importantLines.join('\n'));

const summary = {
  frames: FRAMES,
  resolution: '1920x1080',
  fps: FPS,
  gl: 'angle',
  muted: true,
  totalWallClockSec: Number(elapsedSec.toFixed(2)),
  effectiveTotalFps: Number(effectiveTotalFps.toFixed(2)),
  webglProbe: probeMatch ? probeMatch[0] : 'not captured in logs',
  extrapolated25MinFrames: FULL_EPISODE_FRAMES,
  extrapolated25MinMinutes: Number(est25MinTotalMins.toFixed(1)),
  recommendedChunkFrames: 1200,
  recommendedChunksFor25Min: FULL_EPISODE_FRAMES / 1200,
  outputFile: OUT_FILE,
  outputBytes: fs.existsSync(OUT_FILE) ? fs.statSync(OUT_FILE).size : 0,
};

console.log('\n=== STEP 0 GPU BENCHMARK SUMMARY ===');
console.log(JSON.stringify(summary, null, 2));
