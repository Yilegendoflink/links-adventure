import {bodyPose,hasBlade,linkPose} from './link-poses.js';
import {bladeBounds,enemyBounds,intersects,linkBounds,meleeStrike,shieldBounds,spearBounds} from './combat-boxes.js';
import {recordDefeat,recordHit,recordShieldBlock} from './hit-feedback.js';
import rules from './side-rules.json' with {type:'json'};
import { movement,clamp,approach,advanceBody,spawnFeet,tileAt,overlap,blocked,touches } from './side-physics.js';
import { family,makeActor,syncSpawns,updateActor,shot,addPalaceLocks } from './side-actors.js';
import { gainXP,levelChoices,palaceKeyCount,spendPalaceKey,takeItem } from './progression.js';
import { speak,prepareTownRoom } from './side-town.js';
import {doorOpeningTicks} from './door-opening.js';
import { bossDamage,bossHit } from './side-bosses.js';
import {darkLinkSpinArea,darkLinkSpinHits} from './dark-link-combat.js';
import {stoneBridgeLayout} from './stone-bridge.js';
import {attackWarningVersion} from './attack-cues.js';
export { createProfile,SPELLS,spellCost,castSpell,levelChoices,applyLevel } from './progression.js';

const sound=(events,name)=>events.push({type:'sound',name});
const objectKey=(side,i)=>side.key+':item:'+i;
const isTown=side=>family(side.group)==='town';
const isPalace=side=>side.palaceId>0||['palaceA','palaceB','great'].includes(family(side.group));
const isSharedHouse=side=>isTown(side)&&(side.slot===26||(side.slot>=28&&side.slot<=35));
export const hasIndoorStair=(side,room)=>isTown(side)&&side.slot>=28&&!isSharedHouse(side)&&Boolean(room.exits?.[1]);
function hasWaterInColumn(room,col){
  const water=room.hazards?.water;
  if(!(water>1))return false;
  const data=room.data??room.layers?.[0]?.data;
  if(!data)return false;
  for(let row=0;row<room.height;row++)if(data[row*room.width+col]===water)return true;
  return false;
}

function exitCode(side,room,direction) {
  // Vertical shafts use the two middle entries. Side exits use the page
  // under the player; a short room's right edge is not always page four.
  if(direction==='down')return room.exits?.[1]??0;
  if(direction==='up')return room.exits?.[2]??0;
  const widthInPages=Math.ceil(room.widthPx/256);
  const page=clamp(Math.floor(side.hero.x/256),0,widthInPages-1);
  const firstPage=isSharedHouse(side)?Math.floor(side.entryPage/widthInPages)*widthInPages:0;
  return room.exits?.[firstPage+page]??0;
}
export function isDarkRoom(room,profile) {
  return Boolean(room.darkWithoutCandle && !profile.inventory.candle);
}

export function recoverSpawn(side,room) {
  const hero=side.hero;
  const unsafeFloor=hero.grounded&&(!touches(room,side,hero,hero.x,hero.y+1)||
    (room.hazards?.water>1&&room.data?.[tileAt(room,hero.x,hero.y+1)]===room.hazards.water));
  if(!touches(room,side,hero,hero.x,hero.y)&&!unsafeFloor)return false;
  const origin=hero.x;
  // Search nearest tile centres on both sides. Check the full body, including
  // a neighbouring column when the original entry sits against a wall.
  const columns=Array.from({length:room.width},(_,i)=>i*16+8)
    .sort((a,b)=>Math.abs(a-origin)-Math.abs(b-origin));
  for(const x of [origin,...columns]){
    const y=spawnFeet(room,side,x,hero.y);
    if(touches(room,side,hero,x,y) || !touches(room,side,hero,x,y+1))continue;
    if(room.hazards?.water>1 && room.data?.[tileAt(room,x,y+1)]===room.hazards.water)continue;
    Object.assign(hero,{x,y,vx:0,vy:0,grounded:true});
    side.cameraX=clamp(x-128,0,Math.max(0,room.widthPx-256));
    return true;
  }
  return false;
}
export function addShaftPlatforms(side,room,profile,visuals) {
  if(isTown(side))return;
  for(const [row,dir] of [[room.height-1,'down'],[0,'up']]){
    const raw=exitCode(side,room,dir);
    if(raw===0 || raw>=252)continue;
    for(let col=1;col<room.width-1;col++){
      if(room.solid[row*room.width+col])continue;
      const start=col;
      while(col<room.width && !room.solid[row*room.width+col])col++;
      if(col-start!==2 || (start&15)!==7 || col===room.width || !room.solid[row*room.width+start-1])continue;
      if(hasWaterInColumn(room,start) || hasWaterInColumn(room,start+1))continue;
      const x=8*(start+col);
      let actor=side.actors.find(a=>a.kind==='elevator'&&Math.abs(a.x-x)<24);
      if(!actor){
        const floor=spawnFeet(room,side,Math.max(1,start*16-3),room.heightPx-32);
        actor=makeActor({id:19,x:x-8,y:floor-8},'lift'+start,side,room,profile,visuals);
        actor.x=x;actor.y=floor+8;side.actors.push(actor);
      }
      actor[dir]=true;
    }
  }
}
export function createSide(room,entry,profile) {
  const {group=room.group,slot=room.slot,page=0,castle=false,fromRight=false,townId=0,palaceId=0}=entry;
  const key=[group,palaceId,townId,slot].join('/');
  const side={group,slot,key,townId,palaceId,entryPage:page, widthPx:room.widthPx,tick:0,hero:null,actors:[],items:[],shots:[],cameraX:0,
    previous:{},effects:{},broken:{},added:{},openDoors:[],timers:{},flash:0,dead:false,transition:false,
    townReturn:entry.townReturn??null,entryLock:10,spawnSerial:0,attackWarningVersion};
  const isEncounter=entry.areaSlot===-1;
  const widthInPages=Math.max(1,Math.ceil(room.widthPx/256));
  const physicalPage=isSharedHouse(side)?page%widthInPages:isEncounter?Math.min(page,widthInPages-1):page;
  const x=clamp(entry.x??(entry.fromAbove||entry.fromBelow ? physicalPage*256+128 :
    isEncounter ? physicalPage*256+120 : castle ? room.widthPx/2 :
    physicalPage*256+(fromRight?239:16)),9,room.widthPx-9);
  side.random=profile.randomState??[0xa5,0x58,0,0,0,0,0,0,0];
  side.pits=[];
  for(let col=0;col<room.width;col++){
    const floorGid=room.hazards?.water;
    if(floorGid<=1||!floorGid)break;
    const isPit=c=>c<room.width&&(room.data??room.layers[0].data)[(room.height-2)*room.width+c]===floorGid;
    if(!isPit(col))continue;
    const first=col;while(isPit(col+1))col++;
    side.pits.push((first+col+1)*8);
  }
  side.hero={x,y:spawnFeet(room,side,x,room.heightPx-25),vx:0,vy:0,facing:fromRight?-1:1,
    halfWidth:6,height:27,grounded:true,crouch:false,attack:0,strike:'forward',swing:0,
    poseVersion:2,invincible:0,recoil:0,frame:linkPose.idle,walkCycle:0,jumpHeld:false};
  if(entry.fromAbove){side.hero.y=32;side.hero.grounded=false;}
  side.cameraX=clamp(side.hero.x-128,0,Math.max(0,room.widthPx-256));
  const rawActors=(entry.strong && room.strongActors?.length ? room.strongActors : room.actors??[]);
  if(isTown(side)){
    side.actors=rawActors.map((a,i)=>makeActor(a,i,side,room,profile,entry.visuals));
  }else{
    side.spawns=rawActors.map((a,i)=>({...a,index:i,active:false,permanentlyDead:false}));
    side.actors=[];
    syncSpawns(side,room,profile,entry.visuals,true);
  }
  addPalaceLocks(side,room,profile,entry.visuals);
  addShaftPlatforms(side,room,profile,entry.visuals);
  const arrivalDirection=entry.fromBelow?'up':entry.fromAbove?'down':null;
  const arrivalLift=entry.viaLift&&arrivalDirection&&side.actors.find(a=>
    a.kind==='elevator'&&!a.dead&&(entry.fromBelow?a.down:a.up)&&Math.abs(a.x-x)<64);
  if(arrivalLift){
    const h=side.hero;
    side.ride={direction:arrivalDirection,liftKey:arrivalLift.key,stopY:arrivalLift.y};
    h.x=arrivalLift.x;h.y=entry.fromBelow?room.heightPx+h.height:0;
    arrivalLift.y=h.y+8;
    side.cameraX=clamp(h.x-128,0,Math.max(0,room.widthPx-256));
  }else if(entry.fromBelow){
    const lift=side.actors.find(a=>a.kind==='elevator'&&Math.abs(a.x-x)<64);
    side.hero.y=lift?lift.y-8:spawnFeet(room,side,x,room.heightPx-32);
  }
  if(!side.ride)recoverSpawn(side,room);
  side.items=(room.items??[]).map((v,i)=>({id:v.id,key:objectKey(side,i),x:v.x+8,y:v.y+16,
    halfWidth:7,height:14,dead:Boolean(profile.collected[objectKey(side,i)])}));
  for(const s of side.spawns??[]){
    const e=makeActor(s,s.index,side,room,profile,entry.visuals);
    if(e.boss && profile.defeatedBosses[e.key] && !['dark_link','thunderbird'].includes(e.kind) &&
      !profile.collected[e.key+':key']) drop(side,8,e.x,e.homeY??e.y,e.key+':key');
  }
  for(const e of side.actors){
    if((e.kind==='crystal'||e.kind==='crystal_slot')&&profile.clearedPalaces.includes(palaceId))e.dead=true;
  }
  if(isTown(side))prepareTownRoom(side,room,profile);
  return side;
}
function edge(i,old,key){return Boolean(i[key] && !old[key]);}
function leave(side,events,direction,target,page=0,extra={}) {
  if(side.transition)return;
  side.transition=true;
  events.push({type:'exit',direction,target,page,...extra});
}
function useExit(side,room,events,direction,extra) {
  if(side.encounter){
    if(direction!=='left' && direction!=='right')return false;
    leave(side,events,direction,null);
    return true;
  }
  const raw=exitCode(side,room,direction);
  if(raw===0)return false;
  leave(side,events,direction,raw>=252?null:raw>>>2,raw&3,extra);
  return true;
}
function usePitExit(side,room,events){
  if(side.encounter || !isPalace(side))return false;
  const h=side.hero;
  const widthInPages=Math.ceil(room.widthPx/256);
  const page=clamp(Math.floor(h.x/256),0,widthInPages-1);
  // NES B7_CF4C reads exits[slot*4 + $3B] for pit falls; valid palace drop pits
  // live on interior pages (1 or 2), outside elevator shafts and lava columns.
  if(page<=0 || page>=widthInPages-1)return false;
  const col=clamp(Math.floor(h.x/16),0,room.width-1);
  if(hasWaterInColumn(room,col))return false;
  if(side.actors.some(a=>a.kind==='elevator'&&!a.dead&&Math.abs(a.x-h.x)<20))return false;
  const raw=room.exits?.[page]??0;
  if(raw===0 || raw>=252)return false;
  const targetPage=raw&3;
  const x=targetPage*256+((col&15)*16+8);
  leave(side,events,'down',raw>>>2,targetPage,{x});
  return true;
}
function changeRoom(side,room,input,events) {
  const h=side.hero;
  if(side.entryLock>0){side.entryLock--;return;}
  if(isTown(side) && !side.spoke && edge(input,side.previous,'up')) {
    const door=[...side.openDoors,...(room.doors??[])].find(d=>
      (d.raw!==0 || d.source) && Math.abs(h.x-d.x-8)<18 && Math.abs(h.y-d.y)<50);
    if(door){
      const townReturn={target:side.slot,x:h.x,page:Math.floor(h.x/256),parent:side.townReturn};
      leave(side,events,'door',door.target,door.entryPage,{townReturn});
      return;
    }
  }
  const dir=h.x<5&&input.left?'left':h.x>room.widthPx-5&&input.right?'right':null;
  if(dir){
    if(side.bossEngaged&&side.actors.some(a=>a.boss&&!a.dead)){
      h.x=clamp(h.x,7,room.widthPx-7);h.vx=0;return;
    }
    const exit=exitCode(side,room,dir);
    const returnsToStreet=exit>0&&exit<252&&(exit>>>2)===side.townReturn?.target;
    if(isTown(side)&&side.townReturn&&(isSharedHouse(side)||returnsToStreet)){
      const back=side.townReturn;
      leave(side,events,dir,back.target,back.page,{x:back.x,townReturn:back.parent??null});return;
    }
    if(useExit(side,room,events,dir))return;
  }
  h.x=clamp(h.x,4,room.widthPx-4);
  const lift=side.actors.find(a=>a.kind==='elevator'&&!a.dead && Math.abs(a.x-h.x)<20 && Math.abs(a.y-8-h.y)<18);
  if(lift) {
    const direction=input.down?'down':input.up?'up':null;
    if(direction && (lift[direction] || (!lift.down&&!lift.up)) && exitCode(side,room,direction)){
      side.ride={direction,liftKey:lift.key};h.vx=0;h.vy=0;h.x=lift.x;h.y=lift.y-8;
      return;
    }
  }
  if(hasIndoorStair(side,room) && h.grounded && edge(input,side.previous,'down')){
    const stair=(room.data??room.layers[0].data)[tileAt(room,h.x,h.y-8)];
    // Match the two centre tiles of the indoor staircase. Down elsewhere is crouch.
    if((stair===77 || stair===78) && useExit(side,room,events,'down'))return;
  }
  if(h.y>room.heightPx+22){
    if(!usePitExit(side,room,events))killHero(side,events);
  }
}
function killHero(side,events){
  if(side.dead)return;
  side.dead=true;events.push({type:'death'},{type:'sound',name:'death'});
}
function harm(side,p,source,events){
  const h=side.hero;
  // Give the player time to act when an enemy already occupies the entrance.
  if(side.tick<=24 || h.invincible || side.dead)return;
  const row=source.damage??(source.vulnerability&7);
  const value=rules.damage[Math.min(7,row)]?.[p.lifeLevel-1]??16;
  const divisor=(side.effects.shield?2:1)*(p.difficulty==='easy'?2:1);
  p.hp=Math.max(0,p.hp-Math.max(1,Math.floor(value/divisor)));
  h.invincible=65;h.recoil=13;h.vx=(source.x<=h.x?1:-1)*2.25;h.vy=-2.4;
  recordHit(side,h,Math.sign(h.vx),source.y-source.height*.5);
  sound(events,'hurt');
  if(p.hp===0)killHero(side,events);
}
function beginAttack(side) {
  const h=side.hero;
  if(h.attack||h.recoil)return;
  h.swing++;
  h.attackLow=h.crouch;
  h.attack=h.strike==='forward' && !h.attackLow?51:13;
}
function extendSword(side,p,events){
  const h=side.hero;
  sound(events,'sword');
  if(h.strike==='forward' && (side.effects.fire || p.hp===p.maxHp)){
    shot(side,'hero',side.effects.fire?'fire':'sword',h.x+17*h.facing,h.y-(h.attackLow?8:18),
      3.7*h.facing,0,rules.attack[p.attackLevel-1]);
  }
}
function bounceDownstab(hero,events){
  if(hero.strike!=='down')return false;
  hero.vy=-2.3;hero.grounded=false;hero.attack=13;hero.swing++;
  sound(events,'blocked');
  return true;
}
function breakBlockAt(side,room,p,x,y,events){
  const gid=room.hazards?.breakable;
  if(!(gid>1 && p.inventory.glove))return false;
  const i=tileAt(room,x,y);
  if(i>=0 && (room.data??room.layers[0].data)[i]===gid && !side.broken[i]){
    side.broken[i]=true;sound(events,'break');return true;
  }
  return false;
}
function shieldBlocked(e,hero,box){
  if(e.facing===hero.facing||hero.strike!=='forward')return false;
  if(!box)return e.armorLow===hero.crouch;
  const bladeY=box.y-box.height/2,midY=e.y-e.height*0.5;
  return e.armorLow?bladeY>=midY:bladeY<midY;
}
function hurtEnemy(e,damage,side,p,events,kind,box){
  if(e.hidden||e.intangible||(e.kind==='dark_link'&&e.hit))return false;
  const hero=side.hero;
  const reject=()=>{
    const bounced=kind==='sword'&&bounceDownstab(hero,events);
    if(kind==='sword'&&!bounced)sound(events,'blocked');
    return bounced;
  };
  if(!e.vulnerable||e.behavior==='helmet'||!bossDamage(e,side,kind,box))return reject();
  if(e.kind==='carock_mage'&&kind!=='reflection')return reject();
  // $E6AE-$E6E8: the melee-immunity bit covers both Tektites and Zoras.
  // Fire can bypass it, whereas a full-health flying blade cannot.
  const fireOnly=(rules[family(side.group)].attributes[e.id]&0x20)!==0;
  if(fireOnly&&(kind==='sword'||kind==='beam'))return reject();
  if((kind==='fire'||kind==='beam')&&(e.vulnerability&0x20))return false;
  if(kind==='sword'&&e.behavior==='guard'&&shieldBlocked(e,hero,box)) { sound(events,'blocked');return false; }
  e.hp-=e.kind==='dark_link'?(e.shieldSince===undefined?1:.5):damage;e.hit=0x30;
  if((e.otherAttr&0x80)===0&&!e.boss)e.recoil16=((box?.vx??hero.facing)>0?12:-12);
  if(e.boss)bossHit(e,side,events);
  recordHit(side,e,Math.sign(box?.vx)||Math.sign(e.x-hero.x)||hero.facing,box && box.y-box.height*.5);
  if(hero.strike==='down' && kind==='sword'){hero.vy=-2.3;hero.grounded=false;hero.attack=13;hero.swing++;}
  if(hero.strike==='up' && kind==='sword' && hero.vy<0)hero.vy=0;
  sound(events,'hit');
  if(e.hp<=0)dieEnemy(e,side,p,events);
  return true;
}
function drop(side,id,x,y,key=null) {
  side.items.push({id,x,y,key,dead:false,falling:true,vx:0,vy:-1,halfWidth:5,height:15});
}
function bossArenaBounds(room,boss){
  if(room.widthPx<512)return null;
  const origin=boss.originX??boss.x;
  if(origin<256)return null;
  return {left:256,right:512};
}
function hasUncollectedBossKey(side){
  return side.items.some(item=>item.id===8&&item.key?.endsWith(':key')&&!item.dead);
}
function updateBossLock(side,room){
  const aliveBoss=side.actors.find(a=>a.boss&&!a.dead);
  const pendingKey=hasUncollectedBossKey(side);
  if(!side.bossLock){
    if(aliveBoss){
      const bounds=bossArenaBounds(room,aliveBoss);
      if(bounds&&side.hero.x>=bounds.left+12&&side.hero.x<=bounds.right-12){
        side.bossLock={
          left:bounds.left,right:bounds.right,engagedAt:side.tick,
          requiresKey:!['thunderbird','dark_link'].includes(aliveBoss.kind),unlockedAt:null,
        };
        side.bossEngaged=true;
      }
    }else if(pendingKey&&room.widthPx>=512&&side.hero.x>=268&&side.hero.x<=500){
      side.bossLock={left:256,right:512,engagedAt:side.tick,requiresKey:true,unlockedAt:null};
      side.bossEngaged=true;
    }
    return;
  }
  if(side.bossLock.unlockedAt===null&&!aliveBoss&&(!side.bossLock.requiresKey||!pendingKey)){
    side.bossLock.unlockedAt=side.tick;
  }
}
function confineToBossArena(side){
  const lock=side.bossLock;
  if(!lock||lock.unlockedAt!==null)return;
  const h=side.hero;
  const minX=lock.left+h.halfWidth+2,maxX=lock.right-h.halfWidth-2;
  if(h.x<minX){h.x=minX;if(h.vx<0)h.vx=0;}
  else if(h.x>maxX){h.x=maxX;if(h.vx>0)h.vx=0;}
  for(const a of side.actors){
    if(!a.boss||a.dead)continue;
    const bMin=lock.left+a.halfWidth+4,bMax=lock.right-a.halfWidth-4;
    if(a.x<bMin){a.x=bMin;if((a.vx??0)<0)a.vx=0;if((a.vx16??0)<0)a.vx16=0;}
    else if(a.x>bMax){a.x=bMax;if((a.vx??0)>0)a.vx=0;if((a.vx16??0)>0)a.vx16=0;}
  }
}
export function enemyDropItems(group) {
  if (group === 2) return [17,12,17,12,12,17,12,17];
  return group ? [16,16,10,16,16,16,16,16] : [];
}
function dieEnemy(e,side,p,events){
  if(e.dead)return;
  recordDefeat(side,e);
  e.dead=true;
  gainXP(p,e.experience,events);
  if(e.boss){
    p.defeatedBosses[e.key]=true;
    if(e.kind==='dark_link'){
      side.shots=[];side.victory={ticks:0,x:e.x,y:e.y};side.hero.invincible=200;
    }
    else if(e.kind!=='thunderbird'){
      const dropX=side.bossLock?clamp(e.x,side.bossLock.left+16,side.bossLock.right-16):e.x;
      drop(side,8,dropX,e.y,e.key+':key');
    }
    events.push({type:'boss',name:e.kind},{type:'sound',name:'boss'});
  }else{
    if(e.kind==='giant_bot')for(const dx of [-18,0,18]){
      const child={...e,id:4,key:e.key+'/bot'+dx,x:e.x+dx,y:e.y-13,kind:'bot',behavior:'hop',
        hp:8,maxHp:8,halfWidth:6,height:12,dead:false,vy:-2.5,hit:8,experience:0,generated:true,
        spawnIndex:undefined,spawnHandled:undefined};
      side.actors.push(child);
    }
    p.kills++;
    const group=e.vulnerability>>>6;
    if(group){
      p.dropCounters??=[0,0,0,0];
      if(++p.dropCounters[group]>=6){
        p.dropCounters[group]=0;
        const drops=enemyDropItems(group);
        drop(side,drops[side.random[1+(e.id%8)]&7],e.x,e.y);
      }
    }
  }
}
function touchObjects(side,room,p,input,events) {
  const h=side.hero,attackBox=bladeBounds(h),table=family(side.group);
  const player=side.effects.fairy?h:linkBounds(h);
  const swingActive=h.attack>0 && hasBlade(h.frame);
  const doorway=side.openDoors.some(d=>Math.abs(h.x-d.x-8)<18 && Math.abs(h.y-d.y)<50);
  const talk=edge(input,side.previous,'b') || (edge(input,side.previous,'up') && !doorway);
  let spoken=false;
  for(const a of side.actors){
    if(a.dead)continue;
    if(a.hostile && a.hp<=0){dieEnemy(a,side,p,events);continue;}
    const near=Math.abs(h.x-a.x)<25 && Math.abs(h.y-a.y)<32;
    if(a.behavior==='npc'&&near&&talk&&!spoken){speak(a,side,p,events);spoken=true;side.spoke=true;continue;}
    if(a.kind==='fairy' && near){p.hp=p.maxHp;a.dead=true;sound(events,'heal');continue;}
    if(a.kind==='red_jar' || a.kind==='hidden_jar'){
      if(a.kind==='hidden_jar'&&swingActive&&overlap(attackBox,a)){
        const table=family(side.group);
        const r=side.random[1+(a.slot??0)%6]??0;
        if((table==='palaceB'||table==='great')&&(r&0x80)){
          const spawned=makeActor({id:25,x:a.x-8,y:a.y-a.height},a.index??0,side,room,p,{[25]:{width:16,height:32}});
          Object.assign(a,spawned,{key:a.key,hidden:false,hit:8,hp:table==='great'?48:24,maxHp:table==='great'?48:24});
        }else{
          a.kind='red_jar';a.id=1;a.hidden=false;a.hit=8;a.x+=3;
        }
        sound(events,'item');
      }else if(a.kind==='red_jar'&&near){
        takeItem(p,17,events);a.dead=true;p.collected[a.key]=true;
      }
      continue;
    }
    if(a.kind==='barrier'&&near&&p.clearedPalaces.length<6){h.x=a.x-22;h.vx=0;continue;}
    if((a.kind==='crystal_slot'||a.kind==='crystal') && near && side.palaceId>0 && side.palaceId<7
      && !p.clearedPalaces.includes(side.palaceId)) {
      p.clearedPalaces.push(side.palaceId);a.dead=true;
      gainXP(p,Math.max(0,Math.min(...levelChoices(p).map(o=>o.cost))-p.xp),events);
      events.push({type:'crystal',palace:side.palaceId},{type:'sound',name:'crystal'});
      continue;
    }
    if(!a.hostile||a.hidden||a.intangible)continue;
    const target=enemyBounds(a,table,side.palaceId);
    let bounced=false;
    if(swingActive && a.lastSwing!==h.swing && intersects(attackBox,target)){
      a.lastSwing=h.swing;bounced=hurtEnemy(a,rules.attack[p.attackLevel-1],side,p,events,'sword',attackBox);
    }else if(swingActive && a.lastSwing!==h.swing && a.kind==='geldarm' &&
      intersects(attackBox,{x:a.x,y:a.y,halfWidth:5,height:a.height})){
      a.lastSwing=h.swing;a.af=0;
      if(!bounceDownstab(h,events))sound(events,'blocked');
      bounced=true;
    }
    if(a.kind==='geldarm'&&a.af){
      const body={x:a.x,y:a.y,halfWidth:4,height:a.height-8};
      if(swingActive&&a.lastSwing!==h.swing&&intersects(attackBox,body)){
        a.af=0;a.waitTimer=0;a.geldarmDir=1;a.lastSwing=h.swing;
        if(!bounceDownstab(h,events))sound(events,'blocked');
        else bounced=true;
      }else if(intersects(player,body))harm(side,p,a,events);
    }
    if(!bounced&&!a.dead&&!a.hit&&intersects(player,target))harm(side,p,a,events);
    const spin=darkLinkSpinArea(a);
    if(spin&&darkLinkSpinHits(spin,player))harm(side,p,a,events);
    const shieldActive=!hasBlade(h.frame)&&!side.effects.fairy;
    const shield=shieldActive?shieldBounds(h):null;
    if(!a.dead&&a.kind==='moblin_small'&&!a.hit){
      const spear=spearBounds(a);
      const blockedByShield=shield&&a.facing!==h.facing&&intersects(shield,spear);
      if(blockedByShield&&!a.blockedState)recordShieldBlock(side,shield,spear);
      a.blockedState=blockedByShield?1:0;
      if(!blockedByShield&&intersects(player,spear))harm(side,p,a,events);
      continue;
    }
    const strike=meleeStrike(a);
    if(!strike)a.blockedState=0;
    else{
      if(!strike.unblockable&&shield&&a.facing!==h.facing&&intersects(shield,strike)){
        if(a.blockedState!==a.state81){
          a.blockedState=a.state81;
          recordShieldBlock(side,shield,strike);
          sound(events,'blocked');
        }
      }else if(intersects(player,strike)){
        harm(side,p,a,events);
      }
    }
  }
  for(const item of side.items) {
    if(item.dead)continue;
    if(item.falling){advanceBody(room,side,item);if(item.grounded)item.falling=false;}
    if(overlap(h,item)||(swingActive&&overlap(attackBox,item))){
      item.dead=true;if(item.key)p.collected[item.key]=true;takeItem(p,item.id,events,side.palaceId);
    }
  }
  if(swingActive){
    const probeY=h.strike==='up'?attackBox.y-attackBox.height:h.strike==='down'?attackBox.y+1:attackBox.y-3;
    if(breakBlockAt(side,room,p,attackBox.x,probeY,events)&&h.strike!=='forward')h.vy=0;
  }
}
function tickShots(side,room,p,events,visuals){
  const h=side.hero,table=family(side.group);
  for(const s of side.shots){
    s.age++;s.x+=s.vx;s.y+=s.vy;
    if(s.kind==='chain'){
      const anchor=side.actors.find(a=>a.key===s.anchor&&!a.dead);
      if(!anchor||s.age>90){s.dead=true;continue;}
      const length=s.age<36?18:s.age<58?18+(s.age-36)*1.7:Math.max(13,56-(s.age-58)*2.0);
      s.x=anchor.x+Math.cos(s.age/5)*length;s.y=anchor.y-23+Math.sin(s.age/5)*Math.min(20,length);
    }
    if(s.gravity||['ember','axe','drop'].includes(s.kind))s.vy+=s.gravityStep??0.0625;
    if(s.bubbleWave)s.vx=(s.age&16)?-0.25:0.25;
    if(s.reverseAt&&s.age===s.reverseAt){s.vx=-s.vx;s.facing=-s.facing;}
    if(s.boomerang){
      // PRG1 $9664: every odd tick decay vy16 ($0584) toward 0; during turnaround ($044C===0) curve back via $9662 ($FC/$04).
      s.vy16=s.vy16??Math.round(s.vy*16);
      if(side.tick&1){
        if(s.vy16<0)s.vy16++;
        else if(s.vy16>0)s.vy16--;
        s.vy=s.vy16/16;
      }
      if(s.boomerangTimer>0)s.boomerangTimer--;
      else if(s.boomerangTimer===0){
        s.vy16=s.boomerangPhase?4:-4;
        s.vy=s.vy16/16;
        const step=s.boomerangDir===0?-1:1;
        s.vx16=(s.vx16??Math.round(s.vx*16))+step;
        s.vx=s.vx16/16;
        s.facing=s.vx<0?-1:1;
        if((s.vx16&0x3f)===0x20)s.boomerangTimer=-1;
      }
      if(s.boomerangTimer<=0&&s.ownerKey){
        const owner=side.actors.find(a=>a.key===s.ownerKey&&!a.dead&&!a.despawned);
        if(owner&&intersects(s,enemyBounds(owner,table,side.palaceId))){s.dead=true;continue;}
      }
    }else if(s.kind==='boomerang'&&s.age===35)s.vx*=-1;
    const hitTile=s.kind!=='chain'&&s.kind!=='boomerang'&&blocked(room,side,s.x,s.y-2);
    if(s.x<side.cameraX-20||s.x>side.cameraX+276||s.y>room.heightPx+8||
       s.age>(s.kind==='sword'?18:s.kind==='slash'||s.kind==='club'?12:s.kind==='dark_link_wave'?60:150) || hitTile){
      // PRG4 $98F8: dripping column drop spawns a hopping Bot on floor impact.
      if(hitTile&&s.kind==='drop'&&side.actors.filter(a=>!a.dead&&!a.despawned&&a.kind!=='elevator'&&a.kind!=='locked_door').length<6){
        const genId='gen-'+(side.spawnSerial=(side.spawnSerial??0)+1);
        const bot=makeActor({id:4,x:Math.floor(s.x)-8,y:(Math.floor(s.y)&~15)-16},genId,side,room,p,visuals);
        bot.generated=true;bot.vy16=-0x20;bot.vy=-2;bot.vx16=h.x>=bot.x?16:-16;bot.vx=bot.vx16/16;
        side.actors.push(bot);
      }
      s.dead=true;continue;
    }
    if(s.owner==='hero'){
      for(const a of side.actors)if(a.hostile&&!a.hidden&&!a.intangible&&!a.dead&&intersects(s,enemyBounds(a,table,side.palaceId))){
        hurtEnemy(a,s.damage,side,p,events,s.kind==='sword'?'beam':s.kind,s);s.dead=true;break;
      }
    }else{
      const shield=!hasBlade(h.frame)&&!side.effects.fairy?shieldBounds(h):null;
      const frontal=s.vx===0||s.vx*h.facing<0;
      const unblockable=['chain','axe','bubble'].includes(s.kind);
      const magic=['magic','orb','ember','fire'].includes(s.kind);
      if(!unblockable&&shield&&frontal&&(!magic||side.effects.reflect)&&intersects(s,shield)){
        recordShieldBlock(side,shield,s);
        if(magic&&side.effects.reflect){s.owner='hero';s.kind='reflection';s.vx*=-1;s.damage=rules.attack[p.attackLevel-1]*2;s.facing*=-1;}
        else s.dead=true;
        sound(events,'blocked');
      }else if(intersects(s,linkBounds(h))){
        s.dead=true;harm(side,p,s,events);
      }
    }
  }
  side.shots=side.shots.filter(s=>!s.dead);
}
function blockEnemyAtLockedDoors(side,e,previousX){
  if(!e.hostile||e.dead||e.despawned||e.kind==='locked_door')return;
  for(const door of side.actors){
    if(door.kind!=='locked_door'||door.dead||e.y<=door.y-door.height||e.y-e.height>=door.y)continue;
    const direction=previousX<door.x?-1:1;
    const edge=door.x+direction*(door.halfWidth+e.halfWidth);
    if((e.x-edge)*direction>=0)continue;
    e.x=edge;
    e.wall=true;
    if(((e.vx16??0)*direction<0)||((e.vx??0)*direction<0)){
      e.vx16=-(e.vx16??0);
      e.vx=-(e.vx??0);
      if(e.facing)e.facing=direction;
    }
  }
}
function touchLockedDoors(side,p,previousX,events){
  if(side.effects.fairy)return;
  const h=side.hero;
  for(const door of side.actors){
    if(door.kind!=='locked_door'||door.dead||h.y<=door.y-door.height||h.y-h.height>=door.y)continue;
    const direction=previousX<door.x?-1:1;
    const edge=door.x+direction*(door.halfWidth+h.halfWidth);
    if((h.x-edge)*direction>=0)continue;
    const approaching=(h.x-previousX)*direction<0;
    if(approaching&&(p.inventory.magicKey||palaceKeyCount(p,side.palaceId)>0)){
      if(!p.inventory.magicKey)spendPalaceKey(p,side.palaceId);
      h.x=edge;h.vx=0;
      side.doorOpening={key:door.key,ticks:0};
      sound(events,'unlock');
      return;
    }else{
      h.x=edge;
      if(approaching)h.vx=0;
    }
  }
}
function stepHero(side,room,p,input,events){
  const h=side.hero, wasGrounded=h.grounded,oldY=h.y,oldX=h.x;
  const previousPose=h.frame;
  if(h.attack>0 && h.attack<=32 && h.strike==='forward' && !h.attackLow && (input.left || input.right || input.down || input.a || edge(input,side.previous,'b')))h.attack=0;
  if(h.invincible)h.invincible--; if(h.attack)h.attack--;if(h.recoil)h.recoil--;
  const dir=Number(!!input.right)-Number(!!input.left);
  const lowRoof=h.height<27 && (blocked(room,side,h.x-5,h.y-26)||blocked(room,side,h.x+5,h.y-26));
  h.crouch=Boolean((input.down||lowRoof) && h.grounded && !side.effects.fairy);
  if(!h.recoil){
    if(h.attack && h.strike==='forward')h.crouch=Boolean(h.attackLow);
    h.height=h.crouch?17:27;
    if(dir&&!h.attack)h.facing=dir;
    const target=h.crouch?0:dir*movement.walk;
    h.vx=approach(h.vx,target,dir?movement.acceleration:movement.friction);
    if(side.effects.fairy){
      h.height=13;h.crouch=false;h.vy=approach(h.vy,(Number(!!input.down)-Number(!!input.up||!!input.a))*1.55,0.18);
    } else if(edge(input,side.previous,'a')&&h.grounded){
      h.vy=-(side.effects.jump?movement.highJump:movement.jump);h.grounded=false;h.jumpHeld=true;sound(events,'jump');
    }
  }
  if(!input.a)h.jumpHeld=false;
  if(h.strike!=='forward' && (h.grounded || !input[h.strike] || (h.strike==='up' && h.vy>=0)))h.attack=0;
  if(!h.attack)h.strike=(!h.grounded && input.down && p.techniques.downstab)?'down':
    (!h.grounded&&h.vy<0&&input.up&&p.techniques.upstab)?'up':'forward';
  const nearTalker=isTown(side)&&side.actors.some(e=>!e.dead&&e.behavior==='npc'&&Math.abs(e.x-h.x)<25&&Math.abs(e.y-h.y)<32);
  if(!side.effects.fairy&&!nearTalker){
    if(edge(input,side.previous,'b') || (h.strike!=='forward' && h.attack===0))beginAttack(side);
  }
  const gravity=side.effects.fairy?0:(h.jumpHeld&&h.vy<0?movement.riseGravity:movement.gravity);
  // PRG7 $E1E6: Upstab and Downstab break breakable blocks with the Handy Glove before landing/bonking cancels them.
  if(h.attack && h.strike==='down' && h.vy>=0 && breakBlockAt(side,room,p,h.x,h.y+4,events)){
    h.vy=0;h.grounded=false;
  }else if(h.attack && h.strike==='up' && h.vy<0 && breakBlockAt(side,room,p,h.x,h.y-36,events)){
    h.vy=0;
  }
  advanceBody(room,side,h,gravity);
  if(h.grounded && h.strike==='down' && breakBlockAt(side,room,p,h.x,h.y+1,events)){
    h.grounded=false;h.vy=0;
  }
  touchLockedDoors(side,p,oldX,events);
  if(side.doorOpening)return;
  if(h.vy>=0)for(const a of side.actors){
    if(a.kind!=='elevator'||a.dead||Math.abs(a.x-h.x)>17)continue;
    const top=a.y-8;
    if(oldY<=top+1 && h.y>=top){h.y=top;h.vy=0;h.grounded=true;}
  }
  if(!wasGrounded&&h.grounded)h.jumpHeld=false;
  if(h.grounded && Math.abs(h.vx)>0.15)h.walkCycle+=Math.abs(h.vx)*0.14;
  if(h.grounded && h.strike!=='forward'){h.attack=0;h.strike='forward';}
  h.frame=bodyPose(h);
  if(h.attack && hasBlade(h.frame) && (!hasBlade(previousPose)||h.bladeSwing!==h.swing)){h.bladeSwing=h.swing;extendSword(side,p,events);}
  const index=tileAt(room,h.x,h.y+1),gid=(room.data??room.layers[0].data)[index];
  if(room.hazards?.water>1 && gid===room.hazards.water && !side.effects.fairy)killHero(side,events);
  if(room.hazards?.crumbling>1&&gid===room.hazards.crumbling&&!side.broken[index]&&h.grounded)
    side.timers[index]??=side.tick+20;
  for(const [tile,end] of Object.entries(side.timers))if(side.tick>=end){
    // A falling bridge slab retains its start time in the saved room state.
    side.broken[tile]=stoneBridgeLayout(room,side)?.tiles.has(Number(tile))?side.tick:true;
    delete side.timers[tile];
  }
}
export function stepSide(side,room,profile,input={},visuals) {
  side.dark=isDarkRoom(room,profile);
  if(side.dead||side.transition)return [];
  if(side.doorOpening){
    const opening=side.doorOpening;
    if(++opening.ticks>=doorOpeningTicks){
      const door=side.actors.find(a=>a.key===opening.key);
      if(door){door.dead=true;door.openedAt=side.tick;profile.collected[door.key]=true;}
      delete side.doorOpening;
    }
    side.previous={...input};
    return [];
  }
  const events=[];
  // Nine-byte shift register from PRG7 $C185–$C1A0.
  let carry=(side.random[0]^side.random[1])&2?128:0;
  for(let i=0;i<9;i++){const v=side.random[i];side.random[i]=(v>>>1)|carry;carry=(v&1)<<7;}
  profile.randomState=side.random;
  side.spoke=false;
  if(isTown(side))prepareTownRoom(side,room,profile);
  side.tick++;side.flash=Math.max(0,side.flash-1);
  if(side.heldItem){
    if(--side.heldItem.ticks<=0)delete side.heldItem;
    side.previous={...input};return events;
  }
  if(side.victory){
    const v=side.victory,h=side.hero;v.ticks++;h.attack=0;h.invincible=0;
    if(v.ticks>30 && v.ticks<99){h.x+=clamp(v.x-h.x,-0.9,0.9);h.facing=v.x<h.x?-1:1;h.frame=Math.floor(v.ticks/8)%3;}
    if(v.ticks>=99){
      h.frame=linkPose.lift;side.reward={kind:'triforce',x:h.x,y:h.y-34};profile.inventory.triforce=true;
      if(v.ticks===99){events.push({type:'pickup',key:'triforce'});sound(events,'crystal');}
    }
    if(v.ticks===150){side.transition=true;events.push({type:'ending'});}
    return events;
  }
  if(side.ride){
    const {direction,liftKey,stopY}=side.ride;
    const lift=side.actors.find(a=>a.key===liftKey);
    if(lift){
      const descending=direction==='down';
      lift.y+=descending?1.5:-1.5;
      if(stopY!==undefined){
        lift.y=descending?Math.min(lift.y,stopY):Math.max(lift.y,stopY);
        if(lift.y===stopY)side.ride=null;
      }
      side.hero.y=lift.y-8;
      if(stopY===undefined && (side.hero.y<14 || side.hero.y>room.heightPx+14)){
        if(!useExit(side,room,events,direction,{viaLift:true})){
          side.ride=null;
          side.hero.y=spawnFeet(room,side,side.hero.x,room.heightPx-32);
          recoverSpawn(side,room);
        }
      }
      side.previous={...input};return events;
    }
    side.ride=null;
  }
  stepHero(side,room,profile,input,events);
  confineToBossArena(side);
  if(!side.dead&&!side.doorOpening){
    const currentCount=side.actors.length;
    for(let i=0;i<currentCount;i++){
      const actor=side.actors[i],oldX=actor.x;
      updateActor(actor,side,room,profile,visuals,events);
      blockEnemyAtLockedDoors(side,actor,oldX);
    }
    syncSpawns(side,room,profile,visuals,false);
    if(!side.bossEngaged)side.bossEngaged=side.actors.some(e=>e.boss&&!e.dead&&Math.abs(e.x-side.hero.x)<150);
    touchObjects(side,room,profile,input,events);
    updateBossLock(side,room);
    confineToBossArena(side);
    if(events.some(e=>e.type==='pickup'||e.type==='learned'))side.dark=isDarkRoom(room,profile);
    else{
      tickShots(side,room,profile,events,visuals);
      if(!side.dead)changeRoom(side,room,input,events);
    }
  }
  const freeCameraX=clamp(side.hero.x-128,0,Math.max(0,room.widthPx-256));
  if(side.bossLock&&side.bossLock.unlockedAt===null){
    side.cameraX=approach(side.cameraX,side.bossLock.left,3.5);
  }else if(side.bossLock&&side.bossLock.unlockedAt!==null){
    side.cameraX=approach(side.cameraX,freeCameraX,4);
    if(Math.abs(side.cameraX-freeCameraX)<0.5&&side.tick-side.bossLock.unlockedAt>=26){
      delete side.bossLock;
    }
  }else{
    side.cameraX=freeCameraX;
  }
  side.previous={...input};
  return events;
}
