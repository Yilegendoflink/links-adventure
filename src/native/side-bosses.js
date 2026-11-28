import { clamp } from './side-physics.js';
import {attackWarningTicks,rebonackCanFire} from './attack-cues.js';
import {
  getNesY,
  nesFaceLink,
  nesGravity,
  nesMoveX,
  nesMoveY,
  nesProbeTiles,
  nesRand,
  nesSnapFloor,
  nesSpawnShot,
  nesSpawnSwordStrike,
  setNesY,
  toInt8,
  u8,
} from './enemies/shared.js';

// Boss behaviour ported from PRG4 $981D/$AE7B/$AFBC/$B11F/$B23F/$B4AD/$BAC3/$BB5F/$BCEF
// and PRG5 $97C6/$A359.
export function initializeBoss(e) {
  if (!e.boss) return;
  if (e.kind === 'dark_link') {
    e.hp = e.maxHp = 8;
    e.height = 28;
    e.halfWidth = 7;
    e.drawHero = true;
    e.hidden = true;
    e.stage = 'appear';
    e.appearPhase = 0;
  } else if (e.kind === 'helmethead') {
    e.hp = e.maxHp = 48;
    e.helmets = 2;
    e.feetOffset = 32;
  } else if (e.kind === 'gooma') {
    e.hp = e.maxHp = 144;
  } else if (e.kind === 'rebonack') {
    e.stage = 'mounted';
    e.hp = e.maxHp = 72;
    e.mountedHp = 72;
    e.vx16 = 0;
  } else if (e.kind === 'thunderbird') {
    e.baseY = e.y;
    e.vulnerable = false;
    e.vy16 = 8;
  } else if (e.kind === 'barba') {
    e.homeY = e.y;
    e.pit = 0;
    e.pitState = 0;
    setNesY(e, 0xf0);
    e.hidden = true;
  } else if (e.kind === 'carock') {
    e.warp = 0;
    e.af = 0;
  }
  e.stance = 'idle';
}

export function bossDamage(e, side, kind, box) {
  if (!e.boss) return true;
  const h = side.hero;
  if (e.kind === 'carock') return kind === 'reflection';
  if (e.kind === 'thunderbird' && !e.vulnerable) return false;
  if (e.kind === 'dark_link') {
    if (e.stage === 'appear' || e.stance === 'dodge') return false;
    return !(e.stance === 'guard' && e.facing !== h.facing && e.armorLow === h.crouch && h.strike === 'forward');
  }
  if (e.kind === 'rebonack' && e.stage === 'mounted') {
    return h.strike === 'down' || (box && box.y < e.y - 17);
  }
  if (e.kind === 'rebonack' && e.stage === 'onFoot') {
    return !(e.facing !== h.facing && e.stance === 'guard' && e.armorLow === h.crouch);
  }
  if (['horsehead', 'helmethead', 'thunderbird', 'barba'].includes(e.kind)) {
    if (!box) return false;
    const top = e.y - e.height;
    return box.y > top - 4 && box.y - box.height < top + (e.kind === 'barba' ? 20 : 18);
  }
  return true;
}

export function bossHit(e, side) {
  if (e.kind === 'rebonack' && e.stage === 'mounted' && e.hp <= 0x24) {
    // PRG4 $B009: knocked off horse when HP drops below $24 (36).
    e.stage = 'onFoot';
    e.onFootTick = side.tick;
    e.id = 10;
    e.hp = e.maxHp = 24;
    e.height = 30;
    e.halfWidth = 7;
    e.feetOffset = 30;
    e.hit = 35;
    e.armorLow = false;
    e.vy16 = -0x30;
    e.vx16 = e.facing * 16;
    e.stance = 'guard';
  }
  if (e.kind === 'helmethead' && e.helmets > 0 && !(e.helmetCool > 0)) {
    e.helmetCool = 0x10;
    const n = e.helmets--;
    const vx16 = e.facing === 1 ? -16 : 16;
    side.actors.push({
      ...e,
      key: e.key + ':helm' + n,
      id: 34,
      kind: 'floating_helmet',
      boss: false,
      behavior: 'helmet',
      parentKey: e.key,
      x: e.x,
      y: e.y - e.height + 14,
      height: 16,
      halfWidth: 8,
      feetOffset: 16,
      hp: 255,
      maxHp: 255,
      age: 0,
      hit: 0,
      vx16,
      vy16: -0x30,
      waitTimer: 0,
      af: 0,
      state81: n,
      experience: 0,
      generated: true,
      hidden: false,
      phase: n,
    });
  }
  if (e.kind === 'dark_link') {
    delete e.attackWindup;
    e.hit = 56;
    e.stance = 'recoil';
    e.vy16 = -0x30;
    e.vx16 = -e.facing * 0x10;
    e.vx = e.vx16 / 16;
    e.vy = e.vy16 / 16;
  }
}

function stepKnightWalk(e, side, room, launch, rand, reachFar = 0x60, reachMid = 0x20, isGooma = false) {
  const { dirIdx, dxByte } = nesFaceLink(e, side);
  const absDx = (() => {
    const s = toInt8(dxByte);
    return s < 0 ? (~s & 0xff) : s;
  })();

  if ((side.tick & 0x1f) === 0 && (isGooma || !e.state81)) {
    e.facing = dirIdx === 0 ? 1 : -1;
  }

  let vx16 = 0;
  if (e.af & 0x7f) {
    const targetDir = e.facing === 1 ? 0 : 1;
    if (dirIdx === targetDir) {
      const retreat = (e.af & 0x80) !== 0;
      vx16 = retreat ? [-8, 8][dirIdx] : [8, -8][dirIdx];
      if (side.tick & 1) e.af = (e.af - 1) & 0xff;
    }
  }
  e.vx16 = vx16;

  if (absDx >= reachFar) {
    e.af = (e.af & 0x80) | 0x10;
  } else if (absDx >= reachMid) {
    if ((side.tick & 0x3f) === 0 && (rand & 3) !== 0) {
      e.af = (e.af & 0x80) | 0x10;
    }
  } else {
    if (!e.state81 && !(isGooma && (e.waitTimer ?? 0) > 0) && (rand & 7) === 0) {
      const dir = dirIdx === 0 ? 1 : -1;
      if (dir === e.facing || isGooma) {
        e.state81 = 1;
        e.waitTimer = isGooma ? 0x2f : 0x0f;
        if (isGooma) {
          launch(side, 'enemy', 'chain', e.x, e.y - 18, 0, 0, e.vulnerability & 7);
          const ball = side.shots.at(-1);
          if (ball) {
            ball.anchor = e.key;
            ball.halfWidth = 6;
            ball.height = 11;
          }
        }
      }
    }
    if ((e.af & 0x7f) === 0 && (rand & 7) === 0) {
      e.af = ((e.af & 0x80) | 0x10) ^ (rand & 0x80);
    }
  }

  if (e.recoil16) {
    let r = toInt8(e.recoil16);
    if (r > 0) r--;
    else r++;
    e.recoil16 = r;
    e.vx16 = r;
  }
  nesProbeTiles(e, room, side);
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  nesGravity(e);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
}

export function stepBoss(e, side, room, launch) {
  const h = side.hero;
  const t = e.age;
  const rand = nesRand(side, e);
  const low = side.cameraX + 15;
  const high = Math.min(room.widthPx - 15, side.cameraX + 241);

  switch (e.kind) {
    case 'horsehead': {
      // PRG4 $BB5F.
      if (e.state81 && (e.waitTimer ?? 0) === 0) {
        if (e.state81 === 2) {
          e.state81 = 0;
        } else {
          e.state81++;
          if (e.state81 === 2) {
            launch(side, 'enemy', 'club', e.x + 12 * e.facing, e.y - 21, e.facing * 1.2, 0, e.vulnerability & 7);
          }
        }
        e.waitTimer = 0x0f;
      }
      stepKnightWalk(e, side, room, launch, rand, 0x60, 0x20, false);
      e.stance = e.state81 === 1 ? 'windup' : e.state81 === 2 ? 'swing' : e.vx16 ? 'advance' : 'recover';
      e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
      break;
    }

    case 'helmethead': {
      // PRG4 $BAC3.
      if (e.helmetCool > 0 && (side.tick & 3) === 0) e.helmetCool--;
      stepKnightWalk(e, side, room, launch, rand, 0x60, 0x20, false);
      if ((side.tick & 0x7f) === 0) {
        const { dirIdx } = nesFaceLink(e, side);
        nesSpawnShot(side, e, 'orb', [16, -16][dirIdx], 2, dirIdx === 0 ? 10 : -10, -e.height + 9);
      }
      e.frame = (side.tick >> 3) & 1;
      break;
    }

    case 'gooma': {
      // PRG4 $B4AD.
      if (e.state81 && (e.waitTimer ?? 0) === 0) {
        if (e.state81 === 2) {
          e.state81 = 0;
          e.waitTimer = 0x20;
        } else {
          e.state81++;
          e.waitTimer = 0x0f;
        }
      }
      stepKnightWalk(e, side, room, launch, rand, 0x60, 0x40, true);
      e.stance = e.state81 === 1 ? 'spin' : e.state81 === 2 ? 'extend' : 'recover';
      e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
      break;
    }

    case 'rebonack': {
      // PRG4 $AFBC (mounted) & $B23F (onFoot).
      if (e.stage === 'mounted') {
        if ((side.tick & 3) === 0) {
          setNesY(e, getNesY(e) + ((side.tick & 0x10) ? -1 : 1));
        }
        const { dirIdx } = nesFaceLink(e, side);
        const targetDir = e.facing === 1 ? 0 : 1;
        if (dirIdx !== targetDir && Math.abs(toInt8(e.vx16 ?? 0)) <= 8 && (e.af ?? 0) === 0) {
          e.af = 0x1f;
        }
        if ((e.af ?? 0) > 0) {
          e.af--;
          if (e.af === 0x10) nesFaceLink(e, side);
        }
        if ((e.waitTimer ?? 0) > 0) {
          e.vx16 = (side.tick & 0x04) ? 4 : -4;
        } else if ((side.tick & 1) === 0) {
          const targetVx = e.facing === 1 ? 0x10 : -0x10;
          const step = e.facing === 1 ? 1 : -1;
          if (toInt8(e.vx16 ?? 0) !== targetVx) {
            e.vx16 = toInt8((e.vx16 ?? 0) + step);
            if (e.vx16 === 0) e.waitTimer = 0x53;
          }
        }
        nesMoveX(e);
        if (e.x <= low && e.vx16 < 0) {
          e.x = low;
          e.vx16 = 0;
          e.facing = 1;
        } else if (e.x >= high && e.vx16 > 0) {
          e.x = high;
          e.vx16 = 0;
          e.facing = -1;
        }
        e.stance = 'charge';
      } else {
        // On foot: Iron Knuckle AI with oscillating shield ($B256).
        e.onFootTick ??= side.tick;
        e.armorLow = (side.tick & 0x40) !== 0;
        const { dirIdx, dxByte } = nesFaceLink(e, side);
        const absDx = Math.abs(toInt8(dxByte));
        e.stance = absDx < 0x38 ? 'lunge' : 'guard';
        e.vx16 = absDx > 0x3c ? [16, -16][dirIdx] : e.stance === 'lunge' ? [24, -24][dirIdx] : [-6, 6][dirIdx];
        if (rebonackCanFire(e,side.tick)) {
          nesSpawnSwordStrike(side, e, 'swordbolt', [0x24, -0x24][dirIdx], dirIdx === 0 ? 10 : -10, e.armorLow);
        }
        nesProbeTiles(e, room, side);
        if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
        nesGravity(e);
        if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
      }
      break;
    }

    case 'carock': {
      // PRG4 $AE7B.
      nesFaceLink(e, side);
      e.af = ((e.af ?? 0) - 1) & 0xff;
      const n = e.af;
      if (n >= 0xf0) {
        e.hidden = (n & 1) === 0;
        e.intangible = true;
      } else if (n >= 0xe0) {
        e.hidden = false;
        e.intangible = false;
        if (n === 0xe8) {
          const { dirIdx } = nesFaceLink(e, side);
          nesSpawnShot(side, e, 'magic', [0x20, -0x20][dirIdx], 0, dirIdx === 0 ? 13 : -6, 0xc0 - getNesY(e));
        }
      } else if (n >= 0xd0) {
        e.hidden = (n & 1) === 0;
        e.intangible = true;
      } else {
        e.hidden = true;
        e.intangible = true;
        e.hit = 0;
        e.af = 0;
        let rx = nesRand(side, e);
        if (rx >= 0xe0) rx >>= 1;
        e.x = clamp(side.cameraX + rx + 8, low, high);
      }
      break;
    }

    case 'barba': {
      // PRG4 $B11F.
      nesFaceLink(e, side);
      const state = e.pitState ?? 0;
      const pits = side.pits?.length ? side.pits : [side.cameraX + 0x18 + 8, side.cameraX + 0x6b + 8, side.cameraX + 0xb8 + 8];
      if (state === 0) {
        e.hidden = true;
        if ((e.waitTimer ?? 0) === 0) {
          e.pit = rand & (pits.length - 1);
          e.x = pits[e.pit % pits.length];
          e.pitState = 1;
        }
      } else if (state === 1) {
        e.hidden = false;
        const ny = getNesY(e);
        if (ny >= 0x80) {
          setNesY(e, ny - 3);
        } else {
          e.waitTimer = 0xa0;
          e.pitState = 2;
        }
      } else if (state === 2) {
        e.hidden = false;
        const w = e.waitTimer ?? 0;
        if (w === 0) {
          e.waitTimer = 0x80;
          e.pitState = 3;
        } else {
          if ((w & 1) === 0) {
            setNesY(e, getNesY(e) + ((w & 0x20) ? 1 : -1));
          }
          if (w >= 0x30 && w < 0x60 && (w & 0x30) === 0 && (side.tick & 1)) {
            const { dirIdx } = nesFaceLink(e, side);
            const vy = (h.y - e.y + 24) / 70;
            launch(side, 'enemy', 'fire', e.x + (dirIdx === 0 ? 10 : -10), e.y - e.height + 12, (dirIdx === 0 ? 1 : -1) * 2.05, vy, e.vulnerability & 7);
          }
        }
      } else {
        const ny = getNesY(e);
        if (ny < 0xf0) {
          setNesY(e, ny + 2);
        } else {
          e.hidden = true;
          e.pitState = 0;
          e.waitTimer = 0x60;
        }
      }
      break;
    }

    case 'thunderbird': {
      // PRG5 $A359.
      e.stance = e.vulnerable ? 'awake' : 'dormant';
      if (e.vulnerable && !e.awakeInit) {
        e.awakeInit = true;
        e.waitTimer = 0xff;
        e.hit = 0x7f;
      }
      if ((e.waitTimer ?? 0) > 0 && e.vulnerable) break;
      const mask = e.hp < 0x60 ? 0x0f : 0x1f;
      if ((side.tick & mask) === 0) {
        const vxList = [2, 4, 8, 16, -2, -4, -8, -16];
        const vx16 = vxList[nesRand(side, e, 1) & 7];
        const s = nesSpawnShot(side, e, 'ember', vx16, -0x10, 4, 0, 5);
        if (s) s.gravity = true;
      }
      nesMoveX(e);
      e.x = clamp(e.x, low + 8, high - 8);
      nesMoveY(e);
      if ((side.tick & 3) === 0) {
        if (e.vy16 === 0x10 || e.vy16 === -0x10) e.af = ((e.af ?? 0) + 1) & 0xff;
        e.vy16 = toInt8((e.vy16 ?? 0) + ((e.af & 1) ? 1 : -1));
      }
      if ((side.tick & 0x1f) === 0) {
        const { dirIdx } = nesFaceLink(e, side);
        e.vx16 = [16, -16][dirIdx];
      }
      break;
    }

    case 'dark_link': {
      // PRG5 $97C6.
      if (e.stage === 'appear') {
        e.hidden = t < 30;
        e.stance = 'rise';
        e.frame = 0;
        if (t === 30) {
          e.vy16 = -4;
          e.vx16 = 0x13;
        }
        if (t > 30) {
          nesMoveX(e);
          nesGravity(e);
          if (getNesY(e) >= 0xa0) {
            setNesY(e, 0xa0);
            e.vy16 = 0;
            e.stage = 'duel';
          }
        }
        break;
      }
      if (e.hit > 20) {
        delete e.attackWindup;
        e.stance = 'recoil';
        e.vx *= 0.91;
        e.vx16 = Math.round(e.vx * 16);
        nesProbeTiles(e, room, side);
        if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
        nesGravity(e);
        if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
        break;
      }
      const { dirIdx, dxByte } = nesFaceLink(e, side);
      const absDx = Math.abs(toInt8(dxByte));
      if(e.attackWindup){
        if(t>=e.attackWindup.releaseAge){
          e.armorLow=e.attackWindup.low;
          delete e.attackWindup;
          e.stance='stab';e.decision=t+10+(rand&15);
          nesSpawnSwordStrike(side,e,'slash',[0x1a,-0x1a][dirIdx],[10,-10][dirIdx],e.armorLow);
        }
      }else if (!e.decision || t >= e.decision) {
        e.decision = t + 10 + (rand & 15);
        e.armorLow = Boolean(nesRand(side, e, 1) & 1);
        e.stance = absDx < 0x27 ? (nesRand(side, e, 2) & 1 ? 'guard' : 'stab') : 'advance';
        if (h.vy < 0 && e.grounded && (nesRand(side, e, 1) & 3)) {
          e.stance = 'dodge';
          e.vy16 = -0x3c;
        }
        if (h.attack && absDx < 0x2a && !(rand & 3)) e.stance = 'stab';
        if (e.stance === 'stab') {
          e.stance='windup';e.attackWindup={releaseAge:t+attackWarningTicks,low:e.armorLow};
        }
      }
      e.vx16 = absDx > 0x19 ? [20, -20][dirIdx] : e.stance === 'stab' ? [10, -10][dirIdx] : [-6, 6][dirIdx];
      e.vx = e.vx16 / 16;
      e.frame = e.stance === 'stab' ? 5 : !e.grounded ? (e.vy < 0 ? 6 : 2) : e.armorLow ? 6 : Math.floor(t / 7) % 3;
      nesProbeTiles(e, room, side);
      if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
      nesGravity(e);
      if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
      e.x = clamp(e.x, low, high);
      break;
    }
  }
}

// PRG4 $BCEF: Floating Helmet (detached from Helmethead).
export function updateFloatingHelmet(e, side, room) {
  const h = side.hero;
  const host = side.actors.find((a) => a.key === e.parentKey);
  if (!host || host.dead) {
    e.dead = true;
    return;
  }
  nesMoveX(e);
  const ny = getNesY(e);
  if ((e.af ?? 0) < 3) {
    if (ny >= 0xc4) {
      e.waitTimer = 0x30;
      const bounceVy = [-0x20, -0x10, -8][e.af ?? 0] ?? -0x10;
      e.af = 3;
      e.vy16 = bounceVy;
      setNesY(e, 0xc3);
      e.vx16 = e.facing === 1 ? Math.abs(e.vx16 ?? 16) : -Math.abs(e.vx16 ?? 16);
    } else {
      nesGravity(e);
    }
    return;
  }
  // Hovering phase ($BD24).
  if (e.lastYCheck === 0 && ny >= 0x70) {
    e.vx16 = 0;
    e.vy16 = 0;
    if ((e.waitTimer ?? 0) === 0) setNesY(e, ny - 2);
  } else {
    e.lastYCheck = ny;
    nesMoveY(e);
    const dir = (e.af ?? 0) & 1;
    const step = dir === 0 ? 1 : -1;
    const limit = dir === 0 ? 0x18 : -0x18;
    e.vy16 = toInt8((e.vy16 ?? 0) + step);
    if (e.vy16 === limit) e.af++;
  }
  if ((side.tick & 0xff) === 0) nesFaceLink(e, side);
  if ((e.waitTimer ?? 0) === 0 && side.tick % 80 === 0) {
    const angle = Math.atan2(h.y - 15 - e.y, h.x - e.x);
    nesSpawnShot(
      side,
      e,
      'orb',
      Math.round(32 * Math.cos(angle)),
      Math.round(32 * Math.sin(angle)),
    );
  }
}
