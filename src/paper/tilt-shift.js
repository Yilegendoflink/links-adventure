import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Photograph the lit scene once. The inclined focal plane passes through the
// actor, so a distant roof and a nearby character at the same screen Y can
// have different circles of confusion.
export class TiltShift {
  constructor(renderer){
    this.renderer=renderer;
    this.effectLayer=2;
    this.size=new T.Vector2();
    this.focus=new T.Vector3();
    this.target=new T.WebGLRenderTarget(1,1,{
      samples:Math.min(4,renderer.capabilities.maxSamples),colorSpace:T.SRGBColorSpace,
      depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
    });
    this.uniforms={
      image:{value:this.target.texture},depthMap:{value:this.target.depthTexture},
      pixel:{value:new T.Vector2()},lens:{value:new T.Vector4()},radius:{value:0}
    };
    this.pass=new FullScreenQuad(new T.ShaderMaterial({
      uniforms:this.uniforms,depthFunc:T.AlwaysDepth,depthWrite:true,toneMapped:false,
      vertexShader:`varying vec2 screenUv;
        void main(){screenUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 screenUv;
        uniform sampler2D image,depthMap;
        uniform vec2 pixel;
        uniform vec4 lens;
        uniform float radius;
        float blurAt(vec2 uv,float z){
          float dist=lens.x*lens.y/(lens.y-z*(lens.y-lens.x));
          float height=uv.y-lens.w;
          // Keep the play lane and adjacent scenery in focus even when a
          // tall façade rises above the actor in a close-up.
          float defocus=2.55*(dist/lens.z-1.)+.30*height+.65*min(0.,height+.24);
          float ramp=max(0.,abs(defocus)-.28)*(defocus<0.?1.35:1.);
          return smoothstep(0.,.64,ramp)*radius;
        }
        void main(){
          float sceneDepth=texture2D(depthMap,screenUv).r;
          float blur=blurAt(screenUv,sceneDepth);
          vec3 col=texture2D(image,screenUv).rgb;
          if(blur>.5){
            float weight=1.;
            for(int i=0;i<16;i++){
              float n=float(i)+.5;
              float spread=sqrt(n/16.)*blur;
              vec2 offset=vec2(cos(n*2.39996),sin(n*2.39996))*pixel*spread;
              vec2 tap=screenUv+offset;
              // Keep crisp die-cut edges from bleeding into an out-of-focus backdrop.
              float w=smoothstep(spread-.85,spread+.25,blurAt(tap,texture2D(depthMap,tap).r));
              col+=texture2D(image,tap).rgb*w;weight+=w;
            }
            col/=weight;
          }
          // An optical vignette and warm highlight shoulder bind the ink plates to their diorama.
          vec2 lensUv=(screenUv-.5)*vec2(1.13,.94);
          float edge=smoothstep(.22,.76,length(lensUv));
          float luma=dot(col,vec3(.2126,.7152,.0722));
          col*=mix(vec3(1.025,1.015,1.),vec3(.82,.86,.91),edge);
          col+=vec3(.024,.016,.005)*smoothstep(.35,.88,luma);
          gl_FragColor=vec4(col,1.);
          gl_FragDepth=sceneDepth;
          #include <colorspace_fragment>
        }`
    }));
  }
  render(scene,camera,x,y,z,sharp=false){
    const renderer=this.renderer,t=this.target,u=this.uniforms;
    renderer.getDrawingBufferSize(this.size);
    if(t.width!==this.size.x||t.height!==this.size.y)t.setSize(this.size.x,this.size.y);
    camera.updateMatrixWorld();
    this.focus.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);
    const distance=-this.focus.z;
    this.focus.applyMatrix4(camera.projectionMatrix);
    u.lens.value.set(camera.near,camera.far,distance,this.focus.y*.5+.5);
    u.pixel.value.set(1/t.width,1/t.height);u.radius.value=Math.min(13,t.height*.010);
    renderer.setRenderTarget(t);
    try{renderer.render(scene,camera);}finally{renderer.setRenderTarget(null);}
    this.pass.render(renderer);
    if(!sharp)return;
    // Draw combat effects over the finished image, using the same scene lights
    // and the copied depth. Reuse the shadow maps from the first pass.
    const mask=camera.layers.mask,background=scene.background,autoClear=renderer.autoClear;
    const shadows=renderer.shadowMap,shadowAutoUpdate=shadows.autoUpdate,shadowNeedsUpdate=shadows.needsUpdate;
    const lights=[];
    scene.traverseVisible(object=>{
      if(object.isLight&&object.layers.test(camera.layers)&&!object.layers.isEnabled(this.effectLayer)){
        lights.push(object);object.layers.enable(this.effectLayer);
      }
    });
    try{
      camera.layers.set(this.effectLayer);scene.background=null;renderer.autoClear=false;
      shadows.autoUpdate=false;shadows.needsUpdate=false;
      renderer.render(scene,camera);
    }finally{
      camera.layers.mask=mask;scene.background=background;renderer.autoClear=autoClear;
      shadows.autoUpdate=shadowAutoUpdate;shadows.needsUpdate=shadowNeedsUpdate;
      for(const light of lights)light.layers.disable(this.effectLayer);
    }
  }
}
