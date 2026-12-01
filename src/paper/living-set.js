import {finish} from './accent-materials.js';
import {group,shape,box,disc,line,diamond,batch} from './card.js';
import {outdoorColors} from './battlefield.js';

const hash=(i,seed)=>{const n=Math.sin(i*78.1+seed*31.7)*19543.5;return n-Math.floor(n);};
function blade(g,x,y,w,h,angle,ink,light,z=0){
  const a=group(g,x,y,z);a.rotation.z=angle;
  shape(a,[[0,0],[-w*.66,h*.29],[-w,h*.59],[-w*.57,h*.83],[0,h],[w*.75,h*.72],[w,h*.51],[w*.59,h*.25]],ink,0,.27);
  shape(a,[[0,0],[0,h],[w*.75,h*.72],[w,h*.51]],light,.32,.18);
}
function crown(g,x,y,r,seed,ink,light,z){
  const points=[];
  for(let i=0;i<56;i++){
    const a=i*Math.PI/28,rad=r*(1+.085*Math.cos(a*7+seed)+.065*Math.sin(a*4+seed));
    points.push([x+rad*Math.cos(a),y+rad*.82*Math.sin(a)]);
  }
  shape(g,points,ink,z,1.1);
  for(let i=0;i<17;i++){
    const a=i*2.39996,rr=Math.sqrt((i+.7)/17)*r*.81;
    blade(g,x+Math.cos(a)*rr,y+Math.sin(a)*rr*.78,r*.13,r*.29,.7*Math.sin(a+seed),light,ink,z+1.2);
  }
}
function coppice(g,seed,autumn){
  const bark='#705448',sun='#bb9470';
  shape(g,[[-11,0],[-3,5],[-3,22],[-12,39],[-18,43],[-15,44],[-8,40],[-1,32],[2,43],[8,56],[10,55],[6,41],[5,32],[19,43],[22,44],[17,38],[6,25],[5,5],[12,0]],bark,0,2.2);
  shape(g,[[-5,1],[-1,6],[-1,28],[-7,39],[-1,34],[2,29],[2,4]],sun,2.3,.4);
  const inks=autumn?['#88524e','#b46653','#d68e69','#ecb67e']:['#355b59','#527b66','#72956b','#a6b97a'];
  for(const [i,[x,y,r]] of [[-14,41,14],[13,43,15],[1,57,17],[-5,47,13]].entries()){
    crown(g,x,y,r,seed+i,inks[i%3],inks[i%3+1],i*1.6);
  }
}
function mill(g){
  shape(g,[[-12,0],[-7,38],[5,41],[13,0]],'#bd9f70',0,4.5);
  shape(g,[[2,0],[1,37],[5,41],[13,0]],'#9a795d',4.6,.3);
  shape(g,[[-11,36],[-5,47],[1,52],[9,44],[12,36]],'#91564a',-.5,6);
  for(const x of [-5,3])box(g,x,18,4.9,2.6,5,.4,'#4e5857');
  const hub=group(g,0,35,7);
  for(let i=0;i<4;i++){
    const a=group(hub);a.rotation.z=i*Math.PI/2;
    line(a,0,0,0,30,0,.9,'#6f5447');
    finish(shape(a,[[.5,7],[6,12],[6.8,20],[6.3,28],[.5,30]],'#dfc995',.5,.35),'linen','#e7c995');
    for(let j=0;j<5;j++)line(a,.7,11+j*3.8,5.7,13+j*3.2,1,.42,'#ae8b63');
  }
  finish(disc(hub,0,0,1.4,2.6,'#f0d59a',12),'iron','#63686a');finish(disc(hub,0,0,1.8,1.3,'#d5b482',6),'brass','#d9ad68');batch(hub);return hub;
}
// A split boulder shows its freshly broken face. Mineral seams turn across
// the fracture, with a darker, weathered rind on the outside.
function splitBoulder(parent,seed,hot){
  const g=group(parent,-6,0,4);
  g.scale.set(.78+hash(seed,4)*.43,.75+hash(seed,8)*.35,1);
  const rind=hot?'#57484c':'#686666',stone=hot?'#826255':'#90908a';
  const quartz=hot?'#cd8c5f':'#d5c9ac';
  finish(shape(g,[[-19,-2],[-17,8],[-7,16],[3,15],[13,8],[16,-2]],rind,-1,3.1),'stone',rind);
  finish(shape(g,[[-17,7],[-7,15],[2,14],[8,8],[4,3],[-5,.8],[-13,2]],stone,2.15,.7),'stone',stone);
  finish(shape(g,[[6,2],[10,8],[14,7],[20,2],[19,-1],[8,-1]],rind,2.2,1.8),'stone',rind);
  // Two interrupted bands avoid a continuous stripe painted over the crack.
  for(const [dy,dx] of [[0,0],[3.2,1.4]]){
    const band=group(g,dx,dy,3);
    shape(band,[[-14,5],[-8,6.9],[-4,6.5],[3.8,9.4],[1.8,7.8],[-4.4,5.4],[-9,5.9]],quartz,0,.16);
  }
  for(let i=0;i<5;i++){
    const x=-8+hash(i,seed)*10,y=3+hash(seed+1,i)*7;
    diamond(g,x,y,3.22,.42+hash(i,seed+5)*.72,.42,quartz);
  }
}
function hoodoo(g,theme,seed){
  const cold=theme==='cave',lava=theme==='lava';
  if(cold||lava)splitBoulder(g,seed,lava);
  const back=cold?'#546677':lava?'#754654':'#ab725b',face=cold?'#8ca4ad':lava?'#bc7058':'#d19c70';
  for(let i=0;i<5;i++){
    const x=(i-2)*5,h=9+hash(i,seed)*27,w=2.8+hash(i,seed+4)*4;
    const gem=group(g,x,0,i*.7);gem.rotation.z=(i-2)*-.13;
    shape(g,[[-w,0],[-w*.8,h*.75],[0,h],[w*.8,h*.72],[w,0]],back,0,1.3);
    shape(g,[[0,0],[-w*.18,h*.73],[0,h],[w*.8,h*.72],[w,0]],face,1.4,.3);
    line(g,-w*.7,h*.68,-.2,h*.94,1.81,.44,cold?'#cde7db':'#f0be8e');
  }
}
function willow(g,seed){
  shape(g,[[-7,0],[-2,6],[-4,24],[-9,35],[-5,38],[0,29],[6,42],[9,40],[3,23],[4,3],[9,0]],'#584f41',0,2);
  for(const [i,[x,y,r]] of [[-10,36,13],[8,40,17],[-1,47,12]].entries()){
    crown(g,x,y,r,seed+i,'#486c63','#799574',i*2);
    for(let k=0;k<6;k++){
      const xx=x+(k/5-.5)*r*1.6,len=11+hash(k,seed+i)*17;
      shape(g,[[xx-1.2,y],[xx+1.3,y],[xx+2,y-len*.5],[xx+.4,y-len],[xx-.9,y-len*.68]],k%2?'#648871':'#90a781',i*2+2,.28);
    }
  }
}
function wheel(g){
  for(const sign of [-1,1])line(g,sign*9,0,sign*2,17,0,2,'#7c6050');
  const rotor=group(g,0,16,2);
  for(let i=0;i<12;i++){
    const a=group(rotor);a.rotation.z=i*Math.PI/6;
    box(a,0,9,0,.9,18,1.2,'#86684d');box(a,0,17,1,7.8,1.7,4,'#b69a71');
    box(a,0,15.2,1,8,1,1.4,'#876547');
  }
  finish(disc(rotor,0,0,2.9,3.1,'#d9b97b',12),'iron','#60716f');finish(disc(rotor,0,0,3.35,1.5,'#bc9575',6),'brass','#ba9370');batch(rotor);return rotor;
}
function obelisk(g){
  shape(g,[[-8,0],[-5,26],[-2,39],[4,43],[8,0]],'#aa8266',0,3);
  shape(g,[[-2,39],[4,43],[8,0],[2,0]],'#d4b184',3.1,.35);
  for(let j=0;j<4;j++)diamond(g,-.3,8+j*5,3.6,1.8,2.1,'#876858');
  finish(box(g,0,1,1,20,2,7,'#c7a47d'),'stone','#c7a47d');
}
function stoneArch(g){
  for(const sign of [-1,1]){
    const a=group(g);a.scale.x=sign;
    shape(a,[[5,0],[6,28],[10,37],[16,43],[21,43],[14,36],[11,28],[13,0]],'#777880',0,3);
    shape(a,[[6,28],[10,37],[16,43],[20,43],[13,36],[9,28]],'#b5a594',3.1,.4);
    for(let i=0;i<3;i++)box(a,9.5,7+i*7,3.5,5.3,.55,.25,'#a99c8b');
  }
}
export function livingSet(parent,room,theme){
  if(!outdoorColors[theme]&&theme!=='cave'&&theme!=='town')return;
  const g=group(parent),staticArt=group(g),rotors=[];
  // Find the bottommost walkable ledge in the source column. Leave pits open.
  function footing(x){
    const col=Math.max(0,Math.min(room.width-1,Math.floor(x/16)));
    for(let row=room.height-1;row>2;row--){
      const i=row*room.width+col;
      if(room.solid[i]&&!room.solid[i-room.width])return -row*16;
    }
  }
  const seed=room.slot;
  for(let x=42,i=0;x<room.widthPx;x+=95+hash(++i,seed)*66){
    const ground=footing(x);if(ground===undefined)continue;
    const a=group(staticArt,x,ground-8,-32-hash(i,seed)*12);
    a.scale.setScalar(.71+hash(i,seed+1)*.36);
    if((theme==='grassland'||theme==='road')&&i%4===1){
      const hub=mill(a);
      // The unbatched rotor keeps its pivot when the tower is merged.
      g.attach(hub);rotors.push({hub,phase:seed*.47+i});
    }else if(theme==='river'&&i%3===0){
      const hub=wheel(a);g.attach(hub);rotors.push({hub,phase:i});
    }else if(theme==='desert'&&i%2===0)obelisk(a);
    else if(theme==='swamp')willow(a,seed+i);
    else if(['desert','cave','lava'].includes(theme))hoodoo(a,theme,seed+i);
    else if(theme==='graveyard')stoneArch(a);
    else if(theme==='town'&&room.doors?.some(d=>Math.abs(x-d.x)<28))continue;
    else{
      coppice(a,seed+i,theme==='town'||theme==='road');
      if(theme==='forest'){
        (parent.userData.crownEdges??=[]).push({x:x+12*a.scale.x,y:a.position.y+46*a.scale.y});
      }
    }
  }
  batch(staticArt);
  return t=>{for(const {hub,phase} of rotors)hub.rotation.z=phase+t*.30;};
}
