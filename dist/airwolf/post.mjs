// Film-style finishing: multisampled HDR frame, contact shading, bloom,
// tone curve, colour grade and vignette.
import * as THREE from './vendor/three.module.js';
const vert='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass=(fragmentShader,uniforms)=>new THREE.ShaderMaterial({vertexShader:vert,fragmentShader:'varying vec2 v;'+fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false});
const tx=(value=null)=>({value});
export function createPost(renderer){
  const half={type:THREE.HalfFloatType,depthBuffer:false};
  const main=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4});
  main.depthTexture=new THREE.DepthTexture(4,4);main.depthTexture.type=THREE.UnsignedIntType;
  const ao=new THREE.WebGLRenderTarget(2,2,{depthBuffer:false}),chain=Array.from({length:5},()=>new THREE.WebGLRenderTarget(2,2,half)),up=Array.from({length:4},()=>new THREE.WebGLRenderTarget(2,2,half));
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  quad.frustumCulled=false;scene.add(quad);
  const down=pass(`uniform sampler2D a;uniform vec2 px;uniform float cut;void main(){
    vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);c+=min(texture2D(a,v+o*px).rgb,vec3(24.));}c*=.25;
    if(cut>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-cut)/max(l,.001);}gl_FragColor=vec4(c,1.);}`,{a:tx(),px:tx(new THREE.Vector2()),cut:tx(0)});
  const rise=pass(`uniform sampler2D a,b;uniform vec2 px;void main(){vec3 c=texture2D(a,v).rgb*2.;
    for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);c+=texture2D(a,v+o*px).rgb*1.5;}gl_FragColor=vec4(c/8.+texture2D(b,v).rgb,1.);}`,{a:tx(),b:tx(),px:tx(new THREE.Vector2())});
  const shade=pass(`uniform sampler2D d;uniform mat4 inv,proj;
    vec3 P(vec2 u){vec4 q=inv*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.);return q.xyz/q.w;}
    void main(){vec3 p=P(v),n=normalize(cross(dFdx(p),dFdy(p)));
    float r=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))*6.283,sum=0.;
    for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,a=r+float(i)*2.4,l=sqrt(f)*1.7;
      vec2 o=vec2(cos(a),sin(a))*l*vec2(proj[0][0],proj[1][1])*.5/-p.z;
      vec3 q=P(v+o)-p;float k=length(q);sum+=max(0.,dot(n,q)/max(k,.01)-.12)*smoothstep(2.6,.6,k);}
    gl_FragColor=vec4(vec3(1.-clamp(sum/12.*2.1,0.,.75)),1.);}`,{d:tx(main.depthTexture),inv:tx(new THREE.Matrix4()),proj:tx(new THREE.Matrix4())});
  const end=pass(`uniform sampler2D a,b,o;uniform vec2 px;uniform float exposure,t,hurt,bloom,sat;uniform vec3 lift,gain;
    vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec3 c=texture2D(a,v).rgb;float s=0.;
    for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texture2D(o,v+(vec2(x,y)-1.5)*px).r;s/=16.;
    float lum=dot(c,vec3(.3,.6,.1));c*=mix(s,1.,smoothstep(1.,3.,lum));
    c=c*exposure+texture2D(b,v).rgb*bloom;c*=gain;
    c=aces(c*.72);float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,sat)+lift*(1.-g);
    vec2 q=v-.5;c*=1.-dot(q,q)*.55;c=mix(c,vec3(.55,.05,.02),hurt*smoothstep(.1,.5,dot(q,q)));
    c=pow(max(c,0.),vec3(1./2.2));
    c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
    gl_FragColor=vec4(c,1.);}`,{a:tx(main.texture),b:tx(),o:tx(ao.texture),px:tx(new THREE.Vector2()),exposure:tx(1),t:tx(0),sat:tx(1),hurt:tx(0),bloom:tx(.09),lift:tx(new THREE.Vector3()),gain:tx(new THREE.Vector3(1,1,1))});
  const run=(material,target)=>{quad.material=material;renderer.setRenderTarget(target);renderer.render(scene,cam);};
  return {look:end.uniforms,target:main,
    resize(w,h){
      main.setSize(w,h);ao.setSize(Math.max(1,w>>1),Math.max(1,h>>1));end.uniforms.px.value.set(2/w,2/h);
      chain.forEach((t,i)=>t.setSize(Math.max(1,w>>i+1),Math.max(1,h>>i+1)));up.forEach((t,i)=>t.setSize(Math.max(1,w>>i+1),Math.max(1,h>>i+1)));
    },
    render(world,camera,t){
      renderer.setRenderTarget(main);renderer.render(world,camera);
      const auto=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
      shade.uniforms.inv.value.copy(camera.projectionMatrixInverse);shade.uniforms.proj.value.copy(camera.projectionMatrix);run(shade,ao);
      let from=main;
      for(const t of chain){down.uniforms.a.value=from.texture;down.uniforms.px.value.set(1/from.width,1/from.height);down.uniforms.cut.value=from===main?1.15:0;run(down,t);from=t;}
      for(let i=3;i>=0;i--){rise.uniforms.a.value=from.texture;rise.uniforms.b.value=chain[i].texture;rise.uniforms.px.value.set(1/from.width,1/from.height);run(rise,up[i]);from=up[i];}
      end.uniforms.b.value=from.texture;end.uniforms.t.value=t%7;run(end,null);
      renderer.shadowMap.autoUpdate=auto;
    }};
}
