import assert from "node:assert/strict";
import { png } from "../assets/png.mjs";

export function exportEffects({
  compiler,
  rom,
  tilePixel,
  ntsc,
  write,
  catalog,
}) {
  const colors = ["000000", ...ntsc];
  const mem = compiler.ram;
  const west = { bank: 1, region: 0, world: 0 };
  const east = { bank: 2, region: 2, world: 0 };
  const gooma = { bank: 4, region: 2, world: 3, palaceCode: 0 };

  function setArea(config, room = 0) {
    compiler.init(config);
    const ptr = mem[0x8523 + room * 2] | (mem[0x8524 + room * 2] << 8);
    return compiler.decode(room, { cpu: ptr, pages: 1 }).palette.slice(16);
  }

  function render(cells, palette, page) {
    const left = Math.min(...cells.map((c) => c[3])),
      right = Math.max(...cells.map((c) => c[3])) + 8;
    const top = Math.min(...cells.map((c) => c[0])),
      bottom = Math.max(...cells.map((c) => c[0])) + 16;
    const width = right - left,
      height = bottom - top,
      pixels = Buffer.alloc(width * height);
    for (const [cy, tile, attr, cx] of cells.toReversed()) {
      if (tile === 0xf5) continue;
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 8; x++) {
          const sy = attr & 128 ? 15 - y : y,
            sx = attr & 64 ? 7 - x : x;
          const color = tilePixel(
            page + (tile & 1),
            (tile & 254) + (sy >> 3),
            sx,
            sy & 7,
          );
          if (color)
            pixels[(cy - top + y) * width + cx - left + x] =
              1 + palette[(attr & 3) * 4 + color];
        }
    }
    return { width, height, pixels };
  }

  function atlas(path, records) {
    const columns = Math.max(...records.map((r) => r.samples.length));
    const cellWidth = Math.max(
      ...records.flatMap((r) => r.samples.map((f) => f.width)),
    );
    const cellHeight = Math.max(
      ...records.flatMap((r) => r.samples.map((f) => f.height)),
    );
    const width = cellWidth * columns,
      height = cellHeight * records.length;
    const pixels = Buffer.alloc(width * height),
      frames = {};
    for (const [row, { kind, samples, frameTicks }] of records.entries()) {
      const poses = samples.map((p, col) => {
        const x = col * cellWidth,
          y = row * cellHeight;
        for (let j = 0; j < p.height; j++)
          p.pixels.copy(
            pixels,
            (y + j) * width + x,
            j * p.width,
            (j + 1) * p.width,
          );
        assert(
          p.pixels.some((v) => v !== 0),
          "空贴图 " + kind,
        );
        return { x, y, width: p.width, height: p.height };
      });
      frames[kind] = { ...poses[0], poses, frameTicks };
    }
    write(path, png(width, height, colors, pixels, true));
    return { image: "/game-art/" + path, frames };
  }

  const castlePalette = setArea(west);
  const castlePage = compiler.basePage;
  // Freeze the scroll at $0100 when running the isolated OAM drawer. Its
  // two screen-local X values are converted back into world coordinates.
  mem.set(rom.subarray(16, 16 + 0x4000), 0x8000);
  mem[0x72a] = 1;
  mem[0x72c] = 0;
  const torchFrames = [];
  const torchPositions = [];
  for (const frame of [0, 4]) {
    mem[0x12] = frame;
    compiler.call(0x80e5);
    const cells = Array.from({ length: 4 }, (_, i) => [
      ...mem.slice(0x250 + i * 4, 0x254 + i * 4),
    ]);
    torchFrames.push(render(cells.slice(0, 2), castlePalette, castlePage));
    if (frame === 0)
      for (const cell of [cells[0], cells[2]]) {
        torchPositions.push({
          kind: "torch",
          x: 256 + cell[3],
          y: cell[0] + 1 - 32,
        });
      }
  }
  catalog.decorations = atlas("sprites/decorations.png", [
    { kind: "torch", samples: torchFrames, frameTicks: 4 },
  ]);
  catalog.decorations.rooms = { "west-hyrule:0": torchPositions };

  const records = [];
  function sampleShot(area, routine, kind, id, frameTicks, count) {
    const palette = setArea(area),
      samples = [];
    for (let n = 0; n < count; n++) {
      mem.set(compiler.base);
      mem[0x30] = 96;
      mem[0xce] = 96;
      mem[0x97] = 0x30;
      mem[0x87] = id;
      mem[0x66] = 2;
      mem[0x12] = n * frameTicks;
      for (let i = 0; i < 64; i++) mem[0x200 + i * 4] = 248;
      compiler.cpu.REG_X = 0;
      compiler.call(routine);
      const cells = [];
      for (let i = 0; i < 64; i++) {
        const cell = [...mem.slice(0x200 + i * 4, 0x204 + i * 4)];
        if (
          Math.abs(cell[0] - 96) <= 24 &&
          Math.abs(cell[3] - 96) <= 24 &&
          cell[1] !== 0xf5
        )
          cells.push(cell);
      }
      assert(cells.length > 0, kind);
      samples.push(render(cells, palette, compiler.basePage));
    }
    records.push({ kind, samples, frameTicks });
  }
  // Moblin's thrown two-cell spear also supplies the native arrow/bolt.
  sampleShot(west, 0x9718, "spear", 5, 4, 1);
  sampleShot(west, 0x9718, "rock", 3, 4, 2);
  sampleShot(west, 0x9718, "axe", 7, 4, 4);
  sampleShot(west, 0x9718, "boomerang", 6, 4, 4);
  sampleShot(east, 0x967e, "magic", 6, 1, 4);
  sampleShot(east, 0x967e, "mace", 7, 4, 4);
  const palacePalette = setArea(gooma, 13),
    page = compiler.basePage;
  // Gooma's ball has two adjacent OAM cells; its chain links use a third
  // tile and are positioned by the boss independently of the ball.
  mem[0x262] = 2;
  compiler.run(0xb709, 0xb728);
  const ball = [
    [0, mem[0x241], mem[0x242], 0],
    [0, mem[0x245], mem[0x246], 8],
  ];
  records.push({
    kind: "chain",
    samples: [render(ball, palacePalette, page)],
    frameTicks: 1,
  });
  const chainTile = mem[0xb6e8];
  assert.equal(chainTile, 0xbe);
  records.push({
    kind: "chainLink",
    samples: [render([[0, chainTile, 3, 0]], palacePalette, page)],
    frameTicks: 1,
  });
  catalog.projectiles = atlas("sprites/projectiles.png", records);
  const frames = catalog.projectiles.frames;
  for (const name of ["bolt", "arrow"]) frames[name] = frames.spear;
  frames.orb = frames.magic;
}
