import * as THREE from './vendor/three.module.js';
import { toWorld, groundHeight } from './scene.mjs?v=immersive';

// A downed unit leaves the combat list immediately but keeps its original mesh
// through the fall, breakup and ground fire. Detached pieces retain world scale.
export function startWreck(d,air,fx){
  const boss=d.kind==='boss';
  d.wreckAge=0;
  d.nextSmoke=0;
  d.blast=0;
  d.fall=boss?2.15:air ? .83:0;
  d.baseY=d.group.position.y;
  d.spin=d.lane>0?1:-1;
  d.parts=[];
  d.char=new THREE.MeshStandardMaterial({color:0x342822,roughness:1});
  if(d.light)d.light.visible=false;
  fx.burst(d.group.position,boss?1.6:.85);
}

function breakup(d){
  const boss=d.kind==='boss';
  const root=d.group;
  root.updateMatrixWorld(true);
  const parts=[];
  root.traverse(node=>{if(node.isMesh)parts.push(node)});
  for(const part of parts){
    root.attach(part);
    if(part.material.transparent && part.material.opacity<.2)part.visible=false;
    const size=boss?1.6:1;
    const angle=Math.random()*Math.PI*2;
    const speed=(1.3+Math.random()*4.2)*size;
    const velocity=new THREE.Vector3(Math.cos(angle)*speed,3+Math.random()*4,Math.sin(angle)*speed);
    const spin=new THREE.Vector3(Math.random()*7-3.5,Math.random()*6-3,Math.random()*7-3.5);
    d.parts.push({part,velocity,spin,material:part.material});
    part.material=d.char;
  }
}

export function updateWreck(d,dt,scroll,fx,boom){
  d.wreckAge+=dt;
  d.nextSmoke-=dt;
  const boss=d.kind==='boss',t=d.wreckAge;
  const root=d.group;
  if(t<d.fall){
    const fraction=t/d.fall;
    d.lane+=(boss?1.45*d.spin:d.vx*.46)*dt;
    d.progress+=dt*(boss?4:Math.max(-4,d.vy*.25));
    root.position.copy(toWorld(d.lane,d.progress,THREE.MathUtils.lerp(d.baseY,groundHeight(d.lane,d.progress)+.42,fraction*fraction)));
    root.rotation.z+=d.spin*dt*(boss ? .49:4.8);
    root.rotation.y+=d.spin*dt*(boss ? .34:2.4);
    if(d.rotor)d.rotor.rotation.y+=dt*21*(1-fraction);
    if(boss && t>=d.blast*.37){
      const side=d.blast%2?1:-1;
      const point=root.position.clone().add(toWorld(side*(5-d.blast*.7),Math.sin(t*6)*2,1));
      fx.burst(point,1.3);
      boom();
      d.blast++;
    }
  }else{
    if(!d.parts.length){
      breakup(d);
      root.rotation.set(0,root.rotation.y,0);
      if(d.fall){
        fx.burst(root.position,boss?3.2:1.2);
        if(boss)boom();
      }
    }
    for(const {part,velocity,spin} of d.parts){
      if(!velocity.y)continue;
      part.position.addScaledVector(velocity,dt);
      velocity.y-=31*dt;
      part.rotation.x+=dt*spin.x;
      part.rotation.y+=dt*spin.y;
      part.rotation.z+=dt*spin.z;
      if(part.position.y<.1 && velocity.y<0){
        part.position.y=.1;
        velocity.set(0,0,0);
        part.scale.y*=.36;
      }
    }
  }
  if(d.nextSmoke<=0 && t<d.fall+2.2){
    d.nextSmoke=boss ? .042:.075;
    const point=root.position.clone();
    point.y+=1;
    fx.puff(point,0x292426,.96,boss?6:3.4,.82);
    fx.puff(point,Math.random()<.5?0xff6816:0xffb32d,.33,boss?4:1.85,.96);
  }
  return d.progress>scroll-19;
}

export function restoreMaterials(d){
  for(const {part,material} of d.parts)part.material=material;
  d.char.dispose();
}
