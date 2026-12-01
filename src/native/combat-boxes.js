import boxes from './enemy-boxes.json' with {type:'json'};

// The NES collision test at $E9F9 includes both endpoints.
function rect(x,y,w,h){return {x:x+w/2,y:y+h,halfWidth:w/2,height:h};}
export function intersects(a,b){
  return Math.abs(a.x-b.x)<=a.halfWidth+b.halfWidth&&a.y>=b.y-b.height&&b.y>=a.y-a.height;
}
export function bladeBounds(hero){
  const pose=hero.strike==='up'?8:hero.strike==='down'?9:hero.attackLow?7:5;
  const [dx,dy,w,h]=boxes.sword[hero.facing<0?'left':'right'][pose];
  return rect(hero.x+dx,hero.y+dy,w,h);
}
export function linkBounds(hero){
  // $E975, relative to the foot-centred Link sheet ($CC+16, $29+32).
  return rect(hero.x-7,hero.y-32+(hero.crouch?4:0),13,hero.crouch?25:29);
}
export function enemyPose(e,table,palaceId){
  const entry=boxes.body['palace-'+palaceId]?.[e.id]??boxes.body[table][e.id];
  const poses=entry?.[e.facing<0?'left':'right'];
  return poses?.[Math.abs(e.frame??0)%poses.length];
}
export function enemyBounds(e,table,palaceId){
  if(e.kind==='geldarm')return rect(e.x-4,e.y-e.height,8,8);
  const pose=enemyPose(e,table,palaceId);
  if(!pose||e.drawHero||e.behavior==='helmet')return e;
  const [dx,dy,w,h]=pose;
  return rect(e.x+dx,e.y+dy,w,h);
}
export function spearBounds(e){
  const [dx,dy,w,h]=boxes.spear[e.facing<0?'left':'right'][e.frame&3];
  return rect(e.x+dx,e.y+dy,w,h);
}
export function shieldBounds(h){
  // $E9D8 builds a different rectangle from the one used to strike an enemy.
  return rect(h.x+(h.facing<0?-9:6),h.y-32+(h.crouch?17:2),5,12);
}
export function meleeStrike(a){
  if(a.dead||a.despawned||a.hidden||a.invisible||a.intangible||!a.state81)return null;
  const st=a.state81,d=a.facing<0?-1:1;
  if((a.kind==='moblin_red'&&(st===2||st===4))||(a.kind==='moblin_blue'&&st===2)){
    return {kind:'spear',x:a.x+d*16,y:a.y-(st===4?10:20),halfWidth:8,height:4,unblockable:false};
  }
  if(a.kind==='daira'&&st===2&&!a.hit){
    return {kind:'axe',x:a.x+d*12,y:a.y-16,halfWidth:7,height:10,unblockable:true};
  }
  if((/^(iron_knuckle|fokka|rebonack_foot)/.test(a.kind)||(a.kind==='rebonack'&&a.stage==='onFoot'))&&(st===2||st===4)){
    return {kind:'sword',x:a.x+d*13,y:a.y-(st===4?10:20),halfWidth:7,height:4,unblockable:false};
  }
  if(a.kind==='stalfos'&&st===2){
    return {kind:'sword',x:a.x+d*12,y:a.y-16,halfWidth:7,height:6,unblockable:false};
  }
  if((a.kind==='lizalfos'&&(st===2||st===5))||(a.kind==='lizalfos_red'&&st===2)){
    return {kind:'mace',x:a.x+d*13,y:a.y-(st===5?10:20),halfWidth:7,height:6,unblockable:false};
  }
  if(a.kind==='horsehead'&&st===2&&!a.hit){
    return {kind:'club',x:a.x+d*18,y:a.y-20,halfWidth:9,height:10,unblockable:true};
  }
  return null;
}
