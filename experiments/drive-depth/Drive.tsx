import {Shape, Path, BackSide} from 'three';
import {crank as D, type CrankPose} from '../../src/lib/anatomy-crank';
import {COLORS as C} from '../../src/theme/tokens';
import {SHADE as S} from '../../src/theme/anatomy';

// Coordinates are local to the wheel. The camera looks along -Z.
// Solids have separate front and side tones, with ink on the front rim.
type At = [number, number, number];
type Surface = {at: At; color?: string; side?: string};

function Block({at, size, color = S.s2, side = S.s0, line = 3}: Surface & {size: At; line?: number}) {
  const [w, h, d] = size;
  return <group position={at}>
    <mesh>
      <boxGeometry args={[w + 3, h + 3, d + 3]} />
      <meshBasicMaterial side={BackSide} color={C.ink} />
    </mesh>
    <mesh><boxGeometry args={size} /><meshBasicMaterial color={side} /></mesh>
    <mesh position-z={d / 2 + 0.06}>
      <planeGeometry args={[w, h]} /><meshBasicMaterial color={C.ink} />
    </mesh>
    <mesh position-z={d / 2 + 0.12}>
      <planeGeometry args={[w - line * 2, h - line * 2]} /><meshBasicMaterial color={color} />
    </mesh>
  </group>;
}

function Disc({at, r, depth, color = S.s2, side = S.s0, line = 3}: Surface & {r: number; depth: number; line?: number}) {
  return <group position={at}>
    <mesh rotation-x={Math.PI / 2}>
      <cylinderGeometry args={[r + 1.5, r + 1.5, depth + 3, 80]} />
      <meshBasicMaterial side={BackSide} color={C.ink} />
    </mesh>
    <mesh rotation-x={Math.PI / 2}>
      <cylinderGeometry args={[r, r, depth, 80]} /><meshBasicMaterial color={side} />
    </mesh>
    <mesh position-z={depth / 2 + 0.06}>
      <circleGeometry args={[r, 80]} /><meshBasicMaterial color={C.ink} />
    </mesh>
    <mesh position-z={depth / 2 + 0.12}>
      <circleGeometry args={[r - line, 80]} /><meshBasicMaterial color={color} />
    </mesh>
  </group>;
}

function Bolt({at}: {at: At}) {
  return <group position={at}>
    <Disc at={[0, 0, 1]} r={10} depth={4} color={S.top} line={2.5} />
    <mesh rotation-z={0.78} position-z={3.5}>
      <planeGeometry args={[13, 2.5]} /><meshBasicMaterial color={C.ink} />
    </mesh>
  </group>;
}

const rim = new Shape();
rim.absarc(0, 0, 207, 0, 2 * Math.PI, false);
const bore = new Path();
bore.absarc(0, 0, 168, 0, 2 * Math.PI, true);
rim.holes.push(bore);

function Wheel({angle}: {angle: number}) {
  return <group rotation-z={-angle}>
    <mesh position-z={-71}>
      <extrudeGeometry args={[rim, {depth: 28, bevelEnabled: false, curveSegments: 48}]} />
      <meshBasicMaterial attach="material-0" color={S.s2} />
      <meshBasicMaterial attach="material-1" color={S.s0} />
    </mesh>
    {([168, 179, 195, 204] as const).map(r =>
      <mesh key={r} position-z={-42.7}>
        <ringGeometry args={[r, r + 3, 96]} />
        <meshBasicMaterial color={r === 195 ? S.top : C.ink} />
      </mesh>)}
    {Array.from({length: 6}, (_, i) => <group key={i} rotation-z={i * Math.PI / 3}>
      <Block at={[0, 105, -58]} size={[49, 132, 26]} />
      <Block at={[0, 103, -44]} size={[20, 86, 2]} color={S.s1} line={2} />
      <Bolt at={[0, 189, -42]} />
    </group>)}
    <Block at={[0, -108, -34]} size={[128, 43, 18]} color={S.s1} />
    <Block at={[0, 58, -33]} size={[70, 120, 20]} color={S.s1} />
    <Disc at={[0, 0, -58]} r={37} depth={32} color={S.s1} />
    <Disc at={[0, 0, -26]} r={55} depth={38} />
    <Disc at={[0, 0, -5]} r={39} depth={6} color={S.s0} />
    <Disc at={[0, 0, 0]} r={29} depth={4} color={S.s3} />
    <Bolt at={[0, 0, 3]} />
    <Disc at={[0, D.radius, -30]} r={35} depth={26} color={S.s0} />
    <Disc at={[0, D.radius, -3]} r={17} depth={28} color={S.s1} />
  </group>;
}

function Frame() {
  return <>
    <mesh position={[0, -291, -48]} rotation-x={-Math.PI / 2} scale={[352, 136, 1]}>
      <circleGeometry args={[1, 80]} /><meshBasicMaterial color={C.ink} transparent opacity={0.12} />
    </mesh>
    <Block at={[0, -267, -48]} size={[620, 44, 178]} color={S.s1} />
    <Block at={[0, -250, -48]} size={[584, 10, 178.5]} color={S.s3} line={2} />
    <Block at={[0, 190, -114]} size={[320, 864, 52]} color={S.s1} />
    <Block at={[0, 612, -44]} size={[317, 24, 88]} color={S.s2} />
    <Block at={[0, 423, -83]} size={[120, 350, 8]} color={S.s0} />
    <Disc at={[0, 0, -85]} r={232} depth={22} />
    <Disc at={[0, 0, -74]} r={218} depth={3} color={S.s0} />
    <Disc at={[0, 0, -72]} r={200} depth={1} color={S.s3} />
    {[-1, 1].map(s => <group key={s}>
      <Block at={[s * (D.rail + 27), 430, -30]} size={[54, 364, 116]} color={S.s3} />
      <Block at={[s * 102, 430, 29]} size={[9, 350, 2]} line={1} color={S.s0} />
      {[268, 428, 586].map(y => <Bolt key={y} at={[s * 122, y, 29]} />)}
      <Block at={[s * 209, -213, -92]} size={[98, 64, 106]} />
      <Bolt at={[s * 256, -268, 42]} />
    </group>)}
  </>;
}

const {halfSlot: slot, shoe, span} = D;
export function Drive({pose}: {pose: CrankPose}) {
  const y = D.axisY - pose.pinY;
  return <>
    <Frame />
    <Wheel angle={pose.angle} />
    <group position-y={y}>
      <Block at={[0, span, -10]} size={[D.rail * 2, 96, 42]} />
      <Block at={[0, (span + 56) / 2, 25]} size={[46, span - 56, 28]} />
      <Block at={[0, (span + 56) / 2, 39.6]} size={[12, span - 112, 1]} color={S.s3} line={1.5} />
      <Block at={[0, span, 43]} size={[86, 48, 8]} color={S.s1} />
      {[-1, 1].map(s => <group key={s}>
        <Bolt at={[s * 21, span, 47]} />
        <Bolt at={[s * 58, span - 19, 11]} />
        <Bolt at={[s * 58, span + 19, 11]} />
        <Block at={[0, s * (shoe + 11), 25]} size={[374, 22, 30]} />
        <Block at={[s * (slot + 13), 0, 25]} size={[26, shoe * 2, 30]} />
        <Bolt at={[s * (slot + 13), 0, 40]} />
      </group>)}
      <group position-x={pose.dx}>
        <Block at={[0, 0, 25]} size={[shoe * 2, shoe * 2, 30]} color={S.s0} />
        <Disc at={[0, 0, 42]} r={28} depth={4} color={S.s3} />
        <Disc at={[0, 0, 49]} r={23} depth={10} color={C.accent} side={S.litShade} />
        <mesh position-z={54.5} rotation-z={-pose.angle}>
          <planeGeometry args={[17, 4]} /><meshBasicMaterial color={S.top} />
        </mesh>
      </group>
    </group>
  </>;
}
