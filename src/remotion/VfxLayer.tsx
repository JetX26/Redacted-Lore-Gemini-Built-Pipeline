import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { CompiledShot, CompiledVfxEvent } from '../schema/timeline';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 4);
}

/**
 * 3D-space VFX primitives rendered inside <ThreeCanvas /> (emerald flares, jagged lightning arcs,
 * billowing flat-shaded smoke/dust bursts, poof swap clouds).
 */
export const VfxLayer3D: React.FC<{
  events: CompiledVfxEvent[];
  localFrame: number;
  fps: number;
}> = ({ events, localFrame, fps }) => {
  const puffSeeds = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => {
        const a = (i / 18) * Math.PI * 2 + 0.18;
        const ring = i < 6 ? 0.36 : i < 12 ? 0.72 : 1.05;
        return {
          dx: Math.cos(a) * ring * (0.78 + (i % 3) * 0.24),
          dy: 0.18 + Math.abs(Math.sin(a * 1.15)) * 0.85 * ring + (i % 4) * 0.15,
          dz: 0.28 + ((i % 3) * 0.12),
          r: (i < 6 ? 0.42 : 0.28 + (i % 4) * 0.08),
          isCore: i < 6,
          shade: i % 3 === 0 ? '#F2F0E8' : i % 3 === 1 ? '#CBD2D9' : '#96A0AB',
        };
      }),
    []
  );

  return (
    <group>
      {events.map((ev) => {
        const dt = localFrame - ev.localFrame;
        if (dt < 0 || dt > ev.durationFrames) return null;
        const t = clamp01(dt / Math.max(1, ev.durationFrames));
        const color = ev.colorHex ?? '#38D878';

        if (ev.preset === 'emerald_flare') {
          const pulse = 1 + 0.14 * Math.sin((dt / fps) * 32);
          const radius = (0.28 + easeOutCubic(Math.min(1, t * 2.2)) * 0.56) * ev.scale * pulse;
          const opacity = t < 0.85 ? 0.52 : ((1 - t) / 0.15) * 0.52;
          return (
            <group key={ev.id} position={ev.pos}>
              <mesh>
                <ringGeometry args={[radius * 0.76, radius, 28]} />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={opacity}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh position={[0, 0, 0.02]}>
                <circleGeometry args={[radius * 0.55, 24]} />
                <meshBasicMaterial
                  color="#A8FFD2"
                  transparent
                  opacity={opacity * 0.38}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            </group>
          );
        }

        if (ev.preset === 'lightning_arc') {
          // Flickering jagged electric bolt arcs cycling deterministically every 2 frames
          const stepIdx = Math.floor(dt / 2);
          const jitter = Math.sin(stepIdx * 12.9898) * 0.22;
          const segments = [
            { x: -0.58, y: 0.2 + jitter * 0.35, rot: -0.38 + jitter, w: 0.42 },
            { x: -0.2, y: 0.06 - jitter * 0.28, rot: 0.48 - jitter, w: 0.44 },
            { x: 0.2, y: 0.18 + jitter * 0.42, rot: -0.44 + jitter * 0.5, w: 0.42 },
            { x: 0.58, y: 0.04 - jitter * 0.32, rot: 0.36, w: 0.4 },
          ];
          const vis = dt % 3 !== 2 ? 0.95 : 0.48;
          return (
            <group key={ev.id} position={ev.pos} scale={[ev.scale, ev.scale, ev.scale]}>
              {segments.map((seg, idx) => (
                <group key={idx} position={[seg.x, seg.y, 0.08]} rotation={[0, 0, seg.rot]}>
                  <mesh>
                    <planeGeometry args={[seg.w, 0.052]} />
                    <meshBasicMaterial
                      color={color}
                      transparent
                      opacity={vis * 0.58}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                    />
                  </mesh>
                  <mesh position={[0, 0, 0.01]}>
                    <planeGeometry args={[seg.w, 0.018]} />
                    <meshBasicMaterial
                      color="#F4FFF8"
                      transparent
                      opacity={vis}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          );
        }

        if (ev.preset === 'smoke_dust_burst' || ev.preset === 'poof_swap') {
          const spread = easeOutQuart(t);
          const fade = t < 0.62 ? 0.94 : Math.max(0, 0.94 * (1 - (t - 0.62) / 0.38));
          const hasFieryTint = Boolean(ev.colorHex && /^#(ff|f[4-9a-f]|e[0-9a-f]|d[0-9a-f])/i.test(ev.colorHex));
          return (
            <group key={ev.id} position={[ev.pos[0], ev.pos[1], ev.pos[2] + 0.32]}>
              {puffSeeds.map((p, idx) => {
                const s = (0.48 + spread * 1.15) * ev.scale;
                const px = p.dx * (0.35 + spread * 1.35);
                const py = p.dy * (0.3 + spread * 1.35) + t * 0.35;
                const fillHex = p.isCore && hasFieryTint ? (ev.colorHex ?? '#FF6B35') : p.shade;
                return (
                  <group key={idx} position={[px, py, p.dz]} scale={[s, s, s]}>
                    {/* Crisp dark cartoon outline backing for unmistakable billowing silhouette */}
                    <mesh position={[0, 0, -0.02]}>
                      <circleGeometry args={[p.r * 1.12, 16]} />
                      <meshBasicMaterial
                        color={hasFieryTint && p.isCore ? '#7A1F12' : '#2E343D'}
                        transparent
                        opacity={fade * 0.72}
                        depthWrite={false}
                      />
                    </mesh>
                    {/* Main billowing smoke / ember cloud puff */}
                    <mesh>
                      <circleGeometry args={[p.r, 16]} />
                      <meshBasicMaterial
                        color={fillHex}
                        transparent
                        opacity={fade}
                        depthWrite={false}
                      />
                    </mesh>
                  </group>
                );
              })}
            </group>
          );
        }

        return null;
      })}
    </group>
  );
};

/**
 * Generates an N-pointed crisp geometric starburst polygon path for 2D explosion VFX
 * matching `animation-and-motion.md` Primitive G.
 */
function buildStarburstPoints(
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number,
  rotationRad: number
): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotationRad + (i * Math.PI) / spikes;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * Screen-space 2D Impact VFX Layer (Layer 5 above ThreeCanvas):
 * - 2D geometric multi-layered starburst explosion (`starburst`)
 * - 1-frame pure white flash (`flash_1f`)
 * - Subtle atmospheric vignette on dark shots
 */
export const VfxLayer2D: React.FC<{
  shot: CompiledShot;
  localFrame: number;
  width: number;
  height: number;
}> = ({ shot, localFrame, width, height }) => {
  const isDarkMood = shot.stateName === 'surge_night' || shot.stateName === 'aftermath_dim';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      {/* Subtle atmospheric dark mood vignette for surge_night & aftermath_dim */}
      {isDarkMood && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              shot.stateName === 'surge_night'
                ? 'radial-gradient(ellipse at 58% 48%, rgba(56,216,120,0.08) 0%, rgba(12,18,24,0.48) 100%)'
                : 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 42%, rgba(10,14,20,0.52) 100%)',
          }}
        />
      )}

      {/* 2D Geometric Starburst & 1-Frame Impact White Flash */}
      {shot.vfx.map((ev) => {
        const dt = localFrame - ev.localFrame;
        if (dt < 0 || dt >= ev.durationFrames) return null;

        if (ev.preset === 'starburst') {
          const t = clamp01(dt / Math.max(1, ev.durationFrames - 1));
          // Fast pop 0.25 -> 1.15 -> 0.55 & fade matching Primitive G
          const scale =
            t < 0.4
              ? 0.25 + easeOutCubic(t / 0.4) * 0.9
              : 1.15 - ((t - 0.4) / 0.6) * 0.55;
          const opacity = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
          const cx = width * 0.56;
          const cy = height * 0.46;
          const baseR = 460 * ev.scale * scale;

          return (
            <svg
              key={ev.id}
              width={width}
              height={height}
              style={{ position: 'absolute', inset: 0, opacity }}
            >
              {/* Outer emerald starburst ring */}
              <polygon
                points={buildStarburstPoints(cx, cy, 14, baseR * 1.12, baseR * 0.48, 0.14 + t * 0.25)}
                fill={ev.colorHex ?? '#38D878'}
              />
              {/* Mid bright yellow-mint impact burst */}
              <polygon
                points={buildStarburstPoints(cx, cy, 12, baseR * 0.82, baseR * 0.34, -0.18 - t * 0.2)}
                fill="#D8FF8A"
              />
              {/* Hot white-cream inner starburst core */}
              <polygon
                points={buildStarburstPoints(cx, cy, 10, baseR * 0.52, baseR * 0.22, 0.32)}
                fill="#FFFCE6"
              />
              {/* Flying crisp geometric energy shards */}
              {Array.from({ length: 10 }).map((_, idx) => {
                const ang = (idx / 10) * Math.PI * 2 + 0.3;
                const dist = baseR * (0.95 + t * 0.55);
                const sx = cx + Math.cos(ang) * dist;
                const sy = cy + Math.sin(ang) * dist;
                return (
                  <rect
                    key={idx}
                    x={sx - 12}
                    y={sy - 12}
                    width={24}
                    height={24}
                    fill={idx % 2 === 0 ? '#7CFFB2' : '#FFF4B0'}
                    transform={`rotate(${(ang * 180) / Math.PI + 45} ${sx} ${sy})`}
                  />
                );
              })}
            </svg>
          );
        }

        if (ev.preset === 'flash_1f') {
          return (
            <div
              key={ev.id}
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: ev.colorHex ?? '#FFFFFF',
                opacity: dt === 0 ? 0.96 : 0.45,
              }}
            />
          );
        }

        return null;
      })}
    </div>
  );
};
