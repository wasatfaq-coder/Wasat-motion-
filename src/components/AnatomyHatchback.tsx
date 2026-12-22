import {hinge, lineArt, type Joint} from '../lib/anatomy-art';
import {SHADE as S} from '../theme/anatomy';
import {COLORS as C, SHADOW, STROKE} from '../theme/tokens';

import {AnatomyStrut, strutPose} from './AnatomyStrut';
const spring = {barrel: 130, rod: 130, clearance: 8, engagement: 12};
export const roofPin: Joint = [704, 169];
const socket: Joint = [664, 298];
export const hatchPose = (open: number) => {
  const lid = hinge(roofPin, -77 * open);
  const end = lid.point([795, 238]);
  return {lid, strut: strutPose(socket, end, spring)};
};

function Wheel({x}: {x: number}) {
  return (
    <g transform={`translate(${x} 403)`}>
      <circle r="82" fill={C.inkSoft} />
      <circle r="72" stroke={S.lo} strokeWidth={STROKE.micro} />
      <circle r="58" fill={S.s1} />
      <circle r="49" fill={C.inkSoft} />
      {Array.from({length: 5}, (_, i) => (
        <g key={i} transform={`rotate(${i * 72})`}>
          <path d="M-9-8L-14-47Q0-52 14-47L9-8" fill={S.s3} strokeWidth={STROKE.secondary} />
          <path d="M0-19L-5-43H3Z" fill={S.s0} stroke="none" />
        </g>
      ))}
      <circle r="18" fill={S.s2} />
      <circle r="9" strokeWidth={STROKE.secondary} />
    </g>
  );
}

// Side elevation with an exposed gas spring. Both sockets stay visible throughout the swing.
export function AnatomyHatchback({open}: {open: number}) {
  const {lid, strut} = hatchPose(open);
  return (
    <g {...lineArt} fill="none" stroke={C.ink}>
      <ellipse
        cx="451"
        cy={481 + SHADOW.drop}
        rx="425"
        ry="21"
        stroke="none"
        fill={SHADOW.color}
        opacity={SHADOW.opacity}
      />
      <path d="M99 304H807L845 399L780 416H98Z" fill={C.ink} />
      {[182, 709].map((x) => (
        <Wheel key={x} x={x} />
      ))}
      <path
        d="M18 399L19 361L34 342L43 311Q73 281 230 265L368 185Q416 154 513 155L705 160L786 315L877 325L882 344L893 358L886 400L807 414C806 271 613 273 611 415H280C279 274 84 272 84 415L36 410Z"
        fill={S.s2}
      />
      <path
        d="M49 307Q114 279 230 268L375 186Q416 160 516 161L693 166L744 216L673 262L264 278Z"
        fill={S.top}
        stroke="none"
      />
      <path d="M108 321L771 281L735 313Q647 301 617 370L279 383Q252 304 174 311Z" fill={S.s3} stroke="none" />
      <path
        d="M282 411L296 385L603 377L609 411ZM26 379H82L74 407L38 403Z M819 376L889 365L883 396L810 407Z"
        fill={S.s0}
        stroke="none"
      />
      <path d="M270 263L383 196Q412 176 499 176H665L741 241L712 248Z" fill={C.inkSoft} />
      <path
        d="M307 254L391 202Q429 182 481 185L475 248Z M504 185H585L609 242L499 248Z M606 185H661L716 236L630 240Z"
        fill={S.s1}
        strokeWidth={STROKE.secondary}
      />
      <path d="M341 249L406 209L448 193L400 247ZM542 191H582L539 242L512 241Z" fill={S.s3} stroke="none" />
      <path
        d="M291 269L278 306L313 386H484L490 257M493 386H572Q612 319 610 303L613 254M72 319L737 275"
        strokeWidth={STROKE.secondary}
      />
      <path d="M298 401H595" stroke={C.inkSoft} />
      {[421, 548].map((x) => (
        <rect
          key={x}
          x={x}
          y={x === 421 ? 280 : 271}
          width="42"
          height="10"
          rx="5"
          fill={S.s0}
          strokeWidth={STROKE.secondary}
        />
      ))}
      <path d="M315 268L299 254L297 229Q304 222 334 231L337 250L324 251L332 266Z" fill={S.s1} />
      <path d="M43 310L121 297L94 323L37 335Z" fill={S.top} />
      <path d="M43 351L81 346M37 361L76 357M824 381L867 377" strokeWidth={STROKE.secondary} />
      <path d="M704 169L712 204L789 324L877 331L875 321L799 309Z" fill={C.inkSoft} />
      <path d="M803 335L878 330V351L821 358Z" fill={S.s1} />
      <g data-joint="hatch" transform={lid.transform}>
        <path d="M697 169L705 154L749 157L746 174L858 262L881 302L880 329L793 310L758 241Z" fill={S.s2} />
        <path d="M726 178L745 180L854 265L786 260Z" fill={C.inkSoft} />
        <path d="M850 280L868 289L877 313L859 307Z" fill={S.s0} strokeWidth={STROKE.secondary} />
        <path d="M706 160L740 163" stroke={S.top} />
      </g>
      <path d="M629 305L637 262L726 254L753 293L702 305Z" fill={C.inkSoft} strokeWidth={STROKE.secondary} />
      <path d="M638 304L644 283L670 274L688 296L678 310Z" fill={S.s1} strokeWidth={STROKE.secondary} />
      <circle cx={roofPin[0]} cy={roofPin[1]} r="8" fill={S.top} />
      <AnatomyStrut pose={strut} />
    </g>
  );
}
