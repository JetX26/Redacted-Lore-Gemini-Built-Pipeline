import React, { useMemo } from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import type { CompiledShot } from '../../schema/timeline';
import { SceneEnvironmentFx25D } from './SceneEnvironmentFx25D';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeOutQuad(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
}

function easeInOutSine(t: number): number {
  const x = clamp01(t);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

function applyEase(t: number, easing: 'linear' | 'easeOutQuad' | 'easeInOutSine' | 'dampedShake'): number {
  if (easing === 'easeOutQuad') return easeOutQuad(t);
  if (easing === 'easeInOutSine') return easeInOutSine(t);
  return clamp01(t);
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export interface IllustratedScene25DProps {
  shot: CompiledShot;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}

/**
 * Style-Locked Illustrated 2.5D Scene Renderer (<IllustratedScene25D />):
 * Brings cached 16:9 cartoon scene art to life at 30 fps with:
 * - Deterministic cinematic camera motion (push_in, pull_out, pan, dolly, axial_punch, shake + micro-breathing)
 * - Word-anchored Frame A -> Frame B 1-frame state swaps with optional flash & damped impact shake
 * - Layered 2D atmospheric VFX overlays (snow, embers, cosmic_dust, dust_motes, god_rays, fire_flicker, emerald_sparks, dream_sparkles)
 */
export const IllustratedScene25D: React.FC<IllustratedScene25DProps> = ({
  shot,
  localFrame,
  globalFrame,
  fps,
  width,
  height,
}) => {
  const scene = shot.illustratedScene;
  if (!scene) return null;

  const totalDur = Math.max(1, shot.durationFrames - 1);
  const progress = clamp01(localFrame / totalDur);
  const globalSec = globalFrame / fps;
  const localSec = localFrame / fps;

  // 1. Frame A -> Frame B exact 1-frame word-anchored swap
  const hasSwap = Boolean(scene.imageBPublicPath && scene.swapLocalFrame !== undefined);
  const isAfterSwap = hasSwap && localFrame >= (scene.swapLocalFrame ?? 999999);

  // 2. Deterministic Camera Motion
  const motion: NonNullable<NonNullable<CompiledShot['illustratedScene']>['cameraMotion']> =
    scene.cameraMotion ?? {
      type: 'push_in',
      initialScale: 1.0,
      originX: 50,
      originY: 50,
      amount: 0.06,
      panX: 0,
      panY: 0,
      easing: 'easeOutQuad',
      shakeDurationMs: 420,
      shakeIntensity: 18,
      punchScale: 1.12,
      microBreathing: true,
    };

  const easedP = applyEase(progress, motion.easing);
  let scale = motion.initialScale ?? 1.0;
  let tx = 0;
  let ty = 0;
  let rotDeg = 0;

  // Baseline overscan so pan/shake/breathing never reveal canvas edges
  const initScale = motion.initialScale ?? 1.0;
  const baseOverscan =
    motion.type === 'static'
      ? initScale
      : Math.max(
          initScale,
          1.02,
          1.0 +
            (Math.abs(motion.panX) + Math.abs(motion.panY) > 0 ? 0.06 : 0.0) +
            (scene.swapShakeIntensity > 0 || motion.type === 'shake' ? 0.045 : 0.0)
        );

  if (motion.type === 'push_in') {
    scale = baseOverscan + easedP * motion.amount;
    tx = (motion.panX ?? 0) * easedP;
    ty = (motion.panY ?? 0) * easedP;
  } else if (motion.type === 'pull_out') {
    // e.g. CAM_PULL_FINALE (1.10 -> 1.00)
    scale = 1.0 + (1 - easedP) * motion.amount;
    tx = (motion.panX ?? 0) * (1 - easedP);
    ty = (motion.panY ?? 0) * (1 - easedP);
  } else if (motion.type === 'pan' || motion.type === 'dolly') {
    scale = Math.max(baseOverscan, 1.05) + easedP * motion.amount;
    tx = (motion.panX ?? 0) * (easedP - 0.5);
    ty = (motion.panY ?? 0) * (easedP - 0.5);
  } else if (motion.type === 'axial_punch') {
    const punched = motion.punchLocalFrame !== undefined && localFrame >= motion.punchLocalFrame;
    scale = baseOverscan + easedP * motion.amount + (punched ? (motion.punchScale ?? 1.12) - 1.0 : 0);
  } else if (motion.type === 'shake') {
    scale = baseOverscan + easedP * motion.amount;
  }

  // Subtle living micro-breathing (disabled on dead-still static rug-pull beats)
  if (motion.microBreathing && motion.type !== 'static') {
    scale += Math.sin(localSec * 2.1) * 0.0035;
    ty += Math.sin(localSec * 1.45 + 0.6) * 2.2;
  }

  // Damped camera shake from cameraMotion.shakeLocalFrame
  if (motion.shakeLocalFrame !== undefined && localFrame >= motion.shakeLocalFrame) {
    const dt = localFrame - motion.shakeLocalFrame;
    const dur = Math.max(1, motion.shakeDurationFrames ?? 12);
    if (dt <= dur) {
      const decay = Math.pow(1 - dt / dur, 1.7);
      const amp = (motion.shakeIntensity ?? 18) * decay;
      tx += Math.sin(dt * 3.7) * amp;
      ty += Math.cos(dt * 4.9) * amp * 0.72;
      rotDeg += Math.sin(dt * 2.9) * decay * 1.15;
    }
  }

  // Damped camera shake from Frame A -> Frame B swap impact
  if (
    hasSwap &&
    scene.swapShakeIntensity > 0 &&
    scene.swapLocalFrame !== undefined &&
    localFrame >= scene.swapLocalFrame
  ) {
    const dt = localFrame - scene.swapLocalFrame;
    const dur = Math.max(1, scene.swapShakeDurationFrames ?? 14);
    if (dt <= dur) {
      const decay = Math.pow(1 - dt / dur, 1.6);
      const amp = scene.swapShakeIntensity * decay;
      tx += Math.sin(dt * 4.1 + 0.5) * amp;
      ty += Math.cos(dt * 5.3) * amp * 0.75;
      rotDeg += Math.sin(dt * 3.3) * decay * 1.3;
    }
  }

  // Swap 1-frame (or N-frame) flash
  const showSwapFlash =
    hasSwap &&
    Boolean(scene.swapFlashHex) &&
    scene.swapFlashFrames > 0 &&
    scene.swapLocalFrame !== undefined &&
    localFrame >= scene.swapLocalFrame &&
    localFrame < scene.swapLocalFrame + scene.swapFlashFrames;

  // Deterministic particle arrays memoized once
  const particles = useMemo(() => {
    const snow = Array.from({ length: 54 }, (_, i) => ({
      x0: seededUnit(i * 11 + 1) * 1920,
      y0: seededUnit(i * 11 + 2) * 1080,
      r: i < 14 ? 5.5 + seededUnit(i * 11 + 3) * 4.5 : 2.0 + seededUnit(i * 11 + 3) * 3.0,
      vy: i < 14 ? 195 + seededUnit(i * 11 + 4) * 90 : 95 + seededUnit(i * 11 + 4) * 75,
      vx: -38 - seededUnit(i * 11 + 5) * 42,
      swayPhase: seededUnit(i * 11 + 6) * Math.PI * 2,
      opacity: i < 14 ? 0.55 : 0.75,
    }));

    const embers = Array.from({ length: 44 }, (_, i) => ({
      x0: seededUnit(i * 17 + 101) * 1920,
      y0: seededUnit(i * 17 + 102) * 1080,
      r: 2.2 + seededUnit(i * 17 + 103) * 4.2,
      vy: -(110 + seededUnit(i * 17 + 104) * 180),
      swayAmp: 18 + seededUnit(i * 17 + 105) * 45,
      phase: seededUnit(i * 17 + 106) * Math.PI * 2,
      color: i % 3 === 0 ? '#FFE27A' : i % 3 === 1 ? '#FF8B38' : '#FF4726',
    }));

    const motes = Array.from({ length: 40 }, (_, i) => ({
      x0: seededUnit(i * 23 + 201) * 1920,
      y0: seededUnit(i * 23 + 202) * 1080,
      r: 1.8 + seededUnit(i * 23 + 203) * 3.2,
      vx: (seededUnit(i * 23 + 204) - 0.5) * 28,
      vy: -(8 + seededUnit(i * 23 + 205) * 22),
      phase: seededUnit(i * 23 + 206) * Math.PI * 2,
    }));

    const sparks = Array.from({ length: 34 }, (_, i) => ({
      angle: (i / 34) * Math.PI * 2 + seededUnit(i * 29 + 301) * 0.4,
      dist: 120 + seededUnit(i * 29 + 302) * 520,
      r: 2.5 + seededUnit(i * 29 + 303) * 4.0,
      speed: 0.9 + seededUnit(i * 29 + 304) * 1.4,
      phase: seededUnit(i * 29 + 305) * Math.PI * 2,
    }));

    return { snow, embers, motes, sparks };
  }, []);

  const vfxSet = new Set(scene.vfxPresets ?? []);
  const firePulse = 0.55 + 0.45 * Math.sin(globalSec * 9.2) * Math.cos(globalSec * 4.7);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0C0F14', overflow: 'hidden' }}>
      {/* Base 2.5D Illustrated Scene Layer with smooth deterministic camera transform */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(5)}) rotate(${rotDeg.toFixed(3)}deg)`,
          transformOrigin: `${motion.originX ?? 50}% ${motion.originY ?? 50}%`,
          willChange: 'transform',
        }}
      >
        <Img
          src={staticFile(scene.imagePublicPath)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: isAfterSwap ? 0 : 1,
          }}
        />
        {scene.imageBPublicPath && (
          <Img
            src={staticFile(scene.imageBPublicPath)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: isAfterSwap ? 1 : 0,
            }}
          />
        )}
        {/* World-locked 24fps animated environmental elements (sconces, campfires, clouds, lightning, glints) */}
        <SceneEnvironmentFx25D
          shotId={shot.id}
          vfxPresets={scene.vfxPresets}
          globalFrame={globalFrame}
          localFrame={localFrame}
          fps={fps}
          width={width}
          height={height}
          isAfterSwap={isAfterSwap}
        />
      </div>

      {/* Atmospheric God Rays (University Lab daylight window shafts) */}
      {vfxSet.has('god_rays') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          <defs>
            <linearGradient id={`godRay_${shot.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF2C6" stopOpacity="0.24" />
              <stop offset="65%" stopColor="#FFE4A3" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#FFE4A3" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g
            transform={`translate(${(Math.sin(globalSec * 0.65) * 26).toFixed(1)}, 0)`}
            opacity={(0.76 + 0.24 * Math.sin(globalSec * 1.45)).toFixed(3)}
          >
            <polygon points="1220,-40 1560,-40 940,1120 480,1120" fill={`url(#godRay_${shot.id})`} />
            <polygon points="1540,-40 1840,-40 1380,1120 1020,1120" fill={`url(#godRay_${shot.id})`} opacity="0.7" />
          </g>
        </svg>
      )}

      {/* Warm Fire / Hellfire Flicker Edge Glow */}
      {vfxSet.has('fire_flicker') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(ellipse at 50% 82%, rgba(255, 118, 42, 0.24) 0%, rgba(255, 68, 24, 0.08) 46%, rgba(0, 0, 0, 0) 78%)',
            opacity: (0.45 + firePulse * 0.45).toFixed(3),
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Animated Emerald Arcane Glow & Crackling Sparks */}
      {vfxSet.has('emerald_sparks') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          <defs>
            <radialGradient id={`emeraldGlow_${shot.id}`} cx="50%" cy="48%" r="48%">
              <stop offset="0%" stopColor="#62FFAD" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#26E07B" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#14B860" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect
            x="0"
            y="0"
            width="1920"
            height="1080"
            fill={`url(#emeraldGlow_${shot.id})`}
            opacity={(0.65 + 0.35 * Math.sin(globalSec * 8.5)).toFixed(3)}
          />
          {particles.sparks.map((s, idx) => {
            const a = s.angle + globalSec * s.speed * 0.55;
            const driftR = s.dist + Math.sin(globalSec * 2.4 + s.phase) * 32;
            const sx = 960 + Math.cos(a) * driftR * 1.15;
            const sy = 500 + Math.sin(a) * driftR * 0.62 - ((globalSec * 45 + idx * 17) % 120);
            const alpha = 0.35 + 0.65 * Math.abs(Math.sin(globalSec * 5.2 + s.phase));
            return (
              <g key={idx} opacity={alpha.toFixed(3)}>
                <circle cx={sx.toFixed(1)} cy={sy.toFixed(1)} r={(s.r * 2.2).toFixed(1)} fill="#2EE885" opacity="0.35" />
                <circle cx={sx.toFixed(1)} cy={sy.toFixed(1)} r={s.r.toFixed(1)} fill="#C8FFE0" />
              </g>
            );
          })}
        </svg>
      )}

      {/* Drifting Cosmic Dust / Warm Dust Motes / Dream Sparkles */}
      {(vfxSet.has('cosmic_dust') || vfxSet.has('dust_motes') || vfxSet.has('dream_sparkles')) && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          {particles.motes.map((m, idx) => {
            const mx = ((m.x0 + m.vx * globalSec) % 1920 + 1920) % 1920;
            const my = ((m.y0 + m.vy * globalSec) % 1080 + 1080) % 1080;
            const twinkle = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(globalSec * 3.1 + m.phase));
            const fill = vfxSet.has('dream_sparkles')
              ? idx % 2 === 0
                ? '#FFF3B0'
                : '#F3DCFF'
              : vfxSet.has('cosmic_dust')
                ? idx % 3 === 0
                  ? '#B8E0FF'
                  : '#DCEEFF'
                : '#FFEBC2';
            if (vfxSet.has('dream_sparkles') && idx % 4 === 0) {
              const s = m.r * 2.4 * (0.7 + 0.4 * twinkle);
              return (
                <path
                  key={idx}
                  d={`M ${mx} ${my - s} L ${mx + s * 0.28} ${my - s * 0.28} L ${mx + s} ${my} L ${mx + s * 0.28} ${my + s * 0.28} L ${mx} ${my + s} L ${mx - s * 0.28} ${my + s * 0.28} L ${mx - s} ${my} L ${mx - s * 0.28} ${my - s * 0.28} Z`}
                  fill={fill}
                  opacity={(twinkle * 0.85).toFixed(3)}
                />
              );
            }
            return (
              <circle
                key={idx}
                cx={mx.toFixed(1)}
                cy={my.toFixed(1)}
                r={m.r.toFixed(1)}
                fill={fill}
                opacity={(twinkle * 0.65).toFixed(3)}
              />
            );
          })}
        </svg>
      )}

      {/* Rising Fiery Embers (Campfire / Demon Bargain / Hellfire) */}
      {vfxSet.has('embers') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          {particles.embers.map((e, idx) => {
            const ey = ((e.y0 + e.vy * globalSec) % 1160 + 1160) % 1160 - 40;
            const ex =
              ((e.x0 + Math.sin(globalSec * 2.2 + e.phase) * e.swayAmp + globalSec * 18) % 1920 + 1920) % 1920;
            const flicker = 0.45 + 0.55 * Math.abs(Math.sin(globalSec * 7.5 + e.phase));
            return (
              <g key={idx} opacity={flicker.toFixed(3)}>
                <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r={(e.r * 2.1).toFixed(1)} fill={e.color} opacity="0.32" />
                <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r={e.r.toFixed(1)} fill={e.color} />
              </g>
            );
          })}
        </svg>
      )}

      {/* Layered Falling Snow (Latveria winter exterior shots) */}
      {vfxSet.has('snow') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          {particles.snow.map((s, idx) => {
            const sx =
              ((s.x0 + s.vx * globalSec + Math.sin(globalSec * 1.6 + s.swayPhase) * 28) % 1960 + 1960) % 1960 - 20;
            const sy = ((s.y0 + s.vy * globalSec) % 1120 + 1120) % 1120 - 20;
            return (
              <circle
                key={idx}
                cx={sx.toFixed(1)}
                cy={sy.toFixed(1)}
                r={s.r.toFixed(1)}
                fill="#F4F8FF"
                opacity={s.opacity}
              />
            );
          })}
        </svg>
      )}

      {/* Subtle Cinematic Vignette */}
      {scene.vignetteOpacity > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 56%, rgba(6,9,14,${scene.vignetteOpacity.toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Exact 1-Frame Transformation / Detonation Flash */}
      {showSwapFlash && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              scene.swapFlashHex === '#FFFDF0'
                ? 'radial-gradient(circle at 50% 45%, #FFFFFF 0%, #FFF6C8 55%, rgba(255, 244, 195, 0.88) 100%)'
                : scene.swapFlashHex ?? '#FFFFFF',
            opacity: 0.96,
          }}
        />
      )}
    </AbsoluteFill>
  );
};
