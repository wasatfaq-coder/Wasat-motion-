const metal = {
  silver: ['#9F9DA5','#B9B7BE','#D5D4D8','#E2E1E4','#ECEBED'],
  gray: ['#5C5B64','#72707A','#83818B','#92909A','#A9A7AF'],
  black: ['#282830','#33333C','#3B3B44','#43434C','#4D4D55'],
  foil: ['#8C735A','#A48B6B','#AD926C','#B59C74','#C5AC81'],
} as const;
export const FE_FACE = {silver:metal.silver[4],silvery:metal.silver[2],shade:metal.gray[2],black:metal.black[0],gray:metal.gray[4],foil:metal.foil[4],textLight:'#E5E3E4'} as const;
export const FE_MATERIAL_CSS = Object.entries(metal).map(([id,t]) =>
  `.iso .iso-solid.fe-${id}{--anatomy-paper:${t[3]};--anatomy-top:${t[4]};--anatomy-shade-0:${t[0]};--anatomy-shade-1:${t[1]};--anatomy-shade-2:${t[2]};--anatomy-shade-3:${t[3]}}`).join('\n')+'\n.iso .iso-solid.fe-foil .iso-line.iso-edge{stroke-width:.4px}';
