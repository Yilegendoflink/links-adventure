import {hangingCloth} from './accent-materials.js';
import * as T from 'three';
import {group,line,diamond,box,batch} from './card.js';
const emblems={
  horsehead:'M-14 13 L-9 2 L-13 -1 L-9 -9 L-11 -15 L-4 -12 L0 -16 L1 -11 L8 -9 L15 1 L12 5 L5 3 L1 2 L6 14 Z',
  helmethead:'M-15 3 L-12 -8 L-6 -13 L6 -13 L12 -8 L15 3 L9 4 L8 13 L2 16 L2 2 L10 -2 L2 -1 L0 3 L-2 -1 L-10 -2 L-2 2 L-2 16 L-8 13 L-9 4 Z',
  rebonack:'M-14 10 L-6 1 L-9 -5 L-3 -12 L4 -14 L9 -12 L7 -7 L1 -3 L5 2 L15 -3 L9 8 L0 14 L-4 8 Z',
  carock:'M-16 8 L-10 5 L-3 -12 L6 -16 L4 -7 L11 5 L16 8 Z M-8 10 L8 10 L4 15 L-2 18 Z',
  gooma:'M-15 -13 L-8 -10 L-1 -14 L5 -10 L13 -13 L12 -4 L16 1 L10 8 L7 16 L1 10 L-5 15 L-10 6 L-15 3 Z',
  barba:'M-16 11 Q-7 6 -8 -2 L-14 -8 L-8 -8 L-10 -15 L-2 -9 L6 -15 L5 -9 L14 -6 L16 0 L7 1 L3 -2 Q9 9 2 13 Q-4 19 -16 11 Z',
  thunderbird:'M-17 -13 L-7 -8 L-1 -2 L0 -11 L5 -13 L9 -10 L5 -8 L4 -2 L10 -9 L18 -12 L14 -2 L7 4 L3 5 L7 13 L0 10 L-7 14 L-4 6 L-12 1 Z',
  dark_link:'M-15 -2 L-10 -12 L-1 -16 L9 -14 L15 -6 L8 -8 L8 -1 L4 4 L7 8 L13 14 L-9 14 L-4 5 L-9 2 L-6 -4 Z'
};
function engraving(kind){
  const c=document.createElement('canvas');c.width=c.height=256;
  const p=c.getContext('2d'),gold='#e2bd81';
  p.translate(128,128);
  p.fillStyle='#384852';p.beginPath();p.arc(0,0,108,0,Math.PI*2);p.fill();
  for(const [r,w] of [[105,3],[96,1],[77,2]]){
    p.strokeStyle=gold;p.lineWidth=w;p.beginPath();p.arc(0,0,r,0,Math.PI*2);p.stroke();
  }
  for(let i=0;i<32;i++){
    p.rotate(Math.PI/16);p.fillStyle=i%4?gold:'#ead7a7';
    p.fillRect(-1,-94,2,i%4?5:11);
  }
  p.scale(3.7,3.7);p.fillStyle=gold;p.fill(new Path2D(emblems[kind]));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}
export function bossTheatre(parent,side){
  const boss=side.actors.find(a=>a.boss&&emblems[a.kind]);if(!boss)return;
  const root=group(parent,boss.x,-boss.y,-13),frame=group(root);
  const map=engraving(boss.kind),mat=new T.MeshLambertMaterial({map,alphaTest:.38});
  const roundel=new T.Mesh(new T.PlaneGeometry(65,65),mat);
  roundel.position.set(0,57,0);root.add(roundel);
  roundel.userData.disposePrint=()=>{map.dispose();mat.dispose();};
  const curtains=[];
  for(const dir of [-1,1]){
    const cordX=dir*38;
    line(frame,cordX,86,cordX,68,.8,.7,'#cfa770');
    box(frame,cordX,87,.9,21,1.3,2,'#c59e63');
    const fold=group(root,cordX,86,1.5);
    hangingCloth(fold,{x:0,y:0,z:0,width:20,height:44,color:'#954b53',depth:.94,trim:'#cda774'});
    diamond(fold,0,-22,1.8,3,7,'#e2bc7f');
    batch(fold);curtains.push({fold,dir});
  }
  batch(frame);
  let arrival=null;
  return (tick,reduced)=>{
    if(arrival===null&&Math.abs(side.hero.x-boss.x)<150)arrival=tick;
    const t=arrival===null?0:T.MathUtils.clamp((tick-arrival)/55,0,1);
    const open=reduced?1:1-(1-t)**3;
    for(const {fold,dir} of curtains){
      fold.rotation.z=dir*(.03+.22*open);fold.rotation.x=reduced?0:.09*Math.sin(tick/46+dir);
    }
  };
}
