import {finish,surface} from './accent-materials.js';
import * as T from 'three';
import {batch,box,disc,group,mesh,shape} from './card.js';
import {ovalIronLink} from './iron-link.js';
import {doorChains,doorChainLink,doorLockPose,doorPanelRise} from '../native/door-opening.js';

const shadow='#35383d',iron='#60676b',edge='#929898',rivet='#aaa69a';
const panelMaterials=new Map();

function clipPanel(panel,ceiling){
  for(const piece of panel.children){
    const base=piece.material,key=base.id+'/'+ceiling;
    if(!panelMaterials.has(key)){
      const clipped=base.clone();
      clipped.onBeforeCompile=base.onBeforeCompile;
      clipped.clippingPlanes=[new T.Plane(new T.Vector3(0,-1,0),ceiling)];
      clipped.clipShadows=true;
      panelMaterials.set(key,clipped);
    }
    piece.material=panelMaterials.get(key);
  }
}

export class LockedPalaceDoor {
  constructor(parent,actor){
    this.actor=actor;
    this.root=group(parent,actor.x,-actor.y,0);
    this.root.name='Chained palace door';
    const shell=this.panel=group(this.root);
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
    batch(shell);
    clipPanel(shell,48-actor.y);

    const anchors=group(this.root);
    for(const {x,y} of doorChains){
      box(anchors,x,y,5.4,3.1,3.6,.84,shadow);
      disc(anchors,x,y,6.17,.78,rivet,8);
    }
    batch(anchors);
    this.lock=group(this.root,0,24,0);
    const badge=group(this.lock,0,-24,0);
    const shackle=new T.TorusGeometry(3.3,.76,8,20,Math.PI);
    finish(mesh(badge,shackle,'#a3aaa8',0,27.0,8.83),'iron','#adb2ae');
    box(badge,0,23.6,8.8,10.3,9.4,2.5,shadow);
    finish(shape(badge,[[-4.2,19.7],[4.2,19.7],[4.8,20.4],[4.8,26.8],[4.05,27.55],
      [-4.05,27.55],[-4.8,26.8],[-4.8,20.4]],'#929991',10.09,.38),'brass','#bb9b67');
    box(badge,0,26.9,10.6,7.55,.52,.23,'#b9c0b7');
    disc(badge,0,24.05,10.66,1.03,'#32373b',12);
    shape(badge,[[-.38,23.8],[.37,23.8],[.73,21.65],[-.73,21.65]],'#32373b',10.71,.09);
    batch(this.lock);
    for(const piece of this.lock.children){
      const base=piece.material;
      piece.material=base.clone();
      piece.material.onBeforeCompile=base.onBeforeCompile;
      piece.material.transparent=true;
    }

    const count=doorChains.reduce((n,run)=>n+run.count,0);
    const links=this.links=new T.InstancedMesh(ovalIronLink(),surface('iron','#d8d8cf'),count);
    this.marker=new T.Object3D();
    const color=new T.Color();let i=0;
    for(const run of doorChains)for(let j=0;j<run.count;j++)links.setColorAt(i++,color.set(j%2?'#858c8f':'#b7b9ae'));
    links.name='Four anchored iron chains';
    links.castShadow=links.receiveShadow=true;
    links.frustumCulled=false;
    links.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.root.add(links);
  }

  dispose(){
    for(const piece of this.lock.children)piece.material.dispose();
  }

  sync(progress){
    this.root.visible=!this.actor.hidden;
    if(progress===this.progress)return;
    this.progress=progress;
    const rise=doorPanelRise(progress);
    this.panel.position.y=rise;
    this.panel.visible=rise<48;
    const lock=doorLockPose(progress);
    this.lock.position.set(lock.x,lock.y,lock.z);
    this.lock.rotation.z=lock.angle;
    this.lock.visible=lock.opacity>0;
    if(this.lock.visible)for(const {material} of this.lock.children){
      material.opacity=lock.opacity;
      material.depthWrite=lock.opacity===1;
    }
    const {marker,links}=this;let i=0;
    for(const run of doorChains)for(let j=0;j<run.count;j++){
      const {x,y,z,angle}=doorChainLink(run,j,progress);
      marker.position.set(x,y,z);
      marker.rotation.set(0,j%2?1.05:.12,angle,'ZXY');
      marker.updateMatrix();links.setMatrixAt(i++,marker.matrix);
    }
    links.instanceMatrix.needsUpdate=true;
  }
}
