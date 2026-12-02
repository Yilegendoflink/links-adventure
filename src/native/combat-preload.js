import * as T from 'three';
import {atlasPose,linkPose} from './link-poses.js';
import {deelerParts} from './cast.js';

// Some actors introduce another sprite on contact, on death or through a spell.
const extraActors={
  helmethead:[34],rebonack:[10],giant_bot:[4],hidden_jar:[1],
  townsfolk_source:[25,26,27,28],fish_source:[16],moby_source:[30],
  moblin_source:[34],tinsuit_source:[12],mau_source:[28]
};

export class CombatPreload {
  constructor(scene,library,impacts,beam,frame,effectLayer){
    Object.assign(this,{scene,library,impacts,beam,frame,effectLayer});
    this.lighting=new Map();
  }
  render(renderer,camera,side,style,lighting,draw=()=>renderer.render(this.scene,camera)){
    const variant=!this.lighting.has(lighting);
    if(!variant&&this.side===side){draw(false);return;}
    const warm=new T.Group();
    const dir=new T.Vector3();
    camera.updateMatrixWorld();
    camera.getWorldDirection(dir);
    warm.position.copy(camera.position).addScaledVector(dir,20);
    warm.scale.setScalar(.01);
    const uploaded=this.lighting.get(lighting)??new WeakSet();
    const add=(sheet,pose,appearance,force=false,layer=0)=>{
      const asset=this.frame(sheet,pose,appearance);
      if(!asset?.geometry||(!force&&uploaded.has(asset.geometry)))return;
      uploaded.add(asset.geometry);
      const m=new T.Mesh(asset.geometry,asset.material);
      m.frustumCulled=false;m.castShadow=m.receiveShadow=Boolean(this.beam);m.layers.set(layer);warm.add(m);
    };
    const lib=this.library.catalog,hero=lib.hero;
    const poses=(sheet,frame,layer)=>{
      for(const pose of frame.poses?.length?frame.poses:[frame])add(sheet,pose,undefined,false,layer);
    };
    if(variant){
      for(const dir of [-1,1])for(const pose of Object.values(linkPose).flat())add(hero,atlasPose(hero,pose,dir));
      for(const sheet of [lib.items,lib.projectiles,lib.weapons]){
        if(!sheet)continue;
        const layer=sheet===lib.items?0:this.effectLayer;
        for(const frame of Object.values(sheet.frames))poses(sheet,frame,layer);
      }
      const travelers=this.library.manifest.actors;
      for(const pose of travelers.frames.fairy)add(travelers,pose);
      const relic=this.library.scenes.ending.triforce;
      add(relic,{x:0,y:0,width:relic.width,height:relic.height});
      add(hero,atlasPose(hero,linkPose.hurt,1),'white',true);
      this.impacts.prepare(warm);
    }
    if(side&&style){
      const sheet=lib.actors[style],ids=new Set();
      for(const a of side.actors){
        ids.add(a.id);
        if(a.behavior==='thread')for(const pose of sheet.frames[a.id]?.poses??[]){
          const {body,silk}=deelerParts(pose);add(sheet,body);add(sheet,silk);
        }
        if(a.kind==='geldarm')for(const pose of sheet.frames[a.id]?.poses??[]){
          add(sheet,{...pose,height:16});add(sheet,{...pose,y:pose.y+pose.height-16,height:16});
        }
        for(const id of extraActors[a.kind]??[])ids.add(id);
        if(a.hostile)ids.add(4); // Spell can turn this enemy into a bot.
        if(a.drawHero)add(hero,atlasPose(hero,linkPose.idle,1),'shadow',true);
      }
      let actorFlash=true;
      for(const id of ids){
        const frame=sheet.frames[id];if(!frame)continue;
        poses(sheet,frame);
        if(actorFlash){add(sheet,frame.poses?.[0]??frame,'white',true);actorFlash=false;}
      }
    }
    // Submit real buffers using the current scene lights, fog and shadow pass.
    // A hidden or frustum-culled object would skip the GPU work entirely.
    this.scene.add(warm);
    const trails=variant?this.beam?.prepare(warm):null;
    try{
      draw(Boolean(trails?.length)||variant&&this.effectLayer!==undefined);
      this.lighting.set(lighting,uploaded);this.side=side;
    }finally{
      this.beam?.finishPrepare(trails);
      this.scene.remove(warm);
    }
    // Present the same clean pass as subsequent frames after all temporary
    // meshes, effect visibility and beam uniforms have been restored.
    draw(false);
  }
}
