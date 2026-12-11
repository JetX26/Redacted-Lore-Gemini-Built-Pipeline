import { z } from 'zod';
import {
  AmbienceMoodSchema,
  BackdropLuminanceSchema,
  CameraMotionSpecSchema,
  CameraPresetSchema,
  CharacterRigSpecSchema,
  DEFAULT_FPS,
  EpisodeMusicCueDefSchema,
  FpsSchema,
  IllustratedCameraMotionSchema,
  IllustratedVfxPresetSchema,
  LiteralChecklistSchema,
  ParallaxLightingTintSchema,
  PropAssetSpecSchema,
  PropBehaviorTypeSchema,
  Puppet25DExpressionSchema,
  Puppet25DFacePresetSchema,
  Puppet25DLookTargetSchema,
  Puppet25DRigSchema,
  PuppetPoseSchema,
  SfxIdSchema,
  SpatialSlotNameSchema,
  StageCalibrationSpecSchema,
  StageSetStateSchema,
  Vec3Schema,
  WorldStateSnapshotSchema,
} from './episode';

export const WordTokenSchema = z.object({
  index: z.number().int().nonnegative(),
  word: z.string(),
  charStart: z.number().int().nonnegative(),
  charEnd: z.number().int().nonnegative(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  peakSec: z.number().nonnegative(),
});
export type WordToken = z.infer<typeof WordTokenSchema>;

export const ResolvedAnchorSchema = z.object({
  id: z.string(),
  charIndex: z.number().int().nonnegative(),
  wordIndex: z.number().int().nonnegative(),
  word: z.string(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  peakSec: z.number().nonnegative(),
  prevWordEndSec: z.number().nonnegative().nullable(),
  leadingGapSec: z.number().nonnegative(),
});
export type ResolvedAnchor = z.infer<typeof ResolvedAnchorSchema>;

export const CompiledActorActionSchema = z.object({
  triggerAnchorId: z.string(),
  triggerFrame: z.number().int(),
  localFrame: z.number().int(),
  patchPose: PuppetPoseSchema.partial().optional(),
  swapVariant: z.string().optional(),
  walkTo: z
    .object({
      pos: Vec3Schema,
      durationFrames: z.number().int().positive(),
    })
    .optional(),
  leverPull: z.boolean().optional(),
  carryProp: z.enum(['none', 'packed_box']).optional(),
});
export type CompiledActorAction = z.infer<typeof CompiledActorActionSchema>;

export const CompiledActorSchema = z.object({
  characterId: z.string(),
  variant: z.string(),
  slot: SpatialSlotNameSchema.optional(),
  pos: Vec3Schema,
  facing: z.enum(['front', 'left', 'right', 'back']),
  initialPose: PuppetPoseSchema,
  initialCarryProp: z.enum(['none', 'packed_box']),
  walkOnEntry: z
    .object({
      fromPos: Vec3Schema,
      toPos: Vec3Schema,
      durationFrames: z.number().int().positive(),
    })
    .optional(),
  actions: z.array(CompiledActorActionSchema),
});
export type CompiledActor = z.infer<typeof CompiledActorSchema>;

export const CompiledShotPropBehaviorSchema = z.object({
  type: PropBehaviorTypeSchema,
  triggerAnchorId: z.string(),
  triggerFrame: z.number().int(),
  localFrame: z.number().int(),
  durationFrames: z.number().int().positive(),
  targetSlot: SpatialSlotNameSchema.optional(),
  targetPos: Vec3Schema.optional(),
  targetActorId: z.string().optional(),
});
export type CompiledShotPropBehavior = z.infer<typeof CompiledShotPropBehaviorSchema>;

export const CompiledShotPropSchema = z.object({
  id: z.string(),
  propId: z.string(),
  slot: SpatialSlotNameSchema,
  attachActorId: z.string().optional(),
  pos: Vec3Schema,
  rotation: Vec3Schema,
  scale: z.number().positive(),
  initiallyVisible: z.boolean(),
  emissiveHex: z.string().optional(),
  rimGlow: z.boolean().optional(),
  rimColorHex: z.string().optional(),
  behaviors: z.array(CompiledShotPropBehaviorSchema),
});
export type CompiledShotProp = z.infer<typeof CompiledShotPropSchema>;

export const CompiledVfxEventSchema = z.object({
  id: z.string(),
  preset: z.enum([
    'copper_glint',
    'emerald_flare',
    'starburst',
    'flash_1f',
    'smoke_dust_burst',
    'lightning_arc',
    'poof_swap',
  ]),
  triggerAnchorId: z.string(),
  triggerFrame: z.number().int(),
  localFrame: z.number().int(),
  durationFrames: z.number().int().positive(),
  colorHex: z.string().optional(),
  pos: Vec3Schema,
  scale: z.number().positive(),
});
export type CompiledVfxEvent = z.infer<typeof CompiledVfxEventSchema>;

export const CompiledOverlaySchema = z.union([
  z.object({
    kind: z.literal('intro_callout'),
    targetActorId: z.string(),
    text: z.string(),
    side: z.enum(['left', 'right']),
    inkHex: z.enum(['#111111', '#FFFFFF']),
    anchorScreenPos: z.tuple([z.number(), z.number()]).optional(),
    triggerFrame: z.number().int(),
    localTriggerFrame: z.number().int(),
  }),
  z.object({
    kind: z.literal('broadcast_hud'),
    channelLabel: z.string(),
    badgeText: z.string(),
    headline: z.string(),
    subheadline: z.string().optional(),
    ticker: z.string().optional(),
    accentHex: z.string(),
    fullScreenBackdrop: z.boolean(),
    triggerFrame: z.number().int(),
    localTriggerFrame: z.number().int(),
  }),
  z.object({
    kind: z.literal('diegetic_sign'),
    style: z.enum(['street_sign', 'brass_plaque', 'caution_banner', 'neon_marquee']),
    title: z.string(),
    subtitle: z.string().optional(),
    position: z.enum(['top_left', 'top_right', 'bottom_left', 'bottom_center', 'top_center']),
    accentHex: z.string().optional(),
    triggerFrame: z.number().int(),
    localTriggerFrame: z.number().int(),
  }),
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('parchment'),
    title: z.string(),
    circleLocalFrames: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
    circleDurationFrames: z.number().int().positive(),
    punchInLocalFrame: z.number().int(),
    punchInScale: z.number(),
  }),
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('diploma'),
    institution: z.string(),
    degreeTop: z.string(),
    degreeBottom: z.string(),
    recipient: z.string(),
    deanSignature: z.string(),
    stampText: z.string(),
    stampAngleDeg: z.number(),
    stampLocalFrame: z.number().int(),
    stampDownFrames: z.number().int().positive(),
    stampDwellFrames: z.number().int().positive(),
    stampRetractFrames: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('generic'),
    docStyle: z.enum(['dossier', 'passport', 'newspaper', 'warrant', 'field_note']),
    header: z.string(),
    title: z.string(),
    subtitle: z.string().optional(),
    fields: z.array(
      z.object({
        label: z.string(),
        value: z.string(),
        highlightLocalFrame: z.number().int().optional(),
      })
    ),
    stampText: z.string().optional(),
    stampColorHex: z.string(),
    stampAngleDeg: z.number(),
    stampLocalFrame: z.number().int().optional(),
    stampDownFrames: z.number().int().positive(),
    stampDwellFrames: z.number().int().positive(),
    stampRetractFrames: z.number().int().positive(),
    backdropHex: z.string(),
  }),
]);
export type CompiledOverlay = z.infer<typeof CompiledOverlaySchema>;

export const CompiledMusicCueSchema = z.object({
  shotId: z.string(),
  mood: z.string().min(1),
  trackId: z.string(),
  transition: z.enum(['crossfade', 'hard_drop', 'start']),
  startFrame: z.number().int().nonnegative(),
  startSec: z.number().nonnegative(),
  fadeMs: z.number().nonnegative(),
  gainDb: z.number(),
});
export type CompiledMusicCue = z.infer<typeof CompiledMusicCueSchema>;

export const CompiledSfxEventSchema = z.object({
  shotId: z.string(),
  id: SfxIdSchema,
  triggerAnchorId: z.string(),
  triggerFrame: z.number().int().nonnegative(),
  triggerSec: z.number().nonnegative(),
  gainDb: z.number(),
  mutedByVacuum: z.boolean().default(false),
});
export type CompiledSfxEvent = z.infer<typeof CompiledSfxEventSchema>;

export const CompiledAmbienceSpanSchema = z.object({
  shotId: z.string(),
  mood: AmbienceMoodSchema,
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
});
export type CompiledAmbienceSpan = z.infer<typeof CompiledAmbienceSpanSchema>;

export const CompiledIllustratedSceneSchema = z.object({
  imagePublicPath: z.string().min(1),
  imageBPublicPath: z.string().optional(),
  swapLocalFrame: z.number().int().optional(),
  swapFlashHex: z.string().optional(),
  swapFlashFrames: z.number().int().min(0).max(4).default(1),
  swapShakeIntensity: z.number().min(0).default(0),
  swapShakeDurationFrames: z.number().int().positive().optional(),
  vfxPresets: z.array(IllustratedVfxPresetSchema).default([]),
  vignetteOpacity: z.number().min(0).max(0.85).default(0.25),
  cameraMotion: IllustratedCameraMotionSchema.extend({
    shakeLocalFrame: z.number().int().optional(),
    shakeDurationFrames: z.number().int().positive().optional(),
    punchLocalFrame: z.number().int().optional(),
  }).optional(),
});
export type CompiledIllustratedScene = z.infer<typeof CompiledIllustratedSceneSchema>;

export const CompiledPuppet25DCueSchema = z.object({
  triggerAnchorId: z.string(),
  triggerFrame: z.number().int(),
  localFrame: z.number().int(),
  expression: Puppet25DExpressionSchema.optional(),
  lookTarget: Puppet25DLookTargetSchema.optional(),
  armLDeg: z.number().optional(),
  armRDeg: z.number().optional(),
  armGestureDurationFrames: z.number().int().positive(),
  headTiltDeg: z.number().optional(),
  walkTo: z
    .object({
      pos: z.tuple([z.number(), z.number()]),
      durationFrames: z.number().int().positive(),
    })
    .optional(),
});
export type CompiledPuppet25DCue = z.infer<typeof CompiledPuppet25DCueSchema>;

export const CompiledPuppet25DActorSchema = z.object({
  id: z.string(),
  rig: Puppet25DRigSchema,
  facePreset: Puppet25DFacePresetSchema,
  pos: z.tuple([z.number(), z.number()]),
  scale: z.number().positive(),
  ageScale: z.number().positive().optional(),
  facing: z.enum(['front', 'left', 'right']),
  initialExpression: Puppet25DExpressionSchema,
  initialLookTarget: Puppet25DLookTargetSchema,
  initialArmLDeg: z.number(),
  initialArmRDeg: z.number(),
  initialHeadTiltDeg: z.number(),
  shiverAmp: z.number().min(0),
  walkOnEntry: z
    .object({
      fromPos: z.tuple([z.number(), z.number()]),
      toPos: z.tuple([z.number(), z.number()]),
      durationFrames: z.number().int().positive(),
    })
    .optional(),
  carriedProp: z
    .object({
      publicPath: z.string().min(1),
      width: z.number().positive(),
      height: z.number().positive(),
      offsetX: z.number(),
      offsetY: z.number(),
      attachTo: z.enum(['torso', 'arm_L', 'arm_R']).default('torso'),
    })
    .optional(),
  scarOverlay: z.boolean(),
  arcaneHands: z.boolean(),
  seed: z.number(),
  cues: z.array(CompiledPuppet25DCueSchema),
});
export type CompiledPuppet25DActor = z.infer<typeof CompiledPuppet25DActorSchema>;

export const CompiledParallaxStage25DSchema = z.object({
  backdropPublicPath: z.string().min(1),
  backdropDepth: z.number(),
  foregroundSilhouette: z.enum(['none', 'pine_trees_snow', 'stone_columns', 'dusk_branches']),
  foregroundDepth: z.number(),
  calibration: StageCalibrationSpecSchema.optional(),
  lighting: ParallaxLightingTintSchema,
  puppets: z.array(CompiledPuppet25DActorSchema).min(1),
  vfxPresets: z.array(IllustratedVfxPresetSchema).default([]),
  vignetteOpacity: z.number().min(0).max(0.85).default(0.26),
  cameraMotion: IllustratedCameraMotionSchema.extend({
    shakeLocalFrame: z.number().int().optional(),
    shakeDurationFrames: z.number().int().positive().optional(),
    punchLocalFrame: z.number().int().optional(),
  }).optional(),
});
export type CompiledParallaxStage25D = z.infer<typeof CompiledParallaxStage25DSchema>;

export const CompiledShotSchema = z.object({
  id: z.string(),
  archetype: z.enum(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10']),
  spokenClause: z.string().optional(),
  startAnchorId: z.string(),
  cutRule: z.enum(['EXACT', 'CUT_STD', 'CUT_LEAD', 'CUT_PRELAP']),
  transitionIn: z.enum(['hard_cut', 'dissolve_6f', 'match_cut', 'axial_punch', 'whiteout']),
  startFrame: z.number().int().nonnegative(),
  endFrame: z.number().int().positive(),
  durationFrames: z.number().int().positive(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  setId: z.string(),
  setKind: z.enum(['procedural_r3f', '2d_document', 'illustrated_25d', 'parallax_25d']),
  stateName: z.string(),
  backdropLuminance: BackdropLuminanceSchema,
  stageState: StageSetStateSchema,
  illustratedScene: CompiledIllustratedSceneSchema.optional(),
  parallaxStage: CompiledParallaxStage25DSchema.optional(),
  cameraPresetName: z.string(),
  camera: CameraPresetSchema,
  cameraMotion: CameraMotionSpecSchema.extend({
    shakeLocalFrame: z.number().int().optional(),
    shakeDurationFrames: z.number().int().positive().optional(),
    punchLocalFrame: z.number().int().optional(),
  }).optional(),
  headsetGlintLocalFrame: z.number().int().optional(),
  leverPullLocalFrame: z.number().int().optional(),
  emeraldSurgeLocalFrame: z.number().int().optional(),
  actors: z.array(CompiledActorSchema),
  shotProps: z.array(CompiledShotPropSchema).default([]),
  vfx: z.array(CompiledVfxEventSchema),
  overlay: CompiledOverlaySchema.optional(),
  worldStateAfter: WorldStateSnapshotSchema.optional(),
  literalChecklist: LiteralChecklistSchema,
});
export type CompiledShot = z.infer<typeof CompiledShotSchema>;

export const SilenceCapReportSchema = z.object({
  sampleRate: z.number().int(),
  originalSamples: z.number().int(),
  cappedSamples: z.number().int(),
  originalDurationSec: z.number(),
  cappedDurationSec: z.number(),
  totalTrimmedSamples: z.number().int(),
  totalTrimmedMs: z.number(),
  edits: z.array(
    z.object({
      gapIndex: z.number().int(),
      origGapStartSample: z.number().int(),
      origGapEndSample: z.number().int(),
      origGapMs: z.number(),
      keptGapMs: z.number(),
      trimmedSamples: z.number().int(),
      releasePadMs: z.number(),
      verifiedFloorDbfs: z.number(),
      crossfadeMs: z.number(),
    })
  ),
});
export type SilenceCapReport = z.infer<typeof SilenceCapReportSchema>;

export const CompiledTimelineSchema = z.object({
  schemaVersion: z.literal('2.0.0'),
  episodeId: z.string(),
  title: z.string(),
  fps: FpsSchema.default(DEFAULT_FPS),
  width: z.number().int().default(1920),
  height: z.number().int().default(1080),
  totalFrames: z.number().int().positive(),
  totalDurationSec: z.number().positive(),
  narration: z.object({
    cleanText: z.string(),
    providerMode: z.enum(['elevenlabs_live', 'local_synth_cached', 'local_synth_generated']),
    rawWavPath: z.string(),
    cappedWavPath: z.string(),
    words: z.array(WordTokenSchema),
    anchors: z.record(z.string(), ResolvedAnchorSchema),
    silenceCapReport: SilenceCapReportSchema,
  }),
  props: z.record(z.string(), PropAssetSpecSchema),
  cast: z.record(z.string(), CharacterRigSpecSchema),
  worldStateLedger: z.array(WorldStateSnapshotSchema).optional(),
  shots: z.array(CompiledShotSchema),
  audioPlan: z.object({
    musicCueDefs: z.array(EpisodeMusicCueDefSchema).optional(),
    musicCues: z.array(CompiledMusicCueSchema),
    sfxEvents: z.array(CompiledSfxEventSchema),
    ambienceSpans: z.array(CompiledAmbienceSpanSchema),
    zeroSfxVacuumSpans: z.array(
      z.object({
        shotId: z.string(),
        startSec: z.number().nonnegative(),
        endSec: z.number().nonnegative(),
      })
    ),
  }),
  preflightWarnings: z.array(z.string()),
});
export type CompiledTimeline = z.infer<typeof CompiledTimelineSchema>;
