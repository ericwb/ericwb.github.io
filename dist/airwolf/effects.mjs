import * as THREE from './vendor/three.module.js';
import { toWorld } from './scene.mjs?v=immersive';

function smokeTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<46;i++){
    const a=i*2.4,r=27*Math.sqrt(i/46);
    const x=48+Math.sin(a)*r,y=48+Math.cos(a)*r;
    const gradient=ctx.createRadialGradient(x,y,0,x,y,21-i*.16);
    gradient.addColorStop(0,'#ffffffa0');
    gradient.addColorStop(.6,'#ffffff30');
    gradient.addColorStop(1,'#ffffff00');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,96,96);
  }
  return new THREE.CanvasTexture(canvas);
}

// Recycle a bounded set of billboards across all hits, trails and retries.
export function createEffects(scene){
  const smoke=smokeTexture();
  const pool=[];
  let cursor=0;
  function emit(position,color,duration,size,opacity,texture){
    let part=pool[cursor];
    if(!part){
      const sprite=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false}));
      scene.add(sprite);
      part=pool[cursor]={sprite,velocity:new THREE.Vector3()};
    }
    cursor=(cursor+1)%144;
    const {sprite,velocity}=part;
    sprite.visible=true;
    sprite.position.copy(position);
    sprite.material.color.setHex(color);
    sprite.material.opacity=opacity;
    if(sprite.material.map!==texture){
      sprite.material.map=texture;
      sprite.material.needsUpdate=true;
    }
    sprite.material.rotation=Math.random()*6.28;
    sprite.scale.setScalar(size*.26);
    velocity.set(0,0,0);
    Object.assign(part,{time:duration,duration,size,opacity});
    return part;
  }
  function puff(position,color,duration,size,opacity){
    const part=emit(position,color,duration,size,opacity,smoke);
    part.velocity.copy(toWorld(Math.random()*1.6-.8,-.55-Math.random(),.75));
    return part;
  }
  function burst(position,power=1){
    const point=position.clone();
    point.y+=1.3;
    for(let i=0;i<19;i++){
      const a=Math.random()*Math.PI*2;
      const spark=emit(point,i%3?0xffb647:0xfffae4,.18+Math.random()*.28,power*(.35+Math.random()*.74),1,null);
      spark.velocity.copy(toWorld(Math.cos(a),Math.sin(a),.14)).multiplyScalar(power*(6+Math.random()*14));
      spark.sprite.material.rotation=a;
    }
    for(let i=0;i<8;i++){
      const a=i*2.4;
      const plume=puff(point,i%2?0x483e39:0x625b54,.45+.35*Math.random(),power*3,.54);
      plume.velocity.copy(toWorld(Math.cos(a)*3,Math.sin(a)*3,1.2));
    }
    puff(point,0xff6820,.24,power*5,1);
    puff(point,0xfff4b0,.13,power*4,1);
  }
  function step(dt){
    for(const part of pool){
      const {sprite,velocity,size}=part;
      if(!sprite.visible)continue;
      part.time-=dt;
      if(part.time<=0){sprite.visible=false;continue;}
      const t=part.time/part.duration;
      sprite.position.addScaledVector(velocity,dt);
      sprite.material.opacity=part.opacity*t;
      if(sprite.material.map){
        sprite.scale.setScalar(size*(1.3-t));
        sprite.material.rotation+=dt*.54;
      }else{
        sprite.scale.set(size*t,.09,1);
        velocity.multiplyScalar(Math.exp(-dt*3.2));
      }
    }
  }
  function trail(p,dt){
    const damage=1-p.hp/150;
    if(damage<.15)return;
    p.smokeTimer-=dt;
    if(p.smokeTimer>0)return;
    p.smokeTimer=.085-.062*damage;
    const x=p.lane+p.hitSide*.65;
    const exhaust=toWorld(x,p.progress-1.05,p.visual.group.position.y+1);
    const plume=puff(exhaust,damage>.56?0x292626:0xa6a8a6,.45+damage*.53,1.5+damage*2,.22+damage*.65);
    plume.velocity.add(toWorld(0,-3));
    if(damage>.72){
      const fire=puff(exhaust,Math.random()<.42?0xffcd55:0xff5917,.21,1.5+Math.random(),1);
      fire.velocity.add(toWorld(0,-5));
    }
  }
  return {puff,burst,step,trail,reset(){for(const part of pool)part.sprite.visible=false;}};
}
