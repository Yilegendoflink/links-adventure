import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import { NES, Controller } from 'jsnes';
import { GameCore, ROM_SHA256 } from '../../src/core/game.js';
import { readCartridge, root } from './read-cartridge.mjs';

const rom = readCartridge();
const buffers = { translated:[], reference:[] };
const collect = id => (left,right) => { buffers[id].push(left,right); };
let saveWrites=0;
const sampleRate=48000;
const game = new GameCore(rom,{sampleRate,onAudioSample:collect('translated'),onBatteryRamWrite:address=>{
  if(address>=0x6002 && address<0x6034)saveWrites++;
}});
const ref = new NES({sampleRate,onAudioSample:collect('reference')});
ref.loadROM(rom);
ref.ppu.clipToTvSize = false;
let frames = 0, samples = 0, peak = 0;
const checkpoints = {};
const banks = new Set();
function frame() {
  buffers.translated.length = buffers.reference.length = 0;
  game.frame();
  ref.frame();
  frames++;
  assert.deepEqual(buffers.translated,buffers.reference,'Audio at frame '+frames);
  for (const value of buffers.translated) peak = Math.max(peak,Math.abs(value));
  samples += buffers.translated.length/2;
  const machine = game.nes;
  assert.equal(machine.cpu.REG_PC,ref.cpu.REG_PC,'PC at frame '+frames);
  assert.equal(machine.cpu.cycles,ref.cpu.cycles,'Cycle count at frame '+frames);
  assert.deepEqual(machine.cpu.mem,ref.cpu.mem,'CPU address space at frame '+frames);
  assert.deepEqual(machine.ppu.buffer,ref.ppu.buffer,'Framebuffer at frame '+frames);
  banks.add(game.banks[0]);
}
const play = count => { for (let i=0; i<count; i++) frame(); };
function button(key, down, player=1) {
  const id = Controller['BUTTON_'+key.toUpperCase()];
  game.setButton(key,down,player);
  if (down) ref.buttonDown(player,id);
  else ref.buttonUp(player,id);
}
function tap(key) { button(key,true); play(3); button(key,false); play(30); }
function mark(name) {
  checkpoints[name] = {frame:frames,lowBank:game.banks[0],pc:game.nes.cpu.REG_PC,
    screenCrc32:crc32(new Uint8Array(game.nes.ppu.buffer.buffer)).toString(16).padStart(8,'0')};
}
function textOnScreen() {
  const chars = game.nes.ppu.vramMem.subarray(0x2000,0x23c0);
  return Array.from(chars,n => n>=0xda && n<=0xf3 ? String.fromCharCode(65+n-0xda) : ' ').join('');
}
play(170); mark('title');
tap('start'); assert.match(textOnScreen(),/REGISTER YOUR NAME/); mark('fileSelect');
tap('start'); tap('a'); assert.match(textOnScreen(),/A B C D E F G H/); mark('registerA');
tap('select'); tap('select'); tap('select'); tap('start');
tap('start'); play(150); assert.match(textOnScreen(),/MAGIC/); mark('startingPalace');
button('right',true); play(50);
button('a',true); play(10); button('a',false);
button('b',true); play(7); button('b',false);

// Compare a restored device with the continuously running reference, including
// all bus cycles, future sound samples and the very first displayed picture.
ref.ppu.catchUp(); ref.papu.catchUp(ref.cpu.cycles);
const state = JSON.parse(JSON.stringify(game.snapshot()));
const referenceState=JSON.stringify(ref.toJSON(),(_key,v)=>ArrayBuffer.isView(v)?Array.from(v):v);
const screen = game.nes.ppu.buffer.slice();
game.restore(state);
assert.deepEqual(game.nes.ppu.buffer,screen);
play(300); button('right',false); mark('afterMovingRight');
tap('start'); tap('start'); play(75); mark('afterPauseAndResume');
assert(peak>0);
assert.equal(new Set(Object.values(checkpoints).map(x=>x.screenCrc32)).size,Object.keys(checkpoints).length);
// The original menu checks controller two while the spell/status screen is open.
tap('start');
button('a',true,2); button('up',true,2); play(5);
button('a',false,2); button('up',false,2); play(180);
assert.match(textOnScreen(),/CONTINUE/); assert.match(textOnScreen(),/SAVE/);
mark('inGameSaveMenu');
saveWrites=0;
tap('select'); tap('start'); play(140);
assert(saveWrites>=50,'Original Save command persisted the 50-byte hero record');
const originalSaveRecordWrites=saveWrites;
const battery=game.getBattery();

// Re-open the registered character after a cold boot with battery bytes only.
const reboot = new GameCore(rom,{battery});
for (let n=0; n<170; n++) reboot.frame();
reboot.setButton('start',true); for(let n=0; n<3; n++) reboot.frame();
reboot.releaseButtons(); for (let n=0; n<40; n++) reboot.frame();
const firstSlot = reboot.nes.ppu.vramMem.subarray(0x2100,0x2110);
const slotName = firstSlot.indexOf(0xda);
assert(slotName>=0,'Registered A after power cycle');
assert.throws(()=>game.restore({...state,crc:state.crc^1}),/校验/);
assert.throws(()=>game.restore({...state,rom:'wrong'}),/卡带/);
assert.throws(()=>new GameCore(rom,{battery:new Uint8Array(42)}),/8192/);

// Isolate all three branches of the game's lock logic. Device time advances
// normally, but this targeted check enters the routine at its known address.
const doorTests = [];
for (const [magic,keys] of [[0,0],[0,2],[1,2]]) {
  const test = new GameCore(rom);
  const baseline = new NES(); baseline.loadROM(rom);
  const results = [];
  for (const nes of [test.nes,baseline]) {
    const c=nes.cpu;
    c.resetPending=false; c.REG_PC=0xd9da;
    c.mem[0x78c]=magic; c.mem[0x793]=keys;
    for(let step=0; step<8 && c.REG_PC!==0xd9e7 && c.REG_PC!==0xd9fd; step++) c.emulate();
    results.push([c.REG_PC,c.mem[0x793],c.cycles]);
  }
  assert.deepEqual(results[0],results[1]);
  assert.equal(results[0][0], magic||keys ? 0xd9e7 : 0xd9fd);
  assert.equal(results[0][1],magic ? keys : Math.max(0,keys-1));
  doorTests.push({magic,keys,remaining:results[0][1],pc:results[0][0]});
}

// Exercise every official addressing/instruction pair on actual PRG bytes,
// with two different status/register sets (including both branch directions).
const definitions=fs.readFileSync(path.join(root,'node_modules/jsnes/src/cpu.js'),'utf8')
  .split('// --- Unofficial opcodes ---')[0];
const forms=new Map();
for(const match of definitions.matchAll(/(0x[0-9a-f]+): \{ ins: INS_([A-Z]+), mode: ADDR_([A-Z]+),\s+size: (\d)/g)) {
  const key=match[2]+'_'+match[3];
  if(!forms.has(key))forms.set(key,Number(match[1]));
}
assert.equal(forms.size,151);
const opcodeTest = new GameCore(rom);
const opcodeRef = new NES();
opcodeRef.loadROM(rom);
const prg=rom.subarray(16,131088);
const registers=['REG_PC','REG_SP','REG_ACC','REG_X','REG_Y','F_CARRY','F_ZERO','F_SIGN','F_OVERFLOW','F_INTERRUPT','F_DECIMAL','cycles','dataBus'];
for(const [form,opcode] of forms) {
  const offset=prg.indexOf(opcode);
  assert(offset>=0 && (offset & 0x3fff)<0x3ffd,form);
  const addr=0x8000+(offset & 0x3fff);
  for(const flags of [0,255]) {
    for(const nes of [opcodeTest.nes,opcodeRef]) {
      nes.mmap.loadRomBank(offset>>>14,0x8000);
      const c=nes.cpu;
      c.resetPending=false; c.REG_PC=addr;
      c.REG_ACC=0x80 ^ flags; c.REG_X=0x01 ^ flags; c.REG_Y=0xff ^ flags;
      c.setStatus(flags);
      c.emulate();
    }
    for(const name of registers) assert.equal(opcodeTest.nes.cpu[name],opcodeRef.cpu[name],form+': '+name);
    assert.deepEqual(opcodeTest.nes.cpu.mem,opcodeRef.cpu.mem,form+': memory');
  }
}
assert.equal(opcodeTest.stats.translated,302);
// Dynamically writable RAM stays on the hardware interpreter.
for(const nes of [opcodeTest.nes,opcodeRef]) {
  const c=nes.cpu;
  c.REG_PC=0x7000; c.mem.set([0xa9,0x58],0x7000); c.emulate();
  assert.equal(c.REG_ACC,0x58);
}
assert.equal(opcodeTest.stats.fallback,1);

// Isolate the post-boss transition independent of a particular TAS route.
// Bank 5 $9BBA sets $076C=3, blanks rendering, and increments $0726.
// Seed that transition in both machines at the same already-tested checkpoint.
// This fixture covers the ending scene and credits; it does not beat the boss.
const normalInputFrames=frames;
game.restore(state); ref.fromJSON(JSON.parse(referenceState)); ref.ppu.clipToTvSize=false;
for(const nes of [game.nes,ref]) {
  nes.buttonUp(1,Controller.BUTTON_RIGHT);
  nes.cpu.mem[0x76c]=3;
  nes.cpu.write(0x2001,0);
  nes.cpu.mem[0x726]=(nes.cpu.mem[0x726]+1)&255;
}
const endingFixture={};
for(let n=1;n<=4800;n++){
  frame();
  if(n%12!==0)continue;
  const text=textOnScreen().trim().replace(/ +/g,' ');
  if(!endingFixture.dialogueFrame && text.includes('YOU SAVED HYRULE AND YOU ARE A REAL HERO')) endingFixture.dialogueFrame=n;
  if(!endingFixture.creditsFrame && text.includes('EXECUTIVE PRODUCER')) endingFixture.creditsFrame=n;
  if(endingFixture.dialogueFrame && endingFixture.creditsFrame)break;
}
assert(endingFixture.dialogueFrame && endingFixture.creditsFrame,'Original ending dialogue and credits');
endingFixture.framesCompared=frames-normalInputFrames;
const report = {rom:ROM_SHA256,reference:'jsnes@3.0.0 interpreter; NTSC, no overscan crop',sampleRate,
  normalInputFrames,endingFixture,framesCompared:frames,stereoSamplePairsCompared:samples,peakSample:peak,lowBanksVisited:[...banks],
  dispatchCounts:game.stats,checkpoints,savePayloadChars:state.payload.length,
  batterySlotAColumn:slotName,originalSaveRecordWrites,doorTests,
  instructionFormsChecked:forms.size,instructionCasesCompared:302,writableRamCase:true};
const output = JSON.stringify(report,null,2)+'\n';
fs.writeFileSync(path.join(root,'analysis/runtime/verification.json'),output);
console.log(output);
