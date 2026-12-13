// "Helicopter Rotor Loop" by qubodup, CC0, https://freesound.org/s/187681/
// Decode once and run on the audio clock, including across render stalls.
export function createRotor(context) {
  const output=context.createGain();
  output.gain.value=0;
  output.connect(context.destination);
  const body=context.createBiquadFilter();
  body.type='lowshelf';
  body.frequency.value=180;
  body.gain.value=3;
  body.connect(output);
  const engine=context.createBufferSource();
  engine.loop=true;
  engine.connect(body);
  const ready=fetch(new URL('./rotor.mp3',import.meta.url))
    .then(response=>response.arrayBuffer())
    .then(bytes=>context.decodeAudioData(bytes))
    .then(buffer=>{
      // Overlap the edges to take out any padding left by the MP3 decoder.
      const fade=Math.round(buffer.sampleRate*.05);
      for(let channel=0;channel<buffer.numberOfChannels;channel++){
        const data=buffer.getChannelData(channel);
        for(let i=0;i<fade;i++){
          const end=data.length-fade+i;
          data[end]+=(data[i]-data[end])*i/fade;
        }
      }
      engine.buffer=buffer;
      engine.loopStart=fade/buffer.sampleRate;
      engine.start(0,engine.loopStart);
    });
  ready.catch(error=>console.warn('Rotor audio unavailable',error));
  // Wind rush builds separately, so accelerating doesn't turn the rotors into a siren.
  const wind=context.createBufferSource();
  wind.buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
  const data=wind.buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  const low=context.createBiquadFilter(),rush=context.createGain();
  low.type='lowpass';
  low.Q.value=-4;
  rush.gain.value=0;
  wind.loop=true;
  wind.connect(low).connect(rush).connect(output);
  wind.start();
  let last=-1;
  return (player,active)=>{
    const now=context.currentTime;
    if(active && now-last<.04)return;
    last=now;
    const speed=Math.min(1,Math.hypot(player.vLane,player.vProgress)/30);
    const load=Math.min(1,speed+.35*Math.abs(player.bank)+.24*Math.max(0,player.lift));
    output.gain.setTargetAtTime(active ? .48+.23*load:0,now,active ? .09:.022);
    engine.playbackRate.setTargetAtTime(.94+.095*load+.025*player.lift,now,.18);
    low.frequency.setTargetAtTime(380+1900*speed,now,.15);
    rush.gain.setTargetAtTime(.19*speed*speed,now,.11);
  };
}
