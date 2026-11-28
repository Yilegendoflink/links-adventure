import {createProfile} from './progression.js';

const spellNames=['shield','jump','life','fairy','fire','reflect','spell','thunder'];
const gearNames=['candle','glove','raft','boots','flute','cross','hammer','magicKey'];
// B5_B9CA copies a $32-byte record starting at CPU $0777 into each battery slot.
export function legacyProfiles(bytes) {
  if(bytes.length!==8192)throw Error('原版电池档必须有 8192 字节。');
  const result=[];
  for(let slot=0;slot<3;slot++){
    const base=2+slot*0x32,r=bytes.subarray(base,base+0x32);
    const name=[...r.subarray(42,50)].map(v=>v>=0xda&&v<=0xf3?String.fromCharCode(65+v-0xda):v>=0xd0&&v<=0xd9?String(v-0xd0):' ').join('').trim();
    if(!name || ![0,1,2].every(i=>r[i]>=1&&r[i]<=8))continue;
    const p=createProfile(name);
    [p.attackLevel,p.magicLevel,p.lifeLevel]=r.subarray(0,3);
    p.hp=p.maxHp=Math.max(4,Math.min(8,r[13]))*32;
    p.mp=p.maxMp=Math.max(4,Math.min(8,r[12]))*32;
    p.keys=r[28];
    gearNames.forEach((k,i)=>p.inventory[k]=Boolean(r[14+i]));
    spellNames.forEach((k,i)=>p.spells[k]=Boolean(r[4+i]));
    for(let i=0;i<6;i++)if(r[22+i])p.clearedPalaces.push(i+1);
    if(r[33]&0x10)p.inventory.trophy=true;
    if(r[35]&0x40)p.inventory.medicine=true;
    if(r[37]&0x20)p.inventory.child=true;
    result.push({slot,profile:p});
  }
  return result;
}
