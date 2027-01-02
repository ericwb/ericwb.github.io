// Where to draw an off-screen arrow. (dx, dy) is the on-screen direction to the
// target; the result is always inside the play area and clear of the minimap.
export function edgePoint(dx,dy,w,h,top,map,pad=40){
  const cx=w/2,cy=(h+top)/2,l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
  const r=Math.min((w/2-pad)/Math.max(Math.abs(dx),1e-6),((h-top)/2-pad)/Math.max(Math.abs(dy),1e-6));
  let x=cx+dx*r,y=cy+dy*r;
  const left=w-map-pad,above=h-map-pad;
  if(x>left&&y>above){if(x-left<y-above)x=left;else y=above;}
  return {x,y,angle:Math.atan2(dy,dx)};
}
