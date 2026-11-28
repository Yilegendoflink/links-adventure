import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {NES} from 'jsnes';
import {RoomCompiler} from './room-compiler.mjs';
import {png} from '../assets/png.mjs';

// Regression oracle: compare the shipped PNG, not the generator's in-memory
// raster, against actual PPU output. No gameplay recording or long playthrough.
const root=new URL('../../',import.meta.url);
const file=p=>fileURLToPath(new URL(p,root));
const prg=fs.readFileSync(file('analysis/code/program.prg'));
const chr=fs.readFileSync(file('analysis/assets/graphics.chr'));
const rom=Buffer.concat([Buffer.from('4e45531a081012000000000000000000','hex'),prg,chr]);
function decodeSheet(path){
  const bytes=fs.readFileSync(path),chunks=[];
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  assert.equal(bytes[25],3,'expected an indexed PNG');
  let palette,alpha;
  for(let i=8;i<bytes.length;){
    const len=bytes.readUInt32BE(i),type=bytes.toString('ascii',i+4,i+8),data=bytes.subarray(i+8,i+8+len);
    if(type==='IDAT')chunks.push(data);
    if(type==='PLTE')palette=data;
    if(type==='tRNS')alpha=data;
    i+=len+12;
  }
  assert.equal(alpha?.[0],0);
  const scan=inflateSync(Buffer.concat(chunks));
  for(let y=0;y<height;y++)assert.equal(scan[y*(width+1)],0,'unexpected PNG row filter');
  return {at:(x,y)=>scan[y*(width+1)+1+x],palette};
}
const atlas=decodeSheet(file('public/game-art/sprites/link.png'));
assert(fs.readFileSync(file('analysis/assets/link-frames.png')).equals(fs.readFileSync(file('public/game-art/sprites/link.png'))));
const rgb=JSON.parse(fs.readFileSync(file('analysis/assets/maps/terrain.json'))).rgb;
const cpu=new RoomCompiler(rom),nes=new NES({emulateSound:false});
nes.loadROM(rom);nes.ppu.clipToTvSize=false;
// Park the CPU in WRAM while the real PPU scans two frames of stable OAM.
nes.cpu.resetPending=false;nes.cpu.REG_PC=0x6000;
nes.cpu.mem.set([0x4c,0,0x60],0x6000);
const ppu=nes.ppu;ppu.updateControlReg1(0x20);ppu.updateControlReg2(0x14);
const palette=[0x0f,0x18,0x36,0x2a];
palette.forEach((color,i)=>ppu.mirroredWrite(0x3f10+i,color));
const colors=palette.map(i=>rgb[i]);
assert.equal(atlas.palette.toString('hex'),colors.join('').toLowerCase());
const field={bank:1,world:0,region:0},town={bank:3,world:1,region:0};
const palace={bank:4,world:3,region:0,palaceCode:0},finalPalace={bank:5,world:5,region:2,palaceCode:2};
let comparisons=0,preview;
function check(pose,left,room){
  cpu.init(room);
  const page=cpu.ram[0x76e],m=cpu.ram;
  m.fill(0,0,0x8000);
  for(let i=0x200;i<0x300;i+=4)m[i]=0xf8;
  m[0x4d]=96;m[0x29]=96;m[0x19]=1;m[0xb5]=1;m[0x9f]=left?2:1;
  if(pose===11){
    m[0x512]=1;
    cpu.run(0x9ba8,0x9bb7); // Post-duel script writes its own facing and pose.
  }else if(pose>=12){
    m.set(prg.subarray(0,0x4000),0x8000);
    m[0x707]=room.world;m[0x49c]=2;m[0x7fb]=1;
    cpu.call(0x9341); // The actual item acquisition code chooses the body.
  }else m[0x80]=pose;
  assert.equal(m[0x80],pose);
  cpu.call(0xebf0);
  nes.mmap.load8kVromBank(page,0);ppu.spriteMem.set(m.subarray(0x200,0x300));
  nes.frame();nes.frame();
  const ref=Buffer.alloc(48*32),sprite=Buffer.alloc(48*32);
  const slot=pose+(left?15:0);
  for(let y=0;y<32;y++)for(let x=0;x<48;x++){
    const actual=ppu.buffer[(m[0x29]+1+y)*256+m[0xcc]+16-24+x];
    const color=Array.from(ppu.palColors.subarray(16,20)).indexOf(actual);
    const fromFile=atlas.at((slot%5)*48+x,Math.floor(slot/5)*32+y);
    assert.equal(fromFile,color,`pose ${pose} facing ${left?'left':'right'} CHR ${page} pixel ${x},${y}`);
    ref[y*48+x]=color;sprite[y*48+x]=fromFile;
  }
  assert(ref.some(pixel=>pixel!==0));
  if(pose===11 && left)preview=[ref,sprite];
  comparisons++;
}
for(const left of [false,true])for(let pose=0;pose<15;pose++){
  check(pose,left,pose===11?finalPalace:pose===13?town:pose===14?palace:field);
}
if(process.argv.includes('--preview')){
  const width=192,height=128,pixels=Buffer.alloc(width*2*height);
  for(let y=0;y<height;y++)for(let x=0;x<width*2;x++)
    pixels[y*width*2+x]=preview[Math.floor(x/width)][(y>>2)*48+((x%width)>>2)];
  fs.writeFileSync(file('analysis/assets/link-pose-11-check.png'),png(width*2,height,colors,pixels,true));
}
console.log(`${comparisons} atlas cells matched the PPU in opacity and palette index (48 × 32 each).`);
