import {box,diamond,disc,group,line,shape} from './card.js';

const layouts=new WeakMap();

// Streets and interiors use this same motif. Match the two-cell opening,
// cheek wall and floor together so closed walls keep their own artwork.
export function townPassages(room){
  if(layouts.has(room))return layouts.get(room);
  const {data,width,height}=room,tiles=new Set(),sites=[];
  for(let row=1;row<height-1;row++)for(let col=0;col<width-1;col++){
    const i=row*width+col;
    if(data[i]!==215||data[i+1]!==215||!room.solid[i+width]||!room.solid[i+width+1])continue;
    const right=col>0&&data[i-1]===201;
    if(!right&&!(col+2<width&&data[i+2]===194))continue;
    const start=right?col-1:col,end=start+3;
    const motif=right?[200,201,202,203,215]:[193,194,195,196,215];
    let top=row;
    for(let r=row;r>=0;r--){
      let used=false;
      for(let c=start;c<end;c++){
        const k=r*width+c;if(!motif.includes(data[k]))continue;
        tiles.add(k);used=true;
      }
      if(!used)break;top=r;
    }
    sites.push({x:(right?start:end)*room.tilewidth,base:-(row+1)*room.tileheight,
      direction:right?1:-1,length:3*room.tilewidth,height:(row+1-top)*room.tileheight});
  }
  const result={tiles,sites};layouts.set(room,result);return result;
}

function archPoint(radius,spring,angle){
  return [radius*Math.cos(angle),spring+radius*Math.sin(angle)];
}
function archBand(parent,inner,outer,spring,z,depth,color,start=0,end=Math.PI){
  const count=Math.max(2,Math.ceil((end-start)*8)),p=[];
  for(let j=0;j<=count;j++)p.push(archPoint(outer,spring,start+(end-start)*j/count));
  for(let j=count;j>=0;j--)p.push(archPoint(inner,spring,start+(end-start)*j/count));
  shape(parent,p,color,z,depth);
}
function portal(parent,r,spring,z,colors){
  const {stone,lip,shade}=colors;
  for(const sign of [-1,1]){
    const x=sign*(r+2.4);
    box(parent,x,spring/2,z,4.8,spring,3.4,stone);
    box(parent,x,2,z,6.2,4,4.4,shade);
    box(parent,x,spring-.5,z,6,2.2,4.1,lip);
    line(parent,x+sign,5,x+sign,spring-2,z+1.8,.5,lip);
  }
  archBand(parent,r-.35,r+5.6,spring,z-1.3,2.6,shade);
  for(let i=0;i<9;i++){
    const a=Math.PI*i/9,b=Math.PI*(i+1)/9;
    archBand(parent,r,r+(i===4?6.6:4.8),spring,z+1.32,i===4?1.25:.7,i===4?lip:stone,a+.009,b-.009);
  }
}

// Fold the side wall from the brick backdrop towards the camera. The door
// is cut out of its thickness, across Link's original horizontal route.
export function indoorPassages(g,room){
  for(const site of townPassages(room).sites){
    const end=group(g,site.x,site.base,0);end.scale.x=site.direction;
    const jambX=site.length-12,back=-45,width=70,center=4-back,r=14,spring=32;
    const wall=group(end,jambX,0,back);wall.rotation.y=-Math.PI/2;
    const high=111;
    const plaster='#ac8870',lining='#795e4d',frame='#936b4b',trim='#d5b48a';
    const face=[[0,0],[0,high],[width,high],[width,0],[center+r,0]];
    for(let j=0;j<=24;j++){
      const [u,y]=archPoint(r,spring,j*Math.PI/24);face.push([center+u,y]);
    }
    face.push([center-r,0]);
    shape(wall,face,plaster,-4,4);
    box(wall,width/2,high-2,1,width+.6,3,2.4,frame);
    box(wall,width/2,high-4,1,width+.7,.75,2.5,trim);
    for(const [left,right] of [[0,center-r-2],[center+r+2,width]]){
      box(wall,(left+right)/2,3.5,.83,right-left+.32,7,1.4,lining);
      box(wall,(left+right)/2,7.2,1.15,right-left+.48,.9,1.8,trim);
    }
    for(let y=13;y<high-5;y+=12){
      const intervals=y<spring+r+4?[[0,center-r-3],[center+r+3,width]]:[[0,width]];
      for(const [l,h] of intervals){
        if(h-l<3)continue;
        line(wall,l,y,h,y,.16,.45,'#997862');
        for(let u=l+7+(y%24);u<h-2;u+=23)line(wall,u,y,u,Math.min(high-3,y+8),.17,.4,'#997862');
      }
    }
    const mouth=group(wall,center,0,0);
    for(const z of [-4.2,.3]){
      for(const sign of [-1,1]){
        box(mouth,sign*(r+1.25),spring/2,z,2.5,spring,2.3,frame);
        box(mouth,sign*(r+1.2),2,z,3.6,4,2.9,lining);
        box(mouth,sign*(r+1.2),spring,z,4.4,1.6,3.2,trim);
      }
      archBand(mouth,r,r+3.4,spring,z-.8,1.9,frame);
      archBand(mouth,r+.4,r+1.2,spring,z+1.15,.45,trim);
    }
    archBand(mouth,r-.22,r+.35,spring,-4.1,4.5,lining);
    for(const sign of [-1,1])box(mouth,sign*(r+.02),spring/2,-1.8,.48,spring,4.6,lining);
    box(mouth,0,.23,-1,r*2+3,.46,9,'#ccb390');
    const inner=jambX,span=site.length-inner;
    // The rear lining meets the back of the playable tread at z=-13.35.
    box(end,site.length/2,-1.2,-26.675,site.length,2.4,26.65,'#95785e');
    box(end,inner+span/2,26,-14,span,52,1.8,'#52433c');
    box(end,inner+span/2,3,-12.9,span,4,.7,'#605044');
    box(end,inner+span/2,.07,2,span,.14,30,'#9e8066');
    for(let x=inner+4;x<site.length;x+=6)box(end,x,.18,2,.26,.1,30,lining);
    // The leaf stands open against the inside of the room, hinged at the
    // far jamb. Its face sits behind the player and clears the walking lane.
    const leaf=group(end,jambX-1,.65,back+center-r);
    leaf.rotation.y=-.13;
    shape(leaf,[[0,0],[-21,0],[-21,30],[-18,35],[-13,38],[-6,38],[-2,35],[0,31]],'#816046',0,.85);
    for(const x of [-16,-11,-6])line(leaf,x,2,x,32,.91,.42,'#a28260');
    for(const y of [7,27]){
      box(leaf,-10.5,y,1,20,1.8,.8,'#674f3e');
      box(leaf,-2.5,y,1.55,4,.8,.45,'#a79472');
    }
    line(leaf,-18,8,-4,26,1.05,1.3,'#987452');
    disc(leaf,-18,17,1.5,.95,'#c7a976',10);
  }
}

function ivy(g,x,y,z,dir){
  const b=group(g,x,y,z);b.scale.x=dir;
  for(const [x1,y1,x2,y2] of [[0,0,3,-4],[3,-4,3,-10],[3,-10,6,-15]])
    line(b,x1,y1,x2,y2,0,.45,'#64744f');
  for(const [dx,dy,k] of [[2,-2,-1],[3,-5,1],[3,-8,-1],[4,-11,1],[5,-13,-1]]){
    const leaf=group(b,dx,dy,.32);leaf.scale.x=k;
    shape(leaf,[[0,0],[1,1.3],[4,1],[3,-.8],[1.4,-1.2]],'#758a60',0,.22);
    shape(leaf,[[0,0],[4,1],[3,-.8]],'#a4ac79',.24,.12);
  }
}

export function townGatehouses(g,room,townId){
  for(const site of townPassages(room).sites){
    const b=group(g,site.x-6*site.direction,site.base,0);b.scale.x=site.direction;
    const leafy=[1,2,6].includes(townId),colors=leafy?
      {stone:'#879279',lip:'#c7c6a7',shade:'#5e695b',roof:'#668069'}:
      {stone:'#b4a187',lip:'#e2ccaa',shade:'#7e7166',roof:'#756c67'};
    const {stone,lip,shade,roof}=colors;
    const length=site.length-3,mid=length/2,near=4,far=length-4;
    const spring=31,r=17,cz=-3,cap=Math.min(85,site.height*.58);

    // This barrel runs along Link's direction of travel. Both mouths are
    // open; its underside, ribs and open near arcade can be seen from play.
    const tunnel=group(b,near,spring,cz);tunnel.rotation.y=Math.PI/2;
    archBand(tunnel,r,r+4.5,0,0,far-near,'#685e53');
    for(const f of [.25,.75])archBand(tunnel,r-.45,r+.2,0,(far-near)*f,1,'#786e61');
    for(const x of [near,mid,far]){
      const ring=group(b,x,0,cz);ring.rotation.y=x===near?-Math.PI/2:Math.PI/2;
      if(x===mid)archBand(ring,r-.8,r+.2,spring,-.7,1.4,shade);
      else{
        portal(ring,r,spring,0,colors);
        const cornice=x===near?cap-7:cap+5;
        const tympanum=[[-r-4,spring],[-r-4,cornice],[r+4,cornice],[r+4,spring]];
        for(let j=0;j<=20;j++)tympanum.push(archPoint(r,spring,j*Math.PI/20));
        shape(ring,tympanum,stone,-1.2,1.8);
        box(ring,0,cornice-3,.8,r*2+9,1.2,2.5,lip);
      }
    }
    // A receding rear wall takes the vault shadow. The floor is the existing
    // walkable street; these tiles and seams give the passage a shallow sill.
    box(b,mid,spring/2,cz-r-2,length-5,spring,3.5,shade);
    const paving=site.length+6;
    box(b,paving/2,.12,cz,paving,.24,2*r+9,'#a1937c');
    for(let x=near+4;x<paving;x+=8)box(b,x,.27,cz,.28,.1,2*r+4,'#837864');
    box(b,mid,4,cz-r,length-7,2.1,2.2,stone);
    for(let row=0;row<3;row++){
      box(b,mid,10+row*7,cz-r-.12,length-7,.38,.5,'#716b5d');
      for(let x=near+5+row%2*5;x<far-2;x+=11)box(b,x,13.5+row*7,cz-r-.12,.4,6.6,.5,'#716b5d');
    }

    const facade=group(b,mid,0,cz+r+2);
    const faceRadius=(far-near)/2-2.5;
    portal(facade,faceRadius,spring,0,colors);
    // Cut the arcade out of the facade itself; there is no dark rectangle
    // or solid wall across the player's path. The cap rises toward the exit.
    const left=-mid+1,right=mid-1,high=cap+7,low=cap-8;
    const face=[[left,spring],[left,low],[right,high],[right,spring],[faceRadius,spring]];
    for(let j=1;j<=20;j++)face.push(archPoint(faceRadius,spring,j*Math.PI/20));
    shape(facade,face,stone,-2.2,2.1);
    shape(facade,[[left,low],[right,high],[right,high-4],[left,low-4]],roof,.1,.7);
    line(facade,left,low+.5,right,high+.5,0,1.2,lip,2.8);
    const top=group(b,mid,(low+high)/2+1.1,cz);
    const coping=box(top,0,0,0,Math.hypot(right-left,high-low)+2,2.1,r*2+12,roof);
    coping.rotation.z=Math.atan2(high-low,right-left);
    const roofSlope=(high-low)/(right-left);
    for(const dx of [-14,-5,5,14]){
      const batten=box(top,dx,1.16+dx*roofSlope,0,.95,.65,r*2+12.4,shade);
      batten.rotation.z=coping.rotation.z;
    }
    for(const sign of [-1,1]){
      const panel=group(facade,sign*(mid-4),spring+11,1);panel.scale.x=sign;
      shape(panel,[[-9,6],[-5,10],[0,15],[0,-3],[-1.7,0],[-3.4,5]],shade,0,.5);
      line(panel,-5,7,-1,12,.55,.7,lip);
    }
    for(const x of [near,far]){
      const y=x===near?low:high-1;
      for(const z of [cz-r-2,cz+r+2])box(b,x,y-5,z,3.4,9,3.4,shade);
    }
    diamond(facade,0,spring+faceRadius+10,1.4,4.5,5.4,shade);
    diamond(facade,0,spring+faceRadius+10,1.95,2.7,3.2,lip);
    disc(facade,0,spring+faceRadius+10,2.45,.9,'#a48a5a',8);
    if(leafy){ivy(facade,left+3,low-2,1.5,1);ivy(facade,right-2,high-2,1.5,-1);}
  }
}
