const layouts=new WeakMap();
export const stoneHeight=11;
const fall=t=>.42*t+.19*t*t;

export function stoneBridgeLayout(room,side){
  if(side?.palaceId!==1||(side.slot!==9&&side.slot!==38))return null;
  if(layouts.has(room))return layouts.get(room);
  const tile=room.hazards?.crumbling,liquid=room.hazards?.water;
  const tiles=new Map();
  let lavaY;
  if(tile>1&&liquid>1)for(let i=0;i<room.data.length;i++){
    if(room.data[i]!==tile||!room.solid[i])continue;
    let below=i+room.width;
    while(below<room.data.length&&room.data[below]!==liquid)below+=room.width;
    if(below>=room.data.length)continue;
    lavaY=Math.floor(below/room.width)*room.tileheight;
    const y=Math.floor(i/room.width)*room.tileheight;
    const distance=lavaY-y-stoneHeight;
    const splashAt=(-.42+Math.sqrt(.42**2+.76*Math.max(0,distance)))/.38;
    tiles.set(i,{x:(i%room.width+.5)*room.tilewidth,y,splashAt});
  }
  const layout=tiles.size?{tiles,lavaY}:null;
  layouts.set(room,layout);
  return layout;
}

export function bridgeStonePose(side,index,stone,lavaY){
  const broken=side.broken[index];
  if(!broken)return {y:stone.y,angle:0,visible:true,splash:-1};
  if(typeof broken!=='number')return null;
  const age=Math.max(0,side.tick-broken);
  const y=stone.y+fall(age),splash=age-stone.splashAt;
  // The clipped upper corners may still be above the lava after impact.
  const visible=y<lavaY+5;
  return visible||splash<14?{y,angle:(index&1?1:-1)*Math.min(age*.012,.27),visible,splash}:null;
}
