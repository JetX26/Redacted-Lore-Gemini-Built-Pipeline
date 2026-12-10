import React from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CompiledShot } from '../schema/timeline';

export interface DeterministicCameraState {
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
  rollRad: number;
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

/**
 * Pure deterministic camera state computation from (shot, localFrame, fps).
 * Identically consumed by <CameraRig /> (3D WebGL) AND synchronous 3D->2D <IntroCallout /> projection.
 * Never uses useFrame or React state.
 */
export function computeShotCameraState(
  shot: CompiledShot,
  localFrame: number,
  fps: number
): DeterministicCameraState {
  const basePos = new THREE.Vector3(...shot.camera.pos);
  const baseLookAt = new THREE.Vector3(...shot.camera.lookAt);
  let fov = shot.camera.fov;
  let rollRad = 0;

  const t = clamp01(localFrame / Math.max(1, shot.durationFrames - 1));
  const timeSec = localFrame / fps;
  const globalSec = (shot.startFrame + localFrame) / fps;

  // Living World: subtle deterministic micro-camera breathing so no static shot feels frozen
  const breathX = Math.sin(globalSec * 0.85) * 0.014;
  const breathY = Math.cos(globalSec * 0.62) * 0.011;
  basePos.x += breathX;
  basePos.y += breathY;
  baseLookAt.x += breathX * 0.35;
  baseLookAt.y += breathY * 0.35;

  const motion = shot.cameraMotion;
  if (motion) {
    const eased = motion.easing === 'easeOutQuad' ? easeOutQuad(t) : t;
    const dir = baseLookAt.clone().sub(basePos);

    switch (motion.type) {
      case 'push_in': {
        const amt = motion.amount ?? 0.08;
        // Combine subtle forward dolly + FOV zoom for crisp 1.00 -> 1.08 cinematic push
        basePos.addScaledVector(dir, amt * 0.45 * eased);
        fov = shot.camera.fov / (1 + amt * 0.55 * eased);
        break;
      }
      case 'pull_out': {
        // CAM_PULL_FINALE: starts zoomed in (e.g. 1.10x) and settles smoothly to 1.00x
        const amt = motion.amount ?? 0.1;
        const zoomFactor = 1 + amt * (1 - eased);
        fov = shot.camera.fov / zoomFactor;
        basePos.addScaledVector(dir, amt * 0.25 * (1 - eased));
        break;
      }
      case 'dolly': {
        const delta = motion.dollyDelta ?? [0.45, 0, -0.35];
        basePos.x += delta[0] * eased;
        basePos.y += delta[1] * eased;
        basePos.z += delta[2] * eased;
        baseLookAt.x += delta[0] * 0.28 * eased;
        break;
      }
      case 'axial_punch': {
        const amt = motion.amount ?? 0.05;
        fov = shot.camera.fov / (1 + amt * eased);
        if (motion.punchLocalFrame !== undefined && localFrame >= motion.punchLocalFrame) {
          fov /= motion.punchScale ?? 1.14;
        }
        break;
      }
      case 'shake': {
        const amt = motion.amount ?? 0.06;
        fov = shot.camera.fov / (1 + amt * eased);
        break;
      }
      case 'static':
      default:
        break;
    }

    // Damped impact shake (FPS-agnostic seconds formula: e^(-5t) * sin(45t))
    if (motion.shakeLocalFrame !== undefined && localFrame >= motion.shakeLocalFrame) {
      const shakeSec = (localFrame - motion.shakeLocalFrame) / fps;
      const maxShakeSec = (motion.shakeDurationFrames ?? Math.round(0.46 * fps)) / fps;
      if (shakeSec >= 0 && shakeSec <= maxShakeSec) {
        const decay = Math.exp(-5.5 * shakeSec);
        const amp = (motion.shakeIntensity ?? 0.22) * decay;
        const sx = Math.sin(48 * shakeSec) * amp;
        const sy = Math.cos(61 * shakeSec) * amp * 0.72;
        basePos.x += sx;
        basePos.y += sy;
        baseLookAt.x += sx * 0.55;
        baseLookAt.y += sy * 0.55;
        rollRad = Math.sin(42 * shakeSec) * 0.032 * decay;
      }
    }

    // Optional instant axial punch-in even on non-axial_punch base motions
    if (
      motion.type !== 'axial_punch' &&
      motion.punchLocalFrame !== undefined &&
      localFrame >= motion.punchLocalFrame
    ) {
      fov /= motion.punchScale ?? 1.14;
    }
  }

  // Keep unused timeSec clean while preserving deterministic signature
  void timeSec;

  return {
    pos: basePos,
    lookAt: baseLookAt,
    fov,
    rollRad,
  };
}

/**
 * Synchronous deterministic 3D -> 2D projection using pure THREE.PerspectiveCamera
 * + .updateMatrixWorld(true) + .updateProjectionMatrix() + .project().
 * Zero useFrame, zero setState.
 */
export function projectWorldPointToScreen(
  worldPoint: THREE.Vector3,
  camState: DeterministicCameraState,
  width: number,
  height: number
): { x: number; y: number; visible: boolean } {
  const cam = new THREE.PerspectiveCamera(camState.fov, width / height, 0.1, 100);
  cam.position.copy(camState.pos);
  cam.up.set(Math.sin(camState.rollRad), Math.cos(camState.rollRad), 0);
  cam.lookAt(camState.lookAt);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const ndc = worldPoint.clone().project(cam);
  return {
    x: (ndc.x * 0.5 + 0.5) * width,
    y: (-ndc.y * 0.5 + 0.5) * height,
    visible: ndc.z >= -1 && ndc.z <= 1,
  };
}

/**
 * Synchronous R3F camera applier (no useFrame / no setState).
 */
export const CameraRig: React.FC<{
  camState: DeterministicCameraState;
}> = ({ camState }) => {
  const { camera } = useThree();

  camera.position.copy(camState.pos);
  camera.up.set(Math.sin(camState.rollRad), Math.cos(camState.rollRad), 0);
  if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - camState.fov) > 1e-4) {
    camera.fov = camState.fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(camState.lookAt);
  camera.updateMatrixWorld(true);

  return null;
};
