import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CompiledTimelineSchema } from '../src/schema/timeline';

interface ParityPair {
  id: string;
  label: string;
  refTimestamp: string;
  sliceShotId: string;
  /** Fraction (0..1) into the shot, or explicit local offset in seconds from shot start */
  sliceShotFrac?: number;
  sliceAnchorId?: string;
  sliceAnchorOffsetSec?: number;
}

function runFfmpeg(args: string[], label: string): void {
  const res = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 });
  if (res.status !== 0) {
    throw new Error(`FFmpeg failed during ${label}:\n${res.stderr}`);
  }
}

function main() {
  const rootDir = path.resolve(process.cwd());
  const timelinePath = path.join(rootDir, 'episodes', 'vertical-slice', 'compiled_timeline.json');
  const sliceVideoPath = path.join(rootDir, 'output', 'vertical_slice.mp4');
  const refVideoPath = path.join(rootDir, 'research', 'reference.mp4');
  const qaDir = path.join(rootDir, 'qa', 'parity');
  const rawDir = path.join(qaDir, 'raw');

  if (!fs.existsSync(sliceVideoPath)) {
    throw new Error(`Missing rendered slice at ${sliceVideoPath}. Run render-slice.ts first.`);
  }
  if (!fs.existsSync(refVideoPath)) {
    throw new Error(`Missing reference video at ${refVideoPath}.`);
  }

  fs.mkdirSync(rawDir, { recursive: true });
  const timeline = CompiledTimelineSchema.parse(JSON.parse(fs.readFileSync(timelinePath, 'utf8')));

  const pairs: ParityPair[] = [
    {
      id: '01_dorm_establish_s1',
      label: 'S1 Dorm Lab Establish (3D + Prop25D)',
      refTimestamp: '03:18.0',
      sliceShotId: 'S1',
      sliceShotFrac: 0.55,
    },
    {
      id: '02_callout_victor_s2',
      label: 'S2 Light-Backdrop Callout (#111111)',
      refTimestamp: '00:06.2',
      sliceShotId: 'S2',
      sliceShotFrac: 0.45,
    },
    {
      id: '03_callout_reed_s3',
      label: 'S3 Dark-Chalkboard Callout (#FFFFFF)',
      refTimestamp: '02:55.5',
      sliceShotId: 'S3',
      sliceAnchorId: 's3_reed_name',
      sliceAnchorOffsetSec: 0.35,
    },
    {
      id: '04_parchment_circles_s4',
      label: 'S4 Parchment 3 Red-Pen Circles + Punch',
      refTimestamp: '03:31.5',
      sliceShotId: 'S4',
      sliceShotFrac: 0.85,
    },
    {
      id: '05_two_shot_fling_s6',
      label: 'S6 Angry Snap & Arm-Fling',
      refTimestamp: '03:43.0',
      sliceShotId: 'S6',
      sliceAnchorId: 's6_fling',
      sliceAnchorOffsetSec: 0.12,
    },
    {
      id: '06_surge_switch_s7',
      label: 'S7 Night Workbench Knife-Switch & Emerald',
      refTimestamp: '03:47.0',
      sliceShotId: 'S7',
      sliceShotFrac: 0.7,
    },
    {
      id: '07_explosion_scar_s8',
      label: 'S8 Detonation Starburst / Smoke / Scarred',
      refTimestamp: '03:52.2',
      sliceShotId: 'S8',
      sliceAnchorId: 's8_flash',
      sliceAnchorOffsetSec: 0.22,
    },
    {
      id: '08_diploma_expelled_s9',
      label: 'S9 Diploma Rug-Pull EXPELLED Stamp',
      refTimestamp: '05:23.4',
      sliceShotId: 'S9',
      sliceAnchorId: 's9_stamp',
      sliceAnchorOffsetSec: 0.45,
    },
    {
      id: '09_finale_doorway_s10',
      label: 'S10 Scarred Victor Doorway Finale',
      refTimestamp: '04:08.0',
      sliceShotId: 'S10',
      sliceAnchorId: 's10_glare',
      sliceAnchorOffsetSec: 0.45,
    },
  ];

  const manifest: Array<{
    id: string;
    label: string;
    refTimestamp: string;
    sliceTimestampSec: number;
    comparisonImage: string;
  }> = [];

  for (const p of pairs) {
    const shot = timeline.shots.find((s) => s.id === p.sliceShotId);
    if (!shot) throw new Error(`Shot ${p.sliceShotId} not found in compiled timeline`);

    let sliceSec: number;
    if (p.sliceAnchorId && timeline.narration.anchors[p.sliceAnchorId]) {
      sliceSec = timeline.narration.anchors[p.sliceAnchorId].startSec + (p.sliceAnchorOffsetSec ?? 0);
    } else {
      sliceSec = shot.startSec + (shot.endSec - shot.startSec) * (p.sliceShotFrac ?? 0.5);
    }
    sliceSec = Math.max(shot.startSec + 0.05, Math.min(shot.endSec - 0.05, sliceSec));

    const refFramePath = path.join(rawDir, `${p.id}_ref.png`);
    const sliceFramePath = path.join(rawDir, `${p.id}_slice.png`);
    const sideBySidePath = path.join(qaDir, `${p.id}.png`);

    runFfmpeg(
      ['-y', '-ss', p.refTimestamp, '-i', refVideoPath, '-frames:v', '1', '-q:v', '2', refFramePath],
      `extract ref ${p.id}`
    );
    runFfmpeg(
      ['-y', '-ss', sliceSec.toFixed(3), '-i', sliceVideoPath, '-frames:v', '1', '-q:v', '2', sliceFramePath],
      `extract slice ${p.id}`
    );

    // Side-by-side 1920x540 comparison strip (Left = Reference 960x540, Right = Vertical Slice 960x540)
    runFfmpeg(
      [
        '-y',
        '-i',
        refFramePath,
        '-i',
        sliceFramePath,
        '-filter_complex',
        '[0:v]scale=960:540[left];[1:v]scale=960:540[right];[left][right]hstack=inputs=2[out]',
        '-map',
        '[out]',
        '-frames:v',
        '1',
        sideBySidePath,
      ],
      `compose side-by-side ${p.id}`
    );

    manifest.push({
      id: p.id,
      label: p.label,
      refTimestamp: p.refTimestamp,
      sliceTimestampSec: Number(sliceSec.toFixed(3)),
      comparisonImage: path.relative(rootDir, sideBySidePath).replace(/\\/g, '/'),
    });
  }

  // Also create a 3x3 master contact sheet summarizing all 9 parity comparisons!
  const sheetPath = path.join(qaDir, 'parity_contact_sheet.png');
  const inputs: string[] = [];
  for (const m of manifest) {
    inputs.push('-i', path.join(rootDir, m.comparisonImage));
  }
  runFfmpeg(
    [
      '-y',
      ...inputs,
      '-filter_complex',
      [
        '[0:v]scale=640:180[v0]',
        '[1:v]scale=640:180[v1]',
        '[2:v]scale=640:180[v2]',
        '[3:v]scale=640:180[v3]',
        '[4:v]scale=640:180[v4]',
        '[5:v]scale=640:180[v5]',
        '[6:v]scale=640:180[v6]',
        '[7:v]scale=640:180[v7]',
        '[8:v]scale=640:180[v8]',
        '[v0][v1][v2]hstack=inputs=3[r0]',
        '[v3][v4][v5]hstack=inputs=3[r1]',
        '[v6][v7][v8]hstack=inputs=3[r2]',
        '[r0][r1][r2]vstack=inputs=3[sheet]',
      ].join(';'),
      '-map',
      '[sheet]',
      '-frames:v',
      '1',
      sheetPath,
    ],
    'parity contact sheet'
  );

  fs.writeFileSync(path.join(qaDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\n=== QA PARITY STILLS GENERATED (${manifest.length} pairs + contact sheet) ===`);
  for (const m of manifest) {
    console.log(`  ${m.comparisonImage}  (ref ${m.refTimestamp} vs slice ${m.sliceTimestampSec}s — ${m.label})`);
  }
  console.log(`  qa/parity/parity_contact_sheet.png`);
}

main();
