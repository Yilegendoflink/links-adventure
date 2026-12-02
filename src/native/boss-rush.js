import {createProfile,SPELLS,treasures} from './progression.js';

export const BOSS_STAGES=[
  {id:'horsehead',name:'马首巨兵',sub:'第一宫殿 · 帕拉帕',group:'palaces-1-2-5',palaceId:1,slot:13,page:1},
  {id:'helmethead',name:'铁盔骑士',sub:'第二宫殿 · 米多罗',group:'palaces-1-2-5',palaceId:2,slot:34,page:1},
  {id:'rebonack',name:'铁甲骑将 · 雷博纳克',sub:'第三宫殿 · 岛屿宫殿',group:'palaces-3-4-6',palaceId:3,slot:14,page:1},
  {id:'carock',name:'幻影法师 · 卡洛克',sub:'第四宫殿 · 迷宫宫殿',group:'palaces-3-4-6',palaceId:4,slot:28,page:1},
  {id:'gooma',name:'链锤巨人 · 古马',sub:'第五宫殿 · 海之宫殿',group:'palaces-1-2-5',palaceId:5,slot:41,page:1},
  {id:'barba',name:'熔岩古龙 · 巴尔巴',sub:'第六宫殿 · 三眼岩',group:'palaces-3-4-6',palaceId:6,slot:58,page:1},
  {id:'thunderbird',name:'雷鸟守卫',sub:'大宫殿 · 终末圣域',group:'great-palace',palaceId:7,slot:53,page:1},
  {id:'dark_link',name:'暗黑林克',sub:'大宫殿 · 终末圣域',group:'great-palace',palaceId:7,slot:54,page:1},
];

export function formatTrialTime(ms){
  const total=Math.max(0,Math.floor(ms/100));
  const tenths=total%10;
  const secs=Math.floor(total/10)%60;
  const mins=Math.floor(total/600);
  return String(mins).padStart(2,'0')+':'+String(secs).padStart(2,'0')+'.'+tenths;
}

export function createTrialProfile(stageIndex=0){
  const p=createProfile('试炼勇者','normal');
  p.attackLevel=stageIndex>=5?8:6;
  p.magicLevel=stageIndex>=5?8:6;
  p.lifeLevel=stageIndex>=5?8:6;
  p.maxHp=p.hp=256;
  p.maxMp=p.mp=256;
  p.lives=3;
  for(const k of treasures)p.inventory[k]=true;
  for(const k of SPELLS)p.spells[k]=true;
  p.techniques={downstab:true,upstab:true};
  const stage=BOSS_STAGES[stageIndex];
  p.selectedSpell=stage?.id==='carock'?'reflect':stage?.id==='thunderbird'?'thunder':'shield';
  return p;
}

export function trialContext(stage){
  return {
    group:stage.group,
    slot:stage.slot,
    page:stage.page,
    fromRight:false,
    castle:false,
    areaSlot:0,
    townId:0,
    palaceId:stage.palaceId,
  };
}

export function renderBossRushMenu(container,{bestMs,onStartRush,onStartSingle,onBack}){
  const intro=document.createElement('p');
  intro.className='helper';
  intro.textContent='独立试炼档案（满装备、全魔法与上下刺，不影响主线存档）。'+(bestMs?' 8 连战最佳纪录：'+formatTrialTime(bestMs):'');

  const rushBtn=document.createElement('button');
  rushBtn.type='button';rushBtn.className='primary';
  rushBtn.textContent='开始 8 首领连战（计时）';
  rushBtn.onclick=onStartRush;

  const grid=document.createElement('div');
  grid.className='boss-rush-grid';
  BOSS_STAGES.forEach((stage,index)=>{
    const btn=document.createElement('button');
    btn.type='button';btn.className='boss-rush-card';
    const title=document.createElement('strong');title.textContent=(index+1)+'. '+stage.name;
    const sub=document.createElement('small');sub.textContent=stage.sub;
    btn.append(title,sub);
    btn.onclick=()=>onStartSingle(index);
    grid.append(btn);
  });

  const actions=document.createElement('div');actions.className='menu-actions';
  const back=document.createElement('button');back.type='button';back.textContent='返回菜单';back.onclick=onBack;
  actions.append(back);

  container.append(intro,rushBtn,grid,actions);
  rushBtn.focus({preventScroll:true});
}
