import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import type { CharacterRigSpec, PropAssetSpec } from '../schema/episode';
import type { CompiledShot } from '../schema/timeline';
import { CameraRig, type DeterministicCameraState } from './CameraRig';
import { Prop25D, usePreloadPropTextures } from './Prop25D';
import { evaluateShotPropState } from './propBehaviorEvaluator';
import { PuppetRig3D } from './PuppetRig3D';
import { MindSpace } from './sets/MindSpace';
import { OfficeCouncil } from './sets/OfficeCouncil';
import { OutdoorTerrain } from './sets/OutdoorTerrain';
import { StreetExterior } from './sets/StreetExterior';
import { UniversityDormLab } from './sets/UniversityDormLab';
import { VfxLayer3D } from './VfxLayer';

export interface Stage3DProps {
  shot: CompiledShot;
  cast: Record<string, CharacterRigSpec>;
  propsMap?: Record<string, PropAssetSpec>;
  camState: DeterministicCameraState;
  localFrame: number;
  globalFrame: number;
  fps: number;
  width: number;
  height: number;
  headsetPublicPath: string;
}

/**
 * <Stage3D />: Reusable 30 fps Living-World R3F stage rendering registered procedural 3D sets,
 * generic per-shot <Prop25D /> shadow-casting transparent props, <PuppetRig3D /> characters, and 3D VFX.
 */
export const Stage3D: React.FC<Stage3DProps> = ({
  shot,
  cast,
  propsMap = {},
  camState,
  localFrame,
  globalFrame,
  fps,
  width,
  height,
  headsetPublicPath,
}) => {
  // Preload all active shot Prop25D textures in the main Remotion React tree BEFORE <ThreeCanvas /> mounts
  const activePropPaths: string[] = [];
  if (shot.setId === 'university_dorm_lab' && headsetPublicPath) {
    activePropPaths.push(headsetPublicPath);
  }
  for (const sp of shot.shotProps ?? []) {
    const asset = propsMap[sp.propId];
    if (asset?.publicPath && !activePropPaths.includes(asset.publicPath)) {
      activePropPaths.push(asset.publicPath);
    }
  }
  usePreloadPropTextures(activePropPaths);

  // Pure 2D kinetic document shots (parchment, diploma, generic dossier/headline) bypass WebGL entirely
  if (shot.setKind === '2d_document') {
    return null;
  }

  return (
    <ThreeCanvas
      width={width}
      height={height}
      shadows="percentage"
      dpr={1}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{
        fov: camState.fov,
        near: 0.1,
        far: 100,
        position: [camState.pos.x, camState.pos.y, camState.pos.z],
      }}
    >
      <color attach="background" args={[shot.stageState.skyHex[0]]} />
      <CameraRig camState={camState} />

      {shot.setId === 'university_dorm_lab' && (
        <UniversityDormLab
          shot={shot}
          localFrame={localFrame}
          globalFrame={globalFrame}
          fps={fps}
          headsetPublicPath={headsetPublicPath}
        />
      )}
      {shot.setId === 'street_exterior' && (
        <StreetExterior shot={shot} localFrame={localFrame} globalFrame={globalFrame} fps={fps} />
      )}
      {shot.setId === 'office_council' && (
        <OfficeCouncil shot={shot} localFrame={localFrame} globalFrame={globalFrame} fps={fps} />
      )}
      {shot.setId === 'outdoor_terrain' && (
        <OutdoorTerrain shot={shot} localFrame={localFrame} globalFrame={globalFrame} fps={fps} />
      )}
      {shot.setId === 'mind_space' && (
        <MindSpace shot={shot} localFrame={localFrame} globalFrame={globalFrame} fps={fps} />
      )}

      {/* Generic per-shot <Prop25D /> props mounted into named Spatial Slots or actor hands */}
      {(shot.shotProps ?? []).map((sp) => {
        const asset = propsMap[sp.propId];
        if (!asset) return null;
        const evalState = evaluateShotPropState(sp, shot, cast, localFrame, globalFrame, fps);
        if (!evalState.visible) return null;
        const enableDarkRim = shot.backdropLuminance === 'dark' || Boolean(sp.rimGlow);
        const rimColorHex = sp.rimColorHex ?? sp.emissiveHex ?? '#CFE2FF';
        return (
          <group key={sp.id}>
            {/* Subtle local hero spotlight on dark stages so dark props stay crisp and readable */}
            {enableDarkRim && (
              <pointLight
                position={[evalState.pos.x, evalState.pos.y + 0.48, evalState.pos.z + 0.85]}
                intensity={0.95}
                distance={3.6}
                decay={1.8}
                color={rimColorHex}
              />
            )}
            <Prop25D
              publicPath={asset.publicPath}
              position={[evalState.pos.x, evalState.pos.y, evalState.pos.z]}
              rotation={evalState.rotation}
              width={asset.widthMeters * evalState.scale}
              height={asset.heightMeters * evalState.scale}
              glintProgress={evalState.glintProgress}
              emeraldGlow={evalState.emeraldGlow}
              darkStageRim={enableDarkRim}
              rimColorHex={rimColorHex}
            />
          </group>
        );
      })}

      {shot.actors.map((actor) => {
        const rigSpec = cast[actor.characterId];
        if (!rigSpec) return null;
        return (
          <PuppetRig3D
            key={actor.characterId}
            actor={actor}
            rigSpec={rigSpec}
            localFrame={localFrame}
            globalFrame={globalFrame}
            fps={fps}
          />
        );
      })}

      <VfxLayer3D events={shot.vfx} localFrame={localFrame} fps={fps} />
    </ThreeCanvas>
  );
};
