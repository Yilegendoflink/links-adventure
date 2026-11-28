import * as T from 'three';

function waterMaterial(fragmentShader,extra={}){
  return new T.ShaderMaterial({
    uniforms:{clock:{value:0},...extra},side:T.DoubleSide,
    vertexShader:`
      varying vec2 surfaceUv;
      varying vec3 surfacePosition,surfaceNormal;
      void main(){
        surfaceUv=uv;
        surfacePosition=(modelMatrix*vec4(position,1.)).xyz;
        surfaceNormal=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock;
      varying vec2 surfaceUv;
      varying vec3 surfacePosition,surfaceNormal;
      ${fragmentShader}`
  });
}

export function waterfall(parent,route){
  const positions=[],uvs=[],indices=[];
  route.forEach(([x,y,z,halfWidth],i)=>{
    positions.push(x-halfWidth,y,z,x+halfWidth,y,z);
    const v=i/(route.length-1);
    uvs.push(0,v,1,v);
    if(i){const n=2*i;indices.push(n-2,n-1,n,n-1,n+1,n);}
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  const material=waterMaterial(`
    void main(){
      float x=surfaceUv.x,v=surfaceUv.y,t=clock;
      float lane=sin(x*46.+sin(v*18.-t*2.4)*1.5);
      float ripple=sin(v*73.-t*10.+lane*1.6);
      float speedLines=pow(.5+.5*sin(x*112.+sin(v*37.-t*3.)*.8),10.);
      vec3 normal=normalize(surfaceNormal+vec3(lane*.24,ripple*.065,0.));
      vec3 eye=normalize(cameraPosition-surfacePosition);
      float fresnel=pow(1.-abs(dot(normal,eye)),2.5);
      vec3 reflected=reflect(-eye,normal);
      float lighting=pow(max(0.,dot(reflected,normalize(vec3(-.4,.85,.3)))),24.);
      float edge=smoothstep(.31,.5,abs(x-.5));
      float whiteWater=smoothstep(.79,1.,v)*(.75+.25*ripple);
      vec3 tint=mix(vec3(.075,.25,.29),vec3(.32,.64,.65),.36+.25*lane+.11*ripple);
      tint=mix(tint,vec3(.64,.82,.76),clamp(whiteWater+speedLines*.54+edge*.22+fresnel*.28,0.,1.));
      gl_FragColor=vec4(tint+vec3(.38,.40,.29)*lighting,1.);
      #include <colorspace_fragment>
    }`);
  const fall=new T.Mesh(geo,material);
  fall.name='瀑布水面';parent.add(fall);

  const [x,y,z,span]=route.at(-1);
  const poolMaterial=waterMaterial(`
    void main(){
      vec2 p=surfaceUv*2.-1.;
      float r=length(p);
      float rings=pow(.5+.5*cos(r*34.-clock*5.5),14.);
      float wave=(1.-smoothstep(.22,1.,r))*rings;
      float foam=(1.-smoothstep(.03,.34,r))*(.8+.2*sin(p.x*34.+clock*3.));
      gl_FragColor=vec4(.59,.77,.72,max(foam,wave)*.78);
      #include <colorspace_fragment>
    }`);
  poolMaterial.transparent=true;poolMaterial.depthWrite=false;poolMaterial.forceSinglePass=true;
  const splash=new T.Mesh(new T.PlaneGeometry(span*2.55,13),poolMaterial);
  splash.name='落水涟漪';splash.rotation.x=-Math.PI/2;splash.position.set(x,y+.08,z+3);parent.add(splash);
  return time=>{material.uniforms.clock.value=time;poolMaterial.uniforms.clock.value=time;};
}

export function sea(parent){
  const material=waterMaterial(`
    void main(){
      vec2 p=surfacePosition.xz;
      float t=clock;
      float crest=sin(p.x*.14+p.y*.49-t*1.5);
      float small=sin(p.x*.52-p.y*.94+t*2.1);
      vec3 normal=normalize(vec3(.035*small,1.,crest*.085+small*.035));
      vec3 eye=normalize(cameraPosition-surfacePosition);
      float fresnel=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
      float glint=pow(max(0.,dot(reflect(-eye,normal),normalize(vec3(.04,.26,-1.)))),31.);
      float wave=smoothstep(.74,.99,crest+small*.23)*.052;
      vec3 tint=mix(vec3(.028,.105,.143),vec3(.076,.172,.229),fresnel);
      float distanceTint=1.-smoothstep(-211.,-52.,p.y);
      tint+=vec3(.34,.30,.20)*glint*.55+vec3(.5,.66,.69)*wave;
      tint=mix(tint,vec3(.12,.16,.23),distanceTint*.5);
      gl_FragColor=vec4(tint,1.);
      #include <colorspace_fragment>
    }`);
  const surface=new T.Mesh(new T.PlaneGeometry(620,248),material);
  surface.name='夜海';surface.position.set(0,-26,-84);surface.rotation.x=-Math.PI/2;
  parent.add(surface);
  return time=>{material.uniforms.clock.value=time;};
}
