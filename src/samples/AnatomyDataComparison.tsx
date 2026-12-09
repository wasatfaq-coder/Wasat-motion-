import {useCurrentFrame, useVideoConfig} from 'remotion';
import {z} from 'zod';
import {FrontalChart, FrontalLayer} from '../components/Frontal';
import {AnatomyStage} from '../lib/anatomy';
import {progress} from '../lib/anim';
import {COLORS} from '../theme/tokens';
import {fontFamily} from '../theme/font';

export const comparisonSchema = z.object({
  question: z.string().trim().min(1).max(28),
  unit: z.string().trim().min(1).max(12),
  source: z.string().trim().min(1).max(36),
  data: z.array(z.object({
    label: z.string().trim().min(1).max(8),
    value: z.number().min(-99999).max(99999),
  })).min(2).max(4),
});

export const comparisonDefaults: z.infer<typeof comparisonSchema> = {
  question: 'Как менялась температура?',
  unit: '°C',
  source: 'Учебные значения температуры',
  data: [{label: 'Утро', value: -3}, {label: 'День', value: 4}, {label: 'Вечер', value: 0}],
};

export function AnatomyDataComparison(props: z.infer<typeof comparisonSchema>) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {question, unit, source, data} = comparisonSchema.parse(props);
  return (
    <AnatomyStage>
      <FrontalLayer>
        <rect width={1080} height={1920} fill={COLORS.bg} />
        <text x={540} y={600} fontFamily={fontFamily} fill={COLORS.ink} fontSize={48} fontWeight={700} textAnchor="middle">{question}</text>
        <FrontalChart x={120} y={750} w={840} h={560} kind="bar" data={data} unit={unit}
          source={source} progress={progress(frame, fps, 0.3, 2.4)} highlight={data.length - 1} />
      </FrontalLayer>
    </AnatomyStage>
  );
}
