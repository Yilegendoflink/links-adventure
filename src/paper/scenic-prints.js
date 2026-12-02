import * as T from 'three';

// Ink separations for the distant sky, mountains, and the unprinted side of a fold.
const landscapes = {
  grassland:['#54969a','#ffe0af','#789993','#486d71','#ffd98b'],
  road:['#799bba','#f2c397','#a28683','#68697b','#ffe4a1'],
  desert:['#b88083','#f8cb97','#be886f','#956962','#fff0b1'],
  forest:['#4e7d83','#cccca3','#648278','#385e64','#eedf9d'],
  swamp:['#636b91','#d1b7aa','#878896','#50566f','#f1d7a9'],
  graveyard:['#454b75','#d8afad','#8c8294','#58566f','#f9e1b1'],
  river:['#588caa','#ffe3b9','#799da2','#4f7882','#fff4bf'],
  lava:['#633f54','#eda176','#aa6667','#763f50','#ffe495'],
  town:['#6298aa','#ffe4bd','#9eaaa0','#758e88','#fff0b6']
};
function rng(seed){
  let state=seed>>>0;
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}
let grainPatternCanvas;
function grainTile(){
  if(grainPatternCanvas)return grainPatternCanvas;
  const g=document.createElement('canvas');g.width=g.height=256;
  const c=g.getContext('2d'),r=rng(1777);
  for(let i=0;i<900;i++){
    c.fillStyle=i%2?'#fff0c31c':'#26384310';
    c.fillRect(r()*256,r()*256,1+r()*3,1);
  }
  return (grainPatternCanvas=g);
}
const skyCache=new Map();
function cachedSkyTexture(theme,night){
  const key=theme+':'+(night?1:0);
  let tex=skyCache.get(key);
  if(!tex){
    tex=new T.CanvasTexture(panorama(theme,theme.length*7+theme.charCodeAt(0),night));
    tex.colorSpace=T.SRGBColorSpace;
    skyCache.set(key,tex);
  }
  return tex;
}
export function createSkyMaterial(dayMap,nightMap,dusk={value:0}){
  const material=new T.MeshBasicMaterial({map:dayMap,fog:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.nightPlate={value:nightMap};shader.uniforms.dusk=dusk;
    shader.fragmentShader='uniform sampler2D nightPlate;uniform float dusk;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(nightPlate,vMapUv).rgb,dusk);');
  };
  material.customProgramCacheKey=()=>'sky-print-dusk-v1';
  return material;
}
function polygon(c,ink,points){
  c.fillStyle=ink;c.beginPath();c.moveTo(...points[0]);
  for(const point of points.slice(1))c.lineTo(...point);
  c.closePath();c.fill();
}
function circle(c,x,y,r,ink){
  c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function tower(c,x,y,h,ink){
  const w=h*.12;
  polygon(c,ink,[[x-w,y],[x-w*.72,y-h*.66],[x-w*1.35,y-h*.7],[x,y-h],[x+w*1.35,y-h*.7],[x+w*.72,y-h*.66],[x+w,y]]);
}
function panorama(theme,seed,night=false){
  const inks=night?['#202e50','#9b91aa','#637891','#394e69','#f3ddae']:landscapes[theme],rand=rng(509+seed*717);
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=512;
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const sky=c.createLinearGradient(0,45,0,h*.79);
  sky.addColorStop(0,inks[0]);sky.addColorStop(1,inks[1]);c.fillStyle=sky;c.fillRect(0,0,w,h);
  const sx=w*(.32+.34*rand()),sy=156+rand()*42;
  const glow=c.createRadialGradient(sx,sy,16,sx,sy,145);
  glow.addColorStop(0,inks[4]+'b0');glow.addColorStop(1,inks[4]+'00');c.fillStyle=glow;c.fillRect(0,0,w,h);
  circle(c,sx,sy,30,inks[4]);
  if(night){
    const stars=rng(seed+905);
    for(let i=0;i<256;i++){
      const x=stars()*w,y=stars()*220;
      if(Math.hypot(x-sx,y-sy)<37)continue;
      const r=.5+stars()*1.4;
      polygon(c,i%3?'#e7ddc5a6':'#e9e0c6',[[x-r,y],[x,y-r*1.5],[x+r,y],[x,y+r*1.5]]);
    }
  }
  // Long tapered cloud banks look printed even at the thumbnail scale.
  for(let i=0;i<44;i++){
    const x=rand()*w,y=45+rand()*210,span=18+rand()*91;
    polygon(c,inks[4]+'64',[[x-span,y+2],[x-span*.43,y-1],[x-span*.23,y-5],[x+span*.20,y-5],[x+span*.34,y-1],[x+span,y+1],[x+span*.52,y+3]]);
  }
  for(let layer=0;layer<3;layer++){
    const base=299+layer*48,step=62+layer*16;
    const points=[];
    for(let x=-step;x<w+step;x+=step){
      const amplitude=theme==='river'||theme==='swamp'?26:67;
      points.push([x,base-amplitude*(.4+.6*Math.sin(x*.008+layer+seed))-rand()*amplitude]);
    }
    const ink=[inks[2],inks[3],inks[3]][layer];
    c.globalAlpha=[.55,.78,1][layer];
    polygon(c,ink,[...points,[w+step,h],[-step,h]]);
    for(let j=1;j<points.length-1;j++){
      const [x,y]=points[j];
      if(y>points[j-1][1]||y>points[j+1][1])continue;
      polygon(c,inks[1]+'65',[[x,y],points[j+1],[x+step*.55,y+42],[x+step*.29,y+27],[x+step*.33,y+39]]);
      if(layer!==1)continue;
      if(['road','town','graveyard'].includes(theme)){
        for(let k=0;k<3;k++)tower(c,x+k*10,y+10,17+rand()*20,ink);
      }else if(['forest','grassland','river','swamp'].includes(theme)){
        for(let k=0;k<8;k++){
          const xx=x+(k-3)*5,hh=7+rand()*16;
          polygon(c,ink,[[xx-5,y+12],[xx,y-hh],[xx+5,y+12]]);
        }
      }
    }
  }
  c.globalAlpha=1;
  // Tile a pre-baked grain swatch instead of drawing 10,000 individual rects.
  const pat=c.createPattern(grainTile(),'repeat');
  if(pat){c.fillStyle=pat;c.fillRect(0,0,w,h);}
  return canvas;
}
export function skyPrint(root,room,theme){
  if(!landscapes[theme])return;
  const texture=cachedSkyTexture(theme,false);
  const nightMap=cachedSkyTexture(theme,true);
  const dusk={value:0};
  const material=createSkyMaterial(texture,nightMap,dusk);
  const plane=new T.Mesh(new T.PlaneGeometry(room.widthPx+740,275),material);
  plane.position.set(room.widthPx/2,-103,theme==='town'?-184:-186);
  plane.userData.disposePrint=()=>{material.dispose();};
  root.add(plane);return dusk;
}

// Each sanctuary has its own insignia, cut as positive and negative shapes.
const seals=[
  ['#32555d','#dca358','M-4 10 Q-10 4 -4 -2 Q0 -6 -1 -15 Q10 -7 7 1 Q11 -1 11 -5 Q15 8 5 12 L0 16 Z'],
  ['#633c49','#cf9983','M-14 8 L-11 -6 L-6 -9 L-5 -2 L-3 -14 L1 -15 L2 -4 L4 -16 L8 -15 L8 -3 L11 -12 L14 -10 L11 6 L4 15 L-6 14 Z'],
  ['#34576c','#b5d9cc','M-16 5 L16 5 L9 13 L-8 13 Z M-2 3 L-2 -17 L-13 3 Z M1 -14 L13 2 L1 2 Z'],
  ['#365a55','#c6b468','M-13 -14 L0 -14 L-1 2 L6 7 L13 8 L14 13 L-13 13 L-10 4 Z'],
  ['#493f69','#d3a57e','M-15 6 L7 -13 L13 -14 L14 -9 L-9 12 L-14 13 Z'],
  ['#603e52','#d9c794','M-4 -16 L4 -16 L4 -5 L13 -5 L13 2 L4 2 L4 16 L-4 16 L-4 2 L-13 2 L-13 -5 L-4 -5 Z'],
  ['#493341','#dd955a','M0 -17 L8 -3 L-8 -3 Z M-9 -2 L-1 12 L-17 12 Z M9 -2 L17 12 L1 12 Z']
];
export function sanctuaryFrieze(root,room,id){
  const [ink,gilt,icon]=seals[id-1]??seals[0];
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=384;
  const c=canvas.getContext('2d');
  polygon(c,'#423738',[[8,6],[248,6],[248,301],[128,377],[8,301]]);
  polygon(c,gilt,[[12,8],[244,8],[244,297],[128,368],[12,297]]);
  polygon(c,ink,[[17,12],[239,12],[239,293],[128,360],[17,293]]);
  c.strokeStyle=gilt;c.lineWidth=2;
  for(let j=0;j<3;j++){
    c.beginPath();c.arc(128,135,69+j*5,0,2*Math.PI);c.stroke();
  }
  for(let i=0;i<24;i++){
    c.save();c.translate(128,135);c.rotate(i*Math.PI/12);
    polygon(c,gilt,[[-2,-85],[0,-(i%3?93:104)],[2,-85]]);c.restore();
  }
  c.save();c.translate(128,135);c.scale(3.1,3.1);c.fillStyle=gilt;c.fill(new Path2D(icon));c.restore();
  for(const s of [-1,1]){
    c.save();c.translate(128,255);c.scale(s,1);
    c.beginPath();c.moveTo(1,67);c.quadraticCurveTo(68,29,81,-42);c.stroke();
    for(let j=0;j<6;j++){
      const x=15+j*12-j*j*.15,y=54-j*14;
      polygon(c,gilt,[[x,y],[x-6,y-14],[x-2,y-21],[x+3,y-5]]);
      polygon(c,gilt,[[x,y],[x+14,y-13],[x+19,y-12],[x+5,y]]);
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshLambertMaterial({map,alphaTest:.45,side:T.DoubleSide});
  const width=room.widthPx,geo=new T.PlaneGeometry(37,60);
  const count=Math.max(1,Math.ceil(width/196));
  const panels=new T.InstancedMesh(geo,mat,count);
  const matrix=new T.Matrix4();
  for(let i=0;i<count;i++){
    const x=(i+.5)*width/count,col=Math.floor(x/16);
    // Deep lintels occupy most of some lift rooms. Emboss those on the
    // outward wall face, otherwise suspend the standard in the gallery.
    let wallRow=-1;
    for(let y=1;y<Math.min(9,room.height-2);y++){
      if([0,1,2].every(d=>[-1,0,1].every(k=>room.solid[(y+d)*room.width+col+k]))){wallRow=y;break;}
    }
    if(wallRow>=0){
      matrix.makeScale(.74,.74,1).setPosition(x,-(wallRow+1.5)*16,6.6);
    }else{
      let start=0;
      while(start<room.height-1&&room.solid[start*room.width+col])start++;
      matrix.makeScale(.85,.85,1).setPosition(x,-start*16-26,-8);
    }
    panels.setMatrixAt(i,matrix);
  }
  panels.castShadow=true;panels.receiveShadow=true;panels.userData.disposePrint=()=>{map.dispose();mat.dispose();};
  root.add(panels);
}
