import {referenceAxes} from './anatomy-reference-gate.mjs';

export const ANATOMY_BENCHMARKS = Object.freeze({
  default: Object.freeze({
    profile: 'default',
    label: 'Базовый эталон Anatomy Shorts',
    maxHookSeconds: 2.0,
    minActiveBeatRatio: 0.85,
    minSignalToBgRatio: 1.35,
    minInterBeatDiffFraction: 0.028,
    minTransitionContinuity: 1.0,
    minWitnessPhonePx: 12,
    targetWitnessPhonePx: 18,
    minMuteVisualCoverage: 1.0,
    minResultHoldSeconds: 0.36,
    maxResultGapSeconds: 3.5,
    minBeatSeconds: 0.9,
    minPersistentFraction: 0.022,
  }),
  technical: Object.freeze({
    profile: 'technical',
    label: 'Технический разбор Anatomy (устройства и механизмы)',
    maxHookSeconds: 1.8,
    minActiveBeatRatio: 0.9,
    minSignalToBgRatio: 1.5,
    minInterBeatDiffFraction: 0.032,
    minTransitionContinuity: 1.0,
    minWitnessPhonePx: 14,
    targetWitnessPhonePx: 20,
    minMuteVisualCoverage: 1.0,
    minResultHoldSeconds: 0.4,
    maxResultGapSeconds: 3.2,
    minBeatSeconds: 1.0,
    minPersistentFraction: 0.024,
  }),
  social: Object.freeze({
    profile: 'social',
    label: 'Социальный сюжет Anatomy (поведение и группа)',
    maxHookSeconds: 2.0,
    minActiveBeatRatio: 0.85,
    minSignalToBgRatio: 1.3,
    minInterBeatDiffFraction: 0.03,
    minTransitionContinuity: 1.0,
    minWitnessPhonePx: 12,
    targetWitnessPhonePx: 18,
    minMuteVisualCoverage: 1.0,
    minResultHoldSeconds: 0.38,
    maxResultGapSeconds: 3.5,
    minBeatSeconds: 0.95,
    minPersistentFraction: 0.022,
  }),
  abstract: Object.freeze({
    profile: 'abstract',
    label: 'Абстрактное явление Anatomy (время, память, сравнения)',
    maxHookSeconds: 2.0,
    minActiveBeatRatio: 0.85,
    minSignalToBgRatio: 1.35,
    minInterBeatDiffFraction: 0.028,
    minTransitionContinuity: 1.0,
    minWitnessPhonePx: 12,
    targetWitnessPhonePx: 18,
    minMuteVisualCoverage: 1.0,
    minResultHoldSeconds: 0.4,
    maxResultGapSeconds: 3.5,
    minBeatSeconds: 1.0,
    minPersistentFraction: 0.022,
  }),
});

export function resolveAnatomyBenchmark(profile = 'default') {
  const key = typeof profile === 'string' && profile in ANATOMY_BENCHMARKS ? profile : null;
  if (!key) {
    throw new Error(`Unknown Anatomy benchmark profile "${profile}". Expected: ${Object.keys(ANATOMY_BENCHMARKS).join(', ')}`);
  }
  return ANATOMY_BENCHMARKS[key];
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (v, digits = 3) => (finite(v) ? Number(v.toFixed(digits)) : null);

/**
 * Compares quantitative montage metrics against the six official Anatomy reference axes.
 * Always keeps `editorialApproval: false` and `independentReviewRequired: true` —
 * automated benchmark alignment is a diagnostic gate, never a substitute for independent viewing.
 */
export function compareMontageToAnatomy(metrics, {profile = 'default'} = {}) {
  const b = resolveAnatomyBenchmark(profile);
  const axes = [];

  // 1. question-timing
  const hookOk = finite(metrics.hookSeconds) && metrics.hookSeconds <= b.maxHookSeconds;
  const payoffOk = metrics.hasPayoff === true;
  axes.push({
    axis: 'question-timing',
    status: hookOk && payoffOk ? 'meets' : 'below',
    actual: {hookSeconds: round(metrics.hookSeconds, 2), hasPayoff: Boolean(metrics.hasPayoff)},
    expected: {maxHookSeconds: b.maxHookSeconds, hasPayoff: true},
    recommendation:
      hookOk && payoffOk
        ? 'Вопрос и развязка укладываются в ориентир Anatomy.'
        : !hookOk
          ? `Перенесите первое видимое действие в окно 0–${b.maxHookSeconds} с вместо ${round(metrics.hookSeconds, 2) ?? '?'} с.`
          : 'Закройте исходный вопрос видимым итогом в финальном бите.',
  });

  // 2. active-objects
  const activeRatioOk = finite(metrics.activeBeatRatio) && metrics.activeBeatRatio >= b.minActiveBeatRatio;
  const noStaticBg = (metrics.staticWorkingNodeCount ?? 0) === 0;
  const sbrMeasured = finite(metrics.minSignalToBgRatio);
  const sbrOk = !sbrMeasured || metrics.minSignalToBgRatio >= b.minSignalToBgRatio;
  axes.push({
    axis: 'active-objects',
    status: activeRatioOk && noStaticBg && sbrOk ? 'meets' : activeRatioOk && noStaticBg ? 'warning' : 'below',
    actual: {
      activeBeatRatio: round(metrics.activeBeatRatio, 3),
      staticWorkingNodeCount: metrics.staticWorkingNodeCount ?? 0,
      minSignalToBgRatio: sbrMeasured ? round(metrics.minSignalToBgRatio, 2) : null,
    },
    expected: {
      minActiveBeatRatio: b.minActiveBeatRatio,
      staticWorkingNodeCount: 0,
      minSignalToBgRatio: b.minSignalToBgRatio,
    },
    recommendation:
      activeRatioOk && noStaticBg && sbrOk
        ? 'Рабочие узлы ведут действие и доминируют над фоном.'
        : !noStaticBg
          ? 'Устраните кадры, где фон движется при неподвижном рабочем узле.'
          : !activeRatioOk
            ? `Повысьте долю битов с реальным действием объекта минимум до ${Math.round(b.minActiveBeatRatio * 100)}%.`
            : 'Ослабьте фоновое движение, чтобы рабочий узел читался главным источником динамики.',
  });

  // 3. detail-and-staging
  const noRepeats = (metrics.repeatedIllustrationCount ?? 0) === 0 && (metrics.repeatedActionResultCount ?? 0) === 0;
  const noCameraOnly = (metrics.cameraOnlyBeatCount ?? 0) === 0;
  const noUncoupled = (metrics.uncoupledMetaphorCount ?? 0) === 0;
  const continuityOk = finite(metrics.transitionContinuityRatio) && metrics.transitionContinuityRatio >= b.minTransitionContinuity;
  axes.push({
    axis: 'detail-and-staging',
    status: noRepeats && noCameraOnly && noUncoupled && continuityOk ? 'meets' : 'below',
    actual: {
      repeatedIllustrationCount: metrics.repeatedIllustrationCount ?? 0,
      repeatedActionResultCount: metrics.repeatedActionResultCount ?? 0,
      cameraOnlyBeatCount: metrics.cameraOnlyBeatCount ?? 0,
      uncoupledMetaphorCount: metrics.uncoupledMetaphorCount ?? 0,
      transitionContinuityRatio: round(metrics.transitionContinuityRatio, 3),
    },
    expected: {
      repeatedIllustrationCount: 0,
      repeatedActionResultCount: 0,
      cameraOnlyBeatCount: 0,
      uncoupledMetaphorCount: 0,
      minTransitionContinuity: b.minTransitionContinuity,
    },
    recommendation:
      noRepeats && noCameraOnly && noUncoupled && continuityOk
        ? 'Постановка, метафоры и склейки сохраняют предметную связность.'
        : 'Замените повторяющиеся иллюстрации, зум без действия и несвязанные метафоры конкретной сменой состояния с сохранением ориентира.',
  });

  // 4. phone-legibility
  const pxKnown = finite(metrics.minWitnessPhonePx);
  const pxPass = pxKnown && metrics.minWitnessPhonePx >= b.minWitnessPhonePx;
  const pxStrong = pxKnown && metrics.minWitnessPhonePx >= b.targetWitnessPhonePx;
  axes.push({
    axis: 'phone-legibility',
    status: pxStrong ? 'meets' : pxPass ? 'warning' : 'below',
    actual: {minWitnessPhonePx: round(metrics.minWitnessPhonePx, 1)},
    expected: {minWitnessPhonePx: b.minWitnessPhonePx, targetWitnessPhonePx: b.targetWitnessPhonePx},
    recommendation: pxStrong
      ? 'Рабочие области уверенно читаются на экране 360×640.'
      : pxPass
        ? `Увеличьте крупность ключевого узла до ${b.targetWitnessPhonePx} px (сейчас ${round(metrics.minWitnessPhonePx, 1)} px на 360×640).`
        : `Крупность рабочего узла ниже минимальных ${b.minWitnessPhonePx} px при 360×640; нужен более крупный план или выносная линза.`,
  });

  // 5. word-action
  const muteOk = finite(metrics.muteVisualCoverage) && metrics.muteVisualCoverage >= b.minMuteVisualCoverage;
  const cadenceOk = (metrics.rushedBeatCount ?? 0) === 0 && (metrics.longStaticGapCount ?? 0) === 0;
  const monotonyOk = (metrics.monotonousRunCount ?? 0) === 0;
  axes.push({
    axis: 'word-action',
    status: muteOk && cadenceOk && monotonyOk ? 'meets' : muteOk && cadenceOk ? 'warning' : 'below',
    actual: {
      muteVisualCoverage: round(metrics.muteVisualCoverage, 3),
      rushedBeatCount: metrics.rushedBeatCount ?? 0,
      longStaticGapCount: metrics.longStaticGapCount ?? 0,
      monotonousRunCount: metrics.monotonousRunCount ?? 0,
      maxResultGapSeconds: round(metrics.maxResultGapSeconds, 2),
    },
    expected: {
      minMuteVisualCoverage: b.minMuteVisualCoverage,
      minBeatSeconds: b.minBeatSeconds,
      maxResultGapSeconds: b.maxResultGapSeconds,
      monotonousRunCount: 0,
    },
    recommendation:
      muteOk && cadenceOk && monotonyOk
        ? 'Темп, паузы и бессловесная наглядность соответствуют ориентиру Anatomy.'
        : !muteOk
          ? 'Каждый тезис должен подтверждаться видимым переходом состояния без опоры на субтитры.'
          : !cadenceOk
            ? `Уберите затянутые паузы (> ${b.maxResultGapSeconds} с) и слишком короткие биты (< ${b.minBeatSeconds} с).`
            : 'Разнообразьте ритм длительностей и типов переходов, чтобы избежать монотонного каденса.',
  });

  // 6. visible-result
  const holdOk = finite(metrics.minResultHoldSeconds) && metrics.minResultHoldSeconds >= b.minResultHoldSeconds;
  const noFlash = (metrics.transientFlashCount ?? 0) === 0;
  const persistMeasured = finite(metrics.minPersistentFraction);
  const persistOk = !persistMeasured || metrics.minPersistentFraction >= b.minPersistentFraction;
  axes.push({
    axis: 'visible-result',
    status: holdOk && noFlash && persistOk ? 'meets' : 'below',
    actual: {
      minResultHoldSeconds: round(metrics.minResultHoldSeconds, 2),
      transientFlashCount: metrics.transientFlashCount ?? 0,
      minPersistentFraction: persistMeasured ? round(metrics.minPersistentFraction, 4) : null,
    },
    expected: {
      minResultHoldSeconds: b.minResultHoldSeconds,
      transientFlashCount: 0,
      minPersistentFraction: b.minPersistentFraction,
    },
    recommendation:
      holdOk && noFlash && persistOk
        ? 'Итог каждого действия удерживается в кадре достаточно долго для считывания.'
        : `Обеспечьте удержание видимого результата минимум ${b.minResultHoldSeconds} с без кратковременных вспышек.`,
  });

  // Verify exact alignment with official referenceAxes.
  const axisNames = axes.map((a) => a.axis);
  if (axisNames.length !== referenceAxes.length || referenceAxes.some((name, i) => axisNames[i] !== name)) {
    throw new Error('Internal error: benchmark axes diverged from anatomy-reference-gate referenceAxes');
  }

  const points = axes.reduce((sum, a) => sum + (a.status === 'meets' ? 1 : a.status === 'warning' ? 0.6 : 0), 0);
  // Unobserved measurements must not inherit the zero-defect defaults used
  // for plan diagnostics. Only a complete video measurement earns a score.
  const complete = Number.isSafeInteger(metrics.totalBeats) && metrics.totalBeats > 0 &&
    metrics.measuredBeats === metrics.totalBeats && Number.isSafeInteger(metrics.decodedFrames) &&
    metrics.decodedFrames === Math.round(metrics.durationSeconds * metrics.fps) && metrics.decodedFrames > 0 &&
    ['minSignalToBgRatio', 'minPersistentFraction', 'minWitnessPhonePx', 'minResultHoldSeconds',
      'hookSeconds', 'activeBeatRatio', 'transitionContinuityRatio', 'muteVisualCoverage',
      'maxResultGapSeconds'].every(k => finite(metrics[k]) && metrics[k] >= 0) &&
    ['staticWorkingNodeCount', 'repeatedIllustrationCount', 'transientFlashCount',
      'repeatedActionResultCount', 'cameraOnlyBeatCount', 'uncoupledMetaphorCount',
      'rushedBeatCount', 'longStaticGapCount', 'monotonousRunCount'].every(k => Number.isSafeInteger(metrics[k]) && metrics[k] >= 0);
  const score = complete ? Math.round((points / axes.length) * 100) : null;
  const blockingAxes = axes.filter((a) => a.status === 'below').map((a) => a.axis);

  return {
    profile: b.profile,
    label: b.label,
    score,
    complete,
    meetsAll: complete && blockingAxes.length === 0,
    blockingAxes,
    axes,
    editorialApproval: false,
    independentReviewRequired: true,
  };
}
