import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
import {Group} from 'three';
import {normalizeRoom} from '../public/game-art/tiled.js';
import {createProfile,createSide,stepSide} from '../src/native/side.js';
import {family,makeActor,restoreActorState,updateActor} from '../src/native/side-actors.js';
import {drawSideCast} from '../src/native/cast.js';
import {enemyBounds,intersects,bladeBounds,meleeStrike} from '../src/native/combat-boxes.js';
import {getNesY,setNesY} from '../src/native/enemies/shared.js';
import {bossHit} from '../src/native/side-bosses.js';
import {darkLinkSpinArea,darkLinkSpinHits} from '../src/native/dark-link-combat.js';
import {DarkLinkEffects} from '../src/native/dark-link-effects.js';
import {attackWarnings,attackWarningTicks,beginEnemyWindup,rebonackCanFire,restoreAttackWarnings} from '../src/native/attack-cues.js';
import {AttackFlashes} from '../src/native/attack-flashes.js';
import {ImpactBursts} from '../src/native/impact-burst.js';
import {roomHits,roomDefeats} from '../src/native/hit-feedback.js';
import {castSpell} from '../src/native/progression.js';
import {stepWorld,travelPosition} from '../src/native/world.js';
import {RoomCompiler} from './native-assets/room-compiler.mjs';

const root=new URL('../',import.meta.url),art=new URL('public/game-art/',root);
const read=file=>JSON.parse(fs.readFileSync(new URL(file.replace(/^\/game-art\//,''),art)));
const catalog=read('catalog.json'),library={catalog,scenes:read('scenes/index.json'),manifest:read('world/world.json')};
function indexedImage(file){
  const bytes=fs.readFileSync(new URL(file.replace('/game-art/',''),art)),parts=[];
  const stride=1+bytes.readUInt32BE(16);
  for(let i=8;i<bytes.length;){
    const n=bytes.readUInt32BE(i);
    if(bytes.toString('ascii',i+4,i+8)==='IDAT')parts.push(bytes.subarray(i+8,i+8+n));
    i+=n+12;
  }
  const pixels=inflateSync(Buffer.concat(parts));
  return rect=>{
    for(let y=rect.y;y<rect.y+rect.height;y++){
      assert.equal(pixels[y*stride],0);
      if(pixels.subarray(y*stride+1+rect.x,y*stride+1+rect.x+rect.width).some(Boolean))return true;
    }
    return false;
  };
}
const testRoom={width:32,widthPx:512,height:13,heightPx:208,slot:1,exits:[0,0,0,0],
  data:Array(32*13).fill(65),solid:Array(32*10).fill(0).concat(Array(32*3).fill(1)),actors:[],items:[],doors:[]};
const idsSeen=new Set(),kindsSeen=new Set(),sourcesSeen=new Set();let poses=0,hits=0;
function checkDamage(room,entry,profile,id,sheet){
  const s=createSide(room,entry,profile);
  const e=makeActor({id,x:122,y:128},0,s,room,profile,sheet.frames);
  s.actors=[e];s.hero.x=36;s.hero.y=160;
  if(e.kind==='thunderbird'){
    profile.spells.thunder=true;profile.mp=256;
    assert.equal(e.vulnerable,false);castSpell(s,profile,'thunder');assert.ok(e.vulnerable);
  }
  const startHP=e.hp;
  for(let t=0;t<220;t++){
    // Resolve projectile contact in the actual game loop, including movement,
    // invulnerability, damage and boss transitions. Aim at the hittable region.
    const next=structuredClone(e);
    updateActor(next,{...s,tick:s.tick+1},room,profile,sheet.frames);
    const b=enemyBounds(next,family(room.group),s.palaceId);
    const aimY=Math.max(b.y-b.height+2,Math.min(b.y-1,next.y-next.height+8));
    const kind=['carock','carock_mage'].includes(e.kind)?'reflection':
      ['tektite','zora'].includes(e.kind)?'fire':'sword';
    // Most armoured enemies require a blade rather than a flying sword.
    if(kind==='sword'&&(e.vulnerability&32)){
      const low=(t&1)===1;
      s.hero.x=b.x-15;s.hero.y=low?aimY+12:aimY+22;s.hero.facing=1;s.hero.crouch=low;
      Object.assign(s.hero,{attack:43,attackLow:low,swing:t+1,recoil:0,strike:'forward',vy:0,vx:0,invincible:99});
    }else{
      s.shots.push({owner:'hero',kind,x:b.x,y:aimY,vx:0,vy:0,age:0,facing:1,damage:2,halfWidth:3,height:4});
    }
    stepSide(s,room,profile,{},sheet.frames);
    if(e.hp<startHP)return true;
  }
  return false;
}
for(const [style,files] of Object.entries(catalog.rooms)){
  const sheet=catalog.actors[style],hasInk=indexedImage(sheet.image);
  const group=normalizeRoom(read(files.find(Boolean))).group;
  const palaceId=Number(style.match(/^palace-(\d)$/)?.[1])||(group==='great-palace'?7:0);
  const room={...testRoom,group,style},profile=createProfile('校验');
  profile.inventory.cross=true;
  const entry={group,palaceId,townId:0,visuals:sheet.frames};
  const ids=new Set();
  for(const file of files.filter(Boolean)){
    const original=normalizeRoom(read(file));
    for(const a of [...original.actors,...original.strongActors])ids.add(a.id);
  }
  for(const id of ids){
    const s=createSide(room,entry,profile);
    const e=makeActor({id,x:116,y:128},0,s,room,profile,sheet.frames);
    if(!e.hostile&&e.behavior!=='source'&&e.behavior!=='trap')continue;
    s.actors=[e];s.hero.x=180;s.hero.y=160;
    let visible=false;
    for(let t=1;t<=256;t++){
      s.tick=t;s.hero.x=t<129?180:85;
      updateActor(e,s,room,profile,sheet.frames);
      assert.ok(Number.isFinite(e.x)&&Number.isFinite(e.y),style+'/'+id+' position');
      visible||=!e.hidden&&!e.invisible&&!e.dead;
      for(const a of s.actors.slice(1))ids.add(a.id);
      for(const shot of s.shots)assert.ok(Number.isFinite(shot.vx)&&Number.isFinite(shot.vy),e.kind+' shot');
    }
    if(e.behavior==='source'){sourcesSeen.add(e.kind);continue;}
    if(!e.hostile)continue;
    assert.ok(visible,style+'/'+id+' never appeared');
    kindsSeen.add(e.kind);idsSeen.add(style+'/'+id);
    assert.ok(checkDamage(room,entry,createProfile('校验'),id,sheet),style+'/'+id+' '+e.kind+' damage');
    hits++;
    if(e.drawHero)continue;
    for(const f of sheet.frames[id]?.poses??[]){assert.ok(hasInk(f),style+'/'+id+' empty pose');poses++;}
    assert.ok(sheet.frames[id]?.poses.length,style+'/'+id+' missing');
    const rect=enemyBounds(e,family(group),palaceId);
    assert.ok(Number.isFinite(rect.x)&&rect.height>0&&rect.halfWidth>0,e.kind+' bounds');
  }
}

// Original $994F runner AI on level ground. Let the NES CPU run the real
// movement, collision and display routines, then compare each tick to JS.
const machine=new RoomCompiler(fs.readFileSync(new URL(fs.readdirSync(root).find(f=>f.endsWith('.nes')),root)));
machine.init({bank:1,region:0,world:0});
const m=machine.ram,room={...testRoom,group:'west-hyrule',style:'west-hyrule'};
const p=createProfile('校验'),sheet=catalog.actors[room.style];
for(const dir of [-1,1]){
  const s=createSide(room,{visuals:sheet.frames},p),x=dir>0?40:200;
  const a=makeActor({id:34,x:x-8,y:128},0,s,room,p,sheet.frames);
  Object.assign(a,{stride:dir,generated:true});s.actors=[a];
  m.set(machine.base);m.fill(64,0x6000,0x6340);
  for(let page=0;page<4;page++)m.fill(83,0x6000+page*208+160,0x6000+(page+1)*208);
  m[0x4e]=x-8;m[0x71]=dir*16;m[0x60]=dir>0?1:2;m[0xa1]=34;m[0xc2]=2;m[0x2a]=160;
  m[0xb6]=m[0xb5]=m[0x1a]=m[0x19]=1;m[0x91]=0x30;m[0x480]=248;m[0x29]=64;
  for(let tick=1;tick<=64;tick++){
    m[0x12]=s.tick=tick;m[0xcd]=m[0x4e];m[0x10]=machine.cpu.REG_X=0;machine.call(0x994f);
    updateActor(a,s,room,p,sheet.frames);
    assert.deepEqual([a.x,a.y],[m[0x4e]+8,m[0x2a]]);
    assert.equal(a.frame,((m[0x81]-3)*2)+((tick>>3)&1));
    let displayed=false;
    drawSideCast(library,s,room.style,(key)=>{if(key==='actor0')displayed=true;});
    assert.ok(displayed);
  }
}
// Ordinary input, no full-health beam and no direct call to the damage routine.
const s=createSide(room,{visuals:sheet.frames},p);s.hero.x=148;s.hero.y=160;s.hero.facing=1;
const runner=makeActor({id:34,x:169,y:128},0,s,room,p,sheet.frames);
runner.stride=-1;s.actors=[runner];s.tick=60;p.hp=p.maxHp-1;
for(let i=0;i<12&&!runner.dead;i++)stepSide(s,room,p,{b:i===0},sheet.frames);
assert.ok(runner.dead&&p.kills===1,'standing sword must defeat the spear runner');
assert.equal(intersects(bladeBounds({...s.hero,x:10,y:80}),enemyBounds(runner,'west')),false);

// Exact .tmj -> makeActor spawn coordinate check across all rooms (no spawnFeet distortion).
let spawnVerified=0;
for(const [style,files] of Object.entries(catalog.rooms)){
  const actSheet=catalog.actors[style],grp=normalizeRoom(read(files.find(Boolean))).group;
  const palId=Number(style.match(/^palace-(\d)$/)?.[1])||(grp==='great-palace'?7:0);
  const prof=createProfile('校验');
  for(const file of files.filter(Boolean)){
    const orig=normalizeRoom(read(file)),rm={...orig,group:grp,style};
    const side=createSide(rm,{group:grp,palaceId:palId,townId:0,visuals:actSheet.frames},prof);
    for(const raw of [...orig.actors,...orig.strongActors]){
      const act=makeActor(raw,0,side,rm,prof,actSheet.frames);
      const initShifted=act.kind==='leever'||act.kind==='ra'||act.kind==='barba'||
        (act.kind==='red_jar'&&(raw.id===16||grp==='east-hyrule'||grp==='maze-island'))||
        (act.behavior==='npc'&&raw.id>=19&&raw.id<=22);
      if(!initShifted){
        assert.deepEqual([act.originX,act.originY],[raw.x+8,raw.y+act.feetOffset],style+'/'+raw.id+' origin');
        assert.deepEqual([act.x,act.y],[raw.x+8,raw.y+act.feetOffset],style+'/'+raw.id+' exact spawn');
      }
      spawnVerified++;
    }
  }
}

// NES CPU vs JS traces across PRG7, PRG1, and PRG4 enemies.
const nesFile=new URL(fs.readdirSync(new URL('../',import.meta.url)).find(f=>f.endsWith('.nes')),new URL('../',import.meta.url));
const cpu=new RoomCompiler(fs.readFileSync(nesFile));
const cpuCases=[
  {name:'bot',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:4,x:140,nesY:160,vx16:16,ticks:24},
  {name:'myu',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:3,x:140,nesY:160,vx16:8,ticks:24},
  {name:'octorok',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:18,x:140,nesY:160,vx16:0,ticks:24},
  {name:'moa',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:6,x:140,nesY:80,vx16:8,ticks:24},
  {name:'moblin',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:20,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'moblin_red',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:21,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'moblin_blue',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:22,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'daira',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:23,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'goriya',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:25,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'moby',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:30,x:140,nesY:40,vx16:0,vy16:0x20,ticks:24},
  {name:'megmat',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:31,x:140,nesY:160,vx16:8,ticks:24},
  {name:'tektite',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:20,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'girubokku',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:21,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'zora',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:24,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'aru_lowder',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:25,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'lizalfos_red',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:26,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'lizalfos',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:27,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'lizalfos_blue',bank:2,region:2,world:0,palaceCode:0,group:'east-hyrule',style:'east-hyrule',palaceId:0,id:28,x:132,nesY:160,vx16:-8,ticks:24},
  {name:'bubble',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:6,x:140,nesY:80,vx16:12,vy16:12,ticks:24},
  {name:'tinsuit',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:12,x:140,nesY:160,vx16:12,ticks:24},
  {name:'iron_knuckle',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:24,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'iron_knuckle_red',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:25,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'iron_knuckle_blue',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:26,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'guma',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:30,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'stalfos',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:31,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'horsehead',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:32,x:140,nesY:160,vx16:0,ticks:24},
  {name:'helmethead',bank:4,region:0,world:3,palaceCode:2,group:'palaces-1-2-5',style:'palace-2',palaceId:2,id:33,x:140,nesY:160,vx16:0,ticks:24},
  {name:'carock',bank:4,region:0,world:4,palaceCode:4,group:'palaces-3-4-6',style:'palace-4',palaceId:4,id:34,x:140,nesY:160,vx16:0,ticks:24},
  {name:'lowder',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:28,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'daira_red',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:24,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'goriya_red',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:26,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'goriya_blue',bank:1,region:0,world:0,palaceCode:0,group:'west-hyrule',style:'west-hyrule',palaceId:0,id:27,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'rope',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:17,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'mago',bank:4,region:0,world:3,palaceCode:1,group:'palaces-1-2-5',style:'palace-1',palaceId:1,id:29,x:140,nesY:160,vx16:0,ticks:24},
  {name:'doomknocker',bank:4,region:0,world:4,palaceCode:3,group:'palaces-3-4-6',style:'palace-3',palaceId:3,id:30,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'fokka',bank:5,region:0,world:5,palaceCode:7,group:'great-palace',style:'palace-7',palaceId:7,id:24,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'fokka_red',bank:5,region:0,world:5,palaceCode:7,group:'great-palace',style:'palace-7',palaceId:7,id:25,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'fokka_blue',bank:5,region:0,world:5,palaceCode:7,group:'great-palace',style:'palace-7',palaceId:7,id:26,x:140,nesY:160,vx16:-8,ticks:24},
  {name:'fokkeru',bank:5,region:0,world:5,palaceCode:7,group:'great-palace',style:'palace-7',palaceId:7,id:29,x:140,nesY:160,vx16:0,ticks:24},
  {name:'giant_bot',bank:5,region:0,world:5,palaceCode:7,group:'great-palace',style:'palace-7',palaceId:7,id:30,x:140,nesY:160,vx16:-8,ticks:24},
];
for(const c of cpuCases){
  cpu.init({bank:c.bank,region:c.region,world:c.world,palaceCode:c.palaceCode});
  const mem=cpu.ram,upd=mem[0x6d8d+c.id*2]|(mem[0x6d8e+c.id*2]<<8);
  const prof=createProfile('校验'),actSheet=catalog.actors[c.style];
  const rm={...testRoom,group:c.group,style:c.style};
  const side=createSide(rm,{group:c.group,palaceId:c.palaceId,townId:0,visuals:actSheet.frames},prof);
  side.hero.x=64;side.hero.y=160;
  const act=makeActor({id:c.id,x:c.x-8,y:c.nesY-32},0,side,rm,prof,actSheet.frames);
  act.vx16=c.vx16;act.vx=c.vx16/16;
  if(c.vy16!==undefined){act.vy16=c.vy16;act.vy=c.vy16/16;}
  side.actors=[act];
  mem.set(cpu.base);mem.fill(64,0x6000,0x6340);
  for(let page=0;page<4;page++)mem.fill(83,0x6000+page*208+160,0x6000+(page+1)*208);
  mem[0x4e]=c.x-8;mem[0x2a]=c.nesY;mem[0x71]=act.vx16&0xff;mem[0x057e]=(act.vy16??0)&0xff;
  mem[0x60]=act.facing>0?1:2;mem[0xa1]=c.id;mem[0xc2]=act.hp&0xff;
  mem[0xb6]=mem[0xb5]=mem[0x1a]=mem[0x19]=1;mem[0x91]=0x30;mem[0x480]=248;mem[0x4d]=side.hero.x-16;mem[0x29]=160;
  mem[0xaf]=act.af??0;mem[0x81]=act.state81??0;mem[0x0504]=act.waitTimer??0;
  for(let tick=1;tick<=c.ticks;tick++){
    mem[0x12]=side.tick=tick;mem[0xcd]=mem[0x4e];mem[0x10]=cpu.cpu.REG_X=0;
    mem[0x051b]=side.random[1];
    cpu.call(upd);
    updateActor(act,side,rm,prof,actSheet.frames);
    assert.deepEqual([act.x,act.y],[mem[0x4e]+8,mem[0x2a]+(act.feetOffset??act.height)-32],c.name+' tick '+tick);
  }
}

// Overworld PRG0 $8229-$84AD demon verification.
const flatMap={width:32,height:32,terrain:Array(32*32).fill(6),locations:[],terrainRules:{5:{walkable:true}}};
const maps={'west-hyrule':flatMap};
{
  const w={region:'west-hyrule',x:10,y:10,facing:'right',walk:null,clock:63,spawnIn:999,
    demons:[{x:168+40,y:168,ttl:100,kind:'fairy',spawnTerrain:5},{x:168-40,y:168,ttl:100,kind:'weak',spawnTerrain:5}],
    random:[8,0,0,0,0,0,0,0,0],modified:{},visit:null,button:false};
  stepWorld(w,maps,library.manifest,p,{});
  assert.equal(w.demons[0].vx,1,'fairy uses random horizontal drift instead of chasing Link left');
  assert.equal(w.demons[1].vx,1,'weak demon chases Link right when aligned on Y at clock>=64');
}
for(const [dx,dy,expectedTtl] of [[-128,0,99],[-129,0,0],[119,0,99],[120,0,0],[0,-112,99],[0,-113,0],[0,135,99],[0,136,0]]){
  const w={region:'west-hyrule',x:10,y:10,facing:'right',walk:null,clock:1,spawnIn:999,
    demons:[{x:168+dx,y:168+dy,ttl:100,kind:'weak',spawnTerrain:5}],
    random:[0,0,0,0,0,0,0,0,0],modified:{},visit:null,button:false};
  stepWorld(w,maps,library.manifest,p,{});
  assert.equal(w.demons.length,expectedTtl>0?1:0,'overworld demon screen bounds ('+dx+','+dy+')');
}
for(const [dx,dy,hit] of [[-6,0,true],[-7,0,false],[5,0,true],[6,0,false],[0,-12,true],[0,-13,false],[0,5,true],[0,6,false]]){
  const w={region:'west-hyrule',x:10,y:10,facing:'right',walk:null,clock:1,spawnIn:999,
    demons:[{x:168+dx,y:168+dy,ttl:100,kind:'strong',spawnTerrain:5}],
    random:[0,0,0,0,0,0,0,0,0],modified:{},visit:null,button:false};
  const ev=stepWorld(w,maps,library.manifest,p,{});
  assert.equal(ev?.type==='enter',hit,'overworld demon contact box ('+dx+','+dy+')');
}

// Regression 1: Palace non-stacking & generator deduplication.
{
  const palSheet=catalog.actors['palace-1'],palProf=createProfile('校验');
  const palRoom={...testRoom,width:64,widthPx:1024,group:'palaces-1-2-5',style:'palace-1',
    actors:[{id:4,x:144,y:128},{id:11,x:160,y:128},{id:11,x:480,y:128}]};
  const palSide=createSide(palRoom,{group:'palaces-1-2-5',palaceId:1,townId:0,visuals:palSheet.frames},palProf);
  const bot=palSide.actors.find(a=>a.id===4);
  assert.ok(bot,'initial palace bot spawned');
  bot.dead=true;bot.hp=0;
  for(let t=0;t<60;t++)stepSide(palSide,palRoom,palProf,{},palSheet.frames);
  assert.equal(palSide.actors.filter(a=>a.id===4&&!a.dead).length,0,'dead palace enemy must not respawn/stack while standing still');
  for(let t=0;t<260;t++)stepSide(palSide,palRoom,palProf,{right:true},palSheet.frames);
  assert.equal(palSide.actors.filter(a=>a.id===11&&!a.dead&&!a.despawned).length,1,'same-ID generators deduplicate to 1 active generator');
}

// Regression 2: Desert Rocks fly straight horizontally (vy === 0, constant y).
{
  const drProf=createProfile('校验'),drSheet=catalog.actors['west-hyrule'];
  const drRoom={...testRoom,group:'west-hyrule',style:'west-hyrule',actors:[{id:12,x:240,y:144}]};
  const drSide=createSide(drRoom,{group:'west-hyrule',palaceId:0,townId:0,visuals:drSheet.frames},drProf);
  drSide.tick=31;
  stepSide(drSide,drRoom,drProf,{},drSheet.frames);
  const rock=drSide.shots.find(s=>s.kind==='rock');
  assert.ok(rock,'desert rock spawned');
  const startY=rock.y;
  for(let t=0;t<30&&!rock.dead;t++){
    stepSide(drSide,drRoom,drProf,{},drSheet.frames);
    assert.equal(rock.vy,0,'desert rock must not fall with gravity');
    assert.equal(rock.y,startY,'desert rock y must remain horizontal');
  }
}

// Regression 3: Desert Geldarm presence and extension rendering in west-hyrule/29 & west-hyrule/30.
for(const [slot,strong] of [[29,true],[30,false]]){
  const orig=normalizeRoom(read(catalog.rooms['west-hyrule'][slot]));
  const rm={...orig,group:'west-hyrule',style:'west-hyrule'};
  const prof=createProfile('校验'),sh=catalog.actors['west-hyrule'];
  const sd=createSide(rm,{group:'west-hyrule',slot,page:0,strong,palaceId:0,townId:0,visuals:sh.frames},prof);
  const seenGeldarm=new Set();
  for(let t=0;t<500;t++){
    sd.hero.invincible=99;
    for(const a of sd.actors)if(a.kind==='geldarm'&&!a.dead&&!a.despawned){
      assert.equal(a.extension,64,'geldarm spawns extended');
      seenGeldarm.add(a.spawnIndex);
    }
    stepSide(sd,rm,prof,{right:true,a:(t%36)<16},sh.frames);
  }
  const expectedCount=orig[strong&&orig.strongActors?.length?'strongActors':'actors'].filter(a=>a.id===32).length;
  assert.equal(seenGeldarm.size,expectedCount,'all desert geldarms spawned across west-hyrule/'+slot);
}

// Regression 4: Red Moblin (21) thrusts spear without throwing; Orange Moblin (20) throws spear with gravity.
{
  const sh=catalog.actors['west-hyrule'],rm={...testRoom,group:'west-hyrule',style:'west-hyrule'};
  const pRed=createProfile('校验'),sRed=createSide(rm,{group:'west-hyrule',palaceId:0,townId:0,visuals:sh.frames},pRed);
  const red=makeActor({id:21,x:140,y:128},0,sRed,rm,pRed,sh.frames);
  sRed.actors=[red];sRed.hero.x=136;sRed.hero.y=160;sRed.hero.invincible=999;
  let sawThrust=false,thrustX=null,thrustFlip=null,thrustFacing=null;
  for(let t=0;t<140;t++){
    sRed.hero.invincible=999;
    stepSide(sRed,rm,pRed,{},sh.frames);
    drawSideCast(library,sRed,'west-hyrule',(key,_s,_f,sx,_sy,opts)=>{
      if(key==='strike0'){
        if(red.state81===2||red.state81===4){thrustX=sx-red.x;thrustFlip=opts.flip;thrustFacing=red.facing;}
      }
    });
    const ms=meleeStrike(red);
    if(ms){sawThrust=true;assert.equal(ms.kind,'spear');}
    assert.equal(sRed.shots.length,0,'red moblin must never fire projectiles');
  }
  assert.ok(sawThrust,'red moblin performs forward spear thrust');
  assert.equal(thrustX,thrustFacing*16,'active spear thrust reaches forward');
  assert.equal(thrustFlip,thrustFacing>0,'left-authored spear sprite flips only when facing right');

  const pOra=createProfile('校验'),sOra=createSide(rm,{group:'west-hyrule',palaceId:0,townId:0,visuals:sh.frames},pOra);
  const ora=makeActor({id:20,x:180,y:128},0,sOra,rm,pOra,sh.frames);
  sOra.actors=[ora];sOra.hero.x=136;sOra.hero.y=160;sOra.hero.invincible=999;
  let thrown=null;
  for(let t=0;t<140&&!thrown;t++){
    sOra.hero.invincible=999;
    stepSide(sOra,rm,pOra,{},sh.frames);
    thrown=sOra.shots.find(x=>x.kind==='spear');
  }
  assert.ok(thrown,'orange moblin throws spear');
  const vy0=thrown.vy;
  stepSide(sOra,rm,pOra,{},sh.frames);
  assert.ok(thrown.vy>vy0,'thrown spear falls under gravity');
}

// Regression 5: Lizalfos Blue straight mace, Doomknocker reversing mace, Dripping Column -> Bot.
{
  const eSh=catalog.actors['east-hyrule'],eRm={...testRoom,group:'east-hyrule',style:'east-hyrule'};
  const pLiz=createProfile('校验'),sLiz=createSide(eRm,{group:'east-hyrule',palaceId:0,townId:0,visuals:eSh.frames},pLiz);
  const liz=makeActor({id:28,x:164,y:128},0,sLiz,eRm,pLiz,eSh.frames);
  sLiz.actors=[liz];sLiz.hero.x=120;sLiz.hero.y=160;
  let mace=null;
  for(let t=0;t<140&&!mace;t++){sLiz.hero.invincible=99;stepSide(sLiz,eRm,pLiz,{},eSh.frames);mace=sLiz.shots.find(x=>x.kind==='mace');}
  assert.ok(mace,'blue lizalfos throws mace');
  const my=mace.y;
  for(let t=0;t<10&&!mace.dead;t++){stepSide(sLiz,eRm,pLiz,{},eSh.frames);assert.equal(mace.vy,0);assert.equal(mace.y,my);}

  const p3Sh=catalog.actors['palace-3'],p3Rm={...testRoom,group:'palaces-3-4-6',style:'palace-3'};
  const pDk=createProfile('校验'),sDk=createSide(p3Rm,{group:'palaces-3-4-6',palaceId:3,townId:0,visuals:p3Sh.frames},pDk);
  const dk=makeActor({id:30,x:180,y:128},0,sDk,p3Rm,pDk,p3Sh.frames);
  dk.af=1;dk.waitTimer=2;sDk.actors=[dk];sDk.hero.x=80;sDk.hero.y=160;
  stepSide(sDk,p3Rm,pDk,{},p3Sh.frames);
  const dm=sDk.shots.find(x=>x.kind==='mace');
  assert.ok(dm,'doomknocker throws mace');
  const vxStart=dm.vx;
  for(let t=0;t<35&&!dm.dead;t++)stepSide(sDk,p3Rm,pDk,{},p3Sh.frames);
  assert.equal(dm.vx,-vxStart,'doomknocker mace reverses direction');

  const p1Sh=catalog.actors['palace-1'],p1Rm={...testRoom,group:'palaces-1-2-5',style:'palace-1'};
  const pDr=createProfile('校验'),sDr=createSide(p1Rm,{group:'palaces-1-2-5',palaceId:1,townId:0,visuals:p1Sh.frames},pDr);
  const col=makeActor({id:13,x:160,y:80},0,sDr,p1Rm,pDr,p1Sh.frames);
  col.af=0x3f;sDr.actors=[col];sDr.hero.x=60;sDr.hero.y=160;
  for(let t=0;t<60;t++)stepSide(sDr,p1Rm,pDr,{},p1Sh.frames);
  assert.ok(sDr.actors.some(a=>a.kind==='bot'&&a.generated),'dripping column drop spawns Bot on floor impact');
}

// Regression 6: Link upper/lower shield blocking (B7_E9D8 / B7_E3CC / B7_E563).
{
  const sh=catalog.actors['west-hyrule'],rm={...testRoom,group:'west-hyrule',style:'west-hyrule'};
  const runShot=(crouch,shotY,kind='rock',vx=-2,extra={})=>{
    const prof=createProfile('校验',extra.difficulty),sd=createSide(rm,{group:'west-hyrule',palaceId:0,townId:0,visuals:sh.frames},prof);
    sd.tick=30;sd.hero.x=100;sd.hero.y=160;sd.hero.facing=1;sd.hero.crouch=crouch;sd.hero.grounded=true;
    Object.assign(sd.hero,extra.hero??{});
    if(extra.reflect)sd.effects.reflect=true;
    if(extra.shield)sd.effects.shield=true;
    sd.shots.push({owner:'enemy',kind,x:110,y:shotY,vx,vy:0,damage:0,facing:-1,halfWidth:4,height:4,age:0,dead:false});
    const ev=stepSide(sd,rm,prof,{down:crouch},sh.frames);
    return {hp:prof.hp,maxHp:prof.maxHp,blocked:ev.some(e=>e.type==='sound'&&e.name==='blocked'),shots:sd.shots,
      sparks:roomHits(sd).filter(hit=>hit.shield)};
  };
  // Standing blocks high (y=138 -> [134,138] inside [130,142]), gets hit by low (y=152 -> [148,152] below shield).
  const standHigh=runShot(false,138);
  assert.equal(standHigh.hp,standHigh.maxHp,'standing Link blocks high projectile');
  assert.ok(standHigh.blocked,'standing high block plays sound');
  assert.deepEqual(standHigh.sparks.map(({x,y})=>[x,y]),[[108,136]],'high block sparks at the shield contact');
  const standLow=runShot(false,152);
  assert.ok(standLow.hp<standLow.maxHp,'standing Link is hit by low projectile below shield');
  const normalDamage=standLow.maxHp-standLow.hp;
  for(const [difficulty,shield,damage] of [['easy',false,normalDamage/2],['easy',true,normalDamage/4],['master',false,normalDamage]]){
    const result=runShot(false,152,'rock',-2,{difficulty,shield});
    assert.equal(result.maxHp-result.hp,damage,difficulty+' incoming damage');
  }

  // Crouching blocks low (y=152 -> [148,152] inside [145,157]), gets hit by high (y=138 -> [134,138] above crouch shield).
  const crouchLow=runShot(true,152);
  assert.equal(crouchLow.hp,crouchLow.maxHp,'crouching Link blocks low projectile');
  assert.ok(crouchLow.blocked,'crouching low block plays sound');
  assert.deepEqual(crouchLow.sparks.map(({x,y})=>[x,y]),[[108,150]],'low block sparks at the shield contact');
  const crouchHigh=runShot(true,138);
  assert.ok(crouchHigh.hp<crouchHigh.maxHp,'crouching Link is hit by high projectile above shield');

  // Active blade lowers shield; Reflect spell reflects magic on shield; Daira axe bypasses shield.
  const whileStab=runShot(false,138,'rock',-2,{hero:{attack:42,strike:'forward',attackLow:false}});
  assert.ok(whileStab.hp<whileStab.maxHp,'extended sword lowers shield');
  const refl=runShot(false,138,'magic',-2,{reflect:true});
  assert.equal(refl.hp,refl.maxHp,'Reflect spell blocks magic on high shield');
  assert.ok(refl.shots.some(s=>s.owner==='hero'&&s.kind==='reflection'&&s.vx>0),'Reflect spell reflects magic back');
  assert.equal(refl.sparks.length,1,'reflection produces shield sparks');
  const axe=runShot(false,138,'axe',-2);
  assert.ok(axe.hp<axe.maxHp,'Daira axe cannot be blocked by shield');
  assert.equal(axe.sparks.length,0,'unblockable attack does not produce shield sparks');
}

// Regression 7: Palace sword attacks reach both guard heights on level ground.
for(const [palaceId,id] of [[1,26],[7,26],[7,35],[3,32]]){
  const group='palace-'+palaceId,room={...testRoom,group,style:group};
  const visuals=catalog.actors[group].frames;
  for(const low of [false,true])for(const crouch of [false,true]){
    const profile=createProfile('校验'),side=createSide(room,{group,palaceId,visuals},profile);
    const enemy=makeActor({id,x:128,y:128},0,side,room,profile,visuals);
    if(enemy.kind==='rebonack'){
      enemy.hp=36;
      bossHit(enemy,side);
    }
    const darkLink=enemy.kind==='dark_link';
    if(darkLink)Object.assign(enemy,{stage:'duel',hidden:false});
    setNesY(enemy,darkLink?176:160);
    Object.assign(enemy,{state81:low?4:2,waitTimer:8,vx16:0,vy16:0,hit:0,grounded:true});
    Object.assign(side.hero,{x:100,y:160});
    side.actors=[enemy];
    side.tick=low?71:54;
    side.random.fill(0);
    if(low&&darkLink)side.random[2]=2;
    const label=enemy.kind+(low?' low':' high')+(crouch?' vs crouching':' vs standing');
    const input={down:crouch},events=stepSide(side,room,profile,input,visuals);
    if(darkLink){
      for(let t=0;t<attackWarningTicks;t++){
        const warning=attackWarnings(side,enemy)[0];
        assert.equal(warning?.remaining,attackWarningTicks-t,label+' warning lead time');
        assert.equal(warning.low,low,label+' warning height matches release');
        assert.equal(side.shots.length,0,label+' does not attack during warning');
        assert.equal(profile.hp,profile.maxHp,label+' does not hurt during warning');
        events.push(...stepSide(side,room,profile,input,visuals));
      }
    }
    if(!darkLink||side.shots.length){
      assert.equal(side.shots[0]?.kind,darkLink?'slash':'swordbolt',label+' spawns a sword attack');
    }else{
      assert.equal(enemy.stance,'stab',label+' releases the slash');
      assert(events.some(e=>e.type==='sound'&&['blocked','hurt'].includes(e.name)),label+' slash makes immediate contact');
    }
    side.actors=[];
    for(let i=0;i<16&&side.shots.length;i++)events.push(...stepSide(side,room,profile,input,visuals));
    assert.equal(events.some(e=>e.type==='sound'&&e.name==='blocked'),low===crouch,label+' block result');
    assert.equal(profile.hp<profile.maxHp,low!==crouch,label+' damage result');
  }
}

// Each high/low phase releases on its scheduled tick, even after Link retreats.
for(const [style,group,palaceId,id,highState,lowState,projectile] of [
  ['west-hyrule','west-hyrule',0,21,1,3],
  ['west-hyrule','west-hyrule',0,22,1],
  ...[25,26,27].map(id=>['west-hyrule','west-hyrule',0,id,3,1,'boomerang']),
  ['east-hyrule','east-hyrule',0,26,1],
  ['east-hyrule','east-hyrule',0,27,1,4],
  ...[24,25].map(id=>['palace-1','palaces-1-2-5',1,id,1,3]),
  ['palace-1','palaces-1-2-5',1,26,1,3,'swordbolt'],
  ['palace-1','palaces-1-2-5',1,31,1],
  ['palace-3','palaces-3-4-6',3,10,1,3,'swordbolt'],
  ...[24,25,26].map(id=>['palace-7','great-palace',7,id,1,3,'swordbolt']),
])for(const low of lowState===undefined?[false]:[false,true]){
  const room={...testRoom,group,style},visuals=catalog.actors[style].frames;
  const profile=createProfile('校验'),side=createSide(room,{group,palaceId,visuals},profile);
  const enemy=makeActor({id,x:124,y:128},0,side,room,profile,visuals);
  Object.assign(enemy,{vx16:0,vy16:0,spawnIndex:0});
  beginEnemyWindup(enemy,low?lowState:highState,15);
  setNesY(enemy,160);side.actors=[enemy];side.hero.x=100;side.hero.y=160;
  const capped=Array.from({length:6},()=>({owner:'enemy',kind:'fixture'}));
  side.shots=capped.slice();
  for(let tick=0;tick<=30;tick++){
    if(tick===6){
      side.hero.x=451;side.hero.y=120;side.cameraX=320;
      enemy.hit=35;
    }
    side.tick=tick;
    if(tick)updateActor(enemy,side,room,profile,visuals);
    const warning=attackWarnings(side,enemy)[0];
    if(tick<30){
      assert.equal(warning?.remaining,30-tick,enemy.kind+' warns for half a second');
      assert.equal(warning.low,low,enemy.kind+' warning height');
      drawSideCast(library,side,style,(key)=>{
        assert(!/^(strike|warning-weapon)/.test(key),enemy.kind+' windup adds no weapon sprite');
      });
      assert(!meleeStrike(enemy),enemy.kind+' windup is safe');
      assert.equal(side.shots.length,6);
    }else{
      assert.equal(warning,undefined);
    }
  }
  if(projectile)assert.equal(side.shots[6]?.kind,projectile,enemy.kind+' fires through a full projectile pool');
  else assert(meleeStrike(enemy),enemy.kind+' completes the warned thrust outside the camera');
}

for(const release of [55,72]){
  const actor={kind:'rebonack',stage:'onFoot',onFootTick:0,facing:1,x:100,y:160};
  const warning=attackWarnings({tick:release-attackWarningTicks},actor).find(c=>c.remaining===attackWarningTicks);
  assert.equal(warning?.low,Boolean(release&0x40));
  assert.equal(rebonackCanFire(actor,release),true);
  actor.onFootTick=release-4;
  assert.equal(rebonackCanFire(actor,release),false,'Dismount waits for a full warning');
}

// The full pair of Rebonack sword waves still fire when Link leaves the camera.
{
  const group='palaces-3-4-6',style='palace-3',room={...testRoom,group,style};
  const profile=createProfile('校验'),visuals=catalog.actors[style].frames;
  const side=createSide(room,{group,palaceId:3,visuals},profile);
  const boss=makeActor({id:32,x:148,y:128},0,side,room,profile,visuals);
  boss.hp=36;bossHit(boss,side);
  setNesY(boss,160);side.actors=[boss];
  const shots=[];
  for(let tick=1;tick<=72;tick++){
    side.tick=tick;
    if(tick===26){side.hero.x=455;side.hero.y=110;side.cameraX=325;}
    updateActor(boss,side,room,profile,visuals);
    if(tick===25||tick===42){
      const warning=attackWarnings(side,boss).find(item=>item.remaining===30);
      assert.equal(warning?.low,tick===42);
    }
    if(side.shots.length>shots.length)shots.push(tick);
  }
  assert.deepEqual(shots,[55,72]);
  assert(side.shots.every(s=>s.kind==='swordbolt'));
}

// Existing room saves get a full warning once and retain that countdown on future restores.
{
  const actor={kind:'iron_knuckle_blue',state81:3,waitTimer:12,x:30,y:70,height:32,halfWidth:8};
  const side={actors:[actor],tick:90};
  restoreAttackWarnings(side);
  assert.deepEqual(attackWarnings(side,actor),[{low:true,remaining:30}]);
  for(const layer of [0,2]){
    const effect=new AttackFlashes(new Group(),layer);
    assert(effect.draw(side,{difficulty:'normal'}));
    assert.equal(effect.group.children[0].material.uniforms.ink.value.getHex(),0x159bff);
    assert.equal(effect.draw(side,{difficulty:'master'}),false);
  }
  actor.waitTimer--;
  restoreAttackWarnings(side);
  assert.equal(attackWarnings(side,actor)[0].remaining,29);
}

// A committed Dark Link slash survives both a retreat and the phase-two shield hit.
{
  const group='great-palace',style='palace-7',room={...testRoom,group,style};
  const profile=createProfile('校验'),visuals=catalog.actors[style].frames;
  const side=createSide(room,{group,palaceId:7,visuals},profile);
  const boss=makeActor({id:35,x:148,y:128},0,side,room,profile,visuals);
  Object.assign(boss,{stage:'duel',hidden:false,hp:5,grounded:true});
  setNesY(boss,176);
  side.actors=[boss];side.hero.x=125;side.hero.y=160;side.random.fill(0);
  updateActor(boss,side,room,profile,visuals);
  const first=attackWarnings(side,boss)[0];
  assert.equal(first?.remaining,30);
  side.hero.x=430;side.hero.y=100;side.cameraX=320;
  boss.hp=4;bossHit(boss,side,[]);
  assert.equal(boss.shieldSince,boss.age);
  for(let i=1;i<=30;i++){
    side.tick++;updateActor(boss,side,room,profile,visuals);
    if(i<30){assert.equal(attackWarnings(side,boss)[0]?.low,first.low);assert.equal(side.shots.length,0);}
  }
  assert.equal(side.shots[0]?.kind,'slash','Dark Link releases through the shield transition');
}

// The second strike in Orange Lizalfos's high-to-low combo gets a full warning too.
{
  const group='east-hyrule',room={...testRoom,group,style:group},visuals=catalog.actors[group].frames;
  const profile=createProfile('校验'),side=createSide(room,{group,visuals},profile);
  const enemy=makeActor({id:27,x:124,y:128},0,side,room,profile,visuals);
  Object.assign(enemy,{state81:3,waitTimer:1,vx16:0,vy16:0});
  setNesY(enemy,160);side.actors=[enemy];side.hero.x=100;side.hero.y=160;
  for(let tick=1;tick<=attackWarningTicks;tick++){
    side.tick=tick;updateActor(enemy,side,room,profile,visuals);
    const warning=attackWarnings(side,enemy)[0];
    assert.equal(warning?.low,true);
    assert.equal(warning.remaining,attackWarningTicks+1-tick);
    assert.equal(meleeStrike(enemy),null);
  }
  side.tick++;updateActor(enemy,side,room,profile,visuals);
  assert.equal(meleeStrike(enemy)?.y,enemy.y-10);
}

// Dark Link casts once at half health, then needs eight more effective hits.
{
  const group='great-palace',palaceId=7,style='palace-7';
  const room={...testRoom,group,style},visuals=catalog.actors[style].frames;
  const fight=distance=>{
    const profile=createProfile('校验'),side=createSide(room,{group,palaceId,visuals},profile);
    const boss=makeActor({id:35,x:168,y:144},0,side,room,profile,visuals);
    Object.assign(boss,{stage:'duel',hidden:false,grounded:true,age:100,vy16:0,vx16:0});
    setNesY(boss,176);
    Object.assign(side.hero,{x:boss.x-distance,y:160,invincible:99,grounded:true});
    side.actors=[boss];side.tick=90;side.random.fill(0);
    return {profile,side,boss};
  };
  const {profile,side,boss}=fight(60);
  let casts=0;
  for(let i=1;i<=12;i++){
    Object.assign(boss,{hit:0,stance:'idle',decision:999,vy16:0});
    setNesY(boss,176);
    side.shots.push({owner:'hero',kind:'reflection',x:boss.x,y:boss.y-16,
      vx:0,vy:0,age:0,facing:1,damage:8,halfWidth:3,height:4});
    casts+=stepSide(side,room,profile,{},visuals).filter(e=>e.type==='sound'&&e.name==='magic').length;
    assert.equal(boss.hp,i<=4?8-i:4-(i-4)*.5);
    assert.equal(boss.shieldSince!==undefined,i>=4);
    assert.equal(boss.dead,i===12);
  }
  assert.equal(casts,1,'Shield activation plays magic once');

  const simulate=({side,profile,boss},frames,check)=>{
    for(let i=0;i<frames;i++){
      side.tick++;updateActor(boss,side,room,profile,visuals);
      check?.(i);
    }
  };
  const spin=fight(30);
  Object.assign(spin.boss,{hp:4,shieldSince:0});
  simulate(spin,1);
  assert.equal(spin.boss.attackWindup.kind,'spin');
  assert.deepEqual(attackWarnings(spin.side,spin.boss),[],'Special moves have their own eye cues');
  simulate(spin,17,()=>assert.equal(spin.boss.stance,'windup'));
  const x=spin.boss.x,facings=new Set();
  const spinEffects=[0,2].map(layer=>new DarkLinkEffects(new Group(),layer,layer!==0));
  simulate(spin,180,i=>{
    assert.equal(spin.boss.stance,'spin');
    assert.equal(spin.boss.x,x);
    facings.add(spin.boss.facing);
    if(i!==0)return;
    const area=darkLinkSpinArea(spin.boss);
    const hits=(dx,dy)=>darkLinkSpinHits(area,{x:area.x+dx,y:area.y+dy,halfWidth:0,height:0});
    for(const direction of [-1,1]){
      assert(hits(40*direction,0),'Spin reaches exactly 40 pixels on both sides');
      assert(!hits(40.01*direction,0),'Spin stops beyond its horizontal edge');
      assert(hits(0,10.5*direction),'Spin reaches the top and bottom of the ellipse');
      assert(!hits(0,10.51*direction),'Spin stops beyond its vertical edge');
      assert(!hits(38*direction,10),'The unlit corner outside the ellipse does not hit');
    }
    for(const effect of spinEffects){
      effect.draw(spin.side);
      assert.equal(effect.spin.visible,true);
      assert.deepEqual([effect.spin.position.x,-effect.spin.position.y,effect.spin.scale.x,effect.spin.scale.y],
        [area.x,area.y,area.radiusX*2,area.radiusY*2],'The effect matches the active hit area');
    }
  });
  assert.equal(facings.size,2,'Spin repeatedly flips the portrait');
  simulate(spin,90,i=>{
    assert.equal(spin.boss.stance,'spinRecover');
    assert.equal(spin.boss.x,x,'The recovery stays in place');
    if(i!==0)return;
    assert.equal(darkLinkSpinArea(spin.boss),null);
    for(const effect of spinEffects){
      effect.draw(spin.side);
      assert.equal(effect.spin.visible,false,'The attack effect ends with the hit area');
    }
  });
  simulate(spin,1);
  assert.equal(spin.boss.specialAttack,undefined);
  for(const direction of [-1,1])for(const [distance,recover,damaged] of [[39,false,true],[48,false,false],[39,true,false]]){
    const {side,profile,boss}=fight(direction*distance);
    Object.assign(boss,{hp:4,shieldSince:0,
      specialAttack:{kind:'spin',startAge:boss.age-(recover?180:0),facing:1}});
    side.hero.invincible=0;profile.lifeLevel=8;
    stepSide(side,room,profile,{},visuals);
    assert.equal(profile.hp<profile.maxHp,damaged,'The live hit follows the spin area and phase');
  }

  const volley=fight(90);
  Object.assign(volley.boss,{hp:4,shieldSince:0});
  simulate(volley,1);
  assert.equal(volley.boss.attackWindup.kind,'volley');
  simulate(volley,17,()=>assert.equal(volley.side.shots.length,0));
  const burst=[];
  simulate(volley,17,i=>{
    if(volley.side.shots.length>burst.length)burst.push(i);
  });
  assert.deepEqual(burst,[0,8,16]);
  assert(volley.side.shots.every(s=>s.kind==='dark_link_wave'&&s.vx<0));
}

// Dark Link's feet and hurtbox share the room floor after landing and reloading.
{
  const group='great-palace',palaceId=7,style='palace-7',slot=54;
  const room={...normalizeRoom(read(catalog.rooms[style][slot])),group,style};
  const visuals=catalog.actors[style].frames,profile=createProfile('校验');
  const side=createSide(room,{group,palaceId,slot,visuals,x:400},profile);
  const boss=side.actors.find(a=>a.kind==='dark_link');
  for(let i=0;i<240&&!(boss.stage==='duel'&&boss.grounded);i++){
    side.hero.invincible=99;
    stepSide(side,room,profile,{},visuals);
  }
  assert.equal(boss.stage,'duel');
  assert.ok(boss.grounded);
  assert.equal(boss.y,side.hero.y,'Dark Link stands on the same floor as Link');
  assert.equal(enemyBounds(boss,'great',palaceId).y,side.hero.y);

  const legacy=structuredClone(side),oldBoss=legacy.actors.find(a=>a.kind==='dark_link');
  oldBoss.feetOffset=28;oldBoss.y+=12;
  const savedNesY=getNesY(oldBoss);
  for(let i=0;i<2;i++){
    restoreActorState(legacy,visuals,profile);
    assert.equal(oldBoss.y,boss.y,'Legacy Dark Link restores at the correct floor height');
    assert.equal(getNesY(oldBoss),savedNesY,'Legacy restore preserves the simulated vertical position');
  }
}

// Regression 8: Palace shielded enemies (Iron Knuckle cadence & same-floor shield, Rebonack on foot, Red Fokka swordbolt).
{
  const p1Sh=catalog.actors['palace-1'],p1Rm={...testRoom,group:'palaces-1-2-5',style:'palace-1'};
  const pIk=createProfile('校验'),sIk=createSide(p1Rm,{group:'palaces-1-2-5',palaceId:1,townId:0,visuals:p1Sh.frames},pIk);
  const ik=makeActor({id:24,x:132,y:128},0,sIk,p1Rm,pIk,p1Sh.frames);
  sIk.actors=[ik];sIk.hero.x=120;sIk.hero.y=160;sIk.hero.invincible=999;
  let thrusts=0;
  for(let t=0;t<120;t++){
    sIk.hero.invincible=999;
    stepSide(sIk,p1Rm,pIk,{},p1Sh.frames);
    if(meleeStrike(ik)?.kind==='sword')thrusts++;
    assert.equal(sIk.shots.length,0,'orange iron knuckle must not shoot swordbolts');
  }
  assert.ok(thrusts>0&&thrusts<=40,'orange iron knuckle performs timed melee sword thrusts');
  ik.armorLow=false;sIk.hero.y=160;sIk.hero.attack=43;sIk.hero.crouch=false;
  updateActor(ik,sIk,p1Rm,pIk,p1Sh.frames);
  assert.equal(ik.armorLow,false,'iron knuckle keeps high shield on same floor when Link does not crouch-stab');

  for(const [style,group,palaceId,id] of [
    ['palace-1','palaces-1-2-5',1,26],
    ['palace-3','palaces-3-4-6',3,10],
    ['palace-7','great-palace',7,25],
  ]){
    const sh2=catalog.actors[style],rm2={...testRoom,group,style};
    const pr2=createProfile('校验'),sd2=createSide(rm2,{group,palaceId,townId:0,visuals:sh2.frames},pr2);
    const e2=makeActor({id,x:150,y:128},0,sd2,rm2,pr2,sh2.frames);
    sd2.actors=[e2];sd2.hero.x=100;sd2.hero.y=160;
    let sawBolt=false;
    for(let t=0;t<140&&!sawBolt;t++){
      sd2.hero.invincible=999;
      stepSide(sd2,rm2,pr2,{},sh2.frames);
      sawBolt=sd2.shots.some(s=>s.kind==='swordbolt');
    }
    assert.ok(sawBolt,style+'/'+id+' shoots swordbolt');
  }
}

// Regression 9: Symmetric left/right engage distance matches NES B7_DC91 and stays within standing sword reach.
{
  const cases=[
    ['west-hyrule','west-hyrule',0,21,'moblin_red'],
    ['east-hyrule','east-hyrule',0,27,'lizalfos'],
    ['palace-1','palaces-1-2-5',1,24,'iron_knuckle'],
  ];
  for(const [style,group,palaceId,id,label] of cases){
    const sh=catalog.actors[style],rm={...testRoom,group,style};
    const dists=[];
    for(const sideSign of [-1,1]){
      const pr=createProfile('校验'),sd=createSide(rm,{group,palaceId,townId:0,visuals:sh.frames},pr);
      sd.hero.x=160;sd.hero.y=160;sd.hero.facing=sideSign;sd.hero.attack=43;sd.hero.frame='link-attack';
      const e=makeActor({id,x:160+sideSign*64-8,y:128},0,sd,rm,pr,sh.frames);
      e.vx16=0;e.waitTimer=0;sd.actors=[e];
      let engageDist=Infinity;
      for(let t=0;t<140;t++){
        sd.tick=t+1;
        updateActor(e,sd,rm,pr,sh.frames);
        if(t>5&&Math.abs(e.vx16)<16){
          engageDist=Math.abs(e.x-sd.hero.x);
          break;
        }
      }
      dists.push(engageDist);
      const blade=bladeBounds(sd.hero),eb=enemyBounds(e,family(group),palaceId);
      assert.ok(intersects(blade,eb),label+' approaching from '+(sideSign>0?'right':'left')+' stops inside Link standing sword reach (dist='+engageDist+')');
    }
    assert.ok(Math.abs(dists[0]-dists[1])<=2,label+' engage distance is symmetric left vs right ('+dists.join(' vs ')+')');
  }
}

// Regression 10: Tall grounded palace bosses (Horsehead, Helmethead, Gooma) stand flush on the room floor without sinking.
{
  for(const [style,group,palaceId,slot,kind] of [
    ['palace-1','palaces-1-2-5',1,13,'horsehead'],
    ['palace-2','palaces-1-2-5',2,41,'helmethead'],
    ['palace-5','palaces-1-2-5',5,41,'gooma'],
  ]){
    const file=catalog.rooms[style]?.[slot];
    const rm=normalizeRoom(read(file));
    const sh=catalog.actors[style];
    const pr=createProfile('校验'),sd=createSide(rm,{group,palaceId,townId:0,visuals:sh.frames},pr);
    const boss=sd.actors.find(a=>a.kind===kind);
    assert.ok(boss,kind+' exists in '+style+'/s'+slot);
    sd.hero.x=Math.max(32,boss.x-64);sd.hero.y=176;
    for(let t=1;t<=60;t++){
      sd.tick=t;
      updateActor(boss,sd,rm,pr,sh.frames);
    }
    assert.equal(boss.grounded,true,kind+' is grounded after settling');
    assert.equal(boss.y,176,kind+' feet stand flush on floor y=176 (no sinking under floor)');
    if(kind==='horsehead'){
      const legacy=structuredClone(sd),oldBoss=legacy.actors.find(a=>a.kind==='horsehead');
      oldBoss.feetOffset=48;oldBoss.y=192;
      restoreActorState(legacy,sh.frames,pr);
      assert.equal(oldBoss.feetOffset,32,'legacy Horsehead restores feetOffset=32');
      assert.equal(oldBoss.y,176,'legacy Horsehead restores flush on floor y=176');
    }
  }
}

// Regression 11: PRG1 $9664 Goriya boomerang decays vy toward 0, curves back horizontally, and is caught by Goriya.
{
  const wSh=catalog.actors['west-hyrule'],wRm={...testRoom,group:'west-hyrule',style:'west-hyrule'};
  const pr=createProfile('校验'),sd=createSide(wRm,{group:'west-hyrule',palaceId:0,townId:0,visuals:wSh.frames},pr);
  const g=makeActor({id:25,x:200,y:128},0,sd,wRm,pr,wSh.frames);
  sd.actors=[g];sd.hero.x=40;sd.hero.y=160;sd.hero.invincible=999;
  g.state81=2;g.waitTimer=0; // high throw (half=1, initial vy16=-16)
  stepSide(sd,wRm,pr,{},wSh.frames);
  const boom=sd.shots.find(s=>s.kind==='boomerang');
  assert.ok(boom,'Goriya throws boomerang');
  const startY=boom.y;
  let minY=boom.y,sawFlatOut=false,sawReturn=false;
  for(let t=0;t<140&&!boom.dead;t++){
    sd.hero.invincible=999;
    stepSide(sd,wRm,pr,{},wSh.frames);
    if(boom.y<minY)minY=boom.y;
    if(boom.boomerangTimer>0&&boom.vy===0)sawFlatOut=true;
    if(boom.boomerangTimer===-1&&boom.vx>0)sawReturn=true;
  }
  assert.ok(startY-minY<=22,'boomerang outward arc stays bounded near ~16px instead of flying diagonally off-screen (rise='+(startY-minY)+')');
  assert.ok(sawFlatOut,'boomerang vy decays to 0 during outward flight');
  assert.ok(sawReturn,'boomerang reverses horizontally back toward Goriya');
  assert.equal(boom.dead,true,'Goriya catches returning boomerang');
}

// Regression 12: Boss AI parity (Horsehead melee club + retreat-bit clear + facing lock, Helmethead orb height, Rebonack turnaround).
{
  const p1Sh=catalog.actors['palace-1'],p1Rm={...testRoom,group:'palaces-1-2-5',style:'palace-1'};
  const pr=createProfile('校验'),sd=createSide(p1Rm,{group:'palaces-1-2-5',palaceId:1,townId:0,visuals:p1Sh.frames},pr);
  const hh=makeActor({id:32,x:172,y:128},0,sd,p1Rm,pr,p1Sh.frames);
  hh.af=0x90;hh.facing=-1;sd.actors=[hh];sd.hero.x=60;sd.hero.y=160;
  sd.tick=1;
  updateActor(hh,sd,p1Rm,pr,p1Sh.frames);
  assert.equal(hh.af&0x80,0,'Horsehead clears retreat bit when far from Link (B4_BBBE AND #$7F)');
  hh.state81=1;hh.waitTimer=0;hh.facing=-1;sd.hero.x=250;sd.tick=32;
  updateActor(hh,sd,p1Rm,pr,p1Sh.frames);
  assert.equal(hh.facing,-1,'Horsehead does not flip facing mid-swing');
  assert.equal(meleeStrike(hh)?.kind,'club','Horsehead swings melee club during state81=2');
  assert.equal(sd.shots.length,0,'Horsehead does not fire a flying club projectile');

  const p2Sh=catalog.actors['palace-2'],p2Rm={...testRoom,group:'palaces-1-2-5',style:'palace-2'};
  const sd2=createSide(p2Rm,{group:'palaces-1-2-5',palaceId:2,townId:0,visuals:p2Sh.frames},pr);
  const helm=makeActor({id:33,x:160,y:144},0,sd2,p2Rm,pr,p2Sh.frames);
  sd2.actors=[helm];sd2.hero.x=80;sd2.hero.y=176;sd2.tick=128;
  updateActor(helm,sd2,p2Rm,pr,p2Sh.frames);
  const orb=sd2.shots.find(s=>s.kind==='orb');
  assert.ok(orb&&orb.y>=138&&orb.y<=146,'Helmethead fires orb from head height (B4_BAF0 SBC #$08), got y='+orb?.y);

  const p3Sh=catalog.actors['palace-3'],p3Rm={...testRoom,group:'palaces-3-4-6',style:'palace-3'};
  const sd3=createSide(p3Rm,{group:'palaces-3-4-6',palaceId:3,townId:0,visuals:p3Sh.frames},pr);
  const reb=makeActor({id:32,x:140,y:112},0,sd3,p3Rm,pr,p3Sh.frames);
  reb.facing=-1;reb.vx16=-4;reb.af=0;sd3.actors=[reb];sd3.hero.x=220;sd3.hero.y=160;sd3.tick=1;
  updateActor(reb,sd3,p3Rm,pr,p3Sh.frames);
  assert.equal(reb.af,0x1f,'Rebonack mounted triggers turnaround when Link is behind it');
  reb.age=15;
  updateActor(reb,sd3,p3Rm,pr,p3Sh.frames);
  assert.equal(reb.frame,0,'Rebonack mounted stays on pose 0 (rider on horse) instead of blinking to empty-horse pose 1');
}

// Regression 13: Helmethead floating_helmet despawn must never release Helmethead's boss spawn slot or duplicate the boss.
{
  const p2Sh=catalog.actors['palace-2'];
  const p2BossRoom=normalizeRoom(read(catalog.rooms['palace-2'][34]));
  const pr=createProfile('校验');
  const entry={group:p2BossRoom.group,palaceId:2,townId:0,slot:34,visuals:p2Sh.frames};
  const sd=createSide(p2BossRoom,entry,pr);
  const bosses=()=>sd.actors.filter(a=>a.kind==='helmethead'&&!a.dead);
  assert.equal(bosses().length,1,'Palace 2 boss room starts with a single Helmethead');
  const boss=bosses()[0];
  bossHit(boss,sd,[]);
  const helm=sd.actors.find(a=>a.kind==='floating_helmet');
  assert.ok(helm,'hitting Helmethead releases a floating_helmet');
  assert.equal(helm.spawnIndex,undefined,'floating_helmet must not inherit boss spawnIndex');
  helm.x=sd.cameraX+400;
  stepSide(sd,p2BossRoom,pr,{},p2Sh.frames);
  assert.equal(bosses().length,1,'offscreen floating_helmet despawn does not duplicate Helmethead');
  // Legacy snapshot recovery: a generated child carrying a stale spawnIndex is cleaned on restore and ignored by syncSpawns.
  boss.helmetCool=0;
  bossHit(boss,sd,[]);
  const helm2=sd.actors.find(a=>a.kind==='floating_helmet'&&!a.dead&&!a.despawned);
  helm2.spawnIndex=boss.spawnIndex;
  restoreActorState(sd,p2Sh.frames,pr);
  assert.equal(helm2.spawnIndex,undefined,'restoreActorState strips stale spawnIndex from generated actors');
  helm2.x=sd.cameraX+400;
  stepSide(sd,p2BossRoom,pr,{},p2Sh.frames);
  assert.equal(bosses().length,1,'restored floating_helmet despawn does not duplicate Helmethead');
  assert.equal(roomDefeats(sd).length,0,'leaving the screen does not play a defeat');
  // Defeating Helmethead drops a key and permanently prevents respawn on re-entry.
  boss.hp=0;
  stepSide(sd,p2BossRoom,pr,{},p2Sh.frames);
  stepSide(sd,p2BossRoom,pr,{},p2Sh.frames);
  const defeats=roomDefeats(sd).filter(d=>d.actor.key===boss.key);
  assert.equal(defeats.length,1,'one lethal blow records one defeat even on consecutive updates');
  assert.equal(defeats[0].actor.dead,false,'last visible pose remains drawable after defeat');
  const replay={...sd,tick:sd.tick};
  assert.equal(roomDefeats(replay).length,0,'restoring room data does not replay old deaths');
  const originalTick=sd.tick,burst=new ImpactBursts(new Group());
  const visibleRemnants=()=>{
    const remnants=[];
    drawSideCast(library,sd,'palace-2',(key)=>{if(key.includes('-defeat'))remnants.push(key)});
    return remnants;
  };
  assert.ok(visibleRemnants().length,'final boss sprite remains visible just after the kill');
  sd.tick=defeats[0].tick+24;
  assert.equal(visibleRemnants().length,0,'defeated sprite clears before the last fragments');
  assert.ok(burst.draw(sd),'fragments remain after the sprite contracts');
  sd.tick=defeats[0].tick+defeats[0].duration;
  assert.equal(burst.draw(sd),false,'all defeat fragments expire on the simulation clock');
  sd.tick=originalTick;
  assert.ok(pr.defeatedBosses[boss.key],'defeating Helmethead records defeatedBosses');
  assert.ok(sd.items.some(it=>it.id===8&&it.key===boss.key+':key'),'defeating Helmethead drops the boss key');
  assert.equal(sd.spawns[boss.spawnIndex].permanentlyDead,true,'Helmethead spawn slot is permanently dead');
  assert.equal(bosses().length,0,'defeated Helmethead does not respawn in the same room');
  const sdReenter=createSide(p2BossRoom,entry,pr);
  assert.equal(sdReenter.actors.filter(a=>a.kind==='helmethead'&&!a.dead).length,0,'re-entering Palace 2 boss room never respawns Helmethead');
  assert.ok(sdReenter.items.some(it=>it.id===8&&it.key===boss.key+':key'),'re-entering after leaving boss key behind re-drops the boss key');
  pr.collected[boss.key+':key']=true;
  const sdCollected=createSide(p2BossRoom,entry,pr);
  assert.equal(sdCollected.items.some(it=>it.key===boss.key+':key'),false,'collected boss key does not re-drop on re-entry');

  // Barba re-entry key uses homeY (bridge height), not hidden pit depth 0xf0.
  const p6Sh=catalog.actors['palace-6'];
  const p6BossRoom=normalizeRoom(read(catalog.rooms['palace-6'][58]));
  const pr6=createProfile('校验');
  const entry6={group:p6BossRoom.group,palaceId:6,townId:0,slot:58,visuals:p6Sh.frames};
  const sd6=createSide(p6BossRoom,entry6,pr6);
  const barba=sd6.actors.find(a=>a.kind==='barba');
  pr6.defeatedBosses[barba.key]=true;
  const sd6Reenter=createSide(p6BossRoom,entry6,pr6);
  const barbaKey=sd6Reenter.items.find(it=>it.id===8&&it.key===barba.key+':key');
  assert.ok(barbaKey&&barbaKey.y===barba.homeY,'Barba uncollected key re-drops at homeY rather than lava pit depth');

  // Regression 14: generated enemies use unique spawnSerial keys and never collide with collected room actor indices.
  const gpSh=catalog.actors['great-palace'];
  const gpRoom={...testRoom,group:'great-palace',style:'great-palace',actors:[{id:23,x:160,y:80}]};
  const prGp=createProfile('校验');
  const sdGp=createSide(gpRoom,{group:'great-palace',palaceId:7,townId:0,slot:1,visuals:gpSh.frames},prGp);
  prGp.collected[sdGp.key+':actor:1']=true;
  const bigBubble=sdGp.actors.find(a=>a.kind==='big_bubble');
  bigBubble.hp=0x80;
  updateActor(bigBubble,sdGp,gpRoom,prGp,gpSh.frames);
  const twin=sdGp.actors.find(a=>a.generated&&a.kind==='bubble');
  assert.ok(twin&&!twin.dead,'generated child enemy is not born dead when room actor index N was collected');
}

// Regression 15: NES combat/AI/sprite parity (no 48f enemy i-frames, Stalfos unshielded, shield high/low sprites,
// Guma mace, Lizalfos Rock throw, Geldarm body retract, Mau vertical oscillation, Barba middle pit + spaced fire,
// Rebonack on-foot melee, Horsehead mace art, Thunderbird awake vulnerability).
{
  const p2Sh=catalog.actors['palace-2'],p2Rm={...testRoom,group:'palaces-1-2-5',style:'palace-2'};
  const pr=createProfile('校验');
  const sd=createSide(p2Rm,{group:'palaces-1-2-5',palaceId:2,townId:0,visuals:p2Sh.frames},pr);
  // 1) Consecutive sword swings hit immediately even while e.hit > 0, and Stalfos never blocks standing front slash.
  const stalfos=makeActor({id:31,x:130,y:144},0,sd,p2Rm,pr,p2Sh.frames);
  stalfos.facing=-1;stalfos.af=1;sd.actors=[stalfos];
  sd.hero.x=114;sd.hero.y=176;sd.hero.facing=1;sd.hero.crouch=false;
  const startHp=stalfos.hp;
  Object.assign(sd.hero,{attack:43,attackLow:false,swing:1,recoil:0,strike:'forward',vy:0,vx:0,invincible:99});
  stepSide(sd,p2Rm,pr,{},p2Sh.frames);
  assert.ok(stalfos.hp<startHp,'Stalfos takes standing front sword hit without phantom shield');
  const hpAfterFirst=stalfos.hp;
  assert.ok(stalfos.hit>0,'first hit starts hit-stun timer');
  Object.assign(sd.hero,{attack:43,attackLow:false,swing:2,recoil:0,strike:'forward',vy:0,vx:0,invincible:99});
  stepSide(sd,p2Rm,pr,{},p2Sh.frames);
  assert.ok(stalfos.hp<hpAfterFirst,'second sword swing hits immediately during hit-stun instead of waiting 48 frames');

  // 2) High/low shield and high/low windup sprites differ and cast.js selects exact NES poses.
  const ik=makeActor({id:24,x:140,y:144},1,sd,p2Rm,pr,p2Sh.frames);
  ik.facing=-1;ik.frame=0;sd.actors=[ik];
  assert.equal(p2Sh.frames[24].poses.length,6,'Iron Knuckle exports 6 poses (high/low shield x idle/high-windup/low-windup)');
  const drawnPose=(armorLow,state81=0)=>{
    ik.armorLow=armorLow;ik.state81=state81;
    let chosen=null;
    drawSideCast(library,sd,'palace-2',(key,sheet,frame)=>{if(key==='actor0')chosen=frame;});
    return chosen;
  };
  assert.deepEqual(drawnPose(false,0),p2Sh.frames[24].poses[0],'high shield idle renders pose 0');
  assert.deepEqual(drawnPose(true,0),p2Sh.frames[24].poses[2],'low shield idle renders pose 2');
  assert.deepEqual(drawnPose(false,1),p2Sh.frames[24].poses[1],'high shield high windup renders pose 1');
  assert.deepEqual(drawnPose(true,1),p2Sh.frames[24].poses[3],'low shield high windup renders pose 3');
  assert.deepEqual(drawnPose(false,3),p2Sh.frames[24].poses[4],'high shield low windup renders pose 4');
  assert.deepEqual(drawnPose(true,3),p2Sh.frames[24].poses[5],'low shield low windup renders pose 5');

  // 3) Horsehead windup and swing draw mace sprite instead of missing club/Link sword.
  const hh=makeActor({id:32,x:140,y:128},2,sd,p2Rm,pr,p2Sh.frames);
  hh.facing=-1;hh.hit=0;sd.actors=[hh];
  for(const st of [1,2]){
    hh.state81=st;
    let strikeFrame=null;
    drawSideCast(library,sd,'palace-2',(key,sheet,frame)=>{if(key==='strike0')strikeFrame=frame;});
    assert.ok(strikeFrame,'Horsehead state81='+st+' renders mace strike sprite');
  }

  // 4) Guma throws arcing mace; Mau oscillates both down and up.
  const guma=makeActor({id:30,x:160,y:144},3,sd,p2Rm,pr,p2Sh.frames);
  sd.actors=[guma];sd.shots=[];guma.af=0;
  for(let t=0;t<40;t++){sd.tick=t;updateActor(guma,sd,p2Rm,pr,p2Sh.frames);}
  assert.ok(sd.shots.some(s=>s.kind==='mace'&&s.gravity),'Guma throws gravity mace');

  const mau=makeActor({id:28,x:160,y:96},4,sd,p2Rm,pr,p2Sh.frames);
  sd.actors=[mau];
  let sawDown=false,sawUp=false;
  for(let t=0;t<256;t++){
    sd.tick=t;updateActor(mau,sd,p2Rm,pr,p2Sh.frames);
    if((mau.af&0x40)!==0){if(mau.vy16>0)sawDown=true;if(mau.vy16<0)sawUp=true;}
  }
  assert.ok(sawDown&&sawUp,'Mau oscillates vertically both down and up');

  // 5) East Hyrule: Lizalfos Rock throws rock; all 3 Lizalfos colors have 6 shield+windup poses & guard behavior.
  const eSh=catalog.actors['east-hyrule'],eRm={...testRoom,group:'east-hyrule',style:'east-hyrule'};
  const sdE=createSide(eRm,{group:'east-hyrule',palaceId:0,townId:0,visuals:eSh.frames},pr);
  for(const id of [26,27,28]){
    assert.equal(eSh.frames[id].poses.length,6,'Lizalfos id='+id+' exports 6 shield+windup poses');
    assert.equal(makeActor({id,x:140,y:144},0,sdE,eRm,pr,eSh.frames).behavior,'guard','Lizalfos id='+id+' is a guard');
  }
  const lizOrg=makeActor({id:27,x:140,y:144},0,sdE,eRm,pr,eSh.frames);
  lizOrg.armorLow=false;lizOrg.state81=4;sdE.actors=[lizOrg];
  let lizLowFrame=null;
  drawSideCast(library,sdE,'east-hyrule',(key,sheet,frame)=>{if(key==='actor0')lizLowFrame=frame;});
  assert.deepEqual(lizLowFrame,eSh.frames[27].poses[4],'Orange Lizalfos low windup (state81=4) renders pose 4');
  const lr=makeActor({id:29,x:160,y:64},0,sdE,eRm,pr,eSh.frames);
  lr.af=3;lr.waitTimer=0x30;lr.state81=1;lr.throwWait=0;sdE.actors=[lr];sdE.shots=[];
  updateActor(lr,sdE,eRm,pr,eSh.frames);
  assert.ok(sdE.shots.some(s=>s.kind==='rock'&&s.gravity),'Lizalfos Rock throws rock');

  // 6) West Hyrule: Geldarm retracts when its body is hit.
  const wSh=catalog.actors['west-hyrule'],wRm={...testRoom,group:'west-hyrule',style:'west-hyrule'};
  const sdW=createSide(wRm,{group:'west-hyrule',palaceId:0,townId:0,visuals:wSh.frames},pr);
  const geldarm=makeActor({id:32,x:140,y:88},0,sdW,wRm,pr,wSh.frames);
  sdW.actors=[geldarm];sdW.hero.x=130;sdW.hero.y=160;sdW.hero.facing=1;sdW.hero.crouch=false;
  Object.assign(sdW.hero,{attack:43,attackLow:false,swing:1,recoil:0,strike:'forward',vy:0,vx:0,invincible:99});
  stepSide(sdW,wRm,pr,{},wSh.frames);
  assert.equal(geldarm.af,0,'hitting Geldarm body triggers retraction');
  for(let t=0;t<10;t++)updateActor(geldarm,sdW,wRm,pr,wSh.frames);
  assert.ok(geldarm.extension<64,'Geldarm retracts after body hit');

  // 7) Barba visits middle pit (1) and fires 3 spaced fireballs instead of 8-shot spam.
  const p6Sh=catalog.actors['palace-6'],p6Rm={...testRoom,group:'palaces-3-4-6',style:'palace-6'};
  const sd6=createSide(p6Rm,{group:'palaces-3-4-6',palaceId:6,townId:0,visuals:p6Sh.frames},pr);
  const barba=makeActor({id:33,x:140,y:144},0,sd6,p6Rm,pr,p6Sh.frames);
  sd6.actors=[barba];
  const pitsSeen=new Set();
  for(let t=0;t<40;t++){
    barba.pitState=0;barba.waitTimer=0;sd6.tick=t;sd6.random=[t,t,t,t,t,t,t,t,t];
    updateActor(barba,sd6,p6Rm,pr,p6Sh.frames);
    pitsSeen.add(barba.pit);
  }
  assert.ok(pitsSeen.has(1),'Barba can emerge from the middle pit');
  barba.pitState=2;barba.waitTimer=0x60;sd6.shots=[];
  for(let t=0;t<0x60;t++){sd6.tick=t;updateActor(barba,sd6,p6Rm,pr,p6Sh.frames);}
  assert.equal(sd6.shots.filter(s=>s.kind==='fire').length,3,'Barba fires 3 spaced fireballs per emergence');

  // 8) Rebonack on foot has melee sword strike and 6 shield+windup poses; West Moblin/Goriya have 3 windup poses.
  const p3Sh=catalog.actors['palace-3'];
  assert.equal(p3Sh.frames[10].poses.length,6,'Rebonack on foot (id 10) exports 6 shield+windup poses');
  assert.equal(meleeStrike({kind:'rebonack',stage:'onFoot',facing:-1,x:140,y:160,state81:2})?.kind,'sword','Rebonack on foot has sword melee hitbox');
  for(const id of [20,21,22,25,26,27]){
    assert.equal(wSh.frames[id].poses.length,3,'West Hyrule fighter id='+id+' exports 3 poses (idle + high/low windup)');
  }
  const mobRed=makeActor({id:21,x:140,y:144},0,sdW,wRm,pr,wSh.frames);
  sdW.actors=[mobRed];
  const drawnMob=st=>{
    mobRed.state81=st;
    let f=null;
    drawSideCast(library,sdW,'west-hyrule',(key,sheet,frame)=>{if(key==='actor0')f=frame;});
    return f;
  };
  assert.deepEqual(drawnMob(0),wSh.frames[21].poses[0],'Red Moblin idle renders pose 0');
  assert.deepEqual(drawnMob(1),wSh.frames[21].poses[1],'Red Moblin high windup renders pose 1');
  assert.deepEqual(drawnMob(3),wSh.frames[21].poses[2],'Red Moblin low windup renders pose 2');
}

console.log(idsSeen.size+' actors, '+hits+' hit checks, '+poses+' poses, '+sourcesSeen.size+' sources, '+spawnVerified+' spawns, '+cpuCases.length+' CPU traces passed.');
console.log(idsSeen.size+' enemy entries, '+kindsSeen.size+' kinds, '+hits+' damage checks, '+sourcesSeen.size+' generator kinds and '+poses+' visible poses; both NES runner traces and standing sword passed.');
