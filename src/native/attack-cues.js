export const attackWarningTicks=18;
const rebonackCycle=88;
const rebonackPhases=[55,72];
const empty=[];

export function rebonackCanFire(actor,tick){
  return tick>=actor.onFootTick+attackWarningTicks&&rebonackPhases.includes(tick%rebonackCycle);
}

export function attackWarnings(side,actor){
  if(actor.dead||actor.despawned||actor.hidden||actor.invisible||actor.intangible)return empty;
  if(actor.kind==='dark_link'){
    const windup=actor.attackWindup;
    if(windup?.kind==='spin'||windup?.kind==='volley')return empty;
    const remaining=windup?.releaseAge-actor.age;
    if(actor.hit>20||!(remaining>0&&remaining<=attackWarningTicks))return empty;
    return [{low:windup.low,remaining}];
  }
  if(actor.kind==='rebonack'){
    if(actor.stage!=='onFoot'||actor.onFootTick===undefined)return empty;
    const cues=[];
    for(const phase of rebonackPhases){
      const remaining=(phase-side.tick%rebonackCycle+rebonackCycle)%rebonackCycle;
      const release=side.tick+remaining;
      if(remaining>0&&remaining<=attackWarningTicks&&rebonackCanFire(actor,release)){
        cues.push({low:Boolean(release&0x40),remaining});
      }
    }
    return cues;
  }

  const remaining=actor.waitTimer,st=actor.state81;
  if(!(remaining>0&&remaining<=attackWarningTicks))return empty;
  if(actor.kind==='lizalfos'&&(st===1||st===4))return [{low:st===4,remaining}];
  if(st!==1&&st!==3)return empty;
  if(actor.kind.startsWith('goriya'))return [{low:st===1,remaining}];
  if(/^(moblin_red$|iron_knuckle|fokka|rebonack_foot)/.test(actor.kind))return [{low:st===3,remaining}];
  return empty;
}
