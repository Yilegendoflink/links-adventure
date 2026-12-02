import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bridgeStonePose,stoneBridgeLayout,stoneHeight} from './stone-bridge.js';

function shape(points){
  const path=new T.Shape();
  path.moveTo(...points[0]);for(const point of points.slice(1))path.lineTo(...point);
  path.closePath();return path;
}
function colorVertices(geometry,palette){
  const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
  const rgb=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++)palette(normal.getY(i),normal.getZ(i)).toArray(rgb,i*3);
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3));return geometry;
}
function stoneGeometry(depth){
  const outline=shape([[-7.8,0],[7.8,0],[7.8,-5.5],[5.9,-stoneHeight],[-5.4,-stoneHeight],[-7.8,-7]]);
  const body=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false}).translate(0,0,-depth/2);
  const top=new T.Color('#c2b8a5'),front=new T.Color('#9c8d82'),rim=new T.Color('#655b58');
  colorVertices(body,(y,z)=>y>.5?top:z>.5?front:rim);
  const face=(points,ink)=>{
    const plate=new T.ShapeGeometry(shape(points)).toNonIndexed().translate(0,0,depth/2+.02);
    const shade=new T.Color(ink);
    return colorVertices(plate,()=>shade);
  };
  const grains=[
    body,
    face([[-7.7,0],[7.7,0],[7.1,-2.25],[2.6,-1.85],[-1.1,-2.7],[-7.5,-1.9]],'#d1c4b4'),
    face([[-7.6,-6.9],[-3.6,-8.3],[1.6,-8.4],[6.9,-7.3],[5.9,-10.9],[-5.4,-10.9]],'#74645d'),
    face([[-2.6,-2.1],[-1.7,-2.34],[-2.5,-4.5],[-.45,-5.35],[-1.17,-7.1],[-1.75,-6.95],
      [-1.08,-5.6],[-3.1,-4.69]],'#64585a')
  ];
  const geometry=mergeGeometries(grains);
  grains.forEach(part=>part.dispose());
  return geometry;
}

const stoneTints=['#ffffff','#fbe7d4','#e6e4ee'].map(c=>new T.Color(c));
const lavaTints=['#ffcf63','#ff8738','#ff5b31'].map(c=>new T.Color(c));
const sparksPerStone=5;

export class FallingStoneBridge {
  constructor(parent,paper=false){
    this.root=new T.Group();this.root.name='Falling lava bridge';parent.add(this.root);
    this.paper=paper;this.marker=new T.Object3D();
  }
  prepare(){
    this.plane=new T.Plane(new T.Vector3(0,1,0));
    const Surface=this.paper?T.MeshLambertMaterial:T.MeshBasicMaterial;
    // The pixel tile atlas draws as an overlay, so the stone must draw after it.
    const pixelSurface=this.paper?{}:{transparent:true,depthTest:false,depthWrite:false};
    const surface=new Surface({vertexColors:true,clippingPlanes:[this.plane],clipShadows:true,...pixelSurface});
    this.stones=new T.InstancedMesh(stoneGeometry(this.paper?18:.8),surface,64);
    this.stones.castShadow=this.stones.receiveShadow=this.paper;
    this.sparks=new T.InstancedMesh(new T.PlaneGeometry(1,1),
      new T.MeshBasicMaterial({toneMapped:false,side:T.DoubleSide,...pixelSurface}),64*sparksPerStone);
    this.stones.renderOrder=1;this.sparks.renderOrder=1.5;
    for(const mesh of [this.stones,this.sparks]){
      mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.root.add(mesh);
    }
  }
  warm(){
    if(!this.stones)this.prepare();
    const visible=this.root.visible,sc=this.stones.count,pc=this.sparks.count;
    const scale=this.root.scale.clone();
    this.root.visible=true;this.root.scale.setScalar(.02);
    this.stones.count=0;this.sparks.count=0;
    this.mark(this.stones,0,0,0,1,1,0,stoneTints[0]);
    this.mark(this.sparks,0,0,0,1,1,0,lavaTints[0]);
    for(const mesh of [this.stones,this.sparks]){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
    return ()=>{
      this.stones.count=sc;this.sparks.count=pc;
      this.root.scale.copy(scale);this.root.visible=visible;
    };
  }
  draw(room,side){
    const bridge=stoneBridgeLayout(room,side);
    this.root.visible=Boolean(bridge);
    if(!bridge)return;
    if(!this.stones)this.prepare();
    this.plane.constant=bridge.lavaY;
    this.stones.count=this.sparks.count=0;
    for(const [index,stone] of bridge.tiles){
      const pose=bridgeStonePose(side,index,stone,bridge.lavaY);
      if(!pose)continue;
      if(pose.visible)this.mark(this.stones,stone.x,-pose.y,this.paper?-4:1.6,1,1,pose.angle,stoneTints[index%3]);
      if(pose.splash>=0&&pose.splash<14)for(let j=0;j<sparksPerStone;j++){
        const t=pose.splash,dx=(j-2)*(1.8+t*.37),height=(1.5+.18*Math.abs(j-2))*t-.118*t*t;
        const size=1.8*(1-t/14);
        if(height>0)this.mark(this.sparks,stone.x+dx,-bridge.lavaY+height,5.1,size,size*1.6,dx*.12,lavaTints[j%3]);
      }
    }
    for(const mesh of [this.stones,this.sparks]){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  mark(mesh,x,y,z,w,h,angle,color){
    const i=mesh.count++,m=this.marker;
    m.position.set(x,y,z);m.rotation.z=angle;m.scale.set(w,h,1);m.updateMatrix();
    mesh.setMatrixAt(i,m.matrix);mesh.setColorAt(i,color);
  }
}
