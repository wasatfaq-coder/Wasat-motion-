import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';

let previous = -1;
let held = false;
const Art = ({historical}: {historical: boolean}) => {
  const frame = useCurrentFrame();
  if (historical && frame !== previous) {
    held = frame > 0 && previous === frame - 1;
    previous = frame;
  }
  return <AbsoluteFill style={{backgroundColor: '#f1ede2'}}>
    <svg viewBox="0 0 180 320" width="100%" height="100%">
      <rect x={15 + frame * 6} y={87} width="60" height="55" fill={historical && held ? '#2b92db' : '#2c3742'} />
      <path d="M25 242H120" stroke="#ad481d" strokeWidth="8" />
    </svg>
  </AbsoluteFill>;
};
const Stable = () => <Art historical={false} />;
const Historical = () => <Art historical={true} />;
const Root = () => <>
  <Composition id="Stable" component={Stable} width={180} height={320} durationInFrames={12} fps={60} />
  <Composition id="Historical" component={Historical} width={180} height={320} durationInFrames={12} fps={60} />
</>;
registerRoot(Root);
