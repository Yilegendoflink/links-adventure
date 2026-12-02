import {cloudLight} from './daylight.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const materials=new Map();
let seed=937;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const paper=document.createElement('canvas');paper.width=paper.height=256;
const ink=paper.getContext('2d'),pixels=ink.createImageData(256,256);
for(let i=0;i<pixels.data.length;i+=4){
  const c=Math.round(231+random()*24);
  pixels.data.set([c,c,c,255],i);
}
ink.putImageData(pixels,0,0);ink.lineWidth=.65;
for(let i=0;i<1800;i++){
  const x=random()*256,y=random()*256;
  ink.strokeStyle=i%2?'#9e917d49':'#fffffba0';
  ink.beginPath();ink.moveTo(x,y);ink.lineTo(x+random()*6-3,y+random()*2);ink.stroke();
}
const fibre=new T.CanvasTexture(paper);fibre.wrapS=fibre.wrapT=T.RepeatWrapping;
export function material(color){
  if(!materials.has(color)){
    const m=new T.MeshStandardMaterial({color,roughness:.96,metalness:0,side:T.DoubleSide});
    m.onBeforeCompile=s=>{
      s.uniforms.paperFibre={value:fibre};
      s.vertexShader='varying vec2 paperUv;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 worldPaper=(modelMatrix*vec4(position,1.)).xyz;paperUv=(worldPaper.xy+worldPaper.z*vec2(.29,.86))*.064;');
      s.fragmentShader='varying vec2 paperUv; uniform sampler2D paperFibre;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.49,1.045,texture2D(paperFibre,paperUv).r);');
    };
    const wrapped=cloudLight(m);
    wrapped.customProgramCacheKey=()=>'paper-fibre-cloud-v1';
    materials.set(color,wrapped);
  }
  return materials.get(color);
}
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
export function mesh(g,geo,col,x=0,y=0,z=0){
  const m=new T.Mesh(geo,material(col));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m;
}
export function box(g,x,y,z,w,h,d,col){return mesh(g,new T.BoxGeometry(w,h,d),col,x,y,z);}
export function shape(g,points,col,z=0,depth=.35){
  const s=new T.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();
  return mesh(g,new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:8}),col,0,0,z);
}
export function disc(g,x,y,z,r,col,sides=24){const m=mesh(g,new T.CylinderGeometry(r,r,.28,sides),col,x,y,z);m.rotation.x=Math.PI/2;return m;}
export function line(g,x1,y1,x2,y2,z,w,col,d=.32){
  const m=box(g,(x1+x2)/2,(y1+y2)/2,z,w,Math.hypot(x2-x1,y2-y1),d,col);m.rotation.z=-Math.atan2(x2-x1,y2-y1);return m;
}
export function diamond(g,x,y,z,w,h,col){return shape(g,[[x,y+h],[x+w,y],[x,y-h],[x-w,y]],col,z);}
export function batch(root){
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert(),out=new Map(),old=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    const transform=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld);
    // Baking a mirror removes the object's negative scale. Reverse its triangles
    // so the renderer still lights the printed front and casts the correct shadow.
    const local=o.geometry.clone();
    if(transform.determinant()<0){
      const indices=local.index?Array.from(local.index.array):Array.from({length:local.attributes.position.count},(_,i)=>i);
      for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
      local.setIndex(indices);
    }
    const b=local.index?local.toNonIndexed():local;
    if(b!==local)local.dispose();
    b.applyMatrix4(transform);
    const arr=out.get(o.material)??[];arr.push(b);out.set(o.material,arr);old.add(o.geometry);
  });
  root.clear();for(const [mat,list] of out){
    const geom=mergeGeometries(list);const m=new T.Mesh(geom,mat);m.castShadow=m.receiveShadow=true;root.add(m);list.forEach(b=>b.dispose());
  }
  old.forEach(b=>b.dispose());
}
