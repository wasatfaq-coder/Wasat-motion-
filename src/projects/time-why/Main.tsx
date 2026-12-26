import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {
  Scene01TwoWalks,
  Scene02MemoryCompression,
  Scene03SurveyEvidence,
  Scene04RoutineHypothesis,
  Scene05ClockVsMemory,
} from './scenes/TimeScenes';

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
