import * as T from 'three';
import {burstTicks,roomHits} from './hit-feedback.js';

// A pointed contact star gives way to five narrow paper slivers moving away
// from the blow. Both the mesh frames and the live mesh slots are reusable.
const rays = [[.2,17], [.98,14], [2.42,10], [-1.12,17], [-2.68,9]];
function burstFrame(age, [flash, spark, edge]) {
  const positions=[], colors=[], color=new T.Color();
  function triangle(a,b,c,ink) {
    color.setHex(ink);
    for(const [x,y] of [a,b,c]){
      positions.push(x,y,0);colors.push(color.r,color.g,color.b);
    }
  }
  if(age<6){
    const size=1-age/6;
    const points=Array.from({length:8},(_,i)=>{
      const angle=i*Math.PI/4+.14, radius=(i%2?1.8:i%4?6:8)*size;
      return [Math.cos(angle)*radius,Math.sin(angle)*radius];
    });
    points.forEach((p,i)=>triangle([0,0],p,points[(i+1)%8],flash));
  }
  const t=age/burstTicks;
  for(const [angle,reach] of rays){
    const c=Math.cos(angle),s=Math.sin(angle),r=3+reach*t*(2-t);
    const length=(2.8+1.5*Math.sin(Math.PI*t))*(1-t),width=(1-t)*1.15;
    const x=c*r,y=s*r-3*t*t;
    const tip=[x+c*length,y+s*length],tail=[x-c*length,y-s*length];
    const left=[x-s*width,y+c*width],right=[x+s*width,y-c*width];
    triangle(tip,left,tail,spark);triangle(tail,right,tip,edge);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g;
}
const frames=Array.from({length:burstTicks},(_,age)=>burstFrame(age,[0xfff9e9,0xfff2ce,0xffad65]));
const shieldFrames=Array.from({length:burstTicks},(_,age)=>burstFrame(age,[0xf5ffff,0xbaf4ff,0x55cbff]));
const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true});
const hurtMaterial=material.clone();hurtMaterial.color.setHex(0xffc2a8);

export class ImpactBursts {
  constructor(parent,effectLayer){
    this.group=new T.Group();this.group.name='Hit sparks';parent.add(this.group);
    this.effectLayer=effectLayer;
    this.reserve();this.reserve();
  }
  reserve(){
    const mesh=new T.Mesh(frames[0],material);mesh.visible=false;mesh.renderOrder=6;
    if(this.effectLayer!==undefined)mesh.layers.set(this.effectLayer);
    this.group.add(mesh);return mesh;
  }
  prepare(warm){
    for(const [i,geometry] of [...frames,...shieldFrames].entries()){
      const mesh=new T.Mesh(geometry,i%2?hurtMaterial:material);
      if(this.effectLayer!==undefined)mesh.layers.set(this.effectLayer);
      mesh.frustumCulled=false;warm.add(mesh);
    }
  }
  draw(side){
    let count=0;
    for(const hit of roomHits(side)){
      const age=side.tick-hit.tick;
      if(age<0||age>=burstTicks)continue;
      const mesh=this.group.children[count++]??this.reserve();
      mesh.visible=true;mesh.geometry=(hit.shield?shieldFrames:frames)[age];mesh.material=hit.hero?hurtMaterial:material;
      mesh.position.set(hit.x,-hit.y,5.5);mesh.scale.x=hit.direction;
    }
    for(let i=count;i<this.group.children.length;i++)this.group.children[i].visible=false;
    return count>0;
  }
}
