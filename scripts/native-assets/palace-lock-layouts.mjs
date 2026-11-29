// Lock doors come from the small-object layout stream, not enemy placements.
export function palaceLockLayouts(roomGroups, layouts) {
  const groups = ["palaces-1-2-5", "palaces-3-4-6", "great-palace"];
  return Object.fromEntries(groups.map(group => {
    const { bank, rooms } = roomGroups[group];
    const slots = {};
    for (const { slot, layoutOffset } of rooms) {
      const layout = layouts.get(layoutOffset);
      const doors = (layout?.commands ?? [])
        .filter(command => command.kind === "object" &&
          (command.object === 5 || (bank === 4 && command.object === 6)))
        .map(({ x, row }) => [x * 16, row * 16]);
      if (doors.length) slots[slot] = doors;
    }
    return [group, slots];
  }));
}
