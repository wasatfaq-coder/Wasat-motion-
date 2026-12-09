import type {AnatomyAutoDraft} from '../lib/anatomy-auto-draft';

// Authored procedural teaching model, not the dimensions or mechanism of a real product.
export const autoDraftExample:AnatomyAutoDraft={
 version:1,title:'Что видно после снятия крышки?',maker:'Wasat demonstration author',audience:'Без технической подготовки',
 finalAnswer:'Крышка скрывает путь детали; открытая площадка показывает, где она останавливается.',limitSeconds:8,
 sources:[{id:'design-note',url:'https://github.com/wasatfaq-coder/Wasat-motion-/blob/df3cc782ab39d5cdf5a785de3596050659a52e08/docs/anatomy-causal-payoff.md',locator:'Контракт причинной постановки; геометрия демонстрационная'}],
 parts:[
  {id:'base',purpose:'Неподвижное основание на весь путь',shape:'round',at:[0,0,0],size:[127,90,11],marks:'fasteners'},
  {id:'track',purpose:'Видимая площадка под движущейся деталью',shape:'round',at:[0,0,11],size:[92,39,3],marks:'grooves',restsOn:'base'},
  {id:'lid',purpose:'Крышка закрывает площадку в исходном кадре',shape:'round',at:[-6,0,28],size:[115,77,18],marks:'fasteners'},
  {id:'slug',purpose:'Круглая деталь перемещается и доходит до упора',shape:'disc',at:[-30,0,14],size:[25,25,11],marks:'fasteners',restsOn:'track'},
  {id:'stop',purpose:'Неподвижный упор на конце площадки',shape:'round',at:[40,0,14],size:[12,32,8],marks:'grooves'},
 ],
 steps:[
  {id:'opening',focus:'lid',question:'Что скрывает крышка?',action:'Крышка поднимается над площадкой',result:'Деталь и направляющая становятся видны',
   heading:'Что под крышкой?',seconds:3.8,sources:['design-note'],changes:[{part:'lid',kind:'move',to:[-17,22,98]}]},
  {id:'travel',focus:'slug',question:'До куда доходит деталь?',action:'Деталь скользит по открытой площадке',result:'Деталь останавливается у упора',
   heading:'Куда движется деталь?',answerTo:'opening',handoff:'Под поднятой крышкой остаётся открытая площадка',seconds:3.8,
   sources:['design-note'],changes:[{part:'slug',kind:'move',to:[21.5,0,14]},{part:'slug',kind:'mark'}]},
 ]
};
