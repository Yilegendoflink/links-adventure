import * as T from 'three';

// All coordinates come from live combat projectiles. No VFX ever applies damage.
export class SwordLight{
  constructor(parent,effectLayer){
    this.root=new T.Group();parent.add(this.root);this.trails=new Map();
    this.lamps=[];
    this.effectLayer=effectLayer;
    const s=new T.Shape();s.moveTo(3,.1);s.lineTo(-2,1.75);s.lineTo(-11,.45);s.lineTo(-16,0);s.lineTo(-8,-.48);s.lineTo(-1,-1.15);s.closePath();
    this.geo=new T.ShapeGeometry(s);
    this.blue=new T.MeshBasicMaterial({color:0x1588ff,side:T.DoubleSide,depthWrite:false});
    this.white=new T.MeshBasicMaterial({color:0xc1ffff,side:T.DoubleSide,depthWrite:false});
    this.haloGeo=new T.PlaneGeometry(25,7.5);
    this.halo=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 v;void main(){vec2 p=(v-.5)*2.;float a=exp(-3.*p.x*p.x-5.*p.y*p.y);gl_FragColor=vec4(.03,.43,1.,a*.65);}'
    });
    this.transform=new T.Object3D();
    this.particleGeo=new T.PlaneGeometry(1,1);this.spark=new T.MeshBasicMaterial({color:0x80dcff,side:T.DoubleSide,transparent:true,depthWrite:false});
    // Crouch attacks can overlap: a beam lives 18 ticks and dust lingers for 12.
    this.createLamp();this.createLamp();
    this.free=Array.from({length:3},()=>this.createTrail());
  }
  createLamp(){
    const lamp=new T.PointLight(0x2489ff,0,48,2);
    lamp.name='Sword beam light';this.root.add(lamp);this.lamps.push(lamp);
    return lamp;
  }
  createTrail(){
    const g=new T.Group(),lance=new T.Group();g.add(lance);
    const sheath=new T.Mesh(this.geo,this.blue),core=new T.Mesh(this.geo,this.white);
    const glow=new T.Mesh(this.haloGeo,this.halo);glow.position.set(-5.8,0,-.12);
    core.scale.set(.89,.42,1);core.position.z=.15;lance.add(glow,sheath,core);
    const dust=new T.InstancedMesh(this.particleGeo,this.spark,28);
    dust.instanceMatrix.setUsage(T.DynamicDrawUsage);dust.frustumCulled=false;g.add(dust);
    if(this.effectLayer!==undefined){
      for(const mesh of [sheath,core,glow,dust])mesh.layers.set(this.effectLayer);
    }
    this.root.add(g);g.visible=false;
    return {g,lance,dust,last:0};
  }
  reset(){
    for(const v of this.trails.values()){v.g.visible=false;this.free.push(v);}
    for(const lamp of this.lamps)lamp.intensity=0;
    this.trails.clear();this.tick=null;
  }
  prepare(warm){
    const m=this.transform;
    m.position.set(0,0,0);m.rotation.set(0,0,0);m.scale.setScalar(1);m.updateMatrix();
    for(const v of this.free){
      warm.add(v.g);v.g.visible=true;v.lance.visible=true;
      v.g.position.set(0,0,0);
      v.dust.count=1;v.dust.setMatrixAt(0,m.matrix);v.dust.instanceMatrix.needsUpdate=true;
      v.g.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    }
    return this.free;
  }
  finishPrepare(trails){
    for(const v of trails??[]){v.dust.count=28;v.g.visible=false;this.root.add(v.g);}
  }
  draw(shots,tick,offsetX,ground,illuminate=true){
    const active=new Set(shots.filter(s=>!s.dead&&s.owner==='hero'&&s.kind==='sword'));
    let used=0;
    if(illuminate)for(const s of active){
      const lamp=this.lamps[used++]??this.createLamp();
      lamp.position.set(s.x+offsetX-2*s.facing,ground-s.y+2,8);
      lamp.intensity=840;
    }
    for(let i=used;i<this.lamps.length;i++)this.lamps[i].intensity=0;
    if(this.tick===tick)return;
    this.tick=tick;
    for(const s of active)if(!this.trails.has(s)){
      const v=this.free.pop()??this.createTrail();v.g.visible=true;v.last=tick;
      this.trails.set(s,v);
    }
    const temp=this.transform;
    for(const [s,v] of this.trails){
      const flying=active.has(s);
      if(flying)v.last=tick;
      const after=tick-v.last;
      if(after>12){v.g.visible=false;this.free.push(v);this.trails.delete(s);continue;}
      const d=s.facing||1;
      v.g.position.set(s.x+offsetX,ground-s.y+2,4.1);
      v.lance.visible=flying;v.lance.scale.x=d;
      for(let i=0;i<28;i++){
        const a=((s.age*1.3+i*3.73)%19)/19;
        const angle=i*2.39996,spread=(1+a*4.2)+after*.5;
        const length=Math.min(s.age*Math.abs(s.vx),23);
        temp.position.set(-d*a*length+Math.cos(angle)*after*.3,Math.sin(angle)*a*spread,.2+Math.cos(angle)*.9);
        temp.rotation.z=angle+tick*.05;
        temp.scale.setScalar((.28+1.25*(1-a))*(1-after/13));temp.updateMatrix();v.dust.setMatrixAt(i,temp.matrix);
      }
      v.dust.instanceMatrix.needsUpdate=true;
    }
  }
}
