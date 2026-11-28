import sideRules from './side-rules.json' with { type: 'json' };
import chinese from '../locale/zh-CN.json' with { type: 'json' };
const { dialogueTables } = sideRules;

let rules;
let lines;
export function configureTownStory(towns, dialogs) {
  rules = towns;
  lines = {west: [], east: []};
  for (const {region, index, text} of dialogs) lines[region][index] = chinese[region][index]??text;
}

function door(side, data) {
  if (!side.openDoors.some(d => d.source === data.source)) side.openDoors.push(data);
}

function markDoor(side, room, x, feetY) {
  const col = Math.floor(x / 16), bottom = Math.floor((feetY-1) / 16);
  if (col < 0 || col >= room.width || bottom < 1 || bottom >= room.height) return;
  const decals = side.decor ??= {};
  decals[(bottom-1)*room.width+col] = 146;
  decals[bottom*room.width+col] = 146;
}

function hostDoor(npc, side, town) {
  // The resident steps aside once the invitation is accepted. The physical
  // doorway and its collision-free approach remain at her original position.
  door(side, {source: npc.key, x: npc.originX - 8, y: npc.originY - 16,
    target: town.rewardHouse ?? town.wizardHouse, entryPage: 0});
  npc.x = Math.max(8, npc.originX - 32);
}

function initializeHouse(side, room) {
  // The cartridge stores four occupants' pages against the same interior.
  // Tiled stores its one- or two-page shape once. Select the door's page
  // before converting the occupant's original placement to local pixels.
  if (side.slot === 26 || (side.slot >= 28 && side.slot <= 35)) {
    const width = room.widthPx;
    const pages = width / 256;
    const origin = Math.floor((side.entryPage ?? 0) / pages) * width;
    for (const a of side.actors) {
      if (a.originX < origin || a.originX >= origin + width) a.dead = true;
      else { a.x -= origin; a.originX -= origin; }
    }
  }
  for (const a of side.actors) {
    if ([0x0c, 0x21, 0x22].includes(a.id)) a.hidden = true;
  }
  side.townPrepared = true;
}

export function prepareTownRoom(side, room, profile) {
  if (!rules) return;
  side.added ??= {};
  side.openDoors ??= [];
  const town = rules.towns[side.townId];
  if (!town) return;
  if (!side.townPrepared) {
    initializeHouse(side, room);
    if (profile.quests.invited?.[side.townId]) {
      for (const a of side.actors) if (a.id === town.host && !a.dead) hostDoor(a, side, town);
    }
  }
  if (side.townId === 7 && side.slot <= 23) {
    for (const a of side.actors) if (a.id === 6) a.hidden = !profile.inventory.cross;
  }
  const br = rules.bridge;
  if (side.slot === br.room && side.townId === br.town && profile.quests[br.flag]) {
    for (let x=br.firstColumn; x<br.firstColumn+br.columns; x++) side.added[br.row*room.width+x] = br.gid;
  }
  for (const d of rules.secretDoors) {
    if (side.slot !== d.room || side.townId !== d.town) continue;
    if (d.effect && side.effects[d.effect]) profile.quests[d.reveal] = true;
    if (!d.effect || profile.quests[d.reveal]) {
      door(side, d);
      if (d.reveal) markDoor(side, room, d.x, d.y+16);
    }
  }
  for (const d of side.openDoors) if (!d.effect && d.source !== 'kasuto-fireplace') markDoor(side, room, d.x, d.y+16);
}

function textFor(townId, row, alternative) {
  const region = rules.towns[townId].region;
  const table = dialogueTables[(region === 'east' ? 2 : 0) + (alternative ? 1 : 0)];
  const index = table[row * 4 + (townId & 3)];
  return {index, region};
}

function grantSpell(town, townId, p, events) {
  if (p.spells[town.spell]) return textFor(townId, rules.alternateSpeakerRow, true);
  if (p.maxMp < town.containers * rules.magicContainerUnits) return textFor(townId, 5, false);
  if (!Object.values(p.spells).some(Boolean)) p.selectedSpell = town.spell;
  p.spells[town.spell] = true;
  events.push({type:'learned', name:town.spell}, {type:'sound', name:'learn'});
  return textFor(townId, 5, true);
}

function invite(npc, town, side, p) {
  const flags = p.quests.invited ??= {};
  const owned = !town.delivery || p.inventory[town.delivery] || p.quests[town.delivery];
  const enoughMagic = !town.hostContainers || p.maxMp >= town.hostContainers * rules.magicContainerUnits;
  if (!flags[side.townId] && !(owned && enoughMagic)) return false;
  flags[side.townId] = true;
  if (town.delivery) p.quests['delivered-' + town.delivery] = true;
  hostDoor(npc, side, town);
  return true;
}

function ambush(npc, side) {
  if (!rules.ambushTowns.includes(side.townId) || npc.id < 0x19 || npc.id > 0x1c) return;
  // The NES checks a byte of its RNG at $051C,X against $67. The native
  // encounter keeps a reproducible 8-bit roll in the scene's save data.
  side.townSeed = ((side.townSeed ?? (side.slot * 29 + 61)) * 109 + 89) & 255;
  if (side.townSeed >= rules.ambushThreshold) return;
  Object.assign(npc, {id:3, kind:'ache', behavior:'fly', hostile:true, hidden:false, hp:1,
    halfWidth:7, height:13, y:npc.y-12, phase:0});
}

export function speak(npc, side, p, events) {
  if (!rules) throw Error('城镇规则尚未载入');
  const townId=side.townId, town=rules.towns[townId], id=npc.id;
  if (!town || id < 0x0a || id > 0x22) return;
  let result = textFor(townId, id-0x0a, false);
  const source = rules.sources.find(s => s.actor===id && s.room===side.slot &&
    (s.town===undefined || s.town===townId) && (s.page===undefined || s.page===(side.entryPage??0)));
  const technique = rules.techniques.find(t => t.town===townId && t.actor===id && t.room===side.slot);
  const river = rules.riverMan;
  if (source) {
    p.quests[source.flag] = true;
    result = {index:source.index, region:source.region || town.region};
  } else if (id===15 && side.slot===town.sageRoom) {
    result = grantSpell(town, townId, p, events);
  } else if (id===river.actor && townId===river.town && side.slot===river.room) {
    const canCross = Boolean(p.quests[river.requires]);
    if (canCross) p.quests[river.sets] = true;
    result.index = canCross ? river.accepted : river.denied;
  } else if (technique) {
    if (p.techniques[technique.name]) result = textFor(townId, rules.alternateSpeakerRow, true);
    else {
      p.techniques[technique.name] = true;
      events.push({type:'learned', name:technique.name}, {type:'sound', name:'learn'});
    }
  } else if (id===town.host && town.street.includes(side.slot)) {
    result = textFor(townId, id-0x0a, invite(npc, town, side, p));
  } else if (id===0x17 || id===0x18) {
    const healing = id===0x17, field = healing ? 'hp':'mp';
    if (npc.invited) {
      p[field] = p[healing ? 'maxHp':'maxMp'];
      result = textFor(townId, id-0x0a, true);
      events.push({type:'sound',name:'spell'});
    }
    npc.invited = true;
  } else if (id===0x0e) {
    if (townId===3) p.quests.errorHint=true;
    if (townId===1 && p.quests.errorHint) result=textFor(townId, 4, true);
    if (townId>3 && p.inventory.cross) result=textFor(townId, 4, true);
  } else if (id===0x0a || id===0x0b) {
    npc.timesSpoken = Math.min(rules.talkerRepeatCount, (npc.timesSpoken ?? 0) + 1);
    result = textFor(townId, id-0x0a, npc.timesSpoken>=rules.talkerRepeatCount);
  }
  if (lines[result.region]?.[result.index] === undefined) return;
  events.push({type:'dialog', ...result, source:npc.kind, text:lines[result.region][result.index]},
    {type:'sound',name:'dialogue'});
  ambush(npc, side);
}
