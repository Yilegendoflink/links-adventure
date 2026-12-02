import * as T from 'three';
import {darkLinkSpecialWarningTicks,darkLinkSpinArea} from './dark-link-combat.js';
import {hitAppearance} from './hit-feedback.js';
import {linkPose} from './link-poses.js';
import {createShieldCage,poseShieldCage} from './shield-cage.js';

const eyeDefault=[1.5,26.5];
const eyeOffsets={
  [linkPose.walk[1]]:[2.5,25.5], [linkPose.stab]:[8.5,24.5],
  [linkPose.duck]:[3.5,21.5], [linkPose.liftPalace]:[2,25]
};
export const darkLinkEyeOffset=frame=>eyeOffsets[frame]??eyeDefault;

const geometry=new T.PlaneGeometry(1,1);
const red=new T.Color('#ff352c'),crimson=new T.Color('#f9263d'),violet=new T.Color('#a253ff');
const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,toneMapped:false,
  uniforms:{mode:{value:0},time:{value:0},power:{value:1},ink:{value:red},direction:{value:1}},
  vertexShader:`varying vec2 point;
    void main(){point=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    varying vec2 point;
    uniform int mode;
    uniform float time,power,direction;
    uniform vec3 ink;
    void main(){
      vec2 p=point;
      float r=length(p),a=atan(p.y,p.x),light=0.,alpha=0.;
      vec3 hue=ink;
      if(mode==0){
        if(r>=1.)discard;
        float turn=time*20.;
        float rim=smoothstep(.84,.96,r)*(1.-smoothstep(.98,1.,r));
        float wake=pow(.5+.5*cos(2.*a-turn),3.);
        float inner=(1.-smoothstep(.02,.07,abs(r-.62)))*pow(.5+.5*cos(2.*a-turn+.9),4.);
        alpha=.10*(1.-r*r)+rim*(.38+.71*wake)+inner*.65;
        light=(rim*wake+inner*.5)*.87;
      }else if(mode==1){
        float flare=(1.-smoothstep(.04,.22,abs(p.y)))*(1.-smoothstep(.1,.94,abs(p.x)));
        float column=(1.-smoothstep(.035,.15,abs(p.x)))*(1.-smoothstep(.1,.78,abs(p.y)));
        float aura=1.-smoothstep(.13,1.,r);
        alpha=aura*.92+max(flare,column)*.94;
        hue=mix(vec3(.022,.003,.033),ink,smoothstep(.08,.86,flare+column+aura*.62));
        light=(1.-smoothstep(0.,.21,r))*.78;
      }else{
        float x=p.x*direction;
        float streak=(1.-smoothstep(.08,.61,abs(p.y)+abs(x-.2)*.26))*(1.-smoothstep(.52,1.,abs(x)));
        float rim=exp(-6.*p.y*p.y)*(1.-smoothstep(.22,1.,abs(x)))*.38;
        alpha=streak+rim;
        light=(1.-smoothstep(.02,.30,abs(p.y)))*(1.-smoothstep(.1,.8,abs(x-.18)))*.78;
      }
      alpha=min(1.,alpha*power);
      if(alpha<.012)discard;
      gl_FragColor=vec4(mix(hue,vec3(1.,.86,.84),light),alpha);
      #include <colorspace_fragment>
    }`
});

export class DarkLinkEffects {
  constructor(parent,layer=0,paperEye=false){
    this.group=new T.Group();this.group.name='Dark Link battle effects';parent.add(this.group);
    this.layer=layer;this.paperEye=paperEye;
    this.shield=createShieldCage('#cc253a','#ff7682');
    const shieldDepth=new T.Group();
    // Keep the complete rotating cage in front of the pixel camera.
    if(layer===0){shieldDepth.scale.z=.18;shieldDepth.position.z=4.4;}
    shieldDepth.add(this.shield.cage);this.group.add(shieldDepth);
    this.shield.cage.traverse(node=>node.layers.set(layer));
    this.spin=this.mesh(0,8);
    this.eye=this.mesh(1,9);
    this.waves=[];
  }

  mesh(mode,order){
    const mesh=new T.Mesh(geometry,material.clone());
    mesh.material.uniforms.mode.value=mode;
    mesh.layers.set(this.layer);mesh.renderOrder=order;mesh.visible=false;this.group.add(mesh);
    return mesh;
  }
  warm(target){
    const sample=new T.Mesh(geometry,material);
    sample.frustumCulled=false;sample.layers.set(this.layer);
    target.add(sample);
    const cage=this.shield.cage,wasVisible=cage.visible,scale=cage.scale.clone(),pos=cage.position.clone();
    cage.visible=true;cage.position.set(0,0,0);cage.scale.setScalar(.02);
    return ()=>{cage.visible=wasVisible;cage.position.copy(pos);cage.scale.copy(scale);};
  }

  draw(side){
    const actor=side?.actors.find(a=>a.kind==='dark_link'&&!a.dead&&!a.hidden&&!a.invisible);
    const shielded=actor?.shieldSince!==undefined;
    this.shield.cage.visible=shielded;
    const spin=darkLinkSpinArea(actor);
    this.spin.visible=Boolean(spin);
    const warning=actor?.attackWindup;
    const special=warning?.kind==='spin'||warning?.kind==='volley';
    this.eye.visible=special||(!this.paperEye&&shielded);
    if(actor){
      const x=actor.x+(hitAppearance(side,actor)?.offset??0),y=-actor.y;
      if(shielded)poseShieldCage(this.shield,x,y+(actor.frame===linkPose.duck?10:15),side.tick/60,actor.age-actor.shieldSince);
      if(spin){
        this.spin.position.set(spin.x,-spin.y,6.4);
        this.spin.scale.set(spin.radiusX*2,spin.radiusY*2,1);
        this.spin.material.uniforms.time.value=(actor.age-actor.specialAttack.startAge)/60;
        this.spin.material.uniforms.power.value=1.35;
      }
      if(this.eye.visible){
        const [dx,dy]=darkLinkEyeOffset(actor.frame);
        const elapsed=special?darkLinkSpecialWarningTicks-(warning.releaseAge-actor.age):0;
        const pulse=special?Math.exp(-elapsed*.24):0;
        this.eye.position.set(x+actor.facing*dx,y+dy,7.3);
        this.eye.scale.set(special?8+16*pulse:5,special?6+9*pulse:3.8,1);
        this.eye.material.uniforms.ink.value=warning?.kind==='volley'?violet:crimson;
        this.eye.material.uniforms.power.value=special ? .46+1.12*pulse : .82;
      }
    }
    let count=0;
    for(const wave of side?.shots??[]){
      if(wave.dead||wave.kind!=='dark_link_wave')continue;
      const mesh=this.waves[count]??(this.waves[count]=this.mesh(2,8));
      count++;
      mesh.visible=true;
      mesh.position.set(wave.x-3*wave.facing,-wave.y+wave.height/2,6.2);
      mesh.scale.set(26,8.5,1);
      mesh.material.uniforms.direction.value=wave.facing;
      mesh.material.uniforms.power.value=1.38;
    }
    for(let i=count;i<this.waves.length;i++)this.waves[i].visible=false;
    return shielded||this.eye.visible||this.spin.visible||count>0;
  }
}
