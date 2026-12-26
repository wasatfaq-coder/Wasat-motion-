import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {
  Scene01FrameProblem,
  Scene02HardwareInside,
  Scene03RasterGrid,
  Scene04ParallelLanes,
  Scene05ShadeLight,
  Scene06BufferOutput,
} from './scenes/GpuScenes';

export const GpuHowTimeline = timelineJson as unknown as Timeline;

const SCENES: SceneMap = {
  'scene-01': Scene01FrameProblem,
  'scene-02': Scene02HardwareInside,
  'scene-03': Scene03RasterGrid,
  'scene-04': Scene04ParallelLanes,
  'scene-05': Scene05ShadeLight,
  'scene-06': Scene06BufferOutput,
};

export const GpuHowSelected = (only: string[]) => selectScenes(GpuHowTimeline, SCENES, only);

export const GpuHowMain: React.FC<EpisodeProps> = (props) => (
  <Episode {...props} timeline={GpuHowTimeline} scenes={SCENES} />
);
