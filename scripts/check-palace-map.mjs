import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeRoom} from '../public/game-art/tiled.js';
import {createProfile, createSide} from '../src/native/side.js';
import {destination, readLocations} from '../src/native/world.js';
import {arrangeRooms, mapExits} from '../src/palace-map/layout.js';
import {palaceLocations} from '../src/palace-map/locations.js';

const art = new URL('../public/game-art/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file.replace(/^\/game-art\//, ''), art)));
const {rooms: catalog} = read('catalog.json');
const manifest = read('world/world.json');
const expectedCounts = [1, 14, 21, 15, 21, 28, 27, 55];
const visited = new Set(), roomFiles = new Set();

for (const [region, file] of Object.entries(manifest.regions)) {
  for (const location of readLocations(read(file))) {
    const entry = destination(region, location);
    const {palaceId, castle} = entry;
    if (!palaceId && !castle) continue;
    const style = palaceId ? `palace-${palaceId}` : region;
    const pending = new Set([entry.slot]);
    const rooms = [];
    for (const slot of pending) {
      const roomFile = catalog[style][slot];
      assert(roomFile, `${style} exit points to missing room ${slot}`);
      assert(!roomFiles.has(roomFile), `Shared playable room file ${roomFile}`);
      roomFiles.add(roomFile);
      const room = normalizeRoom(read(roomFile));
      const state = createSide(room, {...entry, slot}, createProfile());
      const exits = mapExits(room, entry);
      const lifts = state.actors.filter(actor => actor.kind === 'elevator');
      for (const {target} of exits) if (target !== null) pending.add(target);
      rooms.push({...room, exits, lifts});
    }
    assert.equal(rooms.length, expectedCounts[palaceId], style);
    const placed = arrangeRooms(rooms.sort((a, b) => a.slot - b.slot), entry);
    for (const [i, a] of placed.entries()) {
      for (const b of placed.slice(i + 1)) {
        const separated = a.x + a.widthPx <= b.x || b.x + b.widthPx <= a.x
          || a.y + a.heightPx <= b.y || b.y + b.heightPx <= a.y;
        assert(separated, `${style} rooms ${a.slot} and ${b.slot} overlap`);
      }
    }
    visited.add(palaceId);
    console.log(`${style}: ${rooms.length} rooms`);
  }
}
assert.deepEqual(visited, new Set(palaceLocations.map(({id}) => id)));
console.log(`${roomFiles.size} individually stored rooms across ${visited.size} maps.`);
