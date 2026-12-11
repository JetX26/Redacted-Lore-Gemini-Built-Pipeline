import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CompiledShot, CompiledTimeline } from '../schema/timeline';
import { computeShotCameraState } from './CameraRig';
import { IllustratedScene25D } from './components/IllustratedScene25D';
import { ParallaxStage25D } from './components/ParallaxStage25D';
import { Overlay2DLayer } from './Overlay2DLayer';
import { Stage3D } from './Stage3D';
import { VfxLayer2D } from './VfxLayer';

export interface VerticalSliceCompositionProps {
  timeline: CompiledTimeline;
  [key: string]: unknown;
}

function findShotForFrame(shots: CompiledShot[], globalFrame: number): CompiledShot {
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (globalFrame >= s.startFrame && globalFrame < s.endFrame) {
      return s;
    }
  }
  return shots[shots.length - 1];
}

/**
 * Master Remotion composition rendering the compiled 10-shot vertical slice at 1080p30.
 * Audio is rendered muted (`--muted --gl=angle`) and mastered/muxed via FFmpeg 4-stem pipeline.
 */
export const VerticalSliceComposition: React.FC<VerticalSliceCompositionProps> = ({ timeline }) => {
  const globalFrame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  const shot = findShotForFrame(timeline.shots, globalFrame);
  const localFrame = Math.max(0, globalFrame - shot.startFrame);
  const camState = computeShotCameraState(shot, localFrame, fps);
  const headsetPublicPath = timeline.props.brass_headset?.publicPath ?? 'assets/brass_headset.png';

  const dissolveOpacity =
    shot.transitionIn === 'dissolve_6f' && localFrame < 6 ? Math.max(0, 1 - localFrame / 6) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: shot.stageState.skyHex[0] }}>
      {/* Layer 1-4: Live 24fps ParallaxStage25D OR IllustratedScene25D OR Procedural 3D Stage */}
      {shot.parallaxStage ? (
        <ParallaxStage25D
          shot={shot}
          localFrame={localFrame}
          globalFrame={globalFrame}
          fps={fps}
          width={width}
          height={height}
        />
      ) : shot.illustratedScene ? (
        <IllustratedScene25D
          shot={shot}
          localFrame={localFrame}
          globalFrame={globalFrame}
          fps={fps}
          width={width}
          height={height}
        />
      ) : (
        <Stage3D
          shot={shot}
          cast={timeline.cast}
          propsMap={timeline.props}
          camState={camState}
          localFrame={localFrame}
          globalFrame={globalFrame}
          fps={fps}
          width={width}
          height={height}
          headsetPublicPath={headsetPublicPath}
        />
      )}

      {/* Layer 5: Screen-Space Impact VFX (2D Starburst, 1f White Flash, Atmospheric Vignette) */}
      <VfxLayer2D shot={shot} localFrame={localFrame} width={width} height={height} />

      {/* Layer 6: Synchronous 3D->2D IntroCallouts & 2D Kinetic Documents */}
      <Overlay2DLayer
        shot={shot}
        cast={timeline.cast}
        camState={camState}
        localFrame={localFrame}
        globalFrame={globalFrame}
        fps={fps}
        width={width}
        height={height}
      />

      {/* Layer 7: 6-frame pastel dream dissolve veil when transitionIn === 'dissolve_6f' */}
      {dissolveOpacity > 0.001 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              shot.setId === 'mind_space'
                ? 'radial-gradient(circle at 50% 45%, #F6EEFF 0%, #DFD2F2 65%, #C5B3E6 100%)'
                : '#FFFFFF',
            opacity: dissolveOpacity,
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
};
