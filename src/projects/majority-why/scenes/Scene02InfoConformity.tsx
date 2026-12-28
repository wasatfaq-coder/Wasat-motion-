import React from 'react';
import {actionFrame, pacedTravel} from './layout.motion';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit} from '../../../lib/anatomy';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {FONT, ease, cue, buildForkScene, MajorityFrameShell, PathPin, HeroCard} from '../lib/MajorityStage';

export const Scene02InfoConformity: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const trioP = pacedTravel(frame, 16 - 5, 260);
  const heroP = ease(cue(frame, 150, 410));
  const active = frame >= 300;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'A',
    heroProgress: heroP,
    highlightA: frame >= 220,
  });

  return (
    <AnatomyStage>
    <MajorityFrameShell
      chapter="02 / ИНФОРМАЦИОННЫЙ МОТИВ"
      title="Нет карты — группа как подсказка"
      subtitle="Когда путь неизвестен, чужой выбор служит ориентиром"
      progress={(scene.from + local) / (scene.episodeFrames ?? 2760)}
      badge="МОТИВ 1 · ПОИСК ПОДСКАЗКИ"
      statusCode="? → А"
      statusLabel={active ? 'ПОДСКАЗКА ✓' : 'НЕЯСНО'}
      caption={active ? 'Без своих данных герой идёт за тройкой на А' : 'У героя нет ориентира — он смотрит на группу'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text={active ? 'А = подсказка' : 'Карта: ?'} accent={active} />
      {/* Explicit non-verbal cue card strip in upper artwork */}
      <g transform="translate(88 552)">
        <rect width="330" height="84" rx="14" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="34" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          СВОЙ ОРИЕНТИР
        </SvgLabel>
        <SvgLabel purpose="object-marking" x="24" y="67" fill={COLORS.ink} fontFamily={FONT} fontSize="26" fontWeight="800">
          НЕТ ДАННЫХ [ ? ]
        </SvgLabel>
      </g>
    </MajorityFrameShell>
    </AnatomyStage>
  );
};
