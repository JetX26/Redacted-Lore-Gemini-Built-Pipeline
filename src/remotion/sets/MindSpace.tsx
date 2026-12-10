import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { ProceduralStageProps } from './StreetExterior';

/**
 * Reusable Procedural Stage Shell #5: `mind_space`
 * Stylized symbolic dreamscape (lavender dream or obsidian memory) with reflective horizon floor,
 * slowly orbiting geometric memory rings, floating clouds, and glowing thought motes.
 */
export const MindSpace: React.FC<ProceduralStageProps> = ({ shot, globalFrame, fps }) => {
  const st = shot.stageState;
  const globalSec = globalFrame / fps;
  const isDark = st.backdropLuminance === 'dark';

  const motes = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; phase: number; r: number }> = [];
    for (let i = 0; i < 48; i++) {
      const s = (i + 1) * 149.1;
      arr.push({
        x: ((s * 1.63) % 10.0) - 5.0,
        y: 0.45 + ((s * 2.31) % 3.8),
        z: -2.5 + (i % 4) * 1.1,
        phase: s,
        r: 0.02 + (i % 3) * 0.012,
      });
    }
    return arr;
  }, []);

  return (
    <group>
      <hemisphereLight args={[st.skyHex[0], st.skyHex[1], st.ambientIntensity]} />
      <directionalLight
        position={[st.keyLightPos[0], st.keyLightPos[1], st.keyLightPos[2]]}
        intensity={st.keyLightIntensity}
        color={st.keyLightHex}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Gradient Sky Dome Backdrop */}
      <mesh position={[0, 3.2, -5.8]}>
        <planeGeometry args={[24, 10]} />
        <meshBasicMaterial color={st.skyHex[0]} />
      </mesh>
      <mesh position={[0, 0.8, -5.75]}>
        <planeGeometry args={[24, 3.8]} />
        <meshBasicMaterial color={st.skyHex[1]} />
      </mesh>

      {/* Stylized Ethereal Ground Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 12]} />
        <meshStandardMaterial color={isDark ? '#1E1A38' : '#CFC2EA'} roughness={0.85} flatShading />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[1.7, 1.82, 48]} />
        <meshBasicMaterial color={isDark ? '#7B8EFF' : '#FFFFFF'} transparent opacity={0.45} />
      </mesh>

      {/* Slowly Orbiting Symbolic Memory Rings */}
      <group position={[0, 2.05, -2.5]} rotation={[0.15, globalSec * 0.18, globalSec * 0.12]}>
        <mesh>
          <torusGeometry args={[1.65, 0.045, 8, 42]} />
          <meshStandardMaterial
            color={isDark ? '#8EA4FF' : '#FFFFFF'}
            emissive={isDark ? '#5C72E8' : '#EDE4FF'}
            emissiveIntensity={0.45}
            flatShading
          />
        </mesh>
        <mesh rotation={[Math.PI / 3, 0.4, 0]}>
          <torusGeometry args={[1.18, 0.032, 8, 36]} />
          <meshStandardMaterial
            color={isDark ? '#C59BFF' : '#F4EEFF'}
            emissive={isDark ? '#8B5CE8' : '#E8DCFF'}
            emissiveIntensity={0.4}
            flatShading
          />
        </mesh>
      </group>

      {/* Floating Pastel Dream Clouds */}
      {[
        [-3.1, 2.8, -3.4, 0.72],
        [3.1, 2.6, -3.6, 0.68],
        [-1.8, 3.6, -4.1, 0.54],
      ].map(([cx, cy, cz, cr], idx) => (
        <group key={idx} position={[cx + Math.sin(globalSec * 0.4 + idx) * 0.25, cy, cz]}>
          <mesh>
            <sphereGeometry args={[cr, 12, 10]} />
            <meshBasicMaterial color={isDark ? '#322C5A' : '#F9F6FF'} transparent opacity={0.78} />
          </mesh>
          <mesh position={[cr * 0.75, -cr * 0.15, 0]}>
            <sphereGeometry args={[cr * 0.72, 10, 8]} />
            <meshBasicMaterial color={isDark ? '#322C5A' : '#F9F6FF'} transparent opacity={0.78} />
          </mesh>
        </group>
      ))}

      {/* Luminous Floating Thought Motes */}
      <group>
        {motes.map((m, idx) => (
          <mesh
            key={idx}
            position={[
              m.x + Math.sin(globalSec * 0.65 + m.phase) * 0.28,
              m.y + Math.cos(globalSec * 0.55 + m.phase) * 0.22,
              m.z,
            ]}
          >
            <sphereGeometry args={[m.r, 6, 6]} />
            <meshBasicMaterial
              color={isDark ? '#B8C4FF' : '#FFFFFF'}
              transparent
              opacity={0.65}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
