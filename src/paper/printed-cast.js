import {cloudLight} from './daylight.js';
import * as T from 'three';

// Units are source-sprite pixels. The 32px hero gets two thin liners
// sandwiching a roughly one-pixel corrugated medium.
const stock={
  face:-.09,shoulder:-.30,frontLiner:-.48,backLiner:-1.52,back:-1.72,
  bevel:.24,recess:.27,pitch:2.15
};
const shadowInk='#382744',shadowEdge='#9650ce';

// Sample a softened silhouette independently of the ink. Interpolating its
// contour gives the paper a continuous die-cut edge around sharp pixel art.
function cutGeometry(source,imageWidth,r){
  const pad=4,sub=2,w=r.width+2*pad,h=r.height+2*pad;
  const sw=w*sub+1,sh=h*sub+1,ink=new Int32Array(w*h).fill(-1);
  for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++){
    const i=((r.y+y)*imageWidth+r.x+x)*4;
    if(source[i+3]>=128)ink[(y+pad)*w+x+pad]=source[i]*65536+source[i+1]*256+source[i+2];
  }
  const field=new Float32Array(sw*sh),blur=new Float32Array(field.length);
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
    const col=Math.min(w-1,Math.floor(x/sub)),row=Math.min(h-1,Math.floor(y/sub)),p=row*w+col;
    field[y*sw+x]=ink[p]>=0||ink[p-1]>=0||ink[p+1]>=0||ink[p-w]>=0||ink[p+w]>=0?1:0;
  }
  const weights=Array.from({length:13},(_,i)=>Math.exp(-((i-6)**2)/9.5)),sum=weights.reduce((a,b)=>a+b);
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
    let v=0;for(let i=-6;i<=6;i++)if(x+i>=0&&x+i<sw)v+=field[y*sw+x+i]*weights[i+6];
    blur[y*sw+x]=v/sum;
  }
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
    let v=0;for(let i=-6;i<=6;i++)if(y+i>=0&&y+i<sh)v+=blur[(y+i)*sw+x]*weights[i+6];
    field[y*sw+x]=v/sum;
  }
  const pos=[],colors=[],indices=[],color=new T.Color(),white=0xfffaeb;
  function polygon(pts,z,rgb,reverse=false){
    const k=pos.length/3;color.setHex(rgb);
    for(const [x,y,depth] of pts){pos.push(x-w/2,r.height+pad-y,depth??z);colors.push(color.r,color.g,color.b);}
    for(let i=1;i<pts.length-1;i++){
      if(reverse)indices.push(k,k+i+1,k+i);else indices.push(k,k+i,k+i+1);
    }
  }
  const level=.44;
  // Faces are planar. Interior grid vertices can share positions and normals;
  // the separate bevel vertices retain their sloping normals.
  const frontGrid=new Int32Array(sw*sh).fill(-1),backGrid=frontGrid.slice();
  function paperFace(points){
    for(const front of [true,false]){
      const grid=front?frontGrid:backGrid;
      color.setHex(front?white:0xb99a70);
      const face=points.map(([x,y])=>{
        const gx=x*sub,gy=y*sub,gridIndex=Number.isInteger(gx)&&Number.isInteger(gy)?gy*sw+gx:-1;
        if(gridIndex>=0&&grid[gridIndex]>=0)return grid[gridIndex];
        const index=pos.length/3;
        pos.push(x-w/2,r.height+pad-y,front?stock.face:stock.back);
        colors.push(color.r,color.g,color.b);
        if(gridIndex>=0)grid[gridIndex]=index;
        return index;
      });
      for(let i=1;i<face.length-1;i++){
        if(front)indices.push(face[0],face[i+1],face[i]);else indices.push(face[0],face[i],face[i+1]);
      }
    }
  }
  // Use the outward gradient of the same softened alpha field on both sides
  // of every triangle seam so the bevel follows rounded corners continuously.
  function cutPoint(x,y){
    const gx=x*sub,gy=y*sub;
    const sample=(i,j)=>field[Math.max(0,Math.min(sh-1,j))*sw+Math.max(0,Math.min(sw-1,i))];
    const i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j;
    const dx=T.MathUtils.lerp(sample(i-1,j)-sample(i+1,j),sample(i-1,j+1)-sample(i+1,j+1),fy);
    const dy=T.MathUtils.lerp(sample(i,j-1)-sample(i,j+1),sample(i+1,j-1)-sample(i+1,j+1),fx);
    const length=Math.hypot(dx,dy)||1;
    return {x,y,nx:dx/length,ny:dy/length};
  }
  function cutEdge(start,end){
    let a=cutPoint(...start),b=cutPoint(...end);
    if(Math.hypot(b.x-a.x,b.y-a.y)<1e-6)return;
    if((b.y-a.y)*(a.nx+b.nx)-(b.x-a.x)*(a.ny+b.ny)<0)[a,b]=[b,a];
    const point=(p,offset,z)=>[p.x+p.nx*offset,p.y+p.ny*offset,z];
    const band=(offsetA,zA,offsetB,zB,rgb)=>polygon([
      point(a,offsetA,zA),point(b,offsetA,zA),point(b,offsetB,zB),point(a,offsetB,zB)
    ],0,rgb);
    // Light catches the sloping front bevel; the fascia and lining are matte.
    band(0,stock.face,stock.bevel,stock.shoulder,0xfff5d7);
    band(stock.bevel,stock.shoulder,stock.bevel,stock.frontLiner,0xe5cc9c);
    band(stock.bevel,stock.frontLiner,-stock.recess,stock.frontLiner,0xc7a575);
    band(-stock.recess,stock.frontLiner,-stock.recess,stock.backLiner,0x785737);
    band(-stock.recess,stock.backLiner,stock.bevel,stock.backLiner,0xbe9b6c);
    band(stock.bevel,stock.backLiner,0,stock.back,0xe4c798);
    // The corrugations run in one direction through the stock. Cutting across
    // them exposes arches; a cut along them exposes a nearly straight fibre.
    const phase=p=>(.88*(p.x-w/2)+.475*(r.height+pad-p.y))*2*Math.PI/stock.pitch;
    const steps=Math.max(1,Math.ceil(Math.abs(phase(b)-phase(a))/(Math.PI/4)));
    const wave=p=>(stock.frontLiner+stock.backLiner)/2+.47*Math.sin(phase(p));
    let from=a;
    for(let k=1;k<=steps;k++){
      const t=k/steps,to={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,nx:a.nx+(b.nx-a.nx)*t,ny:a.ny+(b.ny-a.ny)*t};
      const z0=wave(from),z1=wave(to);
      polygon([point(from,.12,z0+.07),point(to,.12,z1+.07),point(to,.12,z1-.07),point(from,.12,z0-.07)],0,0xf1ce96);
      polygon([point(from,-stock.recess,z0+.07),point(to,-stock.recess,z1+.07),point(to,.12,z1+.07),point(from,.12,z0+.07)],0,0xbd955f);
      from=to;
    }
  }
  function clippedTriangle(points){
    const outline=[],cuts=[];
    for(let i=0;i<3;i++){
      const a=points[i],b=points[(i+1)%3];
      if(a[2]>=level)outline.push([a[0],a[1]]);
      if((a[2]>=level)!==(b[2]>=level)){
        const t=(level-a[2])/(b[2]-a[2]);
        const xy=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];outline.push(xy);cuts.push(xy);
      }
    }
    if(outline.length>2)paperFace(outline);
    if(cuts.length===2)cutEdge(cuts[0],cuts[1]);
  }
  for(let y=0;y<sh-1;y++)for(let x=0;x<sw-1;x++){
    const i=y*sw+x;
    if(Math.min(field[i],field[i+1],field[i+sw],field[i+sw+1])>=level){
      // Match the neighbouring cells' endpoints. Long strip faces form
      // T-junctions that expose pinholes in the pale liner at oblique angles.
      paperFace([[x/sub,y/sub],[(x+1)/sub,y/sub],[(x+1)/sub,(y+1)/sub],[x/sub,(y+1)/sub]]);
      continue;
    }
    if(Math.max(field[i],field[i+1],field[i+sw],field[i+sw+1])>=level){
      const a=[x/sub,y/sub,field[i]],b=[(x+1)/sub,y/sub,field[i+1]];
      const c=[(x+1)/sub,(y+1)/sub,field[i+sw+1]],d=[x/sub,(y+1)/sub,field[i+sw]];
      clippedTriangle([a,b,c]);clippedTriangle([a,c,d]);
    }
  }
  for(let y=pad;y<h-pad;y++)for(let x=pad;x<w-pad;){
    const rgb=ink[y*w+x];if(rgb<0){x++;continue;}
    let end=x+1;while(end<w-pad&&ink[y*w+end]===rgb)end++;
    polygon([[x,y],[end,y],[end,y+1],[x,y+1]],0,rgb,true);x=end;
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return g;
}

export class PrintedCast{
  constructor(parent,imageFor,effectLayer){
    this.group=new T.Group();parent.add(this.group);this.imageFor=imageFor;
    this.effectLayer=effectLayer;this.hasEffects=false;
    this.images=new WeakMap();this.frames=new Map();this.meshes=new Map();this.tints=new Map();
    this.turns=new Map();this.motionTick=0;this.motionReduced=true;
    // Ink, liners and flutes have distinct depths. A slope-scaled offset
    // pulls nearly edge-on core facets through the front liner.
    const options={vertexColors:true,side:T.DoubleSide,shadowSide:T.BackSide};
    const inkMaterial=white=>{
      const mat=new T.MeshLambertMaterial(options);
      mat.onBeforeCompile=s=>{
        s.uniforms.whiteInk={value:white};
        s.vertexShader='uniform bool whiteInk;\n'+s.vertexShader.replace('#include <color_vertex>',
          '#include <color_vertex>\nif(whiteInk && position.z>=0.)vColor.rgb=vec3(1.);');
      };
      cloudLight(mat);mat.customProgramCacheKey=()=>'cloud-hit-ink-v1';
      return mat;
    };
    this.material=inkMaterial(false);this.whiteInk=inkMaterial(true);
  }
  begin(tick=0,reduced=true){
    this.hasEffects=false;
    this.motionTick=tick;
    this.motionReduced=reduced;
    for(const mesh of this.meshes.values())mesh.visible=false;
  }
  resetTurns(){
    this.turns.clear();
  }
  geometry(sheet,id){
    const r=typeof id==='object'?id:sheet.frames?.[id]?.width?sheet.frames[id]:{
      x:id%sheet.columns*sheet.frameWidth,y:Math.floor(id/sheet.columns)*sheet.frameHeight,width:sheet.frameWidth,height:sheet.frameHeight};
    if(!r.width||!r.height)return;
    const key=[sheet.image,r.x,r.y,r.width,r.height].join('|');
    if(!this.frames.has(key)){
      const image=this.imageFor(sheet.image);if(!image)return;
      if(!this.images.has(image)){
        const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
        const ctx=c.getContext('2d');ctx.drawImage(image,0,0);this.images.set(image,ctx.getImageData(0,0,c.width,c.height).data);
      }
      const geometry=cutGeometry(this.images.get(image),image.width,r);geometry.computeVertexNormals();this.frames.set(key,geometry);
    }
    return this.frames.get(key);
  }
  surface(tint,white){
    const edge=tint===shadowInk?shadowEdge:null;
    if(white&&!edge)return this.whiteInk;
    if(!tint)return this.material;
    const key=white?tint+':hit':tint;
    if(!this.tints.has(key)){
      const mat=this.material.clone();
      mat.onBeforeCompile=shader=>{
        shader.uniforms.inkTint={value:new T.Color(tint)};
        shader.uniforms.stockTint={value:new T.Color(edge??'#fff')};
        shader.uniforms.whiteInk={value:Boolean(white)};
        shader.vertexShader='uniform vec3 inkTint,stockTint;\nuniform bool whiteInk;\n'+shader.vertexShader.replace(
          '#include <color_vertex>',`#include <color_vertex>
          if(position.z<0.)vColor.rgb*=stockTint;
          else vColor.rgb=whiteInk?vec3(1.):vColor.rgb*inkTint;`);
      };
      cloudLight(mat);mat.customProgramCacheKey=()=>"cloud-stock-ink-tint-v1";this.tints.set(key,mat);
    }
    return this.tints.get(key);
  }
  combatFrame(sheet,id,appearance){
    return {geometry:this.geometry(sheet,id),material:this.surface(appearance==='shadow'?shadowInk:null,appearance==='white')};
  }
  sprite(key,sheet,id,x,y,{flip=false,z=2,scale=1,tint=null,white=false,effect=false}={}){
    const g=this.geometry(sheet,id);if(!g)return;
    let m=this.meshes.get(key);
    if(!m){m=new T.Mesh(g,this.material);m.castShadow=true;m.receiveShadow=true;m.name=key;this.group.add(m);this.meshes.set(key,m);}
    const sharp=effect&&this.effectLayer!==undefined;
    m.layers.set(sharp?this.effectLayer:0);
    this.hasEffects||=sharp;
    m.visible=true;m.geometry=g;m.material=this.surface(tint,white);
    m.position.set(x,y,z);m.scale.set(flip?-scale:scale,scale,scale);m.renderOrder=z;
    if(!this.motionReduced&&/^(link$|actor|shadow-link)/.test(key)){
      let turn=this.turns.get(key);
      if(!turn){turn={flip,startTick:-99};this.turns.set(key,turn);}
      else if(turn.flip!==flip){turn.flip=flip;turn.startTick=this.motionTick;}
      const age=this.motionTick-turn.startTick;
      m.rotation.y=age>=0&&age<5?(1-age/5)*Math.PI:0;
    }else m.rotation.y=0;
  }
}
