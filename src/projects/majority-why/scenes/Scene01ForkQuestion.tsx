import React from 'react';
import {actionFrame, pacedTravel} from './layout.motion';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit} from '../../../lib/anatomy';
import {SceneData} from '../../../lib/timeline';
import {ease, cue, buildForkScene, MajorityFrameShell, PathPin, HeroCard} from '../lib/MajorityStage';

export const Scene01ForkQuestion: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const trioP = pacedTravel(frame, 18 - 5, 300);
  const heroP = ease(cue(frame, 60, 320));
  const active = frame >= 240;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'wait',
    heroProgress: heroP,
    highlightA: frame >= 150,
  });

  return (
    <AnatomyStage>
    <MajorityFrameShell
      chapter="01 / РАЗВИЛКА"
      title="Трое уходят на путь А"
      subtitle="Почему прохожий часто повторяет шаг группы?"
      progress={(scene.from + local) / (scene.episodeFrames ?? 2760)}
      badge="ГРУППА 3 К 1 · РАЗВИЛКА"
      statusCode="3 → А"
      statusLabel={active ? 'РАЗВИЛКА ✓' : 'ВЫБОР'}
      caption={active ? 'Трое ушли по пути А — герой решает шаг' : 'Трое прохожих направляются по пути А'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text="А или Б?" />
    </MajorityFrameShell>
    </AnatomyStage>
  );
};
