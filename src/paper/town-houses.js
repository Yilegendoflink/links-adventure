import {finish} from './accent-materials.js';
import * as T from 'three';
import {box,group,line,shape} from './card.js';

// The oblique return occupies one column of the original building footprint.
// Use that width for the front elevation; the side itself extends along Z.
const wallTiles=new Set([79,129,131,206]);
export const isHouseReturn=id=>wallTiles.has(id-1);
export const isHouseWall=id=>wallTiles.has(id)||[138,139,140,141,146,210,211].includes(id);
export const isHouseRoof=id=>id===133||id===134||id===208||id===209;
const facade=id=>wallTiles.has(id)||(id>=135&&id<=141)||id===146||id===210||id===211;
const front=-21.8,depth=32;

const houseInks=[
  ['#b8c9bf','#56746c','#b48257'],['#ead2af','#986954','#647f80'],
  ['#b6cecc','#536d7a','#ae7656'],['#e3cba1','#806148','#748767']
];

function foldWall(g,left,right,top,bottom,id,inks,doors){
  const w=right-left,h=top-bottom,cy=(top+bottom)/2,cz=front-depth/2;
  const [color,frame,trim]=inks;
  const openings=doors.filter(d=>!d.chimney&&d.base===bottom&&d.x+d.opening>left&&d.x-d.opening<right);
  let start=left;
  for(const d of openings){
    const l=Math.max(start,d.x-d.opening),r=Math.min(right,d.x+d.opening);
    if(l>start)box(g,(start+l)/2,cy,cz,l-start,h,depth,color);
    if(h>30&&r>l)box(g,(l+r)/2,(top+bottom+30)/2,cz,r-l,h-30,depth,color);
    start=Math.max(start,r);
  }
  if(start<right)box(g,(start+right)/2,cy,cz,right-start,h,depth,color);
  const elevation=group(g,left,bottom,front+.25);
  for(const y of [h-1.6,...(h>65?[h*.50]:[])]){
    box(elevation,w/2,y,0,w+1.6,2.7,2.8,frame);
    box(elevation,w/2,y+.95,1.5,w+2.2,.55,.45,trim);
  }
  for(const x of [1.6,w-1.6]){
    if(openings.some(d=>Math.abs(left+x-d.x)<d.opening+1))continue;
    box(elevation,x,h/2,0,2.4,h,1.7,frame);
    if(h>30){
      const dir=x<w/2?1:-1;
      line(elevation,x,h-13,x+dir*Math.min(11,w*.18),h-2,.78,1.65,frame);
    }
    if(id===129)for(let y=5;y<h-12;y+=9){
      const length=y%2?4.8:7.6;
      finish(box(elevation,x===1.6?length/2:w-length/2,y,1.15,length,4.8,.8,'#c4b59e'),'stone','#c8b8a0');
    }
  }
  // Collect rain at one eave. The spout follows the timber post down to a
  // shallow stone splash block, leaving the open door footprint clear.
  const drainX=w-4;
  if(h>49&&w>50&&!openings.some(d=>Math.abs(left+drainX-d.x)<d.opening+7)){
    const copper='#a88364',patina='#6e8c81';
    finish(line(elevation,drainX-3,h-1,drainX,h-5,2.5,1.35,copper,1.2),'brass',copper);
    finish(line(elevation,drainX,h-5,drainX,5,2.5,1.45,copper,1.2),'brass',copper);
    for(let y=9;y<h-7;y+=17){
      finish(box(elevation,drainX,y,2.6,2.15,1.45,1.65,patina),'brass',patina);
      box(elevation,drainX-1.6,y,1.3,2.8,.55,1.3,frame);
    }
    finish(line(elevation,drainX,5,drainX-2.8,2.9,2.6,1.6,copper,1.3),'brass',patina);
    finish(box(elevation,drainX-3.1,.65,2.9,6.3,1.3,4.2,trim),'stone','#9a9283');
  }
  // Lay the trim in each side wall's own plane, from the street to the back.
  const masonry=id===129;
  const seam=masonry?new T.Color(color).multiplyScalar(.70).getHex():'#97836c';
  for(const sign of [-1,1]){
    const face=group(g,sign>0?right:left,bottom,sign>0?front:front-depth);
    face.rotation.y=sign*Math.PI/2;
    if(masonry){
      for(let y=0;y<h;y+=8){
        line(face,0,y,depth,y,.08,.42,seam);
        for(let z=(y/8%2?4:12);z<depth;z+=16)line(face,z,y,z,Math.min(h,y+8),.08,.42,seam);
      }
    }else{
      for(const z of [1,depth-1])box(face,z,h/2,.1,1.5,h,.45,seam);
      if(id===131)line(face,1,1,depth-1,h-1,.12,1.15,seam);
    }
  }
}

function pitchedRoof(g,left,right,eave,rise,id,inks,seed){
  const w=right-left,span=depth+5,half=span/2,roofZ=front+2.5;
  const roof=inks[1];
  const ink=new T.Color(roof).lerp(new T.Color('#c8b89e'),.26).getHex();
  const end=group(g,left,eave,roofZ);
  end.rotation.y=Math.PI/2;
  shape(end,[[0,0],[half,rise],[span,0]],id===134?'#818a86':'#9b8265',0,w);
  const slope=Math.hypot(half,rise),angle=Math.atan2(half,rise);
  for(const sign of [1,-1]){
    const face=group(g,(left+right)/2,eave,sign>0?roofZ:roofZ-span);
    if(sign<0)face.rotation.y=Math.PI;
    face.rotateX(-angle);
    const lower=slope*Math.min(1,16/rise);
    box(face,0,lower/2,.35,w+2,lower,.8,roof);
    if(lower<slope)box(face,0,(lower+slope)/2,.35,w+2,slope-lower,.8,roof);
    const courses=Math.max(2,Math.round(slope/7)),step=slope/courses;
    for(let row=0;row<courses;row++){
      const y=row*step;
      if(id===134){
        for(let x=-w/2+(row%2)*5;x<w/2;x+=10){
          const rw=Math.min(9.8,w/2-x),mid=x+rw/2;
          shape(face,[[x,y+step],[x+rw,y+step],[x+rw,y+1.9],[mid,y+.4],[x,y+1.9]],
            (Math.floor(x-left)+row*7)%5===0?ink:roof,.82,.45);
        }
      }else{
        box(face,0,y,.82,w+2,.65,.45,ink);
        for(let x=-w/2+4+(row%2)*4;x<w/2-3;x+=9)
          line(face,x,y+.4,x,y+step-.35,.82,.48,ink);
      }
    }
  }
  box(g,(left+right)/2,eave+rise,roofZ-half,w+2,1.3,1.8,ink);
  if(w>=55&&seed%2===0){
    const cx=left+w*(seed%2?.36:.59),base=eave+2,peak=Math.min(20,rise*.76);
    const dormer=group(g,cx,base,roofZ+1);
    shape(dormer,[[-10,0],[-10,peak*.45],[0,peak],[10,peak*.45],[10,0]],inks[0],-14,15);
    for(const sign of [-1,1]){
      line(dormer,sign*11,peak*.45-1,0,peak+1,1.7,1.8,inks[2],2);
      line(dormer,sign*7,2,sign*7,peak*.46,1.2,1.15,inks[1]);
    }
    box(dormer,0,1.2,1,21,2.2,3,inks[2]);
    const vent=group(dormer,0,peak*.47,1.2);
    shape(vent,[[-3.5,0],[0,3.6],[3.5,0],[0,-3.6]],'#60554c',0,.6);
    box(vent,0,0,.8,5,.6,.4,inks[0]);
  }
  if(w>=47){
    const x=left+w*(seed%2?.26:.71),y=eave+rise,z=roofZ-half-3;
    box(g,x,y+2,z,6.5,15,6,'#bf977f');
    box(g,x,y+9,z,8,2,7.5,'#ddc3a0');
    box(g,x,y+10,z,4.4,.26,3.8,'#61554e');
  }
}

export function streetHouseShells(g,room,town,doors){
  const {width,data,tilewidth:tw,tileheight:th}=room;
  const spans=new Map();
  const palette=col=>houseInks[(Math.floor(col*.57)+town+room.slot)%houseInks.length];
  const build=s=>foldWall(g,s.left,s.right,-s.first*th,-s.end*th,s.id,palette(s.left/tw),doors);
  for(let i=0;i<data.length;i++){
    const id=data[i],col=i%width,row=Math.floor(i/width);
    if(facade(id)&&(!col||!facade(data[i-1]))){
      let end=col+1;
      while(end<width&&facade(data[row*width+end]))end++;
      const next=end<width?data[row*width+end]:0;
      const hasReturn=isHouseReturn(next);
      const wall=hasReturn?next-1:id;
      if(!wallTiles.has(wall))continue;
      if(hasReturn)end++;
      const key=[col,end,wall].join('/'),prev=spans.get(key);
      if(prev&&prev.end===row){prev.end++;continue;}
      const span={left:col*tw,right:end*tw,first:row,end:row+1,id:wall};
      if(prev)build(prev);
      spans.set(key,span);
    }else if((id===134||id===209)&&(!col||data[i-1]!==id)){
      let end=col+1;
      while(end<width&&data[row*width+end]===id)end++;
      let top=row;
      while(top>0&&data[(top-1)*width+col]===id-1)top--;
      pitchedRoof(g,col*tw-1.8,end*tw+1.8,-(row+1)*th,(row+1-top)*th,id,palette(col),Math.floor(col*.57)+town);
    }
  }
  for(const s of spans.values())build(s);
}
