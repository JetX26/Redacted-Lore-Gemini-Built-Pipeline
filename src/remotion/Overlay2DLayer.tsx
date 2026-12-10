import React from 'react';
import { MOTION_TOKENS_MS, minFrames } from '../schema/timing';
import type { CharacterRigSpec } from '../schema/episode';
import type { CompiledOverlay, CompiledShot } from '../schema/timeline';
import { projectWorldPointToScreen, type DeterministicCameraState } from './CameraRig';
import { getActorCheekWorldPoint } from './PuppetRig3D';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeOutBack(t: number, overshoot = 1.2): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export interface IntroCalloutLayout {
  tipX: number;
  tipY: number;
  textX: number;
  textY: number;
  textBox: { x: number; y: number; width: number; height: number };
}

/**
 * Pure deterministic layout geometry for <IntroCallout />, shared identically between
 * rendering and the compile-time overlap validator.
 */
export function computeIntroCalloutLayout(
  projectedX: number,
  projectedY: number,
  text: string,
  side: 'left' | 'right',
  width: number,
  height: number
): IntroCalloutLayout {
  const tipX = Math.max(260, Math.min(width - 260, projectedX + (side === 'left' ? -18 : 18)));
  const tipY = Math.max(220, Math.min(height - 200, projectedY + 8));
  const isLeft = side === 'left';
  const estWidth = Math.max(180, Math.min(540, text.length * 41));
  const textX = isLeft ? Math.max(96, tipX - Math.max(310, estWidth + 60)) : Math.min(width - estWidth - 72, tipX + 105);
  const textY = Math.max(180, tipY - 78);
  return {
    tipX,
    tipY,
    textX,
    textY,
    textBox: {
      x: textX,
      y: textY - 66,
      width: estWidth,
      height: 82,
    },
  };
}

/**
 * Synchronous 3D->2D <IntroCallout />:
 * Projects targetActorId cheek world coordinates through pure THREE.PerspectiveCamera
 * (zero useFrame, zero setState) and renders crisp lowercase sans typography + curved arrow
 * with automatic high-contrast ink (#111111 on light sets, #FFFFFF on dark sets).
 */
const IntroCallout: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'intro_callout' }>;
  shot: CompiledShot;
  cast: Record<string, CharacterRigSpec>;
  camState: DeterministicCameraState;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, shot, cast, camState, localFrame, globalFrame, fps, width, height }) => {
  const dt = localFrame - overlay.localTriggerFrame;
  if (dt < 0) return null;

  let projectedX: number;
  let projectedY: number;

  if (overlay.anchorScreenPos) {
    projectedX = overlay.anchorScreenPos[0];
    projectedY = overlay.anchorScreenPos[1];
  } else {
    const targetActor = shot.actors.find((a) => a.characterId === overlay.targetActorId);
    if (!targetActor) return null;
    const rigSpec = cast[targetActor.characterId];
    if (!rigSpec) return null;

    // Synchronous pure 3D -> 2D projection of character cheek anchor
    const cheekWorld = getActorCheekWorldPoint(
      targetActor,
      rigSpec,
      localFrame,
      globalFrame,
      fps,
      overlay.side
    );
    const projected = projectWorldPointToScreen(cheekWorld, camState, width, height);
    if (!projected.visible) return null;
    projectedX = projected.x;
    projectedY = projected.y;
  }

  const popFrames = minFrames(MOTION_TOKENS_MS.POP_UI_OR_FX_MS, fps, 3);
  const popProgress = clamp01(dt / popFrames);
  const scale = easeOutBack(popProgress, 1.15);
  const opacity = easeOutCubic(Math.min(1, popProgress * 1.6));

  const layout = computeIntroCalloutLayout(projectedX, projectedY, overlay.text, overlay.side, width, height);
  const { tipX, tipY, textX, textY } = layout;

  const isLeft = overlay.side === 'left';
  // Curved quadratic-bezier arrow starting cleanly beneath text and curving smoothly into cheek
  const startX = isLeft ? textX + 125 : textX + 140;
  const startY = textY + 26;
  const ctrlX = isLeft ? startX - 6 : startX + 8;
  const ctrlY = tipY + 12;
  const endX = isLeft ? tipX - 18 : tipX + 18;
  const endY = tipY;

  // Arrowhead tangent angle from quadratic control point to endpoint
  const angle = Math.atan2(endY - ctrlY, endX - ctrlX);
  const headLen = 28;
  const headSpread = 0.44;
  const p1x = tipX - Math.cos(angle - headSpread) * headLen;
  const p1y = tipY - Math.sin(angle - headSpread) * headLen;
  const p2x = tipX - Math.cos(angle + headSpread) * headLen;
  const p2y = tipY - Math.sin(angle + headSpread) * headLen;
  const notchX = tipX - Math.cos(angle) * (headLen * 0.68);
  const notchY = tipY - Math.sin(angle) * (headLen * 0.68);

  const shadowColor = overlay.inkHex === '#FFFFFF' ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.45)';

  return (
    <svg
      width={width}
      height={height}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      <defs>
        <filter id={`calloutShadow_${shot.id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor={shadowColor} floodOpacity="0.9" />
        </filter>
      </defs>
      <g
        opacity={opacity}
        filter={overlay.anchorScreenPos ? `url(#calloutShadow_${shot.id})` : undefined}
        transform={`translate(${tipX}, ${tipY}) scale(${scale}) translate(${-tipX}, ${-tipY})`}
      >
        <text
          x={textX}
          y={textY}
          fill={overlay.inkHex}
          fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
          fontWeight={800}
          fontSize={74}
          letterSpacing="-0.03em"
        >
          {overlay.text}
        </text>
        <path
          d={`M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`}
          fill="none"
          stroke={overlay.inkHex}
          strokeWidth={6.5}
          strokeLinecap="round"
        />
        <polygon
          points={`${tipX.toFixed(1)},${tipY.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${notchX.toFixed(1)},${notchY.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`}
          fill={overlay.inkHex}
        />
      </g>
    </svg>
  );
};

/**
 * S4: <KineticDocument template="parchment" /> matching `parchment_circles.png`.
 * Renders `the machine` math notes with 3 animated red-pen SVG trim-path circles (`~167 ms` each)
 * locked 0f to `s4_c1`, `s4_c2`, `s4_c3`, plus 1f `1.18x` axial punch-in after the 3rd circle!
 */
const KineticParchmentDoc: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'kinetic_doc'; template: 'parchment' }>;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, localFrame, globalFrame, fps, width, height }) => {
  const globalSec = globalFrame / fps;
  // Subtle camera drift + 1-frame 1.18x axial punch-in after 3rd red circle
  const punched = localFrame >= overlay.punchInLocalFrame;
  const slowCreep = 1 + (localFrame / Math.max(1, fps * 4)) * 0.035;
  const totalScale = slowCreep * (punched ? overlay.punchInScale : 1);

  // Pendulum swing on the wall clock peeking on left edge (Living World touch!)
  const pendulumDeg = Math.sin(globalSec * Math.PI * 1.6) * 14;

  // Hand-drawn organic oval SVG paths cleanly framing 432.07, 0.0417, and 1984
  const circles = [
    {
      label: '432.07',
      d: 'M 1018 338 C 962 292, 742 294, 704 348 C 670 398, 738 450, 868 448 C 1010 446, 1068 386, 1030 344',
      pathLen: 880,
      startFrame: overlay.circleLocalFrames[0],
    },
    {
      label: '0.0417',
      d: 'M 1012 648 C 956 606, 740 608, 704 660 C 672 708, 742 758, 872 756 C 1006 754, 1062 698, 1024 654',
      pathLen: 880,
      startFrame: overlay.circleLocalFrames[1],
    },
    {
      label: '1984',
      d: 'M 946 802 C 902 762, 748 764, 718 814 C 690 862, 750 912, 852 910 C 962 908, 1004 852, 964 808',
      pathLen: 760,
      startFrame: overlay.circleLocalFrames[2],
    },
  ];

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: '#5D4837',
        overflow: 'hidden',
      }}
    >
      <svg
        width={width}
        height={height}
        viewBox="0 0 1920 1080"
        style={{
          transform: `scale(${totalScale.toFixed(4)})`,
          transformOrigin: '52% 54%',
        }}
      >
        {/* Warm paneled academic room backdrop matching parchment_circles.png */}
        <rect x="0" y="0" width="1920" height="1080" fill="#5D4837" />
        {/* Wallpaper subtle diamonds */}
        <g fill="#6D5642" opacity="0.55">
          <polygon points="102,420 116,440 102,460 88,440" />
          <polygon points="102,620 116,640 102,660 88,640" />
          <polygon points="1810,320 1824,340 1810,360 1796,340" />
          <polygon points="1810,540 1824,560 1810,580 1796,560" />
        </g>

        {/* Pendulum wall clock peeking on upper left */}
        <g transform="translate(88, 0)">
          <rect x="-12" y="0" width="108" height="225" rx="6" fill="#785233" />
          <rect x="2" y="0" width="80" height="205" rx="4" fill="#926844" />
          <circle cx="42" cy="78" r="56" fill="#F4ECDA" stroke="#3F2B1D" strokeWidth="6" />
          <line x1="42" y1="78" x2="42" y2="42" stroke="#2D2420" strokeWidth="5" strokeLinecap="round" />
          <line x1="42" y1="78" x2="66" y2="62" stroke="#2D2420" strokeWidth="4" strokeLinecap="round" />
          <g transform={`translate(42, 195) rotate(${pendulumDeg.toFixed(2)})`}>
            <line x1="0" y1="0" x2="0" y2="112" stroke="#D8A848" strokeWidth="6" />
            <circle cx="0" cy="118" r="22" fill="#E6B94E" stroke="#9B7124" strokeWidth="4" />
          </g>
        </g>

        {/* Wooden backing clipboard / desk surface */}
        <polygon points="168,0 1775,0 1805,1080 148,1080" fill="#8C623F" />

        {/* Warm folded cream parchment sheet */}
        <g>
          <polygon points="285,0 1720,0 1742,1080 264,1080" fill="#EBD3A7" opacity="0.55" transform="translate(14, 12)" />
          <polygon points="285,0 1720,0 1732,1080 272,1080" fill="#FCECC8" />
          {/* Horizontal parchment fold crease across middle */}
          <line x1="278" y1="538" x2="1726" y2="538" stroke="#E4CE9E" strokeWidth="5" />
          <rect x="278" y="540" width="1448" height="18" fill="rgba(180,145,95,0.12)" />
        </g>

        {/* Title header */}
        <text
          x="456"
          y="112"
          fill="#2E3044"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontWeight={700}
          fontStyle="italic"
          fontSize="52"
          letterSpacing="0.02em"
        >
          {overlay.title}
        </text>
        <line x1="452" y1="128" x2="788" y2="128" stroke="#2E3044" strokeWidth="4" opacity="0.7" />

        {/* Handwritten-style equations matching parchment_circles.png */}
        <g
          fill="#35364A"
          fontFamily="'Segoe UI', Inter, Arial, sans-serif"
          fontSize="74"
          fontWeight={500}
        >
          <text x="456" y="236">
            radius = <tspan fontStyle="italic">3.1416</tspan>
          </text>
          <text x="498" y="400">
            field = <tspan fontStyle="italic">432.07</tspan>
          </text>
          <text x="488" y="514">
            load = <tspan fontStyle="italic">7.3105</tspan>
          </text>
          <text x="484" y="712">
            hold = <tspan fontStyle="italic">0.0417</tspan>
          </text>
          <text x="482" y="864">
            coils = <tspan fontStyle="italic">1984</tspan>
          </text>
          <text x="444" y="1008">
            width = <tspan fontStyle="italic">0.5772</tspan>
          </text>
        </g>

        {/* Right-hand technical schematic sketches matching parchment_circles.png */}
        <g stroke="#2F3044" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Top radial coil diagram */}
          <circle cx="1478" cy="186" r="88" />
          <circle cx="1478" cy="186" r="46" />
          <line x1="1478" y1="162" x2="1478" y2="210" />
          <line x1="1454" y1="186" x2="1502" y2="186" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * Math.PI) / 6;
            return (
              <line
                key={i}
                x1={1478 + Math.cos(a) * 88}
                y1={186 + Math.sin(a) * 88}
                x2={1478 + Math.cos(a) * 116}
                y2={186 + Math.sin(a) * 116}
              />
            );
          })}
          {/* Dimension bar `2r` */}
          <line x1="1386" y1="336" x2="1570" y2="336" />
          <line x1="1386" y1="320" x2="1386" y2="352" />
          <line x1="1570" y1="320" x2="1570" y2="352" />
          <text
            x="1454"
            y="394"
            fill="#2F3044"
            stroke="none"
            fontFamily="Inter, Arial, sans-serif"
            fontStyle="italic"
            fontSize="48"
          >
            2r
          </text>

          {/* Harmonic sine wave sketch */}
          <path d="M 1318 486 Q 1356 422, 1396 486 T 1474 486 T 1552 486 T 1630 486" />

          {/* Lower gold brass ring schematic */}
          <circle cx="1478" cy="744" r="94" stroke="#E5C88B" strokeWidth="14" />

          {/* Force vector arrow onto horizontal plate */}
          <line x1="1312" y1="1008" x2="1644" y2="1008" strokeWidth="7" />
          <line x1="1340" y1="964" x2="1340" y2="1008" strokeWidth="7" />
          <line x1="1616" y1="964" x2="1616" y2="1008" strokeWidth="7" />
          <line x1="1478" y1="884" x2="1478" y2="988" strokeWidth="7" />
          <polyline points="1460,964 1478,992 1496,964" strokeWidth="7" />
        </g>

        {/* 3 RED-PEN SVG TRIM-PATH CIRCLES locked 0f to s4_c1, s4_c2, s4_c3 */}
        {circles.map((c, idx) => {
          const dt = localFrame - c.startFrame;
          if (dt < 0) return null;
          const progress = easeOutCubic(clamp01(dt / Math.max(1, overlay.circleDurationFrames)));
          const dashOffset = c.pathLen * (1 - progress);
          return (
            <path
              key={idx}
              d={c.d}
              fill="none"
              stroke="#E63D35"
              strokeWidth={14}
              strokeLinecap="round"
              strokeDasharray={c.pathLen}
              strokeDashoffset={dashOffset}
            />
          );
        })}
      </svg>
    </div>
  );
};

/**
 * S9: <KineticDocument template="diploma" /> matching `diploma_expelled.png`.
 * Renders the Dean's desk + `DOCTOR OF SCIENCE — Victor von Doom` diploma + animated wooden
 * rubber stamp arm slam (`~83 ms` down / `~208 ms` dwell / `~83 ms` retract) revealing the
 * crimson `-7°` `EXPELLED` stamp + ink splatters locked 0f to `s9_stamp`!
 */
const KineticDiplomaDoc: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'kinetic_doc'; template: 'diploma' }>;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, localFrame, globalFrame, fps, width, height }) => {
  const globalSec = globalFrame / fps;

  // Compute stamp arm choreography timeline anchored so stamp reveal lands 0f at overlay.stampLocalFrame
  // Down stroke: [slamStart .. hitFrame]
  // Pressed dwell: [hitFrame .. revealFrame]
  // Retract stroke: [revealFrame .. retractEnd]
  const revealFrame = overlay.stampLocalFrame;
  const hitFrame = revealFrame - overlay.stampDwellFrames;
  const slamStartFrame = hitFrame - overlay.stampDownFrames;
  const retractEndFrame = revealFrame + overlay.stampRetractFrames;

  const isStampVisible = localFrame >= revealFrame;

  // Stamp arm vertical Y offset (0 = pressed squarely onto diploma center, -780 = off top edge)
  let stampArmY = -820;
  let stampArmVisible = false;
  if (localFrame >= slamStartFrame && localFrame < hitFrame) {
    // Hard linear slam-in (~83 ms)
    const p = clamp01((localFrame - slamStartFrame) / Math.max(1, overlay.stampDownFrames));
    stampArmY = -820 * (1 - p);
    stampArmVisible = true;
  } else if (localFrame >= hitFrame && localFrame < revealFrame) {
    // Pressed dwell (~208 ms)
    stampArmY = 0;
    stampArmVisible = true;
  } else if (localFrame >= revealFrame && localFrame <= retractEndFrame) {
    // Sharp easeOut retract (~83 ms)
    const p = easeOutCubic(clamp01((localFrame - revealFrame) / Math.max(1, overlay.stampRetractFrames)));
    stampArmY = -820 * p;
    stampArmVisible = true;
  }

  // Crisp paper jolt on impact hit & dwell
  const hitDt = localFrame - hitFrame;
  const paperJoltY =
    hitDt >= 0 && hitDt <= 4 ? Math.sin(hitDt * 2.4) * (1 - hitDt / 5) * 14 : 0;
  const paperJoltRot =
    hitDt >= 0 && hitDt <= 4 ? Math.cos(hitDt * 2.1) * (1 - hitDt / 5) * 0.65 : 0;

  // Living World ambient motion on desk: banker's lamp subtle glow flicker + steaming coffee wisp
  const lampPulse = 0.88 + 0.12 * Math.sin(globalSec * 7.5);
  const steamOffset = Math.sin(globalSec * 2.8) * 8;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: '#564130',
        overflow: 'hidden',
      }}
    >
      <svg width={width} height={height} viewBox="0 0 1920 1080">
        {/* Dean's office wood-paneled wall backdrop */}
        <rect x="0" y="0" width="1920" height="1080" fill="#564130" />
        {/* Wallpaper subtle diamonds */}
        <g fill="#6B523E" opacity="0.55">
          {[140, 340, 1520, 1740].map((wx) =>
            [120, 300, 480, 660].map((wy) => (
              <polygon
                key={`${wx}_${wy}`}
                points={`${wx},${wy - 16} ${wx + 11},${wy} ${wx},${wy + 16} ${wx - 11},${wy}`}
              />
            ))
          )}
        </g>
        {/* Wainscoting */}
        <rect x="0" y="750" width="1920" height="330" fill="#6D4F38" />
        <rect x="0" y="742" width="1920" height="20" fill="#4B3424" />
        {/* Desk surface */}
        <rect x="0" y="990" width="1920" height="90" fill="#8C6444" />

        {/* Wall Clock (left) */}
        <g transform="translate(175, 140)">
          <rect x="0" y="0" width="128" height="225" rx="8" fill="#8D5D3A" />
          <circle cx="64" cy="112" r="46" fill="#F5EEDB" stroke="#473020" strokeWidth="5" />
          <line x1="64" y1="112" x2="64" y2="82" stroke="#231D1A" strokeWidth="5" strokeLinecap="round" />
          <line x1="64" y1="112" x2="88" y2="96" stroke="#231D1A" strokeWidth="4" strokeLinecap="round" />
        </g>

        {/* Framed Dean Portrait (upper right) */}
        <g transform="translate(1560, 155)">
          <rect x="0" y="0" width="280" height="340" fill="#9D7D32" />
          <rect x="20" y="20" width="240" height="300" fill="#59504B" />
          <ellipse cx="140" cy="175" rx="88" ry="110" fill="#3D5A47" />
          <circle cx="140" cy="148" r="42" fill="#ECC09F" />
          <path d="M 102 142 Q 108 92, 140 94 Q 174 92, 178 142" fill="#CFCFD4" />
          <circle cx="128" cy="145" r="4" fill="#231B18" />
          <circle cx="152" cy="145" r="4" fill="#231B18" />
          <line x1="128" y1="168" x2="152" y2="168" stroke="#231B18" strokeWidth="3" />
          <polygon points="72,320 100,224 180,224 208,320" fill="#2A2F38" />
          <polygon points="122,224 140,268 158,224" fill="#A63434" />
        </g>

        {/* Green Banker's Lamp (left edge) + flickering warm beam cone */}
        <g>
          <polygon
            points="0,580 310,515 440,1080 0,1080"
            fill="#FFE6A3"
            opacity={(0.12 * lampPulse).toFixed(3)}
          />
          <path d="M -20 510 Q 95 405, 295 435 L 315 520 L -20 605 Z" fill="#38A070" />
          <path d="M -20 580 L 315 510 L 310 538 L -20 618 Z" fill="#E8B84B" />
          <circle cx="165" cy="575" r="32" fill="#FFF7D6" opacity={lampPulse.toFixed(3)} />
          <line x1="48" y1="595" x2="48" y2="705" stroke="#D8A848" strokeWidth="6" />
          <circle cx="48" cy="712" r="10" fill="#E8B84B" />
        </g>

        {/* Steaming Coffee Mug (bottom left) */}
        <g transform="translate(185, 1020)">
          <rect x="0" y="0" width="94" height="62" rx="6" fill="#9E2F2F" />
          <rect x="0" y="18" width="94" height="14" fill="#F2E8D5" />
          <path
            d={`M ${42 + steamOffset * 0.4} -15 Q ${28 - steamOffset * 0.5} -65, ${52 + steamOffset * 0.3} -125`}
            fill="none"
            stroke="#E8E4DC"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.32"
          />
        </g>

        {/* Inkwell, White Feather Quill & Stacked Books (bottom right) */}
        <g transform="translate(1660, 745)">
          <rect x="52" y="145" width="210" height="48" rx="4" fill="#2E568C" />
          <rect x="38" y="193" width="224" height="46" rx="4" fill="#3B7A4B" />
          <rect x="55" y="239" width="208" height="46" rx="4" fill="#8C2F39" />
          <rect x="26" y="210" width="110" height="125" rx="8" fill="#1F2A3E" />
          <rect x="48" y="248" width="66" height="48" rx="4" fill="#F2E9D4" />
          <path d="M 86 210 L 148 -35 Q 190 42, 148 135 Q 112 180, 86 210 Z" fill="#F6F2E8" />
          <line x1="86" y1="210" x2="146" y2="-32" stroke="#D8D2C2" strokeWidth="5" />
        </g>

        {/* DIPLOMA PAPER STACK & CONTENT (with subtle physical impact jolt!) */}
        <g transform={`translate(0, ${paperJoltY.toFixed(2)}) rotate(${paperJoltRot.toFixed(2)} 960 560)`}>
          {/* Wooden desk portfolio mat */}
          <rect x="358" y="82" width="1146" height="998" rx="14" fill="#A0754E" />

          {/* Tilted underlying cream sheet */}
          <rect
            x="442"
            y="165"
            width="1015"
            height="840"
            fill="#F4E7CC"
            transform="rotate(2.2 950 580)"
          />

          {/* Main Diploma Parchment Sheet */}
          <rect x="424" y="186" width="1026" height="804" fill="#FFF4DC" />
          {/* Double Gold Ornamental Frame */}
          <rect
            x="466"
            y="224"
            width="942"
            height="726"
            fill="none"
            stroke="#E8B838"
            strokeWidth="7"
          />
          <rect
            x="488"
            y="246"
            width="898"
            height="682"
            fill="none"
            stroke="#E8B838"
            strokeWidth="3"
          />
          {/* Corner Gold Dots */}
          {[
            [522, 286],
            [1352, 286],
            [522, 886],
            [1352, 886],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="11" fill="#E8B838" />
          ))}

          {/* Classic Serif Diploma Typography matching diploma_expelled.png */}
          <text
            x="937"
            y="314"
            textAnchor="middle"
            fill="#8D7A62"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize="34"
            letterSpacing="0.06em"
          >
            {overlay.institution}
          </text>
          <text
            x="937"
            y="436"
            textAnchor="middle"
            fill="#34302C"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight={800}
            fontSize="132"
            letterSpacing="0.03em"
          >
            {overlay.degreeTop}
          </text>
          <text
            x="937"
            y="526"
            textAnchor="middle"
            fill="#34302C"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight={700}
            fontSize="58"
            letterSpacing="0.08em"
          >
            {overlay.degreeBottom}
          </text>
          <text
            x="937"
            y="618"
            textAnchor="middle"
            fill="#8D7A62"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize="26"
            letterSpacing="0.08em"
          >
            IS AWARDED TO
          </text>
          <text
            x="937"
            y="704"
            textAnchor="middle"
            fill="#484654"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontStyle="italic"
            fontSize="74"
          >
            {overlay.recipient}
          </text>
          <line x1="650" y1="742" x2="1224" y2="742" stroke="#8C7E6A" strokeWidth="2.5" />

          {/* Dean signature */}
          <text
            x="706"
            y="856"
            textAnchor="middle"
            fill="#4A4540"
            fontFamily="'Segoe Script', Georgia, serif"
            fontStyle="italic"
            fontSize="30"
          >
            {overlay.deanSignature}
          </text>
          <line x1="572" y1="868" x2="840" y2="868" stroke="#6E655A" strokeWidth="2.5" />
          <text
            x="706"
            y="894"
            textAnchor="middle"
            fill="#7D7060"
            fontFamily="Georgia, serif"
            fontSize="18"
            letterSpacing="0.1em"
          >
            DEAN
          </text>

          {/* Gold Scalloped Seal + Crimson Ribbons */}
          <g transform="translate(1268, 818)">
            <polygon points="-46,42 -12,42 -36,204 -68,176 -92,202" fill="#B52B36" />
            <polygon points="12,42 46,42 94,198 64,174 36,204" fill="#C83440" />
            <polygon
              points={buildSealPoints(0, 0, 12, 76, 63)}
              fill="#E6BE46"
            />
            <circle cx="0" cy="0" r="46" fill="#CFA12E" />
            <circle cx="0" cy="0" r="34" fill="none" stroke="#FFF2BE" strokeWidth="3.5" />
          </g>

          {/* CRIMSON -7° BOXED `EXPELLED` STAMP + INK SPLATTER DOTS (revealed 0f at s9_stamp!) */}
          {isStampVisible && (
            <g transform={`translate(937, 492) rotate(${overlay.stampAngleDeg})`}>
              {/* Outer double red stamp frame with generous horizontal margin around EXPELLED */}
              <rect
                x="-420"
                y="-98"
                width="840"
                height="196"
                fill="rgba(214, 48, 49, 0.06)"
                stroke="#D63031"
                strokeWidth="12"
              />
              <rect
                x="-405"
                y="-83"
                width="810"
                height="166"
                fill="none"
                stroke="#D63031"
                strokeWidth="3.5"
              />
              <text
                x="0"
                y="42"
                textAnchor="middle"
                fill="#D63031"
                fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
                fontWeight={900}
                fontSize="118"
                letterSpacing="0.05em"
                opacity="0.93"
              >
                {overlay.stampText}
              </text>
              {/* Crisp crimson ink splatter dots around impact frame */}
              <g fill="#D63031" opacity="0.88">
                <circle cx="-462" cy="-76" r="9" />
                <circle cx="-482" cy="18" r="5" />
                <circle cx="-446" cy="106" r="7" />
                <circle cx="458" cy="-48" r="6" />
                <circle cx="474" cy="54" r="10" />
                <circle cx="438" cy="112" r="5" />
                <circle cx="140" cy="-126" r="6" />
                <circle cx="-185" cy="124" r="5" />
              </g>
            </g>
          )}
        </g>

        {/* ANIMATED WOODEN RUBBER STAMP ARM SLAMMING DOWN FROM TOP */}
        {stampArmVisible && (
          <g transform={`translate(937, ${(492 + stampArmY).toFixed(1)}) rotate(${overlay.stampAngleDeg})`}>
            {/* Drop shadow onto paper when approaching */}
            <rect
              x="-416"
              y="-60"
              width="832"
              height="160"
              rx="18"
              fill="rgba(20, 12, 8, 0.28)"
              transform="translate(14, 24)"
            />
            {/* Thick rubber crimson-edged stamp base pad */}
            <rect x="-424" y="-92" width="848" height="175" rx="14" fill="#4B2E1E" />
            <rect x="-410" y="-78" width="820" height="145" rx="10" fill="#70462D" />
            {/* Turned mahogany vertical stamp handle extending upward */}
            <rect x="-62" y="-520" width="124" height="450" rx="28" fill="#5A3622" />
            <rect x="-42" y="-520" width="54" height="440" rx="20" fill="#7D4F34" />
            {/* Brass collar ring on handle */}
            <rect x="-74" y="-116" width="148" height="32" rx="6" fill="#D8A848" />
          </g>
        )}
      </svg>
    </div>
  );
};

function buildSealPoints(cx: number, cy: number, teeth: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / teeth;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * Parameterized <BroadcastHUD />: Code-native 2D news/alert headline template (zero AI text gibberish).
 * Renders either as a full-screen breaking news dispatch or a crisp lower-third broadcast chyron.
 */
const BroadcastHUD: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'broadcast_hud' }>;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, localFrame, globalFrame, fps, width, height }) => {
  const effectiveTrigger = overlay.fullScreenBackdrop ? 0 : overlay.localTriggerFrame;
  const dt = localFrame - effectiveTrigger;
  if (dt < 0) return null;

  const slideFrames = minFrames(MOTION_TOKENS_MS.POP_UI_OR_FX_MS, fps, 4);
  const t = easeOutCubic(clamp01(dt / slideFrames));
  const pulse = 0.65 + 0.35 * Math.sin((globalFrame / fps) * Math.PI * 3.5);
  const tickerOffset = ((globalFrame / fps) * 165) % 1800;

  if (overlay.fullScreenBackdrop) {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(155deg, #101828 0%, #1B273D 52%, #0E1522 100%)',
          overflow: 'hidden',
        }}
      >
        <svg width={width} height={height} viewBox="0 0 1920 1080">
          {/* Subtle broadcast grid lines */}
          <g stroke="#2B3D5E" strokeWidth="1.5" opacity="0.4">
            {[180, 360, 540, 720, 900].map((y) => (
              <line key={y} x1="0" y1={y} x2="1920" y2={y} />
            ))}
            {[320, 640, 960, 1280, 1600].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="1080" />
            ))}
          </g>

          {/* Top channel bug & LIVE indicator */}
          <g transform={`translate(110, 96)`} opacity={t}>
            <rect x="0" y="0" width="320" height="58" rx="6" fill="#0B111C" stroke="#39527A" strokeWidth="2" />
            <circle cx="34" cy="29" r="10" fill={overlay.accentHex} opacity={pulse.toFixed(2)} />
            <text
              x="60"
              y="39"
              fill="#F3F7FC"
              fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
              fontWeight={800}
              fontSize="28"
              letterSpacing="0.12em"
            >
              {overlay.channelLabel.toUpperCase()}
            </text>
          </g>

          {/* Center headline card */}
          <g transform={`translate(0, ${((1 - t) * 56).toFixed(1)})`} opacity={t}>
            <rect x="110" y="295" width="1700" height="420" rx="14" fill="#F8FAFD" />
            <rect x="110" y="295" width="1700" height="92" rx="14" fill={overlay.accentHex} />
            <rect x="110" y="348" width="1700" height="40" fill={overlay.accentHex} />
            <text
              x="160"
              y="358"
              fill="#FFFFFF"
              fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
              fontWeight={900}
              fontSize="44"
              letterSpacing="0.14em"
            >
              {overlay.badgeText.toUpperCase()}
            </text>

            <text
              x="160"
              y="526"
              fill="#111827"
              fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
              fontWeight={900}
              fontSize="94"
              letterSpacing="-0.02em"
            >
              {overlay.headline.toUpperCase()}
            </text>

            {overlay.subheadline && (
              <text
                x="160"
                y="624"
                fill="#374151"
                fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
                fontWeight={600}
                fontSize="40"
              >
                {overlay.subheadline}
              </text>
            )}
          </g>

          {/* Bottom live scrolling ticker */}
          <g transform={`translate(0, ${950 + (1 - t) * 120})`}>
            <rect x="0" y="0" width="1920" height="84" fill="#0B111C" />
            <rect x="0" y="0" width="290" height="84" fill={overlay.accentHex} />
            <text
              x="145"
              y="54"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, Arial, sans-serif"
              fontWeight={900}
              fontSize="30"
              letterSpacing="0.1em"
            >
              WIRE ALERT
            </text>
            <text
              x={1920 - tickerOffset}
              y="53"
              fill="#E5EDF8"
              fontFamily="Inter, Arial, sans-serif"
              fontWeight={600}
              fontSize="30"
              letterSpacing="0.04em"
            >
              {overlay.ticker ?? `${overlay.headline.toUpperCase()}  •  OFFICIAL DISPATCH  •  CITY ARCHIVE`}
            </text>
          </g>
        </svg>
      </div>
    );
  }

  // Lower-third broadcast chyron over live 3D stage
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <g transform={`translate(0, ${((1 - t) * 140).toFixed(1)})`} opacity={t}>
        <rect x="76" y="838" width="1768" height="162" rx="10" fill="rgba(12, 18, 28, 0.92)" />
        <rect x="76" y="838" width="310" height="54" rx="8" fill={overlay.accentHex} />
        <text
          x="104"
          y="874"
          fill="#FFFFFF"
          fontFamily="Inter, Arial, sans-serif"
          fontWeight={900}
          fontSize="28"
          letterSpacing="0.1em"
        >
          {overlay.badgeText.toUpperCase()}
        </text>
        <text
          x="412"
          y="874"
          fill="#9EB2CC"
          fontFamily="Inter, Arial, sans-serif"
          fontWeight={700}
          fontSize="24"
          letterSpacing="0.1em"
        >
          {overlay.channelLabel.toUpperCase()}
        </text>
        <text
          x="104"
          y="956"
          fill="#FFFFFF"
          fontFamily="Inter, Arial, sans-serif"
          fontWeight={900}
          fontSize="56"
        >
          {overlay.headline.toUpperCase()}
        </text>
      </g>
    </svg>
  );
};

/**
 * Parameterized <DiegeticSign />: Renders street signs, brass plaques, caution banners,
 * and neon marquees cleanly from narration strings in non-colliding viewport corners.
 */
const DiegeticSign: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'diegetic_sign' }>;
  localFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, localFrame, fps, width, height }) => {
  const dt = localFrame - overlay.localTriggerFrame;
  if (dt < 0) return null;

  const popFrames = minFrames(MOTION_TOKENS_MS.POP_UI_OR_FX_MS, fps, 3);
  const t = easeOutBack(clamp01(dt / popFrames), 1.05);
  const opacity = easeOutCubic(clamp01(dt / Math.max(2, popFrames * 0.7)));

  const boxW = Math.max(380, Math.min(680, overlay.title.length * 32 + 110));
  const boxH = overlay.subtitle ? 116 : 84;
  let x = 84;
  let y = 74;
  if (overlay.position === 'top_right') {
    x = width - boxW - 84;
    y = 74;
  } else if (overlay.position === 'top_center') {
    x = (width - boxW) / 2;
    y = 66;
  } else if (overlay.position === 'bottom_left') {
    x = 84;
    y = height - boxH - 76;
  } else if (overlay.position === 'bottom_center') {
    x = (width - boxW) / 2;
    y = height - boxH - 76;
  }

  const palette = (() => {
    switch (overlay.style) {
      case 'brass_plaque':
        return { bg: '#2C2217', border: '#D8A848', text: '#F7E3A8', sub: '#C7B07B' };
      case 'caution_banner':
        return { bg: '#E6B82E', border: '#1B1A17', text: '#161513', sub: '#302B22' };
      case 'neon_marquee':
        return { bg: '#151226', border: overlay.accentHex ?? '#45E0FF', text: '#F4FCFF', sub: '#99E6FF' };
      case 'street_sign':
      default:
        return { bg: '#1C5A3E', border: '#F2F5F2', text: '#FFFFFF', sub: '#D1E8DC' };
    }
  })();

  const cx = x + boxW / 2;
  const cy = y + boxH / 2;

  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <g
        opacity={opacity}
        transform={`translate(${cx}, ${cy}) scale(${t.toFixed(4)}) translate(${-cx}, ${-cy})`}
      >
        <rect x={x + 6} y={y + 8} width={boxW} height={boxH} rx={10} fill="rgba(0,0,0,0.34)" />
        <rect
          x={x}
          y={y}
          width={boxW}
          height={boxH}
          rx={10}
          fill={palette.bg}
          stroke={palette.border}
          strokeWidth={5}
        />
        <rect
          x={x + 10}
          y={y + 10}
          width={boxW - 20}
          height={boxH - 20}
          rx={6}
          fill="none"
          stroke={palette.border}
          strokeWidth={1.8}
          opacity={0.6}
        />
        <text
          x={cx}
          y={overlay.subtitle ? y + 54 : y + 56}
          textAnchor="middle"
          fill={palette.text}
          fontFamily="Inter, 'Helvetica Neue', Arial, sans-serif"
          fontWeight={900}
          fontSize={36}
          letterSpacing="0.08em"
        >
          {overlay.title.toUpperCase()}
        </text>
        {overlay.subtitle && (
          <text
            x={cx}
            y={y + 92}
            textAnchor="middle"
            fill={palette.sub}
            fontFamily="Inter, Arial, sans-serif"
            fontWeight={700}
            fontSize={22}
            letterSpacing="0.1em"
          >
            {overlay.subtitle.toUpperCase()}
          </text>
        )}
      </g>
    </svg>
  );
};

/**
 * Generic Parameterized <KineticDocument template="generic" />:
 * Renders any dossier, passport, newspaper front page, warrant, or labeled field note
 * cleanly from narration strings with optional anchor-synced highlights and rubber stamp slam.
 */
const KineticGenericDoc: React.FC<{
  overlay: Extract<CompiledOverlay, { kind: 'kinetic_doc'; template: 'generic' }>;
  localFrame: number;
  fps: number;
  width: number;
  height: number;
}> = ({ overlay, localFrame, fps, width, height }) => {
  const slowCreep = 1 + (localFrame / Math.max(1, fps * 4)) * 0.032;

  const hasStamp = Boolean(overlay.stampText && overlay.stampLocalFrame !== undefined);
  const revealFrame = overlay.stampLocalFrame ?? 99999;
  const hitFrame = revealFrame - overlay.stampDwellFrames;
  const slamStartFrame = hitFrame - overlay.stampDownFrames;
  const retractEndFrame = revealFrame + overlay.stampRetractFrames;
  const isStampVisible = hasStamp && localFrame >= revealFrame;

  let stampArmY = -820;
  let stampArmVisible = false;
  if (hasStamp && localFrame >= slamStartFrame && localFrame < hitFrame) {
    const p = clamp01((localFrame - slamStartFrame) / Math.max(1, overlay.stampDownFrames));
    stampArmY = -820 * (1 - p);
    stampArmVisible = true;
  } else if (hasStamp && localFrame >= hitFrame && localFrame < revealFrame) {
    stampArmY = 0;
    stampArmVisible = true;
  } else if (hasStamp && localFrame >= revealFrame && localFrame <= retractEndFrame) {
    const p = easeOutCubic(clamp01((localFrame - revealFrame) / Math.max(1, overlay.stampRetractFrames)));
    stampArmY = -820 * p;
    stampArmVisible = true;
  }

  const hitDt = localFrame - hitFrame;
  const paperJoltY = hasStamp && hitDt >= 0 && hitDt <= 4 ? Math.sin(hitDt * 2.4) * (1 - hitDt / 5) * 12 : 0;

  const isNewspaper = overlay.docStyle === 'newspaper';
  const paperBg = isNewspaper ? '#EFECE2' : overlay.docStyle === 'passport' ? '#DCE3ED' : '#FAF0DA';
  const headerAccent = isNewspaper ? '#1E232A' : overlay.docStyle === 'warrant' ? '#7A2024' : '#2E3B4E';

  return (
    <div style={{ position: 'absolute', inset: 0, backgroundColor: overlay.backdropHex, overflow: 'hidden' }}>
      <svg
        width={width}
        height={height}
        viewBox="0 0 1920 1080"
        style={{ transform: `scale(${slowCreep.toFixed(4)})`, transformOrigin: '50% 50%' }}
      >
        <rect x="0" y="0" width="1920" height="1080" fill={overlay.backdropHex} />

        <g transform={`translate(0, ${paperJoltY.toFixed(2)})`}>
          {/* Desk mat & shadow */}
          <rect x="292" y="88" width="1352" height="924" rx="12" fill="rgba(0,0,0,0.34)" />
          <rect x="276" y="72" width="1368" height="936" rx="8" fill={paperBg} />
          <rect
            x="312"
            y="108"
            width="1296"
            height="864"
            fill="none"
            stroke={headerAccent}
            strokeWidth="5"
          />

          {/* Top classification / masthead banner */}
          <rect x="312" y="108" width="1296" height="86" fill={headerAccent} />
          <text
            x="960"
            y="164"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight={800}
            fontSize="38"
            letterSpacing="0.14em"
          >
            {overlay.header.toUpperCase()}
          </text>

          {/* Main document headline */}
          <text
            x="960"
            y="296"
            textAnchor="middle"
            fill="#1A1D24"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight={900}
            fontSize="74"
          >
            {overlay.title}
          </text>
          {overlay.subtitle && (
            <text
              x="960"
              y="358"
              textAnchor="middle"
              fill="#4B5563"
              fontFamily="Inter, Arial, sans-serif"
              fontWeight={600}
              fontSize="32"
            >
              {overlay.subtitle}
            </text>
          )}
          <line x1="380" y1="392" x2="1540" y2="392" stroke="#9C8F7A" strokeWidth="3" />

          {/* Parameterized key/value dossier fields with anchor-synced red highlighter sweep */}
          {overlay.fields.slice(0, 5).map((f, idx) => {
            const rowY = 474 + idx * 96;
            const hlActive = f.highlightLocalFrame !== undefined && localFrame >= f.highlightLocalFrame;
            const hlDur = minFrames(MOTION_TOKENS_MS.POP_UI_OR_FX_MS, fps, 3);
            const hlT = hlActive ? easeOutCubic(clamp01((localFrame - (f.highlightLocalFrame ?? 0)) / hlDur)) : 0;
            return (
              <g key={idx}>
                {hlActive && (
                  <rect
                    x="740"
                    y={rowY - 46}
                    width={740 * hlT}
                    height="62"
                    rx="6"
                    fill="rgba(230, 61, 53, 0.16)"
                  />
                )}
                <text
                  x="412"
                  y={rowY}
                  fill="#5A5348"
                  fontFamily="Inter, Arial, sans-serif"
                  fontWeight={800}
                  fontSize="30"
                  letterSpacing="0.08em"
                >
                  {f.label.toUpperCase()}:
                </text>
                <text
                  x="756"
                  y={rowY}
                  fill="#1F242D"
                  fontFamily="Georgia, serif"
                  fontWeight={700}
                  fontSize="40"
                >
                  {f.value}
                </text>
                <line x1="412" y1={rowY + 26} x2="1508" y2={rowY + 26} stroke="#DDD3BE" strokeWidth="2" />
              </g>
            );
          })}

          {/* Optional Crimson / Accent Stamp Reveal */}
          {isStampVisible && overlay.stampText && (
            <g transform={`translate(1160, 742) rotate(${overlay.stampAngleDeg})`}>
              <rect
                x="-280"
                y="-76"
                width="560"
                height="152"
                fill="rgba(214, 48, 49, 0.08)"
                stroke={overlay.stampColorHex}
                strokeWidth="11"
              />
              <text
                x="0"
                y="34"
                textAnchor="middle"
                fill={overlay.stampColorHex}
                fontFamily="Inter, Arial, sans-serif"
                fontWeight={900}
                fontSize="88"
                letterSpacing="0.06em"
              >
                {overlay.stampText.toUpperCase()}
              </text>
            </g>
          )}
        </g>

        {stampArmVisible && (
          <g transform={`translate(1160, ${(742 + stampArmY).toFixed(1)}) rotate(${overlay.stampAngleDeg})`}>
            <rect x="-284" y="-74" width="568" height="148" rx="12" fill="#4B2E1E" />
            <rect x="-54" y="-480" width="108" height="416" rx="24" fill="#6B422B" />
            <rect x="-66" y="-96" width="132" height="28" rx="6" fill="#D8A848" />
          </g>
        )}
      </svg>
    </div>
  );
};

export interface Overlay2DLayerProps {
  shot: CompiledShot;
  cast: Record<string, CharacterRigSpec>;
  camState: DeterministicCameraState;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
}

/**
 * <Overlay2DLayer />: Screen-space Layer 6 container housing synchronous 3D->2D <IntroCallout />,
 * <BroadcastHUD />, <DiegeticSign />, and <KineticDocument /> templates (`parchment`, `diploma`, `generic`).
 */
export const Overlay2DLayer: React.FC<Overlay2DLayerProps> = ({
  shot,
  cast,
  camState,
  localFrame,
  globalFrame,
  fps,
  width,
  height,
}) => {
  const overlay = shot.overlay;
  if (!overlay) return null;

  if (overlay.kind === 'intro_callout') {
    return (
      <IntroCallout
        overlay={overlay}
        shot={shot}
        cast={cast}
        camState={camState}
        localFrame={localFrame}
        globalFrame={globalFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  if (overlay.kind === 'broadcast_hud') {
    return (
      <BroadcastHUD
        overlay={overlay}
        localFrame={localFrame}
        globalFrame={globalFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  if (overlay.kind === 'diegetic_sign') {
    return (
      <DiegeticSign
        overlay={overlay}
        localFrame={localFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  if (overlay.kind === 'kinetic_doc' && overlay.template === 'parchment') {
    return (
      <KineticParchmentDoc
        overlay={overlay}
        localFrame={localFrame}
        globalFrame={globalFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  if (overlay.kind === 'kinetic_doc' && overlay.template === 'diploma') {
    return (
      <KineticDiplomaDoc
        overlay={overlay}
        localFrame={localFrame}
        globalFrame={globalFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  if (overlay.kind === 'kinetic_doc' && overlay.template === 'generic') {
    return (
      <KineticGenericDoc
        overlay={overlay}
        localFrame={localFrame}
        fps={fps}
        width={width}
        height={height}
      />
    );
  }

  return null;
};
