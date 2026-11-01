let ctx, muted=false, lastAlarm=0;
export function setMuted(v){muted=v;}
export function sound(type){
  if(muted)return;try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();}catch{return;}
  const now=ctx.currentTime;
  if(type==='alarm'){if(now-lastAlarm<.44)return;lastAlarm=now;}
  const tones={fire:[220,75,.13,'sawtooth',.055],enemyFire:[130,55,.2,'sawtooth',.025],rescue:[510,820,.23,'sine',.11],snatch:[360,95,.3,'triangle',.09],full:[730,1100,.36,'sine',.1],delivery:[390,980,.45,'triangle',.11],early:[300,180,.24,'sine',.08],hit:[105,45,.35,'sawtooth',.11],explode:[150,35,.62,'sawtooth',.16],extra:[490,990,.5,'triangle',.1],alarm:[560,470,.22,'square',.035],gameover:[190,58,.8,'triangle',.1],refilled:[320,650,.25,'sine',.05]};
  const [a,b,d,wave,vol]=tones[type]||tones.fire;
  const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
  filter.type='lowpass';filter.frequency.value=type==='explode'?500:1800;
  osc.type=wave;osc.frequency.setValueAtTime(a,now);osc.frequency.exponentialRampToValueAtTime(Math.max(25,b),now+d);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(vol,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+d);
  osc.connect(filter).connect(gain).connect(ctx.destination);osc.start(now);osc.stop(now+d+.02);
}
