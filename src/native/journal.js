import {inventoryName} from './backpack.js';
import {SPELLS,treasures} from './progression.js';

const PALACE_GUIDE=[
  {id:1,name:'第一宫殿 · 帕拉帕',region:'西海拉鲁东北 (62, 2)',item:'candle',boss:'马首巨兵'},
  {id:2,name:'第二宫殿 · 米多罗',region:'西海拉鲁沼泽南',item:'glove',boss:'铁盔骑士'},
  {id:3,name:'第三宫殿 · 岛屿宫殿',region:'西海拉鲁东南海岛（经墓地暗道）',item:'raft',boss:'铁甲骑将 · 雷博纳克'},
  {id:4,name:'第四宫殿 · 迷宫宫殿',region:'迷宫岛中心',item:'boots',boss:'幻影法师 · 卡洛克'},
  {id:5,name:'第五宫殿 · 海之宫殿',region:'东海拉鲁东岸浅滩（需水靴）',item:'flute',boss:'链锤巨人 · 古马'},
  {id:6,name:'第六宫殿 · 三眼岩',region:'东海拉鲁南端三眼岩（需笛子）',item:'cross',boss:'熔岩古龙 · 巴尔巴'},
  {id:7,name:'大宫殿 · 终末圣域',region:'死亡峡谷尽头（需放置六颗水晶）',item:'triforce',boss:'雷鸟守卫 / 暗黑林克'},
];

export function currentObjective(profile){
  if(!profile)return '从北方神殿出发，展开海拉鲁冒险。';
  const cleared=new Set(profile.clearedPalaces??[]);
  const inv=profile.inventory??{};
  const spells=profile.spells??{};
  if(!cleared.has(1)){
    if(!spells.shield)return '先前往北方神殿南方的拉乌鲁镇学习「护盾」魔法，再向东北穿过洞窟前往第一宫殿。';
    return '前往西海拉鲁东北方 (62, 2) 的第一宫殿，取得蜡烛并击败马首巨兵放置水晶。';
  }
  if(!cleared.has(2)){
    if(!spells.jump)return '前往露托镇寻找遗失的奖杯，换取「跳跃」魔法，再前往沼泽南方的第二宫殿。';
    return '前往西海拉鲁南方沼泽的第二宫殿，取得力量手套并击败铁盔骑士。';
  }
  if(!inv.hammer){
    if(!spells.life)return '前往萨利亚镇学习「治愈」魔法，再穿过死亡之山迷宫寻找锤子。';
    return '向南进入死亡之山，穿过洞窟迷宫取得「锤子」（可击碎巨石与树丛）。';
  }
  if(!cleared.has(3)){
    if(!spells.fairy)return '用锤子开辟通路前往米多镇学习「妖精」魔法与下刺剑技，再经墓地暗道前往第三宫殿。';
    return '穿过墓地暗道抵达东南海岛的第三宫殿，取得木筏并击败雷博纳克。';
  }
  if(!cleared.has(4)){
    if(!spells.reflect)return '乘木筏渡海前往东海拉鲁，在迷宫岛救回走失的孩子并送回达鲁尼亚镇学习「反射」魔法。';
    return '前往迷宫岛中心的第四宫殿，取得水靴并击败卡洛克（需用反射魔法反弹其魔弹）。';
  }
  if(!cleared.has(5)){
    return '穿戴水靴沿东海拉鲁东岸浅滩步入海之宫殿（第五宫殿），取得笛子并击败古马。';
  }
  if(!cleared.has(6)){
    if(!spells.spell)return '用锤子砍开东海拉鲁树林找到隐藏的新卡苏托镇，学习「变形」魔法并取得魔法钥匙。';
    return '在东海拉鲁南端三眼岩前吹响笛子唤出第六宫殿，取得十字架并击败巴尔巴。';
  }
  if(!spells.thunder){
    return '穿戴十字架与魔法钥匙前往旧卡苏托镇，习得终极魔法「雷霆」后再挑战死亡峡谷。';
  }
  return '六颗水晶已归位！穿越死亡峡谷进入大宫殿，以雷霆魔法击破雷鸟并战胜最终试炼。';
}

export function renderJournal(container,state){
  const p=state?.profile;
  const cleared=new Set(p?.clearedPalaces??[]);
  const inv=p?.inventory??{};
  const spells=p?.spells??{};

  const nextBox=document.createElement('section');
  nextBox.className='journal-objective';
  const nextTitle=document.createElement('h3');nextTitle.textContent='当前指引';
  const nextText=document.createElement('p');nextText.textContent=currentObjective(p);
  nextBox.append(nextTitle,nextText);

  const palaceSec=document.createElement('section');
  palaceSec.className='journal-section';
  const palaceHead=document.createElement('h3');
  palaceHead.textContent='神殿与水晶进度（'+Math.min(6,cleared.size)+' / 6）';
  const palaceList=document.createElement('ul');palaceList.className='journal-list';
  for(const item of PALACE_GUIDE){
    const done=item.id===7?Boolean(inv.triforce):cleared.has(item.id);
    const li=document.createElement('li');
    li.className=done?'done':'';
    const badge=document.createElement('span');badge.className='journal-badge';badge.textContent=done?'✓':'○';
    const body=document.createElement('div');
    const title=document.createElement('strong');title.textContent=item.name;
    const detail=document.createElement('small');
    detail.textContent=item.region+' · 秘宝：'+(inventoryName(item.item)??item.item)+' · 守卫：'+item.boss;
    body.append(title,detail);
    li.append(badge,body);
    palaceList.append(li);
  }
  palaceSec.append(palaceHead,palaceList);

  const gearSec=document.createElement('section');
  gearSec.className='journal-section';
  const gearHead=document.createElement('h3');gearHead.textContent='秘宝与魔法收集';
  const chips=document.createElement('div');chips.className='journal-chips';
  for(const key of treasures){
    const tag=document.createElement('span');
    tag.className='journal-chip'+(inv[key]?' owned':'');
    tag.textContent=(inv[key]?'✓ ':'')+inventoryName(key);
    chips.append(tag);
  }
  for(const key of SPELLS){
    const tag=document.createElement('span');
    tag.className='journal-chip spell'+(spells[key]?' owned':'');
    tag.textContent=(spells[key]?'✦ ':'')+inventoryName(key);
    chips.append(tag);
  }
  gearSec.append(gearHead,chips);

  container.append(nextBox,palaceSec,gearSec);
}
