/**
 * Zero-dependency FPS-agnostic timing tokens and conversion helpers.
 * Default engine frame rate is 30 fps; toggling 24 or 30 fps works cleanly via Math.round(sec * fps).
 */
export const DEFAULT_FPS = 30 as const;

export const SYNC_OFFSETS_MS = {
  /** Standard visual pre-cut offset (-62 ms) */
  CUT_STD_MS: -62,
  /** Comedic / dramatic rug-pull & document lead-in (-208 ms) */
  CUT_LEAD_MS: -208,
  /** Pause-spanning location pre-lap after previous word tail (+83 ms) */
  CUT_PRELAP_AFTER_TAIL_MS: 83,
  /** Minimum inter-word pause threshold that triggers pre-lap semantics (550 ms) */
  PRELAP_MIN_PAUSE_MS: 550,
  /** Minimum readable shot duration floor (670 ms) */
  MIN_SHOT_FLOOR_MS: 670,
  /** Character callout lead before spoken name (-42 ms) */
  CALLOUT_LEAD_MS: -42,
  /** Zero-frame VFX transient alignment (+20 ms bias to land inside attack) */
  VFX_HIT_BIAS_MS: 20,
  /** Music hard-drop zero-click fade duration (15 ms) */
  MUSIC_HARD_DROP_FADE_MS: 15,
} as const;

export const MOTION_TOKENS_MS = {
  /** Instant 1-frame snap (expression/costume/axial punch) */
  SNAP_INSTANT_MS: 34,
  /** Short flash impact (42-83 ms) */
  FLASH_IMPACT_MS: 42,
  /** Natural eye blink closed duration (83 ms) */
  BLINK_EYE_MS: 83,
  /** UI callout pop / red-pen circle trim / starburst (~167 ms) */
  POP_UI_OR_FX_MS: 167,
  /** Expressive limb gesture arc (~250 ms) */
  GESTURE_LIMB_MS: 250,
  /** Dream cross-dissolve (~250 ms) */
  DISSOLVE_DREAM_MS: 250,
  /** Rubber stamp down/retract stroke (~83 ms) */
  STAMP_STROKE_MS: 83,
  /** Rubber stamp pressed dwell (~208 ms) */
  STAMP_DWELL_MS: 208,
  /** Portal iris reveal (~375 ms) */
  IRIS_PORTAL_MS: 375,
  /** Camera impact shake decay (~460 ms) */
  CAM_SHAKE_HIT_MS: 460,
  /** Dust/smoke burst expansion (~750 ms) */
  PUFF_DUST_MS: 750,
} as const;

export function secToFrames(sec: number, fps: number = DEFAULT_FPS): number {
  return Math.round(sec * fps);
}

export function msToFrames(ms: number, fps: number = DEFAULT_FPS): number {
  return Math.round((ms / 1000) * fps);
}

export function framesToSec(frames: number, fps: number = DEFAULT_FPS): number {
  return frames / fps;
}

export function framesToMs(frames: number, fps: number = DEFAULT_FPS): number {
  return (frames / fps) * 1000;
}

export function minFrames(ms: number, fps: number = DEFAULT_FPS, floorFrames = 1): number {
  return Math.max(floorFrames, msToFrames(ms, fps));
}
