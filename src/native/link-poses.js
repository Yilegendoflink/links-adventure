export const linkPose = {
  walk: [0,1,2], idle:3, windup:4, stab:5, duck:6, duckStab:7,
  upStab:8, downStab:9, hurt:10, lift:11, liftField:12, liftTown:13, liftPalace:14
};

// PRG0 $9478–$9482. A standing slash winds up, extends, returns to idle,
// then leans back. The last phase can be interrupted by movement or a new slash.
export function attackPose(hero) {
  if(hero.strike==='up')return linkPose.upStab;
  if(hero.strike==='down')return linkPose.downStab;
  if(hero.attackLow??hero.crouch)return hero.attack>6?linkPose.duckStab:linkPose.duck;
  if(hero.attack>44)return linkPose.windup;
  if(hero.attack>38)return linkPose.stab;
  if(hero.attack>32)return linkPose.idle;
  return linkPose.windup;
}
export function bodyPose(h){
  if(h.recoil>0)return linkPose.hurt;
  if(h.attack>0)return attackPose(h);
  if(!h.grounded)return h.vy<0?linkPose.duck:linkPose.walk[2];
  if(h.crouch)return linkPose.duck;
  return Math.abs(h.vx)>0.18?linkPose.walk[Math.floor(h.walkCycle)%3]:linkPose.idle;
}
export function hasBlade(pose){
  return [linkPose.stab,linkPose.duckStab,linkPose.upStab,linkPose.downStab].includes(pose);
}
export function atlasPose(sheet,pose,facing){
  return pose+sheet.directions[facing<0?'left':'right'];
}
