export const doorOpeningTicks=60;
const lockRest=.72,lockFadeEnd=1.5;

export function doorProgress(side,door){
  if(door.dead){
    if(door.openedAt===undefined)return lockFadeEnd;
    return Math.min(lockFadeEnd,1+(side.tick-door.openedAt)/doorOpeningTicks);
  }
  return side.doorOpening?.key===door.key?side.doorOpening.ticks/doorOpeningTicks:0;
}

const ramp=(t,start,end)=>Math.max(0,Math.min(1,(t-start)/(end-start)));

export function doorPanelRise(t){
  const p=ramp(t,.23,.93);
  return 49*(p*p*(3-2*p));
}

export function doorLockPose(t){
  const fall=ramp(t,.04,.48),bounce=ramp(t,.48,lockRest),fade=ramp(t,lockRest,lockFadeEnd);
  const rebound=4*bounce*(1-bounce)*2.5;
  return {x:3.8*fall,y:24-17.9*fall*fall+rebound,z:2.3*fall,angle:-.48*fall+.18*rebound,
    opacity:1-fade*fade*(3-2*fade)};
}

export const doorChains=[-1,1].flatMap(sign=>[false,true].map(top=>{
  const x=sign*8.65,y=top?44:4,z=6;
  const dx=sign*3.6-x,dy=(top?25.9:21.1)-y;
  const length=Math.hypot(dx,dy);
  return {x,y,z,sign,top,length,count:Math.ceil(length/2.12),angle:Math.atan2(dx,-dy)};
}));

export function doorChainLink(run,j,t){
  const start=run.top ? .085 : .035;
  const fall=ramp(t,start+(run.sign>0 ? .025 : 0),start+.55);
  const swing=1-(1-fall)*(1-fall);
  const rest=run.top?run.sign*.11:-run.sign*Math.PI*2;
  const angle=run.angle+(rest-run.angle)*swing+run.sign*Math.sin(fall*2*Math.PI)*fall*(1-fall)*.64;
  const f=(j+.44)/run.count,span=f*run.length;
  const down=Math.cos(angle)*span;
  const slack=Math.max(0,down-run.y+.86);
  return {
    x:run.x+Math.sin(angle)*(span-slack)+run.sign*slack,
    y:Math.max(.86,run.y-down),
    z:run.z+f*(2-.9*swing),
    angle:slack>0?-run.sign*Math.PI/2:angle-Math.PI
  };
}

