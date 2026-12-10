import {Audio} from '@remotion/media';
import {staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import {COLORS as C} from '../../theme/tokens';
import {fontFamily} from '../../theme/font';

const words=['Кровать','Подушка','Отдых'];
const icons=[
  'M0 50V0M0 34H86V52M12 17H78Q86 17 86 31H0M10 15V8H30V16',
  'M2 5Q38 14 79 4Q67 27 80 46Q39 38 2 47Q13 24 2 5Z',
  'M4 28Q23 70 72 26M0 21L10 38M77 18L68 36',
];
function slide(t:number,start:number,duration:number){
  const u=Math.max(0,Math.min(1,(t-start)/duration));
  return u*u*(3-2*u);
}
export function MandelaWordStudy(){
  const t=useCurrentFrame()/useVideoConfig().fps;
  const cover=slide(t,7.25,.9)-slide(t,14,1.3);
  const candidate=slide(t,10,.65);
  const compare=slide(t,15.4,1.2);
  return <><Audio src={staticFile('mandela-effect/audio/vo/word-study.mp3')}/><svg viewBox="0 0 1080 1920" width="100%" height="100%" fontFamily={fontFamily} fill={C.ink}>
    <rect width="1080" height="1920" fill={C.bg}/>
    <text x="100" y="350" fontSize="66" fontWeight="700">{t<8?'Запомни три слова':t<14?'Было ли слово «сон»?':'Сверим с оригиналом'}</text>
    <rect x="108" y="510" width="852" height="660" rx="28" fill={C.fillDark}/>
    <rect x="96" y="492" width="852" height="660" rx="28" stroke={C.ink} strokeWidth="5" fill={C.fillLight}/>
    <text x="152" y="586" fontSize="34" fill={C.inkSoft}>Исходный список</text>
    {words.map((word,i)=>{
      const enter=slide(t,[2.3,4,5.7][i],.6);
      return <g key={word} transform={`translate(${-75*(1-enter)} ${680+158*i})`} opacity={enter}>
        <path d={icons[i]} transform="translate(152 -30)" fill="none" stroke={C.ink} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round"/>
        <text x="315" y="20" fontSize="60">{word}</text>
        <path d="M145 67H895" stroke={C.fillDark} strokeWidth="3"/>
      </g>;
    })}
    {cover>0&&<rect x="101" y="612" width="840" height={530*cover} rx="15" fill={C.fillMid} stroke={C.inkSoft} strokeWidth="3"/>}
    <g transform={`translate(${265+48*compare} ${1360-95*candidate+35*compare})`} opacity={candidate}>
      <rect width="465" height="140" rx="22" fill={C.fillLight} stroke={C.accent} strokeWidth="7"/>
      <text x="232" y="92" textAnchor="middle" fontSize="66" fontWeight="700">{compare===1?'Сон':'Сон?'}</text>
    </g>
    <text x="540" y="1540" textAnchor="middle" fontSize="43" opacity={slide(t,21,.7)}>Связано по смыслу. В списке отсутствует.</text>
  </svg></>;
}
