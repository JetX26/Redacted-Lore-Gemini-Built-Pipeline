import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

const WIDTH = 1920;
const HEIGHT = 1080;
const FOV = 38;

/**
 * Pure deterministic camera state for frame f (no useFrame / no setState).
 * Used identically by both the 3D scene camera and 2D screen-space projection.
 */
function getCameraState(frame: number, durationInFrames: number) {
  const t = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  // Smooth 24fps slow push-in (1.00 -> 1.08 feel) + gentle lateral drift
  const pos = new THREE.Vector3(
    THREE.MathUtils.lerp(-0.4, 0.25, t),
    2.15,
    THREE.MathUtils.lerp(7.6, 6.85, t)
  );
  const lookAt = new THREE.Vector3(0.0, 1.45, 0.0);
  return { pos, lookAt, fov: FOV };
}

/**
 * Guardrail #3: Synchronous deterministic 3D -> 2D projection
 * using THREE.PerspectiveCamera + Vector3.project() (zero useFrame / setState).
 */
function projectWorldToScreen(
  worldPoint: THREE.Vector3,
  camPos: THREE.Vector3,
  camLookAt: THREE.Vector3,
  fov: number,
  width: number,
  height: number
): { x: number; y: number } {
  const cam = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  cam.position.copy(camPos);
  cam.lookAt(camLookAt);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const ndc = worldPoint.clone().project(cam);
  return {
    x: (ndc.x * 0.5 + 0.5) * width,
    y: (-ndc.y * 0.5 + 0.5) * height,
  };
}

const CameraAndGlProbe: React.FC<{
  camPos: THREE.Vector3;
  camLookAt: THREE.Vector3;
  fov: number;
  frame: number;
}> = ({ camPos, camLookAt, fov, frame }) => {
  const { camera, gl } = useThree();

  // Apply deterministic camera transform synchronously during render
  camera.position.copy(camPos);
  if (camera instanceof THREE.PerspectiveCamera && camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(camLookAt);
  camera.updateMatrixWorld(true);

  if (frame === 0) {
    const ctx = gl.getContext();
    const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : ctx.getParameter(ctx.RENDERER);
    const vendor = dbg
      ? ctx.getParameter(dbg.UNMASKED_VENDOR_WEBGL)
      : ctx.getParameter(ctx.VENDOR);
    console.log(`[WEBGL_PROBE] vendor="${vendor}" renderer="${renderer}"`);
  }

  return null;
};

const BenchmarkPuppet: React.FC<{
  position: [number, number, number];
  coatColor: string;
  hairColor: string;
  hopPhase?: number;
  frame: number;
}> = ({ position, coatColor, hairColor, hopPhase = 0, frame }) => {
  // South-Park style waddle-hop when hopPhase > 0
  const hopY = hopPhase > 0 ? Math.abs(Math.sin((frame / 24) * Math.PI * 4.5)) * 0.14 : 0;
  const waddleZ = hopPhase > 0 ? Math.sin((frame / 24) * Math.PI * 4.5) * 0.1 : 0;
  const armWave = Math.sin((frame / 24) * Math.PI * 2) * 0.25;

  return (
    <group
      position={[position[0], position[1] + hopY, position[2]]}
      rotation={[0, 0, waddleZ]}
    >
      {/* Torso */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.34, 0.85, 8]} />
        <meshStandardMaterial color={coatColor} flatShading roughness={0.85} />
      </mesh>
      {/* Legs */}
      <mesh position={[-0.12, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 0.4, 0.16]} />
        <meshStandardMaterial color="#2C323B" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0.12, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 0.4, 0.16]} />
        <meshStandardMaterial color="#2C323B" flatShading roughness={0.9} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.42, 0]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.3, 1]} />
        <meshStandardMaterial color="#F1C7A8" flatShading roughness={0.8} />
      </mesh>
      {/* Hair cap */}
      <mesh position={[0, 1.56, -0.03]} castShadow>
        <sphereGeometry args={[0.31, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color={hairColor} flatShading roughness={0.85} />
      </mesh>
      {/* Arms */}
      <mesh position={[-0.36, 0.86, 0]} rotation={[0, 0, 0.25 + armWave]} castShadow>
        <capsuleGeometry args={[0.07, 0.42, 4, 6]} />
        <meshStandardMaterial color={coatColor} flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0.36, 0.86, 0]} rotation={[0, 0, -0.25 - armWave * 0.5]} castShadow>
        <capsuleGeometry args={[0.07, 0.42, 4, 6]} />
        <meshStandardMaterial color={coatColor} flatShading roughness={0.85} />
      </mesh>
    </group>
  );
};

const DustMotes: React.FC<{ frame: number }> = ({ frame }) => {
  const motes = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; speed: number; phase: number; r: number }> = [];
    for (let i = 0; i < 45; i++) {
      const seed = (i + 1) * 137.508;
      arr.push({
        x: ((seed * 1.3) % 8) - 4,
        y: 0.4 + ((seed * 2.1) % 3.2),
        z: ((seed * 0.9) % 4) - 2,
        speed: 0.35 + (i % 5) * 0.12,
        phase: seed,
        r: 0.018 + (i % 3) * 0.008,
      });
    }
    return arr;
  }, []);

  const t = frame / 24;
  return (
    <group>
      {motes.map((m, idx) => (
        <mesh
          key={idx}
          position={[
            m.x + Math.sin(t * m.speed + m.phase) * 0.22,
            m.y + Math.cos(t * m.speed * 0.8 + m.phase) * 0.14,
            m.z,
          ]}
        >
          <sphereGeometry args={[m.r, 5, 5]} />
          <meshBasicMaterial color="#FFF3D1" transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  );
};

export const GpuBenchmarkScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const { pos: camPos, lookAt: camLookAt, fov } = getCameraState(frame, durationInFrames);

  // Reed walks in across the floor; Victor stands near desk
  const reedX = THREE.MathUtils.lerp(-2.4, -0.85, Math.min(1, frame / 96));
  const victorPos: [number, number, number] = [0.95, 0, -0.15];

  // Synchronous deterministic 3D -> 2D projection of Victor's cheek anchor
  const victorCheekWorld = new THREE.Vector3(victorPos[0] - 0.32, 1.44, victorPos[2]);
  const targetScreen = projectWorldToScreen(victorCheekWorld, camPos, camLookAt, fov, WIDTH, HEIGHT);

  return (
    <AbsoluteFill style={{ backgroundColor: '#D0C8B8' }}>
      <ThreeCanvas
        width={WIDTH}
        height={HEIGHT}
        shadows="percentage"
        dpr={1}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov, near: 0.1, far: 100, position: [camPos.x, camPos.y, camPos.z] }}
      >
        <color attach="background" args={['#D0C8B8']} />
        <CameraAndGlProbe camPos={camPos} camLookAt={camLookAt} fov={fov} frame={frame} />

        {/* Lighting with real soft shadows */}
        <hemisphereLight args={['#FFF6E5', '#5C4D3C', 0.65]} />
        <directionalLight
          position={[4.5, 6.5, 4.0]}
          intensity={1.55}
          color="#FFF1D6"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={20}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
          shadow-bias={-0.0005}
        />
        <pointLight position={[1.4, 1.65, -0.8]} intensity={1.8} distance={5} color="#38A070" />

        {/* Low-poly flat-shaded dorm lab room */}
        {/* Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[14, 10]} />
          <meshStandardMaterial color="#8A6D53" flatShading roughness={0.92} />
        </mesh>
        {/* Back wall */}
        <mesh position={[0, 2.6, -2.5]} receiveShadow>
          <planeGeometry args={[14, 6]} />
          <meshStandardMaterial color="#D0C8B8" flatShading roughness={0.95} />
        </mesh>
        {/* Chalkboard */}
        <mesh position={[-1.4, 2.15, -2.42]} receiveShadow castShadow>
          <boxGeometry args={[3.4, 1.75, 0.08]} />
          <meshStandardMaterial color="#385040" flatShading roughness={0.9} />
        </mesh>
        {/* Mahogany workbench */}
        <mesh position={[1.1, 0.52, -1.1]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 1.04, 1.1]} />
          <meshStandardMaterial color="#604030" flatShading roughness={0.85} />
        </mesh>
        {/* Prop proxy on workbench */}
        <mesh position={[1.1, 1.24, -1.0]} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial color="#D8A848" flatShading metalness={0.35} roughness={0.45} />
        </mesh>

        {/* Two modular puppets casting angled floor shadows */}
        <BenchmarkPuppet
          position={victorPos}
          coatColor="#307840"
          hairColor="#2B1F1A"
          hopPhase={0}
          frame={frame}
        />
        <BenchmarkPuppet
          position={[reedX, 0, 0.25]}
          coatColor="#3A5878"
          hairColor="#4A3525"
          hopPhase={frame < 96 ? 1 : 0}
          frame={frame}
        />

        {/* Atmospheric particles */}
        <DustMotes frame={frame} />
      </ThreeCanvas>

      {/* Synchronous 3D-projected 2D callout overlay */}
      <svg
        width={WIDTH}
        height={HEIGHT}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <text
          x={targetScreen.x - 240}
          y={targetScreen.y - 90}
          fill="#111111"
          fontFamily="Inter, Arial, sans-serif"
          fontWeight={700}
          fontSize={68}
          letterSpacing="-0.02em"
        >
          victor
        </text>
        <path
          d={`M ${targetScreen.x - 95} ${targetScreen.y - 68} Q ${targetScreen.x - 55} ${targetScreen.y - 12}, ${targetScreen.x - 16} ${targetScreen.y}`}
          fill="none"
          stroke="#111111"
          strokeWidth={5.5}
          strokeLinecap="round"
        />
        <polygon
          points={`${targetScreen.x - 6},${targetScreen.y + 3} ${targetScreen.x - 26},${targetScreen.y - 8} ${targetScreen.x - 21},${targetScreen.y + 11}`}
          fill="#111111"
        />
      </svg>
    </AbsoluteFill>
  );
};
