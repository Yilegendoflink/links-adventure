import * as T from 'three';
import {attackWarnings,attackWarningTicks} from './attack-cues.js';
import {hitAppearance} from './hit-feedback.js';

const geometry=new T.PlaneGeometry(1,1);
const red=new T.Color(0xff2815),blue=new T.Color(0x159bff);
const material=new T.ShaderMaterial({
  uniforms:{ink:{value:red},power:{value:1}},transparent:true,depthWrite:false,toneMapped:false,
  vertexShader:`varying vec2 p;
    void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;
    uniform vec3 ink;
    uniform float power;
    void main(){
      vec2 a=abs(p);
      float radius=length(p);
      float x=(1.-smoothstep(.035,.16,a.y))*(1.-smoothstep(.10,.91,a.x));
      float y=(1.-smoothstep(.035,.16,a.x))*(1.-smoothstep(.10,.86,a.y));
      float diagonal=(1.-smoothstep(.035,.14,abs(a.x-a.y)))*(1.-smoothstep(.09,.66,radius));
      float star=max(max(x,y),diagonal*.60),halo=1.-smoothstep(.12,1.,radius);
      float alpha=power*(star*1.12+halo*.79);
      if(alpha<.01)discard;
      float core=(1.-smoothstep(.05,.34,radius))*.90;
      gl_FragColor=vec4(mix(ink,vec3(1),core),min(1.,alpha));
      #include <colorspace_fragment>
    }`
});

export class AttackFlashes {
  constructor(parent,layer=0){
    this.group=new T.Group();this.group.name='Enemy attack warnings';parent.add(this.group);
    this.layer=layer;
  }
  reserve(){
    const mesh=new T.Mesh(geometry,material.clone());
    mesh.renderOrder=7;mesh.layers.set(this.layer);this.group.add(mesh);
    return mesh;
  }
  warm(target){
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;mesh.layers.set(this.layer);
    target.add(mesh);
  }
  draw(side,profile){
    const actors=profile?.difficulty==='master'?[]:side?.actors??[];
    let count=0;
    for(const actor of actors)for(const warning of attackWarnings(side,actor)){
      const mesh=this.group.children[count++]??this.reserve();
      const elapsed=attackWarningTicks-warning.remaining;
      const pulse=Math.exp(-elapsed*.15);
      mesh.visible=true;
      mesh.material.uniforms.ink.value=warning.low?blue:red;
      mesh.material.uniforms.power.value=.68+pulse*.52;
      const dx=hitAppearance(side,actor)?.offset??0;
      const height=actor.height;
      const y=actor.y-height*(warning.low ? .30 : .72);
      mesh.position.set(actor.x+dx,-y,5.9);
      mesh.scale.set(actor.halfWidth*2+12+pulse*8,height*.67+pulse*6,1);
    }
    for(let i=count;i<this.group.children.length;i++)this.group.children[i].visible=false;
    return count>0;
  }
}
