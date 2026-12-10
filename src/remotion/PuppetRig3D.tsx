import React, { useMemo } from 'react';
import * as THREE from 'three';
import { MOTION_TOKENS_MS, minFrames } from '../schema/timing';
import type { CharacterRigSpec, PuppetPose } from '../schema/episode';
import type { CompiledActor } from '../schema/timeline';

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function easeOutBack(t: number, overshoot = 1.15): number {
  const c1 = overshoot;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export interface EvaluatedActorState {
  pos: THREE.Vector3;
  variant: string;
  pose: PuppetPose;
  prevPose: PuppetPose;
  poseBlendT: number;
  isWalking: boolean;
  walkHopY: number;
  walkWaddleZ: number;
  breathY: number;
  swayZ: number;
  isBlinking: boolean;
  eyeShiftX: number;
  eyeShiftY: number;
  headTiltRad: number;
  carryProp: 'none' | 'packed_box';
  facingYaw: number;
}

/**
 * Pure deterministic evaluator of an actor's live 3D transform, pose, breathing, blinks,
 * waddle-hop walk, and variant at (localFrame, globalFrame, fps).
 * Shared identically by <PuppetRig3D /> and synchronous 3D->2D <IntroCallout /> projection.
 */
export function evaluateActorState(
  actor: CompiledActor,
  localFrame: number,
  globalFrame: number,
  fps: number
): EvaluatedActorState {
  const seed = hashId(actor.characterId);
  const globalSec = globalFrame / fps;

  // 1. Evaluate active pose, previous pose (for smooth ~250 ms arm arcs), variant, and carry prop
  let pose: PuppetPose = { ...actor.initialPose };
  let prevPose: PuppetPose = { ...actor.initialPose };
  let lastPoseChangeFrame = -9999;
  let variant = actor.variant;
  let carryProp = actor.initialCarryProp;

  // Position & walk state
  let pos = new THREE.Vector3(...actor.pos);
  let isWalking = false;
  let walkProgress = 0;

  if (actor.walkOnEntry) {
    const dur = Math.max(1, actor.walkOnEntry.durationFrames);
    if (localFrame < dur) {
      isWalking = true;
      walkProgress = clamp01(localFrame / dur);
      pos.set(
        THREE.MathUtils.lerp(actor.walkOnEntry.fromPos[0], actor.walkOnEntry.toPos[0], walkProgress),
        THREE.MathUtils.lerp(actor.walkOnEntry.fromPos[1], actor.walkOnEntry.toPos[1], walkProgress),
        THREE.MathUtils.lerp(actor.walkOnEntry.fromPos[2], actor.walkOnEntry.toPos[2], walkProgress)
      );
    } else {
      pos.set(...actor.walkOnEntry.toPos);
    }
  }

  for (const act of actor.actions) {
    if (localFrame >= act.localFrame) {
      if (act.patchPose) {
        prevPose = { ...pose };
        pose = { ...pose, ...act.patchPose };
        lastPoseChangeFrame = act.localFrame;
      }
      if (act.swapVariant) {
        variant = act.swapVariant;
      }
      if (act.carryProp !== undefined) {
        carryProp = act.carryProp;
      }
      if (act.walkTo) {
        const dur = Math.max(1, act.walkTo.durationFrames);
        const dt = localFrame - act.localFrame;
        const startPos = pos.clone();
        const endPos = new THREE.Vector3(...act.walkTo.pos);
        const t = clamp01(dt / dur);
        pos.lerpVectors(startPos, endPos, t);
        if (t < 1) {
          isWalking = true;
          walkProgress = t;
        }
      }
    }
  }

  const limbDurFrames = minFrames(MOTION_TOKENS_MS.GESTURE_LIMB_MS, fps, 2);
  const poseBlendT =
    lastPoseChangeFrame < 0 ? 1 : easeOutBack(clamp01((localFrame - lastPoseChangeFrame) / limbDurFrames), 1.15);

  // 2. South-Park style waddle-hop walk (4.5 steps/sec, FPS-agnostic)
  const stepPhase = globalSec * Math.PI * 4.6 + seed * Math.PI * 2;
  const walkHopY = isWalking ? Math.abs(Math.sin(stepPhase)) * 0.13 : 0;
  const walkWaddleZ = isWalking ? Math.sin(stepPhase) * 0.11 : 0;

  // 3. Living World: Phase-offset idle breathing bob + gentle follow-through sway
  const breathPhase = globalSec * 2.15 + seed * Math.PI * 2;
  const breathY = Math.sin(breathPhase) * 0.016;
  const swayZ = Math.sin(globalSec * 1.15 + seed * 5.2) * 0.015;

  // 4. Living World: Seeded asynchronous blink (83 ms closed every ~2.8-4.1 s, FPS-agnostic)
  const blinkPeriodSec = 2.8 + seed * 1.35;
  const blinkPhaseSec = (globalSec + seed * 1.9) % blinkPeriodSec;
  const blinkDurSec = MOTION_TOKENS_MS.BLINK_EYE_MS / 1000;
  const isBlinking =
    blinkPhaseSec < blinkDurSec &&
    pose.eyes !== 'closed_happy' &&
    pose.eyes !== 'closed_sad' &&
    pose.eyes !== 'wink';

  // 5. Living World: Subtle micro head/eye glances toward target/prop/speaker
  const microGlance = Math.sin(globalSec * 1.4 + seed * 9.0) * 0.008;
  let eyeShiftX = microGlance;
  let eyeShiftY = 0;
  if (pose.lookTarget === 'left') eyeShiftX = -0.032 + microGlance * 0.5;
  else if (pose.lookTarget === 'right') eyeShiftX = 0.032 + microGlance * 0.5;
  else if (pose.lookTarget === 'prop') {
    eyeShiftX = 0.024 + microGlance * 0.4;
    eyeShiftY = -0.018;
  } else if (pose.lookTarget === 'down') {
    eyeShiftY = -0.025;
  }

  const baseHeadTiltDeg = (pose.headTiltDeg ?? 0) + Math.sin(globalSec * 1.1 + seed * 4.3) * 1.4;
  const headTiltRad = THREE.MathUtils.degToRad(baseHeadTiltDeg);

  let facingYaw = 0;
  if (actor.facing === 'left') facingYaw = -0.22;
  else if (actor.facing === 'right') facingYaw = 0.22;
  else if (actor.facing === 'back') facingYaw = Math.PI;

  return {
    pos,
    variant,
    pose,
    prevPose,
    poseBlendT,
    isWalking,
    walkHopY,
    walkWaddleZ,
    breathY,
    swayZ,
    isBlinking,
    eyeShiftX,
    eyeShiftY,
    headTiltRad,
    carryProp,
    facingYaw,
  };
}

/**
 * Returns the exact 3D world-space coordinate of an actor's cheek for synchronous
 * 3D -> 2D <IntroCallout /> projection.
 */
export function getActorCheekWorldPoint(
  actor: CompiledActor,
  rigSpec: CharacterRigSpec,
  localFrame: number,
  globalFrame: number,
  fps: number,
  calloutSide: 'left' | 'right'
): THREE.Vector3 {
  const st = evaluateActorState(actor, localFrame, globalFrame, fps);
  const scale = rigSpec.variants[st.variant]?.scale ?? 1;
  const sideOffsetX = calloutSide === 'left' ? -0.34 * scale : 0.34 * scale;
  return new THREE.Vector3(
    st.pos.x + sideOffsetX,
    st.pos.y + st.walkHopY + st.breathY + 1.38 * scale,
    st.pos.z + 0.08
  );
}

/**
 * Returns the deterministic 3D world-space coordinate of an actor's right hand for
 * generic `hand_prop_R` <Prop25D /> mounting (zero rework to puppet geometry or walk-hop).
 */
export function getActorHandWorldPoint(
  actor: CompiledActor,
  rigSpec: CharacterRigSpec,
  localFrame: number,
  globalFrame: number,
  fps: number
): THREE.Vector3 {
  const st = evaluateActorState(actor, localFrame, globalFrame, fps);
  const scale = rigSpec.variants[st.variant]?.scale ?? 1;
  const armPose = st.pose.armR;
  let localX = 0.42;
  let localY = 0.94;
  if (armPose === 'raised' || armPose === 'wave') {
    localX = 0.46;
    localY = 1.44;
  } else if (armPose === 'point_up') {
    localX = 0.44;
    localY = 1.5;
  } else if (armPose === 'point' || armPose === 'magic_palm' || armPose === 'pull_lever') {
    localX = 0.56;
    localY = 1.12;
  } else if (armPose === 'hold_box') {
    localX = 0.28;
    localY = 0.88;
  }
  const cosY = Math.cos(st.facingYaw);
  const sinY = Math.sin(st.facingYaw);
  const worldX = st.pos.x + localX * scale * cosY;
  const worldZ = st.pos.z - localX * scale * sinY + 0.16;
  return new THREE.Vector3(worldX, st.pos.y + st.walkHopY + st.breathY + localY * scale, worldZ);
}

/**
 * Builds crisp flat-shaded 2.5D extruded rounded rectangle geometry.
 */
function createRoundedRectGeo(w: number, h: number, r: number, depth = 0.04): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Builds sleek rounded cartoon hair crown matching reference.mp4 puppets (no blocky box top).
 */
function createCartoonHairCapGeo(depth = 0.1): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.33, -0.05);
  shape.bezierCurveTo(-0.35, 0.14, -0.22, 0.24, 0, 0.24);
  shape.bezierCurveTo(0.22, 0.24, 0.35, 0.14, 0.33, -0.05);
  shape.lineTo(0.28, -0.16);
  shape.lineTo(0.23, -0.02);
  shape.bezierCurveTo(0.14, 0.05, -0.14, 0.05, -0.23, -0.02);
  shape.lineTo(-0.28, -0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Builds crisp rounded shield-oval cartoon head silhouette matching reference.mp4 puppets.
 */
function createCartoonHeadGeo(depth = 0.07): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.31);
  shape.bezierCurveTo(0.24, -0.31, 0.32, -0.14, 0.31, 0.08);
  shape.bezierCurveTo(0.30, 0.28, 0.18, 0.35, 0, 0.35);
  shape.bezierCurveTo(-0.18, 0.35, -0.30, 0.28, -0.31, 0.08);
  shape.bezierCurveTo(-0.32, -0.14, -0.24, -0.31, 0, -0.31);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 18 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function getArmTargetAngle(
  poseName: PuppetPose['armL'],
  isLeft: boolean
): { rotZ: number; rotX: number; xOff: number; yOff: number } {
  const s = isLeft ? -1 : 1;
  switch (poseName) {
    case 'cross':
      return { rotZ: -s * 0.95, rotX: 0.12, xOff: -s * 0.08, yOff: -0.02 };
    case 'point':
      return { rotZ: s * 1.28, rotX: 0.18, xOff: s * 0.04, yOff: 0.05 };
    case 'point_up':
      return { rotZ: s * 2.48, rotX: 0.14, xOff: s * 0.04, yOff: 0.09 };
    case 'raised':
      return { rotZ: s * 2.25, rotX: 0.08, xOff: s * 0.02, yOff: 0.08 };
    case 'fling_door':
      return { rotZ: isLeft ? -1.48 : 1.48, rotX: 0.15, xOff: s * 0.05, yOff: 0.04 };
    case 'pull_lever':
      return { rotZ: s * 1.15, rotX: 0.35, xOff: s * 0.04, yOff: 0.02 };
    case 'chin':
      return { rotZ: -s * 2.1, rotX: 0.15, xOff: -s * 0.06, yOff: 0.04 };
    case 'heart':
      return { rotZ: -s * 1.35, rotX: 0.15, xOff: -s * 0.08, yOff: 0.03 };
    case 'wave':
      return { rotZ: s * 2.35, rotX: 0.1, xOff: s * 0.03, yOff: 0.06 };
    case 'magic_palm':
      return { rotZ: s * 1.55, rotX: 0.25, xOff: s * 0.04, yOff: 0.05 };
    case 'hold_box':
      return { rotZ: -s * 0.55, rotX: 0.45, xOff: -s * 0.04, yOff: -0.04 };
    case 'rest':
    default:
      return { rotZ: s * 0.18, rotX: 0, xOff: 0, yOff: 0 };
  }
}

export interface PuppetRig3DProps {
  actor: CompiledActor;
  rigSpec: CharacterRigSpec;
  localFrame: number;
  globalFrame: number;
  fps: number;
}

/**
 * <PuppetRig3D />: Modular flat-shaded stylized 2.5D puppet inside the 3D R3F stage.
 * Casts real directional shadows onto floor/walls, responds to dynamic lamp & emerald coil light,
 * and implements Living-World idle life (breathing, asynchronous blinks, micro glances, sway).
 */
export const PuppetRig3D: React.FC<PuppetRig3DProps> = ({
  actor,
  rigSpec,
  localFrame,
  globalFrame,
  fps,
}) => {
  const st = evaluateActorState(actor, localFrame, globalFrame, fps);
  const varSpec = rigSpec.variants[st.variant] ?? Object.values(rigSpec.variants)[0];
  const pal = varSpec.palette;
  const scale = varSpec.scale;

  const geos = useMemo(() => {
    return {
      head: createCartoonHeadGeo(0.075),
      hairCap: createCartoonHairCapGeo(0.1),
      torso: createRoundedRectGeo(0.54, 0.64, 0.12, 0.07),
      leg: createRoundedRectGeo(0.16, 0.44, 0.04, 0.06),
      arm: createRoundedRectGeo(0.135, 0.46, 0.065, 0.05),
      shoe: createRoundedRectGeo(0.22, 0.085, 0.04, 0.08),
      collar: createRoundedRectGeo(0.22, 0.09, 0.02, 0.02),
    };
  }, []);

  // Interpolate left & right arm pose with easeOutBack
  const armLPrev = getArmTargetAngle(st.prevPose.armL, true);
  const armLCur = getArmTargetAngle(st.pose.armL, true);
  const armLRotZ = THREE.MathUtils.lerp(armLPrev.rotZ, armLCur.rotZ, st.poseBlendT) - st.swayZ * 1.4;
  const armLRotX = THREE.MathUtils.lerp(armLPrev.rotX, armLCur.rotX, st.poseBlendT);

  const armRPrev = getArmTargetAngle(st.prevPose.armR, false);
  const armRCur = getArmTargetAngle(st.pose.armR, false);
  const armRRotZ = THREE.MathUtils.lerp(armRPrev.rotZ, armRCur.rotZ, st.poseBlendT) + st.swayZ * 1.4;
  const armRRotX = THREE.MathUtils.lerp(armRPrev.rotX, armRCur.rotX, st.poseBlendT);

  // Subtle jacket hem / hair follow-through sway
  const coatSwayZ = st.swayZ * 1.5 - st.walkWaddleZ * 0.35;

  // Brow angles & Y offsets based on expression
  const browConfig = (() => {
    switch (st.pose.brows) {
      case 'angry':
        return { lRot: -0.34, rRot: 0.34, y: 0.165 };
      case 'worried':
        return { lRot: 0.28, rRot: -0.28, y: 0.185 };
      case 'sad':
        return { lRot: 0.24, rRot: -0.24, y: 0.175 };
      case 'raised':
        return { lRot: 0.06, rRot: -0.06, y: 0.205 };
      case 'smug_asym':
        return { lRot: -0.06, rRot: 0.16, y: 0.182 };
      case 'neutral':
      default:
        return { lRot: 0.04, rRot: -0.04, y: 0.18 };
    }
  })();

  const isHalfLidded = st.pose.eyes === 'half_lidded' || st.pose.eyes === 'angry_squint';
  const isWideEyes = st.pose.eyes === 'wide';
  const irisRadius = isWideEyes ? 0.036 : 0.045;
  const pupilRadius = isWideEyes ? 0.018 : 0.024;

  const isBackFacing = actor.facing === 'back';

  return (
    <group
      position={[st.pos.x, st.pos.y + st.walkHopY, st.pos.z]}
      rotation={[0, st.facingYaw, st.walkWaddleZ]}
      scale={[scale, scale, scale]}
    >
      {/* Subtle grounded contact shadow oval directly under shoes */}
      <mesh position={[0, 0.008 - st.walkHopY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.34, 18]} />
        <meshBasicMaterial color="#14110E" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      {/* Legs & Shoes */}
      <group position={[-0.12, 0.26, 0]}>
        <mesh geometry={geos.leg} castShadow receiveShadow>
          <meshStandardMaterial color={pal.trousers} roughness={0.9} flatShading />
        </mesh>
        <mesh geometry={geos.shoe} position={[-0.02, -0.22, 0.015]} castShadow receiveShadow>
          <meshStandardMaterial color={pal.shoes} roughness={0.92} flatShading />
        </mesh>
      </group>
      <group position={[0.12, 0.26, 0]}>
        <mesh geometry={geos.leg} castShadow receiveShadow>
          <meshStandardMaterial color={pal.trousers} roughness={0.9} flatShading />
        </mesh>
        <mesh geometry={geos.shoe} position={[0.02, -0.22, 0.015]} castShadow receiveShadow>
          <meshStandardMaterial color={pal.shoes} roughness={0.92} flatShading />
        </mesh>
      </group>

      {/* Upper Body Group (breathes subtly with phase-offset Living-World motion) */}
      <group position={[0, 0.78 + st.breathY, 0]} rotation={[0, 0, st.swayZ]}>
        {/* Main Torso (subtle emissive fill keeps flat-cartoon clarity in dark moods while catching dynamic lights) */}
        <mesh geometry={geos.torso} castShadow receiveShadow>
          <meshStandardMaterial
            color={pal.primary}
            emissive={pal.primary}
            emissiveIntensity={0.28}
            roughness={0.88}
            flatShading
          />
        </mesh>

        {/* Outfit styling details */}
        {varSpec.outfitStyle === 'armored_cloak' ? (
          <group position={[0, 0, 0.04]} rotation={[0, 0, coatSwayZ * 0.45]}>
            {/* Sweeping Emerald Green Cloak Cape behind torso */}
            <mesh position={[0, -0.14, -0.09]} castShadow>
              <planeGeometry args={[0.92, 1.05]} />
              <meshStandardMaterial
                color={pal.primary}
                emissive={pal.primary}
                emissiveIntensity={0.28}
                roughness={0.85}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Armored Cold-Steel Chest Plate */}
            <mesh position={[0, 0.02, 0.005]}>
              <planeGeometry args={[0.42, 0.52]} />
              <meshStandardMaterial
                color={pal.secondary}
                emissive={pal.secondary}
                emissiveIntensity={0.24}
                metalness={0.55}
                roughness={0.38}
              />
            </mesh>
            {/* Green Tunic Tabard Sash down center + Gold Belt */}
            <mesh position={[0, -0.06, 0.012]}>
              <planeGeometry args={[0.24, 0.58]} />
              <meshStandardMaterial
                color={pal.primary}
                emissive={pal.primary}
                emissiveIntensity={0.28}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, -0.22, 0.016]}>
              <planeGeometry args={[0.52, 0.075]} />
              <meshStandardMaterial color="#3B2D22" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.22, 0.02]}>
              <planeGeometry args={[0.12, 0.09]} />
              <meshStandardMaterial color={pal.accent ?? '#D9A744'} metalness={0.5} roughness={0.35} />
            </mesh>
            {/* Twin Gold Cloak Medallion Clasps on shoulders */}
            <mesh position={[-0.17, 0.22, 0.02]}>
              <circleGeometry args={[0.055, 14]} />
              <meshStandardMaterial
                color={pal.accent ?? '#E5B84B'}
                emissive={pal.accent ?? '#E5B84B'}
                emissiveIntensity={0.35}
                metalness={0.45}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[0.17, 0.22, 0.02]}>
              <circleGeometry args={[0.055, 14]} />
              <meshStandardMaterial
                color={pal.accent ?? '#E5B84B'}
                emissive={pal.accent ?? '#E5B84B'}
                emissiveIntensity={0.35}
                metalness={0.45}
                roughness={0.35}
              />
            </mesh>
          </group>
        ) : varSpec.outfitStyle === 'open_jacket' ? (
          <group position={[0, 0, 0.04]} rotation={[0, 0, coatSwayZ * 0.4]}>
            {/* Inner slate shirt panel (Victor's signature dorm look!) */}
            <mesh position={[0, -0.01, 0]}>
              <planeGeometry args={[0.22, 0.62]} />
              <meshStandardMaterial color={pal.secondary} emissive={pal.secondary} emissiveIntensity={0.26} roughness={0.92} />
            </mesh>
            {/* Jacket lapel edge lines */}
            <mesh position={[-0.12, 0, 0.004]}>
              <planeGeometry args={[0.018, 0.62]} />
              <meshStandardMaterial color="#2D3D2D" roughness={0.95} />
            </mesh>
            <mesh position={[0.12, 0, 0.004]}>
              <planeGeometry args={[0.018, 0.62]} />
              <meshStandardMaterial color="#2D3D2D" roughness={0.95} />
            </mesh>
            {/* Optional soot scorch patches on singed_scarred variant */}
            {varSpec.sootOverlay && (
              <>
                <mesh position={[-0.08, 0.12, 0.008]} rotation={[0, 0, 0.3]}>
                  <circleGeometry args={[0.09, 10]} />
                  <meshStandardMaterial color="#1F1D1B" transparent opacity={0.55} roughness={1} />
                </mesh>
                <mesh position={[0.14, -0.08, 0.008]} rotation={[0, 0, -0.4]}>
                  <circleGeometry args={[0.08, 10]} />
                  <meshStandardMaterial color="#1F1D1B" transparent opacity={0.48} roughness={1} />
                </mesh>
              </>
            )}
          </group>
        ) : (
          /* Reed's crisp white dress shirt + royal blue necktie */
          <group position={[0, 0, 0.04]}>
            {/* Shirt collar wings */}
            <mesh position={[-0.07, 0.27, 0.004]} rotation={[0, 0, -0.35]}>
              <planeGeometry args={[0.12, 0.07]} />
              <meshStandardMaterial color="#D5D2CA" emissive="#D5D2CA" emissiveIntensity={0.25} roughness={0.9} />
            </mesh>
            <mesh position={[0.07, 0.27, 0.004]} rotation={[0, 0, 0.35]}>
              <planeGeometry args={[0.12, 0.07]} />
              <meshStandardMaterial color="#D5D2CA" emissive="#D5D2CA" emissiveIntensity={0.25} roughness={0.9} />
            </mesh>
            {/* Royal blue necktie */}
            <mesh position={[0, 0.24, 0.008]}>
              <planeGeometry args={[0.05, 0.05]} />
              <meshStandardMaterial color={pal.accent ?? '#2C5AA0'} emissive={pal.accent ?? '#2C5AA0'} emissiveIntensity={0.25} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.04, 0.008]}>
              <planeGeometry args={[0.062, 0.36]} />
              <meshStandardMaterial color={pal.accent ?? '#2C5AA0'} emissive={pal.accent ?? '#2C5AA0'} emissiveIntensity={0.25} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.16, 0.008]} rotation={[0, 0, Math.PI / 4]}>
              <planeGeometry args={[0.046, 0.046]} />
              <meshStandardMaterial color={pal.accent ?? '#2C5AA0'} emissive={pal.accent ?? '#2C5AA0'} emissiveIntensity={0.25} roughness={0.85} />
            </mesh>
          </group>
        )}

        {/* Neck */}
        <mesh position={[0, 0.33, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.085, 0.1, 8]} />
          <meshStandardMaterial color="#E0A57F" emissive="#E0A57F" emissiveIntensity={0.28} roughness={0.88} flatShading />
        </mesh>

        {/* Left Arm (pivots from shoulder) */}
        <group
          position={[-0.29 + armLCur.xOff * st.poseBlendT, 0.22 + armLCur.yOff * st.poseBlendT, 0.05]}
          rotation={[armLRotX, 0, armLRotZ]}
        >
          <mesh geometry={geos.arm} position={[0, -0.19, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={pal.primary} emissive={pal.primary} emissiveIntensity={0.28} roughness={0.88} flatShading />
          </mesh>
          {/* Hand */}
          <mesh position={[0, -0.43, 0.01]} castShadow>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshStandardMaterial
              color={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
              emissive={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
              emissiveIntensity={0.3}
              metalness={varSpec.outfitStyle === 'armored_cloak' ? 0.5 : 0}
              roughness={varSpec.outfitStyle === 'armored_cloak' ? 0.35 : 0.86}
              flatShading
            />
          </mesh>
          {/* Pointing index finger extension when pose is point or point_up */}
          {(st.pose.armL === 'point' || st.pose.armL === 'point_up') && (
            <mesh position={[0, -0.52, 0.01]}>
              <capsuleGeometry args={[0.022, 0.08, 4, 6]} />
              <meshStandardMaterial
                color={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
                emissive={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
                emissiveIntensity={0.3}
                roughness={0.86}
              />
            </mesh>
          )}
          {/* Glowing emerald arcane orb when pose is magic_palm */}
          {st.pose.armL === 'magic_palm' && (
            <group position={[0, -0.5, 0.06]}>
              <mesh>
                <sphereGeometry args={[0.14, 14, 12]} />
                <meshBasicMaterial color="#38F288" transparent opacity={0.88} />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.22, 14, 12]} />
                <meshBasicMaterial color="#38F288" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          )}
        </group>

        {/* Right Arm (pivots from shoulder) */}
        <group
          position={[0.29 + armRCur.xOff * st.poseBlendT, 0.22 + armRCur.yOff * st.poseBlendT, 0.05]}
          rotation={[armRRotX, 0, armRRotZ]}
        >
          <mesh geometry={geos.arm} position={[0, -0.19, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={pal.primary} emissive={pal.primary} emissiveIntensity={0.28} roughness={0.88} flatShading />
          </mesh>
          <mesh position={[0, -0.43, 0.01]} castShadow>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshStandardMaterial
              color={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
              emissive={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
              emissiveIntensity={0.3}
              metalness={varSpec.outfitStyle === 'armored_cloak' ? 0.5 : 0}
              roughness={varSpec.outfitStyle === 'armored_cloak' ? 0.35 : 0.86}
              flatShading
            />
          </mesh>
          {(st.pose.armR === 'point' || st.pose.armR === 'point_up') && (
            <mesh position={[0, -0.52, 0.01]}>
              <capsuleGeometry args={[0.022, 0.08, 4, 6]} />
              <meshStandardMaterial
                color={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
                emissive={varSpec.outfitStyle === 'armored_cloak' ? pal.secondary : pal.skin}
                emissiveIntensity={0.3}
                roughness={0.86}
              />
            </mesh>
          )}
          {st.pose.armR === 'magic_palm' && (
            <group position={[0, -0.5, 0.06]}>
              <mesh>
                <sphereGeometry args={[0.14, 14, 12]} />
                <meshBasicMaterial color="#38F288" transparent opacity={0.88} />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.22, 14, 12]} />
                <meshBasicMaterial color="#38F288" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          )}
        </group>

        {/* Optional Carried Cardboard Packing Box (S10 Expulsion) */}
        {st.carryProp === 'packed_box' && (
          <group position={[0, -0.06, 0.24]} rotation={[0.04, 0, -st.swayZ * 0.5]}>
            {/* Box body */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.52, 0.34, 0.34]} />
              <meshStandardMaterial color="#B5895A" roughness={0.92} flatShading />
            </mesh>
            {/* Front flap crease & tape */}
            <mesh position={[0, 0.08, 0.172]}>
              <planeGeometry args={[0.5, 0.02]} />
              <meshStandardMaterial color="#8A633A" roughness={0.95} />
            </mesh>
            {/* Books & copper coil poking out the top of Victor's packed dorm box */}
            <mesh position={[-0.11, 0.21, -0.02]} rotation={[0, 0.1, 0.14]} castShadow>
              <boxGeometry args={[0.16, 0.15, 0.18]} />
              <meshStandardMaterial color="#2D5A88" roughness={0.85} flatShading />
            </mesh>
            <mesh position={[0.06, 0.20, 0.02]} rotation={[0, -0.15, -0.12]} castShadow>
              <boxGeometry args={[0.14, 0.12, 0.16]} />
              <meshStandardMaterial color="#8C2F39" roughness={0.85} flatShading />
            </mesh>
            <mesh position={[0.16, 0.22, -0.04]} rotation={[0, 0, -0.22]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 0.18, 8]} />
              <meshStandardMaterial color="#C86838" roughness={0.5} metalness={0.3} flatShading />
            </mesh>
          </group>
        )}

        {/* HEAD GROUP */}
        <group position={[0, 0.64, 0.01]} rotation={[0, 0, st.headTiltRad]}>
          {/* Ears */}
          <mesh position={[-0.31, -0.01, 0]} castShadow>
            <circleGeometry args={[0.055, 12]} />
            <meshStandardMaterial color={pal.skin} emissive={pal.skin} emissiveIntensity={0.32} roughness={0.86} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.31, -0.01, 0]} castShadow>
            <circleGeometry args={[0.055, 12]} />
            <meshStandardMaterial color={pal.skin} emissive={pal.skin} emissiveIntensity={0.32} roughness={0.86} side={THREE.DoubleSide} />
          </mesh>

          {/* Main Cartoon Head Shield */}
          <mesh geometry={geos.head} castShadow receiveShadow>
            <meshStandardMaterial
              color={varSpec.steelMask ? '#A7B4C2' : pal.skin}
              emissive={varSpec.steelMask ? '#6F7D8C' : pal.skin}
              emissiveIntensity={varSpec.steelMask ? 0.34 : 0.32}
              metalness={varSpec.steelMask ? 0.65 : 0}
              roughness={varSpec.steelMask ? 0.3 : 0.85}
              flatShading
            />
          </mesh>

          {/* Optional Green Hooded Cloak Framing the Head (Doctor Doom) */}
          {varSpec.hairStyle === 'hooded_cloak' ? (
            <group position={[0, 0.04, -0.02]}>
              <mesh scale={[1.28, 1.24, 1.0]} castShadow>
                <primitive object={geos.head} attach="geometry" />
                <meshStandardMaterial
                  color={pal.primary}
                  emissive={pal.primary}
                  emissiveIntensity={0.28}
                  roughness={0.88}
                  flatShading
                />
              </mesh>
              {/* Pointed dark hood peak */}
              <mesh position={[0, 0.42, -0.02]} castShadow>
                <coneGeometry args={[0.24, 0.24, 5]} />
                <meshStandardMaterial
                  color={pal.primary}
                  emissive={pal.primary}
                  emissiveIntensity={0.28}
                  roughness={0.88}
                  flatShading
                />
              </mesh>
            </group>
          ) : (
            /* Sleek Rounded Cartoon Hair Silhouette matching reference.mp4 puppets */
            <group position={[0, 0.19, 0.012]} rotation={[0, 0, coatSwayZ * 0.55]}>
              {/* Optional flowing back hair Curtain for long_wavy female characters */}
              {varSpec.hairStyle === 'long_wavy' && (
                <group position={[0, -0.34, -0.065]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.74, 0.72, 0.06]} />
                    <meshStandardMaterial color={pal.hair} emissive={pal.hair} emissiveIntensity={0.22} roughness={0.88} flatShading />
                  </mesh>
                  <mesh position={[-0.31, -0.14, 0.02]} castShadow>
                    <cylinderGeometry args={[0.1, 0.13, 0.44, 8]} />
                    <meshStandardMaterial color={pal.hair} emissive={pal.hair} emissiveIntensity={0.22} roughness={0.88} flatShading />
                  </mesh>
                  <mesh position={[0.31, -0.14, 0.02]} castShadow>
                    <cylinderGeometry args={[0.1, 0.13, 0.44, 8]} />
                    <meshStandardMaterial color={pal.hair} emissive={pal.hair} emissiveIntensity={0.22} roughness={0.88} flatShading />
                  </mesh>
                </group>
              )}
              <mesh geometry={geos.hairCap} castShadow>
                <meshStandardMaterial color={pal.hair} emissive={pal.hair} emissiveIntensity={0.22} roughness={0.88} flatShading />
              </mesh>
              {/* Hair shine highlight streak */}
              {varSpec.hairStyle === 'victor_swept' && (
                <mesh position={[0.02, 0.145, 0.055]} rotation={[0, 0, -0.05]}>
                  <planeGeometry args={[0.32, 0.024]} />
                  <meshBasicMaterial color="#4D3B32" />
                </mesh>
              )}
              {varSpec.hairStyle === 'reed_parted' && (
                <>
                  <mesh position={[-0.02, 0.145, 0.055]} rotation={[0, 0, 0.06]}>
                    <planeGeometry args={[0.28, 0.022]} />
                    <meshBasicMaterial color="#7C5A40" />
                  </mesh>
                  <mesh position={[0.21, -0.02, 0.055]} rotation={[0, 0, -0.35]}>
                    <planeGeometry args={[0.13, 0.075]} />
                    <meshStandardMaterial color={pal.hair} emissive={pal.hair} emissiveIntensity={0.22} roughness={0.88} />
                  </mesh>
                </>
              )}
              {varSpec.hairStyle === 'singed_tousled' && (
                <>
                  <mesh position={[-0.17, 0.25, 0.02]} rotation={[0, 0, 0.42]} castShadow>
                    <coneGeometry args={[0.065, 0.15, 4]} />
                    <meshStandardMaterial color="#1F1917" emissive="#1F1917" emissiveIntensity={0.2} roughness={0.95} flatShading />
                  </mesh>
                  <mesh position={[0.02, 0.27, 0.02]} rotation={[0, 0, -0.12]} castShadow>
                    <coneGeometry args={[0.075, 0.17, 4]} />
                    <meshStandardMaterial color="#1F1917" emissive="#1F1917" emissiveIntensity={0.2} roughness={0.95} flatShading />
                  </mesh>
                  <mesh position={[0.19, 0.24, 0.02]} rotation={[0, 0, -0.45]} castShadow>
                    <coneGeometry args={[0.06, 0.14, 4]} />
                    <meshStandardMaterial color="#1F1917" emissive="#1F1917" emissiveIntensity={0.2} roughness={0.95} flatShading />
                  </mesh>
                </>
              )}
            </group>
          )}

          {/* FACIAL FEATURES (steel mask faceplate OR expressive cartoon face) */}
          {!isBackFacing && varSpec.steelMask && (
            <group position={[0, 0, 0.048]}>
              {/* Riveted cold steel brow ridge & nasal seam */}
              <mesh position={[0, 0.15, 0.002]}>
                <planeGeometry args={[0.5, 0.055]} />
                <meshStandardMaterial color="#6D7A8A" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, -0.02, 0.002]}>
                <planeGeometry args={[0.04, 0.24]} />
                <meshStandardMaterial color="#7C8A9A" metalness={0.6} roughness={0.35} />
              </mesh>
              {/* Menacing dark eye sockets + glowing stern pupils */}
              <mesh position={[-0.115, 0.045, 0.004]} rotation={[0, 0, -0.12]}>
                <planeGeometry args={[0.17, 0.075]} />
                <meshBasicMaterial color="#11161C" />
              </mesh>
              <mesh position={[0.115, 0.045, 0.004]} rotation={[0, 0, 0.12]}>
                <planeGeometry args={[0.17, 0.075]} />
                <meshBasicMaterial color="#11161C" />
              </mesh>
              <mesh position={[-0.11 + st.eyeShiftX * 0.5, 0.045, 0.006]}>
                <circleGeometry args={[0.028, 12]} />
                <meshBasicMaterial color="#E6F4FF" />
              </mesh>
              <mesh position={[0.11 + st.eyeShiftX * 0.5, 0.045, 0.006]}>
                <circleGeometry args={[0.028, 12]} />
                <meshBasicMaterial color="#E6F4FF" />
              </mesh>
              {/* Steel mouth grille & rivets */}
              <mesh position={[0, -0.155, 0.004]}>
                <planeGeometry args={[0.28, 0.1]} />
                <meshBasicMaterial color="#1A2028" />
              </mesh>
              {[-0.09, -0.03, 0.03, 0.09].map((gx, i) => (
                <mesh key={i} position={[gx, -0.155, 0.007]}>
                  <planeGeometry args={[0.022, 0.088]} />
                  <meshStandardMaterial color="#9BA9B8" metalness={0.6} roughness={0.35} />
                </mesh>
              ))}
              {[
                [-0.22, -0.14],
                [0.22, -0.14],
                [-0.21, 0.15],
                [0.21, 0.15],
              ].map(([rx, ry], idx) => (
                <mesh key={idx} position={[rx, ry, 0.007]}>
                  <circleGeometry args={[0.02, 10]} />
                  <meshStandardMaterial color="#586472" metalness={0.7} roughness={0.3} />
                </mesh>
              ))}
            </group>
          )}
          {!isBackFacing && !varSpec.steelMask && (
            <group position={[0, 0, 0.044]}>
              {/* EYES: Large overlapping white cartoon ovals matching reference.mp4 */}
              {st.isBlinking || st.pose.eyes === 'closed_happy' || st.pose.eyes === 'closed_sad' ? (
                <>
                  <mesh position={[-0.11, 0.04, 0.005]}>
                    <planeGeometry args={[0.16, 0.018]} />
                    <meshBasicMaterial color="#231A16" />
                  </mesh>
                  <mesh position={[0.11, 0.04, 0.005]}>
                    <planeGeometry args={[0.16, 0.018]} />
                    <meshBasicMaterial color="#231A16" />
                  </mesh>
                </>
              ) : (
                <group position={[0, 0.045, 0]}>
                  {/* Left & Right White Sclera Ovals */}
                  <mesh position={[-0.105, 0, 0]} scale={[1.08, 0.88, 1]}>
                    <circleGeometry args={[0.112, 20]} />
                    <meshBasicMaterial color="#FAF8F4" />
                  </mesh>
                  <mesh position={[0.105, 0, 0]} scale={[1.08, 0.88, 1]}>
                    <circleGeometry args={[0.112, 20]} />
                    <meshBasicMaterial color="#FAF8F4" />
                  </mesh>

                  {/* Left Iris + Pupil + Catchlight */}
                  <group position={[-0.085 + st.eyeShiftX, st.eyeShiftY, 0.004]}>
                    <mesh>
                      <circleGeometry args={[irisRadius, 16]} />
                      <meshBasicMaterial color="#5E3A22" />
                    </mesh>
                    <mesh position={[0, 0, 0.002]}>
                      <circleGeometry args={[pupilRadius, 14]} />
                      <meshBasicMaterial color="#181210" />
                    </mesh>
                    <mesh position={[-0.013, 0.014, 0.004]}>
                      <circleGeometry args={[0.011, 10]} />
                      <meshBasicMaterial color="#FFFFFF" />
                    </mesh>
                  </group>

                  {/* Right Iris + Pupil + Catchlight */}
                  <group position={[0.085 + st.eyeShiftX, st.eyeShiftY, 0.004]}>
                    <mesh>
                      <circleGeometry args={[irisRadius, 16]} />
                      <meshBasicMaterial color="#5E3A22" />
                    </mesh>
                    <mesh position={[0, 0, 0.002]}>
                      <circleGeometry args={[pupilRadius, 14]} />
                      <meshBasicMaterial color="#181210" />
                    </mesh>
                    <mesh position={[-0.013, 0.014, 0.004]}>
                      <circleGeometry args={[0.011, 10]} />
                      <meshBasicMaterial color="#FFFFFF" />
                    </mesh>
                  </group>

                  {/* Half-lidded / Angry Squint upper eyelids matching dorm_wide.png & fling_reed.png */}
                  {isHalfLidded && (
                    <group position={[0, 0.065, 0.009]}>
                      <mesh
                        position={[-0.105, 0, 0]}
                        rotation={[0, 0, st.pose.eyes === 'angry_squint' ? -0.22 : 0]}
                      >
                        <planeGeometry args={[0.25, 0.09]} />
                        <meshStandardMaterial color={pal.skin} emissive={pal.skin} emissiveIntensity={0.32} roughness={0.85} />
                      </mesh>
                      <mesh
                        position={[0.105, 0, 0]}
                        rotation={[0, 0, st.pose.eyes === 'angry_squint' ? 0.22 : 0]}
                      >
                        <planeGeometry args={[0.25, 0.09]} />
                        <meshStandardMaterial color={pal.skin} emissive={pal.skin} emissiveIntensity={0.32} roughness={0.85} />
                      </mesh>
                      {/* Crisp upper lid crease line */}
                      <mesh
                        position={[-0.105, -0.044, 0.002]}
                        rotation={[0, 0, st.pose.eyes === 'angry_squint' ? -0.22 : 0]}
                      >
                        <planeGeometry args={[0.23, 0.009]} />
                        <meshBasicMaterial color="#B57E5D" />
                      </mesh>
                      <mesh
                        position={[0.105, -0.044, 0.002]}
                        rotation={[0, 0, st.pose.eyes === 'angry_squint' ? 0.22 : 0]}
                      >
                        <planeGeometry args={[0.23, 0.009]} />
                        <meshBasicMaterial color="#B57E5D" />
                      </mesh>
                    </group>
                  )}
                </group>
              )}

              {/* EYEBROWS */}
              <mesh position={[-0.115, browConfig.y, 0.014]} rotation={[0, 0, browConfig.lRot]}>
                <planeGeometry args={[0.155, 0.032]} />
                <meshBasicMaterial color="#231915" />
              </mesh>
              <mesh position={[0.115, browConfig.y, 0.014]} rotation={[0, 0, browConfig.rRot]}>
                <planeGeometry args={[0.155, 0.032]} />
                <meshBasicMaterial color="#231915" />
              </mesh>

              {/* MOUTH SHAPES (instant 1-frame swaps matching reference acting economy) */}
              <group position={[0, -0.155, 0.012]}>
                {st.pose.mouth === 'neutral' && (
                  <mesh>
                    <planeGeometry args={[0.145, 0.022]} />
                    <meshBasicMaterial color="#231A16" />
                  </mesh>
                )}
                {st.pose.mouth === 'smile' && (
                  <group>
                    <mesh rotation={[0, 0, 0.05]}>
                      <planeGeometry args={[0.15, 0.022]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                    <mesh position={[0.07, 0.016, 0]} rotation={[0, 0, 0.55]}>
                      <planeGeometry args={[0.04, 0.018]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                    <mesh position={[-0.07, 0.016, 0]} rotation={[0, 0, -0.55]}>
                      <planeGeometry args={[0.04, 0.018]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                  </group>
                )}
                {st.pose.mouth === 'grin' && (
                  <group>
                    <mesh>
                      <planeGeometry args={[0.2, 0.072]} />
                      <meshBasicMaterial color="#1F1714" />
                    </mesh>
                    <mesh position={[0, 0, 0.002]}>
                      <planeGeometry args={[0.18, 0.052]} />
                      <meshBasicMaterial color="#FFFFFF" />
                    </mesh>
                    <mesh position={[0, 0, 0.004]}>
                      <planeGeometry args={[0.18, 0.008]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                  </group>
                )}
                {st.pose.mouth === 'frown' && (
                  <group>
                    <mesh position={[0, 0.01, 0]}>
                      <planeGeometry args={[0.14, 0.022]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                    <mesh position={[-0.075, -0.01, 0]} rotation={[0, 0, 0.5]}>
                      <planeGeometry args={[0.045, 0.018]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                    <mesh position={[0.075, -0.01, 0]} rotation={[0, 0, -0.5]}>
                      <planeGeometry args={[0.045, 0.018]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                  </group>
                )}
                {(st.pose.mouth === 'open_gasp' || st.pose.mouth === 'shout') && (
                  <group>
                    <mesh scale={[1.25, st.pose.mouth === 'shout' ? 1.15 : 0.9, 1]}>
                      <circleGeometry args={[0.068, 16]} />
                      <meshBasicMaterial color="#261414" />
                    </mesh>
                    <mesh position={[0, -0.032, 0.002]} scale={[1.1, 0.6, 1]}>
                      <circleGeometry args={[0.042, 12]} />
                      <meshBasicMaterial color="#B94B4B" />
                    </mesh>
                  </group>
                )}
                {st.pose.mouth === 'gritted' && (
                  <group>
                    {/* Victor's iconic clenched white teeth snarl from fling_reed.png & scarred_victor.png */}
                    <mesh>
                      <planeGeometry args={[0.21, 0.078]} />
                      <meshBasicMaterial color="#1B1513" />
                    </mesh>
                    <mesh position={[0, 0, 0.002]}>
                      <planeGeometry args={[0.188, 0.056]} />
                      <meshBasicMaterial color="#FAF8F4" />
                    </mesh>
                    {/* Horizontal teeth divider */}
                    <mesh position={[0, 0, 0.004]}>
                      <planeGeometry args={[0.188, 0.008]} />
                      <meshBasicMaterial color="#231A16" />
                    </mesh>
                    {/* Vertical teeth dividers */}
                    {[-0.055, 0, 0.055].map((tx, idx) => (
                      <mesh key={idx} position={[tx, 0, 0.004]}>
                        <planeGeometry args={[0.008, 0.056]} />
                        <meshBasicMaterial color="#231A16" />
                      </mesh>
                    ))}
                  </group>
                )}
              </group>

              {/* SCAR & SOOT OVERLAY (singed_scarred variant matching scarred_victor.png!) */}
              {varSpec.scarOverlay !== 'none' && (
                <group position={[0, 0, 0.016]}>
                  {/* Crimson-brown vertical cheek scar */}
                  <mesh position={[-0.155, -0.125, 0]} rotation={[0, 0, 0.08]}>
                    <planeGeometry args={[0.024, 0.21]} />
                    <meshBasicMaterial color="#8F2D2B" />
                  </mesh>
                  <mesh position={[-0.146, -0.125, 0.001]} rotation={[0, 0, 0.08]}>
                    <planeGeometry args={[0.009, 0.19]} />
                    <meshBasicMaterial color="#C86D63" />
                  </mesh>
                  {/* Brow scar nick */}
                  <mesh position={[-0.095, 0.22, 0]} rotation={[0, 0, -0.35]}>
                    <planeGeometry args={[0.02, 0.095]} />
                    <meshBasicMaterial color="#8F2D2B" />
                  </mesh>
                  {varSpec.sootOverlay && (
                    <>
                      <mesh position={[0.15, -0.11, -0.002]}>
                        <circleGeometry args={[0.075, 10]} />
                        <meshBasicMaterial color="#2A221E" transparent opacity={0.34} />
                      </mesh>
                      <mesh position={[-0.12, 0.14, -0.002]}>
                        <circleGeometry args={[0.06, 10]} />
                        <meshBasicMaterial color="#2A221E" transparent opacity={0.28} />
                      </mesh>
                    </>
                  )}
                </group>
              )}
            </group>
          )}
        </group>
      </group>
    </group>
  );
};
