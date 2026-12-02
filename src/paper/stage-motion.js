import * as T from 'three';

const motifs = {
  leaf: ['#a4b879','#ddd888','#69936f'], blossom: ['#e3a28b','#ffe0bc','#c18aa1'],
  sand: ['#eac887','#d1976c','#f5e4ac'], ash: ['#fc9a62','#edc17d','#bf6b5f'],
  moth: ['#b4cabc','#e6c888','#99a9be'], mote: ['#eed49d','#e5cc9a','#c0d3ca']
};
const ecology = {
  grassland:'blossom',road:'leaf',forest:'leaf',town:'blossom',desert:'sand',lava:'ash',
  swamp:'moth',graveyard:'moth',river:'blossom',cave:'mote',palace:'mote',
  'west-hyrule':'leaf','east-hyrule':'blossom','death-mountain':'ash','maze-island':'moth'
};
const light = {
  grassland:['#ffdfa4','#d9edef'],forest:['#f3df9f','#abcfd3'],swamp:['#ebc7b0','#adbcdc'],
  graveyard:['#ffc795','#a4b5d4'],road:['#ffd1a0','#cad7ea'],desert:['#ffc892','#e9ccd7'],
  lava:['#ff9e69','#c8abc4'],river:['#ffe0ab','#c8e4e7'],town:['#ffdfae','#d5e4e3'],
  house:['#ffd49c','#dfc9bf'],cellar:['#c4d6df','#b4aec0'],cave:['#bed5e6','#c2b9cd'],
  'north-castle':['#ffd397','#b2c5dc'],palace:['#ebd8ab','#b3cbd1'],
  'west-hyrule':['#ffdc9f','#d9e9dd'],'east-hyrule':['#ffc59e','#cfdaef'],
  'death-mountain':['#ffb690','#bfc2d4'],'maze-island':['#d0dfc6','#aabed9']
};
const palaceLight=['#ffd3a2','#f4bdc5','#bfe0ed','#cce2b3','#cfbdef','#e9bdaf','#ffa982'];
const duskKey=new T.Color('#b2bee8'),duskFill=new T.Color('#8e9fca');
export function lightScene(stage,theme,palaceId,clock,exterior){
  const [key,fill]=light[theme]??light['north-castle'];
  stage.key.color.set(theme==='palace'?palaceLight[palaceId-1]??key:key);
  stage.ambient.color.set(fill);
  // The travel clock is part of the save. Stepping into town keeps the light at the time of arrival.
  if(exterior){
    const dusk=.5-.5*Math.cos((clock??0)/3600);
    stage.key.color.lerp(duskKey,dusk*.82);stage.ambient.color.lerp(duskFill,dusk);
    stage.key.intensity*=1-.47*dusk;stage.ambient.intensity*=1-.32*dusk;
    stage.theatre.background.lerp(duskKey,dusk*.37);
    if(stage.skyDusk)stage.skyDusk.value=dusk;
  }
}
function foldedLeaf(){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0,-.25,.59,0,.12,.08,.32, -.25,.59,0,1,.29,0,.12,.08,.32,
    -1,0,0,.12,.08,.32,.14,-.41,0, .14,-.41,0,.12,.08,.32,1,.29,0
  ],3));
  geo.computeVertexNormals();return geo;
}
const wrap=(v,span)=>((v%span)+span)%span;
export class StageMotion{
  constructor(scene){
    this.pose=new T.Object3D();this.color=new T.Color();
    this.motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
    const paper=new T.MeshLambertMaterial({side:T.DoubleSide});
    this.air=new T.InstancedMesh(foldedLeaf(),paper,48);
    this.chips=new T.InstancedMesh(foldedLeaf(),paper,12);
    for(const mesh of [this.air,this.chips]){
      mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
    }
    this.chips.visible=false;
    const sweep=new T.Shape();sweep.moveTo(-2,0);sweep.quadraticCurveTo(6,3,14,0);
    sweep.quadraticCurveTo(7,.8,-2,0);
    this.foil=new T.Mesh(new T.ShapeGeometry(sweep),new T.MeshBasicMaterial({color:'#ffe5ab',transparent:true,depthWrite:false,side:T.DoubleSide}));
    this.foil.visible=false;scene.add(this.foil);
    this.ripples=[];
  }
  warm(){
    const pose=this.pose,col=this.color.set('#ffe5ab');
    const airVis=this.air.visible,airCount=this.air.count;
    const chipVis=this.chips.visible,chipCount=this.chips.count;
    const foilVis=this.foil.visible,foilPos=this.foil.position.clone(),foilScale=this.foil.scale.clone();
    const foilFrustum=this.foil.frustumCulled;
    pose.position.set(0,0,0);pose.rotation.set(0,0,0);pose.scale.setScalar(.02);pose.updateMatrix();
    this.air.visible=true;this.air.count=1;this.air.setMatrixAt(0,pose.matrix);this.air.setColorAt(0,col);
    this.air.instanceMatrix.needsUpdate=true;if(this.air.instanceColor)this.air.instanceColor.needsUpdate=true;
    this.chips.visible=true;this.chips.count=1;this.chips.setMatrixAt(0,pose.matrix);this.chips.setColorAt(0,col);
    this.chips.instanceMatrix.needsUpdate=true;if(this.chips.instanceColor)this.chips.instanceColor.needsUpdate=true;
    this.foil.visible=true;this.foil.frustumCulled=false;this.foil.position.set(0,0,0);this.foil.scale.setScalar(.02);
    return ()=>{
      this.air.visible=airVis;this.air.count=airCount;
      this.chips.visible=chipVis;this.chips.count=chipCount;
      this.foil.visible=foilVis;this.foil.frustumCulled=foilFrustum;
      this.foil.position.copy(foilPos);this.foil.scale.copy(foilScale);
    };
  }
  atmosphere(theme,x,y,z,t,world,dark,atlas){
    const mesh=this.air,kind=ecology[theme]??'mote';
    mesh.visible=!dark&&!atlas&&!this.motionQuery.matches;
    if(!mesh.visible)return;
    const inks=motifs[kind],small=kind==='mote'||kind==='sand';
    const rise=kind==='ash'||kind==='moth',pose=this.pose;
    mesh.count=small?38:kind==='moth'?18:29;
    for(let i=0;i<mesh.count;i++){
      const seed=i*2.39996;
      const width=world?240:560,depth=world?185:65;
      const xx=x+wrap(i*91.71+t*(small?2.3:6.4)-x,width)-width/2;
      const zz=z+wrap(i*37.19-z+t*(world?1.1:0),depth)-depth*.75;
      const yy=y+wrap(i*29.42+(rise?1:-1)*t*(small?1.4:3.8),world?43:124)-(world?0:51);
      pose.position.set(xx+Math.sin(t+seed)*2.2,yy+Math.sin(t*1.8+seed),zz);
      pose.rotation.set(seed+Math.sin(t+seed)*.9,t*1.4+seed,seed+.6*Math.sin(t+seed));
      pose.scale.setScalar((.7+.6*Math.abs(Math.sin(seed)))*(small?.48:1.25));
      pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
      if(this.kind!==kind)mesh.setColorAt(i,this.color.set(inks[i%3]));
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(this.kind!==kind){mesh.instanceColor.needsUpdate=true;this.kind=kind;}
  }
  hero(side,mesh,enabled){
    this.chips.visible=false;this.foil.visible=false;
    if(!side||!enabled||!mesh?.visible||this.motionQuery.matches){this.previous=null;return;}
    const h=side.hero,t=side.tick;
    if(this.previous!==side){
      this.previous=side;this.lastGround=h.grounded;this.lastTick=t;this.ripples.length=0;this.landTick=-99;
    }
    if(this.lastTick!==t){
      const running=h.grounded&&Math.abs(h.vx)>.6;
      if(h.grounded&&!this.lastGround)this.landTick=t;
      if(h.grounded&&!this.lastGround||running&&Math.floor(t/12)!==Math.floor(this.lastTick/12)){
        this.ripples.push({t,x:h.x,y:-h.y,landing:!this.lastGround,dir:h.facing});
      }
      this.ripples=this.ripples.filter(p=>t>=p.t&&t-p.t<19).slice(-2);
      this.lastGround=h.grounded;this.lastTick=t;
    }
    const landAge=t-(this.landTick??-99);
    if(landAge>=0&&landAge<6){
      const squash=Math.sin((landAge+1)/6*Math.PI)*.14;
      mesh.scale.y*=1-squash;
      mesh.scale.x*=1+squash*.65;
    }
    const thrust=h.strike==='forward'&&(h.attackLow?h.attack>6&&h.attack<=12:h.attack>38&&h.attack<=44);
    if(thrust&&!side.dead){
      const f=((h.attackLow?12:44)-h.attack)/6;
      this.foil.visible=true;this.foil.position.set(h.x+(9+4*f)*h.facing,-h.y+(h.attackLow?8:15),5.4);
      this.foil.scale.set(h.facing*(.66+.5*f),1-f*.6,1);
      this.foil.material.opacity=.85*(1-f);
    }
    const pose=this.pose,chips=this.chips;let n=0;
    for(const puff of this.ripples){
      const f=(t-puff.t)/19;
      for(let j=0;j<(puff.landing?6:3);j++){
        const dir=puff.landing?(j%2?-1:1):-puff.dir;
        pose.position.set(puff.x+dir*(2+f*(5+j*1.7)),puff.y+.6+Math.sin(f*Math.PI)*(2+j*.65),4+j*.2);
        pose.rotation.set(.2,j+f*2,dir*f*3);
        pose.scale.setScalar((1-f)*(.8+j*.12));pose.updateMatrix();chips.setMatrixAt(n,pose.matrix);
        chips.setColorAt(n++,this.color.set(['#dfbc87','#b79b7a','#ebd4a6'][j%3]));
      }
    }
    chips.visible=n>0;chips.count=n;
    if(n){chips.instanceMatrix.needsUpdate=true;chips.instanceColor.needsUpdate=true;}
  }
}
