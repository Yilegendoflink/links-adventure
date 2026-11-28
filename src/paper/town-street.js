import * as T from 'three';
import {box,group,shape,line,disc,diamond,batch} from './card.js';
import {lakeSurface} from './water.js';
import {townGatehouses} from './town-gates.js';
import {streetHouseShells} from './town-houses.js';
import {skyInk} from './room-art.js';

// The street maps put the river in the bottom row, one tile below the bridge.
function waterfront(room,row=room.height-1){
  const spans=[],bed=row*room.width;
  for(let col=0;col<room.width;){
    const first=col,wet=room.data[bed+col]===room.hazards?.water;
    while(col<room.width&&(room.data[bed+col]===room.hazards?.water)===wet)col++;
    spans.push({left:first*16,right:col*16,wet});
  }
  return spans;
}

export function bridgeDeck(root,left,right,y,riverDepth=0){
  const g=group(root,left,y,0),w=right-left;
  for(let x=0;x<w;x+=5){
    const width=Math.min(5,w-x);
    box(g,x+width/2,-1,0,width-.18,2,13,x%15?'#b99367':'#caa879');
  }
  for(const z of [-5.8,5.8]){
    box(g,w/2,-3,z,w,3,1.5,'#7a593e');
    const bays=Math.max(1,Math.round(w/24)),span=(w-2)/bays;
    for(let i=0;i<=bays;i++){
      const x=1+i*span,high=z<0?9:3.5;
      const bottom=riverDepth?(i%4===0||i===bays?-riverDepth-4:-3):-18;
      box(g,x,(high+bottom)/2,z,1.4,high-bottom,1.6,'#816348');
      box(g,x,high,z,2.2,1,2.1,'#ddbf91');
      if((i===0||i===bays||i%4===0)&&z<0){
        for(let k=0;k<3;k++)box(g,x,high-1.1-k*.58,z,1.8,.35,2,'#c5ac7c');
        if(i===0||i===bays){
          const pennant=group(g,x,high-2,z+.8);pennant.scale.x=i===0?1:-1;
          shape(pennant,[[0,0],[7,-1],[6,-3],[9,-5],[1,-4]],'#ab6953',0,.23);
          diamond(pennant,3,-2.2,.29,.85,.75,'#e4c899');
        }
      }
      if(i===bays)continue;
      if(riverDepth){
        line(g,x,high-1,x+span/2,high-3.2,z,.6,'#9b825e',.65);
        line(g,x+span/2,high-3.2,x+span,high-1,z,.6,'#9b825e',.65);
        if(i%4===0)line(g,x,-13,x+span*.56,-4,z,1.1,'#82684d');
      }else{
        box(g,x+span/2,high-1,z,span,.95,1,'#b89669');
        line(g,x,-12,x+span*.56,-4,z,.95,'#82684d',1.2);
      }
    }
  }
}

export function streetWater(g,room){
  const first=room.data.indexOf(room.hazards?.water);if(first<0||room.hazards.water<=1)return;
  const row=Math.floor(first/room.width),spans=waterfront(room,row).filter(s=>s.wet);
  const width=room.widthPx,depth=170,mask=new Path2D();
  for(const s of spans)mask.rect(s.left,-2,s.right-s.left,depth+4);
  const water=lakeSurface(width,depth,new T.Vector3(width/2,-row*16,-14),{width,height:depth},mask);
  const receiver=water.children[0];
  water.userData.disposeWater=()=>{
    water.material.uniforms.shore.value.dispose();receiver.material.dispose();water.dispose();
  };
  g.add(water);g.userData.water=water;
}

function casement(g,x,y,w,h,z,arched=false){
  const a=group(g,x,y,z);
  const pane=(width,height,ink,offset)=>{
    const r=width/2;
    shape(a,[[-r,0],[-r,height-2],[0,height+(arched?4:-2)],[r,height-2],[r,0]],ink,offset,.35);
  };
  pane(w+2,h+1,'#ccb998',0);pane(w,h,'#354e59',.45);
  line(a,0,.4,0,h-1,.95,.65,'#abbbc0');
  if(arched){
    line(a,-w*.45,h*.65,w*.4,h*.35,1,.5,'#99b7ba');
    line(a,w*.45,h*.65,-w*.4,h*.35,1,.5,'#99b7ba');
  }
  box(a,0,-.4,1,w+4,1.35,2,'#baab8d');
}

function house(g,type,opening=0){
  const brick=type===0,shop=type===2,timber=type===1;
  const w=brick?55:shop?65:timber?46:51,h=brick?57:shop?33:timber?44:29;
  const wall=['#647f8a','#dbbc93','#d6bb93','#c5b696'][type];
  const roof=['#405d6a','#975f4d','#896f58','#75806d'][type];
  const half=w/2;
  if(opening){
    for(const sign of [-1,1]){
      const wing=half-opening;
      box(g,sign*(opening+wing/2),15,0,wing,30,12,wall);
      box(g,sign*(opening+wing/2),2.3,6,wing,4.6,1.4,'#948777');
    }
    box(g,0,(h+30)/2,0,w,h-30,12,wall);
  }else{
    box(g,0,h/2,0,w,h,12,wall);
    box(g,0,2.3,6,w,4.6,1.4,'#948777');
  }
  const ridge=brick?half-7:shop?half-9:timber?0:half-14;
  const crown=h+(timber?24:brick?15:13);
  const profile=[[-half-4,h],[-ridge,crown]];
  if(ridge)profile.push([ridge,crown]);
  shape(g,[...profile,[half+4,h]],roof,-9,19);
  box(g,0,h,9,w+8,1.7,2.4,'#806f5d');
  if(brick){
    for(const sign of [-1,1])for(let y=5;y<h-2;y+=7){
      const length=y%2?5:3;
      box(g,sign*(half-length/2),y,6.15,length,5,.7,'#81949a');
    }
    for(let row=0;row<6;row++){
      const y=7+row*8;
      for(let x=-half+4+(row%2)*6;x<half-3;x+=15){
        if(opening&&Math.abs(x)<opening+4&&y<31)continue;
        line(g,x-3,y,x+3.5,y,6.15,.45,'#9aa7a4');
        line(g,x+3.5,y,x+3.5,y+2,6.15,.42,'#93a2a1');
      }
    }
    for(const y of [10,36])for(const x of [-16,0,16])if(!opening||y>30||Math.abs(x)>opening+4)casement(g,x,y,6,12,6.6,true);
    box(g,0,30,6,w+1.8,2,2.4,'#9aa8a3');
    for(let x=-22;x<=22;x+=7)diamond(g,x,h+5,10,.95,1.5,'#97acad');
    shape(g,[[-8,h+6],[-8,h+12],[-1,h+19],[6,h+12],[6,h+6]],'#b2a897',8.9,2.2);
    shape(g,[[-10,h+12],[-1,h+21],[8,h+12],[6,h+11],[-1,h+17],[-8,h+11]],'#526875',11.2,.45);
    for(const x of [-4,-1,2])box(g,x,h+10.4,11.5,1.2,4,.35,'#445866');
  }else if(timber){
    shape(g,[[-half,h],[0,crown-3],[half,h]],wall,10.1,.4);
    for(const x of opening?[-half+2,half-2]:[-half+2,0,half-2])box(g,x,h/2,7,2.1,h,1.6,'#815f49');
    for(const sign of [-1,1]){
      line(g,sign*(half-2),h-2,sign*2,h*.63,7.7,1.6,'#876951');
      casement(g,sign*(opening?16:11),10,7,10,7.6);
    }
    box(g,0,h,11,w,2,1,'#765e4c');line(g,0,h,0,crown-4,11,1.7,'#765e4c');
  }else if(shop){
    for(const x of [-20,0,20])casement(g,x,12,10,11,6.1);
    for(let i=0;i<7;i++){
      const x=-24+i*8;
      const flap=box(g,x,23,11,8,1,10,i%2?'#e5cea3':'#a85e4c');flap.rotation.x=.27;
      shape(g,[[x-4,22],[x+4,22],[x+4,19],[x,17.5],[x-4,19]],i%2?'#e5cea3':'#a85e4c',15.8,.4);
    }
    for(const x of [-26,26])box(g,x,10,15,1,20,1,'#765b46');
    box(g,0,7,13,54,7,5,'#966e50');
    for(const x of [-16,-2,12])box(g,x,11.2,14,10,2.4,4,'#c39362');
    box(g,half+3,29,8,11,1.1,1.5,'#725844');
    line(g,half+6,29,half+6,25,8,.6,'#65584c');
    disc(g,half+6,21,8,4.1,'#b39568',12);
    shape(g,[[half+3,21],[half+6,22.5],[half+8,21.4],[half+9,22],[half+9,20],[half+8,20.7],[half+6,19.6]],'#596e69',8.3,.35);
  }else{
    box(g,14,h+9,-1,5.8,17,7,'#a98873');box(g,14,h+18,-1,8,2,8,'#bd9c83');
    casement(g,-11,10,12,10,6.2);
    for(const dx of [-21,-1])box(g,dx,15,7,4,10,.8,'#758673');
    box(g,12,11,6.5,10,17,1,'#8c7359');
    line(g,8,5,16,17,7.3,1,'#ab9270');
    disc(g,half-4,9,8.1,5,'#977954',12);disc(g,half-4,9,8.6,3,'#b49c71',12);
  }
}

export function streetEntrances(room,side,town){
  const doors=new Map();
  function add(x,feet,open,target,entryPage){
    let row=Math.max(0,Math.floor(feet/16));
    while(row<room.height&&!room.solid[row*room.width+Math.floor(x/16)])row++;
    const base=-Math.min(row,room.height-1)*16,index=row*room.width+Math.floor(x/16);
    doors.set(x+'/'+base,{x,base,open,target,entryPage,opening:8,chimney:room.data[index]===90});
  }
  if(town?.street.includes(room.slot))for(const a of side.actors){
    if(a.id===town.host&&!a.dead)add(a.originX,a.originY-16,false);
  }
  for(const d of [...(room.doors??[]),...side.openDoors])if(d.raw!==0||d.source)add(d.x+8,d.y,true,d.target,d.entryPage);
  const entries=[];
  for(const d of [...doors.values()].sort((a,b)=>a.x-b.x)){
    const last=entries.at(-1);
    if(last?.open&&d.open&&last.target===d.target&&last.entryPage===d.entryPage&&last.base===d.base&&last.x+last.opening===d.x-8){
      last.x+=8;last.opening+=8;
    }else entries.push(d);
  }
  return entries;
}

// Each strip sits at a different camera depth. The same town keeps its horizon
// colours and landmarks when the player moves between its street layouts.
const horizons=[
  ['#ced2b4','#a4b69b','#839884','mill'],    // Rauru
  ['#c2cbca','#a3afa8','#798a82','tower'],   // Ruto
  ['#c0d3c9','#98b6af','#779b8f','viaduct'],// Saria
  ['#beced1','#9baeb3','#71888c','belfry'],  // Mido
  ['#d8ccb0','#b8ac90','#968b71','mill'],    // Nabooru
  ['#c4c2cc','#aaabb2','#818891','belfry'],  // Darunia
  ['#c0d0b8','#99ad97','#718e77','grove'],   // New Kasuto
  ['#c0babe','#a3a0a3','#7e7b7e','ruin']     // Old Kasuto
];
export const townSkyColor=id=>(horizons[id]??horizons[0])[0];
export function townSkyline(parent,room,id){
  const g=group(parent);
  const width=room.widthPx,slot=room.slot,rivers=waterfront(room).filter(s=>s.wet);
  const [baseSky,baseFar,baseNear,landmark]=horizons[id]??horizons[0],seed=id*.91+slot*.25;
  const pigment=skyInk(room.backgroundcolor);
  const sky=new T.Color(baseSky).lerp(pigment,.74).getHex();
  const far=new T.Color(baseFar).lerp(pigment,.48).getHex(),near=new T.Color(baseNear).lerp(pigment,.26).getHex();
  box(g,width/2,-100,-215,width+740,380,2,sky);
  for(const [depth,floor,amplitude,col] of [[-160,-85,22,far],[-114,-113,13,near]]){
    const profile=[[-290,-229]];
    for(let x=-290;x<=width+300;x+=16){
      const h=amplitude*(.63*Math.sin(x*.012+seed)+.34*Math.sin(x*.039+id)+.19*Math.cos(x*.076+slot));
      profile.push([x,floor+h]);
    }
    profile.push([width+300,-229]);shape(g,profile,col,depth,1.4);
  }
  const brow=x=>-145+6*Math.sin(x*.012+seed)+3*Math.sin(x*.027);
  const bank=[[-265,-230]];
  for(let x=-265;x<width+280;x+=12)bank.push([x,brow(x)]);
  bank.push([width+280,-230]);shape(g,bank,'#8d9f90',-87,1.5);
  // Field edges follow the hills past the houses. Use broken strips of ink
  // instead of one straight horizon across every gap in the street.
  for(let x=-120,i=0;x<width+160;x+=78,i++){
    const y=brow(x)-4-(i%3)*7;
    shape(g,[[x,y],[x+22,y+2],[x+53,y+8],[x+66,y+8],[x+37,y+2],[x+10,y-2]],i%2?'#a7b49f':'#9daa91',-84,.45);
    if(i%2===1){
      line(g,x+35,y+3,x+61,y+8,-83,.52,'#919b86');
      for(const dx of [35,47,60])box(g,x+dx,y+2+(dx-35)*.19,-82.7,.65,4,.6,'#8b9783');
    }
  }
  for(const {left,right} of rivers){
    const cx=(left+right)/2,r=(right-left)/2,y=brow(cx)-1,tip=cx+14;
    const water=[[left,-200],[cx-r*.61,-178],[cx+1,-164],[tip-9,y],[tip+7,y+1],[cx+18,-165],[cx-r*.18,-178],[right,-200]];
    shape(g,water,'#a2bab6',-81,1);
    line(g,tip-11,y-4,tip+9,y-4,-79.4,.62,'#c6d1bf');
    const span=group(g,tip,y-1,-78);
    for(let j=-2;j<=2;j++){
      const arch=group(span,j*11,0,0);
      shape(arch,[[-5.5,-2],[-5.5,10],[5.5,10],[5.5,-2],[4,-2],[4,4],[2.5,6.7],[0,7.8],[-2.5,6.7],[-4,4],[-4,-2]],'#91a296',0,1);
    }
    box(span,0,10.5,0,59,1.6,2,'#bcc3ad');
  }
  for(let x=-135,i=0;x<width+180;x+=89,i++){
    const y=brow(x)-3,b=group(g,x,y,-85);
    if(i%4===((id+1)%4)){
      if(landmark==='viaduct'&&!rivers.length){
        for(let j=-1;j<=1;j++){
          const arch=group(b,j*22,0,0);
          shape(arch,[[-11,-9],[-11,23],[11,23],[11,-9],[8,-9],[8,11],[5,16],[0,18],[-5,16],[-8,11],[-8,-9]],'#9ba79c',0,2);
        }
        box(b,0,25,0,68,3,4,'#acb4a5');
      }else if(landmark==='mill'){
        shape(b,[[-9,0],[-6,28],[0,35],[6,28],[9,0]],'#a7a38c',0,2);
        const sails=group(b,0,24,3);
        for(let k=0;k<4;k++){
          const arm=group(sails);arm.rotation.z=.3+k*Math.PI/2;
          shape(arm,[[0,0],[0,15],[4,15],[4,7],[1,7],[1,0]],'#d0c5a8',.3,.5);
        }
      }else if(landmark!=='grove'&&landmark!=='viaduct'){
        const worn=landmark==='ruin';
        box(b,0,14,0,13,28,4,'#94968c');
        shape(b,worn?[[-8,28],[-8,35],[-4,33],[-2,31],[2,34],[6,30],[7,28]]:
          [[-9,28],[-4,36],[0,landmark==='belfry'?46:39],[5,35],[9,28]],near,0,3);
        for(const dx of [-3,3])box(b,dx,23,2.3,2,6,.5,'#687e78');
      }
    }else{
      box(b,0,8,0,27,16,4,'#acae9e');
      shape(b,[[-16,16],[-5,25],[8,25],[16,16]],near,-1,4);
      box(b,8,24,-1,2.5,9,2,near);
      for(const dx of [-8,1,9])box(b,dx,9,2.4,2.1,3,.45,'#88998d');
    }
    for(let k=0;k<3;k++){
      const tx=16+k*8,h=16+10*Math.sin(k*1.4+i+seed);
      shape(b,[[tx-6,0],[tx-5,h*.62],[tx,h],[tx+4,h*.75],[tx+6,h*.35],[tx+5,0]],near,2+k*.25,.7);
    }
  }
  // These distant paper layers get their value from aerial perspective.
  // A nearby house must not project a giant second skyline behind them.
  batch(g);
  for(const m of g.children){m.castShadow=false;m.receiveShadow=false;}
}

// GIDs 88–91 are the street tiles for roof courses, entries and chimneys.
export function isStreetRoof(room,index){
  const gid=room.data[index];
  return room.solid[index]&&gid>=88&&gid<=91;
}

function streetHouses(g,room,townId,doors){
  streetHouseShells(g,room,townId,doors);
  for(let i=0;i<room.data.length;i++){
    const gid=room.data[i],x=i%room.width*16,y=-Math.floor(i/room.width)*16;
    if(gid===135||gid===136&&room.data[i+room.width]===137){
      const double=gid===136;
      casement(g,x+8,y-(double?30:14),double?10:12,double?25:13,-18.5,double);
    }else if((gid===138||gid===141||gid===210)&&!doors.some(d=>Math.abs(d.x-x-8)<d.opening+6&&Math.abs(d.base-y)<54)){
      const sill=y-17;
      casement(g,x+8,sill,9,12,-18.5);
      for(const dx of [1,15])box(g,x+dx,sill+5,-18.6,3.4,10,1.1,'#896d54');
    }
  }
}
export function streetBackdrop(g,room,townId,doors){
  const spans=waterfront(room),base=-176;
  streetHouses(g,room,townId,doors);
  townGatehouses(g,room,townId);
  // Low shapes beyond the far bank leave the bridge and its approaches open.
  for(let x=-48;x<room.widthPx+80;x+=59){
    const height=9+5*Math.sin(x*.12+room.slot);
    shape(g,[[x-38,base-11],[x-30,base+4],[x-17,base+height],[x-10,base+height-2],[x+4,base+height+6],[x+15,base+height+3],[x+23,base+5],[x+41,base+1],[x+44,base-11]],'#94a997',-98,1.5);
  }
  for(const [i,s] of spans.entries()){
    if(s.wet)continue;
    const w=s.right-s.left;
    box(g,(s.left+s.right)/2,base-8,-32,w,14,54,'#9da483');
    // Reveals can add an entrance to an otherwise empty original tile.
    for(const d of doors.filter(d=>d.x>=s.left&&d.x<s.right&&d.base===base)){
      const tile=room.data[10*room.width+Math.floor(d.x/16)];
      if(tile===65){const facade=group(g,d.x,d.base,-16);house(facade,(townId+room.slot)%2,d.opening);}
    }
    for(const edge of [i>0?s.left:null,i<spans.length-1?s.right:null]){
      if(edge===null)continue;
      for(const z of [-43,-28,-13,4]){
        box(g,edge,base-7,z,3.5,18,3.5,'#948b76');
        box(g,edge,base+2,z,4.5,1.6,4.5,'#c9b897');
      }
    }
  }
}
