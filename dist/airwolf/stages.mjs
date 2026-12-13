export const stages=[
  {name:'Valley Run',boss:'Nightfall',duration:108,sectors:['Valley','Crossing','Blockade'],
    brief:'Fly over gold and blue crates for cannon and missile upgrades. Rescue pilots for repairs. Knock out radar dishes to silence nearby turrets.'},
  {name:'Canyon Run',boss:'Vulture',duration:120,sectors:['Red Rock','Narrows','High Pass'],
    brief:'Follow the bends and avoid the cliff edges. Look for upgrades on the canyon floor and watch for Vulture’s flanking jets.'},
  {name:'Midnight Raid',boss:'Eclipse',duration:132,sectors:['Perimeter','Runway','Citadel'],
    brief:'Break through the airfield defenses. Collect crates between patrols, then dodge Eclipse’s rotating volleys and escort gunships.'}
];
export const tile=176;
export const angle=p=>p*2*Math.PI/tile;
export const river=p=>9+4.6*Math.sin(angle(p))+.85*Math.sin(angle(p)*4);
export function canyon(p){
  const a=angle(p);
  const center=5.3*Math.sin(a)+3.1*Math.sin(2*a);
  const radius=13+2.7*Math.sin(3*a)+1.45*Math.cos(5*a);
  return {left:center-radius,right:center+radius,center};
}
export function road(p,level=1){
  if(level===2)return canyon(p).center-3;
  if(level===3)return -9;
  return -10+3*Math.sin(angle(p)*2);
}

// Include the whole pad and clearance for changes in the shore over its depth.
// The banks and the canyon renderer use the same coordinates as placement.
export function groundLane(level,progress,wanted,radius){
  let left=-17+radius,right=17-radius,bank=Infinity;
  for(let i=-Math.ceil(radius)-1;i<=Math.ceil(radius)+1;i++){
    if(level===1)bank=Math.min(bank,river(progress+i)-3.85-radius);
    if(level===2){
      const walls=canyon(progress+i);
      left=Math.max(left,walls.left+radius+1);
      right=Math.min(right,walls.right-radius-1);
    }
  }
  return Math.max(left,Math.min(wanted,right,bank));
}
// Reserve escape space where the curtain reaches the helicopter. The bend
// visible under the boss now is not necessarily where the player will dodge.
export function dodgeGap(level,width,progress,lane){
  let left=-width+4,right=width-4;
  if(level===2){
    const walls=canyon(progress);
    left=Math.max(left,walls.left+4);
    right=Math.min(right,walls.right-4);
  }
  const target=lane+(lane<(left+right)/2?8:-8);
  return Math.max(left,Math.min(right,target));
}
export const guns=['Single','Twin','Triple'];
export const reload=[3.2,2.2,1.5];
export function collect(player,kind){
  if(player[kind]<2){
    player[kind]++;
    return kind==='gun'?guns[player.gun].toUpperCase()+' CANNON':'MISSILES · '+reload[player.rocket].toFixed(1)+' s RELOAD';
  }
  const heal=Math.min(150-player.hp,20);
  player.hp+=heal;
  return heal?'HULL +'+heal:'SUPPLY BONUS';
}
export function volley(rank,side){
  return rank===2?[-1,0,1]:rank===1?[-1,1]:[side];
}
