import {
  getNesY,
  nesFaceLink,
  nesGravity,
  nesMoveX,
  nesMoveY,
  nesOffscreenDespawn,
  nesPeekLink,
  nesProbeTiles,
  nesRand,
  nesReverseX,
  nesScreenFlags,
  nesSnapFloor,
  nesSpawnShot,
  nesStepPhysicsAndDespawn,
  nesStopWhenHit,
  setNesY,
  toInt8,
  u8,
} from './shared.js';
import { blocked } from '../side-physics.js';
import { beginEnemyWindup } from '../attack-cues.js';

// PRG7 $D19B / $DECE: integer pixel vertical motion with fractional acceleration.
function nesApplyPixelGravityMotion(e, accel, maxVy) {
  const vy = toInt8(e.vy16 ?? 0);
  setNesY(e, getNesY(e) + vy);
  const sum = (e.fracY ?? 0) + accel;
  e.fracY = sum & 0xff;
  let nextVy = toInt8(vy + (sum >= 256 ? 1 : 0));
  if (nextVy === maxVy) e.fracY = 0;
  e.vy16 = nextVy;
}

// PRG1 $9631: West fighter init.
export function initWestFighter(e) {
  e.af = ((e.af ?? 0) - 1) & 0xff;
}

// PRG1 $986C: Geldarm init.
export function initGeldarm(e) {
  e.af = 1;
  e.facing = 1;
  e.geldarmDir = 1;
  e.extension = 64;
  e.height = 72;
}

// PRG2 $97F3: Leever init.
export function initLeever(e, side) {
  e.waitTimer = nesRand(side, e);
  e.leeverHomeY = (getNesY(e) + 0x1c) & 0xff;
  setNesY(e, e.leeverHomeY);
  e.hidden = true;
  e.intangible = true;
}

// PRG1 $9972 / $9A15: Moblin (20-22), Daira (23-24), Goriya (25-27).
const WEST_MASK = [0x3f, 0x3f, 0x1f, 0x3f, 0x3f, 0x7f, 0x3f, 0x3f];
const WEST_DELAY_MASK = [3, 1, 1, 3, 7, 15, 7, 3];
const GORIYA_SHOT_Y = [16, 0];

export function updateWestFighter(e, side, room) {
  const i = e.id - 20;
  const isDaira = e.id === 23 || e.id === 24;
  const rand = nesRand(side, e);

  // Recoil knockback ($9B0A) + horizontal wall check ($9B22).
  if (e.recoil16) {
    let r = toInt8(e.recoil16);
    if (r > 0) r--;
    else r++;
    e.recoil16 = r;
    e.vx16 = r;
    if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  } else if (!((e.nesFlags ?? 0) & 3)) {
    nesMoveX(e);
  }

  if (isDaira) {
    // PRG1 $9AD1: Daira attack state progression.
    if (e.state81 && (e.waitTimer ?? 0) === 0) {
      e.state81++;
      const limit = e.id === 23 ? 4 : 3;
      if (e.state81 === limit) {
        e.state81 = 0;
      } else {
        if (e.state81 === 2 && e.id === 24) {
          const { dirIdx } = nesFaceLink(e, side);
          nesSpawnShot(side, e, 'axe', dirIdx === 0 ? 0x20 : -0x20, 0);
        }
        e.waitTimer = 5;
      }
    }
  } else {
    // PRG1 $9972: Moblin / Goriya attack & boomerang sequence.
    if (e.state81) {
      if ((e.waitTimer ?? 0) === 0) {
        if (e.id >= 25) {
          // Goriya throws boomerang.
          const { dirIdx } = nesFaceLink(e, side);
          const half = e.state81 >> 1;
          const vy16 = half ? -0x10 : (rand & 0x10);
          const s = nesSpawnShot(
            side,
            e,
            'boomerang',
            dirIdx === 0 ? 0x20 : -0x20,
            vy16,
            0,
            GORIYA_SHOT_Y[half] ?? 0,
            null,
            true,
          );
          if (s) {
            s.boomerang = true;
            s.boomerangDir = dirIdx;
            s.boomerangPhase = half;
            s.boomerangTimer = 0x20;
            s.ownerKey = e.key;
          }
          e.state81 = 0;
        } else {
          e.state81++;
          if (e.state81 === 3 || e.state81 >= 5) {
            e.state81 = 0;
          } else {
            if (e.state81 === 4 && e.id !== 21) {
              // Red Moblin (21) does not throw spear; Blue (22) & Orange (20) do (PRG1 $97F2).
              const { dirIdx } = nesFaceLink(e, side);
              const s = nesSpawnShot(side, e, 'spear', dirIdx === 0 ? 0x20 : -0x20, -0x18, 0, 5);
              if (s) {
                s.gravity = true;
                s.gravityStep = 0.125;
              }
              e.state81 = 5;
            }
            e.waitTimer = 0x10;
          }
        }
      }
    }
  }

  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);

  const { dirIdx, dxByte } = nesFaceLink(e, side);
  const reach = isDaira ? (e.id === 23 ? 0x1e : 0x37) : e.id === 20 || e.id >= 25 ? 0x60 : 0x16;
  const distU8 = u8(dxByte + reach);

  if (distU8 < reach * 2) {
    // In attack range.
    e.af = ((e.af ?? 0) + 1) & 0xff;
    const lockedWindup = e.state81 && (e.id === 21 || e.id === 22 || e.id >= 25);
    if ((e.af & WEST_MASK[i]) === 0 && !lockedWindup) {
      if ((rand & WEST_DELAY_MASK[i]) === 0) e.af = 0xe0;
      let nextState = 1;
      if (e.id === 20) nextState = 3;
      else if (isDaira) nextState = 1;
      else if (rand & 1) nextState = side.hero.crouch ? 3 : 1;
      else nextState = 1 + (rand & 2);
      beginEnemyWindup(e,nextState,0x18);
    }
    // Strafe / pace in melee range.
    const heroVx16 = Math.round((side.hero.vx ?? 0) * 16);
    let pace = heroVx16;
    if (!side.hero.wall && pace === 0) {
      pace = (side.tick & 0x40) ? 4 : -4;
    }
    e.vx16 = toInt8(pace) >> 1;
  } else {
    // Approach or lunge from mid-range.
    const approachOff = u8(dxByte + 0x50);
    if (approachOff < 0xa0) {
      if (e.id < 24 && !e.state81) {
        let nextState = 1;
        if (e.id === 20) nextState = 3;
        else if (isDaira) nextState = 1;
        else if (rand & 1) nextState = side.hero.crouch ? 3 : 1;
        else nextState = 1 + (rand & 2);
        beginEnemyWindup(e,nextState,0x18);
      }
      nesFaceLink(e, side);
    }
    e.vx16 = [16, -16][dirIdx];
  }
  e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
}

// PRG1 $98C3: Lowder (28).
export function updateLowder(e, side, room) {
  if (nesStopWhenHit(e)) return;
  nesStepPhysicsAndDespawn(e, room, side);
  const savedVx = e.vx16 ?? 0;
  const { dirIdx } = nesPeekLink(e, side);
  const towardDir = dirIdx === 0 ? 1 : -1;
  if (towardDir === e.facing) {
    e.vx16 = toInt8(savedVx << 1);
  }
  nesMoveX(e);
  e.vx16 = savedVx;

  if (Math.floor(side.hero.y + 0x10) === Math.floor(getNesY(e)) && (e.waitTimer ?? 0) === 0) {
    e.waitTimer = 0xa0;
    const { dirIdx: d } = nesFaceLink(e, side);
    e.vx16 = [8, -8][d];
  }

  const flags = e.nesFlags ?? 0;
  if ((flags & 4) && !(flags & 3)) {
    nesSnapFloor(e);
    e.state81 = 0;
    return;
  }
  if (flags & 4) nesSnapFloor(e);

  if (e.state81) {
    nesApplyPixelGravityMotion(e, 0x20, 3);
  } else {
    e.state81 = 1;
    nesReverseX(e);
    nesMoveX(e);
    nesMoveX(e);
  }
}

// PRG1 $987E: Megmat (31).
export function updateMegmat(e, side, room) {
  if (nesStopWhenHit(e)) return;
  const flags = e.nesFlags ?? 0;
  if (flags & 8) {
    e.vy16 = 0;
    setNesY(e, getNesY(e) + 1);
  }
  if (flags & 3) nesReverseX(e);
  nesMoveX(e);
  if (flags & 4) {
    e.vy16 = toInt8([-5, -4][nesRand(side, e) & 1]);
    const { dirIdx } = nesFaceLink(e, side);
    e.vx16 = [8, -8][dirIdx];
  }
  nesApplyPixelGravityMotion(e, 0x30, 0x30);
  nesStepPhysicsAndDespawn(e, room, side);
}

// PRG1 $9BB5: Geldarm (32).
export function updateGeldarm(e, side) {
  let ext = e.extension ?? 64;
  const gDir = e.geldarmDir ?? 1;
  if ((e.af ?? 0) === 0) {
    if (gDir === 1) {
      ext = Math.max(0, ext - 1);
      if (ext === 0) {
        e.waitTimer = 0x80;
        e.geldarmDir = 0;
      }
    } else if ((e.waitTimer ?? 0) === 0) {
      ext = Math.min(64, ext + 2);
      e.waitTimer = 5;
      if (ext >= 64) {
        e.af = 1;
        e.geldarmDir = 1;
      }
    }
  }
  e.extension = ext;
  e.height = 8 + ext;
  nesOffscreenDespawn(e, side);
}

// PRG1 $9B31 / $992F: Moby Source (29) & Dumb Moblin Source (33).
export function updateWestGenerator(e, side, room, profile, visuals, makeChild) {
  if ((side.tick & 0x7f) !== 0) return;
  const pick = nesRand(side, e) & 1;
  const isRunner = e.id === 33;
  const xOff = isRunner ? (pick === 0 ? 0 : 248) : (pick === 0 ? 48 : 208);
  const nesY = isRunner ? 0xa0 : 0x20;
  const child = makeChild(isRunner ? 34 : 30, side.cameraX + xOff + 8, nesY - 32);
  if (!child) return;
  if (isRunner) {
    child.hp = Math.max(1, (child.hp ?? 2) - 1);
    child.maxHp = child.hp;
    const dirIdx = child.facing === 1 ? 0 : 1;
    child.vx16 = [16, -16][dirIdx];
  } else {
    child.hp = 3;
    child.maxHp = 3;
    child.vy16 = 0x20;
    child.vx16 = 0;
  }
}

// PRG1 $9B94: Moby (30).
export function updateMoby(e, side, room) {
  if (nesStopWhenHit(e)) return;
  if (getNesY(e) >= side.hero.y) {
    const dirIdx = e.facing === 1 ? 0 : 1;
    e.vx16 = [0x20, -0x20][dirIdx];
    e.vy16 = 0;
  }
  nesMoveY(e);
  nesMoveX(e);
  nesProbeTiles(e, room, side);
  nesOffscreenDespawn(e, side);
}

// PRG1 $994F: Dumb Moblin / Spear Runner (34).
export function updateDumbMoblin(e, side, room) {
  if (e.stride && Math.sign(e.vx16 || 0) !== Math.sign(e.stride)) {
    e.facing = Math.sign(e.stride);
    e.vx16 = e.facing * 16;
  }
  e.waitTimer = 8;
  if (nesStopWhenHit(e)) return;
  nesStepPhysicsAndDespawn(e, room, side);
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  nesGravity(e);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);
  e.frame = (side.tick >> 3) & 3;
}

// PRG2 $9805: Tektite (20).
export function updateTektite(e, side, room) {
  if (nesStopWhenHit(e)) return;
  const vy = u8(e.vy16 ?? 0);
  if (vy === 0 || (vy & 2) !== 0) {
    e.af = ((e.af ?? 0) + 1) & 0xff;
    if (e.af === 0x11) e.af = 0xf1;
  }
  if (e.af === 0xf8 && (nesRand(side, e) & 1) && ((e.nesFlags ?? 0) & 4)) {
    e.vy16 = -0x3b; // $C5
    setNesY(e, getNesY(e) - 1);
  }
  nesProbeTiles(e, room, side);
  if ((e.vy16 ?? 0) >= 0 && ((e.nesFlags ?? 0) & 4)) nesSnapFloor(e);
  else nesGravity(e);
  if ((e.nesFlags ?? 0) & 3) nesReverseX(e);

  if (e.vy16 === 0) {
    nesFaceLink(e, side);
    if (!((e.nesFlags ?? 0) & 4)) {
      e.vx16 = [16, -16][e.facing === 1 ? 0 : 1];
      nesMoveX(e);
    }
  } else {
    e.vx16 = [16, -16][e.facing === 1 ? 0 : 1];
    nesMoveX(e);
  }
  if ((side.tick & 0x3f) === 0 && (nesRand(side, e) & 1) === 0) {
    const { dirIdx } = nesFaceLink(e, side);
    nesSpawnShot(side, e, 'fire', dirIdx === 0 ? 0x20 : -0x20, 0);
  }
  nesOffscreenDespawn(e, side);
  e.frame = e.vy16 !== 0 ? 1 : 0;
}

// PRG2 $98BC: Girubokku (21).
export function updateGirubokku(e, side, room) {
  if ((e.waitTimer ?? 0) > 0) return;
  const af = e.af ?? 0;
  if (af & 0x20) {
    const yIdx = (af & 0x40) ? 1 : 0;
    e.vy16 = [8, -8][yIdx];
    nesMoveY(e);
  }
  e.af = (af + 1) & 0xff;
  if ((e.af & 0x3f) === 0) nesFaceLink(e, side);
  e.vx16 = [8, -8][e.facing === 1 ? 0 : 1];
  nesMoveX(e);
  nesProbeTiles(e, room, side);
  nesOffscreenDespawn(e, side);
  if ((nesRand(side, e) & 0x1f) === 0) e.waitTimer = 0x3f;
}

// PRG2 $9910: Leever (22).
export function updateLeever(e, side, room) {
  if (nesStopWhenHit(e)) return;
  nesProbeTiles(e, room ?? { widthPx: side.widthPx, solid: [] }, side);
  const phase = (e.af ?? 0) & 3;
  if (phase === 0) {
    e.hidden = true;
    e.intangible = true;
    if ((e.waitTimer ?? 0) === 0) {
      e.waitTimer = 0x50;
      e.x = side.cameraX + nesRand(side, e) + 8;
      const { dirIdx } = nesFaceLink(e, side);
      e.vx16 = [16, -16][dirIdx];
      setNesY(e, e.leeverHomeY ?? getNesY(e));
      e.af = 1;
    }
  } else if (phase === 1) {
    e.hidden = false;
    e.intangible = (e.waitTimer ?? 0) >= 0x1c;
    if ((e.waitTimer ?? 0) === 0) {
      e.af = 2;
      e.waitTimer = (nesRand(side, e) >> 1) | 0x30;
    } else if (e.waitTimer < 0x1c) {
      const home = e.leeverHomeY ?? getNesY(e);
      setNesY(e, Math.max(home - 0x1c, getNesY(e) - 1));
    }
  } else if (phase === 2) {
    e.hidden = false;
    e.intangible = false;
    nesMoveX(e);
    if ((e.waitTimer ?? 0) === 0) {
      e.af = 3;
      e.waitTimer = 0x20;
    }
  } else {
    e.hidden = false;
    e.intangible = (e.waitTimer ?? 0) < 0x0a;
    if ((e.waitTimer ?? 0) === 0) {
      e.af = 0;
      e.waitTimer = (nesRand(side, e) >> 1) | 0x30;
    } else if (e.waitTimer & 1) {
      setNesY(e, getNesY(e) + 1);
    }
  }
  nesOffscreenDespawn(e, side);
}

// PRG2 $9989: Boon (23).
export function updateBoon(e, side) {
  if (getNesY(e) < 0x70 && (side.tick & 0x1f) === 0) {
    const s = nesSpawnShot(side, e, 'rock', 0, 0);
    if (s) s.gravity = true;
  }
  e.facing = (e.vx16 ?? 0) < 0 ? -1 : 1;
  if (nesStopWhenHit(e)) return;
  if ((e.af ?? 0) === 0) {
    e.state81 = 0;
    setNesY(e, 0x30);
    e.x = side.cameraX + nesRand(side, e) + 8;
    e.waitTimer = 0x20;
    e.af = 1;
    return;
  }
  if (nesScreenFlags(e, side) & 0xcc) {
    e.af = 0;
    return;
  }
  if ((e.waitTimer ?? 0) === 0) {
    const r = nesRand(side, e);
    e.waitTimer = (r & 0x0f) | 8;
    e.state81 = r & 3;
  }
  const st = e.state81 ?? 0;
  if (st < 2) {
    e.vy16 = [0x20, -0x20][st];
    nesMoveY(e);
  } else {
    e.vx16 = [0x20, -0x20][st - 2];
    nesMoveX(e);
  }
}

// PRG2 $9B09: 4-phase back-up -> pause -> lunge -> pause horizontal rhythm.
function zoraPhaseVx(e) {
  const dirIdx = e.facing === 1 ? 0 : 1;
  const base = dirIdx === 0 ? -8 : 8; // $9A24/$9A25: retreat slowly
  const phase = ((e.af ?? 0) >> 6) & 3;
  if (phase === 0) return base;
  if (phase === 2) return toInt8(((base << 1) ^ 0xff) & 0xff);
  return 0;
}

// PRG2 $9A2A: Zora (24).
export function updateZora(e, side, room) {
  if ((side.tick & 0x3f) === 0 && (nesRand(side, e) & 1)) {
    e.state81 = 0x0a;
  }
  nesProbeTiles(e, room, side);
  if ((e.vy16 ?? 0) >= 0 && ((e.nesFlags ?? 0) & 4)) nesSnapFloor(e);
  else nesGravity(e);
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);

  if ((side.tick & 0x3f) === 0) nesFaceLink(e, side);
  e.vx16 = 0;
  if ((e.waitTimer ?? 0) === 0) {
    if ((side.tick & 0xff) === 0) e.waitTimer = 0x50;
    else {
      e.af = ((e.af ?? 0) + 1) & 0xff;
      e.vx16 = zoraPhaseVx(e);
    }
  }
  if (e.state81) {
    e.state81--;
    if (e.state81 === 0) {
      const { dirIdx } = nesFaceLink(e, side);
      const yOff = (e.waitTimer ?? 0) === 0 ? 16 : 4;
      nesSpawnShot(side, e, 'fire', dirIdx === 0 ? 0x20 : -0x20, 0, 0, yOff);
    }
  }
  nesOffscreenDespawn(e, side);
}

// PRG2 $9AAE: Aru Lowder (25).
export function updateAruLowder(e, side, room) {
  nesProbeTiles(e, room, side);
  if ((e.vy16 ?? 0) >= 0 && ((e.nesFlags ?? 0) & 4)) nesSnapFloor(e);
  else nesGravity(e);

  if (e.state81) {
    e.state81--;
  } else {
    e.frame = (side.tick >> 3) & 1;
  }
  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);
  if ((side.tick & 0x3f) === 0) nesFaceLink(e, side);
  if ((~nesRand(side, e) & 0xfc) === 0) e.state81 = 0x20;
  if ((nesRand(side, e, 1) & 0x3f) === 0) e.waitTimer = 0x10;
  e.vx16 = 0;
  e.af = ((e.af ?? 0) + 1) & 0xff;
  e.vx16 = zoraPhaseVx(e);
  if (e.waitTimer === 8) {
    const dirIdx = e.facing === 1 ? 0 : 1;
    nesSpawnShot(side, e, 'orb', dirIdx === 0 ? 0x20 : -0x20, 0);
  }
  nesOffscreenDespawn(e, side);
}

// PRG2 $9B56 / $9B90: Lizalfos Orange (27), Red (26), Blue (28).
export function updateLizalfos(e, side, room) {
  const isOrange = e.id === 27;
  const maxState = isOrange ? 7 : 4;
  // PRG2 $9B88: attack mask [$3F, $1F, $3F]; $9B8D: reach [$18, $18, $40].
  const reach = e.id === 28 ? 0x40 : 0x18;
  const attackMask = isOrange ? 0x1f : 0x3f;
  const rand = nesRand(side, e);

  if (e.state81 && (e.waitTimer ?? 0) === 0) {
    e.state81++;
    if (e.state81 >= maxState) {
      e.state81 = 0;
    } else {
      if (e.state81 === 2 && e.id === 28) {
        const { dirIdx } = nesFaceLink(e, side);
        nesSpawnShot(side, e, 'mace', dirIdx === 0 ? 0x20 : -0x20, 0);
      }
      beginEnemyWindup(e,e.state81,0x0c);
    }
  }

  // Guard high/low adaptation on stab start.
  if ((side.hero.attack === 51 || side.hero.attack === 13) && (rand & 3) !== 0) {
    e.armorLow = Boolean(side.hero.crouch);
  }

  nesGravity(e);
  nesStepPhysicsAndDespawn(e, room, side);
  if ((e.nesFlags ?? 0) & 4) nesSnapFloor(e);

  if (!((e.nesFlags ?? 0) & 3)) nesMoveX(e);

  const { dirIdx, dxByte } = nesFaceLink(e, side);
  const inReach = u8(dxByte + reach) < reach * 2;
  if (inReach) {
    if (!e.state81) {
      if (side.hero.attack && Math.floor(side.hero.y) !== Math.floor(getNesY(e))) {
        e.armorLow = !(side.hero.y + 10 < getNesY(e));
      }
      e.af = ((e.af ?? 0) + 1) & 0xff;
      if ((e.af & attackMask) === 0) {
        if ((rand & 3) === 0) e.af = 0xc0;
        let st = 1;
        if (isOrange) {
          st = (rand & 1) ? 4 : (side.hero.crouch ? 4 : 1);
        }
        beginEnemyWindup(e,st,0x18);
      }
    }
    const pace = side.hero.wall ? 0 : Math.round((side.hero.vx ?? 0) * 16) || ((side.tick & 0x40) ? 4 : -4);
    e.vx16 = toInt8(pace) >> 1;
  } else {
    if (u8(dxByte + 0x50) < 0xa0) {
      if (!e.state81) {
        beginEnemyWindup(e,1,0x18);
      }
      nesFaceLink(e, side);
    }
    e.vx16 = [16, -16][dirIdx];
  }
  e.frame = e.state81 ? 1 : (side.tick >> 3) & 1;
}

// PRG2 $9730: Lizalfos Rock Tossing (29).
const LIZ_ROCK_VY = [-36, -28, -20, -12, -8, 0, 0, 0]; // $9728
export function updateLizalfosRock(e, side) {
  const { dirIdx, dxByte } = nesFaceLink(e, side);
  if (e.state81) {
    if ((e.throwWait ?? 0) === 0) {
      if (e.state81 === 1) {
        e.state81 = 2;
        e.throwWait = 0x10;
        let absDx = toInt8(dxByte);
        if (absDx < 0) absDx = ~absDx & 0xff;
        let vxMag = (absDx >> 2) & 0x3f;
        const vx16 = dirIdx === 0 ? vxMag : (~vxMag) & 0xff;
        const vyIdx = Math.min(7, Math.max(0, Math.floor(side.hero.y) >> 5));
        const s = nesSpawnShot(side, e, 'rock', vx16, LIZ_ROCK_VY[vyIdx]);
        if (s) s.gravity = true;
      } else {
        e.state81 = 0;
      }
    } else {
      e.throwWait--;
    }
  }
  const phase = (e.af ?? 0) & 3;
  if (phase === 0) {
    e.hidden = true;
    e.intangible = true;
    if ((e.waitTimer ?? 0) === 0) {
      const r = nesRand(side, e);
      const xOff = ((r >> 1) + 0x40 + Math.round((side.hero.vx ?? 0) * 16) * 3) & 0xff;
      e.x = side.cameraX + xOff + 8;
      e.waitTimer = (xOff & 0x1f) + 0x24;
      e.af = 1;
    }
  } else if (phase === 1) {
    e.hidden = false;
    e.intangible = true;
    if ((e.waitTimer ?? 0) === 0) {
      e.af = 2;
    } else if (getNesY(e) >= 0x4c) {
      setNesY(e, getNesY(e) - 1);
    }
  } else if (phase === 2) {
    e.hidden = false;
    e.intangible = false;
    if (getNesY(e) >= 0x45) {
      setNesY(e, getNesY(e) - 1);
    } else {
      e.waitTimer = (nesRand(side, e) >> 1) | 0x40;
      e.af = 3;
    }
  } else {
    e.hidden = false;
    if ((e.waitTimer ?? 0) === 0) {
      e.waitTimer = (nesRand(side, e) >> 1) | 0x40;
      e.af = 0;
    } else if (e.waitTimer >= 0x11) {
      if (!e.state81) {
        e.state81 = 1;
        e.throwWait = 0x10;
      }
    } else {
      setNesY(e, getNesY(e) + 1);
    }
  }
  nesOffscreenDespawn(e, side);
}
