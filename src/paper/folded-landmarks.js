import * as T from 'three';
import {box,group,shape,line,diamond,disc} from './card.js';

const tone=(ink,other,amount)=>new T.Color(ink).lerp(new T.Color(other),amount).getHex();

// Five tiles tall, with a narrow socket and two lower guardian stones. Each
// coloured plane is a separate cut; the side folds catch the scene lights.
export function crystalGuardian(g,x,y,ink){
  const b=group(g,x,y,-6),body=tone(ink,'#488b9a',.18);
  const shade=tone(body,'#243344',.57),facet=tone(body,'#acc7ba',.36),edge='#dcc89d';
  // A cut fan behind the idol makes one large ceremonial silhouette. Gaps
  // between its blades reveal the black wall; no second statue or doorway.
  const halo=group(b,0,39,-19);
  for(let i=0;i<11;i++){
    const a=Math.PI*(.04+i*.092),spread=.102;
    const pt=(r,theta)=>[r*Math.cos(theta),r*Math.sin(theta)];
    shape(halo,[pt(30,a-spread),pt(46,a-spread),pt(49,a),pt(46,a+spread),pt(30,a+spread)],i%2?'#455562':'#53616b',0,.7);
    shape(halo,[pt(35,a),pt(47,a),pt(45,a+spread*.7)],'#83918c',.77,.2);
    diamond(halo,43*Math.cos(a),43*Math.sin(a),1,1,1.3,'#b5a88a');
  }
  for(const side of [-1,1]){
    const wing=group(b,0,0,-11);wing.scale.x=side;
    shape(wing,[[24,3],[29,19],[35,24],[41,26],[37,20],[32,18],[28,6]],'#516767',0,.7);
    shape(wing,[[29,12],[37,21],[40,21],[35,16]],'#82948a',.8,.25);
  }
  for(const side of [-1,1]){
    const a=group(b,side*23,0,-1);a.scale.x=side;
    shape(a,[[-7,0],[-6,26],[-2,32],[2,34],[7,27],[7,0]],shade,0,2);
    shape(a,[[-5,2],[-5,25],[1,32],[3,26],[1,6]],facet,2.1,.55);
    shape(a,[[0,3],[2,24],[6,27],[6,2]],body,2.15,.45);
    line(a,-5,6,5,6,2.8,.8,edge);
  }
  shape(b,[[-16,0],[-15,69],[-12,75],[-5,79],[5,79],[13,76],[16,69],[16,0]],shade,0,3);
  shape(b,[[-13,3],[-13,68],[-9,74],[0,77],[10,73],[13,68],[13,3]],body,3.1,.65);
  shape(b,[[-13,5],[-13,68],[-8,74],[-9,59],[-6,50],[-9,10]],facet,3.8,.46);
  shape(b,[[12,70],[12,4],[7,7],[6,50],[9,59]],shade,3.8,.46);
  // Interlocking brow pieces make a mask rather than a rectangular pillar.
  for(const side of [-1,1]){
    const a=group(b,0,0,4.3);a.scale.x=side;
    shape(a,[[1,62],[5,69],[12,71],[11,65],[5,59]],facet,0,.6);
    shape(a,[[2,60],[7,64],[11,64],[8,60],[5,58]],shade,.7,.4);
    shape(a,[[4,61],[8,62.5],[6,60.5]],edge,1.15,.18);
    line(a,5,19,10,23,.2,.65,edge);line(a,5,16,10,20,.2,.55,facet);
  }
  diamond(b,0,71,5.2,2.8,4,edge);
  shape(b,[[-2.3,53],[-3.6,57],[0,61],[3.6,57],[2.3,53],[3.5,31],[-3.5,31]],shade,4.6,.4);
  shape(b,[[-1,52],[0,56],[1,53],[.8,35],[-1.2,35]],'#263541',5.1,.2);
  for(const [yy,width] of [[2,32],[7,29]])box(b,0,yy,3,width,1.1,5,yy===2?shade:edge);
}

export function gateEffigy(g,x,y,ink){
  const b=group(g,x,y,-7),shadow=tone(ink,'#44414a',.55),light=tone(ink,'#e6d9bb',.5);
  box(b,0,1,0,15,2,6,shadow);
  shape(b,[[-6,2],[-4,10],[-6,15],[-5,21],[-2,24],[-3,28],[0,31],[5,29],[6,26],[8,25],[7,23],[3,22],[5,16],[2,11],[4,2]],ink,0,1.8);
  shape(b,[[-6,15],[-5,20],[-2,23],[2,20],[0,13],[-4,10]],light,1.9,.6);
  shape(b,[[-4,16],[-2,20],[0,19],[-2,14]],shadow,2.6,.24);
  line(b,5,4,6,23,2,.7,light);diamond(b,6,25,2.2,1.2,2.7,light);
}

// A whole curtain bay is hung between shared pins. Varying the length of
// the swags avoids repeating a little picture at every tile boundary.
export function valance(g,left,y,width,ink){
  const b=group(g,left,y,-14),body=tone(ink,'#546581',.13);
  const shadow=tone(body,'#273146',.54),lit=tone(body,'#aec0bd',.29);
  const count=Math.max(1,Math.round(width/38)),w=width/count;
  box(b,width/2,-1.2,0,width,2.4,3,'#ac9069');
  for(let i=0;i<count;i++){
    const a=group(b,i*w,0,.75),low=30+(i%2)*1.5;
    shape(a,[[0,-2],[w,-2],[w,-19],[w*.86,-26],[w*.62,-low],[w*.42,-low],[w*.17,-26],[0,-19]],shadow,0,1);
    for(const [j,h] of [[0,21],[1,14],[2,7]]){
      const pts=[[0,-2],[w,-2]];
      for(let k=8;k>=0;k--){const u=k/8;pts.push([w*u,-5-h*(4*u*(1-u))]);}
      shape(a,pts,[body,lit,tone(body,'#1d4058',.22)][j],1+j*.55,.42);
    }
    line(a,1,-18,w*.26,-25,2.55,.55,'#c5ad84');line(a,w*.26,-25,w*.51,-28,2.55,.55,'#c5ad84');
    line(a,w*.51,-28,w*.78,-25,2.55,.55,'#c5ad84');line(a,w*.78,-25,w-1,-18,2.55,.55,'#c5ad84');
    if(i>0){
      shape(a,[[-1.7,-3],[1.7,-3],[2.4,-18],[0,-22],[-2.4,-18]],shadow,2.9,.35);
      disc(a,0,-3,3.45,1.6,'#ddc792',10);diamond(a,0,-17,3.35,1.4,2.3,'#c2a576');
    }
  }
}

// Cornices belong to an exposed ceiling, plinths to a floor; neither crosses
// a stair, lift shaft or open passage. Restrict ornaments to bearing points.
export function architecturalCourses(g,room,side,bridgeTiles){
  const cellar=side.group.includes('town'),gold=cellar?'#a79779':'#c1af88';
  const body=cellar?'#677379':'#787578',shadow=cellar?'#454f56':'#4b4b50';
  const {width,height,solid}=room;
  const masonry=i=>solid[i]&&!bridgeTiles?.has(i);
  for(let y=1;y<height;y++)for(const ceiling of [false,true])for(let x=0;x<width;){
    const wall=c=>masonry(y*width+c)&&(ceiling?y+1<height&&!masonry((y+1)*width+c):!masonry((y-1)*width+c));
    if(!wall(x)){x++;continue;}
    const left=x;while(x<width&&wall(x))x++;
    const span=(x-left)*16;if(span<40)continue;
    const cx=(left+x)*8,level=-(ceiling?y+1:y)*16;
    if(ceiling){
      box(g,cx,level+1.6,1.2,span,3.2,5,body);
      box(g,cx,level-.48,-1,span,1,6.4,gold);
      if(span>=88){
        const length=Math.min(span-24,146),band=group(g,cx,level+6,5.4);
        shape(band,[[-length/2,0],[-length/2+3,3],[length/2-3,3],[length/2,0],[length/2-2,-2],[-length/2+2,-2]],body,0,.65);
        for(const sign of [-1,1]){
          const end=group(band,sign*(length/2-4),0,.7);end.scale.x=sign;
          shape(end,[[0,0],[-4,1.7],[-16,1.7],[-11,.7],[-22,.3],[-12,-.75],[-5,-.6]],gold,0,.32);
        }
        diamond(band,0,.45,.74,3.3,2.3,gold);diamond(band,0,.45,1.13,1.65,1.25,shadow);
      }
      // Brackets sit on the two returns, with the middle span kept clear.
      for(const sign of [-1,1]){
        const anchor=cx+sign*(span/2-6);
        const a=group(g,anchor,level,-16);a.scale.x=sign;
        shape(a,[[-5,0],[5,0],[5,-12],[2,-14],[1,-9],[-2,-8]],shadow,0,4);
        shape(a,[[-5,0],[3,0],[3,-9],[1,-6],[-2,-5]],body,4.1,.6);
        // A stepped fan is cut into the face of each projecting stone pier.
        const face=group(g,anchor,level,5.35);face.scale.x=sign;
        shape(face,[[5,2],[-13,2],[-13,4],[-6,7],[0,14],[3,24],[5,24]],body,0,.45);
        for(let leaf=0;leaf<3;leaf++){
          const petal=group(face,2,4,.78+leaf*.035);petal.rotation.z=.38+leaf*.47;
          shape(petal,[[0,0],[-1.2,9],[0,15-leaf*1.4],[1.4,8]],gold,0,.18);
        }
      }
    }else{
      const inset=Math.min(7,span*.1);
      box(g,cx,level+4,-24,span-inset*2,8,4,shadow);
      box(g,cx,level+7.6,-23.5,span-inset*2,1.4,5,gold);
      box(g,cx,level+3,-21.7,span-inset*2,3.5,.8,body);
    }
  }
  // Long cut-wall returns carry the ledges above them. Give those structural
  // edges a dressed pier and a carved capital, rather than stamping every
  // brick with an ornament. All of the masonry stays on the solid side.
  for(let x=1;x<width-1;x++)for(const sign of [-1,1])for(let y=1;y<height;){
    const boundary=r=>masonry(r*width+x)&&!masonry(r*width+x+sign);
    if(!boundary(y)){y++;continue;}
    const first=y;while(y<height&&boundary(y))y++;
    const h=(y-first)*16;if(h<40)continue;
    const edge=(x+(sign>0?1:0))*16,foot=-y*16;
    const b=group(g,edge-sign*5,foot,5.28);b.scale.x=sign;
    const shaftHeight=h-(masonry((first-1)*width+x)?0:1.3);
    box(b,0,shaftHeight/2,0,5.4,shaftHeight,.85,body);
    box(b,1.9,shaftHeight/2,.57,.78,shaftHeight,.4,gold);
    for(const yy of [4,h-5]){
      box(b,-1,yy,1,7.7,2,1.4,shadow);box(b,-1,yy+1.3,1.4,8.3,.8,1.7,gold);
    }
    shape(b,[[-11,h],[-1,h],[-1,h-12],[-5,h-8]],body,.8,.5);
    shape(b,[[-10,h-.8],[-2.3,h-2],[-3,h-4]],gold,1.38,.2);
    if(h>=64){
      for(const yy of [h*.34,h*.69])diamond(b,-.5,yy,1.1,1.3,2.6,gold);
    }
  }
}

export function battleEmblem(g,x,top,width,ink){
  // The crest is a blind relief, under the valance and above the fighters.
  // It composes the large central bay; the smaller side bays stay quiet.
  const p=group(g,x+width/2,top-51,-34),s=Math.min(1.15,width/103);p.scale.setScalar(s);
  shape(p,[[-12,11],[0,15],[12,11],[11,-1],[7,-9],[0,-14],[-7,-9],[-11,-1]],'#49484c',0,1.1);
  shape(p,[[-9,9],[0,12],[9,9],[8,-1],[5,-7],[0,-10],[-5,-7],[-8,-1]],tone(ink,'#35363d',.73),1.2,.4);
  shape(p,[[-4,-5],[-2,1],[-5,5],[-1,4],[1,8],[4,7],[3,4],[6,2],[6,0],[2,0],[1,-3],[3,-6]],'#a39377',1.7,.5);
  for(const side of [-1,1]){
    const b=group(p,0,0,.4);b.scale.x=side;
    line(b,7,-10,18,-3,0,.6,'#837f71');
    for(let j=0;j<3;j++){
      const dx=9+j*3,dy=-9+j*2;
      shape(b,[[dx,dy],[dx-1,dy+4],[dx+1,dy+6],[dx+2,dy+2]],'#858778',.4,.25);
    }
  }
}

export function galleryBay(g,left,top,width,id){
  const a=group(g,left,top,-34),spring=-20;
  const upper=[],lower=[];
  for(let i=0;i<=12;i++){
    const u=i/12,x=width*u,peak=1-Math.abs(2*u-1);
    // Pointed lancets, stepped corbels and round ribs each spring from the
    // existing capitals. Their spans are determined by the actual piers.
    const profile=id===3||id===6?peak:id===4?Math.floor(peak*4.01)/4:Math.sin(u*Math.PI)**(id===2?.48:.72);
    const y=spring+15*profile;
    upper.push([x,y+2.3]);lower.push([x,y]);
  }
  shape(a,[...upper,...lower.reverse()],id===1?'#535259':'#756967',0,1.2);
  const center=width/2;
  shape(a,[[center-3,-1],[center+3,-1],[center+1.7,-7],[center,-8.5],[center-1.7,-7]],'#a2947e',1.35,.54);
  for(const x of [3,width-3]){
    box(a,x,spring,1,6,2.2,3.8,'#978b78');
    diamond(a,x,spring-4,2,1.2,1.9,'#a09783');
  }
  if(id===2||id===5){
    for(const sign of [-1,1]){
      const f=group(a,center+sign*4,-8,1.5);f.scale.x=sign;
      shape(f,[[0,0],[1,3],[9,5],[6,2],[12,2],[8,0],[3,-1]],'#8d948d',0,.4);
    }
  }else if(id===3||id===6){
    line(a,center-6,-4.2,center,-11,1.3,.7,'#aa9887');
    line(a,center,-11,center+6,-4.2,1.3,.7,'#aa9887');
  }
}

export function finalSanctum(g,x,duel){
  // Recessed ornaments remain dimmer than the moving boss. The last duel
  // uses a broken lunar disk, while the Thunderbird's court has paired wings.
  const b=group(g,x,-72,-31);
  if(duel){
    disc(b,0,0,0,19,'#55515b',48);disc(b,0,0,.45,17.8,'#38373e',48);
    shape(b,[[-5,14],[-12,9],[-14,1],[-12,-7],[-5,-12],[3,-12],[-3,-8],[-7,-2],[-7,5]],'#928e8b',1,.42);
    for(const [dx,dy] of [[5,10],[10,5],[8,-4]])diamond(b,dx,dy,1,.9,1.6,'#aaa28f');
  }else{
    diamond(b,0,0,0,5.2,12,'#b7a17b');
    for(const sign of [-1,1]){
      const f=group(b);f.scale.x=sign;
      shape(f,[[2,4],[12,15],[27,18],[20,10],[13,8],[20,9],[13,3],[6,-1],[3,-5]],'#8d7965',0,.6);
      shape(f,[[6,4],[16,12],[24,15],[16,9]],'#c6b288',.7,.28);
    }
  }
}
