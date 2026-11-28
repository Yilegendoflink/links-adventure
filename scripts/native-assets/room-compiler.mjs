import { NES } from "jsnes";
import assert from "node:assert/strict";

// Standalone, offline invocation of the cartridge's banked room constructors.
// Only the room compiler's two ROM windows and its scratch RAM are needed.
export class RoomCompiler {
  constructor(rom) {
    this.rom = rom;
    this.cpu = new NES({ emulateSound: false }).cpu;
    this.ram = new Uint8Array(65536);
    const mem = this.ram;
    this.cpu.read = (addr) => mem[addr & 65535];
    this.cpu.write = (addr, value) => {
      if (addr < 0x8000) mem[addr] = value;
    };
    this.cpu.resetPending = false;
    this.cpu.REG_SP = 0xff;
    mem.set(rom.subarray(16 + 7 * 0x4000, 16 + 8 * 0x4000), 0xc000);
  }
  run(from, to) {
    const cpu = this.cpu;
    cpu.REG_PC = from;
    for (let i = 0; cpu.REG_PC !== to; i++) {
      if (i > 600000)
        throw Error(
          "Room constructor stalled at $" +
            cpu.REG_PC.toString(16) +
            " from " +
            from.toString(16),
        );
      cpu.emulate();
    }
  }
  init({ bank, world, region, previous = 0, palaceCode = 0 }) {
    const mem = this.ram;
    const from = 16 + bank * 16384;
    mem.fill(0, 0, 0x8000);
    mem.set(this.rom.subarray(from, from + 16384), 0x8000);
    mem[0x706] = region;
    mem[0x707] = world;
    mem[0x70a] = previous;
    mem[0x56c] = palaceCode;
    mem[0x785] = 1; // capture lit cave colors
    this.run(0xcd40, 0xcef6);
    assert.equal(mem[0x769], bank);
    this.base = mem.slice(0, 0x8000);
    const collision = [];
    for (let i = 0; i < 256; i++) {
      this.cpu.REG_ACC = i;
      this.call(0x850c);
      collision.push(this.cpu.F_CARRY);
    }
    this.collision = collision;
    this.basePage = mem[0x76e];
  }
  call(pc) {
    // Synthetic return to $0800, outside the cartridge's room data windows.
    this.cpu.REG_SP = 0xff;
    this.cpu.push(0x07);
    this.cpu.push(0xff);
    this.run(pc, 0x0800);
  }
  decode(slot, layout) {
    const m = this.ram;
    m.set(this.base);
    m[0x561] = slot;
    m[0xd4] = layout.cpu & 255;
    m[0xd5] = layout.cpu >> 8;
    this.cpu.REG_SP = 0xff;
    this.run(0xc568, 0xc5fc);
    this.call(0xd05b);
    const tiles = [];
    const width = layout.pages * 16;
    for (let y = 0; y < 13; y++)
      for (let x = 0; x < width; x++) {
        tiles.push(m[0x6000 + (x >> 4) * 208 + y * 16 + (x & 15)]);
      }
    return {
      tiles,
      palette: [...m.slice(0x305, 0x325)].map((color) => color & 63),
      width,
    };
  }
}
