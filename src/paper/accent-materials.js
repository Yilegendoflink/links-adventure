import * as T from 'three';
import {cloudLight} from './daylight.js';

// The map is a tile of physical detail. UVs are measured in stage units so a
// longer step has more mineral grains, rather than correspondingly larger ones.
const stocks={
  linen:{period:13,roughness:.92,metalness:0,relief:.14},
  brass:{period:9,roughness:.34,metalness:.65,relief:.06},
  iron:{period:12,roughness:.53,metalness:.48,relief:.12},
  stone:{period:25,roughness:.8,metalness:0,relief:.34},
  earth:{period:19,roughness:1,metalness:0,relief:.43}
};
const textures=new Map(),surfaces=new Map();
function stockTexture(type){
  if(textures.has(type))return textures.get(type);
  const size=128,pixels=new Uint8Array(size*size*4);
  let state=2038049;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const grains=Float32Array.from({length:16*16},random);
  const coarse=(x,y)=>grains[((y>>3)&15)*16+((x>>3)&15)];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const noise=random(),grain=coarse(x,y),a=2*Math.PI*x/size,b=2*Math.PI*y/size;
    let tone;
    if(type==='linen'){
      const over=((x>>2)+(y>>2))%2===0;
      tone=198+40*Math.cos((over?x:y)*Math.PI/2)+12*noise;
    }else if(type==='stone'){
      const seam=Math.abs(Math.sin(b*2+.8*Math.sin(a*2)+.18*Math.sin(a*6)));
      tone=212+20*(noise-.5)+15*grain-(seam<.09?32:0)+(noise>.97?18:0);
    }else if(type==='earth'){
      tone=182+60*noise+17*grain+11*Math.sin(b*3+.9*Math.sin(a*2));
      if(noise<.04)tone-=32;
    }else{
      tone=(type==='iron'?184:210)+18*Math.sin(2*b+.34*Math.sin(a))+18*noise+13*grain;
      if(y%23===4&&Math.sin(a*2+b)>.35)tone+=18;
    }
    const i=(y*size+x)*4;
    pixels[i]=pixels[i+1]=pixels[i+2]=T.MathUtils.clamp(tone,0,255);pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;
  textures.set(type,map);return map;
}
export function surface(type,color){
  const key=type+color;
  if(!surfaces.has(key)){
    const {roughness,metalness,relief}=stocks[type],map=stockTexture(type);
    surfaces.set(key,cloudLight(new T.MeshStandardMaterial({
      color,map,bumpMap:map,bumpScale:relief,roughness,metalness,side:T.DoubleSide
    })));
  }
  return surfaces.get(key);
}
export function finish(mesh,type,color){
  const {position,normal,uv}=mesh.geometry.attributes,period=stocks[type].period;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
    uv.setXY(i,(nx>nz&&nx>ny?z:x)/period,(ny>nz&&ny>=nx?z:y)/period);
  }
  mesh.material=surface(type,color);return mesh;
}

// Width, centre and hem can change down a hanging length. Pleats collapse at
// the cinch of a gathered curtain; free cloth bows between its fixed corners.
export function hangingCloth(parent,{x,y,z,width,height,color,gather=0,lean=0,depth=1.1,trim}){
  const cols=20,rows=12,positions=[],uvs=[],indices=[];
  function point(u,v){
    const cinch=gather*Math.exp(-((v-.65)**2)/.026);
    const hem=Math.sin(u*Math.PI)*1.15+.4*Math.sin(u*Math.PI*6);
    return [x+lean*v+(u-.5)*width*(1-.77*cinch)*(1-.40*gather*v),
      y-v*height-hem*(gather?v*v:Math.sin(Math.PI*u)*(.5+.5*v)),
      z+depth*((.72-.48*cinch)*Math.cos(u*6*Math.PI+v*.45)+.65*Math.sin(v*Math.PI))];
  }
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const u=col/cols,v=row/rows;positions.push(...point(u,v));
    uvs.push(u*width/13,v*height/13);
    if(row<rows&&col<cols){
      const i=row*(cols+1)+col;indices.push(i,i+cols+1,i+1,i+1,i+cols+1,i+cols+2);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();
  const cloth=new T.Mesh(geo,surface('linen',color));cloth.castShadow=cloth.receiveShadow=true;parent.add(cloth);
  if(trim){
    // Sew the two narrow borders over the actual pleats, including the scalloped hem.
    const pos=[],tex=[],idx=[];
    function strip(u0,v0,u1,v1,du,dv){
      const first=pos.length/3,steps=32;
      for(let i=0;i<=steps;i++){
        const u=u0+(u1-u0)*i/steps,v=v0+(v1-v0)*i/steps;
        for(const edge of [0,1]){
          const [px,py,pz]=point(u+du*edge,v+dv*edge);
          pos.push(px,py,pz+.18);tex.push(i/8,edge);
        }
        if(i<steps){const k=first+i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
      }
    }
    for(const u of [.04,.93])strip(u,.025,u,.95,.025,0);
    for(const v of [.90,.95])strip(.04,v,.965,v,0,.009);
    const hem=new T.BufferGeometry();hem.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    hem.setAttribute('uv',new T.Float32BufferAttribute(tex,2));hem.setIndex(idx);hem.computeVertexNormals();
    const thread=new T.Mesh(hem,surface('linen',trim));thread.receiveShadow=true;parent.add(thread);
  }
  return cloth;
}
