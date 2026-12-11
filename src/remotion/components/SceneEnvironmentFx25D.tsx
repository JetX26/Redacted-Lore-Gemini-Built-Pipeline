import React, { useMemo } from 'react';
import type { IllustratedVfxPreset } from '../../schema/episode';

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates a deterministic jagged SVG polyline path between (x1, y1) and (x2, y2)
 * that snaps crisply on 2-frame intervals (authentic 24fps animated lightning crackle).
 */
function buildLightningBoltPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  jitterPx: number,
  seed: number
): string {
  const pts: string[] = [`M ${x1.toFixed(1)} ${y1.toFixed(1)}`];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const offset = (seededUnit(seed + i * 19.7) - 0.5) * 2 * jitterPx * envelope;
    const px = x1 + dx * t + nx * offset;
    const py = y1 + dy * t + ny * offset;
    pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  pts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  return pts.join(' ');
}

export interface SceneEnvironmentFx25DProps {
  shotId: string;
  vfxPresets: IllustratedVfxPreset[];
  globalFrame: number;
  localFrame: number;
  fps: number;
  width: number;
  height: number;
  isAfterSwap?: boolean;
}

/**
 * World-Locked 24 fps Environmental Element Animator (<SceneEnvironmentFx25D />):
 * Mounted INSIDE the background camera transform plane of both <IllustratedScene25D />
 * and <ParallaxStage25D /> so sconces, campfires, ritual circles, streetlamps, clouds,
 * Doombot eye glints, and lightning bolts stay 100% locked to the painted architecture
 * during every push, pull, pan, dolly, and shake!
 */
export const SceneEnvironmentFx25D: React.FC<SceneEnvironmentFx25DProps> = ({
  shotId,
  vfxPresets,
  globalFrame,
  localFrame,
  fps,
  width,
  height,
  isAfterSwap = false,
}) => {
  const vfxSet = new Set(vfxPresets);
  const globalSec = globalFrame / fps;
  const localSec = localFrame / fps;

  // Precompute deterministic coordinate tables once
  const tables = useMemo(() => {
    // Perspective-aligned Doombot ranks in S3 courtyard (x=720..1860, y=625..870)
    const doombotEyes: Array<{ x: number; y: number; r: number; phase: number }> = [];
    for (let row = 0; row < 6; row++) {
      const tRow = row / 5;
      const y = 632 + tRow * 228;
      const xStart = 720 + tRow * 65;
      const xEnd = 1865;
      const cols = 10 + row * 2;
      for (let col = 0; col < cols; col++) {
        const u = col / Math.max(1, cols - 1);
        const jitterX = (seededUnit(row * 73 + col * 17) - 0.5) * 18;
        const jitterY = (seededUnit(row * 97 + col * 23) - 0.5) * 10;
        doombotEyes.push({
          x: xStart + u * (xEnd - xStart) + jitterX,
          y: y + jitterY,
          r: 1.8 + tRow * 1.9,
          phase: seededUnit(row * 41 + col * 59) * Math.PI * 2,
        });
      }
    }

    // Medieval town warm window lantern glints in S5 valley
    const townLanterns = Array.from({ length: 34 }, (_, i) => ({
      x: 110 + seededUnit(i * 31 + 5) * 1700,
      y: 485 + seededUnit(i * 31 + 9) * 315,
      r: 2.2 + seededUnit(i * 31 + 13) * 2.6,
      phase: seededUnit(i * 31 + 17) * Math.PI * 2,
    }));

    return { doombotEyes, townLanterns };
  }, []);

  const hasAny =
    vfxSet.has('throne_hall_fx') ||
    vfxSet.has('arcane_rune_rings') ||
    vfxSet.has('doombot_glints') ||
    vfxSet.has('kingdom_shimmer') ||
    vfxSet.has('doomstadt_lamps') ||
    vfxSet.has('moonlit_clouds') ||
    vfxSet.has('campfire_flame') ||
    vfxSet.has('ritual_circle_pulse') ||
    vfxSet.has('hellfire_turbulence') ||
    vfxSet.has('emerald_lightning');

  if (!hasAny) return null;

  const uid = shotId.replace(/[^a-zA-Z0-9_]/g, '_');

  // Flicker oscillators (multi-harmonic organic 24fps flicker)
  const flameFlickerA = 0.5 + 0.3 * Math.sin(globalSec * 11.4) + 0.2 * Math.cos(globalSec * 6.7);
  const flameFlickerB = 0.5 + 0.32 * Math.sin(globalSec * 9.1 + 1.4) + 0.18 * Math.cos(globalSec * 14.3);

  // Lightning crackle bucket (snaps cleanly every 2 frames @ 24fps)
  const boltStep = Math.floor(globalFrame / 2);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 1920 1080"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
    >
      <defs>
        <radialGradient id={`planetAura_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#65D6FF" stopOpacity="0.34" />
          <stop offset="52%" stopColor="#7C5CFF" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#2A1D66" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`sconceGlow_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#D8FFEA" stopOpacity="0.88" />
          <stop offset="35%" stopColor="#35F296" stopOpacity="0.46" />
          <stop offset="72%" stopColor="#14B86E" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0E6B42" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`campBounce_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFBA52" stopOpacity="0.44" />
          <stop offset="45%" stopColor="#FF7A26" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#FF4A18" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`lampGlow_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.72" />
          <stop offset="38%" stopColor="#FFB84D" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF8A24" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`ritualGlow_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF5277" stopOpacity="0.42" />
          <stop offset="62%" stopColor="#FF264D" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#B80D2B" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`hellfireGlow_${uid}`} cx="50%" cy="55%" r="52%">
          <stop offset="0%" stopColor="#FFD25A" stopOpacity="0.38" />
          <stop offset="48%" stopColor="#FF6824" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#B81D0A" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`moonGlow_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF9DF" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#BFD4FF" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#6C82B5" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. THRONE HALL: Fractured-planet cosmic aura pulse + 4 emerald wall-sconce glows */}
      {vfxSet.has('throne_hall_fx') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {/* Fractured planet pulsing cosmic corona */}
          <ellipse
            cx={960}
            cy={415}
            rx={285 + Math.sin(globalSec * 2.1) * 16}
            ry={275 + Math.sin(globalSec * 2.1) * 14}
            fill={`url(#planetAura_${uid})`}
            opacity={(0.65 + 0.3 * Math.sin(globalSec * 2.4)).toFixed(3)}
          />
          {/* Subtle fractured-planet inner cyan rim shimmer */}
          <circle
            cx={960}
            cy={415}
            r={212 + Math.cos(globalSec * 1.8) * 5}
            fill="none"
            stroke="#78E4FF"
            strokeWidth="2.5"
            strokeDasharray="18 28"
            opacity={(0.22 + 0.14 * Math.sin(globalSec * 3.1)).toFixed(3)}
            transform={`rotate(${(globalSec * 6).toFixed(2)} 960 415)`}
          />
          {/* 4 Emerald Wall Sconces locked to exact S1_throne_hall positions */}
          {[
            { x: 260, y: 342, r: 95, ph: 0.2 },
            { x: 412, y: 512, r: 68, ph: 1.7 },
            { x: 1506, y: 512, r: 68, ph: 3.1 },
            { x: 1660, y: 342, r: 95, ph: 4.5 },
          ].map((sc, idx) => {
            const flk = 0.72 + 0.28 * Math.sin(globalSec * 10.5 + sc.ph) * Math.cos(globalSec * 5.2 + sc.ph);
            const flameH = 14 + flk * 8;
            const sway = Math.sin(globalSec * 13 + sc.ph) * 2.5;
            return (
              <g key={idx}>
                <circle
                  cx={sc.x}
                  cy={sc.y}
                  r={(sc.r * (0.88 + flk * 0.22)).toFixed(1)}
                  fill={`url(#sconceGlow_${uid})`}
                  opacity={(0.52 + flk * 0.34).toFixed(3)}
                />
                <ellipse
                  cx={(sc.x + sway * 0.4).toFixed(1)}
                  cy={(sc.y - 4).toFixed(1)}
                  rx={(sc.r * 0.1).toFixed(1)}
                  ry={flameH.toFixed(1)}
                  fill="#A8FFD2"
                  opacity={(0.55 + flk * 0.35).toFixed(3)}
                />
              </g>
            );
          })}
        </g>
      )}

      {/* 2. S4 ANCIENT MAGIC: Dual counter-rotating spinning emerald arcane rune rings */}
      {vfxSet.has('arcane_rune_rings') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {/* Left arcane rune wheel */}
          <g
            transform={`translate(762, 412) rotate(${(globalSec * 42).toFixed(2)})`}
            opacity={(0.65 + 0.25 * Math.sin(globalSec * 7.2)).toFixed(3)}
          >
            <circle cx={0} cy={0} r={148} fill="none" stroke="#36F28E" strokeWidth="3.5" strokeDasharray="22 12" />
            <circle cx={0} cy={0} r={116} fill="none" stroke="#B8FFDA" strokeWidth="2" strokeDasharray="8 14" />
            <polygon points="0,-105 91,52 -91,52" fill="none" stroke="#52FFAC" strokeWidth="2" opacity="0.72" />
          </g>
          {/* Right counter-rotating arcane rune wheel */}
          <g
            transform={`translate(1152, 412) rotate(${(-globalSec * 42).toFixed(2)})`}
            opacity={(0.65 + 0.25 * Math.cos(globalSec * 7.2)).toFixed(3)}
          >
            <circle cx={0} cy={0} r={148} fill="none" stroke="#36F28E" strokeWidth="3.5" strokeDasharray="22 12" />
            <circle cx={0} cy={0} r={116} fill="none" stroke="#B8FFDA" strokeWidth="2" strokeDasharray="8 14" />
            <polygon points="0,105 91,-52 -91,-52" fill="none" stroke="#52FFAC" strokeWidth="2" opacity="0.72" />
          </g>
          {/* Crackling emerald arc linking the two rune wheels */}
          <path
            d={buildLightningBoltPath(865, 412, 1048, 412, 8, 22, boltStep * 31 + 11)}
            fill="none"
            stroke="#2CE883"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.42"
          />
          <path
            d={buildLightningBoltPath(865, 412, 1048, 412, 8, 22, boltStep * 31 + 11)}
            fill="none"
            stroke="#E2FFF0"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.88"
          />
        </g>
      )}

      {/* 3. DOOMBOT ARMY (S3): Twinkling emerald eye glints across ranks + castle banner/torch shimmer */}
      {vfxSet.has('doombot_glints') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {tables.doombotEyes.map((e, idx) => {
            const wave = Math.sin(globalSec * 3.8 - e.x * 0.0045 + e.phase);
            const alpha = Math.max(0, 0.22 + 0.65 * Math.pow(Math.max(0, wave), 2.2));
            if (alpha < 0.08) return null;
            return (
              <g key={idx} opacity={alpha.toFixed(3)}>
                <circle cx={(e.x - e.r * 1.4).toFixed(1)} cy={e.y.toFixed(1)} r={(e.r * 2.1).toFixed(1)} fill="#2AE881" opacity="0.42" />
                <circle cx={(e.x - e.r * 1.4).toFixed(1)} cy={e.y.toFixed(1)} r={e.r.toFixed(1)} fill="#D4FFE7" />
                <circle cx={(e.x + e.r * 1.4).toFixed(1)} cy={e.y.toFixed(1)} r={(e.r * 2.1).toFixed(1)} fill="#2AE881" opacity="0.42" />
                <circle cx={(e.x + e.r * 1.4).toFixed(1)} cy={e.y.toFixed(1)} r={e.r.toFixed(1)} fill="#D4FFE7" />
              </g>
            );
          })}
          {/* Gentle emerald banner light shimmer on S3 castle banners */}
          {[
            { x: 525, y: 310, w: 66, h: 175, ph: 0.4 },
            { x: 1210, y: 405, w: 46, h: 120, ph: 1.9 },
          ].map((b, i) => (
            <ellipse
              key={i}
              cx={b.x}
              cy={b.y + Math.sin(globalSec * 2.1 + b.ph) * 8}
              rx={b.w}
              ry={b.h * 0.55}
              fill={`url(#sconceGlow_${uid})`}
              opacity={(0.14 + 0.1 * Math.sin(globalSec * 3.2 + b.ph)).toFixed(3)}
            />
          ))}
        </g>
      )}

      {/* 4. KINGDOM BALCONY (S5): Subtle town lantern twinkle + emerald banner sheen */}
      {vfxSet.has('kingdom_shimmer') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {tables.townLanterns.map((l, idx) => {
            const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(globalSec * 4.4 + l.phase));
            return (
              <g key={idx} opacity={(tw * 0.65).toFixed(3)}>
                <circle cx={l.x.toFixed(1)} cy={l.y.toFixed(1)} r={(l.r * 2.8).toFixed(1)} fill="#FFA84C" opacity="0.34" />
                <circle cx={l.x.toFixed(1)} cy={l.y.toFixed(1)} r={l.r.toFixed(1)} fill="#FFF2C4" />
              </g>
            );
          })}
          {/* Subtle animated wind sheen along hanging emerald banners */}
          <rect
            x="490"
            y={80 + Math.sin(globalSec * 1.7) * 18}
            width="95"
            height="340"
            rx="40"
            fill="#66FFAF"
            opacity={(0.05 + 0.04 * Math.sin(globalSec * 2.9)).toFixed(3)}
          />
          <rect
            x="1340"
            y={80 + Math.cos(globalSec * 1.7) * 18}
            width="95"
            height="340"
            rx="40"
            fill="#66FFAF"
            opacity={(0.05 + 0.04 * Math.cos(globalSec * 2.9)).toFixed(3)}
          />
        </g>
      )}

      {/* 5. DOOMSTADT PLAZA (S18): Warm streetlamp glow flicker + banner shimmer */}
      {vfxSet.has('doomstadt_lamps') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {[
            { x: 454, y: 618, r: 155, ph: 0.3 },
            { x: 1466, y: 618, r: 155, ph: 2.2 },
            { x: 868, y: 785, r: 58, ph: 4.1 },
          ].map((lp, idx) => {
            const flk = 0.78 + 0.22 * Math.sin(globalSec * 8.4 + lp.ph) * Math.cos(globalSec * 3.7 + lp.ph);
            return (
              <g key={idx}>
                <circle
                  cx={lp.x}
                  cy={lp.y}
                  r={(lp.r * (0.92 + flk * 0.14)).toFixed(1)}
                  fill={`url(#lampGlow_${uid})`}
                  opacity={(0.52 + flk * 0.28).toFixed(3)}
                />
                <ellipse
                  cx={lp.x}
                  cy={lp.y + 275}
                  rx={lp.r * 0.95}
                  ry={28}
                  fill={`url(#lampGlow_${uid})`}
                  opacity={(0.18 + flk * 0.12).toFixed(3)}
                />
              </g>
            );
          })}
          {/* Gentle emerald shimmer on left & right archway banners */}
          {[
            { x: 120, y: 505, ph: 0.5 },
            { x: 1795, y: 505, ph: 2.1 },
            { x: 585, y: 570, ph: 3.4 },
            { x: 1345, y: 570, ph: 4.9 },
          ].map((bn, i) => (
            <ellipse
              key={i}
              cx={bn.x}
              cy={bn.y + Math.sin(globalSec * 2.2 + bn.ph) * 10}
              rx={52}
              ry={125}
              fill="#5AFFAE"
              opacity={(0.06 + 0.04 * Math.sin(globalSec * 3.1 + bn.ph)).toFixed(3)}
            />
          ))}
        </g>
      )}

      {/* 6. SNOWY CASTLE SKY (S9a): Drifting moonlit clouds + subtle moonlight halo pulse */}
      {vfxSet.has('moonlit_clouds') && (
        <g>
          {/* Breathing moonlight corona behind gothic castle */}
          <circle
            cx={960}
            cy={290}
            r={(360 + Math.sin(globalSec * 1.5) * 18).toFixed(1)}
            fill={`url(#moonGlow_${uid})`}
            style={{ mixBlendMode: 'screen' }}
          />
          {/* Stylized flat-vector translucent clouds slowly drifting across the full moon */}
          {[
            { x0: 360, y: 210, w: 340, h: 42, speed: 24, opacity: 0.22 },
            { x0: 1080, y: 275, w: 420, h: 52, speed: 18, opacity: 0.26 },
            { x0: 680, y: 365, w: 380, h: 46, speed: 30, opacity: 0.18 },
            { x0: 1480, y: 175, w: 290, h: 36, speed: 15, opacity: 0.2 },
          ].map((cl, idx) => {
            const cx = ((cl.x0 + localSec * cl.speed) % 2320) - 200;
            return (
              <g key={idx} opacity={cl.opacity}>
                <rect x={cx.toFixed(1)} y={cl.y} width={cl.w} height={cl.h} rx={cl.h * 0.5} fill="#C8D6F0" />
                <ellipse
                  cx={(cx + cl.w * 0.34).toFixed(1)}
                  cy={cl.y}
                  rx={cl.w * 0.24}
                  ry={cl.h * 0.72}
                  fill="#D6E2F7"
                />
                <ellipse
                  cx={(cx + cl.w * 0.64).toFixed(1)}
                  cy={cl.y + 4}
                  rx={cl.w * 0.2}
                  ry={cl.h * 0.55}
                  fill="#C0D0EC"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* 7. SNOWY LATVERIA CAMPFIRE (S8, S9b, S10): World-locked animated flame flicker + snow glow + wagon lanterns */}
      {vfxSet.has('campfire_flame') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {/* Pulsing warm orange light cast across the snow around the campfire */}
          <ellipse
            cx={958}
            cy={878}
            rx={(385 + flameFlickerA * 48).toFixed(1)}
            ry={(112 + flameFlickerB * 18).toFixed(1)}
            fill={`url(#campBounce_${uid})`}
            opacity={(0.62 + flameFlickerA * 0.32).toFixed(3)}
          />
          {/* Animated stylized dancing flame tongues locked right onto painted campfire (958, 845) */}
          <g transform={`translate(958, 848)`}>
            <path
              d={`M -26,0 Q ${(-32 + Math.sin(globalSec * 12) * 6).toFixed(1)},${(-38 - flameFlickerA * 18).toFixed(1)} ${(Math.sin(globalSec * 9.5) * 9).toFixed(1)},${(-68 - flameFlickerB * 22).toFixed(1)} Q ${(30 + Math.cos(globalSec * 11) * 6).toFixed(1)},${(-34 - flameFlickerA * 14).toFixed(1)} 26,0 Z`}
              fill="#FF7824"
              opacity={(0.46 + flameFlickerA * 0.24).toFixed(3)}
            />
            <path
              d={`M -16,0 Q ${(-18 + Math.cos(globalSec * 14) * 5).toFixed(1)},${(-28 - flameFlickerB * 12).toFixed(1)} ${(Math.cos(globalSec * 13) * 6).toFixed(1)},${(-52 - flameFlickerA * 16).toFixed(1)} Q ${(18 + Math.sin(globalSec * 15) * 5).toFixed(1)},${(-26 - flameFlickerB * 10).toFixed(1)} 16,0 Z`}
              fill="#FFD55A"
              opacity={(0.55 + flameFlickerB * 0.28).toFixed(3)}
            />
          </g>
          {/* Warm flickering wagon hanging lanterns on right Romani wagon */}
          <circle
            cx={1276}
            cy={700}
            r={(44 + flameFlickerB * 10).toFixed(1)}
            fill={`url(#lampGlow_${uid})`}
            opacity={(0.45 + flameFlickerB * 0.28).toFixed(3)}
          />
          <circle
            cx={1326}
            cy={700}
            r={(44 + flameFlickerA * 10).toFixed(1)}
            fill={`url(#lampGlow_${uid})`}
            opacity={(0.45 + flameFlickerA * 0.28).toFixed(3)}
          />
        </g>
      )}

      {/* 8. DEMON RITUAL CIRCLE (S11): Pulsing crimson ritual circle + candle halos + demon firelight */}
      {vfxSet.has('ritual_circle_pulse') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {/* Pulsing crimson ritual circle ground aura locked to (910, 882) */}
          <ellipse
            cx={910}
            cy={882}
            rx={(465 + Math.sin(globalSec * 4.2) * 14).toFixed(1)}
            ry={(82 + Math.sin(globalSec * 4.2) * 6).toFixed(1)}
            fill={`url(#ritualGlow_${uid})`}
            opacity={(0.52 + 0.34 * (0.5 + 0.5 * Math.sin(globalSec * 4.8))).toFixed(3)}
          />
          {/* Subtle pulsing inner rune ring outline */}
          <ellipse
            cx={910}
            cy={882}
            rx={438}
            ry={64}
            fill="none"
            stroke="#FF6B8A"
            strokeWidth="4"
            strokeDasharray="34 22"
            strokeDashoffset={(-globalSec * 75).toFixed(1)}
            opacity={(0.38 + 0.32 * Math.sin(globalSec * 5.2)).toFixed(3)}
          />
          {/* Flickering ritual candle halos */}
          {[
            { x: 270, y: 902, ph: 0.3 },
            { x: 572, y: 814, ph: 1.4 },
            { x: 720, y: 794, ph: 2.6 },
            { x: 1286, y: 916, ph: 3.9 },
            { x: 1536, y: 862, ph: 5.1 },
          ].map((c, idx) => {
            const flk = 0.72 + 0.28 * Math.sin(globalSec * 12 + c.ph);
            return (
              <circle
                key={idx}
                cx={c.x}
                cy={c.y}
                r={(36 + flk * 12).toFixed(1)}
                fill={`url(#lampGlow_${uid})`}
                opacity={(0.48 + flk * 0.25).toFixed(3)}
              />
            );
          })}
          {/* Roaring firelight aura rising behind demon */}
          <ellipse
            cx={1235}
            cy={715}
            rx={(240 + flameFlickerA * 38).toFixed(1)}
            ry={(210 + flameFlickerB * 34).toFixed(1)}
            fill={`url(#hellfireGlow_${uid})`}
            opacity={(0.48 + flameFlickerA * 0.3).toFixed(3)}
          />
          {/* Subtle pulsing demon eyes glow */}
          <ellipse
            cx={1108}
            cy={274}
            rx={28}
            ry={18}
            fill="#FFE26A"
            opacity={(0.24 + 0.22 * Math.sin(globalSec * 6.5)).toFixed(3)}
          />
          <ellipse
            cx={1185}
            cy={274}
            rx={28}
            ry={18}
            fill="#FFE26A"
            opacity={(0.24 + 0.22 * Math.sin(globalSec * 6.5)).toFixed(3)}
          />
        </g>
      )}

      {/* 9. HELLFIRE VORTEX (S12): Intense roaring firelight & heat turbulence */}
      {vfxSet.has('hellfire_turbulence') && (
        <g style={{ mixBlendMode: 'screen' }}>
          <ellipse
            cx={940}
            cy={560}
            rx={(480 + flameFlickerA * 75).toFixed(1)}
            ry={(440 + flameFlickerB * 65).toFixed(1)}
            fill={`url(#hellfireGlow_${uid})`}
            opacity={(0.58 + flameFlickerA * 0.34).toFixed(3)}
          />
          {/* Swirling rising flame-tongue heat ribbons */}
          {[0, 1, 2].map((i) => {
            const ph = globalSec * 7.5 + i * 2.1;
            const yBase = 880 - ((globalSec * 240 + i * 260) % 720);
            const xSwirl = 920 + Math.sin(ph) * 145;
            return (
              <ellipse
                key={i}
                cx={xSwirl.toFixed(1)}
                cy={yBase.toFixed(1)}
                rx={(95 + Math.cos(ph) * 28).toFixed(1)}
                ry={52}
                fill="#FF8B2E"
                opacity={(0.22 + 0.16 * Math.abs(Math.sin(ph))).toFixed(3)}
              />
            );
          })}
        </g>
      )}

      {/* 10. UNIVERSITY LAB DETONATION (S15): Crackling 24fps emerald lightning bolts (keeps Victor's scarred face clear after swap!) */}
      {vfxSet.has('emerald_lightning') && (
        <g style={{ mixBlendMode: 'screen' }}>
          {/* Pulsing overload core halo around the copper-coil machine on the right */}
          <circle
            cx={isAfterSwap ? 1535 : 1380}
            cy={430}
            r={(isAfterSwap ? 210 : 275) + flameFlickerA * 45}
            fill={`url(#sconceGlow_${uid})`}
            opacity={(isAfterSwap ? 0.34 : 0.48).toFixed(3)}
          />
          {/* Crackling multi-segment jagged emerald lightning bolts */}
          {(isAfterSwap
            ? [
                { x1: 1510, y1: 310, x2: 1690, y2: 470, jit: 32, seg: 7 },
                { x1: 1480, y1: 440, x2: 1320, y2: 575, jit: 28, seg: 6 },
                { x1: 1585, y1: 260, x2: 1415, y2: 405, jit: 30, seg: 7 },
              ]
            : [
                { x1: 1390, y1: 440, x2: 1080, y2: 350, jit: 46, seg: 9 },
                { x1: 1420, y1: 465, x2: 1095, y2: 580, jit: 42, seg: 8 },
                { x1: 1455, y1: 420, x2: 1715, y2: 285, jit: 38, seg: 7 },
                { x1: 1365, y1: 495, x2: 1120, y2: 475, jit: 44, seg: 8 },
              ]
          ).map((b, idx) => {
            const visible = seededUnit(boltStep * 13 + idx * 7) > (isAfterSwap ? 0.28 : 0.16);
            if (!visible) return null;
            const d = buildLightningBoltPath(
              b.x1,
              b.y1,
              b.x2,
              b.y2,
              b.seg,
              b.jit,
              boltStep * 47 + idx * 101
            );
            return (
              <g key={idx}>
                <path d={d} fill="none" stroke="#24E87F" strokeWidth="9" strokeLinecap="round" opacity="0.38" />
                <path d={d} fill="none" stroke="#78FFB5" strokeWidth="4" strokeLinecap="round" opacity="0.72" />
                <path d={d} fill="none" stroke="#F0FFF7" strokeWidth="1.8" strokeLinecap="round" opacity="0.95" />
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
};
