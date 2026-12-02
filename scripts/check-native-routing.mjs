import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createProfile, createSide, recoverSpawn, stepSide } from '../src/native/side.js';
import { touches } from '../src/native/side-physics.js';
import { createTravel, readLocations, returnToMap, stepWorld, terrainAt, isPalaceSealed } from '../src/native/world.js';
import { keyDisplay, palaceKeyCount, takeItem } from '../src/native/progression.js';
import { Adventure } from '../src/native/adventure.js';
import {doorLockPose,doorOpeningTicks,doorProgress} from '../src/native/door-opening.js';
import { normalizeRoom } from '../public/game-art/tiled.js';

const width=32;
const room={group:'cave',slot:0,width,height:13,widthPx:width*16,heightPx:208,
  data:Array(width*13).fill(0),solid:Array(width*12).fill(0).concat(Array(width).fill(1)),
  exits:[252,17,30,49],actors:[],items:[],doors:[]};
function runExit(dir,x){
  const profile=createProfile('QA'),side=createSide(room,{x},profile);
  side.entryLock=0;
  Object.assign(side.hero,{x,y:192});
  return stepSide(side,room,profile,{[dir]:true}).find(e=>e.type==='exit');
}
assert.deepEqual(runExit('right',508),{type:'exit',direction:'right',target:4,page:1});
assert.deepEqual(runExit('left',4),{type:'exit',direction:'left',target:null,page:0});

// Elevator transitions use the vertical entry even when the shaft is on another page.
const p=createProfile('QA');
const s=createSide(room,{x:384},p);
s.actors.push({key:'lift',kind:'elevator',x:384,y:250});
s.ride={direction:'down',liftKey:'lift'};
assert.deepEqual(stepSide(s,room,p,{}).find(e=>e.type==='exit'),
  {type:'exit',direction:'down',target:4,page:1,viaLift:true});

const makeLocation=(slot,entrance,x,world=0)=>({slot,entrance,x,y:1,world});
const map={width:16,height:3,terrain:Array(48).fill(2),locations:[
  makeLocation(6,0,3),makeLocation(7,1,7),makeLocation(8,0,11,4)
]};
const maps={cave:map};
let w=createTravel('cave',7,1);
returnToMap(w,maps,'left',{areaSlot:7},0);
assert.deepEqual([w.x,w.y],[3,1]);
w=createTravel('cave',7,1);
returnToMap(w,maps,'right',{areaSlot:7},2);
assert.deepEqual([w.x,w.y],[7,1]);
w=createTravel('cave',7,1);
returnToMap(w,maps,'left',{areaSlot:7});
assert.deepEqual([w.x,w.y],[7,1]);

// A town entrance adjacent to another point of interest in the table can
// share its numeric base. That is not sufficient to send the player there.
map.locations=[makeLocation(44,0,3,4),makeLocation(45,1,7,4)];
map.terrain[16+7]=1;
w=createTravel('cave',7,1);
returnToMap(w,maps,'left',{areaSlot:45},0);
assert.deepEqual([w.x,w.y],[7,1]);

// An upward approach enters on the right, so retreating right goes south.
map.locations=[{...makeLocation(1,0,7),through:true}];
w=createTravel('cave',7,1);
w.facing='up';
returnToMap(w,maps,'right',{areaSlot:1},0);
assert.deepEqual([w.x,w.y],[7,2]);

// Hammer clears ordinary forest to grass, with the hidden town taking priority.
{
  const region='east-hyrule';
  const toolMap={width:2,height:1,terrain:[6,7],locations:[]};
  const toolMaps={[region]:toolMap};
  const profile=createProfile('QA');
  const useTool=()=>{
    const travel=createTravel(region,0,0);travel.facing='right';
    stepWorld(travel,toolMaps,{},profile,{b:true});
    return terrainAt(travel,toolMap,1,0);
  };
  assert.equal(useTool(),6);
  profile.inventory.hammer=true;
  assert.equal(useTool(),5);
  toolMap.locations=[{x:1,y:0,reveal:'hammer'}];
  assert.equal(useTool(),0);
  toolMap.locations=[];toolMap.terrain[1]=15;
  assert.equal(useTool(),4);
}

// PRG7 $DF99/$DF9F: New Kasuto (slot 49) is hidden in East Hyrule forest at (61, 51) and revealed with the Hammer.
{
  const eastRaw=JSON.parse(fs.readFileSync(new URL('../public/game-art/world/east-hyrule.tmj',import.meta.url)));
  const eastMap={
    width:eastRaw.width,height:eastRaw.height,
    terrain:eastRaw.layers.find(l=>l.type==='tilelayer').data,
    locations:readLocations(eastRaw),
    terrainRules:Object.fromEntries(Array.from({length:16},(_,id)=>[id,{walkable:id<11,requires:id===13?'boots':''}])),
  };
  const kasuto=eastMap.locations.find(l=>l.slot===49);
  assert.ok(kasuto,'East Hyrule includes New Kasuto (slot 49)');
  assert.equal(kasuto.x,61,'New Kasuto X matches NES $DF9F (61)');
  assert.equal(kasuto.y,51,'New Kasuto Y matches NES $DF99 (51)');
  assert.equal(kasuto.reveal,'hammer');
  assert.equal(terrainAt(createTravel('east-hyrule',60,51),eastMap,61,51),6,'New Kasuto starts hidden under forest terrain (6)');

  const profile=createProfile('QA');
  profile.inventory.hammer=true;
  const travel=createTravel('east-hyrule',60,51);
  travel.facing='right';
  const manifest={wave:{terrain:[]}};
  const revealed=stepWorld(travel,{'east-hyrule':eastMap},manifest,profile,{b:true});
  assert.equal(revealed?.type,'travel');
  assert.equal(terrainAt(travel,eastMap,61,51),0,'Hammering (61, 51) reveals New Kasuto as a town tile (0)');
  travel.walk={dx:1,dy:0,t:15,duration:16};
  const entered=stepWorld(travel,{'east-hyrule':eastMap},manifest,profile,{});
  assert.equal(entered?.type,'enter');
  assert.equal(entered.to.townId,6,'Entering (61, 51) leads to New Kasuto (townId 6)');
  assert.equal(entered.to.slot,18,'New Kasuto entrance opens room 18');

  // Legacy saves that already hammered (61, 51) into grass (5) before the coordinate fix upgrade to town (0).
  const legacyTravel=createTravel('east-hyrule',60,51);
  legacyTravel.modified['east-hyrule/61/51']=5;
  stepWorld(legacyTravel,{'east-hyrule':eastMap},manifest,profile,{});
  assert.equal(terrainAt(legacyTravel,eastMap,61,51),0,'Legacy chopped grass at (61, 51) upgrades to New Kasuto town tile (0)');
}

const questProfile=createProfile('QA');
takeItem(questProfile,21,[]);
assert.equal(questProfile.inventory.medicine,true);
assert.equal(questProfile.inventory.child,undefined);
takeItem(questProfile,19,[]);
assert.equal(questProfile.inventory.child,true);

const oldProfile=createProfile('QA');
delete oldProfile.questPickupVersion;
oldProfile.inventory.child=true;
oldProfile.collected['cave/0/0/1:item:0']=true;
const adventure=new Adventure({hasRoom:()=>true,room:async()=>({items:[{id:21}]})});
await adventure.restoreQuestPickups(oldProfile);
assert.equal(oldProfile.inventory.medicine,true);
assert.equal(oldProfile.inventory.child,false);

const house={...room,group:'towns',slot:51,data:[...room.data],exits:[0,8,0,0]};
house.data[11*width+16]=77;
function houseInput(x){
  const profile=createProfile('QA'),side=createSide(house,{x},profile);
  side.entryLock=0;
  Object.assign(side.hero,{x,y:192});
  return stepSide(side,house,profile,{down:true}).find(e=>e.type==='exit');
}
assert.equal(houseInput(120),undefined);
assert.equal(houseInput(264)?.target,2);

// NES B1_879B / B2_879B: A cleared palace stays enterable until its palace treasure is also collected.
{
  const palaceProfile=createProfile('QA');
  palaceProfile.clearedPalaces.push(1);
  const palaceMap={width:16,height:3,terrain:Array(48).fill(2),locations:[{slot:52,entrance:0,x:5,y:1,world:3,map:0}]};
  const palaceMaps={'west-hyrule':palaceMap};
  const manifest={terrainRules:{2:{walkable:true}},wave:{terrain:[]}};
  assert.equal(isPalaceSealed(palaceProfile,1),false);
  const w1=createTravel('west-hyrule',4,1);
  w1.walk={dx:1,dy:0,t:0,duration:1};
  const ev1=stepWorld(w1,palaceMaps,manifest,palaceProfile,{});
  assert.equal(ev1?.type,'enter','Palace 1 remains enterable after crystal placement if Candle is not yet collected');
  palaceProfile.inventory.candle=true;
  assert.equal(isPalaceSealed(palaceProfile,1),true);
  const w2=createTravel('west-hyrule',4,1);
  w2.walk={dx:1,dy:0,t:0,duration:1};
  const ev2=stepWorld(w2,palaceMaps,manifest,palaceProfile,{});
  assert.equal(ev2?.type,'notice','Palace 1 seals into stone once both crystal and Candle are obtained');
}

// PRG7 $E1E6 & $E65E: Downstab/Upstab break blocks with Handy Glove and Downstab pogo-bounces off armored enemies.
{
  const brickGid=77;
  const brRoom={...room,data:[...room.data],solid:[...room.solid],hazards:{breakable:brickGid}};
  // Place a breakable floor brick at row 12 col 10 (x=160..176, y=192..208) and a ceiling brick at row 6 col 10 (y=96..112).
  const floorIdx=12*width+10, ceilIdx=6*width+10;
  brRoom.data[floorIdx]=brickGid; brRoom.solid[floorIdx]=1;
  brRoom.data[ceilIdx]=brickGid; brRoom.solid[ceilIdx]=1;

  // Without Handy Glove, Downstab must NOT break the brick.
  const pNoGlove=createProfile('QA');
  pNoGlove.techniques.downstab=true;
  const sNo=createSide(brRoom,{x:168},pNoGlove);
  Object.assign(sNo.hero,{x:168,y:186,vy:2,grounded:false,strike:'down',attack:13});
  stepSide(sNo,brRoom,pNoGlove,{down:true});
  assert.equal(Boolean(sNo.broken[floorIdx]),false,'Downstab does not break bricks without Handy Glove');

  // With Handy Glove, Downstab breaks the brick beneath Link and keeps Link falling (vy=0, grounded=false).
  const pGlove=createProfile('QA');
  pGlove.inventory.glove=true; pGlove.techniques.downstab=true; pGlove.techniques.upstab=true;
  const sDown=createSide(brRoom,{x:168},pGlove);
  Object.assign(sDown.hero,{x:168,y:189,vy:2,grounded:false,strike:'down',attack:13});
  stepSide(sDown,brRoom,pGlove,{down:true});
  assert.equal(sDown.broken[floorIdx],true,'Downstab breaks breakable floor brick with Handy Glove');
  assert.equal(sDown.hero.grounded,false,'Link does not get stuck grounded after breaking floor brick with Downstab');

  // With Handy Glove, Upstab breaks the ceiling brick above Link and zeroes upward velocity.
  const sUp=createSide(brRoom,{x:168},pGlove);
  Object.assign(sUp.hero,{x:168,y:146,vy:-3,grounded:false,strike:'up',attack:13});
  stepSide(sUp,brRoom,pGlove,{up:true});
  assert.equal(sUp.broken[ceilIdx],true,'Upstab breaks breakable ceiling brick with Handy Glove');

  // Downstab pogo-bounces off an armored/melee-immune enemy (e.g. Bubble / Tektite) without hurting Link.
  const pBounce=createProfile('QA');
  pBounce.techniques.downstab=true;
  const bRoom={...room,group:'east-hyrule',solid:Array(width*10).fill(0).concat(Array(width*3).fill(1))};
  const sB=createSide(bRoom,{group:'east-hyrule',x:168},pBounce);
  sB.actors=[{id:20,key:'tek',kind:'tektite',behavior:'hop',x:168,y:160,height:16,halfWidth:8,feetOffset:16,hp:10,maxHp:10,
    vulnerability:0,experience:0,facing:-1,hostile:true,vulnerable:true,dead:false,hidden:false,intangible:false,hit:0}];
  const startHp=pBounce.hp;
  Object.assign(sB.hero,{x:168,y:134,vy:2,grounded:false,strike:'down',attack:13,frame:9});
  stepSide(sB,bRoom,pBounce,{down:true});
  assert.ok(sB.hero.vy<0,'Downstab bounces Link upward off melee-immune Tektite');
  assert.equal(pBounce.hp,startHp,'Link takes no contact damage on Downstab bounce');
}

// Per-palace key tracking, HUD key display ('-' on overworld / non-palace), and enemies blocked by locked doors.
{
  const kp=createProfile('QA');
  assert.equal(keyDisplay({mode:'world',profile:kp}),'-');
  assert.equal(keyDisplay({mode:'side',context:{palaceId:0},profile:kp}),'-');
  assert.equal(keyDisplay({mode:'side',context:{palaceId:1},profile:kp}),'0');
  takeItem(kp,8,[],1);
  takeItem(kp,8,[],1);
  takeItem(kp,8,[],2);
  assert.equal(palaceKeyCount(kp,1),2);
  assert.equal(palaceKeyCount(kp,2),1);
  assert.equal(palaceKeyCount(kp,3),0);
  assert.equal(keyDisplay({mode:'world',profile:kp}),'-');
  assert.equal(keyDisplay({mode:'side',context:{palaceId:1},profile:kp}),'2');
  assert.equal(keyDisplay({mode:'side',context:{palaceId:2},profile:kp}),'1');

  const pRoom={...room,group:'palaces-1-2-5',slot:5,
    solid:Array(width*11).fill(0).concat(Array(width*2).fill(1))};
  const ps=createSide(pRoom,{group:'palaces-1-2-5',slot:5,palaceId:1,x:240},kp);
  const door=ps.actors.find(a=>a.kind==='locked_door');
  assert.ok(door,'Palace 1 Room 5 has a locked door');
  // Add both a ground enemy (iron_knuckle) and a flying enemy (bubble) on the right side of the locked door moving left.
  const knight={id:24,key:'test-knight',kind:'iron_knuckle',behavior:'knight',x:door.x+24,y:176,originX:door.x+24,originY:176,
    height:32,halfWidth:6,feetOffset:32,hp:24,maxHp:24,vulnerability:0,experience:50,facing:-1,otherAttr:0,
    vx:-1,vx16:-16,vy:0,vy16:0,hostile:true,vulnerable:true,dead:false,hidden:false,intangible:false,hit:0,age:0};
  const bubble={id:6,key:'test-bubble',kind:'bubble',behavior:'bounce',x:door.x+20,y:160,originX:door.x+20,originY:160,
    height:16,halfWidth:7,feetOffset:16,hp:255,maxHp:255,vulnerability:0,experience:0,facing:-1,otherAttr:0,
    vx:-1,vx16:-16,vy:0,vy16:0,hostile:true,vulnerable:true,dead:false,hidden:false,intangible:false,hit:0,age:0};
  ps.actors.push(knight,bubble);
  for(let i=0;i<30;i++)stepSide(ps,pRoom,kp,{});
  assert.ok(knight.x>=door.x+door.halfWidth+knight.halfWidth,'Ground enemy cannot pass through an active locked door');
  assert.ok(bubble.x>=door.x+door.halfWidth+bubble.halfWidth,'Flying enemy cannot pass through an active locked door');
  // Link walks right into the locked door in Palace 1 and spends 1 Palace 1 key.
  ps.hero.x=door.x-door.halfWidth-ps.hero.halfWidth-2;
  ps.hero.y=176;
  let unlockSounds=0;
  for(let i=0;i<10&&!ps.doorOpening;i++)unlockSounds+=stepSide(ps,pRoom,kp,{right:true})
    .filter(e=>e.type==='sound'&&e.name==='unlock').length;
  assert.equal(unlockSounds,1,'The opening plays the lock sound once');
  assert.deepEqual(ps.doorOpening,{key:door.key,ticks:0});
  assert.equal(palaceKeyCount(kp,1),1,'Unlocking consumes only current palace key');
  assert.equal(palaceKeyCount(kp,2),1,'Other palace key count is unaffected');
  const gameplay=()=>({tick:ps.tick,hero:ps.hero,knight,bubble,shots:ps.shots,random:ps.random});
  const frozen=structuredClone(gameplay());
  for(let i=1;i<doorOpeningTicks;i++){
    assert.deepEqual(stepSide(ps,pRoom,kp,{right:true,b:true}),[]);
    assert.equal(door.dead,false,'The door stays solid during the opening');
  }
  assert.deepEqual(gameplay(),frozen,'Only the opening animation advances');
  stepSide(ps,pRoom,kp,{right:true,b:true});
  assert.deepEqual(gameplay(),frozen);
  assert.equal(ps.doorOpening,undefined);
  assert.equal(door.dead,true,'The door opens after one second');
  assert.equal(kp.collected[door.key],true,'The opened door is persisted');
  assert.equal(doorLockPose(.72).opacity,1,'The lock is opaque until it settles');
  const opacity=()=>doorLockPose(doorProgress(ps,door)).opacity;
  const opacityAtOpening=opacity();
  assert.ok(opacityAtOpening>0&&opacityAtOpening<1,'The fallen lock is still fading when the door opens');
  stepSide(ps,pRoom,kp,{right:true});
  assert.ok(ps.hero.x>frozen.hero.x,'Movement resumes on the next tick');
  assert.ok(opacity()<opacityAtOpening,'The fade continues after movement resumes');
  assert.equal(doorLockPose(doorProgress({tick:door.openedAt+30},door)).opacity,0);
  assert.equal(doorLockPose(doorProgress(ps,{dead:true})).opacity,0,'Previously opened doors have no fallen lock');
}

// PRG7 B7_E19E -> B7_C6EF -> B0_8FB7 -> B7_CF4C: Palace drop pits route via exits[page],
// preserve horizontal column on arrival, spawn airborne at y=32, and keep ROM elevator detection exact.
{
  const catalog=JSON.parse(fs.readFileSync(new URL('../public/game-art/catalog.json',import.meta.url)));
  const loadRoom=(style,slot)=>normalizeRoom(JSON.parse(fs.readFileSync(new URL('../public'+catalog.rooms[style][slot],import.meta.url))));
  const fallThrough=(room,entry,x,fairy=false)=>{
    const profile=createProfile('QA');
    const side=createSide(room,{...entry,x},profile);
    side.entryLock=0;
    if(fairy)side.effects.fairy=true;
    Object.assign(side.hero,{x,y:room.heightPx+25,vx:0,vy:1,grounded:false});
    return {side,events:stepSide(side,room,profile,{})};
  };

  // 1. Great Palace boss-route drop pits: S45 -> S48 -> S49 -> S52 -> S53 (Thunderbird) -> S54 (Dark Link).
  const gp45=loadRoom('palace-7',45), gp48=loadRoom('palace-7',48);
  const gp49=loadRoom('palace-7',49), gp52=loadRoom('palace-7',52);
  const gp53=loadRoom('palace-7',53), gp54=loadRoom('palace-7',54);
  for(const x of [584,600]){
    const {side,events}=fallThrough(gp45,{group:'great-palace',slot:45,palaceId:7},x);
    assert.equal(side.dead,false,`Great Palace S45 pit at x=${x} does not kill Link`);
    assert.deepEqual(events.find(e=>e.type==='exit'),{type:'exit',direction:'down',target:48,page:2,x});
  }
  const land48=createSide(gp48,{group:'great-palace',slot:48,palaceId:7,page:2,fromAbove:true,x:584},createProfile('QA'));
  assert.deepEqual([land48.hero.x,land48.hero.y,land48.hero.grounded],[584,32,false],
    'Landing in Great Palace S48 preserves column x=584 and starts airborne at y=32');
  assert.equal(gp48.exits[3]>>>2,49,'S48 right exit leads to S49');

  const drop49=fallThrough(gp49,{group:'great-palace',slot:49,palaceId:7},616);
  assert.equal(drop49.side.dead,false,'Great Palace S49 pit at x=616 does not kill Link');
  assert.deepEqual(drop49.events.find(e=>e.type==='exit'),{type:'exit',direction:'down',target:52,page:2,x:616});
  const land52=createSide(gp52,{group:'great-palace',slot:52,palaceId:7,page:2,fromAbove:true,x:616},createProfile('QA'));
  assert.deepEqual([land52.hero.x,land52.hero.y,land52.hero.grounded],[616,32,false],
    'Landing in Great Palace S52 preserves column x=616 and starts airborne at y=32');
  assert.equal(gp52.exits[3]>>>2,53,'S52 right exit leads to S53');
  assert.equal(gp53.exits[3]>>>2,54,'S53 right exit leads to S54');
  assert.ok(gp53.actors.some(a=>a.id===34),'S53 holds Thunderbird');
  assert.ok(gp54.actors.some(a=>a.id===35),'S54 holds Dark Link');

  // 2. All other page-2 and page-1 palace drop pits.
  const gp11=loadRoom('palace-7',11), gp41=loadRoom('palace-7',41);
  assert.deepEqual(fallThrough(gp11,{group:'great-palace',slot:11,palaceId:7},616).events.find(e=>e.type==='exit'),
    {type:'exit',direction:'down',target:36,page:2,x:616});
  assert.deepEqual(fallThrough(gp41,{group:'great-palace',slot:41,palaceId:7},616).events.find(e=>e.type==='exit'),
    {type:'exit',direction:'down',target:45,page:2,x:616});
  const land45=createSide(gp45,{group:'great-palace',slot:45,palaceId:7,page:2,fromAbove:true,x:616},createProfile('QA'));
  assert.deepEqual([land45.hero.x,land45.hero.y,land45.hero.grounded],[616,32,false],
    'Landing in Great Palace S45 from S41 spawns cleanly in the upper shaft');

  const p6_43=loadRoom('palace-6',43), p6_40=loadRoom('palace-6',40);
  assert.deepEqual(fallThrough(p6_43,{group:'palaces-3-4-6',slot:43,palaceId:6},664).events.find(e=>e.type==='exit'),
    {type:'exit',direction:'down',target:47,page:2,x:664});
  const p6_40Side=createSide(p6_40,{group:'palaces-3-4-6',slot:40,palaceId:6},createProfile('QA'));
  assert.equal(p6_40Side.actors.filter(a=>a.kind==='elevator').length,0,'Palace 6 S40 drop pit does not spawn a fake elevator');
  assert.deepEqual(fallThrough(p6_40,{group:'palaces-3-4-6',slot:40,palaceId:6},328).events.find(e=>e.type==='exit'),
    {type:'exit',direction:'down',target:45,page:1,x:328});

  // 3. No fake lava-pit elevators in Great Palace S42.
  const gp42=loadRoom('palace-7',42);
  const gp42Lifts=createSide(gp42,{group:'great-palace',slot:42,palaceId:7},createProfile('QA')).actors.filter(a=>a.kind==='elevator');
  assert.equal(gp42Lifts.length,1,'Great Palace S42 spawns only the real shaft elevator');
  assert.equal(gp42Lifts[0].x,640);

  // 4. Pit death rules preserved for non-palace rooms, outer pages, and lava columns.
  const nonPalace=fallThrough(room,{group:'cave',palaceId:0},384);
  assert.equal(nonPalace.side.dead,true,'Non-palace pit fall kills Link even when exits[1] is set');
  assert.ok(nonPalace.events.some(e=>e.type==='death'));

  const outerPage=fallThrough(gp45,{group:'great-palace',slot:45,palaceId:7},16);
  assert.equal(outerPage.side.dead,true,'Outer page 0 pit fall kills Link instead of taking exits[0]');
  assert.ok(outerPage.events.some(e=>e.type==='death'));

  const outerPageRight=fallThrough(gp45,{group:'great-palace',slot:45,palaceId:7},776);
  assert.equal(outerPageRight.side.dead,true,'Outer page 3 pit fall kills Link instead of taking exits[3]');
  assert.ok(outerPageRight.events.some(e=>e.type==='death'));

  const lavaColS49=fallThrough(gp49,{group:'great-palace',slot:49,palaceId:7},168,true);
  assert.equal(lavaColS49.side.dead,true,'Lava column fall in S49 kills Link');
  assert.ok(lavaColS49.events.some(e=>e.type==='death'));

  const lavaColS42=fallThrough(gp42,{group:'great-palace',slot:42,palaceId:7},520,true);
  assert.equal(lavaColS42.side.dead,true,'Lava column fall on interior page 2 of S42 kills Link instead of taking exits[2]');
  assert.ok(lavaColS42.events.some(e=>e.type==='death'));
}

// PRG7 B7_CC47..B7_CC57: Overworld random encounters spawn centered on the entry page ($70+8=120)
// on dry solid ground, and recoverSpawn rescues grounded pit/lava spawns while leaving airborne drops intact.
{
  const catalog=JSON.parse(fs.readFileSync(new URL('../public/game-art/catalog.json',import.meta.url)));
  const worldManifest=JSON.parse(fs.readFileSync(new URL('../public/game-art/world/world.json',import.meta.url)));
  const loadRoom=(region,slot)=>normalizeRoom(JSON.parse(fs.readFileSync(new URL('../public'+catalog.rooms[region][slot],import.meta.url))));
  for(const region of ['west-hyrule','death-mountain','east-hyrule','maze-island']){
    for(const [index,code] of worldManifest.encounters[region].rooms.entries()){
      const slot=code&63, page=code>>6;
      const encRoom=loadRoom(region,slot);
      const profile=createProfile('QA');
      const side=createSide(encRoom,{group:region,slot,page,areaSlot:-1,townId:0,palaceId:0},profile);
      side.entryLock=0;
      const h=side.hero;
      assert.equal(h.grounded,true,`${region} encounter ${index} (S${slot}) starts grounded`);
      assert.equal(touches(encRoom,side,h,h.x,h.y),false,`${region} encounter ${index} (S${slot}) spawns unobstructed`);
      assert.equal(touches(encRoom,side,h,h.x,h.y+1),true,`${region} encounter ${index} (S${slot}) spawns on solid floor`);
      const belowIdx=Math.floor((h.y+1)/16)*encRoom.width+Math.floor(h.x/16);
      if(encRoom.hazards?.water>1){
        assert.notEqual(encRoom.data[belowIdx],encRoom.hazards.water,`${region} encounter ${index} (S${slot}) avoids water/lava`);
      }
      for(let i=0;i<30;i++)stepSide(side,encRoom,profile,{});
      assert.equal(side.dead,false,`${region} encounter ${index} (S${slot}) survives 30 idle ticks`);
    }
  }

  for(const slot of [59,60]){
    const lavaRoom=loadRoom('east-hyrule',slot);
    const p=createProfile('QA');
    const s=createSide(lavaRoom,{group:'east-hyrule',slot,page:1,areaSlot:-1,townId:0,palaceId:0},p);
    assert.deepEqual([s.hero.x,s.hero.y],[376,128],`East Hyrule S${slot} spawns centered on island at (376, 128)`);
    for(let i=0;i<30;i++)stepSide(s,lavaRoom,p,{});
    assert.equal(s.dead,false,`East Hyrule S${slot} survives 30 idle ticks`);

    // Grounded Link placed directly over the lava pit at x=272 is rescued by recoverSpawn.
    const trapped=createSide(lavaRoom,{group:'east-hyrule',slot,page:1,areaSlot:-1,townId:0,palaceId:0,x:272},createProfile('QA'));
    assert.notEqual(trapped.hero.x,272,'recoverSpawn moves grounded spawn out of lava pit at x=272');
    assert.equal(touches(lavaRoom,trapped,trapped.hero,trapped.hero.x,trapped.hero.y+1),true);

    // Airborne fromAbove drop-pit arrival is NOT snapped by recoverSpawn.
    const dropRoom=loadRoom('palace-7',48);
    const airborne=createSide(dropRoom,{group:'great-palace',slot:48,palaceId:7,page:2,fromAbove:true,x:584},createProfile('QA'));
    assert.equal(airborne.hero.y,32);
    assert.equal(airborne.hero.grounded,false);
    assert.equal(recoverSpawn(airborne,dropRoom),false,'recoverSpawn leaves airborne fromAbove spawns untouched');
  }
}
console.log('Side exit pages, elevator direction, paired exits and invalid destinations passed.');
