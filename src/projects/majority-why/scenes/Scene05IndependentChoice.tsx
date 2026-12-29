import React from 'react';
import {actionFrame, pacedTravel} from './layout.motion';
import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit} from '../../../lib/anatomy';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {forkGateState} from '../lib/forkGateMechanism';
import {FONT, buildForkScene, MajorityFrameShell, PathPin, HeroCard} from '../lib/MajorityStage';

export const Scene05IndependentChoice: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const trioP = pacedTravel(frame, 14 - 5, 300);
  const gateState = forkGateState('independent-release', frame);
  // Hero strictly walks Path B only AFTER barrier opens (gateState.heroPathProgress > 0!)
  const heroP = gateState.heroPathProgress;
  const isAfterCut = frame >= 268;
  const azimuth = isAfterCut ? 60 : 45;
  const active = frame >= 270;
  const built = buildForkScene({
    trioProgress: trioP,
    heroPath: 'B',
    heroProgress: heroP,
    highlightA: false,
    highlightB: true,
    gateState,
    azimuth,
  });

  const stageLabel =
    gateState.gateOpen >= 0.85
      ? 'ПУТЬ Б ОТКРЫТ ✓'
      : gateState.signalProgress > 0.05
        ? 'СИГНАЛ → ЗАМОК'
        : gateState.leverProgress > 0.05
          ? 'РЫЧАГ ↓'
          : 'КОНТАКТ С РЫЧАГОМ';

  return (
    <AnatomyStage>
    <MajorityFrameShell
      chapter="05 / СВОЙ ОРИЕНТИР"
      title="Своя опора открывает путь Б"
      subtitle="Различая подсказку и давление, проще удержать свой шаг"
      progress={(scene.from + local) / (scene.episodeFrames ?? 2760)}
      badge={`НЕЗАВИСИМЫЙ ВЫБОР · ${azimuth}°`}
      statusCode="1 → Б"
      statusLabel={active ? 'ПУТЬ Б ✓' : 'ОТКРЫТИЕ'}
      caption={active ? 'Рычаг → сигнал → барьер открыт: путь Б пройден' : 'Герой нажимает рычаг и снимает замок с пути Б'}
      active={active}
    >
      <Kit svg={built.svg} />
      <PathPin x={built.signAScreen[0]} y={built.signAScreen[1]} label="ПУТЬ А" />
      <PathPin x={built.signBScreen[0]} y={built.signBScreen[1]} label="ПУТЬ Б" hot />
      <HeroCard x={built.heroScreen[0]} y={built.heroScreen[1]} text={gateState.gateOpen >= 0.85 ? 'Мой путь Б ✓' : 'Открываю Б'} accent />
      {/* Physical causal chain readout chip inside top-left artwork */}
      <g transform="translate(88 552)">
        <rect width="456" height="92" rx="14" fill={COLORS.bg} stroke={gateState.gateOpen >= 0.85 ? COLORS.accent : COLORS.ink} strokeWidth="3.5" />
        <SvgLabel purpose="object-marking" x="24" y="36" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="20" fontWeight="750">
          {`${stageLabel} · ${Math.round(gateState.gateAngleDeg)}° · ${azimuth}°`}
        </SvgLabel>
        <rect x="24" y="52" width="408" height="22" rx="11" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="24" y="52" width={Math.max(24, 408 * gateState.gateOpen)} height="22" rx="11" fill={COLORS.accent} />
      </g>
    </MajorityFrameShell>
    </AnatomyStage>
  );
};
