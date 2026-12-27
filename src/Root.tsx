import React from 'react';
import {Composition} from 'remotion';
import {FORMAT} from './theme/format';
import {ActionStudy as ClaudeHowStudy, studyFrames as ClaudeHowStudyFrames} from './projects/claude-how/ActionStudy';
import {ClaudeHowMain, ClaudeHowSelected} from './projects/claude-how/Main';
import {ClaudeHowCover} from './projects/claude-how/Cover';
import {Scene05Attention, scene05Frames} from './projects/claude-how/scenes/Scene05Attention';
import {ActionStudy as TimeWhyStudy, studyFrames as TimeWhyStudyFrames} from './projects/time-why/ActionStudy';
import {TimeWhyMain, TimeWhySelected} from './projects/time-why/Main';
import {TimeWhyCover} from './projects/time-why/Cover';
import {ActionStudy as MajorityWhyStudy, studyFrames as MajorityWhyStudyFrames} from './projects/majority-why/ActionStudy';
import {MajorityWhyMain, MajorityWhySelected} from './projects/majority-why/Main';
import {MajorityWhyCover} from './projects/majority-why/Cover';
import {ActionStudy as GpuHowStudy, studyFrames as GpuHowStudyFrames} from './projects/gpu-how/ActionStudy';
import {GpuHowMain, GpuHowSelected} from './projects/gpu-how/Main';
import {GpuHowCover} from './projects/gpu-how/Cover';
import {episodeSchema} from './components/Episode';
import {AnatomyStyleSample} from './samples/AnatomyStyleSample';
import {AnatomyKitSample} from './samples/AnatomyKitSample';
import {KIT_PAGES, UniversalKitSample} from './samples/UniversalKitSample';
import {AnatomyCoverSample} from './samples/AnatomyCoverSample';
import {DELIVERY_PAGES, DeliverySample} from './samples/DeliverySample';
import {KETTLE_FRAMES, KettleSketch} from './samples/KettleSketch';
import {anatomyCoverSchema} from './components/AnatomyCover';
import {AnatomyCastSample, AnatomyCharacterSample, AnatomyGaitSample} from './samples/AnatomyCharacterSample';


import {ArtStudy, artFrames} from './samples/craft/ArtStudy';
import {SwitchStudy, switchFrames} from './samples/craft/SwitchStudy';
import {CrankStudy, crankFrames} from './samples/craft/CrankStudy';
import {Dispatch, DISPATCH_SECONDS} from './samples/craft/Dispatch';
import {FoundersPilot, PILOT_SECONDS} from './samples/gpu-fe/Founders';
import {GpuFull, GPU_FEATURE_SECONDS} from './samples/gpu-feature/GpuFull';
import {GpuMute, MUTE_SECONDS} from './samples/gpu-feature/GpuMute';
import {GpuEvent, GpuVertical, GpuCausalHandoff, EVENT_SECONDS, CAUSAL_DEMO_SECONDS} from './samples/gpu-event/GpuEvent';
import {GpuRebuilt, REBUILT_SECONDS} from './samples/gpu-event/GpuRebuilt';
import {GpuLighthouse, LIGHTHOUSE_SECONDS} from './samples/gpu-lighthouse/GpuLighthouse';
import {AnatomyStorySeriesSample, ANATOMY_STORY_SERIES_SECONDS} from './samples/AnatomyStorySeriesSample';
import {AnatomyFacelessGripSample} from './samples/AnatomyFacelessGripSample';
import {AnatomyPickCarryPlaceSample, AnatomyPickCarryPlaceDetailSample, ANATOMY_PICK_CARRY_SECONDS} from './samples/AnatomyPickCarryPlaceSample';
import {AnatomySemanticTransitionSample, ANATOMY_SEMANTIC_SECONDS} from './samples/AnatomySemanticTransitionSample';
import {AnatomyExplanationProductionSample,ANATOMY_EXPLANATION_FRAMES,AnatomyMemoryStreetSample,routeScore} from './samples/AnatomyExplanationProductionSample';

import {SignalStudy, signalFrames} from './samples/craft/SignalStudy';
import {TimeStudy} from './samples/craft/TimeStudy';
import {timeFrames} from './samples/craft/TimeScore';
import {MajorityStudy, majorityFrames} from './samples/craft/MajorityStudy';
import {CutawayStudy, cutawayFrames} from './samples/craft/CutawayStudy';
import {CascadeStudy, cascadeFrames} from './samples/craft/CascadeStudy';
import {ActorMechanismStudy, actorMechanismFrames} from './samples/craft/ActorMechanismStudy';
import {AiMechanismsShowcase, aiMechanismsFrames} from './samples/craft/AiMechanismsSample';

export const RemotionRoot: React.FC = () => (
  <>
  {/* the kit showcase and samples (MASTER_PROMPT_FINAL v3.0, «Набор и витрина») */}
  <Composition id="AnatomyStyle" component={AnatomyStyleSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={240} />
  <Composition id="AnatomyKit" component={AnatomyKitSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={240} />
  <Composition id="AnatomyUniversal" component={UniversalKitSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={KIT_PAGES.length} />
  <Composition id="AnatomyDelivery" component={DeliverySample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={DELIVERY_PAGES} />
  <Composition id="KettleSketch" component={KettleSketch} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={KETTLE_FRAMES} />
  <Composition id="AnatomyCharacter" component={AnatomyCharacterSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={420} />
  <Composition id="AnatomyGait" component={AnatomyGaitSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={300} />
  <Composition id="AnatomyCoverSample" component={AnatomyCoverSample} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="AnatomyCast" component={AnatomyCastSample} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} />
  <Composition id="AnatomyArtStudy" component={ArtStudy} {...FORMAT} durationInFrames={artFrames} />
  <Composition id="AnatomySwitchStudy" component={SwitchStudy} {...FORMAT} durationInFrames={switchFrames} />
  <Composition id="AnatomyCrankStudy" component={CrankStudy} {...FORMAT} durationInFrames={crankFrames} />
  <Composition id="AnatomyMechanismCraft" component={Dispatch} {...FORMAT} durationInFrames={DISPATCH_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyFoundersGpuPilot" component={FoundersPilot} {...FORMAT} durationInFrames={PILOT_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyGpuFull" component={GpuFull} {...FORMAT} durationInFrames={Math.round(GPU_FEATURE_SECONDS * FORMAT.fps)} />
  <Composition id="AnatomyGpuMute" component={GpuMute} {...FORMAT} durationInFrames={MUTE_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyGpuEvent" component={GpuEvent} {...FORMAT} durationInFrames={EVENT_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyGpuVertical" component={GpuVertical} {...FORMAT} durationInFrames={EVENT_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyGpuCausalHandoff" component={GpuCausalHandoff} {...FORMAT} durationInFrames={Math.round(CAUSAL_DEMO_SECONDS * FORMAT.fps)} />
  <Composition id="AnatomyGpuRebuilt" component={GpuRebuilt} {...FORMAT} durationInFrames={REBUILT_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyGpuLighthouse" component={GpuLighthouse} {...FORMAT} durationInFrames={LIGHTHOUSE_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyStorySeries" component={AnatomyStorySeriesSample} {...FORMAT} durationInFrames={ANATOMY_STORY_SERIES_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyFacelessGrip" component={AnatomyFacelessGripSample} {...FORMAT} durationInFrames={2} />
  <Composition id="AnatomyPickCarryPlace" component={AnatomyPickCarryPlaceSample} {...FORMAT} durationInFrames={ANATOMY_PICK_CARRY_SECONDS * FORMAT.fps} />
  <Composition id="AnatomyPickCarryPlaceDetail" component={AnatomyPickCarryPlaceDetailSample} {...FORMAT} durationInFrames={ANATOMY_PICK_CARRY_SECONDS * FORMAT.fps} />
  <Composition id="AnatomySemanticTransition" component={AnatomySemanticTransitionSample} {...FORMAT} durationInFrames={Math.round(ANATOMY_SEMANTIC_SECONDS * FORMAT.fps)} />
  <Composition id="AnatomyExplanationProduction" component={AnatomyExplanationProductionSample} {...FORMAT} durationInFrames={ANATOMY_EXPLANATION_FRAMES} />
  <Composition id="AnatomyTimeStudy" component={TimeStudy} {...FORMAT} durationInFrames={timeFrames}/>
  <Composition id="AnatomyMemoryStreet" component={AnatomyMemoryStreetSample} {...FORMAT} durationInFrames={routeScore.totalFrames} />
  <Composition id="AnatomySignalStudy" component={SignalStudy} {...FORMAT} durationInFrames={signalFrames} />
  <Composition id="AnatomyMajorityStudy" component={MajorityStudy} {...FORMAT} durationInFrames={majorityFrames} />
  <Composition id="AnatomyCutawayStudy" component={CutawayStudy} {...FORMAT} durationInFrames={cutawayFrames} />
  <Composition id="AnatomyCascadeStudy" component={CascadeStudy} {...FORMAT} durationInFrames={cascadeFrames} />
  <Composition id="AnatomyActorMechanismStudy" component={ActorMechanismStudy} {...FORMAT} durationInFrames={actorMechanismFrames} />
  <Composition id="AiMechanismsShowcase" component={AiMechanismsShowcase} {...FORMAT} durationInFrames={aiMechanismsFrames} />
  <Composition id="GpuHowActionStudy" component={GpuHowStudy} {...FORMAT} durationInFrames={GpuHowStudyFrames} />
  <Composition
    id="GpuHowMain"
    component={GpuHowMain}
    schema={episodeSchema}
    width={FORMAT.width}
    height={FORMAT.height}
    fps={FORMAT.fps}
    durationInFrames={1}
    defaultProps={{muteVoice: false, hideCaptions: false, onlyScenes: []}}
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, GpuHowSelected(props.onlyScenes).reduce((a, s) => a + s.durationInFrames, 0))})}
  />
  <Composition id="GpuHowCover" component={GpuHowCover} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="MajorityWhyActionStudy" component={MajorityWhyStudy} {...FORMAT} durationInFrames={MajorityWhyStudyFrames} />
  <Composition
    id="MajorityWhyMain"
    component={MajorityWhyMain}
    schema={episodeSchema}
    width={FORMAT.width}
    height={FORMAT.height}
    fps={FORMAT.fps}
    durationInFrames={1}
    defaultProps={{muteVoice: false, hideCaptions: false, onlyScenes: []}}
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, MajorityWhySelected(props.onlyScenes).reduce((a, s) => a + s.durationInFrames, 0))})}
  />
  <Composition id="MajorityWhyCover" component={MajorityWhyCover} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="TimeWhyActionStudy" component={TimeWhyStudy} {...FORMAT} durationInFrames={TimeWhyStudyFrames} />
  <Composition
    id="TimeWhyMain"
    component={TimeWhyMain}
    schema={episodeSchema}
    width={FORMAT.width}
    height={FORMAT.height}
    fps={FORMAT.fps}
    durationInFrames={1}
    defaultProps={{muteVoice: false, hideCaptions: false, onlyScenes: []}}
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, TimeWhySelected(props.onlyScenes).reduce((a, s) => a + s.durationInFrames, 0))})}
  />
  <Composition id="TimeWhyCover" component={TimeWhyCover} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="ClaudeHowActionStudy" component={ClaudeHowStudy} {...FORMAT} durationInFrames={ClaudeHowStudyFrames} />
  <Composition
    id="ClaudeHowMain"
    component={ClaudeHowMain}
    schema={episodeSchema}
    width={FORMAT.width}
    height={FORMAT.height}
    fps={FORMAT.fps}
    durationInFrames={1}
    defaultProps={{muteVoice: false, hideCaptions: false, onlyScenes: []}}
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, ClaudeHowSelected(props.onlyScenes).reduce((a, s) => a + s.durationInFrames, 0))})}
  />
  <Composition id="ClaudeHowCover" component={ClaudeHowCover} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="ClaudeHowScene05" component={Scene05Attention} {...FORMAT} durationInFrames={scene05Frames} />
  {/* topic compositions: scripts/new-topic.mjs inserts new topics above this line */}
  </>
);
