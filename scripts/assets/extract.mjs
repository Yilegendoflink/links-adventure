import {linkSprites} from '../native-assets/link-sprites.mjs';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { png } from './png.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const candidates = readdirSync(root).filter(name => /\.nes$/i.test(name));
if (!process.argv[2] && candidates.length !== 1) throw new Error('请指定 NES 文件路径');
const rom = readFileSync(process.argv[2] ? resolve(process.argv[2]) : join(root, candidates[0]));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = sha(rom);
assert.equal(digest, 'eedc982acf176765baaac87ebdc7823e95dbcd745382379394c8ebb30b776a7a', '此布局仅验证于工作区的原始卡带');
const out = join(root, 'analysis', 'assets');
function save(path, data) {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}
function json(path, value) { save(path, JSON.stringify(value, null, 2) + '\n'); }
function offset(bank, cpu) {
  const base = bank === 7 ? 0xc000 : 0x8000;
  assert(cpu >= base && cpu < base + 0x4000, '指针位于 PRG 窗口之外');
  return 16 + 0x4000 * bank + cpu - base;
}
const hex = value => value.toString(16).padStart(2, '0');
const readWord = (bank, cpu) => rom.readUInt16LE(offset(bank, cpu));
const prgBytes = (bank, cpu, len) => rom.subarray(offset(bank, cpu), offset(bank, cpu) + len);
const chr = rom.subarray(16 + rom[4] * 16384);
assert.equal(chr.length, rom[5] * 8192);
save('graphics.chr', chr);

// RGB preview of NTSC color indices. The cartridge stores PPU indices only.
const ntsc = ('626262 001fb2 2404c8 5200b2 730076 800024 730b00 522800 244400 005700 005c00 005324 003c76 000000 000000 000000 ' +
  'ababab 0d57ff 4b30ff 8a13ff bc08d6 d21269 c72e00 9d5400 607b00 209800 00a300 009942 007db4 000000 000000 000000 ' +
  'ffffff 53aeff 9085ff d365ff ff57ff ff5dcf ff7757 fa9e00 bdc700 7ae700 43f611 26ef7e 2cd5f6 4e4e4e 000000 000000 ' +
  'ffffff b6e1ff ced1ff e9c3ff ffbaff ffbdf4 ffc6c3 ffd59a e9e681 cef481 b6fb9a a9fac3 a9f0f4 b8b8b8 000000 000000').split(' ');
function tilePixel(page, tile, x, y) {
  const addr = page * 4096 + tile * 16 + y;
  const bit = 7 - x;
  return ((chr[addr] >> bit) & 1) | (((chr[addr + 8] >> bit) & 1) << 1);
}
const pages = [];
const shades = ['11151e', '566579', 'a3b1bd', 'f1ecdb'];
for (let page = 0; page < chr.length / 4096; page++) {
  const pixels = Buffer.alloc(128 * 128);
  const packed = Buffer.alloc(4096);
  for (let tile = 0; tile < 256; tile++) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = tilePixel(page, tile, x, y);
      pixels[((tile >> 4) * 8 + y) * 128 + (tile & 15) * 8 + x] = v;
      packed[tile * 16 + y] |= (v & 1) << (7 - x);
      packed[tile * 16 + y + 8] |= (v >> 1) << (7 - x);
    }
  }
  assert.deepEqual(packed, chr.subarray(page * 4096, (page + 1) * 4096));
  const atlas = 'chr/page-' + hex(page) + '.png';
  save(atlas, png(128, 128, shades, pixels));
  pages.push({ page, atlas, fileOffset: rom.length - chr.length + page * 4096, sha256: sha(packed), uniformFF: packed.every(x => x === 255) });
}

const mapTiles = prgBytes(0, 0x87a3, 64);
const paletteIds = prgBytes(0, 0x87e3, 16);
const overworldPalette = prgBytes(7, 0xc45b, 32);
const terrain = ['town','cave','palace','bridge','desert','grass','forest','swamp','graveyard','road','lava','mountain','water','shallow-water','boulder','spider'];
json('maps/terrain.json', {
  chrPage: 0x11, names: terrain, colorIndices: [...overworldPalette], rgb: ntsc,
  tileGroups: Array.from({ length: 16 }, (_, id) => ({
    id, palette: paletteIds[id], columnMajor8x8Tiles: [...mapTiles.subarray(id * 4, id * 4 + 4)],
  })),
});
const maps = [];
for (const [name, bank, secondary] of [
  ['west-hyrule', 1, 0], ['east-hyrule', 2, 0], ['death-mountain', 1, 1], ['maze-island', 2, 1],
]) {
  const cpu = readWord(bank, 0x8508 + 2 * secondary);
  const start = offset(bank, cpu);
  const rows = [];
  let pos = start;
  for (let y = 0; y < 75; y++) {
    const cells = [];
    while (cells.length < 64) {
      const value = rom[pos++];
      cells.push(...Array((value >> 4) + 1).fill(value & 15));
    }
    assert.equal(cells.length, 64);
    rows.push(cells);
  }
  assert(pos - start <= 896);
  const locations = [];
  const table = secondary ? 0xa0fc : 0x861f;
  for (let slot = 0; slot < 63; slot++) {
    const raw = Array.from({ length: 4 }, (_, k) => rom[offset(bank, table) + k * 63 + slot]);
    const [a, b, c, d] = raw;
    const row = (a & 127) - 30;
    locations.push({slot, raw, x: b & 63, row: row >= 0 && row < 75 ? row : null, external: !!(a & 128), entrance: b >> 6, room: c & 63, entryPage: c >> 6, world: d & 31, fromRight: !!(d & 32), through: !!(d & 64), fall: !!(d & 128)});
  }
  const path = 'maps/' + name;
  const pixels = Buffer.alloc(1024 * 1200);
  for (let y = 0; y < 1200; y++) for (let x = 0; x < 1024; x++) {
    const id = rows[y >> 4][x >> 4];
    const tile = mapTiles[4 * id + (Number(!!(x & 8)) * 2) + Number(!!(y & 8))];
    pixels[y * 1024 + x] = overworldPalette[4 * paletteIds[id] + tilePixel(0x11, tile, x & 7, y & 7)];
  }
  save(path + '.png', png(1024, 1200, ntsc, pixels));
  const source = { name, bank, cpu, fileOffset: start, encodedBytes: pos - start, sha256: sha(rom.subarray(start, pos)), width: 64, height: 75 };
  // One JSON array per row makes individual map rows convenient to inspect.
  const map = { ...source, terrain, locations, rows };
  save(path + '.json', JSON.stringify(map, (k, v) => k === 'rows' ? undefined : v, 2).slice(0, -2) + ',\n  "rows": [\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]\n}\n');
  maps.push({...source, png: path + '.png', json: path + '.json'});
}

function decodeLayout(bank, cpu) {
  const start = offset(bank, cpu);
  const len = rom[start];
  const bytes = prgBytes(bank, cpu, len);
  const base = { bank, cpu, fileOffset: start, hex: bytes.toString('hex') };
  if (len < 4) return { ...base, shortRecord: true };
  let x = 0;
  const commands = [];
  for (let pos = 4; pos < len;) {
    assert(pos + 1 < len);
    const at = pos;
    const coord = bytes[pos++];
    const object = bytes[pos++];
    const row = coord >> 4;
    const step = coord & 15;
    x = row === 14 ? (step & 3) * 16 : x + step;
    const kind = row === 14 ? 'page' : row === 13 ? 'floor' : row === 15 ? 'extended' : object === 15 ? 'item' : 'object';
    const cmd = { at, x, row, object, kind };
    if (row !== 13 && row !== 14 && object === 15) { assert(pos < len); cmd.item = bytes[pos++]; }
    commands.push(cmd);
  }
  return { ...base, header: [...bytes.subarray(0, 4)], pages: 1 + ((bytes[1] >> 5) & 3), alternativeTiles: !!(bytes[1] & 128), ground: (bytes[2] >> 4) & 7, floor: bytes[2] & 15, noCeiling: !!(bytes[2] & 128), background: bytes[3] & 7, commands };
}
const sets = [
  ['west-hyrule',1,0], ['death-mountain',1,1], ['east-hyrule',2,0], ['maze-island',2,1],
  ['towns',3,0], ['palaces-1-2-5',4,0], ['palaces-3-4-6',4,1], ['great-palace',5,0],
];
const layoutByOffset = new Map();
const enemyByOffset = new Map();
function enemyList(bank, pointer) {
  if (pointer < 0x7000 || pointer >= 0x7400) return null;
  const start = offset(bank, 0x88a0) + pointer - 0x7000;
  if (enemyByOffset.has(start)) return start;
  const len = rom[start];
  assert(len > 0 && len % 2 === 1 && pointer + len <= 0x7400);
  const enemies = [];
  for (let i = 1; i < len; i += 2) {
    const a = rom[start + i], b = rom[start + i + 1];
    enemies.push({ x: (b >> 6) * 16 + (a & 15), rowCode: a >> 4, actor: b & 63 });
  }
  enemyByOffset.set(start, { bank, fileOffset: start, wram: pointer, hex: rom.subarray(start, start + len).toString('hex'), enemies });
  return start;
}
const rooms = {};
for (const [name, bank, secondary] of sets) {
  const table = secondary ? 0xa000 : 0x8523;
  const connections = secondary ? 0xa1f8 : 0x871b;
  const ids = [];
  for (let slot = 0; slot < 63; slot++) {
    const cpu = readWord(bank, table + 2 * slot);
    const start = offset(bank, cpu);
    if (!layoutByOffset.has(start)) layoutByOffset.set(start, decodeLayout(bank, cpu));
    const ptr = readWord(bank, table + 126 + slot * 2);
    const placement = enemyList(bank, ptr);
    const exits = [...prgBytes(bank, connections + slot * 4, 4)];
    const room = { slot, layoutOffset: start, enemyPointer: ptr, placementOffset: placement, exits };
    if (bank <= 2 && [29,30,34,35,39,40,47,48,52,53,57,58,...(bank === 2 && !secondary ? [59,60] : [])].includes(slot) && placement !== null) {
      room.strongEncounterOffset = enemyList(bank, ptr + rom[placement]);
    }
    ids.push(room);
  }
  rooms[name] = { bank, table, connections, rooms: ids };
}
json('rooms/index.json', rooms);
json('rooms/layouts.json', [...layoutByOffset.values()]);
json('rooms/placements.json', [...enemyByOffset.values()]);
// Palette alternatives and pointers used by the room decoder.
const backgrounds = new Map();
const roomGraphics = [1,2,3,4,5].map(bank => {
  const backgroundPointers = Array.from({length: 7}, (_, i) => readWord(bank, 0x8000 + 2 * i));
  for (const cpu of backgroundPointers.filter(Boolean)) {
    const start = offset(bank, cpu);
    if (!backgrounds.has(start)) backgrounds.set(start, decodeLayout(bank, cpu));
  }
  return {
    bank, paletteOffset: offset(bank, 0x800e),
    palettes: Array.from({length: 8}, (_, i) => [...prgBytes(bank, 0x800e + 16 * i, 16)]),
    metatilePointers: Array.from({length: 4}, (_, i) => readWord(bank, 0x8500 + i * 2)),
    backgroundPointers,
  };
});
json('rooms/backgrounds.json', [...backgrounds.values()]);
json('rooms/graphics.json', roomGraphics);

const charmap = new Map([[0x32,'*'],[0x34,'?'],[0x36,'!'],[0xcf,'.'],[0xf4,' '],[0xfd,'\n'],[0xfe,'\f']]);
for (let i = 0; i < 36; i++) charmap.set(0xd0 + i, '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]);
const dialogs = [];
for (let where = 0xefce; where < 0xf092; where += 2) {
  const cpu = rom.readUInt16LE(where), start = offset(3, cpu);
  const end = rom.indexOf(255, start);
  assert(start >= 0xe390 && end >= start && end < 0xefce);
  const text = [...rom.subarray(start, end)].map(code => { assert(charmap.has(code)); return charmap.get(code); }).join('');
  const east = where >= 0xf036;
  dialogs.push({ region: east ? 'east' : 'west', index: (where - (east ? 0xf036 : 0xefce)) / 2, cpu, fileOffset: start, pointerOffset: where, text, hex: rom.subarray(start, end + 1).toString('hex') });
}
json('dialogs.json', dialogs);

const screenGlyphs = new Map([...charmap, [0x9c, ','], [0x0e, '©'], [0x00, ' ']]);
function screenText(bytes) {
  return [...bytes].map(byte => screenGlyphs.get(byte) ?? '{' + hex(byte) + '}').join('');
}
const intro = [];
for (let line = 0; line < 15; line++) {
  const low = rom[offset(5, 0xaae5 + line)];
  const high = rom[offset(5, 0xaaf4 + line)];
  const cpu = high * 256 + low;
  const bytes = prgBytes(5, cpu, 29);
  assert.equal(bytes.at(-1), 0xfd);
  intro.push({ line, cpu, fileOffset: offset(5, cpu), text: screenText(bytes.subarray(0, 28)), hex: bytes.toString('hex') });
}
const credits = [];
for (let id = 0; id < 18; id++) {
  const cpu = readWord(5, 0x9259 + id * 2);
  const start = offset(5, cpu);
  let pos = start;
  const lines = [];
  while (rom[pos] !== 255) {
    const ppu = rom.readUInt16BE(pos);
    const count = rom[pos + 2];
    assert(ppu >= 0x2000 && ppu < 0x3000 && count >= 1 && count <= 32);
    const bytes = rom.subarray(pos + 3, pos + 3 + count);
    lines.push({ ppu, text: screenText(bytes) });
    pos += 3 + count;
  }
  credits.push({ id, cpu, fileOffset: start, lines, hex: rom.subarray(start, pos + 1).toString('hex') });
}
const endingOffset = offset(5, 0x8de1);
const ending = rom.subarray(endingOffset, rom.indexOf(255, endingOffset));
json('story.json', { intro, ending: { cpu: 0x8de1, fileOffset: endingOffset, text: screenText(ending), hex: ending.toString('hex') + 'ff' }, credits });

const music = [];
// The two audio drivers at $82FD and $9B80 consume different header lengths.
for (const [index, order, headers, notes, end, stride] of [
  [0x84da,0x84eb,0x84f9,0x8539,0x878c,8], [0xa000,0xa00a,0xa01f,0xa073,0xa3ca,6],
  [0xa3ca,0xa3d4,0xa3e4,0xa420,0xa62f,6], [0xa62f,0xa639,0xa65e,0xa6be,0xa936,6],
  [0xa936,0xa940,0xa960,0xa9c0,0xac09,6],
]) {
  const id = music.length;
  const descriptors = [];
  for(let p = headers; p < notes; p += stride) {
    const raw = prgBytes(6, p, stride);
    const data = raw.readUInt16LE(1);
    assert(data >= notes && data < end);
    const desc = {cpu: p, sequence: data, fileOffset: offset(6, data), headerHex: raw.toString('hex')};
    if (stride === 6) desc.channelOffsets = { pulse1: 0, triangle: raw[3], pulse2: raw[4], noise: raw[5] };
    descriptors.push(desc);
  }
  const path = 'music/group-' + id + '.bin';
  const bytes = prgBytes(6,index,end-index);
  save(path, bytes);
  music.push({ id, path, sha256: sha(bytes), bank: 6, fileOffset: offset(6, index), index, order, headers, notes, endExclusive: end, descriptorBytes: stride, descriptors });
}
json('music/index.json', music);

const hero=linkSprites(rom,ntsc);
json('link-frames.json',hero.frames);
save('link-frames.png',hero.image);
json('index.json', { sha256: digest, bodySha1: createHash('sha1').update(rom.subarray(16)).digest('hex'), chr: {file: 'graphics.chr', sha256: sha(chr), tileSize: 8, tiles: chr.length/16, pages}, maps, rooms: {index: 'rooms/index.json', sets: sets.length, slots: sets.length*63, uniqueLayoutOffsets: layoutByOffset.size, uniquePlacementOffsets: enemyByOffset.size}, dialogs: dialogs.length, musicGroups: music.length, playerFrames: 15 });
console.log('已验证并提取 ' + chr.length / 16 + ' 个图块、' + maps.length + ' 张世界地图、' + layoutByOffset.size + ' 个横版布局地址、' + dialogs.length + ' 条对话索引。');
