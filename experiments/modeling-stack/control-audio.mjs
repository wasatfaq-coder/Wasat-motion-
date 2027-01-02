import {FPS,FRAME_COUNT} from './control-direction.mjs';
export const RATE=48000;
export function contactWave(events){
 // Authored non-musical diagnostic metal click; event sample is bound to the exact 60fps contact.
 const samples=new Int16Array(FRAME_COUNT/FPS*RATE);
 for(const event of events){
  if(!Number.isInteger(event.frame)||event.frame<0||event.frame>=FRAME_COUNT)throw Error('invalid audio event frame');
  const start=event.frame*RATE/FPS;
  for(let i=0;i<Math.floor(.085*RATE);i++){
   const t=i/RATE,decay=Math.exp(-t*70),attack=Math.min(1,i/10),value=(.72*Math.sin(2*Math.PI*1220*t)+.28*Math.sin(2*Math.PI*2750*t))*decay*attack;
   samples[start+i]=Math.round(value*5000);
  }
 }
 const wav=Buffer.alloc(44+samples.length*2);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);
 wav.writeUInt16LE(1,22);wav.writeUInt32LE(RATE,24);wav.writeUInt32LE(RATE*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
 wav.write('data',36);wav.writeUInt32LE(samples.length*2,40);
 for(let i=0;i<samples.length;i++)wav.writeInt16LE(samples[i],44+i*2);
 return {wav,samples,events:events.map(e=>({...e,sample:e.frame*RATE/FPS}))};
}
