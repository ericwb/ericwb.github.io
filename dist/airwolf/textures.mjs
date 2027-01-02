// Surface textures computed at load: seamless height fields turned into
// colour + normal maps. No image files.
import * as THREE from './vendor/three.module.js';
import { seeded, clamp, mix, smooth } from './world.mjs?v=theater';

const lattice=(period,seed)=>{const r=seeded(seed),v=new Float32Array(period*period);for(let i=0;i<v.length;i++)v[i]=r();return v;};
export function tileNoise(size,period,seed,octaves=5,gain=.5){
  const out=new Float32Array(size*size);let amp=1,total=0;
  for(let o=0;o<octaves&&period<=size;o++,period*=2,amp*=gain){
    const grid=lattice(period,seed+o*17);total+=amp;
    for(let y=0;y<size;y++){
      const v=y*period/size,j=v|0,g=v-j,t=g*g*(3-2*g),a=j*period,b=(j+1)%period*period;
      for(let x=0;x<size;x++){
        const u=x*period/size,i=u|0,f=u-i,s=f*f*(3-2*f),k=(i+1)%period;
        out[y*size+x]+=amp*mix(mix(grid[a+i],grid[a+k],s),mix(grid[b+i],grid[b+k],s),t);
      }
    }
  }
  for(let i=0;i<out.length;i++)out[i]/=total;
  return out;
}
// Cell pattern for cracked rock, gravel and dried mud.
function cells(size,count,seed){
  const r=seeded(seed),p=Array.from({length:count*count},()=>[r(),r(),r()]),near=new Float32Array(size*size),edge=new Float32Array(size*size),id=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*count/size,v=y*count/size,i=u|0,j=v|0;let a=9,b=9,who=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const q=p[(j+dy+count)%count*count+(i+dx+count)%count],d=Math.hypot(i+dx+q[0]-u,j+dy+q[1]-v);
      if(d<a){b=a;a=d;who=q[2];}else if(d<b)b=d;
    }
    const k=y*size+x;near[k]=a;edge[k]=b-a;id[k]=who;
  }
  return {near,edge,id};
}
const finish=(data,size,srgb)=>{
  const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;
};
// Colour map carries roughness variation in alpha; normal map carries height in alpha.
function surface(size,height,tint,strength){
  const color=new Uint8Array(size*size*4),normal=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=y*size+x,at=(i,j)=>height[((y+j+size)%size)*size+(x+i+size)%size];
    const c=tint(height[k],k);
    for(let n=0;n<3;n++)color[k*4+n]=clamp(c[n],0,255);
    color[k*4+3]=clamp((c[3]??1)*255,0,255);
    const dx=(at(-1,0)-at(1,0))*strength,dy=(at(0,-1)-at(0,1))*strength,l=Math.hypot(dx,dy,1);
    normal[k*4]=(dx/l*.5+.5)*255;normal[k*4+1]=(dy/l*.5+.5)*255;normal[k*4+2]=(1/l*.5+.5)*255;normal[k*4+3]=height[k]*255;
  }
  return {map:finish(color,size,true),normal:finish(normal,size,false)};
}
const ramp=(stops,t)=>{const n=stops.length-1,i=Math.min(n-1,clamp(t,0,.9999)*n|0),f=clamp(t,0,1)*n-i;return stops[i].map((v,k)=>mix(v,stops[i+1][k],f));};
const cache=new Map(),once=(key,make)=>{if(!cache.has(key))cache.set(key,make());return cache.get(key);};

export const grass=()=>once('grass',()=>{
  const n=512,a=tileNoise(n,8,3,6,.6),b=tileNoise(n,128,9,2,.7),c=tileNoise(n,5,41,4),h=new Float32Array(n*n);
  for(let i=0;i<h.length;i++)h[i]=clamp(a[i]*.45+b[i]*.6-.02,0,1);
  return surface(n,h,(v,i)=>{const t=ramp([[52,60,34],[80,90,50],[108,112,68],[142,138,96]],v*1.15-.12+(c[i]-.5)*.7);return [...t,.92];},3.4);
});
export const sand=()=>once('sand',()=>{
  const n=512,a=tileNoise(n,6,5,6,.52),b=tileNoise(n,64,23,3),g=cells(n,30,8),h=new Float32Array(n*n);
  for(let i=0;i<h.length;i++){const stone=g.id[i]>.8?smooth(.42,.1,g.near[i])*.45:0;h[i]=clamp(a[i]*.5+b[i]*.3+stone,0,1);}
  return surface(n,h,(v,i)=>{const t=ramp([[126,92,68],[172,134,102],[198,162,126],[216,186,152]],v*1.1-.05),s=g.id[i]>.8&&g.near[i]<.3?.78:1;return [t[0]*s,t[1]*s,t[2]*s*1.02,.95];},3);
});
export const rock=red=>once('rock'+red,()=>{
  const n=512,a=tileNoise(n,4,15,7,.56),g=cells(n,7,31),g2=cells(n,19,77),h=new Float32Array(n*n);
  // Bedding planes: noise squeezed vertically into strata.
  const strata=new Float32Array(n);{const s=tileNoise(n,16,61,5,.6);for(let y=0;y<n;y++)strata[y]=s[y*n+7];}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,w=strata[(y+(a[i]-.5)*46+n|0)%n];
    h[i]=clamp(a[i]*.5+w*.5-.12*smooth(.05,0,g.edge[i])-.05*smooth(.06,0,g2.edge[i])+.06,0,1);
  }
  const stops=red?[[72,46,38],[138,92,70],[178,128,98],[208,168,136]]:[[44,42,38],[92,88,80],[128,122,110],[168,162,148]];
  return surface(n,h,v=>[...ramp(stops,v*1.25-.12),.86],5.5);
});
export const gravel=()=>once('gravel',()=>{
  const n=512,a=tileNoise(n,6,35,5),g=cells(n,46,18),h=new Float32Array(n*n);
  for(let i=0;i<h.length;i++)h[i]=clamp(a[i]*.55+smooth(.6,.1,g.near[i])*.42*g.id[i],0,1);
  return surface(n,h,v=>[...ramp([[62,54,44],[112,100,84],[150,136,114],[176,164,144]],v*1.15-.05),.95],3);
});
// Shared wear for every vehicle and building: chips, streaks, panel lines.
export const wear=()=>once('wear',()=>{
  const n=512,a=tileNoise(n,5,51,6,.58),b=tileNoise(n,40,52,4,.6),h=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,line=Math.min(x%128,y%128)<2?.32:0,rivet=(Math.hypot((x%128)-9,(y%16)-8)<1.9)?-.16:0;
    h[i]=clamp(.62+(b[i]-.5)*.14-line-rivet,0,1);
  }
  return surface(n,h,(v,i)=>{const dirt=smooth(.46,.74,a[i])*.3+smooth(.56,.72,b[i])*.14,l=v<.45?.55:1,t=255*(1-dirt*.8)*l;return [t,t*(1-dirt*.1),t*(1-dirt*.24),clamp(.45+a[i]*.55,0,1)];},2.6);
});
export const concrete=()=>once('concrete',()=>{
  const n=512,a=tileNoise(n,4,71,7,.58),b=tileNoise(n,90,72,2),g=cells(n,5,73),h=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,j=Math.min(x%256,y%256)<3?.35:0;h[i]=clamp(.5+(b[i]-.5)*.2+(a[i]-.5)*.2-j-.16*smooth(.018,0,g.edge[i]),0,1);}
  return surface(n,h,(v,i)=>{const t=mix(96,178,a[i])*(v<.3?.55:1);return [t,t*.985,t*.94,.93];},2.2);
});
export const ribbed=()=>once('ribbed',()=>{
  const n=256,a=tileNoise(n,4,81,6,.6),h=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=.5+.4*Math.sin(x/n*Math.PI*2*16);
  return surface(n,h,(v,i)=>{const rust=smooth(.55,.72,a[i]),t=mix(150,205,v);return [mix(t,128,rust),mix(t,86,rust),mix(t,58,rust),.7+.3*rust];},1.6);
});
export const ripples=()=>once('ripples',()=>{
  const n=256,a=tileNoise(n,7,91,5,.5),h=new Float32Array(n*n);
  for(let i=0;i<h.length;i++)h[i]=1-Math.abs(a[i]*2-1);
  return surface(n,h,v=>[v*255,v*255,v*255,1],2.6);
});
function paint(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
// Needle sprays and leaf clusters, painted once and cut out by alpha.
export const needles=()=>once('needles',()=>paint(256,256,g=>{
  const r=seeded(4);g.lineCap='round';
  g.strokeStyle='#43352a';g.lineWidth=5;g.beginPath();g.moveTo(128,252);g.quadraticCurveTo(122,120,128,14);g.stroke();
  for(let y=240;y>12;y-=5){
    const reach=(y-4)*.44*(.8+r()*.3);
    for(const side of [-1,1]){
      const ex=128+side*reach,ey=y-reach*.34+r()*8;
      for(let i=0;i<=22;i++){
        const t=i/22,x=mix(128,ex,t),yy=mix(y,ey,t),l=42+r()*34;
        g.strokeStyle=`hsl(${96+r()*26} ${24+r()*16}% ${20+r()*17+t*11}%)`;g.lineWidth=1.6+r();
        g.beginPath();g.moveTo(x,yy);g.lineTo(x+(r()-.35)*15*side,yy-5+r()*l*.3);g.stroke();
      }
    }
  }
}));
export const leaves=()=>once('leaves',()=>paint(256,256,g=>{
  const r=seeded(6);
  for(let i=0;i<620;i++){
    const a=r()*6.28,d=Math.sqrt(r())*112,x=128+Math.cos(a)*d,y=128+Math.sin(a)*d*.92,s=4+r()*7;
    g.fillStyle=`hsl(${70+r()*34} ${26+r()*18}% ${24+r()*20+(128-y)*.05}%)`;
    g.beginPath();g.ellipse(x,y,s,s*.55,r()*3.1,0,6.3);g.fill();
  }
}));
export const tuft=dry=>once('tuft'+dry,()=>paint(128,128,g=>{
  const r=seeded(dry?12:11);
  for(let i=0;i<80;i++){
    const x=34+r()*60,lean=(r()-.5)*70,h=40+r()*80;
    g.strokeStyle=dry?`hsl(${30+r()*14} ${28+r()*18}% ${46+r()*24}%)`:`hsl(${62+r()*30} ${22+r()*16}% ${34+r()*24}%)`;
    g.lineWidth=1.3+r()*1.6;g.beginPath();g.moveTo(x,128);g.quadraticCurveTo(x+lean*.2,128-h*.6,x+lean,128-h);g.stroke();
  }
}));
export const puff=()=>once('puff',()=>{
  const n=256,a=tileNoise(n,5,101,6,.56),d=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,u=x/n*2-1,v=y/n*2-1,r=Math.hypot(u,v)+(a[i]-.5)*.75,e=(k,l)=>a[((y+l+n)%n)*n+(x+k+n)%n];
    d[i*4]=clamp(.5+u*.38+(e(-3,0)-e(3,0))*1.7,0,1)*255;d[i*4+1]=clamp(.5+v*.38+(e(0,-3)-e(0,3))*1.7,0,1)*255;
    d[i*4+2]=a[i]*255;d[i*4+3]=smooth(.92,.25,r)*smooth(1,.8,Math.hypot(u,v))*255;
  }
  const t=finish(d,n,false);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t;
});
