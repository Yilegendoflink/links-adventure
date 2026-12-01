import * as T from 'three';
import {group,shape,line,diamond,batch} from './card.js';

// An openwork brass wheel cut from gold stock. The spokes sit between two
// annuli, leaving the window or moon visible through the moving instrument.
export function astrolabe(parent,x,y,z,r){
  const frame=group(parent,x,y,z),dial=group(frame);
  const gold='#cca969',light='#efda9e',blue='#719d9c';
  for(const [scale,thickness] of [[1,.018],[.92,.010],[.84,.012]]){
    const ring=new T.Mesh(new T.RingGeometry(r*(scale-thickness),r*scale,96),
      new T.MeshBasicMaterial({color:gold,side:T.DoubleSide}));
    dial.add(ring);
  }
  const marks=group(dial);
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,dx=Math.cos(a),dy=Math.sin(a);
    const major=i%4===0;
    line(marks,dx*r*.925,dy*r*.925,dx*r*(major?1.035:.969),dy*r*(major?1.035:.969),.22,r*(major?.012:.007),light);
    if(major){
      const jewel=group(marks,dx*r*.842,dy*r*.842,.3);
      jewel.rotation.z=a-Math.PI/2;
      diamond(jewel,0,0,.35,r*.018,r*.05,i%8?gold:blue);
    }
  }
  batch(marks);
  // A pair of folded birds: the wing hinge moves while the orbit carries each silhouette.
  const birds=[];
  for(const sign of [-1,1]){
    const bird=group(frame,sign*r*.94,r*.22,1);
    bird.scale.setScalar(r*.12);bird.scale.x*=sign;
    shape(bird,[[-1.6,0],[.1,.35],[.8,.92],[1.1,1],[1.6,.83],[1,.7],[.6,.04],[-.1,-.22]],gold);
    const wing=group(bird);
    shape(wing,[[-.8,.08],[-2.1,1.6],[-.8,1.1],[.55,.13]],light,.3);
    shape(wing,[[-.8,.08],[-.8,1.1],[.55,.13]],blue,.65);
    batch(wing);birds.push({bird,wing,sign});
  }
  return t=>{
    dial.rotation.z=.09*Math.sin(t*.26);
    for(const {bird,wing,sign} of birds){
      bird.position.y=r*(.22+.07*Math.sin(t*.75+sign));wing.rotation.x=.32+.45*Math.sin(t*2.7+sign);
    }
  };
}
