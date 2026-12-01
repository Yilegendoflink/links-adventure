import * as T from 'three';
import {box,group,mesh,shape} from './card.js';
import {architecturalCourses,battleEmblem,crystalGuardian,finalSanctum,gateEffigy,galleryBay,valance} from './folded-landmarks.js';
import {cutPrint,cutPrintMaterial} from './cut-prints.js';
import {townPassages} from './town-gates.js';
import {isHouseReturn,isHouseRoof,isHouseWall} from './town-houses.js';
import {crownDetail,cottonCloud,woodlandPrints} from './scene-dressing.js';

// Sample only palette statistics and occupancy. All visible scenery ink comes
// from the editable cut-paper artwork, hand-built models or paper materials.
const cache=new WeakMap();
function ink(r,g,b){
  const l=.27*r+.55*g+.18*b;
  return [r*.67+l*.22+22,g*.67+l*.22+20,b*.64+l*.24+19];
}
export function skyInk(hex){
  const n=parseInt(hex.slice(1),16),rgb=ink(n>>16,(n>>8)&255,n&255);
  return new T.Color(...rgb.map(v=>v/255)).convertSRGBToLinear();
}
export function roomStock(image,room){
  let stocks=cache.get(image);if(!stocks){stocks=new Map();cache.set(image,stocks);}
  if(stocks.has(room.backgroundcolor))return stocks.get(room.backgroundcolor);
  const ts=room.tilesets[0],w=ts.tilewidth,h=ts.tileheight,cols=ts.columns,rows=image.height/h;
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  const src=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const bg=parseInt(room.backgroundcolor.slice(1),16),tiles=[];
  for(let id=0;id<cols*rows;id++){
    const sum=[0,0,0],swatches=new Map();let count=0;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=4*((Math.floor(id/cols)*h+j)*image.width+id%cols*w+i);
      if(src[k+3]&&src[k]*65536+src[k+1]*256+src[k+2]!==bg){
        count++;for(let c=0;c<3;c++)sum[c]+=src[k+c];
        const rgb=src[k]*65536+src[k+1]*256+src[k+2];
        swatches.set(rgb,(swatches.get(rgb)??0)+1);
      }
    }
    const mean=count?sum.map(v=>v/count):[bg>>16,(bg>>8)&255,bg&255];
    const rgb=ink(...mean).map(v=>Math.round(v));
    const color=(rgb[0]<<16)+(rgb[1]<<8)+rgb[2],coverage=count/(w*h);
    const full=ink(...mean.map((v,ch)=>v*coverage+((bg>>(16-ch*8))&255)*(1-coverage)));
    let accent=color,best=0;
    for(const [swatch,n] of swatches){
      const r=swatch>>16,g=(swatch>>8)&255,b=swatch&255,weight=(Math.max(r,g,b)-Math.min(r,g,b))*Math.sqrt(n);
      if(weight>best){accent=swatch;best=weight;}
    }
    tiles.push({count,color,accent,pigment:new T.Color(color).toArray(),
      wallPigment:new T.Color(...full.map(v=>v/255)).convertSRGBToLinear().toArray()});
  }
  const stock={tiles,w,h};
  stocks.set(room.backgroundcolor,stock);return stock;
}

const edgePaper=new T.MeshLambertMaterial({color:0x8c7866,side:T.DoubleSide});
export function naturalFace(theme,gid,room){
  if(gid===room.hazards?.breakable)return false;
  if(theme==='town')return gid===84||gid===85;
  if(theme==='palace')return room.backgroundcolor!=='#000000'&&(gid===134||gid===137);
  return theme!=='house'&&theme!=='cellar';
}
function masonryTexture(dark){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
  const c=canvas.getContext('2d');c.fillStyle=dark?'#bab7ac':'#b6b1a8';c.fillRect(0,0,256,128);
  const courses=[[0,53,125,166,223,256],[-22,34,96,158,211,234,290],[0,65,116,187,256],[-35,23,87,143,203,221,279]];
  for(let row=0;row<4;row++){
    const cuts=courses[row],y=row*32;
    for(let j=1;j<cuts.length;j++){
      const l=cuts[j-1],r=cuts[j],chip=(j+row*3)%4+1;
      c.fillStyle=(dark?['#9b9ba3','#a5a3a5','#aaa7a4','#9698a0']:['#e8e3d8','#eee7d8','#e0dbd2','#e5dfd8'])[(j+row)%4];
      c.beginPath();c.moveTo(l+chip,y+1);c.lineTo(r-2,y+1.3);c.lineTo(r-.7,y+4);c.lineTo(r-1,y+29);c.lineTo(r-chip,y+31);c.lineTo(l+.9,y+30);c.lineTo(l+1,y+chip+1);c.closePath();c.fill();
      c.fillStyle=dark?'#b6b5b2':'#fff8e9';c.fillRect(l+chip+2,y+2,(r-l)*.64,1.3);
      if((j+row)%4===1){
        c.strokeStyle=dark?'#94939a':'#c4beb0';c.lineWidth=1;c.beginPath();c.moveTo(r-3,y+13);c.lineTo(r-8,y+16);c.lineTo(r-12,y+15);c.stroke();
      }
    }
  }
  let seed=1731;for(let i=0;i<530;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=(seed>>>8)%256,y=(seed>>>19)%128;
    c.fillStyle=i%3?'#fff4d91a':'#524c5117';c.fillRect(x,y,1+seed%4,.7);
  }
  const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  return new T.MeshLambertMaterial({map,vertexColors:true});
}
const masonry={brick:masonryTexture(false),mortar:masonryTexture(true)};
// Broad folds and a broken mineral seam run in room coordinates. Adjacent
// earth tiles form a single bank instead of repeating one texture per block.
// Use a mipmapped, repeating grain plate. Hashing individual fragments
// gives a moving camera a different unfiltered speckle at each subpixel.
const grainSize=128,grains=new Uint8Array(grainSize*grainSize);
let grainSeed=947;
for(let i=0;i<grains.length;i++){
  grainSeed=(Math.imul(grainSeed,1664525)+1013904223)>>>0;
  grains[i]=grainSeed>>>24;
}
const soilGrain=new T.DataTexture(grains,grainSize,grainSize,T.RedFormat);
soilGrain.wrapS=soilGrain.wrapT=T.RepeatWrapping;soilGrain.generateMipmaps=true;
soilGrain.magFilter=T.LinearFilter;soilGrain.minFilter=T.LinearMipmapLinearFilter;soilGrain.needsUpdate=true;
const earthPaper=new T.MeshLambertMaterial({vertexColors:true});
earthPaper.onBeforeCompile=s=>{
  s.uniforms.soilGrain={value:soilGrain};
  s.vertexShader='varying vec2 sheetPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsheetPos=position.xy;');
  s.fragmentShader='varying vec2 sheetPos; uniform sampler2D soilGrain;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float grain=texture2D(soilGrain,sheetPos*(1.8/128.)).r;
    float seam=sheetPos.y*.09+sheetPos.x*.021+sin(sheetPos.x*.047)*.43+sin(sheetPos.x*.013)*1.17;
    float layer=seam+.18*sin(sheetPos.x*.073+sheetPos.y*.057);
    float aa=clamp(fwidth(layer),.002,.14);
    float fold=fract(layer);
    float vein=(1.-smoothstep(.015,.095,fold))*smoothstep(.05,.8,sin(sheetPos.x*.039+floor(seam)));
    float steps=smoothstep(1./3.-aa,1./3.+aa,fold)+smoothstep(2./3.-aa,2./3.+aa,fold);
    float blend=smoothstep(1.-aa,1.,fold);
    diffuseColor.rgb*=.94+.037*mix(steps,0.,blend)+.14*vein*(1.-blend)+.045*grain;
  `);
};
// Print solid faces at their collision depth. Cut free-standing ink at its
// alpha silhouette. Only outside edges get a thickness, including across tiles.
export function printRoom(root,room,side,theme,stock,front,coreFront,treadDepth,bridgeTiles){
  const bankInks={town:'#987c5d',grassland:'#988264',forest:'#76634f',road:'#ac8967',desert:'#be926d',swamp:'#778475',river:'#9d8a70',graveyard:'#82747c',lava:'#795551',cave:'#8c776d'};
  const bankInk=bankInks[theme]?new T.Color(bankInks[theme]):null;
  const batches=new Map(),edges=[],cells=new Array(room.data.length);
  const {w,h,tiles}=stock,tw=room.tilewidth,th=room.tileheight;
  const town=theme==='town',inside=theme==='house'||theme==='cellar',palace=theme==='palace',great=side.palaceId===7;
  const head=great?71:68,shaft=great?72:69,drape=great?193:208;
  const altar=palace&&!great&&room.data.includes(198)&&room.data.includes(203);
  const natural=!town&&!inside&&!palace,first=room.tilesets[0].firstgid??1;
  const passageTiles=town||inside?townPassages(room).tiles:null;
  for(let i=0;i<cells.length;i++){
    if(side.broken[i]||passageTiles?.has(i)||bridgeTiles?.has(i))continue;
    const raw=side.added?.[i]??side.decor?.[i]??room.data[i],gid=raw&0x1fffffff,id=gid-first,tile=tiles[id];
    if(!tile||!tile.count||gid===room.hazards?.water)continue;
    const solid=Number.isFinite(front[i]);
    if(town&&!solid&&isHouseWall(gid))continue;
    if(inside&&(!solid||[86,230,231,234].includes(gid)))continue;
    const exterior=natural||town||palace;
    const cloud=town?197:195;
    if(exterior&&gid>=cloud&&gid<=cloud+2&&!solid)continue;
    if(natural&&(gid===141||gid===142)&&!solid&&room.backgroundcolor==='#000000')continue;
    if(natural&&!solid&&theme!=='cave'&&(gid===76||gid===77||[132,133,136,139].includes(gid)))continue;
    if((theme==='swamp'||theme==='grassland'||theme==='road')&&!solid&&(gid===130||gid===131))continue;
    if(town&&((gid>=87&&gid<=91)||gid===82||isHouseReturn(gid)||isHouseRoof(gid)||gid===135||
      gid===136&&room.data[i+room.width]===137||gid===137&&room.data[i-room.width]===136))continue;
    if(theme==='river'&&(gid===94||gid===78||gid===138))continue;
    if(palace&&!solid&&(gid===head||gid===shaft||
      !great&&(gid===129||gid===130||
        gid===74&&room.data[i+room.width]===75||gid===75&&room.data[i-room.width]===74||
        altar&&(gid===193||gid===194||gid>=198&&gid<=207))||
      gid===drape&&room.data[i+room.width]===drape+1||gid===drape+1&&room.data[i-room.width]===drape)){
      if(room.backgroundcolor==='#000000')cells[i]={id:67-first,tile:tiles[67-first],kind:'mortar',z:-39};
      continue;
    }
    let kind='cut',z=-12;
    if(solid){
      kind=naturalFace(theme,gid,room)?'earth':palace&&gid>=193?'ink':'stone';z=front[i]+.035;
    }else if(town){z=-21;}
    else if((palace||theme==='cave'||theme==='cellar')&&gid===67){
      kind=theme==='cave'?'earth':'ink';z=-39;
    }else if(inside){kind='ink';z=-38;}
    else if(palace){z=gid>=193?-5:-14;}
    else if(natural&&gid>=195&&gid<=197&&room.backgroundcolor!=='#000000'){z=-30;}
    if((palace&&gid===(great?77:76))||(inside&&(gid===204||theme==='cellar'&&gid===86))||(town&&(gid===129||gid===204)))kind='brick';
    if((palace||theme==='cellar')&&gid===67)kind='mortar';
    const print=kind==='earth'||masonry[kind]?null:cutPrint(theme,gid,side.palaceId);
    if(print)kind='illustration';
    cells[i]={id,tile,kind,z,print,flipX:!!(raw&0x80000000),flipY:!!(raw&0x40000000),diagonal:!!(raw&0x20000000)};
  }
  function filled(px,py,z){
    if(px<0||py<0||px>=room.width*w||py>=room.height*h)return false;
    const cell=cells[Math.floor(py/h)*room.width+Math.floor(px/w)];
    if(!cell||cell.z!==z)return false;
    const u=cell.flipX?w-1-px%w:px%w,v=cell.flipY?h-1-py%h:py%h;
    return cell.print?cell.print.mask[cell.diagonal?u*w+v:v*w+u]:true;
  }
  function edge(x,y,u,v,z){
    const back=z-.7;
    // The lower cut edge of a decoration may meet the next tile's tread.
    // Its buried horizontal face has no visible thickness at that join.
    if(y===v&&y%th===0&&back>=-13.1&&z<=5.1){
      const below=(y/th)*room.width+Math.floor((x+u)/(2*tw));
      if(treadDepth[below])return;
    }
    edges.push(x,-y,z,u,-v,z,u,-v,back,x,-y,z,u,-v,back,x,-y,back);
  }
  for(let i=0;i<cells.length;i++){
    const cell=cells[i];if(!cell)continue;
    const {id,z,kind,tile,print,flipX,flipY,diagonal}=cell,x=i%room.width*tw,y=Math.floor(i/room.width)*th;
    const top=y+treadDepth[i];
    if(!batches.has(kind))batches.set(kind,{positions:[],uvs:[],indices:[],colors:[]});
    const {positions,uvs,indices,colors}=batches.get(kind),k=positions.length/3;
    if(kind==='earth'&&Number.isFinite(front[i])){
      const open=(dx,dy)=>{
        const col=i%room.width+dx,row=Math.floor(i/room.width)+dy;
        return col<0||col>=room.width||row<0||row>=room.height||!Number.isFinite(front[row*room.width+col]);
      };
      const l=open(-1,0),r=open(1,0),t=open(0,-1),b=open(0,1);
      // Clip the printed outer ply at exposed corners only. Each interior
      // edge still meets its neighbour exactly, including one-tile platforms.
      const pts=[],chip=1.5+1.3*(.5+.5*Math.sin(i*2.31));
      function corner(u,v,dx,dy,cut){
        if(cut)pts.push([u+dx*chip,v],[u,v+dy*chip]);
        else pts.push([u,v]);
      }
      corner(x,top,1,1,t&&l);
      if(l&&b)pts.push([x,y+th-chip],[x+chip,y+th]);else pts.push([x,y+th]);
      corner(x+tw,y+th,-1,-1,r&&b);
      if(r&&t)pts.push([x+tw,top+chip],[x+tw-chip,top]);else pts.push([x+tw,top]);
      const pigment=bankInk?new T.Color().fromArray(tile.pigment).lerp(bankInk,.86).toArray():tile.pigment;
      for(const [u,v] of pts){positions.push(u,-v,z);colors.push(...pigment);uvs.push(0,0);}
      for(let j=1;j<pts.length-1;j++)indices.push(k,k+j,k+j+1);
      for(let j=0;j<pts.length;j++){
        const [a,b0]=pts[j],[c,d]=pts[(j+1)%pts.length];
        if((a===c&&((a===x&&!l)||(a===x+tw&&!r)))||(b0===d&&((b0===top&&!t)||(b0===y+th&&!b))))continue;
        const start=positions.length/3;
        positions.push(a,-b0,z,c,-d,z,c,-d,coreFront[i],a,-b0,coreFront[i]);
        for(let v=0;v<4;v++){colors.push(...pigment);uvs.push(0,0);}
        indices.push(start,start+2,start+1,start,start+3,start+2);
      }
      continue;
    }
    positions.push(x,-top,z,x+tw,-top,z,x,-y-th,z,x+tw,-y-th,z);
    for(const [u,v] of [[0,treadDepth[i]/th],[1,treadDepth[i]/th],[0,1],[1,1]]){
      if(masonry[kind])uvs.push((x+u*tw)/100,-(y+v*th)/50);
      else{
        const a=flipX?1-u:u,b=flipY?1-v:v;
        if(print)uvs.push(print.u+(diagonal?b:a)*print.du,1-print.v-(diagonal?a:b)*print.dv);
        else uvs.push(0,0);
      }
    }
    indices.push(k,k+2,k+1,k+1,k+2,k+3);
    if(kind==='earth'||masonry[kind])for(let j=0;j<4;j++)colors.push(...(kind==='mortar'?tile.wallPigment:tile.pigment));
    if(kind!=='cut'&&!print)continue;
    for(let j=0;j<h;j++)for(let a=0;a<w;a++){
      const px=x+a,py=y+j;
      if(py+1<=top)continue;
      const edgeTop=Math.max(top,py);
      if(!filled(px,py,z))continue;
      if(!filled(px-1,py,z))edge(px,edgeTop,px,py+1,z);
      if(!filled(px+1,py,z))edge(px+1,py+1,px+1,edgeTop,z);
      if(!filled(px,py-1,z))edge(px+1,edgeTop,px,edgeTop,z);
      if(!filled(px,py+1,z))edge(px,py+1,px+1,py+1,z);
    }
  }
  function mesh(p,uv,indices,material){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(indices)geo.setIndex(indices);geo.computeVertexNormals();
    const m=new T.Mesh(geo,material);m.receiveShadow=true;root.add(m);return m;
  }
  for(const [kind,b] of batches){
    const face=mesh(b.positions,b.uvs,b.indices,kind==='earth'?earthPaper:kind==='illustration'?cutPrintMaterial:masonry[kind]);
    if(b.colors.length)face.geometry.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
    face.castShadow=kind==='cut'||kind==='illustration';
  }
  if(edges.length)mesh(edges,null,null,edgePaper);
}

export function landscapeDetails(g,room,theme,stock){
  const {data,width,height}=room,town=theme==='town';
  {
    const cloud=town?197:195;
    for(let i=0;i<data.length;i++)if(data[i]===cloud&&!room.solid[i]){
      const x=(i%width)*16,y=-Math.floor(i/width)*16;
      const span=(i%width+1<width&&[cloud+1,cloud+2].includes(data[i+1]))?32:16;
      cottonCloud(g,x,y,span,.5+.5*Math.sin(i*1.73));
    }
  }
  if(theme==='town'||theme==='palace'||theme==='cave')return;
  woodlandPrints(g,room,theme);
  const leaf=id=>id===141||id===142;
  if(room.backgroundcolor==='#000000'&&data.some(leaf)){
    // Follow the canopy height of every original column. Cut one continuous
    // skirt for each connected run, with folded leaves only along its lip.
    for(let top=0;top<height;top++)for(let col=0;col<width;){
      const begins=x=>leaf(data[top*width+x])&&!leaf(data[(top-1)*width+x]);
      if(!begins(col)){col++;continue;}
      const left=col,lower=[];
      while(col<width&&begins(col)){
        let row=top+1;while(row<height&&leaf(data[row*width+col]))row++;
        const bottom=-row*16,x=col*16;
        lower.push([x,bottom+2],[x+4,bottom-.8],[x+10,bottom+2.6],[x+16,bottom+1]);col++;
      }
      const body=[[left*16,-top*16],[col*16,-top*16],...lower.slice().reverse()];
      shape(g,body,'#527235',-16,1);
      shape(g,[...lower.map(([x,y])=>[x,y+5+2*Math.sin(x*.09)]),...lower.slice().reverse()],'#698e46',-14.8,.45);
      crownDetail(g,left*16,lower,room.slot);
      for(let x=left*16+6;x<col*16-5;x+=13+5*Math.cos(x)){
        const y=lower[Math.floor((x-left*16)/16)*4][1]+7+5*Math.sin(x*.14);
        shape(g,[[x-2,y],[x+1,y+3],[x+5,y+4],[x+3,y+1]],'#8ca55e',-14.1,.25);
      }
    }
  }
}

export function palaceArchitecture(g,room,side,stock,bridgeTiles){
  const great=side.palaceId===7,head=great?71:68,shaft=great?72:69,drape=great?193:208;
  architecturalCourses(g,room,side,bridgeTiles);
  if(great){
    const boss=room.actors.find(a=>a.id===34||a.id===35);
    if(boss)finalSanctum(g,boss.x+8,boss.id===35);
  }
  for(let i=0;i<room.data.length;i++){
    const gid=room.data[i],x=i%room.width*16+8,y=-Math.floor(i/room.width)*16;
    if(!great&&gid===198&&room.data[i+1]===203){
      crystalGuardian(g,x+8,y-80,stock.tiles[gid-1].accent);
    }
    if(!great&&gid===74&&room.data[i+room.width]===75)gateEffigy(g,x,y-32,stock.tiles[gid-1].color);
    if(gid===drape&&room.data[i+room.width]===drape+1){
      let end=i;while((end+1)%room.width&&room.data[end+1]===drape&&room.data[end+1+room.width]===drape+1)end++;
      const tile=stock.tiles[gid-1],color=new T.Color(tile.color).lerp(new T.Color(tile.accent),.68);
      const width=(end-i+1)*16;valance(g,x-8,y,width,color.getHex());
      if(width>=80&&side.actors.some(a=>a.boss))battleEmblem(g,x-8,y,width,color.getHex());
      i=end;continue;
    }
    if(gid===head||gid===shaft){
      if(gid===shaft&&[head,shaft].includes(room.data[i-room.width]))continue;
      let height=16;for(let j=i+room.width;room.data[j]===shaft;j+=room.width)height+=16;
      const c=stock.tiles[gid-1].color;
      mesh(g,new T.CylinderGeometry(3,3.8,height,8),c,x,y-height/2,-16);
      box(g,x-1.25,y-height/2,-12.95,.52,height,.33,'#d7cfc1');
      box(g,x,y-height+1.2,-16,8,2.4,6,c);
      if(gid===head){
        box(g,x,y-1.7,-16,12,3.4,8,c);box(g,x,y-4.8,-16,8,2,6,c);
        box(g,x,y-6.6,-16,7,.9,6,'#bdac8c');
        let next=i+1;
        while(next%room.width&&room.data[next]===67)next++;
        if(next%room.width&&room.data[next]===head&&next-i>=3&&next-i<=9)galleryBay(g,x,y,(next-i)*16,side.palaceId);
      }
    }
    if(!great&&(gid===129||gid===130&&room.data[i-room.width]!==129)){
      const height=gid===129&&room.data[i+room.width]===130?32:16;
      const b=group(g,x,y,-29),glass=stock.tiles[gid-1].color;
      shape(b,[[-5,-height+2],[-5,-4],[0,-1],[5,-4],[5,-height+2]],'#625453',0,.65);
      shape(b,[[-3.8,-height+3],[-3.8,-5],[0,-2.4],[3.8,-5],[3.8,-height+3]],side.palaceId===1?'#cb352d':glass,.8,.35);
      box(b,0,-height+2,.8,11,1.2,2,'#938a79');
      for(const sign of [-1,1])box(b,sign*5.45,-height/2,-.3,1.1,height-4,1.8,'#83766c');
      shape(b,[[-1.5,-3],[0,-1],[1.5,-3],[0,-6]],'#c6aa84',1.5,.4);
    }
  }
}
