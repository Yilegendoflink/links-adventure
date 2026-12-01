import { blocked } from '../side-physics.js';
import {hasGuardAttack} from '../attack-cues.js';

export const toInt8 = (v) => (v << 24) >> 24;
export const u8 = (v) => v & 0xff;

export function getNesY(e) {
  return e.y - (e.feetOffset ?? e.height) + 32;
}
export function setNesY(e, nesY) {
  e.y = nesY + (e.feetOffset ?? e.height) - 32;
}

export function nesRand(side, e, offset = 0) {
  const r = side.random;
  if (!r) return 0;
  const idx = (1 + (e.slot ?? 0) + offset) % r.length;
  return r[idx] ?? r[0] ?? 0;
}

export function nesPeekLink(e, side) {
  // NES B7_DC91 without mutating $60,X (LDA $60,X; PHA; JSR $DC91; PLA; STA $60,X).
  const diff = Math.floor(side.hero.x) - Math.floor(e.x) - 1;
  const dirIdx = diff >= 0 ? 0 : 1;
  return { dirIdx, dxByte: u8(diff), dx: diff };
}

export function nesFaceLink(e, side) {
  // NES B7_DC91: ($4D + 8) - $4E,X - 1 (LDA $3B; ADC #$00 always clears C before SBC $4E,X).
  const res = nesPeekLink(e, side);
  e.facing = res.dirIdx === 0 ? 1 : -1;
  return res;
}

export function nesReverseX(e) {
  e.facing = -e.facing;
  e.vx16 = toInt8(-u8(e.vx16 ?? 0));
  e.vx = e.vx16 / 16;
}

export function nesMoveX(e) {
  const v = u8(e.vx16 ?? 0);
  const lo = (v << 4) & 0xff;
  let hi = (v >> 4) & 0x0f;
  if (hi >= 8) hi |= 0xf0;
  const stepInt = toInt8(hi);
  const sum = (e.fracX ?? 0) + lo;
  const carry = sum >= 256 ? 1 : 0;
  e.fracX = sum & 0xff;
  e.x += stepInt + carry;
  e.vx = toInt8(v) / 16;
  return stepInt + carry;
}

export function nesMoveY(e) {
  const v = u8(e.vy16 ?? 0);
  const lo = (v << 4) & 0xff;
  let hi = (v >> 4) & 0x0f;
  if (hi >= 8) hi |= 0xf0;
  const stepInt = toInt8(hi);
  const sum = (e.fracY ?? 0) + lo;
  const carry = sum >= 256 ? 1 : 0;
  e.fracY = sum & 0xff;
  setNesY(e, getNesY(e) + stepInt + carry);
  e.vy = toInt8(v) / 16;
  return stepInt + carry;
}

export function nesGravity(e) {
  nesMoveY(e);
  e.vy16 = toInt8((e.vy16 ?? 0) + 2);
  e.vy = e.vy16 / 16;
}

export function nesSnapFloor(e) {
  setNesY(e, getNesY(e) & 0xf0);
  e.vy16 = 0;
  e.vy = 0;
  e.grounded = true;
}

// PRG7 $EAA0, $EAC0, $E04E exact tile collision probe offsets.
const PROBE_DX = [
  23, 9, 23, 9, 20, 12, 20, 12, 21, 11, 21, 11, 18, 14, 18, 14,
  14, 2, 14, 2, 8, 8, 14, 2, 14, 2, 8, 8, 0, 15, 4, 4,
];
const PROBE_DY = [
  -26, -26, -6, -6, 0, 0, -32, -32, -20, -20, -16, -16, -6, -6, -24, -24,
  -25, -25, -8, -8, 0, -22, -27, -27, -21, -21, -16, -31, -32, 0, -16, -24,
];
const PROBE_BIT = [
  1, 2, 1, 2, 4, 4, 8, 8, 1, 2, 1, 2, 4, 4, 8, 8,
  1, 2, 1, 2, 4, 8, 1, 2, 1, 2, 4, 8, 1, 2, 1, 2,
];

function blockedByLockedDoor(side, x, y) {
  for (const door of side.actors) {
    if (door.kind !== 'locked_door' || door.dead) continue;
    if (x >= door.x - door.halfWidth && x < door.x + door.halfWidth && y >= door.y - door.height && y < door.y) {
      return true;
    }
  }
  return false;
}

function probeTile(room, side, nesX, nesY, idx) {
  const px = nesX + (PROBE_DX[idx] ?? 0);
  const py = nesY + (PROBE_DY[idx] ?? 0);
  if (px < 0 || px >= room.widthPx) return false;
  const rowY = py & 0xf0;
  if (rowY >= 0xd0 || rowY < 0) return false;
  return blocked(room, side, px, rowY) || blockedByLockedDoor(side, px, rowY);
}

// PRG7 $EA32: fills e.nesFlags ($A8,X) bits 0..3 (right wall, left wall, floor, ceiling).
export function nesProbeTiles(e, room, side) {
  const sizeOffset = (e.otherAttr ?? 0) & 0x0f;
  const nesX = Math.floor(e.x - 8);
  const nesY = Math.floor(getNesY(e));
  let flags = (e.nesFlags ?? 0) & 0xf0;
  if (probeTile(room, side, nesX, nesY, 0x15 + sizeOffset)) {
    flags |= PROBE_BIT[0x15 + sizeOffset] ?? 8;
  }
  if (probeTile(room, side, nesX, nesY, 0x14 + sizeOffset)) {
    flags |= PROBE_BIT[0x14 + sizeOffset] ?? 4;
  }
  const hIdx = 0x10 + sizeOffset + ((e.vx16 ?? 0) < 0 ? 1 : 0);
  if (probeTile(room, side, nesX, nesY, hIdx)) {
    flags |= PROBE_BIT[hIdx] ?? 1;
  } else if (probeTile(room, side, nesX, nesY, hIdx + 2)) {
    flags |= PROBE_BIT[hIdx + 2] ?? 1;
  }
  e.nesFlags = flags;
  e.wall = (flags & 3) !== 0;
  e.grounded = (flags & 4) !== 0;
  return flags;
}

// PRG7 $F27D: screen visibility flags ($C9).
export function nesScreenFlags(e, side) {
  const cam = Math.floor(side.cameraX);
  const nesX = Math.floor(e.x - 8);
  const page = cam & ~0xff;
  const camPage = Math.floor(cam / 256);
  const off = [8, 16, 24, 32]; // $F274 = [$00,$08,$10,$18] + ... wait: $F274 is [$00,$08,$10,$18]
  // Exact check: is (nesX + dx) on same 256-px page as cameraX? In scrolling rooms NES checks [cam, cam+256).
  let flags = 0;
  const screenX = nesX - cam;
  if (screenX < 0 || screenX >= 256) flags |= 0x0c;
  const ny = getNesY(e);
  if (ny < -16 || ny >= 240) flags |= 0xf0;
  return flags;
}

// PRG7 $DE6C: despawn when outside [cameraX - 96, cameraX + 352].
export function nesOffscreenDespawn(e, side) {
  if (e.boss || e.id === 19 || e.id < 3 || hasGuardAttack(e)) return false;
  const nesX = e.x - 8;
  if (nesX < side.cameraX - 96 || nesX >= side.cameraX + 352) {
    e.despawned = true;
    return true;
  }
  return false;
}

// PRG7 $DE3D: probe tiles + offscreen despawn.
export function nesStepPhysicsAndDespawn(e, room, side) {
  nesProbeTiles(e, room, side);
  return nesOffscreenDespawn(e, side);
}

// PRG7 $DA02: enemies pause movement while hit-stunned ($040E,X > 0).
export function nesStopWhenHit(e) {
  return (e.hit ?? 0) > 0;
}

// PRG7 $DBCE: spawn enemy projectile with speed in 1/16 px/tick.
export function nesSpawnShot(side, e, kind, vx16, vy16 = 0, xOffset = 0, yOffset = 0, damage = null, committed = false) {
  if (!committed && side.shots.filter((s) => !s.dead && s.owner === 'enemy').length >= 6) return null;
  const nesY = getNesY(e) + yOffset;
  const roomY = nesY - 32 + 6;
  const x = e.x + xOffset;
  const dmg = damage ?? ((e.vulnerability ?? 0) & 7);
  const s = {
    owner: 'enemy',
    kind,
    x,
    y: roomY,
    vx: toInt8(vx16) / 16,
    vy: toInt8(vy16) / 16,
    vx16: toInt8(vx16),
    vy16: toInt8(vy16),
    damage: dmg,
    facing: vx16 < 0 ? -1 : vx16 > 0 ? 1 : e.facing,
    halfWidth: 4,
    height: 5,
    age: 0,
    dead: false,
  };
  side.shots.push(s);
  return s;
}

export function nesSpawnSwordStrike(side, e, kind, vx16, xOffset, low, damage = null) {
  const floorProbe = 0x14 + ((e.otherAttr ?? 0) & 0x0f);
  // Place the strike bottom 22 or 10 pixels above the enemy's floor reference.
  const yOffset = (PROBE_DY[floorProbe] ?? 0) + (low ? 16 : 4);
  return nesSpawnShot(side, e, kind, vx16, 0, xOffset, yOffset, damage, true);
}

// PRG1 $9625 / PRG2 $961B: Deeler init.
export function initDeeler(e) {
  const ny = getNesY(e);
  e.deelerTop = ny;
  e.deelerBottom = ny + 0x60;
  e.phase = 0;
}

// PRG1 $9620 / PRG2 $9610: Red Jar init.
export function initRedJar(e, east = false) {
  e.af = 0x11;
  if (east) e.x += 3;
}

// PRG7 $D6DF: Deeler Red (13) and Blue (14).
export function updateDeeler(e, side, room) {
  if (nesStopWhenHit(e)) return;
  const af = e.af ?? 0;
  if (af & 0x80) {
    // Detached blue Deeler hopping on ground ($D750).
    if ((e.waitTimer ?? 0) === 0) {
      e.waitTimer = (nesRand(side, e) & 0x3f) | 0x40;
      const { dirIdx } = nesFaceLink(e, side);
      e.vx16 = [32, -32][dirIdx];
      e.vy16 = toInt8((nesRand(side, e) & 0x07) | 0xe8);
    }
    nesMoveX(e);
    nesMoveY(e);
    e.vy16 = toInt8((e.vy16 ?? 0) + 1);
    nesProbeTiles(e, room, side);
    nesOffscreenDespawn(e, side);
    if ((e.nesFlags ?? 0) & 4) {
      nesSnapFloor(e);
      e.vx16 = 0;
    }
    e.phase = 3;
    return;
  }

  const { dirIdx, dx } = nesFaceLink(e, side);
  const topY = e.deelerTop ?? getNesY(e);
  const botY = e.deelerBottom ?? topY + 0x60;
  const ny = getNesY(e);

  if (af === 0) {
    const absDx = Math.abs(dx);
    if (absDx < 64 && (nesRand(side, e) & 0x1f) === 0 && nesScreenFlags(e, side) === 0) {
      e.af = 1;
      e.phase = 1;
    } else {
      e.vx16 = [8, -8][dirIdx];
      nesMoveX(e);
    }
    nesOffscreenDespawn(e, side);
    return;
  }

  const targetIdx = af >> 1; // 0 -> bottom (af=1), 1 -> top (af=2)
  const targetY = targetIdx === 0 ? botY : topY;
  if (Math.floor(ny) === targetY) {
    if (af === 2) {
      e.af = 0;
      e.phase = 0;
      nesOffscreenDespawn(e, side);
      return;
    }
    e.af++;
    e.phase = 2;
  } else if (e.id === 14 && ny >= 0x8e) {
    // Blue Deeler detaches at NES Y >= $8E.
    e.af = (e.af >> 1) | 0x80;
    e.vx16 = 0;
    e.vy16 = 0x20;
    e.waitTimer = 0x20;
    e.phase = 3;
    return;
  } else {
    e.vy16 = targetIdx === 0 ? 0x20 : -0x10;
    nesMoveY(e);
    e.phase = af;
  }
  nesOffscreenDespawn(e, side);
}

// PRG7 $DA0C: Bot (4).
export function updateBot(e, side, room) {
  if (nesStopWhenHit(e)) return;
  if ((e.nesFlags ?? 0) & 4) {
    if ((nesRand(side, e) & 0x7f) === 0) {
      e.vy16 = -27; // $E5
      const { dirIdx } = nesFaceLink(e, side);
      e.vx16 = [16, -16][dirIdx];
    }
  }
  updateMyu(e, side, room);
}

// PRG7 $DA2B: Bit (5).
export function updateBit(e, side, room) {
  if (nesStopWhenHit(e)) return;
  const phase = ((e.slot ?? 0) << 5) | (side.tick & 0xff);
  if ((phase & 0xff) < 0xc0) {
    updateMyu(e, side, room);
    return;
  }
  updateMyuCore(e, side, room, [0x40, -0x40]);
}

// PRG7 $DA47: Myu (3).
export function updateMyu(e, side, room) {
  if (nesStopWhenHit(e)) return;
  updateMyuCore(e, side, room, [0x20, -0x20]);
}

function updateMyuCore(e, side, room, speedTable) {
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  const ny = getNesY(e);
  const flags = e.nesFlags ?? 0;
  if (ny >= 0x60 && (flags & 4)) {
    nesSnapFloor(e);
    if (e.af) {
      e.frame = e.af & 1;
    } else {
      const cnt = e.stepCnt ?? 0;
      e.frame = (cnt & 0x0c) ? 1 : 0;
      e.stepCnt = (cnt + 1) & 0xff;
      const low = cnt & 0x0f;
      if (low === 15 || low === 3) {
        e.vx16 = speedTable[e.moveDir ?? 0];
        if (!(flags & 3)) nesMoveX(e);
      }
    }
    if ((e.waitTimer ?? 0) === 0) {
      e.af = (e.af ?? 0) ^ 1;
      const base = e.af ? 0x40 : 0xc0;
      e.waitTimer = (nesRand(side, e) & 0x3f) | base;
      e.moveDir = e.waitTimer & 1;
    }
  } else {
    if (!(flags & 3)) nesMoveX(e);
  }
}

// PRG7 $DACF: Overworld Moa (6).
export function updateMoa(e, side) {
  if (nesStopWhenHit(e)) return;
  const { dirIdx } = nesFaceLink(e, side);
  const savedVx = e.vx16 ?? 0;
  const heroVx16 = Math.round((side.hero.vx ?? 0) * 16);
  e.vx16 = toInt8(savedVx + heroVx16 + (dirIdx === 0 ? 8 : -8));
  nesMoveX(e);
  e.vx16 = savedVx;
  e.facing = (toInt8(savedVx) < 0) ? -1 : 1;

  if (!e.af) {
    if ((e.waitTimer ?? 0) === 0) {
      e.af = 1;
      let yDir = nesRand(side, e) & 1;
      const ny = getNesY(e);
      if (ny < 0x40) yDir = 0;
      else if (ny >= 0xc0) yDir = 1;
      e.vy16 = yDir === 0 ? 8 : -8;
      e.moaTurn = e.facing < 0 ? 0 : 1; // $0401,X: 2=left->inc, 1=right->dec
    }
  } else {
    nesMoveY(e);
    if (e.moaTurn === 1) {
      e.vx16 = toInt8((e.vx16 ?? 0) - 1);
      if (toInt8(e.vx16) === -0x20) {
        e.af = 0;
        e.waitTimer = 0x20;
      }
    } else {
      e.vx16 = toInt8((e.vx16 ?? 0) + 1);
      if (toInt8(e.vx16) === 0x20) {
        e.af = 0;
        e.waitTimer = 0x20;
      }
    }
  }
  nesOffscreenDespawn(e, side);
}

// PRG7 $DB53: Ache (7) & Acheman (10).
export function updateAche(e, side) {
  if (nesStopWhenHit(e)) return;
  if (e.id === 10 && (e.af ?? 0) > 0) {
    e.af--;
    if (e.af === 0x18) {
      const { dirIdx } = nesFaceLink(e, side);
      nesSpawnShot(side, e, 'fire', dirIdx === 0 ? 0x20 : -0x20, 0, 0, 2);
    }
    nesFaceLink(e, side);
    nesOffscreenDespawn(e, side);
    return;
  }
  if (!e.state81) {
    const { dx } = nesFaceLink(e, side);
    if (Math.abs(dx) < 0x20) {
      const pick = nesRand(side, e) & 1;
      e.vx16 = pick === 0 ? -8 : 8;
      e.state81 = 1;
      e.vy16 = 0x40;
    } else {
      nesOffscreenDespawn(e, side);
      return;
    }
  }
  nesMoveX(e);
  e.vy16 = toInt8((e.vy16 ?? 0) - 1);
  if (e.vy16 === 0 && e.id === 10) e.af = 0x30;
  nesMoveY(e);
  if (getNesY(e) < 0x30) {
    setNesY(e, 0x30);
    e.vy16 = 0;
    e.state81 = 0;
  }
  e.facing = (e.vx16 ?? 0) < 0 ? -1 : 1;
  e.frame = e.state81 ? 1 : 0;
  nesOffscreenDespawn(e, side);
}

// PRG7 $D78F: Bago-Bago / Fire Bago-Bago Generator (15).
export function updateBagoGenerator(e, side, room, profile, visuals, makeChild) {
  if ((side.tick & 0x7f) !== 0) return;
  const pick = nesRand(side, e) & 1;
  const x = side.cameraX + (pick === 0 ? 0x10 : 0xf0) + 8;
  const child = makeChild(16, x, 0xd0);
  if (!child) return;
  child.vx16 = pick === 0 ? 0x20 : -0x20;
  child.vy16 = -0x40; // -4 px/frame
  child.facing = pick === 0 ? 1 : -1;
  child.hp = 3;
  child.maxHp = 3;
}

// PRG7 $D7E1: Bago-Bago0 (16, spawned by generator).
export function updateBago0(e, side, room) {
  if (nesStopWhenHit(e)) return;
  if (e.af) {
    if (!((e.nesFlags ?? 0) & 4)) e.af = 0;
  } else {
    if (((e.nesFlags ?? 0) & 4) && (e.vy16 ?? 0) >= 0) {
      e.af = 1;
      nesSnapFloor(e);
      const { dirIdx } = nesFaceLink(e, side);
      e.vx16 = [0x10, -0x10][dirIdx];
    } else {
      e.vy16 = toInt8((e.vy16 ?? 0) + 1);
      nesMoveY(e);
    }
  }
  if ((e.waitTimer ?? 0) === 0) {
    const dy = u8(Math.floor(getNesY(e)) - Math.floor(side.hero.y));
    if (dy < 0x11) {
      e.waitTimer = 0x70;
      if ((nesRand(side, e) & 0x80) === 0) {
        const { dirIdx } = nesPeekLink(e, side);
        if ((dirIdx === 0 ? 1 : -1) === e.facing) {
          nesSpawnShot(side, e, e.kind === 'fire_bago' ? 'fire' : 'rock', [0x20, -0x20][dirIdx], 0);
        }
      }
    }
  }
  nesMoveX(e);
  nesStepPhysicsAndDespawn(e, room, side);
}

// PRG7 $D842: Bago-Bago1 / Jumping Octorok / Jumping Rope (17).
export function updateBago1(e, side, room) {
  if (nesStopWhenHit(e)) return;
  nesFaceLink(e, side);
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x7f) === 0) e.vy16 = -0x20;
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    nesSnapFloor(e);
  } else if (e.vy16 === 0) {
    const { dirIdx } = nesFaceLink(e, side);
    nesSpawnShot(side, e, e.kind?.includes('fire') ? 'fire' : 'rock', [0x20, -0x20][dirIdx], 0);
  }
}

// PRG7 $D888: Walking Octorok / Walking Rope (18).
export function updateOctorok(e, side, room) {
  if (nesStopWhenHit(e)) return;
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x7f) === 0) e.vy16 = -0x20;
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    nesSnapFloor(e);
  } else if (e.vy16 === 0) {
    const { dirIdx } = nesPeekLink(e, side);
    if ((dirIdx === 0 ? 1 : -1) === e.facing) {
      nesSpawnShot(side, e, e.kind?.includes('fire') ? 'fire' : 'rock', [0x20, -0x20][dirIdx], 0);
    }
  }
  if ((e.nesFlags ?? 0) & 3) nesReverseX(e);
  nesMoveX(e);
  if (((e.af << 1) & 0xff) === 0x80) {
    const { dirIdx } = nesFaceLink(e, side);
    e.vx16 = [8, -8][dirIdx];
  }
  if ((e.waitTimer ?? 0) === 0) {
    e.waitTimer = (nesRand(side, e) & 0x7f) | 0x80;
    if ((e.nesFlags ?? 0) & 4) {
      const { dirIdx } = nesPeekLink(e, side);
      if ((dirIdx === 0 ? 1 : -1) === e.facing) {
        nesSpawnShot(side, e, e.kind?.includes('fire') ? 'fire' : 'rock', [0x20, -0x20][dirIdx], 0);
      }
    }
  }
}

// PRG7 $DC15: Raising Bubbles / Fire Source (11).
export function updateRaisingBubbles(e, side) {
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x1f) !== 0) return;
  if (side.shots.filter((s) => !s.dead && s.owner === 'enemy').length >= 4) return;
  const fire = e.kind === 'fire_source';
  const x = side.cameraX + ((nesRand(side, e) + 8) & 0xf0) + 8;
  const s = nesSpawnShot(side, { ...e, x }, fire ? 'ember' : 'bubble', 0, -28, 0, 0xe0 - getNesY(e), fire ? 2 : 0);
  if (s && !fire) s.bubbleWave = true;
}

// PRG7 $DC4F: Desert Rocks Generator (12).
const ROCK_X_OFF = [12, -12];
const ROCK_Y_OFF = [3, 19, -13, -29, -45, -61, 3, 19];
export function updateDesertRocks(e, side) {
  if ((side.tick & 0x1f) !== 0) return;
  if (side.shots.filter((s) => !s.dead && s.owner === 'enemy').length >= 4) return;
  const idx = nesRand(side, e) & 7;
  const sideIdx = idx & 1;
  const nesX = side.cameraX + ROCK_X_OFF[sideIdx] + (sideIdx === 1 ? 256 : 0);
  const nesY = Math.floor(side.hero.y) + ROCK_Y_OFF[idx];
  nesSpawnShot(
    side,
    { ...e, x: nesX + 8 },
    'rock',
    sideIdx === 0 ? 16 : -16,
    0,
    0,
    nesY - getNesY(e),
    0,
  );
}

// PRG7 $D959: Red Jar (1).
export function updateRedJar(e, side, room) {
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    setNesY(e, getNesY(e) & 0xf0);
    e.vy16 = 0;
    nesMoveY(e);
  } else {
    e.vy16 = toInt8((e.vy16 ?? 0) + 1);
    nesMoveY(e);
  }
}

export function updateFairy(e, side) {
  // PRG7 $D91E / $F0DD: stationary logical position, 8-frame bob handled visually via bobY.
  const bob = [1, 2, 3, 4, 3, 2, 1, 0][(side.tick >> 3) & 7];
  e.y = e.originY + bob;
}
