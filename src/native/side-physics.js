// Positions are bottom-centre anchors in world pixels. A tile is 16 × 16.
// Speeds are pixels per tick at the original NTSC frame rate.
export const movement={ walk:1.5, acceleration:0.16, friction:0.20, jump:4.0,
  highJump:5.5, riseGravity:0.12, gravity:0.25, terminal:4.5 };
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const approach=(v,target,step)=>v<target?Math.min(target,v+step):Math.max(target,v-step);
export function tileAt(room,x,y) {
  const c=Math.floor(x/16),r=Math.floor(y/16);
  if (c<0||r<0||c>=room.width||r>=room.height) return -1;
  return r*room.width+c;
}
export function blocked(room,side,x,y) {
  const i=tileAt(room,x,y);
  return i>=0 && Boolean(side.added?.[i] || room.solid[i]) && !side.broken[i];
}
export function touches(room,side,actor,x,y) {
  const w=actor.halfWidth,h=actor.height;
  for(let ty=Math.floor((y-h+0.01)/16); ty<=Math.floor((y-0.01)/16);ty++){
    for(let tx=Math.floor((x-w+0.01)/16);tx<=Math.floor((x+w-0.01)/16);tx++){
      if(blocked(room,side,tx*16+8,ty*16+8))return true;
    }
  }
  return false;
}
export function advanceBody(room,side,body,gravity=movement.gravity) {
  body.vy=Math.min(movement.terminal,body.vy+gravity);
  const horizontal=body.vx,vertical=body.vy;
  body.wall=false; body.grounded=false;
  const steps=Math.ceil(Math.max(1,Math.abs(horizontal),Math.abs(vertical)));
  for(let i=0;i<steps;i++) {
    const x=body.x+body.vx/steps, y=body.y+body.vy/steps;
    if (!touches(room,side,body,x,body.y)) body.x=x;
    else if (body.vx) { body.wall=true; body.vx=0; }
    if (!touches(room,side,body,body.x,y)) body.y=y;
    else if (body.vy) {
      if (body.vy>0) { body.grounded=true; body.y=Math.round(body.y); }
      body.vy=0;
    }
  }
  if(!body.grounded && vertical>=0) body.grounded=touches(room,side,body,body.x,body.y+0.8);
}
export function groundBelow(room,side,x,start=0) {
  for(let row=Math.max(0,Math.floor(start/16));row<room.height;row++) {
    if(blocked(room,side,x,row*16+8))return row*16;
  }
  return room.heightPx;
}
export function spawnFeet(room,side,x,suggestedY) {
  // Ignore ceiling slabs and choose a floor with enough standing clearance.
  const floors=[];
  for(let i=1;i<room.height;i++){
    const y=i*16;
    if(blocked(room,side,x,y+1) && !blocked(room,side,x,y-1) && !blocked(room,side,x,y-22))floors.push(y);
  }
  return floors.sort((a,b)=>Math.abs(a-suggestedY)-Math.abs(b-suggestedY))[0] ?? suggestedY;
}
export function overlap(a,b) {
  return Math.abs(a.x-b.x)<a.halfWidth+b.halfWidth && a.y>b.y-b.height && b.y>a.y-a.height;
}
