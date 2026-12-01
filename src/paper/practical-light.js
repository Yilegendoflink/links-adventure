import {finish} from './accent-materials.js';
import * as T from 'three';
import {group,box,line,shape,diamond,batch} from './card.js';

// A cone of illuminated vellum: alpha fades across the beam as well as
// along it. Depth-testing lets pillars, the actor and the suspended dust pass in front.
function shaft(g,x,y,z,span,reach,slant,tint,strength){
  const pos=[],colors=[],indices=[],color=new T.Color(tint);
  const bands=[[-1,0],[-.57,.58],[0,1],[.48,.72],[1,0]];
  for(const [level,alpha] of [[0,.12],[.12,.78],[.70,.42],[1,0]]){
    for(const [v,density] of bands){
      pos.push(x+level*slant+v*span*(.30+level),y-reach*level,z+level*9);
      colors.push(color.r,color.g,color.b,strength*alpha*density);
    }
  }
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const n=row*5+col;indices.push(n,n+1,n+5,n+1,n+6,n+5);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));geo.setIndex(indices);
  const m=new T.Mesh(geo,rayInk);g.add(m);
}
const rayInk=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
export function chapelLight(g){
  for(let i=-5;i<=5;i++){
    if(i===0)continue;
    const x=i*72-(i===-1?14:0);
    shaft(g,x-4,59,-26,13,61,26,'#ffc990',.38);
    shaft(g,x+3,53,-25,8,60,24,i%2?'#bcb2ef':'#92e3dc',.31);
  }
}
// The plate lies against the wall. The upper and lower arms meet out in
// front of it so the flame can light the masonry behind the socket.
export function wallTorch(parent,x,y,wallZ){
  const bracket=group(parent,x,y,wallZ),iron='#665953';
  finish(box(bracket,0,0,0,4.4,8,1.4,iron),'iron',iron);
  for(const by of [-2.65,2.65])finish(diamond(bracket,0,by,.8,.52,.58,iron),'brass','#caa570');
  const arm=group(bracket,-.4,0,1);arm.rotation.y=-Math.PI/2;
  finish(line(arm,0,-2.5,6.4,.5,0,1,iron),'iron',iron);
  finish(line(arm,0,1.2,6.4,.5,0,.75,iron),'iron',iron);
  line(bracket,-.3,-2,1.2,6.3,7,.98,'#896340',1);
  finish(shape(bracket,[[-1.4,3.7],[2.6,3.7],[3.2,6.4],[-2,6.4]],iron,6.5,1.4),'iron',iron);
  batch(bracket);
  const f=group(parent,x+.65,y+6.25,wallZ+7.7);
  for(const [outline,ink,z] of [
    [[[-2.25,0],[-2.55,3],[-1.1,5.4],[-.3,9.2],[1.2,7.2],[1,5],[2.25,6.1],[2.7,3.2],[1.6,.2]],'#ff9638',0],
    [[[-1.55,.2],[-1.6,2.8],[.3,5.6],[.6,3.95],[1.45,4.3],[1.45,1.3],[.65,.18]],'#ffe392',.52]
  ])shape(f,outline,ink,z,.32).material=lanternInk(ink);
  return f;
}

// Each emitter owns its lights for the lifetime of the room. Store the
// diffuse bounce positions once; the compositor samples them in world space.
export function fixtureLights(parent,sources,flames=true){
  if(!sources.length)return;
  const data=new Float32Array(sources.length*4),world=new T.Vector3();
  const fixtures=sources.map((source,i)=>{
    const lamp=new T.PointLight(flames?'#ffaa54':'#ffcb8c',0,100,2);
    lamp.position.copy(source.position);lamp.position.y+=flames?2.6:0;lamp.position.z+=2;
    const key=new T.SpotLight(flames?'#ffc174':'#ffe2ab',0,135,.90,.72,2);
    key.position.copy(lamp.position);key.target.position.copy(lamp.position);
    key.target.position.y-=26;key.target.position.z+=32;
    // Keep a fixed shadow caster in the central bay. All the other
    // emitters still illuminate their own walls, floor and passing actors.
    key.castShadow=i===Math.floor(sources.length/2);
    if(key.castShadow){
      key.shadow.mapSize.set(512,512);key.shadow.bias=-.0005;
      key.shadow.normalBias=.14;key.shadow.camera.near=1;
    }
    parent.add(lamp,key,key.target);lamp.getWorldPosition(world);
    data.set([world.x,world.y-10,world.z+14,1],4*i);
    return {source,lamp,key};
  });
  const map=new T.DataTexture(data,sources.length,1,T.RGBAFormat,T.FloatType);map.needsUpdate=true;
  const field=parent.userData.bounceField={map,count:sources.length,strength:0};
  parent.userData.disposeFixtureShadow=()=>{
    map.dispose();for(const {key} of fixtures)if(key.castShadow)key.shadow.dispose();
  };
  return (time,dusk=0)=>{
    field.strength=flames?.88:.1+.85*dusk;
    for(const {source,lamp,key} of fixtures){
      if(flames){
        const x=source.position.x,wave=Math.sin(time*6.4+x)+.48*Math.sin(time*11.2-x);
        source.scale.set(1-.07*wave,1+.10*wave,1);source.rotation.z=.065*wave;
      }
      lamp.intensity=flames?1900*source.scale.y:280+1250*dusk;
      key.intensity=flames?2900*source.scale.y:400+2200*dusk;
    }
  };
}
export function lanternGallery(g,room,theme){
  const street=theme==='town';
  if(!street&&!['house','cellar','palace'].includes(theme))return;
  if(theme==='palace'&&room.slot===0&&room.backgroundcolor!=='#000000')return;
  const metal=group(g),lamps=group(g),sources=[];
  for(let x=74;x<room.widthPx;x+=151){
    const col=Math.floor(x/16);
    let row=room.height-1;
    while(row>2&&!(room.solid[row*room.width+col]&&!room.solid[(row-1)*room.width+col]))row--;
    if(row<=2)continue;
    const ground=-row*16;
    let ceiling=row-1;
    while(ceiling>=0&&!room.solid[ceiling*room.width+col])ceiling--;
    const clearance=(row-ceiling-1)*16;
    if(clearance<19)continue;
    const height=Math.min(42,clearance-4),y=ground+height,z=-5;
    if(!street){
      // House shell faces are at -47. The palace masonry and cellar
      // lining have nearer printed faces. Embed the back of the fitting.
      const wallZ=theme==='house'?-46.7:theme==='cellar'?-36.8:-37.8;
      sources.push(wallTorch(g,x,ground+Math.max(4,Math.min(38,clearance-24)),wallZ));continue;
    }
    const ink='#f2bb78';
    line(metal,x-4,ground,x-4,y+6,z,theme==='town'?1.3:.82,'#725741');
    box(metal,x-4,ground+.85,z,3.2,1.7,3,'#8b745b');
    finish(line(metal,x-4,y+5,x+1,y+5,z,.8,'#a17a50'),'iron','#685d51');
    line(metal,x+1,y+5,x+1,y+2,z,.51,'#bf915e');
    const a=group(metal,x+1,y,z);
    finish(shape(a,[[-3,0],[0,2.1],[3,0],[2.3,-1],[-2.3,-1]],'#6c5350',0,1),'brass','#b29161');
    sources.push(group(g,x+1,y-2.8,z+.4));
    const lamp=diamond(a,0,-2.8,.15,1.9,2.8,ink);
    lamp.material=lanternInk(ink);
    for(const sign of [-1,1])line(a,sign*2.4,-.3,sign*1.4,-5.1,1.2,.35,'#896d51');
    box(a,0,-5.1,.7,3.3,.65,1.2,'#745c43');
    shaft(lamps,x+1,y-3,z+1,9,height+2,3,ink,.52);
  }
  batch(metal);return fixtureLights(g,sources,!street);
}
const lanternMaterials=new Map();
function lanternInk(ink){
  if(!lanternMaterials.has(ink))lanternMaterials.set(ink,new T.MeshBasicMaterial({color:ink}));
  return lanternMaterials.get(ink);
}
