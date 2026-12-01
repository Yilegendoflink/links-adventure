import rules from './side-rules.json' with { type: 'json' };
import lockLayouts from './palace-lock-layouts.json' with { type: 'json' };
import {hasGuardAttack,restoreAttackWarnings} from './attack-cues.js';
import { clamp } from './side-physics.js';
import { initializeBoss, stepBoss, updateFloatingHelmet } from './side-bosses.js';
import {
  getNesY,
  setNesY,
  initDeeler,
  initRedJar,
  nesFaceLink,
  nesOffscreenDespawn,
  nesRand,
  updateAche,
  updateBago0,
  updateBago1,
  updateBagoGenerator,
  updateBit,
  updateBot,
  updateDeeler,
  updateDesertRocks,
  updateFairy,
  updateMoa,
  updateMyu,
  updateOctorok,
  updateRaisingBubbles,
  updateRedJar,
} from './enemies/shared.js';
import {
  initGeldarm,
  initLeever,
  initWestFighter,
  updateAruLowder,
  updateBoon,
  updateDumbMoblin,
  updateGeldarm,
  updateGirubokku,
  updateLeever,
  updateLizalfos,
  updateLizalfosRock,
  updateLowder,
  updateMegmat,
  updateMoby,
  updateTektite,
  updateWestFighter,
  updateWestGenerator,
  updateZora,
} from './enemies/overworld-side.js';
import {
  initFloater,
  initPalaceBubble,
  initPalaceJar,
  initShooter,
  initTinsuit,
  initTownNpc,
  updateBarrier,
  updateBlockGenerator,
  updateBubble,
  updateDrippingColumn,
  updateFallingBlock,
  updateFokkeru,
  updateGiantBot,
  updateGumaOrDoomknocker,
  updateKnight,
  updateMago,
  updateMau,
  updateMauGenerator,
  updatePalaceMoa,
  updateShooter,
  updateSineFloater,
  updateStalfos,
  updateTinsuit,
  updateTinsuitGenerator,
  updateTownNpc,
  updateWizzrobe,
} from './enemies/palace.js';

// Each row is indexed by its original region-specific spawn ID.
const base = 'fairy red_jar locked_door myu bot bit moa ache none none acheman bubble_source rock_source deeler deeler_red fish_source bago octorok_jump octorok elevator';
const west = base + ' moblin moblin_red moblin_blue daira daira_red goriya goriya_red goriya_blue lowder moby_source moby megmat geldarm moblin_source moblin_small';
const east = base + ' tektite girubokku leever boon zora aru_lowder lizalfos_red lizalfos lizalfos_blue lizalfos_rock';
const town = 'fairy red_jar locked_door ache bit bot moa acheman lady lady talker talker sign river_man lumberjack wise_man kid woman old_woman woodsman woman old_woman lady healer magic_woman woodsman woman old_woman lady woodsman lad lad lady sign sign townsfolk_source';
const palace = 'fairy red_jar locked_door myu bot hidden_jar bubble moa block_source block ra tinsuit_source tinsuit drip bubble fish_source bago rope rope elevator crystal_slot crystal energy_orb energy_orb iron_knuckle iron_knuckle_red iron_knuckle_blue mau_source mau mago guma stalfos horsehead helmethead floating_helmet stalfos';
const great = 'fairy red_jar locked_door myu bot hidden_jar moa ache none none acheman fire_source rock_source deeler deeler_red fish_source fire_bago fire_rope fire_rope elevator bubble bubble ra big_bubble fokka fokka_red fokka_blue none none fokkeru giant_bot none barrier none thunderbird dark_link';
const kinds = Object.fromEntries(Object.entries({ west, east, town, palaceA: palace, palaceB: palace, great }).map(([k, v]) => [k, v.split(' ')]));
Object.assign(kinds.palaceB, { 10: 'rebonack_foot', 11: 'bouncer_source', 12: 'bouncer', 15: 'ra', 16: 'red_jar', 29: 'carock_mage', 30: 'doomknocker', 32: 'rebonack', 33: 'barba', 34: 'carock' });

// PRG1/2/3/4/5 $9541 ($AA41 for palaceB): size offset (low nibble) + respawn/immune flags.
const OTHER_ATTR = {
  west: [0x96, 0x86, 0x96, 0x46, 0x46, 0x46, 0x06, 0x40, 0x96, 0x06, 0x40, 0x90, 0x90, 0x06, 0x06, 0x90, 0x06, 0x06, 0x06, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x06, 0x96, 0x06, 0x06, 0x00, 0x00, 0x00, 0x00],
  east: [0x96, 0x86, 0x96, 0x46, 0x46, 0x46, 0x06, 0x46, 0x96, 0x86, 0x40, 0x90, 0x90, 0x06, 0x06, 0x90, 0x06, 0x06, 0x06, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  town: [0x86, 0x86, 0x86, 0x06, 0x06, 0x06, 0x06, 0x00, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80],
  palaceA: [0x96, 0x86, 0x96, 0x46, 0x46, 0x86, 0x46, 0x40, 0x90, 0x86, 0x40, 0x80, 0x40, 0x90, 0x46, 0x90, 0x06, 0x06, 0x06, 0x90, 0x90, 0x90, 0x90, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0xc0, 0x80, 0x00],
  palaceB: [0x96, 0x86, 0x96, 0x46, 0x46, 0x46, 0x06, 0x06, 0x90, 0x86, 0xc0, 0x90, 0x40, 0x90, 0x06, 0x40, 0x56, 0x06, 0x06, 0x90, 0x90, 0x90, 0x90, 0x90, 0x00, 0x00, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00, 0xc0, 0xc0, 0xc0, 0x00],
  great: [0x96, 0x86, 0x96, 0x46, 0x46, 0x46, 0x06, 0x40, 0x90, 0x86, 0x00, 0x90, 0x90, 0x06, 0x06, 0x90, 0x06, 0x06, 0x06, 0x90, 0xc6, 0xc6, 0xc0, 0xc6, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x80, 0x06, 0x96, 0x06, 0x26, 0x86],
};

const bosses = new Set(['horsehead', 'helmethead', 'gooma', 'rebonack', 'barba', 'carock', 'thunderbird', 'dark_link']);
export function family(group) {
  if (group.includes('town')) return 'town';
  if (group.includes('great') || group === 'palace-7') return 'great';
  if (group.includes('palace')) return /3-4-6|palace-[346]$/.test(group) ? 'palaceB' : 'palaceA';
  return /east|maze/.test(group) ? 'east' : 'west';
}
const walkers = /myu|lowder|geldarm|^bit$/;
const flyers = /moa|ache|moby$|bago|boon|girubokku|bubble$|big_bubble|floating_helmet|^ra$/;
const shooters = /moblin|goriya|daira_red|octorok|rope|zora|guma|doomknocker|lizalfos_(rock|red|blue)|energy_orb/;
const guards = /iron_knuckle|fokka|lizalfos($|_red|_blue)|rebonack_foot/;
const stationary = new Set(['red_jar', 'hidden_jar', 'locked_door', 'elevator', 'crystal_slot', 'crystal', 'barrier', 'drip', 'block', 'none']);

function ai(kind, table, id) {
  if (kind.endsWith('_source')) return 'source';
  if (['energy_orb', 'drip'].includes(kind)) return 'trap';
  if (kind === 'none' || stationary.has(kind)) return 'object';
  if (kind === 'fairy') return 'fairy';
  if (table === 'town' && id >= 8) return 'npc';
  if (bosses.has(kind)) return 'boss';
  if (kind.startsWith('deeler')) return 'thread';
  if (kind === 'moblin_small') return 'rush';
  if (kind === 'daira' || kind === 'daira_red') return 'shoot';
  if (flyers.test(kind)) return 'fly';
  if (guards.test(kind)) return 'guard';
  if (shooters.test(kind)) return 'shoot';
  if (/mago|carock_mage|fokkeru/.test(kind)) return 'caster';
  if (walkers.test(kind)) return 'walk';
  return 'hop';
}

// Dark Link's ground probe is 16 pixels above its NES Y coordinate.
const darkLinkFeetOffset = 16;

function bodySize(kind, behavior, sprite, table, id) {
  const tall = behavior === 'npc' || behavior === 'guard' || behavior === 'rush' || kind === 'stalfos' || bosses.has(kind);
  const height = behavior === 'thread' ? 16 : sprite?.height || (tall ? 32 : 16);
  const halfWidth = clamp((sprite?.width || 16) / 2 - 2, 4, 13);
  // Exact OAM-to-NES $2A offset measured from ROM sprite drawing ($EF11).
  let feetOffset = height;
  if (id === 0) feetOffset = 25;
  else if (id === 2) feetOffset = 47;
  else if (table === 'east' && id === 24) feetOffset = 32;
  else if (table === 'town' && id === 16) feetOffset = 32;
  else if ((table === 'palaceA' || table === 'palaceB') && id === 12) feetOffset = 33;
  else if ((table === 'palaceA' || table === 'palaceB') && id === 13) feetOffset = 30;
  else if (table === 'palaceA' && (id === 32 || id === 33)) feetOffset = 32;
  else if (kind === 'dark_link') feetOffset = darkLinkFeetOffset;
  return { height, halfWidth, feetOffset };
}

export function restoreActorState(side, visuals, profile) {
  restoreAttackWarnings(side);
  for (const e of side.actors) {
    if (e.generated) {
      delete e.spawnIndex;
      delete e.spawnHandled;
    }
    if (e.kind === 'moblin_small' && e.behavior === 'shoot') e.behavior = 'rush';
    if (e.kind === 'daira' || e.kind === 'daira_red') e.behavior = 'shoot';
    if (e.kind === 'moa' && side.group === 'east-hyrule') e.invisible = !profile.inventory.cross;
    if (e.generated && visuals[e.id] && e.kind !== 'bot' && e.behavior !== 'helmet') {
      Object.assign(e, bodySize(e.kind, e.behavior, visuals[e.id], family(side.group), e.id));
    }
    if (e.behavior === 'thread' && e.height > 16) {
      e.originY -= e.height - 16;
      e.y = e.originY;
      e.height = 16;
      e.phase = 0;
    }
    e.otherAttr ??= OTHER_ATTR[family(side.group)]?.[e.id] ?? 0;
    e.feetOffset ??= e.height;
    if (e.kind === 'dark_link' && e.feetOffset !== darkLinkFeetOffset) {
      const nesY = getNesY(e);
      e.feetOffset = darkLinkFeetOffset;
      setNesY(e, nesY);
    }
    if (e.kind === 'horsehead' && e.feetOffset !== 32) {
      const nesY = getNesY(e);
      e.feetOffset = 32;
      setNesY(e, nesY);
    }
    e.vx16 ??= Math.round((e.vx ?? 0) * 16);
    e.vy16 ??= Math.round((e.vy ?? 0) * 16);
  }
}

export function makeActor(source, index, side, room, profile, visuals = {}) {
  const table = family(side.group);
  const id = source.id;
  let kind = kinds[table][id] || 'none';
  if (kind === 'helmethead' && side.palaceId === 5) kind = 'gooma';
  const behavior = ai(kind, table, id);
  const info = rules[table];
  const { height, halfWidth, feetOffset } = bodySize(kind, behavior, visuals[id], table, id);
  const x = source.x + 8;
  const y = source.y + feetOffset;
  const key = side.key + ':actor:' + index;
  const dead = Boolean(profile.collected[key] || (bosses.has(kind) && profile.defeatedBosses[key]));
  const hp = info.hp[id] || (bosses.has(kind) ? 64 : 2);
  const actor = {
    id,
    key,
    kind,
    behavior,
    slot: typeof index === 'number' ? index % 6 : 0,
    x,
    y,
    originX: x,
    originY: y,
    height,
    halfWidth,
    feetOffset,
    otherAttr: OTHER_ATTR[table]?.[id] ?? 0,
    vx: 0,
    vy: 0,
    vx16: 0,
    vy16: 0,
    fracX: 0,
    fracY: 0,
    af: 0,
    state81: 0,
    waitTimer: 0,
    nesFlags: 0,
    recoil16: 0,
    hp,
    maxHp: hp,
    vulnerability: info.vulnerability[id] || 0,
    experience: rules.exp[(info.attributes[id] || 0) & 15],
    facing: -1,
    frame: 0,
    age: 0,
    hit: 0,
    wait: 40 + ((typeof index === 'number' ? index : 0) * 29) % 71,
    grounded: false,
    wall: false,
    armorLow: false,
    boss: bosses.has(kind),
    vulnerable: kind !== 'thunderbird',
    dead,
    hidden: behavior === 'source' || kind === 'none' || kind === 'sign',
    hostile: !['source', 'object', 'npc', 'fairy', 'trap'].includes(behavior),
    phase: 0,
  };
  if (kind === 'hidden_jar') actor.hidden = true;
  if (kind === 'moa' && (side.group === 'east-hyrule' || (table === 'town' && side.townId === 7))) {
    actor.invisible = !profile.inventory.cross;
  }

  // PRG7 $D68B / $D5F9 initial facing & horizontal speed relative to Link.
  if (side.hero) {
    const { dirIdx } = nesFaceLink(actor, side);
    actor.vx16 = dirIdx === 0 ? 8 : -8;
    actor.vx = actor.vx16 / 16;
  }
  if (kind === 'moblin_small') {
    actor.vx16 = actor.facing === 1 ? 16 : -16;
    actor.vx = actor.vx16 / 16;
  }

  // Bank-specific NES Init routines ($6D45,Y).
  if (id === 1 && table !== 'town' && table !== 'great') initRedJar(actor, table === 'east');
  if (kind.startsWith('deeler')) initDeeler(actor);
  if (table === 'west' && id >= 20 && id <= 27) initWestFighter(actor);
  if (kind === 'geldarm') initGeldarm(actor);
  if (kind === 'leever') initLeever(actor, side);
  if ((table === 'palaceA' || table === 'palaceB') && (id === 6 || id === 14)) initPalaceBubble(actor, id === 14);
  if (table === 'great' && (id === 20 || id === 21 || id === 23)) initPalaceBubble(actor, id === 21);
  if (table === 'palaceA' && id === 12) initTinsuit(actor);
  if (table === 'palaceB' && id === 12) initTinsuit(actor);
  if ((table === 'palaceA' || table === 'palaceB') && (id === 22 || id === 23)) initShooter(actor);
  if (table === 'palaceA' && id === 10) initFloater(actor, side, 0x20, 0x10, 0x30);
  if (table === 'palaceB' && id === 15) initFloater(actor, side, 0x24, 0x18, 0x2e);
  if (table === 'great' && id === 22) initFloater(actor, side, 0x30, 0x18, 0x38);
  if (table === 'palaceB' && id === 16) initPalaceJar(actor);
  if (behavior === 'npc') initTownNpc(actor, side);
  initializeBoss(actor, profile);
  return actor;
}

export function addPalaceLocks(side, room, profile, visuals) {
  if (!side.palaceId) return;
  const group = [1, 2, 5].includes(side.palaceId) ? 'palaces-1-2-5' :
    side.palaceId === 7 ? 'great-palace' : 'palaces-3-4-6';
  for (const [x, top] of lockLayouts[group][side.slot] ?? []) {
    const id = 'lock-' + x + '-' + top;
    if (side.actors.some(a => a.key === side.key + ':actor:' + id)) continue;
    const door = makeActor({id: 2, x, y: top}, id, side, room, profile, visuals);
    door.y = door.originY = top + 48;
    door.height = door.feetOffset = 48;
    side.actors.push(door);
  }
}

// PRG7 $D603 / $DD3D: leading-edge scroll spawning & offscreen respawn.
export function syncSpawns(side, room, profile, visuals = {}, initial = false) {
  if (!side.spawns?.length) return;

  // Release despawned or eligible-for-respawn slots.
  const kept = [];
  for (const a of side.actors) {
    if (a.despawned) {
      if (!a.generated && a.spawnIndex !== undefined && !side.spawns[a.spawnIndex]?.permanentlyDead) {
        side.spawns[a.spawnIndex].active = false;
      }
      continue;
    }
    if (a.dead && !a.generated && a.spawnIndex !== undefined && !a.spawnHandled) {
      a.spawnHandled = true;
      const s = side.spawns[a.spawnIndex];
      if (s && !s.permanentlyDead) {
        if ((a.otherAttr & 0x40) === 0 || a.boss) s.permanentlyDead = true;
        else s.active = false;
      }
    }
    kept.push(a);
  }
  side.actors = kept;

  const table = family(side.group);
  const cam = side.cameraX ?? 0;
  const prev = initial ? cam : (side.prevCamX ?? cam);
  const delta = cam - prev;
  side.prevCamX = cam;
  const activeCount = () => side.actors.filter((a) => !a.dead && !a.despawned && a.kind !== 'elevator' && a.kind !== 'locked_door').length;

  for (const s of side.spawns) {
    if (s.active || s.permanentlyDead) continue;
    const kind = kinds[table]?.[s.id] || 'none';
    const isPersistent =
      s.id === 19 ||
      s.id === 2 ||
      bosses.has(kind) ||
      ((table === 'palaceA' || table === 'palaceB') && (s.id === 20 || s.id === 21)) ||
      (table === 'great' && s.id === 32);
    const shouldSpawn = isPersistent
      ? true
      : initial
        ? s.x >= cam - 32 && s.x < cam + 288
        : delta > 0
          ? s.x >= Math.max(prev + 256, cam + 240) && s.x <= cam + 288
          : delta < 0
            ? s.x < prev - 16 && s.x >= cam - 32
            : false;
    if (shouldSpawn) {
      if (!isPersistent && activeCount() >= 6) continue;
      s.active = true;
      const actor = makeActor(s, s.index, side, room, profile, visuals);
      actor.spawnIndex = s.index;
      if (actor.dead) {
        actor.spawnHandled = true;
        s.permanentlyDead = true;
      } else {
        if (actor.behavior === 'source') {
          for (const old of side.actors) {
            if (!old.dead && !old.despawned && old.behavior === 'source' && old.id === actor.id) {
              old.despawned = true;
              if (old.spawnIndex !== undefined && side.spawns[old.spawnIndex]) {
                side.spawns[old.spawnIndex].active = false;
              }
            }
          }
        }
        side.actors.push(actor);
      }
    }
  }
}

export function shot(side, owner, kind, x, y, vx, vy = 0, damage = 1) {
  side.shots.push({ owner, kind, x, y, vx, vy, damage, facing: Math.sign(vx) || 1, halfWidth: 4, height: 5, age: 0, dead: false });
}

export function updateActor(e, side, room, profile, visuals, events) {
  if (e.dead || e.despawned) return;
  const table = family(side.group);
  // Decrement NES $0504,X per-frame action timer when active.
  if ((e.waitTimer ?? 0) > 0) e.waitTimer--;

  const isPersistent =
    e.behavior === 'rush' ||
    hasGuardAttack(e) ||
    e.boss ||
    e.kind === 'elevator' ||
    e.kind === 'locked_door' ||
    e.kind === 'crystal' ||
    e.kind === 'crystal_slot' ||
    e.kind === 'barrier';
  if (!isPersistent && !e.boss && (e.x < side.cameraX - 104 || e.x > side.cameraX + 360)) {
    if (e.spawnIndex !== undefined || e.generated) e.despawned = true;
    return;
  }

  e.age++;
  e.hit = Math.max(0, e.hit - 1);
  if (e.kind !== 'bot' && e.kind !== 'bit' && e.kind !== 'myu') {
    e.frame = Math.floor(e.age / 10) & 1;
  }

  const makeChild = (id, cx, cy) => {
    const occupied = side.actors.filter((a) => !a.dead && !a.despawned && a.kind !== 'elevator' && a.kind !== 'locked_door').length;
    if (occupied >= 6) return null;
    const genId = 'gen-' + (side.spawnSerial = (side.spawnSerial ?? 0) + 1);
    const spawn = makeActor({ id, x: cx - 8, y: cy }, genId, side, room, profile, visuals);
    spawn.generated = true;
    side.actors.push(spawn);
    return spawn;
  };

  if (e.behavior === 'boss') { stepBoss(e, side, room, shot, events); return; }
  if (e.behavior === 'helmet') { updateFloatingHelmet(e, side, room); return; }
  if (e.behavior === 'npc' || e.kind === 'townsfolk_source') {
    updateTownNpc(e, side, room, profile, visuals, makeChild);
    return;
  }
  if (e.behavior === 'fairy') { updateFairy(e, side); return; }
  if (e.kind === 'red_jar') { updateRedJar(e, side, room); return; }
  if (e.behavior === 'object') {
    if (e.kind === 'barrier') updateBarrier(e, side, profile);
    return;
  }

  // Generators (sources).
  if (e.kind === 'bubble_source' || e.kind === 'fire_source') { updateRaisingBubbles(e, side); return; }
  if (e.kind === 'rock_source') { updateDesertRocks(e, side); return; }
  if (e.kind === 'fish_source') { updateBagoGenerator(e, side, room, profile, visuals, makeChild); return; }
  if (e.kind === 'moby_source' || e.kind === 'moblin_source') { updateWestGenerator(e, side, room, profile, visuals, makeChild); return; }
  if (e.kind === 'block_source') { updateBlockGenerator(e, side, room, profile, visuals, makeChild); return; }
  if (e.kind === 'tinsuit_source' || e.kind === 'bouncer_source') { updateTinsuitGenerator(e, side, room, profile, visuals, makeChild); return; }
  if (e.kind === 'mau_source') { updateMauGenerator(e, side, room, profile, visuals, makeChild); return; }

  // Traps.
  if (e.kind === 'drip') { updateDrippingColumn(e, side); return; }
  if (e.kind === 'energy_orb') { updateShooter(e, side); return; }

  // Shared PRG7 enemies.
  if (e.kind === 'myu') { updateMyu(e, side, room); return; }
  if (e.kind === 'bot') { updateBot(e, side, room); return; }
  if (e.kind === 'bit') { updateBit(e, side, room); return; }
  if (e.kind === 'deeler' || e.kind === 'deeler_red') { updateDeeler(e, side, room); return; }
  if (e.kind === 'ache' || e.kind === 'acheman') { updateAche(e, side); return; }
  if (e.kind === 'bago' || e.kind === 'fire_bago') { updateBago0(e, side, room); return; }
  if (e.kind === 'octorok_jump' || (e.id === 17 && (e.kind === 'rope' || e.kind === 'fire_rope'))) {
    updateBago1(e, side, room);
    return;
  }
  if (e.kind === 'octorok' || (e.id === 18 && (e.kind === 'rope' || e.kind === 'fire_rope'))) {
    updateOctorok(e, side, room);
    return;
  }
  if (e.kind === 'moa') {
    if (table === 'palaceA' || table === 'palaceB') updatePalaceMoa(e, side, room);
    else updateMoa(e, side);
    return;
  }

  // PRG1 West Hyrule / Death Mountain.
  if (table === 'west') {
    if (e.id >= 20 && e.id <= 27) { updateWestFighter(e, side, room); return; }
    if (e.kind === 'lowder') { updateLowder(e, side, room); return; }
    if (e.kind === 'moby') { updateMoby(e, side, room); return; }
    if (e.kind === 'megmat') { updateMegmat(e, side, room); return; }
    if (e.kind === 'geldarm') { updateGeldarm(e, side); return; }
    if (e.kind === 'moblin_small') { updateDumbMoblin(e, side, room); return; }
  }

  // PRG2 East Hyrule / Maze Island.
  if (table === 'east') {
    if (e.kind === 'tektite') { updateTektite(e, side, room); return; }
    if (e.kind === 'girubokku') { updateGirubokku(e, side, room); return; }
    if (e.kind === 'leever') { updateLeever(e, side, room); return; }
    if (e.kind === 'boon') { updateBoon(e, side); return; }
    if (e.kind === 'zora') { updateZora(e, side, room); return; }
    if (e.kind === 'aru_lowder') { updateAruLowder(e, side, room); return; }
    if (e.kind === 'lizalfos' || e.kind === 'lizalfos_red' || e.kind === 'lizalfos_blue') {
      updateLizalfos(e, side, room);
      return;
    }
    if (e.kind === 'lizalfos_rock') { updateLizalfosRock(e, side); return; }
  }

  // PRG4 Palaces 1-6 & PRG5 Great Palace.
  if (e.kind === 'bubble' || e.kind === 'big_bubble') { updateBubble(e, side, room, profile, makeChild); return; }
  if (e.kind === 'block') { updateFallingBlock(e, side, room); return; }
  if (e.kind === 'ra') { updateSineFloater(e, side, room); return; }
  if (e.kind === 'tinsuit' || e.kind === 'bouncer') { updateTinsuit(e, side, room); return; }
  if (e.kind === 'iron_knuckle' || e.kind === 'iron_knuckle_red' || e.kind === 'iron_knuckle_blue' || e.kind === 'rebonack_foot') {
    updateKnight(e, side, room, false);
    return;
  }
  if (e.kind === 'fokka' || e.kind === 'fokka_red' || e.kind === 'fokka_blue') {
    updateKnight(e, side, room, true);
    return;
  }
  if (e.kind === 'mau') { updateMau(e, side); return; }
  if (e.kind === 'mago') { updateMago(e, side); return; }
  if (e.kind === 'carock_mage') { updateWizzrobe(e, side); return; }
  if (e.kind === 'guma' || e.kind === 'doomknocker') { updateGumaOrDoomknocker(e, side, room); return; }
  if (e.kind === 'stalfos') { updateStalfos(e, side, room); return; }
  if (e.kind === 'fokkeru') { updateFokkeru(e, side, room); return; }
  if (e.kind === 'giant_bot') { updateGiantBot(e, side, room, profile, visuals, makeChild); return; }

  // Fallback for any unexpected entity.
  nesOffscreenDespawn(e, side);
}
