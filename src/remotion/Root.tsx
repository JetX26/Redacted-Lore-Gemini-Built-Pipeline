import React from 'react';
import { Composition } from 'remotion';
import type { CompiledTimeline } from '../schema/timeline';
import compiledTimelineJson from '../../episodes/vertical-slice/compiled_timeline.json';
import { GpuBenchmarkScene } from './benchmark/GpuBenchmarkScene';
import { VerticalSliceComposition } from './VerticalSliceComposition';

const DEFAULT_FPS = 30;
const defaultTimeline = compiledTimelineJson as unknown as CompiledTimeline;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="VerticalSlice"
        component={VerticalSliceComposition}
        durationInFrames={defaultTimeline.totalFrames}
        fps={defaultTimeline.fps ?? DEFAULT_FPS}
        width={defaultTimeline.width}
        height={defaultTimeline.height}
        defaultProps={{ timeline: defaultTimeline }}
        calculateMetadata={({ props }) => {
          const tl = props.timeline ?? defaultTimeline;
          return {
            durationInFrames: tl.totalFrames,
            fps: tl.fps,
            width: tl.width,
            height: tl.height,
          };
        }}
      />
      <Composition
        id="GpuBenchmark"
        component={GpuBenchmarkScene}
        durationInFrames={120}
        fps={DEFAULT_FPS}
        width={1920}
        height={1080}
      />
    </>
  );
};
