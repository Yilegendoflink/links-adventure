import {campaignHud} from '../paper/hud.js';
import {mountTitle} from '../paper/title-scene.js';
import {mountWorldAtlas} from '../paper/world-atlas.js';
import {interactionScroll} from '../interaction-scroll.js';
import '../paper/campaign.css';
import '../style.css';
import './play-layout.css';
import {ArtLibrary,artUrl} from './art.js';
import {Stage} from './stage.js';
import {Adventure,nativeFormat,validateState,isGreatPalaceRestart} from './adventure.js';
import {NativeMusic} from './music.js';
import {createProfile,difficultyNames,startingLives,levelChoices,applyLevel,treasures,questPickups,keyDisplay} from './progression.js';
import {openBackpack,updateSpellHud,inventoryName,cycleSpell} from './backpack.js';
import {LoadingProgress} from './loading-progress.js';
import {linkPose} from './link-poses.js';
import {legacyProfiles} from './legacy.js';
import {regionNames,createTravel} from './world.js';
import {buildLibrary} from './library.js';
import {readSlot,changeSlot,packSave,unpackSave,download} from '../storage.js';
import {mountTouchJoystick,mountTouchWheel} from './touch-directions.js';
import {createGamepadPoller} from './gamepad.js';
import {consumeHitstop} from './hit-feedback.js';
import {createStageOverlays} from './stage-overlays.js';
import {renderJournal} from './journal.js';
import {BOSS_STAGES,createTrialProfile,formatTrialTime,renderBossRushMenu,trialContext} from './boss-rush.js';

const el=id=>document.getElementById(id),lib=new ArtLibrary(),audio=new NativeMusic();
const slots=[null,null,null],held=new Map(),profileKeys=[0,1,2].map(i=>'hyrule.native.profile.'+i);
const records=[null,null,null],rawRecords=[null,null,null];
let game,stage,active=0,running=false,busy=false,last=0,debt=0,animation,libraryOpen=false,libraryBuilt=false,modalType='';
let backpackKey,backpackWasRunning=false,backpackFromMenu=false;
let storageReady=false;
let noticeTimer,awardPose=false,bossTrial=null,trialAdvanceTimer=0;
let atlasWasRunning=false,atlasFromMenu=false,levelProfile;
const saveLibrary=el('save-library');
const loadingProgress=new LoadingProgress(el('screen-message'));
const viewToggle=el('view-toggle'),renderStages=new Map();
const levelOffer=el('level-offer');
let paperView=new URLSearchParams(location.search).get('paper')!=='0';
const scroll=interactionScroll(el('screen'));
const overlays=createStageOverlays(el('display'));
const worldAtlas=mountWorldAtlas(el('display'),closeWorldAtlas);
const guide=document.createElement('p');guide.id='route-guide';guide.className='helper';guide.hidden=true;el('panel-park').append(guide);
const paperTitle=mountTitle(el('display'),{start:profilePanel,newGame:newProfilePanel,saves:snapshotPanel});
const period=1000/60,slotKey=i=>nativeFormat+'.'+i;
const legacyLink=document.querySelector('.legacy');
if(import.meta.env.MODE==='pages')legacyLink.hidden=true;
else if(import.meta.env.PROD)legacyLink.href='./classic/classic.html';
function notice(text,duration=0){
  const node=el('notice');
  clearTimeout(noticeTimer);node.textContent=text;
  if(duration)noticeTimer=setTimeout(()=>{node.textContent='';},duration);
}
const activeGame=()=>game&&game.state.mode!=='title';
const nameOf=i=>'存档 '+(i+1);
const statText={attack:'攻击',magic:'魔法',life:'生命'};
const otherItems={8:'钥匙',10:'经验袋（50 点）',11:'经验袋（100 点）',12:'经验袋（200 点）',13:'经验袋（500 点）',
  14:'魔力容器',15:'生命容器',16:'蓝色魔法壶',17:'红色魔法壶',18:'林克玩偶'};
const techniques={upstab:'上刺',downstab:'下刺'};
function action(label,fn,cls=''){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;
  b.onclick=()=>Promise.resolve().then(fn).catch(e=>notice(e.message));return b;
}
function clearInput(){
  held.clear();
  touchJoystick.reset();touchWheel.reset();gamepad.reset();
  if(game?.state.side)game.state.side.previous={};
  document.querySelectorAll('.held').forEach(x=>x.classList.remove('held'));
}
function saveProfile(){
  if(bossTrial||!activeGame() || game.loading || game.state.side?.dead || game.state.side?.transition || busy || awardPose)return;
  try{
    if(localStorage.getItem(profileKeys[active])!==rawRecords[active]){notice('角色档案已在另一页面修改。本页可另存为即时存档。');return;}
    const entry={name:game.state.profile.name,state:game.snapshot()};
    const raw=JSON.stringify(entry);if(raw===rawRecords[active])return;
    localStorage.setItem(profileKeys[active],raw);rawRecords[active]=raw;records[active]=entry;
    localStorage.setItem('hyrule.native.active',String(active));
  }catch(e){notice('角色记录写入失败。'+e.message);}
}
function switchSpell(delta){
  if(!activeGame()||busy||game.loading||libraryOpen||scroll.open||el('game-menu').open||el('choice').open||worldAtlas.open||!levelOffer.hidden)return;
  const next=cycleSpell(game.state.profile,delta);
  if(!next)return;
  audio.sfx('select');
  hud();
  saveProfile();
}
function hud(){
  const s=game?.state,p=s?.profile,node=el('hud');
  node.hidden=!p||s.mode==='title';
  updateSpellHud(el('equipped-magic'),node.hidden?null:p,switchSpell);
  overlays.updateBoss(s);
  if(paperView&&!node.hidden){campaignHud(node,s,lib);return;}
  guide.hidden=true;
  if(node.hidden)return;
  const where=s.mode==='world'?regionNames[s.travel.region]:s.mode==='ending'?'海拉鲁':s.context?.castle?'北方神殿':s.context?.palaceId?'宫殿 '+s.context.palaceId:s.context?.group==='towns'?'城镇':regionNames[s.travel.region];
  const location=s.side?.dark?where+' · 黑暗洞穴（需要蜡烛）':where;
  const keyText=keyDisplay(s);
  const signature=[p.name,location,p.hp,p.maxHp,p.mp,p.maxMp,keyText,p.xp,p.attackLevel,p.lifeLevel,p.magicLevel].join("|");
  if(node.dataset.key===signature)return;
  node.dataset.key=signature;
  function text(value){const span=document.createElement("span");span.textContent=value;return span;}
  function meter(label,value,maximum,level,kind){
    const wrapper=text(label+" "+level+" ");wrapper.className="meter-label";
    const bar=document.createElement("i");bar.className="stat-meter "+kind;
    bar.style.setProperty("--units",Math.ceil(maximum/32));
    bar.style.setProperty("--fill",Math.max(0,Math.min(100,value/maximum*100))+"%");
    bar.setAttribute("role","meter");bar.setAttribute("aria-label",label);bar.setAttribute("aria-valuenow",value);
    bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax",maximum);bar.title=value+" / "+maximum;
    wrapper.append(bar);return wrapper;
  }
  node.replaceChildren(text(p.name+" · "+location),meter("生命",p.hp,p.maxHp,p.lifeLevel,"life"),meter("魔力",p.mp,p.maxMp,p.magicLevel,"magic"),text("剑 "+p.attackLevel+"　钥匙 "+keyText),text("经验 "+p.xp));
}
function sync(){
  const playing=Boolean(activeGame());
  const panelOpen=el('game-menu').open,choiceOpen=el('choice').open;
  const levelWasHidden=levelOffer.hidden;
  if(levelProfile&&levelProfile!==game?.state.profile){
    levelProfile=null;levelOffer.replaceChildren();
  }
  levelOffer.hidden=!levelProfile||busy||Boolean(game?.loading)||scroll.open||panelOpen||choiceOpen||worldAtlas.open||libraryOpen;
  const leveling=!levelOffer.hidden;
  if(leveling&&levelWasHidden)levelOffer.querySelector('button:enabled')?.focus({preventScroll:true});
  el('toggle').hidden=paperView||playing;
  el('toggle').disabled=!storageReady||busy||scroll.open;
  const menuDisabled=!storageReady||busy||scroll.open||choiceOpen||leveling;
  el('menu').disabled=menuDisabled;el('touch-menu').disabled=menuDisabled;
  viewToggle.disabled=!storageReady||busy||scroll.open||choiceOpen||worldAtlas.open||leveling||panelOpen&&modalType!=='pause';
  viewToggle.textContent=paperView?'画面：纸艺':'画面：像素';
  viewToggle.title=paperView?'切换到像素画面':'切换到纸艺画面';
  viewToggle.setAttribute('aria-label',viewToggle.textContent+'，'+viewToggle.title);
  paperTitle.hidden=!paperView||playing;
  for(const id of ['paper-start','paper-new','paper-saves'])el(id).disabled=!storageReady||busy||Boolean(game?.loading);
  el('status').textContent=game?.loading?'切换场景':running?'运行中':playing?'已暂停':'准备就绪';
  el('sound').textContent=audio.muted?'声音 关':'声音 开';el('sound').setAttribute('aria-pressed',String(!audio.muted));
  hud();
}
function pause(persist=true,{keepMusic=false,keepInput=false}={}){
  running=false;cancelAnimationFrame(animation);
  if(!keepInput)clearInput();
  if(!keepMusic)audio.pause();
  if(persist)saveProfile();
  sync();
}
function resume(){
  if(!activeGame()||running||busy||libraryOpen||levelProfile||scroll.open||el('game-menu').open||el('choice').open||worldAtlas.open)return;
  audio.resume();audio.unlock().catch(()=>notice('浏览器尚未开启声音，可点击声音按钮重试。'));
  game.syncMusic();running=true;last=performance.now();debt=0;sync();el('screen').focus({preventScroll:true});animation=requestAnimationFrame(tick);
}
const qualitySetting='hyrule.paper.quality',qualityOrder=['high','medium','low'],qualityLabels={high:'高',medium:'中',low:'低'};
const volumeSetting='hyrule.native.volume';
let paperQuality='high';
try{
  const savedQuality=localStorage.getItem(qualitySetting);
  if(qualityOrder.includes(savedQuality))paperQuality=savedQuality;
  const rawVolume=localStorage.getItem(volumeSetting);
  if(rawVolume!==null){
    const savedVolume=Number(rawVolume);
    if(Number.isFinite(savedVolume)&&savedVolume>=0&&savedVolume<=1)audio.setVolume(savedVolume);
  }
}catch{}
async function makeStage(paper,canvas){
  const View=paper?(await import('../paper/campaign-stage.js')).CampaignStage:Stage;
  canvas.classList.toggle('paper-view',paper);canvas.classList.toggle('pixel-view',!paper);
  return paper?new View(canvas,lib,{quality:paperQuality}):new View(canvas,lib);
}
function setView(paper){
  paperView=paper;
  document.documentElement.classList.toggle('paper-campaign',paper);
  delete el('hud').dataset.key;
}
function scheduleIdle(fn){
  const run=globalThis.requestIdleCallback??(cb=>setTimeout(cb,250));
  run(fn);
}
function warmAtlas(){
  scheduleIdle(()=>{worldAtlas.prepare().catch(error=>console.warn('手绘地图预加载失败',error));});
}
function warmUiAndAudio(){
  scheduleIdle(()=>{
    fetch(artUrl('interface/spells.svg')).catch(()=>{});
    if(lib.catalog?.items?.image){
      const img=new Image();img.src=artUrl(lib.catalog.items.image);img.decode().catch(()=>{});
    }
    audio.warmTracks().catch(()=>{});
    if(paperView)stage?.warmRegion?.(game?.state?.travel?.region??'west-hyrule');
  });
}
function ensureLibrary(){
  if(libraryBuilt||!lib.manifest)return;
  libraryBuilt=true;
  buildLibrary(el('library'),lib);
}
function activateStage(next){
  stage.canvas.hidden=true;stage.canvas.removeAttribute('id');
  if(stage.endingPage)stage.endingPage.hidden=true;
  next.canvas.id='screen';next.canvas.hidden=false;
  next.canvas.inert=el('game-menu').open;
  scroll.setCanvas(next.canvas);
  game.stage=stage=next;
}
async function switchView(){
  if(viewToggle.disabled||game.loading||libraryOpen||worldAtlas.open||el('choice').open)return;
  const dialog=el('game-menu'),pausedMenu=dialog.open;
  const play=running,previous=stage,previousPaper=paperView,paper=!previousPaper;
  busy=true;pause(false);
  if(pausedMenu)dialog.inert=true;
  el('status').textContent='切换画面中';
  try{
    await loadingProgress.run('正在切换画面',5,async advance=>{
      let next=renderStages.get(paper);
      if(!next){
        const canvas=stage.canvas.cloneNode(false);
        canvas.removeAttribute('id');canvas.hidden=true;stage.canvas.before(canvas);
        try{next=await makeStage(paper,canvas);}catch(error){canvas.remove();throw error;}
        renderStages.set(paper,next);
      }
      advance('渲染器已就绪');
      await game.prepareStage(next,advance);
      activateStage(next);
      setView(paper);
      try{game.draw();}
      catch(error){activateStage(previous);setView(previousPaper);game.draw();throw error;}
      if(paper)warmAtlas();
      advance('画面已绘制');
    });
  }finally{
    busy=false;sync();
    if(pausedMenu){dialog.inert=false;pauseMenu();}
    else if(play)resume();else if(!libraryOpen)viewToggle.focus({preventScroll:true});
  }
}
function toggleWorldAtlas(fromMenu=false){
  if(worldAtlas.open){closeWorldAtlas();return;}
  if(!activeGame()||busy||libraryOpen||game.loading||scroll.open||el('game-menu').open||el('choice').open)return;
  atlasWasRunning=running;
  atlasFromMenu=fromMenu;
  pause(true,{keepMusic:true});
  audio.resume();
  worldAtlas.show(game.state,lib.maps);
  setMenuInert(true);sync();
}
function closeWorldAtlas(){
  worldAtlas.close();
  setMenuInert(false);sync();
  const play=atlasWasRunning,menu=atlasFromMenu;
  atlasWasRunning=false;atlasFromMenu=false;
  if(menu&&!libraryOpen)pauseMenu();
  else if(play)resume();
  else if(!libraryOpen)el('screen').focus({preventScroll:true});
}
const frameInput={};
function tick(now){
  if(!running)return;
  debt+=Math.min(now-last,period*4);last=now;
  try{
    while(debt>=period&&running){
      if(!game.loading){
        if(!consumeHitstop(game.state.side)){
          for(const k in frameInput)delete frameInput[k];
          for(const k of held.keys())frameInput[k]=true;
          game.tick(frameInput);
        }
      }
      debt-=period;
    }
    if(!game.loading)game.draw();
    hud();
  }catch(e){pause(false);notice('场景运行中断。'+e.message);return;}
  if(running)animation=requestAnimationFrame(tick);
}
async function openProfile(index,profile){
  if(busy)return;
  clearTimeout(trialAdvanceTimer);bossTrial=null;overlays.reset();
  pause();closePanel(false);busy=true;sync();const old=active;
  try{
    const record=records[index];
    if(profile)await game.start(profile);else await game.restore(record.state);
    active=index;
  }catch(e){active=old;throw e;}
  finally{busy=false;sync();}
  saveProfile();resume();
}
async function toggle(){
  if(busy||!game||!storageReady)return;
  if(!activeGame())profilePanel();else resume();
}
function parkMenuContent(){
  const park=el('panel-park');
  saveLibrary.hidden=true;
  if(saveLibrary.parentElement!==park)park.append(saveLibrary);
  if(guide.parentElement!==park)park.append(guide);
}
function setMenuInert(inert){
  for(const id of ['screen','toggle','menu'])el(id).inert=inert;
  paperTitle.inert=inert;
}
function showPanel(title,type){
  scroll.hide();
  pause();modalType=type;
  const dialog=el('game-menu'),content=el('menu-content');
  parkMenuContent();
  content.className='native-menu';content.replaceChildren();
  dialog.classList.toggle('backpack',type==='inventory');
  setMenuInert(true);
  const h=document.createElement('h2');h.textContent=title;content.append(h);
  h.id=type==='inventory'?'bag-title':'game-menu-title';dialog.setAttribute('aria-labelledby',h.id);
  if(!dialog.open)dialog.show();
  sync();
  return content;
}
function closePanel(play=true){
  scroll.hide();
  const fromBackpack=modalType==='inventory';
  const returnToMenu=fromBackpack&&backpackFromMenu&&play;
  if(fromBackpack){play=play&&backpackWasRunning;backpackKey=null;backpackFromMenu=false;}
  modalType='';if(el('game-menu').open)el('game-menu').close();
  parkMenuContent();setMenuInert(false);
  sync();
  if(!activeGame()&&!libraryOpen)focusTitle();
  if(fromBackpack&&!play)el('screen').focus({preventScroll:true});
  if(returnToMenu)pauseMenu();else if(play)resume();
}
function para(parent,text,cls=''){const p=document.createElement('p');p.className=cls;p.textContent=text;parent.append(p);return p;}
function controls(parent,...buttons){const row=document.createElement('div');row.className='menu-actions';row.append(...buttons);parent.append(row);}
function pauseMenu(){
  if(!storageReady||busy||libraryOpen||game.loading||worldAtlas.open||el('choice').open)return;
  const playing=activeGame();
  const box=showPanel(playing?'暂停菜单':'游戏菜单','pause');
  const options=document.createElement('div');options.className='pause-options';box.append(options);
  const primary=playing?action('继续游戏',()=>closePanel(),'primary'):
    action('开始游戏',profilePanel,'primary');
  options.append(primary,action('存档管理',profilePanel),action('操作提示',operationPanel));
  if(playing)options.append(action('冒险背包',()=>{closePanel(false);inventory(true);}));
  if(playing&&!bossTrial)options.append(action('世界地图',()=>{closePanel(false);toggleWorldAtlas(true);}));
  if(playing&&!bossTrial)options.append(action('冒险日志',journalPanel));
  options.append(action('首领试炼',bossRushPanel));
  if(bossTrial)options.append(action('退出试炼',exitBossTrial));
  if(paperView)options.append(action(stage.closeUp?'切到全景':'角色特写',()=>{
    stage.closeUp=!stage.closeUp;game.draw();pauseMenu();
  }));
  if(paperView)options.append(action('纸艺画质：'+qualityLabels[paperQuality],()=>{
    paperQuality=qualityOrder[(qualityOrder.indexOf(paperQuality)+1)%qualityOrder.length];
    try{localStorage.setItem(qualitySetting,paperQuality);}catch{}
    stage.setQuality?.(paperQuality);
    pauseMenu();
  }));
  const volumeRow=document.createElement('label');volumeRow.className='volume-control';
  const volumeTitle=document.createElement('span');volumeTitle.textContent='音量';
  const volumeRange=document.createElement('input');volumeRange.type='range';volumeRange.min='0';volumeRange.max='100';
  volumeRange.value=String(Math.round(audio.volume*100));volumeRange.setAttribute('aria-label','音量');
  const volumeValue=document.createElement('output');volumeValue.textContent=volumeRange.value+'%';
  volumeRange.oninput=()=>{
    const pct=Number(volumeRange.value),vol=pct/100;
    volumeValue.textContent=pct+'%';
    audio.setVolume(vol);
    if(vol>0&&audio.muted){audio.setMuted(false);audio.unlock().catch(()=>{});sync();}
    try{localStorage.setItem(volumeSetting,String(vol));}catch{}
  };
  volumeRow.append(volumeTitle,volumeRange,volumeValue);
  options.append(volumeRow);
  const directionOption=action('',()=>{
    useJoystick=!useJoystick;showTouchDirection();
    try{localStorage.setItem(directionSetting,useJoystick?'joystick':'dpad');}catch{}
    labelTouchDirection(directionOption);
  },'touch-direction-option');
  labelTouchDirection(directionOption);options.append(directionOption);
  options.append(action('素材库',()=>{location.hash='#archive';}));
  primary.focus({preventScroll:true});
}
function operationPanel(){
  const box=showPanel('操作提示','controls');
  box.append(el('operation-guide').content.cloneNode(true));
  if(paperView)box.append(guide);
  const back=action('返回菜单',pauseMenu);
  controls(box,back);back.focus({preventScroll:true});
}
function journalPanel(){
  const box=showPanel('海拉鲁冒险日志','journal');
  renderJournal(box,game.state);
  const back=action('返回菜单',pauseMenu);
  controls(box,back);back.focus({preventScroll:true});
}
const bossBestKey='hyrule.bossrush.best';
function readBossBest(){
  try{const n=Number(localStorage.getItem(bossBestKey));return Number.isFinite(n)&&n>0?n:0;}catch{return 0;}
}
function bossRushPanel(){
  const box=showPanel('首领试炼','boss-rush');
  renderBossRushMenu(box,{
    bestMs:readBossBest(),
    onStartRush:()=>startBossTrial(0,true),
    onStartSingle:index=>startBossTrial(index,false),
    onBack:pauseMenu,
  });
}
async function startBossTrial(index,rush){
  if(busy)return;
  clearTimeout(trialAdvanceTimer);
  pause(false);closePanel(false);busy=true;sync();
  try{
    const stageDef=BOSS_STAGES[index];
    bossTrial={rush,index,startedAt:performance.now()};
    overlays.reset();
    const profile=createTrialProfile(index);
    game.state={format:nativeFormat,mode:'title',profile,travel:createTravel(),side:null,context:null};
    await game.enter(trialContext(stageDef));
  }finally{busy=false;sync();}
  resume();
}
function exitBossTrial(){
  clearTimeout(trialAdvanceTimer);
  bossTrial=null;
  overlays.reset();
  closePanel(false);
  game.state={mode:'title'};game.track=null;audio.stop();game.draw();
  sync();focusTitle();
}
function handleTrialVictory(){
  if(!bossTrial)return;
  const trial=bossTrial;
  if(trial.rush&&trial.index+1<BOSS_STAGES.length){
    const nextIdx=trial.index+1,nextStage=BOSS_STAGES[nextIdx];
    notice('首领已击败！即将进入第 '+(nextIdx+1)+'/8 战：'+nextStage.name,1400);
    clearTimeout(trialAdvanceTimer);
    trialAdvanceTimer=setTimeout(async()=>{
      if(!bossTrial||bossTrial!==trial)return;
      pause(false,{keepMusic:true});busy=true;sync();
      try{
        trial.index=nextIdx;
        const p=game.state.profile;
        p.hp=p.maxHp;p.mp=p.maxMp;p.attackLevel=p.magicLevel=p.lifeLevel=nextIdx>=5?8:6;
        p.selectedSpell=nextStage.id==='carock'?'reflect':nextStage.id==='thunderbird'?'thunder':'shield';
        p.defeatedBosses={};
        await game.enter(trialContext(nextStage));
      }finally{busy=false;sync();}
      resume();
    },1100);
    return;
  }
  const elapsed=performance.now()-trial.startedAt;
  let recordNote='';
  if(trial.rush){
    const prev=readBossBest();
    if(!prev||elapsed<prev){
      try{localStorage.setItem(bossBestKey,String(Math.round(elapsed)));}catch{}
      recordNote='（刷新最佳纪录！）';
    }
  }
  const box=showPanel(trial.rush?'8 首领连战制霸！':'试炼胜利','death');
  para(box,(trial.rush?'全部 8 位宫殿守卫已击败！':'已击败 '+BOSS_STAGES[trial.index].name+'！')+' 用时 '+formatTrialTime(elapsed)+recordNote);
  controls(box,
    action('再来一次',()=>startBossTrial(trial.rush?0:trial.index,trial.rush),'primary'),
    action('试炼菜单',bossRushPanel),
    action('退出试炼',exitBossTrial)
  );
}
function menuBack(){
  if(modalType==='death')return;
  if(['pause','inventory','legacy','ending'].includes(modalType))closePanel();
  else if(modalType==='register'||modalType==='new-profile')profilePanel();
  else if(modalType==='profiles'||modalType==='saves')backFromSaves();
  else pauseMenu();
}
function backFromSaves(){
  if(activeGame())pauseMenu();else closePanel(false);
}
function registerProfile(index){
  const box=showPanel('新建存档','register'),form=document.createElement('form'),input=document.createElement('input');
  para(box,'角色档案 '+(index+1)+' · 从北方神殿开始');
  input.maxLength=12;input.placeholder='角色名';input.value='林克';input.setAttribute('aria-label','角色名');
  const field=document.createElement('div'),difficulty=document.createElement('select');
  const label=document.createElement('label'),detail=document.createElement('small');
  field.className='profile-difficulty';label.textContent='难度';detail.id='profile-difficulty-detail';
  label.htmlFor=difficulty.id='profile-difficulty';
  difficulty.setAttribute('aria-describedby',detail.id);
  for(const [value,name] of Object.entries(difficultyNames))difficulty.add(new Option(name,value));
  difficulty.value='normal';
  const descriptions={easy:'林克受到的伤害减半。',normal:'标准伤害，显示高低段攻击提示。',master:'关闭敌人的高低段闪光提示。'};
  const updateDifficulty=()=>{
    const mode=difficulty.value;
    detail.textContent='初始 '+startingLives[mode]+' 条命。'+descriptions[mode];
  };
  difficulty.onchange=updateDifficulty;updateDifficulty();field.append(label,difficulty,detail);
  const go=document.createElement('button');go.className='primary';go.textContent='开始新冒险';
  form.append(input,field,go);box.append(form);controls(box,action('取消',profilePanel));
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||go.disabled)return;
    const profile=createProfile(input.value.trim()||'林克',difficulty.value);go.disabled=true;
    try{
      if(records[index] && !await ask('替换角色「'+records[index].name+'」？','将在档案 '+(index+1)+' 从头开始，原角色的自动进度会被覆盖。'))return;
      if(localStorage.getItem(profileKeys[index])!==rawRecords[index])throw Error('此位置已在另一页面更新，请刷新后重新选择。');
      await openProfile(index,profile);
    }catch(err){notice(err.message);}finally{go.disabled=false;}
  };
  input.focus({preventScroll:true});input.select();
}
function newProfilePanel(){
  if(!game||busy||game.loading)return;
  const hasEmpty=records.some(r=>!r);
  const box=showPanel(hasEmpty?'选择新存档':'选择要替换的角色档案','new-profile'),list=document.createElement('div');list.className='choices';
  if(!hasEmpty)para(box,'三个角色档案均已使用。');
  box.append(list);
  records.forEach((r,i)=>{if(!hasEmpty||!r)list.append(action((i+1)+'　'+(r?.name??'空档案'),()=>registerProfile(i)));});
  controls(box,action('取消',profilePanel));
  list.firstElementChild.focus({preventScroll:true});
}
function focusTitle(){
  (paperView?el('paper-start'):el('toggle')).focus({preventScroll:true});
}
function saveTabs(box,page){
  const tabs=document.createElement('div');tabs.className='save-tabs';
  for(const [key,label,open] of [['profiles','角色档案',profilePanel],['saves','即时存档',snapshotPanel]]){
    const tab=action(label,open);
    if(page===key)tab.setAttribute('aria-current','page');
    tabs.append(tab);
  }
  box.append(tabs);
}
function snapshotPanel(){
  const box=showPanel('即时存档','saves');
  saveTabs(box,'saves');box.append(saveLibrary);saveLibrary.hidden=false;renderSlots();
  controls(box,action(activeGame()?'返回菜单':'返回标题',backFromSaves));
  box.querySelector('#slots button:enabled, #import')?.focus({preventScroll:true});
}
function profilePanel(){
  if(!game||busy||game.loading)return;
  const box=showPanel(activeGame()?'存档管理':'选择存档','profiles'),list=document.createElement('div');list.className='choices';
  saveTabs(box,'profiles');
  box.append(list);
  records.forEach((r,i)=>{
    const difficulty=r?.state?.profile?.difficulty;
    const name=Object.hasOwn(difficultyNames,difficulty)?difficultyNames[difficulty]:difficultyNames.normal;
    const text=r?r.name+'　·　'+name+'　·　继续冒险':'空档案　·　登记姓名';
    list.append(action((i+1)+'　'+text,()=>r?openProfile(i):registerProfile(i)));
  });
  controls(box,action(activeGame()?'返回菜单':'返回标题',backFromSaves),action('开场故事',()=>{
    const lines=lib.scenes.intro.lines.map(s=>s.replace('{f6}','–')).filter(s=>s.trim());
    storyPages('林克的冒险',Array.from({length:Math.ceil(lines.length/4)},(_,i)=>lines.slice(i*4,i*4+4).join('\n')),profilePanel);
    audio.play('title');audio.resume();audio.unlock().catch(()=>{});game.track=null;
  }),...(records[active]?[action('删除当前角色',async()=>{
    if(!await ask('删除 '+records[active].name+'？','该角色的自动记录将被删除，三个即时存档仍可单独读取。'))return;
    if(localStorage.getItem(profileKeys[active])!==rawRecords[active])throw Error('档案已由其他页面更新。');
    localStorage.removeItem(profileKeys[active]);rawRecords[active]=null;records[active]=null;
    game.state={mode:'title'};game.track=null;audio.stop();game.draw();profilePanel();sync();
  })]:[]));
  list.children[active]?.focus({preventScroll:true});
}
function inventory(fromMenu=false){
  if(!activeGame()||busy||game.loading||libraryOpen||scroll.open||el('game-menu').open||game.state.interlude)return;
  backpackWasRunning=running;
  backpackFromMenu=fromMenu;
  const box=showPanel('冒险背包','inventory');
  backpackKey=openBackpack(box,game.state.profile,lib,{
    close:()=>closePanel(),changed:()=>{hud();saveProfile();},
    cast:game.state.mode==='side'?()=>{game.cast();saveProfile();closePanel();}:null
  });
}
function levelPanel(){
  const p=game.state.profile;
  levelProfile=p;
  const heading=document.createElement('h2'),choices=document.createElement('div');
  heading.id='level-title';heading.textContent='提升等级';heading.setAttribute('aria-live','polite');
  choices.className='level-options';
  function dismiss(){
    levelProfile=null;levelOffer.replaceChildren();
    sync();saveProfile();resume();
  }
  for(const c of levelChoices(p)){
    const label=statText[c.stat]+' '+c.level+' → '+(c.level<8?c.level+1:'额外生命')+' · '+c.cost+' 经验';
    const b=action(label,()=>{if(game.state.profile===p&&applyLevel(p,c.stat))dismiss();});
    b.disabled=!c.available;choices.append(b);
  }
  levelOffer.replaceChildren(heading);
  para(levelOffer,'当前经验 '+p.xp,'level-xp');
  levelOffer.append(choices,action('保留经验',dismiss,'keep-xp'));
  pause(true,{keepMusic:true,keepInput:true});
}
const levelDirections={up:-1,left:-1,down:1,right:1};
function levelInput(name){
  const buttons=[...levelOffer.querySelectorAll('button:enabled')];
  const focused=buttons.indexOf(document.activeElement);
  if(Object.hasOwn(levelDirections,name)){
    const step=levelDirections[name],index=focused<0?(step>0?0:buttons.length-1):(focused+step+buttons.length)%buttons.length;
    buttons[index]?.focus();
  }else if(name==='a'||name==='start'){
    (buttons[focused]??buttons[0])?.click();
  }else if(name==='b'){
    levelOffer.querySelector('.keep-xp')?.click();
  }else return false;
  return true;
}
function storyPages(title,pages,after,present){
  pause(true,{keepMusic:true,keepInput:true});closePanel(false);
  const cleanup=present?.();
  scroll.show(title,pages,()=>{if(after)after();else resume();sync();},cleanup);
  if(cleanup)game.draw();
  sync();
}
function raiseReward(reward){
  const side=game.state.side,h=side?.hero;
  if(!h)return;
  const {frame,facing}=h,{heldItem}=side,{fairy}=side.effects;
  awardPose=true;
  h.frame=side.reward?linkPose.lift:side.palaceId?linkPose.liftPalace:side.group==='towns'?linkPose.liftTown:linkPose.liftField;
  h.facing=-1;
  delete side.effects.fairy;
  if(lib.catalog.items?.frames[reward.id])side.heldItem={id:reward.id};
  return ()=>{
    h.frame=frame;h.facing=facing;
    if(fairy!==undefined)side.effects.fairy=fairy;
    if(heldItem)side.heldItem=heldItem;else delete side.heldItem;
    awardPose=false;
    if(game.state.side===side)game.draw();
  };
}
function presentAcquisition({rewards,dialogue,level}){
  const queue=[...rewards];
  function next(){
    const reward=queue.shift();
    if(!reward){if(level)levelPanel();else resume();return;}
    const learned=reward.type==='learned';
    const name=learned?(techniques[reward.name]??('「'+(inventoryName(reward.name)??reward.name)+'」魔法')):
      inventoryName(reward.key??treasures[reward.id]??questPickups[reward.id])??otherItems[reward.id]??'道具';
    const message=(learned?'学会了':'获得了')+name+'。';
    const title=learned?(techniques[reward.name]?'习得招式':'习得魔法'):'获得道具';
    storyPages(title,[message],next,()=>raiseReward(reward));
    if(!learned)notice(message,2000);
  }
  if(dialogue)storyPages(dialogue.source==='sign'?'路牌':'对白',String(dialogue.text).split('\f'),next);
  else next();
}
function onEvent(e){
  if(e.type==='scene'){scroll.hide();overlays.onScene(game.state);sync();if(!busy)queueMicrotask(saveProfile);return;}
  if(e.type==='xp'){overlays.spawnXp(e.value);return;}
  if(e.type==='boss'&&bossTrial){
    const alive=game.state.side?.actors?.some(a=>a.boss&&!a.dead);
    if(!alive)handleTrialVictory();
    return;
  }
  if(e.type==='dialog')storyPages(e.source==='sign'?'路牌':'对白',String(e.text).split('\f'));
  if(e.type==='error'){pause(false);notice(e.text);}
  if(e.type==='notice')notice(e.text);
  if(e.type==='level'&&!bossTrial)levelPanel();
  if(e.type==='death'){
    if(bossTrial){
      const box=showPanel('试炼失败','death');
      para(box,'在 '+BOSS_STAGES[bossTrial.index].name+' 一战中倒下。');
      controls(box,
        action('重试本战',()=>startBossTrial(bossTrial.index,bossTrial.rush),'primary'),
        action('试炼菜单',bossRushPanel),
        action('退出试炼',exitBossTrial)
      );
      return;
    }
    const box=showPanel('林克倒下了','death');
    para(box,game.state.profile.lives>1?'余命 '+(game.state.profile.lives-1):
      isGreatPalaceRestart(game.state.context)?'继续冒险将从大宫殿入口重新出发。':'继续冒险将从北方神殿重新出发。');
    controls(box,action('继续冒险',async()=>{closePanel(false);await game.respawn();resume();},'primary'));
  }
  if(e.type==='ending'){
    if(bossTrial){handleTrialVictory();return;}
    const box=showPanel('冒险完成','ending');para(box,'海拉鲁恢复了和平。');
    controls(box,action('新的冒险',async()=>{
      const old=game.state.profile,next=createProfile(old.name,old.difficulty);
      for(const name of ['attackLevel','magicLevel','lifeLevel','spells','techniques'])next[name]=structuredClone(old[name]);
      closePanel(false);await game.start(next);resume();
    },'primary'),action('返回角色档案',profilePanel));saveProfile();
  }
  if(e.type==='acquisition')presentAcquisition(e);
}
function ask(title,text,selectSlot=false){
  const d=el('choice');el('choice-title').textContent=title;el('choice-text').textContent=text;
  el('dest-label').hidden=!selectSlot;
  el('dest').replaceChildren(...slots.map((r,i)=>new Option(nameOf(i)+(r?' · 已使用':' · 空'),i)));
  el('dest').selectedIndex=Math.max(0,slots.findIndex(r=>!r));d.returnValue='';
  const previous=document.activeElement,menu=el('game-menu');
  d.show();menu.inert=true;setMenuInert(true);sync();
  (selectSlot?el('dest'):d.querySelector('[value="cancel"]')).focus({preventScroll:true});
  return new Promise(resolve=>d.addEventListener('close',()=>{
    menu.inert=false;setMenuInert(menu.open||worldAtlas.open);sync();
    if(previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});
    resolve(d.returnValue==='yes');
  },{once:true}));
}
async function exclusive(fn){
  if(!game||busy||game.loading)return;
  const play=running;pause();busy=true;sync();
  let result;
  try{result=await fn();}
  catch(e){notice('操作失败。'+e.message);}
  finally{
    busy=false;sync();
    if((result==='pause'||result==='resume')&&!el('game-menu').open)saveProfile();
    if(result==='resume'||play&&result!=='pause')resume();
  }
}
async function change(i,r){
  try{await changeSlot(slotKey(i),slots[i],r);slots[i]=r;}
  catch(e){slots[i]=await readSlot(slotKey(i));throw e;}
  finally{renderSlots();}
}
function renderSlots(){
  el('count').textContent=slots.filter(Boolean).length+' / 3';
  const slotButton=(label,fn)=>action(label,()=>exclusive(fn));
  el('slots').replaceChildren(...slots.map((r,i)=>{
    const row=document.createElement('div');row.className='slot';
    const thumb=document.createElement('div');thumb.className='slot-thumb';
    if(r){const img=new Image();img.src=r.thumbnail;img.alt='';thumb.append(img);}else thumb.textContent='0'+(i+1);
    const name=document.createElement('div'),label=document.createElement('b'),time=document.createElement('small');
    label.className='slot-name';label.textContent=nameOf(i);time.className='slot-time';time.textContent=r?new Date(r.time).toLocaleString('zh-CN',{hour12:false}):'空存档位';name.append(label,time);
    const save=async()=>{
      if(!activeGame())throw Error('请先开始冒险。');
      if(r&&!await ask('覆盖'+nameOf(i)+'？','将保存当前角色和所在场景。'))return;
      const state=game.snapshot();state.profileSlot=active;
      const thumbnail=stage.thumbnail(),blob=await packSave(state,thumbnail,nativeFormat);
      await change(i,{blob,thumbnail,time:Date.now(),revision:crypto.randomUUID()});notice('已写入'+nameOf(i)+'。');
    };
    const load=()=>loadingProgress.run('正在读取进度',6,async advance=>{
      const record=await readSlot(slotKey(i));
      if(!record)throw Error('存档已被移除');
      advance('即时存档已读取');
      const data=await unpackSave(record.blob,nativeFormat);
      advance('存档已解压');
      const index=data.snapshot.profileSlot??active;
      if(!Number.isInteger(index)||index<0||index>2)throw Error('角色位置无效。');
      if(records[index] && records[index].name!==data.snapshot.profile?.name &&
        !await ask('替换角色进度？','此即时存档将恢复到角色档案 '+(index+1)+'。'))return;
      await game.restore(data.snapshot,advance);active=index;notice('已读取'+nameOf(i)+'。');
      closePanel(false);return 'resume';
    });
    const open=r?slotButton('读取',load):slotButton('写入',save);
    if(!r&&!activeGame())open.disabled=true;
    row.append(thumb,name,open);
    if(r){const acts=document.createElement('div');acts.className='slot-actions';acts.append(slotButton('覆盖',save),slotButton('导出',()=>download(r.blob,'林克-重制版-'+(i+1)+'.hys')),slotButton('删除',async()=>{
      if(await ask('删除'+nameOf(i)+'？','此处的即时存档将被移除。'))await change(i,null);
    }));row.append(acts);}
    return row;
  }));
}
el('file').onchange=()=>exclusive(async()=>{
  const file=el('file').files[0];el('file').value='';if(!file)return;
  if(/\.sav$/i.test(file.name)){
    const profiles=await loadingProgress.run('正在读取导入文件',2,async advance=>{
      const bytes=new Uint8Array(await file.arrayBuffer());advance('卡带存档已读取');
      const roles=legacyProfiles(bytes);advance('角色记录已解析');return roles;
    });
    if(!profiles.length)throw Error('没有识别出已登记的角色。');
    const box=showPanel('导入原版角色','legacy');
    para(box,'选择一个角色迁入当前档案。从北方神殿开始，保留等级、容器、装备、法术、钥匙和已放置的水晶。');
    profiles.forEach(({profile:p})=>box.append(action(p.name,async()=>{
      if(!await ask('导入 '+p.name+'？','将替换角色档案 '+(active+1)+'。'))return;
      closePanel(false);await game.start(p);saveProfile();resume();
    })));controls(box,action('取消',()=>closePanel()));return 'pause';
  }
  const data=await loadingProgress.run('正在读取导入文件',2,async advance=>{
    const snapshot=await unpackSave(file,nativeFormat);advance('存档文件已解压');
    validateState(snapshot.snapshot,lib);advance('存档数据已校验');return snapshot;
  });
  if(!await ask('导入即时存档','选择写入位置。',true))return;
  const i=Number(el('dest').value);if(slots[i]&&!await ask('覆盖'+nameOf(i)+'？','原位置将改为导入的存档。'))return;
  await change(i,{blob:file,thumbnail:data.thumbnail,time:data.time,revision:crypto.randomUUID()});notice('已导入'+nameOf(i)+'。');
});
el('import').onclick=()=>{if(!busy&&game){pause();el('file').click();}};
el('toggle').onclick=()=>toggle().catch(e=>notice(e.message));
viewToggle.onclick=()=>switchView().catch(e=>notice('画面切换失败。'+e.message));
el('menu').onclick=pauseMenu;
el('touch-menu').onclick=()=>{
  if(el('choice').open)return;
  if(worldAtlas.open)closeWorldAtlas();
  else if(el('game-menu').open)menuBack();
  else pauseMenu();
};
el('sound').onclick=()=>{audio.setMuted(!audio.muted);if(!audio.muted)audio.unlock().catch(e=>notice(e.message));sync();if(running)el('screen').focus();};
el('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await el('station').requestFullscreen();}catch{notice('浏览器未提供全屏。');}};
function key(name,source,down){
  if(!down){const set=held.get(name);set?.delete(source);if(!set?.size)held.delete(name);return;}
  if(!game||busy||libraryOpen||game.loading)return;
  if(!running){if(name==='start')toggle().catch(e=>notice(e.message));return;}
  if(paperView&&name==='up'&&game.state.context?.castle&&game.state.mode==='side'&&Math.abs(game.state.side.hero.x-368)<36&&game.state.side.hero.grounded){
    storyPages('沉睡的公主',['火盆映亮了床边的金线。公主仍在沉睡。']);return;
  }
  if(name==='start'){if(game.state.mode==='ending'){if(game.state.finished)onEvent({type:'ending'});else game.state.endingFrame+=180;}else inventory();return;}
  if(name==='select'){if(game.state.mode==='world'){held.set('b',new Set([source]));return;}game.cast();return;}
  const sources=held.get(name)??new Set();sources.add(source);held.set(name,sources);
}
const keys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyX:'a',KeyZ:'b',Enter:'start',ShiftLeft:'select',ShiftRight:'select'};
function trapTab(event,dialog){
  if(event.code!=='Tab')return;
  const items=[...dialog.querySelectorAll('button:enabled,input:enabled,select:enabled,a[href],summary,[tabindex="0"]')]
    .filter(item=>item.tabIndex>=0&&item.getClientRects().length);
  const focused=document.activeElement;
  const atEdge=focused===(event.shiftKey?items[0]:items.at(-1));
  if(atEdge||!items.includes(focused)){
    (event.shiftKey?items.at(-1):items[0])?.focus();
    event.preventDefault();
  }
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const choice=el('choice'),menu=el('game-menu');
  if(choice.open){
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)choice.close('cancel');}
    else trapTab(e,choice);
    return;
  }
  if(worldAtlas.open){
    if(e.code==='Escape'||e.code==='KeyM'){e.preventDefault();if(!e.repeat)closeWorldAtlas();}
    else trapTab(e,worldAtlas.dialog);
    return;
  }
  if(modalType==='inventory'&&el('game-menu').open){
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)closePanel();}
    else if(e.code==='Tab')trapTab(e,menu);
    else backpackKey?.(e);
    return;
  }
  if(menu.open){
    if(e.code==='Escape'){e.preventDefault();if(!busy&&!e.repeat)menuBack();return;}
    trapTab(e,menu);
    if(e.target.closest('input,select'))return;
    if(modalType!=='controls'&&(e.code==='ArrowUp'||e.code==='ArrowDown')){
      const buttons=[...el('menu-content').querySelectorAll('button:enabled')].filter(button=>button.getClientRects().length);
      const from=buttons.indexOf(document.activeElement),delta=e.code==='ArrowDown'?1:-1;
      buttons[(from+delta+buttons.length)%buttons.length]?.focus();e.preventDefault();
    }
    return;
  }
  if(scroll.handleKey(e))return;
  if(!levelOffer.hidden){
    if(e.code==='Tab'){trapTab(e,levelOffer);return;}
    const name=e.code==='Escape'?'b':keys[e.code];
    const direction=Object.hasOwn(levelDirections,name);
    if(direction||['a','b','start'].includes(name)){
      e.preventDefault();
      // A direction held before the prompt still belongs to gameplay.
      if(!e.repeat||direction&&!held.get(name)?.has(e.code))levelInput(name);
    }
    return;
  }
  if(e.code==='KeyM'&&activeGame()&&
    !e.target.closest('input,select,textarea,[contenteditable=true]')){
    e.preventDefault();if(!e.repeat)toggleWorldAtlas();return;
  }
  if(!paperTitle.hidden&&!libraryOpen&&e.target.closest('#paper-title')&&['ArrowLeft','ArrowRight'].includes(e.code)){
    const buttons=[...paperTitle.querySelectorAll('button:not([hidden]):enabled')];
    const from=buttons.indexOf(e.target),delta=e.code==='ArrowRight'?1:-1;
    buttons[(from+delta+buttons.length)%buttons.length]?.focus({preventScroll:true});e.preventDefault();return;
  }
  if(e.code==='KeyB'&&!scroll.open&&!e.target.closest('input,select,textarea,[contenteditable=true]')&&activeGame()&&!libraryOpen){
    e.preventDefault();if(!e.repeat)inventory();return;
  }
  if((e.code==='KeyQ'||e.code==='KeyE')&&!scroll.open&&!e.target.closest('input,select,textarea,[contenteditable=true]')&&activeGame()&&!libraryOpen){
    e.preventDefault();if(!e.repeat)switchSpell(e.code==='KeyQ'?-1:1);return;
  }
  if(e.code==='Escape'&&!libraryOpen){e.preventDefault();if(!e.repeat)pauseMenu();return;}
  if(e.target.closest('input,select,button,a')||!keys[e.code])return;
  if(!running&&e.code!=='Enter')return;
  e.preventDefault();
  if(!e.repeat)key(keys[e.code],e.code,true);
});
function release(name,source){key(name,source,false);if(name==='select')key('b',source,false);}
window.addEventListener('keyup',e=>{if(keys[e.code])release(keys[e.code],e.code);});
const directionSource=Symbol('touch direction');
const directionInput={
  context(){
    if(!activeGame()||busy||libraryOpen||game.loading||scroll.open||el('game-menu').open||
       el('choice').open||worldAtlas.open)return null;
    return levelOffer.hidden?'game':'level';
  },
  press(direction,mode){
    if(mode==='level')levelInput(direction);
    else{
      if(!running)resume();
      key(direction,directionSource,true);
    }
  },
  release:direction=>release(direction,directionSource)
};
const touchDpad=el('touch-dpad'),stick=el('touch-joystick');
const touchJoystick=mountTouchJoystick(stick,directionInput),touchWheel=mountTouchWheel(touchDpad,directionInput);
const gamepad=createGamepadPoller({
  onPress:(name,source)=>{
    if(busy||el('game-menu').open||el('choice').open||worldAtlas.open||libraryOpen)return;
    if(name==='prevSpell'||name==='nextSpell'){switchSpell(name==='prevSpell'?-1:1);return;}
    if(!running&&activeGame()&&name==='start'){resume();return;}
    key(name,source,true);
  },
  onRelease:(name,source)=>release(name,source),
  onScrollAdvance:()=>scroll.advance(),
  onLevelInput:name=>levelInput(name),
  isScrollOpen:()=>scroll.open,
  isLevelOpen:()=>!levelOffer.hidden,
});
const directionSetting='hyrule.native.touch-direction';
let useJoystick=false;
try{useJoystick=localStorage.getItem(directionSetting)==='joystick';}catch{}
function showTouchDirection(){
  touchJoystick.reset();touchWheel.reset();
  touchDpad.hidden=useJoystick;stick.hidden=!useJoystick;
}
function labelTouchDirection(button){
  button.textContent=useJoystick?'方向控制：虚拟摇杆':'方向控制：八方向轮盘';
  button.setAttribute('aria-pressed',String(useJoystick));
  button.title=useJoystick?'切换为八方向轮盘':'切换为虚拟摇杆';
}
showTouchDirection();
for(const b of document.querySelectorAll('.touch-tools [data-pad],.ab [data-pad]')){
  const name=b.dataset.pad,pointers=new Set();
  b.onpointerdown=e=>{
    e.preventDefault();
    if(scroll.open){if(name==='a'||name==='b')scroll.advance();return;}
    if(busy||el('game-menu').open||el('choice').open||worldAtlas.open)return;
    if(!levelOffer.hidden){
      if(!levelInput(name))return;
    }else{
      if(!running&&activeGame())resume();
      key(name,e.pointerId,true);
    }
    pointers.add(e.pointerId);b.setPointerCapture(e.pointerId);b.classList.add('held');
  };
  const releasePad=e=>{
    release(name,e.pointerId);
    pointers.delete(e.pointerId);
    if(!pointers.size)b.classList.remove('held');
  };
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=releasePad;
  b.oncontextmenu=e=>e.preventDefault();
}
el('game-menu').addEventListener('cancel',e=>{e.preventDefault();if(modalType!=='death')closePanel();});
window.addEventListener('blur',()=>{if(running)pause();else if(levelProfile)clearInput();});
window.addEventListener('pagehide',()=>pause());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(running)pause();else if(levelProfile)clearInput();}
});
function route(){
  const wasLibrary=libraryOpen;
  libraryOpen=location.hash==='#archive';if(libraryOpen){
    ensureLibrary();
    const wasReading=worldAtlas.open||scroll.open;
    if(el('choice').open)el('choice').close('cancel');
    if(worldAtlas.open)closeWorldAtlas();
    if(el('game-menu').open)closePanel(false);
    scroll.hide();if(running||wasReading||levelProfile)pause();else sync();
  }
  el('archive').hidden=!libraryOpen;el('play').hidden=libraryOpen;
  if(wasLibrary&&!libraryOpen){
    if(activeGame())pauseMenu();else if(storageReady)focusTitle();
  }
}
window.addEventListener('hashchange',route);route();
async function boot(){
  await loadingProgress.run('正在加载游戏',12,async advance=>{
    const effects=audio.prepareEffects().then(()=>advance('战斗音效已就绪'),error=>{
      console.warn('音效预载失败',error);advance('音效预载结束');
    });
    await Promise.all([lib.load(advance),effects]);
    setView(paperView);
    stage=await makeStage(paperView,el('screen'));renderStages.set(paperView,stage);
    advance('渲染器已就绪');
    game=new Adventure(lib,stage,audio,onEvent,loadingProgress);await game.init(advance);
    if(libraryOpen)ensureLibrary();
    try{
      const pref=Number(localStorage.getItem('hyrule.native.active'));if([0,1,2].includes(pref))active=pref;
    }catch(error){notice('浏览器档案读取失败。'+error.message);}
    for(let i=0;i<3;i++){
      try{
        rawRecords[i]=localStorage.getItem(profileKeys[i]);if(rawRecords[i])records[i]=JSON.parse(rawRecords[i]);
        slots[i]=await readSlot(slotKey(i));
        advance('存档 '+(i+1)+' 已读取');
      }catch(error){notice('浏览器档案读取失败。'+error.message);advance('存档 '+(i+1)+' 检查结束');}
    }
  });
  storageReady=true;
  renderSlots();sync();
  if(paperView)warmAtlas();
  warmUiAndAudio();
  if(!libraryOpen)focusTitle();
  const url=new URL(location.href);
  if(url.searchParams.get('new')==='1'){
    url.searchParams.delete('new');history.replaceState(null,'',url);
    newProfilePanel();
  }
  if(import.meta.env.PROD&&'serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }
}
boot().catch(e=>{const message=el('screen-message');message.textContent='无法启动原生场景。'+e.message;message.hidden=false;el('status').textContent='加载失败';console.error(e);});
