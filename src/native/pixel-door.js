import * as T from 'three';
import {doorChains,doorChainLink,doorLockPose,doorPanelRise,doorProgress} from './door-opening.js';

const width=64,height=54,center=width/2,top=48;

export class PixelPalaceDoors {
  constructor(scene,imageFor){
    this.root=new T.Group();
    scene.add(this.root);
    this.imageFor=imageFor;
    this.meshes=[];
    this.geometry=new T.PlaneGeometry(width,height);
  }

  makeMesh(){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.minFilter=texture.magFilter=T.NearestFilter;
    const mesh=new T.Mesh(this.geometry,new T.MeshBasicMaterial({
      map:texture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
    }));
    mesh.renderOrder=2;
    this.root.add(mesh);
    return mesh;
  }

  draw(side,sheet){
    const image=this.imageFor(sheet?.image),rect=sheet?.frames[2];
    this.root.visible=Boolean(image&&rect);
    if(!this.root.visible)return;
    let count=0;
    for(const door of side.actors){
      if(door.kind!=='locked_door'||door.hidden)continue;
      const mesh=this.meshes[count]??=this.makeMesh();
      count++;
      mesh.visible=true;
      mesh.position.set(door.x,top-height/2-door.y,2);
      const progress=doorProgress(side,door);
      if(mesh.userData.progress===progress&&mesh.userData.image===image)continue;
      mesh.userData.progress=progress;mesh.userData.image=image;
      const texture=mesh.material.map,ctx=texture.image.getContext('2d');
      ctx.clearRect(0,0,width,height);
      ctx.imageSmoothingEnabled=false;
      const rise=Math.round(doorPanelRise(progress));
      if(rise<top){
        ctx.drawImage(image,rect.x,rect.y,rect.width,rect.height,center-8,-rise,16,top);
        ctx.fillStyle='#687176';
        for(const x of [center-10,center+8])ctx.fillRect(x,-rise,2,top);
      }
      for(const run of doorChains){
        ctx.fillStyle='#7a817c';
        ctx.fillRect(Math.round(center+run.x)-1,Math.round(top-run.y)-1,3,3);
        for(let j=0;j<run.count;j++){
          const link=doorChainLink(run,j,progress);
          ctx.fillStyle=j%2?'#646c71':'#b0b7af';
          ctx.fillRect(Math.round(center+link.x),Math.round(top-link.y),2,2);
        }
      }
      const lock=doorLockPose(progress);
      ctx.save();
      ctx.globalAlpha=lock.opacity;
      ctx.translate(Math.round(center+lock.x),Math.round(top-lock.y));
      ctx.rotate(-lock.angle);
      ctx.fillStyle='#b4b9af';
      ctx.fillRect(-3,-7,6,2);ctx.fillRect(-4,-5,2,3);ctx.fillRect(2,-5,2,3);
      ctx.fillStyle='#393d46';ctx.fillRect(-5,-3,10,9);
      ctx.fillStyle='#929b94';ctx.fillRect(-4,-2,8,7);
      ctx.fillStyle='#383f43';ctx.fillRect(-1,0,2,3);
      ctx.restore();
      texture.needsUpdate=true;
    }
    for(let i=count;i<this.meshes.length;i++)this.meshes[i].visible=false;
  }
}

