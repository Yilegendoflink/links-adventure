import {keyDisplay,levelChoices} from '../native/progression.js';
const label=(tag,txt,cls)=>{const n=document.createElement(tag);n.textContent=txt;if(cls)n.className=cls;return n;};
function gauge(title,value,max,kind,level){
  const row=label('div','','vital '+kind);
  const bar=document.createElement('meter');bar.min=0;bar.max=max;bar.value=value;bar.setAttribute('aria-label',title);
  const name=label('span',title,'vital-name');
  if(level!==undefined)name.append(label('small',' '+level+'级'));
  row.append(name,label('strong',value+'/'+max),bar);return row;
}
let eastOfCave;
function palaceSide(map){
  if(eastOfCave)return eastOfCave;
  eastOfCave=new Set();const todo=[2*map.width+62];eastOfCave.add(todo[0]);
  for(let i=0;i<todo.length;i++){const k=todo[i],x=k%map.width,y=Math.floor(k/map.width);
    for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y-1],[x,y+1]]){
      const id=ny*map.width+nx;
      if(nx<0||nx>=map.width||ny<0||ny>=map.height||eastOfCave.has(id)||!map.terrainRules[map.terrain[id]-1]?.walkable)continue;
      todo.push(id);eastOfCave.add(id);
    }
  }return eastOfCave;
}
export function campaignHud(node,s,lib){
  const p=s.profile,w=s.travel,c=s.context;
  const threshold=Math.min(...levelChoices(p).map(c=>c.cost));
  let hint='';
  if(c?.castle)hint='出神殿后向东北，寻找穿山洞口';
  else if(s.mode==='world'&&w.region==='west-hyrule'&&!p.clearedPalaces.includes(1)){
    const map=lib.maps[w.region];hint=palaceSide(map).has(w.y*map.width+w.x)?'向东北前往第一宫殿　62, 2':'前往东北洞口　55, 16';
  }else if(c?.group==='west-hyrule'&&c.slot===7)hint=(s.side.dark?'无蜡烛 · 仅可见微弱轮廓　':'')+(c.areaSlot===10?'向右返回神殿一侧':'向左穿过洞穴');
  else if(s.side?.dark)hint='黑暗洞穴 · 蜡烛可以照亮地形';
  else if(c?.palaceId===1&&c.slot===0)hint='找到升降台，按 ↓ 进入宫殿内部';
  const guide=document.getElementById('route-guide');
  if(guide.textContent!==hint)guide.textContent=hint;
  guide.hidden=!hint;
  const keyText=keyDisplay(s);
  const key=[p.attackLevel,p.lifeLevel,p.magicLevel,p.hp,p.maxHp,p.mp,p.maxMp,p.xp,threshold,keyText].join('|');
  if(node.dataset.key===key)return;
  node.dataset.key=key;
  const level=label('div','','hud-level');
  level.append(label('small','攻击等级'),label('b',p.attackLevel+'级'));
  const keys=label('div','','hud-keys');
  keys.append(label('small','钥匙'),label('b',keyText));
  const hpGauge=gauge('生命',p.hp,p.maxHp,'hp',p.lifeLevel);
  hpGauge.classList.toggle('low-hp',p.hp>0&&p.hp<=p.maxHp*.25);
  node.replaceChildren(level,hpGauge,
    gauge('魔力',p.mp,p.maxMp,'mp',p.magicLevel),gauge('经验',p.xp,threshold,'xp'),keys);
}
