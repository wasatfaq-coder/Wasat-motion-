import {lineArt, type Joint} from '../lib/anatomy-art';
import {SHADE as S} from '../theme/anatomy';
import {COLORS as C, STROKE} from '../theme/tokens';

type StrutSize = {barrel: number; rod: number; clearance: number; engagement: number};

// Distances are measured between pin centres. The rod has a fixed length even inside the sleeve.
export function strutPose(socket: Joint, end: Joint, size: StrutSize) {
  const {barrel, rod, clearance, engagement} = size;
  if (
    ![...socket, ...end, barrel, rod, clearance, engagement].every(Number.isFinite) ||
    Math.min(barrel, rod, engagement) <= 0 ||
    clearance < 0
  )
    throw Error('Invalid telescopic strut');
  const dx = end[0] - socket[0],
    dy = end[1] - socket[1];
  const length = Math.hypot(dx, dy);
  const overlap = barrel + rod - length;
  if (length < Math.max(barrel, rod) + clearance || overlap < engagement)
    throw Error('Strut exceeds its stroke');
  return {socket, end, length, overlap, barrel, rod, angle: (Math.atan2(dy, dx) * 180) / Math.PI};
}

export function AnatomyStrut({pose}: {pose: ReturnType<typeof strutPose>}) {
  const {socket, end, length, angle, barrel, rod} = pose;
  return (
    <g {...lineArt} stroke={C.ink}>
      <g
        data-joint="strut"
        transform={`translate(${socket.join(' ')}) rotate(${angle})`}
        strokeWidth={STROKE.secondary}
      >
        <rect x={length - rod} y="-4" width={rod} height="8" fill={S.top} />
        <rect y="-8" width={barrel} height="16" rx="5" fill={C.accent} />
        <path d={`M${barrel * 0.1}-3H${barrel * 0.84}`} stroke={S.s3} />
      </g>
      {[socket, end].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="8" fill={S.top} />
      ))}
    </g>
  );
}
