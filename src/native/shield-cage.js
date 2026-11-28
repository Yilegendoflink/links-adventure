import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

let geometry;
function shieldGeometry(){
  const points=[0,19,0,0,-19,0];
  for(let i=0;i<3;i++){
    const angle=i*2*Math.PI/3;
    points.push(Math.cos(angle)*15,0,Math.sin(angle)*15);
  }
  const faces=new T.BufferGeometry();
  faces.setAttribute('position',new T.Float32BufferAttribute(points,3));
  faces.setIndex([0,2,3,0,3,4,0,4,2,1,3,2,1,4,3,1,2,4]);
  const outline=new T.EdgesGeometry(faces),position=outline.getAttribute('position');
  const segments=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0);
  for(let i=0;i<position.count;i+=2){
    start.fromBufferAttribute(position,i);end.fromBufferAttribute(position,i+1);
    const edge=end.clone().sub(start);
    const cylinder=new T.CylinderGeometry(.28,.28,edge.length(),5);
    cylinder.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,edge.normalize()));
    const center=start.clone().lerp(end,.5);
    cylinder.translate(center.x,center.y,center.z);segments.push(cylinder);
  }
  const edges=mergeGeometries(segments);
  outline.dispose();for(const segment of segments)segment.dispose();
  return {faces,edges};
}

export function createShieldCage(faceColor='#39bca9',edgeColor='#aaf5eb'){
  geometry??=shieldGeometry();
  const cage=new T.Group();
  const faces=new T.Mesh(geometry.faces,new T.MeshBasicMaterial({
    color:faceColor,side:T.DoubleSide,transparent:true,opacity:.09,depthWrite:false,forceSinglePass:true
  }));
  const edges=new T.Mesh(geometry.edges,new T.MeshBasicMaterial({
    color:edgeColor,transparent:true,depthWrite:false,opacity:.65
  }));
  for(const mesh of [faces,edges]){mesh.frustumCulled=false;mesh.renderOrder=6;cage.add(mesh);}
  return {cage,faces,edges};
}

export function poseShieldCage({cage,faces,edges},x,y,time,age){
  const pulse=Math.max(0,1-age/29);
  cage.position.set(x,y,5);
  cage.rotation.set(.12,time*.9,.17);
  cage.scale.setScalar(1+pulse*.14);
  faces.material.opacity=.10+pulse*.17;edges.material.opacity=.59+pulse*.32;
  return pulse;
}
