// Work in camera coordinates before mirroring. Only close short horizontal
// notches in the upper sleeve, never open edges or the space below an arm.
export function closeShoulderGaps(mask, points) {
  const {data,width:w,height:h} = mask;
  const a = points[11], b = points[12];
  if (!a || !b || a.visibility < .5 || b.visibility < .5) return;
  const span = Math.abs(a.x-b.x)*w;
  if (span < 30) return;
  const mid = (a.x+b.x)*w/2;
  const maxGap = Math.floor(.23*span);
  const depth = Math.round(.13*span);
  const cloth = i => data[i]>100 && data[i+1]>180 && data[i+2]<24;
  for (const index of [11,12]) {
    const s = points[index], e = points[index+2];
    if (!e || e.visibility < .5) continue;
    const dx = (e.x-s.x)*w, dy = (e.y-s.y)*h;
    const side = Math.sign(s.x*w-mid);
    if (dx*side < .25*span || Math.abs(dy) > Math.abs(dx)*.85) continue;
    const outer = s.x*w+side*Math.min(Math.abs(dx)*.85,.52*span);
    const inner = mid+side*.34*span;
    const x0 = Math.max(0,Math.round(Math.min(inner,outer)));
    const x1 = Math.min(w-1,Math.round(Math.max(inner,outer)));
    const y0 = Math.max(0,Math.round(s.y*h-.32*span));
    const y1 = Math.min(h-depth-1,Math.round(s.y*h+.09*span));
    // Scan down so a repaired row can never support another fill.
    for (let y=y0; y<=y1; y++) {
      let edge = -1;
      for (let x=x0; x<=x1; x++) {
        const i = (y*w+x)*4;
        if (cloth(i)) {
          if (edge>=0 && x-edge>1 && x-edge<=maxGap+1) {
            for (let k=edge+1; k<x; k++) {
              const j = (y*w+k)*4;
              data[j] = Math.max(data[j],160);
              data[j+1] = 255;
            }
          }
          edge = x;
        } else if (data[i+2]>20 || !cloth(i+4*w*depth) ||
          Math.abs(y-s.y*h-(x-s.x*w)*dy/dx)>.235*span) {
          edge = -1;
        }
      }
    }
  }
}
