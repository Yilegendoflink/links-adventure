import * as T from 'three';
import {box,disc,group,line,mesh,shape} from './card.js';
import {astrolabe} from './astrolabe.js';
import {sea,waterfall} from './title-water.js';

function folds(parent,points,ink){
  const vertices=[];
  for(let i=1;i<points.length-1;i++)vertices.push(...points[0],...points[i],...points[i+1]);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
  return mesh(parent,geo,ink);
}

function rock(parent){
  const outline=[[-16,-6],[-9,-13],[10,-12],[17,-5],[15,6],[5,12],[-10,11],[-19,3]];
  const rings=[
    {y:-39,sx:2.15,sz:1.65,x:2},
    {y:-25,sx:1.72,sz:1.4,x:-1},
    {y:-23.7,sx:1.63,sz:1.4,x:-1},
    {y:-12,sx:1.28,sz:1.16,x:1},
    {y:-10.8,sx:1.22,sz:1.14,x:1},
    {y:4,sx:1,sz:1,x:0}
  ].map(({y,sx,sz,x})=>outline.map(([u,v])=>[u*sx+x,y,v*sz]));
  const colors=['#615647','#746653','#6c5d4d','#807461','#857563','#8a7966','#786657','#6d5f51'];
  for(let row=0;row<rings.length-1;row++){
    const lower=rings[row],upper=rings[row+1];
    for(let i=0;i<outline.length;i++){
      const next=(i+1)%outline.length;
      const ink=row===1||row===3?'#a39376':colors[(i+row*2)%colors.length];
      folds(parent,[lower[i],lower[next],upper[next],upper[i]],ink);
    }
  }
  const top=new T.Shape();
  top.setFromPoints(outline.map(([x,z])=>new T.Vector2(x,-z)));top.closePath();
  // The blade passes through a cut in the upper card into the dark interior.
  const slot=new T.Path();
  slot.setFromPoints([[-2.4,-1.4],[2.4,-1.4],[2,1.4],[-2,1.1]].map(([x,z])=>{
    const a=.18;
    return new T.Vector2(x*Math.cos(a)+z*Math.sin(a)+1,x*Math.sin(a)-z*Math.cos(a)-3);
  }));
  slot.closePath();top.holes.push(slot);
  const lid=mesh(parent,new T.ExtrudeGeometry(top,{depth:1.25,bevelEnabled:false}),'#928367',0,2.75);
  lid.rotation.x=-Math.PI/2;
  box(parent,1,.8,3,8,.5,6,'#312d29');
  folds(parent,[[.7,4.03,4.1],[2.2,4.03,6.1],[1.65,4.03,7.3],[3,4.03,8.8],[2.45,4.03,8.65],
    [1.03,4.03,7.45],[1.63,4.03,6.15],[-.1,4.03,4.2]],'#50483b');
  folds(parent,[[-1.05,4.032,3.48],[-3.1,4.032,2.4],[-5.2,4.032,2.9],[-6.1,4.032,2.68],[-3.32,4.032,1.97],
    [-.9,4.032,2.9]],'#50483b');
  for(const [x,z] of [[-9,4],[6,6],[10,-5]]){
    folds(parent,[[x,4.018,z],[x+3,4.018,z-2],[x+5,4.018,z-1],[x+2,4.018,z+2]],'#786c53');
  }
}

function sword(parent){
  const iron=group(parent,1,4,3);
  iron.rotation.y=.18;
  iron.scale.y=.86;
  const lower=[[-1.9,-2.7,0],[0,-2.7,.54],[1.9,-2.7,0],[0,-2.7,-.54]];
  const upper=[[-2.45,17.2,0],[0,17.2,.92],[2.45,17.2,0],[0,17.2,-.92]];
  for(let i=0;i<4;i++){
    const next=(i+1)%4,ink=['#cbd9cf','#839a9e','#708788','#adc0b8'][i];
    folds(iron,[lower[i],lower[next],upper[next],upper[i]],ink);
  }
  line(iron,0,.5,0,15.7,.89,.24,'#f5ead0',.07);
  const collar=[[-2.6,16.7],[2.6,16.7],[3.4,19],[-3.4,19]];
  shape(iron,collar,'#a28550',-1,2);
  const guard=[[-9,17.8],[-9.7,19.5],[-6.7,21.7],[-2.4,20.7],[0,21.7],[2.4,20.7],[6.7,21.7],
    [9.7,19.5],[9,17.8],[5.6,18.8],[2.2,18.5],[0,17.6],[-2.2,18.5],[-5.6,18.8]];
  shape(iron,guard,'#be9358',-1.35,2.7);
  line(iron,-8,19,-4,20,1.4,.25,'#f4d291');
  line(iron,4,20,8,19,1.4,.25,'#e0ba78');
  box(iron,0,24.3,0,2.25,7,2,'#523a3e');
  for(let y=21.6;y<27;y+=1.1)line(iron,-1.18,y,1.18,y+.35,1.05,.35,'#806051',.09);
  const pommel=[[-2.2,28],[0,31.6],[2.2,28],[1.1,26.7],[-1.1,26.7]];
  shape(iron,pommel,'#b98e55',-1.15,2.3);
  shape(iron,[[0,30.6],[1.4,28.4],[0,27.5],[-1.4,28.4]],'#589094',1.16,.14);
}

function mountain(parent,side){
  const right=side===1;
  const profile=right
    ?[[-32,-38],[-28,-10],[-18,6],[-11,12],[0,29],[11,21],[21,29],[33,16],[48,7],[56,-38]]
    :[[-32,-38],[-26,-17],[-17,-1],[-7,12],[5,37],[18,21],[32,24],[47,5],[56,-38]];
  shape(parent,profile,'#4d6664',-13,11);
  shape(parent,[[-32,-38],[-22,-11],[-14,0],[-5,4],[4,17],[13,8],[23,16],[38,9],[50,12],[56,-38]],
    '#536f66',-2,8);
  shape(parent,[[-31,-38],[-20,-15],[-8,-10],[4,-6],[15,-13],[29,-9],[40,-5],[52,-12],[56,-38]],
    '#3f625b',6,5);
  const peaks=right?[[0,29,15],[21,29,12]]:[[5,37,19],[32,24,11]];
  for(const [x,y,w] of peaks){
    shape(parent,[[x-w*.47,y-w*.88],[x,y],[x+w*.62,y-w*.72],[x+w*.17,y-w*.54],
      [x+w*.04,y-w*.7],[x-w*.17,y-w*.64]],'#a8aca0',-1.8,.48);
  }
  folds(parent,[[-19,-14,6.1],[-6,4,6.1],[4,17,6.1],[1,-2,6.1],[-7,-11,6.1]],'#7c8d70');
  folds(parent,[[11,-15,11.1],[20,-7,11.1],[40,-5,11.1],[29,-22,11.1],[23,-27,11.1]],'#4d6d60');
}

function falls(parent,right){
  const route=right
    ?[[9,6.3,4,3.8],[7,6,7,4.8],[6,4,11,4.5],[4,-4,13,4.4],[3,-13,16,4.1],[.6,-24,21,5.9],[-2,-25.95,25,7]]
    :[[10,2.35,5,4.2],[8,2,8,5.2],[7,1,13,5],[7,-6,15,4.5],[6,-16,18,4.3],[3,-25,22,5.7],[.5,-25.95,26,7]];
  const [x,y,z,w]=route[0],[lipX,lipY,lipZ,lipW]=route[1];
  folds(parent,[[x-w-3,y-.7,z-5],[x+w+5,y-.2,z-6],[lipX+lipW+2,lipY-.1,lipZ-.45],
    [lipX-lipW-2,lipY-.11,lipZ-.45]],'#798a76');
  return waterfall(parent,route);
}

function paperPine(parent,x,z,height){
  const tree=group(parent,x,-27,z);
  tree.scale.setScalar(height/22);
  const points=[[-1,-1],[-1,2],[-5,2],[-3,8],[-4,7],[-2,13],[-3,12],[0,22],[3,12],[2,13],
    [4.5,7],[3,8],[5.5,2],[1,2],[1,-1]];
  shape(tree,points,'#2e4a46',-.4,.8);
  const cross=group(tree);cross.rotation.y=Math.PI*.47;
  shape(cross,points,'#3d5d50',-.32,.64);
}

export class TitleDiorama {
  constructor(){
    const scene=this.scene=new T.Scene();
    scene.background=new T.Color('#273039');
    scene.fog=new T.Fog('#514b52',134,275);
    this.camera=new T.PerspectiveCamera(38,1,.5,360);
    scene.add(new T.HemisphereLight('#fff1d7','#485f62',1.55));
    const key=new T.DirectionalLight('#ffe3b9',2.5);
    key.position.set(-39,70,44);key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-74,right:74,top:65,bottom:-50,near:2,far:185});
    key.shadow.normalBias=.11;key.shadow.bias=-.0004;key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;
    scene.add(key,key.target);this.key=key;
    const rim=new T.DirectionalLight('#d2b18b',.9);rim.position.set(20,26,-45);scene.add(rim);
    const sky=new T.Mesh(new T.PlaneGeometry(880,360),new T.ShaderMaterial({
      vertexShader:`varying vec2 skyUv;void main(){skyUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 skyUv;
        float hash(vec2 p){return fract(sin(dot(p,vec2(51.1,127.7)))*43758.54);}
        void main(){
        vec3 blue=mix(vec3(.102,.151,.21),vec3(.008,.017,.044),smoothstep(.38,.7,skyUv.y));
        float halo=1.-smoothstep(0.,.27,length((skyUv-vec2(.5,.48))*vec2(2.3,1.)));
        vec2 cell=skyUv*vec2(176.,76.);
        vec2 id=floor(cell),coord=fract(cell)-vec2(hash(id+1.)*.55+.22,hash(id+4.)*.53+.23);
        float dust=(1.-smoothstep(.015,.1,length(coord)))*step(.8,hash(id))*smoothstep(.39,.58,skyUv.y);
        gl_FragColor=vec4(blue+halo*vec3(.048,.04,.067)+dust*vec3(.57,.66,.68),1.);
        #include <colorspace_fragment>
      }`
    }));
    sky.position.set(0,32,-198);scene.add(sky);
    const moon=disc(scene,0,17,-65,21,'#e2c48f',56);
    moon.material=new T.MeshBasicMaterial({color:'#c9b6a4',fog:false});moon.castShadow=moon.receiveShadow=false;
    this.orrery=astrolabe(scene,0,17,-64,25.8);
    this.sea=sea(scene);
    this.sides=[-1,1].map(side=>{
      const hills=group(scene,side*59,0,-14);
      hills.scale.x=side;hills.rotation.y=side*.12;
      mountain(hills,side);
      for(const [x,z,h] of [[15,17,18],[26,14,26],[35,22,21],[46,16,28],[17,23,12]])paperPine(hills,x,z,h);
      const cascade=group(hills);
      return {side,hills,cascade,flow:falls(cascade,side===1)};
    });
    this.pedestal=group(scene);rock(this.pedestal);sword(this.pedestal);
  }
  draw(renderer,width,height,time=0){
    const aspect=width/height,fit=T.MathUtils.clamp(aspect/1.72,.43,1);
    if(this.aspect!==aspect){
      this.aspect=aspect;
      this.pedestal.scale.x=.64+.36*fit;
      this.sides.forEach(({side,hills,cascade})=>{
        hills.position.x=side*(11+48*fit);hills.scale.x=side*(.64+.36*fit);
        cascade.position.x=-15*(1-fit);
      });
      this.key.shadow.needsUpdate=true;
    }
    this.sides.forEach(({flow})=>flow(time));
    this.sea(time);this.orrery(time);
    const cam=this.camera;
    cam.aspect=aspect;
    cam.position.set(Math.sin(time*.33)*2.3,33,143);
    cam.lookAt(0,15,-5);cam.updateProjectionMatrix();
    renderer.setViewport(0,0,width,height);
    renderer.render(this.scene,cam);
  }
}
