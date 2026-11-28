import { png } from "../assets/png.mjs";

export function exportScenes({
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
}) {
  const dir = "scenes/";
  const url = (file) => "/game-art/scenes/" + file;
  const scene = () => ({
    tiles: new Uint8Array(960).fill(0xf4),
    attributes: new Uint8Array(64),
    palette: new Uint8Array(32).fill(15),
  });
  function put(s, addr, value) {
    if (addr >= 0x2000 && addr < 0x23c0) s.tiles[addr - 0x2000] = value;
    if (addr >= 0x23c0 && addr < 0x2400) s.attributes[addr - 0x23c0] = value;
    if (addr >= 0x3f00 && addr < 0x3f20) s.palette[addr - 0x3f00] = value & 63;
  }
  function macros(s, fileOffset) {
    let p = fileOffset;
    while (rom[p] !== 255) {
      let addr = rom.readUInt16BE(p);
      const flag = rom[p + 2],
        count = flag & 63,
        step = flag & 128 ? 32 : 1;
      p += 3;
      for (let i = 0; i < count; i++) {
        put(s, addr, rom[p + (flag & 64 ? 0 : i)]);
        addr += step;
      }
      p += flag & 64 ? 1 : count;
    }
  }
  function raster(s, page) {
    const buf = Buffer.alloc(256 * 240);
    for (let y = 0; y < 240; y++)
      for (let x = 0; x < 256; x++) {
        const col = x >> 3,
          row = y >> 3,
          tile = s.tiles[row * 32 + col],
          attr = s.attributes[(row >> 2) * 8 + (col >> 2)];
        const pal = (attr >> (((row & 2) << 1) + (col & 2))) & 3;
        const v = tilePixel(page, tile, x & 7, y & 7);
        buf[y * 256 + x] = s.palette[v ? pal * 4 + v : 0];
      }
    return buf;
  }
  function saveScene(s, page, name) {
    write(dir + name + ".png", png(256, 240, ntsc, raster(s, page)));
    const file = name + ".layout.json";
    json(dir + file, {
      width: 32,
      height: 30,
      tileSize: 8,
      texture: url("chr-" + page + ".png"),
      tiles: [...s.tiles],
      attributes: [...s.attributes],
      palette: [...s.palette],
      colors: ntsc,
    });
    return url(name + ".png");
  }
  for (const page of [3, 15, 17]) {
    const data = Buffer.alloc(128 * 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++)
        data[y * 128 + x] = tilePixel(
          page,
          (y >> 3) * 16 + (x >> 3),
          x & 7,
          y & 7,
        );
    write(
      dir + "chr-" + page + ".png",
      png(128, 128, ["000000", "555555", "aaaaaa", "ffffff"], data),
    );
  }
  const over = scene();
  macros(over, 0x10);
  macros(over, 0xd9);
  const gameOver = {
    image: saveScene(over, 17, "game-over"),
    durationFrames: 240,
  };
  const ready = scene();
  // $6958 was copied from bank 0 $A980. $C3C0 later writes the actual
  // name and lives digit into this 16-tile row.
  macros(ready, 0x2990);
  ready.palette.set([15, 48, 18, 22], 0);
  const readyAddr = rom.readUInt16BE(0x2990) - 0x2000;
  ready.tiles.fill(0xf4, readyAddr, readyAddr + 8);
  ready.tiles[readyAddr + 15] = 0xf4;
  const revive = {
    image: saveScene(ready, 3, "revive"),
    name: { x: (readyAddr % 32) * 8, y: (readyAddr >> 5) * 8, max: 8 },
    lives: { x: ((readyAddr + 15) % 32) * 8, y: (readyAddr >> 5) * 8 },
    hero: { x: 120, y: 80, frame: 3 },
    durationFrames: 112,
  };
  const endingBase = { bank: 5, world: 5, region: 2, palaceCode: 2 };
  compiler.init(endingBase);
  function endingRoom(slot) {
    const s = scene();
    const layout = layouts.get(
      roomGroups["great-palace"].rooms[slot].layoutOffset,
    );
    const { tiles, palette, width } = compiler.decode(slot, layout);
    s.palette.set(palette);
    const mem = compiler.ram;
    for (let y = 0; y < 13; y++)
      for (let x = 0; x < 16; x++) {
        const id = tiles[y * width + x],
          p = id >> 6;
        const base = mem[0x8500 + p * 2] | (mem[0x8501 + p * 2] << 8);
        const start = base + (id & 63) * 4,
          row = y * 2 + 4,
          col = x * 2;
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 2; i++)
            s.tiles[(row + j) * 32 + col + i] = mem[start + i * 2 + j];
        const idx = (row >> 2) * 8 + (col >> 2),
          shift = ((row & 2) << 1) + (col & 2);
        s.attributes[idx] = (s.attributes[idx] & ~(3 << shift)) | (p << shift);
      }
    for (let row = 0; row < 4; row++)
      s.tiles.fill(0x9a + (row & 1), row * 32, (row + 1) * 32);
    s.attributes.fill(0x55, 0, 8);
    return s;
  }
  const sleeping = endingRoom(61);
  const asleepImg = saveScene(sleeping, 15, "palace-asleep");
  const awake = structuredClone(sleeping);
  macros(awake, 0x14d5e);
  const awakeImg = saveScene(awake, 15, "palace-awake");
  const talk = endingRoom(62);
  macros(talk, 0x14dbd);
  const talkImg = saveScene(talk, 15, "palace-dialogue");
  // Characters in the dialogue are OAM cells separate from the room.
  function sprite(name, records, palette, page = 14) {
    const x0 = Math.min(...records.map((r) => r[3])),
      x1 = Math.max(...records.map((r) => r[3])) + 8;
    const y0 = Math.min(...records.map((r) => r[0])),
      y1 = Math.max(...records.map((r) => r[0])) + 16;
    const w = x1 - x0,
      h = y1 - y0,
      buf = Buffer.alloc(w * h);
    for (const [y, tile, attr, x] of records) {
      if (tile === 0xf5) continue;
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 8; i++) {
          const sy = attr & 128 ? 15 - j : j;
          const sx = attr & 64 ? 7 - i : i;
          const v = tilePixel(
            page + (tile & 1),
            (tile & 254) + (sy >> 3),
            sx,
            sy & 7,
          );
          if (v)
            buf[(y - y0 + j) * w + x - x0 + i] =
              1 + palette[16 + 4 * (attr & 3) + v];
        }
    }
    write(dir + name + ".png", png(w, h, ["000000", ...ntsc], buf, true));
    return { image: url(name + ".png"), x: x0, y: y0 + 1, width: w, height: h };
  }
  function records(file, count) {
    return Array.from({ length: count }, (_, i) => [
      ...rom.subarray(file + i * 4, file + i * 4 + 4),
    ]);
  }
  const cast = records(0x14d9d, 8);
  const link = sprite(
    "link-finale",
    cast.filter((c) => c[3] < 128),
    talk.palette,
  );
  const zelda = sprite(
    "zelda",
    cast.filter((c) => c[3] >= 128),
    talk.palette,
  );
  const raised = sprite("link-raising", records(0x14c1d, 4), sleeping.palette);
  const relic = records(0x14c15, 2);
  relic[0][2] = 3;
  relic[1][2] = 0x43;
  const relicPalette = Uint8Array.from(sleeping.palette);
  relicPalette.set([15, 0x27, 0x37, 0x30], 28);
  const triforce = sprite("triforce", relic, relicPalette);
  const story = read("story.json");
  const lines = story.ending.text
    .replace("{07}", "!")
    .match(/.{1,10}/g)
    .map((text, i) => ({ text, x: 88, y: 112 + 16 * i }));
  // The credit program closes the alternating 2×2 curtain all the way down,
  // then places the five central logo cells with the $9058 PPU macro.
  const credits = scene();
  credits.palette.set(talk.palette);
  for (let row = 0; row < 30; row++)
    for (let col = 0; col < 32; col++) {
      credits.tiles[row * 32 + col] = rom[0x14f0b + (row & 1) * 2 + (col & 1)];
    }
  credits.attributes.fill(0x55);
  macros(credits, 0x15068);
  credits.palette.set(rom.subarray(0x150d6, 0x150da), 0);
  credits.palette.set(rom.subarray(0x150f6, 0x150fa), 8);
  const creditsImg = saveScene(credits, 15, "credits");
  const pages = story.credits.map((block) =>
    block.lines.map(({ ppu, text }) => ({
      text: text.trimEnd(),
      x: ((ppu - 0x2000) % 32) * 8,
      y: ((ppu - 0x2000) >> 5) * 8,
    })),
  );
  // Sleeping / waking princess is originally in the nametable. Extract her
  // composited location as an independent layer on top of an empty dais.
  const isolated = [];
  for (const [name, s] of [
    ["asleep", sleeping],
    ["awake", awake],
  ]) {
    const surface = raster(s, 15),
      mask = Buffer.alloc(32 * 32),
      x0 = 112,
      y0 = 128;
    const blank = s.palette[0];
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const c = surface[(y + y0) * 256 + x + x0];
        if (c !== blank) mask[y * 32 + x] = c + 1;
      }
    write(
      dir + "princess-" + name + ".png",
      png(32, 32, ["000000", ...ntsc], mask, true),
    );
    isolated.push({
      image: url("princess-" + name + ".png"),
      x: x0,
      y: y0,
      width: 32,
      height: 32,
    });
  }
  const empty = structuredClone(sleeping);
  for (let y = 16; y < 20; y++)
    empty.tiles.fill(0xf4, y * 32 + 14, y * 32 + 18);
  const emptyImg = saveScene(empty, 15, "palace-empty");
  function heroLayer(name, frame) {
    write(dir+name+".png",hero.single(frame));
    return {image:"/game-art/scenes/"+name+".png",width:48,height:32};
  }
  const fallen = heroLayer("link-fallen",10);
  revive.hero = {...revive.hero, ...heroLayer("link-ready",3)};
  json(dir + "index.json", {
    size: { width: 256, height: 240 },
    gameOver,
    revive,
    death: { heroFrame: 10, image: fallen.image,width:fallen.width,height:fallen.height },
    ending: {
      sleeping: asleepImg,
      awake: awakeImg,
      dialogue: talkImg,
      credits: creditsImg,
      emptyStage: emptyImg,
      sleepingLayer: isolated[0],
      awakeLayer: isolated[1],
      link,
      zelda,
      raised,
      triforce,
      lines,
      pages,
      letterIntervalFrames: 16,
      creditPauseFrames: 192,
      programRooms: [61, 62],
    },
    intro: {
      lines: story.intro.map((line) => line.text.trimEnd()),
      logo: "/game-art/interface/logo.png",
      landscape: "/game-art/interface/sword-landscape.png",
    },
  });
}
