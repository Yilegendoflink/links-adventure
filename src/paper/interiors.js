import {finish,hangingCloth} from './accent-materials.js';
import {Vector3} from 'three';
import {box,group,shape,line,disc,diamond} from './card.js';
import {hasIndoorStair} from '../native/side.js';

// The rear wall, joists and lining form one cutaway across the usable floor.
// The oblique NES wall/ceiling stamps have no counterpart on this wall.
export function roomShell(g,room,side){
  const w=room.widthPx,stone=room.data.includes(86);
  let row=room.height-1;
  while(row>0&&room.solid.slice((row-1)*room.width,row*room.width).every(Boolean))row--;
  const chamber=group(g,0,-row*room.tileheight,-47);
  const palette=[['#e5c8a4','#688b83'],['#efcfad','#a46652'],['#d8c9a9','#688997'],['#dcc3ab','#88916a']];
  const [paper,cloth]=palette[(side.townId+room.slot)%palette.length];
  const height=stone?154:111,wood='#805f4a',edge='#bc9873';
  box(chamber,w/2,height/2,-1.5,w+26,height,3,stone?'#606571':paper);
  // Carry the floor back to the skirting. The playable strip is built from collision.
  box(chamber,w/2,-2,17,w,4,38,stone?'#797b7f':'#b99a75');
  const count=Math.max(2,Math.round(w/(stone?85:92))),bay=w/count;
  for(let n=0;n<count;n++){
    const x=(n+.5)*bay,wall=group(chamber,x,0,0),half=bay/2;
    if(stone){
      // Recessed blind arcade, with individual folded voussoirs and a keystone.
      const spring=58,r=half-6;
      const outline=[[-r,0],[-r,spring]];
      for(let j=0;j<=14;j++){const a=Math.PI*(1-j/14);outline.push([r*Math.cos(a),spring+r*Math.sin(a)]);}
      shape(wall,[...outline,[r,0]],'#484956',.12,.65);
      for(let j=0;j<9;j++){
        const l=j*Math.PI/9+.009,u=(j+1)*Math.PI/9-.009;
        const p=(a,d)=>[d*Math.cos(a),spring+d*Math.sin(a)];
        const outer=r+(j===4?7:4);
        shape(wall,[p(l,r),p(l,outer),p(u,outer),p(u,r)],j===4?'#b6a793':'#8c8987',.8,j===4?3.2:2);
      }
      for(const d of [-1,1]){
        box(wall,d*(r+2),spring/2,1.6,4,spring,3.2,'#8b8886');
        box(wall,d*(r+2),spring,2,7,2.8,4.2,'#aba298');
      }
    }else{
      box(wall,0,9,1,bay,18,2,'#af9072');
      box(wall,0,18.5,2,bay,1.8,3,edge);
      for(const dx of [-half*.72,0,half*.72])box(wall,dx,9,2,1.1,15,1.3,'#977a60');
      box(wall,-half+2,height/2,2.1,4,height,4.2,wood);
      line(wall,-half+3,height-22,-half+23,height-3,3.5,3.4,wood,2.4);
      box(wall,-half+2,height-2,19,4,5.4,40,wood);
      if(n%2===(side.townId%2)||count===2){
        const pane=group(wall,0,42,1),win=[[-13,0],[-13,18],[-9,24],[0,28],[9,24],[13,18],[13,0]];
        shape(pane,win,wood,0,2);
        const glass=group(pane,0,2,2);glass.scale.set(.82,.85,1);
        shape(glass,win,'#a8c6bb',0,.5);
        shape(glass,[[-13,1],[-13,9],[-6,12],[1,9],[8,13],[13,12],[13,1]],'#819e8e',.55,.25);
        box(pane,0,13,3,1.2,25,1,edge);box(pane,0,15,3.2,23,1,.8,edge);
        box(pane,0,-1,2.4,32,2.2,6,edge);
        for(const sign of [-1,1]){
          const curtain=group(pane,sign*14,0,3.1);curtain.scale.x=sign;
          hangingCloth(curtain,{x:0,y:24,z:.25,width:10,height:23,color:cloth,gather:.9,lean:.9});
          finish(box(curtain,.5,9.5,1.1,3.8,.85,.5,'#d6b688'),'brass','#cfaa73');
        }
      }
    }
  }
  if(!stone){
    box(chamber,w/2,height-2,2.4,w+16,5,5.5,wood);
    box(chamber,w/2,height-4.5,4.5,w+16,1,1.6,edge);
    const lining=group(chamber,w/2,height,1);
    lining.rotation.x=Math.atan2(38,49);
    const slope=Math.hypot(49,38);
    box(lining,0,slope/2,0,w+24,slope,1.8,'#bd9f82');
    for(let y=6;y<slope;y+=8)box(lining,0,y,1.05,w+24,.55,.45,'#a48970');
    for(let n=0;n<=count;n++)box(lining,n*bay-w/2+2,slope/2,2.1,4,slope,3.8,wood);
    box(lining,0,slope-2,1.9,w+24,4,5,wood);
    // A closed house end can have several solid corbels above the playable
    // lane. Tie their undersides into one timber bracket behind collision.
    if(room.data.includes(231)){
      const right=room.data.indexOf(231)%room.width>=room.width/2;
      const end=group(chamber,right?w:0,0,32);
      end.scale.x=right?-1:1;
      box(end,8,55,1,14,110,18,wood);
      box(end,24,101,1,47,4,18,edge);
      line(end,12,76,42,101,3.2,4.5,wood,10);
    }
  }
}

function desk(g,x,y,w){
  box(g,x,y,0,w,2.2,8,'#b09471');
  for(const dx of [-w/2+2,w/2-2])box(g,x+dx,y*.5,0,2.1,y,4,'#80634c');
}
function books(g,x,y,count){
  const ink=['#996756','#768d83','#bd9b68','#636f7c'];
  for(let i=0;i<count;i++){
    const h=5.5+(i*7%5);
    box(g,x+i*2.9,y+h/2,1,2.5,h,3.2,ink[i%4]);
    box(g,x+i*2.9,y+2,2.7,2.2,.55,.3,'#d5bd91');
  }
}
function mortarShelf(g,x,y){
  box(g,x,y,0,34,1.5,7,'#967554');
  for(const [dx,h,ink] of [[-12,7,'#77978a'],[-5,4,'#c8a277'],[3,9,'#8e8196'],[11,6,'#b4785c']]){
    const jar=group(g,x+dx,y+1,1);
    shape(jar,[[-2,0],[-2.7,h*.45],[-1.1,h*.72],[-1.1,h],[1.1,h],[1.1,h*.72],[2.7,h*.45],[2,0]],ink,0,1.8);
    box(jar,0,h+.2,.8,2.8,.9,2,'#79674e');
  }
}
function chart(g,x,y,ink){
  const p=group(g,x,y,-2);
  shape(p,[[-13,11],[13,11],[12,-10],[-10,-11],[-13,-8]],'#d4c3a4',0,.45);
  for(const sign of [-1,1])box(p,0,sign*10.7,1,28,1.25,1.4,'#896e50');
  line(p,-9,-2,-3,4,1,.7,ink);line(p,-3,4,2,1,1,.7,ink);
  line(p,2,1,8,6,1,.7,ink);disc(p,8,6,1.3,1.4,ink,8);
}
function sageStudy(g,accent){
  const niche=group(g,0,28,-6);
  shape(niche,[[-19,-19],[-19,13],[-14,21],[0,27],[14,21],[19,13],[19,-19]],'#918d7c',0,1.2);
  shape(niche,[[-16,-17],[-16,12],[-12,18],[0,23],[12,18],[16,12],[16,-17]],'#494e54',1.3,.5);
  disc(niche,0,8,2.1,10,accent,32);disc(niche,0,8,2.6,8.7,'#54585e',32);
  for(const [dx,dy] of [[-5,6],[0,12],[6,8]])diamond(niche,dx,dy,3,1.15,1.65,'#ecd4a1');
  line(niche,-5,6,0,12,2.9,.45,accent);line(niche,0,12,6,8,2.9,.45,accent);
  desk(g,0,12,36);books(g,-14,13,4);
  shape(g,[[3,13],[10,16],[17,15],[11,12]],'#e3ceab',3,.45);
  mortarShelf(g,31,26);
}
function practiceRoom(g){
  const rack=group(g,0,0,-1);
  for(const dx of [-19,19])box(rack,dx,14,0,2,28,3,'#846446');
  for(const y of [8,19])box(rack,0,y,1,43,2,2,'#ae926b');
  for(let i=0;i<3;i++){
    const x=-12+i*10;
    line(rack,x,4,x+5,27,3,1.6,'#d1bb91');
    line(rack,x+1,21,x+8,20,3.3,1.4,'#7c624b');
  }
  box(g,32,15,-3,2.5,30,3,'#8d7054');
  disc(g,32,24,-1,10,'#b7a07a');disc(g,32,24,0,6.5,'#985c50');disc(g,32,24,.7,3,'#d7c198');
}
export function townInterior(g,room,side,theme){
  const town=side.townId,slot=side.slot;
  const resident=side.actors.find(a=>!a.dead&&!a.hidden&&a.behavior==='npc');
  const reward=room.items?.[0];
  const anchor=reward?reward.x+8:resident?(resident.originX%room.widthPx):room.widthPx*.65;
  // Keep the focal prop behind and beside the occupant or collectible.
  const fit=x=>Math.max(34,Math.min(room.widthPx-36,x));
  let x=fit(anchor+(anchor>room.widthPx/2?-34:34));
  if(hasIndoorStair(side,room)){
    const stair=room.data.indexOf(77);
    if(stair>=0){
      const center=(stair%room.width+1)*room.tilewidth;
      if(Math.abs(x-center)<58)x=fit(center+(anchor<center?-66:66));
    }
  }
  const col=Math.max(0,Math.min(room.width-1,Math.floor(x/16)));
  let row=room.height-1;
  while(row>2&&!(room.solid[row*room.width+col]&&!room.solid[(row-1)*room.width+col]))row--;
  const b=group(g,x,row>2?-row*16:-176,-25);
  if(theme==='cellar'){
    sageStudy(b,['#cca879','#9db1a3','#c5967c','#9baec0','#c79971','#b2a4c0','#9faa88','#ac9799'][town]??'#c4a981');
    // Put the library in the same usable bay as the tutor, away from the
    // stair. The bookcase, lintel and reading table form one occupied room.
    const dir=anchor>x?-1:1;
    for(const offset of [59,82]){
      const bx=x+dir*offset,col=Math.floor(bx/16);
      if(col<1||col>=room.width-1||!room.solid[row*room.width+col]||
        room.solid[(row-3)*room.width+col]||room.solid[(row-1)*room.width+col])continue;
      const shelf=group(g,bx,b.position.y,-30);
      box(shelf,0,20,-1,22,40,2,'#574e48');
      for(const dx of [-11,11])box(shelf,dx,20,1.2,1.6,42,3,'#987e61');
      for(const yy of [3,15,28,40])box(shelf,0,yy,1.8,24,1.3,4,'#b59c78');
      books(shelf,-8,3.7,5);if(offset===59)books(shelf,-8,16,4);
      for(let k=0;k<3;k++){disc(shelf,-6+k*4.5,32,3.4,2.2,'#d3bc92',10);disc(shelf,-6+k*4.5,32,3.7,.75,'#826e57',8);}
    }
  }else if(slot===44||slot===45){
    practiceRoom(b);
  }else if(reward||slot===58){
    const alcove=group(b,0,0,-6);
    shape(alcove,[[-18,5],[-18,40],[-12,46],[12,46],[18,40],[18,5]],'#9b8773',0,2);
    shape(alcove,[[-14,7],[-14,38],[-10,42],[10,42],[14,38],[14,7]],'#705d58',2.2,.6);
    diamond(alcove,0,30,3.1,5,8,'#c4a578');desk(b,0,10,38);
  }else if((slot>=48&&slot<=55)||slot===26){
    desk(b,0,12,31);books(b,-10,13,5);mortarShelf(b,6,33);chart(b,-24,40,'#798b80');
  }else if(town===2&&slot===30&&resident?.kind==='river_man'){
    chart(b,0,32,'#628f97');desk(b,-2,10,27);
    line(b,18,2,25,30,1,1.2,'#ad8b60');
    shape(b,[[17,0],[15,3],[18,10],[21,9],[20,2]],'#b39b72',1.2,.7);
    disc(b,-8,13,3,3.4,'#b49368',12);
  }else{
    desk(b,-2,10,28);
    if((slot+side.entryPage)%2===0)books(b,-11,11,3);
    else mortarShelf(b,-3,24);
    box(b,18,6,3,7,1.5,5,'#ae906c');
    for(const dx of [15.5,20.5])box(b,dx,3,3,1,6,3,'#83684f');
  }
  const rail=group(b,0,0,-5);
  const rugWidth=theme==='cellar'?51:32;
  // A woven runner lies flat under the workspace, behind the walking lane.
  box(rail,0,.28,4,rugWidth,.48,16,theme==='cellar'?'#777586':'#a77562');
  for(const dx of [-rugWidth/2+2,rugWidth/2-2])box(rail,dx,.57,4,.8,.12,15,'#ccb893');
  for(let ix=0;ix<rugWidth;ix+=4)box(rail,ix-rugWidth/2+.7,.28,12.8,.7,.28,2.3,'#c8b89a');
  // Keep the light on its bracket as the player crosses the room.
  const lamp=group(b,-24,31,-3);
  box(lamp,0,9,-2,3,4,4,'#8a7659');
  line(lamp,0,8,0,5,1,.7,'#7d6d55');
  shape(lamp,[[-4,4],[4,4],[3,-3],[0,-5],[-3,-3]],'#efc179',.8,2);
  shape(lamp,[[-4.7,4],[0,7],[4.7,4]],'#877452',1,2.4);
  line(lamp,0,4,0,-4,3,.55,'#aa8760');
  return new Vector3(x-24,b.position.y+31,b.position.z+3);
}

export function palaceInlay(g,x,bay,id){
  const p=group(g,x,-125,-38);
  // Low relief changes the masonry between bays without confusing it with a doorway.
  box(p,0,-26,0,61,2,2,'#9b8c77');
  if(id===1||bay%3!==1)return;
  const accent=['','','#9fbac6','#dab791','#bbb1cd','#b2c49a','#d6a9b7','#d7bd83'][id];
  box(p,0,0,0,33,24,1,'#766f69');
  box(p,0,0,1,30,21,.7,'#545657');
  if(id===2||id===5){
    for(const [dx,dy] of [[-6,-2],[0,2],[6,-2]])shape(p,[[dx-4,dy+2],[dx,dy+5],[dx+4,dy+2],[dx,dy+3]],accent,2,.35);
  }else{
    diamond(p,0,0,2,6,8,accent);diamond(p,0,0,2.5,3.5,4.7,'#69636b');
    for(const sign of [-1,1])line(p,sign*7,0,sign*12,0,2,1,accent);
  }
}
