import {finish,hangingCloth} from './accent-materials.js';
import {chapelLight} from './practical-light.js';
import {astrolabe} from './astrolabe.js';
import * as T from 'three';
import {group,mesh,shape,box,disc,line,diamond,batch} from './card.js';

const stone='#d1b68a',cream='#eed7a6',ochre='#bc965b',gold='#dfb466',outline='#765347';
const glassFiles=[new URL('./glass/sun.svg',import.meta.url),new URL('./glass/iris.svg',import.meta.url),new URL('./glass/tide.svg',import.meta.url)];
function arch(g,x,floor,w,h,z,col,d=1){
  const r=w/2,spring=h-r,pts=[[x-r,floor],[x+r,floor],[x+r,floor+spring]];
  for(let i=1;i<=24;i++){const a=i*Math.PI/24;pts.push([x+r*Math.cos(a),floor+spring+r*Math.sin(a)]);}
  return shape(g,pts,col,z,d);
}
function column(g,x,y,h,z){
  finish(box(g,x,y+2,z,10,4,9,ochre),'stone','#aa937b');
  finish(box(g,x,y+4.1,z,8.8,1.5,8.3,cream),'stone','#ddc8a6');
  mesh(g,new T.CylinderGeometry(2.65,3.45,h-14,8),stone,x,y+(h-14)/2+5,z);
  for(const dx of [-1.25,0,1.25])line(g,x+dx,y+6,x+dx,y+h-9,z+2.68,.42,'#ac8a65');
  for(const [off,w,d,c] of [[9,7.2,6.8,ochre],[7.8,8.4,7.8,cream],[5.8,9,8.4,stone],[3.6,11,9,ochre],[1.8,12,10,cream]]){
    box(g,x,y+h-off,z,w,1.7,d,c);
  }
}
function windowBay(g,x,w,h,glass){
  const base=3,z=-33;
  arch(g,x,base,w+6,h+4,z-2,ochre);arch(g,x,base,w+3,h+2,z-.7,cream);
  arch(g,x,base,w,h,z+.5,outline);
  const pane=new T.Mesh(new T.PlaneGeometry(w,h),glass);
  pane.position.set(x,base+h/2,z+2);g.add(pane);
  box(g,x,base,z+2,w+4,2,5,cream);
}
function drape(g,x,dir){
  const a=group(g,x,0,-16);a.scale.x=dir;
  hangingCloth(a,{x:11,y:95,z:1.4,width:22,height:64,color:'#883e51',gather:.96,lean:-7,depth:1.75,trim:'#dec28d'});
  line(a,3.3,53,9.4,54.3,3.8,.9,gold);line(a,9,54,11,47,3.6,.6,gold);
  finish(diamond(a,11,46,3.7,.95,2,gold),'brass','#d8a455');
  for(const dx of [-1,0,1])line(a,11+dx*.4,45.5,11+dx,42.5+Math.abs(dx)*.55,3.7,.38,'#e0b879');
}
function bed(g){
  const b=group(g,-21,0,-19);
  for(let i=0;i<3;i++){
    finish(box(b,0,1.6+i*3.1,-2,73-i*8,3.15,30-i*4,stone),'stone','#b29d83');
    box(b,0,3.1+i*3.1,-2,74-i*8,.75,30.8-i*4,cream);
    finish(box(b,0,2.15+i*3.1,4.5,37-i*3,2.8,19-i*3,'#ab5347'),'linen','#a64849');
  }
  box(b,0,12,-2,36,4,12,'#80513c');box(b,0,14.6,-2,37,2.3,13,cream);
  for(const dx of [-18,18])for(const z of [-8,4]){
    box(b,dx,15.7,z,1.3,12,1.3,ochre);diamond(b,dx,22,z,.9,1.8,gold);
  }

}
export function palace(scene){
  const hall=group(scene);
  const glass=glassFiles.map(file=>{
    const map=new T.TextureLoader().load(file.href);map.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map,alphaTest:.45});
  });
  const windows=[];
  box(hall,0,-10,28,830,3,130,'#b7a58d');
  box(hall,0,-2,-8,806,4,70,stone);
  box(hall,0,-4.75,20,806,2.8,13,ochre);
  box(hall,0,-6.6,19,806,1.15,15,cream);
  box(hall,0,-8,14,806,3,19,'#836b58');
  // Travelling lane, physically separate sheets; the rear ceremonial dais has its own depth.
  finish(box(hall,0,.12,1,774,.24,13,'#ac5143'),'linen','#a54947');
  for(let x=-378;x<384;x+=12){
    for(const z of [-3.2,5.2]){
      const stitch=diamond(hall,0,0,0,1.8,.55,'#deb37a');
      stitch.rotation.x=-Math.PI/2;stitch.position.set(x,.34,z);
    }
  }
  for(const z of [-4.3,6.3])box(hall,0,.31,z,774,.13,.65,'#e4b76e');
  for(let x=-390;x<390;x+=12){
    const seam=box(hall,x,.035,16,.12,.08,18,'#a38970');
    seam.rotation.y=.14;
    diamond(hall,x,-3.8,26.55,.75,.75,'#debe8a');
  }
  box(hall,0,41,-41,815,94,5,'#c3a883');
  box(hall,0,94,-39,815,17,5,'#b7a081');
  box(hall,0,86,-35,815,3,7,ochre);box(hall,0,88.1,-35,815,1.6,8.4,cream);
  for(let x=-399;x<404;x+=12)for(let j=0;j<10;j++){
    const shade=['#d5bb92','#cdb28b','#d0b895','#dac39f'][(Math.abs(x)+j*7)%4];
    box(hall,x+(j%2)*6,j*9+4,-37.8,11.75,8.73,.8,shade);
  }
  for(let i=-5;i<=5;i++){
    const x=i*72-(i===-1?14:0),pane=glass[(i+5-(i>0?1:0))%glass.length];
    if(i!==0){
      windowBay(hall,x,42,64,pane);windows.push({x,map:pane.map});
    }
    if(i!==0&&i!==1)column(hall,x-36,0,84,-22);
  }
  column(hall,396,0,84,-22);
  for(const x of [-58,16])column(hall,x,0,84,-20);
  // One illustrated hanging behind the bed. Cut mountain silhouettes and the gold border
  // are separate raised sheets, leaving a quiet dark field around the waking figure.
  const tapestry=group(hall,-21,0,-29);
  shape(tapestry,[[-27,92],[27,92],[27,13],[0,6],[-27,13]],'#425e65',0,.65);
  for(const x of [-25.6,25.6])line(tapestry,x,14,x,91,1,.5,gold);
  line(tapestry,-25.6,14,0,7.5,1,.5,gold);line(tapestry,0,7.5,25.6,14,1,.5,gold);
  shape(tapestry,[[-25,21],[-25,34],[-20,38],[-16.4,34],[-9.6,41],[-5,37],[1,46],[11,33],[16,37],[25,29],[25,17],[0,10]],'#859b92',1.2,.3);
  shape(tapestry,[[-25,22],[-25,28],[-17,32],[-10,29],[0,36],[12,27],[21,30],[25,28],[25,16],[0,10]],'#647f78',1.6,.3);
  shape(tapestry,[[-25,23],[-14,26],[-6,23],[4,27],[16,21],[25,25],[25,15],[0,9]],'#425e56',2,.3);
  for(const [x,y,s] of [[-21,21,1],[-17,24,.7],[19,20,1.1],[23,21,.8],[-7,18,.65],[12,22,.7]]){
    for(let i=0;i<3;i++)shape(tapestry,[[x,y+(5+i*2)*s],[x-(3.5-i*.7)*s,y+i*2*s],[x+(3.5-i*.7)*s,y+i*2*s]],'#354d4b',2.5+i*.25,.2);
  }
  for(const [x,y] of [[-19,55],[18,51],[-14,72],[15,76],[-8,84],[21,66]])diamond(tapestry,x,y,1.2,.75,1.4,gold);
  // Central gilded sunburst and the three-part seal sit in front of the stone archivolt.
  const seal=group(hall,-21,59,-25);
  disc(seal,0,0,0,12.2,'#755c52',48);disc(seal,0,0,.6,11.45,gold,48);disc(seal,0,0,1.1,10.5,'#476c70',48);
  for(let i=0;i<24;i++){const a=i*Math.PI/12;line(seal,Math.cos(a)*7.7,Math.sin(a)*7.7,Math.cos(a)*9.8,Math.sin(a)*9.8,1.65,.35,gold);}
  for(const [x,y] of [[0,3.3],[-3.2,-2.2],[3.2,-2.2]])shape(seal,[[x,y+3.6],[x-3.05,y-1.9],[x+3.05,y-1.9]],'#f2ce78',2,.6);
  box(hall,-21,94,-14,54,1.5,1.8,gold);
  drape(hall,-47,1);drape(hall,5,-1);bed(hall);
  // Small offerings at the ends of the dais echo the iris pane. Keep the
  // aisle and the princess's silhouette open between these two groups.
  for(const [x,scale] of [[-66,.9],[25,.72]]){
    const flowers=group(hall,x,0,-17);flowers.scale.setScalar(scale);
    shape(flowers,[[-3,0],[-4.4,2],[-4.8,5],[-2.3,7],[-2.8,8],[2.8,8],[2.3,7],[4.8,5],[4.4,2],[3,0]],'#8a7360',0,1.8);
    box(flowers,0,7.8,1.1,6,.75,2,'#d4b67e');
    for(const [dx,h] of [[-3,15],[.6,19],[3.4,13]]){
      line(flowers,0,7,dx,h,1,.42,'#758568');
      shape(flowers,[[dx,h-1],[dx-2.4,h+2.2],[dx-.8,h+2],[dx,h+4.1],[dx+1,h+2.2],[dx+2.2,h+3],[dx+1.5,h]],'#eedbb8',1.4,.28);
      diamond(flowers,dx,h+.5,1.8,.75,1.2,'#cca26d');
    }
  }
  for(const [x,y,z] of [[-39,10,-16],[-36,11,-17],[-41,9,-17],[3,10,-15],[6,8.6,-16]]){
    box(hall,x,y/2,z,1,y,1.1,'#f4dba6');
    diamond(hall,x,y+1.15,z,.62,1.42,'#e29c4b');
    box(hall,x,.5,z,2,1,2,'#997853');
  }
  // Illuminated borders and small rosettes hang above the procession aisle.
  for(let x=-360;x<=360;x+=36){
    diamond(hall,x,74,-23,3.5,3.5,ochre);diamond(hall,x,74,-22.45,2.4,2.4,cream);
    for(let k=0;k<4;k++){const a=k*Math.PI/2;disc(hall,x+1.15*Math.cos(a),74+1.15*Math.sin(a),-21.7,.65,gold,8);}
  }
  for(const x of [-376,376]){
    arch(hall,x,0,24,38,-5,cream);arch(hall,x,0,20,35,-3,ochre);arch(hall,x,0,16.6,32.7,-1.5,'#4e4850');
  }
  const flames=[];
  for(const x of [-42,14,-126,125,-232,232,-341,341]){
    const z=-3;
    box(hall,x,1.2,z,5,2.4,5,ochre);box(hall,x,8.1,z,1.5,13,1.5,'#986a40');
    finish(mesh(hall,new T.CylinderGeometry(3.5,1.1,3.5,12),gold,x,15.5,z),'brass','#c49554');
    finish(mesh(hall,new T.CylinderGeometry(3.8,3.7,.72,12),gold,x,17,z),'brass','#edca7a');
    const f=group(scene,x,17,z);
    shape(f,[[-2.4,1],[-2,5],[.7,9],[.5,5.4],[2.3,6.6],[2.6,2],[1,0],[-.9,-.5]],'#d97a35',0,.5);
    const core=shape(f,[[-1.1,1],[-.7,3.2],[.6,5],[1.2,2.6],[1,1]],'#ffdd78',.6);
    core.material=new T.MeshBasicMaterial({color:0xffe095});
    const lamp=new T.PointLight(0xff933d,330,49);lamp.position.set(0,3,2);f.add(lamp);
    flames.push({f,lamp});
  }
  batch(hall);chapelLight(scene);
  // Project the pane artwork onto the aisle, carpet and raised steps.
  const projectors=Array.from({length:4},()=>{
    const light=new T.SpotLight(0xffffff,11500,128,.31,.2);
    scene.add(light,light.target);return light;
  });
  const turnSeal=astrolabe(scene,-21,59,-20.8,15.6);
  let lastX;
  return (t,viewerX=0)=>{
    turnSeal(t);
    if(lastX!==viewerX){
      const nearest=windows.slice().sort((a,b)=>Math.abs(a.x-viewerX)-Math.abs(b.x-viewerX));
      projectors.forEach((light,i)=>{
        const {x,map}=nearest[i];light.map=map;
        light.position.set(x-5,48,-28);light.target.position.set(x+10,0,11);
      });
      lastX=viewerX;
    }
    flames.forEach(({f,lamp},i)=>{
      const sway=Math.sin(t*5+i)+.45*Math.sin(t*11.3+i*2);
      f.rotation.z=.058*sway;lamp.intensity=360+50*sway;
    });
  };
}
