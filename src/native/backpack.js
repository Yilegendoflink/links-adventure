import {artUrl} from './art.js';
import {SPELLS,treasures,spellCost} from './progression.js';
import './backpack.css';

const gear=[...treasures,'trophy','medicine','child','triforce'];
const descriptions={
  candle:['蜡烛','照亮黑暗洞穴中的地形。','进入洞穴后自动生效。'],
  glove:['力量手套','赋予剑击碎砖块的力量。','面对可破坏的砖块挥剑。'],
  raft:['木筏','从码头渡海，往返东西海拉鲁。','在大地图走上码头。'],
  boots:['水靴','可以沿浅水中的路线行走。','用方向键从岸边走进浅水。'],
  flute:['笛子','以笛声驱散河魔，也能唤出隐藏宫殿。','在大地图面对障碍或在特定地点按交互键'],
  cross:['十字架','使隐形的莫亚显形。','携带时自动生效。'],
  hammer:['锤子','击碎巨石，清除树丛。','在大地图面对巨石或树丛，按交互键。'],
  magicKey:['魔法钥匙','可反复打开宫殿锁门。','走近锁门即可开锁。'],
  trophy:['奖杯','露托居民遗失的宝物。','带回露托，与寻找奖杯的居民交谈。'],
  medicine:['药草','治疗米多镇病人的药物。','带回米多，与求药的居民交谈。'],
  child:['走失的孩子','从迷宫岛救回的孩子。','带回达鲁尼亚，与孩子的家人交谈。'],
  triforce:['勇气三角力量','第三块三角力量，传说中能够实现一切愿望的圣物','取得后，冒险会进入结局。'],
  shield:['护盾','受到的伤害减半。','进入战斗后施放，在当前房间内生效。'],
  jump:['跳跃','提升跳跃高度，可以跃上高台。','施放后起跳。'],
  life:['治愈','恢复三格生命，最多恢复到生命上限。','受伤后施放，立即恢复生命。'],
  fairy:['妖精','化为妖精，可以飞越深坑、穿过锁门。','施放后用方向键飞行。'],
  fire:['火焰','挥剑时向前发射火球。','施放后挥剑。'],
  reflect:['反射','用盾牌将迎面飞来的魔法弹反射回去。','施放后面向来袭方向，站立或蹲下对准弹道。'],
  spell:['变形','将部分敌人变成史莱姆，也能揭开隐藏建筑。','在敌人附近或特定位置施放。'],
  thunder:['雷霆','以雷击伤害画面内的敌人。','等目标进入画面后施放。']
};
export const inventoryName=key=>descriptions[key]?.[0];
const element=(tag,cls,text)=>{
  const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;
};
function button(cls,text,fn){
  const b=element('button',cls,text);b.type='button';b.onclick=fn;return b;
}
function spellIcon(key){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('class','spell-glyph');svg.setAttribute('viewBox','0 0 40 40');
  svg.setAttribute('aria-hidden','true');use.setAttribute('href',artUrl('interface/spells.svg')+'#'+key);
  svg.append(use);return svg;
}
function gearIcon(lib,key){
  if(key==='triforce'){
    const img=element('img','relic-glyph');img.src=artUrl(lib.scenes.ending.triforce.image);img.alt='';return img;
  }
  const sheet=lib.catalog.items;
  const id={trophy:20,medicine:21,child:19}[key]??treasures.indexOf(key),r=sheet.frames[id];
  const crop=element('span','gear-glyph');
  Object.assign(crop.style,{width:r.width*2+'px',height:r.height*2+'px',backgroundImage:'url("'+artUrl(sheet.image)+'")',
    backgroundPosition:-r.x*2+'px '+(-r.y*2)+'px'});
  return crop;
}

export function learnedSpells(p){
  return p?SPELLS.filter(id=>Boolean(p.spells?.[id])):[];
}
export function cycleSpell(p,delta){
  const list=learnedSpells(p);
  if(list.length<2)return null;
  const current=list.indexOf(p.selectedSpell);
  const next=list[(current<0?0:current+delta+list.length)%list.length];
  p.selectedSpell=next;
  return next;
}
export function updateSpellHud(node,p,onCycle){
  node.hidden=!p;if(!p)return;
  const list=learnedSpells(p);
  const id=list.includes(p.selectedSpell)?p.selectedSpell:(list[0]||'');
  const idx=list.indexOf(id);
  const hasCarousel=list.length>=2;
  const prevId=hasCarousel?list[(idx-1+list.length)%list.length]:'';
  const nextId=hasCarousel?list[(idx+1)%list.length]:'';
  const cost=id?spellCost(p,id):0;
  const affordable=id?p.mp>=cost:false;
  const sig=[id,prevId,nextId,cost,affordable].join('|');
  if(node.dataset.spell===sig)return;
  node.dataset.spell=sig;
  node.classList.toggle('has-carousel',hasCarousel);
  const carousel=element('div','spell-carousel');
  if(hasCarousel){
    const prevBtn=button('spell-preview prev','',()=>onCycle?.(-1));
    prevBtn.setAttribute('aria-label','切换到上一个魔法：'+descriptions[prevId][0]);
    prevBtn.title=descriptions[prevId][0]+' (Q)';
    prevBtn.append(spellIcon(prevId),element('kbd','spell-hint','Q'));
    carousel.append(prevBtn);
  }
  const ring=element('span','spell-socket'+(id&&!affordable?' low-mp':''));
  if(id)ring.append(spellIcon(id));
  carousel.append(ring);
  if(hasCarousel){
    const nextBtn=button('spell-preview next','',()=>onCycle?.(1));
    nextBtn.setAttribute('aria-label','切换到下一个魔法：'+descriptions[nextId][0]);
    nextBtn.title=descriptions[nextId][0]+' (E)';
    nextBtn.append(spellIcon(nextId),element('kbd','spell-hint','E'));
    carousel.append(nextBtn);
  }
  const captionText=id?descriptions[id][0]+(Number.isFinite(cost)?' · '+cost:''):'未装备';
  node.replaceChildren(carousel,element('strong','spell-caption'+(id&&!affordable?' low-mp':''),captionText));
  node.setAttribute('aria-label','当前魔法 · '+(id?descriptions[id][0]+'，消耗 '+cost+' 魔力':'未装备'));
}

export function openBackpack(box,p,lib,{close,changed,cast}){
  let magic=p.backpackPage==='magic',slots=[];
  const cursors=[0,Math.max(0,SPELLS.indexOf(p.selectedSpell))];
  const head=element('div','bag-head');
  const title=box.querySelector('h2');title.id='bag-title';
  head.append(title,button('bag-close','关闭 B',close));
  const tabs=element('div','bag-tabs');
  const labels=['装备','魔法'];
  const pages=labels.map((name,i)=>button('bag-tab',name,()=>changePage(Boolean(i))));
  tabs.append(...pages);
  const body=element('div','bag-body'),grid=element('div','bag-grid'),detail=element('section','bag-detail');
  grid.setAttribute('role','group');detail.setAttribute('aria-live','polite');
  body.append(grid,detail);
  const foot=element('footer','bag-foot');
  foot.append(element('span','','方向键 移动　 Q / E 翻页'),element('span','','Z 确认　 返回后 Shift 施法'));
  const stats=element('div','bag-stats','攻击 '+p.attackLevel+'　魔法 '+p.magicLevel+'　生命 '+p.lifeLevel+'　·　余命 '+p.lives+'　水晶 '+p.clearedPalaces.length+'/6');
  box.replaceChildren(head,tabs,body,stats,foot);
  const keys=()=>magic?SPELLS:gear;
  const owned=id=>Boolean((magic?p.spells:p.inventory)[id]);
  const index=()=>cursors[Number(magic)];
  function changePage(next){
    if(next!==magic){magic=next;p.backpackPage=magic?'magic':'gear';changed();}
    renderPage();
  }
  function equip(){
    const id=keys()[index()];
    if(!magic||!owned(id)||p.selectedSpell===id)return;
    p.selectedSpell=id;changed();select(index(),true);
  }
  function select(i,focus){
    cursors[Number(magic)]=i;
    const id=keys()[i],has=owned(id);
    slots.forEach((slot,k)=>{
      slot.tabIndex=k===i?0:-1;
      slot.classList.toggle('cursor',k===i);
      slot.classList.toggle('equipped',magic&&owned(keys()[k])&&keys()[k]===p.selectedSpell);
    });
    if(focus&&document.activeElement!==slots[i]){slots[i].focus({preventScroll:true});return;}
    detail.replaceChildren();
    const badge=element('div','bag-emblem');
    if(has)badge.append(magic?spellIcon(id):gearIcon(lib,id));
    detail.append(badge,element('h3','',has?descriptions[id][0]:'空槽位'));
    if(!has){detail.append(element('p','bag-empty',magic?'尚未习得魔法':'尚未取得物品'));return;}
    detail.append(element('p','bag-effect',descriptions[id][1]),element('p','bag-use',descriptions[id][2]));
    if(magic){
      detail.append(element('small','bag-cost','魔力消耗　'+spellCost(p,id)));
      const selected=id===p.selectedSpell;
      const confirm=button('bag-confirm',selected?'已装备':'装备魔法',equip);
      confirm.disabled=selected;detail.append(confirm);
      if(selected&&cast)detail.append(button('bag-cast','立即施放',cast));
    }
  }
  function renderPage(){
    pages.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(magic))));
    grid.classList.toggle('magic',magic);grid.setAttribute('aria-label',labels[Number(magic)]+'栏');
    slots=keys().map((id,i)=>{
      const b=button('bag-slot','',()=>select(i,true));
      b.setAttribute('aria-label',owned(id)?descriptions[id][0]:'空槽位 '+(i+1));
      if(owned(id))b.append(magic?spellIcon(id):gearIcon(lib,id));
      b.onfocus=()=>select(i,false);return b;
    });
    grid.replaceChildren(...slots);select(index(),true);
  }
  renderPage();
  return e=>{
    const i=index(),movement={ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4};
    if(e.code in movement){
      const j=i+movement[e.code];
      if(j>=0&&j<slots.length&&(Math.abs(movement[e.code])===4||(i>>2)===(j>>2)))select(j,true);
    }else if(['KeyQ','KeyE','PageUp','PageDown'].includes(e.code)){if(!e.repeat)changePage(!magic);}
    else if(e.code==='KeyB'){if(!e.repeat)close();}
    else if(['KeyZ','KeyX'].includes(e.code)||(e.code==='Enter'&&grid.contains(e.target))){if(!e.repeat)equip();}
    else return false;
    e.preventDefault();return true;
  };
}
