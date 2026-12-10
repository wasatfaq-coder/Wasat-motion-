import {FrontalCaption, SvgLabel} from '../components/SvgCopy';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {AnatomySemanticTransition} from '../components/AnatomySemanticTransition';
import {AnatomyStage} from '../lib/anatomy';
import {compileSemanticTransition, type SemanticTerm} from '../lib/anatomy-semantic-transition';
import {COLORS as C} from '../theme/tokens';
import {fontFamily} from '../theme/font';

const term = (id: string, value: string, x: number): SemanticTerm => ({id, value, x, y: 820});
const plan = compileSemanticTransition({
  start: 0.9, end: 2.0,
  before: [term('columns', '8', 218), term('multiply', '×', 365), term('rows', '3', 511), term('equals', '=', 662), term('total', '24', 837)],
  after: [term('columns', '8', 218), term('multiply', '×', 365), term('rows', '4', 511), term('equals', '=', 662), term('total', '32', 857)],
});
export const ANATOMY_SEMANTIC_SECONDS = 3.2;
export function AnatomySemanticTransitionSample() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const seconds = frame / fps;
  // Land the new row before the replacement digits start to appear. Both derive from the same plan.
  const rowStart=plan.start-.20, rowEnd=plan.start+.18;
  const rowT=Math.max(0,Math.min(1,(seconds-rowStart)/(rowEnd-rowStart)));
  const row=rowT*rowT*(3-2*rowT);
  return <AnatomyStage><svg viewBox="0 0 1080 1920" width="100%" height="100%" role="img" fontFamily={fontFamily}
    aria-label="Добавляем один ряд из восьми клеток. 8 × 3 = 24 превращается в 8 × 4 = 32.">
    <rect width="1080" height="1920" fill={C.bg}/>
    <FrontalCaption x="88" y="466" fontSize="57" fontWeight={750} fill={C.ink}>Добавим один ряд</FrontalCaption>
    <AnatomySemanticTransition plan={plan} seconds={seconds} labelHeight={94}/>
    {Array.from({length: 32}, (_, i) => {
      const x=160+i%8*98,y=1000+Math.floor(i/8)*92;
      if(i<24)return <rect key={i} x={x} y={y} width="74" height="68" rx="8" fill={C.fillDark} stroke={C.inkSoft} strokeWidth="4"/>;
      return <g key={i}>
        {row<1&&<rect x={x} y={y} width="74" height="68" rx="8" fill="none" stroke={C.fillDark} strokeWidth="4" strokeDasharray="8 7"/>}
        {row>0&&<rect x={x} y={y+(1-row)*66} width="74" height="68" rx="8" fill={C.accent} stroke={C.inkSoft} strokeWidth="4" opacity={row}/>}
      </g>;
    })}
    <SvgLabel purpose="chart-value" x="540" y="1485" textAnchor="middle" fontSize="44" fontWeight={700} fill={C.ink}>
      {seconds < plan.end ? 'В каждом ряду по 8 клеток' : 'На 8 клеток больше'}
    </SvgLabel>
  </svg></AnatomyStage>;
}
