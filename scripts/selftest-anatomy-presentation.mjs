import assert from 'node:assert/strict';
import {checkPresentation,recommendPresentation,presentationKinds} from './lib/anatomy-presentation.mjs';
assert.equal(recommendPresentation(presentationKinds).length,7);
assert.equal(recommendPresentation(['assembly','assembly']).length,1);
assert.equal(recommendPresentation(['assembly'])[0].example,'AnatomySpatialReveal');
assert.throws(()=>recommendPresentation(['wat']));
const test=(show,demos=[])=>{
 const reg={eventDirection:{presentation:{enabled:true,mainQuestion:'почему?',visualAnswer:'включается клетка',openingProof:'первая ячейка'},scenes:{a:{presentation:{why:'видна причина',phoneEvidence:'меняется поле',stayOrMove:'показать обе стороны',...show},demonstrations:demos}}}};
 const warning=[];checkPresentation(reg,{scenes:[{id:'a'}]},(_,m)=>warning.push(m));return warning.join(' ');
};
assert.equal(test({kind:'assembly',format:'assembly-cutaway'},[{type:'live-section'}]),'');
assert.equal(test({kind:'comparison',format:'paired-cases'},[{type:'one-variable'}]),'');
assert.match(test({kind:'comparison',format:'paired-cases'},[{type:'live-section'}]),/outside/);
assert.match(test({kind:'abstract',format:'mapped-metaphor',metaphor:{represents:'память'}}),/distinct limit/);
assert.equal(test({kind:'abstract',format:'mapped-metaphor',metaphor:{represents:'слои внимания',limit:'это не схема нейронов'}}),'');
assert.match(test({kind:'evidence',format:'chart'}),/units/);
assert.match(test({kind:'chronology',format:'timeline',causeClaim:true}),/causality/);
assert.equal(test({kind:'location',format:'map'}),'');
console.log('Anatomy presentation: 7 routes, metaphor limits, chart units and time-order checks pass');
