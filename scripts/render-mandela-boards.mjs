import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MandelaEffectBoard} from '../src/projects/mandela-effect/Animatic.tsx';

const shots=JSON.parse(fs.readFileSync('projects/mandela-effect/content/shot-plan.json','utf8'));
const labels=['Шторка','Вспоминаем лицо','Мысленный выбор','Глаз без монокля','Сверка с образцом','Ошибочная копия','Повторяется ошибка','Воспоминание','Освобождение','Две даты','Три слова','Запоминаем ряд','А был ли «сон»?','Проверяем список','Исходный след','Две рамки','Лишняя линза','Собранная копия','Оригинал не изменился','Варианты в опыте','Одинаковый выбор','Рисунок по памяти','Предел вывода','Снова оригинал','Сравниваем линзу','Проверка по источнику'];
const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
const out=process.argv[2]??'out/mandela-boards';
fs.mkdirSync(out,{recursive:true});
for(let page=0;page<3;page++){
 const batch=shots.slice(page*9,page*9+9);
 const body=batch.map((s,i)=>{
  const n=page*9+i,x=22+(i%3)*282,y=119+Math.floor(i/3)*533;
  const frame=Math.round((s.from+(s.to-s.from)*.68)*60);
  const scene=renderToStaticMarkup(React.createElement(MandelaEffectBoard,{frame})).replaceAll('mandela-panel','panel-'+n)
   .replace(/^<svg[^>]*>/,'<svg x="'+x+'" y="'+y+'" width="262" height="466" viewBox="0 0 1080 1920">');
  return scene+'<rect x="'+x+'" y="'+y+'" width="262" height="466" fill="none" stroke="#C9C0B2"/>'+
   '<text x="'+x+'" y="'+(y+491)+'" font-size="16" fill="#6C6061">'+String(n+1).padStart(2,'0')+' · '+fmt(s.from)+'–'+fmt(s.to)+'</text>'+
   '<text x="'+x+'" y="'+(y+514)+'" font-size="18" font-weight="700" fill="#262229">'+labels[n]+'</text>';
 }).join('');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="870" height="1734" font-family="DejaVu Sans, sans-serif">'+
 '<rect width="870" height="1734" fill="#F0EADF"/><text x="22" y="52" font-size="31" font-weight="700" fill="#262229">Эффект Манделы</text>'+
 '<text x="22" y="85" font-size="19" fill="#6C6061">Аниматик · планы '+(page*9+1)+'–'+(page*9+batch.length)+' из 26 · 9:16</text>'+body+'</svg>';
 const stem=out+'/mandela-boards-'+(page+1);
 fs.writeFileSync(stem+'.svg',svg);
 execFileSync('ffmpeg',['-v','error','-y','-i',stem+'.svg','-frames:v','1',stem+'.png']);
}
