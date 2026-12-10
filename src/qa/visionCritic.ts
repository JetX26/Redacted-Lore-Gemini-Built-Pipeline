import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import * as THREE from 'three';
import type { EpisodeSpec, ShotSpec } from '../schema/episode';
import type { CompiledShot, CompiledTimeline } from '../schema/timeline';
import { compileEpisodeTimeline } from '../compiler/syncCompiler';
import { validateCompiledTimelineLiteralAccuracy } from '../compiler/literalValidator';
import { resolveLiteralAssets } from '../director/assetResolver';
import { computeShotCameraState, projectWorldPointToScreen } from '../remotion/CameraRig';
import { evaluateShotPropState } from '../remotion/propBehaviorEvaluator';
import { evaluateActorState } from '../remotion/PuppetRig3D';
import { STAGE_REGISTRY } from '../remotion/sets/stageRegistry';

export interface VisionBinaryChecks {
  charactersAndEmotions: boolean;
  propsVisibleAndRecognizable: boolean;
  actionMatchesVerb: boolean;
  noOverlapClippingForbidden: boolean;
}

export type RepairAction =
  | 'none'
  | 'widen_camera'
  | 'flip_callout'
  | 'boost_prop_scale'
  | 'regen_prop';

export interface ShotVisionAudit {
  shotId: string;
  spokenClause: string;
  setId: string;
  stateName: string;
  cameraPreset: string;
  entryFrame: number;
  postActionFrame: number;
  entryStillPath: string;
  postActionStillPath: string;
  evaluatorMode: 'gemini_flash_vision' | 'offline_deterministic_pixel_verifier';
  checks: VisionBinaryChecks;
  passed: boolean;
  metrics: {
    entryLumaStdDev: number;
    postLumaStdDev: number;
    entryPostMeanDiff: number;
    minPropPatchStdDev: number;
  };
  notes: string;
  repairApplied?: string;
}

export interface LiteralAuditReport {
  episodeId: string;
  title: string;
  timestampIso: string;
  evaluatorMode: 'gemini_flash_vision' | 'offline_deterministic_pixel_verifier';
  passesRun: number;
  totalShots: number;
  passedShots: number;
  failedShots: number;
  allPassed: boolean;
  repairsApplied: Array<{ pass: number; shotId: string; action: RepairAction; detail: string }>;
  contactSheetPath: string;
  shots: ShotVisionAudit[];
}

export interface RunVisionQaOptions {
  rootDir: string;
  cacheDir: string;
  qaDir: string;
  episode: EpisodeSpec;
  timeline: CompiledTimeline;
  offline?: boolean;
  geminiApiKey?: string;
  geminiModel?: string;
  maxRepairPasses?: number;
}

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function loadDotEnv(rootDir: string): Record<string, string> {
  const envPath = path.join(rootDir, '.env');
  const vars: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return vars;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure zero-dependency PNG decoder (supports 8-bit RGB & RGBA with filter types 0..4)
 * used by the $0 offline pixel/visibility verifier to inspect actual rendered Remotion PNGs.
 */
function decodePngFile(filePath: string): DecodedPng {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf[0] !== 137 || buf[1] !== 80 || buf[2] !== 78 || buf[3] !== 71) {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }

  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatParts: Buffer[] = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatParts.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}) in ${filePath}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;
    for (let x = 0; x < stride; x++) {
      const rawByte = inflated[srcRow + x];
      const a = x >= bpp ? recon[dstRow + x - bpp] : 0;
      const b = y > 0 ? recon[dstRow - stride + x] : 0;
      const c = y > 0 && x >= bpp ? recon[dstRow - stride + x - bpp] : 0;
      let val = rawByte;
      if (filter === 1) val = (rawByte + a) & 0xff;
      else if (filter === 2) val = (rawByte + b) & 0xff;
      else if (filter === 3) val = (rawByte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (rawByte + paethPredictor(a, b, c)) & 0xff;
      recon[dstRow + x] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(recon);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }

  return { width, height, rgba };
}

function computePatchLumaStdDev(
  img: DecodedPng,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  const cx0 = Math.max(0, Math.min(img.width - 1, Math.floor(x0)));
  const cy0 = Math.max(0, Math.min(img.height - 1, Math.floor(y0)));
  const cx1 = Math.max(cx0 + 1, Math.min(img.width, Math.ceil(x1)));
  const cy1 = Math.max(cy0 + 1, Math.min(img.height, Math.ceil(y1)));

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  const stepX = Math.max(1, Math.floor((cx1 - cx0) / 36));
  const stepY = Math.max(1, Math.floor((cy1 - cy0) / 36));

  for (let y = cy0; y < cy1; y += stepY) {
    for (let x = cx0; x < cx1; x += stepX) {
      const idx = (y * img.width + x) * 4;
      const luma = 0.299 * img.rgba[idx] + 0.587 * img.rgba[idx + 1] + 0.114 * img.rgba[idx + 2];
      sum += luma;
      sumSq += luma * luma;
      count++;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  return Math.sqrt(Math.max(0, sumSq / count - mean * mean));
}

function computeMeanFrameDiff(a: DecodedPng, b: DecodedPng): number {
  const len = Math.min(a.rgba.length, b.rgba.length);
  let diffSum = 0;
  let samples = 0;
  for (let i = 0; i < len; i += 16) {
    diffSum +=
      (Math.abs(a.rgba[i] - b.rgba[i]) +
        Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) +
        Math.abs(a.rgba[i + 2] - b.rgba[i + 2])) /
      3;
    samples++;
  }
  return samples > 0 ? diffSum / samples : 0;
}

function getPreviewFramesForShot(shot: CompiledShot): { entryFrame: number; postActionFrame: number; postActionLocal: number } {
  const lastLocal = Math.max(0, shot.durationFrames - 1);
  let entryLocal = Math.min(lastLocal, 2);
  let postLocal = Math.floor(shot.durationFrames * 0.72);

  if (shot.illustratedScene?.swapLocalFrame !== undefined) {
    const swapF = shot.illustratedScene.swapLocalFrame;
    entryLocal = Math.max(0, Math.min(entryLocal, swapF - 1));
    const afterFlash = swapF + (shot.illustratedScene.swapFlashFrames ?? 1) + 4;
    postLocal = Math.max(postLocal, Math.min(lastLocal, afterFlash));
  }

  for (const a of shot.actors) {
    if (a.walkOnEntry) {
      postLocal = Math.max(postLocal, Math.min(lastLocal, a.walkOnEntry.durationFrames + 2));
    }
    for (const act of a.actions) {
      if (!act.walkTo) {
        postLocal = Math.max(postLocal, Math.min(lastLocal, act.localFrame + 6));
      }
    }
  }
  for (const sp of shot.shotProps ?? []) {
    for (const b of sp.behaviors) {
      if (b.type !== 'vanish') {
        postLocal = Math.max(postLocal, Math.min(lastLocal, b.localFrame + b.durationFrames + 2));
      }
    }
  }
  if (shot.overlay?.kind === 'intro_callout') {
    postLocal = Math.max(postLocal, Math.min(lastLocal, shot.overlay.localTriggerFrame + 10));
  } else if (shot.overlay?.kind === 'kinetic_doc' && shot.overlay.template === 'diploma') {
    postLocal = Math.max(postLocal, Math.min(lastLocal, shot.overlay.stampLocalFrame + shot.overlay.stampRetractFrames + 2));
  } else if (shot.overlay?.kind === 'kinetic_doc' && shot.overlay.template === 'parchment') {
    postLocal = Math.max(postLocal, Math.min(lastLocal, shot.overlay.punchInLocalFrame + 4));
  } else if (shot.overlay?.kind === 'diegetic_sign') {
    postLocal = Math.max(postLocal, Math.min(lastLocal, shot.overlay.localTriggerFrame + 10));
  }
  postLocal = Math.max(entryLocal + 1, Math.min(lastLocal, postLocal));
  if (shot.durationFrames <= 2) postLocal = lastLocal;

  return {
    entryFrame: shot.startFrame + entryLocal,
    postActionFrame: shot.startFrame + postLocal,
    postActionLocal: postLocal,
  };
}

async function evaluateShotWithGeminiFlash(
  shot: CompiledShot,
  entryStillPath: string,
  postActionStillPath: string,
  apiKey: string,
  model: string
): Promise<{ checks: VisionBinaryChecks; notes: string; repairAction: RepairAction } | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const entryB64 = fs.readFileSync(entryStillPath).toString('base64');
  const postB64 = fs.readFileSync(postActionStillPath).toString('base64');

  const prompt = [
    'Evaluate these 2 rendered cartoon video frames (Frame 1 = shot entry, Frame 2 = post-action) against the spoken clause and strict literalChecklist.',
    `SPOKEN CLAUSE: "${shot.spokenClause ?? shot.literalChecklist.requiredAction}"`,
    `LITERAL CHECKLIST: ${JSON.stringify(shot.literalChecklist)}`,
    'Return strictly valid JSON with keys:',
    '{ "charactersAndEmotions": boolean, "propsVisibleAndRecognizable": boolean, "actionMatchesVerb": boolean, "noOverlapClippingForbidden": boolean, "notes": string, "repairAction": "none"|"widen_camera"|"flip_callout"|"boost_prop_scale"|"regen_prop" }',
  ].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType: 'image/png', data: entryB64 } },
              { inlineData: { mimeType: 'image/png', data: postB64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text) as Partial<VisionBinaryChecks> & {
      notes?: string;
      repairAction?: RepairAction;
    };
    return {
      checks: {
        charactersAndEmotions: Boolean(parsed.charactersAndEmotions),
        propsVisibleAndRecognizable: Boolean(parsed.propsVisibleAndRecognizable),
        actionMatchesVerb: Boolean(parsed.actionMatchesVerb),
        noOverlapClippingForbidden: Boolean(parsed.noOverlapClippingForbidden),
      },
      notes: parsed.notes ?? 'Evaluated via Gemini Flash multimodal vision.',
      repairAction: parsed.repairAction ?? 'none',
    };
  } catch {
    return null;
  }
}

/**
 * Deterministic $0 Offline Pixel + 3D Projection Vision Verifier:
 * Inspects decoded PNG pixel coverage, contrast in projected actor/prop regions,
 * entry-to-post-action motion delta, and compile-time frustum/overlap invariants.
 */
function evaluateShotOfflinePixel(
  shot: CompiledShot,
  timeline: CompiledTimeline,
  episode: EpisodeSpec,
  entryStillPath: string,
  postActionStillPath: string,
  postActionLocal: number
): {
  checks: VisionBinaryChecks;
  notes: string;
  repairAction: RepairAction;
  metrics: ShotVisionAudit['metrics'];
} {
  const entryImg = decodePngFile(entryStillPath);
  const postImg = decodePngFile(postActionStillPath);
  const entryLumaStdDev = Number(computePatchLumaStdDev(entryImg, 0, 0, entryImg.width, entryImg.height).toFixed(2));
  const postLumaStdDev = Number(computePatchLumaStdDev(postImg, 0, 0, postImg.width, postImg.height).toFixed(2));
  const entryPostMeanDiff = Number(computeMeanFrameDiff(entryImg, postImg).toFixed(2));

  const validation = validateCompiledTimelineLiteralAccuracy(timeline, episode);
  const shotErrors = validation.errors.filter((e) => e.shotId === shot.id);

  // Measure actual rendered pixel contrast around every visible actor & mounted prop in postImg
  let minPropPatchStdDev = postLumaStdDev;
  let actorsVisibleInPixels = postLumaStdDev > 6;
  let propsVisibleInPixels = postLumaStdDev > 6;
  let suggestedRepair: RepairAction = 'none';
  const notes: string[] = [];

  if (shot.setKind === 'procedural_r3f') {
    const postGlobal = shot.startFrame + postActionLocal;
    const camState = computeShotCameraState(shot, postActionLocal, timeline.fps);

    for (const actor of shot.actors) {
      const st = evaluateActorState(actor, postActionLocal, postGlobal, timeline.fps);
      const scale = timeline.cast[actor.characterId]?.variants[st.variant]?.scale ?? 1;
      const headPt = new THREE.Vector3(st.pos.x, st.pos.y + st.walkHopY + 1.35 * scale, st.pos.z);
      const proj = projectWorldPointToScreen(headPt, camState, postImg.width, postImg.height);
      const patchStd = computePatchLumaStdDev(
        postImg,
        proj.x - 45,
        proj.y - 45,
        proj.x + 45,
        proj.y + 70
      );
      if (!proj.visible || patchStd < 4.0) {
        actorsVisibleInPixels = false;
        suggestedRepair = 'widen_camera';
        notes.push(`Low pixel contrast (${patchStd.toFixed(1)}) around actor ${actor.characterId}.`);
      }
    }

    for (const sp of shot.shotProps ?? []) {
      const pState = evaluateShotPropState(sp, shot, timeline.cast, postActionLocal, postGlobal, timeline.fps);
      if (!pState.visible) continue;
      const proj = projectWorldPointToScreen(pState.pos, camState, postImg.width, postImg.height);
      const patchStd = computePatchLumaStdDev(postImg, proj.x - 42, proj.y - 42, proj.x + 42, proj.y + 42);
      minPropPatchStdDev = Math.min(minPropPatchStdDev, Number(patchStd.toFixed(2)));
      if (!proj.visible || patchStd < 3.5) {
        propsVisibleInPixels = false;
        suggestedRepair = 'boost_prop_scale';
        notes.push(`Low pixel contrast (${patchStd.toFixed(1)}) around prop ${sp.propId}.`);
      }
    }
  }

  const hasOverlapOrFrustumErr = shotErrors.some(
    (e) =>
      e.code === 'FRUSTUM_OUT_OF_BOUNDS' ||
      e.code === 'CALLOUT_FACE_OVERLAP' ||
      e.code === 'CALLOUT_OUT_OF_BOUNDS' ||
      e.code === 'FORBIDDEN_DETAIL_VIOLATION' ||
      e.code === 'WORLD_STATE_REGRESSION'
  );
  if (shotErrors.some((e) => e.code === 'CALLOUT_FACE_OVERLAP' || e.code === 'CALLOUT_OUT_OF_BOUNDS')) {
    suggestedRepair = 'flip_callout';
  } else if (shotErrors.some((e) => e.code === 'FRUSTUM_OUT_OF_BOUNDS')) {
    suggestedRepair = 'widen_camera';
  }

  const hasDynamicAction =
    shot.actors.some((a) => Boolean(a.walkOnEntry) || a.actions.length > 0) ||
    (shot.shotProps ?? []).some((p) => p.behaviors.length > 0) ||
    shot.vfx.length > 0 ||
    shot.overlay?.kind === 'intro_callout';

  // Ensure animated shots genuinely produce pixel change between entry and post-action frames
  const actionMatchesVerb = !hasDynamicAction || entryPostMeanDiff > 0.35;
  if (!actionMatchesVerb) {
    notes.push(`Entry-to-post pixel delta (${entryPostMeanDiff}) too low for animated beat.`);
    if (suggestedRepair === 'none') suggestedRepair = 'boost_prop_scale';
  }

  const checks: VisionBinaryChecks = {
    charactersAndEmotions: actorsVisibleInPixels && !shotErrors.some((e) => e.code === 'UNBOUND_REQUIRED_ENTITY'),
    propsVisibleAndRecognizable:
      propsVisibleInPixels &&
      !shotErrors.some((e) => e.code === 'UNBOUND_REQUIRED_PROP' || e.code === 'MISSING_PROP_ASSET'),
    actionMatchesVerb,
    noOverlapClippingForbidden: !hasOverlapOrFrustumErr,
  };

  if (notes.length === 0) {
    notes.push(
      `PASS (contrast=${postLumaStdDev.toFixed(1)}, propPatchStd=${minPropPatchStdDev.toFixed(1)}, motionDelta=${entryPostMeanDiff.toFixed(2)})`
    );
  }

  return {
    checks,
    notes: notes.join(' '),
    repairAction: Object.values(checks).every(Boolean) ? 'none' : suggestedRepair,
    metrics: {
      entryLumaStdDev,
      postLumaStdDev,
      entryPostMeanDiff,
      minPropPatchStdDev: Number(minPropPatchStdDev.toFixed(2)),
    },
  };
}

function applyTargetedShotRepair(
  episode: EpisodeSpec,
  shotId: string,
  action: RepairAction
): { detail: string; regenPropIds: string[] } {
  const shot: ShotSpec | undefined = episode.chapters[0]?.shots.find((s) => s.id === shotId);
  if (!shot) return { detail: 'Shot not found', regenPropIds: [] };

  if (action === 'flip_callout' && shot.overlay?.kind === 'intro_callout') {
    shot.overlay.side = shot.overlay.side === 'left' ? 'right' : 'left';
    return { detail: `Flipped IntroCallout side to "${shot.overlay.side}"`, regenPropIds: [] };
  }

  if (action === 'widen_camera') {
    const reg = STAGE_REGISTRY[shot.stage.setId];
    const widestCam = reg ? Object.keys(reg.spec.cameras)[0] : shot.stage.cameraPreset;
    shot.stage.cameraPreset = widestCam;
    return { detail: `Switched cameraPreset to widest preset "${widestCam}"`, regenPropIds: [] };
  }

  if (action === 'boost_prop_scale' && (shot.shotProps?.length ?? 0) > 0) {
    for (const sp of shot.shotProps ?? []) {
      sp.scale = Number((sp.scale * 1.18).toFixed(2));
    }
    return { detail: 'Boosted mounted shotProps scale by 1.18x', regenPropIds: [] };
  }

  if (action === 'regen_prop' && (shot.shotProps?.length ?? 0) > 0) {
    const propIds = (shot.shotProps ?? []).map((p) => p.propId);
    return { detail: `Regenerating high-clarity prop PNGs: ${propIds.join(', ')}`, regenPropIds: propIds };
  }

  // Fallback safe repair: widen camera
  const reg = STAGE_REGISTRY[shot.stage.setId];
  const widestCam = reg ? Object.keys(reg.spec.cameras)[0] : shot.stage.cameraPreset;
  shot.stage.cameraPreset = widestCam;
  return { detail: `Fallback widened cameraPreset to "${widestCam}"`, regenPropIds: [] };
}

function buildAuditContactSheet(
  audits: ShotVisionAudit[],
  rootDir: string,
  outputPath: string
): void {
  if (audits.length === 0) return;
  const cols = 2; // Each row holds 2 shots (each shot = [Entry | Post-Action] pair)
  const tileW = 480;
  const tileH = 270;
  const pairPaths: string[] = [];
  const tempPairDir = path.join(path.dirname(outputPath), 'pairs');
  fs.mkdirSync(tempPairDir, { recursive: true });

  for (const a of audits) {
    const pairOut = path.join(tempPairDir, `${a.shotId}_pair.png`);
    const borderCol = a.passed ? '0x2ECC71' : '0xE74C3C';
    const res = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        path.join(rootDir, a.entryStillPath),
        '-i',
        path.join(rootDir, a.postActionStillPath),
        '-filter_complex',
        `[0:v]scale=${tileW}:${tileH}[l];[1:v]scale=${tileW}:${tileH}[r];[l][r]hstack=inputs=2,pad=${tileW * 2 + 8}:${tileH + 8}:4:4:${borderCol}[out]`,
        '-map',
        '[out]',
        '-frames:v',
        '1',
        pairOut,
      ],
      { encoding: 'utf8' }
    );
    if (res.status !== 0) {
      throw new Error(`FFmpeg failed composing shot pair ${a.shotId}: ${res.stderr}`);
    }
    pairPaths.push(pairOut);
  }

  // Pad to even grid count if odd number of shots
  const rows = Math.ceil(pairPaths.length / cols);
  const inputs: string[] = [];
  for (const p of pairPaths) inputs.push('-i', p);

  const filterParts: string[] = [];
  if (pairPaths.length % cols !== 0) {
    const blankW = tileW * 2 + 8;
    const blankH = tileH + 8;
    filterParts.push(`color=c=0x161A22:s=${blankW}x${blankH}:d=1[blank]`);
  }

  const rowLabels: string[] = [];
  for (let r = 0; r < rows; r++) {
    const i0 = r * cols;
    const i1 = i0 + 1;
    const lbl0 = `[${i0}:v]`;
    const lbl1 = i1 < pairPaths.length ? `[${i1}:v]` : `[blank]`;
    const rLbl = `[row${r}]`;
    filterParts.push(`${lbl0}${lbl1}hstack=inputs=2${rLbl}`);
    rowLabels.push(rLbl);
  }

  if (rows === 1) {
    filterParts.push(`${rowLabels[0]}copy[sheet]`);
  } else {
    filterParts.push(`${rowLabels.join('')}vstack=inputs=${rows}[sheet]`);
  }

  const sheetRes = spawnSync(
    'ffmpeg',
    [
      '-y',
      ...inputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[sheet]',
      '-frames:v',
      '1',
      outputPath,
    ],
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
  );
  if (sheetRes.status !== 0) {
    throw new Error(`FFmpeg failed composing audit contact sheet: ${sheetRes.stderr}`);
  }
}

/**
 * Closed-Loop Multimodal Vision-QA & Targeted Auto-Repair Engine:
 * 1. Renders 2 fast preview stills per shot (entry + post-action) via Remotion (`gl: 'angle'`).
 * 2. Evaluates all 4 binary checks via Gemini Flash Vision (when live key set) or deterministic
 *    PNG pixel-coverage + frustum/overlap verifier ($0 offline mode).
 * 3. Repairs ONLY failed shots (up to `maxRepairPasses`, default 2), re-renders only failed shots,
 *    and writes `literal_audit_report.json` + `audit_contact_sheet.png`.
 */
export async function runVisionQaAndAutoRepair(opts: RunVisionQaOptions): Promise<{
  episode: EpisodeSpec;
  timeline: CompiledTimeline;
  report: LiteralAuditReport;
}> {
  const dotEnv = loadDotEnv(opts.rootDir);
  const apiKey = opts.offline
    ? ''
    : opts.geminiApiKey || process.env.GEMINI_API_KEY || dotEnv.GEMINI_API_KEY || '';
  const model =
    opts.geminiModel || process.env.GEMINI_MODEL || dotEnv.GEMINI_MODEL || 'gemini-2.5-flash';
  const maxPasses = opts.maxRepairPasses ?? 2;

  const stillsDir = path.join(opts.qaDir, 'stills');
  fs.mkdirSync(stillsDir, { recursive: true });

  let currentEpisode: EpisodeSpec = JSON.parse(JSON.stringify(opts.episode));
  let currentTimeline: CompiledTimeline = opts.timeline;
  const repairsApplied: LiteralAuditReport['repairsApplied'] = [];
  const auditsByShot = new Map<string, ShotVisionAudit>();

  const entryPoint = path.join(opts.rootDir, 'src', 'remotion', 'index.ts');
  const publicDir = path.join(opts.rootDir, 'public');

  console.log('[visionCritic] Bundling Remotion entry once for fast preview still QA...');
  let serveUrl = await bundle({ entryPoint, publicDir });
  const browser = await openBrowser('chrome', {
    chromiumOptions: { gl: 'angle' },
  });

  let passesRun = 0;
  let shotsToEvaluate = currentTimeline.shots.map((s) => s.id);
  let evaluatorMode: LiteralAuditReport['evaluatorMode'] = apiKey
    ? 'gemini_flash_vision'
    : 'offline_deterministic_pixel_verifier';

  try {
    for (let pass = 0; pass <= maxPasses; pass++) {
      passesRun = pass + 1;
      const composition = await selectComposition({
        serveUrl,
        id: 'VerticalSlice',
        inputProps: { timeline: currentTimeline },
        puppeteerInstance: browser,
        chromiumOptions: { gl: 'angle' },
      });

      const failedInPass: Array<{ shotId: string; repairAction: RepairAction }> = [];

      for (const shotId of shotsToEvaluate) {
        const shot = currentTimeline.shots.find((s) => s.id === shotId);
        if (!shot) continue;

        const { entryFrame, postActionFrame, postActionLocal } = getPreviewFramesForShot(shot);
        const entryPath = path.join(stillsDir, `${shot.id}_entry.png`);
        const postPath = path.join(stillsDir, `${shot.id}_post.png`);

        await renderStill({
          composition,
          serveUrl,
          frame: entryFrame,
          output: entryPath,
          inputProps: { timeline: currentTimeline },
          imageFormat: 'png',
          scale: 0.5,
          puppeteerInstance: browser,
          chromiumOptions: { gl: 'angle' },
          overwrite: true,
        });
        await renderStill({
          composition,
          serveUrl,
          frame: postActionFrame,
          output: postPath,
          inputProps: { timeline: currentTimeline },
          imageFormat: 'png',
          scale: 0.5,
          puppeteerInstance: browser,
          chromiumOptions: { gl: 'angle' },
          overwrite: true,
        });

        // Always compute deterministic pixel metrics; optionally upgrade decision to Gemini Flash Vision
        const offlineEval = evaluateShotOfflinePixel(
          shot,
          currentTimeline,
          currentEpisode,
          entryPath,
          postPath,
          postActionLocal
        );

        let checks = offlineEval.checks;
        let notes = offlineEval.notes;
        let repairAction = offlineEval.repairAction;
        let usedMode: ShotVisionAudit['evaluatorMode'] = 'offline_deterministic_pixel_verifier';

        if (apiKey) {
          const liveEval = await evaluateShotWithGeminiFlash(shot, entryPath, postPath, apiKey, model);
          if (liveEval) {
            checks = {
              charactersAndEmotions: liveEval.checks.charactersAndEmotions && offlineEval.checks.charactersAndEmotions,
              propsVisibleAndRecognizable:
                liveEval.checks.propsVisibleAndRecognizable && offlineEval.checks.propsVisibleAndRecognizable,
              actionMatchesVerb: liveEval.checks.actionMatchesVerb,
              noOverlapClippingForbidden:
                liveEval.checks.noOverlapClippingForbidden && offlineEval.checks.noOverlapClippingForbidden,
            };
            notes = liveEval.notes;
            repairAction = liveEval.repairAction !== 'none' ? liveEval.repairAction : offlineEval.repairAction;
            usedMode = 'gemini_flash_vision';
            evaluatorMode = 'gemini_flash_vision';
          }
        }

        const passed =
          checks.charactersAndEmotions &&
          checks.propsVisibleAndRecognizable &&
          checks.actionMatchesVerb &&
          checks.noOverlapClippingForbidden;

        const prevAudit = auditsByShot.get(shot.id);
        auditsByShot.set(shot.id, {
          shotId: shot.id,
          spokenClause: shot.spokenClause ?? shot.literalChecklist.requiredAction,
          setId: shot.setId,
          stateName: shot.stateName,
          cameraPreset: shot.cameraPresetName,
          entryFrame,
          postActionFrame,
          entryStillPath: path.relative(opts.rootDir, entryPath).replace(/\\/g, '/'),
          postActionStillPath: path.relative(opts.rootDir, postPath).replace(/\\/g, '/'),
          evaluatorMode: usedMode,
          checks,
          passed,
          metrics: offlineEval.metrics,
          notes,
          repairApplied: prevAudit?.repairApplied,
        });

        if (!passed) {
          failedInPass.push({ shotId: shot.id, repairAction: repairAction === 'none' ? 'widen_camera' : repairAction });
        }
      }

      if (failedInPass.length === 0 || pass >= maxPasses) {
        break;
      }

      // Targeted auto-repair ONLY on failed shots
      const regenProps: string[] = [];
      for (const fail of failedInPass) {
        const res = applyTargetedShotRepair(currentEpisode, fail.shotId, fail.repairAction);
        repairsApplied.push({
          pass: pass + 1,
          shotId: fail.shotId,
          action: fail.repairAction,
          detail: res.detail,
        });
        const existingAudit = auditsByShot.get(fail.shotId);
        if (existingAudit) existingAudit.repairApplied = res.detail;
        regenProps.push(...res.regenPropIds);
      }

      if (regenProps.length > 0) {
        const resolved = await resolveLiteralAssets(currentEpisode, {
          rootDir: opts.rootDir,
          offline: opts.offline,
          clarityBoostProps: regenProps,
        });
        currentEpisode = resolved.episode;
        // Re-bundle so refreshed public/assets/props/*.png is served cleanly
        serveUrl = await bundle({ entryPoint, publicDir });
      }

      currentTimeline = await compileEpisodeTimeline({
        rootDir: opts.rootDir,
        cacheDir: opts.cacheDir,
        episode: currentEpisode,
      });

      shotsToEvaluate = failedInPass.map((f) => f.shotId);
    }
  } finally {
    await browser.close({ silent: true });
  }

  const orderedAudits = currentTimeline.shots
    .map((s) => auditsByShot.get(s.id))
    .filter((a): a is ShotVisionAudit => Boolean(a));

  const contactSheetAbs = path.join(opts.qaDir, 'audit_contact_sheet.png');
  buildAuditContactSheet(orderedAudits, opts.rootDir, contactSheetAbs);

  const passedShots = orderedAudits.filter((a) => a.passed).length;
  const report: LiteralAuditReport = {
    episodeId: currentTimeline.episodeId,
    title: currentTimeline.title,
    timestampIso: new Date().toISOString(),
    evaluatorMode,
    passesRun,
    totalShots: orderedAudits.length,
    passedShots,
    failedShots: orderedAudits.length - passedShots,
    allPassed: passedShots === orderedAudits.length,
    repairsApplied,
    contactSheetPath: path.relative(opts.rootDir, contactSheetAbs).replace(/\\/g, '/'),
    shots: orderedAudits,
  };

  fs.writeFileSync(
    path.join(opts.qaDir, 'literal_audit_report.json'),
    JSON.stringify(report, null, 2),
    'utf8'
  );

  return { episode: currentEpisode, timeline: currentTimeline, report };
}
