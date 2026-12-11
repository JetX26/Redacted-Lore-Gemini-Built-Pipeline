import React, { useMemo } from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import type { CompiledShot } from '../../schema/timeline';
import { Puppet25D } from './Puppet25D';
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

export interface ParallaxStage25DProps {
  shot: CompiledShot;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}

/**
 * 3-Plane Multi-Depth Parallax Stage (<ParallaxStage25D />):
 * - Plane 1 (BG 0.82x): Empty Location Master PNG (`S8_latveria_camp.png`, `S1_throne_hall.png`, etc.)
 * - Plane 2 (MG 1.00x): Live 24fps <Puppet25D /> cutout rigs + live elliptical floor shadows + lighting tint
 * - Plane 3 (FG 1.22x): Subtle out-of-focus foreground framing silhouettes (snowy pines, stone columns, dusk branches)
 * - 24fps Atmospheric VFX: snow, embers, emerald sparks, cosmic dust, fire flicker, vignette
 */
export const ParallaxStage25D: React.FC<ParallaxStage25DProps> = ({
  shot,
  localFrame,
  globalFrame,
  fps,
  width,
  height,
}) => {
  const stage = shot.parallaxStage;
  if (!stage) return null;

  const totalDur = Math.max(1, shot.durationFrames - 1);
  const progress = clamp01(localFrame / totalDur);
  const globalSec = globalFrame / fps;
  const localSec = localFrame / fps;

  const motion = stage.cameraMotion ?? {
    type: 'push_in' as const,
    initialScale: 1.02,
    originX: 50,
    originY: 55,
    amount: 0.06,
    panX: 0,
    panY: 0,
    easing: 'easeOutQuad' as const,
    shakeDurationMs: 420,
    shakeIntensity: 18,
    punchScale: 1.1,
    microBreathing: true,
  };

  const easedP = applyEase(progress, motion.easing);
  const initScale = motion.initialScale ?? 1.0;

  let camDeltaScale = 0;
  let camTx = 0;
  let camTy = 0;
  let camRotDeg = 0;

  if (motion.type === 'push_in') {
    camDeltaScale = easedP * motion.amount;
    camTx = (motion.panX ?? 0) * easedP;
    camTy = (motion.panY ?? 0) * easedP;
  } else if (motion.type === 'pull_out') {
    camDeltaScale = (1 - easedP) * motion.amount;
    camTx = (motion.panX ?? 0) * (1 - easedP);
    camTy = (motion.panY ?? 0) * (1 - easedP);
  } else if (motion.type === 'pan' || motion.type === 'dolly') {
    camDeltaScale = easedP * motion.amount;
    camTx = (motion.panX ?? 0) * (easedP - 0.5);
    camTy = (motion.panY ?? 0) * (easedP - 0.5);
  } else if (motion.type === 'axial_punch') {
    const punched = motion.punchLocalFrame !== undefined && localFrame >= motion.punchLocalFrame;
    camDeltaScale = easedP * motion.amount + (punched ? (motion.punchScale ?? 1.1) - 1.0 : 0);
  }

  if (motion.microBreathing && motion.type !== 'static') {
    camDeltaScale += Math.sin(localSec * 1.9) * 0.003;
    camTy += Math.sin(localSec * 1.35 + 0.5) * 1.8;
  }

  if (motion.shakeLocalFrame !== undefined && localFrame >= motion.shakeLocalFrame) {
    const dt = localFrame - motion.shakeLocalFrame;
    const dur = Math.max(1, motion.shakeDurationFrames ?? 10);
    if (dt <= dur) {
      const decay = Math.pow(1 - dt / dur, 1.7);
      const amp = (motion.shakeIntensity ?? 16) * decay;
      camTx += Math.sin(dt * 3.9) * amp;
      camTy += Math.cos(dt * 5.1) * amp * 0.7;
      camRotDeg += Math.sin(dt * 3.1) * decay * 1.0;
    }
  }

  const originStr = `${motion.originX ?? 50}% ${motion.originY ?? 55}%`;

  // Plane 1: Background (0.82x parallax + overscan margin so canvas edges never peek)
  const bgOverscan = Math.max(1.04, initScale, 1.0 + (Math.abs(motion.panX ?? 0) + Math.abs(motion.panY ?? 0)) / 950);
  const bgScale = bgOverscan + camDeltaScale * stage.backdropDepth;
  const bgTx = camTx * stage.backdropDepth;
  const bgTy = camTy * stage.backdropDepth;

  // Plane 2: Midground Puppet Stage (1.0x)
  const mgScale = initScale + camDeltaScale;
  const mgTx = camTx;
  const mgTy = camTy;

  // Plane 3: Foreground Framing Silhouettes (1.22x)
  const fgScale = Math.max(1.02, initScale) + camDeltaScale * stage.foregroundDepth;
  const fgTx = camTx * stage.foregroundDepth;
  const fgTy = camTy * stage.foregroundDepth;

  // Sort puppets back-to-front by ground Y
  const sortedPuppets = useMemo(
    () => [...stage.puppets].sort((a, b) => a.pos[1] - b.pos[1]),
    [stage.puppets]
  );

  // Deterministic 24fps atmospheric particles
  const particles = useMemo(() => {
    const snowFar = Array.from({ length: 34 }, (_, i) => ({
      x0: seededUnit(i * 13 + 7) * 1920,
      y0: seededUnit(i * 13 + 8) * 1080,
      r: 1.8 + seededUnit(i * 13 + 9) * 2.2,
      vy: 82 + seededUnit(i * 13 + 10) * 58,
      vx: -28 - seededUnit(i * 13 + 11) * 32,
      phase: seededUnit(i * 13 + 12) * Math.PI * 2,
      opacity: 0.55 + seededUnit(i * 13 + 13) * 0.25,
    }));
    const snowNear = Array.from({ length: 18 }, (_, i) => ({
      x0: seededUnit(i * 19 + 41) * 1920,
      y0: seededUnit(i * 19 + 42) * 1080,
      r: 4.5 + seededUnit(i * 19 + 43) * 4.5,
      vy: 185 + seededUnit(i * 19 + 44) * 95,
      vx: -54 - seededUnit(i * 19 + 45) * 44,
      phase: seededUnit(i * 19 + 46) * Math.PI * 2,
      opacity: 0.42 + seededUnit(i * 19 + 47) * 0.25,
    }));
    const embers = Array.from({ length: 36 }, (_, i) => ({
      x0: 450 + seededUnit(i * 17 + 101) * 1020,
      y0: seededUnit(i * 17 + 102) * 1080,
      r: 2.0 + seededUnit(i * 17 + 103) * 3.8,
      vy: -(95 + seededUnit(i * 17 + 104) * 155),
      swayAmp: 16 + seededUnit(i * 17 + 105) * 38,
      phase: seededUnit(i * 17 + 106) * Math.PI * 2,
      color: i % 3 === 0 ? '#FFE27A' : i % 3 === 1 ? '#FF903B' : '#FF5129',
    }));
    const sparks = Array.from({ length: 32 }, (_, i) => ({
      angle: (i / 32) * Math.PI * 2 + seededUnit(i * 29 + 301) * 0.35,
      dist: 130 + seededUnit(i * 29 + 302) * 480,
      r: 2.4 + seededUnit(i * 29 + 303) * 3.8,
      speed: 1.0 + seededUnit(i * 29 + 304) * 1.3,
      phase: seededUnit(i * 29 + 305) * Math.PI * 2,
    }));
    return { snowFar, snowNear, embers, sparks };
  }, []);

  const vfxSet = new Set(stage.vfxPresets ?? []);
  const firePulse = 0.55 + 0.45 * Math.sin(globalSec * 8.6) * Math.cos(globalSec * 4.3);

  const hasArcaneCaster = sortedPuppets.some((p) => p.arcaneHands);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0B0F18', overflow: 'hidden' }}>
      {/* PLANE 1 (0.82x): Empty Location Master Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate3d(${bgTx.toFixed(2)}px, ${bgTy.toFixed(2)}px, 0) scale(${bgScale.toFixed(5)}) rotate(${(camRotDeg * 0.82).toFixed(3)}deg)`,
          transformOrigin: originStr,
          willChange: 'transform',
        }}
      >
        <Img
          src={staticFile(stage.backdropPublicPath)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
        {/* World-locked 24fps environmental elements (campfire flames, sconces, clouds, streetlamps, ritual circle) */}
        <SceneEnvironmentFx25D
          shotId={shot.id}
          vfxPresets={stage.vfxPresets}
          globalFrame={globalFrame}
          localFrame={localFrame}
          fps={fps}
          width={width}
          height={height}
        />
        {/* Far-plane falling snow behind characters */}
        {vfxSet.has('snow') && (
          <svg
            width={width}
            height={height}
            viewBox="0 0 1920 1080"
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
          >
            {particles.snowFar.map((s, idx) => {
              const sx =
                ((s.x0 + s.vx * globalSec + Math.sin(globalSec * 1.4 + s.phase) * 22) % 1960 + 1960) % 1960 - 20;
              const sy = ((s.y0 + s.vy * globalSec) % 1120 + 1120) % 1120 - 20;
              return (
                <circle
                  key={idx}
                  cx={sx.toFixed(1)}
                  cy={sy.toFixed(1)}
                  r={s.r.toFixed(1)}
                  fill="#EBF4FF"
                  opacity={s.opacity}
                />
              );
            })}
          </svg>
        )}
      </div>

      {/* PLANE 2 (1.00x): Live <Puppet25D /> Acting Plane + Floor Contact Shadows */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate3d(${mgTx.toFixed(2)}px, ${mgTy.toFixed(2)}px, 0) scale(${mgScale.toFixed(5)}) rotate(${camRotDeg.toFixed(3)}deg)`,
          transformOrigin: originStr,
          willChange: 'transform',
        }}
      >
        {hasArcaneCaster && (
          <svg
            width={width}
            height={height}
            viewBox="0 0 1920 1080"
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
          >
            <g
              transform={`translate(960, 520) rotate(${(globalSec * 28).toFixed(2)})`}
              opacity={(0.65 + 0.25 * Math.sin(globalSec * 6.5)).toFixed(3)}
            >
              <circle cx={0} cy={0} r={310} fill="none" stroke="#36F28E" strokeWidth="4" strokeDasharray="24 14" />
              <circle cx={0} cy={0} r={255} fill="none" stroke="#9CFFCA" strokeWidth="2.5" strokeDasharray="10 18" />
              <polygon
                points="0,-240 208,120 -208,120"
                fill="none"
                stroke="#2BE07F"
                strokeWidth="2.5"
                opacity="0.7"
              />
              <polygon
                points="0,240 208,-120 -208,-120"
                fill="none"
                stroke="#2BE07F"
                strokeWidth="2.5"
                opacity="0.7"
              />
            </g>
          </svg>
        )}

        {sortedPuppets.map((actor) => (
          <Puppet25D
            key={actor.id}
            actor={actor}
            lighting={stage.lighting}
            calibration={stage.calibration}
            localFrame={localFrame}
            globalFrame={globalFrame}
            fps={fps}
          />
        ))}
      </div>

      {/* PLANE 3 (1.22x): Subtle Foreground Framing Silhouettes for True 3-Plane Parallax */}
      {stage.foregroundSilhouette !== 'none' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: `translate3d(${fgTx.toFixed(2)}px, ${fgTy.toFixed(2)}px, 0) scale(${fgScale.toFixed(5)}) rotate(${(camRotDeg * 1.15).toFixed(3)}deg)`,
            transformOrigin: originStr,
            pointerEvents: 'none',
            filter: 'blur(2.8px)',
            willChange: 'transform',
          }}
        >
          <svg width={width} height={height} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>
            {stage.foregroundSilhouette === 'pine_trees_snow' && (
              <g opacity="0.88">
                {/* Far-left foreground snowy pine boughs */}
                <path
                  d="M -60,-30 L 210,-30 L 145,75 L 220,105 L 115,215 L 175,260 L 65,375 L 120,455 L 15,595 L 85,745 L 110,1120 L -60,1120 Z"
                  fill="#102129"
                />
                <path
                  d="M -40,-20 L 200,-20 L 142,68 L 195,92 L 105,195 L 155,235 L 55,340 L -40,310 Z"
                  fill="#8EA2C2"
                  opacity="0.22"
                />
                {/* Far-right foreground snowy pine boughs */}
                <path
                  d="M 1980,-30 L 1710,-30 L 1775,75 L 1700,105 L 1805,215 L 1745,260 L 1855,375 L 1800,455 L 1905,595 L 1835,745 L 1810,1120 L 1980,1120 Z"
                  fill="#102129"
                />
                <path
                  d="M 1960,-20 L 1720,-20 L 1778,68 L 1725,92 L 1815,195 L 1765,235 L 1865,340 L 1960,310 Z"
                  fill="#8EA2C2"
                  opacity="0.22"
                />
                {/* Soft dark snowy foreground ground bank at very bottom corners */}
                <path d="M -40,1015 Q 240,985 480,1085 L -40,1085 Z" fill="#182238" opacity="0.55" />
                <path d="M 1960,1015 Q 1680,985 1440,1085 L 1960,1085 Z" fill="#182238" opacity="0.55" />
              </g>
            )}
            {stage.foregroundSilhouette === 'stone_columns' && (
              <g opacity="0.72">
                <rect x="-30" y="-20" width="140" height="1120" fill="#12141E" />
                <rect x="1810" y="-20" width="140" height="1120" fill="#12141E" />
              </g>
            )}
            {stage.foregroundSilhouette === 'dusk_branches' && (
              <g opacity="0.82" fill="#1A151B">
                <path d="M -30,-20 L 290,-20 L 190,120 L 260,155 L 110,270 L 40,420 L -30,450 Z" />
                <path d="M 1950,-20 L 1630,-20 L 1730,120 L 1660,155 L 1810,270 L 1880,420 L 1950,450 Z" />
              </g>
            )}
          </svg>
        </div>
      )}

      {/* ATMOSPHERE & 24 FPS FOREGROUND VFX */}
      {vfxSet.has('fire_flicker') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(ellipse at 50% 82%, rgba(255, 132, 48, 0.22) 0%, rgba(255, 76, 26, 0.08) 44%, rgba(0, 0, 0, 0) 76%)',
            opacity: (0.42 + firePulse * 0.44).toFixed(3),
            mixBlendMode: 'screen',
          }}
        />
      )}

      {vfxSet.has('emerald_sparks') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          {particles.sparks.map((s, idx) => {
            const a = s.angle + globalSec * s.speed * 0.55;
            const driftR = s.dist + Math.sin(globalSec * 2.4 + s.phase) * 30;
            const sx = 960 + Math.cos(a) * driftR * 1.1;
            const sy = 500 + Math.sin(a) * driftR * 0.62 - ((globalSec * 45 + idx * 17) % 120);
            const alpha = 0.35 + 0.65 * Math.abs(Math.sin(globalSec * 5.2 + s.phase));
            return (
              <g key={idx} opacity={alpha.toFixed(3)}>
                <circle cx={sx.toFixed(1)} cy={sy.toFixed(1)} r={(s.r * 2.1).toFixed(1)} fill="#2EE885" opacity="0.35" />
                <circle cx={sx.toFixed(1)} cy={sy.toFixed(1)} r={s.r.toFixed(1)} fill="#C8FFE0" />
              </g>
            );
          })}
        </svg>
      )}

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
              ((e.x0 + Math.sin(globalSec * 2.2 + e.phase) * e.swayAmp + globalSec * 15) % 1920 + 1920) % 1920;
            const flicker = 0.42 + 0.58 * Math.abs(Math.sin(globalSec * 7.2 + e.phase));
            return (
              <g key={idx} opacity={flicker.toFixed(3)}>
                <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r={(e.r * 2.1).toFixed(1)} fill={e.color} opacity="0.32" />
                <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r={e.r.toFixed(1)} fill={e.color} />
              </g>
            );
          })}
        </svg>
      )}

      {vfxSet.has('snow') && (
        <svg
          width={width}
          height={height}
          viewBox="0 0 1920 1080"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          {particles.snowNear.map((s, idx) => {
            const sx =
              ((s.x0 + s.vx * globalSec + Math.sin(globalSec * 1.8 + s.phase) * 34) % 1960 + 1960) % 1960 - 20;
            const sy = ((s.y0 + s.vy * globalSec) % 1120 + 1120) % 1120 - 20;
            return (
              <circle
                key={idx}
                cx={sx.toFixed(1)}
                cy={sy.toFixed(1)}
                r={s.r.toFixed(1)}
                fill="#F4F9FF"
                opacity={s.opacity}
              />
            );
          })}
        </svg>
      )}

      {/* Subtle Cinematic Vignette */}
      {stage.vignetteOpacity > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 54%, rgba(6,9,16,${stage.vignetteOpacity.toFixed(3)}) 100%)`,
          }}
        />
      )}
    </AbsoluteFill>
  );
};
