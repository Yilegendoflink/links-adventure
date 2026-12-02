import {bodyPose} from './link-poses.js';
import {addPalaceLocks,restoreActorState} from './side-actors.js';
import {endingLength} from './cutscenes.js';
import { createProfile, createSide, stepSide, castSpell, recoverSpawn, isDarkRoom, addShaftPlatforms } from './side.js';
import { createTravel, returnToMap, stepWorld } from './world.js';
import { difficultyNames, startingLives, questPickups } from './progression.js';

const home=()=>({group:'west-hyrule',slot:0,page:2,fromRight:true,castle:true,areaSlot:0,townId:0,palaceId:0});
const greatPalaceEntrance=()=>({group:'great-palace',slot:0,page:0,fromRight:false,castle:false,areaSlot:54,townId:0,palaceId:7});
export const isGreatPalaceRestart=context=>Boolean(context&&(context.palaceId===7||context.group==='great-palace'));
const object = value => value && typeof value==='object' && !Array.isArray(value);
export const nativeFormat='hyrule.native.v1';
const finite=n=>typeof n==='number' && Number.isFinite(n);
const silentStep=()=>{};
const silentProgress={run:(_label,_total,work)=>work(silentStep)};
export function validateState(s,lib) {
  if(s?.format!==nativeFormat || !['side','world','ending'].includes(s.mode))throw Error('文件不是本重制版的游戏存档。');
  const p=s.profile,w=s.travel;
  if(!object(p)||typeof p.name!=='string'||p.name.length>32 || !['hp','mp','maxHp','maxMp','xp','keys','lives','attackLevel','magicLevel','lifeLevel'].every(k=>finite(p[k])) ||
    !object(p.inventory)||!object(p.spells)||!object(p.collected)||!object(p.quests)||!object(p.techniques)||!object(p.defeatedBosses)||!Array.isArray(p.clearedPalaces)||(p.palaceKeys!==undefined&&!object(p.palaceKeys))) throw Error('角色记录不完整。');
  if(p.difficulty!==undefined&&(typeof p.difficulty!=='string'||!Object.hasOwn(difficultyNames,p.difficulty)))throw Error('存档难度无效。');
  const map=lib.maps[w?.region];
  if(!map || !finite(w.x)||!finite(w.y)||w.x<0||w.x>=map.width||w.y<0||w.y>=map.height||!object(w.modified)||!Array.isArray(w.demons))throw Error('大地图坐标无效。');
  if(s.mode==='side'){
    const side=s.side,ctx=s.context;
    if(!lib.catalog.rooms[ctx?.group] || !lib.hasRoom(ctx) || !object(side?.hero) || !finite(side.hero.x) || !finite(side.hero.y) ||
      !Array.isArray(side.actors)||!Array.isArray(side.items)||!Array.isArray(side.shots)||!object(side.effects)||!object(side.broken))throw Error('横版房间记录不完整。');
  }
}
export class Adventure {
  constructor(lib,stage,music,event,progress=silentProgress) {
    Object.assign(this,{lib,stage,music,event,progress});
    this.state={mode:'title'};this.loading=false;
  }
  async init(advance=silentStep) {
    await this.prepareStage(this.stage,advance);
    this.draw();
    advance('标题画面已绘制');
  }
  async prepareCutscenes(stage=this.stage) {
    const c=this.lib.scenes,e=c?.ending;
    if(!stage?.prepare||!c)return;
    await stage.prepare([this.lib.font?.image,c.gameOver?.image,c.revive?.image,e?.emptyStage,e?.dialogue,e?.credits,...[e?.link,e?.zelda,e?.raised,e?.triforce,e?.sleepingLayer,e?.awakeLayer].map(l=>l?.image)].filter(Boolean));
  }
  async prepareStage(stage,advance=silentStep) {
    await Promise.all([
      stage.prepare(this.lib.title.layers.map(l=>l.image)),
      stage.prepare([this.lib.catalog.hero.image,this.lib.catalog.items?.image,this.lib.catalog.weapons?.image,this.lib.catalog.projectiles?.image,this.lib.catalog.decorations?.image,this.lib.manifest.actors.image,this.lib.scenes.ending.sleepingLayer.image]),
    ]);
    advance('标题与角色素材已就绪');
    const {mode,context,travel}=this.state;
    if(mode==='side')await this.roomArt(context,travel,stage);
    else if(mode==='world')await stage.prepare([this.lib.maps[travel.region].atlas]);
    else if(mode==='ending')await this.prepareCutscenes(stage);
    advance('当前场景素材已就绪');
    stage.warmShaders?.();
    advance('着色器预编译完成');
    if(typeof window!=='undefined'){
      const schedule=globalThis.requestIdleCallback??(fn=>setTimeout(fn,200));
      schedule(()=>{this.prepareCutscenes(stage).catch(()=>{});});
    }
  }
  prefetchAdjacent(room,context){
    if(typeof window==='undefined')return;
    const exits=room?.exits;
    if(!Array.isArray(exits))return;
    const seen=new Set([context.slot]);
    const schedule=globalThis.requestIdleCallback??(fn=>setTimeout(fn,120));
    schedule(()=>{
      for(const exit of exits){
        const slot=typeof exit==='object'?exit?.target:exit;
        if(slot===null||slot===undefined||seen.has(slot))continue;
        seen.add(slot);
        const next={...context,slot,castle:false};
        if(this.lib.hasRoom(next))Promise.resolve(this.lib.room(next)).catch(()=>{});
      }
    });
  }
  async start(profile=createProfile('林克')) {
    this.state={format:nativeFormat,mode:'title',profile,travel:createTravel(),side:null,context:null};
    await this.enter(home());
  }
  async roomArt(context,travel=this.state.travel,stage=this.stage,advance=silentStep) {
    const room=await this.lib.room(context);
    advance('房间地图已读取');
    await stage.prepare([room.atlas,this.lib.catalog.actors[room.style].image]);
    advance('地形与角色贴图已就绪');
    await stage.prepareRoomArt?.(room,context,travel);
    advance('布景已准备');
    return room;
  }
  async enter(context,restore=null) {
    this.loading=true;
    try {
      await this.progress.run('正在读取场景',4,async advance=>{
        const room=await this.roomArt(context,this.state.travel,this.stage,advance);
        const state=this.state;
        const spawnRoom=context.fairyEncounter?{...room,actors:[{id:0,x:Math.min(room.widthPx-16,context.page*256+86),y:82}],strongActors:[]}:room;
        state.side=restore??createSide(spawnRoom,{...context,visuals:this.lib.catalog.actors[room.style].frames},state.profile);
        state.side.encounter=context.areaSlot===-1;
        state.side.dark=isDarkRoom(room,state.profile);
        this.room=room;state.context={...context};state.mode='side';
        this.draw();this.syncMusic();advance('场景已绘制');
        this.prefetchAdjacent(room,context);
      });
    }finally{this.loading=false;}
    this.event({type:'scene'});
  }
  async world(){
    this.loading=true;
    try {
      await this.progress.run('正在读取世界地图',2,async advance=>{
        const s=this.state,map=this.lib.maps[s.travel.region];
        await this.stage.prepare([map.atlas]);advance('地图贴图已读取');
        s.mode='world';s.side=null;s.context=null;
        this.draw();this.syncMusic();advance('世界地图已绘制');
      });
    }finally{this.loading=false;}
    this.event({type:'scene'});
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
      this.music.sfx('death');if(s.profile.lives<=1){await this.prepareCutscenes();s.interlude='gameover';}this.draw();this.event(e);return;
    }
    if(e.type==='ending'){
      await this.prepareCutscenes();
      s.mode='ending';s.endingFrame=0;s.side=null;this.syncMusic();this.draw();return;
    }
    if(e.type==='sound'){this.music.sfx(e.name==='boss'?'victory':e.name);return;}
    if(e.type==='spell'){this.stage.spellCast?.(s.side,e);return;}
    if(e.type==='boss'){this.syncMusic();this.event(e);return;}
    if(e.type==='notice'||e.type==='dialog'||e.type==='level'||e.type==='acquisition'||e.type==='crystal'||e.type==='xp')this.event(e);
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
    const rewards=events.filter(e=>e.type==='pickup'||e.type==='learned');
    if(rewards.length&&!s.side?.dead){
      const dialogue=events.find(e=>e.type==='dialog');
      const level=events.some(e=>e.type==='level');
      events=events.filter(e=>!['pickup','learned','dialog','level'].includes(e.type));
      events.push({type:'acquisition',rewards,dialogue,level});
    }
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
    const s=this.state;if(s.mode!=='side'||this.loading||s.side.doorOpening)return;
    for(const event of castSpell(s.side,s.profile,s.profile.selectedSpell))this.handle(event);
  }
  async respawn() {
    await this.prepareCutscenes();
    const s=this.state,p=s.profile;s.interlude="revive";s.reviveTime=this.lib.scenes.revive.durationFrames;
    if(--p.lives<=0){
      p.lives=startingLives[p.difficulty??'normal'];p.xp=0;p.hp=p.maxHp;p.mp=p.maxMp;
      const modified=s.travel?.modified??{};
      if(isGreatPalaceRestart(s.context)){
        const entrance=this.lib.maps?.['east-hyrule']?.locations?.find(l=>l.slot===54);
        s.travel={...createTravel('east-hyrule',entrance?.x??4,entrance?.y??43),modified};
        return this.enter(greatPalaceEntrance());
      }
      s.travel={...createTravel(),modified};
      return this.enter(home());
    }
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
  async restore(data,advance){
    const read=async step=>{
      validateState(data,this.lib);const s=structuredClone(data);
      s.profile.difficulty??='normal';
      step('存档数据已校验');
      await this.restoreQuestPickups(s.profile);
      step('角色状态已读取');
      let room;
      if(s.mode==='side'){
        room=await this.roomArt(s.context,s.travel);
        const visuals=this.lib.catalog.actors[room.style].frames;
        restoreActorState(s.side,visuals,s.profile);
        addPalaceLocks(s.side,room,s.profile,visuals);
        addShaftPlatforms(s.side,room,s.profile,visuals);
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
      step('存档场景已读取');
      this.state=s;this.room=room;this.draw();this.syncMusic();step('游戏进度已恢复');
    };
    this.loading=true;
    try{if(advance)await read(advance);else await this.progress.run('正在读取进度',4,read);}
    finally{this.loading=false;}
    this.event({type:'scene'});
  }
}
