import assert from 'node:assert/strict';
import {checkCodeOnlyVisuals} from './lib/code-only-visuals.mjs';

const path = 'src/projects/first/scenes/Scene01.tsx';
const character = {id:'courier',role:'доставляет заявку',silhouette:'узкая спина, короткие рукава',clothing:'жилет',props:['сумка'],designSource:path};
const checks = (source, policy=true, scenes={}, characters=[]) => {
  const messages=[];
  checkCodeOnlyVisuals({codeOnlyVisuals:{required:policy,characters},scenes},[{path,source}],(severity,msg)=>{assert.equal(severity,'error');messages.push(msg);});
  return messages.join('\n');
};

assert.equal(checks("import {Mannequin} from '../../../lib/rig'; const a=staticFile('sfx/chime.wav'); const fonts='url(/fonts/f.woff2)'; const p=<svg><path id='p' d='M0 0H44'/><use href='#p'/><g fill='url(#grad)'/></svg>;"),'');
assert.equal(checks('<svg><rect width={10}/></svg>', true, {one:{characters:['courier']}}, [character]),'');
assert.equal(checks("<img src='hero.png'/>", false),'');
for (const [source, expected] of [
  ["import Pic from './thing.svg?raw';", /visual asset/],
  ["import Mesh from './unreviewed.glb';", /visual asset/],
  ["loader.loadAsync('unreviewed.glb');", /visual asset loading/],
  ["export {default} from './thing.png';", /visual asset/],
  ["const p=import('./' + 'x.webp');", /visual asset/],
  ["import {Img as Stock} from 'remotion'; <Stock src={path}/>;", /forbidden/],
  ["const p=<svg><image href={dynamic}/></svg>;", /forbidden/],
  ["<svg><use href='//host.test/icons.svg#logo'/></svg>", /local SVG fragment/],
  ["<svg><use href={name}/></svg>", /local SVG fragment/],
  ["const p='<image href=\"/example\"/>'; ", /embedded image/],
  ["const p='<use href=\"/example.svg#point\"/>'; ", /local fragments/],
  ["const p=staticFile('anim/video.mp4');", /visual asset loading/],
  ["const p=new URL('./outside.svg',import.meta.url);", /visual asset loading/],
  ["const p='url(https://host.test/image)';", /external CSS/],
  ["import {Old} from '../../second/Characters';", /imports another topic/],
  ["const p=fetch('https://host.test/sticker');", /external content/],
]) assert.match(checks(source),expected,source);
assert.match(checks('<g/>', true, {one:{characters:['missing']}}), /undeclared character/);
assert.match(checks('<g/>', true, {}, [character]), /not assigned/);
assert.match(checks('<g/>', true, {one:{characters:['courier']}}, [{...character,designSource:'src/projects/second/characters.tsx'}]), /this topic/);
assert.match(checks('<g/>', true, {one:{characters:['courier','copy']}}, [character,{...character,id:'copy'}]), /same design/);
console.log('code-only visuals: SVG, media barriers, opt-in and character records checked');
