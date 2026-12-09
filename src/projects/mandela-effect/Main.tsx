import React from 'react';
import timelineJson from './data/timeline.json';
import {Timeline} from '../../lib/timeline';
import {Episode, EpisodeProps, SceneMap, selectScenes} from '../../components/Episode';
// Scenes of this topic are drawn with the Anatomy core: AnatomyStage + anatomyProjection from '../../lib/anatomy' (MASTER_PROMPT_FINAL §22).

// Topic «Эффект Манделы: почему мы помним то, чего не было?». Add scenes to SCENES as they are built (scene ids from the timeline).
export const MandelaEffectTimeline = timelineJson as Timeline;
const SCENES: SceneMap = {};

export const MandelaEffectSelected = (only: string[]) => selectScenes(MandelaEffectTimeline, SCENES, only);
export const MandelaEffectMain: React.FC<EpisodeProps> = (props) => <Episode {...props} timeline={MandelaEffectTimeline} scenes={SCENES} />;
