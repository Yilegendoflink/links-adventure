import {regionNames,travelPosition} from '../native/world.js';
import layout from './world-atlas-layout.json' with {type:'json'};
import './world-atlas.css';

const assets=import.meta.env.BASE_URL+'game-art/interface/';
const parchment=assets+'world-atlas-parchment.webp';
const charts=Object.fromEntries(Object.keys(regionNames).map(region=>[region,assets+'world-atlas-'+region+'.webp']));
const zoomStops=[1,1.6,2.3,3.3];

export function atlasLocation(state,maps){
  const travel=state.travel,region=travel.region;
  const entry=state.mode==='side'&&maps[region].locations.find(place=>place.slot===state.context?.areaSlot);
  if(entry)return {region,x:entry.x,y:entry.y,entrance:true};
  const stride=travelPosition(travel);
  return {region,x:stride.x/16-.5,y:stride.y/16-.5,entrance:state.mode==='side'};
}

function markerPosition({region,x,y}){
  const {origin,crop}=layout.regions[region];
  return [(origin[0]+x*layout.cell[0]-crop[0])/crop[2],(origin[1]+y*layout.cell[1]-crop[1])/crop[3]];
}

export function mountWorldAtlas(display,onClose){
  const dialog=document.createElement('dialog');
  dialog.id='world-atlas';dialog.setAttribute('aria-labelledby','world-atlas-title');
  dialog.setAttribute('aria-modal','true');
  dialog.style.setProperty('--atlas-parchment','url("'+parchment+'")');
  dialog.innerHTML=`
    <header class="atlas-header">
      <div class="atlas-heading"><h2 id="world-atlas-title">海拉鲁图册</h2><p class="atlas-location"></p></div>
      <div class="atlas-actions">
        <button type="button" data-atlas="locate">定位林克</button>
        <button type="button" data-atlas="minus" aria-label="缩小">−</button>
        <button type="button" data-atlas="plus" aria-label="放大">+</button>
        <button type="button" data-atlas="close" autofocus>关闭 <kbd>M</kbd></button>
      </div>
    </header>
    <nav class="atlas-regions" aria-label="地图地区"></nav>
    <div class="atlas-viewport" tabindex="0" aria-label="地图，可滚动查看">
      <figure class="atlas-chart">
        <img alt="">
        <span class="atlas-pin" role="img" aria-label="林克当前位置"></span>
      </figure>
    </div>`;
  display.append(dialog);
  const action=name=>dialog.querySelector('[data-atlas="'+name+'"]');
  const view=dialog.querySelector('.atlas-viewport');
  const figure=dialog.querySelector('.atlas-chart');
  const image=figure.querySelector('img');
  const marker=figure.querySelector('.atlas-pin');
  const label=dialog.querySelector('.atlas-location');
  const regionList=dialog.querySelector('.atlas-regions');
  const buttons=new Map();
  let zoom=0,location=null,region=null,loading,decodedImages=[];

  function centerMarker(){
    if(marker.hidden)return;
    const pin=marker.getBoundingClientRect(),frame=view.getBoundingClientRect();
    view.scrollBy(pin.x+pin.width/2-frame.x-view.clientWidth/2,pin.y+pin.height/2-frame.y-view.clientHeight/2);
  }
  function scale(next,center=true){
    const [, ,width,height]=layout.regions[region].crop;
    zoom=Math.max(0,Math.min(zoomStops.length-1,next));
    const fit=Math.min(view.clientWidth,view.clientHeight*width/height);
    figure.style.width=Math.floor(fit*zoomStops[zoom])+'px';
    action('minus').disabled=zoom===0;
    action('plus').disabled=zoom===zoomStops.length-1;
    if(center)centerMarker();
  }
  function select(next){
    region=next;
    for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===region));
    const [, ,width,height]=layout.regions[region].crop;
    image.width=width;image.height=height;
    image.src=charts[region];image.alt=regionNames[region]+'手绘地图，标注城镇与地点';
    marker.hidden=region!==location.region;
    if(!marker.hidden){
      const [x,y]=markerPosition(location);
      marker.style.left=100*x+'%';marker.style.top=100*y+'%';
      marker.title=location.entrance?'林克所在场景的入口':'林克当前位置';
      marker.setAttribute('aria-label',marker.title);
    }
    scale(0,false);view.scrollTo(0,0);
  }
  for(const [key,name] of Object.entries(regionNames)){
    const button=document.createElement('button');button.type='button';button.textContent=name;
    button.dataset.region=key;button.onclick=()=>select(key);buttons.set(key,button);regionList.append(button);
  }
  action('close').onclick=onClose;
  action('locate').onclick=()=>{
    if(region!==location.region)select(location.region);
    scale(Math.max(zoom,view.clientWidth<680?2:1));
  };
  action('minus').onclick=()=>scale(zoom-1);
  action('plus').onclick=()=>scale(zoom+1);
  dialog.oncancel=event=>{event.preventDefault();onClose();};
  new ResizeObserver(()=>{if(dialog.open&&region)scale(zoom);}).observe(view);
  return {
    get open(){return dialog.open;},
    dialog,
    prepare(){
      loading??=Promise.all(Object.values(charts).map(url=>{
        const img=new Image();img.src=url;
        return img.decode().then(()=>img);
      })).then(imgs=>{decodedImages=imgs;}).catch(error=>{loading=null;throw error;});
      return loading;
    },
    show(state,maps){
      location=atlasLocation(state,maps);
      label.textContent='林克 · '+regionNames[location.region]+' · '+(location.entrance?'场景入口':'当前所在');
      dialog.show();select(location.region);
      action('close').focus({preventScroll:true});
    },
    close(){dialog.close();}
  };
}
