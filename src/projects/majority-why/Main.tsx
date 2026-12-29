import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
import {Scene01ForkQuestion} from './scenes/Scene01ForkQuestion';
import {Scene02InfoConformity} from './scenes/Scene02InfoConformity';
import {Scene03NormConformity} from './scenes/Scene03NormConformity';
import {Scene04MotiveContrast} from './scenes/Scene04MotiveContrast';
import {Scene05IndependentChoice} from './scenes/Scene05IndependentChoice';

export const MajorityWhyTimeline = timelineJson as unknown as Timeline;

const SCENES: SceneMap = {
  'scene-01': Scene01ForkQuestion,
  'scene-02': Scene02InfoConformity,
  'scene-03': Scene03NormConformity,
  'scene-04': Scene04MotiveContrast,
  'scene-05': Scene05IndependentChoice,
};

export const MajorityWhySelected = (only: string[]) => selectScenes(MajorityWhyTimeline, SCENES, only);

export const MajorityWhyMain: React.FC<EpisodeProps> = (props) => (
  <Episode {...props} timeline={MajorityWhyTimeline} scenes={SCENES} />
);
