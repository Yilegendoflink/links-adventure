import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { png } from '../assets/png.mjs';
import { travelerSheet } from './travelers.mjs';
import { NES } from 'jsnes';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(root,'analysis/assets');
const dest = path.join(root,'public/game-art');
const read = name => JSON.parse(fs.readFileSync(path.join(source,name)));
const write = (name, data) => fs.writeFileSync(path.join(dest,name), data);
const json = (name, data) => write(name,JSON.stringify(data,null,2)+'\n');
const chr = fs.readFileSync(path.join(source,'graphics.chr'));
const prg = fs.readFileSync(path.join(root,'analysis/code/program.prg'));
const terrain = read('maps/terrain.json');
function pixel(page,tile,x,y) {
  const i = page*4096 + tile*16 + (y&7), shift=7-(x&7);
  return ((chr[i]>>shift)&1) + 2*((chr[i+8]>>shift)&1);
}
const tiles=Buffer.alloc(256*16);
for (const {id,palette,columnMajor8x8Tiles: pieces} of terrain.tileGroups) {
  for(let y=0;y<16;y++) for(let x=0;x<16;x++) {
    const color=pixel(terrain.chrPage,pieces[(x>>3)*2+(y>>3)],x,y);
    tiles[y*256+id*16+x] = terrain.colorIndices[color ? palette*4+color : 0] & 63;
  }
}
write('world/terrain.png',png(256,16,terrain.rgb,tiles));
json('world/terrain.tsj',{type:'tileset',name:'Hyrule terrain',tilewidth:16,tileheight:16,columns:16,tilecount:16,image:'terrain.png',imagewidth:256,imageheight:16,
  tiles:terrain.names.map((name,id)=>({id,type:name,properties:[{name:'walkable',type:'bool',value:id<11},{name:'requires',type:'string',value:id===13?'boots':''}]}))});
write('world/travelers.png',travelerSheet(chr,prg,terrain));
const manifest={regions:{},tileset:'world/terrain.tsj',actors:{image:'world/travelers.png',frameWidth:16,frameHeight:16,columns:10,frames:{stride:[0,1],up:2,down:3,weak:[4,5],strong:[6,7],fairy:[8,9]}},encounters:{}};
const names=['west-hyrule','death-mountain','east-hyrule','maze-island'];
for (const [i,id] of names.entries()) {
  const map=read('maps/'+id+'.json');
  const locations=map.locations.filter(l=>l.row!==null).map(l=>({...l}));
  if(id==='east-hyrule'){
    // PRG7 $DF99/$DF9F ($04 = 0-based row $33 = 51, $00 = col+1 $3E => x = 61) and PRG2 $8371 (x = 45, row = 70).
    for(const [slot,x,row,item] of [[49,61,51,'hammer'],[53,45,70,'flute']]) locations.push({...map.locations[slot],x,row,reveal:item});
  }
  const objects=locations.map(l=>({id:l.slot+1,name:id+'-'+l.slot,type:'entrance',x:l.x*16,y:l.row*16,width:16,height:16,
    properties:Object.entries(l).filter(([key])=>!['row','x','raw'].includes(key)).map(([name,value])=>({name,type:typeof value==='boolean'?'bool':typeof value==='number'?'int':'string',value}))}));
  const name='world/'+id+'.tmj'; manifest.regions[id]=name;
  const start=(map.bank*16384)+(0x8409-0x8000);
  manifest.encounters[id]={frontier:prg[7*16384+0xb32+(i===3?1:i)]-30,rooms:[...prg.subarray(start,start+14)]};
  json(name,{type:'map',orientation:'orthogonal',renderorder:'right-down',version:'1.10',tilewidth:16,tileheight:16,width:64,height:75,infinite:false,
    tilesets:[{firstgid:1,source:'terrain.tsj'}],layers:[
      {id:1,type:'tilelayer',name:'Terrain',x:0,y:0,width:64,height:75,visible:true,opacity:1,data:map.rows.flat().map(n=>n+1)},
      {id:2,type:'objectgroup',name:'Entrances',visible:true,opacity:1,objects}
    ]});
}
const table=(address,length)=>[...prg.subarray(address-0x8000,address-0x8000+length)];
manifest.wave={offsets:table(0x8229,8),terrain:table(0x8231,7),placement:table(0x8238,7),reload:table(0x823f,7),lifetime:table(0x8246,7),thresholds:table(0x824d,24),kinds:table(0x8265,16)};
json('world/world.json',manifest);
json('world/story.json',read('story.json'));
json('world/dialogue.json',read('dialogs.json'));

// Offline restoration of the title illustration. Logo and landscape are independent editable sprites.
const rom=Buffer.concat([Buffer.from('4e45531a081012000000000000000000','hex'),prg,chr]);
let frame;
const machine=new NES({emulateSound:false,onFrame:f=>frame=f});
machine.loadROM(rom); machine.ppu.clipToTvSize=false;
for(let i=0;i<960;i++)machine.frame();
function crop(name,x0,y0,w,h,transparent) {
  const palette=['000000'], lookup=new Map([[0,0]]), pixels=Buffer.alloc(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const rgb=frame[(y+y0)*256+x+x0]&0xffffff;
    if(!lookup.has(rgb)){ lookup.set(rgb,palette.length);palette.push([rgb&255,(rgb>>8)&255,rgb>>16].map(c=>c.toString(16).padStart(2,'0')).join('')); }
    pixels[y*w+x]=lookup.get(rgb);
  }
  write('interface/'+name+'.png',png(w,h,palette,pixels,transparent));
}
crop('logo',42,48,172,68,true);
crop('sword-landscape',0,114,256,126,false);
json('interface/title.json',{background:'#000000',viewport:[256,240],layers:[
 {image:'interface/sword-landscape.png',x:0,y:114,width:256,height:126},
 {image:'interface/logo.png',x:42,y:48,width:172,height:68}
]});
// Lettering is a separate replaceable glyph sheet, used by the native cutscene objects.
const chars="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.!?,©-";
const codes=[...Array.from({length:36},(_,i)=>0xd0+i),0xcf,0x36,0x34,0x9c,0x0e,0xf6];
const glyphs=Buffer.alloc(codes.length*8*8);
codes.forEach((id,i)=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++)glyphs[y*codes.length*8+i*8+x]=pixel(17,id,x,y)?1:0;});
write('interface/font.png',png(codes.length*8,8,['000000','ffffff'],glyphs,true));
json('interface/font.json',{image:'interface/font.png',frameWidth:8,frameHeight:8,columns:chars.length,chars});
