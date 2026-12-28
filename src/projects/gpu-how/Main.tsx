import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {Scene01FrameProblem} from './scenes/Scene01FrameProblem';
import {Scene02HardwareInside} from './scenes/Scene02HardwareInside';
import {Scene03MeshAssembly} from './scenes/Scene03MeshAssembly';
import {Scene04RasterGrid} from './scenes/Scene04RasterGrid';
import {Scene05ParallelLanes} from './scenes/Scene05ParallelLanes';
import {Scene06ShadeLight} from './scenes/Scene06ShadeLight';
import {Scene07BufferOutput} from './scenes/Scene07BufferOutput';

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
