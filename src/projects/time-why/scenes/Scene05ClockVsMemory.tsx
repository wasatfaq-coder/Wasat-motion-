import {AnatomyStage} from '../../../lib/anatomy';
import React from 'react';
import {actionFrame} from '../../../lib/action-clock';
import {useCurrentFrame} from 'remotion';
import {SceneData} from '../../../lib/timeline';
import {COLORS} from '../../../theme/tokens';
import {SvgLabel} from '../../../components/SvgCopy';
import {DetailLens} from '../../../components/DetailLens';
import {buildClockworkModel} from '../lib/clockworkDrive';
import {FONT, ease, cue, TimeFrameShell} from '../lib/TimeStage';

export const Scene05ClockVsMemory: React.FC<{scene: SceneData}> = ({scene}) => {
  const local = useCurrentFrame();
  const frame = actionFrame(scene, local);
  const revP = ease(cue(frame, 18, 400));
  const active = frame >= 300;
  const built = buildClockworkModel(frame);
  const {state, view} = built;

  return (
    <AnatomyStage>
    <TimeFrameShell
      chapter="05 / ЧАСЫ И ПАМЯТЬ"
      title="Часы ровные, память сжимает"
      subtitle="Время не ускоряется — меняется след в памяти"
      progress={(scene.from + local) / (scene.episodeFrames ?? 3240)}
      badge={`ИТОГ · РАКУРС ${state.azimuth}°`}
      statusCode="12 МЕС"
      statusLabel={active ? 'ОТВЕТ ✓' : 'ХОД'}
      caption={active ? 'Ровный ход зубчатых часов и разная лента памяти' : 'Пара шестерён 18/24 ведёт стрелку в постоянном темпе'}
      active={active}
    >
      {/* Top half: real isometric 18T/24T involute clockwork drive + DetailLens magnifying tooth mesh */}
      <g>
        <g transform={view.transform}>
          <g id="time-clockwork-model" dangerouslySetInnerHTML={{__html: built.svg}} />
        </g>
        <DetailLens inset={view.inset} clipPath="url(#clockwork-mesh-lens)">
          <use href="#time-clockwork-model" />
        </DetailLens>
        <g transform="translate(88 536)">
          <rect width="386" height="50" rx="12" fill={COLORS.bg} stroke={state.isAfterCut ? COLORS.accent : COLORS.ink} strokeWidth="3" />
          <SvgLabel purpose="object-marking" x="193" y="33" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="20" fontWeight="800">
            {`ЗАЦЕПЛЕНИЕ 18 : 24 · ${state.azimuth}°`}
          </SvgLabel>
        </g>
        <SvgLabel purpose="chart-value" x="540" y="1028" textAnchor="middle" fill={COLORS.ink} fontFamily={FONT} fontSize="30" fontWeight="800">
          {`ФИЗИЧЕСКИЙ ГОД: ${state.month} / 12 МЕСЯЦЕВ`}
        </SvgLabel>
      </g>

      {/* Bottom half: two contrasting retrospective memory strips for the exact same 12 months */}
      <g transform="translate(88 1076)">
        <rect width="904" height="274" rx="20" fill={COLORS.bg} stroke={COLORS.ink} strokeWidth="4" />
        <SvgLabel purpose="object-marking" x="32" y="50" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="24" fontWeight="750">
          ЧАСЫ И ПАМЯТЬ
        </SvgLabel>

        <SvgLabel purpose="chart-label" x="32" y="108" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
          Сжатая рутина
        </SvgLabel>
        <rect x="260" y="84" width="608" height="34" rx="17" fill={COLORS.fillLight} stroke={COLORS.inkSoft} strokeWidth="2.5" />
        <rect x="260" y="84" width={Math.max(28, 224 * revP)} height="34" rx="17" fill={COLORS.inkSoft} />

        <SvgLabel purpose="chart-label" x="32" y="182" fill={COLORS.ink} fontFamily={FONT} fontSize="24" fontWeight="750">
          Новые события
        </SvgLabel>
        <rect x="260" y="158" width="608" height="34" rx="17" fill={COLORS.fillLight} stroke={COLORS.ink} strokeWidth="2.5" />
        <rect x="260" y="158" width={Math.max(28, 590 * revP)} height="34" rx="17" fill={COLORS.accent} />

        <SvgLabel purpose="object-marking" x="32" y="242" fill={COLORS.inkSoft} fontFamily={FONT} fontSize="22" fontWeight="700">
          Субъективное время
        </SvgLabel>
      </g>
    </TimeFrameShell>
    </AnatomyStage>
  );
};
