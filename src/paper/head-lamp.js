import * as T from 'three';

// Face centres on the right-facing 48 × 32 sheet, measured from the foot anchor.
// The windup leans back and the thrust leans forward by nearly half a head.
const faces=[
  [0,26],[1,25],[0,26],[0,26],[-8,27],[7,25],[2,21],[8,20],
  [3,25],[-2,19],[0,23],[0,24],[0,24],[0,24],[0,24]
];

export function headLamp(scene){
  const lamp=new T.PointLight(0xffc371,0,20,2);
  lamp.name='Head lamp';lamp.visible=false;lamp.castShadow=true;
  lamp.shadow.mapSize.set(256,256);lamp.shadow.camera.near=.5;
  lamp.shadow.bias=-.001;lamp.shadow.normalBias=.06;
  scene.add(lamp);
  return lamp;
}
export function aimHeadLamp(lamp,side,enabled){
  lamp.visible=enabled;lamp.intensity=enabled?34:0;
  if(!enabled)return;
  const h=side.hero;
  const fairy=side.effects?.fairy;
  const [x,y]=fairy?[0,11]:(faces[side.dead?10:h.frame]??faces[3]);
  const offset=h.frame===6&&!h.grounded?-4:0;
  lamp.position.set(h.x+(x+1)*h.facing,-h.y+y+offset+1,11);
  lamp.distance=fairy?13:20;
}
