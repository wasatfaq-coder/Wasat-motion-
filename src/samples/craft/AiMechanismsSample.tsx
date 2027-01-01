import {useCurrentFrame} from 'remotion';
import {SvgLabel} from '../../components/SvgCopy';
import {Kit} from '../../lib/anatomy';
import {
  AI_MECHANISM_FRAMES,
  CANDIDATE_LABELS,
  attentionState,
  buildAttentionPrismMatrix,
  buildAutoregressiveLoopRig,
  buildContextWindowFrame,
  buildEmbeddingSpaceStage,
  buildProbabilitySelectorGate,
  buildTokenizerConveyor,
  buildTransformerLayerStack,
  contextWindowState,
  embeddingSpaceState,
  layerStackState,
  loopRigState,
  probabilityGateState,
  tokenizerState,
  type MechanismBuildResult,
} from '../../lib/ai-mechanisms';
import {COLORS as C, STROKE} from '../../theme/tokens';
import {SAFE} from '../../theme/layout';
import {StudyFrame} from './StudyFrame';

export const aiMechanismsFrames = AI_MECHANISM_FRAMES * 7; // 2100 frames = 35s @ 60fps

const centerX = (SAFE.left + 1080 - SAFE.right) / 2;
const FONT = 'Rubik, system-ui, sans-serif';

function fitTransform(bounds: [number, number, number, number], targetW = 900, targetH = 660, cy = 1040) {
  const [minX, minY, maxX, maxY] = bounds;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const s = Math.min(targetW / bw, targetH / bh, 1.35);
  const cx = (minX + maxX) / 2;
  const mY = (minY + maxY) / 2;
  const tx = centerX - cx * s;
  const ty = cy - mY * s;
  return {
    transform: `translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})`,
    toScreen: ([px, py]: [number, number]): [number, number] => [px * s + tx, py * s + ty],
  };
}

interface StageMeta {
  label: string;
  title: string;
  note: string;
  readout: string;
  build: MechanismBuildResult;
  calloutText: string;
  calloutAnchor: [number, number];
}

function buildStageMeta(frame: number): StageMeta {
  const stageIdx = Math.min(6, Math.floor(frame / AI_MECHANISM_FRAMES));
  const local = frame - stageIdx * AI_MECHANISM_FRAMES;

  if (stageIdx === 0) {
    const st = tokenizerState(local);
    const build = buildTokenizerConveyor(local);
    return {
      label: '01   /   ТОКЕНИЗАЦИЯ',
      title: 'Разрез фразы на токены',
      note: 'Каретка делит поток на блоки.',
      readout: `РЕЗОВ: ${st.cuts} ИЗ 2 · ${st.cutFlash ? 'КОНТАКТ' : st.cuts === 2 ? 'ВЫХОД' : 'ПОДАЧА'}`,
      build,
      calloutText: 'Лезвие резака',
      calloutAnchor: build.anchorsScreen.cutterTip,
    };
  }
  if (stageIdx === 1) {
    const st = embeddingSpaceState(local);
    const build = buildEmbeddingSpaceStage(local);
    return {
      label: '02   /   КООРДИНАТЫ СМЫСЛА',
      title: 'Карта векторов слов',
      note: 'Близкие смыслы стоят рядом.',
      readout: `ДО «КОТЁНКА» · D=${st.nearestDistance.toFixed(1)}`,
      build,
      calloutText: 'Токен «КОТ»',
      calloutAnchor: build.anchorsScreen.focusToken,
    };
  }
  if (stageIdx === 2) {
    const st = contextWindowState(local);
    const build = buildContextWindowFrame(local);
    return {
      label: '03   /   ОКНО КОНТЕКСТА',
      title: 'Окно активной памяти',
      note: 'В рамке видны 5 из 8 слотов.',
      readout: `В ОКНЕ ${st.windowSize} ИЗ 8 · СЛОТЫ ${st.evictedCount + 1}–${st.activeSlot + 1}`,
      build,
      calloutText: 'Текущий токен',
      calloutAnchor: build.anchorsScreen.newestToken,
    };
  }
  if (stageIdx === 3) {
    const st = attentionState(local);
    const build = buildAttentionPrismMatrix(local);
    const topPct = Math.round(st.weights[st.topKeyIndex] * 100);
    return {
      label: '04   /   ВНИМАНИЕ (ATTENTION)',
      title: 'Веса связей внимания',
      note: 'Толще луч — больше вес.',
      readout: `ЛИДЕР: #${st.topKeyIndex + 1} (${topPct}%) · Σ = 100%`,
      build,
      calloutText: `Пик ${topPct}%`,
      calloutAnchor: build.anchorsScreen.topKey,
    };
  }
  if (stageIdx === 4) {
    const st = layerStackState(local);
    const build = buildTransformerLayerStack(local);
    return {
      label: '05   /   СЛОИ ТРАНСФОРМЕРА',
      title: 'Уточнение через слои',
      note: 'Сигнал проходит снизу вверх.',
      readout: `СЛОЙ ${st.activeLayer + 1}/5 · УТОЧНЕНИЕ ${st.refinementPct}%`,
      build,
      calloutText: `Слой L${st.activeLayer + 1}`,
      calloutAnchor: build.anchorsScreen.signal,
    };
  }
  if (stageIdx === 5) {
    const st = probabilityGateState(local);
    const build = buildProbabilitySelectorGate(local);
    const winPct = Math.round(st.probabilities[st.winnerIndex] * 100);
    const winWord = CANDIDATE_LABELS[st.winnerIndex];
    return {
      label: '06   /   ВЫБОР ТОКЕНА',
      title: 'Выбор нового слова',
      note: 'Защёлка фиксирует лучший вариант.',
      readout: st.locked ? `ВЫБРАНО: «${winWord}» (${winPct}%)` : 'ОЦЕНКА · 5 ВАРИАНТОВ',
      build,
      calloutText: st.locked ? `«${winWord}» ${winPct}%` : 'Защёлка',
      calloutAnchor: st.locked ? build.anchorsScreen.winnerToken : build.anchorsScreen.pawl,
    };
  }
  const st = loopRigState(local);
  const build = buildAutoregressiveLoopRig(local);
  return {
    label: '07   /   ЦИКЛ ОТВЕТА',
    title: 'Токен снова в контексте',
    note: 'Новое слово питает следующий шаг.',
    readout: `${st.seated ? 'СЛОТ 5 ЗАПОЛНЕН' : 'ВОЗВРАТ'} · ЦИКЛ #${st.cycleCount}`,
    build,
    calloutText: st.seated ? 'В слоте #5' : 'Обратный ход',
    calloutAnchor: build.anchorsScreen.loopToken,
  };
}

export function AiMechanismsFrame({frame}: {frame: number}) {
  const safeFrame = Math.max(0, Math.min(aiMechanismsFrames - 1, frame));
  const meta = buildStageMeta(safeFrame);
  const fitted = fitTransform(meta.build.boundsScreen, 804, 680, 1080);
  const [ax, ay] = fitted.toScreen(meta.calloutAnchor);
  const cx = ax > centerX ? Math.min(605, ax + 55) : Math.max(88, ax - 235);
  const cy = 695;

  return (
    <StudyFrame label={meta.label} title={meta.title} note={meta.note}>
      <g transform="translate(72 542)">
        <rect width="824" height="70" rx="12" fill={C.bg} stroke={C.ink} strokeWidth={STROKE.secondary} />
        <SvgLabel purpose="object-marking" x="412" y="46" textAnchor="middle"
          fill={C.ink} fontFamily={FONT} fontSize="34" fontWeight="750">
          {meta.readout}
        </SvgLabel>
      </g>

      {/* Main grounded Assembly mechanism */}
      <g transform={fitted.transform}>
        <Kit svg={meta.build.svg} />
      </g>

      {/* Crisp callout pointer routed cleanly into open cream air above mechanism */}
      <g pointerEvents="none">
        <path
          d={`M${ax.toFixed(1)} ${ay.toFixed(1)}L${cx.toFixed(1)} ${cy.toFixed(1)}H${(cx + 260).toFixed(1)}`}
          fill="none"
          stroke={C.ink}
          strokeWidth={STROKE.secondary}
          strokeLinecap="round"
        />
        <circle cx={ax} cy={ay} r="8.5" fill={C.accent} stroke={C.ink} strokeWidth={STROKE.secondary} />
        <SvgLabel
          purpose="callout"
          x={cx + 8}
          y={cy - 12}
          fontSize="32"
          fontWeight="750"
          fill={C.ink}
          fontFamily={FONT}
        >
          {meta.calloutText}
        </SvgLabel>
      </g>
    </StudyFrame>
  );
}

export function AiMechanismsShowcase() {
  return <AiMechanismsFrame frame={useCurrentFrame()} />;
}
