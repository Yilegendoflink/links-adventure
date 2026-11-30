import {createProfile, createSide, enemyDropItems} from '../native/side.js';
import {family, makeActor} from '../native/side-actors.js';
import {stoneBridgeLayout} from '../native/stone-bridge.js';
import {ArtLibrary, artUrl} from '../native/art.js';
import {createTravel, destination, regionNames} from '../native/world.js';
import {palaceLocations} from './locations.js';
import {mapExits} from './layout.js';

const actorNames = {
  horsehead: '马头骑士 Horsehead', iron_knuckle: '铁甲骑士 Iron Knuckle',
  stalfos: '骷髅剑士 Stalfos', guma: '链锤兵 Guma', bot: '史莱姆 Bot',
  tinsuit: '轻甲兵 Tinsuit', bubble: '飞泡 Bubble', elevator: '升降台',
  locked_door: '锁门', crystal_slot: '水晶台', fairy: '恢复仙女',
  hidden_jar: '隐藏的红色魔法瓶', red_jar: '红色魔法瓶',
  helmethead: '头盔骑士 Helmethead', rebonack: '骑兵 Rebonack', carock: '法师 Carock',
  gooma: '链锤首领 Gooma', barba: '熔岩龙 Barba', thunderbird: '雷鸟 Thunderbird', dark_link: '黑暗林克',
  big_bubble: '巨型飞泡', giant_bot: '巨型史莱姆 Bot', bouncer: '弹跳兵 Bouncer',
  iron_knuckle_red: '红色铁甲骑士', iron_knuckle_blue: '蓝色铁甲骑士', energy_orb: '能量球发射机关',
  fokka_red: '红色鸟骑士 Fokka', fokka_blue: '蓝色鸟骑士 Fokka', fokkeru: 'Fokkeru',
  myu: '刺球 Myu', ra: 'Ra', moa: 'Moa', mago: 'Mago', carock_mage: '魔法师',
  doomknocker: 'Doomknocker', rope: '蛇怪 Rope', fire_rope: '火焰蛇怪 Rope',
  barrier: '水晶封印', crystal: '水晶台', block: '落石',
};
const itemNames = {
  0: '蜡烛', 1: '力量手套', 2: '木筏', 3: '水靴', 4: '笛子', 5: '十字架', 6: '锤子', 7: '魔法钥匙',
  8: '钥匙', 10: '50 经验袋', 11: '100 经验袋',
  12: '200 经验袋', 13: '500 经验袋', 14: '魔力容器', 15: '生命容器',
  16: '蓝色魔法瓶', 17: '红色魔法瓶', 18: '额外生命',
};
const itemName = id => itemNames[id] ?? `道具 #${id}`;
const generatorRules = {
  tinsuit_source: ['轻甲兵生成器', '每 128 帧尝试从当前画面左缘或右缘生成轻甲兵。'],
  bouncer_source: ['弹跳兵生成器', '每 128 帧尝试从当前画面左缘或右缘生成弹跳兵。'],
  block_source: ['落石生成器', '进入有效屏幕后，按计时和随机条件从画面上方生成落石。'],
  mau_source: ['Mau 生成器', '每 128 帧尝试从当前画面边缘生成 Mau。'],
  fish_source: ['Bago 生成器', '每 128 帧尝试生成 Bago。大宫殿生成火焰型。'],
  drip: ['滴液柱', '滴液撞上地形时可生成 Bot。'],
};
const combatSpawns = {
  helmethead: '受击时可释放两顶会独立攻击的头盔。',
  rebonack: '骑兵受伤到一定程度后下马，切换到步战阶段。',
  big_bubble: '受伤到一定程度后分裂，可生成飞泡。',
  giant_bot: '受伤到一定程度后分裂，可生成多个小 Bot。',
};

export const roomName = slot => 'R' + String(slot).padStart(2, '0');
export const directions = ['左', '下', '上', '右'];

function describeRoom(room, context, profile, visuals) {
  const side = createSide(room, {...context, visuals}, profile);
  const placedActors = room.actors.map((source, index) => makeActor(source, index, side, room, profile, visuals));
  const facts = {enemy: [], spawn: [], item: [], fixture: [], drop: []};
  const table = family(room.group);
  for (const [index, source] of room.actors.entries()) {
    const actor = placedActors[index];
    const pin = {name: actorNames[actor.kind] ?? actor.kind, x: source.x, y: source.y};
    const generator = generatorRules[actor.kind];
    if (generator) {
      facts.spawn.push({...pin, name: generator[0], detail: generator[1]});
      continue;
    }
    if (actor.hostile) {
      const respawns = !actor.boss && Boolean(actor.otherAttr & 0x40);
      facts.enemy.push({...pin, detail: actor.boss ? '首领' : '预置于房间，靠近画面时加载'});
      if (respawns) facts.spawn.push({...pin, marker: false, detail: '同次进入房间内，击败后滚屏可重新生成。'});
      if (combatSpawns[actor.kind]) facts.spawn.push({...pin, marker: false, detail: combatSpawns[actor.kind]});
      const group = actor.vulnerability >>> 6;
      if (actor.kind === 'dark_link') facts.drop.push({...pin, name: '勇气三角力量', detail: '击败黑暗林克后在胜利演出中取得。'});
      else if (actor.boss && actor.kind !== 'thunderbird') facts.drop.push({...pin, name: '首领钥匙', detail: `击败${pin.name}后出现，落点随战斗位置变化。`});
      else if (!actor.boss && group) facts.drop.push({
        ...pin,
        name: [...new Set(enemyDropItems(group))].map(itemName).join(' 或 '),
        detail: `${pin.name}属于掉落组 ${group}，该组累计击败 6 次时随机掉落。落点随击杀位置变化。`,
      });
    } else if (['fairy', 'red_jar', 'hidden_jar'].includes(actor.kind)) {
      const ambush = actor.kind === 'hidden_jar' && (table === 'palaceB' || table === 'great');
      facts.item.push({...pin, detail: ambush ? '挥剑触发时，可出现魔法瓶或伏敌。' : actor.kind === 'hidden_jar' ? '挥剑击中隐藏位置后显现。' : '预置于房间'});
      if (ambush) facts.spawn.push({...pin, marker: false, name: '隐藏点伏敌', detail: `挥剑触发时可能生成${table === 'great' ? '红色鸟骑士' : '红色铁甲骑士'}。`});
    } else if (actor.kind !== 'none' && !['elevator', 'locked_door'].includes(actor.kind)) {
      facts.fixture.push(pin);
    }
  }
  for (const item of room.items) facts.item.push({...item, name: itemName(item.id), detail: '预置拾取物'});
  const lifts = [];
  for (const actor of side.actors) {
    if (actor.kind === 'elevator') lifts.push(actor);
    if (actor.kind !== 'elevator' && actor.kind !== 'locked_door') continue;
    facts.fixture.push({
      name: actorNames[actor.kind], x: actor.x - 8,
      y: actor.y - (actor.kind === 'elevator' ? 8 : 48),
      detail: actor.kind === 'locked_door' ? '用宫殿钥匙或魔法钥匙开启。' : actor.up || actor.down
        ? `通往${actor.up ? '上层' : ''}${actor.up && actor.down ? '和' : ''}${actor.down ? '下层' : ''}` : '升降台',
    });
  }
  const exits = mapExits(room, context);
  const generatedFixtures = side.actors.filter(actor => actor.spawnIndex === undefined);
  return {
    ...room, facts, lifts, exits, bridge: stoneBridgeLayout(room, side), context,
    side: {...side, actors: [...placedActors, ...generatedFixtures]},
  };
}

export async function loadPalace(id) {
  const library = new ArtLibrary();
  await library.load();
  const {catalog, maps} = library;
  const geography = palaceLocations.map(location => {
    for (const [region, map] of Object.entries(maps)) {
      for (const entrance of map.locations) {
        const entry = destination(region, entrance);
        if (entry.palaceId !== location.id || !location.id && !entry.castle) continue;
        return {...location, region, regionName: regionNames[region], entrance, entry};
      }
    }
    throw Error(`找不到${location.name}入口。`);
  });
  const palace = geography.find(location => location.id === id);
  const {entrance, region} = palace;
  const entry = palace.entry.castle ? {...palace.entry, fromRight: true} : palace.entry;
  const travel = createTravel(region, entrance.x, entrance.y);
  const profile = createProfile('地图预览');
  const style = library.roomStyle(entry);
  const rooms = new Map();
  let pending = [entry.slot];
  while (pending.length) {
    const batch = await Promise.all(pending.map(async slot => {
      const file = catalog.rooms[style][slot];
      if (!file) throw Error(`${roomName(slot)} 缺少地图文件。`);
      const context = {...entry, slot};
      const room = await library.room(context);
      return {...describeRoom(room, context, profile, catalog.actors[style].frames), url: artUrl(file)};
    }));
    for (const room of batch) rooms.set(room.slot, room);
    pending = [...new Set(batch.flatMap(room => room.exits.map(exit => exit.target)))]
      .filter(slot => slot !== null && !rooms.has(slot));
  }
  return {library, travel, profile, entry, entrance, palace, geography, rooms: [...rooms.values()].sort((a, b) => a.slot - b.slot)};
}

export function tileKind(room, index) {
  const gid = room.data[index];
  if (room.bridge?.tiles.has(index)) return '坠落石块';
  if (gid === room.hazards.water) return '熔岩';
  if (room.solid[index] && gid === room.hazards.breakable) return '可破坏砖';
  return room.solid[index] ? '实心结构' : '可通行';
}
