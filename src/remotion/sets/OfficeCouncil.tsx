import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ProceduralStageProps } from './StreetExterior';

/**
 * Generates a crisp high-contrast procedural CanvasTexture for the Harbor Wall Map
 * mounted on the council chamber back wall (`wall_focus` slot).
 */
function createHarborMapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Aged nautical parchment map base
    ctx.fillStyle = '#E8D9B5';
    ctx.fillRect(0, 0, 1024, 512);

    // Coastal sea bay in muted slate teal
    ctx.fillStyle = '#89AAB8';
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.bezierCurveTo(220, 250, 380, 340, 560, 295);
    ctx.bezierCurveTo(730, 255, 860, 330, 1024, 270);
    ctx.lineTo(1024, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    // Coastline ink contour
    ctx.strokeStyle = '#3C3228';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.bezierCurveTo(220, 250, 380, 340, 560, 295);
    ctx.bezierCurveTo(730, 255, 860, 330, 1024, 270);
    ctx.stroke();

    // Dotted harbor shipping routes + crimson vault marker X
    ctx.strokeStyle = '#B83430';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.moveTo(190, 360);
    ctx.quadraticCurveTo(460, 415, 760, 255);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red X target at harbor cliff ridge
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(738, 232);
    ctx.lineTo(784, 278);
    ctx.moveTo(784, 232);
    ctx.lineTo(738, 278);
    ctx.stroke();

    // Compass rose (left)
    ctx.strokeStyle = '#3C3228';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(170, 150, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(170, 74);
    ctx.lineTo(170, 226);
    ctx.moveTo(94, 150);
    ctx.lineTo(246, 150);
    ctx.stroke();

    // Crisp title cartouche
    ctx.fillStyle = '#2E261E';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText('HARBOR DISTRICT & CLIFFS', 330, 118);

    // Ornate double map border
    ctx.strokeStyle = '#5C432A';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, 984, 472);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reusable Procedural Stage Shell #3: `office_council`
 * Wood-paneled council chamber / executive office with polished oak conference table
 * (`desk_surface` at [0.05, 1.24, 0.42]), framed Harbor Wall Map (`wall_focus` at [0.05, 2.25, -2.3]),
 * double council doorway (`doorway` at [-2.85, 0, -1.45]), arched window, and brass lamp.
 */
export const OfficeCouncil: React.FC<ProceduralStageProps> = ({ shot, globalFrame, fps }) => {
  const st = shot.stageState;
  const globalSec = globalFrame / fps;
  const isNight = shot.stateName === 'council_night' || shot.stateName === 'aftermath_smoke';

  const mapTex = useMemo(() => createHarborMapTexture(), []);
  useEffect(() => () => mapTex.dispose(), [mapTex]);

  const isVisible = (groupName: string) => {
    if (st.hiddenGroups.includes(groupName)) return false;
    return st.visibleGroups.length === 0 || st.visibleGroups.includes(groupName);
  };

  const lampFlicker = 0.95 + 0.05 * Math.sin(globalSec * 8.2);
  const dustParticles = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; phase: number; r: number }> = [];
    for (let i = 0; i < 42; i++) {
      const s = (i + 1) * 113.7;
      arr.push({
        x: ((s * 1.43) % 8.4) - 4.2,
        y: 0.4 + ((s * 2.11) % 3.2),
        z: -1.6 + (i % 3) * 1.15,
        phase: s,
        r: 0.014 + (i % 3) * 0.006,
      });
    }
    return arr;
  }, []);

  return (
    <group>
      {/* Lighting */}
      <hemisphereLight args={[st.skyHex[0], '#473628', st.ambientIntensity]} />
      <directionalLight
        position={[-1.2, 3.2, 6.2]}
        intensity={isNight ? 0.56 : 0.72}
        color={isNight ? '#C2D4EC' : '#FFF4E4'}
      />
      <directionalLight
        position={[st.keyLightPos[0], st.keyLightPos[1], st.keyLightPos[2]]}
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

      {/* Brass Council Table Lamp Point Light */}
      {st.lampIntensity > 0.05 && (
        <pointLight
          position={[1.45, 1.52, 0.35]}
          intensity={st.lampIntensity * lampFlicker * 1.6}
          distance={8.5}
          decay={1.5}
          color="#FFD892"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0008}
        />
      )}

      {/* Parquet Hardwood Floor + Woven Navy Council Rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 12]} />
        <meshStandardMaterial color={isNight ? '#423125' : '#6F523C'} flatShading roughness={0.86} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0.2]} receiveShadow>
        <planeGeometry args={[6.4, 3.1]} />
        <meshStandardMaterial color={isNight ? '#24344D' : '#355075'} flatShading roughness={0.94} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0.2]} receiveShadow>
        <planeGeometry args={[5.9, 2.65]} />
        <meshStandardMaterial color={isNight ? '#2B3E5C' : '#3F5E88'} flatShading roughness={0.94} />
      </mesh>

      {/* Paneled Chamber Walls + Wainscoting */}
      <mesh position={[0, 2.8, -2.55]} receiveShadow>
        <planeGeometry args={[16, 6]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.65, -2.5]} receiveShadow>
        <boxGeometry args={[16, 1.3, 0.07]} />
        <meshStandardMaterial color="#4D3322" flatShading roughness={0.88} />
      </mesh>
      <mesh position={[0, 1.32, -2.46]} castShadow receiveShadow>
        <boxGeometry args={[16, 0.1, 0.12]} />
        <meshStandardMaterial color="#3A2518" flatShading roughness={0.86} />
      </mesh>
      {/* Pilasters framing the back wall */}
      {[-4.2, -1.65, 1.85, 4.4].map((px, idx) => (
        <mesh key={idx} position={[px, 2.2, -2.46]} castShadow receiveShadow>
          <boxGeometry args={[0.22, 4.4, 0.14]} />
          <meshStandardMaterial color="#462F1F" flatShading roughness={0.88} />
        </mesh>
      ))}
      <mesh position={[-5.4, 2.8, 0.5]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[9, 6]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.94} />
      </mesh>
      <mesh position={[5.4, 2.8, 0.5]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[9, 6]} />
        <meshStandardMaterial color={st.wallTintHex} flatShading roughness={0.94} />
      </mesh>

      {/* Double Council Chamber Doorway (`doorway` slot at [-2.85, 0, -1.45]) */}
      {isVisible('council_door') && (
        <group position={[-2.95, 0, -2.42]}>
          <mesh position={[0, 1.45, 0]}>
            <planeGeometry args={[1.5, 2.85]} />
            <meshBasicMaterial color={isNight ? '#2B2F3B' : '#E7D8B8'} />
          </mesh>
          <mesh position={[-0.82, 1.45, 0.08]} castShadow>
            <boxGeometry args={[0.16, 2.95, 0.16]} />
            <meshStandardMaterial color="#362317" flatShading />
          </mesh>
          <mesh position={[0.82, 1.45, 0.08]} castShadow>
            <boxGeometry args={[0.16, 2.95, 0.16]} />
            <meshStandardMaterial color="#362317" flatShading />
          </mesh>
          <mesh position={[0, 2.92, 0.1]} castShadow>
            <boxGeometry args={[1.82, 0.18, 0.2]} />
            <meshStandardMaterial color="#362317" flatShading />
          </mesh>
          {/* Partially ajar mahogany door leaf */}
          <group position={[-0.72, 1.42, 0.06]} rotation={[0, 0.48, 0]}>
            <mesh position={[0.42, 0, 0]} castShadow>
              <boxGeometry args={[0.85, 2.8, 0.07]} />
              <meshStandardMaterial color="#5A3A25" flatShading roughness={0.86} />
            </mesh>
            <mesh position={[0.72, -0.08, 0.05]}>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshStandardMaterial color="#DFB14B" metalness={0.4} roughness={0.4} />
            </mesh>
          </group>
        </group>
      )}

      {/* Large Framed Harbor Wall Map (`wall_focus` slot at [0.05, 2.25, -2.3]) */}
      {isVisible('wall_map') && (
        <group position={[0.05, 2.38, -2.42]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[3.05, 1.62, 0.08]} />
            <meshStandardMaterial color="#422B1C" flatShading roughness={0.84} />
          </mesh>
          <mesh position={[0, 0, 0.045]}>
            <planeGeometry args={[2.86, 1.44]} />
            <meshStandardMaterial map={mapTex} roughness={0.88} />
          </mesh>
        </group>
      )}

      {/* Tall Arched Council Window (`window_vista` at [2.75, 2.2, -2.3]) */}
      {isVisible('council_window') && (
        <group position={[3.05, 2.35, -2.42]}>
          <mesh>
            <planeGeometry args={[1.7, 2.05]} />
            <meshBasicMaterial color={isNight ? '#15243C' : '#9DC8E8'} />
          </mesh>
          {/* Window mullions */}
          <mesh position={[0, 0, 0.03]}>
            <boxGeometry args={[0.06, 2.05, 0.06]} />
            <meshStandardMaterial color="#3A261A" />
          </mesh>
          <mesh position={[0, 0.1, 0.03]}>
            <boxGeometry args={[1.7, 0.06, 0.06]} />
            <meshStandardMaterial color="#3A261A" />
          </mesh>
          {/* Frame border */}
          <mesh position={[0, 1.06, 0.05]}>
            <boxGeometry args={[1.88, 0.12, 0.12]} />
            <meshStandardMaterial color="#3A261A" flatShading />
          </mesh>
          <mesh position={[0, -1.06, 0.05]}>
            <boxGeometry args={[1.92, 0.14, 0.16]} />
            <meshStandardMaterial color="#3A261A" flatShading />
          </mesh>
        </group>
      )}

      {/* Polished Oak Council Conference Table (`desk_surface` at [0.05, 1.24, 0.42]) */}
      {isVisible('council_table') && (
        <group position={[0.05, 0, 0.42]}>
          {/* Table top height = 0.84 so props mounted at y=1.24 sit cleanly on top without clipping */}
          <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.4, 0.1, 1.05]} />
            <meshStandardMaterial color="#5E3C26" flatShading roughness={0.74} />
          </mesh>
          {/* Heavy turned council pedestals */}
          <mesh position={[-1.25, 0.4, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.78, 0.72]} />
            <meshStandardMaterial color="#442B1B" flatShading roughness={0.86} />
          </mesh>
          <mesh position={[1.25, 0.4, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.78, 0.72]} />
            <meshStandardMaterial color="#442B1B" flatShading roughness={0.86} />
          </mesh>
          {/* Brass Desk Lamp on right corner */}
          <group position={[1.38, 0.87, -0.18]}>
            <mesh position={[0, 0.03, 0]} castShadow>
              <cylinderGeometry args={[0.11, 0.14, 0.06, 10]} />
              <meshStandardMaterial color="#CFA042" metalness={0.4} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.22, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.36, 8]} />
              <meshStandardMaterial color="#CFA042" metalness={0.4} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.22, 0.16, 8]} />
              <meshStandardMaterial color="#2C6B50" emissive="#2C6B50" emissiveIntensity={0.3} flatShading />
            </mesh>
          </group>
        </group>
      )}

      {/* Atmospheric Particles (dust motes or aftermath smoke ash) */}
      {st.weather !== 'none' && (
        <group>
          {dustParticles.map((p, idx) => {
            const px = p.x + Math.sin(globalSec * 0.6 + p.phase) * 0.25;
            const py =
              st.weather === 'ash'
                ? 3.8 - ((p.y + globalSec * 0.32) % 3.4)
                : p.y + Math.cos(globalSec * 0.5 + p.phase) * 0.14;
            return (
              <mesh key={idx} position={[px, py, p.z]}>
                <sphereGeometry args={[p.r, 5, 5]} />
                <meshBasicMaterial
                  color={st.weather === 'ash' ? '#C9D0D8' : '#FFF0CE'}
                  transparent
                  opacity={st.weather === 'ash' ? 0.55 : 0.45}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
};
