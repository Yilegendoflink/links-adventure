import {configureTownStory} from './towns.js';
import * as THREE from 'three';
import { readLocations } from './world.js';
import chinese from '../locale/zh-CN.json' with {type:'json'};

export const artRoot = new URL('game-art/',new URL(import.meta.env.BASE_URL,document.baseURI));
export function artUrl(file,base=artRoot) {
  if(file.startsWith('/game-art/'))return new URL(file.slice(10),artRoot).href;
  return new URL(file,base).href;
}
async function json(url) {
  const res=await fetch(url);
  if(!res.ok)throw new Error('读取资源失败 '+url);
  return res.json();
}
function properties(obj){return Object.fromEntries((obj.properties??[]).map(p=>[p.name,p.value]));}
export class ArtLibrary {
  textures=new Map(); rooms=new Map(); maps={};
  async load(advance=()=>{}){
    const tiledPromise=import(/* @vite-ignore */ artUrl("tiled.js"));
    const [tiledMod,catalog,manifest,title,story,dialogs,scenes,font,townRules]=await Promise.all([
      tiledPromise,
      ...['catalog.json','world/world.json','interface/title.json','world/story.json','world/dialogue.json','scenes/index.json','interface/font.json','story/towns.json'].map(p=>json(artUrl(p)))
    ]);
    this.normalizeRoom=tiledMod.normalizeRoom;
    advance('地图解析器与剧本清单已读取');
    configureTownStory(townRules,dialogs);
    scenes.intro.lines=chinese.intro;
    const ending=scenes.ending;
    const letters=ending.lines.reduce((n,l)=>n+l.text.length,0);
    ending.lines=chinese.ending.map((text,i)=>({...ending.lines[i*2],text}));
    ending.letterIntervalFrames*=letters/chinese.ending.join('').length;
    ending.pages.forEach((page,i)=>page.forEach((l,j)=>{l.text=chinese.credits[i][j];}));
    Object.assign(this,{catalog,manifest,title,story,dialogs,scenes,font,townRules});
    const [worldTiles,...regionEntries]=await Promise.all([
      json(artUrl(manifest.tileset)),
      ...Object.entries(manifest.regions).map(async ([region,url])=>[region,await json(artUrl(url))])
    ]);
    this.terrainRules=Object.fromEntries(worldTiles.tiles.map(t=>[t.id,properties(t)]));
    const worldAtlas=artUrl(worldTiles.image,artUrl(manifest.tileset));
    for(const [region,map] of regionEntries){
      map.locations=readLocations(map);
      map.terrain=map.layers.find(l=>l.name==='Terrain'&&l.type==='tilelayer')?.data;
      if(!map.terrain)throw Error('地图缺少 Terrain 地形层。');
      map.atlas=worldAtlas;map.tilesets=[worldTiles];
      map.terrainRules=this.terrainRules;this.maps[region]=map;
    }
    advance('地形与区域地图已读取');
    await Promise.all([worldAtlas,manifest.actors.image,catalog.hero.image,
      ...title.layers.map(l=>l.image),catalog.items?.image,catalog.weapons?.image].filter(Boolean).map(p=>this.texture(p)));
    advance('角色与标题素材已读取');
  }
  texture(file){
    const url=artUrl(file);
    if(!this.textures.has(url)){
      const request=new THREE.TextureLoader().loadAsync(url).then(t=>{
        // These two cartridge plates have lettering baked into the backdrop.
        // Restore the underlying band before Stage draws the Chinese captions.
        if(url===artUrl(this.scenes.gameOver.image)||url===artUrl(this.scenes.ending.credits)){
          const src=t.image,c=document.createElement('canvas');c.width=src.width;c.height=src.height;
          const ink=c.getContext('2d');ink.drawImage(src,0,0);
          if(url===artUrl(this.scenes.gameOver.image))ink.drawImage(src,8,80,1,1,40,84,176,42);
          else for(let x=80;x<144;x+=16)ink.drawImage(src,16,112,16,8,x,112,16,8);
          t.image=c;
        }
        t.colorSpace=THREE.SRGBColorSpace;t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;
        t.userData.url=url;return t;
      }).catch(e=>{this.textures.delete(url);throw e;});
      this.textures.set(url,request);
    }
    return this.textures.get(url);
  }
  roomStyle(context){
    let style=context.group;
    if(context.palaceId)style='palace-'+context.palaceId;
    if(style==='towns' && context.townId>=4)style='east-towns';
    return style;
  }
  hasRoom(context){
    return Boolean(this.catalog.rooms[this.roomStyle(context)]?.[context.slot]);
  }
  room(context){
    const style=this.roomStyle(context);
    const file=this.catalog.rooms[style]?.[context.slot];
    if(!file)return Promise.reject(new Error('房间数据缺失 '+style+' / '+context.slot));
    const key=style+'/'+context.slot;
    if(!this.rooms.has(key))this.rooms.set(key,this.loadRoom(file,style,context.group).catch(e=>{this.rooms.delete(key);throw e;}));
    return this.rooms.get(key);
  }
  async loadRoom(file,style,group){
    const url=artUrl(file),room=this.normalizeRoom(await json(url));
    room.style=style;room.group=group;
    const first=room.tilesets[0];
    if(first.source){
      const tsUrl=artUrl(first.source,url),set=await json(tsUrl);
      room.tilesets[0]={...set,firstgid:first.firstgid};room.atlas=artUrl(set.image,tsUrl);
    } else room.atlas=artUrl(first.image,url);
    await Promise.all([this.texture(room.atlas),this.texture(this.catalog.actors[style].image)]);
    return room;
  }
}
