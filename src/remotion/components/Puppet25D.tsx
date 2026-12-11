import React from 'react';
import { Img, staticFile } from 'remotion';
import type {
  ParallaxLightingTint,
  Puppet25DExpression,
  Puppet25DLookTarget,
  StageCalibrationSpec,
} from '../../schema/episode';
import type { CompiledPuppet25DActor } from '../../schema/timeline';
import { FaceKit25D } from './FaceKit25D';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeInOutSine(t: number): number {
  const x = clamp01(t);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

function easeOutBack(t: number, overshoot = 1.35): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

function parseHexNormalized(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [1, 1, 1];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export interface EvaluatedPuppet25DState {
  x: number;
  y: number;
  isWalking: boolean;
  hopOffsetY: number;
  walkTiltDeg: number;
  walkArmSwingDeg: number;
  expression: Puppet25DExpression;
  lookTarget: Puppet25DLookTarget;
  prevLookTarget: Puppet25DLookTarget;
  lookTransition: number;
  armLDeg: number;
  armRDeg: number;
  headTiltDeg: number;
  shiverX: number;
  shiverHunch: number;
}

/**
 * Pure deterministic 24fps/30fps state evaluator for <Puppet25D />:
 * - Signature walk-hop cycle (±6° tilt + vertical hop arc)
 * - Exact 1-frame discrete expression snaps on word-anchored cues
 * - Smooth easeOutBack arm gestures pivoted at rounded shoulder caps
 * - Quick 3-frame directional pupil saccades
 * - Optional cold-weather shivering bursts
 */
export function evaluatePuppet25DState(
  actor: CompiledPuppet25DActor,
  localFrame: number,
  globalFrame: number,
  fps: number
): EvaluatedPuppet25DState {
  const globalSec = globalFrame / fps;

  // 1. Position & Walk-Hop Cycle
  let x = actor.pos[0];
  let y = actor.pos[1];
  let isWalking = false;
  let walkProgress = 0;
  let walkElapsedSec = 0;

  if (actor.walkOnEntry) {
    const dur = Math.max(1, actor.walkOnEntry.durationFrames);
    if (localFrame < dur) {
      isWalking = true;
      walkProgress = clamp01(localFrame / dur);
      walkElapsedSec = localFrame / fps;
      const e = easeInOutSine(walkProgress);
      x = actor.walkOnEntry.fromPos[0] + (actor.walkOnEntry.toPos[0] - actor.walkOnEntry.fromPos[0]) * e;
      y = actor.walkOnEntry.fromPos[1] + (actor.walkOnEntry.toPos[1] - actor.walkOnEntry.fromPos[1]) * e;
    } else {
      x = actor.walkOnEntry.toPos[0];
      y = actor.walkOnEntry.toPos[1];
    }
  }

  // Sort cues chronologically
  const cues = [...actor.cues].sort((a, b) => a.localFrame - b.localFrame);

  // 2. Expression (exact 1-frame snap), Look Target (3f saccade), Arm Angles (easeOutBack), Head Tilt, WalkTo
  let expression: Puppet25DExpression = actor.initialExpression;
  let lookTarget: Puppet25DLookTarget = actor.initialLookTarget;
  let prevLookTarget: Puppet25DLookTarget = actor.initialLookTarget;
  let lookTransition = 1;

  let armLDeg = actor.initialArmLDeg;
  let armRDeg = actor.initialArmRDeg;
  let headTiltDeg = actor.initialHeadTiltDeg;

  const saccadeFrames = Math.max(2, Math.round(0.11 * fps)); // ~3f @ 24fps

  for (const cue of cues) {
    if (localFrame < cue.localFrame) continue;
    const dt = localFrame - cue.localFrame;

    // 1-frame discrete expression snap
    if (cue.expression !== undefined) {
      expression = cue.expression;
    }

    // Quick directional pupil saccade
    if (cue.lookTarget !== undefined) {
      prevLookTarget = lookTarget;
      lookTarget = cue.lookTarget;
      lookTransition = clamp01(dt / saccadeFrames);
    }

    // Smooth easeOutBack arm gestures
    if (cue.armLDeg !== undefined) {
      const t = clamp01(dt / Math.max(1, cue.armGestureDurationFrames));
      armLDeg = armLDeg + (cue.armLDeg - armLDeg) * easeOutBack(t, 1.35);
    }
    if (cue.armRDeg !== undefined) {
      const t = clamp01(dt / Math.max(1, cue.armGestureDurationFrames));
      armRDeg = armRDeg + (cue.armRDeg - armRDeg) * easeOutBack(t, 1.35);
    }

    // Smooth easeOutBack head tilt
    if (cue.headTiltDeg !== undefined) {
      const t = clamp01(dt / Math.max(1, cue.armGestureDurationFrames));
      headTiltDeg = headTiltDeg + (cue.headTiltDeg - headTiltDeg) * easeOutBack(t, 1.15);
    }

    // Cue-triggered walk-hop
    if (cue.walkTo) {
      const dur = Math.max(1, cue.walkTo.durationFrames);
      const fromX = x;
      const fromY = y;
      if (dt < dur) {
        isWalking = true;
        walkProgress = clamp01(dt / dur);
        walkElapsedSec = dt / fps;
        const e = easeInOutSine(walkProgress);
        x = fromX + (cue.walkTo.pos[0] - fromX) * e;
        y = fromY + (cue.walkTo.pos[1] - fromY) * e;
      } else {
        x = cue.walkTo.pos[0];
        y = cue.walkTo.pos[1];
      }
    }
  }

  // Signature walk-hop kinematics (±6° tilt + vertical arc bounce + opposite arm swing)
  let hopOffsetY = 0;
  let walkTiltDeg = 0;
  let walkArmSwingDeg = 0;
  if (isWalking) {
    // Taper smoothly at start & end of stride so stops feel grounded
    const envelope = Math.sin(Math.min(1, walkProgress) * Math.PI);
    const smoothEnv = Math.min(1, envelope * 3.2);
    const stepFreqHz = 3.1; // brisk cartoon walk-hop cadence
    const phase = walkElapsedSec * stepFreqHz * Math.PI;
    hopOffsetY = Math.abs(Math.sin(phase)) * 22 * smoothEnv;
    walkTiltDeg = Math.sin(phase) * 6.0 * smoothEnv;
    walkArmSwingDeg = Math.sin(phase) * 14 * smoothEnv;
  }

  // Cold-weather shivering bursts (e.g. Young Victor in freezing tent S9b)
  let shiverX = 0;
  let shiverHunch = 0;
  if (actor.shiverAmp > 0 && !isWalking) {
    // Burst every 1.45s for ~0.35s
    const cycle = (globalSec + actor.seed * 0.37) % 1.45;
    if (cycle < 0.36) {
      const env = Math.sin((cycle / 0.36) * Math.PI);
      shiverX = Math.sin(globalSec * 58 + actor.seed * 3) * actor.shiverAmp * env;
      shiverHunch = env * 0.015;
    }
  }

  return {
    x,
    y,
    isWalking,
    hopOffsetY,
    walkTiltDeg,
    walkArmSwingDeg,
    expression,
    lookTarget,
    prevLookTarget,
    lookTransition,
    armLDeg,
    armRDeg,
    headTiltDeg,
    shiverX,
    shiverHunch,
  };
}

/**
 * Computes the calibrated render scale for a <Puppet25D /> rig from explicit stage
 * floor-line & real-world height calibration (`floorY`, `adultHeightPx`, `ageScale`,
 * and depth perspective scaling), normalizing away any raw pixel size differences
 * between character part sheets.
 */
export function computeCalibratedPuppetScale(
  actor: CompiledPuppet25DActor,
  footY: number,
  calibration?: StageCalibrationSpec
): number {
  if (!calibration) {
    return actor.scale;
  }
  const { rig } = actor;
  const headTopY =
    rig.anchors.neck.y -
    rig.anchors.headPivot.y * rig.parts.head_blank.height * rig.anchors.headScale;
  const nativeStandingHeightPx = Math.max(120, rig.anchors.bodyFootY - headTopY);
  const ageScale = actor.ageScale ?? 1.0;
  const depthDelta = (footY - calibration.floorY) / 100;
  const depthScale = Math.max(
    0.65,
    Math.min(1.35, 1 + depthDelta * (calibration.perspectiveStrength ?? 0.14))
  );
  const targetHeightPx = calibration.adultHeightPx * ageScale * depthScale * actor.scale;
  return targetHeightPx / nativeStandingHeightPx;
}

export interface Puppet25DProps {
  actor: CompiledPuppet25DActor;
  lighting: ParallaxLightingTint;
  calibration?: StageCalibrationSpec;
  localFrame: number;
  globalFrame: number;
  fps: number;
}

/**
 * Live 24fps 2D Paper-Cutout Rig (<Puppet25D />):
 * - Composites sliced transparent PNG layers (`arm_L`, `arm_R`, `body_armless`, `head_blank`, optional `carriedProp`)
 * - Renders `<FaceKit25D />` vector expressions & auto-blinks directly on `head_blank`
 * - Walk-hop cycle (±6° tilt + arc bounce + live tracking elliptical floor shadow)
 * - Smooth easeOutBack arm gestures pivoted at shoulder caps
 * - Phase-offset idle breathing + micro head tilts
 * - Scene-matched multiplicative SVG lighting filter & rim integration
 */
export const Puppet25D: React.FC<Puppet25DProps> = ({
  actor,
  lighting,
  calibration,
  localFrame,
  globalFrame,
  fps,
}) => {
  const state = evaluatePuppet25DState(actor, localFrame, globalFrame, fps);
  const { rig } = actor;
  const globalSec = globalFrame / fps;

  // Phase-offset idle breathing (torso & head slightly out of phase for organic cutout life)
  const breathPhase = globalSec * 2.35 + actor.seed * 1.9;
  const torsoBreathScaleY = 1 + Math.sin(breathPhase) * 0.009 - state.shiverHunch;
  const torsoBreathScaleX = 1 - Math.sin(breathPhase) * 0.005 + state.shiverHunch * 0.5;
  const headBreathBobY = Math.sin(breathPhase - 0.42) * 2.4 + state.shiverHunch * 180;
  const idleHeadTiltDeg = Math.sin(globalSec * 1.15 + actor.seed * 2.7) * 1.8;
  const idleArmSwayDeg = Math.sin(breathPhase - 0.25) * 1.6;

  const bodyW = rig.parts.body_armless.width;
  const bodyH = rig.parts.body_armless.height;
  const headW = rig.parts.head_blank.width;
  const headH = rig.parts.head_blank.height;
  const armLW = rig.parts.arm_L.width;
  const armLH = rig.parts.arm_L.height;
  const armRW = rig.parts.arm_R.width;
  const armRH = rig.parts.arm_R.height;

  const headPivotPxX = rig.anchors.headPivot.x * headW;
  const headPivotPxY = rig.anchors.headPivot.y * headH;
  const armLPivotPxX = rig.anchors.armLPivot.x * armLW;
  const armLPivotPxY = rig.anchors.armLPivot.y * armLH;
  const armRPivotPxX = rig.anchors.armRPivot.x * armRW;
  const armRPivotPxY = rig.anchors.armRPivot.y * armRH;

  // Arm rotation: positive armLDeg swings viewer-left arm outward/upward (clockwise = +deg)
  // positive armRDeg swings viewer-right arm outward/upward (counter-clockwise = -deg)
  const totalArmLDeg = state.armLDeg + state.walkArmSwingDeg + idleArmSwayDeg + state.shiverHunch * 140;
  const totalArmRDeg = -(state.armRDeg - state.walkArmSwingDeg + idleArmSwayDeg + state.shiverHunch * 140);
  const totalHeadTiltDeg = state.headTiltDeg + idleHeadTiltDeg - state.walkTiltDeg * 0.28;

  const flipX = actor.facing === 'left' ? -1 : 1;

  // Multiplicative scene-matched lighting tint matrix (respects exact alpha silhouette!)
  const [ar, ag, ab] = parseHexNormalized(lighting.ambientHex);
  const w = lighting.ambientOpacity;
  const br = lighting.brightness;
  const rMult = (br * (1 - w + w * ar)).toFixed(4);
  const gMult = (br * (1 - w + w * ag)).toFixed(4);
  const bMult = (br * (1 - w + w * ab)).toFixed(4);
  const filterId = `puppetLight_${actor.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;

  const footX = state.x + state.shiverX;
  const footY = state.y;
  const effectiveScale = computeCalibratedPuppetScale(actor, footY, calibration);

  // Contact shadow shrinks & softens dynamically at walk-hop apex
  const hopNorm = Math.min(1, state.hopOffsetY / 24);
  const shadowWidth = bodyW * effectiveScale * (1.08 - hopNorm * 0.16);
  const shadowHeight = Math.max(18, bodyW * effectiveScale * 0.2 * (1 - hopNorm * 0.14));
  const shadowOpacity = Math.max(0.32, 0.94 - hopNorm * 0.3);

  // Subtle rim drop-shadow direction from lighting config
  const rimRad = (lighting.rimAngleDeg * Math.PI) / 180;
  const rimDx = Math.cos(rimRad) * 3.5;
  const rimDy = Math.sin(rimRad) * 3.5;

  return (
    <>
      {/* Hidden SVG filter defining exact alpha-respecting scene lighting tint */}
      <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
        <defs>
          <filter id={filterId} x="-15%" y="-15%" width="130%" height="130%" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values={`${rMult} 0 0 0 0  0 ${gMult} 0 0 0  0 0 ${bMult} 0 0  0 0 0 1 0`}
              result="tinted"
            />
            {lighting.rimHex && lighting.rimOpacity > 0.01 ? (
              <feDropShadow
                in="tinted"
                dx={rimDx.toFixed(2)}
                dy={rimDy.toFixed(2)}
                stdDeviation="5"
                floodColor={lighting.rimHex}
                floodOpacity={lighting.rimOpacity.toFixed(3)}
              />
            ) : null}
          </filter>
        </defs>
      </svg>

      {/* 1. Live Tracking Soft Elliptical Floor Contact Shadow (anchored on ground plane) */}
      <div
        style={{
          position: 'absolute',
          left: footX - shadowWidth * 0.5,
          top: footY - shadowHeight * 0.52,
          width: shadowWidth,
          height: shadowHeight,
          borderRadius: '50%',
          background: `radial-gradient(ellipse at 50% 50%, ${lighting.shadowColor} 0%, ${lighting.shadowColor} 38%, rgba(12,18,36,0.22) 70%, rgba(0,0,0,0) 100%)`,
          opacity: shadowOpacity,
          filter: 'blur(3.5px)',
          pointerEvents: 'none',
        }}
      />

      {/* 2. Articulated Cutout Puppet Container (anchored at boot-sole ground point) */}
      <div
        style={{
          position: 'absolute',
          left: footX,
          top: footY - state.hopOffsetY,
          width: bodyW,
          height: bodyH,
          transform: `translate(${(-bodyW * 0.5).toFixed(2)}px, ${(-rig.anchors.bodyFootY).toFixed(2)}px) scale(${(effectiveScale * flipX).toFixed(4)}, ${effectiveScale.toFixed(4)}) rotate(${state.walkTiltDeg.toFixed(3)}deg)`,
          transformOrigin: `${bodyW * 0.5}px ${rig.anchors.bodyFootY}px`,
          filter: `url(#${filterId}) contrast(${lighting.contrast}) saturate(${lighting.saturate})`,
          willChange: 'transform',
          pointerEvents: 'none',
        }}
      >
        {/* Breathing wrapper anchored at boot soles so feet stay planted */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: `scale(${torsoBreathScaleX.toFixed(4)}, ${torsoBreathScaleY.toFixed(4)})`,
            transformOrigin: `${bodyW * 0.5}px ${rig.anchors.bodyFootY}px`,
          }}
        >
          {/* Layer A (zIndex 1): Viewer-Left Arm pivoted at shoulderL */}
          <div
            style={{
              position: 'absolute',
              left: rig.anchors.shoulderL.x - armLPivotPxX,
              top: rig.anchors.shoulderL.y - armLPivotPxY,
              width: armLW,
              height: armLH,
              transform: `scale(${rig.anchors.armScale}) rotate(${totalArmLDeg.toFixed(2)}deg)`,
              transformOrigin: `${armLPivotPxX.toFixed(2)}px ${armLPivotPxY.toFixed(2)}px`,
              zIndex: 1,
            }}
          >
            <Img
              src={staticFile(rig.parts.arm_L.publicPath)}
              style={{ width: armLW, height: armLH, display: 'block' }}
            />
            {actor.carriedProp && actor.carriedProp.attachTo === 'arm_L' && (
              <div
                style={{
                  position: 'absolute',
                  left: armLW * 0.42 - actor.carriedProp.width * 0.5 + actor.carriedProp.offsetX,
                  top: armLH * 0.86 + actor.carriedProp.offsetY,
                  width: actor.carriedProp.width,
                  height: actor.carriedProp.height,
                  transform: `rotate(${(-totalArmLDeg * 0.72).toFixed(2)}deg)`,
                  transformOrigin: '50% 10%',
                }}
              >
                <Img
                  src={staticFile(actor.carriedProp.publicPath)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}
            {actor.arcaneHands && (
              <svg
                width={armLW}
                height={armLH}
                viewBox={`0 0 ${armLW} ${armLH}`}
                style={{ position: 'absolute', inset: 0, overflow: 'visible', mixBlendMode: 'screen' }}
              >
                <circle
                  cx={armLW * 0.42}
                  cy={armLH * 0.9}
                  r={38 + Math.sin(globalSec * 14) * 7}
                  fill="#2EE885"
                  opacity="0.52"
                />
                <circle cx={armLW * 0.42} cy={armLH * 0.9} r={18} fill="#D4FFE7" opacity="0.9" />
              </svg>
            )}
          </div>

          {/* Layer B (zIndex 1): Viewer-Right Arm pivoted at shoulderR */}
          <div
            style={{
              position: 'absolute',
              left: rig.anchors.shoulderR.x - armRPivotPxX,
              top: rig.anchors.shoulderR.y - armRPivotPxY,
              width: armRW,
              height: armRH,
              transform: `scale(${rig.anchors.armScale}) rotate(${totalArmRDeg.toFixed(2)}deg)`,
              transformOrigin: `${armRPivotPxX.toFixed(2)}px ${armRPivotPxY.toFixed(2)}px`,
              zIndex: 1,
            }}
          >
            <Img
              src={staticFile(rig.parts.arm_R.publicPath)}
              style={{ width: armRW, height: armRH, display: 'block' }}
            />
            {actor.carriedProp && actor.carriedProp.attachTo === 'arm_R' && (
              <div
                style={{
                  position: 'absolute',
                  left: armRW * 0.58 - actor.carriedProp.width * 0.5 + actor.carriedProp.offsetX,
                  top: armRH * 0.86 + actor.carriedProp.offsetY,
                  width: actor.carriedProp.width,
                  height: actor.carriedProp.height,
                  transform: `rotate(${(-totalArmRDeg * 0.72).toFixed(2)}deg)`,
                  transformOrigin: '50% 10%',
                }}
              >
                <Img
                  src={staticFile(actor.carriedProp.publicPath)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}
            {actor.arcaneHands && (
              <svg
                width={armRW}
                height={armRH}
                viewBox={`0 0 ${armRW} ${armRH}`}
                style={{ position: 'absolute', inset: 0, overflow: 'visible', mixBlendMode: 'screen' }}
              >
                <circle
                  cx={armRW * 0.58}
                  cy={armRH * 0.9}
                  r={38 + Math.cos(globalSec * 14) * 7}
                  fill="#2EE885"
                  opacity="0.52"
                />
                <circle cx={armRW * 0.58} cy={armRH * 0.9} r={18} fill="#D4FFE7" opacity="0.9" />
              </svg>
            )}
          </div>

          {/* Layer C (zIndex 2): Armless Body / Torso / Boots */}
          <Img
            src={staticFile(rig.parts.body_armless.publicPath)}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: bodyW,
              height: bodyH,
              zIndex: 2,
              display: 'block',
            }}
          />

          {/* Layer D (zIndex 3): Optional Torso-Carried Prop */}
          {actor.carriedProp && (actor.carriedProp.attachTo ?? 'torso') === 'torso' && (
            <div
              style={{
                position: 'absolute',
                left: bodyW * 0.5 - actor.carriedProp.width * 0.5 + actor.carriedProp.offsetX,
                top: bodyH * 0.42 - actor.carriedProp.height * 0.5 + actor.carriedProp.offsetY + Math.sin(breathPhase - 0.2) * 2.2,
                width: actor.carriedProp.width,
                height: actor.carriedProp.height,
                zIndex: 3,
              }}
            >
              <Img
                src={staticFile(actor.carriedProp.publicPath)}
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              />
            </div>
          )}

          {/* Layer E (zIndex 4): Head Blank + Live Code-Native <FaceKit25D /> */}
          <div
            style={{
              position: 'absolute',
              left: rig.anchors.neck.x - headPivotPxX,
              top: rig.anchors.neck.y - headPivotPxY + headBreathBobY,
              width: headW,
              height: headH,
              transform: `scale(${rig.anchors.headScale}) rotate(${totalHeadTiltDeg.toFixed(2)}deg)`,
              transformOrigin: `${headPivotPxX.toFixed(2)}px ${headPivotPxY.toFixed(2)}px`,
              zIndex: 4,
            }}
          >
            <Img
              src={staticFile(rig.parts.head_blank.publicPath)}
              style={{ position: 'absolute', inset: 0, width: headW, height: headH, display: 'block' }}
            />
            <FaceKit25D
              preset={actor.facePreset}
              headWidth={headW}
              headHeight={headH}
              faceBox={rig.anchors.faceBox}
              expression={state.expression}
              lookTarget={state.lookTarget}
              prevLookTarget={state.prevLookTarget}
              lookTransition={state.lookTransition}
              globalFrame={globalFrame}
              fps={fps}
              seed={actor.seed}
              scarOverlay={actor.scarOverlay}
              arcaneGlow={actor.arcaneHands}
            />
          </div>
        </div>
      </div>
    </>
  );
};
