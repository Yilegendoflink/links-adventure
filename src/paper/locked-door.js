import * as T from 'three';
import {batch,box,disc,group,material,mesh,shape} from './card.js';
import {ovalIronLink} from './iron-link.js';

const shadow='#35383d',iron='#60676b',edge='#929898',rivet='#aaa69a';

export class LockedPalaceDoor {
  constructor(parent,actor){
    this.actor=actor;
    this.root=group(parent,actor.x,-actor.y,0);
    this.root.name='Chained palace door';
    const shell=group(this.root);
    box(shell,0,24,-2,19,48,12,'#4c4b4e');
    box(shell,0,24,4.11,17,44,.48,'#686b6c');
    for(const x of [-5.5,0,5.5]){
      box(shell,x-.12,24,4.43,4.8,42,.48,x===0?'#747979':'#6a7072');
      box(shell,x-2.28,24,4.72,.34,40,.18,shadow);
    }
    for(const x of [-9.3,9.3]){
      box(shell,x,24,3.9,2.1,48,2,shadow);
      box(shell,x-.32,24,5.02,.64,46,.32,edge);
    }
    for(const y of [1.5,46.5]){
      box(shell,0,y,4.92,20,2.3,1.55,iron);
      box(shell,0,y+.64,5.77,18.4,.42,.26,edge);
    }

    const runs=[];
    for(const sign of [-1,1])for(const top of [false,true]){
      const corner={x:sign*8.65,y:top?44:4,z:6.0};
      const lock={x:sign*3.6,y:top?25.9:21.1,z:8.0};
      const dx=lock.x-corner.x,dy=lock.y-corner.y,dz=lock.z-corner.z;
      runs.push({corner,dx,dy,dz,count:Math.ceil(Math.hypot(dx,dy)/2.12)});
      box(shell,corner.x,corner.y,5.4,3.1,3.6,.84,shadow);
      disc(shell,corner.x,corner.y,6.17,.78,rivet,8);
    }
    const shackle=new T.TorusGeometry(3.3,.76,8,20,Math.PI);
    mesh(shell,shackle,'#a3aaa8',0,27.0,8.83);
    box(shell,0,23.6,8.8,10.3,9.4,2.5,shadow);
    shape(shell,[[-4.2,19.7],[4.2,19.7],[4.8,20.4],[4.8,26.8],[4.05,27.55],
      [-4.05,27.55],[-4.8,26.8],[-4.8,20.4]],'#929991',10.09,.38);
    box(shell,0,26.9,10.6,7.55,.52,.23,'#b9c0b7');
    disc(shell,0,24.05,10.66,1.03,'#32373b',12);
    shape(shell,[[-.38,23.8],[.37,23.8],[.73,21.65],[-.73,21.65]],'#32373b',10.71,.09);
    batch(shell);

    const count=runs.reduce((n,run)=>n+run.count,0);
    const links=new T.InstancedMesh(ovalIronLink(),material('#ffffff'),count);
    const marker=new T.Object3D(),color=new T.Color();let i=0;
    for(const {corner,dx,dy,dz,count} of runs)for(let j=0;j<count;j++){
      const t=(j+.44)/count;
      marker.position.set(corner.x+dx*t,corner.y+dy*t,corner.z+dz*t);
      marker.rotation.set(0,j%2?1.05:.12,Math.atan2(-dx,dy),'ZXY');
      marker.updateMatrix();links.setMatrixAt(i,marker.matrix);
      links.setColorAt(i++,color.set(j%2?'#858c8f':'#b7b9ae'));
    }
    links.name='Four anchored iron chains';
    links.castShadow=links.receiveShadow=true;
    this.root.add(links);this.sync();
  }

  sync(){
    this.root.visible=!this.actor.dead&&!this.actor.hidden;
  }
}
