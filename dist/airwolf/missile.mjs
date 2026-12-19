import * as THREE from './vendor/three.module.js';
import { toWorld } from './scene.mjs?v=immersive';

export function launchMissile(scene,player,target){
  const mesh=new THREE.Group();
  const metal=(color)=>new THREE.MeshStandardMaterial({color,roughness:.4,metalness:.28});
  function part(geometry,material,y){
    const node=new THREE.Mesh(geometry,material);
    node.position.y=y;
    mesh.add(node);
    return node;
  }
  part(new THREE.CylinderGeometry(.185,.205,1.94,16),metal(0xf2f0dc),0);
  part(new THREE.ConeGeometry(.185,.58,16),metal(0x394550),1.26);
  part(new THREE.CylinderGeometry(.194,.194,.15,16),metal(0xef9428),.69);
  part(new THREE.CylinderGeometry(.21,.18,.22,16),metal(0x384454),-1.02);
  for(const side of [-1,1]){
    const fin=new THREE.Shape();
    fin.moveTo(side*.13,-.28);
    fin.lineTo(side*.56,-.89);
    fin.lineTo(side*.56,-1.07);
    fin.lineTo(side*.13,-.93);
    fin.closePath();
    part(new THREE.ExtrudeGeometry(fin,{depth:.08,bevelEnabled:false}),metal(0x8395a3),0);
  }
  const flame=part(new THREE.ConeGeometry(.22,1,12),
    new THREE.MeshBasicMaterial({color:0xff862c,transparent:true,opacity:.86,toneMapped:false}),-1.6);
  flame.rotation.z=Math.PI;
  const core=part(new THREE.ConeGeometry(.15,.85,12),
    new THREE.MeshBasicMaterial({color:0xfff7bb,toneMapped:false}),-1.5);
  core.rotation.z=Math.PI;
  core.position.z=-.15;
  const side=target.lane<player.lane?-1:1;
  mesh.position.copy(toWorld(player.lane+side*1.47,player.progress+1.2,player.altitude));
  scene.add(mesh);
  return {mesh,target,flame,age:0,life:2};
}

export function stepMissile(m,dt,fx){
  m.age+=dt;
  m.life-=dt;
  const pos=m.mesh.position;
  const delta=m.target.group.position.clone().sub(pos);
  const speed=22+34*Math.min(1,m.age/.22);
  if(m.target.hp<=0 || m.life<=0){
    m.life=0;
    return false;
  }
  if(delta.length()<=speed*dt+1.25){
    m.life=0;
    fx.burst(m.target.group.position,1.4);
    return true;
  }
  delta.normalize();
  m.mesh.rotation.set(Math.acos(delta.y),Math.atan2(delta.x,delta.z),0,'YXZ');
  const length=1.22+.55*Math.random();
  m.flame.scale.y=length;
  m.flame.position.y=-1.1-length*.5;
  pos.addScaledVector(delta,speed*dt);
  // Space the exhaust along the path to keep it continuous at any frame rate.
  const count=Math.ceil(speed*dt/.21);
  for(let i=0;i<count;i++){
    const point=pos.clone().addScaledVector(delta,-2.1-i*speed*dt/count);
    const vapor=fx.puff(point,0xf8f3df,.41,1.55,.34);
    vapor.velocity.multiplyScalar(.48);
  }
  return false;
}

// A short low impact followed by a broad rush of air, with a separate
// lower, more abrupt sound for the hit. The existing rotor mix stays intact.
let noise;
export function missileAudio(context,impact=false){
  if(!context)return;
  const t=context.currentTime;
  if(!noise){
    noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  }
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  source.buffer=noise;
  filter.type='lowpass';
  filter.Q.value=impact?1:3;
  filter.frequency.setValueAtTime(impact?3900:920,t);
  filter.frequency.exponentialRampToValueAtTime(impact?700:5400,t+(impact ? .06:.1));
  filter.frequency.exponentialRampToValueAtTime(impact?85:280,t+(impact ? .51:.67));
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(impact ? .67:.41,t+.012);
  gain.gain.exponentialRampToValueAtTime(impact ? .29:.23,t+.17);
  gain.gain.exponentialRampToValueAtTime(.001,t+.69);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(t);
  source.stop(t+.71);
  const bass=context.createOscillator(),body=context.createGain();
  bass.frequency.setValueAtTime(impact?122:175,t);
  bass.frequency.exponentialRampToValueAtTime(impact?37:57,t+.19);
  body.gain.setValueAtTime(.24,t);
  body.gain.exponentialRampToValueAtTime(.001,t+(impact ? .42:.18));
  bass.connect(body).connect(context.destination);
  bass.start(t);
  bass.stop(t+.45);
}
