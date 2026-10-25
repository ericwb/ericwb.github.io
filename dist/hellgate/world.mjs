export const SIZE=4;
// North is the top. Open areas loop around the central reactor.
export const PLAN=[
'#####################',
'#....#..............#',
'#....#...#..........#',
'#........#.....#....#',
'#....#...#.....#....#',
'###.###.###.####.####',
'#.........#.........#',
'#....#....#....#....#',
'#....#.........#....#',
'#....#....#.........#',
'##.#####.####.####.##',
'#.........#.........#',
'#...##....#....##...#',
'#...................#',
'#...##....#....##...#',
'###.###.#####.###.###',
'#.........#.........#',
'#....#....#....#....#',
'#....#.........#....#',
'#.........#.........#',
'#####################'];
export const SPAWN={x:2*SIZE,z:18*SIZE};
export const EXIT={x:18*SIZE,z:2*SIZE};
export const KEY_POSITIONS=[[2,2],[18,18]];
export const ENEMY_POSITIONS=[[3,13,'imp'],[7,17,'brute'],[8,13,'imp'],[2,8,'imp'],[7,7,'brute'],[12,8,'imp'],[17,13,'imp'],[18,17,'brute'],[13,18,'imp'],[17,7,'brute'],[13,3,'imp'],[3,3,'brute'],[7,3,'imp'],[18,3,'imp'],[12,12,'imp'],[18,9,'imp']];
export function solid(x,z,r=.32){for(let dz of [-r,r])for(let dx of [-r,r]){const row=PLAN[Math.floor((z+dz)/SIZE+.5)],c=Math.floor((x+dx)/SIZE+.5);if(!row||row[c]===undefined||row[c]==='#')return true}return false}
export function visible(a,b){const d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(d/.3);for(let i=1;i<n;i++)if(solid(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.05))return false;return true}
export function slide(p,dx,dz,r=.32){if(!solid(p.x+dx,p.z,r))p.x+=dx;if(!solid(p.x,p.z+dz,r))p.z+=dz}
export function pathStep(a,b){const sx=Math.round(a.x/SIZE),sz=Math.round(a.z/SIZE),tx=Math.round(b.x/SIZE),tz=Math.round(b.z/SIZE);const q=[[tx,tz]],seen=new Set([tx+','+tz]),parent=new Map();for(let i=0;i<q.length;i++){const [x,z]=q[i];if(x===sx&&z===sz){const n=parent.get(x+','+z);return n?{x:n[0]*SIZE,z:n[1]*SIZE}:b}for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,k=nx+','+nz;if(PLAN[nz]?.[nx]!=='.'||seen.has(k))continue;seen.add(k);parent.set(k,[x,z]);q.push([nx,nz])}}return a}
