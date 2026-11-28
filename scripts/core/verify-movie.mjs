// Optional long-form regression: controller inputs only, supplied separately.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { NES } from 'jsnes';
import { GameCore, ROM_SHA256 } from '../../src/core/game.js';
import { nativeCode, entries } from '../../src/core/cartridge.generated.js';
import { root, readCartridge } from './read-cartridge.mjs';

if (!process.argv[2]) throw Error('Usage: node scripts/core/verify-movie.mjs path/to/input.fm2');
const recording=fs.readFileSync(process.argv[2]);
const endingOnly=process.argv.includes('--ending-only');
const lines=recording.toString('utf8').split(/\r?\n/);
const inputs=lines.filter(s=>s.startsWith('|'));
const rom=readCartridge();
const gameAudio=new Float64Array(4096), refAudio=new Float64Array(4096);
let gi=0,ri=0,frames=0,totalSamples=0;
const game=new GameCore(rom,{onAudioSample:(l,r)=>{gameAudio[gi++]=l; gameAudio[gi++]=r;}});
const ref=new NES({sampleRate:44100,onAudioSample:(l,r)=>{refAudio[ri++]=l; refAudio[ri++]=r;}});
ref.loadROM(rom); ref.ppu.clipToTvSize=false;
const markers=[
  [0,0x88e8,'overworldBoundaries'],[0,0x8dc3,'castSpell'],
  [3,0xb480,'townDialogue'],[7,0xd6c1,'linkCollision'],[7,0xe2ef,'linkDamaged'],
  [4,0x981d,'horseheadAI'],[4,0xbc7e,'helmetheadGoomaBarbaInit'],
  [5,0xa359,'thunderbirdAI'],[5,0x9796,'darkLinkTrigger'],[5,0x990c,'darkLinkAI'],
  [5,0x8b50,'endingSequence'],[5,0xb9ca,'batteryWrite'],
];
const hits = {}, visited = new Set();
const wrapped = new Set();
const eventsByOffset=new Map();
for(const [bank,pc,name] of markers) {
  const offset=bank*16384+(pc & 0x3fff);
  eventsByOffset.set(offset,name);
  const index=entries[offset];
  if (wrapped.has(index)) continue;
  wrapped.add(index);
  const fn=nativeCode[index];
  nativeCode[index]=function(c,normalizedPC){
    const address=(c.REG_PC-1)&65535;
    const mapped=game.banks[(address-0x8000)>>>14]*16384+(address&0x3fff);
    const event=eventsByOffset.get(mapped);
    if(event) {
      if(!hits[event])hits[event]={firstFrame:frames+1,lastFrame:0,calls:0};
      hits[event].calls++;hits[event].lastFrame=frames+1;
    }
    return fn(c,normalizedPC);
  };
}
const buf = a => Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const ga=buf(gameAudio),ra=buf(refAudio);
const gm=buf(game.nes.cpu.mem),rm=buf(ref.cpu.mem);
const gp=buf(game.nes.ppu.buffer),rp=buf(ref.ppu.buffer);
const keys=['right','left','down','up','start','select','b','a'];
const last=['........','........'];
function set(player,pattern) {
  pattern ||= '........';
  if(pattern.length!==8) throw Error('Only standard eight-button NES controllers are supported');
  const before=last[player-1];
  if(pattern===before) return;
  for(let i=0;i<8;i++) {
    const held=pattern[i]!=='.' && pattern[i]!==' ';
    if(pattern[i]!==before[i]) {
      game.setButton(keys[i],held,player);
      if(held)ref.buttonDown(player,7-i);else ref.buttonUp(player,7-i);
    }
  }
  last[player-1]=pattern;
}
let finalText=[];
const visible = () => Array.from(game.nes.ppu.vramMem.subarray(0x2000,0x23c0),
  n=>n>=0xda&&n<=0xf3?String.fromCharCode(65+n-0xda):' ').join('').trim().replace(/ +/g,' ');
const endingScreens={};
let compared=0;
const waitAfterInput=endingOnly?5500:720;
for(let i=0;i<inputs.length+waitAfterInput;i++){
  const row=i<inputs.length?inputs[i].split('|'):['','0','........','........'];
  if(row[1]!=='0') throw Error('Replay has a reset or an unsupported peripheral command at '+i);
  set(1,row[2]);set(2,row[3]);
  gi=ri=0;game.frame();frames++;
  if(!endingOnly){
    ref.frame(); compared++;
    assert.equal(gi,ri);
    assert(gi<=gameAudio.length);
    assert(ga.compare(ra,0,ri*8,0,gi*8)===0,'Audio '+frames);
    assert(gm.equals(rm),'CPU RAM '+frames);assert(gp.equals(rp),'Pixels '+frames);
    assert.equal(game.nes.cpu.cycles,ref.cpu.cycles);assert.equal(game.nes.cpu.REG_PC,ref.cpu.REG_PC);
    totalSamples+=gi/2;
  }
  visited.add(game.banks[0]);
  if(frames%10000===0)console.log(frames,endingOnly?'frames played':'frames compared',Object.keys(hits).join(', '));
  if(i===inputs.length-1 || i===inputs.length+waitAfterInput-1) {
    finalText.push({frame:frames,text:visible()});
  }
  if(i>=inputs.length && i%12===0){
    const text=visible();
    if(!endingScreens.dialogue && text.includes('YOU SAVED HYRULE AND YOU ARE A REAL HERO'))endingScreens.dialogue={frame:frames,text};
    if(!endingScreens.credits && text.includes('EXECUTIVE PRODUCER'))endingScreens.credits={frame:frames,text};
  }
}
const report={movieFile:path.basename(process.argv[2]),movieSha256:createHash('sha256').update(recording).digest('hex'),
  movieRomMd5:lines.find(s=>s.startsWith('romChecksum ')),localRomBodyMd5:createHash('md5').update(rom.subarray(16)).digest('base64'),
  rom:ROM_SHA256,inputFrames:inputs.length,executedFrames:frames,comparedFrames:compared,stereoSamplePairsCompared:totalSamples,
  banksAtFrameBoundary:[...visited],functionEntries:hits,dispatch:game.stats,finalVisibleText:finalText,endingScreens};
fs.writeFileSync(path.join(root,endingOnly?'analysis/runtime/movie-ending.json':'analysis/runtime/movie-verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
