import assert from 'node:assert/strict';
import { createProfile, createSide, stepSide } from '../src/native/side.js';
import { createTravel, returnToMap, stepWorld, isPalaceSealed } from '../src/native/world.js';
import { takeItem } from '../src/native/progression.js';
import { Adventure } from '../src/native/adventure.js';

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

console.log('Side exit pages, elevator direction, paired exits and invalid destinations passed.');
