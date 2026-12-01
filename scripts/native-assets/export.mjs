import {heroSheet,linkSprites} from './link-sprites.mjs';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { RoomCompiler } from "./room-compiler.mjs";
import { palaceLockLayouts, hasPalaceItemPresence } from "./palace-lock-layouts.mjs";
import { exportScenes } from "./scenes.mjs";
import { exportEffects } from "./effects.mjs";
import { png } from "../assets/png.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const out = join(root, "public/game-art");
const archive = join(root, "analysis/assets");
const read = (p) => JSON.parse(readFileSync(join(archive, p)));
const write = (name, data) => {
  const file = join(out, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
};
const json = (name, value) => write(name, JSON.stringify(value) + "\n");
const rom = readFileSync(
  process.argv[2] ||
    join(
      root,
      readdirSync(root).find((n) => n.endsWith(".nes")),
    ),
);
assert.equal(
  createHash("sha256").update(rom).digest("hex"),
  read("index.json").sha256,
);
const chr = rom.subarray(0x20010);
const ntsc = read("maps/terrain.json").rgb;
const roomGroups = read("rooms/index.json");
const keyed = (list) => new Map(list.map((item) => [item.fileOffset, item]));
const layouts = keyed(read("rooms/layouts.json"));
const placements = keyed(read("rooms/placements.json"));
writeFileSync(join(root, "src/native/palace-lock-layouts.json"),
  JSON.stringify(palaceLockLayouts(roomGroups, layouts, rom), null, 2) + "\n");
const compiler = new RoomCompiler(rom);
const groups = [
  ["west-hyrule", "west-hyrule", 0, 0, 0],
  ["east-hyrule", "east-hyrule", 0, 2, 0],
  ["death-mountain", "death-mountain", 0, 1, 0],
  ["maze-island", "maze-island", 0, 1, 0, 2],
  ["towns", "towns", 1, 0, 0],
  ["east-towns", "towns", 2, 2, 0],
  ["palaces-1-2-5", "palaces-1-2-5", 3, 0, 0],
  ["palace-2", "palaces-1-2-5", 3, 0, 1],
  ["palace-5", "palaces-1-2-5", 3, 2, 0],
  ["palaces-3-4-6", "palaces-3-4-6", 4, 0, 2],
  ["palace-4", "palaces-3-4-6", 4, 1, 0],
  ["palace-6", "palaces-3-4-6", 4, 2, 1],
  ["great-palace", "great-palace", 5, 2, 2],
];
const catalog = {
  rooms: {},
  actors: {},
  hero: heroSheet,
};
const resource = (p) => "/game-art/" + p;
function tilePixel(page, tile, x, y) {
  const ptr = page * 4096 + tile * 16 + y,
    shift = 7 - x;
  return ((chr[ptr] >> shift) & 1) | (((chr[ptr + 8] >> shift) & 1) << 1);
}
function properties(values) {
  return Object.entries(values).map(([name, value]) => ({
    name,
    value,
    type:
      typeof value === "number"
        ? "int"
        : typeof value === "boolean"
          ? "bool"
          : "string",
  }));
}
const madeTiles = new Map();
function makeTileset(name, color) {
  const m = compiler.ram;
  const key = [compiler.basePage, m[0x769], ...color.slice(0, 16)].join(",");
  const hash = createHash("sha1").update(key).digest("hex").slice(0, 10);
  const tileName = "tilesets/" + name + "-" + hash;
  if (madeTiles.has(tileName)) return madeTiles.get(tileName);
  const pixels = Buffer.alloc(256 * 256);
  const tileProps = [];
  for (let id = 0; id < 256; id++) {
    const palette = id >> 6,
      base = m[0x8500 + palette * 2] | (m[0x8501 + palette * 2] << 8);
    const index = base + (id & 63) * 4;
    const ox = (id % 16) * 16,
      oy = (id >> 4) * 16;
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const tile = m[index + (x >> 3) * 2 + (y >> 3)];
        const p = tilePixel(compiler.basePage + 1, tile, x & 7, y & 7);
        pixels[(oy + y) * 256 + ox + x] = color[p === 0 ? 0 : palette * 4 + p];
      }
    tileProps.push({
      id,
      properties: properties({ solid: !!compiler.collision[id] }),
    });
  }
  const set = {
    type: "tileset",
    version: "1.10",
    tiledversion: "1.11.2",
    name,
    tilewidth: 16,
    tileheight: 16,
    tilecount: 256,
    columns: 16,
    margin: 0,
    spacing: 0,
    image: "../" + tileName + ".png",
    imagewidth: 256,
    imageheight: 256,
    tiles: tileProps,
  };
  write(tileName + ".png", png(256, 256, ntsc, pixels));
  // Shared files are editable independently and can be imported into Tiled.
  json(tileName + ".tsj", {
    ...set,
    image: tileName.split("/").pop() + ".png",
  });
  const descriptor = { firstgid: 1, ...set };
  madeTiles.set(tileName, descriptor);
  return descriptor;
}
function actorCoords(slot) {
  return (placements.get(slot)?.enemies || [])
    .filter((e) => e.rowCode < 8)
    .map((e) => ({
      id: e.actor,
      x: e.x * 16,
      y: compiler.ram[0xd5fb + (e.rowCode & 7)] - 32,
      rowCode: e.rowCode,
    }));
}
function addObjects(room) {
  let id = 1;
  const objects = [];
  for (const [type, list] of [
    ["actor", room.actors],
    ["item", room.items],
    ["door", room.doors],
  ]) {
    for (const { x, y, ...attrs } of list)
      objects.push({
        id: id++,
        name: type,
        type,
        x,
        y,
        width: 16,
        height: 16,
        rotation: 0,
        visible: true,
        properties: properties(attrs),
      });
  }
  return {
    type: "objectgroup",
    id: 2,
    name: "entities",
    opacity: 1,
    visible: true,
    x: 0,
    y: 0,
    objects,
  };
}
function getDoors(slot, tiles, width, bank) {
  if (bank !== 3) return [];
  const doors = [];
  const m = compiler.ram,
    codes = new Set(m.slice(0x851a, 0x851e));
  for (let i = 0; i < tiles.length; i++) {
    if (!codes.has(tiles[i])) continue;
    const x = i % width,
      y = Math.floor(i / width);
    const destination = m[0x8817 + slot * 4 + (x >> 4)];
    doors.push({
      x: x * 16,
      y: y * 16,
      target: destination >> 2,
      entryPage: destination & 3,
      raw: destination,
    });
  }
  return doors;
}
const firstPalaceSource = "palaces-1-2-5";
const firstPalaceSlots = new Set([0]);
for (const slot of firstPalaceSlots) {
  for (const exit of roomGroups[firstPalaceSource].rooms[slot].exits) {
    if (exit > 0 && exit < 252) firstPalaceSlots.add(exit >>> 2);
  }
}

function exportGroup(config) {
  const [group, source, world, region, palaceCode, previous] = config;
  const { bank, rooms } = roomGroups[source];
  compiler.init({ bank, world, region, palaceCode, previous });
  const urls = [];
  const firstPalaceUrls = [];
  let spritePalette;
  for (const slot of rooms) {
    const layout = layouts.get(slot.layoutOffset);
    if (!layout || layout.shortRecord) {
      urls.push(null);
      firstPalaceUrls.push(null);
      continue;
    }
    const { tiles, width, palette } = compiler.decode(slot.slot, layout);
    spritePalette ||= palette.slice(16);
    const tileset = makeTileset(group, palette);
    const firstPalace = group === firstPalaceSource && firstPalaceSlots.has(slot.slot);
    const name = (firstPalace ? "palace-1" : group) + "-" + String(slot.slot).padStart(2, "0");
    const path = "rooms/" + name + ".tmj";
    const room = {
      type: "map",
      version: "1.10",
      tiledversion: "1.11.2",
      orientation: "orthogonal",
      renderorder: "right-down",
      infinite: false,
      name,
      group,
      slot: slot.slot,
      width,
      height: 13,
      tilewidth: 16,
      tileheight: 16,
      widthPx: width * 16,
      heightPx: 208,
      darkWithoutCandle: world === 0 && (layout.header[3] & 0x38) === 8,
      exits: slot.exits,
      actors: actorCoords(slot.placementOffset),
      strongActors: actorCoords(slot.strongEncounterOffset),
      items: layout.commands
        .filter((c) => c.kind === "item" && hasPalaceItemPresence(rom, source, slot.slot, c.x >> 4))
        .map((c) => ({ id: c.item, x: c.x * 16, y: c.row * 16 })),
      doors: getDoors(slot.slot, tiles, width, bank),
      solid: tiles.map((t) => compiler.collision[t]),
      backgroundcolor: "#" + ntsc[palette[0]],
      hazards: {
        water: compiler.ram[0x8520] + 1,
        breakable: compiler.ram[0x851e] + 1,
        crumbling: compiler.ram[0x851f] + 1,
      },
      layers: [
        {
          type: "tilelayer",
          id: 1,
          name: "room",
          width,
          height: 13,
          x: 0,
          y: 0,
          opacity: 1,
          visible: true,
          data: tiles.map((t) => t + 1),
        },
      ],
      tilesets: [{ ...tileset, tiles: undefined }],
    };
    room.layers.push(addObjects(room));
    room.properties = properties({
      group,
      slot: slot.slot,
      exits: JSON.stringify(room.exits),
      darkWithoutCandle: room.darkWithoutCandle,
      hazards: JSON.stringify(room.hazards),
      strongActors: JSON.stringify(room.strongActors),
    });
    // Editable collision flags live in a separate hidden tile layer.
    room.layers.push({
      type: "tilelayer",
      id: 3,
      name: "solid",
      width,
      height: 13,
      x: 0,
      y: 0,
      opacity: 1,
      visible: false,
      data: room.solid,
    });
    room.nextlayerid = 4;
    room.nextobjectid = room.layers[1].objects.length + 1;
    json(path, room);
    urls.push(firstPalace ? null : resource(path));
    firstPalaceUrls.push(resource(path));
  }
  catalog.rooms[group] = urls;
  // Keep legacy and test routes to off-path rooms available in the palace style.
  if (group === firstPalaceSource) catalog.rooms["palace-1"] = firstPalaceUrls;
  return spritePalette;
}

function drawActors(config, spritePalette) {
  const [group, source] = config;
  const ids = new Set(
    roomGroups[source].rooms.flatMap((slot) =>
      [
        ...actorCoords(slot.placementOffset),
        ...actorCoords(slot.strongEncounterOffset),
      ].map((a) => a.id),
    ),
  );
  const w = 64,
    h = 72,
    columns = 8,
    count = 64;
  const poseHeight = h * (count / columns);
  const hasRunner=roomGroups[source].bank===1;
  const westWindupIds=hasRunner?[20,21,22,25,26,27]:[];
  const shieldedIds=roomGroups[source].bank===2?[26,27,28]:
    roomGroups[source].bank===4?(source==='palaces-3-4-6'?[10,24,25,26]:[24,25,26]):
    roomGroups[source].bank===5?[24,25,26]:[];
  const extraRows=(hasRunner?2:0)+shieldedIds.length;
  const sheetHeight=poseHeight*2+extraRows*32;
  const pixels = Buffer.alloc(w * columns * sheetHeight);
  // Reserve palette index 0 for transparent pixels, then the 64 display colors.
  const colors = ["000000", ...ntsc],
    frames = {};
  const m = compiler.ram;
  for (let id = 0; id < 64; id++) {
    if (!ids.has(id) && id > 0x23) continue;
    m.set(compiler.base);
    const dispatch = m[0x6e65 + 2 * id] | (m[0x6e66 + 2 * id] << 8);
    if (dispatch < 0x8000) continue;
    const poses = [];
    const runner=hasRunner&&id===34;
    const westIdx=westWindupIds.indexOf(id);
    const shieldIdx=shieldedIds.indexOf(id);
    const shielded=shieldIdx>=0;
    const lowState=roomGroups[source].bank===2?4:3;
    // Shielded high/low attackers export 6 NES poses:
    // 0: high-shield idle, 1: high-shield high-windup, 2: low-shield idle,
    // 3: low-shield high-windup, 4: high-shield low-windup, 5: low-shield low-windup.
    // West high/low attackers (Moblin/Goriya) export 3 poses: 0: idle, 1: state81=1, 2: state81=3.
    const samples=runner?[[0,0,0],[8,1,0],[16,1,0],[24,1,0]]:
      shielded?[[0,0,1],[8,1,1],[0,0,0],[8,1,0],[0,lowState,1],[0,lowState,0]]:
      westIdx>=0?[[0,0,0],[8,1,0],[0,3,0]]:[[0,0,0],[8,1,0]];
    for (const [phase,state81,shield] of samples) {
      m.set(compiler.base);
      const cx = 112,
        cy = 110;
      m[0x10] = 0;
      m[0x11] = 0;
      m[0x12] = phase;
      m[0xa1] = id;
      // Town drawer $9B20 selects the alternate step from X velocity and
      // the frame counter. A zero velocity samples the idle pose twice.
      if (source === 'towns' && (id === 8 || id === 9 || (id >= 13 && id <= 32)))
        m[0x71] = phase ? 8 : 0;
      m[0x60] = 2;
      m[0x2a] = cy;
      m[0xcd] = cx;
      m[0x91] = 0x30;
      m[0x81] = state81;
      m[0x0444] = shield;
      m[0x1a] = 1;
      m[0xb6] = 1;
      m[0x4e] = cx;
      m[0x60] = 2;
      m[0x30] = 0;
      compiler.cpu.REG_X = 0;
      compiler.cpu.REG_Y = 0;
      for (let i = 0; i < 64; i++) m[0x200 + i * 4] = 248;
      compiler.call(0xef11);
      const cells = [];
      for (let i = 0; i < 64; i++) {
        const [y, tile, attr, x] = m.slice(0x200 + i * 4, 0x204 + i * 4);
        if (tile === 245 || Math.abs(x - cx) > 55 || Math.abs(y - cy) > 62)
          continue;
        cells.push({ x, y, tile, attr });
      }
      poses.push(cells);
    }
    const rects = [];
    for (const [pose, cells] of poses.entries()) {
      if (!cells.length) continue;
      const xMin = Math.min(...cells.map((c) => c.x)),
        xMax = Math.max(...cells.map((c) => c.x + 8));
      const yMin = Math.min(...cells.map((c) => c.y)),
        yMax = Math.max(...cells.map((c) => c.y + 16));
      const width = Math.min(w, xMax - xMin),
        height = Math.min(h, yMax - yMin);
      const extraRow=runner?0:westIdx>=0?1:(hasRunner?2:0)+shieldIdx;
      const left = pose>=2?(westIdx>=0?westIdx:pose-2)*w:(id%columns)*w,
        top = pose>=2?poseHeight*2+extraRow*32:(id>>3)*h+pose*poseHeight;
      for (const c of cells.reverse()) {
        for (let y = 0; y < 16; y++)
          for (let x = 0; x < 8; x++) {
            const dx = c.x - xMin + x,
              dy = c.y - yMin + y;
            if (dx >= width || dy >= height) continue;
            const sy = c.attr & 128 ? 15 - y : y,
              sx = c.attr & 64 ? 7 - x : x;
            const v = tilePixel(
              compiler.basePage + (c.tile & 1),
              (c.tile & 254) + (sy >> 3),
              sx,
              sy & 7,
            );
            if (v)
              pixels[(top + dy) * w * columns + left + dx] =
                1 + spritePalette[(c.attr & 3) * 4 + v];
          }
      }
      rects.push({ x: left, y: top, width, height });
    }
    if (rects.length) {
      frames[id] = { ...rects[0], poses: rects };
      if ((group === 'towns' || group === 'east-towns') &&
          (id === 8 || id === 9 || (id >= 13 && id <= 32))) frames[id].facesLeft = true;
    }
  }
  const file = "sprites/" + group + ".png";
  write(file, png(w * columns, sheetHeight, colors, pixels, true));
  catalog.actors[group] = {
    image: resource(file),
    frameWidth: w,
    frameHeight: h,
    columns,
    frames,
  };
}
for (const config of groups) {
  const pal = exportGroup(config);
  drawActors(config, pal);
}
// Item pose $ED1B uses a pair of 8x16 OAM cells. Its second cell is mirrored.
// The child and medicine share the cell index, but the original areas use
// different CHR pages. Keep both images independently editable.
const spriteColors = [...rom.subarray(0x40ae, 0x40be)].map((v) => v & 63);
const drawIcon = (
  buffer,
  stride,
  ox,
  oy,
  bank,
  tile,
  palette,
  flip = false,
) => {
  if (tile === 0xf5) return;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 8; x++) {
      const v = tilePixel(
        bank + (tile & 1),
        (tile & 254) + (y >> 3),
        flip ? 7 - x : x,
        y & 7,
      );
      if (v)
        buffer[(oy + y) * stride + ox + x] = 1 + spriteColors[palette * 4 + v];
    }
};
const iconColors = ["000000", ...ntsc];
const icons = Buffer.alloc(128 * 48),
  itemFrames = {};
for (let id = 0; id < 22; id++) {
  if (id === 9) continue;
  const data = rom.subarray(0x1ee8f + id * 2, 0x1ee91 + id * 2);
  const page = id === 21 ? 4 : 2,
    ox = (id % 8) * 16,
    oy = (id >> 3) * 16;
  const palette = id < 16 ? 1 : rom[0x1f10c + id] & 3;
  drawIcon(icons, 128, ox, oy, page, data[0], palette);
  drawIcon(icons, 128, ox + 8, oy, page, data[1], palette, true);
  itemFrames[id] = {
    x: ox,
    y: oy,
    width: data[1] === 0xf5 ? 8 : 16,
    height: 16,
  };
}
write("sprites/items.png", png(128, 48, iconColors, icons, true));
// Atlas slots 19 and 21 contain the medicine and child artwork respectively.
[itemFrames[19], itemFrames[21]] = [itemFrames[21], itemFrames[19]];
catalog.items = {
  image: resource("sprites/items.png"),
  frameWidth: 16,
  frameHeight: 16,
  columns: 8,
  frames: itemFrames,
};
const arms = Buffer.alloc(64 * 16),
  weaponFrames = {};
for (const [index, [name, tile, pal]] of Object.entries([
  ["sword", 0x32, 0],
  ["beam", 0x32, 3],
  ["fire", 0x84, 1],
  ["crouchSword", 0x54, 0],
])) {
  const ox = Number(index) * 16;
  drawIcon(arms, 64, ox, 0, 2, tile, pal);
  let x0 = 8,
    x1 = 0,
    y0 = 16,
    y1 = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 8; x++)
      if (arms[y * 64 + ox + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  weaponFrames[name] = {
    x: ox + x0,
    y: y0,
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
  };
}
write("sprites/weapons.png", png(64, 16, iconColors, arms, true));
catalog.weapons = {
  image: resource("sprites/weapons.png"),
  frames: weaponFrames,
};
const hero = linkSprites(rom,ntsc);
write("sprites/link.png",hero.image);
for (const [alias, group] of [
  ["palace-3", "palaces-3-4-6"],
  ["palace-7", "great-palace"],
]) {
  catalog.rooms[alias] = catalog.rooms[group];
  catalog.actors[alias] = catalog.actors[group];
}
catalog.actors["palace-1"] = catalog.actors[firstPalaceSource];
exportScenes({
  hero,
  rom,
  compiler,
  layouts,
  roomGroups,
  read,
  ntsc,
  tilePixel,
  write,
  json,
});
catalog.scenes = resource("scenes/index.json");
exportEffects({ compiler, rom, tilePixel, ntsc, write, catalog });
json("catalog.json", catalog);
console.log(
  "Exported " +
    groups.length +
    " area variants and " +
    madeTiles.size +
    " tilesets.",
);
