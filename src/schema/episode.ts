import { z } from 'zod';
import {
  DEFAULT_FPS,
  MOTION_TOKENS_MS,
  SYNC_OFFSETS_MS,
  framesToMs,
  framesToSec,
  minFrames,
  msToFrames,
  secToFrames,
} from './timing';

export {
  DEFAULT_FPS,
  MOTION_TOKENS_MS,
  SYNC_OFFSETS_MS,
  framesToMs,
  framesToSec,
  minFrames,
  msToFrames,
  secToFrames,
};

export const FpsSchema = z.union([z.literal(24), z.literal(30)]).default(DEFAULT_FPS);
export type FPS = z.infer<typeof FpsSchema>;

export const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3Schema>;

export const BackdropLuminanceSchema = z.enum(['light', 'dark']);
export type BackdropLuminance = z.infer<typeof BackdropLuminanceSchema>;

export const SpatialSlotNameSchema = z.enum([
  'actor_left',
  'actor_center',
  'actor_right',
  'doorway',
  'desk_surface',
  'floor_front',
  'wall_focus',
  'hand_prop_R',
  'window_vista',
]);
export type SpatialSlotName = z.infer<typeof SpatialSlotNameSchema>;

export const StageSlotSpecSchema = z.object({
  pos: Vec3Schema,
  rotation: Vec3Schema.optional(),
  defaultScale: z.number().positive().default(1),
  defaultFacing: z.enum(['front', 'left', 'right', 'back']).optional(),
  mountType: z.enum(['world', 'actor_hand_R']).default('world'),
});
export type StageSlotSpec = z.infer<typeof StageSlotSpecSchema>;

export const PuppetPoseSchema = z.object({
  eyes: z.enum(['normal', 'wide', 'half_lidded', 'closed_happy', 'closed_sad', 'wink', 'angry_squint']),
  brows: z.enum(['neutral', 'angry', 'sad', 'worried', 'raised', 'smug_asym']),
  mouth: z.enum(['neutral', 'smile', 'grin', 'frown', 'open_gasp', 'gritted', 'shout']),
  armL: z.enum([
    'rest',
    'raised',
    'point',
    'point_up',
    'cross',
    'chin',
    'heart',
    'wave',
    'magic_palm',
    'fling_door',
    'pull_lever',
    'hold_box',
  ]),
  armR: z.enum([
    'rest',
    'raised',
    'point',
    'point_up',
    'cross',
    'chin',
    'heart',
    'wave',
    'magic_palm',
    'fling_door',
    'pull_lever',
    'hold_box',
  ]),
  headTiltDeg: z.number().optional(),
  lookTarget: z.enum(['camera', 'left', 'right', 'prop', 'down']).optional(),
});
export type PuppetPose = z.infer<typeof PuppetPoseSchema>;

export const CharacterVariantSpecSchema = z.object({
  scale: z.number().positive().default(1),
  palette: z.object({
    skin: z.string(),
    hair: z.string(),
    primary: z.string(),
    secondary: z.string(),
    trousers: z.string().default('#37424F'),
    shoes: z.string().default('#262B31'),
    accent: z.string().optional(),
  }),
  outfitStyle: z.enum(['open_jacket', 'dress_shirt_tie', 'armored_cloak']),
  hairStyle: z.enum(['victor_swept', 'reed_parted', 'singed_tousled', 'hooded_cloak', 'long_wavy']),
  steelMask: z.boolean().optional(),
  scarOverlay: z.enum(['none', 'thin', 'severe']).default('none'),
  sootOverlay: z.boolean().default(false),
});
export type CharacterVariantSpec = z.infer<typeof CharacterVariantSpecSchema>;

export const CharacterRigSpecSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  powerColorHex: z.string().optional(),
  variants: z.record(z.string(), CharacterVariantSpecSchema),
});
export type CharacterRigSpec = z.infer<typeof CharacterRigSpecSchema>;

export const AmbienceMoodSchema = z.enum([
  'dorm_day',
  'coil_surge',
  'aftermath_breeze',
  'street_wind',
  'office_hum',
  'outdoor_breeze',
  'mind_drone',
]);
export type AmbienceMood = z.infer<typeof AmbienceMoodSchema>;

export const StageSetStateSchema = z.object({
  backdropLuminance: BackdropLuminanceSchema,
  skyHex: z.tuple([z.string(), z.string()]),
  wallTintHex: z.string().default('#C8C0AE'),
  ambientIntensity: z.number().min(0),
  keyLightHex: z.string(),
  keyLightIntensity: z.number().min(0).default(1.4),
  keyLightPos: Vec3Schema,
  lampIntensity: z.number().min(0).default(1.2),
  emeraldCoilIntensity: z.number().min(0).default(0),
  godRayOpacity: z.number().min(0).max(1).default(0.18),
  visibleGroups: z.array(z.string()),
  hiddenGroups: z.array(z.string()).default([]),
  weather: z.enum(['none', 'dust_motes', 'sparks', 'ash', 'snow', 'rain']).default('dust_motes'),
  ambienceMood: AmbienceMoodSchema.default('dorm_day'),
});
export type StageSetState = z.infer<typeof StageSetStateSchema>;

export const CameraPresetSchema = z.object({
  pos: Vec3Schema,
  lookAt: Vec3Schema,
  fov: z.number().min(15).max(85).default(36),
  framesSlots: z.array(SpatialSlotNameSchema).optional(),
});
export type CameraPreset = z.infer<typeof CameraPresetSchema>;

export const StageSetSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['procedural_r3f', '2d_document', 'illustrated_25d', 'parallax_25d']),
  states: z.record(z.string(), StageSetStateSchema),
  cameras: z.record(z.string(), CameraPresetSchema),
  slots: z.record(SpatialSlotNameSchema, StageSlotSpecSchema).optional(),
  baseProps: z.array(z.string()).optional(),
  groupProps: z.record(z.string(), z.array(z.string())).optional(),
});
export type StageSetSpec = z.infer<typeof StageSetSpecSchema>;

/**
 * Strict literal-first QA checklist enforcing Law 5 (no off-script visual filler).
 */
export const LiteralChecklistSchema = z.object({
  requiredEntities: z.array(z.string().min(1)),
  requiredProps: z.array(z.string().min(1)),
  requiredAction: z.string().min(1),
  forbiddenDetails: z.array(z.string().min(1)),
});
export type LiteralChecklist = z.infer<typeof LiteralChecklistSchema>;

export const AnchorIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, 'Anchor IDs must be lowercase alphanumeric/underscore identifiers');

export const ActorActionSpecSchema = z.object({
  triggerAnchorId: AnchorIdSchema,
  offsetMs: z.number().default(0),
  patchPose: PuppetPoseSchema.partial().optional(),
  swapVariant: z.string().optional(),
  walkTo: z
    .object({
      pos: Vec3Schema.optional(),
      toSlot: SpatialSlotNameSchema.optional(),
      durationMs: z.number().positive(),
    })
    .refine((v) => v.pos !== undefined || v.toSlot !== undefined, 'walkTo requires either pos or toSlot')
    .optional(),
  leverPull: z.boolean().optional(),
  carryProp: z.enum(['none', 'packed_box']).optional(),
});
export type ActorActionSpec = z.infer<typeof ActorActionSpecSchema>;

export const ShotActorSpecSchema = z
  .object({
    characterId: z.string().min(1),
    variant: z.string().min(1),
    slot: SpatialSlotNameSchema.optional(),
    pos: Vec3Schema.optional(),
    facing: z.enum(['front', 'left', 'right', 'back']).default('front'),
    initialPose: PuppetPoseSchema,
    initialCarryProp: z.enum(['none', 'packed_box']).default('none'),
    walkOnEntry: z
      .object({
        fromPos: Vec3Schema.optional(),
        toPos: Vec3Schema.optional(),
        fromSlot: SpatialSlotNameSchema.optional(),
        toSlot: SpatialSlotNameSchema.optional(),
        durationMs: z.number().positive(),
      })
      .refine(
        (v) =>
          (v.fromPos !== undefined || v.fromSlot !== undefined) &&
          (v.toPos !== undefined || v.toSlot !== undefined),
        'walkOnEntry requires fromPos/fromSlot and toPos/toSlot'
      )
      .optional(),
    actions: z.array(ActorActionSpecSchema).default([]),
  })
  .refine((v) => v.pos !== undefined || v.slot !== undefined, 'ShotActorSpec requires either pos or slot');
export type ShotActorSpec = z.infer<typeof ShotActorSpecSchema>;

export const PropBehaviorTypeSchema = z.enum([
  'appear',
  'glint',
  'move_to_slot',
  'drop_and_roll',
  'levitate',
  'vanish',
]);
export type PropBehaviorType = z.infer<typeof PropBehaviorTypeSchema>;

export const ShotPropBehaviorSpecSchema = z.object({
  type: PropBehaviorTypeSchema,
  triggerAnchorId: AnchorIdSchema,
  offsetMs: z.number().default(0),
  durationMs: z.number().positive().default(420),
  targetSlot: SpatialSlotNameSchema.optional(),
  targetPos: Vec3Schema.optional(),
  targetActorId: z.string().optional(),
});
export type ShotPropBehaviorSpec = z.infer<typeof ShotPropBehaviorSpecSchema>;

export const ShotPropSpecSchema = z.object({
  id: z.string().optional(),
  propId: z.string().min(1),
  slot: SpatialSlotNameSchema,
  attachActorId: z.string().optional(),
  posOverride: Vec3Schema.optional(),
  offset: Vec3Schema.optional(),
  rotation: Vec3Schema.optional(),
  scale: z.number().positive().default(1),
  initiallyVisible: z.boolean().default(true),
  emissiveHex: z.string().optional(),
  rimGlow: z.boolean().optional(),
  rimColorHex: z.string().optional(),
  behaviors: z.array(ShotPropBehaviorSpecSchema).default([]),
});
export type ShotPropSpec = z.infer<typeof ShotPropSpecSchema>;

export const VfxEventSpecSchema = z.object({
  id: z.string().optional(),
  preset: z.enum([
    'copper_glint',
    'emerald_flare',
    'starburst',
    'flash_1f',
    'smoke_dust_burst',
    'lightning_arc',
    'poof_swap',
  ]),
  triggerAnchorId: AnchorIdSchema,
  offsetMs: z.number().default(0),
  durationMs: z.number().positive().default(500),
  colorHex: z.string().optional(),
  slot: SpatialSlotNameSchema.optional(),
  pos: Vec3Schema.optional(),
  scale: z.number().positive().default(1),
});
export type VfxEventSpec = z.infer<typeof VfxEventSpecSchema>;

export const IntroCalloutOverlaySchema = z.object({
  kind: z.literal('intro_callout'),
  targetActorId: z.string().min(1),
  text: z
    .string()
    .min(1)
    .refine((v) => v === v.toLowerCase(), 'T3 intro callout text must be strictly lowercase'),
  side: z.enum(['left', 'right']),
  theme: z.enum(['auto', 'light', 'dark']).default('auto'),
  /** Explicit 1920x1080 screen-space cheek anchor for illustrated_25d shots */
  anchorScreenPos: z.tuple([z.number(), z.number()]).optional(),
  triggerAnchorId: AnchorIdSchema.optional(),
  offsetMs: z.number().default(0),
});

export const BroadcastHudOverlaySchema = z.object({
  kind: z.literal('broadcast_hud'),
  channelLabel: z.string().default('CITY WIRE'),
  badgeText: z.string().default('BREAKING'),
  headline: z.string().min(1),
  subheadline: z.string().optional(),
  ticker: z.string().optional(),
  accentHex: z.string().default('#D63031'),
  fullScreenBackdrop: z.boolean().default(false),
  triggerAnchorId: AnchorIdSchema.optional(),
  offsetMs: z.number().default(0),
});
export type BroadcastHudOverlay = z.infer<typeof BroadcastHudOverlaySchema>;

export const DiegeticSignOverlaySchema = z.object({
  kind: z.literal('diegetic_sign'),
  style: z.enum(['street_sign', 'brass_plaque', 'caution_banner', 'neon_marquee']).default('street_sign'),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  position: z.enum(['top_left', 'top_right', 'bottom_left', 'bottom_center', 'top_center']).default('top_left'),
  accentHex: z.string().optional(),
  triggerAnchorId: AnchorIdSchema.optional(),
  offsetMs: z.number().default(0),
});
export type DiegeticSignOverlay = z.infer<typeof DiegeticSignOverlaySchema>;

export const KineticDocParchmentDataSchema = z.object({
  title: z.string().default('the machine'),
  circleAnchors: z.tuple([AnchorIdSchema, AnchorIdSchema, AnchorIdSchema]),
  punchInDelayMs: z.number().default(240),
  punchInScale: z.number().default(1.18),
});

export const KineticDocDiplomaDataSchema = z.object({
  institution: z.string().default('THE UNIVERSITY'),
  degreeTop: z.string().default('DOCTOR'),
  degreeBottom: z.string().default('OF SCIENCE'),
  recipient: z.string().default('Victor von Doom'),
  deanSignature: z.string().default('H. Albrecht'),
  stampText: z.string().default('EXPELLED'),
  stampAngleDeg: z.number().default(-7),
  stampAnchorId: AnchorIdSchema,
});

export const KineticDocGenericFieldSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  highlightAnchorId: AnchorIdSchema.optional(),
});

export const KineticDocGenericDataSchema = z.object({
  docStyle: z.enum(['dossier', 'passport', 'newspaper', 'warrant', 'field_note']).default('dossier'),
  header: z.string().default('OFFICIAL DISPATCH'),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  fields: z.array(KineticDocGenericFieldSchema).default([]),
  stampText: z.string().optional(),
  stampColorHex: z.string().default('#D63031'),
  stampAngleDeg: z.number().default(-7),
  stampAnchorId: AnchorIdSchema.optional(),
  backdropHex: z.string().default('#252B36'),
});
export type KineticDocGenericData = z.infer<typeof KineticDocGenericDataSchema>;

export const KineticDocOverlaySchema = z.discriminatedUnion('template', [
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('parchment'),
    data: KineticDocParchmentDataSchema,
  }),
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('diploma'),
    data: KineticDocDiplomaDataSchema,
  }),
  z.object({
    kind: z.literal('kinetic_doc'),
    template: z.literal('generic'),
    data: KineticDocGenericDataSchema,
  }),
]);

export const OverlaySpecSchema = z.union([
  IntroCalloutOverlaySchema,
  BroadcastHudOverlaySchema,
  DiegeticSignOverlaySchema,
  KineticDocOverlaySchema,
]);
export type OverlaySpec = z.infer<typeof OverlaySpecSchema>;

export const CameraMotionSpecSchema = z.object({
  type: z.enum(['static', 'push_in', 'pull_out', 'dolly', 'shake', 'axial_punch']),
  amount: z.number().default(0.06),
  dollyDelta: Vec3Schema.optional(),
  easing: z.enum(['linear', 'easeOutQuad', 'dampedShake']).default('linear'),
  shakeTriggerAnchorId: AnchorIdSchema.optional(),
  shakeDurationMs: z.number().default(MOTION_TOKENS_MS.CAM_SHAKE_HIT_MS),
  shakeIntensity: z.number().default(0.22),
  punchTriggerAnchorId: AnchorIdSchema.optional(),
  punchScale: z.number().default(1.14),
});
export type CameraMotionSpec = z.infer<typeof CameraMotionSpecSchema>;

export const MusicCueSpecSchema = z.object({
  mood: z.string().min(1),
  trackId: z.string().min(1),
  transition: z.enum(['crossfade', 'hard_drop', 'start']),
  fadeMs: z.number().nonnegative().default(300),
  gainDb: z.number().default(-19),
});
export type MusicCueSpec = z.infer<typeof MusicCueSpecSchema>;

export const EpisodeMusicCueDefSchema = z.object({
  trackId: z.string().min(1),
  mood: z.string().min(1),
  scenarioPrompt: z.string().min(1),
  model: z.enum(['lyria-3-clip-preview', 'lyria-3-pro-preview']).default('lyria-3-clip-preview'),
  loopCrossfadeMs: z.number().int().min(0).max(5000).default(1200),
});
export type EpisodeMusicCueDef = z.infer<typeof EpisodeMusicCueDefSchema>;

export const SfxIdSchema = z.enum([
  'ui_pop',
  'pen_scratch',
  'cloth_whoosh',
  'lever_clunk',
  'emerald_blast',
  'stamp_thunk',
  'paper_rustle',
  'metal_clink',
  'hiss_canister',
  'door_creak',
  'alarm_chirp',
]);
export type SfxId = z.infer<typeof SfxIdSchema>;

export const SfxEventSpecSchema = z.object({
  id: SfxIdSchema,
  triggerAnchorId: AnchorIdSchema,
  offsetMs: z.number().default(0),
  gainDb: z.number().default(-12),
});
export type SfxEventSpec = z.infer<typeof SfxEventSpecSchema>;

export const WorldCharacterStateSchema = z.object({
  variant: z.string().min(1),
  injuries: z.array(z.string()).default([]),
  locationSetId: z.string().min(1),
  carriedProps: z.array(z.string()).default([]),
});
export type WorldCharacterState = z.infer<typeof WorldCharacterStateSchema>;

export const WorldStateSnapshotSchema = z.object({
  shotId: z.string().min(1),
  timeOfDay: z.enum(['day', 'dusk', 'night', 'timeless']).default('day'),
  activeSetId: z.string().min(1),
  presentActors: z.array(z.string()).optional(),
  characters: z.record(z.string(), WorldCharacterStateSchema).default({}),
  activeProps: z.array(z.string()).default([]),
  persistentFlags: z.array(z.string()).default([]),
});
export type WorldStateSnapshot = z.infer<typeof WorldStateSnapshotSchema>;

export const IllustratedVfxPresetSchema = z.enum([
  'none',
  'snow',
  'embers',
  'cosmic_dust',
  'dust_motes',
  'god_rays',
  'fire_flicker',
  'emerald_sparks',
  'dream_sparkles',
  'throne_hall_fx',
  'arcane_rune_rings',
  'doombot_glints',
  'kingdom_shimmer',
  'doomstadt_lamps',
  'moonlit_clouds',
  'campfire_flame',
  'ritual_circle_pulse',
  'hellfire_turbulence',
  'emerald_lightning',
]);
export type IllustratedVfxPreset = z.infer<typeof IllustratedVfxPresetSchema>;

export const IllustratedCameraMotionSchema = z.object({
  type: z.enum(['static', 'push_in', 'pull_out', 'pan', 'dolly', 'axial_punch', 'shake']).default('push_in'),
  initialScale: z.number().min(1).max(2.2).default(1.0),
  originX: z.number().min(0).max(100).default(50),
  originY: z.number().min(0).max(100).default(50),
  amount: z.number().default(0.06),
  panX: z.number().default(0),
  panY: z.number().default(0),
  easing: z.enum(['linear', 'easeOutQuad', 'easeInOutSine', 'dampedShake']).default('easeOutQuad'),
  shakeTriggerAnchorId: AnchorIdSchema.optional(),
  shakeDurationMs: z.number().default(MOTION_TOKENS_MS.CAM_SHAKE_HIT_MS),
  shakeIntensity: z.number().default(18),
  punchTriggerAnchorId: AnchorIdSchema.optional(),
  punchScale: z.number().default(1.12),
  microBreathing: z.boolean().default(true),
});
export type IllustratedCameraMotion = z.infer<typeof IllustratedCameraMotionSchema>;

export const IllustratedSceneSpecSchema = z.object({
  imagePublicPath: z.string().min(1),
  imageBPublicPath: z.string().optional(),
  swapAnchorId: AnchorIdSchema.optional(),
  swapOffsetMs: z.number().default(0),
  swapFlashHex: z.string().optional(),
  swapFlashFrames: z.number().int().min(0).max(4).default(1),
  swapShakeIntensity: z.number().min(0).default(0),
  swapShakeDurationMs: z.number().positive().default(450),
  vfxPresets: z.array(IllustratedVfxPresetSchema).default([]),
  vignetteOpacity: z.number().min(0).max(0.85).default(0.25),
  cameraMotion: IllustratedCameraMotionSchema.optional(),
});
export type IllustratedSceneSpec = z.infer<typeof IllustratedSceneSpecSchema>;

export const Puppet25DExpressionSchema = z.enum([
  'neutral',
  'smile',
  'frown',
  'angry',
  'worried',
  'gasp',
  'shout',
]);
export type Puppet25DExpression = z.infer<typeof Puppet25DExpressionSchema>;

export const Puppet25DLookTargetSchema = z.enum([
  'camera',
  'left',
  'right',
  'up',
  'down',
  'up_left',
  'up_right',
]);
export type Puppet25DLookTarget = z.infer<typeof Puppet25DLookTargetSchema>;

export const Puppet25DFacePresetSchema = z.enum([
  'victor_child',
  'werner',
  'cynthia',
  'victor_student',
  'armored_doom',
]);
export type Puppet25DFacePreset = z.infer<typeof Puppet25DFacePresetSchema>;

export const Puppet25DPartMetricsSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  publicPath: z.string().min(1),
  opaquePixels: z.number().nonnegative().optional(),
});

export const Puppet25DRigSchema = z.object({
  characterId: z.string().min(1),
  sourceSheet: z.string().optional(),
  publicBasePath: z.string().min(1),
  parts: z.object({
    body_armless: Puppet25DPartMetricsSchema,
    head_blank: Puppet25DPartMetricsSchema,
    arm_L: Puppet25DPartMetricsSchema,
    arm_R: Puppet25DPartMetricsSchema,
  }),
  anchors: z.object({
    bodyFootY: z.number(),
    neck: z.object({ x: z.number(), y: z.number() }),
    shoulderL: z.object({ x: z.number(), y: z.number() }),
    shoulderR: z.object({ x: z.number(), y: z.number() }),
    headPivot: z.object({ x: z.number(), y: z.number() }),
    headScale: z.number().positive(),
    armLPivot: z.object({ x: z.number(), y: z.number() }),
    armRPivot: z.object({ x: z.number(), y: z.number() }),
    armScale: z.number().positive(),
    faceBox: z.object({
      cx: z.number(),
      cy: z.number(),
      width: z.number().positive(),
      height: z.number().positive(),
    }),
  }),
});
export type Puppet25DRigSpec = z.infer<typeof Puppet25DRigSchema>;

export const Puppet25DCueSpecSchema = z.object({
  triggerAnchorId: AnchorIdSchema,
  offsetMs: z.number().default(0),
  expression: Puppet25DExpressionSchema.optional(),
  lookTarget: Puppet25DLookTargetSchema.optional(),
  armLDeg: z.number().optional(),
  armRDeg: z.number().optional(),
  armGestureDurationMs: z.number().positive().default(280),
  headTiltDeg: z.number().optional(),
  walkTo: z
    .object({
      pos: z.tuple([z.number(), z.number()]),
      durationMs: z.number().positive(),
    })
    .optional(),
});
export type Puppet25DCueSpec = z.infer<typeof Puppet25DCueSpecSchema>;

export const PUPPET_AGE_SCALES = {
  child: 0.72,
  adult: 1.0,
  armored: 1.08,
} as const;

export const StageCalibrationSpecSchema = z.object({
  /** Reference ground floor-line Y coordinate in 1920x1080 stage coordinates */
  floorY: z.number().min(200).max(1080),
  /** Target standing crown-to-sole pixel height of a standard 1.0x adult standing at floorY */
  adultHeightPx: z.number().min(120).max(900),
  /** Optional depth perspective scale strength per 100px vertical delta from floorY */
  perspectiveStrength: z.number().min(0).max(0.6).default(0.14),
});
export type StageCalibrationSpec = z.infer<typeof StageCalibrationSpecSchema>;

export const Puppet25DActorSpecSchema = z.object({
  id: z.string().min(1),
  rig: Puppet25DRigSchema,
  facePreset: Puppet25DFacePresetSchema,
  /** Foot-ground position in 1920x1080 stage coordinates */
  pos: z.tuple([z.number(), z.number()]),
  scale: z.number().positive().default(1.0),
  /** Anatomical height class multiplier when stage calibration is active (child=0.72, adult=1.0, armored=1.08) */
  ageScale: z.number().positive().optional(),
  facing: z.enum(['front', 'left', 'right']).default('front'),
  initialExpression: Puppet25DExpressionSchema.default('neutral'),
  initialLookTarget: Puppet25DLookTargetSchema.default('camera'),
  initialArmLDeg: z.number().default(0),
  initialArmRDeg: z.number().default(0),
  initialHeadTiltDeg: z.number().default(0),
  /** Subtle cold-weather shivering amplitude in px (0 = disabled) */
  shiverAmp: z.number().min(0).default(0),
  /** Optional walk-hop on shot entry */
  walkOnEntry: z
    .object({
      fromPos: z.tuple([z.number(), z.number()]),
      toPos: z.tuple([z.number(), z.number()]),
      durationMs: z.number().positive(),
    })
    .optional(),
  /** Optional carried prop attached in front of torso or hanging from a hand (e.g. Werner's wooden medicine box) */
  carriedProp: z
    .object({
      publicPath: z.string().min(1),
      width: z.number().positive(),
      height: z.number().positive(),
      offsetX: z.number().default(0),
      offsetY: z.number().default(0),
      attachTo: z.enum(['torso', 'arm_L', 'arm_R']).default('torso'),
    })
    .optional(),
  scarOverlay: z.boolean().default(false),
  arcaneHands: z.boolean().default(false),
  /** Seed offset for deterministic auto-blink & idle breathing phase */
  seed: z.number().default(1),
  cues: z.array(Puppet25DCueSpecSchema).default([]),
});
export type Puppet25DActorSpec = z.infer<typeof Puppet25DActorSpecSchema>;

export const ParallaxLightingTintSchema = z.object({
  /** Scene ambient brightness multiplier (e.g. 0.86 for moonlight, 1.0 for daylight) */
  brightness: z.number().min(0.4).max(1.5).default(0.92),
  contrast: z.number().min(0.6).max(1.5).default(1.04),
  saturate: z.number().min(0.4).max(1.6).default(0.92),
  /** Soft multiplicative ambient wash matching set palette */
  ambientHex: z.string().default('#5B72A6'),
  ambientOpacity: z.number().min(0).max(0.6).default(0.18),
  /** Optional directional rim/bounce glow (e.g. warm campfire glow from below/side) */
  rimHex: z.string().optional(),
  rimOpacity: z.number().min(0).max(0.6).default(0),
  rimAngleDeg: z.number().default(180),
  shadowColor: z.string().default('rgba(8, 12, 24, 0.52)'),
});
export type ParallaxLightingTint = z.infer<typeof ParallaxLightingTintSchema>;

export const ParallaxStage25DSpecSchema = z.object({
  backdropPublicPath: z.string().min(1),
  backdropDepth: z.number().min(0.5).max(1.0).default(0.82),
  foregroundSilhouette: z.enum(['none', 'pine_trees_snow', 'stone_columns', 'dusk_branches']).default('none'),
  foregroundDepth: z.number().min(1.0).max(1.6).default(1.22),
  /** Optional explicit stage floor-line & real-world height calibration */
  calibration: StageCalibrationSpecSchema.optional(),
  lighting: ParallaxLightingTintSchema.default({}),
  puppets: z.array(Puppet25DActorSpecSchema).min(1),
  vfxPresets: z.array(IllustratedVfxPresetSchema).default([]),
  vignetteOpacity: z.number().min(0).max(0.85).default(0.26),
  cameraMotion: IllustratedCameraMotionSchema.optional(),
});
export type ParallaxStage25DSpec = z.infer<typeof ParallaxStage25DSpecSchema>;

export const ShotSpecSchema = z.object({
  id: z.string().min(1),
  archetype: z.enum(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10']),
  spokenClause: z.string().optional(),
  sync: z.object({
    startAnchorId: AnchorIdSchema,
    cutRule: z.enum(['EXACT', 'CUT_STD', 'CUT_LEAD', 'CUT_PRELAP']),
    transitionIn: z.enum(['hard_cut', 'dissolve_6f', 'match_cut', 'axial_punch', 'whiteout']).default('hard_cut'),
  }),
  stage: z.object({
    setId: z.string().min(1),
    state: z.string().min(1),
    cameraPreset: z.string().min(1),
    cameraMotion: CameraMotionSpecSchema.optional(),
    headsetGlintAnchorId: AnchorIdSchema.optional(),
    leverPullAnchorId: AnchorIdSchema.optional(),
    emeraldSurgeAnchorId: AnchorIdSchema.optional(),
  }),
  illustratedScene: IllustratedSceneSpecSchema.optional(),
  parallaxStage: ParallaxStage25DSpecSchema.optional(),
  actors: z.array(ShotActorSpecSchema).default([]),
  shotProps: z.array(ShotPropSpecSchema).optional(),
  vfx: z.array(VfxEventSpecSchema).default([]),
  overlay: OverlaySpecSchema.optional(),
  audio: z
    .object({
      musicCue: MusicCueSpecSchema.optional(),
      sfx: z.array(SfxEventSpecSchema).default([]),
      zeroSfxVacuum: z.boolean().default(false),
      zeroSfxTailSec: z.number().nonnegative().optional(),
    })
    .optional(),
  worldStateAfter: WorldStateSnapshotSchema.optional(),
  literalChecklist: LiteralChecklistSchema,
});
export type ShotSpec = z.infer<typeof ShotSpecSchema>;

export const ChapterSpecSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  /** Annotated narration prose using named [[a:anchor_id]] inline markers only */
  annotatedScript: z.string().min(1),
  /** Optional final hold in seconds after the last spoken word */
  endHoldSec: z.number().nonnegative().default(1.0),
  shots: z.array(ShotSpecSchema).min(1),
});
export type ChapterSpec = z.infer<typeof ChapterSpecSchema>;

export const PropAssetSpecSchema = z.object({
  assetPath: z.string().min(1),
  publicPath: z.string().min(1),
  widthMeters: z.number().positive(),
  heightMeters: z.number().positive(),
  sourceMode: z.enum(['existing', 'gemini_image', 'programmatic_fallback']).optional(),
});
export type PropAssetSpec = z.infer<typeof PropAssetSpecSchema>;

export const EpisodeSpecSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  fps: FpsSchema,
  resolution: z
    .object({
      width: z.number().int().positive().default(1920),
      height: z.number().int().positive().default(1080),
    })
    .default({ width: 1920, height: 1080 }),
  voice: z.object({
    provider: z.literal('elevenlabs'),
    voiceId: z.string().default('local_narrator'),
    modelId: z.string().default('eleven_multilingual_v2'),
    speed: z.number().min(0.7).max(1.3).default(1.06),
    stability: z.number().min(0).max(1).default(0.6),
    style: z.number().min(0).max(1).default(0.15),
  }),
  props: z.record(z.string(), PropAssetSpecSchema).default({}),
  cast: z.record(z.string(), CharacterRigSpecSchema),
  sets: z.record(z.string(), StageSetSpecSchema),
  /** Dynamic, scenario-driven music cues synthesized via Lyria 3 (N cues, zero hardcoded limits) */
  musicCues: z.array(EpisodeMusicCueDefSchema).optional(),
  worldStateLedger: z.array(WorldStateSnapshotSchema).optional(),
  chapters: z.array(ChapterSpecSchema).min(1),
});
export type EpisodeSpec = z.infer<typeof EpisodeSpecSchema>;
