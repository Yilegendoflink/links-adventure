import {finish,hangingCloth} from './accent-materials.js';
import * as T from 'three';
import {box,group,shape,line,disc,diamond,mesh} from './card.js';

function noise(n,seed){const v=Math.sin(n*17.713+seed*3.691)*43817.153;return v-Math.floor(v);}
function roundCut(g,points,ink,z){
  const s=new T.Shape(),last=points.at(-1),first=points[0];
  s.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
  points.forEach(([x,y],i)=>{const n=points[(i+1)%points.length];s.quadraticCurveTo(x,y,(x+n[0])/2,(y+n[1])/2);});
  s.closePath();return mesh(g,new T.ExtrudeGeometry(s,{depth:.46,bevelEnabled:false,curveSegments:3}),ink,0,0,z);
}
function leafMass(g,x,y,rx,ry,seed,ink,z){
  const points=[],lobes=5+Math.floor(noise(seed,9)*4),phase=noise(seed,21)*6;
  for(let i=0;i<32;i++){
    const t=i*Math.PI/16,r=1+.17*Math.cos(t*lobes+phase)+.07*Math.sin(t*3-phase);
    points.push([x+rx*r*Math.cos(t),y+ry*r*Math.sin(t)]);
  }
  return roundCut(g,points,ink,z);
}
function groveBeyond(g,width,seed,woods){
  const ground=x=>-163+8*Math.sin(x*.021+seed)+4*Math.cos(x*.047);
  const ridge=[[-220,-230]];for(let x=-220;x<width+245;x+=10)ridge.push([x,ground(x)]);
  ridge.push([width+245,-230]);shape(g,ridge,woods?'#536a59':'#8d9b79',-71,1.1);
  // Groups have a dominant tree, companions and an opening to the next group.
  // Wide spreading crowns and tall narrow trees use different branch patterns.
  for(let x=-95,i=0;x<width+125;i++,x+=60+noise(i,seed)*68){
    const n=noise(i+52,seed),count=woods?2+Math.floor(3*n):1+Math.floor(2*n);
    for(let j=0;j<count;j++){
      const tx=x+j*(10+noise(j+i,31)*12),m=noise(tx,seed+2);
      const h=(woods?36:18)+(j===0?1:.45)*(woods?44:17)*n;
      const t=group(g,tx,ground(tx)-2,-69+j*.34),lean=(m-.5)*h*.23;
      shape(t,[[-2,-1],[-1,h*.36],[lean-2,h*.72],[lean,h*.87],[lean+2,h*.65],[2,h*.32],[3,-1]],woods?'#59675b':'#89947a',0,.65);
      const col=woods?(m>.55?'#708a79':'#638171'):'#9cad8f';
      if(m<.36){
        leafMass(t,lean,h*.72,h*.14,h*.32,i+j,col,.8);
        leafMass(t,lean-2,h*.84,h*.09,h*.18,i+8,'#8ca291',1.34);
      }else{
        const spread=h*(.25+.13*m);
        for(const sign of [-1,1]){
          line(t,lean*.5,h*.43,lean+sign*spread*.68,h*(sign<0?.64:.73),.4,1.4,'#718171');
          leafMass(t,lean+sign*spread*.6,h*(sign<0?.68:.75),spread*.76,h*.15,tx+sign,col,.85);
        }
        leafMass(t,lean,h*.85,spread*.95,h*.21,i+j+22,col,1.45);
        leafMass(t,lean-spread*.18,h*.94,spread*.64,h*.10,i+55,woods?'#859982':'#afbb9d',2.01);
      }
    }
  }
}
function openCountry(g,width,theme,seed){
  for(let x=-54,i=0;x<width+130;i++,x+=108+noise(i,seed)*111){
    const b=group(g,x,-170+5*Math.sin(x*.032),-68);
    if(theme==='desert'||theme==='lava'){
      const h=15+noise(x,seed)*20,w=29+noise(i,seed+3)*35;
      const c=theme==='lava'?'#7c646e':'#b99a86';
      shape(b,[[-w,-8],[-w*.64,2],[-w*.34,h*.46],[-w*.27,h],[w*.04,h+2],[w*.22,h*.84],[w*.26,h*.35],[w*.58,4],[w,-6]],c,0,1.4);
      shape(b,[[-w*.27,h],[w*.04,h+2],[w*.14,h],[w*.08,h*.45],[-w*.03,h*.33]],theme==='lava'?'#978082':'#d0b39a',1.5,.45);
      shape(b,[[-w*.35,h*.42],[w*.09,h*.32],[w*.25,h*.4],[w*.24,h*.34],[w*.12,h*.26]],theme==='lava'?'#6e5765':'#a88d81',2,.22);
    }else if(theme==='graveyard'){
      shape(b,[[-9,-4],[-5,8],[-7,18],[-17,25],[-23,27],[-16,27],[-10,24],[-14,35],[-9,29],[-4,23],[0,17],[4,27],[12,35],[8,28],[19,31],[10,25],[5,15],[2,6],[5,-4]],'#74697e',0,.9);
      for(const dx of [-24,18,31])shape(b,[[dx-4,-3],[dx-4,5],[dx,8],[dx+4,6],[dx+4,-3]],'#8b808c',1,.6);
    }else if(theme==='swamp'||theme==='river'){
      const dy=theme==='river'?-11:3;
      roundCut(b,[[-29,dy-5],[-20,dy+2],[2,dy+5],[18,dy+3],[30,dy-5]],'#879887',0);
      for(const dx of [-13,-10,4,10]){
        line(b,dx,dy,dx+1.7,dy+6+noise(dx,seed)*6,.7,.6,'#788d7e');
        foldedLeaf(b,dx,dy,1,5,1.1,'#8e9d84','#a5af94');
      }
    }
  }
}
function foldedLeaf(g,x,y,z,len,angle,body,fold){
  const a=group(g,x,y,z);a.rotation.z=angle;
  shape(a,[[0,0],[-len*.28,len*.33],[-len*.26,len*.57],[0,len],[len*.23,len*.68],[len*.29,len*.36]],body,0,.28);
  shape(a,[[0,0],[0,len],[len*.23,len*.68],[len*.29,len*.36]],fold,.3,.14);
}
function frond(g,x,y,z,length,lean){
  const a=group(g,x,y,z);a.rotation.z=lean;line(a,0,0,0,length,0,.48,'#766e47');
  for(let j=0;j<3;j++){
    const yy=length*(.2+j*.23),l=length*(.52-j*.075);
    foldedLeaf(a,0,yy,.25,l,.92,'#697f54','#8d9b63');
    foldedLeaf(a,0,yy+.6,.5,l,-.9,'#586f4d','#839461');
  }
}
function bloom(g,x,y,z,scale,petal='#ead8ab'){
  const a=group(g,x,y,z);a.scale.setScalar(scale);line(a,0,0,1.4,6,0,.38,'#6f8052');
  foldedLeaf(a,.7,2,.2,3.8,-1.1,'#6e8352','#96a368');
  for(let i=0;i<5;i++){
    const p=group(a,1.4,6,.65+i*.06);p.rotation.z=i*Math.PI*.4;
    shape(p,[[0,0],[-1.3,1.5],[-.8,2.5],[.6,2.7],[1.4,1]],petal,0,.22);
  }
  disc(a,1.4,6,1.35,.85,'#b5874c',10);
}
function mica(g,x,y,z,size,hot){
  const a=group(g,x,y,z);a.scale.setScalar(size);
  for(const [dx,h,tilt] of [[-3,4,.37],[0,8,-.08],[2.5,5,-.49]]){
    const shard=group(a,dx,0,dx*.15);shard.rotation.z=tilt;
    shape(shard,[[-1.4,0],[-1.7,h*.68],[0,h],[1.5,h*.75],[1.3,.6]],hot?'#8b5c53':'#738e8a',0,.6);
    shape(shard,[[0,.4],[0,h],[1.5,h*.75],[1.3,.6]],hot?'#e39b6a':'#b0c4ac',.62,.24);
  }
}
function carvedBase(g,x,y,z){
  const a=group(g,x,y,z);
  shape(a,[[-7,0],[-7,2],[-4,5],[.5,6],[6,4],[7,0]],'#968778',0,1.8);
  shape(a,[[-7,2],[-4,5],[.5,6],[6,4],[2.5,3],[-2,4]],'#c6b99e',1.82,.26);
  line(a,-4,1.5,-2.5,3,2.15,.34,'#776959');line(a,-2.5,3,-1.2,2.6,2.15,.34,'#776959');
}

export function cottonCloud(g,x,y,width,variant){
  const p=group(g,x,y,-32);p.scale.set(width/32,.83+variant*.18,1);
  const s=new T.Shape();s.moveTo(0,-12);
  s.quadraticCurveTo(1,-9,5,-9);s.quadraticCurveTo(6,-5,11,-6);
  s.quadraticCurveTo(15,.3,20,-5);s.quadraticCurveTo(24,-4.2,26,-8);
  s.quadraticCurveTo(30,-8.4,32,-12);s.quadraticCurveTo(19,-14.8,0,-12);
  mesh(p,new T.ExtrudeGeometry(s,{depth:.55,bevelEnabled:false,curveSegments:6}),'#f1e6cc');
  shape(p,[[1,-12],[7,-10.8],[13,-11.8],[20,-10.4],[25,-10.8],[30,-11.3],[32,-12],[24,-13],[14,-13.5],[6,-13]],'#c8c7ba',.58,.24);
  shape(p,[[10,-8],[14,-4.4],[17,-4],[20,-5.3],[16,-4.9]],'#fff1d4',.6,.16);
}

export function landscapeCollage(g,room,theme){
  const width=room.widthPx,seed=room.slot;
  const woodland=room.backgroundcolor==='#000000'&&theme!=='cave';
  const color=woodland?new T.Color('#526d60'):new T.Color(room.backgroundcolor).lerp(new T.Color('#cfbfac'),.28);
  const horizon=color.clone().lerp(new T.Color(woodland?'#9fae92':'#f0d9b5'),.5);
  const geo=new T.PlaneGeometry(width+900,440),colors=[];
  for(const c of [color,color,horizon,horizon])colors.push(c.r,c.g,c.b);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const sky=new T.Mesh(geo,skyStock);sky.position.set(width/2,-103,-195);g.add(sky);
  const coast=theme==='river',heath=theme==='grassland'||theme==='road';
  for(let layer=0;layer<2;layer++){
    const z=-105+layer*34,base=(coast?-176:woodland?-157:-151)-layer*8;
    const pts=[[-270,-250]];
    for(let x=-270;x<=width+290;x+=13){
      const ridge=7*Math.sin(x*.017+seed)+4*Math.sin(x*.048+layer*3)+9*Math.sin(x*.006-layer);
      pts.push([x,base+ridge*(coast?.38:1)]);
    }
    pts.push([width+290,-250]);const dye=woodland?'#344439':coast?'#829d98':theme==='desert'?'#bd9c8c':theme==='graveyard'?'#80778d':'#849782';
    shape(g,pts,horizon.clone().lerp(new T.Color(dye),.55+layer*.22).getHex(),z,1.1);
  }
  if(woodland||heath)groveBeyond(g,width,seed,woodland);
  else openCountry(g,width,theme,seed);
  if(woodland)canopyLight(g,room);
}
const skyStock=new T.MeshBasicMaterial({vertexColors:true,fog:false});
const sunWash=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
function canopyLight(g,room){
  const trees=new Set();
  room.data.forEach((id,i)=>{if(id===76)trees.add(i%room.width);});
  const sorted=[...trees].sort((a,b)=>a-b),ink=new T.Color('#ffe3a3');
  const positions=[],colors=[],indices=[];
  for(let i=1;i<sorted.length;i++){
    const left=sorted[i-1]+1,right=sorted[i],gap=right-left;
    if(gap<4)continue;
    const col=left+Math.floor(gap*.34);let row=0;
    while(row<room.height&&[141,142].includes(room.data[row*room.width+col]))row++;
    if(!row)continue;
    const x=col*16,y=-row*16+8,k=positions.length/3;
    // A soft wash is strongest just below an opening; it dissolves before
    // the path. Front trunks naturally occlude it as the camera scrolls.
    for(const [shift,yy,w,alpha] of [[0,y,5,.045],[16,y-39,12,.11],[43,-181,20,0]]){
      for(const u of [-1,0,1]){positions.push(x+shift+u*w,yy,-45);colors.push(ink.r,ink.g,ink.b,u?0:alpha);}
    }
    for(const t of [k,k+1,k+3,k+4])indices.push(t,t+3,t+1,t+1,t+3,t+4);
  }
  if(!indices.length)return;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));geo.setIndex(indices);g.add(new T.Mesh(geo,sunWash));
}

export function woodlandPrints(g,room,theme){
  const {data,width}=room;
  const trunks=[];
  for(let i=0;i<data.length;i++){
    const id=data[i],x=i%width*16,y=-Math.floor(i/width)*16;
    if(room.solid[i])continue;
    if((id===76||id===77)&&![76,77].includes(data[i-width])){
      let h=16;for(let j=i+width;data[j]===76||data[j]===77;j+=width)h+=16;
      // Trunk tiles end behind the original undergrowth, above Link's floor.
      // A drawn root flare bridges that belt to the visible ground plane.
      let tail=i+width*(h/16);
      while(tail<data.length&&!room.solid[tail]){
        if(![130,131,132,133,136,139].includes(data[tail]))break;
        h+=16;tail+=width;
      }
      let foot=y-h;
        if(h<=32){let row=Math.ceil(-foot/16);while(row<room.height&&!room.solid[row*width+i%width])row++;if(row<room.height)foot=-row*16;}
        const a=group(g,x+8,foot,-17),n=noise(i,room.slot),drift=(n-.5)*5;
      if(h>32)trunks.push({x:x+8,y:y-h,h,n});
      shape(a,[[-8,0],[-5,h*.23],[-6+drift,h*.58],[-7,h],[6,h],[4+drift,h*.57],[4,h*.18],[8,0]],'#644e3c',0,1.2);
      shape(a,[[-6,1],[-3,h*.28],[-4+drift,h*.57],[-5,h],[0,h],[-1+drift,h*.58],[0,h*.21],[-2,0]],'#967851',1.24,.45);
      shape(a,[[2,h*.37],[2.9,h*.5],[1,h*.57],[-.9,h*.49]],'#493e34',1.8,.19);
      if(h>33){
        const fork=group(a,0,0,.7);fork.scale.x=n>.46?-1:1;
        shape(fork,[[-1,h*(.52+n*.18)],[-12,h*.85],[-17,h*.98],[-12,h*.92],[-10,h*.94],[-7,h*.86],[2,h*.76]],'#6f5b43',0,.55);
        shape(a,[[-15,0],[-7,2],[-4,9],[0,10],[2,5],[9,0],[3,1],[-3,2]],'#786044',1.8,.55);
        if(n>.54){
          leafMass(a,-5,6,6.6,3.7,i,'#66805d',2.45);
          for(const dx of [-6,-1,4])foldedLeaf(a,dx,3,3.1,4+n*2,-.6+dx*.13,'#76916b','#9aa87b');
        }
        if(id!==77){
          foldedLeaf(fork,-12,h*.86,1.2,5+n*3,1.1,'#6c8254','#91a271');
          foldedLeaf(fork,-15,h*.95,1.25,4.5,1.8,'#6c8254','#91a271');
        }
        foldedLeaf(a,2,h*.23,1.9,4+n*2,-.9,'#6c8254','#91a271');
      }
      if(id===77)shape(a,[[-7,h],[-5,h+4],[-1,h-.5],[2,h+2],[4,h+5],[6,h],[3,h-3],[-4,h-3]],'#b59973',1.3,.35);
    }
    if((id===130||id===131)&&theme==='swamp'){
      const reed=group(g,x+10,y-27,-9);
      for(const [dx,h] of [[-3,12],[0,19],[3,15]]){
        line(reed,dx*.3,-5,dx+1,h,.1,.6,'#66714e');
        line(reed,dx+1,h,dx+1.5,h+2.8,.3,1.1,'#96754e');
      }
    }
    if(![132,133,136,139].includes(id))continue;
    let last=i;while((last+1)%width&&data[last+1]===id&&!room.solid[last+1])last++;
    let groundRow=Math.floor(i/width)+1;
      while(groundRow<room.height&&!room.solid[groundRow*width+i%width])groundRow++;
      const end=x+16*(last-i+1),low=groundRow<room.height?-groundRow*16:y-16,rock=id===139;
    const pts=[[x,low-2]];
    for(let px=x;px<end;px+=4){
      const n=noise(px,room.slot),height=(rock?1.7:id===132?5:8)*(n*.58+.42);
      pts.push([px,low+height+Math.sin(px*.11)*1.5]);
    }
    pts.push([end,low+1],[end,low-2]);
    shape(g,pts,rock?'#b49a7a':id===136?'#708d7a':'#647e54',-12,.65);
    for(let px=x+4;px<end-3;px+=9+noise(px,i)*15){
      const n=noise(px,room.slot);
      if(rock)shape(g,[[px-2,low],[px-1,low+2+n*2],[px+1,low+3+n*2],[px+3.5,low+.5]],'#ceb492',-11,.4);
      else{
        foldedLeaf(g,px,low+1,-11,5.5+n*6,.75+n*.8,'#668667','#98aa75');
        if(n>.53)foldedLeaf(g,px+2,low,-10.6,7+n*3,-.62,'#657f54','#8a9d65');
        if(theme==='grassland'&&n>.7)bloom(g,px-3,low,-10,.6);
      }
    }
    i=last;
  }
  if(room.backgroundcolor==='#000000')forestEdge(g,trunks,room.slot);
}

function forestEdge(g,trunks,seed){
  // A nurse log lies in a wide opening; clustered trunks instead shelter
  // ferns. Use distances to real trunks to decide what can grow there.
  trunks.sort((a,b)=>a.x-b.x);
  trunks.forEach(({x,y,h,n},i)=>{
    const gap=(trunks[i+1]?.x??x+44)-x;
    if(gap<28){
      const t=group(g,x+5,y+.2,-12);
      for(const [dx,l,tilt] of [[0,12,.7],[4,16,-.42],[9,10,-1.06]])frond(t,dx,0,dx*.13,l,tilt);
    }else if(gap>72&&n>.35){
      const w=Math.min(gap*.52,33),log=group(g,x+10,y-.3,-13);
      shape(log,[[-2,1],[1,5],[w-3,9],[w+1,7],[w,4],[4,0]],'#66543f',0,2);
      shape(log,[[1,4],[w-4,8],[w,7],[w-8,6],[3,3]],'#9a845b',2.1,.35);
      disc(log,w-1,6.2,2.5,2.6,'#c2a47a',9);disc(log,w-1,6.2,2.85,1.2,'#9a825b',9);
      for(const dx of [4,7,w-7]){
        const yy=3+dx/w*4;
        line(log,dx,yy,dx+.25,yy+2.6,2.6,.53,'#dfc8a3');
        roundCut(log,[[dx-2,yy+2.2],[dx-1.8,yy+3.8],[dx,yy+4.7],[dx+1.7,yy+3.5],[dx+2,yy+2.5]],'#be8462',2.9);
      }
      frond(log,1,0,.5,7,.9);
    }else{
      const sapling=group(g,x+gap*.56,y,-24);sapling.scale.setScalar(.65+n*.4);
      line(sapling,0,0,-1,13,0,.62,'#817052');
      line(sapling,-1,10,4,17,0,.48,'#817052');
      for(const [dx,dy,a] of [[-1,6,1.15],[-.8,11,.67],[1,13,-1],[3.5,16,-.46]])
        foldedLeaf(sapling,dx,dy,.34,4+noise(dx+i,seed)*2,a,'#738c58','#a5b078');
    }
    if(i%3===1&&h>46){
      const limb=group(g,x,y+h,-14);limb.scale.x=n>.5?-1:1;
      shape(limb,[[-3,-20],[-4,-13],[-18,-6],[-26,1],[-19,-2],[-21,4],[-16,-3],[-8,-5],[0,-10],[2,-4],[3,-16]],'#64523f',0,.85);
      for(const [dx,dy,a] of [[-17,-5,1.7],[-21,-1,-2.7],[-9,-5,1.1]])foldedLeaf(limb,dx,dy,1,5.5,a,'#708b56','#a4ad72');
    }
  });
}

// Stitch an irregular facing onto the near edge of a long exposed bank.
// The two ends feather back to the walking surface; all tall leaves are off
// to the side, keeping breaks and landing edges readable.
export function bankApron(g,left,right,y,theme,seed){
  if(right-left<56)return;
  for(let x=left+15,i=0;x<right-12;x+=41+noise(++i,seed)*54){
    const n=noise(x,seed),w=Math.min(17+n*18,right-x-2);
    const rock=['desert','cave','lava'].includes(theme);
    const a=group(g,x,y-1,5.7);
    const ink=rock?(theme==='lava'?'#745659':theme==='desert'?'#c29b71':'#89725d'):'#738455';
    const lip=rock?(theme==='lava'?'#ba7a61':'#c4ad86'):'#a7ac72';
    shape(a,[[0,0],[w*.26,1.1],[w*.56,-.4],[w*.8,.7],[w,0],[w*.82,-2.4],[w*.51,-3.3],[w*.3,-2.3],[w*.16,-4]],ink,.1,.6);
    shape(a,[[0,0],[w*.26,1.1],[w*.56,-.4],[w*.38,-.55],[w*.23,.1],[w*.11,-1]],lip,.73,.21);
    if(rock){
      shape(a,[[1,-6],[w*.4,-4],[w*.83,-6],[w*.55,-5.8],[w*.36,-5.1]],lip,.3,.16);
    }else{
      frond(a,1,0,.7,6.5,.96);
      foldedLeaf(a,w*.74,-.2,.9,5.3,2.4,ink,lip);
    }
  }
}

export function foregroundCraft(g,room,side,theme,bridgeTiles){
  const seed=room.slot+side.palaceId*11;
  for(let col=2,cluster=0;col<room.width-2;cluster++){
    const n=noise(col,seed),x=(col+.42)*16;
    let row=room.height-1;
    while(row>3&&!(room.solid[row*room.width+col]&&!room.solid[(row-1)*room.width+col]))row--;
    const index=row*room.width+col;col+=4+Math.floor(n*5);
    if(row<=3||bridgeTiles?.has(index)||side.broken[index]||!room.solid[index-1]||!room.solid[index+1]||room.data[index]===room.hazards?.breakable||
      [...(room.doors??[]),...side.openDoors].some(d=>Math.abs(d.x+8-x)<22)||(room.items??[]).some(d=>Math.abs(d.x-x)<18))continue;
    const y=-row*16;
    if(theme==='forest'||theme==='grassland'||theme==='swamp'||theme==='town'||theme==='road'){
      const a=group(g,x,y,4);frond(a,-2,0,.1,5+n*3,.62);frond(a,2,0,.6,4+n*2,-.81);
      if(theme==='grassland'||theme==='town')for(const dx of [-5,4])bloom(a,dx,0,-.7,.6+n*.38);
      if(theme==='swamp')for(const dx of [-4,1.1]){
        line(a,dx,0,dx+1.4,7.8,-.2,.35,'#7c8059');line(a,dx+1.4,7.8,dx+1.7,10,-.1,.95,'#88664b');
      }
    }else if(theme==='cave'||theme==='lava'){
      mica(g,x,y,4.1,.75+n*.44,theme==='lava');
      if(n>.4)mica(g,x+8,y,-8,.54,theme==='lava');
    }else if(theme==='desert'){
      for(const [dx,l,a] of [[-1,4,.9],[0,8,-.18],[2,6,-.76]])
        foldedLeaf(g,x+dx,y,4.1,l,a,'#78866b','#abb190');
    }else if(theme==='graveyard'||theme==='palace'){
      if(theme==='palace'&&cluster%3===1)carvedBase(g,x,y,4);
      else{bloom(g,x,y,4,.65);foldedLeaf(g,x+2,y,4,4,-.96,'#808976','#a4a48a');}
    }
  }
}

export function crownDetail(g,left,lower,seed){
  // Branches follow each canopy skirt, with a few nearer leaves cut in
  // alternating depths. Each cluster shares a stem and a visible paper fold.
  for(let i=3;i<lower.length;i+=9){
    const [x,y]=lower[i],n=noise(i,seed);
    const b=group(g,x,y+3,-13);b.rotation.z=n*.3-.15;
    line(b,-6,3,4,-3,0,.7,'#687347');
    for(const [dx,dy,a] of [[-4,2,1.9],[1,-1,-2.35],[4,-3,2.65]])
      foldedLeaf(b,dx,dy,.4,6+n*3,a,'#66804e','#8ca268');
  }
  const end=lower.at(-1)[0];
  // Large crowns occupy the interior of the canopy. Their overlapping lobes
  // belong to one tree group, while the smaller leaves collect on lit edges.
  for(let x=left+25,i=0;x<end-12;i++,x+=44+noise(i,seed+5)*48){
    const n=noise(x,seed+11),edge=lower[Math.floor((x-left)/16)*4][1];
    const w=Math.min(x-left,end-x,27+n*22);
    leafMass(g,x,edge+23,w,17+n*8,i+13,'#486646',-14.44);
    leafMass(g,x-w*.23,edge+30,w*.85,15+n*6,i+27,'#658252',-13.93);
    for(const dx of [-8,0,4])foldedLeaf(g,x+dx,edge+22+n*5,-13.34,6+n*3,.42+dx*.19,'#71905e','#9aa76e');
  }
  // Interlocking masses turn at the original contour, with unequal spacing
  // and a lighter crown on the side that catches the key light.
  for(let x=left+12,i=0;x<end-10;i++,x+=18+noise(i,seed)*37){
    const n=noise(x,seed),edge=lower[Math.floor((x-left)/16)*4][1];
    const w=Math.min(x-left,end-x,10+n*19),h=6+noise(i+8,seed)*10;
    leafMass(g,x,edge+h*.58,w,h,i+seed,'#4e714c',-13.5);
    leafMass(g,x-w*.14,edge+h*.87,w*.79,h*.64,i+14,'#728b58',-12.98);
    leafMass(g,x-w*.29,edge+h*1.12,w*.48,h*.4,i+9,'#8ea16a',-12.46);
    if(n>.48)for(const dx of [-4,1,4])foldedLeaf(g,x+dx,edge+h*.42,-11.9,4+n*4,2+dx*.15,'#769259','#9caa70');
  }
  for(let x=left+9;x<end-6;x+=13){
    const y=lower[Math.floor((x-left)/16)*4][1]+16+noise(x,seed)*15;
    foldedLeaf(g,x,y,-14.5,5.5+noise(x+2,seed)*5,.7+noise(x+9,seed)*1.5,'#587647','#769055');
  }
}

function gardenTub(g,x,z,seed){
  const tub=group(g,x,0,z);
  shape(tub,[[-5,7],[-3.8,.3],[3.6,.3],[5.3,7]],'#ab7155',-2.7,5.4);
  box(tub,0,7,0,11,1.4,6.8,'#d29b77');
  finish(box(tub,0,7.75,0,9,.45,5,'#695b47'),'earth','#75604b');
  const petal=['#ecd18a','#d99b9d','#c1aad7'][seed%3];
  for(const [dx,angle] of [[-3,.8],[-1,.35],[2,-.64]]){
    foldedLeaf(tub,dx,7.6,0,5+noise(dx,seed)*6,angle,'#617c55','#8b9e69');
    bloom(tub,dx,7.6,1,.65+noise(dx+1,seed)*.53,petal);
  }
}

function herbBed(g,x,z,seed){
  const bed=group(g,x,0,z);
  finish(box(bed,0,.75,0,18,1.5,7,'#91765b'),'earth','#806447');
  // A low, uneven stone edging with broad folded leaves behind it.
  for(let i=0;i<5;i++){
    const px=(i-2)*3.7;
    shape(bed,[[px-2,0],[px-2,2],[px-.6,3.2+noise(i,seed)],[px+1.5,2.8],[px+2,0]],
      i%2?'#aaa18b':'#c1af90',3,.9);
    foldedLeaf(bed,px,1.5,1,5+noise(px,seed)*7,(i-2)*.43,'#69805e','#99a578');
    if(i%2===0)bloom(bed,px,2,0,.8+noise(i+3,seed)*.7,'#dfb778');
  }
}

function yardProps(g,kind,seed){
  const wood='#947358',rim='#c2a27b';
  if(kind===0){
    // A potting bench with space under the planks and herbs drying above it.
    for(const x of [-10,10])box(g,x,5,0,1.4,10,4,wood);
    box(g,0,10.5,0,24,1.7,7,rim);
    const shelf=group(g,-3,11.4,-.5);shelf.scale.setScalar(.57);gardenTub(shelf,0,0,seed);
    for(const x of [-10,9])box(g,x,17,-3,1,12,1.2,wood);
    line(g,-10,22,9,23,-3,.65,wood);
    // A faded, striped canvas shelter over the potting table.
    for(let i=0;i<5;i++){
      const strip=group(g,-11+i*4.5,23.5,-3.6);
      strip.rotation.x=-1.12;
      finish(box(strip,2.25,-4.7,0,4.52,9.4,.28,rim),'linen',i%2?'#d6bf91':'#668d8a');
      hangingCloth(g,{x:-8.75+i*4.5,y:19.5,z:4.8,width:4.52,height:2.9,color:i%2?'#d6bf91':'#668d8a',depth:.25});
    }
    for(const x of [-5,1,6])foldedLeaf(g,x,22,-2.6,5.8,2.90,'#808a59','#b0ac76');
  }else if(kind===1){
    // A handcart parked parallel to the street, with a visible spoked wheel.
    box(g,-2,6,0,21,2,9,wood);
    for(const x of [-11,7])box(g,x,8,3.7,1.2,6,1.2,wood);
    for(const y of [7.5,10])box(g,-2,y,4,21,1.5,1,rim);
    line(g,7,6,17,9,1,1.5,wood);
    finish(disc(g,-4,4,5,4.3,'#65584b',12),'iron','#595d59');disc(g,-4,4,5.45,3.1,'#b59b77',12);
    for(let i=0;i<3;i++){const a=i*Math.PI/3,dx=3*Math.cos(a),dy=3*Math.sin(a);line(g,-4-dx,4-dy,-4+dx,4+dy,5.72,.65,wood);}
    for(let i=0;i<7;i++)disc(g,-9+i*2.4,11+noise(i,seed)*2,.7,1.8,i%3?'#af6155':'#c39958',8);
  }else{
    // A washing line sags between two stakes; the pegged linen hangs in loose folds.
    for(const x of [-15,15])box(g,x,12,-2,1.25,24,1.65,wood);
    line(g,-15,24,0,21,-2,.55,wood);line(g,0,21,15,24,-2,.55,wood);
    for(const [x,y,w,h,col] of [[-10,23,7,10,'#ebd9b5'],[0,21.8,5,7,'#98afad'],[7,23,4.5,9,'#b67f6d']]){
      hangingCloth(g,{x:x+w/2,y,z:-1.6,width:w,height:h,color:col,depth:.56});
      box(g,x+1,y,-1.1,.72,1.9,.55,rim);
    }
  }
}

function streetYards(g,room,doors){
  const {width,tilewidth:tw,tileheight:th,data,solid}=room,ground=11,base=-ground*th;
  // Only use clear, dry strips at street level. Gates, signs, roofs and bridge
  // approaches occupy other source cells. A revealed house can occupy a clear tile.
  const clear=col=>{
    if(col<1||col>=width-1)return false;
    const i=ground*width+col,x=(col+.5)*tw;
    return solid[i]&&[84,85].includes(data[i])&&[65,70].includes(data[i-width])&&
      [65,70,197,198,199].includes(data[i-width*2])&&
      !doors.some(d=>Math.abs(d.base-base)<25&&Math.abs(d.x-x)<(data[(ground-1)*width+Math.floor(d.x/tw)]===65?39:d.opening+9));
  };
  for(let col=1;col<width-1;){
    if(!clear(col)){col++;continue;}
    const first=col;while(clear(col))col++;
    const length=(col-first)*tw;
    if(length<tw*2)continue;
    const plots=Math.ceil(length/132),span=length/plots;
    for(let p=0;p<plots;p++){
      const seed=room.slot*31+first*7+p*11;
      const cx=first*tw+(p+.5)*span;
      const yard=group(g,cx,base,-21-noise(seed,2)*5);
      yard.scale.x=seed%2?1:-1;
      if(span>=46){
        const cluster=group(yard,-span*.14,0,0);yardProps(cluster,seed%3,seed);
        if(seed%2)gardenTub(yard,span*.27,4,seed);
        else herbBed(yard,span*.26,5,seed);
      }else gardenTub(yard,-3,2,seed);
      for(const [offset,lean] of [[-.31,.68],[.31,-.48],[.22,.34]])
        frond(yard,span*offset,0,7,5+noise(offset,seed)*6,lean);
    }
  }
}

export function streetTrim(g,room,doors){
  streetYards(g,room,doors);
  for(let i=0;i<room.data.length;i++){
    const gid=room.data[i],x=(i%room.width+.5)*16,y=-Math.floor(i/room.width)*16;
    if(gid!==136||room.data[i+room.width]!==137||i%3!==0)continue;
    const sill=y-30;
    if(doors.some(d=>Math.abs(x-d.x)<17&&Math.abs(sill-d.base)<35))continue;
    box(g,x,sill-1,-16,14,2.6,3,'#9e785a');
    box(g,x,sill,-14.3,14.8,.7,1,'#c9a37c');
    for(const dx of [-4,0,3])bloom(g,x+dx,sill,-15,.43+noise(i+dx,room.slot)*.25);
  }
}

export function caveGallery(g,room){
  // Place the mineral fan in a broad pocket of open rock. Thin tunnels stay
  // visually narrow and shafts retain their uninterrupted vertical silhouette.
  for(let col=2;col<room.width-3;){
    const n=noise(col,room.slot);let floor=room.height-1;
    while(floor>3&&!(room.solid[floor*room.width+col]&&!room.solid[(floor-1)*room.width+col]))floor--;
    let clear=floor>5;
    for(let c=col-1;c<=col+2&&clear;c++)for(let r=floor-4;r<floor;r++)if(room.solid[r*room.width+c])clear=false;
    if(clear){
      const b=group(g,col*16,-floor*16,-30),w=18+n*12,h=24+n*19;
      const stone=['#66534e','#826a60','#937b6b'];
      for(let k=0;k<3;k++){
        const a=group(b,(k-1)*w*.3,0,k*.8),s=(k===1?1:.75);
        shape(a,[[-w*.5,-2],[-w*.36,h*.46*s],[-w*.14,h*.74*s],[w*.22,h*s],[w*.46,h*.87*s],[w*.38,h*.46*s],[w*.5,-2]],stone[k],0,.65);
        shape(a,[[-w*.34,h*.39*s],[w*.14,h*.52*s],[w*.4,h*.65*s],[w*.39,h*.60*s],[w*.17,h*.47*s],[-w*.3,h*.34*s]],'#b3977c',.72,.23);
      }
      mica(b,-w*.37,1,3,1.05+n*.45,false);
    }
    col+=clear?9+Math.floor(n*8):2;
  }
}
