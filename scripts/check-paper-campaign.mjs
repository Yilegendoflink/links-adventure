import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Group} from 'three';
import {Adventure,isGreatPalaceRestart} from '../src/native/adventure.js';
import {AttackFlashes} from '../src/native/attack-flashes.js';
import {addPalaceKey,createProfile} from '../src/native/progression.js';
import {createSide,stepSide} from '../src/native/side.js';
import {doorOpeningTicks} from '../src/native/door-opening.js';
import {blocked} from '../src/native/side-physics.js';
import {bridgeStonePose,stoneBridgeLayout} from '../src/native/stone-bridge.js';
import {createTravel,readLocations,stepWorld,travelPosition} from '../src/native/world.js';
import {normalizeRoom} from '../public/game-art/tiled.js';
import {configureTownStory} from '../src/native/towns.js';
import {battlefieldTheme} from '../src/paper/battlefield.js';

const root=new URL('../public/game-art/',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(new URL(p.replace(/^\/game-art\//,''),root)));
const catalog=read('catalog.json'),manifest=read('world/world.json'),maps={};
const terrainRules=Object.fromEntries(read(manifest.tileset).tiles.map(t=>[t.id,Object.fromEntries(t.properties.map(p=>[p.name,p.value]))]));
for(const [region,file] of Object.entries(manifest.regions)){
  const map=read(file);
  maps[region]={...map,terrain:map.layers[0].data,locations:readLocations(map),terrainRules};
}
configureTownStory(read('story/towns.json'),read('world/dialogue.json'));
const style=c=>c.palaceId?'palace-'+c.palaceId:c.group;
const library={catalog,maps,manifest,scenes:read('scenes/index.json'),
  hasRoom:c=>Boolean(catalog.rooms[style(c)]?.[c.slot]),
  room:c=>({...normalizeRoom(read(catalog.rooms[style(c)][c.slot])),group:c.group,style:style(c)})};
const game=new Adventure(library,{prepare:async()=>{},draw(){}},{play(){},sfx(){}},e=>{
  if(e.type==='error'||e.type==='death')throw Error(e.text??e.type);
});
await game.start();
assert.equal(game.state.profile.lives,5,'Normal mode starts with five lives');
assert.equal(battlefieldTheme(game.room,game.state.context,manifest),'north-castle');
const biomes=['desert','grassland','forest','swamp','graveyard','road','lava'];
for(const region of ['west-hyrule','death-mountain','east-hyrule','maze-island']){
  for(const [i,code] of manifest.encounters[region].rooms.entries()){
    const ctx={group:region,slot:code&63,areaSlot:-1,palaceId:0};
    const room=library.room(ctx);
    for(const context of [ctx,{...ctx,castle:true}]){
      assert.equal(battlefieldTheme(room,context,manifest),biomes[Math.floor(i/2)],`${region} encounter ${i} theme`);
    }
  }
}
// Walk halfway onto grass or a road before a silhouette touches Link. Exercise
// the overworld dispatcher, including a road pursuit restored from an older save.
for(const [from,to,kind,spawnTerrain,expected] of [
  [5,9,'strong',6,6], [9,5,'weak',6,5], [5,9,'weak',undefined,5],
  [5,9,'fairy',5,9]
]){
  const region='west-hyrule',w=createTravel(region,0,0);
  w.walk={dx:1,dy:0,t:10,duration:16};
  w.demons=[{...travelPosition(w),kind,ttl:60,spawnTerrain}];
  const map={width:2,height:1,terrain:[from+1,to+1],locations:[]};
  const event=stepWorld(w,{[region]:map},manifest,game.state.profile,{});
  const code=manifest.encounters[region].rooms[(expected-4)*2];
  assert.equal(event.type,'enter');
  assert.deepEqual([event.to.slot,event.to.page,event.to.strong,event.to.fairyEncounter,w.x,w.y],
    [code&63,code>>6,kind==='strong',kind==='fairy',1,0]);
}
const transitions=[],keys=JSON.parse(fs.readFileSync(new URL('./fixtures/first-palace-input.json',import.meta.url)));
let restored=false,frames=0;
for(const [held,count] of keys){
  const input=Object.fromEntries(held.split('+').filter(Boolean).map(k=>[k,true]));
  for(let i=0;i<count;i++){
    const previous=game.state.side;
    game.tick(input);frames++;
    while(game.loading)await Promise.resolve();
    if(previous===game.state.side)continue;
    const {context:c,travel:t,mode}=game.state;
    transitions.push(mode==='world'?'map '+t.x+','+t.y:style(c)+'/'+c.slot);
    if(c?.group==='west-hyrule'&&c.slot===7&&!restored){
      const snapshot=JSON.parse(JSON.stringify(game.snapshot()));await game.restore(snapshot);
      assert.deepEqual(game.snapshot(),snapshot);restored=true;
    }
  }
}
assert(restored);
for(const stop of ['map 23,22','west-hyrule/7','map 48,11','palace-1/0','palace-1/4'])assert(transitions.includes(stop),stop);
assert.equal(game.state.context.palaceId,1);assert.equal(game.state.context.slot,4);
const palaceSnapshot=JSON.parse(JSON.stringify(game.snapshot()));
await game.restore(palaceSnapshot);
assert.deepEqual(game.snapshot(),palaceSnapshot,'First palace saves still use the original routing group');
const firstPalacePath=new Set([0]);
for(const slot of firstPalacePath){
  const file=catalog.rooms['palace-1'][slot];
  assert.match(file,/\/palace-1-\d\d\.tmj$/);
  assert(!catalog.rooms['palaces-1-2-5'][slot]);
  assert.notEqual(file,catalog.rooms['palace-2'][slot]);
  assert.notEqual(file,catalog.rooms['palace-5'][slot]);
  for(const exit of normalizeRoom(read(file)).exits)if(exit>0&&exit<252)firstPalacePath.add(exit>>>2);
}
assert.equal(firstPalacePath.size,14);
const lowerSide=game.state.side;
const lift=lowerSide.actors.find(a=>a.kind==='elevator');
assert.equal(lowerSide.ride?.liftKey,lift.key,'Link enters the lower room on its elevator');
assert(lowerSide.hero.y<32,'The elevator enters through the top of the room');
assert.equal(lowerSide.hero.x,lift.x);
for(let i=0;i<160&&lowerSide.ride;i++){
  const previousY=lowerSide.hero.y;
  game.tick({});
  assert.equal(lowerSide.hero.y,lift.y-8);
  assert(lowerSide.hero.y>previousY&&lowerSide.hero.y<=previousY+1.5);
}
assert.equal(game.state.side,lowerSide);
assert.equal(lowerSide.ride,null);
assert.equal(lowerSide.hero.y,176);
game.tick({});
assert(lowerSide.hero.grounded);
assert.equal(lowerSide.hero.y,176);

for(let i=0;i<160&&!game.loading;i++)game.tick({up:true});
while(game.loading)await Promise.resolve();
assert.equal(game.state.context.slot,0);
const upperSide=game.state.side;
const upperLift=upperSide.actors.find(a=>a.kind==='elevator');
assert.equal(upperSide.ride?.liftKey,upperLift.key,'Link enters the upper room on its elevator');
assert(upperSide.hero.y>game.room.heightPx,'The elevator enters through the bottom of the room');
assert.equal(upperSide.hero.x,upperLift.x);
for(let i=0;i<160&&upperSide.ride;i++){
  const previousY=upperSide.hero.y;
  game.tick({});
  assert.equal(upperSide.hero.y,upperLift.y-8);
  assert(upperSide.hero.y<previousY&&upperSide.hero.y>=previousY-1.5);
}
assert.equal(game.state.side,upperSide);
assert.equal(upperSide.ride,null);
assert.equal(upperSide.hero.y,160);
game.tick({});
assert(upperSide.hero.grounded);
assert.equal(upperSide.hero.y,160);

const saved=game.snapshot(),flashes=new AttackFlashes(new Group());
saved.profile.lives=3;
const windup={actors:[{kind:'iron_knuckle_blue',x:30,y:80,height:32,halfWidth:8,state81:1,waitTimer:18}]};
for(const difficulty of ['easy','normal','master',undefined]){
  if(difficulty===undefined)delete saved.profile.difficulty;
  else saved.profile.difficulty=difficulty;
  await game.restore(saved);
  assert.equal(game.snapshot().profile.difficulty,difficulty??'normal');
  assert.equal(game.state.profile.lives,3,'Restoring a save preserves the recorded lives');
  assert.equal(flashes.draw(windup,game.state.profile),difficulty!=='master');
  assert.equal(flashes.group.children.some(mesh=>mesh.visible),difficulty!=='master');
}
for(const [difficulty,lives] of [['easy',10],['normal',5],['master',1]]){
  const profile=createProfile('校验',difficulty);
  await game.start(profile);
  assert.equal(game.state.profile.lives,lives,difficulty+' initial lives');
  profile.lives=1;
  await game.respawn();
  assert.equal(game.state.context.castle,true,'Exhausting the lives returns to the North Castle');
  assert.equal(game.state.profile.lives,lives,difficulty+' lives on restart');
}
// PRG7 B7_CAD0 / B7_CADE / B0_AA08: Game Over continues at Great Palace entrance only inside Great Palace;
// all other locations restart at North Castle while preserving modified overworld tiles.
{
  const gpProfile=createProfile('校验','normal');
  await game.start(gpProfile);
  game.state.travel=createTravel('east-hyrule',4,43);
  game.state.travel.modified['east-hyrule/45/70']=2;
  await game.enter({group:'great-palace',slot:53,page:0,fromRight:false,castle:false,areaSlot:54,townId:0,palaceId:7});
  assert.equal(isGreatPalaceRestart(game.state.context),true);
  gpProfile.lives=1;gpProfile.xp=1234;gpProfile.hp=0;gpProfile.mp=0;
  await game.respawn();
  assert.equal(gpProfile.lives,5,'Great Palace Game Over restores normal starting lives');
  assert.equal(gpProfile.xp,0,'Great Palace Game Over resets XP');
  assert.equal(gpProfile.hp,gpProfile.maxHp,'Great Palace Game Over restores HP');
  assert.equal(gpProfile.mp,gpProfile.maxMp,'Great Palace Game Over restores MP');
  assert.deepEqual(game.state.context,
    {group:'great-palace',slot:0,page:0,fromRight:false,castle:false,areaSlot:54,townId:0,palaceId:7},
    'Great Palace Game Over restarts at Great Palace Room 0');
  assert.equal(game.state.travel.region,'east-hyrule');
  assert.deepEqual([game.state.travel.x,game.state.travel.y],[4,43]);
  assert.equal(game.state.travel.modified['east-hyrule/45/70'],2,'Overworld modifications survive Great Palace Game Over');
  await game.handle({type:'exit',direction:'left',target:null,page:0});
  assert.equal(game.state.mode,'world');
  assert.deepEqual([game.state.travel.region,game.state.travel.x,game.state.travel.y],['east-hyrule',4,43],
    'Walking left from Great Palace Room 0 after Game Over exits onto East Hyrule (4, 43)');

  const otherLocations=[
    {group:'palaces-1-2-5',slot:4,page:0,palaceId:1,areaSlot:52},
    {group:'palaces-1-2-5',slot:14,page:0,palaceId:2,areaSlot:53},
    {group:'palaces-3-4-6',slot:0,page:0,palaceId:3,areaSlot:54},
    {group:'palaces-3-4-6',slot:15,page:0,palaceId:4,areaSlot:52},
    {group:'palaces-1-2-5',slot:35,page:0,palaceId:5,areaSlot:52},
    {group:'palaces-3-4-6',slot:43,page:0,palaceId:6,areaSlot:53},
    {group:'east-hyrule',slot:10,page:0,palaceId:0,areaSlot:-1},
    {group:'death-mountain',slot:16,page:0,palaceId:0,areaSlot:16},
    {group:'towns',slot:18,page:0,palaceId:0,townId:6,areaSlot:49},
  ];
  for(const ctx of otherLocations){
    const p=createProfile('校验','normal');
    await game.start(p);
    game.state.travel=createTravel('east-hyrule',61,51);
    game.state.travel.modified['east-hyrule/61/51']=0;
    await game.enter(ctx);
    assert.equal(isGreatPalaceRestart(game.state.context),false);
    p.lives=1;p.xp=500;p.hp=0;p.mp=0;
    await game.respawn();
    assert.equal(game.state.context.castle,true,`Game Over in ${ctx.group}/${ctx.slot} returns to North Castle`);
    assert.equal(game.state.context.slot,0);
    assert.equal(game.state.context.palaceId,0);
    assert.deepEqual([game.state.travel.region,game.state.travel.x,game.state.travel.y],['west-hyrule',23,22]);
    assert.equal(game.state.travel.modified['east-hyrule/61/51'],0,'Overworld modifications survive Game Over');
    assert.equal(p.xp,0);
  }
}
for(const slot of [9,38]){
  const context={group:'palaces-1-2-5',palaceId:1,slot,x:210};
  const room=library.room(context),visuals=catalog.actors[room.style].frames,profile=createProfile('校验');
  const side=createSide(room,{...context,visuals},profile);
  side.actors=[];side.spawns=[];side.hero.y=80;
  const bridge=stoneBridgeLayout(room,side);
  const [tile,stone]=[...bridge.tiles].find(([,stone])=>stone.x===216);
  assert.equal(bridge.lavaY,176,'Bridge stones fall to the mapped lava surface');
  assert(blocked(room,side,stone.x,stone.y+1));
  let dropTick,splashed=false;
  for(let i=0;i<105;i++){
    stepSide(side,room,profile,{right:true},visuals);
    const pose=bridgeStonePose(side,tile,stone,bridge.lavaY);
    if(typeof side.broken[tile]!=='number')continue;
    assert(!blocked(room,side,stone.x,stone.y+1));
    if(dropTick===undefined){
      dropTick=side.tick;
      assert.equal(pose.y,stone.y,'The stone begins falling from its original position');
      const restored=JSON.parse(JSON.stringify(side));
      assert.deepEqual(bridgeStonePose(restored,tile,stone,bridge.lavaY),pose);
    }
    if(pose?.splash>=0)splashed=true;
  }
  assert.equal(dropTick,21,'The existing bridge trigger runs for 20 ticks');
  assert(splashed,'The stone reaches and splashes into lava');
  assert.equal(bridgeStonePose(side,tile,stone,bridge.lavaY),null,'The stone submerges');
  assert.equal(side.dead,false,'Normal movement can cross the collapsing stones');
  assert.equal(stoneBridgeLayout(room,{...side,palaceId:2}),null,'The change is limited to the first palace');
}
for(const [palaceId,expected] of [15,15,20,20,15,20,0].map((count,i)=>[i+1,count])){
  const group=palaceId===7?'great-palace':[1,2,5].includes(palaceId)?'palaces-1-2-5':'palaces-3-4-6';
  const fallback=createProfile('校验');
  let locks=0;
  for(const [slot,file] of catalog.rooms['palace-'+palaceId].entries()){
    if(!file)continue;
    const context={group,palaceId,slot};
    const room=library.room(context),visuals=catalog.actors[room.style].frames;
    const side=createSide(room,{...context,visuals},fallback);
    for(const door of side.actors.filter(a=>a.kind==='locked_door')){
      locks++;
      assert.equal(door.y,176,'The lock is placed on the corridor floor');
      assert(blocked(room,side,door.x,door.y+1),'The door ends at a solid floor');
      assert(blocked(room,side,door.x,door.y-door.height-1),'The door starts at a solid lintel');
    }
  }
  assert.equal(locks,expected,'Locked doors in Palace '+palaceId);
}
const lockRoomContext={group:'palaces-1-2-5',palaceId:1,slot:5,page:1,x:255};
const lockRoom=library.room(lockRoomContext),lockVisuals=catalog.actors[lockRoom.style].frames;
for(const [keys,magicKey,fairy,opens,spent] of [
  [0,false,false,false,0],
  [1,false,false,true,1],
  [2,true,false,true,0],
  [0,false,true,false,0]
])for(const direction of [-1,1]){
  const profile=createProfile('校验');
  for(let i=0;i<keys;i++)addPalaceKey(profile,lockRoomContext.palaceId);
  profile.inventory.magicKey=magicKey;
  const makeSide=()=>createSide(lockRoom,{...lockRoomContext,visuals:lockVisuals},profile);
  const side=makeSide(),door=side.actors.find(a=>a.kind==='locked_door');
  side.actors=[door];side.spawns=[];
  side.effects.fairy=fairy;
  Object.assign(side.hero,{x:door.x-direction*24,y:door.y-(fairy?8:0),vx:0,vy:0,grounded:!fairy});
  const input=direction===1?{right:true}:{left:true};
  let sounds=0;
  for(let i=0;i<45+doorOpeningTicks;i++)sounds+=stepSide(side,lockRoom,profile,input,lockVisuals)
    .filter(e=>e.type==='sound'&&e.name==='unlock').length;
  assert.equal((side.hero.x-door.x)*direction>0,opens||fairy,'A locked door stops Link approaching from either side');
  assert.equal(door.dead,opens);
  assert.equal(profile.keys,keys-spent);
  assert.equal(sounds,Number(opens));
  assert.equal(makeSide().actors.find(a=>a.kind==='locked_door').dead,opens,'Returning to the room preserves the opened door');
}
await game.start();
await game.enter(lockRoomContext);
const oldRoom=game.snapshot();
oldRoom.side.actors=oldRoom.side.actors.filter(a=>a.kind!=='locked_door');
await game.restore(oldRoom);
assert.equal(game.state.side.actors.filter(a=>a.kind==='locked_door').length,1,'A legacy room save gains its missing lock');
await game.restore(game.snapshot());
assert.equal(game.state.side.actors.filter(a=>a.kind==='locked_door').length,1,'Reloading does not duplicate the lock');
console.log(frames+' frames from a fresh profile, cave save round-trip, first palace elevator, bridge and locks passed.');
