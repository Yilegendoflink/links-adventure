import {finish} from './accent-materials.js';
import {cloudLight,skyTime,skyStrength} from './daylight.js';
import {lakeSurface} from './water.js';
import * as T from 'three';
import {group,mesh,shape,box,disc,line,diamond,batch} from './card.js';

export const home={x:23,y:22}, clearing={x:27,y:22}, cell=14;
const regionalStock={
  'death-mountain':['#9c816e','#886e65','#c6a179','#a98772','#d9b485','#aa9c70','#777d67','#8d8970','#ad8c82','#c5aa82','#a35849','#937966','#58898a','#79a5a2','#b6a084','#a98b72'],
  'east-hyrule':['#978b78','#9a7b68','#d6bc92','#a48368','#ddbb93','#a6b58b','#78977c','#88a299','#bca799','#dcc59c','#b47660','#a99079','#568f9c','#76a9ad','#ae9b83','#ab927e'],
  'maze-island':['#81928a','#788680','#d5c296','#9b9677','#cfbd9b','#99af91','#6c9184','#85a195','#a6a29c','#d3c198','#ad7863','#9a9181','#52888f','#83a9a3','#a59d89','#9a9381']
};
const westernStock=['#a29172','#968064','#e0c989','#b59462','#ddbb9f','#a0b970','#6f965f','#85a080','#b1a09a','#e7ca83','#be6951','#aa8a68','#63969d','#86b3ad','#af9a78','#a28b74'];
function noise(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);}
// Four original road cells cross open water. Keep those cells walkable in the
// simulation and cut the channel into both the printed page and reflection mask.
const bridgeFirst=home.x+2,bridgeLast=home.x+5;
export function bridgeHeight(x,z){
  if(Math.abs(z-home.y*cell)>cell*.53)return 0;
  const a=(bridgeFirst-.68)*cell,b=(bridgeLast+.68)*cell;
  return 2.2*Math.max(0,Math.min(1,(x-a)/5,(b-x)/5));
}
function sheetMap(map,region){
  const paint=regionalStock[region]??westernStock;
  const res=24,w=map.width,h=map.height,cn=document.createElement('canvas');cn.width=w*res;cn.height=h*res;
  const c=cn.getContext('2d'),data=map.layers[0].data.slice();
  for(let i=0;i<data.length;i++)if(data[i]===4)data[i]=13; // visible channel under each mapped bridge
  if(region==='west-hyrule')for(let x=bridgeFirst;x<=bridgeLast;x++)data[home.y*w+x]=13;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const t=data[y*w+x]-1,X=x*res,Y=y*res;
    const water=t===12||t===13;
    c.fillStyle=water?paint[5]:paint[t];c.fillRect(X,Y,res,res);
    if(water)continue;
    // A hatched seam only along a change of terrain, like overlaid papers on a relief map.
    if(x&&data[y*w+x-1]!==t+1){c.fillStyle='#534a3924';c.fillRect(X,Y,1.8,res);}
    if(y&&data[(y-1)*w+x]!==t+1){c.fillStyle='#f7e8bc77';c.fillRect(X,Y,res,1.3);}
    for(let k=0;k<4;k++){
      const px=X+2+noise(x*5+k,y+81)*19,py=Y+3+noise(x*7+k,y+45)*18;
      c.strokeStyle=water?'#bee0cb80':t===9?'#bc94604a':'#5e764d65';c.lineWidth=.9;c.beginPath();
      c.moveTo(px-1.6,py);if(water)c.quadraticCurveTo(px+1,py+1.8,px+5,py);
      else if(t===5||t===6){c.lineTo(px,py+1.3);c.lineTo(px+1.6,py-1.5);}else c.lineTo(px+1.7,py+.5);c.stroke();
    }
  }
  // Trace the lake boundaries on tile edges, then round each folded-paper corner.
  const edges=new Map(),stride=w+1;
  const sea=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&[13,14].includes(data[y*w+x]);
  function edge(x,y,u,v){
    const a=y*stride+x,list=edges.get(a)??[];list.push(v*stride+u);edges.set(a,list);
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(sea(x,y)){
    if(!sea(x,y-1))edge(x,y,x+1,y);if(!sea(x+1,y))edge(x+1,y,x+1,y+1);
    if(!sea(x,y+1))edge(x+1,y+1,x,y+1);if(!sea(x-1,y))edge(x,y+1,x,y);
  }
  const lakes=new Path2D();
  while(edges.size){
    const start=edges.keys().next().value,points=[];let key=start;
    do{points.push([(key%stride)*res,Math.floor(key/stride)*res]);const e=edges.get(key),next=e.pop();if(!e.length)edges.delete(key);key=next;}while(key!==start);
    const first=points[0],last=points.at(-1);lakes.moveTo((first[0]+last[0])/2,(first[1]+last[1])/2);
    points.forEach(([x,y],i)=>{const [nx,ny]=points[(i+1)%points.length];lakes.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);});lakes.closePath();
  }
  c.fillStyle='#699d9b';c.fill(lakes,'evenodd');c.save();c.clip(lakes,'evenodd');
  for(const [width,color] of [[10,'#a4c1aa'],[5,'#dcce9f'],[2,'#8b9275']]){c.lineWidth=width;c.strokeStyle=color;c.stroke(lakes);}
  c.strokeStyle='#c3d9c48c';c.lineWidth=1.2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(sea(x,y)){
    for(let i=0;i<2;i++){const X=(x+noise(x+i*7,y))*res,Y=(y+noise(y+i*3,x))*res;
      c.beginPath();c.moveTo(X-3,Y);c.quadraticCurveTo(X,Y+2,X+4,Y-.4);c.stroke();}
  }
  c.restore();
  const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const field=new T.Mesh(new T.PlaneGeometry(w*cell,h*cell),cloudLight(new T.MeshStandardMaterial({map:tex,roughness:1})));
  field.rotation.x=-Math.PI/2;field.position.set((w-1)*cell/2,0,(h-1)*cell/2);field.receiveShadow=true;return {field,water:lakeSurface(w*cell,h*cell,field.position,cn,lakes)};
}
function pine(g,x,y,z,s,green){
  const tree=group(g,x,y,z);tree.scale.setScalar(s);
  box(tree,0,2,0,1.4,4,1.2,'#846950');
  for(const [a,col] of [[0,green],[1.42,'#547656']]){
    const cross=group(tree);cross.rotation.y=a;
    shape(cross,[[-4.5,2],[-2.2,5],[-3.5,5],[-1.6,8],[-2.5,8],[0,12],[2.4,8],[1.45,8],[3.5,5],[2.3,5],[4.4,2]],col,0,.32);
  }
  shape(tree,[[-2.7,4],[-.1,6.5],[-.1,4.65]],'#a4ae7c',.42,.12);
}
export function grove(g,x,z,s=1){
  const cl=group(g,x,0,z);cl.scale.setScalar(s);
  pine(cl,-2.7,0,1,.79,'#61805d');pine(cl,2.4,0,-2,.94,'#799266');pine(cl,2.9,0,2.5,.55,'#456e59');
}
function mountainRanges(root,map){
  const data=map.layers[0].data,w=map.width,h=map.height;
  const mountain=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&data[y*w+x]===12;
  // Shared seam heights make adjacent mountain cells one folded landform.
  // A seam on the boundary stays low; a pass or cave entrance stays open.
  function vertex(x,y){
    const col=Math.floor(x),row=Math.floor(y);
    const interior=mountain(col,row)&&mountain(Math.ceil(x)-1,row)&&
      mountain(col,Math.ceil(y)-1)&&mountain(Math.ceil(x)-1,Math.ceil(y)-1);
    const crest=1-Math.abs(Math.sin(x*.54+y*.61+1.3*Math.sin(y*.46)));
    const rise=interior?3.3+crest*8.8+2.4*Math.sin(x*.64-y*.28):.45;
    return [(x-.5)*cell,rise,(y-.5)*cell];
  }
  const mat=cloudLight(new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
  const shale=new T.Color('#987961'),crest=new T.Color('#d2ba91'),color=new T.Color();
  for(let by=0;by<h;by+=12)for(let bx=0;bx<w;bx+=12){
    const positions=[],colors=[];
    function facet(a,b,c){
      const height=(a[1]+b[1]+c[1])/3;
      color.copy(shale).lerp(crest,Math.min(.9,height/16));
      for(const point of [a,b,c]){positions.push(...point);colors.push(color.r,color.g,color.b);}
    }
    for(let y=by;y<Math.min(h,by+12);y++)for(let x=bx;x<Math.min(w,bx+12);x++)if(mountain(x,y)){
      for(const dy of [0,.5])for(const dx of [0,.5]){
        const u=x+dx,v=y+dy,a=vertex(u,v),b=vertex(u+.5,v),c=vertex(u,v+.5),d=vertex(u+.5,v+.5);
        if(Math.abs(a[1]-d[1])<Math.abs(b[1]-c[1])){facet(a,c,d);facet(a,d,b);}
        else{facet(a,c,b);facet(b,c,d);}
      }
    }
    if(!positions.length)continue;
    const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.computeVertexNormals();
    const ridge=new T.Mesh(geom,mat);ridge.castShadow=ridge.receiveShadow=true;root.add(ridge);
  }
}
function temple(g){
  box(g,0,.65,0,13,1.3,7,'#a18d70');
  for(const dx of [-4.8,-1.6,1.6,4.8])box(g,dx,4,1,1.6,6,2,'#dfd0a2');
  box(g,0,7.3,0,13.4,1.5,6,'#b5a078');
  shape(g,[[-7.3,8],[0,10.2],[7.3,8]],'#e7d5ac',-3,6);
  shape(g,[[-4.5,8.2],[0,9.55],[4.5,8.2]],'#97856a',3.08,.2);
  diamond(g,0,8.8,3.35,.88,.64,'#dfbb77');
}
function broadleafStand(g){
  for(const [x,z,h] of [[-2.9,1,7.7],[2.2,-2,11],[3,2.8,5.5]]){
    const b=group(g,x,0,z);shape(b,[[-1,0],[-.6,h*.5],[-2.8,h*.73],[-.5,h*.65],[1.6,h],[1,h*.51],[1.2,0]],'#8a7052',0,.65);
    for(const [yaw,ink] of [[.15,'#668561'],[1.51,'#57785e']]){
      const crown=group(b,0,h*.68,0);crown.rotation.y=yaw;
      shape(crown,[[-4.3,0],[-4.8,1.6],[-3.6,3.2],[-2.4,3.3],[-1.6,4.5],[.1,4.8],[1.2,4],[3.1,4],[4.3,2.5],[4.2,.7],[2.7,-.6],[1,-.8],[-.5,-1.4],[-2.7,-1]],ink,0,.25);
      shape(crown,[[-3.8,1.7],[-3.2,2.9],[-2,3],[-1.3,4.1],[.1,4.3],[.8,3.3],[-.8,2.8],[-1.5,1.9]],'#97aa78',.31,.16);
    }
  }
}
function webbedRock(g){
  outcrop(g);
  const rays=[[-5.8,1],[-5,7],[0,10],[5.4,6.8],[5.6,1]];
  for(const [x,y] of rays)line(g,0,3.6,x,y,1,.24,'#e2d6b0');
  for(const scale of [.5,.85])for(let j=1;j<rays.length;j++){
    const [a,b]=rays[j-1],[c,d]=rays[j];line(g,a*scale,3.6+(b-3.6)*scale,c*scale,3.6+(d-3.6)*scale,1.1,.2,'#e2d6b0');
  }
}
function tower(g,x,z,s){
  const a=group(g,x,0,z);a.scale.setScalar(s);
  mesh(a,new T.CylinderGeometry(2.1,2.5,7,8),'#e6d2a8',0,3.5,0);
  mesh(a,new T.ConeGeometry(2.9,5,8),'#6e6475',0,9,0);box(a,0,4.6,2,.65,1.8,.25,'#695a56');
}
function fortress(g){
  box(g,0,1.1,0,13,2.2,10,'#9f8469');box(g,0,4,0,10,5,7,'#d7c49d');
  for(const x of [-4.5,4.5])for(const z of [-3,3])tower(g,x,z,.87);
  tower(g,0,-.5,1.4);box(g,0,2.7,3.7,2.6,3.2,.45,'#66565a');
}
function flag(g){
  line(g,-.2,.2,0,12.3,0,.65,'#734f36');shape(g,[[0,12],[7,11.2],[5.4,9.3],[7.3,7.9],[0,8.8]],'#b64e3e',.3,.4);diamond(g,2.6,10.1,.81,1.05,1.1,'#f7d992');
}
function meadow(g){
  const leaf=[[0,0],[-2.4,1.4],[-3.6,4.7],[-.8,3.4]];
  for(const [x,z,yaw] of [[-2,0,-.5],[2,-1,2.1],[1,1,.6]]){
    const stem=group(g,x,0,z);stem.rotation.y=yaw;
    shape(stem,leaf,'#66855f',0,.19);
    shape(stem,[[0,0],[-3.6,4.7],[-.8,3.4]],'#94ac71',.2,.12);
    line(stem,0,0,.7,4.4,.25,.34,'#617648');
    disc(stem,.7,4.7,.35,1.55,'#db846c',6);
    disc(stem,.7,4.8,.65,.67,'#f7d78b',6);
  }
}
function waterLilies(g){
  for(const [x,z,r] of [[-2,.8,2.3],[1.8,-.6,3],[3,2.8,1.4]]){
    const pad=group(g,x,.38,z);pad.rotation.x=-Math.PI/2;
    shape(pad,[[0,0],[r,-.32*r],[.8*r,-.78*r],[0,-r],[-.86*r,-.65*r],[-r,.35*r],[-.42*r,.91*r],[.57*r,.82*r],[r,.16*r]],'#719773',0,.14);
  }
  const bloom=group(g,1.8,.6,-.6);
  for(const yaw of [.24,1.78]){
    const fold=group(bloom);fold.rotation.y=yaw;
    shape(fold,[[-2.3,2.6],[-.75,2],[0,3.8],[.8,2],[2.15,2.9],[1.65,.75],[0,0],[-1.55,.72]],'#edd5bc',0,.17);
    diamond(fold,0,1.6,.2,.8,1,'#d79180');
  }
}
function outcrop(g){
  for(const [x,z,s] of [[-1,-.4,1],[2.7,.6,.56],[-3.5,1.2,.37]]){
    const slab=group(g,x,0,z);slab.scale.setScalar(s);
    shape(slab,[[-2.7,0],[-2.1,4.8],[-.4,7.1],[1.7,6.3],[2.4,0]],'#a99986',0,.65);
    shape(slab,[[-.4,7.1],[1.7,6.3],[2.4,0],[.25,1.9]],'#d2bf9f',.68,.14);
    line(slab,-2.1,2.1,-.1,3.4,.8,.32,'#786f62');
  }
}
function heron(g,x,z){
  const bird=group(g,x,.38,z);
  for(const leg of [-.85,.75])line(bird,leg,.1,leg+.3,3.8,0,.31,'#785f4a');
  shape(bird,[[-4.6,5],[-1,3.4],[1.3,3.9],[2.8,4.9],[1.7,7.5],[2.4,8.1],[3.4,7.8],[3.2,8.9],[1.7,9.2],[.5,7.6],[1.3,5.6],[-.8,6.3]],'#e3dec6',0,.26);
  shape(bird,[[-4.4,5],[-.8,6],[1.1,5.1],[-.7,4.3]],'#849a9e',.29,.16);
  shape(bird,[[3,8.8],[6,8.1],[3,8.1]],'#cc955a',.25,.12);
  disc(bird,2.7,8.55,.47,.2,'#505655',8);
}
// Give each spatial batch exact instance bounds. The main camera, the water
// reflection and the shadow camera each cull against their own frustum.
function makeScatter(root,build){
  const source=new T.Group();build(source);batch(source);
  const instances=group(root),chunks=new Map(),dummy=new T.Object3D();
  return {
    reset(){
      for(const mesh of instances.children)mesh.dispose();
      instances.clear();chunks.clear();
    },
    put(x,z,scale,yaw){
      const key=Math.floor(x/(12*cell))+','+Math.floor(z/(12*cell));
      let transforms=chunks.get(key);
      if(!transforms){transforms=[];chunks.set(key,transforms);}
      dummy.position.set(x,0,z);dummy.rotation.y=yaw;dummy.scale.setScalar(scale);
      dummy.updateMatrix();transforms.push(dummy.matrix.clone());
    },
    finish(){
      for(const transforms of chunks.values())for(const part of source.children){
        const mesh=new T.InstancedMesh(part.geometry,part.material,transforms.length);
        transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));
        mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=true;
        instances.add(mesh);
      }
      chunks.clear();
    }
  };
}
function homeCauseway(root){
  const castle=group(root,home.x*cell,0,home.y*cell-6.7);fortress(castle);batch(castle);
  const bridge=group(root,home.x*cell,0,home.y*cell);
  const left=(bridgeFirst-home.x-.68)*cell,right=(bridgeLast-home.x+.68)*cell,boards=28;
  const deck=x=>bridgeHeight(home.x*cell+x,home.y*cell);
  for(let i=0;i<boards;i++){
    const a=left+i*(right-left)/boards,b=left+(i+1)*(right-left)/boards;
    const plank=box(bridge,(a+b)/2,(deck(a)+deck(b))/2-.22,0,Math.hypot(b-a,deck(b)-deck(a))-.09,.44,9.6,i%4===1?'#cbab81':'#b8956c');
    plank.rotation.z=Math.atan2(deck(b)-deck(a),b-a);
  }
  for(const z of [-4.35,4.35]){
    box(bridge,(left+right)/2,1.28,z,right-left-8,1.1,.85,'#805d46');
    for(let i=0;i<=4;i++){
      const x=left+4+i*(right-left-8)/4,y=deck(x);
      box(bridge,x,(y+3.3)/2-.1,z,.8,y+3.5,.8,'#795b45');
      if(i<4)line(bridge,x,y+2.7,x+(right-left-8)/4,deck(x+(right-left-8)/4)+2.7,z,.52,'#af8960',.68);
    }
  }
  // Stone abutments and small reed beds break up the smooth paper shoreline.
  for(const x of [left+4,(left+right)/2,right-4])for(const z of [-3.8,3.8]){
    finish(mesh(bridge,new T.CylinderGeometry(.6,1.25,3,5),'#99846a',x,.25,z),'stone','#a59a88');
    finish(box(bridge,x,1.85,z,1.28,.48,1.28,'#746756'),'iron','#686c6e');
    finish(box(bridge,x,2.15,z,1.55,.55,1.55,'#ebd3a2'),'stone','#d5c4a7');
  }
  for(const [x,z] of [[-9,-16],[11,15],[38,9],[53,-11],[62,10],[-29,21]]){
    const tuft=group(bridge,x,0,z);
    for(let i=-2;i<=2;i++){
      const h=2+noise(x+i,z)*4;
      line(tuft,i*.8,0,i*1.2,h,0,.16,'#6b754b');
      if(i%2===0)box(tuft,i*1.2,h,0,.48,1.25,.4,'#956a44');
    }
  }
  heron(bridge,-22,19);heron(bridge,44,-13);
  batch(bridge);
}
export function foldedMap(root,map,campaign=false,region='west-hyrule'){
  const {field,water}=sheetMap(map,region);root.add(field,water);mountainRanges(root,map);
  const forest=makeScatter(root,g=>grove(g,0,0)),woods=makeScatter(root,broadleafStand);
  const flowers=makeScatter(root,meadow),lilies=makeScatter(root,waterLilies),rocks=makeScatter(root,outcrop);
  const webs=makeScatter(root,webbedRock),graves=makeScatter(root,g=>{
    box(g,0,2.2,0,.85,4.4,.5,'#c6bbb1');box(g,0,3,0,3.2,.76,.54,'#c6bbb1');
  });
  const scatters=[forest,woods,flowers,lilies,rocks,webs,graves],terrain=map.layers[0].data;
  const waterTile=id=>id===13||id===14;
  const entrances=new Set((map.locations??[]).map(loc=>loc.y*map.width+loc.x));
  if(region==='west-hyrule')homeCauseway(root);
  const camp=group(root,clearing.x*cell,0,clearing.y*cell-3);
  if(!campaign){flag(camp);batch(camp);}
  {
    const sites=group(root);
    const locations=new Map((map.locations??[]).map(loc=>[loc.y*map.width+loc.x,loc]));
    for(const [index,raw] of terrain.entries()){
      const loc=locations.get(index),x=index%map.width,y=Math.floor(index/map.width),t=raw-1;
      if(t>3||!campaign&&t!==3||loc?.reveal||(region==='west-hyrule'&&x===home.x&&y===home.y))continue;
      const site=group(sites,x*cell,0,y*cell-(t===3?0:2));
      if(t===1){
        shape(site,[[-6,0],[-5,4],[-2,7],[2,7.6],[5,5],[6,0]],'#9a9286',-1.3,1.4);
        shape(site,[[-3,0],[-2.6,3.5],[-.9,4.8],[1.8,4.2],[3.2,0]],'#424352',.35,.3);
      }else if(t===2){temple(site);}
      else if(t===3){
        if(waterTile(terrain[index-1])||waterTile(terrain[index+1]))site.rotation.y=Math.PI/2;
        for(let j=0;j<6;j++)box(site,(j-2.5)*cell/6,.28,0,cell/6-.1,.55,7,'#c8a779');
        for(const z of [-3.7,3.7]){box(site,0,1.6,z,cell,.55,.55,'#a28461');box(site,-6,1,z,1,2.2,1,'#967958');}
      }
      else{
        for(const [dx,dz,k] of [[-2.6,-2,.77],[2.7,-1.6,.67],[.4,1.7,1]]){
          const house=group(site,dx,0,dz);house.scale.setScalar(k);
          box(house,0,2,0,4.5,4,3.6,'#ddc49b');
          shape(house,[[-3.4,4],[0,7.3],[3.4,4]],region==='east-hyrule'?'#597684':'#a56250',-2.3,4.6);
          box(house,-.65,1.15,1.83,.94,2.3,.23,'#685951');
          box(house,1.05,2.35,1.89,.9,1.1,.24,'#f3d58a');
          box(house,-1.35,6,-.95,.8,2.6,.8,'#997b6a');
        }
      }
      if(loc?.slot===11||loc?.slot===52){const f=group(site,5.8,1,0);f.scale.setScalar(.68);flag(f);}
    }
    batch(sites);
  }
  const marker=mesh(camp,new T.RingGeometry(4.6,5.15,32),'#a34839',0,.22,3);marker.rotation.x=-Math.PI/2;
  const changes=group(root);
  const paint=regionalStock[region]??westernStock;
  let revision;
  return (x,y,won,time,modified={})=>{
    const next=JSON.stringify(modified);
    if(next!==revision){
      changes.traverse(o=>o.geometry?.dispose());changes.clear();
      for(const [key,tile] of Object.entries(modified)){
        const [area,col,row]=key.split('/');if(area!==region)continue;
        const site=group(changes,Number(col)*cell,0,Number(row)*cell);
        box(site,0,.07,0,cell,.14,cell,paint[tile]);
        if(tile===2)temple(site);
        if(tile===0){
          box(site,0,2,0,6,4,5,'#dbc399');
          shape(site,[[-4,4],[0,7.5],[4,4]],'#a56250',-3,6);
        }
      }
      batch(changes);
      for(const scatter of scatters)scatter.reset();
      for(let j=0;j<map.height;j++)for(let i=0;i<map.width;i++){
        const override=modified[region+'/'+i+'/'+j];
        const id=override??terrain[j*map.width+i]-1,n=noise(i,j);
        const X=i*cell+(n-.5)*4,Z=j*cell+(noise(j,i)-.5)*4;
        if(id===6||id===5&&override===undefined&&n>.87){
          const stand=Math.sin(i*.45)+Math.cos(j*.54)+n*.6>0?woods:forest;
          stand.put(X,Z,id===6?.89+n*.31:.52+n*.18,n*1.25-.55);
        }
        const index=j*map.width+i;
        if(id===14)rocks.put(i*cell,j*cell,1.5,n);
        if(id===15)webs.put(i*cell,j*cell,1.4,n*.4);
        if(id===8)graves.put(X,Z,.8+n*.25,n*.5);
        if(entrances.has(index))continue;
        if(id===5&&n>.56&&n<.76)flowers.put(X+3,Z-4,.8+n*.35,n*3);
        if(id===4&&n>.55)rocks.put(X+3,Z-3,.7+n*.4,n-.5);
        if(waterTile(terrain[index])&&n>.79){
          const shore=[[0,-1],[1,0],[0,1],[-1,0]].find(([dx,dy])=>{
            const nx=i+dx,ny=j+dy;
            return nx>=0&&ny>=0&&nx<map.width&&ny<map.height&&!waterTile(terrain[ny*map.width+nx]);
          });
          if(shore)lilies.put(X+shore[0]*2.6,Z+shore[1]*2.6,.55+noise(j+43,i)*.49,n*4);
        }
      }
      for(const scatter of scatters)scatter.finish();
      revision=next;
    }
    water.material.uniforms.time.value=time;skyTime.value=time;skyStrength.value=.58;
    marker.visible=!campaign&&!won;
  };
}
