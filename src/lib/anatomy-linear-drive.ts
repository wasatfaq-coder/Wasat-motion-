// Axial coordinates run from the cylinder cap towards the workpiece.
// The two anchors of a rigid part are its seating planes, in world units.
export type Link = {id: string; length: number};
export type LinearDrive = {
  axis: number;
  boreStart: number;
  guideStart: number;
  guideEnd: number;
  rest: number;
  travel: number;
  stop: number;
  links: readonly Link[];
};
export type Seat = Link & {axis: number; top: number; bottom: number};

export function checkLinearDrive(rig: LinearDrive, seats: readonly Seat[], fraction: number) {
  const {axis, boreStart, guideStart, guideEnd, rest, travel, stop, links} = rig;
  if (
    ![axis, boreStart, guideStart, guideEnd, rest, travel, stop, fraction].every(Number.isFinite) ||
    !(boreStart <= rest && rest < guideStart && guideStart < guideEnd && guideEnd < stop) ||
    travel <= 0 ||
    fraction < 0 ||
    fraction > 1 ||
    seats.length !== links.length ||
    seats.length < 3
  )
    throw Error('Invalid linear drive or stroke');
  const ids = new Set<string>();
  let anchor = rest + travel * fraction;
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-7;
  for (const [i, part] of seats.entries()) {
    const link = links[i];
    if (
      !link.id ||
      ids.has(link.id) ||
      part.id !== link.id ||
      !Number.isFinite(link.length) ||
      link.length <= 0 ||
      part.length !== link.length ||
      part.axis !== axis ||
      !close(part.top, anchor) ||
      !close(part.bottom - part.top, link.length)
    )
      throw Error('Detached or deformed link ' + link.id);
    ids.add(link.id);
    anchor = part.bottom;
  }
  if (seats[0].top < boreStart || seats[0].bottom > guideStart || seats[1].bottom < guideEnd)
    throw Error('Piston or rod outside guide');
  if (!close(anchor, stop - travel * (1 - fraction))) throw Error('Tool misses stop or penetrates workpiece');
}

// A single prismatic joint. Piston first, then rod, then the attached tool stack.
export function linearDrive(rig: LinearDrive, fraction: number): Seat[] {
  let top = rig.rest + rig.travel * fraction;
  const seats = rig.links.map((link) => {
    const seat = {...link, axis: rig.axis, top, bottom: top + link.length};
    top = seat.bottom;
    return seat;
  });
  checkLinearDrive(rig, seats, fraction);
  return seats;
}
