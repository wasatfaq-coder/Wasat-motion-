import {FORMAT} from '../../theme/format';
import {routeScore} from '../../lib/anatomy-memory-walk';

const fps = FORMAT.fps;
const decadeStart = 3;
export const timeFrames = 49 * fps;
export const timeCuts = [routeScore.totalFrames, 23 * fps, 29 * fps, 37 * fps, 43 * fps, timeFrames];
const ramp = (t: number, a: number, b: number) => {
  const x = Math.min(1, Math.max(0, (t-a)/(b-a)));
  return x*x*(3-2*x);
};

// Each value derives from the absolute Remotion frame. Pausing, jumping and
// rendering frames out of order must leave the same drawing on screen.
export function timePose(frame: number) {
  if (!Number.isSafeInteger(frame) || frame < 0 || frame >= timeFrames) throw Error('Outside time study');
  const scene = timeCuts.findIndex(end=>frame < end);
  const local = (frame-(timeCuts[scene-1]??0))/fps;
  const phase = (a:number,b:number) => ramp(local,a,b);
  return {
    scene, local,
    strips:[phase(0,1.1),phase(.65,1.7)], stack:phase(3.77,5.28),
    hatch:phase(1.86,2.94), tray:phase(2.94,3.89), mark:phase(3.9,5.28),
    calendar:phase(0,1.02), turn:phase(1.12,2.51),
    compare:[phase(2.51,3.45),phase(3.42,4.52)],
    ageLine:phase(4.42,5.75),
    surveyPeriod:local<decadeStart?'year':'decade',
    years:Array.from({length:10},(_,i)=>phase(decadeStart+i*.4,decadeStart+.55+i*.4)),
    // The survey result is a statement, never a numeric length on this diagram.
    span:phase(decadeStart,7.37),
    minuteAngle:local*48, hourAngle:local*4,
    jobs:Array.from({length:4},(_,i)=>phase(.32+i*1.14,1.2+i*1.14)),
    open:phase(.05,.98), photo:phase(.85,2.1), ribbon:phase(2.35,3.9), underline:phase(4.05,5.58),
  };
}
export type TimePose = ReturnType<typeof timePose>;
