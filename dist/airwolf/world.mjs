// The three open battlefields: ground shape, roads, sites and mission lists.
// No drawing and no three.js here, so the tests can run it in Node.
export const HALF=182;     // the helicopter is turned back beyond this
export const SIZE=480;     // width of the drawn ground
export const WATER=-1.1;

export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(lo,hi,v)=>{const t=clamp((v-lo)/(hi-lo),0,1);return t*t*(3-2*t);};
export const seeded=seed=>()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const hash=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
export function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j;
  const u=f*f*f*(f*(f*6-15)+10),v=g*g*g*(g*(g*6-15)+10);
  return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}
export function fbm(x,y,octaves=4){
  let sum=0,amp=.5,total=0;
  for(let i=0;i<octaves;i++){sum+=amp*noise(x,y);total+=amp;amp*=.5;[x,y]=[x*1.62-y*1.18+7.3,x*1.18+y*1.62+3.1];}
  return sum/total;
}
export const riverX=z=>18+38*Math.sin(z*.021);

// Sites expand into units; each unit may carry the id of the mission it counts for.
const at=(x,z,list)=>list.map(([kind,dx,dz,mission,extra])=>({kind,x:x+dx,z:z+dz,mission,...extra}));
const radar=(x,z,guard)=>at(x,z,[['radar',0,0,'radar'],...guard]);

export const ops=[
  {
    name:'Valley Run',boss:'Nightfall',bossAt:{x:30,z:-140},theme:'valley',home:{x:-62,z:148},
    brief:'An occupied river valley. Blind the radar net first: their missile batteries cannot lock without it. Bring four downed pilots home.',
    missions:[
      {id:'radar',title:'Blind the radar net',hint:'Destroy the radars. Missile batteries near a dead radar go silent.',need:3},
      {id:'rescue',title:'Bring back the pilots',hint:'Hover over a pilot to drop the rope and reel them up. Land at base to deliver.',need:4},
      {id:'depot',title:'Burn the fuel dump',hint:'Destroy the storage tanks. Rockets work best.',need:3},
      {id:'convoy',title:'Stop the convoy',hint:'Four trucks are running the valley road under tank escort.',need:4}
    ],
    roads:[[[-230,-38],[-100,-10],[0,-20],[92,-10],[230,-40]],[[-62,148],[-52,92],[-82,40],[-100,-10]],[[92,-10],[120,-40],[115,-75]]],
    units:[
      ...radar(-112,60,[['aa',12,9],['sam',-13,8],['crateAmmo',3,-13]]),
      ...radar(97,24,[['aa',-12,-8],['sam',13,6],['tank',4,15]]),
      ...radar(-76,-86,[['aa',-12,6],['aa',13,2],['sam',2,-15],['crateHull',-8,-13]]),
      ...at(115,-78,[['tankFarm',-8,-6,'depot'],['tankFarm',8,-7,'depot'],['tankFarm',0,8,'depot'],['aa',-18,6],['aa',18,5],['tower',17,-16],['sam',-20,-16],['barracks',20,18]]),
      ...at(0,0,[['pilot',-132,-22,'rescue'],['pilot',104,118,'rescue'],['pilot',-124,-134,'rescue'],['pilot',74,-138,'rescue'],
        ['aa',-142,-34],['tank',115,104],['tank',-112,-124],['aa',86,-128]]),
      ...at(0,0,[['truck',-60,-15,'convoy',{route:0,along:170}],['truck',-60,-15,'convoy',{route:0,along:160}],['truck',-60,-15,'convoy',{route:0,along:150}],['truck',-60,-15,'convoy',{route:0,along:140}],['tank',0,0,undefined,{route:0,along:181}]]),
      ...at(-46,36,[['hut',0,0],['hut',11,-5],['hut',5,11],['hut',-9,10],['crateFuel',14,8]]),
      ...at(0,0,[['crateFuel',-140,20],['crateFuel',140,-30],['crateFuel',-20,-120],['crateFuel',120,80],['crateAmmo',88,72],['crateAmmo',-150,-90],['crateHull',150,-120],
        ['heli',60,-60],['heli',-80,-50]])
    ]
  },
  {
    name:'Canyon Run',boss:'Vulture',bossAt:{x:0,z:0},theme:'canyon',home:{x:-140,z:136},
    brief:'Mesa country, and every ridge hides a launcher. Break open two prison camps, lift the crew out and recover three flight recorders.',
    missions:[
      {id:'radar',title:'Blind the ridge radars',hint:'Destroy the radars. Missile batteries near a dead radar go silent.',need:3},
      {id:'launcher',title:'Wreck the launch trucks',hint:'Three heavy launchers are parked in side canyons.',need:3},
      {id:'rescue',title:'Free the crew',hint:'Shoot open the prison blocks, then winch up the crew and fly them home.',need:6},
      {id:'recorder',title:'Recover flight recorders',hint:'Hover over each orange recorder to winch it aboard.',need:3}
    ],
    roads:[[[-140,136],[-96,96],[-70,30],[-10,6],[60,-20],[112,-84],[150,-230]],[[-70,30],[-120,-20],[-118,-96]],[[-10,6],[30,70],[104,104]]],
    units:[
      ...radar(-74,62,[['aa',12,10],['sam',-13,-8]]),
      ...radar(66,-26,[['aa',-13,8],['aa',12,11],['sam',13,-9],['tank',0,16]]),
      ...radar(-40,-122,[['aa',-13,2],['sam',12,8],['crateAmmo',0,14]]),
      ...at(0,0,[['launcher',-152,-8,'launcher'],['launcher',138,24,'launcher'],['launcher',32,-146,'launcher'],
        ['aa',-142,-18],['tank',-148,8],['aa',128,34],['tank',128,14],['aa',42,-136],['tank',22,-136]]),
      ...at(-118,-98,[['prison',0,0],['tower',-13,-11],['aa',14,-8],['aa',-14,10],['barracks',14,13]]),
      ...at(106,106,[['prison',0,0],['tower',13,-12],['aa',-14,8],['sam',15,10],['barracks',-15,-12]]),
      ...at(0,0,[['recorder',20,126,'recorder'],['recorder',146,-118,'recorder'],['recorder',-10,-60,'recorder'],
        ['aa',30,134],['tank',134,-126],['aa',-20,-50]]),
      ...at(0,0,[['crateFuel',-100,20],['crateFuel',40,40],['crateFuel',-80,-60],['crateFuel',150,70],['crateFuel',90,-130],['crateAmmo',-30,96],['crateAmmo',146,-60],['crateHull',-150,-60],['crateHull',60,140],
        ['tank',-20,10,undefined,{route:0,along:170}],['tank',0,0,undefined,{route:0,along:290}],['heli',0,-90],['heli',90,40],['heli',-100,-40]])
    ]
  },
  {
    name:'Midnight Raid',boss:'Eclipse',bossAt:{x:0,z:0},theme:'night',home:{x:-150,z:-142},
    brief:'A coastal air base after dark. Cut the power to black out its gunners, wreck the parked jets and lift four agents out of the cells.',
    missions:[
      {id:'radar',title:'Blind the coast radars',hint:'Destroy the radars. Missile batteries near a dead radar go silent.',need:2},
      {id:'power',title:'Cut the power',hint:'Destroy both generators. Gunners shoot wild in the dark.',need:2},
      {id:'jets',title:'Wreck the parked jets',hint:'Five strike jets sit on the flight line beside the runway.',need:5},
      {id:'bunker',title:'Crack the command bunker',hint:'Thick concrete. Save rockets and missiles for it.',need:1},
      {id:'rescue',title:'Lift out the agents',hint:'Shoot open the cell block, winch up the agents and fly them home.',need:4}
    ],
    roads:[[[-150,-142],[-104,-96],[-92,-20],[-96,70],[-60,128],[20,140]],[[-92,-20],[-40,-26]]],
    units:[
      ...radar(96,-118,[['aa',-12,8],['sam',12,8],['tank',-4,-14]]),
      ...radar(92,122,[['aa',-13,-4],['aa',10,-12],['sam',13,7]]),
      ...at(-118,4,[['power',-7,0,'power'],['power',9,0,'power'],['aa',-20,-10],['aa',20,12],['tower',20,-13]]),
      ...at(0,0,[0,1,2,3,4].map(i=>['jet',36,-52+i*22,'jets'])),
      ...at(68,0,[['hangar',0,-46],['hangar',0,-16],['hangar',0,14],['hangar',0,44],['sam',16,-62],['sam',16,62],['aa',-14,-66],['aa',-14,60],['tower',16,0]]),
      ...at(10,142,[['bunker',0,0,'bunker'],['aa',-15,-8],['aa',15,-8],['tank',0,-18],['sam',-20,8]]),
      ...at(-70,92,[['prison',0,0,undefined,{hold:4}],['tower',13,11],['aa',13,-11],['tank',-15,4]]),
      ...at(0,0,[['crateFuel',-140,-60],['crateFuel',-20,-130],['crateFuel',-140,90],['crateFuel',112,40],['crateFuel',40,104],['crateAmmo',-60,-80],['crateAmmo',112,-60],['crateAmmo',-30,60],['crateHull',-150,40],['crateHull',50,-144],
        ['tank',0,0,undefined,{route:0,along:160}],['heli',20,-90],['heli',-40,40],['heli',60,80]])
    ]
  }
];

const flats=ops.map(op=>[
  {...op.home,r:15,f:13},
  ...op.units.filter(u=>!/^(pilot|recorder|crate|heli|truck)/.test(u.kind)&&u.route===undefined)
    .map(u=>({x:u.x,z:u.z,r:{hangar:13,prison:9,bunker:11,power:9,tankFarm:7}[u.kind]||4.5,f:9}))
]);
const seg=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
// Rounded road lines, so neither the drawn surface nor the traffic has corners.
const curve=points=>{
  const out=[],n=points.length;
  for(let i=0;i<n-1;i++){
    const p=[points[Math.max(0,i-1)],points[i],points[i+1],points[Math.min(n-1,i+2)]];
    for(let k=0;k<12;k++){
      const t=k/12;
      out.push([0,1].map(c=>.5*(2*p[1][c]+(p[2][c]-p[0][c])*t+(2*p[0][c]-5*p[1][c]+4*p[2][c]-p[3][c])*t*t+(3*p[1][c]-p[0][c]-3*p[2][c]+p[3][c])*t*t*t)));
    }
  }
  out.push(points[n-1]);
  return out;
};
export const roads=ops.map(op=>op.roads.map(curve));
export function roadGap(i,x,z){
  let best=1e9;
  for(const line of roads[i])for(let k=0;k<line.length-1;k++)best=Math.min(best,seg(x,z,line[k],line[k+1]));
  return best;
}
export function along(i,route,distance){
  const line=roads[i][route];
  let left=Math.max(0,distance);
  for(let k=0;k<line.length-1;k++){
    const a=line[k],b=line[k+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(left<=len||k===line.length-2){
      const t=Math.min(1,left/len);
      return {x:mix(a[0],b[0],t),z:mix(a[1],b[1],t),heading:Math.atan2(a[0]-b[0],a[1]-b[1])};
    }
    left-=len;
  }
}
function shape(i,x,z,detail){
  const rim=smooth(HALF-8,SIZE/2-8,Math.max(Math.abs(x),Math.abs(z)));
  const broad=fbm(x*.011+i*31,z*.011+9,3);
  if(i===0){
    let h=.8+broad*7+(detail?(fbm(x*.055,z*.055,4)-.5)*3.4:0);
    h+=rim*(22+fbm(x*.03,z*.03,4)*30);
    return h;
  }
  if(i===1){
    const n=fbm(x*.0145+4,z*.0145+17,4)+.035*(detail?fbm(x*.11,z*.11,3)-.5:0)+rim*.35;
    // Two shelves of sandstone with talus at the foot.
    return .9+broad*2.4+6.2*smooth(.55,.585,n)+1.3*smooth(.5,.56,n)+6*smooth(.625,.655,n)+rim*14
      +(detail?(fbm(x*.08,z*.08,4)-.5)*1.9:0);
  }
  const inland=smooth(-60,-150,x)*9*broad+rim*(x<100?17:0)*fbm(x*.03,z*.03,4)*2;
  const shore=smooth(126,150,x+9*(fbm(z*.03,3,3)-.5)*2);
  return mix(.75+inland+(detail?(fbm(x*.06,z*.06,4)-.5)*1.5:0),-5.5,shore);
}
export function ground(i,x,z){
  let h=shape(i,x,z,true);
  // Runway apron on the last map is graded flat.
  if(i===2)h=mix(h,.7,smooth(26,0,Math.max(-62-x,x-92,Math.abs(z)-122)));
  const r=roadGap(i,x,z);
  if(r<11)h=mix(h,shape(i,x,z,false)*(i===1?.35:1)+(i===1?.9:0),smooth(11,4,r));
  for(const f of flats[i]){
    const d=Math.hypot(x-f.x,z-f.z);
    if(d<f.r+f.f)h=mix(h,i===1?2.1:i===2?.75:Math.max(1,shape(i,f.x,f.z,false)),smooth(f.r+f.f,f.r,d));
  }
  if(i===0){
    const d=Math.abs(x-riverX(z))+2.5*(noise(x*.14,z*.14)-.5);
    h=mix(h,-3.3,smooth(13,5.5,d));
  }
  return h;
}
// Height grid shared by the renderer and the rules (cheap to sample).
export const CELLS=300;
export function buildGrid(i){
  const n=CELLS+1,data=new Float32Array(n*n),step=SIZE/CELLS;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)data[r*n+c]=ground(i,c*step-SIZE/2,r*step-SIZE/2);
  const sample=(x,z)=>{
    const u=clamp((x+SIZE/2)/step,0,CELLS-.001),v=clamp((z+SIZE/2)/step,0,CELLS-.001);
    const c=u|0,r=v|0,f=u-c,g=v-r;
    return mix(mix(data[r*n+c],data[r*n+c+1],f),mix(data[r*n+n+c],data[r*n+n+c+1],f),g);
  };
  return {data,n,step,sample};
}
