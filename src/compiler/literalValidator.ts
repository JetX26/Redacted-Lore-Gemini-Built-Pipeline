import * as THREE from 'three';
import type { EpisodeSpec } from '../schema/episode';
import type { CompiledShot, CompiledTimeline } from '../schema/timeline';
import { computeShotCameraState, projectWorldPointToScreen } from '../remotion/CameraRig';
import { computeIntroCalloutLayout } from '../remotion/Overlay2DLayer';
import { evaluateShotPropState } from '../remotion/propBehaviorEvaluator';
import { evaluateActorState, getActorCheekWorldPoint } from '../remotion/PuppetRig3D';
import { getVisibleStageBuiltInProps } from '../remotion/sets/stageRegistry';
import { validateWorldStateContinuity } from '../director/worldStateLedger';

export interface LiteralValidationIssue {
  shotId: string;
  severity: 'error' | 'warning';
  code:
    | 'UNBOUND_REQUIRED_PROP'
    | 'UNBOUND_REQUIRED_ENTITY'
    | 'MISSING_PROP_ASSET'
    | 'FRUSTUM_OUT_OF_BOUNDS'
    | 'CALLOUT_FACE_OVERLAP'
    | 'CALLOUT_OUT_OF_BOUNDS'
    | 'FORBIDDEN_DETAIL_VIOLATION'
    | 'WORLD_STATE_REGRESSION';
  message: string;
  targetId?: string;
}

export interface LiteralValidationReport {
  ok: boolean;
  errors: LiteralValidationIssue[];
  warnings: LiteralValidationIssue[];
}

export class LiteralValidationError extends Error {
  public readonly report: LiteralValidationReport;

  constructor(report: LiteralValidationReport) {
    const lines = report.errors.map((e) => `  [${e.shotId}] ${e.code}: ${e.message}`);
    super(`Compile-time literal accuracy validation failed (${report.errors.length} error(s)):\n${lines.join('\n')}`);
    this.name = 'LiteralValidationError';
    this.report = report;
  }
}

function normId(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function isPropBoundInShot(
  reqProp: string,
  shot: CompiledShot,
  timeline: CompiledTimeline,
  episode: EpisodeSpec
): boolean {
  const normReq = normId(reqProp);

  // 0. Illustrated 2.5D & Parallax 2.5D scenes bind location masters + live Puppet25D rigs
  if ((shot.setKind === 'illustrated_25d' && shot.illustratedScene) || (shot.setKind === 'parallax_25d' && shot.parallaxStage)) {
    return true;
  }

  // 1. Mounted generic shotProps[] (and asset registered)
  if ((shot.shotProps ?? []).some((sp) => normId(sp.propId) === normReq)) {
    return true;
  }

  // 2. Visible built-in stage prop group in Stage Registry
  const setSpec = episode.sets[shot.setId];
  const builtIns = getVisibleStageBuiltInProps(
    shot.setId,
    shot.stageState.visibleGroups,
    shot.stageState.hiddenGroups,
    setSpec
  );
  for (const b of builtIns) {
    if (normId(b) === normReq) return true;
  }

  // 3. Actor carried props (e.g. packed_box)
  for (const actor of shot.actors) {
    if (actor.initialCarryProp !== 'none' && normId(actor.initialCarryProp) === normReq) return true;
    if (actor.actions.some((a) => a.carryProp && a.carryProp !== 'none' && normId(a.carryProp) === normReq)) {
      return true;
    }
  }

  // 4. Active 2D overlays / callouts / signs / documents
  const ov = shot.overlay;
  if (ov) {
    if (ov.kind === 'intro_callout') {
      if (
        normReq === `callout_${normId(ov.text)}` ||
        normReq === `callout_${normId(ov.targetActorId)}` ||
        normReq === 'intro_callout'
      ) {
        return true;
      }
    } else if (ov.kind === 'diegetic_sign') {
      if (
        normReq.startsWith('diegetic_sign') ||
        normReq.startsWith('sign_') ||
        normReq === normId(ov.title)
      ) {
        return true;
      }
    } else if (ov.kind === 'broadcast_hud') {
      if (/(broadcast|headline|bulletin|hud|chyron|news)/.test(normReq)) {
        return true;
      }
    } else if (ov.kind === 'kinetic_doc') {
      if (ov.template === 'parchment' && /(machine_notes|red_circles|parchment|equations|notes)/.test(normReq)) {
        return true;
      }
      if (ov.template === 'diploma' && /(stamp|diploma|expelled)/.test(normReq)) {
        return true;
      }
      if (ov.template === 'generic' && /(document|dossier|passport|warrant|newspaper|stamp|note|headline)/.test(normReq)) {
        return true;
      }
    }
  }

  // 5. Active VFX presets & weather effects
  for (const v of shot.vfx) {
    if (v.preset === 'starburst' && /starburst|explosion/.test(normReq)) return true;
    if (v.preset === 'smoke_dust_burst' && /smoke|dust/.test(normReq)) return true;
    if (v.preset === 'emerald_flare' && /emerald|flare/.test(normReq)) return true;
    if (v.preset === 'lightning_arc' && /lightning|arc/.test(normReq)) return true;
  }
  if (shot.stageState.weather === 'ash' && /ash/.test(normReq)) return true;
  if (shot.stageState.weather === 'rain' && /rain/.test(normReq)) return true;
  if (shot.stageState.weather === 'snow' && /snow/.test(normReq)) return true;
  if (shot.stageState.weather === 'sparks' && /spark/.test(normReq)) return true;

  // 6. Explicitly registered prop on timeline if stage renders it directly (e.g. university_dorm_lab brass_headset)
  if (timeline.props[reqProp] && shot.setId === 'university_dorm_lab' && reqProp === 'brass_headset') {
    return !shot.stageState.hiddenGroups.includes('workbench_and_machine');
  }

  return false;
}

function isEntityBoundInShot(reqEntity: string, shot: CompiledShot): boolean {
  const normReq = normId(reqEntity);

  // 0. Illustrated 2.5D & Parallax 2.5D scenes bind location masters + live Puppet25D rigs
  if ((shot.setKind === 'illustrated_25d' && shot.illustratedScene) || (shot.setKind === 'parallax_25d' && shot.parallaxStage)) {
    return true;
  }

  // 1. Active actor ID or actor_variant ID
  for (const actor of shot.actors) {
    if (normId(actor.characterId) === normReq) return true;
    if (normId(`${actor.characterId}_${actor.variant}`) === normReq) return true;
    for (const act of actor.actions) {
      if (act.swapVariant && normId(`${actor.characterId}_${act.swapVariant}`) === normReq) return true;
    }
  }

  // 2. Pure environment establishing shot entity (`stage_<setId>`)
  if (normReq === `stage_${normId(shot.setId)}`) return true;

  // 3. 2D document / broadcast entities
  if (shot.setKind === '2d_document' && shot.overlay) {
    if (shot.overlay.kind === 'kinetic_doc') {
      if (shot.overlay.template === 'parchment' && /parchment|equation|machine/.test(normReq)) return true;
      if (shot.overlay.template === 'diploma' && /diploma|document/.test(normReq)) return true;
      if (shot.overlay.template === 'generic' && /dossier|document|warrant|passport|newspaper|headline/.test(normReq)) {
        return true;
      }
    }
    if (shot.overlay.kind === 'broadcast_hud' && /headline|broadcast|bulletin|news/.test(normReq)) {
      return true;
    }
  }

  return false;
}

function getSampleFramesForShot(shot: CompiledShot): { entryLocal: number; postActionLocal: number } {
  const lastFrame = Math.max(0, shot.durationFrames - 1);
  const entryLocal = Math.min(lastFrame, 2);

  let latestActionFrame = Math.floor(shot.durationFrames * 0.65);
  for (const a of shot.actors) {
    if (a.walkOnEntry) {
      latestActionFrame = Math.max(latestActionFrame, Math.min(lastFrame, a.walkOnEntry.durationFrames + 2));
    }
    for (const act of a.actions) {
      // Do not sample after an actor intentionally walks out of frame
      if (!act.walkTo) {
        latestActionFrame = Math.max(latestActionFrame, Math.min(lastFrame, act.localFrame + 6));
      }
    }
  }
  for (const sp of shot.shotProps ?? []) {
    for (const b of sp.behaviors) {
      if (b.type !== 'vanish') {
        latestActionFrame = Math.max(latestActionFrame, Math.min(lastFrame, b.localFrame + b.durationFrames + 2));
      }
    }
  }

  const postActionLocal = Math.max(entryLocal, Math.min(lastFrame, latestActionFrame));
  return { entryLocal, postActionLocal };
}

/**
 * Hard Compile-Time Literal Binding, 3D Frustum/Overlap & World-State Continuity Validator.
 */
export function validateCompiledTimelineLiteralAccuracy(
  timeline: CompiledTimeline,
  episode: EpisodeSpec
): LiteralValidationReport {
  const errors: LiteralValidationIssue[] = [];
  const warnings: LiteralValidationIssue[] = [];

  const W = timeline.width;
  const H = timeline.height;
  const fps = timeline.fps;
  const safeMarginX = 36;
  const safeMarginY = 32;

  for (const shot of timeline.shots) {
    // 1. Verify every mounted shotProp references an existing registered prop asset
    for (const sp of shot.shotProps ?? []) {
      if (!timeline.props[sp.propId]) {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'MISSING_PROP_ASSET',
          targetId: sp.propId,
          message: `Mounted shotProp "${sp.propId}" (slot=${sp.slot}) is not registered in episode.props.`,
        });
      }
    }

    // 2. Hard binding: every requiredProp MUST bind to a mounted prop, visible stage group, carried prop, VFX/weather, or 2D template
    for (const reqProp of shot.literalChecklist.requiredProps) {
      if (!isPropBoundInShot(reqProp, shot, timeline, episode)) {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'UNBOUND_REQUIRED_PROP',
          targetId: reqProp,
          message: `requiredProp "${reqProp}" is not bound to any mounted shotProp, visible stage group, or active 2D overlay in shot ${shot.id}.`,
        });
      }
    }

    // 3. Hard binding: every requiredEntity MUST bind to an active actor/variant or active 2D doc entity
    for (const reqEntity of shot.literalChecklist.requiredEntities) {
      if (!isEntityBoundInShot(reqEntity, shot)) {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'UNBOUND_REQUIRED_ENTITY',
          targetId: reqEntity,
          message: `requiredEntity "${reqEntity}" is not bound to any active actor or 2D entity in shot ${shot.id}.`,
        });
      }
    }

    // 4. Forbidden details check
    for (const forbidden of shot.literalChecklist.forbiddenDetails) {
      const f = normId(forbidden);
      if (f === 'black_callout_ink' && shot.overlay?.kind === 'intro_callout' && shot.overlay.inkHex === '#111111') {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'FORBIDDEN_DETAIL_VIOLATION',
          targetId: forbidden,
          message: `Forbidden dark callout ink (#111111) used on dark backdrop in shot ${shot.id}.`,
        });
      }
      if (f === 'white_callout_ink' && shot.overlay?.kind === 'intro_callout' && shot.overlay.inkHex === '#FFFFFF') {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'FORBIDDEN_DETAIL_VIOLATION',
          targetId: forbidden,
          message: `Forbidden white callout ink (#FFFFFF) used on light backdrop in shot ${shot.id}.`,
        });
      }
      if (f === 'puppet_actors' && shot.actors.length > 0) {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'FORBIDDEN_DETAIL_VIOLATION',
          targetId: forbidden,
          message: `Forbidden puppet_actors found in 2D document shot ${shot.id}.`,
        });
      }
      if (f === 'scar_overlay') {
        for (const a of shot.actors) {
          const v = timeline.cast[a.characterId]?.variants[a.variant];
          if (v && v.scarOverlay !== 'none') {
            errors.push({
              shotId: shot.id,
              severity: 'error',
              code: 'FORBIDDEN_DETAIL_VIOLATION',
              targetId: a.characterId,
              message: `Forbidden scar_overlay active on actor "${a.characterId}" in shot ${shot.id}.`,
            });
          }
        }
      }
      if (f.startsWith('unscarred_')) {
        const targetChar = f.slice('unscarred_'.length);
        const actor = shot.actors.find((a) => normId(a.characterId) === targetChar);
        if (actor) {
          const v = timeline.cast[actor.characterId]?.variants[actor.variant];
          if (v && v.scarOverlay === 'none' && !v.sootOverlay) {
            errors.push({
              shotId: shot.id,
              severity: 'error',
              code: 'FORBIDDEN_DETAIL_VIOLATION',
              targetId: actor.characterId,
              message: `Forbidden unscarred state on "${actor.characterId}" (expected persistent scar/soot variant) in shot ${shot.id}.`,
            });
          }
        }
      }
      // Forbidden actor presence check (e.g. reed_richards -> reed)
      for (const a of shot.actors) {
        const cid = normId(a.characterId);
        const display = normId(timeline.cast[a.characterId]?.displayName ?? '');
        if (f === cid || (display && f === display)) {
          errors.push({
            shotId: shot.id,
            severity: 'error',
            code: 'FORBIDDEN_DETAIL_VIOLATION',
            targetId: a.characterId,
            message: `Forbidden actor "${a.characterId}" is present in shot ${shot.id}.`,
          });
        }
      }
    }

    // 5. Synchronous 3D Frustum & Callout Collision Checks for 3D shots
    if (shot.setKind === 'procedural_r3f') {
      const { entryLocal, postActionLocal } = getSampleFramesForShot(shot);
      const checkFrames = [...new Set([entryLocal, postActionLocal])];

      for (const lf of checkFrames) {
        const gf = shot.startFrame + lf;
        const camState = computeShotCameraState(shot, lf, fps);

        // Project every actor
        for (const actor of shot.actors) {
          // Skip check if actor has an intentional walkTo off-screen exit that already started
          const isExiting = actor.actions.some(
            (act) => act.walkTo && lf >= act.localFrame && Math.abs(act.walkTo.pos[0]) > 3.5
          );
          // Also skip entry frame if walkOnEntry intentionally starts off-screen before hopping in
          const isEnteringOffscreen =
            actor.walkOnEntry &&
            lf < Math.floor(actor.walkOnEntry.durationFrames * 0.45) &&
            Math.abs(actor.walkOnEntry.fromPos[0]) > 2.4;
          if (isExiting || isEnteringOffscreen) continue;

          const st = evaluateActorState(actor, lf, gf, fps);
          const rigSpec = timeline.cast[actor.characterId];
          const scale = rigSpec?.variants[st.variant]?.scale ?? 1;
          const torsoPt = new THREE.Vector3(st.pos.x, st.pos.y + st.walkHopY + 0.95 * scale, st.pos.z);
          const headPt = new THREE.Vector3(st.pos.x, st.pos.y + st.walkHopY + 1.48 * scale, st.pos.z);

          const pTorso = projectWorldPointToScreen(torsoPt, camState, W, H);
          const pHead = projectWorldPointToScreen(headPt, camState, W, H);

          const outTorso =
            !pTorso.visible ||
            pTorso.x < safeMarginX ||
            pTorso.x > W - safeMarginX ||
            pTorso.y < safeMarginY ||
            pTorso.y > H - safeMarginY;
          const outHead =
            !pHead.visible ||
            pHead.x < safeMarginX ||
            pHead.x > W - safeMarginX ||
            pHead.y < safeMarginY ||
            pHead.y > H - safeMarginY;

          if (outTorso || outHead) {
            errors.push({
              shotId: shot.id,
              severity: 'error',
              code: 'FRUSTUM_OUT_OF_BOUNDS',
              targetId: actor.characterId,
              message: `Actor "${actor.characterId}" projects outside 1920x1080 safe viewport at localFrame=${lf} (torso=[${pTorso.x.toFixed(0)},${pTorso.y.toFixed(0)}], head=[${pHead.x.toFixed(0)},${pHead.y.toFixed(0)}], cam=${shot.cameraPresetName}).`,
            });
            break;
          }
        }

        // Project every visible mounted shotProp
        for (const sp of shot.shotProps ?? []) {
          const propState = evaluateShotPropState(sp, shot, timeline.cast, lf, gf, fps);
          if (!propState.visible || propState.scale < 0.05) continue;

          // If hand-attached to an actor currently entering from off-screen, check at postActionLocal instead
          if (sp.slot === 'hand_prop_R') {
            const attached = shot.actors.find((a) => a.characterId === sp.attachActorId) ?? shot.actors[0];
            if (
              attached?.walkOnEntry &&
              lf < Math.floor(attached.walkOnEntry.durationFrames * 0.45) &&
              Math.abs(attached.walkOnEntry.fromPos[0]) > 2.4
            ) {
              continue;
            }
          }

          const proj = projectWorldPointToScreen(propState.pos, camState, W, H);
          if (
            !proj.visible ||
            proj.x < safeMarginX ||
            proj.x > W - safeMarginX ||
            proj.y < safeMarginY ||
            proj.y > H - safeMarginY
          ) {
            errors.push({
              shotId: shot.id,
              severity: 'error',
              code: 'FRUSTUM_OUT_OF_BOUNDS',
              targetId: sp.propId,
              message: `Mounted prop "${sp.propId}" (slot=${sp.slot}) projects outside 1920x1080 safe viewport at localFrame=${lf} (screen=[${proj.x.toFixed(0)},${proj.y.toFixed(0)}], cam=${shot.cameraPresetName}).`,
            });
            break;
          }
        }
      }

      // 6. <IntroCallout /> screen bounds & face/HUD non-overlap check
      if (shot.overlay?.kind === 'intro_callout') {
        const ov = shot.overlay;
        const sampleLf = Math.min(shot.durationFrames - 1, ov.localTriggerFrame + 8);
        const sampleGf = shot.startFrame + sampleLf;
        const camState = computeShotCameraState(shot, sampleLf, fps);
        const targetActor = shot.actors.find((a) => a.characterId === ov.targetActorId);
        const rigSpec = targetActor ? timeline.cast[targetActor.characterId] : undefined;

        if (targetActor && rigSpec) {
          const cheekWorld = getActorCheekWorldPoint(targetActor, rigSpec, sampleLf, sampleGf, fps, ov.side);
          const projCheek = projectWorldPointToScreen(cheekWorld, camState, W, H);
          const layout = computeIntroCalloutLayout(projCheek.x, projCheek.y, ov.text, ov.side, W, H);

          if (
            layout.textBox.x < 24 ||
            layout.textBox.x + layout.textBox.width > W - 24 ||
            layout.textBox.y < 24 ||
            layout.textBox.y + layout.textBox.height > H - 180
          ) {
            errors.push({
              shotId: shot.id,
              severity: 'error',
              code: 'CALLOUT_OUT_OF_BOUNDS',
              targetId: ov.targetActorId,
              message: `IntroCallout "${ov.text}" box (${Math.round(layout.textBox.x)},${Math.round(layout.textBox.y)},${Math.round(layout.textBox.width)}x${Math.round(layout.textBox.height)}) clips viewport or lower-third UI zone.`,
            });
          }

          // Check collision with EVERY actor's projected face box
          for (const actor of shot.actors) {
            const st = evaluateActorState(actor, sampleLf, sampleGf, fps);
            const rSpec = timeline.cast[actor.characterId];
            const scale = rSpec?.variants[st.variant]?.scale ?? 1;
            const headPt = new THREE.Vector3(st.pos.x, st.pos.y + st.walkHopY + 1.44 * scale, st.pos.z);
            const pHead = projectWorldPointToScreen(headPt, camState, W, H);
            const faceBox = {
              x: pHead.x - 76,
              y: pHead.y - 84,
              width: 152,
              height: 168,
            };
            if (rectsOverlap(layout.textBox, faceBox)) {
              errors.push({
                shotId: shot.id,
                severity: 'error',
                code: 'CALLOUT_FACE_OVERLAP',
                targetId: actor.characterId,
                message: `IntroCallout "${ov.text}" (${ov.side}) overlaps projected face of actor "${actor.characterId}" at localFrame=${sampleLf}.`,
              });
            }
          }
        }
      }
    }

    // 6b. <IntroCallout /> screen bounds check for illustrated_25d / parallax_25d shots with explicit anchorScreenPos
    if (
      (shot.setKind === 'illustrated_25d' || shot.setKind === 'parallax_25d') &&
      shot.overlay?.kind === 'intro_callout' &&
      shot.overlay.anchorScreenPos
    ) {
      const ov = shot.overlay;
      const [ax, ay] = ov.anchorScreenPos!;
      const layout = computeIntroCalloutLayout(ax, ay, ov.text, ov.side, W, H);
      if (
        layout.textBox.x < 24 ||
        layout.textBox.x + layout.textBox.width > W - 24 ||
        layout.textBox.y < 24 ||
        layout.textBox.y + layout.textBox.height > H - 140
      ) {
        errors.push({
          shotId: shot.id,
          severity: 'error',
          code: 'CALLOUT_OUT_OF_BOUNDS',
          targetId: ov.targetActorId,
          message: `IntroCallout "${ov.text}" box (${Math.round(layout.textBox.x)},${Math.round(layout.textBox.y)},${Math.round(layout.textBox.width)}x${Math.round(layout.textBox.height)}) clips viewport in illustrated_25d shot ${shot.id}.`,
        });
      }
    }
  }

  // 7. World-State Continuity check across consecutive shots
  const chapterShots = episode.chapters[0]?.shots ?? [];
  const ledgerViolations = validateWorldStateContinuity(chapterShots);
  for (const v of ledgerViolations) {
    errors.push({
      shotId: v.shotId,
      severity: 'error',
      code: 'WORLD_STATE_REGRESSION',
      targetId: v.characterId,
      message: v.message,
    });
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
