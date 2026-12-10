import React from 'react';
import {Composition} from 'remotion';
import {FORMAT} from './theme/format';
import {MandelaEffectMain, MandelaEffectSelected} from './projects/mandela-effect/Main';
import {MandelaEffectCover} from './projects/mandela-effect/Cover';
import {MandelaWordStudy} from './projects/mandela-effect/WordStudy';
import {MandelaEffectAnimatic, MANDELA_DRAFT_FRAMES} from './projects/mandela-effect/Animatic';
import {episodeSchema} from './components/Episode';
import {AnatomyStyleSample} from './samples/AnatomyStyleSample';
import {AnatomyKitSample} from './samples/AnatomyKitSample';
import {KIT_PAGES, UniversalKitSample} from './samples/UniversalKitSample';
import {AnatomyCoverSample} from './samples/AnatomyCoverSample';
import {DELIVERY_PAGES, DeliverySample} from './samples/DeliverySample';
import {KETTLE_FRAMES, KettleSketch} from './samples/KettleSketch';
import {anatomyCoverSchema} from './components/AnatomyCover';
import {AnatomyCastSample, AnatomyCharacterSample, AnatomyGaitSample} from './samples/AnatomyCharacterSample';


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

import {AnatomyAutoDraft} from './components/AnatomyAutoDraft';
import {autoDraftExample} from './samples/anatomyAutoDraftExample';
import {compileAnatomyAutoDraft} from './lib/anatomy-auto-draft';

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
  <Composition id="AnatomyMemoryStreet" component={AnatomyMemoryStreetSample} {...FORMAT} durationInFrames={routeScore.totalFrames} />
  <Composition id="AnatomyAutoDraft" component={AnatomyAutoDraft} {...FORMAT} durationInFrames={456}
    defaultProps={{draft:autoDraftExample}} calculateMetadata={({props})=>({durationInFrames:compileAnatomyAutoDraft(props.draft).score.totalFrames})}/>
  <Composition
    id="MandelaEffectMain"
    component={MandelaEffectMain}
    schema={episodeSchema}
    width={FORMAT.width}
    height={FORMAT.height}
    fps={FORMAT.fps}
    durationInFrames={1}
    defaultProps={{muteVoice: false, hideCaptions: false, onlyScenes: []}}
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, MandelaEffectSelected(props.onlyScenes).reduce((a, s) => a + s.durationInFrames, 0))})}
  />
  <Composition id="MandelaEffectCover" component={MandelaEffectCover} schema={anatomyCoverSchema} width={FORMAT.width} height={FORMAT.height} fps={FORMAT.fps} durationInFrames={1} defaultProps={{variant: 'a' as const}} />
  <Composition id="MandelaWordStudy" component={MandelaWordStudy} {...FORMAT} durationInFrames={26*FORMAT.fps}/>
  <Composition id="MandelaEffectAnimatic" component={MandelaEffectAnimatic} {...FORMAT} durationInFrames={MANDELA_DRAFT_FRAMES}/>
  {/* topic compositions: scripts/new-topic.mjs inserts new topics above this line */}
  </>
);
