import {artUrl} from './art.js';
import {regionNames} from './world.js';
function groupName(key){
  if(regionNames[key])return regionNames[key];
  if(key==='towns'||key==='east-towns')return key==='towns'?'西部城镇':'东部城镇';
  if(key==='great-palace'||key==='palace-7')return '大宫殿';
  if(key.startsWith('palaces-'))return '宫殿 '+key.slice(8).split('-').join('、')+' 共用布局';
  if(key.startsWith('palace-'))return '第'+key.slice(7)+'宫殿';
  return key;
}
export function buildLibrary(container,lib){
  function card(title){
    const section=document.createElement('section');section.className='panel library-card';
    const h=document.createElement('h2');h.textContent=title;section.append(h);container.append(section);
    return section;
  }
  function link(text,url){const a=document.createElement('a');a.className='asset-link';a.textContent=text;a.href=artUrl(url);a.target='_blank';a.rel='noopener';return a;}
  function select(items){const s=document.createElement('select');for(const [value,label] of items)s.add(new Option(label,value));return s;}
  const region=card('世界地图'),regions=select(Object.entries(regionNames)),map=document.createElement('canvas');
  regions.setAttribute('aria-label','大地图区域');region.append(regions,map);map.className='asset-preview';map.width=512;map.height=600;
  const mapFile=link('Tiled 地图',lib.manifest.regions['west-hyrule']);region.append(mapFile,link('地形图集','world/terrain.png'));
  regions.onchange=async()=>{
    const r=regions.value,m=lib.maps[r],texture=await lib.texture(m.atlas);
    const c=map.getContext('2d');c.imageSmoothingEnabled=false;
    m.terrain.forEach((gid,i)=>c.drawImage(texture.image,(gid-1)*16,0,16,16,i%64*8,Math.floor(i/64)*8,8,8));
    mapFile.href=artUrl(lib.manifest.regions[r]);
  };regions.onchange();
  const images=card('角色与道具'),entries={林克:lib.catalog.hero,道具:lib.catalog.items,武器:lib.catalog.weapons,...lib.catalog.actors};
  const sheet=select(Object.keys(entries).map(k=>[k,groupName(k)])),img=new Image(),file=link('打开图集',lib.catalog.hero.image);
  sheet.setAttribute('aria-label','角色图集');img.className='asset-preview';
  images.append(sheet,img,file,link('帧矩形配置','catalog.json'));
  sheet.onchange=()=>{const e=entries[sheet.value];img.src=file.href=artUrl(e.image);img.alt=groupName(sheet.value)+'图集';};sheet.onchange();
  const scenes=card('横版房间'),group=select(Object.keys(lib.catalog.rooms).map(k=>[k,groupName(k)])),room=document.createElement('select');
  const atlas=document.createElement('a');atlas.className='asset-link';atlas.href='./palace-map.html';atlas.textContent='海拉鲁宫殿地图';
  group.setAttribute('aria-label','横版场景组');room.setAttribute('aria-label','房间');
  const roomFile=link('打开地图文件',lib.catalog.rooms['west-hyrule'][0]);const note=document.createElement('p');note.className='helper';
  note.textContent='在 Tiled 中可分别编辑场景、碰撞、敌人、物品和出口。';
  scenes.append(atlas,group,room,roomFile,note);
  group.onchange=()=>{room.replaceChildren(...lib.catalog.rooms[group.value].flatMap((file,id)=>file?[new Option('房间 '+id,file)]:[]));room.onchange();};
  room.onchange=()=>{roomFile.href=artUrl(room.value);};group.onchange();
  const scores=card('分轨乐谱');scores.append(link('音乐与音效目录','audio/index.json'),link('大地图乐谱','audio/overworld.json'));
}
