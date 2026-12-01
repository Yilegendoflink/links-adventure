export const attackWarningTicks=30;
export const attackWarningVersion=2;
const rebonackCycle=88;
const rebonackPhases=[55,72];
const empty=[];

export function rebonackCanFire(actor,tick){
  return tick>=actor.onFootTick+attackWarningTicks&&rebonackPhases.includes(tick%rebonackCycle);
}

export function guardWindupLow(actor,state=actor.state81){
  if(actor.kind==='lizalfos')return state===1?false:state===4?true:undefined;
  if(['moblin_blue','lizalfos_red','stalfos'].includes(actor.kind))return state===1?false:undefined;
  if(state!==1&&state!==3)return;
  if(actor.kind?.startsWith('goriya'))return state===1;
  if(/^(moblin_red$|iron_knuckle|fokka|rebonack_foot)/.test(actor.kind))return state===3;
}

export function beginEnemyWindup(actor,state,ticks){
  actor.state81=state;
  actor.waitTimer=guardWindupLow(actor)===undefined?ticks:Math.max(ticks,attackWarningTicks);
}

export function hasGuardAttack(actor){
  return guardWindupLow(actor)!==undefined||guardWindupLow(actor,actor.state81-1)!==undefined;
}

export function darkLinkHasGuardWindup(actor){
  const attack=actor.attackWindup;
  return Boolean(attack&&(attack.kind===undefined||attack.kind==='slash'));
}

export function restoreAttackWarnings(side){
  if(side.attackWarningVersion===attackWarningVersion)return;
  for(const actor of side.actors){
    if(actor.kind==='dark_link'&&darkLinkHasGuardWindup(actor))actor.attackWindup.releaseAge=actor.age+attackWarningTicks;
    else if(actor.kind==='rebonack'&&actor.stage==='onFoot')actor.onFootTick=side.tick;
    else if(guardWindupLow(actor)!==undefined)actor.waitTimer=attackWarningTicks;
  }
  side.attackWarningVersion=attackWarningVersion;
}

export function attackWarnings(side,actor){
  if(actor.dead||actor.despawned||actor.hidden||actor.invisible||actor.intangible)return empty;
  if(actor.kind==='dark_link'){
    if(!darkLinkHasGuardWindup(actor))return empty;
    const windup=actor.attackWindup,remaining=windup.releaseAge-actor.age;
    if(!(remaining>0&&remaining<=attackWarningTicks))return empty;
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

  const remaining=actor.waitTimer;
  if(!(remaining>0&&remaining<=attackWarningTicks))return empty;
  const low=guardWindupLow(actor);
  return low===undefined?empty:[{low,remaining}];
}
