// Offline only: call the two PRG6 audio routines directly. No gameplay,
// PPU, mapper, or input simulation is required to extract the scores.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NES } from 'jsnes';
import { writeMidi } from './midi.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const program = fs.readFileSync(path.join(root,'analysis/code/program.prg'));
const output = path.join(root,'public/game-art/audio');
fs.mkdirSync(output,{recursive:true});
fs.mkdirSync(path.join(output,'midi'),{recursive:true});
const cpuHz=1789772.727, tickHz=60.0988139*4;
const trackList = [
  ['title',0,0xea,1,true], ['overworld',0,0xeb,1], ['battle',0,0xeb,4],
  ['town',1,0xeb,1], ['house',1,0xeb,8], ['palace',3,0xeb,1],
  ['battleAlt',0,0xeb,8], ['houseAlt',1,0xeb,4], ['palaceAlt',3,0xeb,4],
  ['boss',3,0xeb,8], ['greatPalace',5,0xeb,1], ['finalBoss',5,0xeb,64],
  ['awakening',6,0xeb,4], ['ending',5,0xeb,8], ['item',0,0xeb,16],
  ['learn',1,0xeb,16], ['crystal',3,0xeb,64], ['victory',5,0xeb,32],
  ['gameover',0,0xe9,2], ['hurt',0,0xe9,1], ['death',0,0xec,1],
  ['shield',0,0xec,2], ['spell',0,0xec,4], ['sword',0,0xed,32],
  ['drop',0,0xef,2], ['encounter',0,0xee,2], ['fall',0,0xee,1],
  ['dialogue',0,0xee,8], ['breakBlock',0,0xed,4], ['unlockDoor',0,0xec,128],
  ['flyingBlade',0,0xef,8], ['exit',0,0xee,4],
  ['cursor',0,0xeb,4,true], ['letter',0,0xeb,1,true], ['erase',0,0xeb,8,true],
  ['letterMove',0,0xeb,2,true],
];
const short = new Set('item learn crystal victory gameover hurt death shield spell sword drop encounter fall cursor letter erase letterMove'.split(' '));
for (const [id,,command,,title] of trackList) if (!title && command !== 0xeb) short.add(id);
// Keep single-bit effects reached through constant writes in other banks,
// including commands with no established game-object name.
const sites = new Map();
for (let bank=0;bank<8;bank++) {
  if(bank===6) continue;
  const listing=fs.readFileSync(path.join(root,'analysis/code/prg'+bank+'.asm'),'utf8');
  const pattern=/B\d_([\dA-F]{4}): LDA #\$([\dA-F]{2})[^\n]*\nB\d_[\dA-F]{4}: STA \$(E[CDEF])\s/g;
  for(const match of listing.matchAll(pattern)) {
    const command=parseInt(match[3],16), value=parseInt(match[2],16),key=command+','+value;
    if(!value || (value & (value-1))) continue;
    if(!sites.has(key)) sites.set(key,[]);
    sites.get(key).push('B'+bank+'_'+match[1]);
    if(trackList.some(t=>t[2]===command&&t[3]===value&&!t[4])) continue;
    const id='sfx-'+match[3].toLowerCase()+'-'+match[2].toLowerCase();
    trackList.push([id,0,command,value]); short.add(id);
  }
}
const oneShot = short;
const samples = new Map();
const freqToNote = hz => Math.round((69+12*Math.log2(hz/440))*1000)/1000;
const dmcPeriods = [428,380,340,320,286,254,226,214,190,160,142,128,106,85,72,54];
function writeSample(mem,start,size,rate) {
  const id='sample-'+start.toString(16)+'-'+size+'-'+rate;
  if(samples.has(id)) return id;
  const wave=Buffer.alloc(44+size*16);
  wave.write('RIFF'); wave.writeUInt32LE(wave.length-8,4); wave.write('WAVEfmt ',8);
  wave.writeUInt32LE(16,16); wave.writeUInt16LE(1,20); wave.writeUInt16LE(1,22);
  wave.writeUInt32LE(rate,24); wave.writeUInt32LE(rate*2,28); wave.writeUInt16LE(2,32);
  wave.writeUInt16LE(16,34); wave.write('data',36); wave.writeUInt32LE(size*16,40);
  let level=64;
  for(let i=0;i<size*8;i++) {
    const index=start+(i>>3);
    const bit = (mem[index<0x10000?index:index-0x8000] >> (i & 7)) & 1;
    if(bit && level<126) level+=2;
    if(!bit && level>1) level-=2;
    wave.writeInt16LE((level-64)*470,44+i*2);
  }
  fs.writeFileSync(path.join(output,id+'.wav'),wave);
  samples.set(id,{rate,frames:size*8,source:'$'+start.toString(16).toUpperCase()});
  return id;
}
function extract([id,world,command,value,titleDriver=false]) {
  const nes = new NES({emulateSound:false});
  const {cpu,papu:apu}=nes, mem=cpu.mem;
  mem.fill(0); mem.set(program.subarray(6*16384,7*16384),0x8000);
  mem.set(program.subarray(7*16384),0xc000);
  mem[0x707]=world; mem[command]=value;
  const reg=new Uint8Array(24);
  const voices={pulse1:[],pulse2:[],triangle:[],noise:[]};
  const sampleEvents=[];
  let tick=0,sampleUntil=-1,loopStart=null,lastActive=0,hadSound=false;
  const seen=new Map();
  cpu.resetPending=false;
  cpu.read = a=>mem[a];
  cpu.write = (a,v)=>{
    if(a<0x4000) {mem[a]=v;return;}
    if(a>0x4017) throw Error('Unexpected audio driver write '+a.toString(16));
    reg[a-0x4000]=v;
    if(a===0x4015) {
      if(!(v&16) && tick<sampleUntil) {
        sampleEvents.push([tick,null]); sampleUntil=-1;
      } else if((v&16) && tick>=sampleUntil) {
        const start=0xc000+reg[0x12]*64, size=reg[0x13]*16+1;
        const rate=Math.round(cpuHz/dmcPeriods[reg[0x10]&15]);
        sampleEvents.push([tick,writeSample(mem,start,size,rate)]);
        sampleUntil=tick+(size*8/rate)*tickHz;
      }
    }
    // Envelope/sweep/length clocks are advanced explicitly at a quarter-frame
    // resolution. The frame reset at $4017 supplies the first clock itself.
    apu._writeRegister(a,v & (a===0x4015?15:255));
  };
  cpu.write(0x4015,15);
  function driver() {
    cpu.REG_SP=0xfd; mem[0x1ff]=0x4f; mem[0x1fe]=0xff;
    cpu.REG_PC=titleDriver?0x8000:0x9000;
    let operations=0;
    while(cpu.REG_PC!==0x5000) {
      if(++operations>16000) throw Error('Audio routine failed to return: '+id);
      cpu.emulate();
    }
  }
  function event(voice,pitch,volume,instrument) {
    const list=voices[voice], last=list.at(-1);
    if(!volume) {pitch=0;instrument=0;}
    else {hadSound=true;lastActive=tick;}
    if(!last && !volume) return;
    if(last && last[1]===pitch && last[2]===volume && last[3]===instrument) return;
    list.push([tick,pitch,volume,instrument]);
  }
  function capture() {
    for(const [name,s] of [['pulse1',apu.square1],['pulse2',apu.square2]]) {
      const muted = s.progTimerMax<8 || (s.sweepMode===0 && s.progTimerMax+(s.progTimerMax>>s.sweepShiftAmount)>2047);
      const volume=(!muted && s.isEnabled && s.lengthCounter>0)?s.masterVolume:0;
      event(name,freqToNote(cpuHz/(16*(s.progTimerMax+1))),volume,s.dutyMode);
    }
    const t=apu.triangle,n=apu.noise;
    event('triangle',freqToNote(cpuHz/(32*(t.progTimerMax+1))),t.sampleCondition?15:0,0);
    event('noise',Math.round(cpuHz/(n.progTimerMax||1)),n.isEnabled&&n.lengthCounter>0?n.masterVolume:0,n.randomMode||0);
    if(tick<sampleUntil){lastActive=tick;hadSound=true;}
  }
  const maxFrames=short.has(id)?(id==='encounter'?120:720):60*210;
  // With no GUI/PPU, this is an offline score traversal, not realtime play.
  for(let frame=0;frame<maxFrames;frame++) {
    driver();
    const state=Buffer.concat([mem.subarray(0xe0,0xf0),mem.subarray(0x7d0,0x800)]).toString('base64');
    if(hadSound && !oneShot.has(id) && seen.has(state) && tick-seen.get(state)>100) {
      loopStart=seen.get(state);break;
    }
    if(!seen.has(state)) seen.set(state,tick);
    for(let q=0;q<4;q++) {
      if(q>0) {apu.clockQuarterFrame();if(q===2) apu.clockHalfFrame();}
      capture(); tick++;
    }
    if(hadSound && tick-lastActive>120 && (!short.has(id) ? mem[titleDriver?0xe8:0x7fb]===0 : true)) break;
    // The encounter SFX queues battle music. End at its first nonzero music
    // request instead of incorporating the following background track.
    if(id==='encounter' && mem[0x7fb]) break;
  }
  if(!hadSound && id.startsWith('sfx-')) return null;
  if(!hadSound) throw Error('Silent score '+id);
  if(!oneShot.has(id) && loopStart===null && tick-lastActive<=120) throw Error('Unresolved loop '+id);
  let duration=loopStart!==null?tick:Math.min(tick,lastActive+2);
  for(const list of Object.values(voices)) while(list.length && list.at(-1)[0]>=duration) list.pop();
  // One change per line keeps the editable voice data readable in a diff.
  const record={id,tickHz,duration,loopStart,source:{bank:6,entry:titleDriver?'8000':'9000',world,
    command:command.toString(16),value,callSites:sites.get(command+','+value)||[]},voices,samples:sampleEvents.filter(e=>e[0]<duration)};
  const formatted=JSON.stringify(record,null,2).replace(/\[\s+(\d+),\s+([-\d.]+),\s+(\d+),\s+(\d+)\s+\]/g,'[$1, $2, $3, $4]');
  fs.writeFileSync(path.join(output,id+'.json'),formatted+'\n');
  if(id==='title'||(command===0xeb&&!titleDriver)) {
    fs.writeFileSync(path.join(output,'midi',id+'.mid'),writeMidi(record));
  }
  console.log(id, (duration/tickHz).toFixed(1)+'s',loopStart===null?'one shot':'loop '+(loopStart/tickHz).toFixed(1)+'s');
  return {duration,loopStart,voices:Object.fromEntries(Object.entries(voices).map(([key,list])=>[key,list.length]))};
}
const scores=Object.fromEntries(trackList.map(desc=>[desc[0],extract(desc)]).filter(([,score])=>score));
fs.writeFileSync(path.join(output,'index.json'),JSON.stringify({version:1,tickHz,scores,samples:Object.fromEntries(samples)},null,2)+'\n');
