import {bossTheatre} from './boss-theatre.js';
import {StageMotion,lightScene} from './stage-motion.js';
import {headLamp,aimHeadLamp} from './head-lamp.js';
import {frameStage} from './camera.js';
import {TiltShift} from './tilt-shift.js';
import {TitleDiorama} from './title-diorama.js';
import {ChainLift} from './chain-lift.js';
import {LockedPalaceDoor} from './locked-door.js';
import {doorProgress} from '../native/door-opening.js';
import {roomStock,skyInk} from './room-art.js';
import {streetEntrances,townSkyColor} from './town-street.js';
import {skyStrength,skyTime,sunDirection} from './daylight.js';
import * as T from 'three';
import {artUrl} from '../native/art.js';
import {drawSideCast,travelerSprite} from '../native/cast.js';
import {terrainAt,travelPosition} from '../native/world.js';
import {group,material as paperMaterial} from './card.js';
import {createSkyMaterial} from './scenic-prints.js';
import {palace,loadPalaceGlass} from './palace.js';
import {foldedMap,cell,bridgeHeight} from './map.js';
import {aliasesHallArt,battlefieldTheme,encounterArtSlot,fitEncounterArt,outdoorColors} from './battlefield.js';
import {PrintedCast} from './printed-cast.js';
import {SwordLight} from './sword-light.js';
import {SpellEffects} from './spell-effects.js';
import {ImpactBursts} from '../native/impact-burst.js';
import {AttackFlashes} from '../native/attack-flashes.js';
import {DarkLinkMist} from '../native/dark-link-mist.js';
import {DarkLinkEffects} from '../native/dark-link-effects.js';
import {FallingStoneBridge} from '../native/stone-bridge-art.js';
import {stoneBridgeLayout} from '../native/stone-bridge.js';
import {CaveContours} from '../native/cave-contours.js';
import {BossBarrier} from '../native/boss-barrier.js';
import {CombatPreload} from '../native/combat-preload.js';
import {atlasPose,linkPose} from '../native/link-poses.js';
import {cameraKick,roomHits} from '../native/hit-feedback.js';
import {platforms,roomBackdrop,releaseGeometry,townDoors} from './rooms.js';

export const QUALITY_PRESETS={
  high:{label:'高',pixelRatio:1.6,shadowSize:2048,samples:4,blurScale:1},
  medium:{label:'中',pixelRatio:1.25,shadowSize:1024,samples:2,blurScale:.65},
  low:{label:'低',pixelRatio:1,shadowSize:512,samples:0,blurScale:0},
};
function isEmptyObj(obj){
  if(!obj)return true;
  for(const _ in obj)return false;
  return true;
}
function floorRevisionKey(room,side){
  const bridgeTiles=stoneBridgeLayout(room,side)?.tiles;
  const noBroken=isEmptyObj(side.broken);
  const noAdded=isEmptyObj(side.added);
  const noDecor=isEmptyObj(side.decor);
  const noDoors=!side.openDoors?.length;
  if(noBroken&&noAdded&&noDecor&&noDoors)return '';
  const broken=bridgeTiles&&!noBroken?Object.keys(side.broken).filter(i=>!bridgeTiles.has(Number(i))):side.broken;
  return JSON.stringify([broken,side.added,side.decor,side.openDoors]);
}

export class CampaignStage {
  constructor(canvas,lib,{quality='high'}={}){
    this.lib=lib;
    this.canvas=canvas;
    this.materials=new Map();
    this.quality=Object.hasOwn(QUALITY_PRESETS,quality)?quality:'high';
    const preset=QUALITY_PRESETS[this.quality];
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:false});
    this.renderer.localClippingEnabled=true;
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,preset.pixelRatio));
    this.contextLost=false;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{this.contextLost=false;if(this.frameState)this.draw(this.frameState,this.frameMap);});
    this.tiltShift=new TiltShift(this.renderer,{samples:preset.samples,blurScale:preset.blurScale});
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.theatre=new T.Scene();this.lens=new T.PerspectiveCamera(31,1,.5,1200);this.theatre.fog=new T.Fog('#a9b6b0',180,350);
    this._bgColor=new T.Color();this.theatre.background=this._bgColor;
    this._atlasLightOffset=new T.Vector3(-225,400,390);
    this.ambient=new T.HemisphereLight('#fff9eb','#a99ca6',1.35);this.theatre.add(this.ambient);
    this.motion=new StageMotion(this.theatre);
    this.headLamp=headLamp(this.theatre);
    this.practical=new T.PointLight('#ffc082',0,135,2);this.theatre.add(this.practical);
    this.combatLight=new T.PointLight('#ffe0a0',0,125,2);this.theatre.add(this.combatLight);
    const key=this.key=new T.DirectionalLight('#fff0da',2.1);key.castShadow=true;key.shadow.mapSize.set(preset.shadowSize,preset.shadowSize);
    Object.assign(key.shadow.camera,{left:-155,right:155,top:130,bottom:-130,far:390});key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.0005;key.shadow.normalBias=.18;
    this.theatre.add(key,key.target);
    this.hall=group(this.theatre,384,-176,0);
    this.land=group(this.theatre);this.regions=new Map();
    this.endingPage=document.createElement('div');this.endingPage.className='paper-ending-page';
    this.endingPage.hidden=true;canvas.parentElement.append(this.endingPage);
    this.roomGroup=group(this.theatre);this.encounterArt=new WeakMap();
    const {effectLayer}=this.tiltShift;
    this.figures=new PrintedCast(this.theatre,file=>this.materials.get(artUrl(file))?.map.image,effectLayer);
    this.beams=new SwordLight(this.theatre,effectLayer);
    this.paperImpacts=new ImpactBursts(this.theatre,effectLayer);
    this.paperAttackFlashes=new AttackFlashes(this.theatre,effectLayer);
    this.paperDarkLinkMist=new DarkLinkMist(this.theatre,effectLayer);
    this.paperDarkLinkEffects=new DarkLinkEffects(this.theatre,effectLayer,true);
    this.paperStoneBridge=new FallingStoneBridge(this.theatre,true);
    this.paperCaveContours=new CaveContours(this.theatre);
    this.paperBossBarrier=new BossBarrier(this.theatre,effectLayer,true);
    this.spellEffects=new SpellEffects(this.theatre,effectLayer);
    this.paperCombat=new CombatPreload(this.theatre,lib,this.paperImpacts,this.beams,this.figures.combatFrame.bind(this.figures),effectLayer);
    this.resize=new ResizeObserver(()=>{if(!canvas.hidden&&this.frameState)this.draw(this.frameState,this.frameMap);});
    this.resize.observe(canvas);
  }
  setQuality(level){
    if(!Object.hasOwn(QUALITY_PRESETS,level)||level===this.quality)return;
    this.quality=level;
    const preset=QUALITY_PRESETS[level];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,preset.pixelRatio));
    this.tiltShift.setQuality({samples:preset.samples,blurScale:preset.blurScale});
    if(this.key.shadow.mapSize.x!==preset.shadowSize){
      this.key.shadow.mapSize.set(preset.shadowSize,preset.shadowSize);
      this.key.shadow.map?.dispose();
      this.key.shadow.map=null;
    }
    if(this.frameState&&!this.canvas.hidden)this.draw(this.frameState,this.frameMap);
  }
  async prepare(files){
    const [maps]=await Promise.all([
      loadPalaceGlass(),
      Promise.all(files.filter(Boolean).map(async p=>{
        const texture=await this.lib.texture(p),key=texture.userData.url;
        if(!this.materials.has(key))this.materials.set(key,{map:texture});
      })),
    ]);
    this.fire??=palace(this.hall,maps);
  }
  thumbnail(){
    if(this.frameState&&!this.contextLost)this.draw(this.frameState,this.frameMap);
    const thumb=document.createElement('canvas');thumb.width=128;thumb.height=104;
    thumb.getContext('2d').drawImage(this.canvas,0,0,128,104);
    return thumb.toDataURL('image/png');
  }
  warmShaders(){
    if(this._shadersWarmed||this.contextLost)return;
    this._shadersWarmed=true;
    const warm=new T.Group();warm.position.set(0,0,0);warm.scale.setScalar(.02);
    const cleanups=[];
    const unit=new T.PlaneGeometry(1,1);
    const dummyTex=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);dummyTex.needsUpdate=true;
    const skyMat=createSkyMaterial(dummyTex,dummyTex);
    const addSample=(mat,layer=0,geo=unit)=>{
      const m=new T.Mesh(geo,mat);m.frustumCulled=false;m.layers.set(layer);warm.add(m);
    };
    addSample(paperMaterial('#aaba7c'),0);
    addSample(this.figures.material,0);
    addSample(this.figures.whiteInk,0);
    addSample(this.figures.surface('#382744',false),0);
    addSample(skyMat,0);
    const catalog=this.lib.catalog,hero=catalog?.hero;
    let stabGeo=null,weaponGeo=null;
    if(hero){
      for(const dir of [-1,1])for(const pose of Object.values(linkPose).flat()){
        const g=this.figures.geometry(hero,atlasPose(hero,pose,dir));
        if(dir===1&&pose===linkPose.stab)stabGeo=g;
      }
    }
    for(const sheet of [catalog?.items,catalog?.weapons,catalog?.projectiles]){
      if(!sheet?.frames)continue;
      for(const frame of Object.values(sheet.frames)){
        for(const pose of frame.poses?.length?frame.poses:[frame]){
          const g=this.figures.geometry(sheet,pose);
          if(!weaponGeo&&sheet!==catalog?.items&&g)weaponGeo=g;
        }
      }
    }
    if(stabGeo)addSample(this.figures.material,0,stabGeo);
    if(weaponGeo)addSample(this.figures.material,this.tiltShift.effectLayer,weaponGeo);
    this.paperImpacts.prepare(warm);
    this.paperAttackFlashes.warm(warm);
    cleanups.push(this.motion.warm());
    cleanups.push(this.paperDarkLinkEffects.warm(warm));
    cleanups.push(this.paperDarkLinkMist.warm());
    cleanups.push(this.paperStoneBridge.warm());
    cleanups.push(this.paperCaveContours.warm(warm));
    this.paperBossBarrier.warm(warm);
    const trails=this.beams.prepare(warm);
    this.theatre.add(warm);
    const w=Math.max(1,this.canvas.clientWidth||256),h=Math.max(1,this.canvas.clientHeight||208);
    if(w!==this.w||h!==this.h){this.w=w;this.h=h;this.renderer.setSize(w,h,false);}
    const prevPos=this.lens.position.clone(),prevQuat=this.lens.quaternion.clone();
    const prevAspect=this.lens.aspect,prevNear=this.lens.near,prevFar=this.lens.far;
    const prevHallVisible=this.hall.visible;
    this.lens.aspect=w/h;this.lens.near=.5;this.lens.far=200;
    this.lens.position.set(0,0,20);this.lens.lookAt(0,0,0);this.lens.updateProjectionMatrix();
    try{
      this.hall.visible=true;
      this.spellEffects.warm(()=>this.tiltShift.render(this.theatre,this.lens,0,0,0,true));
      this.hall.visible=false;
      this.tiltShift.render(this.theatre,this.lens,0,0,0,true);
    }finally{
      this.hall.visible=prevHallVisible;
      this.lens.position.copy(prevPos);this.lens.quaternion.copy(prevQuat);
      this.lens.aspect=prevAspect;this.lens.near=prevNear;this.lens.far=prevFar;this.lens.updateProjectionMatrix();
      this.beams.finishPrepare(trails);
      this.theatre.remove(warm);
      for(const fn of cleanups)fn?.();
      skyMat.dispose();dummyTex.dispose();unit.dispose();
    }
  }
  warmRegion(region){
    if(!region||this.regions.has(region)||!this.lib.maps?.[region])return;
    const root=group(this.land);root.visible=false;
    this.regions.set(region,{root,update:foldedMap(root,this.lib.maps[region],true,region)});
  }
  async prepareRoomArt(room,context,travel){
    if(!aliasesHallArt(room)||(room.slot===0&&context.areaSlot!==-1))return;
    const theme=battlefieldTheme(room,context,this.lib.manifest,terrainAt(travel,this.lib.maps[travel.region],travel.x,travel.y));
    const layouts=this.encounterArt.get(room)??new Map();
    const slot=encounterArtSlot(theme,room.group,this.lib.manifest);
    if(slot===null||layouts.has(theme))return;
    const source=await this.lib.room({...context,slot});
    await this.prepare([source.atlas]);
    layouts.set(theme,fitEncounterArt(room,source));this.encounterArt.set(room,layouts);
  }
  roomSet(room,side,theme){
    // A shared interior can have different occupants on another entry page.
    // Invited hosts and revealed entrances also change street facades in place.
    const doorsChanged=theme==='town'&&side.openDoors.length!==this.doorCount;
    if(room!==this.roomAsset || theme!==this.theme || side!==this.backdropSide || doorsChanged){
      this.backdropSide=side;this.doorCount=side.openDoors.length;
      this.streetDoors=theme==='town'?streetEntrances(room,side,this.lib.townRules.towns[side.townId]):[];
      for(const door of this.lockedDoors??[])door.dispose();
      releaseGeometry(this.roomGroup);this.roomAsset=room;this.theme=theme;this.floor=null;this.floorRevision=null;
      this.drawingRoom=this.encounterArt.get(room)?.get(theme)??room;
      this.stock=roomStock(this.materials.get(this.drawingRoom.atlas).map.image,this.drawingRoom);
      const backdrop=roomBackdrop(this.roomGroup,this.drawingRoom,theme,side,this.streetDoors,this.stock);
      this.lifts=side.actors.filter(a=>a.kind==='elevator').map(a=>new ChainLift(this.roomGroup,a,room));
      this.lockedDoors=side.actors.filter(a=>a.kind==='locked_door').map(a=>new LockedPalaceDoor(this.roomGroup,a));
      this.animateBoss=bossTheatre(this.roomGroup,side);
      this.canopy=backdrop.userData.canopy;
      this.skyDusk=backdrop.userData.dusk;
      this.animateSet=backdrop.userData.animateSet;
      this.streetWater=backdrop.userData.water;
      this.updateLighting=backdrop.userData.updateLighting;this.bounceField=backdrop.userData.bounceField;
    }
    for(const lift of this.lifts)lift.sync();
    for(const door of this.lockedDoors)door.sync(doorProgress(side,door.actor));
    const revision=floorRevisionKey(room,side);
    if(!this.floor||revision!==this.floorRevision){
      if(this.floor){this.roomGroup.remove(this.floor);releaseGeometry(this.floor);}
      this.floor=platforms(this.roomGroup,this.drawingRoom,side,theme,this.stock);
      if(['town','house','cellar'].includes(theme))townDoors(this.floor,room,side,this.streetDoors);
      this.floorRevision=revision;
    }
  }
  drawTitle(){
    this.titleDiorama??=new TitleDiorama();
    const canvas=this.canvas;
    const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.titleDiorama.draw(this.renderer,this.w,this.h,motion?performance.now()/1000:0);
    canvas.parentElement.classList.add('title-ready');
    if(!motion||this.titleFrame!==undefined)return;
    let last=0;
    const update=now=>{
      if(canvas.hidden||this.frameState.mode!=='title'){this.titleFrame=undefined;return;}
      if(canvas.clientWidth>0&&now-last>=1000/24){
        this.titleDiorama.draw(this.renderer,this.w,this.h,now/1000);
        last=now;
      }
      this.titleFrame=requestAnimationFrame(update);
    };
    this.titleFrame=requestAnimationFrame(update);
  }
  spellCast(side,event){
    this.spellEffects.cast(side,event);
  }
  draw(state,room,capture){
    if(!capture){this.frameState=state;this.frameMap=room;}
    if(this.contextLost)return;
    const w=capture?.width??Math.max(1,this.canvas.clientWidth);
    const h=capture?.height??Math.max(1,this.canvas.clientHeight);
    const ratio=Math.min(devicePixelRatio,QUALITY_PRESETS[this.quality].pixelRatio);
    if(!capture&&this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);
    if(w!==this.w||h!==this.h){this.w=w;this.h=h;this.renderer.setSize(w,h,false);}
    const {mode,travel,side,context}=state;
    const {canopyOn,canopyMask,canopyParams,bounceMap,bounceCount,bounceStrength}=this.tiltShift.uniforms;
    canopyOn.value=false;canopyMask.value=null;
    bounceMap.value=null;bounceCount.value=0;
    const dark=mode==='side'&&!state.interlude&&Boolean(side.dark);
    const hasAttackFlashes=this.paperAttackFlashes.draw(mode==='side'&&!state.interlude&&!dark?side:null,state.profile);
    this.paperCaveContours.draw(dark?room:null,side);
    const hasMist=this.paperDarkLinkMist.draw(mode==='side'&&!state.interlude?side:null);
    const hasDarkLink=this.paperDarkLinkEffects.draw(mode==='side'&&!state.interlude&&!dark?side:null);
    this.paperStoneBridge.draw(room,mode==='side'&&!state.interlude&&!dark?side:null);
    if(mode==='title'){
      this.endingPage.hidden=true;
      this.drawTitle();
      return;
    }
    if(this.titleFrame!==undefined){cancelAnimationFrame(this.titleFrame);this.titleFrame=undefined;}
    const world=mode==='world',ending=mode==='ending';
    const theme=mode==='side'?battlefieldTheme(room,context,this.lib.manifest,
      terrainAt(travel,this.lib.maps[travel.region],travel.x,travel.y)):null;
    const hall=ending||theme==='north-castle';
    const hasBarrier=this.paperBossBarrier.draw(room,mode==='side'&&!state.interlude&&!dark&&!hall?side:null);
    if(!ending)this.endingPage.hidden=true;
    if(state.interlude){
      this.endingPage.classList.add('interlude-print');
      this.endingPage.dataset.scene=state.interlude;
      const caption=state.interlude==='revive'?state.profile.name+'　·　余命 '+state.profile.lives:'游戏结束　·　加农归来';
      this.endingPage.textContent=caption;this.endingPage.hidden=false;
    }else this.endingPage.classList.remove('interlude-print');
    skyStrength.value=world ? .58 : 0;this.renderer.setViewport(0,0,w,h);this.hall.visible=hall;this.land.visible=world;this.roomGroup.visible=!world&&!hall&&!dark;
    const reduced=Boolean(capture)||this.motion.motionQuery.matches;
    if(this.lastPaperSide!==side){this.beams.reset();this.figures.resetTurns();this.lastPaperSide=side;}
    this.figures.begin(side?.tick??0,world||ending||reduced);
    const hasImpacts=this.paperImpacts.draw(mode==='side'?side:null);
    this.beams.root.visible=!world;
    const aspect=w/h;
    let x,y,z,viewH;
    this.ambient.intensity=1.4;this.key.intensity=2.25;this.practical.intensity=0;this.practical.color.setHex(0xffc082);
    this.combatLight.intensity=0;
    const stoneLight=theme==='palace'||theme==='cellar';
    this.key.color.setHex(stoneLight?0xf6f5ff:0xfff0da);
    this.ambient.color.setHex(stoneLight?0xf1f4ff:0xfff9eb);
    aimHeadLamp(this.headLamp,side,dark);
    if(world){
      const p=travelPosition(travel);x=(p.x/16-.5)*cell;z=(p.y/16-.5)*cell;y=0;
      if(!this.regions.has(travel.region)){
        const root=group(this.land);
        this.regions.set(travel.region,{root,update:foldedMap(root,this.lib.maps[travel.region],true,travel.region)});
      }
      for(const [region,entry] of this.regions)entry.root.visible=region===travel.region;
      this.regions.get(travel.region).update(travel.x,travel.y,false,travel.clock/60,travel.modified);
      this.figures.group.position.set(0,.7,0);this.figures.group.rotation.x=0;
      this.figures.group.scale.setScalar(1);
      const draw=(key,sheet,frame,wx,wz,opts={})=>{
        this.figures.sprite(key,sheet,frame,wx,travel.region==='west-hyrule'?bridgeHeight(wx,wz):0,{...opts,z:wz,scale:.8});
        const mesh=this.figures.meshes.get(key);if(mesh)mesh.rotation.x=-.42;
      };
      travelerSprite(travel,this.lib.manifest.actors,draw,x,z+2);
      travel.demons.forEach((d,i)=>draw('encounter'+i,this.lib.manifest.actors,this.lib.manifest.actors.frames[d.kind][(travel.clock>>3)&1],(d.x/16-.5)*cell,(d.y/16-.5)*cell));
      viewH=Math.max(112,Math.min(144,110/aspect));this._bgColor.set('#d2c4a2');this.theatre.background=this._bgColor;
    }else{
      if(!hall&&!dark){
        this.roomSet(room,side,theme);
        this.animateBoss?.(side.tick,this.motion.motionQuery.matches);
        this.animateSet?.(this.motion.motionQuery.matches?0:side.tick/60);
        if(this.streetWater)this.streetWater.material.uniforms.time.value=side.tick/60;
      }
      const townSky={town:townSkyColor(side?.townId),house:'#a29278',cellar:'#536469'};
      this._bgColor.set(hall?'#cdbda4':dark?'#000000':theme==='palace'?(side.slot===0?'#b5c9d4':'#535e5c'):theme==='cave'?'#363646':townSky[theme]??outdoorColors[theme]?.sky??room.backgroundcolor);
      this.theatre.background=this._bgColor;
      if(!hall&&!dark){
        const sky=skyInk(this.drawingRoom.backgroundcolor);
        this.theatre.background.lerp(sky,outdoorColors[theme]||theme==='town'?.14:.67);
      }
      if(dark){this.ambient.intensity=0;this.key.intensity=0;}
      else if(theme==='cave'){this.practical.position.set(side.hero.x-12,-side.hero.y+23,11);this.practical.intensity=900;}
      else if(theme==='house'||theme==='cellar'||theme==='palace'&&side.slot!==0){this.ambient.intensity=.57;this.key.intensity=.86;}
      this.figures.group.position.set(0,0,0);this.figures.group.rotation.x=0;this.figures.group.scale.setScalar(1);
      for(const mesh of this.figures.meshes.values())mesh.rotation.x=0;
      if(hall){
        this.fire(this.motion.motionQuery.matches?0:(side?.tick??state.endingFrame??0)/60);
        this.ambient.intensity=.56;this.key.intensity=1.35;
        if(ending){
          this.drawEnding(state.endingFrame);
          const wake=T.MathUtils.smoothstep(state.endingFrame,54,225);
          this.practical.position.set(382,-136,6);this.practical.color.set('#ffdb88');
          this.practical.intensity=100+800*wake;
        }
        else{
          const l=this.lib.scenes.ending.sleepingLayer;
          this.figures.sprite('sleeping',l,{x:0,y:16,width:32,height:9},363,-160,{z:-13});
        }
      }
      if(side){
        const decor=hall||dark?[]:this.lib.catalog.decorations?.rooms[side.group+':'+side.slot]??[];
        for(const [i,d] of decor.entries()){
          const sheet=this.lib.catalog.decorations,f=sheet.frames[d.kind];
          if(f)this.figures.sprite('furnishing'+i,sheet,f.poses?.[Math.floor(side.tick/(f.frameTicks??6))%f.poses.length]??f,d.x+f.width/2,-d.y-f.height,{z:-1});
        }
        drawSideCast(this.lib,side,room.style,
          (key,s,f,px,bottom,options)=>{
            if(key!=='link'||capture?.showHero!==false)this.figures.sprite(key,s,f,px,-bottom,options);
          },true,!hall,
          this.spellEffects.fairyReady(side));
        this.beams.draw(side.shots,side.tick,0,0,!dark);
      }else if(!ending)this.figures.sprite('link',this.lib.catalog.hero,3,384,-176,{z:2});
      viewH=hall?Math.min(204,Math.max(126,256/aspect)):Math.min(208,Math.max(154,room.widthPx/aspect));
      if(this.closeUp)viewH*=.72;
      const roomWidth=room?.widthPx??768;
      if(!ending&&!dark&&!capture&&!this.motion.motionQuery.matches)viewH*=1+.065*Math.max(0,1-side.tick/46)**3;
      viewH=Math.min(viewH,roomWidth/aspect);
      const half=Math.min(room?.widthPx/2||384,viewH*aspect/2);
      const maxX=(room?.widthPx??768)-half;
      const baseX=capture?.focusX??side?.hero.x??384;
      const baseY=T.MathUtils.clamp((side?.hero.y??176)-34,viewH/2,208-viewH/2);
      const lock=side?.bossLock&&side.bossLock.unlockedAt===null?side.bossLock:null;
      const arenaCenter=lock?(lock.left+lock.right)/2:baseX;
      if(capture||ending||!side||reduced){
        this._camSide=side;this._lookAhead=0;
        this._camX=T.MathUtils.clamp(arenaCenter,half,maxX);
        this._camY=baseY;
      }else{
        const targetAhead=lock?0:(side.hero.facing||1)*20;
        if(this._camSide!==side){
          this._camSide=side;
          this._lookAhead=targetAhead;
          this._camX=T.MathUtils.clamp(arenaCenter+targetAhead,half,maxX);
          this._camY=baseY;
        }else{
          this._lookAhead+=(targetAhead-this._lookAhead)*.09;
          const targetX=T.MathUtils.clamp(arenaCenter+(lock?0:this._lookAhead),half,maxX);
          this._camX+=(targetX-this._camX)*(lock?0.12:0.18);
          this._camY+=(baseY-this._camY)*.15;
        }
      }
      x=this._camX+cameraKick(side);
      y=-this._camY;z=-2;
      if(!dark&&!ending&&side&&this.quality!=='low'){
        const hits=roomHits(side);
        let lit=false;
        for(let i=hits.length-1;i>=0;i--){
          const hit=hits[i],age=side.tick-hit.tick;
          if(age>=0&&age<9){
            const fade=1-age/9;
            this.combatLight.color.setHex(hit.shield?0xb8e8ff:hit.hero?0xff9478:0xffd88a);
            this.combatLight.position.set(hit.x,-hit.y,13);
            this.combatLight.intensity=(hit.shield?440:380)*fade*fade;
            lit=true;break;
          }
        }
        if(!lit&&side.flash>0){
          this.combatLight.color.setHex(0xcbe8ff);
          this.combatLight.position.set(side.hero.x,-side.hero.y+18,16);
          this.combatLight.intensity=480;
          lit=true;
        }
        if(!lit&&side.shots?.length){
          const shot=side.shots.findLast(s=>s.owner==='hero'&&!s.dead);
          if(shot){
            this.combatLight.color.setHex(shot.kind==='fire'?0xff9b48:0xffe49e);
            this.combatLight.position.set(shot.x,-shot.y,14);
            this.combatLight.intensity=260;
          }
        }
      }
    }
    const climate=world?travel.region:ending?'north-castle':theme;
    const time=(world?travel.clock:ending?state.endingFrame:side.tick)/60;
    if(!dark)lightScene(this,climate,context?.palaceId,travel.clock,world||outdoorColors[theme]||theme==='town');
    const motionTime=this.motion.motionQuery.matches?0:time;
    const dusk=this.skyDusk?.value??0;
    if(world){this.ambient.intensity*=.82;this.key.intensity*=1.18;}
    if(!world&&!hall&&!dark){
      this.updateLighting?.(motionTime,dusk);
      if(this.canopy){
        canopyOn.value=true;canopyMask.value=this.canopy.mask;
        canopyParams.value.set(this.canopy.origin,this.canopy.span,1-dusk,motionTime);
      }
      if(outdoorColors[theme]||theme==='town'){
        this.ambient.intensity*=.70;this.key.intensity*=1.26;
        skyTime.value=motionTime;skyStrength.value=(theme==='forest'?.2:.43)*(1-dusk);
      }
    }
    const field=hall?this.hall.userData.bounceField:!dark&&!world&&this.bounceField;
    if(field){bounceMap.value=field.map;bounceCount.value=field.count;bounceStrength.value=field.strength;}
    this.motion.atmosphere(climate,x,y,z,time,world,dark,capture?.atlas);
    this.motion.hero(side,this.figures.meshes.get('link'),!world&&!dark&&!ending&&!capture);
    if(capture?.atlas){
      this.drawAtlasRoom(room);
      return;
    }
    const lens=this.lens;
    const distance=frameStage(lens,x,y,z,viewH,aspect,world);
    this.theatre.fog.color.copy(this.theatre.background);
    this.theatre.fog.near=distance+(world?-25:6);this.theatre.fog.far=distance+(world?165:theme==='town'?225:125);
    const shadow=this.key.shadow.camera;
    if(world){
      // At a pitched angle the far corners span more ground than the
      // centre line. Include them and the objects that cast into the view.
      const reach=viewH*(Math.max(1,aspect)*.78+1.3)+50;
      shadow.left=shadow.bottom=-reach;shadow.right=shadow.top=reach;shadow.far=reach*3;
      this.key.target.position.set(x,y,z);
      this.key.position.copy(this.key.target.position).addScaledVector(sunDirection,reach*1.5);
    }else{
      // A room's sun and shadow coverage are fixed from entrance to exit.
      const width=hall?830:room.widthPx,reach=width*.5+100;
      shadow.left=-reach;shadow.right=reach;shadow.bottom=-reach*.45-140;shadow.top=-shadow.bottom;
      shadow.far=reach*3+200;
      this.key.target.position.set(hall?384:width*.5,-104,-10);
      this.key.position.set(-65,125,110).normalize().multiplyScalar(reach*1.5+100).add(this.key.target.position);
    }
    shadow.updateProjectionMatrix();
    const hasSpellEffects=this.spellEffects.draw(mode==='side'?side:null,lens,room,this.figures.meshes);
    const hasEffects=hasAttackFlashes||hasMist||hasDarkLink||hasImpacts||hasSpellEffects||hasBarrier||this.figures.hasEffects||!world&&!ending&&this.beams.trails.size>0;
    const draw=(warm=false)=>{
      const render=()=>this.tiltShift.render(this.theatre,lens,world?x:side?.hero.x??384,
        world?7:-(side?.hero.y??176)+15,world?z:4,warm||hasEffects);
      if(warm)this.spellEffects.warm(render);
      else render();
    };
    if(world||ending||capture)draw();
    else this.paperCombat.render(this.renderer,lens,side,room?.style,hall?'hall':side?.dark?'dark':'day',draw);
  }
  drawAtlasRoom(room){
    const width=room.widthPx,height=room.heightPx;
    const lens=this.atlasLens??=new T.OrthographicCamera(0,1,0,-1,.5,1000);
    const cameraZ=400;
    lens.right=width;lens.bottom=-height;lens.position.z=cameraZ;lens.updateProjectionMatrix();
    // Show the thickness of the paper from above while leaving the collision
    // plane (z=0) aligned pixel-for-pixel with the atlas hit grid.
    const projection=lens.projectionMatrix.elements;
    projection[8]=.14*2/width;projection[9]=-.20*2/height;
    projection[12]+=projection[8]*cameraZ;projection[13]+=projection[9]*cameraZ;
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    const fog=this.theatre.fog,shadow=this.key.shadow.camera;
    const oldFrustum={left:shadow.left,right:shadow.right,top:shadow.top,bottom:shadow.bottom,far:shadow.far};
    this.theatre.fog=null;
    this.practical.intensity=0;
    const span=width/2+70;
    Object.assign(shadow,{left:-span,right:span,top:span,bottom:-span,far:1200});
    shadow.updateProjectionMatrix();
    this.key.target.position.set(width/2,-height/2,0);
    this.key.position.copy(this.key.target.position).add(this._atlasLightOffset);
    try{this.renderer.render(this.theatre,lens);}
    finally{
      this.theatre.fog=fog;
      Object.assign(shadow,oldFrustum);shadow.updateProjectionMatrix();
    }
  }
  drawEnding(t){
    const c=this.lib.scenes.ending;
    const figure=(key,s,x,y,z)=>this.figures.sprite(key,s,{x:0,y:0,width:s.width,height:s.height},x,y,{z});
    if(t<360){
      figure('ending-princess',t<225?c.sleepingLayer:c.awakeLayer,363,-160,-13);
      figure('ending-hero',c.raised,385,-176,3);
      if(t>54){const lift=T.MathUtils.smoothstep(t,54,138);figure('ending-relic',c.triforce,385,-145+lift*9+Math.sin(t/24)*.8,4);}
    }else{
      figure('ending-friends-link',c.link,352,-176,3);
      figure('ending-friends-zelda',c.zelda,372,-176,3);
    }
    const duration=c.lines.reduce((n,l)=>n+l.text.length,0)*c.letterIntervalFrames;
    let message='';
    if(t>=480+duration){
      const page=Math.min(c.pages.length-1,Math.floor((t-480-duration)/c.creditPauseFrames));
      message=c.pages[page].map(l=>l.text).join('\n');
    }else if(t>=360){
      let count=Math.floor((t-360)/c.letterIntervalFrames);
      message=c.lines.map(l=>{const part=l.text.slice(0,Math.max(0,count));count-=l.text.length;return part;}).join('\n').trimEnd();
    }
    if(this.endingPage.textContent!==message)this.endingPage.textContent=message;
    this.endingPage.hidden=!message;
  }
}
