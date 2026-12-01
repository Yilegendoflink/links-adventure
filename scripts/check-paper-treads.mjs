// Run against an instantiated paper room. Unlike image diffs with reversed
// draw order, this also finds competing triangles inside one merged draw.
import {Matrix4, Vector3} from 'three';

const xOffsets=[.291,.713];
const depths=[-12.13,-7.47,-2.41,.87,3.73,4.91];

export function checkTreads(room,root,side){
  const covers=new Map(),conflicts=new Map();
  let samples=0;
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),instance=new Matrix4();
  root.updateWorldMatrix(true,true);
  const solid=i=>!side.broken[i]&&(room.solid[i]||side.added[i]);
  function checkMesh(mesh,matrix){
    const geo=mesh.geometry,pos=geo.attributes.position,index=geo.index;
    if(!pos||mesh.material.transparent)return;
    const label=mesh.material.color?.getHexString()??mesh.material.type;
    const count=index?.count??pos.count;
    for(let t=0;t<count;t+=3){
      a.fromBufferAttribute(pos,index?index.getX(t):t).applyMatrix4(matrix);
      const row=Math.round(-a.y/16);
      if(row<1||row>=room.height||Math.abs(a.y+row*16)>.001)continue;
      b.fromBufferAttribute(pos,index?index.getX(t+1):t+1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos,index?index.getX(t+2):t+2).applyMatrix4(matrix);
      if(Math.max(Math.abs(b.y-a.y),Math.abs(c.y-a.y))>.001)continue;
      const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,area=bx*cz-bz*cx;
      if(area>=-.00001)continue; // upward-facing surface, not a flush underside
      const min=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)/16));
      const max=Math.min(room.width-1,Math.floor(Math.max(a.x,b.x,c.x)/16));
      for(let col=min;col<=max;col++){
        const cell=row*room.width+col;
        if(!solid(cell)||solid(cell-room.width))continue;
        for(const [i,off] of xOffsets.entries())for(const [j,z] of depths.entries()){
          const x=(col+off)*16,dx=x-a.x,dz=z-a.z;
          const u=(dx*cz-dz*cx)/area,v=(bx*dz-bz*dx)/area;
          if(u<=.000001||v<=.000001||u+v>=.999999)continue;
          const key=(cell*xOffsets.length+i)*depths.length+j;
          if(!covers.has(key)){covers.set(key,label);samples++;continue;}
          const pair=[covers.get(key),label].sort().join('/');
          const hit=conflicts.get(pair)??{pair,count:0,x:+x.toFixed(2),y:a.y,z};
          hit.count++;conflicts.set(pair,hit);
        }
      }
    }
  }
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    if(!mesh.isInstancedMesh)checkMesh(mesh,mesh.matrixWorld);
    else for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,instance);instance.premultiply(mesh.matrixWorld);checkMesh(mesh,instance);
    }
  });
  return {samples,conflicts:[...conflicts.values()]};
}

// With Vite running, a browser console on the game's origin can run:
// await (await import('/scripts/check-paper-treads.mjs')).auditPaperTreads()
export async function auditPaperTreads(){
  const [{ArtLibrary},{Adventure},{CampaignStage}]=await Promise.all([
    import('../src/native/art.js'),import('../src/native/adventure.js'),import('../src/paper/campaign-stage.js')
  ]);
  const library=new ArtLibrary();await library.load();
  const host=document.createElement('div'),canvas=document.createElement('canvas');
  host.style.cssText='position:fixed;left:-10000px;top:0;width:210px;height:128px';
  canvas.style.cssText='width:100%;height:100%';host.append(canvas);document.body.append(host);
  let stage;
  try{
    stage=new CampaignStage(canvas,library);
    const game=new Adventure(library,stage,{play(){},sfx(){}},()=>{});
    // Use the normal room loader and the same lit renderer. Keep the canvas
    // small and skip combat GPU warm-up while visiting the entire catalogue.
    game.draw=()=>stage.draw(game.state,game.state.mode==='world'?library.maps[game.state.travel.region]:game.room,
      {width:210,height:128});
    await game.prepareStage(stage);await game.start();game.state.profile.inventory.candle=true;
    const visited=new Set(),failures=[];let samples=0;
    for(const key of Object.keys(library.catalog.rooms)){
      if(key.startsWith('palaces-')||key==='great-palace')continue;
      const id=Number(key.match(/^palace-(\d+)$/)?.[1]??0);
      const group=id===7?'great-palace':id?[1,2,5].includes(id)?'palaces-1-2-5':'palaces-3-4-6':key;
      game.state.travel.region=library.maps[group]?group:(id>=4||group==='east-towns'?'east-hyrule':'west-hyrule');
      for(const [slot,file] of library.catalog.rooms[key].entries()){
        if(!file||visited.has(file))continue;
        visited.add(file);
        await game.enter({group,slot,palaceId:id,townId:group==='east-towns'?5:group==='towns'?1:0,page:0,
          areaSlot:slot===0&&group==='west-hyrule'?0:-1});
        const result=checkTreads(game.room,stage.hall.visible?stage.hall:stage.roomGroup,game.state.side);
        samples+=result.samples;
        if(result.conflicts.length)failures.push({file,conflicts:result.conflicts});
        const gl=stage.renderer.getContext();
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL failure in '+file);
        if(slot%8===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    const expected=new Set(Object.values(library.catalog.rooms).flat().filter(Boolean));
    if(visited.size!==expected.size)throw Error('Room audit missed catalogue entries');
    if(failures.length)throw Object.assign(Error('Overlapping treads in '+failures.length+' rooms'),{failures});
    return {rooms:visited.size,samples,overlaps:0};
  }finally{
    stage?.resize.disconnect();
    stage?.renderer.dispose();stage?.renderer.forceContextLoss();
    host.remove();
  }
}
