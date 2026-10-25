// KVX surface decoder and smooth surface-net mesher. Coordinates retain KVX pivots.
export function decodeKvx(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),size=v.getUint32(0,true),sx=v.getUint32(4,true),sy=v.getUint32(8,true),sz=v.getUint32(12,true);
 if(bytes.length<800||size+4>bytes.length-768||sx<1||sy<1||sz<1||sx>256||sy>256||sz>256)throw new Error('Invalid KVX model');
 const pivot=[v.getInt32(16,true)/256,v.getInt32(20,true)/256,v.getInt32(24,true)/256],grid=new Uint16Array(sx*sy*sz),xy=28+(sx+1)*4,palette=bytes.subarray(bytes.length-768);
 for(let x=0;x<sx;x++)for(let y=0;y<sy;y++){
  const base=28+v.getUint32(28+x*4,true);let p=base+v.getUint16(xy+(x*(sy+1)+y)*2,true),end=base+v.getUint16(xy+(x*(sy+1)+y+1)*2,true),lastEnd=0,lastColor=0,lastFlags=32;
  if(end>size+4||end<p)throw new Error('Invalid KVX column');
  while(p<end){const z=bytes[p],length=bytes[p+1],flags=bytes[p+2];if(p+3+length>end||z+length>sz)throw new Error('Invalid KVX slab');
   if(!(lastFlags&32)&&!(flags&16))for(let zz=lastEnd;zz<z;zz++)grid[x+sx*(y+sy*zz)]=lastColor;
   for(let i=0;i<length;i++)grid[x+sx*(y+sy*(z+i))]=bytes[p+3+i]+1;
   lastEnd=z+length;lastColor=bytes[p+2+length]+1;lastFlags=flags;p+=3+length;
  }
 }
 return {sx,sy,sz,pivot,grid,palette};
}
const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
export function meshVoxels(model){
 const {sx,sy,sz,pivot,grid,palette}=model,nx=sx+1,ny=sy+1,vertices=new Int32Array(nx*ny*(sz+1)).fill(-1),positions=[],colors=[],indices=[];
 const sample=(x,y,z)=>x<0||y<0||z<0||x>=sx||y>=sy||z>=sz?0:grid[x+sx*(y+sy*z)];
 const cell=(x,y,z)=>vertices[x+1+nx*(y+1+ny*(z+1))];
 const samples=new Uint16Array(8);
 for(let z=-1;z<sz;z++)for(let y=-1;y<sy;y++)for(let x=-1;x<sx;x++){
  let mask=0,red=0,green=0,blue=0,count=0;
  for(let c=0;c<8;c++){const value=sample(x+(c&1),y+((c>>1)&1),z+((c>>2)&1));samples[c]=value;if(value){mask|=1<<c;const p=(value-1)*3;red+=palette[p]/63;green+=palette[p+1]/63;blue+=palette[p+2]/63;count++}}
  if(mask===0||mask===255)continue;let px=0,py=0,pz=0,n=0;
  for(const [a,b]of edges)if(Boolean(samples[a])!==Boolean(samples[b])){px+=((a&1)+(b&1))*.5;py+=(((a>>1)&1)+((b>>1)&1))*.5;pz+=(((a>>2)&1)+((b>>2)&1))*.5;n++}
  const i=positions.length/3;vertices[x+1+nx*(y+1+ny*(z+1))]=i;
  positions.push(x+px/n+.5-pivot[0],pivot[2]-(z+pz/n+.5),-(y+py/n+.5-pivot[1]));
  colors.push(Math.pow(Math.min(1,red/count),2.2),Math.pow(Math.min(1,green/count),2.2),Math.pow(Math.min(1,blue/count),2.2));
 }
 function quad(cells,inside){const q=cells.map(p=>cell(...p));if(q.some(i=>i<0))return;if(inside)indices.push(q[0],q[2],q[1],q[0],q[3],q[2]);else indices.push(q[0],q[1],q[2],q[0],q[2],q[3])}
 for(let z=0;z<sz;z++)for(let y=0;y<sy;y++)for(let x=-1;x<sx;x++)if(Boolean(sample(x,y,z))!==Boolean(sample(x+1,y,z)))quad([[x,y,z],[x,y-1,z],[x,y-1,z-1],[x,y,z-1]],!!sample(x,y,z));
 for(let z=0;z<sz;z++)for(let y=-1;y<sy;y++)for(let x=0;x<sx;x++)if(Boolean(sample(x,y,z))!==Boolean(sample(x,y+1,z)))quad([[x,y,z],[x,y,z-1],[x-1,y,z-1],[x-1,y,z]],!!sample(x,y,z));
 for(let z=-1;z<sz;z++)for(let y=0;y<sy;y++)for(let x=0;x<sx;x++)if(Boolean(sample(x,y,z))!==Boolean(sample(x,y,z+1)))quad([[x,y,z],[x-1,y,z],[x-1,y-1,z],[x,y-1,z]],!!sample(x,y,z));
 return {positions:new Float32Array(positions),colors:new Float32Array(colors),indices:new Uint32Array(indices)};
}
