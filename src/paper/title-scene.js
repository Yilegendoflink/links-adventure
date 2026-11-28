import './title-scene.css';

function paperTexture(cover) {
  const grain=document.createElement('canvas');
  grain.width=grain.height=128;
  const paper=grain.getContext('2d');
  let seed=259;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  for(let i=0;i<4800;i++){
    paper.fillStyle=i%2?'#271e2d16':'#fff4d21b';
    paper.fillRect(random()*128,random()*128,1+random()*2,.5);
  }
  cover.style.setProperty('--title-fibre','url('+grain.toDataURL()+')');
}

export function mountTitle(host,{start,newGame,saves}){
  const cover=document.createElement('section');
  cover.id='paper-title';cover.hidden=true;cover.setAttribute('aria-labelledby','paper-wordmark');
  cover.innerHTML=`
    <div class="title-border" aria-hidden="true"></div>
    <h1 id="paper-wordmark" aria-label="Zelda II: Link’s Adventure">
      <span class="title-series" aria-hidden="true">Zelda II:</span>
      <span class="title-main" aria-hidden="true"><span class="title-initial">L</span>ink’s <span class="title-initial">A</span>dventure</span>
    </h1>
    <div class="title-actions" aria-label="游戏主菜单">
      <button type="button" id="paper-start" disabled>开始游戏</button>
      <button type="button" id="paper-new" disabled>新游戏</button>
      <button type="button" id="paper-saves" disabled>即时存档</button>
    </div>`;
  cover.querySelector('#paper-start').onclick=start;
  cover.querySelector('#paper-new').onclick=newGame;
  cover.querySelector('#paper-saves').onclick=saves;
  host.append(cover);
  paperTexture(cover);
  return cover;
}
