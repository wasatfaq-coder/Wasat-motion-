import {useCurrentFrame} from 'remotion';
import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {AnatomyStage, Kit, toRoom} from '../../lib/anatomy';
import {
  actorMechanismCamera,
  actorMechanismConfig,
  actorMechanismState,
  assertActorMechanismContract,
  buildActorMechanismAssembly,
} from '../../lib/anatomy-actor-mechanism';
import {RoomSvg, screenOf} from '../../lib/camera';
import {COLORS as C, STROKE} from '../../theme/tokens';

export const actorMechanismFrames = actorMechanismConfig.frames;

const CAM = actorMechanismCamera(45);

const COPY = [
  ['01   /   ПОДХОД', 'Путь перекрыт шлагбаумом', 'Группа ждёт; герой идёт к пульту.'],
  ['02   /   КОНТАКТ', 'Рычаг запускает сигнал', 'Рука жмёт рычаг, импульс идёт к приводу.'],
  ['03   /   ОТКРЫТИЕ', 'Привод поднимает барьер', 'Проход открывается по приходу сигнала.'],
  ['04   /   РЕАКЦИЯ ГРУППЫ', 'Соседи идут по пути', 'Группа трогается после открытия.'],
] as const;

export function actorMechanismStudy(frame: number) {
  const state = actorMechanismState(frame);
  if (frame === actorMechanismConfig.frames - 1) {
    assertActorMechanismContract([
      actorMechanismState(0),
      actorMechanismState(150),
      actorMechanismState(230),
      state,
    ]);
  }
  return state;
}

export function ActorMechanismFrame({frame}: {frame: number}) {
  const state = actorMechanismStudy(frame);
  const {svg} = buildActorMechanismAssembly(state, 45);
  const [label, title, note] = COPY[state.chapter];
  const {unitsPerRoom, consolePos, gateBarrierY} = actorMechanismConfig;
  const project = (x: number, y: number) => screenOf(CAM, toRoom([x, y, 0], unitsPerRoom));
  const lanePoly = [project(-14, -18), project(14, -18), project(14, 22), project(-14, 22)]
    .map((p) => p.join(','))
    .join(' ');
  const consoleAnchor = screenOf(CAM, toRoom([consolePos[0] + 1.5, consolePos[1] + 5.5, 0], unitsPerRoom));
  const gateAnchor = screenOf(CAM, toRoom([-4, gateBarrierY, 27.5], unitsPerRoom));

  return (
    <AnatomyStage>
      <RoomSvg
        cam={CAM}
        under={
          <g>
            <polygon
              points={lanePoly}
              fill={C.floor}
              stroke={state.peersAllowedToCross ? C.accent : C.inkSoft}
              strokeWidth={state.peersAllowedToCross ? 4 : 2.5}
            />
          </g>
        }
      >
        <Kit svg={svg} />
      </RoomSvg>
      <svg
        viewBox="0 0 1080 1920"
        width="100%"
        height="100%"
        fontFamily="Rubik, system-ui, sans-serif"
        style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
      >
        <FrontalCaption x={70} y={328} fontSize={52} fontWeight={780} fill={C.ink}>
          {title}
        </FrontalCaption>
        <FrontalCaption x={70} y={392} fontSize={36} fill={C.inkSoft}>
          {note}
        </FrontalCaption>
        <path d="M70 442h54" stroke={C.accent} strokeWidth={2 * STROKE.main} strokeLinecap="round" />
        <SvgLabel purpose="chapter-mark" x={144} y={452} fontSize={30} letterSpacing="3" fontWeight={680} fill={C.inkSoft}>
          {label}
        </SvgLabel>
        <SvgLabel
          purpose="callout"
          x={consoleAnchor[0]}
          y={consoleAnchor[1] + 28}
          textAnchor="middle"
          fontSize={26}
          fontWeight={650}
          fill={C.ink}
        >
          Пульт
        </SvgLabel>
        <SvgLabel
          purpose="callout"
          x={gateAnchor[0]}
          y={gateAnchor[1] - 12}
          textAnchor="middle"
          fontSize={26}
          fontWeight={650}
          fill={state.peersAllowedToCross ? C.accent : C.ink}
        >
          {state.peersAllowedToCross ? 'Открыто' : 'Закрыто'}
        </SvgLabel>
      </svg>
    </AnatomyStage>
  );
}

export function ActorMechanismStudy() {
  return <ActorMechanismFrame frame={useCurrentFrame()} />;
}
