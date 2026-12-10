import * as THREE from 'three';
import type { CharacterRigSpec } from '../schema/episode';
import type { CompiledActor, CompiledShot, CompiledShotProp } from '../schema/timeline';
import { getActorHandWorldPoint } from './PuppetRig3D';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeOutBack(t: number, overshoot = 1.25): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export interface EvaluatedShotPropState {
  visible: boolean;
  pos: THREE.Vector3;
  rotation: [number, number, number];
  scale: number;
  glintProgress: number;
  emeraldGlow: number;
}

function resolveHandPos(
  actorId: string | undefined,
  shot: CompiledShot,
  cast: Record<string, CharacterRigSpec>,
  localFrame: number,
  globalFrame: number,
  fps: number,
  fallbackPos: [number, number, number]
): THREE.Vector3 {
  const actor: CompiledActor | undefined = actorId
    ? shot.actors.find((a) => a.characterId === actorId)
    : shot.actors[0];
  if (!actor) return new THREE.Vector3(...fallbackPos);
  const rigSpec = cast[actor.characterId];
  if (!rigSpec) return new THREE.Vector3(...fallbackPos);
  return getActorHandWorldPoint(actor, rigSpec, localFrame, globalFrame, fps);
}

/**
 * Pure deterministic evaluator for generic per-shot <Prop25D /> props and their anchor-triggered behaviors:
 * `appear`, `glint`, `move_to_slot`, `drop_and_roll`, `levitate`, `vanish`.
 * Shared identically by <Stage3D />, compile-time frustum validator, and offline Vision-QA verifier.
 */
export function evaluateShotPropState(
  prop: CompiledShotProp,
  shot: CompiledShot,
  cast: Record<string, CharacterRigSpec>,
  localFrame: number,
  globalFrame: number,
  fps: number
): EvaluatedShotPropState {
  const globalSec = globalFrame / fps;

  // Base position (world slot or live attached actor right-hand point)
  let pos =
    prop.slot === 'hand_prop_R'
      ? resolveHandPos(prop.attachActorId, shot, cast, localFrame, globalFrame, fps, prop.pos)
      : new THREE.Vector3(...prop.pos);

  let rotX = prop.rotation[0];
  let rotY = prop.rotation[1];
  let rotZ = prop.rotation[2];
  let scale = prop.scale;
  let visible = prop.initiallyVisible;
  let glintProgress = -1;
  let emeraldGlow = prop.emissiveHex ? 0.35 : 0;

  for (const beh of prop.behaviors) {
    const dt = localFrame - beh.localFrame;
    const dur = Math.max(1, beh.durationFrames);

    if (beh.type === 'appear') {
      if (dt < 0) {
        visible = false;
      } else {
        visible = true;
        const t = clamp01(dt / dur);
        scale *= Math.max(0.01, easeOutBack(t, 1.3));
      }
      continue;
    }

    if (dt < 0) continue;
    const t = clamp01(dt / dur);

    switch (beh.type) {
      case 'glint': {
        if (dt <= dur) {
          glintProgress = t;
        }
        break;
      }
      case 'move_to_slot': {
        const startPos = pos.clone();
        let target: THREE.Vector3;
        if (beh.targetSlot === 'hand_prop_R') {
          target = resolveHandPos(
            beh.targetActorId ?? prop.attachActorId,
            shot,
            cast,
            localFrame,
            globalFrame,
            fps,
            beh.targetPos ?? prop.pos
          );
        } else if (beh.targetPos) {
          target = new THREE.Vector3(...beh.targetPos);
        } else {
          target = startPos.clone();
        }
        const eased = easeOutCubic(t);
        pos.lerpVectors(startPos, target, eased);
        // Gentle kinetic arc lift during flight
        pos.y += Math.sin(eased * Math.PI) * 0.18;
        break;
      }
      case 'drop_and_roll': {
        const startPos = pos.clone();
        const target = beh.targetPos ? new THREE.Vector3(...beh.targetPos) : startPos.clone();
        const eased = easeOutCubic(t);
        const bounce = t < 0.65 ? Math.abs(Math.sin((t / 0.65) * Math.PI * 2.5)) * (1 - t / 0.65) * 0.55 : 0;
        pos.x = THREE.MathUtils.lerp(startPos.x, target.x, eased);
        pos.z = THREE.MathUtils.lerp(startPos.z, target.z, eased);
        pos.y = THREE.MathUtils.lerp(startPos.y + 0.55, target.y, eased) + bounce;
        rotZ -= eased * Math.PI * 2.2;
        break;
      }
      case 'levitate': {
        const lift = easeOutCubic(t) * 0.34;
        const bob = Math.sin(globalSec * 3.4 + prop.id.length) * 0.06 * Math.min(1, t * 2);
        pos.y += lift + bob;
        rotZ += Math.sin(globalSec * 2.1) * 0.05;
        emeraldGlow = Math.max(emeraldGlow, 0.55 * easeOutCubic(t));
        break;
      }
      case 'vanish': {
        if (t >= 1) {
          visible = false;
          scale = 0;
        } else {
          scale *= Math.max(0.01, 1 - easeOutCubic(t));
        }
        break;
      }
    }
  }

  return {
    visible,
    pos,
    rotation: [rotX, rotY, rotZ],
    scale,
    glintProgress,
    emeraldGlow,
  };
}
