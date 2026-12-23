import {useCurrentFrame} from 'remotion';
import {AnatomyStage, Kit, anatomyProjection, toRoom} from '../../src/lib/anatomy';
import {Assembly} from '../../src/lib/assembly';
import {monitor, screenCorners, screenChart} from '../../src/lib/device';
import {camFit, boxCorners, screenOf, RoomSvg, breathe} from '../../src/lib/camera';
import {COLORS as C} from '../../src/theme/tokens';
import type {P3} from '../../src/lib/iso';

export function monitorTrial(azimuth: number, frame: number) {
  const P = anatomyProjection(10, azimuth);
  const obj = new Assembly('view-monitor', P, {role: 'secondary'});
  const screen = monitor(obj, [-27, 0, 0], {ui: s => screenChart(P, s, [.3, .7, .5])});
  const corners = screenCorners(screen).map(p => toRoom(p, 10));
  const bounds = boxCorners([-2.9,-1,0],[5.8,1.8,4.6]);
  const rect = {x0:90,x1:886,y0:588,y1:1320};
  const cam = breathe(camFit(bounds, {rect, azimuth, fill:.86,
    pins:[{at:corners[1],box:[-20,-30,20,30]}]}), (frame%180)/179);
  return {obj, screen, corners, cam, P};
}
export function MonitorStudy() {
  const frame = useCurrentFrame(), azimuth = frame < 180 ? 45 : 60;
  const {obj,corners,cam} = monitorTrial(azimuth,frame);
  const [x,y] = screenOf(cam,corners[1]);
  return <AnatomyStage>
    <RoomSvg cam={cam}><Kit svg={obj.svg()}/></RoomSvg>
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" fontFamily="Rubik,system-ui,sans-serif" style={{position:'absolute',inset:0}}>
      <text x="70" y="350" fill={C.ink} fontSize="55" fontWeight="700">Один экран, два вида</text>
      <text x="70" y="406" fill={C.inkSoft} fontSize="36">{azimuth}° · проверка привязки угла</text>
      {corners.map((p:P3,i) => {const [u,v]=screenOf(cam,p);return <circle key={i} cx={u} cy={v} r="10" fill={C.accent} stroke={C.ink} strokeWidth="3"/>;})}
      <path d={`M${x} ${y}L${x+24} ${y-65}H890`} stroke={C.ink} strokeWidth="3" fill="none"/>
      <text x="888" y={y-79} fontSize="30" fill={C.ink} textAnchor="end">Угол экрана</text>
    </svg>
  </AnatomyStage>;
}
