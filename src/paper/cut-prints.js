import * as T from 'three';
import drawings from './assets/cut-prints.svg?raw';

// Each named group in the editable SVG is a separate 32-unit illustration.
// All regions share this print sheet, including its own cut masks and edges.
const groups=new DOMParser().parseFromString(drawings,'image/svg+xml').querySelectorAll('svg > g');
const cols=8,res=64,pitch=res+4,rows=Math.ceil(groups.length/cols);
const canvas=document.createElement('canvas');canvas.width=cols*pitch;canvas.height=rows*pitch;
const ctx=canvas.getContext('2d'),prints=new Map();
groups.forEach((g,i)=>{
  const x=i%cols*pitch+2,y=Math.floor(i/cols)*pitch+2;
  ctx.save();ctx.translate(x,y);ctx.scale(res/32,res/32);
  ctx.beginPath();ctx.rect(0,0,32,32);ctx.clip();
  for(const path of g.querySelectorAll('path')){
    ctx.fillStyle=path.getAttribute('fill');ctx.fill(new Path2D(path.getAttribute('d')),'evenodd');
  }
  ctx.restore();
  const pixels=ctx.getImageData(x,y,res,res).data,mask=new Uint8Array(256);
  for(let j=0;j<16;j++)for(let k=0;k<16;k++)mask[j*16+k]=pixels[((j*4+2)*res+k*4+2)*4+3]>=128?1:0;
  // Extend border texels into the gutter; neighbouring designs never bleed in.
  ctx.drawImage(canvas,x,y,1,res,x-2,y,2,res);ctx.drawImage(canvas,x+res-1,y,1,res,x+res,y,2,res);
  ctx.drawImage(canvas,x-2,y,pitch,1,x-2,y-2,pitch,2);ctx.drawImage(canvas,x-2,y+res-1,pitch,1,x-2,y+res,pitch,2);
  prints.set(g.id,{mask,u:x/canvas.width,v:y/canvas.height,du:res/canvas.width,dv:res/canvas.height});
});
const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
export const cutPrintMaterial=new T.MeshLambertMaterial({map,alphaTest:.46});

const landscape={
  71:'cactusTip',72:'cactusStem',73:'cactusArm',74:'cactusStem',76:'bark',77:'stump',78:'plank',
  79:'cap',80:'pillar',81:'pillar',82:'basalt',85:'scree',86:'scree',87:'mosaic',88:'mosaic',89:'mosaic',90:'plank',91:'plank',92:'plank',93:'plank',94:'plank',
  129:'flame',130:'seedhead',131:'grass',132:'hedge',133:'fern',134:'mosaic',135:'hedge',136:'reeds',138:'reeds',139:'scree',140:'cloth',
  141:'hedge',142:'hedge',193:'cloth',194:'cloth',195:'scree',196:'scree',197:'scree',198:'headstone',199:'headstone',200:'cross',202:'mosaic'
};
const village={
  67:'basalt',69:'dark',70:'hedge',75:'stair',76:'plank',77:'stair',78:'stair',79:'plaster',80:'sidewall',83:'hedge',86:'basalt',
  129:'plaster',130:'sidewall',131:'mosaic',132:'sidewall',135:'shutter',136:'shutter',137:'shutter',
  138:'doorTop',139:'door',140:'door',141:'doorTop',146:'dark',148:'cloth',149:'mosaic',150:'shutter',151:'wedge',152:'wedge',153:'shutter',
  193:'wedge',194:'sidewall',195:'wedge',196:'wedge',200:'wedge',201:'sidewall',202:'wedge',203:'wedge',205:'plaster',206:'plaster',207:'sidewall',
  208:'plank',209:'shutter',210:'doorTop',211:'door',212:'plaster',215:'dark',216:'plaster',217:'plaster',218:'sign',219:'wedge',220:'wainscot',
  221:'pillar',222:'cross',228:'sign',229:'pillar',230:'wedge',231:'sidewall',234:'plank'
};
const palace={70:'cap',71:'pillar',72:'pillar',74:'cap',75:'mosaic',77:'cracked',79:'basalt',132:'flame',133:'basalt',134:'scree',193:'cap',194:'pillar',210:'rune'};
const great={68:'cap',69:'mosaic',70:'mosaic',71:'cap',72:'pillar',73:'dark',74:'wainscot',75:'cap',76:'pillar',78:'basalt',79:'cracked',80:'rune',81:'basalt',
  129:'cloth',130:'shutter',131:'mosaic',132:'flame',133:'basalt',134:'plaster',135:'cap',136:'wainscot',137:'scree',193:'cloth',194:'cloth',198:'rune',199:'rune'};

export function cutPrint(theme,gid,palaceId){
  if(theme==='town'){
    if(gid===193)return prints.get('bankLeft');
    if(gid===200||gid===230)return prints.get('bankRight');
    if([194,195,196,201,202,203,231].includes(gid))return prints.get('ivyWall');
  }else if(theme==='house'||theme==='cellar'){
    if(gid===193)return prints.get('roomCorner');
    if(gid===230)return prints.get('roomReturn');
    if(gid===76)return prints.get('hearth');
  }
  const collection=theme==='palace'?(palaceId===7?great:palace):['town','house','cellar'].includes(theme)?village:landscape;
  // A new custom Tiled ID still gets a paper surface until its artist assigns
  // a specific motif. No source sprite pixels are used by this sheet.
  return prints.get(collection[gid]??(theme==='palace'?'mosaic':theme==='town'?'plaster':'basalt'));
}
