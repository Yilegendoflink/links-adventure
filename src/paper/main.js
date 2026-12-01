import {skyStrength,sunDirection} from './daylight.js';
import {frameStage} from './camera.js';
import {TiltShift} from './tilt-shift.js';
import './style.css';
import {interactionScroll} from '../interaction-scroll.js';
import * as T from 'three';
import {createProfile,createSide,stepSide} from '../native/side.js';
import {createTravel,terrainAt,travelPosition} from '../native/world.js';
import {PrintedCast} from './printed-cast.js';
import {SwordLight} from './sword-light.js';
import {ImpactBursts} from '../native/impact-burst.js';
import {AttackFlashes} from '../native/attack-flashes.js';
import {CombatPreload} from '../native/combat-preload.js';
import {cameraKick} from '../native/hit-feedback.js';
import {drawSideCast,travelerSprite} from '../native/cast.js';
import {palace,loadPalaceGlass} from './palace.js';
import {group} from './card.js';
import {home,clearing,cell,foldedMap,bridgeHeight} from './map.js';
import {clearingRoom} from './clearing.js';
import {platforms,roomBackdrop} from './rooms.js';
import {roomStock,skyInk} from './room-art.js';

const by=id=>document.getElementById(id),canvas=by('paper');
const scroll=interactionScroll(canvas);
const names={hall:'北方神殿',map:'西海拉鲁',battle:'东侧长堤 · 草地遭遇战'};
async function mount(){
  const base=new URL(import.meta.env.BASE_URL,document.baseURI);
  async function load(file){const r=await fetch(new URL('game-art/'+file,base));if(!r.ok)throw Error('资源载入失败 '+file);return r.json();}
  const [{normalizeRoom},hallData,fieldData,map,ts,catalog,manifest,scenes]=await Promise.all([
    import(/* @vite-ignore */new URL('game-art/tiled.js',base).href),load('rooms/west-hyrule-00.tmj'),load('rooms/west-hyrule-34.tmj'),load('world/west-hyrule.tmj'),load('world/terrain.tsj'),load('catalog.json'),load('world/world.json'),load('scenes/index.json')]);
  const hallRoom=normalizeRoom(hallData),fieldRoom=clearingRoom(normalizeRoom(fieldData)),profile=createProfile('林克');
  let atlasBase=new URL('game-art/rooms/west-hyrule-34.tmj',base);
  if(fieldRoom.tilesets[0].source){
    atlasBase=new URL(fieldRoom.tilesets[0].source,atlasBase);
    const response=await fetch(atlasBase);if(!response.ok)throw Error('草地遭遇战图集载入失败');
    fieldRoom.tilesets[0]={...await response.json(),firstgid:fieldRoom.tilesets[0].firstgid};
  }
  const fieldImage=new Image();fieldImage.src=new URL(fieldRoom.tilesets[0].image,atlasBase).href;
  await fieldImage.decode();const fieldStock=roomStock(fieldImage,fieldRoom);
  map.terrain=map.layers[0].data;
  const rules=Object.fromEntries(ts.tiles.map(t=>[t.id,Object.fromEntries(t.properties.map(p=>[p.name,p.value]))]));
  const library={catalog,manifest,scenes},images=new Map();
  const sources=[catalog.hero,catalog.actors['west-hyrule'],catalog.weapons,catalog.items,catalog.projectiles,manifest.actors,scenes.ending.sleepingLayer,scenes.ending.triforce];
  await Promise.all(sources.map(async ({image:file})=>{
    const image=new Image();image.src=new URL('game-art/'+file.replace(/^\/game-art\//,''),base).href;
    await image.decode();images.set(file,image);
  }));
  const travel=createTravel();
  let place='hall',mode='playing',side,closeUp=false,camX=0,height=115,elapsed=0,prev=performance.now(),ticks=0;
  let anchor=null,won=false,victoryTicks=0,hintUntil=0,aspect=1;
  const held=new Map();
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const tiltShift=new TiltShift(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.VSMShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(31,1,.5,1100);scene.fog=new T.Fog('#cfceb1',180,340);
  scene.add(new T.HemisphereLight('#fff9ef','#bdadbb',1.65));
  const sun=new T.DirectionalLight('#fff4e4',2.05);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-140,right:140,top:110,bottom:-110,near:4,far:340});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius=3;sun.shadow.blurSamples=5;sun.shadow.bias=-.00035;sun.shadow.normalBias=.065;scene.add(sun,sun.target);
  const stages={hall:group(scene),map:group(scene),battle:group(scene)};
  const animateHall=palace(stages.hall,await loadPalaceGlass()),animateMap=foldedMap(stages.map,map);
  stages.battle.position.set(-fieldRoom.widthPx/2,160,0);
  const {effectLayer}=tiltShift;
  const cast=new PrintedCast(scene,file=>images.get(file),effectLayer);
  const light=new SwordLight(scene,effectLayer);
  const impacts=new ImpactBursts(cast.group,effectLayer);
  const attackFlashes=new AttackFlashes(cast.group,effectLayer);
  const combat=new CombatPreload(scene,library,impacts,light,cast.combatFrame.bind(cast),effectLayer);
  const sleeper=new PrintedCast(stages.hall,file=>images.get(file));
  sleeper.sprite('sleeping-princess',{image:scenes.ending.sleepingLayer.image},{x:0,y:16,width:32,height:9},-21,15.8,{z:-13,scale:1.05});
  const contact=document.createElement('canvas');contact.width=contact.height=64;
  const ctx=contact.getContext('2d'),grad=ctx.createRadialGradient(32,32,1,32,32,32);grad.addColorStop(0,'rgba(58,35,47,.58)');grad.addColorStop(1,'rgba(65,43,52,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  const shadow=new T.Mesh(new T.PlaneGeometry(19,9),new T.MeshBasicMaterial({map:new T.CanvasTexture(contact),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  function hint(text,frames=220){by('message').textContent=text;by('message').hidden=!text;hintUntil=ticks+frames;}
  function setPlace(next){
    place=next;held.clear();camX=0;light.reset();
    for(const [key,obj] of Object.entries(stages))obj.visible=key===next;
    scene.background=next==='battle'?skyInk(fieldRoom.backgroundcolor):new T.Color(next==='map'?'#dbcda7':'#c5b59c');
    by('place').textContent=names[next];by('arena-hud').hidden=next!=='battle';
    by('walkkey').textContent=next==='map'?'↑ ↓ ← →':'← →';by('side-keys').hidden=next==='map';
    by('interact').hidden=true;by('message').hidden=true;canvas.dataset.place=next;
    by('zoom').hidden=next==='map';canvas.focus({preventScroll:true});
  }
  function enterHall(){
    side=createSide(hallRoom,{group:'west-hyrule',slot:0,castle:true,areaSlot:0},profile);
    setPlace('hall');
  }
  function toMap(fromBattle){
    const pos=fromBattle?anchor:home;
    Object.assign(travel,{x:pos.x,y:pos.y,walk:null,facing:pos.facing??'right'});
    anchor=fromBattle?anchor:null;side=null;setPlace('map');height=132;
    hint(fromBattle?'已回到遇敌地点　('+pos.x+', '+pos.y+')':'沿东侧长堤走向红旗，进入遭遇战',240);
  }
  function startFight(){
    anchor={x:travel.x,y:travel.y,facing:travel.facing};victoryTicks=0;profile.hp=profile.maxHp;
    side=createSide(fieldRoom,{group:'west-hyrule',slot:34,x:52,visuals:catalog.actors['west-hyrule'].frames},profile);
    if(!stages.battle.children.length){
      roomBackdrop(stages.battle,fieldRoom,'grassland',side,[],fieldStock);
      platforms(stages.battle,fieldRoom,side,'grassland',fieldStock);
    }
    setPlace('battle');camX=side.hero.x-128;height=106;hint('击败两只草地怪物　·　低处可用蹲刺',145);
  }
  const at=(p)=>!travel.walk&&p.x===travel.x&&p.y===travel.y;
  function moveMap(input){
    if(travel.walk){
      if(++travel.walk.t<travel.walk.duration)return;
      travel.x+=travel.walk.dx;travel.y+=travel.walk.dy;travel.walk=null;
      if(at(home)){enterHall();return;}
      if(at(clearing)&&!won){startFight();return;}
    }
    const direction=['right','left','up','down'].find(k=>input[k]);if(!direction)return;
    const dx=Number(direction==='right')-Number(direction==='left'),dy=Number(direction==='down')-Number(direction==='up');
    travel.facing=direction;
    const t=terrainAt(travel,map,travel.x+dx,travel.y+dy);
    if(rules[t]?.walkable)travel.walk={dx,dy,t:0,duration:t===7?24:12};
  }
  function overlay(type,title,text,label){mode=type;held.clear();elapsed=0;by('overlay').hidden=false;by('dialog-title').textContent=title;by('dialog-text').textContent=text;by('continue').textContent=label;by('continue').focus({preventScroll:true});}
  function proceed(){const old=mode;mode='playing';by('overlay').hidden=true;if(old==='defeat')startFight();prev=performance.now();canvas.focus({preventScroll:true});}
  function pause(){if(mode==='playing')overlay('pause','已暂停',names[place],'继续');else if(mode==='pause')proceed();}
  function examine(){
    if(mode!=='playing')return;
    if(place==='hall'&&Math.abs(side.hero.x-368)<36){
      mode='read';held.clear();elapsed=0;
      scroll.show('沉睡的公主',['火盆映亮了床边的金线。公主仍在沉睡。'],proceed);
    }
    if(place==='map'&&won&&at(clearing))startFight();
    else if(place==='map'&&at(home))enterHall();
  }
  by('continue').onclick=proceed;by('pause').onclick=pause;by('interact').onclick=examine;
  by('zoom').onclick=()=>{closeUp=!closeUp;by('zoom').setAttribute('aria-pressed',closeUp);by('zoom').textContent=closeUp?'全景':'角色特写';canvas.focus();};
  by('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('main').requestFullscreen();}catch{hint('当前浏览器暂不支持全屏');}};
  const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',KeyX:'a',Space:'a',KeyZ:'b'};
  function press(source,key){
    if(mode!=='playing')return;
    if(place==='hall'&&key==='up'||place==='map'&&key==='b'){examine();return;}
    held.set(source,key);
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(scroll.handleKey(e))return;
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)pause();return;}
    if(keys[e.code]&&mode==='playing'&&!(e.code==='Space'&&e.target.closest('button,a'))){e.preventDefault();if(!e.repeat)press(e.code,keys[e.code]);}
  });
  window.addEventListener('keyup',e=>held.delete(e.code));window.addEventListener('blur',()=>{held.clear();if(mode==='playing')pause();});
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{e.preventDefault();if(scroll.open){if(['a','b'].includes(b.dataset.key))scroll.advance();return;}if(mode==='playing'){b.setPointerCapture(e.pointerId);press(e.pointerId,b.dataset.key);}};
    b.onlostpointercapture=e=>held.delete(e.pointerId);b.oncontextmenu=e=>e.preventDefault();
  }
  new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;aspect=w/h;renderer.setSize(w,h,false);}).observe(canvas);
  function tick(input){
    ticks++;
    if(place==='map'){moveMap(input);return;}
    if(victoryTicks){if(--victoryTicks===0){won=true;toMap(true);}return;}
    const events=stepSide(side,place==='hall'?hallRoom:fieldRoom,profile,input,catalog.actors['west-hyrule'].frames);
    if(place==='hall'&&events.some(e=>e.type==='exit'))toMap(false);
    else if(place==='battle'){
      if(side.dead){overlay('defeat','林克倒下了','在长堤草地重新挑战这场遭遇战。','重新挑战');return;}
      if(side.actors.every(a=>a.dead)){victoryTicks=45;hint('遭遇战胜利',45);}
    }
  }
  function draw(dt){
    if(ticks>=hintUntil)by('message').hidden=true;
    const isMap=place==='map';
    const hasImpacts=impacts.draw(isMap?null:side);
    const hasAttackFlashes=attackFlashes.draw(isMap?null:side,profile);
    cast.begin();cast.group.scale.setScalar(isMap?.73:1);shadow.scale.setScalar(isMap?.34:1);
    let targetX,targetY,targetZ,viewHeight;
    if(isMap){
      const p=travelPosition(travel),x=(p.x/16-.5)*cell,z=(p.y/16-.5)*cell;
      animateMap(travel.x,travel.y,won,ticks/60);
      cast.group.position.set(x,.7+bridgeHeight(x,z),z+2.4);cast.group.rotation.x=-.52;
      travelerSprite(travel,manifest.actors,cast.sprite.bind(cast),0,0);
      shadow.position.set(x,.16+bridgeHeight(x,z),z+1.1);shadow.material.opacity=1;
      targetX=x;targetY=0;targetZ=z;viewHeight=Math.max(112,Math.min(146,105/aspect));
      by('coords').textContent=travel.x+' , '+travel.y;by('coords').hidden=false;
      by('interact').hidden=mode!=='playing'||!by('message').hidden||!(at(home)||won&&at(clearing));
      by('interact').textContent=at(home)?'Z 返回神殿':'Z 再次挑战';
      canvas.dataset.x=travel.x;canvas.dataset.y=travel.y;
    }else{
      const inHall=place==='hall',width=inHall?hallRoom.widthPx:fieldRoom.widthPx,ground=inHall?176:160;
      const h=side.hero,x=h.x-width/2,y=ground-h.y;
      cast.group.position.set(-width/2,ground+.4,0);cast.group.rotation.x=0;
      drawSideCast(library,side,'west-hyrule',(key,sheet,frame,x,bottom,options)=>cast.sprite(key,sheet,frame,x,-bottom,options),true);
      shadow.position.set(x,.45,1.5);shadow.material.opacity=Math.max(.23,1-y/75);
      light.draw(side.shots,side.tick,-width/2,ground);
      if(inHall)animateHall(ticks/60);else{
        by('health').value=profile.hp;
        by('remaining').textContent='敌人 '+side.actors.filter(a=>!a.dead).length+' / 2';
      }
      viewHeight=closeUp?67:Math.max(107,Math.min(150,112/aspect));const edge=Math.max(0,width/2+10-height*aspect/2);
      camX+=(T.MathUtils.clamp(x+h.facing*7,-edge,edge)-camX)*(1-Math.exp(-dt*5));
      targetX=camX+cameraKick(side);targetY=(closeUp?22:32)+y*(closeUp?.4:.19);targetZ=-2;
      by('coords').hidden=true;by('interact').textContent='↑ 查看石台';by('interact').hidden=!inHall||mode!=='playing'||Math.abs(h.x-368)>=36||!h.grounded;
      canvas.dataset.pose=h.frame;canvas.dataset.x=h.x.toFixed(1);canvas.dataset.facing=h.facing;canvas.dataset.enemies=inHall?'':side.actors.filter(a=>!a.dead).length;
    }
    canvas.dataset.beams=String(light.trails.size);
    height+=(viewHeight-height)*(1-Math.exp(-dt*8));
    const distance=frameStage(cam,targetX,targetY,targetZ,height,aspect,isMap);
    scene.fog.color.copy(scene.background);scene.fog.near=distance+5;scene.fog.far=distance+136;
    skyStrength.value=isMap ? .58 : 0;
    sun.target.position.set(targetX,targetY,targetZ);
    if(isMap)sun.position.copy(sun.target.position).addScaledVector(sunDirection,157);
    else sun.position.set(targetX-78,135,targetZ+108);
    const subject=cast.group.position;
    const hasEffects=!isMap&&(hasAttackFlashes||hasImpacts||cast.hasEffects||light.trails.size>0);
    const draw=(warm=false)=>tiltShift.render(scene,cam,isMap?subject.x:subject.x+side.hero.x,
      isMap?subject.y+7:subject.y-side.hero.y+15,isMap?subject.z:4,warm||hasEffects);
    if(isMap)draw();
    else combat.render(renderer,cam,side,'west-hyrule',place,draw);
  }
  function frame(now){
    const dt=Math.min(.06,(now-prev)/1000);prev=now;
    if(mode==='playing'){elapsed+=dt;while(elapsed>=1/60&&mode==='playing'){elapsed-=1/60;tick(Object.fromEntries([...held.values()].map(v=>[v,true])));}}
    draw(dt);requestAnimationFrame(frame);
  }
  enterHall();requestAnimationFrame(frame);
}
mount().catch(e=>{by('message').hidden=false;by('message').textContent='载入失败 · '+e.message;console.error(e);});
