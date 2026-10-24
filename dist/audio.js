'use strict';
// Recorded pond calls and the user-selected tiny splash are embedded for offline playback.
class PondAudio {
 constructor(){this.ctx=null;this.timer=null;this.enabled=false;this.nextCricket=0;this.nextFrog=0;this.frogCalls=[];this.lastFrogCall=-1;this.splashBuffer=null;this.splashLoading=null}
 init(){if(this.ctx)return;const A=window.AudioContext||window.webkitAudioContext;if(!A)return;this.ctx=new A();const a=this.ctx;this.master=a.createGain();this.master.gain.value=.7;const limiter=a.createDynamicsCompressor();this.master.connect(limiter);limiter.connect(a.destination);this.noise=a.createBuffer(1,a.sampleRate*3,a.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 this.loadSplash();this.loadFrogCalls();
 this.timer=setInterval(()=>this.ambience(),250)}
 setEnabled(enabled){this.enabled=enabled;if(!enabled){if(this.ctx){this.master.gain.cancelScheduledValues(this.ctx.currentTime);this.master.gain.setValueAtTime(0,this.ctx.currentTime);this.ctx.suspend().catch(()=>{})}return}try{this.init();if(this.ctx){this.master.gain.setValueAtTime(.7,this.ctx.currentTime);this.ctx.resume().catch(()=>{});this.nextCricket=this.ctx.currentTime+.1;this.nextFrog=this.ctx.currentTime+2}}catch{this.enabled=false}}
 tone(time,duration,start,end,volume,type='sine',pan=0){const a=this.ctx,o=a.createOscillator(),g=a.createGain(),p=a.createStereoPanner();o.type=type;o.frequency.setValueAtTime(start,time);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),time+duration);g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(volume,time+.012);g.gain.exponentialRampToValueAtTime(.0001,time+duration);p.pan.value=pan;o.connect(g);g.connect(p);p.connect(this.master);o.onended=()=>{o.disconnect();g.disconnect();p.disconnect()};o.start(time);o.stop(time+duration+.02)}
 noiseBurst(time,duration,frequency,volume,pan){const a=this.ctx,s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain(),p=a.createStereoPanner();s.buffer=this.noise;f.type='lowpass';f.frequency.setValueAtTime(frequency,time);f.frequency.exponentialRampToValueAtTime(180,time+duration);g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(volume,time+.015);g.gain.exponentialRampToValueAtTime(.0001,time+duration);p.pan.value=pan;s.connect(f);f.connect(g);g.connect(p);p.connect(this.master);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();p.disconnect()};s.start(time,Math.random());s.stop(time+duration+.02)}
 loadFrogCalls(){
  // Embedded clips avoid file:// fetch restrictions and need no network.
  Promise.all(POND_FROG_CLIPS.map(encoded=>{
   const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));return this.ctx.decodeAudioData(bytes.buffer);
  })).then(clips=>{this.frogCalls=clips}).catch(error=>console.warn('Pond calls could not decode:',error));
 }
 pondCall(time){
  if(!this.frogCalls.length)return;
  let index=Math.floor(Math.random()*this.frogCalls.length);
  if(index===this.lastFrogCall)index=(index+1)%this.frogCalls.length;this.lastFrogCall=index;
  const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),pan=this.ctx.createStereoPanner();
  source.buffer=this.frogCalls[index];gain.gain.value=.38+Math.random()*.12;pan.pan.value=Math.random()*1.4-.7;
  source.connect(gain);gain.connect(pan);pan.connect(this.master);source.onended=()=>{source.disconnect();gain.disconnect();pan.disconnect()};source.start(time);
 }
 victoryCroak(time,position){
  const clip=this.frogCalls[0];if(!clip)return;
  let peak=0;for(let channel=0;channel<clip.numberOfChannels;channel++){const samples=clip.getChannelData(channel);for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]))}
  const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),pan=this.ctx.createStereoPanner();
  source.buffer=clip;gain.gain.value=Math.min(8,.6/Math.max(.01,peak));pan.pan.value=position;
  // Foreground call bypasses the ambience compressor, with a controlled peak.
  source.connect(gain);gain.connect(pan);pan.connect(this.ctx.destination);this.quietUntil=time+clip.duration+.3;
  source.onended=()=>{source.disconnect();gain.disconnect();pan.disconnect()};source.start(time);
 }
 // Preserve the selected splash, skipping its 240 ms of leading silence.
 loadSplash(){
  if(this.splashLoading)return this.splashLoading;
  const bytes=Uint8Array.from(atob(POND_SPLASH_MP3),char=>char.charCodeAt(0));
  this.splashLoading=this.ctx.decodeAudioData(bytes.buffer)
   .then(recording=>{this.splashBuffer=recording})
   .catch(error=>{console.warn('Tiny splash could not decode:',error);this.splashLoading=null});
  return this.splashLoading;
 }
 splash(time,pan){
  // Never substitute an electronic burst when the recording is still loading.
  if(!this.splashBuffer){this.loadSplash();return}
  const a=this.ctx,source=a.createBufferSource(),gain=a.createGain(),p=a.createStereoPanner();
  source.buffer=this.splashBuffer;gain.gain.value=.9;p.pan.value=pan;
  source.connect(gain);gain.connect(p);p.connect(this.master);
  source.onended=()=>{source.disconnect();gain.disconnect();p.disconnect()};source.start(time,.24);
 }
 croak(time,volume=.07,pan=0,pitch=190){for(let i=0;i<3;i++){const at=time+i*.045;this.tone(at,.09,pitch*(1+i*.08),pitch*.64,volume,'triangle',pan);this.tone(at,.075,pitch*2.1,pitch*1.35,volume*.22,'sine',pan)}}
 play(kind,x=600){if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;const at=this.ctx.currentTime,pan=Math.max(-.8,Math.min(.8,(x-600)/750));if(kind==='celebrate'){this.victoryCroak(at,pan)}else if(kind==='bite'){this.tone(at,.09,850,420,.025,'triangle',pan)}else if(kind==='warning'){this.tone(at,.15,420,500,.035,'sine',pan);this.tone(at+.2,.18,500,650,.035,'sine',pan)}else if(kind==='buzz'){this.tone(at,.14,620,660,.009,'sawtooth',pan);this.tone(at,.14,930,960,.003,'sine',pan)}else if(kind==='sneeze'){this.noiseBurst(at,.13,2600,.12,pan);this.tone(at+.015,.1,260,150,.025,'triangle',pan)}else if(kind==='splash'){this.splash(at,pan)}else if(kind==='tongue'){this.croak(at,.075,pan,210+Math.random()*25);this.noiseBurst(at,.045,2200,.035,pan)}else if(kind==='hop'){this.noiseBurst(at,.075,900,.055,pan)}else if(kind==='gold'||kind==='catch'){this.tone(at,.12,kind==='gold'?1000:720,kind==='gold'?1500:900,.035,'sine',pan)}}
 ambience(){if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;const now=this.ctx.currentTime;if(now<(this.quietUntil||0))return;if(now>=this.nextCricket){const pan=Math.random()*1.6-.8,pitch=3500+Math.random()*1300;for(let i=0;i<4;i++)this.tone(now+i*.085,.045,pitch,pitch*.96,.009,'sine',pan);this.nextCricket=now+.65+Math.random()*1.4}if(now>=this.nextFrog){this.pondCall(now);this.nextFrog=now+7+Math.random()*5}}
}
const pondAudio=new PondAudio();
