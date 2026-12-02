import * as T from 'three';

const trailTicks=42;
const trailInterval=3;
const coils=3;

function mistBatch(parent,material,capacity,order,layer=0){
  const geometry=new T.PlaneGeometry(1,1);
  const wisp=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('wisp',wisp);
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=order;mesh.layers.set(layer);
  parent.add(mesh);
  return mesh;
}

export class DarkLinkMist {
  constructor(parent,frontLayer){
    const root=new T.Group();root.name='Dark Link mist';parent.add(root);
    this.time={value:0};
    const material=new T.ShaderMaterial({
      uniforms:{time:this.time,shade:{value:new T.Color(0x15091d)},violet:{value:new T.Color(0x914cb9)}},
      transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        attribute vec2 wisp;
        varying vec2 point, fog;
        void main(){
          point=uv*2.-1.;fog=wisp;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform float time;
        uniform vec3 shade, violet;
        varying vec2 point, fog;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                     mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec2 p=point,drift=vec2(fog.y,-time*.85);
          float eddy=noise(p*2.3+drift);
          p.x+=.21*sin(p.y*4.+time*1.6+fog.y);
          vec2 q=p*3.1+drift+vec2(eddy,noise(p*2.8-drift))*1.35;
          float grain=noise(q)*.64+noise(q*2.1+7.)*.25+noise(q*4.3)*.11;
          float edge=1.-smoothstep(.26,.98,length(point)+(grain-.5)*.30);
          float alpha=edge*smoothstep(.19,.67,grain)*fog.x;
          if(alpha<.008)discard;
          gl_FragColor=vec4(mix(shade,violet,smoothstep(.38,.76,grain)),alpha);
          #include <colorspace_fragment>
        }`
    });
    this.back=mistBatch(root,material,Math.ceil(trailTicks/trailInterval)+coils+1,1);
    this.front=mistBatch(root,material,coils,3,frontLayer);
    this.marker=new T.Object3D();
    this.trail=[];
  }
  warm(){
    const backCount=this.back.count,frontCount=this.front.count;
    const bs=this.back.scale.clone(),fs=this.front.scale.clone();
    this.back.count=0;this.front.count=0;
    this.mark(this.back,0,0,0,.02,.02,0,.05,0);
    this.mark(this.front,0,0,0,.02,.02,0,.05,0);
    this.back.instanceMatrix.needsUpdate=this.front.instanceMatrix.needsUpdate=true;
    this.back.geometry.attributes.wisp.needsUpdate=this.front.geometry.attributes.wisp.needsUpdate=true;
    return ()=>{
      this.back.count=backCount;this.front.count=frontCount;
      this.back.scale.copy(bs);this.front.scale.copy(fs);
    };
  }

  mark(mesh,x,y,z,width,height,angle,opacity,seed){
    const i=mesh.count++,m=this.marker;
    m.position.set(x,y,z);m.scale.set(width,height,1);m.rotation.z=angle;m.updateMatrix();
    mesh.setMatrixAt(i,m.matrix);mesh.geometry.attributes.wisp.setXY(i,opacity,seed);
  }

  draw(side){
    if(side!==this.side){
      this.side=side;this.sample=null;this.trail.length=0;
    }
    const actor=side?.actors.find(a=>a.kind==='dark_link'&&!a.dead&&!a.hidden&&!a.invisible);
    const tick=side?.tick??0,time=tick/60;
    this.time.value=time;
    this.back.count=0;this.front.count=0;
    this.trail=this.trail.filter(wisp=>tick-wisp.tick<trailTicks);
    const x=actor?.x,y=actor?-actor.y+actor.height*.52:0;
    if(actor){
      const last=this.sample;
      const distance=last?Math.hypot(x-last.x,y-last.y):0;
      if(!last||tick-last.tick>=trailInterval&&distance>=3){
        if(last&&distance<64)this.trail.push({x:last.x,y:last.y,tick});
        this.sample={x,y,tick};
      }
    }else this.sample=null;
    for(const wisp of this.trail){
      const age=(tick-wisp.tick)/trailTicks;
      this.mark(this.back,wisp.x,wisp.y+age*9,1,24+age*13,30+age*8,age*.18,.52*(1-age)**1.65,wisp.tick*.43);
    }
    if(actor){
      this.mark(this.back,x,y+1,1.25,42,48,.12*Math.sin(time*2),.86,5);
      for(let i=0;i<coils;i++){
        const angle=time*2.7+i*2.094;
        const inFront=Math.sin(angle)>0;
        this.mark(inFront?this.front:this.back,x+8.5*Math.cos(angle),y+(i-1)*9+3*Math.sin(angle),
          inFront?3.4:1.4,30,13,.3*Math.cos(angle),inFront?.55:.7,12+i*7);
      }
    }
    for(const mesh of [this.back,this.front]){
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.geometry.attributes.wisp.needsUpdate=true;}
    }
    return this.front.visible;
  }
}
