import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { CompiledShot } from '../../schema/timeline';
import { Prop25D } from '../Prop25D';

/**
 * Generates a crisp high-res CanvasTexture for the Empire State University chalkboard
 * matching `dorm_wide.png` (physics equations, mass-spring diagram, yellow chalk box, pink `< 0`).
 * 100% synchronous (no async image load!).
 */
function createChalkboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich dark slate chalkboard green
    ctx.fillStyle = '#2F4D3D';
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle chalk-dust erased smudge regions (just like dorm_wide.png)
    ctx.fillStyle = 'rgba(130, 170, 148, 0.14)';
    ctx.fillRect(110, 180, 420, 175);
    ctx.beginPath();
    ctx.ellipse(680, 290, 210, 95, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Crisp hand-drawn white chalk equations
    ctx.strokeStyle = '#E8EFEA';
    ctx.fillStyle = '#E8EFEA';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.font = 'italic 38px "Segoe Script", "Comic Sans MS", Georgia, sans-serif';
    ctx.fillText('dE / dt  =  -c v²', 95, 118);

    // Pink chalk highlight `< 0`
    ctx.fillStyle = '#F29CA0';
    ctx.fillText('< 0', 415, 118);

    // Faint smudged lower equation
    ctx.fillStyle = 'rgba(232, 239, 234, 0.38)';
    ctx.font = 'italic 32px Georgia, serif';
    ctx.fillText('F = -k x - c v', 120, 255);
    ctx.fillText('Φ = ∮ B · dA', 125, 345);

    // Right side mass-spring harmonic oscillator diagram
    ctx.strokeStyle = '#EFF4F0';
    ctx.lineWidth = 5;
    // Left wall anchor
    ctx.beginPath();
    ctx.moveTo(610, 130);
    ctx.lineTo(610, 215);
    for (let y = 138; y <= 208; y += 16) {
      ctx.moveTo(610, y);
      ctx.lineTo(594, y + 12);
    }
    ctx.stroke();

    // Spring coil zig-zag
    ctx.beginPath();
    ctx.moveTo(610, 172);
    const coilPts = [
      [632, 142],
      [656, 202],
      [680, 142],
      [704, 202],
      [728, 142],
      [752, 202],
      [776, 172],
    ];
    for (const [cx, cy] of coilPts) ctx.lineTo(cx, cy);
    ctx.lineTo(805, 172);
    ctx.stroke();

    // Mass box `m`
    ctx.strokeRect(805, 132, 92, 82);
    ctx.fillStyle = '#EFF4F0';
    ctx.font = 'italic 34px Georgia, serif';
    ctx.fillText('m', 838, 183);

    // Yellow chalk framed box `Q = ω / 2β`
    ctx.strokeStyle = '#F2D675';
    ctx.lineWidth = 5;
    ctx.strokeRect(615, 290, 340, 118);
    ctx.fillStyle = '#EFF4F0';
    ctx.font = '38px Georgia, serif';
    ctx.fillText('Q = ω / 2β', 692, 362);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp technical blueprint CanvasTexture for the dorm lab corkboard.
 */
function createBlueprintTexture(variant: 'radial' | 'coil'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2B629D';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#EDF5FF';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';

    if (variant === 'radial') {
      // Radial headset/portal schematic matching fling_reed.png
      ctx.beginPath();
      ctx.arc(256, 220, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(256, 220, 48, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(256 + Math.cos(a) * 108, 220 + Math.sin(a) * 155);
        ctx.lineTo(256 + Math.cos(a) * 48, 220 + Math.sin(a) * 48);
        ctx.stroke();
      }
      // Dimension bar at bottom
      ctx.beginPath();
      ctx.moveTo(96, 428);
      ctx.lineTo(416, 428);
      ctx.moveTo(96, 408);
      ctx.lineTo(96, 448);
      ctx.moveTo(416, 408);
      ctx.lineTo(416, 448);
      ctx.stroke();
    } else {
      // Copper-coil wave diagram
      ctx.strokeRect(110, 96, 292, 232);
      ctx.beginPath();
      ctx.moveTo(132, 265);
      for (let i = 0; i <= 8; i++) {
        ctx.lineTo(132 + i * 31, i % 2 === 0 ? 275 : 155);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(256, 96, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#2B629D';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(110, 418);
      ctx.lineTo(402, 418);
      ctx.moveTo(110, 398);
      ctx.lineTo(110, 438);
      ctx.moveTo(402, 398);
      ctx.lineTo(402, 438);
      ctx.stroke();
    }

    // Brass push-pins at top corners
    ctx.fillStyle = '#E6B749';
    ctx.beginPath();
    ctx.arc(36, 36, 12, 0, Math.PI * 2);
    ctx.arc(476, 36, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft feathered volumetric god-ray shaft texture (smooth horizontal & vertical fade).
 */
function createGodRayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradX = ctx.createLinearGradient(0, 0, 256, 0);
    gradX.addColorStop(0, 'rgba(255, 245, 208, 0)');
    gradX.addColorStop(0.28, 'rgba(255, 245, 208, 0.72)');
    gradX.addColorStop(0.5, 'rgba(255, 245, 208, 1)');
    gradX.addColorStop(0.72, 'rgba(255, 245, 208, 0.72)');
    gradX.addColorStop(1, 'rgba(255, 245, 208, 0)');
    ctx.fillStyle = gradX;
    ctx.fillRect(0, 0, 256, 512);

    ctx.globalCompositeOperation = 'destination-in';
    const gradY = ctx.createLinearGradient(0, 0, 0, 512);
    gradY.addColorStop(0, 'rgba(255,255,255,0)');
    gradY.addColorStop(0.18, 'rgba(255,255,255,0.9)');
    gradY.addColorStop(0.72, 'rgba(255,255,255,0.55)');
    gradY.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradY;
    ctx.fillRect(0, 0, 256, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Living World Multi-Depth Floating Particles (dust motes, emerald sparks, aftermath ash).
 */
const LivingParticles: React.FC<{
  weather: CompiledShot['stageState']['weather'];
  globalSec: number;
}> = ({ weather, globalSec }) => {
  const particles = useMemo(() => {
    const arr: Array<{
      x: number;
      y: number;
      z: number;
      speed: number;
      phase: number;
      r: number;
      depthLayer: number;
    }> = [];
    for (let i = 0; i < 64; i++) {
      const s = (i + 1) * 137.508;
      const depthLayer = i % 3; // 0 = far, 1 = mid, 2 = near foreground
      arr.push({
        x: ((s * 1.37) % 10.5) - 5.25,
        y: 0.35 + ((s * 2.13) % 3.6),
        z: -2.1 + depthLayer * 1.75 + (((s * 0.71) % 1.2) - 0.6),
        speed: 0.28 + (i % 6) * 0.11,
        phase: s,
        r: (0.013 + (i % 3) * 0.007) * (0.85 + depthLayer * 0.2),
        depthLayer,
      });
    }
    return arr;
  }, []);

  if (weather === 'none') return null;

  const color =
    weather === 'sparks' ? '#66FFAA' : weather === 'ash' ? '#C4CCD4' : '#FFF4D4';
  const baseOpacity =
    weather === 'sparks' ? 0.85 : weather === 'ash' ? 0.58 : 0.62;

  return (
    <group>
      {particles.map((p, idx) => {
        let px = p.x + Math.sin(globalSec * p.speed + p.phase) * 0.28;
        let py = p.y + Math.cos(globalSec * p.speed * 0.75 + p.phase) * 0.18;
        if (weather === 'sparks') {
          py = 0.5 + ((p.y + globalSec * (0.65 + p.speed * 0.6)) % 3.6);
          px = p.x + Math.sin(globalSec * 3.8 + p.phase) * 0.18;
        } else if (weather === 'ash') {
          py = 4.0 - ((p.y + globalSec * (0.22 + p.speed * 0.2)) % 3.7);
          px = p.x + Math.sin(globalSec * 0.9 + p.phase) * 0.35;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(globalSec * 2.5 + p.phase);
        return (
          <mesh key={idx} position={[px, py, p.z]}>
            <sphereGeometry args={[p.r, 5, 5]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={baseOpacity * twinkle}
              depthWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
};

export interface UniversityDormLabProps {
  shot: CompiledShot;
  localFrame: number;
  globalFrame: number;
  fps: number;
  headsetPublicPath: string;
}

/**
 * Procedural Low-Poly React Three Fiber Empire State University Dorm Lab (`university_dorm_lab`).
 * Zero Blender assets. Features Living-World animated lamp/coil flicker with shifting shadows,
 * drifting window god-rays, outside-window drifting clouds & swaying campus trees,
 * chalkboard physics wall, blueprint corkboard, knife-switch console, and <Prop25D /> brass headset.
 */
export const UniversityDormLab: React.FC<UniversityDormLabProps> = ({
  shot,
  localFrame,
  globalFrame,
  fps,
  headsetPublicPath,
}) => {
  const st = shot.stageState;
  const globalSec = globalFrame / fps;

  const chalkboardTex = useMemo(() => createChalkboardTexture(), []);
  const blueprintRadialTex = useMemo(() => createBlueprintTexture('radial'), []);
  const blueprintCoilTex = useMemo(() => createBlueprintTexture('coil'), []);
  const godRayTex = useMemo(() => createGodRayTexture(), []);

  useEffect(() => {
    return () => {
      chalkboardTex.dispose();
      blueprintRadialTex.dispose();
      blueprintCoilTex.dispose();
      godRayTex.dispose();
    };
  }, [chalkboardTex, blueprintRadialTex, blueprintCoilTex, godRayTex]);

  const isVisible = (groupName: string) => {
    if (st.hiddenGroups.includes(groupName)) return false;
    return st.visibleGroups.length === 0 || st.visibleGroups.includes(groupName);
  };

  // Living World: Subtle deterministic warm banker-lamp flicker + shifting shadow micro-jitter
  const lampFlicker =
    1 +
    Math.sin(globalSec * 7.4) * 0.045 +
    Math.sin(globalSec * 16.3 + 1.2) * 0.025;
  const effectiveLampIntensity = st.lampIntensity * lampFlicker;

  // Living World: Emerald coil surge bloom & unstable electric flicker in surge_night
  const surgeTriggered =
    shot.emeraldSurgeLocalFrame !== undefined && localFrame >= shot.emeraldSurgeLocalFrame;
  const surgeElapsedSec =
    shot.emeraldSurgeLocalFrame !== undefined
      ? Math.max(0, (localFrame - shot.emeraldSurgeLocalFrame) / fps)
      : 0;
  const surgeBoost = surgeTriggered ? 1 + Math.min(2.4, surgeElapsedSec * 3.8) : 1;
  const coilFlicker =
    1 +
    Math.sin(globalSec * 23.0) * 0.14 +
    Math.cos(globalSec * 37.5) * 0.08;
  const effectiveCoilIntensity = st.emeraldCoilIntensity * surgeBoost * coilFlicker;
  const emeraldGlowNorm = Math.min(1, effectiveCoilIntensity / 4.2);

  // Knife-switch lever rotation (snaps down cleanly over ~100 ms at leverPullLocalFrame)
  const leverPulledT =
    shot.leverPullLocalFrame !== undefined
      ? Math.max(0, Math.min(1, (localFrame - shot.leverPullLocalFrame) / Math.max(1, Math.round(0.1 * fps))))
      : shot.stateName === 'aftermath_dim'
        ? 1
        : 0;
  const leverAngle = THREE.MathUtils.lerp(0.62, -0.58, leverPulledT);

  // Brass headset specular copper glint sweep at s2_headset
  const glintDurFrames = Math.max(4, Math.round(0.32 * fps));
  const headsetGlintProgress =
    shot.headsetGlintLocalFrame !== undefined
      ? (localFrame - shot.headsetGlintLocalFrame) / glintDurFrames
      : -1;

  // Drifting window god-ray sway + outside-window clouds & swaying trees
  const godRaySwayX = Math.sin(globalSec * 0.42) * 0.12;
  const godRayPulse = 0.85 + 0.15 * Math.sin(globalSec * 0.9);
  const cloudDriftX1 = ((globalSec * 0.18 + 1.2) % 3.6) - 1.8;
  const cloudDriftX2 = ((globalSec * 0.11 + 2.7) % 3.6) - 1.8;
  const treeSway1 = Math.sin(globalSec * 1.35) * 0.055;
  const treeSway2 = Math.sin(globalSec * 1.15 + 1.4) * 0.048;

  const isNight = shot.stateName === 'surge_night';
  const isAftermath = shot.stateName === 'aftermath_dim';

  return (
    <group>
      {/* LIGHTING RIG WITH LIVE SHIFTING SHADOWS */}
      <hemisphereLight
        args={[st.skyHex[0], '#6D5B48', st.ambientIntensity]}
      />
      {/* Gentle front fill so flat-cartoon puppets & walls stay crisp and readable in every mood */}
      <directionalLight
        position={[-1.5, 3.2, 6.5]}
        intensity={isNight ? 0.55 : isAftermath ? 0.68 : 0.72}
        color={isNight ? '#A8C8E0' : '#FFF6E8'}
      />

      {/* Key directional light (window sun or dim moon) casting soft 2048px shadows */}
      <directionalLight
        position={[
          st.keyLightPos[0] + Math.sin(globalSec * 0.5) * 0.12,
          st.keyLightPos[1],
          st.keyLightPos[2],
        ]}
        intensity={st.keyLightIntensity}
        color={st.keyLightHex}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={22}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />

      {/* Warm Green Banker's Lamp flickering practical point-light casting live shifting shadows */}
      {effectiveLampIntensity > 0.01 && (
        <pointLight
          position={[
            -1.92 + Math.sin(globalSec * 3.2) * 0.02,
            1.42,
            -1.32,
          ]}
          intensity={effectiveLampIntensity}
          distance={6.8}
          decay={1.6}
          color="#FFD68A"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0008}
        />
      )}

      {/* Emerald Arcane Coils flickering dynamic point-light (S7-S8 surge_night!) */}
      {effectiveCoilIntensity > 0.01 && (
        <pointLight
          position={[
            2.15 + Math.sin(globalSec * 15) * 0.06,
            1.85 + Math.cos(globalSec * 11) * 0.05,
            -0.95,
          ]}
          intensity={effectiveCoilIntensity * 2.2}
          distance={9.5}
          decay={1.4}
          color="#38D878"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0008}
        />
      )}

      {/* Subtle warm hallway sconce light spilling through the open dorm doorway */}
      <pointLight position={[-3.95, 2.3, -2.95]} intensity={isAftermath ? 1.4 : 0.9} distance={5.5} color="#FFE0A3" />

      {/* FLOOR: Warm Oak Hardwood Planks + Crimson Dorm Rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 12]} />
        <meshStandardMaterial color={isNight ? '#4F3B2B' : '#7B5C43'} flatShading roughness={0.92} />
      </mesh>
      {/* Subtle wooden floorboard seam strips */}
      {[-2.2, -1.3, -0.4, 0.5, 1.4, 2.3].map((fz, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, fz]} receiveShadow>
          <planeGeometry args={[15, 0.02]} />
          <meshStandardMaterial color="#593F2C" roughness={0.95} />
        </mesh>
      ))}
      {/* Crimson-burgundy woven dorm rug (just like fling_reed.png) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.15, 0.008, 0.25]} receiveShadow>
        <planeGeometry args={[5.8, 2.4]} />
        <meshStandardMaterial color={isNight ? '#5C2330' : '#8E3545'} flatShading roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.15, 0.01, 0.25]} receiveShadow>
        <planeGeometry args={[5.45, 2.1]} />
        <meshStandardMaterial color={isNight ? '#6B2A39' : '#A04252'} flatShading roughness={0.95} />
      </mesh>

      {/* ARCHITECTURAL WALLS + WOOD WAINSCOTING + CROWN BEAM */}
      {/* Back wall (recessed slightly so doorway hallway & window exterior planes sit cleanly inside openings) */}
      <mesh position={[0, 2.75, -2.62]} receiveShadow>
        <planeGeometry args={[16, 5.8]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.95} />
      </mesh>
      {/* Lower wood paneling wainscoting along back wall */}
      <mesh position={[0, 0.58, -2.56]} receiveShadow>
        <boxGeometry args={[16, 1.16, 0.06]} />
        <meshStandardMaterial color="#6A4C36" flatShading roughness={0.9} />
      </mesh>
      {/* Wainscot top rail */}
      <mesh position={[0, 1.18, -2.52]} receiveShadow castShadow>
        <boxGeometry args={[16, 0.09, 0.1]} />
        <meshStandardMaterial color="#503726" flatShading roughness={0.88} />
      </mesh>
      {/* Ceiling mahogany beam */}
      <mesh position={[0, 4.35, -2.1]} receiveShadow castShadow>
        <boxGeometry args={[16, 0.36, 0.7]} />
        <meshStandardMaterial color="#422E20" flatShading roughness={0.9} />
      </mesh>
      {/* Left & Right enclosing side walls */}
      <mesh position={[-5.4, 2.75, 0.5]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[9, 5.8]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.95} />
      </mesh>
      <mesh position={[5.6, 2.75, 0.5]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[9, 5.8]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.95} />
      </mesh>

      {/* OPEN DORM DOORWAY (Left back wall, showing brightly lit campus hallway + sconce) */}
      <group position={[-3.95, 0, -2.44]}>
        {/* Recessed bright hallway backdrop cleanly in front of back wall */}
        <mesh position={[0, 1.42, -0.02]}>
          <planeGeometry args={[1.46, 2.84]} />
          <meshBasicMaterial color={isAftermath ? '#EED7A6' : '#F6E2B8'} />
        </mesh>
        {/* Hallway wainscoting */}
        <mesh position={[0, 0.52, -0.01]}>
          <planeGeometry args={[1.46, 1.04]} />
          <meshBasicMaterial color="#A89072" />
        </mesh>
        {/* Glowing wall sconce in hallway */}
        <mesh position={[0.14, 2.02, 0.01]}>
          <cylinderGeometry args={[0.06, 0.1, 0.22, 6]} />
          <meshBasicMaterial color="#FFFDF0" />
        </mesh>
        <mesh position={[0.14, 1.84, 0.01]}>
          <boxGeometry args={[0.04, 0.14, 0.04]} />
          <meshBasicMaterial color="#785A3A" />
        </mesh>
        {/* Door jamb trim */}
        <mesh position={[-0.76, 1.42, 0.06]} castShadow>
          <boxGeometry args={[0.12, 2.9, 0.14]} />
          <meshStandardMaterial color="#3E2A1D" flatShading roughness={0.9} />
        </mesh>
        <mesh position={[0.76, 1.42, 0.06]} castShadow>
          <boxGeometry args={[0.12, 2.9, 0.14]} />
          <meshStandardMaterial color="#3E2A1D" flatShading roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.86, 0.06]} castShadow>
          <boxGeometry args={[1.64, 0.14, 0.14]} />
          <meshStandardMaterial color="#3E2A1D" flatShading roughness={0.9} />
        </mesh>
        {/* Half-open wooden dorm door angled inward */}
        <group position={[-0.7, 1.4, 0.04]} rotation={[0, 0.55, 0]}>
          <mesh position={[0.52, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 2.78, 0.07]} />
            <meshStandardMaterial color="#65432C" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[0.92, -0.08, 0.06]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color="#D8A848" metalness={0.4} roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* CREDENZA + BANKER'S LAMP + CORKBOARD WITH BLUEPRINTS */}
      {isVisible('corkboard_and_lamp') && (
        <group position={[-1.95, 0, -1.95]}>
          {/* Wooden credenza cabinet */}
          <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.85, 0.96, 0.78]} />
            <meshStandardMaterial color="#6A4831" flatShading roughness={0.88} />
          </mesh>
          {/* Green-shaded Banker's Lamp */}
          <group position={[-0.42, 0.96, 0.08]}>
            <mesh position={[0, 0.03, 0]} castShadow>
              <cylinderGeometry args={[0.12, 0.15, 0.06, 10]} />
              <meshStandardMaterial color="#C89B3C" metalness={0.35} roughness={0.45} flatShading />
            </mesh>
            <mesh position={[0, 0.22, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.36, 8]} />
              <meshStandardMaterial color="#C89B3C" metalness={0.35} roughness={0.45} />
            </mesh>
            {/* Emerald glass shade */}
            <mesh position={[0, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.24, 0.16, 8]} />
              <meshStandardMaterial
                color="#38A070"
                emissive="#2D8B60"
                emissiveIntensity={effectiveLampIntensity * 0.28}
                roughness={0.4}
                flatShading
              />
            </mesh>
            {/* Warm glowing bulb core */}
            <mesh position={[0, 0.34, 0]}>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshBasicMaterial color={effectiveLampIntensity > 0.1 ? '#FFF2B8' : '#7A7260'} />
            </mesh>
          </group>

          {/* Corkboard on back wall with blueprints & sticky notes */}
          <group position={[0.05, 2.08, -0.49]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[2.05, 1.48, 0.06]} />
              <meshStandardMaterial color="#AD8B64" flatShading roughness={0.94} />
            </mesh>
            <mesh position={[-0.44, 0.2, 0.035]}>
              <planeGeometry args={[0.82, 0.82]} />
              <meshStandardMaterial map={blueprintRadialTex} roughness={0.85} />
            </mesh>
            <mesh position={[0.48, 0.16, 0.035]}>
              <planeGeometry args={[0.72, 0.88]} />
              <meshStandardMaterial map={blueprintCoilTex} roughness={0.85} />
            </mesh>
            {/* Cream sticky notes */}
            <mesh position={[-0.58, -0.44, 0.036]} rotation={[0, 0, -0.04]}>
              <planeGeometry args={[0.3, 0.28]} />
              <meshStandardMaterial color="#F4ECD0" roughness={0.9} />
            </mesh>
            <mesh position={[-0.18, -0.45, 0.036]} rotation={[0, 0, 0.03]}>
              <planeGeometry args={[0.3, 0.28]} />
              <meshStandardMaterial color="#F2E2B4" roughness={0.9} />
            </mesh>
          </group>
        </group>
      )}

      {/* LIVING WORLD WINDOW (Center back wall) WITH VISIBLE OUTSIDE CLOUDS, SWAYING TREES & SOFT GOD-RAYS */}
      {isVisible('dorm_window') && (
        <group position={[0.35, 2.35, -2.44]}>
          {/* Exterior Living World backdrop cleanly in front of back wall (-2.62), framed inside window */}
          <group position={[0, 0, -0.04]}>
            {/* Sky backdrop */}
            <mesh>
              <planeGeometry args={[2.24, 1.88]} />
              <meshBasicMaterial color={isNight ? '#15223B' : isAftermath ? '#4C5C74' : '#96C5E8'} />
            </mesh>
            {/* Distant campus lawn */}
            <mesh position={[0, -0.68, 0.01]}>
              <planeGeometry args={[2.24, 0.52]} />
              <meshBasicMaterial color={isNight ? '#1B2E24' : '#5E8E4E'} />
            </mesh>
            {/* Visible outside-window motion: drifting clouds (clamped cleanly inside window width) */}
            <group position={[cloudDriftX1 * 0.34, 0.44, 0.02]}>
              <mesh>
                <circleGeometry args={[0.21, 12]} />
                <meshBasicMaterial color={isNight ? '#2B3E5E' : '#F8FAFC'} transparent opacity={0.9} />
              </mesh>
              <mesh position={[0.19, -0.03, 0]}>
                <circleGeometry args={[0.16, 12]} />
                <meshBasicMaterial color={isNight ? '#2B3E5E' : '#F8FAFC'} transparent opacity={0.9} />
              </mesh>
              <mesh position={[-0.18, -0.04, 0]}>
                <circleGeometry args={[0.15, 12]} />
                <meshBasicMaterial color={isNight ? '#2B3E5E' : '#F8FAFC'} transparent opacity={0.9} />
              </mesh>
            </group>
            <group position={[cloudDriftX2 * 0.3, 0.14, 0.02]}>
              <mesh>
                <circleGeometry args={[0.15, 10]} />
                <meshBasicMaterial color={isNight ? '#243552' : '#EFF5FA'} transparent opacity={0.82} />
              </mesh>
              <mesh position={[0.14, -0.02, 0]}>
                <circleGeometry args={[0.12, 10]} />
                <meshBasicMaterial color={isNight ? '#243552' : '#EFF5FA'} transparent opacity={0.82} />
              </mesh>
            </group>
            {/* Visible outside-window motion: gently swaying campus trees */}
            <group position={[-0.62, -0.82, 0.03]} rotation={[0, 0, treeSway1]}>
              <mesh position={[0, 0.24, 0]}>
                <planeGeometry args={[0.1, 0.48]} />
                <meshBasicMaterial color={isNight ? '#211914' : '#634530'} />
              </mesh>
              <mesh position={[0, 0.62, 0.005]}>
                <circleGeometry args={[0.34, 10]} />
                <meshBasicMaterial color={isNight ? '#1E3C2D' : '#4C8447'} />
              </mesh>
              <mesh position={[0.16, 0.54, 0.01]}>
                <circleGeometry args={[0.24, 10]} />
                <meshBasicMaterial color={isNight ? '#264B38' : '#5E9855'} />
              </mesh>
            </group>
            <group position={[0.66, -0.84, 0.03]} rotation={[0, 0, treeSway2]}>
              <mesh position={[0, 0.22, 0]}>
                <planeGeometry args={[0.09, 0.44]} />
                <meshBasicMaterial color={isNight ? '#211914' : '#634530'} />
              </mesh>
              <mesh position={[0, 0.56, 0.005]}>
                <circleGeometry args={[0.3, 10]} />
                <meshBasicMaterial color={isNight ? '#1A3428' : '#40753F'} />
              </mesh>
            </group>
          </group>

          {/* Window wooden sill & mullion frame */}
          <mesh position={[0, 0.96, 0.06]} castShadow>
            <boxGeometry args={[2.38, 0.11, 0.14]} />
            <meshStandardMaterial color="#4A3424" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[0, -0.96, 0.07]} castShadow>
            <boxGeometry args={[2.46, 0.12, 0.18]} />
            <meshStandardMaterial color="#4A3424" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[-1.14, 0, 0.06]} castShadow>
            <boxGeometry args={[0.11, 1.98, 0.14]} />
            <meshStandardMaterial color="#4A3424" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[1.14, 0, 0.06]} castShadow>
            <boxGeometry args={[0.11, 1.98, 0.14]} />
            <meshStandardMaterial color="#4A3424" flatShading roughness={0.88} />
          </mesh>
          {/* Cross mullions */}
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[0.06, 1.9, 0.08]} />
            <meshStandardMaterial color="#583E2C" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.05, 0.05]}>
            <boxGeometry args={[2.22, 0.06, 0.08]} />
            <meshStandardMaterial color="#583E2C" flatShading roughness={0.88} />
          </mesh>
          {/* Burgundy curtains flanking window */}
          <mesh position={[-1.18, 0.02, 0.12]} castShadow>
            <boxGeometry args={[0.36, 2.08, 0.08]} />
            <meshStandardMaterial color="#6A2D3C" flatShading roughness={0.94} />
          </mesh>
          <mesh position={[1.18, 0.02, 0.12]} castShadow>
            <boxGeometry args={[0.36, 2.08, 0.08]} />
            <meshStandardMaterial color="#6A2D3C" flatShading roughness={0.94} />
          </mesh>

          {/* Soft Feathered Drifting Diagonal Window God-Rays (Living World Layer 5) */}
          {st.godRayOpacity > 0.01 && (
            <group position={[godRaySwayX - 0.1, -0.58, 1.05]} rotation={[0, 0, -0.44]}>
              <mesh position={[-0.36, 0, 0]}>
                <planeGeometry args={[1.35, 4.6]} />
                <meshBasicMaterial
                  map={godRayTex}
                  color="#FFF4D0"
                  transparent
                  opacity={st.godRayOpacity * 1.15 * godRayPulse}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh position={[0.48, 0.1, 0.15]}>
                <planeGeometry args={[1.05, 4.4]} />
                <meshBasicMaterial
                  map={godRayTex}
                  color="#FFF4D0"
                  transparent
                  opacity={st.godRayOpacity * 0.85 * godRayPulse}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* CHALKBOARD ANGLE WALL (Shown prominently in S3 `chalkboard_angle` dark-backdrop state!) */}
      {isVisible('chalkboard_wall') && (
        <group position={[-0.55, 2.15, -2.38]}>
          {/* Dark slate chalkboard panel with procedural physics equations */}
          <mesh receiveShadow castShadow>
            <boxGeometry args={[5.4, 2.15, 0.08]} />
            <meshStandardMaterial map={chalkboardTex} roughness={0.92} />
          </mesh>
          {/* Wooden chalk tray + colored chalk pieces + felt eraser */}
          <mesh position={[0, -1.1, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[5.52, 0.1, 0.18]} />
            <meshStandardMaterial color="#4A3222" flatShading roughness={0.88} />
          </mesh>
          <mesh position={[-1.4, -1.03, 0.12]}>
            <boxGeometry args={[0.16, 0.04, 0.04]} />
            <meshStandardMaterial color="#F2F2EE" roughness={0.9} />
          </mesh>
          <mesh position={[-0.25, -1.03, 0.12]}>
            <boxGeometry args={[0.14, 0.04, 0.04]} />
            <meshStandardMaterial color="#F2A4AA" roughness={0.9} />
          </mesh>
          <mesh position={[0.05, -1.03, 0.12]}>
            <boxGeometry args={[0.18, 0.04, 0.04]} />
            <meshStandardMaterial color="#F4F4F0" roughness={0.9} />
          </mesh>
          <mesh position={[1.7, -1.01, 0.12]}>
            <boxGeometry args={[0.26, 0.08, 0.1]} />
            <meshStandardMaterial color="#9C7A58" roughness={0.95} />
          </mesh>
        </group>
      )}

      {/* MAHOGANY WORKBENCH + <Prop25D /> BRASS HEADSET + KNIFE-SWITCH CONSOLE + COPPER-COIL MACHINE */}
      {isVisible('workbench_and_machine') && (
        <group position={[1.55, 0, -1.05]}>
          {/* Mahogany workbench top + legs */}
          <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.35, 0.11, 1.08]} />
            <meshStandardMaterial color="#65412C" flatShading roughness={0.82} />
          </mesh>
          {[
            [-1.02, 0.44, -0.42],
            [1.02, 0.44, -0.42],
            [-1.02, 0.44, 0.42],
            [1.02, 0.44, 0.42],
          ].map((lp, idx) => (
            <mesh key={idx} position={lp as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={[0.12, 0.88, 0.12]} />
              <meshStandardMaterial color="#4D3120" flatShading roughness={0.88} />
            </mesh>
          ))}
          {/* Scattered handwritten notes & brass caliper on desk */}
          <mesh position={[-0.68, 0.985, 0.18]} rotation={[-Math.PI / 2, 0, 0.16]} receiveShadow>
            <planeGeometry args={[0.42, 0.32]} />
            <meshStandardMaterial color="#F6E6C2" roughness={0.92} />
          </mesh>
          <mesh position={[-0.55, 0.988, 0.12]} rotation={[-Math.PI / 2, 0, -0.22]} receiveShadow>
            <planeGeometry args={[0.36, 0.28]} />
            <meshStandardMaterial color="#EFE0BC" roughness={0.92} />
          </mesh>

          {/* HERO PROP: <Prop25D /> transparent-PNG brass_headset.png casting true silhouette shadow! */}
          <Prop25D
            publicPath={headsetPublicPath}
            position={[0.05, 1.38, -0.02]}
            width={0.84}
            height={0.84}
            glintProgress={headsetGlintProgress}
            emeraldGlow={emeraldGlowNorm}
          />

          {/* Knife-Switch Control Console beside the brass headset */}
          <group position={[-0.82, 0.97, -0.15]}>
            {/* Console wooden box */}
            <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.48, 0.48, 0.42]} />
              <meshStandardMaterial color="#4E3526" flatShading roughness={0.86} />
            </mesh>
            {/* Front steel dial faceplate */}
            <mesh position={[0, 0.22, 0.215]}>
              <planeGeometry args={[0.38, 0.36]} />
              <meshStandardMaterial color="#2F3B47" roughness={0.75} />
            </mesh>
            {/* White analog pressure gauge */}
            <mesh position={[-0.07, 0.22, 0.222]}>
              <circleGeometry args={[0.1, 16]} />
              <meshBasicMaterial color="#EAE6D8" />
            </mesh>
            {/* Gauge needle */}
            <mesh position={[-0.07, 0.22, 0.226]} rotation={[0, 0, isNight ? -0.9 + Math.sin(globalSec * 25) * 0.15 : 0.7]}>
              <planeGeometry args={[0.015, 0.085]} />
              <meshBasicMaterial color="#C83228" />
            </mesh>
            {/* 3 glowing vacuum tubes on top */}
            {[-0.12, 0, 0.12].map((vx, i) => (
              <mesh key={i} position={[vx, 0.54, 0.06]} castShadow>
                <capsuleGeometry args={[0.032, 0.08, 4, 8]} />
                <meshStandardMaterial
                  color={isNight ? '#5CF299' : '#F4A24C'}
                  emissive={isNight ? '#38D878' : '#E87E24'}
                  emissiveIntensity={isNight ? 1.5 * coilFlicker : 0.7}
                  roughness={0.3}
                />
              </mesh>
            ))}
            {/* Articulated Knife-Switch Lever with crimson ball handle */}
            <group position={[0.14, 0.46, 0.06]} rotation={[leverAngle, 0, 0]}>
              <mesh position={[0, 0.19, 0]} castShadow>
                <cylinderGeometry args={[0.018, 0.022, 0.38, 8]} />
                <meshStandardMaterial color="#8E9AA6" metalness={0.5} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.4, 0]} castShadow>
                <sphereGeometry args={[0.058, 10, 10]} />
                <meshStandardMaterial color="#B83B35" roughness={0.5} flatShading />
              </mesh>
            </group>
          </group>

          {/* Copper-Coil Tesla Tower & Ring Apparatus (Right edge of workbench) */}
          <group position={[1.18, 0, -0.25]}>
            {/* Tower column */}
            <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.32, 2.7, 0.32]} />
              <meshStandardMaterial color="#4B5B6B" flatShading roughness={0.82} />
            </mesh>
            {/* Copper helical coil rings stacked up tower */}
            {Array.from({ length: 10 }).map((_, idx) => (
              <mesh key={idx} position={[0, 0.55 + idx * 0.2, 0]} castShadow>
                <boxGeometry args={[0.46, 0.085, 0.46]} />
                <meshStandardMaterial
                  color="#C86838"
                  emissive={isNight ? '#38D878' : '#000000'}
                  emissiveIntensity={emeraldGlowNorm * 0.45}
                  metalness={0.32}
                  roughness={0.48}
                  flatShading
                />
              </mesh>
            ))}
            {/* Top brass capacitor orb — flares bright emerald during surge_night */}
            <mesh position={[0, 2.86, 0]} castShadow>
              <icosahedronGeometry args={[0.25, 1]} />
              <meshStandardMaterial
                color={isNight ? '#86FFBA' : '#D8A848'}
                emissive={isNight ? '#38D878' : '#000000'}
                emissiveIntensity={isNight ? 1.4 * surgeBoost * coilFlicker : 0}
                metalness={0.35}
                roughness={0.35}
                flatShading
              />
            </mesh>
            {isNight && (
              <mesh position={[0, 2.86, 0.2]}>
                <circleGeometry args={[0.45 + emeraldGlowNorm * 0.25, 18]} />
                <meshBasicMaterial
                  color="#38D878"
                  transparent
                  opacity={0.32 * coilFlicker}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            )}
          </group>
        </group>
      )}

      {/* LIVING WORLD MULTI-DEPTH PARTICLES (Dust Motes / Emerald Sparks / Drifting Ash) */}
      <LivingParticles weather={st.weather} globalSec={globalSec} />
    </group>
  );
};
