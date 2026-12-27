// All GLSL for Dead of Night.
export const MAX_LIGHTS = 32;
const H = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
`;
const LIGHTS = `
uniform int uN; uniform vec4 uL[${MAX_LIGHTS}]; uniform vec3 uC[${MAX_LIGHTS}];
uniform vec4 uSpot[2]; uniform vec3 uAim[2]; uniform mat4 uSpotVP[2]; uniform vec3 uTorch;
uniform mat4 uMoonVP; uniform vec3 uMoon, uMoonC, uSky, uGroundC;
uniform sampler2DShadow uS0, uS1, uSM;
float pcf(sampler2DShadow m, vec3 c, float r){float s=0.;for(int i=0;i<9;i++)s+=texture(m,c+vec3(float(i%3)-1.,float(i/3)-1.,0.)*vec3(r,r,0.));return s/9.;}
float torchShadow(int i, vec3 P){vec4 q=uSpotVP[i]*vec4(P,1.);if(q.w<=0.)return 0.;vec3 c=q.xyz/q.w*.5+.5;c.z-=.0006;return i==0?pcf(uS0,c,1./1024.):pcf(uS1,c,1./1024.);}
// Beam strength at P: a hot centre, a soft spill, and nothing behind the hand holding it.
float torch(int i, vec3 P){vec3 d=P-uSpot[i].xyz;float l=length(d);float c=dot(d/l,uAim[i]);float cone=smoothstep(.80,.97,c)*.8+smoothstep(.93,1.,c)*.7;return uSpot[i].w*cone/(1.+l*l*.018)*smoothstep(27.,14.,l)*mix(.22,1.,smoothstep(.5,6.5,l));}
`;
export const MAIN_VS = H + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aT; layout(location=3) in vec3 aS;
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; layout(location=7) in vec4 iC; layout(location=8) in vec4 iX;
uniform mat4 uVP;
out vec3 P,N,Lp; flat out vec4 X; flat out float seed; out vec3 alb; out vec3 srf;
void main(){
  P=vec3(dot(i0,vec4(aP,1.)),dot(i1,vec4(aP,1.)),dot(i2,vec4(aP,1.)));
  vec3 c0=vec3(i0.x,i1.x,i2.x),c1=vec3(i0.y,i1.y,i2.y),c2=vec3(i0.z,i1.z,i2.z);
  N=c0*aN.x/dot(c0,c0)+c1*aN.y/dot(c1,c1)+c2*aN.z/dot(c2,c2);
  Lp=aP; X=iX; seed=iC.w; alb=mix(aT.rgb,aT.rgb*iC.rgb,aT.a); srf=vec3(aS.x,aS.y*iX.y,aS.z);
  if(aS.y>0.&&aT.a<.5) srf.y=aS.y*max(iX.y,.0);
  gl_Position=uVP*vec4(P,1.);
}`;
export const DEPTH_VS = H + `
layout(location=0) in vec3 aP; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; uniform mat4 uVP;
void main(){vec4 p=vec4(aP,1.);gl_Position=uVP*vec4(dot(i0,p),dot(i1,p),dot(i2,p),1.);}`;
export const DEPTH_FS = H + `void main(){}`;
// X.x material: 0 plain, 1 building, 2 street, 3 flesh and cloth, 4 water, 5 foliage floor
export const MAIN_FS = H + NOISE + LIGHTS + `
in vec3 P,N,Lp; flat in vec4 X; flat in float seed; in vec3 alb; in vec3 srf; out vec4 o;
uniform vec3 uCam; uniform float uTime, uWet, uFlash; uniform vec2 uSize; uniform sampler2D uGround, uBlood; uniform vec4 uRing[2]; uniform vec3 uRingC[2]; uniform vec4 uFog;
void main(){
  vec3 n=normalize(N), V=normalize(uCam-P); if(dot(n,V)<0.) n=-n;
  vec3 a=alb; float rough=srf.x, metal=srf.z; vec3 glow=alb*srf.y; float spec=1.;
  int m=int(X.x+.5);
  if(m==2){
    vec2 uv=P.xy/uSize; vec4 g=texture(uGround,uv); if(g.a<.5) discard;
    a=g.rgb*g.rgb*(.72+.5*fbm(P.xy*1.7)); float grit=vn(P.xy*34.)*.5+vn(P.xy*71.)*.5; a*=.84+.32*grit;
    float h=fbm(P.xy*.23+3.), pud=smoothstep(.60-.16*uWet,.66-.1*uWet,h+.12*vn(P.xy*2.1))*uWet;
    rough=mix(.86-.34*uWet,.13,pud); a*=mix(1.,.42,max(pud,uWet*.35)); 
    n=normalize(vec3((vec2(vn(P.xy*21.),vn(P.xy*21.+9.))-.5)*.17*(1.-pud),1.));
    if(pud>.05){ vec2 q=P.xy*2.2, id=floor(q); float t=fract(uTime*1.3+hash(id)); vec2 c=fract(q)-.5-(vec2(hash(id+3.),hash(id+7.))-.5)*.5; float d=length(c); float rip=sin(38.*(d-t*.45))*smoothstep(.09,0.,abs(d-t*.45))*(1.-t); n=normalize(n+vec3(c/max(d,.01)*rip*.42*pud*uWet,0.)); }
    vec4 b=texture(uBlood,uv); float bl=smoothstep(.12,.5,b.r+(grit-.5)*.12);
    a=mix(a,vec3(.034,.0016,.0012),bl*.95); rough=mix(rough,.2,bl*.85); a*=1.-.86*smoothstep(.05,.8,b.g+(grit-.5)*.25*b.g);
    a=mix(a,vec3(.035,.055,.008),smoothstep(.15,.6,b.b)*.85);
    for(int i=0;i<2;i++) if(uRing[i].z>0.){ float d=length(P.xy-uRing[i].xy); float r=smoothstep(.055,.0,abs(d-.62)); glow+=uRingC[i]*r*.35*uRing[i].z; float k=smoothstep(.1,.02,abs(d-.78)); float ang=atan(P.y-uRing[i].y,P.x-uRing[i].x)/6.2832+.5; if(uRing[i].w>0.) glow+=vec3(1.,.8,.4)*k*step(ang,uRing[i].w)*1.6; }
  } else if(m==1){
    if(n.z>.7){ a=vec3(.045,.046,.05)*(.6+.8*fbm(P.xy*1.3)); rough=.9-.4*uWet; float tar=step(.94,fract(P.x*.25+seed*4.)); a*=1.-.4*tar; }
    else {
      float u=abs(n.x)>.5?P.y:P.x, v=P.z; vec2 br=vec2(u*3.8+floor(v*12.)*.5,v*12.); vec2 bf=fract(br);
      float mortar=1.-smoothstep(.0,.09,min(min(bf.x,1.-bf.x)*.5,min(bf.y,1.-bf.y)));
      vec3 base=mix(vec3(.16,.075,.05),vec3(.13,.125,.12),step(.45,seed)); base=mix(base,vec3(.17,.135,.095),step(.8,seed));
      a=base*(.65+.6*hash(floor(br)))*(.55+.8*fbm(P.xz*.6+P.yy*.6)); a=mix(a,vec3(.08),mortar*.7); rough=.92-.25*uWet;
      if(v<3.1){
        float cell=u/3.4+seed*7., id=floor(cell), f=fract(cell); float k=hash(vec2(id,floor(seed*97.)));
        float in1=step(.07,f)*step(f,.93)*step(v,2.65);
        if(k<.42){ float sl=fract(v*7.); a=mix(a,vec3(.10,.105,.11)*(.55+.6*sl),in1); rough=mix(rough,.5,in1); metal=in1*.6; n=normalize(n+vec3(0.,0.,(sl-.5)*.7*in1)); float gr=smoothstep(.55,.62,fbm(vec2(u*1.7,v*2.+seed*50.))); a=mix(a,mix(vec3(.3,.04,.12),vec3(.03,.16,.24),hash(vec2(id,2.))),gr*in1*.6*step(k,.25)); }
        else if(k<.78){ float gl=in1*step(.35,v); float fr=step(.965,fract(f*3.+.1)); a=mix(a,vec3(.012,.016,.02),gl*(1.-fr)); rough=mix(rough,.08,gl*(1.-fr)); glow+=gl*(1.-fr)*(k>.7?vec3(.5,.3,.1)*(.14+.12*fbm(vec2(u*2.,v*2.))):vec3(0.)); }
        else { float bd=in1*step(.2,f)*step(f,.8); float pl=fract(v*3.6); a=mix(a,vec3(.17,.11,.06)*(.5+.6*vn(vec2(u*2.,floor(v*3.6)*7.))),bd*step(.08,pl)); }
      } else {
        vec2 c=vec2(u/2.5+seed*3.,(v-3.1)/3.1), id=floor(c), f=fract(c); float w=step(.24,f.x)*step(f.x,.76)*step(.22,f.y)*step(f.y,.76);
        float fr=w*(step(.485,f.x)*step(f.x,.515)+step(.6,f.y)*step(f.y,.63)); float sill=step(.2,f.x)*step(f.x,.8)*step(.15,f.y)*step(f.y,.22);
        a=mix(a,vec3(.015,.02,.028),w); rough=mix(rough,.1,w); a=mix(a,vec3(.13),min(1.,fr+sill));
        float k=hash(id+floor(seed*91.)); if(k<.09) glow+=w*(1.-fr)*mix(vec3(.9,.5,.18),vec3(.25,.45,.8)*(.7+.3*sin(uTime*7.+k*99.)*sin(uTime*3.1)),step(k,.025))*.5*(.5+.6*f.y);
      }
      a*=.75+.25*smoothstep(0.,1.2,v);
    }
  } else if(m==3){
    // Grime, and whatever has soaked in.
    float g=fbm(Lp.xy*3.+Lp.zz*2.3+seed*31.); a*=.6+.75*g; float s=smoothstep(.52,.6,fbm(Lp.yz*2.6+seed*77.)+X.z*.22); a=mix(a,vec3(.05,.003,.002),s*min(1.,X.z*1.5)); rough=mix(rough,.34,s); rough-=uWet*.15;
    a=mix(a,vec3(.012),X.w); glow+=X.w>0.?vec3(1.,.28,.04)*X.y*pow(vn(Lp.xz*7.+uTime*2.),4.)*1.8:vec3(0.);
  } else if(m==4){
    vec2 q=P.xy*.55; float t=uTime*.5; n=normalize(vec3(vn(q+t)-vn(q+t+vec2(.4,0.)),vn(q*1.3-t)-vn(q*1.3-t+vec2(0.,.4)),.55)); a=vec3(.004,.007,.01); rough=.16;
  } else if(m==5){ a=mix(vec3(.045,.038,.022),vec3(.03,.045,.018),fbm(P.xy*.9))*(.5+vn(P.xy*13.)); rough=.95; }
  else { a*=.78+.4*fbm(Lp.xy*2.1+Lp.zz+seed*13.); if(X.z>0.){ float r=smoothstep(.62-X.z*.5,.7-X.z*.2,fbm(Lp.xy*3.3+Lp.zz*2.+seed*9.)); a=mix(a,vec3(.035,.028,.025),r); metal*=1.-r; rough=mix(rough,.95,r); glow+=vec3(1.,.25,.03)*X.w*r*pow(vn(Lp.xy*4.+Lp.zz*3.+uTime*.6),6.)*1.6; } if(uWet>0.&&n.z>.3) rough=mix(rough,rough*.6,uWet); }
  a=max(a,vec3(0.)); rough=clamp(rough,.06,1.);
  vec3 F0=mix(vec3(.04),a,metal), dif=a*(1.-metal); float nv=max(dot(n,V),.02), r4=pow(rough,4.);
  vec3 sum=dif*mix(uGroundC,uSky,n.z*.5+.5);
  { vec3 R=reflect(-V,n); float fr=pow(1.-nv,5.); vec3 env=mix(uGroundC*.6,uSky*2.2,smoothstep(-.1,.8,R.z)); sum+=env*(F0+(1.-F0)*fr)*(1.-rough)*(1.-rough)*1.4; }
  #define LIT(L,E) { vec3 Lx=L; float nl=dot(n,Lx); if(nl>0.){ vec3 h=normalize(Lx+V); float nh=max(dot(n,h),0.), d=nh*nh*(r4-1.)+1.; float D=r4/(3.1416*d*d+1e-6); float k=(rough+1.)*(rough+1.)*.125; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); vec3 F=F0+(1.-F0)*pow(1.-max(dot(h,V),0.),5.); sum+=(dif+F*min(D*G*.25,60.))*nl*(E); } }
  { vec4 q=uMoonVP*vec4(P+n*.05,1.); vec3 c=q.xyz*.5+.5; c.z-=.0015; float s=all(lessThan(abs(q.xy),vec2(1.)))?pcf(uSM,c,1./2048.):1.; LIT(uMoon,uMoonC*s) }
  for(int i=0;i<uN;i++){ vec3 d=uL[i].xyz-P; float l2=dot(d,d), R=uL[i].w; if(l2<R*R){ float l=sqrt(l2), w=1.-l2/(R*R); LIT(d/l,uC[i]*(w*w/(1.+l2))) } }
  for(int i=0;i<2;i++) if(uSpot[i].w>0.){ float t=torch(i,P); if(t>.003){ vec3 d=normalize(uSpot[i].xyz-P); LIT(d,uTorch*t*torchShadow(i,P+n*.03)) } }
  sum+=glow+a*uFlash;
  // Haze: thin overhead, thick at the kerb.
  float dist=length(uCam-P); float f=1.-exp(-uFog.w*dist*exp(-max(P.z,0.)*.12)); sum=mix(sum,uFog.rgb,f);
  o=vec4(sum,1.);
}`;
// Torch beam and ground mist: flat sheets of air that catch the light.
export const AIR_VS = H + `layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec4 uRect; uniform float uZ; out vec3 P; void main(){P=vec3(uRect.xy+aQ*uRect.zw,uZ);gl_Position=uVP*vec4(P,1.);}`;
export const AIR_FS = H + NOISE + LIGHTS + `
in vec3 P; out vec4 o; uniform float uTime, uMist, uBeam; 
void main(){
  float n=fbm(P.xy*.32+vec2(uTime*.11,uTime*.05)+P.z), n2=fbm(P.xy*.9-vec2(uTime*.17,0.));
  vec3 s=vec3(0.); for(int i=0;i<2;i++) if(uSpot[i].w>0.){ float t=torch(i,vec3(P.xy,uSpot[i].z-.12)); if(t>.004) s+=uTorch*t*torchShadow(i,vec3(P.xy,uSpot[i].z-.12)); }
  vec3 c=s*uBeam*(.45+.9*n2);
  float a=0.;
  if(uMist>0.){ a=uMist*smoothstep(.36,.75,n*.65+n2*.4); vec3 l=uSky*.9+uMoonC*.12; for(int i=0;i<uN;i++){ vec3 d=uL[i].xyz-P; float R=uL[i].w,l2=dot(d,d); if(l2<R*R){float w=1.-l2/(R*R); l+=uC[i]*w*w/(3.+l2)*.4;} } c+=(l+s*.10)*a; }
  o=vec4(c,a);
}`;
export const PART_VS = H + LIGHTS + `
layout(location=0) in vec2 aQ; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2;
uniform mat4 uVP; uniform vec3 uR,uU; out vec2 q; out vec4 c; flat out vec2 k;
void main(){ // i0 pos,size  i1 colour,alpha  i2 kind, spin, stretch, lit
  vec2 e=aQ*2.-1.; q=e; float s=sin(i2.y),d=cos(i2.y); vec2 r=vec2(e.x*(1.+i2.z)*d-e.y*s,e.x*(1.+i2.z)*s+e.y*d);
  vec3 P=i0.xyz; if(i2.x>5.5) P+=vec3(r*i0.w,0.); else P+=(uR*r.x+uU*r.y)*i0.w;
  vec3 col=i1.rgb; if(i2.w>0.){ vec3 l=uSky+uMoonC*.4; for(int i=0;i<uN;i++){vec3 g=uL[i].xyz-i0.xyz;float R=uL[i].w,l2=dot(g,g);if(l2<R*R){float w=1.-l2/(R*R);l+=uC[i]*w*w/(2.+l2);}} for(int i=0;i<2;i++) if(uSpot[i].w>0.) l+=uTorch*torch(i,i0.xyz)*.5; col*=mix(vec3(1.),l,i2.w); }
  c=vec4(col,i1.a); k=vec2(i2.x,i0.x*7.+i0.y*3.); gl_Position=uVP*vec4(P,1.); }`;
export const PART_FS = H + NOISE + `in vec2 q; in vec4 c; flat in vec2 k; out vec4 o;
void main(){ float r=length(q); if(r>1.) discard; int t=int(k.x+.5); float a;
  if(t==0){ a=(1.-r*r)*(1.-r*r)*smoothstep(.15,.75,fbm(q*1.6+k.y*.01+5.)+.35*(1.-r)); o=vec4(c.rgb*a*c.a,a*c.a); }        // smoke
  else if(t==1){ a=pow(1.-r,1.6); o=vec4(c.rgb*a*c.a,0.); }                                                            // glow, spark
  else if(t==2){ a=smoothstep(1.,.6,r)*c.a; o=vec4(c.rgb*a,a); }                                                         // drop
  else if(t==3){ float f=fbm(q*2.2+vec2(k.y*.01,-c.a*4.)); a=smoothstep(.25,.7,f+.55*(1.-r)-.18)*(1.-r); o=vec4(c.rgb*a*c.a*2.,a*c.a*.35); } // flame
  else { a=smoothstep(.12,.0,abs(r-.86))*c.a; o=vec4(c.rgb*a,0.); } }`;                                                   // ring
export const LINE_VS = H + `layout(location=0) in vec2 aQ; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; uniform mat4 uVP; uniform vec3 uF; out vec4 c; out vec2 q;
void main(){vec3 a=i0.xyz,b=i1.xyz,d=normalize(b-a+1e-5),s=normalize(cross(d,uF)); q=vec2(aQ.x,aQ.y*2.-1.); c=i2; gl_Position=uVP*vec4(mix(a,b,aQ.x)+s*q.y*mix(i0.w,i1.w,aQ.x),1.);}`;
export const LINE_FS = H + `in vec4 c; in vec2 q; out vec4 o; void main(){float a=pow(max(1.-abs(q.y),0.),1.5); o=vec4(c.rgb*a*c.a*mix(.25,1.,clamp(q.x,0.,1.)),0.);}`;
export const RAIN_VS = H + LIGHTS + `uniform mat4 uVP; uniform vec3 uEye, uFall; uniform float uTime; uniform int uEmber; layout(location=0) in vec2 aQ; out vec4 c; out vec2 q;
float h(float n){return fract(sin(n)*43758.5453);}
void main(){ float i=float(gl_InstanceID); vec3 B=vec3(46.,34.,15.), s=vec3(h(i*1.13),h(i*2.37),h(i*3.71)); vec3 p=s*B+uFall*uTime*(.8+.4*h(i*5.1)); vec3 lo=vec3(uEye.xy-B.xy*.5,-.3); p=lo+mod(p-lo,B);
  vec3 l=uSky*1.4+uMoonC*.25; for(int k=0;k<uN;k++){vec3 g=uL[k].xyz-p;float R=uL[k].w,l2=dot(g,g);if(l2<R*R){float w=1.-l2/(R*R);l+=uC[k]*w*w/(1.5+l2);}} for(int k=0;k<2;k++) if(uSpot[k].w>0.) l+=uTorch*torch(k,p)*.6;
  q=aQ*2.-1.; vec3 P; if(uEmber==1){ p.xy+=vec2(sin(uTime*1.7+i),cos(uTime*1.3+i*2.))*.6; P=p+vec3(q.x,q.y*.8,-q.y*.4)*.028; c=vec4(vec3(3.2,.9,.12)*(.4+.6*sin(uTime*5.+i)),.8); } else { P=p+vec3(q.x*.011,0.,0.)-normalize(uFall)*(q.y*.5+.5)*.55; c=vec4(l,.34); }
  gl_Position=uVP*vec4(P,1.); }`;
export const RAIN_FS = H + `in vec4 c; in vec2 q; out vec4 o; void main(){float a=max(1.-abs(q.x),0.)*max(1.-q.y*q.y,0.); o=vec4(c.rgb*c.a*a,0.);}`;
export const SPLAT_VS = H + `layout(location=0) in vec2 aQ; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; uniform vec2 uSize; out vec2 q; flat out vec4 k; void main(){q=aQ*2.-1.;float s=sin(i0.w),c=cos(i0.w);vec2 e=q*vec2(1.+i1.w,1.);vec2 p=i0.xy+vec2(e.x*c-e.y*s,e.x*s+e.y*c)*i0.z;k=i1;gl_Position=vec4(p/uSize*2.-1.,0.,1.);}`;
export const SPLAT_FS = H + NOISE + `in vec2 q; flat in vec4 k; out vec4 o; void main(){ float r=length(q); if(r>1.) discard; float a=atan(q.y,q.x); vec2 ca=vec2(cos(a),sin(a)); float e=.34+.42*vn(ca*1.7+k.y*40.)+.22*(vn(ca*4.3+k.y*13.)-.5); float s=smoothstep(e+.1,e-.12,r); s=max(s,smoothstep(.62,.75,vn(q*9.+k.y*50.))*(1.-r)); s*=k.z; if(k.x>1.5) o=vec4(0.,0.,s,0.); else if(k.x>.5) o=vec4(0.,(1.-r)*(1.-r*.5)*k.z*(.6+.6*vn(q*5.+k.y*9.)),0.,0.); else o=vec4(s,0.,0.,0.); }`;
export const QUAD_VS = H + `layout(location=0) in vec2 aQ; out vec2 uv; void main(){uv=aQ;gl_Position=vec4(aQ*2.-1.,0.,1.);}`;
export const DOWN_FS = H + `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uCut; void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){vec2 d=vec2(float(i&1),float(i>>1))*2.-1.; vec3 c=min(texture(uT,uv+d*uPx).rgb,vec3(40.)); if(uCut>0.){float l=max(c.r,max(c.g,c.b)); c*=max(l-uCut,0.)/max(l,1e-4); c/=1.+max(c.r,max(c.g,c.b))*.08;} s+=c;} o=vec4(s*.25,1.); }`;
export const UP_FS = H + `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 s=texture(uT,uv).rgb*4.; for(int i=0;i<4;i++){vec2 d=vec2(float(i&1),float(i>>1))*2.-1.; s+=texture(uT,uv+d*uPx).rgb*2.+texture(uT,uv+vec2(d.x*float(1-(i>>1)),d.y*float(i>>1))*uPx*2.).rgb;} o=vec4(s/16.,1.); }`;
export const POST_FS = H + NOISE + `in vec2 uv; out vec4 o; uniform sampler2D uT,uB; uniform float uTime,uHurt,uFade,uExp; uniform vec3 uLift,uGain; uniform vec2 uRes;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 d=uv-.5; float r=dot(d,d); float ca=(.0012+.010*uHurt)*r*4.; vec3 c=vec3(texture(uT,uv+d*ca).r,texture(uT,uv).g,texture(uT,uv-d*ca).b);
  c=min(c,vec3(60.)); c+=texture(uB,uv).rgb*.62; c*=uExp; c*=1.-smoothstep(.10,.62,r)*.72; c=aces(c); c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.06-uHurt*.5); c=c*uGain+uLift*(1.-l); c=mix(c,c*vec3(1.1,.35,.3)+vec3(.12,0.,0.)*smoothstep(.05,.4,r),uHurt*smoothstep(.0,.5,r+.15));
  c+=(hash(uv*uRes+fract(uTime)*61.)-.5)*.035; o=vec4(c*uFade,1.); }`;
