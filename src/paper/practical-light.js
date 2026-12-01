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
export function lanternGallery(g,room,theme){
  const underground=['palace','cave','cellar'].includes(theme);
  const domestic=theme==='house'||theme==='town';
  if(!underground&&!domestic)return;
  const metal=group(g),lamps=group(g);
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
    const ink=theme==='cave'?'#77c7bf':'#f2bb78';
    line(metal,x-4,ground,x-4,y+6,z,theme==='town'?1.3:.82,'#725741');
    box(metal,x-4,ground+.85,z,3.2,1.7,3,'#8b745b');
    finish(line(metal,x-4,y+5,x+1,y+5,z,.8,'#a17a50'),'iron','#685d51');
    line(metal,x+1,y+5,x+1,y+2,z,.51,'#bf915e');
    const a=group(metal,x+1,y,z);
    finish(shape(a,[[-3,0],[0,2.1],[3,0],[2.3,-1],[-2.3,-1]],'#6c5350',0,1),'brass','#b29161');
    const lamp=diamond(a,0,-2.8,.15,1.9,2.8,ink);
    lamp.material=lanternInk(ink);
    for(const sign of [-1,1])line(a,sign*2.4,-.3,sign*1.4,-5.1,1.2,.35,'#896d51');
    box(a,0,-5.1,.7,3.3,.65,1.2,'#745c43');
    shaft(lamps,x+1,y-3,z+1,9,height+2,3,ink,.52);
  }
  batch(metal);
}
const lanternMaterials=new Map();
function lanternInk(ink){
  if(!lanternMaterials.has(ink))lanternMaterials.set(ink,new T.MeshBasicMaterial({color:ink}));
  return lanternMaterials.get(ink);
}
