import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';

const Smoke = () => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{backgroundColor: '#f3eee1'}}>
    <svg viewBox="0 0 180 320" width="100%" height="100%">
      <rect x={12 + frame * 15} y={110} width={34} height={72} fill="#b34826" />
    </svg>
  </AbsoluteFill>;
};
const Root = () => <Composition id="WasatRuntimeSmoke" component={Smoke}
  durationInFrames={6} fps={60} width={180} height={320} />;
registerRoot(Root);
