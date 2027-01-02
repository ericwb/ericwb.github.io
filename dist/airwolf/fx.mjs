// Smoke, fire, sparks, dust and water spray in two batched particle systems.
import * as THREE from './vendor/three.module.js';
import * as tex from './textures.mjs?v=theater';
const R=(a,b)=>a+Math.random()*(b-a);
function system(scene,max,additive){
  const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);
  const a=new Float32Array(max*4),b=new Float32Array(max*4),c=new Float32Array(max*4);
  const A=[['iA',a],['iB',b],['iC',c]].map(([k,v])=>{const t=new THREE.InstancedBufferAttribute(v,4).setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,t);return t;});
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
    uniforms:{map:{value:tex.puff()},sun:{value:new THREE.Vector3(0,1,0)},light:{value:new THREE.Color(1,1,1)},sky:{value:new THREE.Color(.4,.4,.5)}},
    vertexShader:`attribute vec4 iA,iB,iC;varying vec2 v;varying vec4 c;varying float hot,ang;
      void main(){v=uv;c=vec4(iB.rgb,iC.w);hot=iB.a;ang=iC.x;vec4 p=viewMatrix*vec4(iA.xyz,1.);vec2 q=position.xy;
      if(iC.y>0.){vec3 d=(viewMatrix*vec4(iC.x,iC.y-2.,iC.z,0.)).xyz;vec2 u=normalize(d.xy+1e-5);float l=max(length(d),.001);p.xyz+=d*q.y+vec3(-u.y,u.x,0.)*q.x*iA.w;}
      else{float s=sin(ang),k=cos(ang);p.xy+=mat2(k,s,-s,k)*q*iA.w;p.xyz*=1.-iA.w*.45/max(1.,-p.z);}
      gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform sampler2D map;uniform vec3 sun,light,sky;varying vec2 v;varying vec4 c;varying float hot,ang;
      void main(){${additive?`
        if(hot<0.){float w=smoothstep(.5,.05,abs(v.x-.5))*smoothstep(0.,.25,v.y)*smoothstep(1.,.8,v.y);gl_FragColor=vec4(c.rgb*w*c.a,1.);return;}
        vec4 t=texture2D(map,v);float e=t.a*smoothstep(.1,.7,t.b+.15);gl_FragColor=vec4(c.rgb*mix(e,t.a*t.a,hot)*c.a,1.);`:`
        vec4 t=texture2D(map,v);vec2 n=t.xy*2.-1.;float s=sin(ang),k=cos(ang);n=mat2(k,s,-s,k)*n;vec3 N=normalize(vec3(n,.55));
        vec3 l=sky+light*(.18+.82*max(0.,dot(N,sun)));gl_FragColor=vec4(c.rgb*l*(.7+.5*t.b),t.a*c.a);`}
        ${additive?'':'if(gl_FragColor.a<.004)discard;'}}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=additive?6:5;scene.add(mesh);
  const live=[];
  return {m,live,add(p){if(live.length>=max)live.shift();live.push(p);},
    step(dt,eye){
      for(let i=live.length-1;i>=0;i--){const p=live[i];p.t+=dt;if(p.t>=p.life){live.splice(i,1);continue;}
        const k=Math.exp(-dt*p.drag);p.vx*=k;p.vy=p.vy*k-p.g*dt;p.vz*=k;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.r+=p.spin*dt;
        if(p.floor!==undefined&&p.y<p.floor&&p.vy<0){p.y=p.floor;p.vy*=-.35;p.vx*=.6;p.vz*=.6;}}
      if(!additive)for(const p of live)p.d=(p.x-eye.x)**2+(p.y-eye.y)**2+(p.z-eye.z)**2;
      if(!additive)live.sort((p,q)=>q.d-p.d);
      live.forEach((p,i)=>{const t=p.t/p.life,s=p.s0+(p.s1-p.s0)*(1-(1-t)**2),f=Math.min(1,t/(p.in||.02))*(1-t)**(p.fade||1);
        a.set([p.x,p.y,p.z,p.streak?p.s0:s],i*4);b.set([p.c[0],p.c[1],p.c[2],p.streak?-1:p.hot||0],i*4);
        if(p.streak)c.set([p.vx*p.streak,Math.max(.001,p.vy*p.streak+2),p.vz*p.streak,p.a*f],i*4);else c.set([p.r,-1,0,p.a*f],i*4);});
      g.instanceCount=live.length;for(const t of A){t.clearUpdateRanges();t.addUpdateRange(0,live.length*4);t.needsUpdate=true;}
    }};
}
export function createFx(scene,height){
  const dark=system(scene,1500,false),bright=system(scene,900,true);
  const P=(sys,o)=>sys.add({t:0,vx:0,vy:0,vz:0,drag:0,g:0,r:Math.random()*6.28,spin:R(-.6,.6),a:1,...o});
  const lights=Array.from({length:3},()=>{const l=new THREE.PointLight(0xff9040,0,38,1.7);scene.add(l);return l;});let turn=0;
  const flash=(x,y,z,power)=>{const l=lights[turn++%3];l.position.set(x,y+2,z);l.intensity=l.userData.p=power;};
  const smoke=(x,y,z,s,life,shade,a=.6,rise=2)=>P(dark,{x,y,z,vx:R(-.6,.6)+.5,vy:rise*R(.7,1.3),vz:R(-.6,.6),drag:.5,s0:s*.5,s1:s*2.1,life,c:[shade,shade*.96,shade*.92],a,in:.12,fade:1.3});
  const fire=(x,y,z,s,life=.5)=>P(bright,{x:x+R(-.3,.3)*s,y,z:z+R(-.3,.3)*s,vx:R(-.5,.5),vy:R(1.5,4),vz:R(-.5,.5),drag:1,s0:s,s1:s*.5,life:life*R(.7,1.3),c:[5.5,R(1.3,2.3),.28],a:.6,in:.15});
  const sparks=(x,y,z,n,v)=>{for(let i=0;i<n;i++){const a=R(0,6.28),u=R(.1,1);P(bright,{x,y,z,vx:Math.cos(a)*v*(1-u*.5),vy:v*u,vz:Math.sin(a)*v*(1-u*.5),drag:.8,g:13,streak:.045,s0:.09,s1:.09,life:R(.25,.9),c:[9,4.6,1.4],a:1,floor:height(x,z)});}};
  const dust=(x,y,z,n,c,v=5)=>{for(let i=0;i<n;i++){const a=R(0,6.28);P(dark,{x,y:y+.2,z,vx:Math.cos(a)*v*R(.3,1),vy:R(.5,2.2)*v*.28,vz:Math.sin(a)*v*R(.3,1),drag:1.7,s0:.8,s1:R(2.4,4.6),life:R(.8,1.9),c,a:.42,in:.08,fade:1.4});}};
  const spray=(x,y,z,n,v)=>{for(let i=0;i<n;i++){const a=R(0,6.28),s=R(0,.35);P(dark,{x,y,z,vx:Math.cos(a)*v*s,vy:v*R(.5,1.1),vz:Math.sin(a)*v*s,drag:.5,g:12,s0:.35,s1:R(.9,1.7),life:R(.5,1),c:[.85,.92,.94],a:.6});}};
  function boom(x,y,z,k=1){
    flash(x,y,z,900*k);
    P(bright,{x,y:y+.4*k,z,s0:7*k,s1:10*k,life:.13,c:[9,7,4],hot:1,a:.8});
    for(let i=0;i<13*Math.sqrt(k);i++){const a=R(0,6.28),u=R(0,1),v=R(2,8)*Math.sqrt(k);P(bright,{x,y:y+.4,z,vx:Math.cos(a)*v*(1-u*.6),vy:v*u*1.1,vz:Math.sin(a)*v*(1-u*.6),drag:3,s0:R(1.2,2.2)*k**.7,s1:R(2.6,4)*k**.7,life:R(.35,.8),c:[6,R(1.4,2.6),.3],a:.75,in:.03,fade:1.2});}
    for(let i=0;i<12*Math.sqrt(k);i++){const a=R(0,6.28),v=R(1,5)*Math.sqrt(k),s=R(.05,.16);P(dark,{x,y:y+.6,z,vx:Math.cos(a)*v+.5,vy:R(1.5,6)*Math.sqrt(k),vz:Math.sin(a)*v,drag:1.5,s0:1.4*k**.6,s1:R(4,7)*k**.6,life:R(1.3,3.2),c:[s,s*.95,s*.9],a:.72,in:.14,fade:1.4});}
    sparks(x,y+.5,z,18*k**.5,15);
    for(let i=0;i<9*k**.5;i++){const a=R(0,6.28),v=R(4,12);P(dark,{x,y:y+.5,z,vx:Math.cos(a)*v,vy:R(6,13),vz:Math.sin(a)*v,drag:.2,g:20,s0:.35,s1:.3,life:R(.8,1.5),c:[.05,.045,.04],a:1,spin:9,fade:.2,floor:height(x,z)});}
    dust(x,y,z,8*k**.5,[.5,.44,.36],9*k**.5);
  }
  return {dark,bright,smoke,fire,sparks,dust,spray,boom,flash,
    puffAt:(o)=>P(dark,o),glow:(x,y,z,s,c,life=.06,a=1)=>P(bright,{x,y,z,s0:s,s1:s,life,c,hot:1,a}),
    step(dt,eye){for(const l of lights){l.userData.p=(l.userData.p||0)*Math.exp(-dt*9);l.intensity=l.userData.p<1?0:l.userData.p;}dark.step(dt,eye);bright.step(dt,eye);},
    clear(){dark.live.length=bright.live.length=0;}};
}
