// PRG5 $BB15 -> $0600..$06DF initial Item Presence bitmask (checked by B7_C2A6).
const ITEM_PRESENCE_OFFSET = 16 + 5 * 0x4000 + (0xbb15 - 0x8000);
const PALACE_PRESENCE_BASE = {
  "palaces-1-2-5": 0x80,
  "palaces-3-4-6": 0xa0,
  "great-palace": 0xc0,
};
const PAGE_MASKS_EVEN = [0x80, 0x40, 0x20, 0x10];
const PAGE_MASKS_ODD = [0x08, 0x04, 0x02, 0x01];

export function hasPalaceItemPresence(rom, group, slot, page) {
  const base = PALACE_PRESENCE_BASE[group];
  if (base === undefined) return true;
  const byte = rom[ITEM_PRESENCE_OFFSET + base + (slot >> 1)];
  const mask = (slot & 1 ? PAGE_MASKS_ODD : PAGE_MASKS_EVEN)[page & 3];
  return (byte & mask) !== 0;
}

// Lock doors come from the small-object layout stream, not enemy placements.
// B0_90FA stores a single tile X in $0758, checks B7_C2A6(page), and places the door at Y=$A0 (128px).
export function palaceLockLayouts(roomGroups, layouts, rom) {
  const groups = ["palaces-1-2-5", "palaces-3-4-6", "great-palace"];
  return Object.fromEntries(groups.map(group => {
    const { bank, rooms } = roomGroups[group];
    const slots = {};
    for (const { slot, layoutOffset } of rooms) {
      const layout = layouts.get(layoutOffset);
      const rawDoors = (layout?.commands ?? [])
        .filter(command => command.kind === "object" &&
          (command.object === 5 || (bank === 4 && command.object === 6)));
      const last = rawDoors[rawDoors.length - 1];
      if (last && (!rom || hasPalaceItemPresence(rom, group, slot, last.x >> 4))) {
        slots[slot] = [[last.x * 16, 128]];
      }
    }
    return [group, slots];
  }));
}
