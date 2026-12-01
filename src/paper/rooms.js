import {forestLight} from './forest-light.js';
import {finish} from './accent-materials.js';
import {lanternGallery} from './practical-light.js';
import {livingSet} from './living-set.js';
import {skyPrint,sanctuaryFrieze} from './scenic-prints.js';
import {outdoorColors} from './battlefield.js';
import {batch,box,shape,group,line,diamond,disc} from './card.js';
import {bridgeDeck,isStreetRoof,streetBackdrop,streetWater,townSkyline} from './town-street.js';
import {isHouseWall} from './town-houses.js';
import {townInterior,roomShell} from './interiors.js';
import {hasIndoorStair} from '../native/side.js';
import {stoneBridgeLayout} from '../native/stone-bridge.js';
import {indoorPassages,townPassages} from './town-gates.js';
import {bankApron,caveGallery,foregroundCraft,landscapeCollage,streetTrim} from './scene-dressing.js';
import {landscapeDetails,naturalFace,palaceArchitecture,printRoom} from './room-art.js';
import {architecturalCourses} from './folded-landmarks.js';

export function releaseGeometry(root){
  root.traverse(o=>{o.userData.disposeFixtureShadow?.();o.userData.disposeWater?.();o.userData.disposePrint?.();if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();});root.clear();
}

// Horizontal collision runs form the cut faces. Exposed surfaces extend across
// the walking plane, and broken blocks disappear in the same tick as collision.
export function platforms(root,room,side,theme,stock){
  const g=group(root),stone=theme==='palace',cave=theme==='cave';
  const indoor=theme==='house'||theme==='cellar',vault=indoor&&room.data.includes(86);
  const front=new Float32Array(room.data.length).fill(NaN);
  const treadDepth=new Float32Array(front.length),coreFront=new Float32Array(front.length);
  const palette=outdoorColors[theme];
  const top=indoor?(vault?'#aba59a':'#c6a883'):stone?'#edcf91':cave?'#9a99a2':palette?.edge??'#aaba7c';
  const hazard=room.hazards?.water,lava=stone||theme==='lava';
  const bridgeTiles=stoneBridgeLayout(room,side)?.tiles;
  const supported=i=>!bridgeTiles?.has(i)&&!side.broken?.[i]&&(room.solid[i]||side.added?.[i]);
  const deck=i=>supported(i)&&(theme==='town'&&room.data[i+room.width]===hazard||theme==='river'&&room.data[i]===94);
  const solid=(x,y)=>{const i=y*room.width+x;return y>=0&&y<room.height&&x>=0&&x<room.width&&supported(i)&&!deck(i);};
  if((theme==='town'||theme==='river')&&hazard>1){
    for(let i=0;i<room.data.length;i++){
      if(!deck(i))continue;
      const first=i;while((i+1)%room.width!==0&&deck(i+1))i++;
      const row=Math.floor(i/room.width),waterRow=Math.floor(room.data.indexOf(hazard)/room.width);
      bridgeDeck(g,(first%room.width)*16,((i%room.width)+1)*16,-row*16,theme==='river'?Math.max(16,(waterRow-row)*16):0);
    }
  }
  if(theme!=='town'&&theme!=='river'&&hazard>1)for(let y=0;y<room.height;y++)for(let x=0;x<room.width;){
    const isLiquid=col=>room.data[y*room.width+col]===hazard&&!side.broken[y*room.width+col]&&!side.added?.[y*room.width+col];
    if(!isLiquid(x)){x++;continue;}
    const start=x;while(x<room.width&&isLiquid(x))x++;
    const cx=(start+x)*8,span=(x-start)*16;
    box(g,cx,-y*16-8.5,-4,span,15,16,lava?'#a34a34':'#648e90');
    box(g,cx,-y*16-.5,-4,span,1,17,lava?'#ffb75f':'#b8dcce');
    for(let col=start;col<x;col+=2)line(g,col*16+2,-y*16-3,col*16+12,-y*16-4,4.3,.8,lava?'#ef8746':'#9fc7be');
  }
  // Coalesce equal horizontal spans into continuous masses. Only exposed
  // treads and mechanically distinct blocks get a separate facing.
  const spans=new Map(),faces=[];
  for(let y=0;y<room.height;y++)for(let x=0;x<room.width;){
    if(!solid(x,y)){x++;continue;}
    const start=x,exposed=!solid(x,y-1);
    const brittle=col=>room.hazards?.breakable>1&&room.data[y*room.width+col]===room.hazards.breakable;
    const roofAt=col=>theme==='town'&&Boolean(isStreetRoof(room,y*room.width+col));
    const recessed=col=>stock&&naturalFace(theme,(side.added?.[y*room.width+col]??room.data[y*room.width+col])&0x1fffffff,room)?2.8:0;
    const cut=brittle(x),townRoof=roofAt(x),inset=cut||townRoof?0:recessed(x);
    while(x<room.width&&solid(x,y)&&!solid(x,y-1)===exposed&&brittle(x)===cut&&roofAt(x)===townRoof&&(cut||townRoof||recessed(x)===inset))x++;
    const key=[start,x,cut,townRoof,inset].join('/'),previous=spans.get(key);
    if(previous&&previous.end===y)previous.end++;
    else{const face={start,x,y,end:y+1,cut,townRoof,inset};spans.set(key,face);faces.push(face);}
    const width=(x-start)*16,c=(x+start)*8,level=-y*16;
    if(exposed&&y>0){
      // The tread owns the collision plane. End the core and its printed
      // facing at the underside of the tread, including on one-tile ledges.
      const thickness=!townRoof&&(cave||palette)?0.7:1.3;
      treadDepth.fill(thickness,y*room.width+start,y*room.width+x);
      const paper=stock?.tiles[(room.data[y*room.width+start]&0x1fffffff)-1]?.color;
      if(townRoof){
        // Both the top of this sill and its two ends are the collision edges.
        box(g,c,level-thickness/2,-4,width,thickness,18.6,'#d8c8aa');
        box(g,c,level-2,5.1,width,.8,.5,'#887466');
        for(let px=start*16+5;px<x*16-2;px+=8)
          line(g,px,level-4,px-2,level-10,5.15,.55,'#88928b');
      }else if(cave||palette){
        cutBank(g,start*16,x*16,level,cave,palette?.edge??paper??top,room.slot,thickness);
        if(!cut)bankInclusions(g,start*16,x*16,level,theme,room.slot);
        if(!cut&&theme!=='river')bankApron(g,start*16,x*16,level,theme,room.slot);
        if(theme==='desert'&&width<=48&&width>=24&&y+1<room.height&&solid(start,y+1)&&!solid(start-1,y)){
          // A wind-cut bluff retains its true landing while the front turns
          // through three unequal facets and a ledge of windblown sand.
          const a=group(g,c,level,5.32),h=16,half=width/2;
          shape(a,[[-half,0],[-half+3,-h],[-half+7,-h-4],[-half+9,-4]],'#9d8c66',0,.5);
          shape(a,[[-half+9,-4],[-half+6,-12],[half-5,-8],[half,-4],[half,-2]],'#c2ae80',.54,.22);
          shape(a,[[-half+4,-18],[-half+14,-15],[half-5,-13],[half-11,-15]],'#aa916d',.4,.2);
        }
      }
      else{
        box(g,c,level-thickness/2,-4,width,thickness,18.7,stone?'#d6cbb2':top);
        if(width>=48)box(g,c,level-2.35,5.1,width,.5,.35,stone?'#9b9281':'#ae9779');
        if(stone&&width>=32){
          for(let px=start*16+18;px<x*16-10;px+=44+grain(px,room.slot)*33){
            const length=6+grain(px+2,room.slot)*8;
            line(g,px,level-4,px+.8,level-10,5.12,.32,'#9b9385');
            line(g,px-4,level-10,px+length,level-10.3,5.12,.34,'#9b9385');
          }
        }
      }
    }
    if(cut)for(let col=start;col<x;col++)line(g,col*16+4,level-4,col*16+11,level-12,5.25,.55,'#775947');
  }
  for(const f of faces){
    const roof=f.y===0&&!cave,depth=roof?14:18;
    for(let row=f.y;row<f.end;row++){
      front.fill(roof?-3:5,row*room.width+f.start,row*room.width+f.x);
      coreFront.fill((roof?-3:5)-f.inset,row*room.width+f.start,row*room.width+f.x);
    }
    const i=f.y*room.width+f.start,gid=(side.added?.[i]??room.data[i])&0x1fffffff;
    const baseInk=stock?.tiles[gid-1]?.color;
    const indoorInk=vault?'#72737b':gid===234?'#9b7d61':'#bb9a7c';
    const cap=treadDepth[i];
    box(g,(f.x+f.start)*8,-(f.end+f.y)*8-cap/2,(roof?-10:-4)-f.inset/2,(f.x-f.start)*16,(f.end-f.y)*16-cap,depth-f.inset,
      f.townRoof?'#6c7874':indoor?indoorInk:baseInk??(f.cut?'#ba8054':stone?'#afa590':cave?'#685849':palette?.earth??'#ac9677'));
    if(vault){
      const l=f.start*16,r=f.x*16,z=(roof?-3:5)+.12;
      for(let yy=f.y*16+8;yy<f.end*16;yy+=13){
        const offset=Math.floor(yy/13)%2?7:21;
        box(g,(l+r)/2,-yy,z,r-l,.38,.3,'#62616a');
        for(let xx=l+offset;xx<r-3;xx+=30+Math.floor(grain(xx,yy)*16)){
          line(g,xx,-yy,xx,-Math.min(f.end*16,yy+13),z,.36,'#62616a');
        }
      }
    }
  }
  if(cave)for(let y=0;y<room.height-1;y++)for(let x=0;x<room.width;){
    if(!solid(x,y)||solid(x,y+1)){x++;continue;}
    const start=x;
    while(x<room.width&&solid(x,y)&&!solid(x,y+1))x++;
    const lip=[],base=-(y+1)*16;
    for(let px=start*16;px<x*16;px+=7)lip.push([px,base-1-5*grain(px,y)]);
    shape(g,[[start*16,base+7],[x*16,base+7],[x*16,base],...lip.reverse()],'#8b735a',5.25,.55);
    for(let px=start*16+8;px<x*16-6;px+=38+grain(px,y)*54){
      const n=grain(px,room.slot),drop=5+n*10;
      const ledge=group(g,px,base,4.8);
      shape(ledge,[[-6,3],[5,4],[3,-1],[.5,-drop],[-2,-drop*.48]],'#826c55',0,1.3);
      shape(ledge,[[-6,3],[0,1],[.5,-drop],[-2,-drop*.48]],'#aa8d68',1.32,.25);
      if(n>.49){
        line(ledge,5,1,7,-5,1.5,.58,'#655542');
        line(ledge,7,-5,5,-10.5,1.5,.48,'#655542');
        line(ledge,7,-5,10,-8,1.5,.44,'#655542');
      }
    }
  }
  dressBanks(g,room,solid,theme);
  foregroundCraft(g,room,side,theme,bridgeTiles);
  batch(g);if(stock)printRoom(g,room,side,theme,stock,front,coreFront,treadDepth,bridgeTiles);return g;
}
function rockFold(g,x,y,z,w,h,shadow,light){
  const rock=group(g,x,y,z);
  finish(shape(rock,[[-w,0],[-w*.82,h*.57],[-w*.28,h],[w*.31,h*.88],[w,h*.24],[w*.82,0]],shadow,0,.64),'stone',shadow);
  finish(shape(rock,[[-w*.82,h*.57],[-w*.28,h],[w*.31,h*.88],[w*.12,h*.49],[-w*.5,h*.29]],light,.68,.2),'stone',light);
}
function blades(g,x,y,z,s,reed){
  const a=group(g,x,y,z);a.scale.setScalar(s);
  shape(a,[[-4,0],[-6,4.7],[-2.6,3],[-1.8,8.7],[.4,3.2],[4,7],[2.8,3.4],[6,4.1],[3,0]],'#65735b',0,.22);
  shape(a,[[-1.4,0],[-1.8,8.7],[.4,3.2],[4,7],[1,0]],'#93a076',.24,.16);
  if(reed){line(a,2,0,4,9,.35,.36,'#7b7956');line(a,4,9,4.5,11.3,.38,.85,'#946d4e');}
}
function dressBanks(g,room,solid,theme){
  // Place small clusters on actual exposed runs, clear of shafts, doors and
  // breakable blocks. Near silhouettes stay below the character's knees.
  const seed=room.slot+room.width;
  for(let x=1;x<room.width-1;){
    const n=grain(x,seed),col=x;x+=2+Math.floor(n*5);
    let row=room.height-1;
    while(row>3&&!(solid(col,row)&&!solid(col,row-1)))row--;
    if(row<4||!solid(col-1,row)||!solid(col+1,row)||room.data[row*room.width+col]===room.hazards?.breakable)continue;
    const px=(col+.48)*16,y=-row*16;
    if((theme==='house'||theme==='cellar')&&townPassages(room).sites.some(s=>{
      const along=(px-s.x)*s.direction;return along>=-4&&along<=s.length;
    }))continue;
    if(room.doors?.some(d=>Math.abs(d.x+8-px)<23))continue;
    const z=n>.53?4.4:-9.3;
    if(theme==='cave'||theme==='lava'||theme==='desert'){
      const base=theme==='lava'?'#554850':theme==='desert'?'#a17c58':'#776753';
      const facet=theme==='lava'?'#926356':theme==='desert'?'#d1ae7a':'#ae9878';
      rockFold(g,px,y,z,4+n*6,2+n*5,base,facet);
      rockFold(g,px+8+n*4,y,z-1,2+n*2,1.8+n,base,facet);
      if(theme==='cave'&&n>.57){
        const pocket=group(g,px-4,y,-11);
        for(const [dx,h] of [[-3,5],[0,9],[2,4]]){
          shape(pocket,[[dx-1,0],[dx-1.5,h*.7],[dx,h],[dx+1.5,h*.6],[dx+1,0]],'#79938a',dx*.1,.4);
          line(pocket,dx,1,dx,h-.8,1,.32,'#bfceae');
        }
      }
    }else if(outdoorColors[theme]||theme==='town'){
      blades(g,px,y,z,.55+n*.46,['river','swamp'].includes(theme));
      if(n>.44)blades(g,px+6,y,z-1,.4,false);
      if(n<.45)rockFold(g,px-5,y,z,4,2,'#8f8971','#b5ac8c');
    }else if((theme==='house'||theme==='cellar')&&n>.75){
      const jar=group(g,px,y,-8);
      shape(jar,[[-3,0],[-4,3],[-3,6],[-1.8,7],[-2,8],[2,8],[1.8,7],[3.5,5],[3.8,2],[2.9,0]],'#ad7658',0,2);
      box(jar,0,5.2,2,6.7,.6,.5,'#e2bd84');
    }else if(theme==='palace'&&n>.4){
      rockFold(g,px,y,z,4+n,2+n,'#969084','#c7bea7');
      rockFold(g,px+8,y,z-1,2.3,1.6,'#989185','#b7ac95');
    }
  }
}
function grain(x,seed){
  const v=Math.sin(x*1.271+seed*9.823)*43758.5453;return v-Math.floor(v);
}
// Expose a handful of earth lenses where the cut bank is high enough.
function bankInclusions(g,left,right,y,theme,seed){
  const rock=['cave','lava','desert','graveyard'].includes(theme);
  const damp=theme==='swamp'||theme==='river';
  const soil=rock?(theme==='lava'?'#69494b':'#9e8068'):damp?'#655d4c':'#93714f';
  const inclusion=theme==='cave'?'#a7afa2':rock?'#bda78b':damp?'#939987':'#c2ad8c';
  for(let x=left+7;x<right-16;){
    const n=grain(x,seed),w=Math.min(right-x-3,14+n*34);
    const top=y-2.5-n*2.1,belly=1+grain(x,seed+7)*6;
    finish(shape(g,[[x,top],[x+w*.32,top+.8],[x+w*.63,top-.2],[x+w,top-1.4],
      [x+w*.70,top-1.8-belly*.7],[x+w*(.22+.37*n),top-2.1-belly],[x+w*.12,top-2.3]],soil,5.12,.36),rock?'stone':'earth',soil);
    const stones=Math.floor(grain(x,seed+18)*5);
    for(let i=0;i<stones;i++){
      const px=x+w*(.19+.50*grain(x+i,seed+9)),py=top-1.4-grain(x+i,seed+3)*belly*.42,r=.55+grain(px,seed)*1.48;
      finish(shape(g,[[px-r,py],[px-r*.4,py+r*.48],[px+r*.7,py+r*.52],
        [px+r,py-.25],[px+.1,py-r*.55]],inclusion,5.53,.29),'stone',inclusion);
    }
    if(!rock&&n>.36){
      const rx=x+w*.29;
      line(g,rx,top+.4,rx+1.5,top-4,5.9,.48,'#c2a17a');
      line(g,rx+1.5,top-4,rx+.6,top-6.7,5.9,.36,'#b39570');
      line(g,rx+1.4,top-3.6,rx+4.4,top-5,5.9,.32,'#b39570');
    }
    x+=w+14+grain(x,seed+14)*48;
  }
}
function cutBank(g,left,right,y,cave,top,seed,thickness){
  const edge=[];
  for(let x=left;x<right;x+=8)edge.push([x,y-1.1-3.7*grain(x,seed)]);
  shape(g,[[left,y],[right,y],[right,y-2],...edge.reverse()],cave?'#ae916d':top,5.12,.42);
  box(g,(left+right)/2,y-thickness/2,-4,right-left,thickness,18.2,cave?'#b9a38b':top);
  if(cave){
    for(let px=left+3;px+17<right;px+=34+grain(px,seed)*41){
      const n=grain(px,seed+3),length=Math.min(right-px-2,17+n*31);
      shape(g,[[px,y-12],[px+length*.32,y-9],[px+length,y-7],[px+length*.63,y-9],[px+length*.26,y-10.6]],'#8a715b',5.15,.18);
    }
  }
}
// Door anchors come from the same records used by the interaction check.
export function townDoors(root,room,side,entrances){
  const g=group(root),used=new Set();
  if(hasIndoorStair(side,room)){
    for(let i=0;i<room.data.length;i++){
      const tile=room.data[i];
      if((tile!==77&&tile!==78)||i%room.width>0&&[77,78].includes(room.data[i-1]))continue;
      let end=i+1;
      while(end%room.width&&[77,78].includes(room.data[end]))end++;
      const span=(end-i)*16,x=(i%room.width)*16+span/2,y=-(Math.floor(i/room.width)+1)*16;
      const stair=group(g,x,y,-15);
      shape(stair,[[-span/2,0],[-span/2,29],[-span/2+5,35],[span/2-5,35],[span/2,29],[span/2,0]],'#504549',-8,1.5);
      for(let step=0;step<4;step++)box(stair,0,step*2+.65,7-step*3,span-3,1.3,3.2,'#bc9e7d');
      for(const sign of [-1,1])box(stair,sign*span/2,15,-4,2.2,30,7,'#896e57');
      box(stair,0,32,-4,span+3,4,7,'#bc9b77');
    }
  }
  if(entrances.length){
    for(const {x,base,open,opening,chimney} of entrances){
      if(chimney){
        // The roof entry is a hatch in the walkable tile. A gabled doorway
        // here would suggest a second, higher landing that physics lacks.
        box(g,x,base+.08,-2,opening*2-2,.16,10,'#3c3936');
        for(const sign of [-1,1])box(g,x+sign*(opening-1),base+.25,-2,1.3,.5,11,'#b7a081');
        box(g,x,base+.25,-7,opening*2,.5,1.1,'#cbb799');
        for(const dx of [-3,3])box(g,x+dx,base-4.2,5.55,.7,7,.65,'#b9a27e');
        box(g,x,base-4.2,5.65,6.6,.7,.7,'#d1b78e');
        continue;
      }
      // The actual wall is cut to the span of the entry tiles. Fold the jambs
      // back into it and carry the sill forward to the interaction plane.
      const wall=room.data[Math.floor((-base-8)/16)*room.width+Math.floor(x/16)];
      const back=isHouseWall(wall)?-32:-20;
      for(const sign of [-1,1])box(g,x+sign*(opening+.4),base+15,(back-8)/2,1.8,30,-8-back,'#c4a780');
      box(g,x,base+30.5,(back-8)/2,opening*2+3,2,-8-back,'#d9bb91');
      const panel=open?back:-15;
      box(g,x,base+14,panel,opening*2-1,28,1,open?'#332d30':'#87674d');
      if(open)box(g,x+opening-1.6,base+14,-15.5,2,27,6,'#796148');
      else{
        line(g,x-5,base+5,x+5,base+21,panel+.6,1,'#b6946b');
        disc(g,x+4,base+13,panel+.9,.85,'#d1b17b',8);
      }
      box(g,x,base+.6,-5.5,opening*2+2,1.2,12,'#ddc69f');
    }
  }else for(const d of [...side.openDoors,...(room.doors??[])]){
    if(d.raw===0&&!d.source)continue;
    const x=d.x+8,key=x+'/'+d.y;if(used.has(key))continue;used.add(key);
    const col=Math.min(room.width-1,Math.max(0,Math.floor(x/16)));
    let row=Math.max(0,Math.floor(d.y/16));
    while(row<room.height&&!room.solid[row*room.width+col])row++;
    const base=-Math.min(room.height-1,row)*16;
    box(g,x,base+17,-6,20,34,3,'#c6a580');
    box(g,x,base+15,-3.9,14,30,1.2,'#413c40');
    box(g,x,base+.6,-3,20,1.2,8,'#e4c491');
    line(g,x-12,base+34,x,base+41,-3,2,'#925e49');
    line(g,x,base+41,x+12,base+34,-3,2,'#925e49');
  }
  batch(g);
}
export function roomBackdrop(root,room,theme,side,doors,stock){
  const g=group(root),w=room.widthPx;
  if(theme==='town'){
    streetBackdrop(g,room,side.townId,doors);
    streetTrim(g,room,doors);
  }else if(theme==='house'||theme==='cellar'){
    indoorPassages(g,room);
    box(g,w/2,-101,-54,w+48,230,2,theme==='house'?'#332b2b':'#27272e');
    roomShell(g,room,side);
    if(theme==='cellar')architecturalCourses(g,room,side);
  }else if(theme==='palace'){
    const outdoor=room.backgroundcolor!=='#000000';
    if(!outdoor)box(g,w/2,-105,-49,w+50,228,3,'#252529');
    palaceArchitecture(g,room,side,stock,stoneBridgeLayout(room,side)?.tiles);
  }else if(theme==='cave'){
    caveGallery(g,room);
    // Layered portals frame a distant, cool opening at each end of the pass.
    for(const x of [12,w-14]){
      disc(g,x,-103,-91,32,'#8b9b9c');
      shape(g,[[x-48,-200],[x-48,-120],[x-31,-98],[x-23,-86],[x-14,-83],[x-29,-116],[x-25,-200]],'#59636d',-64,5);
      shape(g,[[x+7,-195],[x+13,-126],[x+28,-107],[x+30,-79],[x+46,-93],[x+55,-200]],'#535966',-48,5);
    }
    box(g,w/2,-102,-120,w+220,284,4,'#605967');
    for(let layer=0;layer<3;layer++){
      const pts=[[-64,-218]];for(let x=-64;x<w+80;x+=16){
        const y=-102-layer*19+20*Math.sin(x*.028+layer*1.7)+9*Math.sin(x*.061)+7*grain(x,room.slot+layer);
        pts.push([x,y]);}
      pts.push([w+80,-218]);shape(g,pts,['#574c49','#6e6060','#82767a'][layer],-32-layer*26,1.2);
    }
    for(let x=-24,i=0;x<w+80;i++){
      const n=grain(i,room.slot),rib=group(g,x,-195,-27-n*9);
      rib.scale.set((.62+1.1*n)*(grain(i+84,room.slot)>.56?-1:1),.39+grain(i+91,room.slot)*.37,1);
      shape(rib,[[-22,-12],[-19,28],[-11,47],[-8,63],[2,79],[12,82],[18,52],[14,36],[25,-12]],'#59463e',0,2);
      shape(rib,[[2,79],[12,82],[18,52],[10,41],[-3,28],[4,57]],'#786151',2.1,.45);
      shape(rib,[[-19,24],[-4,37],[14,47],[15,44],[0,35],[-18,20]],'#977958',2.65,.24);
      shape(rib,[[-18,14],[-2,25],[12,30],[10,27],[-17,11]],'#51433e',2.68,.24);
      x+=42+grain(i+18,room.slot)*65;
    }
    for(let x=19;x<w+40;x+=43){
      const y=-83-17*Math.sin(x);
      shape(g,[[x-6,4],[x+10,4],[x+5,y+16],[x,y+4]],'#4e5361',-24,1.2);
    }
  }
  if(theme==='house'||theme==='cellar')townInterior(g,room,side,theme);
  else landscapeDetails(g,room,theme,stock);
  if(g.children.length)batch(g);
  if(outdoorColors[theme]){
    const distance=group(g);landscapeCollage(distance,room,theme);batch(distance);
    // The distant grove is a stack of illustrated planes. Keep its own
    // printed shadows; the foreground trees cast real shadows nearer Link.
    for(const m of distance.children){m.castShadow=false;m.receiveShadow=false;}
  }
  g.userData.animateSet=livingSet(g,room,theme);
  g.userData.updateLighting=theme==='forest'?forestLight(g,room):lanternGallery(g,room,theme);
  g.userData.dusk=skyPrint(g,room,theme);
  if(theme==='palace')sanctuaryFrieze(g,room,side.palaceId);
  if(theme==='town')townSkyline(g,room,side.townId);
  if(theme==='town'||theme==='river')streetWater(g,room);
  return g;
}
