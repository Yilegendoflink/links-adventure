const firstPalacePositions = {
  0: [1, 0], 1: [4, 0, 512], 2: [5, 0, 512],
  3: [0, 620], 4: [1, 620], 5: [2, 620], 6: [3, 620], 7: [4, 620],
  8: [5, 1250], 9: [6, 1250], 10: [7, 1250],
  11: [4, 1960, 512], 12: [5, 1960, 512], 13: [6, 1960, 512],
};

function hasDryPitOnPage(room, page) {
  const start = page * 16, end = Math.min(room.width, start + 16);
  const water = room.hazards?.water;
  for (let col = start; col < end; col++) {
    if (room.solid[(room.height - 1) * room.width + col]) continue;
    let wet = false;
    if (water > 1) {
      for (let row = 0; row < room.height; row++) {
        if (room.data[row * room.width + col] === water) { wet = true; break; }
      }
    }
    if (!wet) return true;
  }
  return false;
}

function hasUpShaft(room) {
  for (let col = 1; col < room.width - 1; col++) {
    if (room.solid[col]) continue;
    const start = col;
    while (col < room.width && !room.solid[col]) col++;
    if (col - start === 2 && (start & 15) === 7 && col < room.width && room.solid[start - 1]) return true;
  }
  return false;
}

export function mapExits(room, {castle = false} = {}) {
  const pages = Math.ceil(room.widthPx / 256);
  return [room.exits[0], room.exits[1], room.exits[2], room.exits[pages - 1]].flatMap((raw, direction) => {
    if (!raw || castle && (direction === 1 || direction === 2)) return [];
    const mapped = direction === 2 && !hasUpShaft(room) && hasDryPitOnPage(room, 2) ? 1 : direction;
    return [{direction: mapped, page: raw & 3, target: raw < 252 ? raw >>> 2 : null}];
  });
}

export function verticalPort(room, direction, page) {
  return room.lifts.find(actor => direction === 1 ? actor.down : actor.up)?.x
    ?? Math.min(room.widthPx - 8, page * 256 + 128);
}

export function arrangeRooms(rooms, entry) {
  if (entry.palaceId === 1 && rooms.every(room => firstPalacePositions[room.slot])) {
    return rooms.map(room => {
      const [column, y, shift = 0] = firstPalacePositions[room.slot];
      return {...room, x: 1120 * column + shift, y};
    });
  }

  const gutter = 96;
  const pitch = Math.max(...rooms.map(room => room.heightPx)) + (rooms.length > 30 ? 335 : 280);
  const bySlot = new Map(rooms.map(room => [room.slot, room]));
  const left = new Map(), right = new Map();
  for (const room of rooms) for (const exit of room.exits) {
    if (!bySlot.has(exit.target) || (exit.direction !== 0 && exit.direction !== 3)) continue;
    const a = exit.direction === 0 ? exit.target : room.slot;
    const b = exit.direction === 0 ? room.slot : exit.target;
    if (!left.has(b) && !right.has(a)) {left.set(b, a);right.set(a, b);}
  }

  const laneOf = new Map(), offset = new Map(), lanes = [];
  function addLane(start) {
    const lane = {slots: [], width: 0, links: []};
    lanes.push(lane);
    for (let slot = start; bySlot.has(slot) && !laneOf.has(slot); slot = right.get(slot)) {
      laneOf.set(slot, lane);
      offset.set(slot, lane.width);
      lane.slots.push(slot);
      lane.width += bySlot.get(slot).widthPx + gutter;
    }
    lane.width -= gutter;
  }
  for (const {slot} of rooms) if (!left.has(slot)) addLane(slot);
  for (const {slot} of rooms) if (!laneOf.has(slot)) addLane(slot);

  for (const room of rooms) for (const exit of room.exits) {
    const target = bySlot.get(exit.target);
    if (!target) continue;
    const a = laneOf.get(room.slot), b = laneOf.get(target.slot);
    if (a === b) continue;
    const reverse = target.exits.find(other => other.target === room.slot && other.direction === 3 - exit.direction);
    const from = offset.get(room.slot) + verticalPort(room, exit.direction, 0);
    const to = offset.get(target.slot) + verticalPort(target, reverse?.direction ?? 3 - exit.direction, exit.page);
    const step = exit.direction === 2 ? -1 : 1;
    a.links.push({next: b, delta: from - to, step});
    if (!reverse) b.links.push({next: a, delta: to - from, step: -step});
  }

  const occupied = new Map();
  const queue = [];
  function place(lane, x, row) {
    Object.assign(lane, {x, row});
    queue.push(lane);
    if (!occupied.has(row)) occupied.set(row, []);
    occupied.get(row).push(lane);
  }
  place(laneOf.get(entry.slot), 0, 0);
  for (const lane of queue) for (const {next, delta, step} of lane.links) {
    if (next.row !== undefined) continue;
    const ideal = lane.x + delta;
    let best;
    // Keep a real shaft aligned whenever possible. A lane can be offset to
    // clear another corridor; the drawn connector then carries its route.
    for (let depth = 1; depth <= 3; depth++) {
      const row = lane.row + step * depth;
      const obstacles = occupied.get(row) ?? [];
      const candidates = [ideal, ...obstacles.flatMap(other => [other.x - next.width - gutter, other.x + other.width + gutter])];
      for (const x of candidates) {
        if (obstacles.some(other => x < other.x + other.width + gutter && x + next.width + gutter > other.x)) continue;
        const score = Math.abs(x - ideal) + (depth - 1) * 580;
        if (!best || score < best.score) best = {x, row, score};
      }
    }
    place(next, best.x, best.row);
  }
  for (const lane of lanes) if (lane.row === undefined) place(lane, 0, Math.max(...occupied.keys()) + 1);

  const firstX = Math.min(...lanes.map(lane => lane.x));
  const firstRow = Math.min(...lanes.map(lane => lane.row));
  return rooms.map(room => {
    const lane = laneOf.get(room.slot);
    return {...room, x: lane.x + offset.get(room.slot) - firstX, y: (lane.row - firstRow) * pitch};
  });
}
