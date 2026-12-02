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
    vec4 sawEval(vec2 q,float dir,float t){
      float rr=length(q);
      if(rr>=1.)return vec4(0.,0.,rr,0.);
      float aa=atan(q.y,q.x);
      float spinA=aa*dir-t*26.;
      const float TAU=6.2831853;
      float bend=max(0.,rr-.54)*1.48;
      float toothPh=fract((spinA-bend)*(8./TAU));
      float tooth=pow(clamp(toothPh/.88,0.,1.),1.6)*(1.-smoothstep(.88,.98,toothPh));
      float sawR=.60+.39*tooth;
      float blade=1.-smoothstep(sawR-.036,sawR+.018,rr);
      float hubCut=smoothstep(.23,.33,rr);
      float spokePh=fract((spinA+rr*1.55)*(4./TAU));
      float slotBand=smoothstep(.36,.42,rr)*(1.-smoothstep(.54,.60,rr));
      float slotCut=smoothstep(.20,.30,spokePh)*(1.-smoothstep(.64,.74,spokePh));
      float gearBody=blade*hubCut*(1.-.85*slotBand*slotCut);
      return vec4(gearBody,toothPh,rr,blade);
    }
    void main(){
      vec2 p=point;
      float r=length(p),a=atan(p.y,p.x),light=0.,alpha=0.;
      vec3 hue=ink;
      if(mode==0){
        float dir=direction<0.?-1.:1.;
        vec2 qTop=vec2(p.x,(p.y-.09)/.90);
        vec4 top=sawEval(qTop,dir,time);
        float wallHit=0.,wallDepth=0.,wallPh=0.,wallR=0.;
        for(int k=1;k<=24;k++){
          float fk=float(k)/24.;
          vec2 qS=vec2(p.x,(p.y+fk*.18-.09)/.90);
          vec4 s=sawEval(qS,dir,time);
          if(s.x>.42&&wallHit<.5){
            wallHit=s.x;wallDepth=fk;wallPh=s.y;wallR=s.z;
          }
        }
        float frontDepth=mix(.56,1.12,smoothstep(.85,-.65,p.y));
        float bevelCollar=(1.-smoothstep(.018,.072,abs(top.z-.60)))*top.w;
        float hubBevel=(1.-smoothstep(.018,.062,abs(top.z-.33)))*top.w;
        float toothZone=smoothstep(.56,.74,top.z)*top.w;
        float cutEdge=smoothstep(.62,.88,top.y)*(1.-smoothstep(.89,.99,top.y))*smoothstep(.56,.86,top.z)*top.w;
        float slopeShine=(.45+.55*clamp(dot(normalize(qTop+vec2(.001)),normalize(vec2(-.45,-.88))),0.,1.))*top.x;
        float topMetal=mix(.22,.68,slopeShine)*(1.-.35*smoothstep(.35,.58,top.z)*(1.-smoothstep(.55,.62,top.z)));
        vec3 steelDark=vec3(.11,.015,.06);
        vec3 topHue=mix(steelDark,ink,clamp(toothZone*.72+bevelCollar*.82+hubBevel*.65+topMetal*.42,0.,1.));
        float topLight=clamp(cutEdge*.92+bevelCollar*.42+hubBevel*.26+slopeShine*.16,0.,1.)*frontDepth;
        float topAlpha=clamp(top.x*.92+cutEdge*.28+hubBevel*.24,0.,1.)*frontDepth;

        float innerDark=wallR<.58?.52:1.;
        float wallSpec=pow(max(0.,1.-abs(p.x+.15)*1.25),2.6)*smoothstep(.2,-.5,p.y);
        float wallRim=smoothstep(.78,1.,wallDepth)*(1.-smoothstep(.94,1.,wallDepth));
        float wallTooth=smoothstep(.72,.94,wallPh)*smoothstep(.60,.92,wallR);
        float wallShade=mix(1.,.55,wallDepth);
        vec3 wallHue=mix(vec3(.05,.006,.03),vec3(.42,.04,.12),clamp((.28+wallSpec*.55+wallTooth*.45)*wallShade*innerDark,0.,1.));
        float wallLight=clamp((wallSpec*.36+wallRim*.35+wallTooth*.22)*innerDark,0.,1.)*frontDepth;
        float wallAlpha=wallHit*.96*mix(.72,1.,innerDark)*frontDepth;

        float topCov=clamp(top.x,0.,1.);
        vec3 baseHue=mix(wallHue,topHue,topCov);
        float baseLight=mix(wallLight,topLight,topCov);
        float baseAlpha=max(topAlpha,wallAlpha);

        const float TAU=6.2831853;
        float rr=length(qTop),aa=atan(qTop.y,qTop.x);
        float smearPh=fract((aa*dir-time*26.-max(0.,rr-.54)*1.48)*(8./TAU));
        float smear=smoothstep(.64,.95,rr)*(1.-smoothstep(.96,1.,rr))*pow(clamp(smearPh/.88,0.,1.),2.6)*(1.-smoothstep(.88,.97,smearPh));
        float arcPh=fract((aa*dir-time*34.)*(2./TAU));
        float slashArc=(1.-smoothstep(.018,.08,abs(rr-.92)))*pow(arcPh,3.4)*(1.-smoothstep(.88,.99,arcPh))*(1.-smoothstep(.98,1.02,rr));

        float fxEnergy=clamp(smear*.55+slashArc*.9,0.,1.);
        hue=mix(baseHue,ink,fxEnergy);
        light=clamp(baseLight+(slashArc*.72+smear*.22)*frontDepth,0.,1.);
        alpha=baseAlpha+(smear*.24+slashArc*.58)*frontDepth;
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
        this.spin.material.uniforms.direction.value=actor.specialAttack?.facing??actor.facing??1;
        this.spin.material.uniforms.time.value=(actor.age-actor.specialAttack.startAge)/60;
        this.spin.material.uniforms.power.value=1.25;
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
