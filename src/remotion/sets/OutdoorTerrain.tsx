import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { ProceduralStageProps } from './StreetExterior';

/**
 * Reusable Procedural Stage Shell #4: `outdoor_terrain`
 * Muddy cliffside ridge, jagged dark coastal rocks, boulder slab (`desk_surface` at [1.55, 1.0, -0.45]),
 * muddy excavation patch (`floor_front` at [0.65, 0.44, 0.65]), stone trail arch (`doorway` at [-2.85, 0, -1.05]),
 * swaying pines, distant mountain silhouette, sweeping lighthouse beam, and storm rain.
 */
export const OutdoorTerrain: React.FC<ProceduralStageProps> = ({ shot, globalFrame, fps }) => {
  const st = shot.stageState;
  const globalSec = globalFrame / fps;
  const isStorm = shot.stateName === 'storm_night';
  const isDusk = shot.stateName === 'dusk_ridge';
  const isSnow = shot.stateName === 'snow_mountain' || st.weather === 'snow';

  const isVisible = (groupName: string) => {
    if (st.hiddenGroups.includes(groupName)) return false;
    return st.visibleGroups.length === 0 || st.visibleGroups.includes(groupName);
  };

  const windSway1 = Math.sin(globalSec * 2.2) * 0.085;
  const windSway2 = Math.sin(globalSec * 1.9 + 1.1) * 0.075;
  const beaconAngle = Math.sin(globalSec * 0.75) * 0.45;

  const rainDrops = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; speed: number; phase: number; len: number }> = [];
    for (let i = 0; i < 90; i++) {
      const s = (i + 1) * 89.17;
      arr.push({
        x: ((s * 2.03) % 12.0) - 6.0,
        y: (s * 1.29) % 5.4,
        z: -1.6 + (i % 4) * 1.05,
        speed: 6.1 + (i % 5) * 0.85,
        phase: s,
        len: 0.28 + (i % 3) * 0.09,
      });
    }
    return arr;
  }, []);

  const snowFlakes = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; speed: number; phase: number; r: number }> = [];
    for (let i = 0; i < 96; i++) {
      const s = (i + 1) * 73.19;
      arr.push({
        x: ((s * 2.11) % 12.6) - 6.3,
        y: (s * 1.41) % 5.6,
        z: -2.0 + (i % 5) * 0.95,
        speed: 0.95 + (i % 5) * 0.25,
        phase: s,
        r: 0.028 + (i % 3) * 0.014,
      });
    }
    return arr;
  }, []);

  return (
    <group>
      {/* Lighting */}
      <hemisphereLight args={[st.skyHex[0], '#273026', st.ambientIntensity]} />
      <directionalLight
        position={[-1.2, 3.4, 6.2]}
        intensity={isStorm ? 0.56 : isDusk ? 0.68 : 0.78}
        color={isStorm ? '#9AC0E6' : '#FFF4E0'}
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

      {/* Warm local hero pool light (e.g. storm lantern glow on storm_night) */}
      {st.lampIntensity > 0.05 && (
        <pointLight
          position={[0.35, 1.55, 0.55]}
          intensity={st.lampIntensity * (1.7 + 0.14 * Math.sin(globalSec * 11))}
          distance={7.8}
          decay={1.45}
          color="#FFD68A"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0008}
        />
      )}

      {/* Sky Backdrop + Distant Sea Horizon */}
      <mesh position={[0, 4.0, -6.5]}>
        <planeGeometry args={[28, 11]} />
        <meshBasicMaterial color={st.skyHex[0]} />
      </mesh>
      <mesh position={[0, 1.15, -6.45]}>
        <planeGeometry args={[28, 4.0]} />
        <meshBasicMaterial color={st.skyHex[1]} />
      </mesh>

      {/* Distant Mountain Peaks & Coastal Lighthouse Vista */}
      {isVisible('coastal_vista') && (
        <group position={[0, 0, -5.2]}>
          <mesh position={[-3.4, 1.5, 0]}>
            <coneGeometry args={[2.6, 3.6, 5]} />
            <meshStandardMaterial color={isSnow ? '#647C96' : isStorm ? '#1E2C3E' : '#4E6578'} flatShading roughness={0.95} />
          </mesh>
          <mesh position={[0.4, 1.85, -0.4]}>
            <coneGeometry args={[3.2, 4.2, 5]} />
            <meshStandardMaterial color={isSnow ? '#566E88' : isStorm ? '#192536' : '#455D70'} flatShading roughness={0.95} />
          </mesh>
          <mesh position={[3.8, 1.45, -0.2]}>
            <coneGeometry args={[2.7, 3.4, 5]} />
            <meshStandardMaterial color={isSnow ? '#6C849E' : isStorm ? '#213044' : '#566E80'} flatShading roughness={0.95} />
          </mesh>
          {isSnow && (
            <>
              <mesh position={[-3.4, 2.55, 0.05]}>
                <coneGeometry args={[1.05, 1.45, 5]} />
                <meshStandardMaterial color="#EBF3FA" flatShading roughness={0.92} />
              </mesh>
              <mesh position={[0.4, 3.05, -0.35]}>
                <coneGeometry args={[1.25, 1.75, 5]} />
                <meshStandardMaterial color="#F2F7FC" flatShading roughness={0.92} />
              </mesh>
              <mesh position={[3.8, 2.45, -0.15]}>
                <coneGeometry args={[1.05, 1.4, 5]} />
                <meshStandardMaterial color="#EBF3FA" flatShading roughness={0.92} />
              </mesh>
            </>
          )}

          {/* Coastal Lighthouse Silhouette + Sweeping Beam (hidden in snowy mountain camp) */}
          {!isSnow && (
            <group position={[2.85, 1.8, 0.55]}>
              <mesh position={[0, 0.72, 0]}>
                <cylinderGeometry args={[0.14, 0.24, 1.45, 7]} />
                <meshStandardMaterial color={isStorm ? '#8C97A6' : '#EFECE4'} flatShading />
              </mesh>
              <mesh position={[0, 1.54, 0]}>
                <sphereGeometry args={[0.16, 10, 8]} />
                <meshBasicMaterial color="#FFF3BE" />
              </mesh>
              <group position={[0, 1.54, 0.1]} rotation={[0, 0, beaconAngle]}>
                <mesh position={[-2.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <coneGeometry args={[0.72, 4.4, 12, 1, true]} />
                  <meshBasicMaterial
                    color="#FFF2B8"
                    transparent
                    opacity={isStorm ? 0.22 : 0.08}
                    blending={THREE.AdditiveBlending}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            </group>
          )}
        </group>
      )}

      {/* Muddy / Snowy Mountain Ridge Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.4]} receiveShadow>
        <planeGeometry args={[18, 11]} />
        <meshStandardMaterial color={isSnow ? '#B8C8D8' : isStorm ? '#363C38' : '#586E48'} flatShading roughness={0.95} />
      </mesh>
      {/* Muddy Excavation or Campfire Hearth Patch around `floor_front` ([0.65, 0.44, 0.65]) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.65, 0.012, 0.65]} receiveShadow>
        <circleGeometry args={[1.38, 16]} />
        <meshStandardMaterial color={isSnow ? '#564C44' : isStorm ? '#2E2620' : '#5C4735'} flatShading roughness={0.96} />
      </mesh>

      {/* Jagged Dark Coastal Rocks & Boulder Slab (`desk_surface` at [1.55, 1.0, -0.45]) */}
      {isVisible('cliff_rocks') && (
        <group>
          {/* Back cliff rock wall clusters */}
          {[
            [-3.9, 0.85, -2.5, 1.4],
            [-1.5, 0.95, -2.85, 1.55],
            [0.65, 0.82, -2.95, 1.45],
            [3.25, 1.05, -2.6, 1.65],
          ].map(([rx, ry, rz, rs], idx) => (
            <mesh key={idx} position={[rx, ry, rz]} rotation={[0.15 * idx, 0.6 * idx, 0.1]} castShadow receiveShadow>
              <dodecahedronGeometry args={[rs, 0]} />
              <meshStandardMaterial color={isStorm ? '#2E3642' : '#6C7378'} flatShading roughness={0.94} />
            </mesh>
          ))}
          {/* Flat weathered boulder table slab under `desk_surface` */}
          <mesh position={[1.55, 0.34, -0.45]} castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.68, 0.82]} />
            <meshStandardMaterial color={isStorm ? '#38404C' : '#737A80'} flatShading roughness={0.92} />
          </mesh>
          {/* Wind-bent swaying coastal pines */}
          <group position={[-2.1, 0, -2.2]} rotation={[0, 0, windSway1]}>
            <mesh position={[0, 0.65, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.14, 1.3, 6]} />
              <meshStandardMaterial color="#3F2D21" flatShading />
            </mesh>
            <mesh position={[0, 1.65, 0]} castShadow>
              <coneGeometry args={[0.72, 1.6, 6]} />
              <meshStandardMaterial color={isStorm ? '#1D332B' : '#356041'} flatShading />
            </mesh>
            <mesh position={[0, 2.35, 0]} castShadow>
              <coneGeometry args={[0.52, 1.2, 6]} />
              <meshStandardMaterial color={isStorm ? '#233D33' : '#3E724D'} flatShading />
            </mesh>
          </group>
          <group position={[2.45, 0, -2.15]} rotation={[0, 0, windSway2]}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.08, 0.13, 1.1, 6]} />
              <meshStandardMaterial color="#3F2D21" flatShading />
            </mesh>
            <mesh position={[0, 1.45, 0]} castShadow>
              <coneGeometry args={[0.66, 1.45, 6]} />
              <meshStandardMaterial color={isStorm ? '#1A2D26' : '#30573B'} flatShading />
            </mesh>
          </group>
        </group>
      )}

      {/* Stone Trail Checkpoint Arch (`doorway` slot at [-2.85, 0, -1.05]) */}
      {isVisible('trail_arch') && (
        <group position={[-2.85, 0, -1.35]}>
          <mesh position={[-0.78, 1.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.32, 2.5, 0.36]} />
            <meshStandardMaterial color={isStorm ? '#3F4754' : '#7B7F84'} flatShading roughness={0.94} />
          </mesh>
          <mesh position={[0.78, 1.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.32, 2.5, 0.36]} />
            <meshStandardMaterial color={isStorm ? '#3F4754' : '#7B7F84'} flatShading roughness={0.94} />
          </mesh>
          <mesh position={[0, 2.58, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.0, 0.34, 0.42]} />
            <meshStandardMaterial color={isStorm ? '#38404C' : '#71757A'} flatShading roughness={0.94} />
          </mesh>
        </group>
      )}

      {/* Wind-Driven Storm Rain or Falling Mountain Snow */}
      {st.weather === 'rain' && (
        <group>
          {rainDrops.map((r, idx) => {
            const py = 5.2 - ((r.y + globalSec * r.speed) % 5.4);
            const px = r.x - ((globalSec * r.speed * 0.34 + r.phase) % 1.4);
            return (
              <mesh key={idx} position={[px, py, r.z]} rotation={[0, 0, -0.32]}>
                <planeGeometry args={[0.016, r.len]} />
                <meshBasicMaterial color="#C0DCF8" transparent opacity={0.5} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {st.weather === 'snow' && (
        <group>
          {snowFlakes.map((s, idx) => {
            const py = 5.4 - ((s.y + globalSec * s.speed) % 5.6);
            const px = s.x + Math.sin(globalSec * 1.4 + s.phase) * 0.36;
            return (
              <mesh key={idx} position={[px, py, s.z]}>
                <circleGeometry args={[s.r, 8]} />
                <meshBasicMaterial color="#F4FAFF" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
};
