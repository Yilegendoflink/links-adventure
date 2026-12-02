import rules from './side-rules.json' with { type: 'json' };
import {recordHit} from './hit-feedback.js';
import {hasGuardAttack} from './attack-cues.js';

// Values come from PRG0 $8D7B (magic) and $9659/$9671 (level thresholds).
export const SPELLS = ['shield', 'jump', 'life', 'fairy', 'fire', 'reflect', 'spell', 'thunder'];
export const treasures = ['candle','glove','raft','boots','flute','cross','hammer','magicKey'];
export const questPickups = {19:'child',20:'trophy',21:'medicine'};
export const difficultyNames = {easy:'简单模式',normal:'普通模式',master:'大师模式'};
export const startingLives = {easy:10,normal:5,master:1};
const stats = ['attack','magic','life'];

export function createProfile(name, difficulty='normal') {
  return {
    name, difficulty, questPickupVersion:2, hp:128, maxHp:128, mp:128, maxMp:128, attackLevel:1, magicLevel:1, lifeLevel:1,
    xp:0, keys:0, palaceKeys:{}, lives:startingLives[difficulty], selectedSpell:'shield', inventory:Object.fromEntries(treasures.map(k=>[k,false])),
    spells:Object.fromEntries(SPELLS.map(k=>[k,false])), clearedPalaces:[], collected:{}, quests:{},
    techniques:{downstab:false,upstab:false}, defeatedBosses:{}, levelOfferXP:0, kills:0
  };
}
function syncTotalKeys(p) {
  p.keys = Object.values(p.palaceKeys).reduce((sum, n) => sum + Math.max(0, Number(n) || 0), 0);
}
export function palaceKeyCount(p, palaceId) {
  if (!palaceId) return 0;
  if (!p.palaceKeys) return Math.max(0, Number(p.keys) || 0);
  return Math.max(0, Number(p.palaceKeys[palaceId]) || 0);
}
export function addPalaceKey(p, palaceId) {
  if (!palaceId) { p.keys++; return; }
  if (!p.palaceKeys) {
    p.palaceKeys = {};
    if (p.keys > 0) p.palaceKeys[palaceId] = p.keys;
  }
  p.palaceKeys[palaceId] = (Number(p.palaceKeys[palaceId]) || 0) + 1;
  syncTotalKeys(p);
}
export function spendPalaceKey(p, palaceId) {
  if (!palaceId) { p.keys = Math.max(0, p.keys - 1); return; }
  if (!p.palaceKeys) {
    p.palaceKeys = {};
    if (p.keys > 0) p.palaceKeys[palaceId] = p.keys;
  }
  p.palaceKeys[palaceId] = Math.max(0, (Number(p.palaceKeys[palaceId]) || 0) - 1);
  syncTotalKeys(p);
}
export function keyDisplay(state) {
  const palaceId = state?.mode === 'side' ? (state.context?.palaceId || state.side?.palaceId || 0) : 0;
  return palaceId > 0 ? String(palaceKeyCount(state.profile, palaceId)) : '-';
}
export function spellCost(profile, name) {
  return rules.spells[SPELLS.indexOf(name)]?.[profile.magicLevel-1] ?? Infinity;
}
export function levelChoices(p) {
  return stats.map((stat,i)=>{
    const level=p[stat+'Level'], cost=rules.levels[i][level-1];
    return {stat,cost,level,available:p.xp>=cost};
  });
}
export function applyLevel(p, stat) {
  const choice=levelChoices(p).find(x=>x.stat===stat);
  if (!choice?.available) return false;
  p.xp-=choice.cost;
  if (choice.level<8) p[stat+'Level']++;
  else p.lives++;
  if (stat==='life') p.hp=p.maxHp;
  if (stat==='magic') p.mp=p.maxMp;
  p.levelOfferXP=0;
  return true;
}
export function gainXP(p,value,events) {
  if (!value) return;
  p.xp=Math.min(9999,p.xp+value);
  events?.push({type:'xp',value});
  const choices=levelChoices(p);
  const next=choices.filter(o=>o.available && o.cost>p.levelOfferXP);
  if (next.length) {
    p.levelOfferXP=Math.max(...next.map(o=>o.cost));
    events.push({type:'level',choices});
  }
}
const bagValue=[50,100,200,500];
export function takeItem(p,id,events,palaceId=0) {
  if (id>=0 && id<8) p.inventory[treasures[id]]=true;
  else if (id===8) addPalaceKey(p,palaceId);
  else if (id>=10 && id<=13) gainXP(p,bagValue[id-10],events);
  else if (id===14) { p.maxMp=Math.min(256,p.maxMp+32); p.mp=p.maxMp; }
  else if (id===15) { p.maxHp=Math.min(256,p.maxHp+32); p.hp=p.maxHp; }
  else if (id===16) p.mp=Math.min(p.maxMp,p.mp+32);
  else if (id===17) p.mp=p.maxMp;
  else if (id===18) p.lives++;
  else if (Object.hasOwn(questPickups,id)) p.inventory[questPickups[id]]=true;
  events.push({type:'pickup',id},{type:'sound',name:'item'});
}
export function castSpell(side,p,name=p.selectedSpell) {
  if (!side || !p.spells[name]) return [];
  const cost=spellCost(p,name);
  if (p.mp<cost || (name!=='life' && name!=='thunder' && side.effects[name])) {
    return [{type:'sound',name:'blocked'}];
  }
  p.mp-=cost;
  const targets=[];
  if (name==='life') p.hp=Math.min(p.maxHp,p.hp+96);
  else if (name==='thunder') {
    side.flash=14;
    for (const e of side.actors) if (e.hostile && !e.dead && Math.abs(e.x-side.cameraX-128)<145) {
      if (e.kind==='thunderbird') e.vulnerable=true;
      else if (!e.boss && !(e.vulnerability & 16)) {
        e.hp-=rules.attack[p.attackLevel-1]*2; e.hit=12;
        recordHit(side,e,Math.sign(e.x-side.hero.x)||side.hero.facing);
      }
    }
  } else {
    side.effects[name]=true;
    if(name==='spell'){
      for(const e of side.actors)if(e.hostile && !e.boss && Math.abs(e.x-side.cameraX-128)<145 && !(e.vulnerability&16)&&!hasGuardAttack(e)){
        if(!e.dead)targets.push({x:e.x,y:e.y,height:e.height});
        e.kind='bot';e.behavior='hop';e.id=4;e.hp=e.maxHp=1;e.height=16;e.halfWidth=6;
        e.hidden=e.intangible=e.invisible=false;e.vulnerable=true;e.phase=0;
      }
    }
  }
  return [{type:'sound',name:'magic'},{type:'spell',name,targets}];
}
