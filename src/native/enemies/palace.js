import {recordDefeat} from '../hit-feedback.js';
import { tileAt } from '../side-physics.js';
import { beginEnemyWindup } from '../attack-cues.js';
import {
  getNesY,
  nesFaceLink,
  nesGravity,
  nesMoveX,
  nesMoveY,
  nesOffscreenDespawn,
  nesProbeTiles,
  nesRand,
  nesReverseX,
  nesScreenFlags,
  nesSnapFloor,
  nesSpawnShot,
  nesSpawnSwordStrike,
  nesStepPhysicsAndDespawn,
  nesStopWhenHit,
  setNesY,
  toInt8,
  u8,
} from './shared.js';

// --- PRG4 / PRG5 Init Routines ---

export function initPalaceBubble(e, fast = false) {
  const v = fast ? -0x20 : -0x10;
  e.vx16 = v;
  e.vy16 = v;
  e.facing = -1;
}

export function initTinsuit(e) {
  e.vx16 = toInt8((e.vx16 ?? 0) << 1);
  e.vx = e.vx16 / 16;
}

export function initShooter(e) {
  // PRG4 $B8FC: ID 22 -> right (1), ID 23 -> left (-1)
  e.facing = e.id === 22 ? 1 : -1;
}

export function initFloater(e, side, ySub, vxMag, yLimit) {
  // PRG4 $B9F4 (Ra), $ACAD (PalaceB ID 15), PRG5 $963B (Great Ra)
  const ny = Math.max(0x28, Math.floor(side.hero.y) - ySub);
  setNesY(e, ny);
  const pick = nesRand(side, e) & 1;
  e.vx16 = pick === 0 ? vxMag : -vxMag;
  e.vy16 = 0;
  e.af = 0;
  e.floatLimit = yLimit;
  e.floatSub = ySub;
  e.floatVx = vxMag;
  nesFaceLink(e, side);
}

export function initPalaceJar(e) {
  // PRG4 $B47D: x += 4
  e.x += 4;
}

export function initTownNpc(e, side) {
  // PRG3 $9743 (29..32), $9756 (19..22), $976B (others)
  if (e.id >= 29 && e.id <= 32) {
    const { dirIdx } = nesFaceLink(e, side);
    const speeds = [0x10, -0x10, 0x0c, -0x0c, 0x08, -0x08, 0x0c, -0x0c];
    e.vx16 = speeds[((e.id - 29) * 2 + dirIdx) & 7];
    e.waitTimer = 0xe0;
  } else if (e.id >= 19 && e.id <= 22) {
    setNesY(e, getNesY(e) - 8);
    e.af = 0x80;
    e.vx16 = 0;
  } else if (e.id === 8 || e.id === 9 || e.id >= 25) {
    e.vx16 = (e.facing === 1 ? 1 : -1) * 8;
    e.waitTimer = 0x90;
  } else {
    e.vx16 = 0;
  }
}

// --- PRG4 Palaces 1–6 & PRG5 Great Palace Enemies ---

// PRG4 $99D1 & PRG5 $A075: Palace Bubbles (slow/fast/big).
export function updateBubble(e, side, room, profile, makeChild) {
  if (nesStopWhenHit(e)) return;
  nesMoveX(e);
  nesMoveY(e);
  nesStepPhysicsAndDespawn(e, room, side);

  // Great Palace Big Bubble (id 23) splits when HP drops below $C0.
  if (e.id === 23 && e.kind === 'big_bubble' && e.hp < 0xc0 && !e.splitDone) {
    e.splitDone = true;
    e.vx16 = toInt8((e.vx16 ?? -0x10) << 1);
    e.vy16 = toInt8((e.vy16 ?? -0x10) << 1);
    e.id = 21;
    e.kind = 'bubble';
    if (makeChild) {
      const twin = makeChild(21, e.x + 16, getNesY(e) + 16 - 32);
      if (twin) {
        twin.vx16 = e.vx16;
        twin.vy16 = toInt8(-(e.vy16 ?? 0));
        twin.hp = 255;
        twin.maxHp = 255;
      }
    }
  }

  const sf = nesScreenFlags(e, side);
  const flags = e.nesFlags ?? 0;
  if ((sf & 0x0c) || (flags & 3)) {
    nesReverseX(e);
    nesMoveX(e);
  }
  const ny = getNesY(e);
  if ((sf & 0xf0) || (flags & 0x0c) || ny < 0x20 || ny >= 0xc0) {
    e.vy16 = toInt8(-(e.vy16 ?? 0));
    nesMoveY(e);
  }
}

// PRG4 $B909: Palace Moa (7).
export function updatePalaceMoa(e, side, room) {
  const phase = (e.af ?? 0) & 3;
  if (phase > 0) {
    e.vy16 = (side.tick & 0x10) ? 4 : -4;
    nesMoveY(e);
    nesMoveX(e);
    nesStepPhysicsAndDespawn(e, room, side);
  }
  if (phase === 0) {
    if ((e.waitTimer ?? 0) === 0) {
      const pick = nesRand(side, e) & 1;
      e.x = side.cameraX + (pick === 0 ? 0 : 256) + 8;
      e.vx16 = pick === 0 ? 16 : -16;
      setNesY(e, 0x7d);
      e.moaDir = pick;
      e.facing = pick === 0 ? 1 : -1;
      e.waitTimer = Math.abs(side.hero.vx ?? 0) > 0.05 ? 0x10 : 0x50;
      e.af = 1;
    }
  } else if (phase === 1) {
    if ((e.waitTimer ?? 0) === 0) {
      e.waitTimer = 0x40;
      e.af = 2;
    }
  } else if (phase === 2) {
    if ((e.waitTimer ?? 0) > 0) {
      setNesY(e, getNesY(e) - 1);
      e.vx16 = toInt8((e.vx16 ?? 0) + (e.moaDir ? 1 : -1));
    } else {
      e.af = 3;
    }
  } else {
    if (nesScreenFlags(e, side) !== 0) {
      e.waitTimer = 0xbf;
      e.af = 0;
    }
    if ((side.tick & 0x2f) === 0 && (e.nesFlags ?? 0) === 0) {
      nesSpawnShot(side, e, 'fire', 0, 0);
    }
  }
}

// PRG4 $AB98: Falling Block Generator (8).
export function updateBlockGenerator(e, side, room, profile, visuals, makeChild) {
  if (nesScreenFlags(e, side) !== 0) return;
  if ((side.tick & 0x0f) !== 0) return;
  const xOff = nesRand(side, e) & 0xf0;
  if (xOff < 0x60) return;
  const child = makeChild(9, side.cameraX + xOff + 8, 0x1f - 32);
  if (!child) return;
  child.hp = 255;
  child.maxHp = 255;
  child.vy16 = 0;
  child.af = 0;
}

// PRG4 $ABE9: Falling Block (9).
export function updateFallingBlock(e, side, room) {
  e.hit = 0;
  if (e.af) {
    setNesY(e, getNesY(e) + 1);
    e.af++;
    if (e.af >= 0x10) e.dead = true;
    return;
  }
  nesGravity(e);
  nesProbeTiles(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    const ny = getNesY(e);
    const idx = tileAt(room, e.x, ny);
    if (idx >= 0) {
      side.added ??= {};
      side.added[idx] = room.hazards?.breakable || 1;
      if (side.broken?.[idx]) delete side.broken[idx];
    }
    e.dead = true;
  }
}

// PRG4 $BA20 / $ACDA / PRG5 $9667: Ra (10), PalaceB Floater (15), Great Palace Ra (22).
export function updateSineFloater(e, side, room) {
  if (nesScreenFlags(e, side) & 0x0c) {
    if (!e.boss && (e.id === 10 || e.id === 22 || e.id === 15)) {
      initFloater(e, side, e.floatSub ?? 0x20, e.floatVx ?? 0x10, e.floatLimit ?? 0x30);
    }
    return;
  }
  if (nesStopWhenHit(e)) return;
  const dir = (e.af ?? 0) & 1;
  const limit = e.floatLimit ?? 0x30;
  const step = dir === 0 ? 2 : -2;
  e.vy16 = toInt8((e.vy16 ?? 0) + step);
  if (e.vy16 === (dir === 0 ? limit : -limit)) {
    e.af = (e.af ?? 0) + 1;
  }
  nesMoveY(e);
  nesMoveX(e);
  nesProbeTiles(e, room, side);
}

// PRG4 $9EC1 / $B343: Tinsuit / Bouncer Generator (11).
export function updateTinsuitGenerator(e, side, room, profile, visuals, makeChild) {
  if ((side.tick & 0x7f) !== 0) return;
  const pick = nesRand(side, e) & 1;
  const x = side.cameraX + (pick === 0 ? 8 : 248) + 8;
  const child = makeChild(12, x, 0xb0 - 32);
  if (!child) return;
  const randSpeed = nesRand(side, e) & 2;
  const table = [12, -12, 20, -20];
  child.vx16 = table[randSpeed + pick];
  child.hp = 2;
  child.maxHp = 2;
}

// PRG4 $BCBC / $B362: Tinsuit / PalaceB Bouncer (12).
export function updateTinsuit(e, side, room) {
  if (nesStopWhenHit(e)) return;
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    setNesY(e, getNesY(e) & 0xf8);
    e.vy16 = -0x10;
    e.af = ((e.af ?? 0) + 1) & 0xff;
  }
  nesGravity(e);
  if ((e.nesFlags ?? 0) & 3) nesReverseX(e);
  nesMoveX(e);
  e.frame = ((e.af ?? 0) & 1);
}

// PRG4 $B9BF: Dripping Column (13).
export function updateDrippingColumn(e, side) {
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x3f) !== 0) return;
  const s = nesSpawnShot(side, e, 'drop', 0, 0, 4, 18, 2);
  if (s) s.gravity = true;
}

// PRG4 $9BDD: Energy Ball Shooter Left/Right (22, 23).
const SHOOTER_VX = [6, 10, 13, 15, 17, 18, 19, 19]; // $9BCD
const SHOOTER_VY = [22, 20, 19, 17, 15, 14, 13, 11]; // $9BD5
export function updateShooter(e, side) {
  if ((side.tick & 0x1f) !== 0) return;
  if (nesScreenFlags(e, side) !== 0) return;
  const { dirIdx, dxByte } = nesFaceLink(e, side);
  const expected = e.id === 22 ? 0 : 1;
  e.facing = expected === 0 ? 1 : -1;
  if (dirIdx !== expected) return;
  let dist = toInt8(dxByte);
  if (dist < 0) dist = ~dist & 0xff;
  const idx = (dist - 0x14) >> 4;
  if (idx < 0 || idx >= 8) return;
  const vx = expected === 0 ? SHOOTER_VX[idx] : -SHOOTER_VX[idx];
  const vy = SHOOTER_VY[idx];
  nesSpawnShot(side, e, 'orb', vx, vy, 4, 5);
}

// PRG4 $9C8C & PRG5 $9D2C: Iron Knuckle (24-26), Rebonack on foot (palaceB 10), and Fokka (24-26 in Great Palace).
const KNUCKLE_DELAY_MASK = { 10: 3, 24: 1, 25: 3, 26: 3 };

export function updateKnight(e, side, room, isFokka = false) {
  const isBlue = e.id === 26 || e.kind === 'rebonack_foot';
  const shootsBeam = isBlue || isFokka;
  const attackMask = isFokka ? (e.id === 26 ? 0x1f : 0x3f) : 0x3f;
  const rand = nesRand(side, e);

  if (shootsBeam && e.state81 && e.shotState === e.state81) {
    e.state81 = 0;
    e.shotState = 0;
  }
  if (e.state81 && (e.waitTimer ?? 0) === 0) {
    e.state81++;
    if (e.state81 === 3 || e.state81 >= 5) {
      e.state81 = 0;
      e.shotState = 0;
    } else {
      e.waitTimer = 0x10;
    }
  }
  if (shootsBeam && (e.state81 === 2 || e.state81 === 4)) {
    e.shotState = e.state81;
    const { dirIdx } = nesFaceLink(e, side);
    nesSpawnSwordStrike(side, e, 'swordbolt', dirIdx === 0 ? 0x20 : -0x20, 0, e.state81 === 4, 3);
  }

  if (e.recoil16) {
    let r = toInt8(e.recoil16);
    if (!isFokka || ((e.nesFlags ?? 0) & 4)) {
      if (r > 0) r--;
      else r++;
      e.recoil16 = r;
    }
    e.vx16 = r;
  }
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);

  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);

  // PRG4 $9D27: after being hit, Iron Knuckle queues 4-7 immediate counter-attacks.
  if (!isFokka && e.hit === 2) {
    e.counterQueue = (rand & 3) | 4;
  }

  // PRG4 $9D52 / PRG5 $9DC6: shield adaptation on stab start.
  if ((side.hero.attack === 51 || side.hero.attack === 13) && (isFokka || (rand & (KNUCKLE_DELAY_MASK[e.id] ?? 1)) !== 0)) {
    e.armorLow = Boolean(side.hero.crouch);
  }
  // PRG4 $9D67 / PRG5 $9DD2: vertical shield override ONLY when Link is not on the same Y level.
  if (Math.floor(side.hero.y) !== Math.floor(getNesY(e))) {
    const yThresh = isFokka ? 5 : 10;
    if (!isFokka || side.hero.attack) {
      e.armorLow = !(side.hero.y + yThresh < getNesY(e));
    }
  }

  const { dirIdx, dxByte } = nesFaceLink(e, side);
  if (isFokka && ((e.nesFlags ?? 0) & 4) && (rand & 0x1f) === 0) {
    e.vy16 = -0x38; // $C8
    setNesY(e, getNesY(e) - 1);
    e.vx16 = [16, -16][dirIdx];
  } else {
    const reach = isBlue ? 0x60 : 0x1c;
    const inReach = isFokka || u8(dxByte + reach) < reach * 2;
    const verticalClose = isFokka || u8(Math.floor(getNesY(e)) - Math.floor(side.hero.y)) < 0x2a;
    if (verticalClose && inReach) {
      if (!e.state81) {
        let trigger = false;
        if (!isFokka && (e.counterQueue ?? 0) > 0) {
          e.counterQueue--;
          trigger = true;
        } else {
          e.af = ((e.af ?? 0) + 1) & 0xff;
          if ((e.af & attackMask) === 0) {
            if (!isFokka && (rand & 0x0f) === 0) e.af = 0xe0;
            trigger = true;
          }
        }
        if (trigger) {
          let st = 1;
          if (isFokka) st = 1 + (rand & 2);
          else if (rand & 1) st = side.hero.crouch ? 3 : 1;
          else st = 1 + (rand & 2);
          beginEnemyWindup(e,st,0x18);
        }
      }
      const pace = side.hero.wall ? 0 : Math.round((side.hero.vx ?? 0) * 16) || ((side.tick & 0x40) ? 8 : -8);
      e.vx16 = toInt8(pace) >> 1;
    } else if (verticalClose) {
      // PRG4 $9D7B: charge Link on the same floor at +/-16.
      e.vx16 = [16, -16][dirIdx];
    } else {
      // PRG4 $9DEE: off-floor slow patrol.
      e.af = ((e.af ?? 0) + 1) & 0xff;
      if (e.af & 1) {
        e.vx16 = 0;
        if ((e.waitTimer ?? 0) === 0) {
          nesReverseX(e);
          e.waitTimer = 0x50;
          e.af++;
        }
      } else {
        if ((e.waitTimer ?? 0) === 0) {
          e.waitTimer = 0x50;
          e.af++;
        }
        e.vx16 = [8, -8][e.facing === 1 ? 0 : 1];
      }
    }
  }
  e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
}

// PRG4 $B861: Mau Generator (27).
export function updateMauGenerator(e, side, room, profile, visuals, makeChild) {
  if ((side.tick & 0x7f) !== 0) return;
  const pick = nesRand(side, e) & 1;
  const x = side.cameraX + (pick === 0 ? 8 : 248) + 8;
  const ny = Math.max(0x28, Math.floor(side.hero.y) - 2);
  const child = makeChild(28, x, ny - 16);
  if (!child) return;
  child.hp = 2;
  child.maxHp = 2;
  child.vx16 = pick === 0 ? 8 : -8;
  child.facing = pick === 0 ? 1 : -1;
  child.af = 0xff;
}

// PRG4 $B8BB: Mau (28).
export function updateMau(e, side) {
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x40) === 0) {
    if ((e.af & 0x3f) === 0) {
      const { dirIdx } = nesFaceLink(e, side);
      if ((dirIdx === 0 ? 1 : -1) === e.facing) {
        nesSpawnShot(side, e, 'orb', e.facing * 16, 0);
      }
    }
    nesMoveX(e);
  } else {
    const idx = (e.af >> 7) & 1;
    e.vy16 = [8, -8][idx];
    nesMoveY(e);
  }
  nesOffscreenDespawn(e, side);
}

// PRG4 $B7C5: Mago (29 in palaceA).
export function updateMago(e, side) {
  nesFaceLink(e, side);
  e.af = ((e.af ?? 0) - 1) & 0xff;
  const n = e.af;
  if (n >= 0xe0) {
    e.hidden = (n & 1) === 0;
    e.intangible = true;
  } else if (n >= 0xc0) {
    e.hidden = false;
    e.intangible = false;
    if (n === 0xd0) {
      const { dirIdx } = nesFaceLink(e, side);
      const vx16 = [0x0c, -0x0c][dirIdx];
      nesSpawnShot(side, e, 'fire', vx16, 0, dirIdx === 0 ? 8 : -8, 0xc0 - getNesY(e));
    }
  } else if (n >= 0xa0) {
    e.hidden = (n & 1) === 0;
    e.intangible = true;
  } else {
    e.hidden = true;
    e.intangible = true;
    e.x = side.cameraX + nesRand(side, e) + 8;
    e.hit = 0;
  }
}

// PRG4 $AE4F: Wizzrobe / Carock Mage (29 in palaceB).
export function updateWizzrobe(e, side) {
  e.state81 = 0;
  nesFaceLink(e, side);
  e.af = ((e.af ?? 0) - 1) & 0xff;
  const n = e.af;
  if (n >= 0xc0) {
    e.hidden = (n & 1) === 0;
    e.intangible = true;
  } else if (n >= 0x80) {
    e.hidden = false;
    e.intangible = false;
    if (n === 0xb0) {
      const { dirIdx } = nesFaceLink(e, side);
      nesSpawnShot(side, e, 'magic', [0x20, -0x20][dirIdx], 0, dirIdx === 0 ? 13 : -6, 0xc0 - getNesY(e));
    }
  } else if (n >= 0x40) {
    e.hidden = (n & 1) === 0;
    e.intangible = true;
  } else {
    e.hidden = true;
    e.intangible = true;
    e.hit = 0;
    let rx = nesRand(side, e);
    if (rx >= 0xe0) rx >>= 1;
    e.x = side.cameraX + rx + 8;
  }
}

// PRG4 $BA57: Guma (30 in palaceA) & $B0AD: Doomknocker (30 in palaceB).
export function updateGumaOrDoomknocker(e, side, room) {
  if ((side.tick & 0xff) === 0) e.vy16 = -0x30;
  const isGuma = e.kind === 'guma';
  if (isGuma && (e.af ?? 0) < 0xd8 && (e.af & 0x1f) === 0) {
    e.state81 = ((e.state81 ?? 0) + 1) % 3;
  }
  if ((e.af & 0x7f) === 0) {
    e.waitTimer = 0x10;
  }
  if (e.waitTimer === 1) {
    e.state81 = 1;
    const { dirIdx } = nesFaceLink(e, side);
    const vx16 = isGuma ? [8, -8][dirIdx] >> 1 : [16, -16][dirIdx];
    const vy16 = isGuma ? -0x2b : 0;
    const s = nesSpawnShot(side, e, 'mace', vx16, vy16);
    if (s) {
      if (isGuma) s.gravity = true;
      else s.reverseAt = 32; // PRG4 $AD0D: Doomknocker boomerang mace
    }
  }
  const dirBit = (e.af >> 6) & 1;
  e.vx16 = [8, -8][dirBit];
  nesGravity(e);
  e.af = ((e.af ?? 0) + 1) & 0xff;
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  if ((side.tick & 0x0f) === 0) nesFaceLink(e, side);
  e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
}

// PRG4 $965A: Stalfos (31, 35).
export function updateStalfos(e, side, room) {
  if (!e.af) {
    if (!e.state81 && nesScreenFlags(e, side) !== 0) {
      setNesY(e, 0x40);
      e.vx16 = 0;
      return;
    }
    e.af = 1;
  }
  if (e.state81 && (e.waitTimer ?? 0) === 0) {
    e.state81 = e.state81 === 2 ? 0 : e.state81 + 1;
    if (e.state81) e.waitTimer = 0x0f;
  }
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  const { dirIdx, dxByte } = nesFaceLink(e, side);
  const flags = e.nesFlags ?? 0;
  if (flags & 8) e.vy16 = 2;
  if (flags & 4) {
    if (!(flags & 3)) nesMoveX(e);
    nesSnapFloor(e);
    e.vx16 = 0;
    const inRange = u8(dxByte + 0x1e) < 0x3c;
    if (!inRange) {
      e.vx16 = [10, -14][dirIdx];
    } else if (e.vy16 === 0 && (e.waitTimer ?? 0) === 0 && !e.state81) {
      const r = nesRand(side, e) & 3;
      if (r === 0 && e.id === 35) {
        e.vy16 = -0x33; // $CD
        e.vx16 = [10, -14][dirIdx];
      } else {
        beginEnemyWindup(e,r===3?0:1,0x0f);
      }
    }
  } else if (!(flags & 3)) {
    nesMoveX(e);
  }
  e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
}

// PRG5 $9E6B: Fokkeru (29).
export function updateFokkeru(e, side, room) {
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  nesFaceLink(e, side);
  e.af = ((e.af ?? 0) + 1) & 0xff;
  if ((e.af & 0x3f) === 0) {
    const { dirIdx } = nesFaceLink(e, side);
    const s = nesSpawnShot(side, e, 'fire', [8, -8][dirIdx], -0x20);
    if (s) s.gravity = true;
  }
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    nesSnapFloor(e);
    const r = nesRand(side, e);
    const idx = (r >> 1) & 3;
    e.vx16 = [4, -4, 8, -8][idx];
    e.vy16 = (r & 1) ? -0x20 : -0x10;
  }
}

// PRG5 $A180: Giant Bot (30).
export function updateGiantBot(e, side, room, profile, visuals, makeChild) {
  if (e.hp < 0x30 && !e.splitDone) {
    e.splitDone = true;
    recordDefeat(side,e);
    e.dead = true;
    const dxOff = [4, 8, 0, 8, 4];
    for (let i = 0; i < 5; i++) {
      const child = makeChild(4, e.x - 8 + dxOff[i] + 8, getNesY(e) + dxOff[i] - 32);
      if (child) {
        child.vy16 = -0x30;
        child.hp = 2;
        child.maxHp = 2;
        child.vx16 = toInt8((nesRand(side, e, i) & 0x1f) - 0x10);
      }
    }
    return;
  }
  if (!e.state81) {
    if (nesScreenFlags(e, side) !== 0) return;
    const { dxByte } = nesFaceLink(e, side);
    if (u8(dxByte + 0x30) >= 0x60) return;
    e.state81 = 1;
  }
  if ((e.nesFlags ?? 0) & 4) {
    nesSnapFloor(e);
    e.vy16 = 0;
  }
  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) {
    if ((nesRand(side, e) & 7) === 0) {
      const { dirIdx } = nesFaceLink(e, side);
      e.vx16 = [16, -16][dirIdx];
      e.vy16 = -0x18;
    }
  } else {
    nesMoveX(e);
  }
}

// PRG5 $A234: Electric Barrier (32).
export function updateBarrier(e, side, profile) {
  if (e.af) return;
  if (profile.clearedPalaces.length >= 6 && side.hero.x >= 0xc0) {
    e.af = 3;
    e.dead = true;
  }
}

// PRG3 $9878 / $96E0: Town NPCs & Townsfolk Generator.
export function updateTownNpc(e, side, room, profile, visuals, makeChild) {
  if (e.id === 35) {
    // Townsfolk generator ($96E0).
    e.af = ((e.af ?? 0) + 1) & 0xff;
    if (e.af !== 0) return;
    if (side.actors.some((a) => a.generated && !a.dead && a.behavior === 'npc')) return;
    const r = nesRand(side, e);
    const id = 0x19 + (r & 3);
    const pick = r & 1;
    const x = side.cameraX + (pick === 0 ? -0x20 : 0x108) + 8;
    const child = makeChild(id, x, 0xb0 - 32);
    if (child) {
      const speeds = [16, -16, 12, -12, 8, -8, 12, -12];
      child.vx16 = speeds[(r & 3) * 2 + pick];
      child.facing = pick === 0 ? 1 : -1;
    }
    return;
  }
  if (e.id >= 19 && e.id <= 22 && (e.af ?? 0) & 0x80) {
    // Door-emerging villager ($97D9).
    if (e.af === 0x80) {
      if (Math.abs(side.hero.x - e.x) < 0x60 && (e.waitTimer ?? 0) === 0) {
        e.af = 0x81;
      }
    } else {
      e.af++;
      if (e.af >= 0xb0) {
        e.af = 0;
        e.waitTimer = 0x90;
      }
    }
    return;
  }
  if (e.vx16) {
    if ((e.waitTimer ?? 0) === 0) {
      nesReverseX(e);
      e.waitTimer = 0xe0;
    }
    if ((e.waitTimer ?? 0) >= 0x40 || e.id >= 29) {
      nesMoveX(e);
      nesProbeTiles(e, room, side);
      if ((e.nesFlags ?? 0) & 3) nesReverseX(e);
    }
    e.frame = ((side.tick >> 3) & 1);
  } else {
    e.frame = 0;
  }
}
