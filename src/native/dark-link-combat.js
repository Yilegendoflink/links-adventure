import {attackWarningTicks,darkLinkHasGuardWindup} from './attack-cues.js';
import {linkPose} from './link-poses.js';
import {clamp} from './side-physics.js';
import {
  getNesY,nesFaceLink,nesGravity,nesMoveX,nesProbeTiles,nesRand,nesSnapFloor,
  nesSpawnSwordStrike,setNesY,toInt8
} from './enemies/shared.js';

const shieldCastTicks=42;
const spinTicks=180;
const spinRecoveryTicks=90;
const volleyGap=8;
const volleyRange=64;
const spinChanceByte=Math.round(.30*256);
export const darkLinkSpecialWarningTicks=18;

export function darkLinkSpinArea(actor){
  if(actor?.kind!=='dark_link'||actor.stance!=='spin'||actor.dead||actor.hidden||
     actor.invisible||actor.intangible||actor.despawned)return null;
  return {x:actor.x,y:actor.y-16.5,radiusX:40,radiusY:10.5};
}

export function darkLinkSpinHits(area,target){
  const dx=Math.max(0,Math.abs(target.x-area.x)-target.halfWidth);
  const dy=Math.max(0,target.y-target.height-area.y,area.y-target.y);
  return (dx/area.radiusX)**2+(dy/area.radiusY)**2<=1;
}

function activateShield(e,events){
  if(e.hp>4||e.hp<=0||e.shieldSince!==undefined)return;
  const committed=darkLinkHasGuardWindup(e);
  if(!committed)delete e.attackWindup;
  delete e.specialAttack;
  e.shieldSince=e.age;
  if(!committed){
    e.stance='ward';e.frame=linkPose.liftPalace;
    e.vx=e.vx16=0;
  }
  events?.push({type:'sound',name:'magic'});
}

export function hitDarkLink(e,events){
  e.hit=56;
  activateShield(e,events);
  if(e.stance==='ward'||e.specialAttack||darkLinkHasGuardWindup(e))return;
  delete e.attackWindup;
  e.stance='recoil';
  e.vy16=-0x30;
  e.vx16=-e.facing*0x10;
  e.vx=e.vx16/16;
  e.vy=e.vy16/16;
}

function move(e,side,room){
  nesProbeTiles(e,room,side);
  if(!(e.nesFlags&3))nesMoveX(e);
  nesGravity(e);
  if(e.nesFlags&4)nesSnapFloor(e);
}

function windup(e,kind){
  e.stance='windup';
  const ticks=kind==='slash'?attackWarningTicks:darkLinkSpecialWarningTicks;
  e.attackWindup={kind,releaseAge:e.age+ticks,low:e.armorLow,facing:e.facing};
}

function stepSpecial(e,side,room,rand){
  const attack=e.specialAttack,t=e.age-attack.startAge;
  const spin=attack.kind==='spin';
  if(t>=(spin?spinTicks+spinRecoveryTicks:volleyGap*2+1)){
    delete e.specialAttack;
    e.stance='advance';
    e.decision=e.age+18+(rand&7);
    return false;
  }
  e.vx=e.vx16=0;
  if(spin&&t>=spinTicks){
    e.stance='spinRecover';e.frame=linkPose.hurt;e.facing=attack.facing;
    move(e,side,room);
    return true;
  }
  e.stance=attack.kind;
  e.frame=spin||t%volleyGap<4?linkPose.stab:linkPose.windup;
  e.facing=spin&&(t&4)?-attack.facing:attack.facing;
  if(!spin&&t%volleyGap===0){
    const d=attack.facing;
    const wave=nesSpawnSwordStrike(side,e,'dark_link_wave',d*0x32,d*12,false);
    if(wave){wave.halfWidth=8;wave.height=6;}
  }
  move(e,side,room);
  return true;
}

export function stepDarkLink(e,side,room,rand,events){
  const h=side.hero,t=e.age;
  if(e.stage==='appear'){
    e.hidden=t<30;e.stance='rise';e.frame=0;
    if(t===30){e.vy16=-4;e.vx16=0x13;}
    if(t>30){
      nesMoveX(e);nesGravity(e);
      if(getNesY(e)>=0xa0){setNesY(e,0xa0);e.vy16=0;e.stage='duel';}
    }
    return;
  }

  activateShield(e,events);
  const shielded=e.shieldSince!==undefined;
  const committed=darkLinkHasGuardWindup(e);
  if(shielded&&t-e.shieldSince<shieldCastTicks&&!committed){
    e.stance='ward';e.frame=linkPose.liftPalace;
    move(e,side,room);
    return;
  }
  if(e.specialAttack&&stepSpecial(e,side,room,rand))return;
  if(e.hit>20&&!committed){
    delete e.attackWindup;
    e.stance='recoil';
    e.vx*=.91;e.vx16=Math.round(e.vx*16);
    move(e,side,room);
    return;
  }

  const {dirIdx,dxByte}=nesFaceLink(e,side);
  const absDx=Math.abs(toInt8(dxByte));
  const pending=e.attackWindup;
  if(pending){
    if(t>=pending.releaseAge){
      delete e.attackWindup;
      if(pending.kind==='spin'||pending.kind==='volley'){
        e.specialAttack={kind:pending.kind,startAge:t,facing:pending.facing};
        stepSpecial(e,side,room,rand);
        return;
      }
      e.armorLow=pending.low;
      e.stance='stab';e.decision=t+10+(rand&15);
      nesSpawnSwordStrike(side,e,'slash',[0x1a,-0x1a][dirIdx],[10,-10][dirIdx],e.armorLow);
    }
  }else if(!e.decision||t>=e.decision){
    e.decision=t+10+(rand&15);
    e.armorLow=Boolean(nesRand(side,e,1)&1);
    if(shielded&&Math.abs(h.x-e.x)>=volleyRange){
      windup(e,'volley');
    }else{
      e.stance=absDx<0x27?(nesRand(side,e,2)&1?'guard':'stab'):'advance';
      if(h.vy<0&&e.grounded&&(nesRand(side,e,1)&3)){
        e.stance='dodge';e.vy16=-0x3c;
      }
      if(h.attack&&absDx<0x2a&&!(rand&3))e.stance='stab';
      if(e.stance==='stab')windup(e,shielded&&nesRand(side,e,3)<spinChanceByte?'spin':'slash');
    }
  }
  const specialWarning=e.attackWindup?.kind==='volley'||e.attackWindup?.kind==='spin';
  if(specialWarning)e.facing=e.attackWindup.facing;
  e.vx16=specialWarning?0:absDx>0x19?[20,-20][dirIdx]:e.stance==='stab'?[10,-10][dirIdx]:[-6,6][dirIdx];
  e.vx=e.vx16/16;
  e.frame=e.stance==='stab'?5:!e.grounded?(e.vy<0?6:2):e.armorLow?6:Math.floor(t/7)%3;
  move(e,side,room);
  e.x=clamp(e.x,side.cameraX+15,Math.min(room.widthPx-15,side.cameraX+241));
}
