import * as T from 'three';
import {blocked} from './side-physics.js';

const tile=16,fadeWidth=3;
const rim=new T.Color(0x26252d);
const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false,toneMapped:false});

function contours(room,side){
  const positions=[],colors=[],indices=[];
  const solid=(col,row)=>blocked(room,side,col*tile+tile/2,row*tile+tile/2);
  // The strip fades into the rock. Only edges bordering open space are drawn.
  function edge(x1,y1,x2,y2,nx,ny){
    const dx=nx*fadeWidth,dy=ny*fadeWidth,i=positions.length/3;
    positions.push(x1,-y1,0,x2,-y2,0,x1+dx,-y1-dy,0,x2+dx,-y2-dy,0);
    colors.push(rim.r,rim.g,rim.b,rim.r,rim.g,rim.b,0,0,0,0,0,0);
    indices.push(i,i+1,i+2,i+1,i+3,i+2);
  }
  for(let row=0;row<room.height;row++)for(let col=0;col<room.width;col++){
    if(!solid(col,row))continue;
    const x=col*tile,y=row*tile,right=x+tile,bottom=y+tile;
    if(row>0&&!solid(col,row-1))edge(x,y,right,y,0,1);
    if(row+1<room.height&&!solid(col,row+1))edge(x,bottom,right,bottom,0,-1);
    if(col>0&&!solid(col-1,row))edge(x,y,x,bottom,1,0);
    if(col+1<room.width&&!solid(col+1,row))edge(right,y,right,bottom,-1,0);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

export class CaveContours {
  constructor(parent){
    this.mesh=new T.Mesh(new T.BufferGeometry(),material);
    this.mesh.name='Unlit cave contours';this.mesh.visible=false;
    parent.add(this.mesh);
  }
  warm(target){
    const sample=new T.Mesh(new T.PlaneGeometry(1,1),material);
    sample.frustumCulled=false;
    target.add(sample);
    return ()=>sample.geometry.dispose();
  }
  draw(room,side){
    this.mesh.visible=Boolean(room);
    if(!room)return;
    const revision=JSON.stringify([side.broken,side.added]);
    if(room===this.room&&revision===this.revision)return;
    this.mesh.geometry.dispose();this.mesh.geometry=contours(room,side);
    this.room=room;this.revision=revision;
  }
}
