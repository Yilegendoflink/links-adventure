import {bodyPose} from './link-poses.js';
import {restoreActorState} from './side-actors.js';
import {endingLength} from './cutscenes.js';
import { createProfile, createSide, stepSide, castSpell, recoverSpawn, isDarkRoom, addShaftPlatforms } from './side.js';
import { createTravel, returnToMap, stepWorld } from './world.js';
import { questPickups } from './progression.js';

const home=()=>({group:'west-hyrule',slot:0,page:2,fromRight:true,castle:true,areaSlot:0,townId:0,palaceId:0});
const object = value => value && typeof value==='object' && !Array.isArray(value);
export const nativeFormat='hyrule.native.v1';
const finite=n=>typeof n==='number' && Number.isFinite(n);
export function validateState(s,lib) {
  if(s?.format!==nativeFormat || !['side','world','ending'].includes(s.mode))throw Error('文件不是本重制版的游戏存档。');
  const p=s.profile,w=s.travel;
  if(!object(p)||typeof p.name!=='string'||p.name.length>32 || !['hp','mp','maxHp','maxMp','xp','keys','lives','attackLevel','magicLevel','lifeLevel'].every(k=>finite(p[k])) ||
    !object(p.inventory)||!object(p.spells)||!object(p.collected)||!object(p.quests)||!object(p.techniques)||!object(p.defeatedBosses)||!Array.isArray(p.clearedPalaces)) throw Error('角色记录不完整。');
  const map=lib.maps[w?.region];
  if(!map || !finite(w.x)||!finite(w.y)||w.x<0||w.x>=map.width||w.y<0||w.y>=map.height||!object(w.modified)||!Array.isArray(w.demons))throw Error('大地图坐标无效。');
  if(s.mode==='side'){
    const side=s.side,ctx=s.context;
    if(!lib.catalog.rooms[ctx?.group]?.[ctx.slot] || !object(side?.hero) || !finite(side.hero.x) || !finite(side.hero.y) ||
      !Array.isArray(side.actors)||!Array.isArray(side.items)||!Array.isArray(side.shots)||!object(side.effects)||!object(side.broken))throw Error('横版房间记录不完整。');
  }
}
export class Adventure {
  constructor(lib,stage,music,event) {
    Object.assign(this,{lib,stage,music,event});
    this.state={mode:'title'};this.loading=false;
  }
  async init() {
    await this.prepareStage(this.stage);
    this.draw();
  }
  async prepareStage(stage) {
    await stage.prepare(this.lib.title.layers.map(l=>l.image));
    await stage.prepare([this.lib.catalog.hero.image,this.lib.catalog.items?.image,this.lib.catalog.weapons?.image,this.lib.catalog.projectiles?.image,this.lib.catalog.decorations?.image,this.lib.manifest.actors.image]);
    const c=this.lib.scenes;
    await stage.prepare([this.lib.font.image,c.gameOver.image,c.revive.image,c.ending.emptyStage,c.ending.dialogue,c.ending.credits,...[c.ending.link,c.ending.zelda,c.ending.raised,c.ending.triforce,c.ending.sleepingLayer,c.ending.awakeLayer].map(l=>l.image)]);
    const {mode,context,travel}=this.state;
    if(mode==='side')await this.roomArt(context,travel,stage);
    else if(mode==='world')await stage.prepare([this.lib.maps[travel.region].atlas]);
  }
  async start(profile=createProfile('林克')) {
    this.state={format:nativeFormat,mode:'title',profile,travel:createTravel(),side:null,context:null};
    await this.enter(home());
  }
  async roomArt(context,travel=this.state.travel,stage=this.stage) {
    const room=await this.lib.room(context);
    await stage.prepare([room.atlas,this.lib.catalog.actors[room.style].image]);
    await stage.prepareRoomArt?.(room,context,travel);
    return room;
  }
  async enter(context,restore=null) {
    this.loading=true;
    try {
      const room=await this.roomArt(context);
      const state=this.state;
      const spawnRoom=context.fairyEncounter?{...room,actors:[{id:0,x:Math.min(room.widthPx-16,context.page*256+86),y:82}],strongActors:[]}:room;
      state.side=restore??createSide(spawnRoom,{...context,visuals:this.lib.catalog.actors[room.style].frames},state.profile);
      state.side.encounter=context.areaSlot===-1;
      state.side.dark=isDarkRoom(room,state.profile);
      this.room=room;state.context={...context};state.mode='side';
      this.draw();this.syncMusic();this.event({type:'scene'});
    }finally{this.loading=false;}
  }
  async world(){
    this.loading=true;
    try {
      const s=this.state,map=this.lib.maps[s.travel.region];
      await this.stage.prepare([map.atlas]);s.mode='world';s.side=null;s.context=null;
      this.draw();this.syncMusic();this.event({type:'scene'});
    }finally{this.loading=false;}
  }
  draw(){const s=this.state;this.stage.draw(s,s.mode==='world'?this.lib.maps[s.travel.region]:this.room);}
  syncMusic() {
    const {mode,context:c,side}=this.state;
    const boss=side?.actors.find(a=>a.boss&&!a.dead);
    let track=mode==='ending'?'ending':mode==='title'?'title':mode==='world'?'overworld':'battle';
    if(mode==='side'){
      if(boss)track=c.palaceId===7?'finalBoss':'boss';
      else if(c.group==='towns')track=c.slot>=26?'house':'town';
      else if(c.palaceId)track=c.palaceId===7?'greatPalace':'palace';
      else if(c.castle)track='house';
    }
    if(this.track!==track){this.track=track;this.music.play(track);}
  }
  async handle(e) {
    const s=this.state;
    if(e.type==='enter')return this.enter(e.to);
    if(e.type==='travel')return this.world();
    if(e.type==='exit'){
      if(e.target===null||e.target===undefined){
        returnToMap(s.travel,this.lib.maps,e.direction,s.context,e.page);
        return this.world();
      }
      const c={...s.context,castle:false,slot:e.target,page:e.page??0,fromRight:e.direction==='left',x:e.x,
        townReturn:Object.hasOwn(e,'townReturn')?e.townReturn:s.context.townReturn,
        fromBelow:e.direction==='up',fromAbove:e.direction==='down',viaLift:e.viaLift};
      if(!this.lib.hasRoom(c)){
        const region=s.travel.region;
        if(c.group===region){
          returnToMap(s.travel,this.lib.maps,e.direction,s.context);
          await this.world();
          this.event({type:'notice',text:'该出口缺少可用房间，已返回大地图。'});
          return;
        }
        throw Error('出口缺少可用房间 '+c.group+' / '+c.slot);
      }
      return this.enter(c);
    }
    if(e.type==='death') {
      this.music.sfx('death');if(s.profile.lives<=1)s.interlude='gameover';this.draw();this.event(e);return;
    }
    if(e.type==='ending'){
      s.mode='ending';s.endingFrame=0;s.side=null;this.syncMusic();this.draw();return;
    }
    if(e.type==='sound'){this.music.sfx(e.name==='boss'?'victory':e.name);return;}
    if(e.type==='spell'){this.stage.spellCast?.(s.side,e);return;}
    if(e.type==='boss'){this.syncMusic();return;}
    if(e.type==='notice'||e.type==='dialog'||e.type==='level'||e.type==='pickup'||e.type==='crystal')this.event(e);
  }
  tick(input) {
    const s=this.state;if(this.loading || s.mode==='title')return;
    if(s.mode==='ending'){if(!s.finished && ++s.endingFrame>=endingLength(this.lib.scenes)){s.finished=true;this.event({type:'ending'});}return;}
    if(s.interlude==='revive'){if(--s.reviveTime<=0)delete s.interlude;return;}
    let events;
    if(s.mode==='world') {
      const event=stepWorld(s.travel,this.lib.maps,this.lib.manifest,s.profile,input);
      events=event?[event]:[];
    } else events=stepSide(s.side,this.room,s.profile,input,this.lib.catalog.actors[this.room.style].frames);
    for(const e of events){
      this.handle(e).catch(error=>{
        if(this.state.mode==='side' && this.state.side?.transition){
          const side=this.state.side;
          side.transition=false;side.entryLock=20;
          side.hero.x=Math.min(this.room.widthPx-12,Math.max(12,side.hero.x));
          side.hero.vx=0;
        }
        this.event({type:'error',text:error.message});
      });
      if(this.loading||e.type==='death'||e.type==='ending')break;
    }
  }
  cast() {
    const s=this.state;if(s.mode!=='side'||this.loading)return;
    for(const event of castSpell(s.side,s.profile,s.profile.selectedSpell))this.handle(event);
  }
  async respawn() {
    const s=this.state,p=s.profile;s.interlude="revive";s.reviveTime=this.lib.scenes.revive.durationFrames;
    if(--p.lives<=0){p.lives=3;p.xp=0;s.travel=createTravel();p.hp=p.maxHp;p.mp=p.maxMp;return this.enter(home());}
    p.hp=p.maxHp;p.mp=p.maxMp;return this.enter(s.context??home());
  }
  snapshot(){const s=this.state;if(this.loading || s.mode==='title')throw Error('进入游戏后可以存档。');return structuredClone(s);}
  async restoreQuestPickups(profile){
    if(profile.questPickupVersion===2)return;
    const recovered=new Set();
    for(const [key,collected] of Object.entries(profile.collected)){
      const match=/^([\w-]+)\/(\d+)\/(\d+)\/(\d+):item:(\d+)$/.exec(key);
      if(!collected||!match)continue;
      const [,group,palace,town,slot,index]=match;
      const context={group,palaceId:Number(palace),townId:Number(town),slot:Number(slot)};
      if(!this.lib.hasRoom(context))continue;
      const room=await this.lib.room(context);
      const pickup=questPickups[room.items[Number(index)]?.id];
      if(pickup==='medicine'||pickup==='child')recovered.add(pickup);
    }
    if(recovered.size){
      profile.inventory.medicine=recovered.has('medicine');
      profile.inventory.child=recovered.has('child');
    }
    profile.questPickupVersion=2;
  }
  async restore(data) {
    validateState(data,this.lib);const s=structuredClone(data);
    await this.restoreQuestPickups(s.profile);
    let room;
    if(s.mode==='side'){
      room=await this.roomArt(s.context,s.travel);
      restoreActorState(s.side,this.lib.catalog.actors[room.style].frames,s.profile);
      addShaftPlatforms(s.side,room,s.profile,this.lib.catalog.actors[room.style].frames);
      s.side.encounter=s.context.areaSlot===-1;
      s.side.dark=isDarkRoom(room,s.profile);
      if(!s.side.ride && !s.side.dead)recoverSpawn(s.side,room);
      const h=s.side.hero;
      if(h.poseVersion!==2){
        h.attackLow=Boolean(h.crouch);
        if(h.attack && h.strike==='forward' && !h.attackLow)h.attack+=38;
        h.bladeSwing=h.swing; // Legacy saves already emitted the sword beam.
        h.frame=s.side.reward?11:bodyPose(h);h.poseVersion=2;
      }
    }
    else if(s.mode==='world')await this.stage.prepare([this.lib.maps[s.travel.region].atlas]);
    this.state=s;this.room=room;this.draw();this.syncMusic();this.event({type:'scene'});
  }
}
