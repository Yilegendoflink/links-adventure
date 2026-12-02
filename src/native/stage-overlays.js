import {regionNames} from './world.js';

export const BOSS_NAMES={
  horsehead:['马首巨兵','第一神殿守卫'],
  helmethead:['铁盔骑士','第二神殿守卫'],
  rebonack:['铁甲骑将 · 雷博纳克','第三神殿守卫'],
  carock:['幻影法师 · 卡洛克','第四神殿守卫'],
  gooma:['链锤巨人 · 古马','第五神殿守卫'],
  barba:['熔岩古龙 · 巴尔巴','第六神殿守卫'],
  thunderbird:['雷鸟守卫','大宫殿守卫'],
  dark_link:['暗黑林克','勇气之影'],
};

const PALACE_NAMES={
  1:['帕拉帕宫殿','第一神殿'],
  2:['米多罗宫殿','第二神殿'],
  3:['岛屿宫殿','第三神殿'],
  4:['迷宫宫殿','第四神殿'],
  5:['海之宫殿','第五神殿'],
  6:['三眼岩宫殿','第六神殿'],
  7:['大宫殿','终末圣域'],
};

const TOWN_NAMES=[
  '拉乌鲁镇','露托镇','萨利亚镇','米多镇',
  '纳博鲁镇','达鲁尼亚镇','新卡苏托镇','旧卡苏托镇',
];

function placeInfo(state){
  if(!state||state.mode==='title'||state.mode==='ending')return null;
  if(state.mode==='world'){
    const r=state.travel?.region;
    return r?{key:'world:'+r,title:regionNames[r]??r,sub:'海拉鲁大陆'}:null;
  }
  const c=state.context;
  if(!c)return null;
  if(c.castle)return {key:'castle',title:'北方神殿',sub:'沉睡公主之殿'};
  if(c.palaceId){
    const [title,sub]=PALACE_NAMES[c.palaceId]??['第 '+c.palaceId+' 宫殿','海拉鲁宫殿'];
    return {key:'palace:'+c.palaceId,title,sub};
  }
  if(c.group==='towns'){
    const name=TOWN_NAMES[c.townId]??'海拉鲁城镇';
    return {key:'town:'+c.townId,title:name,sub:'海拉鲁城镇'};
  }
  return null;
}

export function createStageOverlays(display){
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const curtain=document.createElement('div');
  curtain.className='stage-curtain';
  curtain.setAttribute('aria-hidden','true');

  const banner=document.createElement('div');
  banner.className='location-banner';
  banner.hidden=true;
  banner.setAttribute('aria-live','polite');
  const bannerTitle=document.createElement('strong');
  const bannerSub=document.createElement('small');
  banner.append(bannerTitle,bannerSub);

  const bossBar=document.createElement('div');
  bossBar.className='boss-hp-bar';
  bossBar.hidden=true;
  const bossHeader=document.createElement('div');bossHeader.className='boss-hp-head';
  const bossName=document.createElement('strong');
  const bossTitle=document.createElement('small');
  const bossMeter=document.createElement('div');bossMeter.className='boss-hp-track';
  const bossFill=document.createElement('span');bossFill.className='boss-hp-fill';
  bossMeter.append(bossFill);
  bossHeader.append(bossName,bossTitle);
  bossBar.append(bossHeader,bossMeter);

  const popupLayer=document.createElement('div');
  popupLayer.className='floating-popups';
  popupLayer.setAttribute('aria-hidden','true');

  display.append(curtain,banner,bossBar,popupLayer);

  let lastPlaceKey='';
  let bannerTimer=0;
  let curtainTimer=0;
  let bossShakeTimer=0;
  const bossMaxHp=new WeakMap();
  const bossLastHp=new WeakMap();

  return {
    onScene(state){
      if(!reduced?.matches){
        curtain.classList.remove('active');
        void curtain.offsetWidth;
        curtain.classList.add('active');
        clearTimeout(curtainTimer);
        curtainTimer=setTimeout(()=>curtain.classList.remove('active'),260);
      }
      const info=placeInfo(state);
      if(!info){lastPlaceKey='';banner.hidden=true;return;}
      if(info.key===lastPlaceKey)return;
      lastPlaceKey=info.key;
      bannerTitle.textContent=info.title;
      bannerSub.textContent=info.sub;
      banner.hidden=false;
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      clearTimeout(bannerTimer);
      bannerTimer=setTimeout(()=>{banner.classList.remove('show');banner.hidden=true;},2400);
    },
    updateBoss(state){
      const side=state?.mode==='side'&&!state.interlude?state.side:null;
      const boss=side?.actors?.find(a=>a.boss&&(!a.dead||a.defeatTick&&side.tick-a.defeatTick<45));
      if(!boss){
        bossBar.hidden=true;
        return;
      }
      const max=bossMaxHp.get(boss)??Math.max(1,boss.hp);
      if(!bossMaxHp.has(boss))bossMaxHp.set(boss,max);
      const hp=boss.dead?0:Math.max(0,boss.hp);
      const prev=bossLastHp.get(boss);
      if(prev!==undefined&&hp<prev&&!reduced?.matches){
        bossBar.classList.remove('hit');
        void bossBar.offsetWidth;
        bossBar.classList.add('hit');
        clearTimeout(bossShakeTimer);
        bossShakeTimer=setTimeout(()=>bossBar.classList.remove('hit'),220);
      }
      bossLastHp.set(boss,hp);
      const [name,sub]=BOSS_NAMES[boss.kind]??[boss.kind,'宫殿守卫'];
      bossName.textContent=name;
      bossTitle.textContent=sub;
      bossFill.style.width=(Math.max(0,Math.min(100,hp/max*100)))+'%';
      bossBar.classList.toggle('defeated',Boolean(boss.dead));
      bossBar.hidden=false;
    },
    spawnXp(value){
      if(!value||reduced?.matches)return;
      const chip=document.createElement('span');
      chip.className='xp-popup';
      chip.textContent='+'+value+' EXP';
      const jitter=(Math.random()-.5)*44;
      chip.style.setProperty('--xp-x',jitter.toFixed(1)+'px');
      popupLayer.append(chip);
      setTimeout(()=>chip.remove(),880);
    },
    reset(){
      lastPlaceKey='';
      banner.hidden=true;
      bossBar.hidden=true;
      popupLayer.replaceChildren();
    },
  };
}
