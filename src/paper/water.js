import {cloudShader,cloudUniforms} from './daylight.js';
import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';

// A planar reflection includes the real towers, bridge and shoreline foliage.
// The shoreline mask shares exactly the same smoothed contours as the terrain.
export function lakeSurface(width,height,position,canvas,lakes){
  const depths=document.createElement('canvas');depths.width=canvas.width;depths.height=canvas.height;
  const c=depths.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,depths.width,depths.height);
  c.fillStyle='white';c.fill(lakes,'evenodd');c.save();c.clip(lakes,'evenodd');
  for(let w=46;w>=2;w-=2){const l=Math.round(68+185*(w/46));c.strokeStyle='rgb('+[l,l,l].join(',')+')';c.lineWidth=w;c.stroke(lakes);}
  c.restore();
  const mask=new T.CanvasTexture(depths);
  const shader={
    uniforms:{tDiffuse:{value:null},color:{value:new T.Color()},textureMatrix:{value:new T.Matrix4()},shore:{value:null},time:{value:0}},
    vertexShader:`
      uniform mat4 textureMatrix;varying vec4 reflectionUv;varying vec2 shoreUv;varying vec3 worldP;
      void main(){reflectionUv=textureMatrix*vec4(position,1.);shoreUv=uv;worldP=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform sampler2D tDiffuse,shore;uniform float time;
      varying vec4 reflectionUv;varying vec2 shoreUv;varying vec3 worldP;
      ${cloudShader}
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float wave(vec2 p){float t=time;
        return .43*sin(dot(p,vec2(.28,.51))+t*1.35+2.5*noise(p*.095-t*.04))
         +.28*sin(dot(p,vec2(-.36,.68))-1.12*t+1.9*noise(p*.18))
         +.13*sin(dot(p,vec2(.74,1.26))+2.2*t+1.6*noise(p*.32+t*.09))
         +.06*sin(dot(p,vec2(-1.78,1.84))-t*2.9+2.*noise(p*.57));}
      void main(){
        float d=texture2D(shore,shoreUv).r;if(d<.24)discard;
        vec2 p=worldP.xz;float h=wave(p);vec2 slope=(vec2(wave(p+vec2(.19,0)),wave(p+vec2(0,.19)))-h)/.19;
        vec3 n=normalize(vec3(-slope.x*.54,1.,-slope.y*.54));
        vec3 viewDir=(isOrthographic?normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])):normalize(cameraPosition-worldP));
        vec3 reflected=texture2D(tDiffuse,clamp(reflectionUv.xy/reflectionUv.w+n.xz*.013,.001,.999)).rgb;
        float fresnel=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
        float sun=max(dot(n,normalize(viewDir+sunDirection)),0.);
        vec3 water=mix(vec3(.17,.51,.42),vec3(.014,.135,.16),smoothstep(.25,.99,d));
        float lightPass=sunlight(worldP);
        water*=mix(.64,1.,lightPass);
        water*=.74+.20*n.y+.18*noise(p*.07)+.10*h;
        float caustic=1.-smoothstep(.015,.105,abs(sin(p.x*.62+p.y*.33+h*2.)+sin(p.y*.57-time*.65)));
        water+=vec3(.10,.18,.12)*caustic*(1.-smoothstep(.38,.95,d));
        vec3 col=mix(water,reflected,.18+.54*fresnel)+lightPass*vec3(.74,.84,.82)*(.08*pow(sun,65.)+.55*pow(sun,480.));
        float fringe=1.-smoothstep(.27,.39,d);col+=vec3(.13,.21,.16)*fringe*(.55+.45*sin(3.*p.x+time*2.));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  };
  const water=new Reflector(new T.PlaneGeometry(width,height),{textureWidth:512,textureHeight:320,multisample:0,clipBias:.002,shader});
  water.rotation.x=-Math.PI/2;water.position.copy(position);water.position.y+=.13;
  cloudUniforms(water.material);water.material.uniforms.shore.value=mask;
  // Project the actual bridge and tower shadows onto the water only.
  const shadow=new T.ShadowMaterial({color:0x22433d,opacity:.32,depthWrite:false});
  shadow.onBeforeCompile=s=>{
    s.uniforms.waterMask={value:mask};
    s.vertexShader='varying vec2 maskUv;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmaskUv=uv;');
    s.fragmentShader='uniform sampler2D waterMask;varying vec2 maskUv;\n'+s.fragmentShader.replace('#include <logdepthbuf_fragment>','#include <logdepthbuf_fragment>\nif(texture2D(waterMask,maskUv).r<.24)discard;');
  };
  shadow.customProgramCacheKey=()=>'water-shadow-mask-v1';
  const receiver=new T.Mesh(water.geometry,shadow);receiver.position.z=.025;receiver.receiveShadow=true;water.add(receiver);
  return water;
}
