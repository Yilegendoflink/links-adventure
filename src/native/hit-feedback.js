import {clamp} from './side-physics.js';

// Presentation follows the simulation clock, but is never written to a save.
const byRoom = new WeakMap();
const byTarget = new WeakMap();
const hitstopByRoom = new WeakMap();
const kickByRoom = new WeakMap();
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const burstTicks = 16;
const defeatsByRoom = new WeakMap();
function addHitstop(side, frames) {
  if (!side || reducedMotion?.matches) return;
  hitstopByRoom.set(side, Math.max(hitstopByRoom.get(side) ?? 0, frames));
}
export function consumeHitstop(side) {
  const left = hitstopByRoom.get(side) ?? 0;
  if (left <= 0) return false;
  hitstopByRoom.set(side, left - 1);
  return true;
}
function recordKick(side, direction, strength, duration) {
  if (!side || reducedMotion?.matches) return;
  kickByRoom.set(side, { tick: side.tick, direction: direction || 1, strength, duration });
}
export function roomDefeats(side){
  return defeatsByRoom.get(side) ?? empty;
}
export function recordDefeat(side,target){
  if(target.boss){
    target.defeatTick=side.tick;
    addHitstop(side,7);
    recordKick(side,byTarget.get(target)?.direction??1,3.8,14);
  }
  if(side.dark||target.hidden||target.invisible||target.despawned)return;
  const recent=roomDefeats(side).filter(d=>side.tick-d.tick<d.duration);
  const centerY=target.kind==='geldarm'?target.y-(target.extension??64)*.55:target.y-target.height*.5;
  recent.push({
    actor:{...target}, x:target.x, y:centerY, tick:side.tick,
    direction:byTarget.get(target)?.direction??(Math.sign(target.x-side.hero.x)||1),
    duration:target.boss?42:30, quiet:Boolean(reducedMotion?.matches)
  });
  defeatsByRoom.set(side,recent);
}

function recordBurst(side, burst) {
  const recent = (byRoom.get(side) ?? []).filter(previous => side.tick - previous.tick < burstTicks);
  recent.push(burst);
  byRoom.set(side, recent);
}

export function recordHit(side, target, direction, contactY) {
  const hero = target === side.hero;
  const height = target.height;
  const hit = {
    tick: side.tick, hero, direction,
    x: target.x - direction * target.halfWidth * 0.65,
    y: Math.max(target.y - height, Math.min(target.y - 2, contactY ?? target.y - height * 0.55)),
    duration: hero ? target.invincible : target.hit
  };
  recordBurst(side, hit);
  byTarget.set(target, hit);
  if (hero) {
    recordKick(side, direction, 2.8, 11);
  } else {
    addHitstop(side, target.boss ? 3 : 2);
    recordKick(side, direction, target.boss ? 2.1 : 1.5, 8);
  }
}

export function recordShieldBlock(side, shield, attack) {
  addHitstop(side, 2);
  recordKick(side, -(side.hero.facing || 1), 1.4, 7);
  recordBurst(side, {
    tick: side.tick, shield: true, direction: side.hero.facing,
    x: clamp(attack.x, shield.x - shield.halfWidth, shield.x + shield.halfWidth),
    y: clamp(attack.y - attack.height / 2, shield.y - shield.height, shield.y)
  });
}

const empty = [];
export function roomHits(side) {
  return byRoom.get(side) ?? empty;
}

export function hitAppearance(side, target) {
  const hit = byTarget.get(target);
  if (!hit) return;
  const age = side.tick - hit.tick;
  if (age < 0 || age >= hit.duration) return;
  const reduced = reducedMotion?.matches;
  return {
    white: age < 4 || (!reduced && (age < 14 ? age >= 8 && age < 11 : age % 16 < 3)),
    offset: reduced || age >= 8 ? 0 : hit.direction * 2.4 * Math.cos(age * 1.35) * (1 - age / 8)
  };
}

export function cameraKick(side) {
  if (!side || reducedMotion?.matches) return 0;
  const kick = kickByRoom.get(side);
  if (kick) {
    const age = side.tick - kick.tick;
    if (age >= 0 && age < kick.duration) {
      return kick.direction * kick.strength * Math.cos(age * 1.08) * (1 - age / kick.duration) ** 2;
    }
  }
  const hit = byTarget.get(side?.hero);
  if (!hit) return 0;
  const age = side.tick - hit.tick;
  return age >= 0 && age < 11 ? hit.direction * 2.8 * Math.cos(age * 1.08) * (1 - age / 11) ** 2 : 0;
}
