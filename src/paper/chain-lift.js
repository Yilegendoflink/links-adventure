import * as T from 'three';
import {group,box,shape,line,disc,batch,material} from './card.js';
import {spawnFeet} from '../native/side-physics.js';

const iron='#505761',shade='#343c47',brass='#bf925b',edge='#e4c48c',wood='#96724f';
const radius=3.9,pitch=2.15,axleHeight=45,tackleZ=7.3;

function wheel(parent,x,y,z){
  const hub=group(parent,x,y,z);
  disc(hub,0,0,0,radius+.48,shade,24);
  disc(hub,0,0,.22,radius,brass,24);
  disc(hub,0,0,.48,radius-.72,shade,24);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    line(hub,0,0,(radius-.55)*Math.cos(a),(radius-.55)*Math.sin(a),.73,.67,brass);
  }
  disc(hub,0,0,1,1.06,edge,8);batch(hub);return hub;
}

function cage(parent){
  const car=group(parent);
  box(car,0,-2.2,0,25,3.2,12,shade);
  for(let i=0;i<7;i++)box(car,(i-3)*3.5,-.37,0,3.38,.74,11.6,i%3===1?'#c8a578':'#ad8962');
  box(car,0,-2.4,6.12,25,1.2,.66,brass);
  for(const sign of [-1,1]){
    const x=sign*11.5;
    for(const z of [-5.2,5.2]){
      box(car,x,17,z,1.12,34,1.25,iron);
      box(car,x,1.8,z,2.05,3.6,2,brass);
      box(car,x,32.7,z,1.85,2.1,1.9,brass);
    }
    // Bracing is on the back and sides; the centre stays open for boarding.
    const wall=group(car,x,0,0);wall.rotation.y=Math.PI/2;
    for(const [a,b] of [[-5,5],[5,-5]])line(wall,a,5,b,27,0,.82,iron,.75);
    line(car,x,4,sign*2,17,-5.35,.8,'#777468');
    line(car,sign*2,17,x,29,-5.35,.8,'#777468');
    const corner=group(car,x,0,5.9);corner.scale.x=sign;
    shape(corner,[[-4,0],[1,0],[1,9],[-.5,9],[-1.3,4.5],[-4,2]],iron,0,.49);
    shape(corner,[[-4,32.7],[1,32.7],[1,26],[0,27],[-1,30]],brass,0,.49);
    for(const y of [2.3,31.4])disc(corner,-.15,y,.65,.55,edge,8);
    disc(car,x,-2.25,6.62,.65,edge,8);
  }
  box(car,0,33,-.1,26,2.1,12,iron);
  box(car,0,34.2,0,26.4,.65,12.4,brass);
  for(const z of [-4,tackleZ]){
    shape(car,[[-12,34],[0,44],[12,34],[9,34],[0,40],[-9,34]],brass,z,.84);
  }
  box(car,0,42.4,1.8,2.5,5,13,iron);
  box(car,0,34.1,5.9,25,.8,4,brass);
  batch(car);return car;
}

function ovalLink(){
  const outer=new T.Shape(),hole=new T.Path();
  outer.absellipse(0,0,.96,1.64,0,2*Math.PI,false,0);
  hole.absellipse(0,0,.48,1.13,0,2*Math.PI,true,0);outer.holes.push(hole);
  const geo=new T.ExtrudeGeometry(outer,{depth:.34,curveSegments:6,bevelEnabled:false});
  geo.translate(0,0,-.17);return geo;
}

// The chain is fastened at the headstock, wraps under the travelling sheave,
// then over the drive wheel and down into the return well (2:1 reeving).
export class ChainLift {
  constructor(parent,actor,room){
    this.actor=actor;this.root=group(parent,actor.x,0,0);this.root.name='Chain lift';
    let left=Math.floor(actor.x/16);
    while(left>0&&!room.solid[(room.height-1)*room.width+left-1])left--;
    const landing=spawnFeet(room,{broken:{}},Math.max(1,left*16-3),room.heightPx-32);
    this.head=actor.down&&!actor.up?Math.max(8-(actor.originY??landing+8),-landing)+72:64;
    this.bottom=-room.heightPx-16;
    const frame=group(this.root),h=this.head,low=this.bottom;
    for(const sign of [-1,1]){
      box(frame,sign*13.4,(h+low)/2,-7.3,1.15,h-low,2,'#626269');
      for(let y=h-12;y>low;y-=41)box(frame,sign*13.4,y,-8.8,3.5,2.1,3.6,'#887965');
    }
    box(frame,0,h+5,.5,29,3.4,16,iron);
    box(frame,0,h+6.6,tackleZ,30,.8,2.4,brass);
    for(const x of [-13,13])line(frame,x,h-4,x*.5,h+4,-3,1.65,'#847a68');
    box(frame,-radius,h+2,tackleZ,2.3,4,2.4,brass);
    box(frame,3*radius,low+1,tackleZ,4,3,3,shade);
    batch(frame);
    this.car=cage(this.root);
    this.travelling=wheel(this.car,0,axleHeight,tackleZ);
    this.drive=wheel(this.root,2*radius,h,tackleZ);
    const maxLinks=Math.ceil((3*(h-low+32)+2*Math.PI*radius)/pitch)+4;
    this.chain=new T.InstancedMesh(ovalLink(),material('#ffffff'),maxLinks);
    this.chain.name='Reeved chain';this.chain.frustumCulled=false;this.chain.receiveShadow=true;
    this.chain.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const c=new T.Color();
    for(let i=0;i<maxLinks;i++)this.chain.setColorAt(i,c.set(i%9===0?'#dbac63':i%2?'#94918a':'#c1bbb0'));
    this.root.add(this.chain);this.temp=new T.Object3D();this.sync();
  }
  sync(){
    const lift=this.actor;
    this.root.visible=!(lift.dead||lift.hidden||lift.invisible);
    if(!this.root.visible||this.lastY===lift.y)return;
    this.lastY=lift.y;
    const floor=8-lift.y,cy=floor+axleHeight,h=this.head;
    this.car.position.y=floor;
    const straight=Math.max(0,h-cy),arc=Math.PI*radius;
    this.travelling.rotation.z=-straight/radius;
    this.drive.rotation.z=2*straight/radius;
    const end=2*(straight+arc)+h-this.bottom;
    let i=0;
    for(let s=pitch/2;s<end;s+=pitch,i++){
      let x,y,turn;
      if(s<straight){x=-radius;y=h-s;turn=Math.PI;}
      else if(s<straight+arc){
        const a=Math.PI+(s-straight)/radius;
        x=radius*Math.cos(a);y=cy+radius*Math.sin(a);turn=a;
      }else if(s<2*straight+arc){
        x=radius;y=cy+s-straight-arc;turn=0;
      }else if(s<2*(straight+arc)){
        const a=Math.PI-(s-2*straight-arc)/radius;
        x=2*radius+radius*Math.cos(a);y=h+radius*Math.sin(a);turn=a-Math.PI;
      }else{x=3*radius;y=h-(s-2*(straight+arc));turn=Math.PI;}
      this.temp.position.set(x,y,tackleZ);
      this.temp.rotation.set(0,i%2?1.05:.14,turn,'ZXY');this.temp.updateMatrix();
      this.chain.setMatrixAt(i,this.temp.matrix);
    }
    this.chain.count=i;this.chain.instanceMatrix.needsUpdate=true;
  }
}
