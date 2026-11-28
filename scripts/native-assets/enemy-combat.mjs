// Probe the original body/sword rectangle builders, in the coordinate system
// used by the editable, bottom-centred sprite sheets. Run from any directory.
import fs from 'node:fs';
import {RoomCompiler} from './room-compiler.mjs';

const root=new URL('../../',import.meta.url);
const cpu=new RoomCompiler(fs.readFileSync(new URL(fs.readdirSync(root).find(p=>p.endsWith('.nes')),root)));
const m=cpu.ram,catalog=JSON.parse(fs.readFileSync(new URL('public/game-art/catalog.json',root)));
const groups={west:['west-hyrule',1,0,0],east:['east-hyrule',2,0,2],town:['towns',3,1,0],
  palaceA:['palaces-1-2-5',4,3,0],palaceB:['palaces-3-4-6',4,4,0],great:['great-palace',5,5,2],
  'palace-2':['palace-2',4,3,0,1],'palace-5':['palace-5',4,3,2],
  'palace-4':['palace-4',4,4,1],'palace-6':['palace-6',4,4,2,1]};
// Use the identical crop as the published actor atlas. The ROM's collision
// origin stays fixed while right- and left-facing artwork can have different margins.
function sampleActor(id,phase,direction){
  m.set(cpu.base);
  Object.assign(m,{0x12:phase,0xa1:id,0x60:direction,0x2a:110,0xcd:112,
    0x91:0x30,0x81:phase?1:0,0x1a:1,0xb6:1,0x4e:112});
  for(let a=0x200;a<0x300;a+=4)m[a]=248;
  cpu.cpu.REG_X=cpu.cpu.REG_Y=0;
  cpu.call(0xef11);
  const cells=[];
  for(let a=0x200;a<0x300;a+=4){
    const [y,tile,,x]=m.subarray(a,a+4);
    if(tile!==245&&Math.abs(x-112)<=55&&Math.abs(y-110)<=62)cells.push({x,y});
  }
  if(!cells.length)return;
  const left=Math.min(...cells.map(c=>c.x)),top=Math.min(...cells.map(c=>c.y));
  const center=left+Math.min(64,Math.max(...cells.map(c=>c.x))+8-left)/2;
  const feet=top+Math.min(72,Math.max(...cells.map(c=>c.y))+16-top);
  return {center,feet};
}
function readBox(routine,origin){
  cpu.cpu.REG_X=0;cpu.call(routine);
  return [m[4]-origin.center,m[5]-origin.feet,m[6],m[7]];
}
const result={sword:{},spear:{},body:{}};
for(const [family,[style,bank,world,region,palaceCode]] of Object.entries(groups)){
  cpu.init({bank,world,region,palaceCode});
  const table=result.body[family]={};
  for(const key of Object.keys(catalog.actors[style].frames)){
    const id=Number(key);
    let restFeet;
    for(const [facing,direction] of [['left',2],['right',1]]){
      const rects=[];
      for(const phase of bank===1&&id===34?[0,8,16,24]:[0,8]){
        const origin=sampleActor(id,phase,direction);
        if(!origin)continue;
        restFeet??=origin.feet;
        // The native entity X is NES X+8. Keep the logical target stationary
        // when a long weapon changes the centre of the cropped picture.
        rects.push([...readBox(0xe942,{center:120,feet:restFeet}),origin.center-120,origin.feet-restFeet]);
        if(family==='west'&&id===34)(result.spear[facing]??=[]).push(readBox(0xe5f3,{center:120,feet:restFeet}));
      }
      if(rects.length){
        const entry=table[id]??={};
        entry[facing]=rects.every(r=>r.join()===rects[0].join())?[rects[0]]:rects;
      }
    }
  }
  if(family.startsWith('palace-')){
    const base=result.body[world===3?'palaceA':'palaceB'];
    for(const id in table)if(JSON.stringify(table[id])===JSON.stringify(base[id]))delete table[id];
  }

}
for(const [facing,dir] of [['left',2],['right',1]]){
  const rects=result.sword[facing]={};
  for(const pose of [5,7,8,9]){
    m.fill(0,0,0x8000);m[0xb5]=m[0x19]=1;m[0x80]=pose;m[0x9f]=dir;m[0x4d]=96;m[0x29]=104;
    cpu.call(0xebf0);cpu.call(0xe9a2);
    rects[pose]=[m[0]-112,m[1]-136,m[2],m[3]];
  }
}
// One record per ID keeps the source-derived table easy to review.
const lines=['{','  "sword": '+JSON.stringify(result.sword)+',','  "spear": '+JSON.stringify(result.spear)+',','  "body": {'];
for(const [family,table] of Object.entries(result.body)){
  const entries=Object.entries(table).map(([id,data])=>'      "'+id+'": '+JSON.stringify(data));
  lines.push('    "'+family+'": {',entries.join(',\n'),'    },');
}
lines[lines.length-1]='    }';lines.push('  }','}');
fs.writeFileSync(new URL('src/native/enemy-boxes.json',root),lines.join('\n')+'\n');
