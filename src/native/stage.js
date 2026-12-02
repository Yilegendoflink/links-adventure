import {headLamp,aimHeadLamp} from '../paper/head-lamp.js';
import {drawSideCast,travelerSprite} from './cast.js';
import {ImpactBursts} from './impact-burst.js';
import {AttackFlashes} from './attack-flashes.js';
import {DarkLinkMist} from './dark-link-mist.js';
import {DarkLinkEffects} from './dark-link-effects.js';
import {FallingStoneBridge} from './stone-bridge-art.js';
import {stoneBridgeLayout} from './stone-bridge.js';
import {CaveContours} from './cave-contours.js';
import {BossBarrier} from './boss-barrier.js';
import {PixelPalaceDoors} from './pixel-door.js';
import {CombatPreload} from './combat-preload.js';
import {cameraKick} from './hit-feedback.js';
import {PrintedCast} from '../paper/printed-cast.js';
import {SwordLight} from '../paper/sword-light.js';
import {drawSequence} from './cutscenes.js';
import * as THREE from 'three';
import { artUrl } from './art.js';
import { travelPosition } from './world.js';

const W=256,H=208;
function atlasMaterial(material,white){
  material.onBeforeCompile=s=>{
    s.uniforms.whiteInk={value:white};
    s.fragmentShader='uniform bool whiteInk;\n'+s.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\nif(whiteInk)diffuseColor.rgb=vec3(1.);');
  };
  return material;
}
function frameRect(sheet,id) {
  if(typeof id==="object")return id;
  if(sheet.frames && !Array.isArray(sheet.frames) && sheet.frames[id]?.width)return sheet.frames[id];
  const {frameWidth:width,frameHeight:height,columns}=sheet;
  return {x:(id%columns)*width,y:Math.floor(id/columns)*height,width,height};
}
function isEmptyObj(obj){
  if(!obj)return true;
  for(const _ in obj)return false;
  return true;
}
export class Stage {
  constructor(canvas,library,{printed=false}={}) {
    this.lib=library;
    this.renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:printed,preserveDrawingBuffer:false});
    this.contextLost=false;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{this.contextLost=false;if(this.frameState)this.draw(this.frameState,this.frameMap);});
    this.renderer.localClippingEnabled=true;
    if(printed)this.renderer.setPixelRatio(3);
    this.renderer.setSize(W,H,false);this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0);
    this.camera=new THREE.OrthographicCamera(0,W,0,-H,0.1,100);this.camera.position.z=10;
    this.tiles=new THREE.Group();this.tiles.name='Terrain';
    this.people=new THREE.Group();this.people.name='Actors and pickups';
    this.scene.add(this.tiles,this.people);this.frames=new Map();this.materials=new Map();this.tints=new Map();this.objects=new Map();
    if(!printed)this.pixelDoors=new PixelPalaceDoors(this.scene,file=>file&&this.materials.get(artUrl(file))?.map.image);
    this.impacts=new ImpactBursts(this.scene);
    this.attackFlashes=new AttackFlashes(this.scene);
    this.darkLinkMist=new DarkLinkMist(this.scene);
    this.darkLinkEffects=new DarkLinkEffects(this.scene);
    this.stoneBridge=new FallingStoneBridge(this.scene);
    this.caveContours=new CaveContours(this.scene);
    this.bossBarrier=new BossBarrier(this.scene,0,false);
    this.canvas=canvas;
    if(printed){
      this.litTileMaterials=new Map();
      this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      this.fill=new THREE.HemisphereLight(0xfff4df,0x8d817e,1.35);
      this.sun=new THREE.DirectionalLight(0xffefd3,2.15);this.sun.castShadow=true;
      Object.assign(this.sun.shadow.camera,{left:-170,right:170,top:160,bottom:-160,near:1,far:450});
      this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.mapSize.set(1024,1024);
      this.sun.shadow.bias=-.0005;this.sun.shadow.normalBias=.12;
      this.scene.add(this.fill,this.sun,this.sun.target);this.localLamp=headLamp(this.scene);
      this.cutouts=new PrintedCast(this.scene,file=>this.materials.get(artUrl(file))?.map.image);
      this.light=new SwordLight(this.scene);
    }
    this.combat=new CombatPreload(this.scene,library,this.impacts,this.light,(sheet,id,appearance)=>{
      const url=artUrl(sheet.image),mat=this.materials.get(url);
      if(!mat)return;
      return {geometry:this.geometry(url,frameRect(sheet,id)),material:this.surface(url,mat,appearance==='shadow'?'#382744':null,appearance==='white')};
    });
  }
  async prepare(files){
    await Promise.all(files.filter(Boolean).map(async p=>{
      const texture=await this.lib.texture(p),key=texture.userData.url;
      if(!this.materials.has(key))this.materials.set(key,atlasMaterial(new THREE.MeshBasicMaterial({
        map:texture,transparent:true,alphaTest:.01,depthTest:false,depthWrite:false,toneMapped:false,side:THREE.DoubleSide
      }),false));
    }));
  }
  geometry(url,rect) {
    const {x,y,width:w,height:h}=rect,key=[url,x,y,w,h].join('|');
    if(!this.frames.has(key)){
      const g=new THREE.PlaneGeometry(w,h),img=this.materials.get(url).map.image;
      const u=x/img.width,v=1-y/img.height,u2=(x+w)/img.width,v2=1-(y+h)/img.height;
      g.setAttribute('uv',new THREE.Float32BufferAttribute([u,v,u2,v,u,v2,u2,v2],2));
      this.frames.set(key,g);
    }
    return this.frames.get(key);
  }
  sprite(key,sheet,frame,x,bottom,{flip=false,z=2,angle=0,scale=1,tint=null,white=false}={}) {
    if(!sheet)return;
    if(this.cutouts && /^(link$|shadow-link|fairy-link|actor|traveler|encounter|reviving|princess|hero-final|final-link|final-zelda)/.test(key)){
      this.cutouts.sprite(key,sheet,frame,Math.round(x),-Math.round(bottom),{flip,z,scale,tint,white});return;
    }
    const url=artUrl(sheet.image),mat=this.materials.get(url);if(!mat)return;
    const rect=frameRect(sheet,frame);if(!rect.width||!rect.height)return;
    let mesh=this.objects.get(key);
    if(!mesh){mesh=new THREE.Mesh();mesh.name=key;this.people.add(mesh);this.objects.set(key,mesh);}
    mesh.geometry=this.geometry(url,rect);mesh.material=this.surface(url,mat,tint,white);
    mesh.visible=true;
    mesh.position.set(Math.round(x),-Math.round(bottom-rect.height*scale/2),z);
    mesh.scale.set(flip?-scale:scale,scale,1);mesh.rotation.z=angle;mesh.renderOrder=z;
  }
  surface(url,mat,tint,white){
    if(tint||white){
      const k=url+(white?'flash':tint);
      if(!this.tints.has(k)){
        const colored=atlasMaterial(mat.clone(),white);
        if(tint&&!white)colored.color.set(tint);
        this.tints.set(k,colored);
      }
      return this.tints.get(k);
    }
    return mat;
  }
  captions(lines,backing=false){
    // A single Unicode layer also supports user-entered names on the revive screen.
    if(!this.captionMesh){
      const paper=document.createElement('canvas');paper.width=W*2;paper.height=H*2;
      this.captionInk=paper.getContext('2d');this.captionInk.scale(2,2);
      const map=new THREE.CanvasTexture(paper);map.colorSpace=THREE.SRGBColorSpace;
      const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
      this.captionMesh=new THREE.Mesh(new THREE.PlaneGeometry(W,H),mat);
      this.captionMesh.position.set(W/2,-H/2,7);this.captionMesh.renderOrder=7;
      this.people.add(this.captionMesh);this.objects.set('scene-captions',this.captionMesh);
    }
    this.captionMesh.visible=true;
    const key=JSON.stringify([lines,backing]);if(key===this.captionKey)return;
    const c=this.captionInk;c.clearRect(0,0,W,H);c.textBaseline='top';c.textAlign='center';
    for(const [text,x,y,size,color='#fff3ce',width=W] of lines){
      if(!text)continue;
      c.font='bold '+size+'px "Microsoft YaHei", sans-serif';
      if(backing){
        const w=Math.min(width,c.measureText(text).width)+8;c.fillStyle='#241c23eb';c.fillRect(x-w/2,y-1,w,size+3);
      }
      c.fillStyle='#241d21';c.fillText(text,x+1,y+1,width);
      c.fillStyle=color;c.fillText(text,x,y,width);
    }
    this.captionMesh.material.map.needsUpdate=true;this.captionKey=key;
  }
  mapMesh(map,overrides,target=this.tiles) {
    for(const mesh of [...target.children]){target.remove(mesh);mesh.geometry.dispose();}
    const mat=this.materials.get(map.atlas),atlas=map.tilesets[0],img=mat.map.image;
    const tw=map.tilewidth,th=map.tileheight;
    for(const layer of map.layers.filter(l=>l.type==='tilelayer' && l.visible!==false && l.name!=='solid')){
      const positions=[],uvs=[],indices=[];
      layer.data.forEach((raw,i)=>{
        const replacement=overrides[i];
        const value=replacement===undefined?raw:replacement;
        if(!value)return;
        const id=(value&0x1fffffff)-1,x=(i%map.width)*tw,y=-Math.floor(i/map.width)*th;
        const u=id%atlas.columns*tw/img.width,v=1-Math.floor(id/atlas.columns)*th/img.height;
        const first=positions.length/3;positions.push(x,y,0,x+tw,y,0,x,y-th,0,x+tw,y-th,0);
        const flipX=!!(value&0x80000000),flipY=!!(value&0x40000000);
        for(const [tx,ty] of [[0,0],[1,0],[0,1],[1,1]])uvs.push(u+(flipX?1-tx:tx)*tw/img.width,v-(flipY?1-ty:ty)*th/img.height);
        indices.push(first,first+2,first+1,first+1,first+2,first+3);
      });
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);
      let surface=mat;
      if(this.litTileMaterials){
        if(!this.litTileMaterials.has(mat)){
          this.litTileMaterials.set(mat,new THREE.MeshLambertMaterial({map:mat.map,side:THREE.DoubleSide,alphaTest:.01}));
        }
        surface=this.litTileMaterials.get(mat);g.computeVertexNormals();
      }
      const mesh=new THREE.Mesh(g,surface);mesh.name=map.name??layer.name;
      mesh.receiveShadow=Boolean(this.litTileMaterials);target.add(mesh);
    }
  }
  draw(state,map) {
    this.frameState=state;this.frameMap=map;
    if(this.contextLost)return;
    const {mode,side,travel}=state;
    const dark=mode==='side'&&!state.interlude&&Boolean(side.dark??(map.darkWithoutCandle&&!state.profile.inventory.candle));
    const effectSide=mode==='side'&&!state.interlude&&!dark?side:null;
    this.caveContours.draw(dark?map:null,side);
    this.cutouts?.begin();
    this.impacts.draw(effectSide);
    this.attackFlashes.draw(effectSide,state.profile);
    this.darkLinkMist.draw(effectSide);
    this.darkLinkEffects.draw(effectSide);
    this.stoneBridge.draw(map,effectSide);
    this.bossBarrier.draw(map,effectSide);
    if(this.light && this.lastSide!==side){this.light.reset();this.lastSide=side;}
    if(this.light)this.light.root.visible=Boolean(effectSide);
    for(const obj of this.objects.values())obj.visible=false;
    if(this.pixelDoors)this.pixelDoors.root.visible=false;
    this.tiles.visible=mode!=='title' && mode!=='ending';
    if(mode==='ending' || state.interlude){drawSequence(this,state);}
    else if(mode==='title'){
      this.camera.position.set(0,0,10);this.scene.background.set(0x000000);
      for(const [i,l] of this.lib.title.layers.entries())if(artUrl(l.image)!==artUrl(this.lib.scenes.intro.logo))this.sprite('title'+i,{image:l.image,frameWidth:l.width,frameHeight:l.height,columns:1},0,l.x+l.width/2,l.y+l.height-18);
      this.captions([['塞尔达传说Ⅱ',128,30,12,'#e7c183'],['林克的冒险',128,48,28]]);
    }else{
      let overrides={};
      if(mode==='world'){
        for(const [key,id] of Object.entries(travel.modified)){
          const [r,x,y]=key.split('/');if(r===travel.region)overrides[Number(y)*map.width+Number(x)]=id+1;
        }
      }else{
        Object.assign(overrides,side.decor??{},side.added??{});
        for(const key of Object.keys(side.broken??{}))overrides[key]=0;
        const bridge=stoneBridgeLayout(map,side);
        if(bridge)for(const tile of bridge.tiles.keys())overrides[tile]=0;
      }
      const revision=isEmptyObj(overrides)?'':JSON.stringify(overrides);
      if(!dark&&(this.lastMap!==map || this.lastRevision!==revision)){this.mapMesh(map,overrides);this.lastMap=map;this.lastRevision=revision;}
      this.scene.background.set(map.backgroundcolor??'#000000');
      if(mode==='world')this.drawWorld(state,map);else this.drawRoom(state,map,dark);
    }
    if(this.cutouts){
      this.fill.intensity=dark?0:1.35;this.sun.intensity=dark?0:2.15;
      const cx=this.camera.position.x+W/2,cy=this.camera.position.y-H/2;
      this.sun.target.position.set(cx,cy,0);this.sun.position.set(cx-60,cy+95,125);
      aimHeadLamp(this.localLamp,side,dark);
    }
    if(state.interlude)this.renderer.render(this.scene,this.camera);
    else this.combat.render(this.renderer,this.camera,side,map?.style,'atlas');
  }
  drawWorld({travel},map) {
    const p=travelPosition(travel),sheet=this.lib.manifest.actors;
    this.camera.position.x=Math.round(Math.max(0,Math.min(map.width*16-W,p.x-W/2)));
    this.camera.position.y=-Math.round(Math.max(0,Math.min(map.height*16-H,p.y-H/2)));
    travelerSprite(travel,sheet,this.sprite.bind(this),p.x,p.y+8);
    travel.demons.forEach((d,i)=>this.sprite('encounter'+i,sheet,sheet.frames[d.kind][(travel.clock>>3)&1],d.x,d.y+8));
  }
  drawRoom({side},map,dark) {
    this.camera.position.x=Math.round((side.cameraX??0)+cameraKick(side));this.camera.position.y=0;
    const lib=this.lib.catalog;
    this.tiles.visible=!dark;
    this.scene.background.set(dark?0x000000:side.flash>0 && (side.flash&2)?0x6b6085:map.backgroundcolor??'#000000');
    const animationFrame=(f,time)=>f.poses?.length?f.poses[Math.floor(time/(f.frameTicks??6))%f.poses.length]:f;
    const decorations=dark?[]:lib.decorations?.rooms[side.group+":"+side.slot]??[];
    decorations.forEach((d,i)=>{const f=lib.decorations.frames[d.kind];if(f)this.sprite("furnishing"+i,lib.decorations,animationFrame(f,side.tick),d.x+f.width/2,d.y+f.height);});
    drawSideCast(this.lib,side,map.style,(key,...args)=>{
      if(!dark||key==='link'||key==='fairy-link')this.sprite(key,...args);
    },Boolean(this.light));
    if(!dark)this.pixelDoors?.draw(side,lib.actors[map.style]);
    if(!dark)this.light?.draw(side.shots,side.tick,0,0);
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
    const warm=new THREE.Group();warm.scale.setScalar(0);
    const cleanups=[];
    this.impacts.prepare(warm);
    this.attackFlashes.warm(warm);
    cleanups.push(this.darkLinkEffects.warm(warm));
    cleanups.push(this.darkLinkMist.warm());
    cleanups.push(this.stoneBridge.warm());
    cleanups.push(this.caveContours.warm(warm));
    this.bossBarrier.warm(warm);
    this.scene.add(warm);
    try{this.renderer.compile(this.scene,this.camera);}
    finally{
      this.scene.remove(warm);
      for(const fn of cleanups)fn?.();
    }
  }
}
