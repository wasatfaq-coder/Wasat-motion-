import React from 'react';
import {actionFrame, pacedTravel} from './layout.motion';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit} from '../../../lib/anatomy';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {forkGateState} from '../lib/forkGateMechanism';
import {FONT, ease, cue, buildForkScene, MajorityFrameShell, PathPin, HeroCard} from '../lib/MajorityStage';

export const Scene03NormConformity: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const trioP = pacedTravel(frame, 14 - 5, 220);
  const trioTurn = ease(cue(frame, 160, 260));
  const yieldP = ease(cue(frame, 200, 420));
  const active = frame >= 310;
  const gateState = forkGateState('normative-locked', frame);
  const built = buildForkScene({
    trioProgress: trioP,
    trioTurnBack: trioTurn,
    heroPath: 'A',
    heroProgress: yieldP,
    highlightA: active,
    highlightB: !active,
    gateState,
  });

  return (
    <AnatomyStage>
    <MajorityFrameShell
      chapter="03 / НОРМАТИВНЫЙ МОТИВ"
      title="Знает путь Б, но идёт на А"
      subtitle="Даже со своим ориентиром человек уступает группе"
      progress={(scene.from + local) / (scene.episodeFrames ?? 2760)}
      badge="МОТИВ 2 · НЕ ВЫДЕЛЯТЬСЯ"
      statusCode="Б ✕ → А"
      statusLabel={active ? 'УСТУПКА ✓' : 'ЗАМОК'}
      caption={active ? 'Барьер Б закрыт — герой повернул к тройке на А' : 'У героя ориентир Б, но рычаг не нажат'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" hot={active} />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" hot={!active} />
      <HeroCard
        x={built.heroScreen[0]}
        y={built.heroScreen[1]}
        text={active ? 'Б ✕ → А' : 'Мой: Б'}
        accent={!active}
        crossed={frame >= 245}
      />
      {/* Explicit own-cue vs group pressure gauge + mechanical lock badge */}
      <g transform="translate(88 552)">
        <rect width="420" height="92" rx="14" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="36" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          {`ШЛАГБАУМ Б: ЗАКРЫТ (${Math.round(gateState.gateAngleDeg)}°)`}
        </SvgLabel>
        <rect x="24" y="52" width="372" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="52" width={Math.max(24, 372 * yieldP)} height="22" rx="11" fill={COLORS.accent} />
      </g>
    </MajorityFrameShell>
    </AnatomyStage>
  );
};
