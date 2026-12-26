import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {
  Scene01FrameProblem,
  Scene02HardwareInside,
  Scene03MeshAssembly,
  Scene04RasterGrid,
  Scene05ParallelLanes,
  Scene06ShadeLight,
  Scene07BufferOutput,
} from './scenes/GpuScenes';

export const GpuHowTimeline = timelineJson as unknown as Timeline;

const SCENES: SceneMap = {
  'scene-01': Scene01FrameProblem,
  'scene-02': Scene02HardwareInside,
  'scene-03': Scene03MeshAssembly,
  'scene-04': Scene04RasterGrid,
  'scene-05': Scene05ParallelLanes,
  'scene-06': Scene06ShadeLight,
  'scene-07': Scene07BufferOutput,
};

export const GpuHowSelected = (only: string[]) => selectScenes(GpuHowTimeline, SCENES, only);

export const GpuHowMain: React.FC<EpisodeProps> = (props) => (
  <Episode {...props} timeline={GpuHowTimeline} scenes={SCENES} />
);
