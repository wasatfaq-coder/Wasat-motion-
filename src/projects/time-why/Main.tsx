import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {Scene01TwoWalks} from './scenes/Scene01TwoWalks';
import {Scene02MemoryCompression} from './scenes/Scene02MemoryCompression';
import {Scene03SurveyEvidence} from './scenes/Scene03SurveyEvidence';
import {Scene04RoutineHypothesis} from './scenes/Scene04RoutineHypothesis';
import {Scene05ClockVsMemory} from './scenes/Scene05ClockVsMemory';

export const TimeWhyTimeline = timelineJson as unknown as Timeline;

const SCENES: SceneMap = {
  'scene-01': Scene01TwoWalks,
  'scene-02': Scene02MemoryCompression,
  'scene-03': Scene03SurveyEvidence,
  'scene-04': Scene04RoutineHypothesis,
  'scene-05': Scene05ClockVsMemory,
};

export const TimeWhySelected = (only: string[]) => selectScenes(TimeWhyTimeline, SCENES, only);

export const TimeWhyMain: React.FC<EpisodeProps> = (props) => (
  <Episode {...props} timeline={TimeWhyTimeline} scenes={SCENES} />
);
