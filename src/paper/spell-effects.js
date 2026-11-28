import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bladeBounds,shieldBounds} from '../native/combat-boxes.js';
import {hasBlade,linkPose} from '../native/link-poses.js';
import {groundBelow} from '../native/side-physics.js';

const TAU=2*Math.PI;
const thunderTicks=53;
const shadowEyeTicks=13;
// The visible eye in the side profile, measured from the feet in each atlas pose.
const shadowEyeDefault=[1.5,26.5];
const shadowEyeOffsets={
  [linkPose.walk[1]]:[2.5,25.5], [linkPose.stab]:[8.5,24.5], [linkPose.duck]:[3.5,21.5]
};
const shape={spark:0,trail:1,mist:2,flame:3,heal:4,lightning:5,veil:6,ring:7};
const color={
  frost:new T.Color('#bbfff6'),mint:new T.Color('#60dacf'),ice:new T.Color('#e3f9ff'),
  wind:new T.Color('#d5fff5'),gold:new T.Color('#ffcf56'),ivory:new T.Color('#fff1b1'),
  rose:new T.Color('#ff5b75'),blush:new T.Color('#ffb2ad'),crimson:new T.Color('#a4152c'),
  vermilion:new T.Color('#ff5521'),ember:new T.Color('#ff8b26'),lemon:new T.Color('#ffe78a'),
  pink:new T.Color('#ff82b7'),lilac:new T.Color('#d786e9'),plum:new T.Color('#ad5d99'),
  blue:new T.Color('#657dff'),storm:new T.Color('#99caff'),white:new T.Color('#f8fcff')
};
const prism=['#e1acef','#ffe68b','#9af9bd','#9ad5ff'].map(ink=>new T.Color(ink));
const fraction=n=>n-Math.floor(n);
const fade=(age,duration)=>Math.max(0,1-age/duration);
const seed=i=>fraction(Math.sin(i*127.1+37.3)*43758.5453);

function particles(){
  const maximum=2048;
  const geometry=new T.PlaneGeometry(1,1);
  const tint=new T.InstancedBufferAttribute(new Float32Array(maximum*3),3).setUsage(T.DynamicDrawUsage);
  const style=new T.InstancedBufferAttribute(new Float32Array(maximum*2),2).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('tint',tint);geometry.setAttribute('style',style);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute vec3 tint;
      attribute vec2 style;
      varying vec2 p;
      varying vec3 pigment;
      varying vec2 design;
      void main(){
        p=uv*2.-1.;pigment=tint;design=style;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 pigment;
      varying vec2 design;
      void main(){
        float alpha;
        float r=length(p);
        if(design.x<.5){
          float points=abs(p.x)+abs(p.y);
          alpha=1.-smoothstep(.38,.99,points);
        }else if(design.x<1.5){
          float bend=p.y+.32*p.x*p.x;
          alpha=(1.-smoothstep(.23,.82,abs(bend)))*(1.-smoothstep(.52,1.,abs(p.x)));
        }else if(design.x<2.5){
          float edge=r+.12*cos(6.*atan(p.y,p.x))+.07*sin(13.*p.x+8.*p.y);
          alpha=1.-smoothstep(.29,.99,edge);
        }else if(design.x<3.5){
          float width=(1.-smoothstep(-.73,1.,p.y))*.8+.04;
          alpha=(1.-smoothstep(width*.37,width,abs(p.x+.15*sin(3.*p.y))))*smoothstep(-1.,-.49,p.y);
        }else if(design.x<4.5){
          float cross=min(max(abs(p.x)*.99,abs(p.y)*3.7),max(abs(p.x)*3.7,abs(p.y)*.99));
          alpha=1.-smoothstep(.63,1.,cross);
        }else if(design.x<5.5){
          alpha=(1.-smoothstep(.38,1.,abs(p.y)))*(1.-smoothstep(.91,1.,abs(p.x)));
        }else if(design.x<6.5){
          alpha=1.;
        }else{
          alpha=1.-smoothstep(.027,.15,abs(r-.83));
        }
        if(alpha<.012)discard;
        gl_FragColor=vec4(pigment,alpha*design.y);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.InstancedMesh(geometry,material,maximum);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=8;
  return {mesh,tint,style,maximum};
}

function bipyramid() {
  const points=[0,19,0,0,-19,0];
  for(let i=0;i<3;i++)points.push(Math.cos(i*TAU/3)*15,0,Math.sin(i*TAU/3)*15);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex([0,2,3,0,3,4,0,4,2,1,3,2,1,4,3,1,2,4]);
  const cage=new T.Group();
  const faces=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:'#39bca9',side:T.DoubleSide,transparent:true,opacity:.09,depthWrite:false,forceSinglePass:true
  }));
  const outline=new T.EdgesGeometry(geometry),position=outline.getAttribute('position');
  const segments=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0);
  for(let i=0;i<position.count;i+=2){
    start.fromBufferAttribute(position,i);end.fromBufferAttribute(position,i+1);
    const axisOfEdge=end.clone().sub(start);
    const cylinder=new T.CylinderGeometry(.28,.28,axisOfEdge.length(),5);
    cylinder.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,axisOfEdge.normalize()));
    const center=start.clone().lerp(end,.5);
    cylinder.translate(center.x,center.y,center.z);segments.push(cylinder);
  }
  const edges=new T.Mesh(mergeGeometries(segments),new T.MeshBasicMaterial({
    color:'#aaf5eb',transparent:true,depthWrite:false,opacity:.65
  }));
  outline.dispose();for(const segment of segments)segment.dispose();
  for(const mesh of [faces,edges]){mesh.frustumCulled=false;mesh.renderOrder=6;cage.add(mesh);}
  return {cage,faces,edges};
}

export class SpellEffects {
  constructor(parent,layer){
    this.root=new T.Group();parent.add(this.root);
    this.pool=particles();this.shield=bipyramid();
    this.root.add(this.pool.mesh,this.shield.cage);
    this.root.traverse(object=>object.layers.set(layer));
    this.marker=new T.Object3D();
    this.low=new T.Vector3();this.high=new T.Vector3();
    this.cues=new Map();
    this.shadowEyeTrail=[];
    this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.warmed=false;
  }
  setSide(side){
    if(side===this.side)return;
    this.side=side;this.cues.clear();
    this.shadowEyeTrail.length=0;
    this.tick=null;this.grounded=side?.hero.grounded;
    this.jumpTick=-Infinity;this.jumpOrigin=null;
  }
  cast(side,event){
    this.setSide(side);
    this.cues.set(event.name,{tick:side.tick,targets:event.targets});
  }
  fairyReady(side){
    const cue=this.side===side&&this.cues.get('fairy');
    return !cue||side.tick-cue.tick>=16;
  }
  warm(draw){
    if(this.warmed){draw();return;}
    const {mesh}=this.pool,{cage}=this.shield,count=mesh.count,visible=cage.visible;
    const scale=cage.scale.clone();
    if(!count)mesh.count=1;
    cage.visible=true;cage.scale.setScalar(0);
    try{draw();this.warmed=true;}
    finally{mesh.count=count;cage.visible=visible;cage.scale.copy(scale);}
  }
  mark(x,y,z,width,height,angle,tint,alpha,look=shape.spark,pitch=0){
    const i=this.count;
    if(alpha<=0||i>=this.pool.maximum)return;
    const {mesh,tint:colors,style}=this.pool,m=this.marker;
    m.position.set(x,y,z);m.scale.set(width,height,1);m.rotation.set(pitch,0,angle);m.updateMatrix();
    mesh.setMatrixAt(i,m.matrix);colors.setXYZ(i,tint.r,tint.g,tint.b);
    style.setXY(i,look,Math.min(1,alpha));
    this.count++;
  }
  shadowEyes(side,figures){
    const trail=this.shadowEyeTrail;
    const index=side.actors.findIndex(a=>a.kind==='dark_link'&&!a.dead&&!a.hidden&&!a.invisible);
    const sprite=figures?.get('shadow-link'+index);
    if(!sprite?.visible){trail.length=0;return;}
    const actor=side.actors[index],tick=side.tick;
    const [offsetX,offsetY]=shadowEyeOffsets[actor.frame]??shadowEyeDefault;
    const x=sprite.position.x+actor.facing*offsetX,y=sprite.position.y+offsetY,z=sprite.position.z+2.6;
    const last=trail.at(-1);
    if(last&&(last.facing!==actor.facing||Math.hypot(actor.x-last.bodyX,actor.y-last.bodyY)>20))trail.length=0;
    while(trail.length&&tick-trail[0].tick>=shadowEyeTicks)trail.shift();
    if(trail.at(-1)?.tick!==tick)trail.push({x,y,tick,facing:actor.facing,bodyX:actor.x,bodyY:actor.y});
    for(let i=1;i<trail.length;i++){
      const a=trail[i-1],b=trail[i];
      if(a.bodyX===b.bodyX&&a.bodyY===b.bodyY)continue;
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      const px=(a.x+b.x)*.5,py=(a.y+b.y)*.5,angle=Math.atan2(dy,dx);
      const life=fade(tick-a.tick,shadowEyeTicks);
      this.mark(px,py,z,length+3.4,3.2,angle,color.crimson,.72*life,shape.trail);
      this.mark(px,py,z+.05,length+1.8,1.65,angle,color.vermilion,.56*life**1.35,shape.trail);
      this.mark(px,py,z+.08,length+1.1,.86,angle,color.gold,.53*life**2.5,shape.trail);
    }
    this.mark(x,y,z+.1,6.5,4.5,0,color.crimson,.65,shape.mist);
    this.mark(x,y,z+.12,3.9,2.7,0,color.ember,.82,shape.mist);
    this.mark(x,y,z+.16,2.25,1.65,-.1,color.lemon,1);
  }
  orbit(x,y,z,t,n,radius,rise,inks,strength,look=shape.spark){
    for(let i=0;i<n;i++){
      const life=fraction(t*.83+i/n),a=i*2.39996+t*4.7;
      const r=radius*(.63+.44*life),size=1.8+seed(i)*2.4;
      const alpha=strength*Math.sin(life*Math.PI);
      this.mark(x+Math.cos(a)*r,y+life*rise,z+Math.sin(a)*4,size,size,a,inks[i%inks.length],alpha,look);
    }
  }
  wind(x,y,z,t,n,radius,height,opacity){
    for(let i=0;i<n;i++){
      const p=fraction(t*1.8+i/n),a=t*7+i*TAU/n*1.8;
      const r=radius*(.48+.52*p);
      this.mark(x+Math.cos(a)*r,y+p*height+Math.sin(a)*r*.18,z+Math.sin(a)*2.4,
        5+p*8,1.3+p*1.3,Math.cos(a)*.27,i%4?color.wind:color.mint,
        opacity*Math.sin(p*Math.PI),shape.trail);
    }
  }
  flames(hero,t,alpha){
    const sharp=hasBlade(hero.frame),vertical=hero.strike==='up'||hero.strike==='down';
    const blade=sharp?bladeBounds(hero):null,dir=hero.facing;
    const x=blade?.x??hero.x-dir*5,y=blade?-blade.y+1:-hero.y+11;
    for(let i=0;i<(sharp?23:7);i++){
      const p=fraction(t*(2.1+seed(i)*.75)+seed(i+7)),spread=seed(i+32)-.5;
      const offset=spread*(sharp?18:5);
      const px=x+(vertical&&sharp?spread*4:offset)+dir*p*(sharp?3:1.4);
      const py=y+(vertical&&sharp?offset:0)+p*(sharp?9:5);
      const hot=p<.29?color.lemon:p<.62?color.ember:color.vermilion;
      this.mark(px,py,7+seed(i+9)*2,.65+(1-p)*(sharp?5.7:2),2+(1-p)*(sharp?11:3.4),
        -dir*(.18+seed(i+14)*.4),hot,alpha*(1-p)*(sharp?.91:.47),shape.flame);
      if(i%3===0)this.mark(px-dir*p*4,py+p*2,8,1.6,1.6,p*4,color.lemon,alpha*(1-p)*.76);
    }
  }
  lightningSegment(x,y,nx,ny,z,opacity,width){
    const dx=nx-x,dy=ny-y,length=Math.hypot(dx,dy)+width*.85,angle=Math.atan2(dy,dx);
    const cx=(x+nx)/2,cy=(y+ny)/2;
    this.mark(cx,cy,z,length,width*4.8,angle,color.blue,opacity*.29,shape.lightning);
    this.mark(cx,cy,z+.02,length,width*1.92,angle,color.storm,opacity*.83,shape.lightning);
    this.mark(cx,cy,z+.04,length,width,angle,color.white,opacity,shape.lightning);
  }
  lightningPath(points,depth,strength,width,reach=1){
    const limit=(points.length-1)*reach;
    for(let i=0;i<limit;i++){
      const [x,y]=points[i],[nx,ny]=points[i+1],fraction=Math.min(1,limit-i);
      this.lightningSegment(x,y,T.MathUtils.lerp(x,nx,fraction),T.MathUtils.lerp(y,ny,fraction),
        depth,strength,width*(1-i*.024));
    }
  }
  thunderLayout(camera,side,room,tick,depth){
    camera.updateMatrixWorld();
    const limits=(target,u,v)=>{
      target.set(u,v,0).unproject(camera).sub(camera.position);
      target.multiplyScalar((depth-camera.position.z)/target.z).add(camera.position);
    };
    limits(this.low,-1,-1);limits(this.high,1,1);
    const left=this.low.x,top=this.high.y,width=this.high.x-left,height=top-this.low.y;
    const strikes=[];
    for(let index=0;index<7;index++){
      const random=tick+index*53;
      const x=left+width*((index+.56)/7+(seed(random)-.5)*.053);
      const ground=groundBelow(room,side,x,side.hero.y-48);
      const grounded=ground<room.heightPx;
      const y=grounded?-ground+.4:this.low.y-10;
      const start=top+height*.06;
      const trunk=[[x,start]];
      for(let i=1;i<9;i++){
        const offset=(seed(random+i*4)-.5)*Math.min(29,width*.079);
        trunk.push([x+offset,T.MathUtils.lerp(start,y,i/9)]);
      }
      trunk.push([x,y]);
      const branches=[];
      for(const [i,dir] of [[2,-1],[3,1],[5,-1],[6,1]]){
        const [bx,by]=trunk[i];
        const span=18+seed(random+i)*19;
        const drop=Math.min(height*.27,(by-y)*.86);
        const main=[[bx,by],[bx+dir*span*.43,by-drop*.29],
          [bx+dir*span*.38,by-drop*.6],[bx+dir*span,by-drop]];
        const [fx,fy]=main[1];
        const fork=[[fx,fy],[fx+dir*span*.42,fy-drop*.11],[fx+dir*span*.66,fy-drop*.34]];
        branches.push({main,fork,delay:i*.47+1.3});
      }
      strikes.push({trunk,branches,x,y,grounded,random,delay:[3,1,0,5,0,4,2][index],
        width:index===2||index===4?4.1:2.85});
    }
    return {left,top,width,height,strikes};
  }
  thunderImpact(strike,depth,age,reduced){
    const {x,y,random,width}=strike;
    const life=fade(age,39),speed=reduced?.74:1;
    const radius=(3.2+Math.min(age,35)*1.45)*speed;
    this.mark(x,y+.3,depth,radius*2,radius*2,0,color.storm,life*.74,shape.ring,-Math.PI/2);
    if(age>=5){
      const inner=(2+(age-5)*.9)*speed;
      this.mark(x,y+.45,depth,inner*2,inner*2,0,color.ice,life*.82,shape.ring,-Math.PI/2);
    }
    const burst=fade(age,13);
    this.mark(x,y+4,depth+.3,28+age,13+age*.6,0,color.storm,burst*.7,shape.mist);
    this.mark(x,y+2,depth+.6,19,7,0,color.white,burst*.91,shape.spark);
    const count=reduced?13:24;
    for(let i=0;i<count;i++){
      const r=random+i*7,angle=i*TAU/count+seed(r)*.48;
      const span=(.76+seed(r+2)*1.49)*age*speed;
      const lift=Math.max(0,(.86+seed(r+4)*1.85)*age-age*age*.077)*speed;
      const size=(1.45+seed(r+8)*2.6)*Math.sqrt(life);
      this.mark(x+Math.cos(angle)*span,y+lift+1,depth+Math.sin(angle)*span*.55,
        size,size*(i%3?.56:1.24),angle+age*.1,i%5===0?color.ivory:i%2?color.white:color.storm,life*.91*width/4);
    }
  }
  thunder(side,room,camera,age,cue){
    const depth=8.6,reduced=this.reduced.matches;
    cue.layout??=this.thunderLayout(camera,side,room,cue.tick,depth);
    const {left,top,width,height,strikes}=cue.layout;
    if(!reduced)this.mark(left+width/2,top-height/2,depth-.12,width,height,0,color.storm,
      .22*Math.exp(-Math.abs(age-4)*.23),shape.veil);
    for(const strike of strikes){
      const time=age-strike.delay;
      if(time<0)continue;
      const strength=Math.pow(fade(Math.max(0,time-5),23),1.55)*(reduced?.64:1);
      if(strength>0){
        this.lightningPath(strike.trunk,depth,strength,strike.width,Math.min(1,(time+1)/5));
        for(const {main,fork,delay} of strike.branches){
          const growth=time-delay;
          if(growth<=0)continue;
          this.lightningPath(main,depth,strength*.9,strike.width*.38,Math.min(1,growth/4));
          if(growth>2)this.lightningPath(fork,depth,strength*.76,strike.width*.21,Math.min(1,(growth-2)/3));
        }
      }
      if(time>=4&&strike.grounded)this.thunderImpact(strike,depth,time-4,reduced);
    }
  }
  draw(side,camera,room,figures){
    this.setSide(side);this.count=0;
    const {cage,faces,edges}=this.shield;
    cage.visible=Boolean(side&&!side.dead&&side.effects.shield);
    if(side&&!side.dead){
      const {hero,effects,tick}=side,t=tick/60,x=hero.x,y=-hero.y;
      this.shadowEyes(side,figures);
      const age=spell=>tick-(this.cues.get(spell)?.tick??-Infinity);
      if(tick!==this.tick){
        if(effects.jump&&this.grounded&&!hero.grounded&&hero.vy<0&&!hero.recoil){
          this.jumpTick=tick;this.jumpOrigin={x,y:y+hero.vy};
        }
        this.tick=tick;this.grounded=hero.grounded;
      }
      if(cage.visible){
        const pulse=fade(age('shield'),29);
        cage.position.set(x,y+(hero.crouch?10:15),5);
        cage.rotation.set(.12,t*.9,.17);
        cage.scale.setScalar(1+pulse*.14);
        faces.material.opacity=.10+pulse*.17;edges.material.opacity=.59+pulse*.32;
        this.orbit(x,y+3,7,t,10,13,28,[color.frost,color.mint],.58+pulse*.38);
      }
      if(effects.jump){
        const pulse=fade(age('jump'),23);
        this.wind(x,y+.4,6,t,10,8+pulse*4,5+pulse*4,.37+pulse*.39);
        if(this.jumpOrigin&&tick-this.jumpTick<29){
          const p=fade(tick-this.jumpTick,29);
          this.wind(this.jumpOrigin.x,this.jumpOrigin.y,7,t,18,10+(1-p)*10,15,p*.94);
          this.wind(x,y-1,7,t,13,11,8,p*.78);
        }
      }
      const life=age('life');
      if(life<53){
        const alpha=fade(life,53);
        const swell=Math.sin(Math.PI*Math.min(1,life/30));
        this.mark(x,y+16+life*.27,7,37,39,0,color.rose,swell*.32,shape.mist);
        this.orbit(x,y+5,8,life/35,24,16,38,[color.rose,color.blush],Math.sqrt(alpha));
        for(let i=0;i<8;i++){
          const p=fraction(life/49+i*.133),dx=(i%2?1:-1)*(3+seed(i+12)*14);
          this.mark(x+dx,y+5+p*38,8,6.2-p*2.6,6.2-p*2.6,0,i%3?color.rose:color.blush,
            Math.sin(p*Math.PI)*Math.sqrt(alpha),shape.heal);
        }
      }
      const fairy=age('fairy');
      if(fairy<48){
        const alpha=fade(fairy,48);
        this.orbit(x,y+4,8,fairy/18,32,11+8*alpha,31,[color.gold,color.ivory],.97*Math.sqrt(alpha));
        const ring=fade(Math.abs(fairy-13),14);
        this.wind(x,y+9,7,fairy/30,16,18,13,ring*.8);
        this.mark(x,y+13,8.2,10+ring*21,10+ring*21,Math.PI/4,color.gold,ring*.54,shape.mist);
      }
      if(effects.fairy&&fairy>=16)this.orbit(x,y+2,7,t,8,10,13,[color.gold,color.ivory],.61);
      if(effects.fire)this.flames(hero,t,.8+fade(age('fire'),27)*.2);
      if(effects.reflect){
        const guard=shieldBounds(hero),sy=-guard.y+guard.height*.5,pulse=fade(age('reflect'),30);
        for(let i=0;i<12;i++){
          const a=t*4+i*TAU/12,p=fraction(t*1.7+i/12),r=1+p*.6;
          this.mark(guard.x+Math.cos(a)*5.4*r,sy+Math.sin(a)*8*r,7,2+p*2,2+p*4,-a,
            prism[i%4],Math.sin(p*Math.PI)*(.7+pulse*.27));
        }
        const beat=.4+.25*Math.sin(t*6)+pulse*.3;
        this.mark(guard.x,sy,8,12,13,.13,prism[Math.floor(t*4)%4],beat);
      }
      const change=age('spell');
      if(change<48){
        for(const target of this.cues.get('spell').targets??[]){
          const p=change/48;
          for(let i=0;i<23;i++){
            const a=i*2.39996,drift=(3+seed(i)*17)*Math.sqrt(p),size=5+seed(i+9)*11+p*5;
            this.mark(target.x+Math.cos(a)*drift,-target.y+Math.min(target.height*.42,18)+Math.sin(a)*drift*.57+p*15,
              7+seed(i+6)*2,size,size,a+p,[color.pink,color.lilac,color.plum][i%3],Math.sqrt(1-p)*.63,shape.mist);
          }
        }
      }
      const thunder=age('thunder');
      if(thunder<thunderTicks)this.thunder(side,room,camera,thunder,this.cues.get('thunder'));
    }
    const {mesh,tint,style}=this.pool;
    mesh.count=this.count;
    if(this.count){mesh.instanceMatrix.needsUpdate=true;tint.needsUpdate=true;style.needsUpdate=true;}
    return this.count>0||cage.visible;
  }
}
