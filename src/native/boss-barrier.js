import * as T from 'three';
import {blocked} from './side-physics.js';

const geometry=new T.PlaneGeometry(1,1);
const baseMaterial=new T.ShaderMaterial({
  transparent:true,
  depthWrite:false,
  side:T.DoubleSide,
  blending:T.AdditiveBlending,
  toneMapped:false,
  uniforms:{
    time:{value:0},
    alpha:{value:0},
    proximity:{value:0},
  },
  vertexShader:`
    varying vec2 uvCoord;
    void main(){
      uvCoord=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
  fragmentShader:`
    varying vec2 uvCoord;
    uniform float time,alpha,proximity;
    void main(){
      float edgeX=abs(uvCoord.x*2.-1.);
      float core=exp(-9.*edgeX*edgeX);
      float ribbon=.5+.5*sin(uvCoord.y*22.-time*4.2+sin(uvCoord.x*9.+time*2.1));
      float lattice=smoothstep(.76,.98,abs(sin((uvCoord.y*12.+uvCoord.x*2.5-time*1.4)*3.14159)));
      float anchor=(1.-smoothstep(.0,.12,uvCoord.y))+(1.-smoothstep(.88,1.,uvCoord.y));
      float fadeY=smoothstep(0.,.06,uvCoord.y)*(1.-smoothstep(.94,1.,uvCoord.y));
      float body=core*(.46+.34*ribbon+.28*lattice)*(0.35+0.65*fadeY)+anchor*core*.65;
      float glow=exp(-3.2*edgeX*edgeX)*(.20+.22*proximity);
      float a=clamp((body+glow)*(1.+.45*proximity)*alpha,0.,1.);
      if(a<.01)discard;
      vec3 gold=vec3(1.,.85,.48),ivory=vec3(1.,.97,.86);
      vec3 col=mix(gold,ivory,clamp(core*.65+lattice*.35+proximity*.25,0.,1.));
      gl_FragColor=vec4(col,a);
      #include <colorspace_fragment>
    }
  `,
});

function passageSpan(room,side,col){
  if(col<0||col>=room.width)return null;
  let best=null,start=-1;
  for(let row=0;row<room.height;row++){
    const open=!blocked(room,side,col*16+8,row*16+8);
    if(open&&start<0)start=row;
    if((!open||row===room.height-1)&&start>=0){
      const end=open?row+1:row;
      if(!best||end-start>best.end-best.start)best={start,end};
      start=-1;
    }
  }
  return best&&best.end-best.start>=2?best:null;
}

export class BossBarrier {
  constructor(parent,layer=0,paper=false){
    this.group=new T.Group();
    this.group.name='Boss arena light barrier';
    parent.add(this.group);
    this.layer=layer;
    this.paper=paper;
    this.leftMesh=this.createMesh();
    this.rightMesh=this.createMesh();
    this.room=null;
    this.leftSpan=null;
    this.rightSpan=null;
    this.lockKey='';
  }
  createMesh(){
    const mesh=new T.Mesh(geometry,baseMaterial.clone());
    mesh.layers.set(this.layer);
    mesh.renderOrder=6.5;
    mesh.visible=false;
    mesh.frustumCulled=false;
    this.group.add(mesh);
    return mesh;
  }
  warm(target){
    const sample=new T.Mesh(geometry,baseMaterial);
    sample.frustumCulled=false;
    sample.layers.set(this.layer);
    target.add(sample);
  }
  draw(room,side){
    const lock=side?.bossLock;
    if(!room||!lock){
      this.leftMesh.visible=false;
      this.rightMesh.visible=false;
      return false;
    }
    const key=lock.left+'|'+lock.right;
    if(this.room!==room||this.lockKey!==key){
      this.room=room;
      this.lockKey=key;
      this.leftSpan=passageSpan(room,side,Math.floor(lock.left/16)-1);
      this.rightSpan=passageSpan(room,side,Math.floor(lock.right/16));
    }
    const tick=side.tick??0;
    const fadeIn=Math.min(1,Math.max(0,(tick-lock.engagedAt)/18));
    const fadeOut=lock.unlockedAt===null?1:Math.max(0,1-(tick-lock.unlockedAt)/24);
    const alpha=fadeIn*fadeOut;
    if(alpha<=.005){
      this.leftMesh.visible=false;
      this.rightMesh.visible=false;
      return false;
    }
    const width=this.paper?8:6;
    const z=this.paper?4.8:5.2;
    const time=tick/60;
    const pose=(mesh,span,x)=>{
      if(!span){mesh.visible=false;return false;}
      const height=(span.end-span.start)*16;
      const centerY=-((span.start+span.end)*8);
      const dist=Math.abs((side.hero?.x??0)-x);
      mesh.visible=true;
      mesh.position.set(x,centerY,z);
      mesh.scale.set(width,height,1);
      mesh.material.uniforms.time.value=time;
      mesh.material.uniforms.alpha.value=alpha;
      mesh.material.uniforms.proximity.value=Math.max(0,1-dist/24);
      return true;
    };
    const l=pose(this.leftMesh,this.leftSpan,lock.left+1.5);
    const r=pose(this.rightMesh,this.rightSpan,lock.right-1.5);
    return l||r;
  }
}
