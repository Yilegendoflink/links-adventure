import * as T from 'three';

export function ovalIronLink(){
  const outer=new T.Shape(),hole=new T.Path();
  outer.absellipse(0,0,.96,1.64,0,2*Math.PI,false,0);
  hole.absellipse(0,0,.48,1.13,0,2*Math.PI,true,0);
  outer.holes.push(hole);
  return new T.ExtrudeGeometry(outer,{depth:.34,curveSegments:6,bevelEnabled:false}).translate(0,0,-.17);
}
