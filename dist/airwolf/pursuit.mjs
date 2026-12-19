import { stages } from './stages.mjs?v=immersive';

// Positions along the course are measured from the scrolling camera's origin.
// Ground units stay at their map coordinates, aircraft can keep pace with it.
export const PACE=8;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));

export function movePlayer(p,keys,dt,scroll,width){
  const input=(...codes)=>Number(codes.some(k=>keys.has(k)));
  const x=input('KeyD','KeyE','ArrowRight')-input('KeyA','KeyQ','ArrowLeft');
  const y=input('KeyW','ArrowUp')-input('KeyS','ArrowDown');
  const scale=(input('ShiftLeft','ShiftRight')?31:20)/Math.max(1,Math.hypot(x,y));
  const response=1-Math.exp(-dt*17);
  p.vLane+=(x*scale-p.vLane)*response;
  p.advance+=(y*scale-p.advance)*response;
  p.lane=clamp(p.lane+p.vLane*dt,-width,width);
  p.offset=clamp(p.offset+p.advance*dt,-2,22);
  if(Math.abs(p.lane)===width)p.vLane=0;
  if(p.offset===-2||p.offset===22)p.advance=0;
  p.progress=scroll+p.offset;
  p.vProgress=PACE+p.advance;
  p.lift=input('KeyR','PageUp')-input('KeyF','PageDown');
  p.altitude=clamp(p.altitude+p.lift*dt*7,2,8);
}

// Ground events use the moment they cross the top of the field. Aircraft enter
// beyond the frame and steer into formation before attacking.
export function flightPlan(level){
  const waves=[];
  const add=(at,kind,lane=0,slot=0)=>waves.push({at,kind,lane,slot});
  const wedge=(t,x)=>{for(const slot of [0,-1,1])add(t+Math.abs(slot)*.26,'dart',x+slot*6,slot)};
  const crossing=(t,side)=>{for(let i=0;i<3;i++)add(t+i*.54,'sweeper',side*14,side)};
  const hunter=(t,side)=>add(t,'hunter',side*12,side);
  const battery=(t,x)=>{
    add(t,'radar',x);
    add(t+.72,'turret',x-6);
    add(t+1.12,'turret',x+6);
  };
  // Four-second slots keep the pace steady. Each sector uses a different
  // combination of waves, with recovery windows after concentrated attacks.
  const schedules=[
    ['VhXBVHPXv','DXBMhPVHX','vDBXMVPHW'],
    ['XhBvDMPHVx','MVHXBhPXWD','DBWHMPvxHW'],
    ['HVBXvDPMWXh','XWHBMDvPXWH','DBvWHPXMWHW']
  ];
  const encounters={
    V:(t,s)=>wedge(t,t===0?0:s*5), v:(t,s)=>wedge(t,-s*7),
    X:crossing, x:(t,s)=>crossing(t,-s),
    h:hunter, H:(t,s)=>{hunter(t,s);hunter(t+.85,-s);},
    B:(t,s)=>battery(t,s*3),
    P:(t,s)=>{add(t,'pilot',s*6);add(t+.7,'patrol');},
    D:(t,s)=>{add(t,'patrol');hunter(t+1,-s);},
    M:(t,s)=>{for(const x of [-13,-4,5,14])add(t,'mine',s*x); wedge(t+1,-5*s);},
    W:(t,s)=>{wedge(t,-7*s);wedge(t+1,7*s);}
  };
  const script=schedules[level-1].join('');
  [...script].forEach((code,i)=>encounters[code](i*4,i%2?1:-1));

  const duration=stages[level-1].duration;
  for(const [i,at] of [3,17,34,51,70,duration-10].entries()){
    add(at,i%2?'rocket':'gun',[0,6,-5,4,-7,0][i]);
  }
  add(duration,'boss');
  return waves.sort((a,b)=>a.at-b.at);
}
export function attackRun(d,p,width,dt){
  const t=d.age;
  if(d.kind==='dart'){
    // The leader tracks a lane. Wingmen open the wedge, then cut across it.
    if(t<1.15){
      d.xGoal=clamp(p.lane+p.vLane*.4,-width+5,width-5);
      d.vx=d.slot*3;
      d.vy=-12;
    }else{
      d.vx=clamp((d.xGoal-d.lane)*1.9-d.slot*6,-14,14);
      d.vy=-7-(t-1.15)*4;
    }
  }else if(d.kind==='sweeper'){
    d.vx=-d.slot*(width+4)*.52;
    d.vy=-8.4;
  }else{
    // Hunters line up ahead of a moving player, commit to a lane, then dive
    // through it. A hit during the approach makes them slip off the gun line.
    if(t<2.35){
      if(d.hit && !d.evaded){
        d.evaded=true;
        d.slot=d.lane>0?-1:1;
        d.evadeUntil=t+.65;
      }
      const sidestep=t<d.evadeUntil?10:4;
      const goal=clamp(p.lane+p.vLane*.55+d.slot*sidestep,-width,width);
      d.vx=clamp((goal-d.lane)*3,-14,14);
      d.vy=clamp((20-d.offset)*3,-16,6);
      d.dive=clamp(p.lane+p.vLane*.4,-width,width);
    }else if(t<3.25){
      d.vx=clamp((d.dive-d.lane)*5,-22,22);
      d.vy=0;
    }else{
      d.vx=0;
      d.vy=-23;
    }
  }
  d.hit=false;
  d.lane+=d.vx*dt;
  d.offset+=d.vy*dt;
}
