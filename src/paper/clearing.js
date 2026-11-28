import * as T from 'three';
import {group,shape,box,line,diamond,batch} from './card.js';
import {grove} from './map.js';

// Arena width and walking surface use the same units as the side-view physics.
export function grassland(root,width,continuousFloor=true){
  const g=group(root);
  if(continuousFloor){box(g,0,-5,0,width+180,10,120,'#a9a274');box(g,0,-.5,3,width+160,1.3,18,'#d4b784');}
  for(let j=0;j<3;j++){
    const span=width+320,points=[[-span/2,-12]];
    for(let x=-span/2;x<=span/2;x+=15){
      const y=22+j*15+9*Math.sin(x*.028+j)+6*Math.sin(x*.071+j*3);
      points.push([x,y]);
    }
    points.push([span/2,-12]);shape(g,points,['#82997c','#91aaa0','#b3bab0'][j],-42-j*22,1);
  }
  for(let x=-width/2-18,i=0;x<width/2+30;i++){
    const n=.5+.5*Math.sin(i*17.9+.3),z=-27-n*12;
    grove(g,x,z,1.65+n*1.4);x+=18+n*36;
  }
  for(let i=-19;i<=19;i++){
    const x=i*9.5,z=i%3===0?12:-12;
    const sprig=group(g,x,.4,z);sprig.rotation.y=.3*Math.sin(i);
    shape(sprig,[[-2,0],[-2.8,3.3],[-.2,1.3],[.9,5.2],[1.5,1.5],[3.6,3],[2,0]],'#76895a',0,.3);
    if(i%3===1||i%3===-1){line(sprig,0,0,1,4,.3,.3,'#657652');diamond(sprig,1,4,.6,1.5,1.3,'#e6bd72');}
  }
  for(const x of [-112,112]){
    box(g,x,6,-6,1.3,12,1.8,'#8a6545');shape(g,[[x,12],[x+9,11],[x+6.5,9.4],[x+8,7.8],[x,8.5]],'#ac5143',-6,.5);
  }
  // A distant watchtower keeps the route legible between the bands of hills.
  const tower=group(g,-28,28,-56);
  box(tower,0,7,0,10,15,4,'#8c9e99');box(tower,0,15,0,12,2,5,'#95a49c');
  for(const x of [-4,0,4])box(tower,x,17,0,2.3,3,4,'#8b9b94');
  for(const x of [-2.5,2.5])box(tower,x,9,2.2,1.4,4,.4,'#627d79');
  line(tower,-3,17,-3,26,0,.5,'#7a8580');
  shape(tower,[[-3,26],[4,25],[2.4,23],[4.2,22.1],[-3,22.7]],'#aa8072',.4);

  // Cut oak crowns with a darker folded half and sparse ochre leaf prints.
  for(const [x,z,s] of [[-111,-19,1.16],[84,-32,.91]]){
    const oak=group(g,x,0,z);oak.scale.setScalar(s);
    shape(oak,[[-3,0],[-1.8,15],[-7.5,23],[-5.7,22.4],[-.1,17],[3.7,30],[4.9,29],[2.6,17],[2,0]],'#796c53',0,1.4);
    for(const [cx,cy,r] of [[-7,22,7],[2,28,9],[9.6,21,6.6]]){
      const pts=Array.from({length:18},(_,i)=>{const a=i*Math.PI/9,rr=r*(i%3===0?.88:1);return [cx+rr*Math.cos(a),cy+rr*.87*Math.sin(a)];});
      shape(oak,pts,'#78936a',.7,.8);
      shape(oak,[[cx-r*.87,cy],[cx-r*.5,cy-r*.7],[cx,cy-r*.74],[cx+r*.81,cy-r*.3],[cx+r*.65,cy],[cx,cy-r*.18]],'#587961',1.6);
      for(let k=0;k<4;k++)diamond(oak,cx+(k-1.5)*r*.28,cy+(k%2)*1.5,2.05,1.25,.57,k%2?'#b1b179':'#929f6e');
    }
  }
  // A ruined wayside arch and its fallen keystone frame the battle lane.
  const ruin=group(g,48,0,-18);
  for(const x of [-13,13]){
    box(ruin,x,2,0,7,4,5,'#b0a383');
    for(let i=0;i<(x<0?4:3);i++)box(ruin,x+(i%2)*.35,6+i*4.1,0,5.6-i*.28,3.9,4.7,'#c6b99a');
  }
  for(let i=0;i<4;i++){
    const a=Math.PI-i*.24;const block=box(ruin,13*Math.cos(a),20+13*Math.sin(a),0,5,3.4,5,'#b5aa91');block.rotation.z=a;
  }
  for(let i=0;i<5;i++){const block=box(ruin,-3+i*2.7,1.1,.8*Math.sin(i),3.8,2.1,3,'#b8ad90');block.rotation.z=.19*Math.sin(i*2);}
  for(let i=0;i<18;i++){
    const x=-142+i*16.7,z=i%2?16:-10;
    const stem=group(g,x,.3,z);
    for(let j=0;j<3;j++){const dx=j*1.65-2,h=2.3+((i+j)%3);
      line(stem,dx*.4,0,dx,h,0,.24,'#586f4b');
      diamond(stem,dx,h,.35,.8,1.1,i%3?'#f4d89c':'#c78467');}
  }
  batch(g);
}
export function clearingRoom(source){
  const width=16,height=source.height;
  const trim=data=>Array.from({length:height},(_,i)=>data.slice(i*source.width,i*source.width+width)).flat();
  const data=trim(source.data),solid=trim(source.solid);
  return {...source,width,widthPx:width*16,data,solid,layers:[{type:'tilelayer',data}],exits:[0,0,0,0],
    actors:[{id:4,x:126,y:136},{id:5,x:191,y:136}],items:[],doors:[]};
}
export function outdoorBattlefield(root,room,theme,colors){
  const width=room.widthPx;
  function groundY(x){
    const col=Math.max(0,Math.min(room.width-1,Math.floor(x/room.tilewidth)));
    for(let y=room.height-1;y>0;y--){
      if(room.solid[y*room.width+col]&&!room.solid[(y-1)*room.width+col])return -y*room.tileheight;
    }
    return -room.heightPx;
  }
  if(theme==='grassland'){
    grassland(group(root,width/2,groundY(width/2)-2,-22),width,false);return;
  }
  const g=group(root),base=groundY(width/2);
  // Dress the entire scrolling room, leaving the original playable surface to the tile layer.
  for(let layer=0;layer<3;layer++){
    const z=-30-layer*35,points=[[-220,base-60]];
    for(let x=-220;x<width+225;x+=20){
      const rise=theme==='swamp'?14:theme==='desert'?32:theme==='lava'?49:25;
      const ridge=Math.sin(x*.017+layer*2.8)*rise+Math.sin(x*.042+layer)*rise*.24;
      points.push([x,base+20+layer*20+ridge]);
    }
    points.push([width+225,base-60]);
    const tint=new T.Color(colors.earth).lerp(new T.Color(colors.sky),.17+layer*.26);
    shape(g,points,'#'+tint.getHexString(),z,1.2);
  }
  for(let x=-70,i=0;x<width+90;i++){
    const n=.5+.5*Math.sin((i+1)*13.72+room.slot),y=groundY(x),z=-22-n*17;
    if(theme==='forest'){
      grove(group(g,x,y,z),0,0,2.6+.6*Math.sin(i));
    }else if(theme==='swamp'){
      box(g,x,y-1,z,54.5,1.4,18,'#70978e');
      for(let j=-3;j<=3;j++){
        const h=10+4*Math.cos(i+j);
        line(g,x+j,y,x+j*1.8,y+h,z,.55,'#787d4c');
        if(j%2===0)box(g,x+j*1.8,y+h,z,.95,3.2,.7,'#846a49');
      }
    }else if(theme==='graveyard'){
      const top=y+16+(i%3)*2;
      shape(g,[[x-5,y],[x-4,top-3],[x-2,top],[x+3,top],[x+5,top-4],[x+5,y]],'#979198',z,2);
      diamond(g,x,top-5,z+2.3,1.5,2.6,'#6c6971');
      if(i%3===0){
        const tree=group(g,x-15,y,z-8);
        shape(tree,[[-3,0],[-1,9],[-4,17],[-10,22],[-4,20],[-6,27],[-2,21],[1,15],[3,24],[9,31],[6,24],[10,25],[5,21],[3,10],[4,0]],'#716c71',0,.8);
      }
    }else if(theme==='lava'){
      shape(g,[[x-13,y],[x-4,y+13],[x,y+26],[x+4,y+17],[x+14,y]],'#544c54',z,2.5);
      line(g,x,y+18,x+5,y+6,z+2.7,.8,'#e69956');
    }else if(theme==='river'){
      box(g,x,y-10,z,3.5,20,5,'#8f7256');
      box(g,x,y+.5,z,55,2.8,6,'#bc9e75');
      line(g,x-15,y-11,x,y-1,z+2.3,2,'#947854');
    }else if(theme==='road'){
      box(g,x,y+5,z,2,10,2.2,'#8c7555');
      line(g,x,y+7,x+54,y+6,z,1.1,'#ab9672',1.5);
    }else if(theme==='desert'){
      shape(g,[[x-7,y],[x-3,y+3],[x+3,y+5],[x+8,y]],'#b18565',z,1.4);
      if(i%3===1){
        const fan=group(g,x+10,y,z+3);
        shape(fan,[[-4,0],[-7,6],[-3,4],[-4,11],[0,5],[2,14],[3,5],[8,9],[5,1]],'#7e896e',0,.6);
        shape(fan,[[-4,0],[0,3],[2,14],[1,3],[8,9],[4,1]],'#abb08a',.63,.21);
      }
    }
    x+=['river','road'].includes(theme)?54:theme==='forest'?18+n*28:35+n*43;
  }
  batch(g);
}
