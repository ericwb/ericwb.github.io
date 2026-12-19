import * as THREE from './vendor/three.module.js';
import { toWorld } from './scene.mjs?v=immersive';

import { movePlayer } from './pursuit.mjs?v=immersive';

export function fly(p,keys,dt,clock,scroll,width){
  movePlayer(p,keys,dt,scroll,width);
  p.bank=THREE.MathUtils.damp(p.bank,-p.vLane*.014,10,dt);
  const {group,rotor,tailRotor}=p.visual;
  group.rotation.set(-p.vProgress*.005,Math.PI/4,p.bank,'YXZ');
  group.position.copy(toWorld(p.lane,p.progress,p.altitude+.05*Math.sin(clock*4)));
  rotor.rotation.y+=dt*(29+Math.hypot(p.vLane,p.vProgress)*.09+p.lift*.75);
  tailRotor.rotation.x+=dt*40;
}

const speed=66;
export function sightPoint(p,range){
  return toWorld(p.lane,p.progress+range,p.visual.group.position.y-.25);
}

const tracerGeometry = new THREE.CylinderGeometry(.031,.061,1.65,6);
const tracerMaterial = new THREE.MeshBasicMaterial({color:0xffdd81,toneMapped:false});
const flashGeometry = new THREE.OctahedronGeometry(.25);
const flashMaterial = new THREE.MeshBasicMaterial({color:0xfff2b2,toneMapped:false});
const up = new THREE.Vector3(0,1,0);

export function launchRound(scene, player, side) {
  const heading = toWorld(0,1);
  const pos = sightPoint(player,1.8);
  const right = toWorld(1,0);
  pos.addScaledVector(right,1.19*side);
  const flash = new THREE.Mesh(flashGeometry,flashMaterial);
  flash.position.copy(pos);
  flash.scale.set(.88,2.75,.88);
  flash.quaternion.setFromUnitVectors(up,heading);
  const mesh = new THREE.Mesh(tracerGeometry,tracerMaterial);
  mesh.position.copy(pos);
  mesh.quaternion.copy(flash.quaternion);
  scene.add(mesh,flash);
  return {mesh,flash,age:0,velocity:heading.multiplyScalar(speed)};
}

export function stepRound(round, dt, targets, onHit) {
  const pos = round.mesh.position;
  const previous = pos.clone();
  round.age += dt;
  round.flash.visible = round.age < .061;

  pos.addScaledVector(round.velocity,dt);
  // Test the segment swept this frame so shots cannot tunnel through a target.
  const segment = new THREE.Line3(previous,pos);
  const hit = new THREE.Vector3();
  let closest = 2, victim;
  for (const target of targets) {
    if (target.hp<=0) continue;
    // Test the projected silhouette so a low turret and a high jet are hit
    // where the tracer appears to cross them in the isometric view.
    const center = target.group.position.clone();
    const height = {radar:2.65,patrol:1.25,turret:1,mine:.45}[target.kind]||0;
    const dz = (center.y+height-pos.y)*Math.SQRT2;
    center.add(toWorld(0,dz));
    const t = segment.closestPointToPointParameter(center,true);
    if (t>=closest) continue;
    segment.at(t,hit);
    if (Math.hypot(hit.x-center.x,hit.z-center.z)>target.radius) continue;

    closest=t;
    victim=target;
  }
  if (victim) {
    onHit(victim,segment.at(closest,hit));
    return false;
  }
  return round.age<.82;
}

let noise;
export function cannonSound(context) {
  if(!context) return;
  const now=context.currentTime;
  if(!noise) {
    noise=context.createBuffer(1,Math.ceil(context.sampleRate*.18),context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  }
  const burst=context.createBufferSource();
  burst.buffer=noise;
  burst.playbackRate.value=.93+Math.random()*.12;
  const filter=context.createBiquadFilter();
  filter.type='lowpass';
  filter.frequency.setValueAtTime(6800,now);
  filter.frequency.exponentialRampToValueAtTime(380,now+.105);
  const gain=context.createGain();
  gain.gain.setValueAtTime(.29,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+.15);
  burst.connect(filter).connect(gain).connect(context.destination);
  burst.start(now);
  const thump=context.createOscillator();
  const body=context.createGain();
  thump.frequency.setValueAtTime(164,now);
  thump.frequency.exponentialRampToValueAtTime(52,now+.08);
  body.gain.setValueAtTime(.14,now);
  body.gain.exponentialRampToValueAtTime(.001,now+.11);
  thump.connect(body).connect(context.destination);
  thump.start(now);
  thump.stop(now+.12);
}
