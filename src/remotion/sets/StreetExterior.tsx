import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { CompiledShot } from '../../schema/timeline';

export interface ProceduralStageProps {
  shot: CompiledShot;
  localFrame: number;
  globalFrame: number;
  fps: number;
}

/**
 * Reusable Procedural Stage Shell #2: `street_exterior`
 * Cobblestone street, sidewalk curb, brick townhouses with lit windows, storefront archway doorway
 * (`doorway` slot at [-2.75, 0, -1.25]), newsstand crate (`desk_surface` at [1.85, 1.15, -0.6]),
 * flickering iron streetlamp, drifting clouds/moon, and live rain/dust particles.
 */
export const StreetExterior: React.FC<ProceduralStageProps> = ({ shot, globalFrame, fps }) => {
  const st = shot.stageState;
  const globalSec = globalFrame / fps;
  const isNight = shot.stateName === 'midnight_rain';
  const isDusk = shot.stateName === 'dusk_amber';

  const isVisible = (groupName: string) => {
    if (st.hiddenGroups.includes(groupName)) return false;
    return st.visibleGroups.length === 0 || st.visibleGroups.includes(groupName);
  };

  // Living World flickering gas/electric streetlamp
  const lampFlicker =
    0.92 +
    0.08 * Math.sin(globalSec * 9.3) +
    (Math.sin(globalSec * 27.1) > 0.86 ? -0.18 : 0);
  const effectiveLamp = st.lampIntensity * lampFlicker;

  const rainDrops = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; speed: number; phase: number; len: number }> = [];
    for (let i = 0; i < 84; i++) {
      const s = (i + 1) * 97.31;
      arr.push({
        x: ((s * 1.91) % 11.4) - 5.7,
        y: (s * 1.17) % 5.2,
        z: -1.8 + (i % 4) * 1.15,
        speed: 5.2 + (i % 5) * 0.9,
        phase: s,
        len: 0.24 + (i % 3) * 0.08,
      });
    }
    return arr;
  }, []);

  const cloudX = ((globalSec * 0.14 + 2.0) % 10.0) - 5.0;

  return (
    <group>
      {/* Lighting */}
      <hemisphereLight args={[st.skyHex[0], '#252B36', st.ambientIntensity]} />
      <directionalLight
        position={[-1.4, 3.4, 6.4]}
        intensity={isNight ? 0.52 : isDusk ? 0.65 : 0.78}
        color={isNight ? '#8FB4DC' : '#FFF4E2'}
      />
      <directionalLight
        position={[st.keyLightPos[0], st.keyLightPos[1], st.keyLightPos[2]]}
        intensity={st.keyLightIntensity}
        color={st.keyLightHex}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0005}
      />

      {/* Flickering Iron Streetlamp Point Light */}
      {effectiveLamp > 0.05 && (
        <pointLight
          position={[-0.7, 3.15, -1.0]}
          intensity={effectiveLamp * 2.2}
          distance={10.5}
          decay={1.45}
          color="#FFD68A"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0008}
        />
      )}

      {/* Distant Sky Backdrop Gradient + Moon / Drifting Clouds */}
      <mesh position={[0, 3.8, -5.8]}>
        <planeGeometry args={[24, 10]} />
        <meshBasicMaterial color={st.skyHex[0]} />
      </mesh>
      <mesh position={[0, 1.2, -5.75]}>
        <planeGeometry args={[24, 4.2]} />
        <meshBasicMaterial color={st.skyHex[1]} />
      </mesh>
      {isNight && (
        <mesh position={[3.2, 4.35, -5.5]}>
          <circleGeometry args={[0.42, 20]} />
          <meshBasicMaterial color="#EBF3FF" />
        </mesh>
      )}
      <group position={[cloudX, 4.15, -5.3]}>
        <mesh>
          <circleGeometry args={[0.62, 14]} />
          <meshBasicMaterial color={isNight ? '#263650' : '#F4F7FA'} transparent opacity={0.65} />
        </mesh>
        <mesh position={[0.62, -0.08, 0]}>
          <circleGeometry args={[0.48, 14]} />
          <meshBasicMaterial color={isNight ? '#263650' : '#F4F7FA'} transparent opacity={0.65} />
        </mesh>
        <mesh position={[-0.58, -0.1, 0]}>
          <circleGeometry args={[0.45, 14]} />
          <meshBasicMaterial color={isNight ? '#263650' : '#F4F7FA'} transparent opacity={0.65} />
        </mesh>
      </group>

      {/* Cobblestone Roadway + Sidewalk + Curb */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.2]} receiveShadow>
        <planeGeometry args={[18, 9]} />
        <meshStandardMaterial color={isNight ? '#2C3340' : '#5E646E'} roughness={isNight ? 0.45 : 0.88} flatShading />
      </mesh>
      {/* Subtle cobblestone horizontal joint strips & wet puddles */}
      {[-0.2, 0.45, 1.1, 1.75, 2.4].map((rz, idx) => (
        <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, rz]}>
          <planeGeometry args={[16, 0.035]} />
          <meshBasicMaterial color={isNight ? '#1E242E' : '#4A5059'} />
        </mesh>
      ))}
      {isNight && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.65, 0.006, 0.65]}>
            <circleGeometry args={[1.05, 18]} />
            <meshBasicMaterial color="#6D7D94" transparent opacity={0.22} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.3, 0.006, 1.15]}>
            <circleGeometry args={[0.72, 16]} />
            <meshBasicMaterial color="#6D7D94" transparent opacity={0.18} />
          </mesh>
        </>
      )}

      {/* Raised Sidewalk & Stone Curb */}
      <mesh position={[0, 0.04, -1.65]} receiveShadow>
        <boxGeometry args={[18, 0.08, 2.5]} />
        <meshStandardMaterial color={isNight ? '#424A59' : '#858B94'} flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.045, -0.38]} receiveShadow castShadow>
        <boxGeometry args={[18, 0.09, 0.14]} />
        <meshStandardMaterial color={isNight ? '#586274' : '#9CA3AD'} flatShading roughness={0.82} />
      </mesh>

      {/* Brick Townhouse Street Facade (Background wall at z = -2.6) */}
      {isVisible('skyline_facade') && (
        <group position={[0, 0, -2.65]}>
          {/* Left Brownstone */}
          <mesh position={[-3.3, 2.8, 0]} receiveShadow castShadow>
            <boxGeometry args={[4.4, 5.6, 0.4]} />
            <meshStandardMaterial color={isNight ? '#393E4A' : '#8F5D4E'} flatShading roughness={0.92} />
          </mesh>
          {/* Center Brick Building */}
          <mesh position={[0.45, 3.05, -0.08]} receiveShadow castShadow>
            <boxGeometry args={[3.8, 6.1, 0.4]} />
            <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.92} />
          </mesh>
          {/* Right Slate Building */}
          <mesh position={[3.95, 2.75, 0.04]} receiveShadow castShadow>
            <boxGeometry args={[3.8, 5.5, 0.4]} />
            <meshStandardMaterial color={isNight ? '#343D4B' : '#7E7A70'} flatShading roughness={0.92} />
          </mesh>
          {/* Cornice trims */}
          <mesh position={[0.45, 4.15, 0.18]} castShadow>
            <boxGeometry args={[12.5, 0.22, 0.24]} />
            <meshStandardMaterial color={isNight ? '#242934' : '#584E46'} flatShading roughness={0.88} />
          </mesh>

          {/* Warm Lit Upper & Shop Windows */}
          {[
            [-0.45, 2.35, 0.14, 0.85, 1.2],
            [1.15, 2.35, 0.14, 0.85, 1.2],
            [2.45, 2.15, 0.25, 1.35, 1.35],
            [4.35, 2.35, 0.25, 0.85, 1.2],
          ].map(([wx, wy, wz, ww, wh], idx) => (
            <group key={idx} position={[wx, wy, wz]}>
              <mesh>
                <planeGeometry args={[ww + 0.14, wh + 0.14]} />
                <meshStandardMaterial color="#252930" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0, 0.01]}>
                <planeGeometry args={[ww, wh]} />
                <meshBasicMaterial color={isNight ? (idx % 2 === 0 ? '#F2C97D' : '#324863') : '#A8CBE0'} />
              </mesh>
              <mesh position={[0, 0, 0.02]}>
                <boxGeometry args={[0.04, wh, 0.03]} />
                <meshStandardMaterial color="#252930" />
              </mesh>
              <mesh position={[0, 0, 0.02]}>
                <boxGeometry args={[ww, 0.04, 0.03]} />
                <meshStandardMaterial color="#252930" />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Storefront Archway Doorway (`doorway` slot at [-2.75, 0, -1.25]) */}
      {isVisible('archway_door') && (
        <group position={[-2.75, 0, -2.42]}>
          <mesh position={[0, 1.38, 0.02]}>
            <planeGeometry args={[1.42, 2.74]} />
            <meshBasicMaterial color={isNight ? '#28231D' : '#4E443B'} />
          </mesh>
          {/* Warm interior doorway glow strip */}
          <mesh position={[0.18, 1.38, 0.03]}>
            <planeGeometry args={[0.55, 2.55]} />
            <meshBasicMaterial color={isNight ? '#E8B868' : '#D8C298'} transparent opacity={isNight ? 0.55 : 0.35} />
          </mesh>
          {/* Stone Archway Pillars & Header */}
          <mesh position={[-0.78, 1.38, 0.12]} castShadow>
            <boxGeometry args={[0.22, 2.84, 0.24]} />
            <meshStandardMaterial color={isNight ? '#4D5563' : '#8E887E'} flatShading roughness={0.88} />
          </mesh>
          <mesh position={[0.78, 1.38, 0.12]} castShadow>
            <boxGeometry args={[0.22, 2.84, 0.24]} />
            <meshStandardMaterial color={isNight ? '#4D5563' : '#8E887E'} flatShading roughness={0.88} />
          </mesh>
          <mesh position={[0, 2.84, 0.14]} castShadow>
            <boxGeometry args={[1.82, 0.26, 0.28]} />
            <meshStandardMaterial color={isNight ? '#4D5563' : '#8E887E'} flatShading roughness={0.88} />
          </mesh>
        </group>
      )}

      {/* Flickering Cast-Iron Streetlamp (`street_lamp`) */}
      {isVisible('street_lamp') && (
        <group position={[-0.7, 0, -1.25]}>
          <mesh position={[0, 0.32, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.18, 0.64, 8]} />
            <meshStandardMaterial color="#232830" metalness={0.4} roughness={0.6} flatShading />
          </mesh>
          <mesh position={[0, 1.85, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.08, 2.8, 8]} />
            <meshStandardMaterial color="#252B33" metalness={0.4} roughness={0.55} flatShading />
          </mesh>
          {/* Lantern Cage */}
          <mesh position={[0, 3.32, 0]}>
            <cylinderGeometry args={[0.2, 0.14, 0.36, 6]} />
            <meshBasicMaterial color={effectiveLamp > 0.2 ? '#FFF3C4' : '#8894A4'} />
          </mesh>
          <mesh position={[0, 3.55, 0]} castShadow>
            <coneGeometry args={[0.26, 0.2, 6]} />
            <meshStandardMaterial color="#1F242B" flatShading />
          </mesh>
          {/* Volumetric Lamp Light Cone */}
          {effectiveLamp > 0.25 && (
            <mesh position={[0, 1.75, 0.08]}>
              <coneGeometry args={[1.45, 3.2, 16, 1, true]} />
              <meshBasicMaterial
                color="#FFE5A0"
                transparent
                opacity={0.11 * lampFlicker}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      )}

      {/* Street Wooden Crate / Newsstand Surface (`desk_surface` at [1.85, 1.15, -0.6]) */}
      {isVisible('newsstand_crate') && (
        <group position={[1.85, 0, -0.6]}>
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.1, 0.88, 0.78]} />
            <meshStandardMaterial color={isNight ? '#4F3C2C' : '#7A5B3E'} flatShading roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.44, 0.4]}>
            <planeGeometry args={[0.96, 0.05]} />
            <meshStandardMaterial color="#3B2B1E" roughness={0.95} />
          </mesh>
        </group>
      )}

      {/* Living World Weather: Slanted Rain Streaks / Dust Motes */}
      {st.weather === 'rain' && (
        <group>
          {rainDrops.map((r, idx) => {
            const py = 5.0 - ((r.y + globalSec * r.speed) % 5.2);
            const px = r.x - ((globalSec * r.speed * 0.18 + r.phase) % 0.9);
            return (
              <mesh key={idx} position={[px, py, r.z]} rotation={[0, 0, -0.18]}>
                <planeGeometry args={[0.015, r.len]} />
                <meshBasicMaterial color="#BBD7F5" transparent opacity={0.48} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
};
