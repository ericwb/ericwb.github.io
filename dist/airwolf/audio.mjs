// Synthesised weapon and warning sounds. The rotor is a recording (rotor.mjs).
let noise;
function rush(ctx,gain,from,to,life,q=1){
  if(!noise||noise.sampleRate!==ctx.sampleRate){noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const t=ctx.currentTime,s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=noise;f.type='lowpass';f.Q.value=q;f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+life);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0008,t+life);
  s.connect(f).connect(g).connect(ctx.destination);s.start(t,Math.random());s.stop(t+life+.02);
}
function tone(ctx,gain,from,to,life,type='sine',delay=0){
  const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+life);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0008,t+life);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+life+.02);
}
export const sounds={
  round:c=>{rush(c,.2,6200,420,.13);tone(c,.1,160,52,.09);},
  rocket:c=>{rush(c,.3,900,4200,.16,2);rush(c,.2,3800,260,.6,2);},
  missile:c=>{rush(c,.34,700,5200,.2,3);rush(c,.24,4200,220,.9,2);tone(c,.16,170,55,.2);},
  sam:c=>{rush(c,.16,3000,240,1,3);},
  flak:(c,v)=>rush(c,.08*v,2600,300,.1),shell:(c,v)=>{rush(c,.25*v,2200,110,.3);tone(c,.16*v,110,40,.2);},
  hit:(c,v)=>rush(c,.09*v,5200,900,.07,4),
  boom:(c,v)=>{rush(c,.62*v,3600,60,1.3);tone(c,.34*v,95,28,.65);rush(c,.16*v,800,90,2);},
  hurt:c=>{rush(c,.34,3000,200,.24,3);tone(c,.2,140,48,.2,'triangle');},
  winch:(c,v)=>{rush(c,.05*v,1500,700,.09,5);tone(c,.018*v,v<1?150:190,v<1?140:205,.1,'sawtooth');},
  pickup:c=>{tone(c,.06,520,530,.1,'triangle');tone(c,.06,780,790,.2,'triangle',.1);},
  mission:c=>[392,523,659,784].forEach((f,i)=>tone(c,.055,f,f*1.002,.34,'triangle',i*.12)),
  empty:c=>tone(c,.05,210,190,.05,'square'),
  alarm:c=>[0,.22,.44].forEach(d=>tone(c,.05,880,870,.13,'square',d)),
  lock:c=>tone(c,.035,1150,1150,.06,'square')
};
