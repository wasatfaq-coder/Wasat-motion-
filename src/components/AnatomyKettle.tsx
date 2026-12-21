import {hinge, lineArt, type Joint} from '../lib/anatomy-art';
import {SHADE as S} from '../theme/anatomy';
import {COLORS as C, SHADOW, STROKE} from '../theme/tokens';

export const lidPin: Joint = [540, 293];
export const lidPose = (open: number) => hinge(lidPin, 65 * open);

// Stylised electric kettle. The lip sits behind the near wall of the vessel.
export function AnatomyKettle({open}: {open: number}) {
  const [x, y] = lidPin;
  return (
    <g {...lineArt} stroke={C.ink} fill="none">
      <ellipse
        cx="371"
        cy={768 + SHADOW.drop}
        rx="253"
        ry="43"
        fill={SHADOW.color}
        opacity={SHADOW.opacity}
        stroke="none"
      />
      <path d="M124 706v34a226 49 0 0 0 452 0v-34" fill={S.s0} />
      <ellipse cx="350" cy="706" rx="226" ry="49" fill={S.s2} />
      <path d="M133 746a218 44 0 0 0 434 0" stroke={S.s2} strokeWidth={STROKE.secondary} />
      <path
        d="M508 303C697 253 753 325 717 467C696 549 644 601 551 643L533 587C627 545 649 494 665 423C680 358 646 334 524 366Z"
        fill={S.s0}
      />
      <path
        d="M513 306C692 265 729 331 700 452Q669 565 549 624L533 587C627 545 649 494 665 423C680 358 646 334 524 366Z"
        fill={C.inkSoft}
      />
      <path d="M579 315Q712 295 683 414" stroke={S.faint} strokeWidth={STROKE.secondary} />
      <path d="M193 363Q125 358 68 309L4 312Q56 373 90 458Q111 492 164 501Z" fill={S.s1} />
      <path d="M8 312Q90 383 169 388L182 469L115 450Z" fill={S.s3} stroke="none" />
      <path d="M4 312Q36 282 68 309Q34 322 4 312Z" fill={C.inkSoft} />
      <path
        d="M159 301Q149 387 130 507Q116 625 126 683C134 766 568 766 575 683Q587 590 563 459L541 301Z"
        fill={S.s2}
      />
      <path
        d="M417 349Q498 350 540 312L562 459Q585 596 573 681Q567 724 440 738Q491 592 417 349"
        fill={S.s1}
        stroke="none"
      />
      <path d="M509 337Q551 500 532 699L484 716Q515 562 469 345" fill={S.s0} stroke="none" />
      <path d="M191 332Q153 529 164 679L203 694Q191 531 224 344" fill={S.top} stroke="none" />
      <path d="M125 661C131 738 568 738 577 661" strokeWidth={STROKE.secondary} />
      <path d="M125 674C136 754 568 754 575 674" stroke={S.top} />
      <path d="M514 310L574 298L587 355L523 374Z M531 579L580 567L590 625L540 644Z" fill={S.s3} />
      {[338, 609].map((v) => (
        <g key={v} transform={`translate(${v === 338 ? 551 : 561} ${v})`} strokeWidth={STROKE.secondary}>
          <circle r="10" fill={S.s1} />
          <path d="M-5 4l10-8" />
        </g>
      ))}
      <rect x="310" y="406" width="79" height="239" rx="38" fill={S.s1} />
      <rect x="321" y="415" width="57" height="220" rx="28" fill={S.top} strokeWidth={STROKE.secondary} />
      <path d="M323 500q12-7 27 0t26 0v103q0 29-26 29t-27-29Z" fill={S.lo} stroke="none" />
      {[449, 484, 519, 554, 589].map((v, i) => (
        <path key={v} d={`M324 ${v}h${i % 2 ? 12 : 26}`} strokeWidth={STROKE.secondary} />
      ))}
      <ellipse cx="350" cy="301" rx="191" ry="48" fill={S.top} />
      <ellipse cx="350" cy="301" rx="174" ry="38" fill={C.inkSoft} />
      <path d="M197 317Q334 278 503 317Q353 358 197 317" fill={S.lo} stroke="none" />
      <g data-joint="lid" transform={lidPose(open).transform}>
        <path d="M168 294v10a182 40 0 0 0 364 0v-10Z" fill={S.s0} />
        <ellipse cx="350" cy="294" rx="182" ry="40" fill={S.s3} />
        <ellipse cx="350" cy="288" rx="150" ry="31" fill={S.top} strokeWidth={STROKE.secondary} />
        <path d="M305 262L313 287Q351 302 387 287L395 262" fill={S.s1} />
        <ellipse cx="350" cy="262" rx="45" ry="13" fill={S.s3} />
        <rect x="494" y="282" width="46" height="22" rx="4" fill={S.s2} />
      </g>
      <circle cx={x} cy={y} r="18" fill={C.accent} />
      <circle cx={x} cy={y} r="6" fill={S.top} strokeWidth={STROKE.secondary} />
    </g>
  );
}
