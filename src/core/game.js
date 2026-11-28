import { NES, Controller } from 'jsnes';
import { nativeCode, entries, ROM_SHA256, ROM_CRC32 } from './cartridge.generated.js';

export { ROM_SHA256 };
const BANK_SIZE = 0x4000;
const SRAM_START = 0x6000;
const buttons = Object.fromEntries(
  ['a','b','select','start','up','down','left','right'].map(name => [name, Controller['BUTTON_' + name.toUpperCase()]])
);
const crcTable = Uint32Array.from({ length: 256 }, (_, x) => {
  for (let i=0; i<8; i++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
  return x >>> 0;
});
function crc(bytes) {
  let value = -1;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ -1) >>> 0;
}
function toBase64(bytes) {
  let text = '';
  for (let i=0; i<bytes.length; i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
function fromBase64(text,length) {
  if (typeof text !== 'string' || text.length !== Math.ceil(length/3)*4) throw Error('存档数据长度有误');
  const decoded = atob(text);
  if (decoded.length !== length) throw Error('存档数据长度有误');
  return Uint8Array.from(decoded, ch => ch.charCodeAt(0));
}

// JSNES supplies the cycle-level bus and devices. Normal ROM instructions
// dispatch directly to code generated from the physical PRG address.
function installCode(nes, bankIds, stats) {
  const mapper = nes.mmap;
  const loadBank = mapper.loadRomBank;
  mapper.loadRomBank = function(bank,address) {
    bankIds[(address-0x8000) >>> 14] = bank % nes.rom.romCount;
    loadBank.call(this,bank,address);
  };
  const cpu = nes.cpu;
  const originalStep = cpu.emulate;
  cpu._updatePrgReadPath();
  cpu.emulate = function() {
    const pc = cpu.REG_PC;
    // On RESET the entire seven-cycle sequence belongs to the hardware.
    if (cpu.resetPending) return originalStep.call(cpu);
    const offset = pc >= 0x8000
      ? bankIds[(pc-0x8000) >>> 14] * BANK_SIZE + (pc & 0x3fff) : -1;
    const code = offset >= 0 ? nativeCode[entries[offset]] : null;
    if (!code) {
      // RAM can contain dynamically copied code. An instruction physically
      // crossing bank windows also needs operands from the live bus.
      stats.fallback++;
      return originalStep.call(cpu);
    }
    const start = cpu.cycles;
    cpu._fetch();
    code(cpu, pc | 0xc000);
    if (cpu.prevNeedNmi || cpu.prevRunIrq) cpu._interruptSequence(0xfffe, false);
    stats.translated++;
    return cpu.cycles - start;
  };
}

function checkShape(value, template) {
  if (Array.isArray(template) || ArrayBuffer.isView(template)) {
    if (!Array.isArray(value) || value.length !== template.length ||
      value.some(item => !Number.isFinite(item))) throw Error('存档数组无效');
  } else if (template && typeof template === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('存档结构无效');
    for (const [key,item] of Object.entries(template)) {
      if (item !== undefined) checkShape(value[key],item);
    }
  } else if (template !== undefined && template !== null &&
      (typeof value !== typeof template || (typeof template === 'number' && !Number.isFinite(value)))) {
    throw Error('存档字段无效');
  }
}

export class GameCore {
  constructor(romBytes, { onFrame=()=>{}, onAudioSample=null, sampleRate=44100, battery,
    onBatteryRamWrite=()=>{} }={}) {
    this.rom = new Uint8Array(romBytes);
    if (this.rom.length !== 262160 || crc(this.rom) !== ROM_CRC32) {
      throw Error('卡带与网页预编译程序不匹配，请重新构建');
    }
    this.options = { onFrame, onAudioSample, sampleRate, onBatteryRamWrite };
    this.nes = this.newMachine();
    if (battery != null) {
      if (!(battery instanceof Uint8Array) || battery.length !== 8192) throw Error('卡带存档应为 8192 字节');
      this.nes.cpu.mem.set(battery, SRAM_START);
    }
    this.banks = [0,7];
    this.stats = { translated:0, fallback:0 };
    installCode(this.nes,this.banks,this.stats);
  }

  newMachine() {
    const nes = new NES(this.options);
    nes.loadROM(this.rom);
    nes.ppu.clipToTvSize = false;
    return nes;
  }
  frame() { this.nes.frame(); }
  setButton(name, pressed, player=1) {
    if (!Object.hasOwn(buttons,name) || (player!==1 && player!==2)) return;
    if (pressed) this.nes.buttonDown(player,buttons[name]);
    else this.nes.buttonUp(player,buttons[name]);
  }
  releaseButtons() {
    for (const id of Object.values(buttons)) {
      this.nes.buttonUp(1,id);
      this.nes.buttonUp(2,id);
    }
  }
  getBattery() { return this.nes.cpu.mem.slice(SRAM_START,0x8000); }

  snapshot() {
    const nes = this.nes;
    nes.ppu.catchUp();
    nes.papu.catchUp(nes.cpu.cycles);
    const device = nes.toJSON();
    // PRG windows and nametable mirrors can be reconstructed exactly.
    device.cpu.mem = toBase64(nes.cpu.mem.subarray(0,0x8000));
    device.ppu.vramMem = toBase64(nes.ppu.vramMem);
    delete device.ppu.vramMirrorTable;
    const screen = toBase64(new Uint8Array(nes.ppu.buffer.buffer));
    const payload = JSON.stringify({banks:this.banks,device,screen});
    return { format:'z2-web/1', rom:ROM_SHA256, crc:crc(new TextEncoder().encode(payload)), payload };
  }

  restore(save) {
    if (save?.format !== 'z2-web/1' || save.rom !== ROM_SHA256) throw Error('存档版本或卡带不匹配');
    if (typeof save.payload !== 'string' || save.payload.length > 3_000_000 ||
      crc(new TextEncoder().encode(save.payload)) !== save.crc) throw Error('存档校验失败');
    const {banks,device,screen} = JSON.parse(save.payload);
    if (!Array.isArray(banks) || banks.length !== 2 || banks.some(n => !Number.isInteger(n) || n<0 || n>7)) {
      throw Error('存档中的程序映射无效');
    }
    const memory = new Uint8Array(65536);
    memory.set(fromBase64(device.cpu.mem,0x8000));
    for (let i=0; i<2; i++) {
      const start = 16 + banks[i]*BANK_SIZE;
      memory.set(this.rom.subarray(start,start+BANK_SIZE),0x8000+i*BANK_SIZE);
    }
    device.cpu.mem = Array.from(memory);
    device.ppu.vramMem = Array.from(fromBase64(device.ppu.vramMem,0x8000));
    const pixels = fromBase64(screen,256*240*4);
    // Build and validate off to the side. Any failed import leaves the
    // currently running game and its battery state intact.
    const next = this.newMachine();
    const shape = next.toJSON();
    delete shape.ppu.vramMirrorTable;
    checkShape(device,shape);
    next.fromJSON(device);
    const mirroring = next.ppu.currentMirroring;
    next.ppu.currentMirroring = -1;
    next.ppu.setMirroring(mirroring);
    next.ppu.clipToTvSize = false;
    new Uint8Array(next.ppu.buffer.buffer).set(pixels);
    if (next.papu.sampleRate !== this.options.sampleRate) {
      next.papu.sampleRate = this.options.sampleRate;
      next.papu.setFrameRate(60);
    }
    installCode(next,banks,this.stats);
    this.banks = banks;
    this.nes = next;
    this.options.onFrame(next.ppu.buffer);
  }
}
