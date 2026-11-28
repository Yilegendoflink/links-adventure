import * as T from 'three';

// Intersect the ray to the sun with a drifting cloud layer. The same light
// transmission drives terrain, water highlights and instanced tree canopies.
export const skyTime={value:0},skyStrength={value:0};
export const sunDirection=new T.Vector3(-.48,.88,-.73).normalize();
export const cloudShader=`
uniform float cloudTime,cloudStrength;
uniform vec3 sunDirection;
float cloudHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cloudNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(cloudHash(i),cloudHash(i+vec2(1,0)),f.x),mix(cloudHash(i+vec2(0,1)),cloudHash(i+1.),f.x),f.y);
}
float sunlight(vec3 world){
  vec2 uv=(world.xz+(70.-world.y)*sunDirection.xz/sunDirection.y-vec2(3.7,1.65)*cloudTime)*.019;
  float mass=.68*cloudNoise(uv)+.24*cloudNoise(uv*2.06+14.)+.08*cloudNoise(uv*4.19+7.);
  return 1.-cloudStrength*smoothstep(.38,.62,mass);
}`;
export function cloudUniforms(shader){
  Object.assign(shader.uniforms,{cloudTime:skyTime,cloudStrength:skyStrength,sunDirection:{value:sunDirection}});
}
export function cloudLight(material){
  const previous=material.onBeforeCompile.bind(material);
  material.onBeforeCompile=(s,renderer)=>{
    previous(s,renderer);cloudUniforms(s);
    s.vertexShader='varying vec3 cloudWorld;\n'+s.vertexShader.replace('#include <project_vertex>',`
      vec4 cloudVertex=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cloudVertex=instanceMatrix*cloudVertex;
      #endif
      cloudWorld=(modelMatrix*cloudVertex).xyz;
      #include <project_vertex>`);
    s.fragmentShader=cloudShader+'\nvarying vec3 cloudWorld;\n'+s.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=sunlight(cloudWorld);reflectedLight.directSpecular*=sunlight(cloudWorld);');
  };
  // The ground and fibre-printed objects have different shader programs.
  material.customProgramCacheKey=()=>material.map?'cloud-ground-v1':'cloud-print-v1';
  return material;
}
