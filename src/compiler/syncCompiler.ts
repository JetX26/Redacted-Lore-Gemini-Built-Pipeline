import path from 'node:path';
import {
  EpisodeSpecSchema,
  MOTION_TOKENS_MS,
  SYNC_OFFSETS_MS,
  framesToSec,
  minFrames,
  msToFrames,
  secToFrames,
  type EpisodeSpec,
  type ShotSpec,
  type Vec3,
} from '../schema/episode';
import {
  CompiledTimelineSchema,
  type CompiledActor,
  type CompiledAmbienceSpan,
  type CompiledMusicCue,
  type CompiledOverlay,
  type CompiledSfxEvent,
  type CompiledShot,
  type CompiledShotProp,
  type CompiledTimeline,
  type CompiledVfxEvent,
  type ResolvedAnchor,
} from '../schema/timeline';
import { resolveSlotPos, resolveSlotSpec } from '../remotion/sets/stageRegistry';
import { aggregateWordsFromAlignment, parseAnnotatedScript, resolveAnchors } from './anchorParser';
import { synthesizeNarrationWithTimestamps } from './elevenlabs';
import { LiteralValidationError, validateCompiledTimelineLiteralAccuracy } from './literalValidator';
import { capSilencesSampleExact } from './silenceCapper';

export interface CompileEpisodeOptions {
  rootDir: string;
  cacheDir: string;
  episode: EpisodeSpec;
  /** Default false: hard-fails on any literal binding, frustum, overlap, or continuity error. */
  allowValidationErrors?: boolean;
}

function getAnchorOrThrow(
  anchors: Record<string, ResolvedAnchor>,
  anchorId: string,
  context: string
): ResolvedAnchor {
  const anchor = anchors[anchorId];
  if (!anchor) {
    throw new Error(`Missing named anchor [[a:${anchorId}]] referenced by ${context}`);
  }
  return anchor;
}

/**
 * Deterministic FPS-agnostic Sync Compiler (default 30 fps, cleanly supports 24 fps).
 * Converts named [[a:anchor_id]] markers -> 48 kHz sample-capped WAV -> exact frame timeline,
 * resolves named Spatial Slots & generic shotProps[], and enforces hard compile-time literal/frustum QA.
 */
export async function compileEpisodeTimeline(opts: CompileEpisodeOptions): Promise<CompiledTimeline> {
  const episode = EpisodeSpecSchema.parse(opts.episode);
  const fps = episode.fps;
  const chapter = episode.chapters[0];
  if (!chapter) {
    throw new Error('Episode must contain at least one chapter.');
  }

  // 1. Parse named inline anchors (zero raw WordIdx)
  const parsed = parseAnnotatedScript(chapter.annotatedScript);

  // 2. Synthesize or load cached narration WAV + character-level alignment
  const synth = await synthesizeNarrationWithTimestamps({
    rootDir: opts.rootDir,
    cacheDir: opts.cacheDir,
    cleanText: parsed.cleanText,
    voiceId: episode.voice.voiceId,
    modelId: episode.voice.modelId,
    speed: episode.voice.speed,
    stability: episode.voice.stability,
    style: episode.voice.style,
  });

  // Identify CUT_PRELAP shot anchors so silence-capper trims excess pause while keeping >=560 ms pre-lap space
  const preserveGapTargetByNextCharIndex: Record<number, number> = {};
  for (const shot of chapter.shots) {
    if (shot.sync.cutRule === 'CUT_PRELAP') {
      const loc = parsed.anchors[shot.sync.startAnchorId];
      if (loc) {
        preserveGapTargetByNextCharIndex[loc.charIndex] = 560;
      }
    }
  }

  // 3. Run sample-exact 48 kHz silence-capper with consonant-release pad + micro-crossfade + integer sample remapping
  const cappedWavPath = path.join(opts.cacheDir, 'narration_capped_48k.wav');
  const capped = capSilencesSampleExact({
    inputWavPath: synth.rawWavPath,
    outputWavPath: cappedWavPath,
    alignment: synth.alignment,
    maxSilenceMs: 420,
    targetSilenceMs: 320,
    minReleasePadMs: 40,
    maxReleasePadMs: 50,
    lowRmsFloorDbfs: -45,
    crossfadeMs: 12,
    preserveGapTargetByNextCharIndex,
  });

  // 4. Aggregate word tokens and resolve named anchors from capped alignment
  const words = aggregateWordsFromAlignment(capped.cappedAlignment);
  const anchors = resolveAnchors(parsed, words);

  const lastWordEndSec = words[words.length - 1]?.endSec ?? capped.report.cappedDurationSec;
  const totalDurationSec = Math.max(capped.report.cappedDurationSec, lastWordEndSec + chapter.endHoldSec);
  const totalFrames = Math.max(1, secToFrames(totalDurationSec, fps));
  const minShotFrames = minFrames(SYNC_OFFSETS_MS.MIN_SHOT_FLOOR_MS, fps, 1);

  const preflightWarnings: string[] = [];

  // 5. Compute raw shot start frames via Laws 1-4 (all ms -> Math.round(sec * fps))
  const rawStartFrames: number[] = chapter.shots.map((shot: ShotSpec, idx: number) => {
    const anchor = getAnchorOrThrow(anchors, shot.sync.startAnchorId, `shot ${shot.id}.sync.startAnchorId`);
    if (idx === 0 && shot.sync.cutRule === 'EXACT') {
      return 0;
    }

    let targetSec = anchor.startSec;
    switch (shot.sync.cutRule) {
      case 'EXACT':
        targetSec = anchor.startSec;
        break;
      case 'CUT_STD': {
        const preCutSec = anchor.startSec + SYNC_OFFSETS_MS.CUT_STD_MS / 1000;
        const floorSec = anchor.prevWordEndSec !== null ? anchor.prevWordEndSec - 0.02 : 0;
        targetSec = Math.max(0, Math.max(floorSec, preCutSec));
        break;
      }
      case 'CUT_LEAD': {
        targetSec = Math.max(0, anchor.startSec + SYNC_OFFSETS_MS.CUT_LEAD_MS / 1000);
        break;
      }
      case 'CUT_PRELAP': {
        if (
          anchor.prevWordEndSec !== null &&
          anchor.leadingGapSec * 1000 >= SYNC_OFFSETS_MS.PRELAP_MIN_PAUSE_MS - 120
        ) {
          targetSec = anchor.prevWordEndSec + SYNC_OFFSETS_MS.CUT_PRELAP_AFTER_TAIL_MS / 1000;
        } else {
          targetSec = Math.max(0, anchor.startSec + SYNC_OFFSETS_MS.CUT_STD_MS / 1000);
        }
        break;
      }
    }

    return Math.max(0, secToFrames(targetSec, fps));
  });

  // Enforce Law 6 monotonic shot boundaries & 670 ms minimum shot duration floor
  const resolvedStartFrames = [...rawStartFrames];
  for (let i = 1; i < resolvedStartFrames.length; i++) {
    const earliestAllowed = resolvedStartFrames[i - 1] + minShotFrames;
    if (resolvedStartFrames[i] < earliestAllowed) {
      preflightWarnings.push(
        `Shot ${chapter.shots[i - 1].id} bumped to satisfy ${SYNC_OFFSETS_MS.MIN_SHOT_FLOOR_MS} ms (${minShotFrames}f @ ${fps}fps) floor.`
      );
      resolvedStartFrames[i] = earliestAllowed;
    }
  }

  // 6. Compile each shot, actors, shotProps, VFX, overlays, and audio plan
  const compiledShots: CompiledShot[] = [];
  const musicCues: CompiledMusicCue[] = [];
  const sfxEvents: CompiledSfxEvent[] = [];
  const ambienceSpans: CompiledAmbienceSpan[] = [];
  const zeroSfxVacuumSpans: Array<{ shotId: string; startSec: number; endSec: number }> = [];

  for (let i = 0; i < chapter.shots.length; i++) {
    const shot = chapter.shots[i];
    const startFrame = resolvedStartFrames[i];
    const endFrame = i < chapter.shots.length - 1 ? resolvedStartFrames[i + 1] : totalFrames;
    const durationFrames = Math.max(minShotFrames, endFrame - startFrame);
    const startSec = framesToSec(startFrame, fps);
    const endSec = framesToSec(endFrame, fps);

    const setSpec = episode.sets[shot.stage.setId];
    if (!setSpec) {
      throw new Error(`Unknown stage setId "${shot.stage.setId}" in shot ${shot.id}`);
    }
    const stageState = setSpec.states[shot.stage.state];
    if (!stageState) {
      throw new Error(`Unknown set state "${shot.stage.state}" for set "${shot.stage.setId}" in shot ${shot.id}`);
    }
    const camera = setSpec.cameras[shot.stage.cameraPreset];
    if (!camera) {
      throw new Error(
        `Unknown cameraPreset "${shot.stage.cameraPreset}" for set "${shot.stage.setId}" in shot ${shot.id}`
      );
    }

    // Resolve optional stage cue triggers
    const resolveLocalFrame = (anchorId: string | undefined, offsetMs = 0, ctx = ''): number | undefined => {
      if (!anchorId) return undefined;
      const a = getAnchorOrThrow(anchors, anchorId, ctx);
      const absFrame = secToFrames(a.startSec + offsetMs / 1000, fps);
      return Math.max(0, Math.min(durationFrames - 1, absFrame - startFrame));
    };

    const cameraMotion = shot.stage.cameraMotion
      ? {
          ...shot.stage.cameraMotion,
          shakeLocalFrame: resolveLocalFrame(
            shot.stage.cameraMotion.shakeTriggerAnchorId,
            0,
            `${shot.id}.cameraMotion.shake`
          ),
          shakeDurationFrames: minFrames(shot.stage.cameraMotion.shakeDurationMs, fps, 2),
          punchLocalFrame: resolveLocalFrame(
            shot.stage.cameraMotion.punchTriggerAnchorId,
            0,
            `${shot.id}.cameraMotion.punch`
          ),
        }
      : undefined;

    // Compile actors & actions (resolving named Spatial Slots -> exact world Vec3)
    const compiledActors: CompiledActor[] = shot.actors.map((actor) => {
      const charSpec = episode.cast[actor.characterId];
      if (!charSpec) {
        throw new Error(`Unknown characterId "${actor.characterId}" in shot ${shot.id}`);
      }
      if (!charSpec.variants[actor.variant]) {
        throw new Error(`Unknown variant "${actor.variant}" for character "${actor.characterId}" in shot ${shot.id}`);
      }

      const resolvedPos: Vec3 =
        actor.pos ?? resolveSlotPos(shot.stage.setId, actor.slot ?? 'actor_center', undefined, setSpec);

      return {
        characterId: actor.characterId,
        variant: actor.variant,
        slot: actor.slot,
        pos: resolvedPos,
        facing: actor.facing,
        initialPose: actor.initialPose,
        initialCarryProp: actor.initialCarryProp,
        walkOnEntry: actor.walkOnEntry
          ? {
              fromPos:
                actor.walkOnEntry.fromPos ??
                resolveSlotPos(shot.stage.setId, actor.walkOnEntry.fromSlot ?? 'doorway', undefined, setSpec),
              toPos:
                actor.walkOnEntry.toPos ??
                resolveSlotPos(shot.stage.setId, actor.walkOnEntry.toSlot ?? actor.slot ?? 'actor_center', undefined, setSpec),
              durationFrames: minFrames(actor.walkOnEntry.durationMs, fps, 2),
            }
          : undefined,
        actions: actor.actions.map((act) => {
          const anchor = getAnchorOrThrow(
            anchors,
            act.triggerAnchorId,
            `${shot.id}.actor(${actor.characterId}).action`
          );
          const triggerFrame = secToFrames(anchor.startSec + act.offsetMs / 1000, fps);
          return {
            triggerAnchorId: act.triggerAnchorId,
            triggerFrame,
            localFrame: Math.max(0, triggerFrame - startFrame),
            patchPose: act.patchPose,
            swapVariant: act.swapVariant,
            walkTo: act.walkTo
              ? {
                  pos:
                    act.walkTo.pos ??
                    resolveSlotPos(shot.stage.setId, act.walkTo.toSlot ?? 'actor_center', undefined, setSpec),
                  durationFrames: minFrames(act.walkTo.durationMs, fps, 2),
                }
              : undefined,
            leverPull: act.leverPull,
            carryProp: act.carryProp,
          };
        }),
      };
    });

    // Compile generic per-shot <Prop25D /> items & anchor-triggered behaviors
    const compiledShotProps: CompiledShotProp[] = (shot.shotProps ?? []).map((sp, idx) => {
      const slotSpec = resolveSlotSpec(shot.stage.setId, sp.slot, setSpec);
      const pos: Vec3 =
        sp.posOverride ?? resolveSlotPos(shot.stage.setId, sp.slot, sp.offset, setSpec);
      const rotation: Vec3 = sp.rotation ?? slotSpec.rotation ?? [0, 0, 0];

      return {
        id: sp.id ?? `${shot.id}_prop_${idx}_${sp.propId}`,
        propId: sp.propId,
        slot: sp.slot,
        attachActorId: sp.attachActorId,
        pos,
        rotation,
        scale: sp.scale * (sp.slot === 'hand_prop_R' ? 1 : 1),
        initiallyVisible: sp.initiallyVisible,
        emissiveHex: sp.emissiveHex,
        rimGlow: sp.rimGlow,
        rimColorHex: sp.rimColorHex,
        behaviors: sp.behaviors.map((b) => {
          const anchor = getAnchorOrThrow(
            anchors,
            b.triggerAnchorId,
            `${shot.id}.shotProp(${sp.propId}).behavior(${b.type})`
          );
          const triggerFrame = secToFrames(anchor.startSec + b.offsetMs / 1000, fps);
          const targetPos: Vec3 | undefined =
            b.targetPos ??
            (b.targetSlot ? resolveSlotPos(shot.stage.setId, b.targetSlot, undefined, setSpec) : undefined);

          return {
            type: b.type,
            triggerAnchorId: b.triggerAnchorId,
            triggerFrame,
            localFrame: Math.max(0, triggerFrame - startFrame),
            durationFrames: minFrames(b.durationMs, fps, 2),
            targetSlot: b.targetSlot,
            targetPos,
            targetActorId: b.targetActorId,
          };
        }),
      };
    });

    // Compile VFX events (resolving optional slot -> Vec3)
    const compiledVfx: CompiledVfxEvent[] = shot.vfx.map((v, idx) => {
      const anchor = getAnchorOrThrow(anchors, v.triggerAnchorId, `${shot.id}.vfx[${idx}]`);
      const triggerFrame = secToFrames(anchor.startSec + v.offsetMs / 1000, fps);
      const vPos: Vec3 =
        v.pos ??
        (v.slot
          ? (() => {
              const p = resolveSlotPos(shot.stage.setId, v.slot, undefined, setSpec);
              return [p[0], Math.max(1.15, p[1] + 0.9), p[2]] as Vec3;
            })()
          : [0, 1.3, 0]);
      return {
        id: v.id ?? `${shot.id}_vfx_${idx}`,
        preset: v.preset,
        triggerAnchorId: v.triggerAnchorId,
        triggerFrame,
        localFrame: Math.max(0, triggerFrame - startFrame),
        durationFrames: minFrames(v.durationMs, fps, 1),
        colorHex: v.colorHex,
        pos: vPos,
        scale: v.scale,
      };
    });

    // Compile overlay with adaptive contrast ink enforcement
    let compiledOverlay: CompiledOverlay | undefined;
    if (shot.overlay) {
      if (shot.overlay.kind === 'intro_callout') {
        const inkHex: '#111111' | '#FFFFFF' =
          shot.overlay.theme === 'light'
            ? '#111111'
            : shot.overlay.theme === 'dark'
              ? '#FFFFFF'
              : stageState.backdropLuminance === 'light'
                ? '#111111'
                : '#FFFFFF';

        let triggerFrame = startFrame;
        if (shot.overlay.triggerAnchorId) {
          const anchor = getAnchorOrThrow(anchors, shot.overlay.triggerAnchorId, `${shot.id}.overlay.intro_callout`);
          triggerFrame = Math.max(
            startFrame,
            secToFrames(anchor.startSec + (shot.overlay.offsetMs + SYNC_OFFSETS_MS.CALLOUT_LEAD_MS) / 1000, fps)
          );
        }

        const targetActorId = shot.overlay.targetActorId;
        const exists = shot.actors.some((a) => a.characterId === targetActorId);
        if (!exists && !shot.overlay.anchorScreenPos) {
          throw new Error(
            `IntroCallout in shot ${shot.id} targets actor "${targetActorId}" not present in shot.actors`
          );
        }

        compiledOverlay = {
          kind: 'intro_callout',
          targetActorId: shot.overlay.targetActorId,
          text: shot.overlay.text.toLowerCase(),
          side: shot.overlay.side,
          inkHex,
          anchorScreenPos: shot.overlay.anchorScreenPos,
          triggerFrame,
          localTriggerFrame: Math.max(0, triggerFrame - startFrame),
        };
      } else if (shot.overlay.kind === 'broadcast_hud') {
        let triggerFrame = startFrame;
        if (shot.overlay.triggerAnchorId) {
          const anchor = getAnchorOrThrow(anchors, shot.overlay.triggerAnchorId, `${shot.id}.overlay.broadcast_hud`);
          triggerFrame = Math.max(startFrame, secToFrames(anchor.startSec + shot.overlay.offsetMs / 1000, fps));
        }
        compiledOverlay = {
          kind: 'broadcast_hud',
          channelLabel: shot.overlay.channelLabel,
          badgeText: shot.overlay.badgeText,
          headline: shot.overlay.headline,
          subheadline: shot.overlay.subheadline,
          ticker: shot.overlay.ticker,
          accentHex: shot.overlay.accentHex,
          fullScreenBackdrop: shot.overlay.fullScreenBackdrop,
          triggerFrame,
          localTriggerFrame: Math.max(0, triggerFrame - startFrame),
        };
      } else if (shot.overlay.kind === 'diegetic_sign') {
        let triggerFrame = startFrame;
        if (shot.overlay.triggerAnchorId) {
          const anchor = getAnchorOrThrow(anchors, shot.overlay.triggerAnchorId, `${shot.id}.overlay.diegetic_sign`);
          triggerFrame = Math.max(startFrame, secToFrames(anchor.startSec + shot.overlay.offsetMs / 1000, fps));
        }
        compiledOverlay = {
          kind: 'diegetic_sign',
          style: shot.overlay.style,
          title: shot.overlay.title,
          subtitle: shot.overlay.subtitle,
          position: shot.overlay.position,
          accentHex: shot.overlay.accentHex,
          triggerFrame,
          localTriggerFrame: Math.max(0, triggerFrame - startFrame),
        };
      } else if (shot.overlay.template === 'parchment') {
        const cFrames = shot.overlay.data.circleAnchors.map((aid) => {
          const a = getAnchorOrThrow(anchors, aid, `${shot.id}.overlay.parchment.circle`);
          return Math.max(0, secToFrames(a.startSec, fps) - startFrame);
        }) as [number, number, number];
        const circleDurationFrames = minFrames(MOTION_TOKENS_MS.POP_UI_OR_FX_MS, fps, 2);
        const punchInLocalFrame = Math.min(
          durationFrames - 1,
          cFrames[2] + circleDurationFrames + msToFrames(shot.overlay.data.punchInDelayMs, fps)
        );
        compiledOverlay = {
          kind: 'kinetic_doc',
          template: 'parchment',
          title: shot.overlay.data.title,
          circleLocalFrames: cFrames,
          circleDurationFrames,
          punchInLocalFrame,
          punchInScale: shot.overlay.data.punchInScale,
        };
      } else if (shot.overlay.template === 'diploma') {
        const stampAnchor = getAnchorOrThrow(anchors, shot.overlay.data.stampAnchorId, `${shot.id}.overlay.diploma`);
        const stampDownFrames = minFrames(MOTION_TOKENS_MS.STAMP_STROKE_MS, fps, 2);
        const stampDwellFrames = minFrames(MOTION_TOKENS_MS.STAMP_DWELL_MS, fps, 3);
        const stampRetractFrames = minFrames(MOTION_TOKENS_MS.STAMP_STROKE_MS, fps, 2);
        const stampLocalFrame = Math.max(
          stampDownFrames + stampDwellFrames,
          secToFrames(stampAnchor.startSec, fps) - startFrame
        );
        compiledOverlay = {
          kind: 'kinetic_doc',
          template: 'diploma',
          institution: shot.overlay.data.institution,
          degreeTop: shot.overlay.data.degreeTop,
          degreeBottom: shot.overlay.data.degreeBottom,
          recipient: shot.overlay.data.recipient,
          deanSignature: shot.overlay.data.deanSignature,
          stampText: shot.overlay.data.stampText,
          stampAngleDeg: shot.overlay.data.stampAngleDeg,
          stampLocalFrame,
          stampDownFrames,
          stampDwellFrames,
          stampRetractFrames,
        };
      } else if (shot.overlay.template === 'generic') {
        const stampDownFrames = minFrames(MOTION_TOKENS_MS.STAMP_STROKE_MS, fps, 2);
        const stampDwellFrames = minFrames(MOTION_TOKENS_MS.STAMP_DWELL_MS, fps, 3);
        const stampRetractFrames = minFrames(MOTION_TOKENS_MS.STAMP_STROKE_MS, fps, 2);
        const stampLocalFrame = shot.overlay.data.stampAnchorId
          ? Math.max(
              stampDownFrames + stampDwellFrames,
              secToFrames(
                getAnchorOrThrow(anchors, shot.overlay.data.stampAnchorId, `${shot.id}.overlay.generic.stamp`).startSec,
                fps
              ) - startFrame
            )
          : undefined;
        compiledOverlay = {
          kind: 'kinetic_doc',
          template: 'generic',
          docStyle: shot.overlay.data.docStyle,
          header: shot.overlay.data.header,
          title: shot.overlay.data.title,
          subtitle: shot.overlay.data.subtitle,
          fields: shot.overlay.data.fields.map((f) => ({
            label: f.label,
            value: f.value,
            highlightLocalFrame: f.highlightAnchorId
              ? Math.max(
                  0,
                  secToFrames(
                    getAnchorOrThrow(anchors, f.highlightAnchorId, `${shot.id}.overlay.generic.field`).startSec,
                    fps
                  ) - startFrame
                )
              : undefined,
          })),
          stampText: shot.overlay.data.stampText,
          stampColorHex: shot.overlay.data.stampColorHex,
          stampAngleDeg: shot.overlay.data.stampAngleDeg,
          stampLocalFrame,
          stampDownFrames,
          stampDwellFrames,
          stampRetractFrames,
          backdropHex: shot.overlay.data.backdropHex,
        };
      }
    }

    // Compile Audio Plan for this shot
    if (shot.audio?.musicCue) {
      const cue = shot.audio.musicCue;
      musicCues.push({
        shotId: shot.id,
        mood: cue.mood,
        trackId: cue.trackId,
        transition: cue.transition,
        startFrame,
        startSec,
        fadeMs: cue.transition === 'hard_drop' ? SYNC_OFFSETS_MS.MUSIC_HARD_DROP_FADE_MS : cue.fadeMs,
        gainDb: cue.gainDb,
      });
    }

    if (shot.audio?.zeroSfxVacuum) {
      const vacStartSec =
        shot.audio.zeroSfxTailSec !== undefined
          ? Math.max(startSec, endSec - shot.audio.zeroSfxTailSec)
          : startSec;
      zeroSfxVacuumSpans.push({
        shotId: shot.id,
        startSec: vacStartSec,
        endSec,
      });
    }

    if (shot.audio?.sfx) {
      for (const sfx of shot.audio.sfx) {
        const anchor = getAnchorOrThrow(anchors, sfx.triggerAnchorId, `${shot.id}.audio.sfx(${sfx.id})`);
        const triggerFrame = Math.max(0, secToFrames(anchor.startSec + sfx.offsetMs / 1000, fps));
        const triggerSec = framesToSec(triggerFrame, fps);
        const mutedByVacuum = zeroSfxVacuumSpans.some(
          (v) => triggerSec >= v.startSec && triggerSec <= v.endSec
        );
        sfxEvents.push({
          shotId: shot.id,
          id: sfx.id,
          triggerAnchorId: sfx.triggerAnchorId,
          triggerFrame,
          triggerSec,
          gainDb: sfx.gainDb,
          mutedByVacuum,
        });
      }
    }

    ambienceSpans.push({
      shotId: shot.id,
      mood: stageState.ambienceMood,
      startSec,
      endSec,
    });

    const compiledIllustratedScene = shot.illustratedScene
      ? {
          imagePublicPath: shot.illustratedScene.imagePublicPath,
          imageBPublicPath: shot.illustratedScene.imageBPublicPath,
          swapLocalFrame: resolveLocalFrame(
            shot.illustratedScene.swapAnchorId,
            shot.illustratedScene.swapOffsetMs,
            `${shot.id}.illustratedScene.swapAnchorId`
          ),
          swapFlashHex: shot.illustratedScene.swapFlashHex,
          swapFlashFrames: shot.illustratedScene.swapFlashFrames,
          swapShakeIntensity: shot.illustratedScene.swapShakeIntensity,
          swapShakeDurationFrames: minFrames(shot.illustratedScene.swapShakeDurationMs, fps, 2),
          vfxPresets: shot.illustratedScene.vfxPresets,
          vignetteOpacity: shot.illustratedScene.vignetteOpacity,
          cameraMotion: shot.illustratedScene.cameraMotion
            ? {
                ...shot.illustratedScene.cameraMotion,
                shakeLocalFrame: resolveLocalFrame(
                  shot.illustratedScene.cameraMotion.shakeTriggerAnchorId,
                  0,
                  `${shot.id}.illustratedScene.cameraMotion.shake`
                ),
                shakeDurationFrames: minFrames(shot.illustratedScene.cameraMotion.shakeDurationMs, fps, 2),
                punchLocalFrame: resolveLocalFrame(
                  shot.illustratedScene.cameraMotion.punchTriggerAnchorId,
                  0,
                  `${shot.id}.illustratedScene.cameraMotion.punch`
                ),
              }
            : undefined,
        }
      : undefined;

    const compiledParallaxStage = shot.parallaxStage
      ? {
          backdropPublicPath: shot.parallaxStage.backdropPublicPath,
          backdropDepth: shot.parallaxStage.backdropDepth,
          foregroundSilhouette: shot.parallaxStage.foregroundSilhouette,
          foregroundDepth: shot.parallaxStage.foregroundDepth,
          calibration: shot.parallaxStage.calibration,
          lighting: shot.parallaxStage.lighting,
          puppets: shot.parallaxStage.puppets.map((p) => ({
            id: p.id,
            rig: p.rig,
            facePreset: p.facePreset,
            pos: p.pos,
            scale: p.scale,
            ageScale: p.ageScale,
            facing: p.facing,
            initialExpression: p.initialExpression,
            initialLookTarget: p.initialLookTarget,
            initialArmLDeg: p.initialArmLDeg,
            initialArmRDeg: p.initialArmRDeg,
            initialHeadTiltDeg: p.initialHeadTiltDeg,
            shiverAmp: p.shiverAmp,
            walkOnEntry: p.walkOnEntry
              ? {
                  fromPos: p.walkOnEntry.fromPos,
                  toPos: p.walkOnEntry.toPos,
                  durationFrames: minFrames(p.walkOnEntry.durationMs, fps, 2),
                }
              : undefined,
            carriedProp: p.carriedProp,
            scarOverlay: p.scarOverlay,
            arcaneHands: p.arcaneHands,
            seed: p.seed,
            cues: p.cues.map((c) => {
              const a = getAnchorOrThrow(anchors, c.triggerAnchorId, `${shot.id}.parallaxStage.puppet(${p.id}).cue`);
              const triggerFrame = secToFrames(a.startSec + c.offsetMs / 1000, fps);
              return {
                triggerAnchorId: c.triggerAnchorId,
                triggerFrame,
                localFrame: Math.max(0, triggerFrame - startFrame),
                expression: c.expression,
                lookTarget: c.lookTarget,
                armLDeg: c.armLDeg,
                armRDeg: c.armRDeg,
                armGestureDurationFrames: minFrames(c.armGestureDurationMs, fps, 2),
                headTiltDeg: c.headTiltDeg,
                walkTo: c.walkTo
                  ? {
                      pos: c.walkTo.pos,
                      durationFrames: minFrames(c.walkTo.durationMs, fps, 2),
                    }
                  : undefined,
              };
            }),
          })),
          vfxPresets: shot.parallaxStage.vfxPresets,
          vignetteOpacity: shot.parallaxStage.vignetteOpacity,
          cameraMotion: shot.parallaxStage.cameraMotion
            ? {
                ...shot.parallaxStage.cameraMotion,
                shakeLocalFrame: resolveLocalFrame(
                  shot.parallaxStage.cameraMotion.shakeTriggerAnchorId,
                  0,
                  `${shot.id}.parallaxStage.cameraMotion.shake`
                ),
                shakeDurationFrames: minFrames(shot.parallaxStage.cameraMotion.shakeDurationMs, fps, 2),
                punchLocalFrame: resolveLocalFrame(
                  shot.parallaxStage.cameraMotion.punchTriggerAnchorId,
                  0,
                  `${shot.id}.parallaxStage.cameraMotion.punch`
                ),
              }
            : undefined,
        }
      : undefined;

    compiledShots.push({
      id: shot.id,
      archetype: shot.archetype,
      spokenClause: shot.spokenClause,
      startAnchorId: shot.sync.startAnchorId,
      cutRule: shot.sync.cutRule,
      transitionIn: shot.sync.transitionIn,
      startFrame,
      endFrame,
      durationFrames,
      startSec,
      endSec,
      setId: shot.stage.setId,
      setKind: compiledParallaxStage
        ? 'parallax_25d'
        : compiledIllustratedScene
          ? 'illustrated_25d'
          : setSpec.kind,
      stateName: shot.stage.state,
      backdropLuminance: stageState.backdropLuminance,
      stageState,
      illustratedScene: compiledIllustratedScene,
      parallaxStage: compiledParallaxStage,
      cameraPresetName: shot.stage.cameraPreset,
      camera,
      cameraMotion,
      headsetGlintLocalFrame: resolveLocalFrame(
        shot.stage.headsetGlintAnchorId,
        0,
        `${shot.id}.stage.headsetGlintAnchorId`
      ),
      leverPullLocalFrame: resolveLocalFrame(
        shot.stage.leverPullAnchorId,
        0,
        `${shot.id}.stage.leverPullAnchorId`
      ),
      emeraldSurgeLocalFrame: resolveLocalFrame(
        shot.stage.emeraldSurgeAnchorId,
        0,
        `${shot.id}.stage.emeraldSurgeAnchorId`
      ),
      actors: compiledActors,
      shotProps: compiledShotProps,
      vfx: compiledVfx,
      overlay: compiledOverlay,
      worldStateAfter: shot.worldStateAfter,
      literalChecklist: shot.literalChecklist,
    });
  }

  // Preflight QA warnings
  for (const s of compiledShots) {
    if (s.durationFrames < minShotFrames) {
      preflightWarnings.push(`Shot ${s.id} duration (${s.durationFrames}f) below floor (${minShotFrames}f).`);
    }
    if (s.overlay?.kind === 'intro_callout') {
      const expectedInk = s.backdropLuminance === 'light' ? '#111111' : '#FFFFFF';
      if (s.overlay.inkHex !== expectedInk) {
        preflightWarnings.push(
          `Shot ${s.id} callout ink ${s.overlay.inkHex} differs from luminance default ${expectedInk}.`
        );
      }
    }
  }

  const timeline: CompiledTimeline = CompiledTimelineSchema.parse({
    schemaVersion: '2.0.0',
    episodeId: episode.id,
    title: episode.title,
    fps,
    width: episode.resolution.width,
    height: episode.resolution.height,
    totalFrames,
    totalDurationSec: Number(framesToSec(totalFrames, fps).toFixed(4)),
    narration: {
      cleanText: parsed.cleanText,
      providerMode: synth.providerMode,
      rawWavPath: synth.rawWavPath,
      cappedWavPath,
      words,
      anchors,
      silenceCapReport: capped.report,
    },
    props: episode.props,
    cast: episode.cast,
    worldStateLedger: episode.worldStateLedger,
    shots: compiledShots,
    audioPlan: {
      musicCueDefs: episode.musicCues,
      musicCues,
      sfxEvents,
      ambienceSpans,
      zeroSfxVacuumSpans,
    },
    preflightWarnings,
  });

  // 7. Hard Compile-Time Literal Binding, 3D Frustum/Overlap & World-State Continuity Gate
  const validation = validateCompiledTimelineLiteralAccuracy(timeline, episode);
  for (const w of validation.warnings) {
    timeline.preflightWarnings.push(`[${w.shotId}] ${w.code}: ${w.message}`);
  }
  if (!validation.ok && !opts.allowValidationErrors) {
    throw new LiteralValidationError(validation);
  }

  return timeline;
}
