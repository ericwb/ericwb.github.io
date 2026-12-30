// WebGL 2 renderer. The scenery and creatures are path-traced images; the worm
// is a live mesh, lit by the same photographed forest as everything around him.
import { R, GAP, NODES, VIEW_H, bodyRadius, groundAt, crawlAt, topAt, ROBIN } from "./model.mjs?v=dig";

const TILE = 1024, TILE_H = 1000;
const LOOK = {
  pine: { sun: [-0.42, 0.78, 0.46], sunColor: [3.1, 2.65, 2.0], tint: [1, 1, 1], haze: [0.72, 0.78, 0.62, 0.1], beams: 0.5, expo: 1.0, soil: [0.115, 0.07, 0.046] },
  autumn: { sun: [0.74, 0.55, 0.38], sunColor: [3.4, 2.3, 1.3], tint: [1.08, 0.96, 0.84], haze: [0.95, 0.62, 0.32, 0.12], beams: 0.6, expo: 1.2, soil: [0.2, 0.115, 0.06] },
  rain: { sun: [-0.15, 0.95, 0.3], sunColor: [0.35, 0.38, 0.42], tint: [0.8, 0.86, 0.92], haze: [0.75, 0.8, 0.84, 0.2], beams: 0, expo: 0.62, soil: [0.13, 0.095, 0.075] },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

const LIGHT = `
uniform sampler2D uEnv; uniform vec3 uSun, uSunColor; uniform float uExpo;
vec3 env(vec3 d, float soft){
  float u=atan(d.x,d.z)/6.28318+.5, v=.5-asin(clamp(d.y,-1.,1.))/3.14159;
  vec2 q=soft>.5?vec2(u,(64.+clamp(v*32.,1.,31.))/96.):vec2(u,clamp(v*64.,.5,63.5)/96.);
  vec3 c=textureLod(uEnv,q,0.).rgb; return c*c*8.;
}
vec3 tone(vec3 c){ c*=uExpo*.62; c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
// wet flesh: soft light bleeding red through the skin, under a sharp film of slime
vec3 flesh(vec3 n, vec3 nWet, vec3 albedo, float thin, float occ, float wet){
  vec3 v=vec3(0,0,1); float l=dot(n,uSun);
  vec3 wrap=clamp((vec3(l)+vec3(.55,.24,.16))/vec3(1.55,1.24,1.16),0.,1.);
  vec3 dif=env(n,1.)*occ+uSunColor*wrap*wrap*.42;
  vec3 through=uSunColor*pow(clamp(dot(-uSun,v)*.4+.45,0.,1.),2.)*thin*vec3(.75,.17,.10)+env(-n,1.)*thin*vec3(.35,.09,.06);
  float f=.035+.965*pow(1.-clamp(nWet.z,0.,1.),5.);
  vec3 h=normalize(uSun+v); float s=pow(clamp(dot(nWet,h),0.,1.),190.)*7.+pow(clamp(dot(n,h),0.,1.),22.)*.32;
  return albedo*(dif+through)+(env(reflect(-v,nWet),0.)*f*1.25*mix(.45,1.,occ)+uSunColor*s*.42)*wet;
}`;
const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.5+noise(p*2.1+7.)*.25+noise(p*4.3+3.)*.125+noise(p*8.7)*.0625; }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
// Every quad is given in screen pixels of the 720-high view.
const QUAD_VS = HEAD + `
layout(location=0) in vec2 a; uniform vec2 uView; uniform vec4 uRect; uniform vec4 uUv; uniform vec4 uRot; out vec2 uv; out vec2 q;
void main(){ q=a; uv=mix(uUv.xy,uUv.zw,vec2(a.x,1.-a.y)); vec2 p=(a-uRot.zw)*uRect.zw; p=vec2(p.x*uRot.x-p.y*uRot.y,p.x*uRot.y+p.y*uRot.x)+uRect.xy;
 gl_Position=vec4(p/uView*2.-1.,0,1); }`;
const SPRITE_FS = HEAD + `in vec2 uv; uniform sampler2D uTex; uniform vec4 uTint; uniform float uAdd; out vec4 o;
void main(){ vec4 c=texture(uTex,uv); c.rgb*=uTint.rgb; o=c*uTint.a; o.a*=1.-uAdd; }`;
const SOFT_FS = HEAD + NOISE + `in vec2 q; uniform vec4 uTint; uniform float uKind,uT; uniform vec2 uView; out vec4 o;
void main(){ vec2 d=q*2.-1.; float r=length(d), a;
 if(uKind<.5) a=pow(clamp(1.-r,0.,1.),1.6);                              // blob: shadows, motes, mist
 else if(uKind<1.5) a=smoothstep(.75,.95,r)*smoothstep(1.,.95,r);         // ring
 else if(uKind<2.5) a=smoothstep(.7,1.6,length(d*vec2(.92,.96)))*.5;   // vignette
 else if(uKind<3.5){ float x=q.x*uView.x/uView.y+q.y*.55; a=pow(noise(vec2(x*3.1+uT*.03,uT*.05)),2.4)*.9+pow(noise(vec2(x*7.-uT*.02,3.+uT*.04)),3.)*.5; a*=smoothstep(.1,1.,q.y)*.62; } // sunbeams
 else if(uKind<4.5) a=1.-q.y;                                             // ground haze
 else { float t=q.y; a=smoothstep(0.,.8,t)*(1.-abs(d.x))*.8; }            // rain streak
 o=vec4(uTint.rgb*a,a)*uTint.a; if(uKind>2.5&&uKind<3.5) o.a=0.; }`;
const DROP_FS = HEAD + LIGHT + `in vec2 q; out vec4 o;
void main(){ vec2 d=(q*2.-1.); d.y*=1.; float w=mix(1.,.62,smoothstep(-.2,1.,d.y)); d.x/=w; float r=dot(d,d); if(r>1.) discard;
 vec3 n=normalize(vec3(d,sqrt(1.-r))); vec3 v=vec3(0,0,1); float f=.03+.97*pow(1.-n.z,4.);
 vec3 c=env(refract(-v,n,.75)*vec3(-1,-1,1),0.)*1.3*(1.-f)+env(reflect(-v,n),0.)*f+pow(clamp(dot(n,normalize(uSun+v)),0.,1.),90.)*uSunColor*2.;
 float a=mix(.62,1.,f)*smoothstep(1.,.9,r); o=vec4(tone(c)*a,a); }`;
const WORM_VS = HEAD + `
layout(location=0) in vec2 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aT; layout(location=3) in vec4 aS;
uniform vec2 uView,uCam; out vec3 N,T; out vec4 S; out vec2 W;
void main(){ N=aN; T=aT; S=aS; W=aP; gl_Position=vec4((aP-uCam)/uView*2.-1.,0,1); }`;
// S = distance along the body, angle round it, 0..1 along, stretch
const WORM_FS = HEAD + LIGHT + NOISE + `
in vec3 N,T; in vec4 S; in vec2 W; out vec4 o; uniform float uFlash,uAnger; uniform float uDim;
float skin(vec2 p,float band){                 // height of the skin: rings, finer rings, pores
  float w=noise(vec2(p.x*.22,p.y*1.6))*.8, x=p.x+w;
  float a=abs(sin(x*.60)); float big=pow(a,.42); float fine=pow(abs(sin(x*1.8+1.)),.6)*.22;
  float rings=mix(big+fine,.55+fine*.9,band);
  return rings*.92+fbm(vec2(p.x*.9,p.y*8.))*.42;
}
void main(){
 vec3 n=normalize(N),t=normalize(T),b=normalize(cross(n,t)); float th=S.y;
 float band=exp(-pow((S.z-.27)/.062,6.)); vec2 p=vec2(S.x,th*1.0);
 float e=.35, h=skin(p,band), hx=skin(p+vec2(e,0),band)-h, hy=skin(p+vec2(0,.05),band)-h;
 float amp=mix(1.25,.7,band)*(.75+.5*S.w);
 vec3 nn=normalize(n-t*hx*amp/e*.62-b*hy*amp*1.1);
 vec3 nw=normalize(mix(n,nn,.62)+vec3(fbm(p*vec2(.35,3.))-.45)*.10);
 float up=sin(th);                              // 1 along the back, -1 along the belly
 float mott=fbm(vec2(S.x*.12,th*2.2)); 
 vec3 back=vec3(.150,.058,.062), side=vec3(.335,.155,.138), belly=vec3(.54,.335,.285);
 vec3 c=mix(side,back,smoothstep(-.05,.85,up+(mott-.45)*.5)); c=mix(c,belly,smoothstep(.0,-.8,up));
 c=mix(c,vec3(.13,.035,.055),exp(-pow((up-.93)/.05,2.))*.55);                      // the blood vessel down his back
 c=mix(c,mix(vec3(.47,.235,.16),vec3(.60,.37,.27),smoothstep(.3,-.6,up)),band*.88);  // the saddle
 c*=mix(vec3(1),vec3(1.08,.82,.84),smoothstep(.13,.0,S.z)); c*=.80+.55*mott;
 c=mix(c,c*vec3(1.75,.72,.62),uAnger*.55); 
 float groove=smoothstep(.15,.75,h); float occ=(.45+.55*smoothstep(-1.,.35,up))*mix(.60,1.,groove); c*=mix(.62,1.05,groove);
 float thin=mix(.34,.62,S.w)*(1.-n.z*.55);
 vec3 l=flesh(nn,nw,c,thin,occ,1.);
 l=mix(l,vec3(2.2,.5,.4),uFlash*.5);
 o=vec4(tone(l*uDim),1);
}`;
// The face is sculpted in the shader, in the head's own frame: +x is the snout.
const FACE_FS = HEAD + LIGHT + NOISE + `
in vec2 q; out vec4 o; uniform vec4 uRot; uniform vec4 uFace; uniform vec4 uGaze; uniform float uFlip,uAnger,uFlash,uDim;
// uFace: lid droop, brow angle, mouth curve, mouth open. uGaze: x, y, blink
vec3 skinCol(vec2 p){ return mix(vec3(.33,.145,.128),vec3(.165,.062,.064),smoothstep(-6.,12.,p.y))*(.8+.5*fbm(p*.5)); }
vec3 turn(vec3 n){ vec2 a=vec2(n.x,n.y*uFlip); return vec3(a.x*uRot.x-a.y*uRot.y,a.x*uRot.y+a.y*uRot.x,n.z); }
void put(inout vec4 a, vec3 c, float k){ a=vec4(mix(a.rgb,c,k),a.a+(1.-a.a)*k); }
void eye(inout vec4 a, vec2 p, vec2 at, float r, float far){
  vec2 d=(p-at)/r; float l=length(d); 
  // socket: a dark, damp crease in the flesh
  put(a,tone(skinCol(p)*env(turn(normalize(vec3(d*.6,.8))),1.)*.55),smoothstep(1.42,1.0,l)*.85);
  if(l<1.){
    vec3 n=vec3(d,sqrt(1.-l*l)); vec2 g=uGaze.xy; vec2 i=(d-g*.42); float ir=length(i)/(.62), an=atan(i.y,i.x);
    vec3 c=mix(vec3(.80,.72,.60),vec3(.62,.28,.20),smoothstep(.55,1.,l)*.75+smoothstep(.62,.9,fbm(d*vec2(5.,9.)+at))*.4);
    vec3 irisC=mix(vec3(.52,.27,.06),vec3(.20,.08,.02),smoothstep(.45,1.,ir))*(.65+.8*noise(vec2(an*7.,ir*3.)));
    c=mix(c,irisC,smoothstep(1.,.90,ir)); c=mix(c,vec3(.004),smoothstep(.52,.44,ir));
    float lidShade=.35+.65*smoothstep(1.,.1,d.y+uFace.x*.8);
    vec3 nn=turn(n); vec3 lit=c*(env(nn,1.)*1.05+uSunColor*clamp(dot(nn,uSun),0.,1.)*.32)*lidShade;
    float f=.04+.96*pow(1.-n.z,5.); lit+=env(reflect(vec3(0,0,-1),nn),0.)*f*1.5+uSunColor*pow(clamp(dot(nn,normalize(uSun+vec3(0,0,1))),0.,1.),260.)*6.;
    put(a,tone(lit),smoothstep(1.,.93,l));
  }
  // heavy lids; the upper one hangs, sloping down toward the snout
  float blink=uGaze.z; float slope=uFace.y; float cut=mix(.92-uFace.x*1.25,-.75,blink)+(-d.x)*slope*.55;
  float low=mix(-.62,-.72,blink)+.12*d.x*d.x;
  float R2=length(d/vec2(1.20,1.16)); 
  float up=smoothstep(cut-.05,cut+.05,d.y), dn=smoothstep(low+.05,low-.05,d.y);
  float k=max(up,dn)*smoothstep(1.,.92,R2);
  vec3 n=normalize(vec3(d*vec2(.75,.8),sqrt(max(.04,1.-R2*R2*.8)))); float edge=exp(-pow((d.y-cut)/.13,2.)); n=normalize(n+vec3(0.,-edge*.9,0.)*up);
  n=normalize(n+vec3((fbm(p*1.6)-.45),(fbm(p*1.6+9.)-.45)+.35*sin((d.y-cut)*14.)*up,0.)*.35);
  vec3 s=flesh(turn(n),turn(n),skinCol(p)*vec3(1.12,.96,.95),.25,.85,.9); put(a,tone(s),k*far);
}
void brow(inout vec4 a, vec2 p, vec2 at, float len, float th){
  float s=uFace.y; vec2 d=p-at; float cs=cos(s*.62),sn=sin(s*.62); d=vec2(d.x*cs-d.y*sn,d.x*sn+d.y*cs); d.y-=.045*d.x*d.x*-1.*.6;
  float x=d.x/len; float w=th*sqrt(max(0.,1.-x*x)); float y=d.y/max(w,.01); float in_=smoothstep(1.,.82,abs(y))*step(abs(x),1.);
  put(a,a.rgb*.55,smoothstep(1.9,.9,length(vec2(x,(d.y+th*.7)/th)))*.6*a.a);
  vec3 n=normalize(vec3(x*.5,y*.92,sqrt(max(.03,1.-y*y*.85)))); n=normalize(n+vec3(0,sin(d.x*2.1)*.12+(fbm(p*1.3)-.45)*.5,0));
  put(a,tone(flesh(turn(n),turn(n),skinCol(p+vec2(0,4))*.92,.22,.95,1.)),in_);
}
void main(){
 vec2 p=(q-.5)*64.; p.y*=uFlip; vec4 a=vec4(0);
 vec2 m=p-vec2(7.6,-6.2); float c=uFace.z; float my=m.y+c*.062*m.x*m.x*sign(1.)-c*1.2; float mw=5.8; float inX=smoothstep(mw+1.,mw-1.,abs(m.x+1.));
 float open=uFace.w*5.2*sqrt(max(0.,1.-pow((m.x+1.)/mw,2.)));
 vec3 lipN=normalize(vec3(.25,(my>0.?-.8:.9),.75)); vec3 lip=tone(flesh(turn(lipN),turn(lipN),vec3(.40,.17,.15),.3,.85,1.));
 float d=abs(my+open*.5)-open*.5; put(a,lip,smoothstep(2.6,1.2,d)*inX*.75); put(a,vec3(.055,.012,.014),smoothstep(.75,.15,d)*inX);
 if(open>1.5) put(a,tone(vec3(.42,.08,.08)*env(vec3(0,1,0),1.)*.6),smoothstep(.0,1.4,-d-.4)*smoothstep(.2,-2.4,my+open*.5)*inX*.8);
 vec4 f=vec4(0); eye(f,p,vec2(7.4,9.6),6.3,1.); brow(f,p,vec2(8.2,14.4),5.6,1.9); 
 float cover=smoothstep(8.5,11.,p.y-(p.x-7.)*-.10); a=mix(a,f,f.a*mix(.0,1.,cover)); a.a=max(a.a,f.a*cover);
 eye(a,p,vec2(1.6,4.6),7.6,1.); brow(a,p,vec2(2.0,12.2),9.2,2.9);
 a.rgb=mix(a.rgb,vec3(1.,.45,.38),uFlash*.35*a.a); o=vec4(a.rgb*a.a*mix(1.,uDim,.55),a.a);
}`;
// Tunnels: every place he has dug is stamped into a mask, brightest along the middle,
// and the mask's own slope then shapes and lights the hollow it leaves in the soil.
const STAMP_VS = HEAD + `
layout(location=0) in vec2 a; layout(location=1) in vec3 aAt; uniform vec2 uView,uCam; out vec2 d;
void main(){ d=a*2.-1.; gl_Position=vec4((aAt.xy-uCam+d*aAt.z)/uView*2.-1.,0,1); }`;
const STAMP_FS = HEAD + `in vec2 d; out vec4 o; void main(){ o=vec4(clamp(1.-length(d),0.,1.)); }`;
const DUG_FS = HEAD + LIGHT + NOISE + `
in vec2 q; out vec4 o; uniform sampler2D uTex,uGround; uniform vec2 uView,uCam; uniform float uStep; uniform vec3 uSoil;
float ground(float x){ float f=x/uStep; int i=int(floor(f)),m=textureSize(uGround,0).x-1; return mix(texelFetch(uGround,ivec2(clamp(i,0,m),0),0).r,texelFetch(uGround,ivec2(clamp(i+1,0,m),0),0).r,fract(f)); }
void main(){
 vec2 w=q*uView+uCam, e=9./uView;
 vec4 s4=vec4(texture(uTex,q+vec2(e.x,0)).r,texture(uTex,q-vec2(e.x,0)).r,texture(uTex,q+vec2(0,e.y)).r,texture(uTex,q-vec2(0,e.y)).r);
 float d=texture(uTex,q).r; d=mix(d,dot(s4,vec4(.25)),.5); if(d<.004) discard; float rough=fbm(w*.075)-.47, grit=fbm(w*.31)-.47;
 vec2 g=vec2(s4.x-s4.y,s4.z-s4.w)*.36;
 float k=d+rough*.26+grit*.10, a=smoothstep(.12,.19,k)*smoothstep(-3.,7.,ground(w.x)-w.y);
 vec2 b=vec2(fbm(w*.16+vec2(.8,0))-fbm(w*.16),fbm(w*.16+vec2(0,.8))-fbm(w*.16));
 vec3 n=normalize(vec3(g*5.+b*2.6,.55)); float mid=smoothstep(.12,.8,k);
 float open=smoothstep(150.,0.,ground(w.x)-w.y);                      // daylight reaches a little way down
 vec3 c=uSoil*(.35+1.5*fbm(w*.13+4.))*(env(n,1.)*mix(.34,.62,open)+uSunColor*clamp(dot(n,uSun),0.,1.)*.12)*mix(1.15,.42,mid);
 c*=mix(.35,1.,smoothstep(-.02,.06,g.y+.045));                        // the roof hangs in shadow, the floor catches the light
 o=vec4(tone(c)*a,a);
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const art = new URL("./art/", import.meta.url);
  const V = "?v=dig";
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name;
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  }
  const P = {
    sprite: program(QUAD_VS, SPRITE_FS), soft: program(QUAD_VS, SOFT_FS), drop: program(QUAD_VS, DROP_FS),
    worm: program(WORM_VS, WORM_FS), face: program(QUAD_VS, FACE_FS),
    stamp: program(STAMP_VS, STAMP_FS), dug: program(QUAD_VS, DUG_FS),
  };
  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // the same quad once per stamp, for the tunnels
  const STAMPS = 4096, stampVao = gl.createVertexArray(), stampBuf = gl.createBuffer(), stamps = new Float32Array(STAMPS * 3);
  gl.bindVertexArray(stampVao);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, stampBuf);
  gl.bufferData(gl.ARRAY_BUFFER, stamps.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(1, 1);
  const mask = { tex: gl.createTexture(), fbo: gl.createFramebuffer(), w: 0, h: 0 };
  // worm mesh: rings of points along the body, only the half facing us
  const RINGS = 150, AROUND = 15, STRIDE = 12;
  const verts = new Float32Array(RINGS * AROUND * STRIDE), index = [];
  for (let i = RINGS - 2; i >= 0; i--) // tail first, so the head lies on top
    for (let j = 0; j < AROUND - 1; j++) {
      const a = i * AROUND + j;
      index.push(a, a + 1, a + AROUND, a + 1, a + AROUND + 1, a + AROUND);
    }
  const wormVao = gl.createVertexArray(), wormBuf = gl.createBuffer();
  gl.bindVertexArray(wormVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, wormBuf);
  gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
  [[2, 0], [3, 2], [3, 5], [4, 8]].forEach(([n, off], k) => {
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, n, gl.FLOAT, false, STRIDE * 4, off * 4);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  async function texture(name, { mip = false, repeat = false, raw = false, half = false } = {}) {
    const r = await fetch(new URL(name + V, art));
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const blob = await r.blob();
    let bmp = await createImageBitmap(blob, { premultiplyAlpha: raw ? "none" : "premultiply", colorSpaceConversion: "none" });
    if (half) {
      const small = await createImageBitmap(bmp, { resizeWidth: bmp.width >> 1, resizeHeight: bmp.height >> 1, resizeQuality: "high", premultiplyAlpha: "premultiply" });
      bmp.close();
      bmp = small;
    }
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !raw);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bmp.close();
    return t;
  }

  let sprites, tilesMeta, scene = null, W = 1280, look = LOOK.pine, time = 0;
  const tex = {};
  const json = async (n) => (await fetch(new URL(n + V, art))).json();
  async function loadCommon(progress = () => {}) {
    [sprites, tilesMeta] = await Promise.all([json("sprites.json"), json("tiles.json")]);
    let n = 0;
    const names = Object.keys(sprites);
    await Promise.all(names.map(async (k) => { tex[k] = await texture(k + ".webp", { mip: true }); progress(++n / names.length); }));
  }
  async function loadLevel(index, level, terrain, progress = () => {}) {
    if (scene?.index === index) return;
    if (scene) for (const t of scene.all) gl.deleteTexture(t);
    scene = null;
    const count = Math.ceil(level.length / TILE), next = { index, all: [], main: [], front: [], count };
    const half = Math.min(screen.height, screen.width) * (devicePixelRatio || 1) < 1000;
    let n = 0;
    const total = count * 2 + 2;
    const add = async (name, opt, put) => {
      const t = await texture(name, opt);
      next.all.push(t);
      put(t);
      progress(++n / total);
    };
    const jobs = [
      () => add(`far-${index}.jpg`, { repeat: true }, (t) => (next.far = t)),
      () => add(`light-${index}.png`, { raw: true, repeat: true }, (t) => (next.light = t)),
    ];
    for (let i = 0; i < count; i++)
      for (const k of ["main", "front"]) jobs.push(() => add(`${k}-${index}-${i}.webp`, { half }, (t) => (next[k][i] = t)));
    await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await jobs.shift()(); }));
    next.ground = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, next.ground);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, terrain.h.length, 1, 0, gl.RED, gl.FLOAT, new Float32Array(terrain.h));
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    next.all.push(next.ground);
    next.meta = tilesMeta[index];
    scene = next;
  }

  // ---------- small drawing helpers ----------
  let current = null;
  function use(p) {
    if (current === p) return p.u;
    current = p;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.uView, W, VIEW_H);
    if (p.u.uEnv) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, scene.light);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(p.u.uEnv, 1);
      gl.uniform3fv(p.u.uSun, look.sun);
      gl.uniform3fv(p.u.uSunColor, look.sunColor);
      gl.uniform1f(p.u.uExpo, look.expo);
    }
    return p.u;
  }
  function quad(u, x, y, w, h, ax, ay, rot, uv) {
    gl.uniform4f(u.uRect, x, y, w, h);
    gl.uniform4f(u.uRot, Math.cos(rot), Math.sin(rot), ax, ay);
    if (u.uUv) gl.uniform4f(u.uUv, ...uv);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const FULL = [0, 0, 1, 1];
  function image(t, x, y, w, h, { ax = 0, ay = 0, rot = 0, uv = FULL, tint = [1, 1, 1], alpha = 1, add = 0 } = {}) {
    const u = use(P.sprite);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform4f(u.uTint, tint[0], tint[1], tint[2], alpha);
    gl.uniform1f(u.uAdd, add);
    quad(u, x, y, w, h, ax, ay, rot, uv);
  }
  function soft(kind, x, y, w, h, c, alpha, { ax = 0.5, ay = 0.5, rot = 0 } = {}) {
    const u = use(P.soft);
    gl.uniform1f(u.uKind, kind);
    gl.uniform1f(u.uT, time);
    gl.uniform4f(u.uTint, c[0], c[1], c[2], alpha);
    quad(u, x, y, w, h, ax, ay, rot, FULL);
  }
  let cam = { x: 0, y: 0 };
  function sprite(name, frame, x, y, { flip = false, rot = 0, sx = 1, sy = 1, alpha = 1, tint = look.tint, centre = false } = {}) {
    const [n, w, h, ax, ay] = sprites[name];
    const px = x - cam.x, py = y - cam.y;
    if (px < -w * sx * 1.5 || px > W + w * sx * 1.5) return;
    const f = ((frame % n) + n) % n, e = 0.5 / (w * 2 * n), uv = [f / n + e, 0, (f + 1) / n - e, 1];
    if (flip) [uv[0], uv[2]] = [uv[2], uv[0]];
    image(tex[name], px, py, w * sx, h * sy, { ax: centre ? 0.5 : flip ? 1 - ax / w : ax / w, ay: centre ? 0.5 : ay / h, rot, uv, alpha, tint });
  }
  const shadow = (x, y, w, h, a) => soft(0, x - cam.x, y - cam.y, w, h, [0.02, 0.012, 0.008], a);

  // ---------- tunnels ----------
  /** Stamp what has been dug in view into the mask. Returns how many stamps that took. */
  function stampTunnels(g) {
    let n = 0;
    const a = g.dug;
    for (let i = 0; i < a.length && n < STAMPS; i += 3) {
      if (a[i] < cam.x - 70 || a[i] > cam.x + W + 70 || a[i + 1] < cam.y - 70 || a[i + 1] > cam.y + VIEW_H + 70) continue;
      stamps[n * 3] = a[i]; stamps[n * 3 + 1] = a[i + 1]; stamps[n * 3 + 2] = a[i + 2];
      n++;
    }
    if (!n) return 0;
    const w = Math.max(2, canvas.width >> 1), h = Math.max(2, canvas.height >> 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mask.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mask.fbo);
    if (mask.w !== w || mask.h !== h) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mask.tex, 0);
      mask.w = w; mask.h = h;
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const u = use(P.stamp);
    gl.uniform2f(u.uCam, cam.x, cam.y);
    gl.bindVertexArray(stampVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, stampBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, stamps, 0, n * 3);
    gl.blendEquation(gl.MAX);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.blendEquation(gl.FUNC_ADD);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(quadVao);
    return n;
  }
  function drawTunnels(g) {
    const u = use(P.dug);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, scene.ground);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mask.tex);
    gl.uniform1i(u.uTex, 0);
    gl.uniform1i(u.uGround, 2);
    gl.uniform1f(u.uStep, g.terrain.step);
    gl.uniform2f(u.uCam, cam.x, cam.y);
    gl.uniform3fv(u.uSoil, look.soil);
    quad(u, 0, 0, W, VIEW_H, 0, 0, 0, FULL);
  }

  // ---------- the worm ----------
  const px = new Float32Array(NODES + 2), py = new Float32Array(NODES + 2);
  function spline(arr, f) {
    const i = Math.min(NODES - 2, Math.floor(f)), t = f - i;
    const a = arr[Math.max(0, i - 1)], b = arr[i], c = arr[i + 1], d = arr[Math.min(NODES - 1, i + 2)];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  }
  function worm(g, mood) {
    const w = g.worm, n = w.nodes;
    const raise = mood.raise;
    for (let i = 0; i < NODES; i++) {
      px[i] = n[i].x + w.face * raise * 2.2 * Math.max(0, 1 - i / 3) * -0.35;
      py[i] = n[i].y + raise * Math.max(0, 1 - i / 4.5) ** 1.5 * 16;
    }
    let o = 0, side = w.face, headSide = w.face;
    for (let r = 0; r < RINGS; r++) {
      const f = r / (RINGS - 1), s = f * (NODES - 1);
      const x = spline(px, s), y = spline(py, s);
      const x2 = spline(px, Math.min(NODES - 1.001, s + 0.12)), y2 = spline(py, Math.min(NODES - 1.001, s + 0.12));
      const x1 = spline(px, Math.max(0, s - 0.12)), y1 = spline(py, Math.max(0, s - 0.12));
      let tx = x1 - x2, ty = y1 - y2;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      // flesh keeps its volume: where it is stretched it is thin
      const stretch = clamp(tl / (0.24 * GAP), 0.6, 1.5);
      const endN = Math.min(1, f / 0.028), endT = Math.min(1, (1 - f) / 0.03);
      const cap = Math.sqrt(1 - (1 - endN) ** 2) * Math.sqrt(1 - (1 - endT) ** 2);
      const rad = R * bodyRadius(f) * (1 / Math.sqrt(stretch)) * cap * mood.puff * (f < 0.12 ? 1 + 0.14 * Math.sin((f / 0.12) * Math.PI) : 1);
      const tilt = (1 - endN) * 0.95 - (1 - endT) * 0.95;
      // His back stays uppermost, even along a body still doubled over from a turn.
      if (Math.abs(tx) > 0.3) side = Math.sign(tx);
      if (r === 6) headSide = side;
      const nx = -ty * side, ny = tx * side;
      for (let j = 0; j < AROUND; j++) {
        const a = (j / (AROUND - 1) - 0.5) * Math.PI, c = Math.sin(a), z = Math.cos(a);
        const k = Math.sqrt(1 - tilt * tilt);
        verts[o++] = x + nx * c * rad; verts[o++] = y + ny * c * rad;
        verts[o++] = nx * c * k + tx * tilt; verts[o++] = ny * c * k + ty * tilt; verts[o++] = z * k;
        verts[o++] = tx; verts[o++] = ty; verts[o++] = 0;
        verts[o++] = f * (NODES - 1) * GAP; verts[o++] = a; verts[o++] = f; verts[o++] = clamp(stretch - 0.5, 0, 1);
      }
    }
    const u = use(P.worm);
    gl.bindVertexArray(wormVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, wormBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    const dim = mix(1, 0.62, w.burrow);
    gl.uniform1f(u.uDim, dim);
    gl.uniform2f(u.uCam, cam.x, cam.y);
    gl.uniform1f(u.uFlash, mood.flash);
    gl.uniform1f(u.uAnger, mood.anger);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(quadVao);
    // the face rides on the head's own direction
    {
      const s = 1.15, hx = spline(px, s), hy = spline(py, s), ang = Math.atan2(py[0] - py[2], px[0] - px[2]);
      const f = use(P.face);
      gl.uniform4f(f.uFace, mood.lid, mood.brow, mood.mouth, mood.open);
      gl.uniform4f(f.uGaze, mood.gx, mood.gy, mood.blink, 0);
      gl.uniform1f(f.uDim, dim);
      gl.uniform1f(f.uFlip, headSide);
      gl.uniform1f(f.uAnger, mood.anger);
      gl.uniform1f(f.uFlash, mood.flash);
      quad(f, hx - cam.x, hy - cam.y, (64 / 15) * R * mood.puff, (64 / 15) * R * mood.puff, 0.5, 0.5, ang, FULL);
    }
  }

  // ---------- one frame ----------
  function draw(g, view) {
    if (!scene) { gl.clearColor(0.03, 0.025, 0.02, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    current = null;
    W = view.w;
    cam = view.cam;
    time = view.time;
    look = LOOK[g.level.theme];
    const z = view.zoom ?? 1, cw = canvas.width, ch = canvas.height;
    const dug = stampTunnels(g);
    gl.viewport(-cw * (z - 1) * (view.zx ?? 0.5), -ch * (z - 1) * (view.zy ?? 0.5), cw * z, ch * z);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(quadVao);
    const t = g.terrain;
    // the photographed forest, far off and out of focus
    const farW = 5898, off = (cam.x * 0.2) / farW;
    image(scene.far, 0, -130 - cam.y * 0.35, W, 900, { uv: [off, 0, off + W / farW, 1] });
    soft(4, W / 2, 0, W, 470 - cam.y, look.haze, look.haze[3] * 2.6, { ay: 0 });
    if (g.level.theme === "rain") rainSheet(0.5, 0.16, 46);
    const layer = (kind) => {
      const a = Math.max(0, Math.floor(cam.x / TILE)), b = Math.min(scene.count - 1, Math.floor((cam.x + W) / TILE));
      for (let i = a; i <= b; i++) {
        const [y, h] = scene.meta[kind][i];
        image(scene[kind][i], i * TILE - cam.x, (y / TILE_H) * TILE_H - cam.y, TILE, h);
      }
    };
    layer("main");
    const sun = look.beams > 0 ? 1 : 0.6;
    for (const [x, y] of t.bouncers) {
      shadow(x + 6, y, 130, 26, 0.55 * sun);
      sprite("bouncer", 0, x, y);
    }
    if (dug) drawTunnels(g);
    const deep = look.tint.map((v) => v * 0.6);
    g.stones.forEach((q, i) => {
      if (q.x < cam.x - 90 || q.x > cam.x + W + 90) return;
      shadow(q.x, q.y - 4, q.r * 3.1, q.r * 3, 0.95);
      sprite("stone", i, q.x, q.y, { sx: q.r / 50, sy: q.r / 50, tint: deep, centre: true });
    });
    for (const h of g.holes) {
      const k = Math.min(1, (g.time - h.t) * 6);
      sprite("mound", 0, h.x, h.y - 5, { sx: 0.62 * k, sy: 0.55 * k, rot: Math.atan2(groundAt(t, h.x + 25) - groundAt(t, h.x - 25), 50) });
    }
    for (const c of g.casts) {
      const k = Math.min(1, (g.time - c.t) * 4);
      shadow(c.x - 26, c.y, 90, 18, 0.5 * sun);
      sprite("cast", 0, c.x - 26, c.y, { sx: k, sy: k * (1 + 0.3 * Math.sin(k * Math.PI)) });
    }
    for (const b of g.berries) if (!b.got && b.buried) { shadow(b.x, b.y, 64, 64, 0.75); sprite("berry", 0, b.x, b.y - 17, { rot: Math.sin(b.x) * 0.6 }); }
    for (const b of g.berries) if (!b.got && !b.buried) sprite("berry", 0, b.x, b.y - 17 + Math.sin(time * 2.2 + b.x * 0.02) * 3, { rot: Math.sin(time * 1.4 + b.x) * 0.1 });
    for (const a of g.acorns)
      if (!a.got) {
        shadow(a.x, a.y, 120, 120, 0.8);
        soft(0, a.x - cam.x, a.y - cam.y, 150, 150, [1, 0.8, 0.4], 0.16 + 0.06 * Math.sin(time * 3));
        sprite("acorn", 0, a.x - 6, a.y - 30, { rot: 0.35 });
      }
    for (const e of g.ents) {
      if (e.state === "gone") { if (e.t < 3) sprite("ant", 2, e.x, e.y + 26, { flip: e.dir < 0, rot: e.spin * e.t, centre: true }); continue; }
      const slope = Math.atan2(groundAt(t, e.x + 18) - groundAt(t, e.x - 18), 36);
      const big = e.kind === "beetle" ? 118 : 88, lift = e.y - groundAt(t, e.x);
      shadow(e.x, e.y - lift + 3, big, 20, 0.62 * sun * clamp(1 - lift / 120, 0, 1));
      if (e.state === "flipped") sprite("flipped", Math.floor(e.t * (e.t < 4 ? 16 : 7)), e.x, e.y - 2, { flip: e.dir < 0, rot: slope });
      else sprite(e.kind, Math.floor((e.walked / (e.kind === "ant" ? 26 : 30)) * 8), e.x, e.y - 1, { flip: e.dir < 0, rot: slope });
    }
    // soft contact shadow under the body
    const w = g.worm;
    for (let i = 0; i < NODES; i += 2) {
      const p = w.nodes[i], y = crawlAt(t, p.x), h = p.y - y - R;
      if (h > -10) shadow(p.x + 3, y + 1, 62 + h * 0.2, 20, 0.36 * clamp(1 - h / 190, 0, 1) * sun);
    }
    if (view.mood) worm(g, view.mood);
    const m = g.mole;
    if (m.phase === "charge") {
      shadow(m.x + m.dir * 20, m.y - 6, 330, 190, 0.8);
      sprite("mole", Math.floor(m.walked / 22), m.x, m.y + Math.sin(m.walked * 0.06) * 3, { flip: m.dir < 0, rot: Math.sin(m.walked * 0.05) * 0.04, tint: look.tint.map((v) => v * 0.82), centre: true });
    }
    layer("front");
    for (const d of g.drops) { const u = use(P.drop); quad(u, d.x - cam.x, d.y - cam.y, d.r * 1.7, d.r * 2.5, 0.5, 0.5, 0, FULL); }
    for (const p of view.particles) {
      const a = clamp(p.life / p.fade, 0, 1) * (p.alpha ?? 1);
      if (p.kind === "clod") sprite("clod", p.f, p.x, p.y, { sx: p.s, sy: p.s, rot: p.r, alpha: a, centre: true });
      else if (p.kind === "leaf") sprite("leaf", p.f, p.x, p.y, { sx: p.s * Math.cos(p.age * p.flut), sy: p.s, rot: p.r, alpha: a, centre: true });
      else if (p.kind === "water") { const u = use(P.drop); quad(u, p.x - cam.x, p.y - cam.y, p.s * 9 * a, p.s * 11 * a, 0.5, 0.5, 0, FULL); }
      else if (p.kind === "ring") soft(1, p.x - cam.x, p.y - cam.y, p.s * 2 * p.age, p.s * 2 * p.age * p.flat, p.c, a);
      else soft(0, p.x - cam.x, p.y - cam.y, p.s * (1 + p.age * p.grow), p.s * (1 + p.age * p.grow) * (p.flat ?? 1), p.c, a);
    }
    robin(g, sun);
    if (g.level.theme === "rain") rainSheet(1.25, 0.34, 34);
    if (look.beams) { soft(3, W / 2, VIEW_H / 2, W, VIEW_H, look.haze, look.beams * (0.8 + 0.2 * Math.sin(time * 0.3))); motes(); }
    soft(2, W / 2, VIEW_H / 2, W, VIEW_H, [0.02, 0.012, 0.01], 1);
    if (view.fade > 0) soft(4, W / 2, 0, W * 4, VIEW_H * 60, [0.012, 0.009, 0.007], view.fade, { ay: 0 });
  }
  function robin(g, sun) {
    const r = g.robin;
    if (r.phase === "away") return;
    const u = r.phase === "warn" ? r.t / ROBIN.warn : 1;
    const y0 = r.y;
    // the shadow gathers before the beak arrives
    shadow(r.x, y0 + 2, mix(420, 170, u), mix(90, 40, u), (r.phase === "leave" ? 0.8 * (1 - r.t / ROBIN.leave) : 0.25 + 0.6 * u) * (sun > 0.9 ? 1 : 0.85));
    let lift = 760, frame = 0, rot = 0;
    if (r.phase === "warn") lift = 900 - Math.max(0, u - 0.55) * 420 + Math.sin(r.t * 9) * 8;
    else if (r.phase === "strike") lift = 640 * (1 - (r.t / ROBIN.strike) ** 2);
    else if (r.phase === "stuck") { lift = -16 + Math.sin(r.t * 34) * 3 * (r.t > 0.2 ? 1 : 0); rot = Math.sin(r.t * 17) * 0.025; }
    else { lift = -16 + 900 * (r.t / ROBIN.leave) ** 1.6; frame = 1; }
    sprite("robin", frame, r.x, y0 + lift, { rot });
  }
  function rainSheet(par, alpha, n) {
    for (let i = 0; i < n; i++) {
      const h = (Math.sin(i * 78.2) * 43758.5) % 1, k = Math.abs(h), len = 70 + 90 * k;
      const x = (((k * 7919 + i * 131 - cam.x * par) % (W + 200)) + W + 200) % (W + 200) - 100;
      const y = VIEW_H + 150 - ((time * (1300 + 500 * k) * (0.6 + par * 0.35) + i * 173) % (VIEW_H + 320));
      soft(5, x, y, 2.4 * par + 0.8, len * (0.6 + par * 0.4), [0.85, 0.9, 0.95], alpha, { rot: -0.06 });
    }
  }
  function motes() {
    for (let i = 0; i < 34; i++) {
      const k = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1, j = Math.abs(Math.sin(i * 78.233) * 12543.1) % 1;
      const x = (((k * 3000 + time * (6 + 10 * j) - cam.x * (0.5 + j * 0.7)) % (W + 60)) + W + 60) % (W + 60) - 30;
      const y = ((j * 900 + time * (4 + 8 * k) + Math.sin(time * 0.6 + i) * 20) % VIEW_H);
      const s = 5 + 13 * j * j;
      soft(0, x, y, s, s, [1, 0.93, 0.72], (0.3 + 0.35 * Math.sin(time * 1.3 + i * 2)) * 0.75);
    }
  }
  return { gl, loadCommon, loadLevel, draw };
}
