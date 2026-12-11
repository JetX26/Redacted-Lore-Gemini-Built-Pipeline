import React from 'react';
import type {
  Puppet25DExpression,
  Puppet25DFacePreset,
  Puppet25DLookTarget,
} from '../../schema/episode';

export interface FaceKit25DProps {
  preset: Puppet25DFacePreset;
  /** Head image native pixel width/height */
  headWidth: number;
  headHeight: number;
  /** Normalized [0..1] face bounding box from rig.json */
  faceBox: { cx: number; cy: number; width: number; height: number };
  expression: Puppet25DExpression;
  lookTarget: Puppet25DLookTarget;
  /** Previous look target + transition progress [0..1] for quick 3-frame pupil saccades */
  prevLookTarget?: Puppet25DLookTarget;
  lookTransition?: number;
  globalFrame: number;
  fps: number;
  seed: number;
  scarOverlay?: boolean;
  arcaneGlow?: boolean;
}

function seededUnit(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function lookVector(target: Puppet25DLookTarget): [number, number] {
  switch (target) {
    case 'left':
      return [-1.0, 0.0];
    case 'right':
      return [1.0, 0.0];
    case 'up':
      return [0.0, -0.85];
    case 'down':
      return [0.0, 0.85];
    case 'up_left':
      return [-0.85, -0.72];
    case 'up_right':
      return [0.85, -0.72];
    case 'camera':
    default:
      return [0.0, 0.0];
  }
}

/**
 * Deterministic seeded auto-blink (~83 ms = exact 2 frames @ 24 fps).
 * Irregular natural cadence (2.6s..4.2s) with zero randomness between renders.
 */
function isBlinkingAtFrame(globalFrame: number, fps: number, seed: number): boolean {
  const blinkFrames = Math.max(2, Math.round(0.083 * fps)); // 2f @ 24fps, 2-3f @ 30fps
  const bucketFrames = Math.round(3.2 * fps); // ~77 frames @ 24fps
  const bucket = Math.floor((globalFrame + Math.round(seed * 19)) / bucketFrames);
  const localInBucket = ((globalFrame + Math.round(seed * 19)) % bucketFrames + bucketFrames) % bucketFrames;
  // Deterministic offset inside [16 .. bucketFrames - 12]
  const offset = 16 + Math.floor(seededUnit(bucket * 13.37 + seed * 7.11) * Math.max(1, bucketFrames - 28));
  return localInBucket >= offset && localInBucket < offset + blinkFrames;
}

interface PresetStyle {
  eyeStyle: 'iris' | 'dot' | 'visor_glow';
  irisHex: string;
  pupilHex: string;
  browHex: string;
  mouthHex: string;
  skinLidHex: string;
  eyeSpacingFrac: number;
  eyeRxFrac: number;
  eyeRyFrac: number;
  eyeYOffsetFrac: number;
  mouthYOffsetFrac: number;
  mouthWidthScale?: number;
  browThicknessFrac: number;
}

const PRESET_STYLES: Record<Puppet25DFacePreset, PresetStyle> = {
  victor_child: {
    eyeStyle: 'iris',
    irisHex: '#694425',
    pupilHex: '#231710',
    browHex: '#462616',
    mouthHex: '#8C4D33',
    skinLidHex: '#F3B890',
    eyeSpacingFrac: 0.195,
    eyeRxFrac: 0.158,
    eyeRyFrac: 0.165,
    eyeYOffsetFrac: -0.075,
    mouthYOffsetFrac: 0.245,
    browThicknessFrac: 0.045,
  },
  victor_student: {
    eyeStyle: 'iris',
    irisHex: '#654224',
    pupilHex: '#1F1510',
    browHex: '#352218',
    mouthHex: '#7A422B',
    skinLidHex: '#F0B68E',
    eyeSpacingFrac: 0.175,
    eyeRxFrac: 0.155,
    eyeRyFrac: 0.165,
    eyeYOffsetFrac: -0.07,
    mouthYOffsetFrac: 0.24,
    browThicknessFrac: 0.044,
  },
  werner: {
    eyeStyle: 'dot',
    irisHex: '#261D17',
    pupilHex: '#1D1612',
    browHex: '#6B4D36',
    mouthHex: '#5A3825',
    skinLidHex: '#EEB68C',
    eyeSpacingFrac: 0.155,
    eyeRxFrac: 0.16,
    eyeRyFrac: 0.195,
    eyeYOffsetFrac: -0.06,
    mouthYOffsetFrac: 0.375,
    mouthWidthScale: 0.68,
    browThicknessFrac: 0.042,
  },
  cynthia: {
    eyeStyle: 'dot',
    irisHex: '#221714',
    pupilHex: '#1A110F',
    browHex: '#2F1B16',
    mouthHex: '#7B3E2E',
    skinLidHex: '#F0B68E',
    eyeSpacingFrac: 0.15,
    eyeRxFrac: 0.155,
    eyeRyFrac: 0.185,
    eyeYOffsetFrac: -0.075,
    mouthYOffsetFrac: 0.24,
    browThicknessFrac: 0.04,
  },
  armored_doom: {
    eyeStyle: 'visor_glow',
    irisHex: '#FFF3B0',
    pupilHex: '#FFFFFF',
    browHex: '#2C343D',
    mouthHex: '#1E242B',
    skinLidHex: '#252C34',
    eyeSpacingFrac: 0.22,
    eyeRxFrac: 0.11,
    eyeRyFrac: 0.095,
    eyeYOffsetFrac: -0.02,
    mouthYOffsetFrac: 0.24,
    browThicknessFrac: 0.04,
  },
};

/**
 * Code-native SVG vector facial rig (<FaceKit25D />) matched 1:1 to our locked character sheets:
 * - Seeded auto-blinking (~83 ms = 2f @ 24fps)
 * - Directional pupil saccade tracking
 * - Exact 1-frame discrete expression snaps (NO constant lip-sync on third-person narration!)
 */
export const FaceKit25D: React.FC<FaceKit25DProps> = ({
  preset,
  headWidth,
  headHeight,
  faceBox,
  expression,
  lookTarget,
  prevLookTarget,
  lookTransition = 1,
  globalFrame,
  fps,
  seed,
  scarOverlay = false,
  arcaneGlow = false,
}) => {
  const st = PRESET_STYLES[preset];
  const fcx = faceBox.cx * headWidth;
  const fcy = faceBox.cy * headHeight;
  const fw = faceBox.width * headWidth;
  const fh = faceBox.height * headHeight;

  const eyeY = fcy + st.eyeYOffsetFrac * fh;
  const leftEyeX = fcx - st.eyeSpacingFrac * fw;
  const rightEyeX = fcx + st.eyeSpacingFrac * fw;
  const eyeRx = st.eyeRxFrac * fw;
  const eyeRy = st.eyeRyFrac * fh;

  // Quick 3-frame pupil saccade interpolation
  const [tx, ty] = lookVector(lookTarget);
  const [px, py] = lookVector(prevLookTarget ?? lookTarget);
  const lt = Math.max(0, Math.min(1, lookTransition));
  const lx = px + (tx - px) * lt;
  const ly = py + (ty - py) * lt;

  const pupilOffsetX = lx * eyeRx * 0.34;
  const pupilOffsetY = ly * eyeRy * 0.28;

  const blinking = st.eyeStyle !== 'visor_glow' && isBlinkingAtFrame(globalFrame, fps, seed);
  const mouthY = fcy + st.mouthYOffsetFrac * fh;
  const browStroke = Math.max(3, st.browThicknessFrac * fw);
  const browY = eyeY - eyeRy - browStroke * 0.55;

  // Armored Doom glowing eyes in dark steel visor sockets
  if (st.eyeStyle === 'visor_glow') {
    const pulse = 0.84 + 0.16 * Math.sin((globalFrame / fps) * 7.5 + seed);
    const coreColor = arcaneGlow ? '#8CFFBF' : '#FFF7C8';
    const glowColor = arcaneGlow ? '#2AE881' : '#FFE078';
    const slitScaleY = expression === 'angry' || expression === 'shout' ? 0.72 : 1.0;
    const eyeTilt = expression === 'angry' || expression === 'shout' ? 12 : 4;
    return (
      <svg
        width={headWidth}
        height={headHeight}
        viewBox={`0 0 ${headWidth} ${headHeight}`}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
      >
        <defs>
          <radialGradient id={`doomEyeGlow_${seed}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={coreColor} stopOpacity="1" />
            <stop offset="55%" stopColor={glowColor} stopOpacity="0.85" />
            <stop offset="100%" stopColor={glowColor} stopOpacity="0" />
          </radialGradient>
        </defs>
        <g opacity={pulse.toFixed(3)}>
          <g transform={`translate(${leftEyeX + pupilOffsetX * 0.5}, ${eyeY + pupilOffsetY * 0.5}) rotate(${eyeTilt}) scale(1, ${slitScaleY})`}>
            <ellipse cx={0} cy={0} rx={eyeRx * 1.45} ry={eyeRy * 1.45} fill={`url(#doomEyeGlow_${seed})`} />
            <ellipse cx={0} cy={0} rx={eyeRx * 0.65} ry={eyeRy * 0.62} fill={coreColor} />
          </g>
          <g transform={`translate(${rightEyeX + pupilOffsetX * 0.5}, ${eyeY + pupilOffsetY * 0.5}) rotate(${-eyeTilt}) scale(1, ${slitScaleY})`}>
            <ellipse cx={0} cy={0} rx={eyeRx * 1.45} ry={eyeRy * 1.45} fill={`url(#doomEyeGlow_${seed})`} />
            <ellipse cx={0} cy={0} rx={eyeRx * 0.65} ry={eyeRy * 0.62} fill={coreColor} />
          </g>
        </g>
      </svg>
    );
  }

  // Expression-driven eye openness & brow geometry (1-frame discrete snaps!)
  const wideScale = expression === 'gasp' ? 1.08 : 1.0;
  const clipTopFrac =
    expression === 'angry'
      ? 0.24
      : expression === 'frown'
        ? 0.14
        : expression === 'worried'
          ? 0.08
          : 0;

  // Eyebrow anchor geometry (outer -> inner)
  const browHalfW = eyeRx * 1.02;
  let lOutY = browY;
  let lInY = browY;
  let rInY = browY;
  let rOutY = browY;
  let browCurve = -browStroke * 0.65;

  switch (expression) {
    case 'angry':
      lOutY = browY - browStroke * 0.45;
      lInY = browY + browStroke * 1.35;
      rInY = browY + browStroke * 1.35;
      rOutY = browY - browStroke * 0.45;
      browCurve = -browStroke * 0.15;
      break;
    case 'frown':
      lOutY = browY - browStroke * 0.25;
      lInY = browY + browStroke * 0.85;
      rInY = browY + browStroke * 0.85;
      rOutY = browY - browStroke * 0.25;
      browCurve = -browStroke * 0.25;
      break;
    case 'worried':
      lOutY = browY + browStroke * 0.75;
      lInY = browY - browStroke * 0.85;
      rInY = browY - browStroke * 0.85;
      rOutY = browY + browStroke * 0.75;
      browCurve = -browStroke * 0.3;
      break;
    case 'gasp':
      lOutY = browY - browStroke * 1.05;
      lInY = browY - browStroke * 1.25;
      rInY = browY - browStroke * 1.25;
      rOutY = browY - browStroke * 1.05;
      browCurve = -browStroke * 1.1;
      break;
    case 'shout':
      lOutY = browY - browStroke * 0.6;
      lInY = browY + browStroke * 1.45;
      rInY = browY + browStroke * 1.45;
      rOutY = browY - browStroke * 0.6;
      browCurve = -browStroke * 0.1;
      break;
    case 'smile':
      lOutY = browY - browStroke * 0.1;
      lInY = browY - browStroke * 0.35;
      rInY = browY - browStroke * 0.35;
      rOutY = browY - browStroke * 0.1;
      browCurve = -browStroke * 0.9;
      break;
    case 'neutral':
    default:
      lOutY = browY;
      lInY = browY - browStroke * 0.15;
      rInY = browY - browStroke * 0.15;
      rOutY = browY;
      browCurve = -browStroke * 0.55;
      break;
  }

  const renderEye = (cx: number, side: 'L' | 'R') => {
    const rx = eyeRx * wideScale;
    const ry = eyeRy * wideScale;

    if (blinking) {
      // Clean 2-frame cartoon blink: flat closed lid line with warm soft eyelid crescent
      return (
        <g key={side}>
          <path
            d={`M ${cx - rx * 0.88} ${eyeY + ry * 0.08} Q ${cx} ${eyeY + ry * 0.42} ${cx + rx * 0.88} ${eyeY + ry * 0.08}`}
            fill="none"
            stroke="#593725"
            strokeWidth={Math.max(3, browStroke * 0.52)}
            strokeLinecap="round"
          />
        </g>
      );
    }

    const irisR = st.eyeStyle === 'iris' ? rx * 0.52 : rx * 0.19;
    const pupilR = st.eyeStyle === 'iris' ? rx * 0.25 : rx * 0.19;
    const specR = rx * 0.145;
    const icx = cx + pupilOffsetX;
    const icy = eyeY + pupilOffsetY;

    // Slight upper lid hood on fierce expressions (matches victor_child.png / victor_student.png)
    const lidSlope = side === 'L' ? 1 : -1;
    const hoodY = eyeY - ry + ry * 2 * clipTopFrac;

    return (
      <g key={side}>
        {/* Soft warm skin under-eye ambient shade */}
        <ellipse
          cx={cx}
          cy={eyeY + ry * 0.14}
          rx={rx * 1.03}
          ry={ry * 0.98}
          fill="#DF9C72"
          opacity="0.45"
        />
        {/* Clean white cartoon sclera */}
        <ellipse cx={cx} cy={eyeY} rx={rx} ry={ry} fill="#FFFFFF" />
        {/* Iris & pupil */}
        {st.eyeStyle === 'iris' ? (
          <>
            <circle cx={icx} cy={icy} r={irisR} fill={st.irisHex} />
            <circle cx={icx} cy={icy} r={pupilR} fill={st.pupilHex} />
            <circle cx={icx - irisR * 0.34} cy={icy - irisR * 0.34} r={specR} fill="#FFFFFF" />
          </>
        ) : (
          <circle cx={icx} cy={icy} r={pupilR} fill={st.pupilHex} />
        )}
        {/* Upper skin eyelid hood for angry/frown/worried */}
        {clipTopFrac > 0.02 && (
          <path
            d={
              expression === 'worried'
                ? `M ${cx - rx * 1.15} ${eyeY - ry * 1.25} L ${cx + rx * 1.15} ${eyeY - ry * 1.25} L ${cx + rx * 1.15} ${hoodY - lidSlope * ry * 0.26} L ${cx - rx * 1.15} ${hoodY + lidSlope * ry * 0.26} Z`
                : `M ${cx - rx * 1.15} ${eyeY - ry * 1.25} L ${cx + rx * 1.15} ${eyeY - ry * 1.25} L ${cx + rx * 1.15} ${hoodY + lidSlope * ry * 0.34} L ${cx - rx * 1.15} ${hoodY - lidSlope * ry * 0.34} Z`
            }
            fill={st.skinLidHex}
          />
        )}
      </g>
    );
  };

  const mouthW = fw * 0.19 * (st.mouthWidthScale ?? 1.0);
  const mouthStroke = Math.max(3, fw * 0.024);

  const renderMouth = () => {
    switch (expression) {
      case 'smile':
        return (
          <path
            d={`M ${fcx - mouthW * 0.95} ${mouthY - mouthStroke * 0.3} Q ${fcx} ${mouthY + mouthW * 0.65} ${fcx + mouthW * 0.95} ${mouthY - mouthStroke * 0.3}`}
            fill="none"
            stroke={st.mouthHex}
            strokeWidth={mouthStroke}
            strokeLinecap="round"
          />
        );
      case 'frown':
      case 'angry':
        return (
          <path
            d={`M ${fcx - mouthW * 0.85} ${mouthY + mouthStroke * 0.8} Q ${fcx} ${mouthY - mouthW * 0.38} ${fcx + mouthW * 0.85} ${mouthY + mouthStroke * 0.8}`}
            fill="none"
            stroke={st.mouthHex}
            strokeWidth={mouthStroke}
            strokeLinecap="round"
          />
        );
      case 'worried':
        return (
          <path
            d={`M ${fcx - mouthW * 0.68} ${mouthY + mouthStroke * 0.9} Q ${fcx} ${mouthY - mouthW * 0.32} ${fcx + mouthW * 0.68} ${mouthY + mouthStroke * 0.9}`}
            fill="none"
            stroke={st.mouthHex}
            strokeWidth={mouthStroke * 0.95}
            strokeLinecap="round"
          />
        );
      case 'gasp':
        return (
          <ellipse
            cx={fcx}
            cy={mouthY + mouthStroke * 0.5}
            rx={mouthW * 0.44}
            ry={mouthW * 0.54}
            fill="#562820"
            stroke={st.mouthHex}
            strokeWidth={mouthStroke * 0.45}
          />
        );
      case 'shout':
        return (
          <g>
            <path
              d={`M ${fcx - mouthW * 0.95} ${mouthY - mouthW * 0.12} Q ${fcx} ${mouthY - mouthW * 0.25} ${fcx + mouthW * 0.95} ${mouthY - mouthW * 0.12} Q ${fcx + mouthW * 0.85} ${mouthY + mouthW * 0.82} ${fcx} ${mouthY + mouthW * 0.82} Q ${fcx - mouthW * 0.85} ${mouthY + mouthW * 0.82} ${fcx - mouthW * 0.95} ${mouthY - mouthW * 0.12} Z`}
              fill="#5A231D"
            />
            <path
              d={`M ${fcx - mouthW * 0.68} ${mouthY - mouthW * 0.08} L ${fcx + mouthW * 0.68} ${mouthY - mouthW * 0.08} L ${fcx + mouthW * 0.62} ${mouthY + mouthW * 0.14} L ${fcx - mouthW * 0.62} ${mouthY + mouthW * 0.14} Z`}
              fill="#FFFFFF"
            />
          </g>
        );
      case 'neutral':
      default:
        return (
          <path
            d={`M ${fcx - mouthW * 0.7} ${mouthY} Q ${fcx} ${mouthY + mouthStroke * 0.35} ${fcx + mouthW * 0.7} ${mouthY}`}
            fill="none"
            stroke={st.mouthHex}
            strokeWidth={mouthStroke}
            strokeLinecap="round"
          />
        );
    }
  };

  return (
    <svg
      width={headWidth}
      height={headHeight}
      viewBox={`0 0 ${headWidth} ${headHeight}`}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
    >
      {/* Eyes */}
      {renderEye(leftEyeX, 'L')}
      {renderEye(rightEyeX, 'R')}

      {/* Optional Facial Scar Overlay (S17 scarred Victor) */}
      {scarOverlay && (
        <g opacity="0.88">
          <path
            d={`M ${rightEyeX - eyeRx * 0.35} ${eyeY - eyeRy * 1.15} Q ${rightEyeX + eyeRx * 0.08} ${eyeY + eyeRy * 0.25} ${rightEyeX + eyeRx * 0.22} ${mouthY + mouthStroke * 1.1}`}
            fill="none"
            stroke="#8B2D26"
            strokeWidth={Math.max(3, fw * 0.025)}
            strokeLinecap="round"
          />
          <path
            d={`M ${rightEyeX - eyeRx * 0.32} ${eyeY - eyeRy * 1.12} Q ${rightEyeX + eyeRx * 0.11} ${eyeY + eyeRy * 0.25} ${rightEyeX + eyeRx * 0.25} ${mouthY + mouthStroke * 1.05}`}
            fill="none"
            stroke="#B95448"
            strokeWidth={Math.max(1.5, fw * 0.01)}
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      )}

      {/* Expressive Lineless Eyebrows */}
      <path
        d={`M ${leftEyeX - browHalfW} ${lOutY} Q ${leftEyeX} ${(lOutY + lInY) * 0.5 + browCurve} ${leftEyeX + browHalfW * 0.92} ${lInY}`}
        fill="none"
        stroke={st.browHex}
        strokeWidth={browStroke}
        strokeLinecap="round"
      />
      <path
        d={`M ${rightEyeX - browHalfW * 0.92} ${rInY} Q ${rightEyeX} ${(rInY + rOutY) * 0.5 + browCurve} ${rightEyeX + browHalfW} ${rOutY}`}
        fill="none"
        stroke={st.browHex}
        strokeWidth={browStroke}
        strokeLinecap="round"
      />

      {/* Mouth */}
      {renderMouth()}
    </svg>
  );
};
