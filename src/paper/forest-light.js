import * as T from 'three';

const fract=n=>n-Math.floor(n);
const noise=(x,seed)=>fract(Math.sin(x*91.13+seed*38.07)*17458.79);
let leafMask;
function leafProjection(){
  if(leafMask)return leafMask;
  const c=document.createElement('canvas');c.width=c.height=128;
  const p=c.getContext('2d');p.fillStyle='#111';p.fillRect(0,0,128,128);
  for(let i=0;i<44;i++){
    const x=noise(i,1)*128,y=noise(i,2)*128,r=3+noise(i,3)*15;
    const glow=p.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fff');glow.addColorStop(.5,'#eedcb8');glow.addColorStop(1,'#ffffff00');
    p.fillStyle=glow;p.fillRect(x-r,y-r,r*2,r*2);
  }
  leafMask=new T.CanvasTexture(c);return leafMask;
}

// The same world-space openings drive the shafts in the air, leaf-shaped
// pools on the floor and projected light crossing the plants and traveller.
export function forestLight(parent,room){
  const {width,height,tilewidth:tile,data,solid}=room,seed=room.slot;
  const positions=[],uvs=[],indices=[],openings=[];
  function quad(a,b,c,d){
    const base=positions.length/3;positions.push(...a,...b,...c,...d);
    uvs.push(0,0,1,0,0,1,1,1);indices.push(base,base+1,base+2,base+2,base+1,base+3);
  }
  function floorAt(col){
    if(col<0||col>=width)return;
    for(let r=height-1;r>1;r--)if(solid[r*width+col]&&!solid[(r-1)*width+col])return -r*tile;
  }
  function addOpening(x,top,col){
    const base=floorAt(col);
    if(base===undefined||top-base<24)return;
    const targetX=x+(top-base)*.45,ground=floorAt(Math.floor(targetX/tile));
    if(ground===undefined||top-ground<24)return;
    const spread=5+noise(col,seed)*5;
    openings.push({x,y:top,targetX,ground,spread});
    for(let j=0;j<2+(col%2);j++){
      const dx=(j-1)*spread*(.7+noise(col+j,seed)*.66),w=spread*(.24+noise(seed+j,col)*.92);
      quad([x+dx-w*.35,top,-19],[x+dx+w*.35,top,-19],
        [targetX+dx-w*1.2,ground+.3,-5],[targetX+dx+w*1.2,ground+.3,-5]);
    }
  }
  for(let col=2;col<width-1;col++){
    let row=0;
    while(row<height&&[141,142].includes(data[row*width+col]))row++;
    if(!row||[76,77].includes(data[row*width+col]))continue;
    addOpening((col+.35)*tile,-row*tile+3,col);
    col+=3+Math.floor(noise(col,seed+4)*3);
  }
  if(!openings.length){
    for(const crown of parent.userData.crownEdges??[])addOpening(crown.x,crown.y,Math.floor(crown.x/tile));
  }
  if(!openings.length)return;
  const uniforms={clock:{value:0},day:{value:1}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v; varying float axis;
      void main(){v=uv;axis=position.x+.45*position.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;varying float axis;uniform float clock,day;
      void main(){
        float penumbra=1.-smoothstep(.06,.50,abs(v.x-.5));
        float wind=.40*sin(clock*.72+axis*.23);
        float slit=.48+.52*smoothstep(-.55,.66,sin(axis*.87+wind)+.55*sin(axis*1.73-wind));
        float fade=smoothstep(0.,.06,v.y)*(1.-smoothstep(.64,1.,v.y));
        gl_FragColor=vec4(1.,.85,.53,day*.28*penumbra*slit*fade);
        #include <colorspace_fragment>
      }`
  });
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);
  const rays=new T.Mesh(geo,material);parent.add(rays);
  // Index the canopy by the intersection with a slanted sun ray. One
  // sample describes every surface along that ray, including moving sprites.
  const origin=-192,span=room.widthPx+384,count=Math.min(4096,Math.ceil(span*2));
  const samples=new Uint8Array(count*4);
  for(let i=0;i<count;i++){
    const axis=origin+i*span/(count-1);
    let amount=0,nearest=Infinity,top=0,ground=0;
    for(const o of openings){
      const center=o.x+.45*o.y,dist=Math.abs(axis-center);
      const falloff=1-T.MathUtils.smoothstep(dist,o.spread*.65,o.spread*2.5);
      amount=Math.max(amount,falloff);
      if(dist<nearest){nearest=dist;top=o.y;ground=o.ground;}
    }
    samples[4*i]=Math.round(amount*255);samples[4*i+1]=Math.min(255,Math.max(0,-top));samples[4*i+2]=Math.min(255,Math.max(0,-ground));samples[4*i+3]=255;
  }
  const mask=new T.DataTexture(samples,count,1);
  mask.minFilter=mask.magFilter=T.LinearFilter;mask.needsUpdate=true;
  parent.userData.canopy={mask,origin,span};
  rays.userData.disposePrint=()=>{material.dispose();mask.dispose();};
  const lights=openings.slice(0,2).map(()=>{
    const spot=new T.SpotLight('#ffe7ab',0,240,.28,.7,2);
    spot.map=leafProjection();parent.add(spot,spot.target);return spot;
  });
  return (time,focusX,dusk)=>{
    uniforms.clock.value=time;uniforms.day.value=(1-dusk)**1.5;rays.visible=uniforms.day.value>.007;
    let first,second;
    for(const o of openings){
      const d=Math.abs(o.targetX-focusX);
      if(!first||d<Math.abs(first.targetX-focusX)){second=first;first=o;}
      else if(!second||d<Math.abs(second.targetX-focusX))second=o;
    }
    lights.forEach((spot,i)=>{
      const o=i?second:first,reach=o.y-o.ground;
      spot.position.set(o.x,o.y,-19);spot.target.position.set(o.targetX+Math.sin(time*.72+o.x)*.8,o.ground,-3);
      spot.angle=Math.atan2(o.spread*2.2,reach);spot.intensity=reach*reach*1.8*uniforms.day.value;
    });
  };
}
