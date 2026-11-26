const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class PondAudio{
 constructor(){this.ctx=null;this.muted=false;this.creakTime=0;this.splashes=[];this.sample=null;this.grain=null;this.reels=[0,1].map(()=>({next:0,count:0,lastY:null,whirr:null}))}
 // ---- Fishing reel. A ratchet clicks in time with the animated crank (about two turns a second,
 // eight pawl clicks a turn), over a soft gear whirr; a fish taking line out buzzes the drag.
 // Each angler's reel is panned toward their own pier.
 out(node,pan){const a=this.ctx;if(a.createStereoPanner){const p=a.createStereoPanner();p.pan.value=pan;node.connect(p).connect(a.destination)}else node.connect(a.destination)}
 noiseBuffer(){if(!this.grain){const a=this.ctx,b=a.createBuffer(1,a.sampleRate,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.grain=b}return this.grain}
 click(at,pan,freq,gain,dur=.016,q=7){const a=this.ctx,s=a.createBufferSource(),f=a.createBiquadFilter(),v=a.createGain();s.buffer=this.noiseBuffer();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;v.gain.setValueAtTime(gain,at);v.gain.exponentialRampToValueAtTime(.0001,at+dur);s.connect(f).connect(v);this.out(v,pan);s.start(at,Math.random()*.9,dur+.01)}
 tick(at,pan,freq,gain){const a=this.ctx,o=a.createOscillator(),v=a.createGain();o.type='square';o.frequency.setValueAtTime(freq,at);o.frequency.exponentialRampToValueAtTime(freq*.55,at+.012);v.gain.setValueAtTime(gain,at);v.gain.exponentialRampToValueAtTime(.0001,at+.014);o.connect(v);this.out(v,pan);o.start(at);o.stop(at+.02)}
 whirr(reel,pan,level){const a=this.ctx;if(!reel.whirr){if(!level)return;const s=a.createBufferSource(),f=a.createBiquadFilter(),v=a.createGain();s.buffer=this.noiseBuffer();s.loop=true;f.type='bandpass';f.frequency.value=560;f.Q.value=2.2;v.gain.value=0;s.connect(f).connect(v);this.out(v,pan);s.start();reel.whirr=v}reel.whirr.gain.setTargetAtTime(level,a.currentTime,.05)}
 silenceReels(){if(!this.ctx)return;for(const r of this.reels){r.lastY=null;if(r.whirr)r.whirr.gain.setTargetAtTime(0,this.ctx.currentTime,.03)}}
 start(){try{this.ctx??=new (window.AudioContext||window.webkitAudioContext)();this.ctx.resume().catch(()=>{});if(!this.sample){this.sample=new Audio('../assets/tiny-splash.mp3');this.sample.preload='auto'}}catch{}}
 tone(f,duration=.12,gain=.04,end=f,type='sine'){if(this.muted||!this.ctx||this.ctx.state!=='running')return;const a=this.ctx,o=a.createOscillator(),v=a.createGain();o.type=type;o.frequency.setValueAtTime(f,a.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),a.currentTime+duration);v.gain.setValueAtTime(gain,a.currentTime);v.gain.exponentialRampToValueAtTime(.0001,a.currentTime+duration);o.connect(v).connect(a.destination);o.start();o.stop(a.currentTime+duration)}
 noise(duration=.2,gain=.07){if(this.muted||!this.ctx||this.ctx.state!=='running')return;const a=this.ctx,b=a.createBuffer(1,Math.floor(a.sampleRate*duration),a.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/d.length*5);const s=a.createBufferSource(),f=a.createBiquadFilter(),v=a.createGain();s.buffer=b;f.type='lowpass';f.frequency.value=950;v.gain.value=gain;s.connect(f).connect(v).connect(a.destination);s.start()}
 splash(volume=.35){if(this.muted||!this.sample)return;const s=this.sample.cloneNode();s.volume=volume;try{s.currentTime=.24}catch{}this.splashes.push(s);s.onended=()=>this.splashes=this.splashes.filter(a=>a!==s);s.play().catch(()=>{this.splashes=this.splashes.filter(a=>a!==s)})}
 event(type){if(type==='hook'){this.tone(620,.08,.055,880,'triangle');this.tone(1240,.13,.015,980)}if(type==='land'){this.splash(.3);this.tone(660,.18,.05,990);setTimeout(()=>this.tone(880,.22,.035,1320),80)}if(type==='steal'){this.splash(.48);this.noise(.2,.08);this.tone(85,.15,.025,45,'triangle')}if(type==='snap'){this.tone(1400,.16,.05,260,'sawtooth');this.noise(.12,.06);this.splash(.25)}if(type==='trophy'){for(let i=0;i<3;i++)setTimeout(()=>this.tone([1175,1568,2093][i],.3,.022),i*90)}if(type==='win'){for(let i=0;i<4;i++)setTimeout(()=>this.tone([523,659,784,1047][i],.35,.05),i*140)}}
 update(g){if(!this.ctx||this.ctx.state!=='running')return;if(this.muted||g.state!=='playing'){this.silenceReels();return}const now=this.ctx.currentTime;
  for(const p of g.players){const reel=this.reels[p.id],pan=p.id?.6:-.6,hooked=p.fish!==null||p.boot,outgoing=hooked&&reel.lastY!==null?p.y-reel.lastY:0;reel.lastY=hooked?p.y:null;
   this.whirr(reel,pan,p.reeling?.016:0);
   if(reel.next<now-.1)reel.next=now;
   // Drag: line paid out by a running fish buzzes faster the harder it runs, even while cranking.
   if(outgoing>.35)while(reel.next<now+.04){this.click(reel.next,pan,3600+Math.random()*500,.03,.01);reel.next+=clamp(.9/(outgoing*60),.018,.05)}
   else if(p.reeling)while(reel.next<now+.06){const accent=reel.count++%8===0,f=accent?2000:2500+Math.random()*300;this.click(reel.next,pan,f,accent?.2:.12,.022,4);this.tick(reel.next,pan,accent?1250:1650,accent?.045:.028);reel.next+=1/16.5*(.94+Math.random()*.12)}}
  // The line creaks faster and higher as it nears breaking.
  const strain=Math.max(...g.players.map(p=>p.fish!==null?p.tension:0));if(strain>.55&&now-this.creakTime>.32-strain*.2){this.creakTime=now;this.tone(300+strain*420,.06,.012+strain*.012,240+strain*300,'square')}}
 stop(){this.silenceReels();for(const s of this.splashes)s.pause();this.splashes=[];this.ctx?.suspend().catch(()=>{})}
 mute(){this.muted=!this.muted;if(this.muted){this.silenceReels();for(const s of this.splashes)s.pause();this.splashes=[]}return this.muted}
}
