// Test-only plans. The rubric rates hypothesized editorial fit, not actual media.
export const reasons={
 clarity:'One tracked object gives the viewer a clear question',
 factualAccuracy:'The proposed depiction leaves the underlying values unchanged',
 causality:'The change of the named input precedes a visible result',
 actionExpressiveness:'The target makes a distinguishable change of state',
 originality:'This proposal introduces a different physical interpretation',
 visualAppeal:'The focal subject remains prominent within the composition',
 animationPotential:'The before and after poses can be staged together',
 attention:'The result gives the opening question a specific payoff',
 phoneReadability:'The central witness occupies a readable area of the phone',
 anatomyStyle:'The proposed geometry supports restrained colors and clear contours',
 cognitiveLoad:'The viewer can follow the same focal detail throughout',
};
export const assessment=(score=3,overrides={})=>Object.fromEntries(Object.entries(reasons).map(([k,reason])=>[
 k,{score:overrides[k]??score,reason},
]));
export const rejectOption=(idea,verdict,why)=>({idea,verdict,why,assessment:assessment(1)});
export function physicalExplanation(scene,{question='Как меняется состояние видимой детали?',literal='Показать настоящее движение детали',comparison='Сопоставить две фазы работы детали'}={}){
 const explanation={domain:'visible',question,choice:'literal',why:'Видимое движение прямо объясняет результат без дополнительной модели.',options:{
  literal:{idea:literal,verdict:'visible',action:scene.action.what,result:scene.result,newConcepts:[],assessment:assessment(4)},
  comparison:{idea:comparison,verdict:'visible',action:'Поставить разные состояния детали рядом',result:'Положение детали в двух видах различается',newConcepts:[],assessment:assessment(3)},
  metaphor:rejectOption('Показать соответствующее движение другой детали','misleading','Смена устройства меняет сам вопрос, а не только способ показа.'),
  mechanism:rejectOption('Придумать систему передачи движения','not-applicable','Новое устройство скрыло бы действие наблюдаемой детали исходного предмета.'),
  combined:rejectOption('Показать сравнение в сочетании с устройством','not-applicable','Совмещённая картина не добавляет причины к видимому механическому действию.'),
 }};
 const invention={version:1,applicability:'not-applicable',reason:'Вопрос касается видимой детали и её непосредственно наблюдаемого действия.',question,candidates:[],selectedCandidateId:null};
 return {explanation,invention};
}
