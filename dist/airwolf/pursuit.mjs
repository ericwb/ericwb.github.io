const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const range=(a,b)=>Math.hypot(a.lane-b.lane,a.progress-b.progress);
const turn=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

function steer(d,x,z,speed,dt,others){
  // Steer away from a wingman even when both are going for the same truck.
  for(const other of others){
    if(other===d||other.hp<=0)continue;
    const gap=range(d,other);
    if(gap>=7)continue;
    x+=(d.lane-other.lane)*(7-gap);
    z+=(d.progress-other.progress)*(7-gap);
  }
  const dx=clamp(x,-21,21)-d.lane,dz=clamp(z,-10,168)-d.progress;
  const scale=Math.min(3,speed/Math.max(.1,Math.hypot(dx,dz)));
  const response=1-Math.exp(-dt*6);
  d.vx+=response*(dx*scale-d.vx);
  d.vz+=response*(dz*scale-d.vz);
  d.lane+=d.vx*dt;
  d.progress+=d.vz*dt;
}

function change(d,mode,time){
  d.mode=mode;
  d.time=time;
}

function breakAway(d,target,direction,evade){
  const sign=d.side;
  d.exitX=d.lane+sign*Math.cos(direction)*12;
  d.exitZ=d.progress-sign*Math.sin(direction)*12;
  if(Math.abs(d.exitX)>19 || d.exitZ>165 || d.exitZ< -7){
    d.exitX=2*d.lane-d.exitX;
    d.exitZ=2*d.progress-d.exitZ;
  }
  d.exitAlt=target.altitude>4.5?2.8:6.4;
  d.side=-sign;
  change(d,evade?'evade':'break',evade ? .55:.87);
}

// The caller spawns rounds along the committed line during a pass. The player
// can bait that line, dodge sideways or change height once it lights up.
export function pursue(d,target,others,dt){
  const bearing=Math.atan2(target.lane-d.lane,target.progress-d.progress);
  if(!d.mode){
    Object.assign(d,{vx:0,vz:0,heading:bearing,bank:0,dodge:0,passes:0});
    change(d,'cutoff',d.raider?1.2:.62);
  }
  d.time-=dt;
  d.dodge-=dt;
  const dist=range(target,d);
  const speed=d.ace?19:14;
  const height=target.altitude??3.1;
  const vx=target.vLane||0,vz=target.vProgress||0;
  let alt=clamp(height,2.5,6.8);
  let face=bearing;
  let fire=false;
  if(d.mode==='cutoff'){
    const lead=Math.min(.85,dist/speed);
    const course=Math.hypot(vx,vz)>4?Math.atan2(vx,vz):target.yaw||0;
    const offset=d.side*(d.ace?11:8);
    const ahead=d.raider?6:d.passes%2?-6:7;
    const x=target.lane+lead*vx+Math.cos(course)*offset+Math.sin(course)*ahead;
    const z=target.progress+lead*vz-Math.sin(course)*offset+Math.cos(course)*ahead;
    const inSight=target.yaw!==undefined && Math.abs(turn(target.yaw,bearing+Math.PI))<.18;
    if(d.hit && d.dodge<=0 && inSight && dist<21){
      d.dodge=d.ace?2.2:4;
      breakAway(d,target,bearing,true);
    }else{
      steer(d,x,z,speed,dt,others);
      if(d.time<=0 && dist<20 && Math.abs(turn(d.heading,bearing))<.48){
        const predict=d.raider ? .82+dist/25:clamp(dist/27+.32,.32,.96);
        d.aimX=clamp(target.lane+predict*vx,-17,17);
        d.aimZ=clamp(target.progress+predict*vz,-7,162);
        d.aimAlt=target.altitude??1.1;
        change(d,'windup',d.ace ? .52:.72);
      }
    }
  }else if(d.mode==='windup'||d.mode==='pass'){
    face=Math.atan2(d.aimX-d.lane,d.aimZ-d.progress);
    alt=d.raider?3.3:clamp(d.aimAlt,2.6,7);
    if(d.mode==='windup'){
      steer(d,d.lane,d.progress,5,dt,others);
      if(d.time<=0){
        d.run=face;
        d.shots=d.ace?6:3;
        d.reload=0;
        change(d,'pass',.95);
      }
    }else{
      face=d.run;
      // Turn out of the run once committed, passing beside the target.
      const peel=d.shots<2?d.side*9:0;
      steer(d,d.lane+Math.sin(face)*10+Math.cos(face)*peel,
        d.progress+Math.cos(face)*10-Math.sin(face)*peel,speed*.92,dt,others);
      d.reload-=dt;
      if(d.shots && d.reload<=0){
        d.shots--;
        d.reload=.13;
        fire=true;
      }
      if(d.time<=0){
        d.passes++;
        breakAway(d,target,face,false);
      }
    }
  }else{
    alt=d.exitAlt;
    steer(d,d.exitX,d.exitZ,speed,dt,others);
    face=Math.atan2(d.vx,d.vz);
    if(d.time<=0)change(d,'cutoff',d.ace ? .5:.85);
  }
  d.hit=false;
  d.warning=d.mode==='windup';
  // Climb over a close pass (or duck underneath a high player).
  if(!d.raider && dist<8)alt=height>5?2.3:height+2.7;
  d.altitude+=(alt-d.altitude)*(1-Math.exp(-dt*4.5));
  const delta=turn(d.heading,face);
  d.heading+=clamp(delta,-dt*5,dt*5);
  d.bank+=(clamp(-delta,-.39,.39)-d.bank)*(1-Math.exp(-dt*8));
  return fire;
}

export function patrol(unit,player,dt){
  const nearby=range(unit,player)<25;
  const delta=player.progress-unit.progress;
  if(unit.hit || (nearby && Math.abs(delta)<4)){
    unit.retreat=Math.abs(unit.progress-unit.origin)>13 ? Math.sign(unit.origin-unit.progress) : -Math.sign(delta)||1;
    unit.retreatTime=.95;
  }
  unit.hit=false;
  let drive;
  if(unit.retreatTime>0){
    drive=unit.retreat*8;
    unit.retreatTime-=dt;
  }else if(nearby){
    drive=clamp(delta+player.vProgress*.52-Math.sign(delta)*8,-7,7);
  }else{
    if(!unit.direction||unit.progress<unit.origin-9)unit.direction=1;
    if(unit.progress>unit.origin+9)unit.direction=-1;
    drive=unit.direction*4;
  }
  unit.speed=(unit.speed||0)+(drive-(unit.speed||0))*(1-Math.exp(-5*dt));
  unit.progress=clamp(unit.progress+unit.speed*dt,unit.origin-17,unit.origin+17);
  unit.lane=-10+2*Math.sin(unit.progress/32);
}
