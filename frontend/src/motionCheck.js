// Keep only numeric counters. No camera pixels or positions leave the renderer.
export function newCheck(start) {
  return {start, frames:0, both:0, sideways:0, overhead:0, crossed:0, down:0,
    probes:0, thin:0, lastProbe:-Infinity};
}

export function countFit(check, fit) {
  check.frames++;
  if (fit.detailedHands.every(Boolean)) check.both++;
  if (!fit.hasSleeves || !fit.frontArms.every(Boolean)) return;
  const [a,b]=[fit.leftArm,fit.rightArm];
  const [x,y,u,v]=fit.shoulders;
  const s=fit.span;
  if (a[2]<x-.7*s && b[2]>u+.7*s &&
      Math.abs(a[3]-y)<.38*s && Math.abs(b[3]-v)<.38*s) check.sideways++;
  if (a[3]<y-.65*s && b[3]<v-.65*s) check.overhead++;
  if (a[3]>y+.65*s && b[3]>v+.65*s) check.down++;
  if (a[2]>b[2] && a[3]>y && b[3]>v && a[3]<y+1.25*s && b[3]<v+1.25*s) check.crossed++;
}

// Probe the rendered sleeve centerlines away from the face and wrists.
// A low alpha is a review flag. A pass cannot rule out leaks at the edges.
export function sleeveProbes(fit,w,h) {
  if (!fit.hasSleeves || !fit.partsReady) return [];
  const arms=[fit.leftArm,fit.rightArm], points=[];
  arms.forEach(([ex,ey,wx,wy],side)=>{
    if (!fit.frontArms[side]) return;
    const [sx,sy]=fit.shoulders.slice(side*2);
    const sample=(x,y)=>{
      if (x<0 || x>=w || y<0 || y>=h) return;
      if (Math.abs(x-fit.faceX)<.34*fit.span && y<fit.jaw+.18*fit.span) return;
      if (arms.some((arm,i)=>fit.frontArms[i] && Math.hypot(x-arm[2],y-arm[3])<.38*fit.span)) return;
      points.push([Math.floor(x),h-1-Math.floor(y)]);
    };
    for (const t of [.22,.48,.68]) sample(sx+t*(ex-sx),sy+t*(ey-sy));
    if (!fit.shortSleeves) for (const t of [.15,.38,.6]) sample(ex+t*(wx-ex),ey+t*(wy-ey));
  });
  return points;
}

// Read just the transparent overlay, after drawing and before the canvas is
// presented. Poll a GPU fence on later frames instead of waiting for the GPU.
export function createProbeReader(gl) {
  let pending;
  function clear() {
    if (!pending) return;
    gl.deleteSync(pending.sync);
    gl.deleteBuffer(pending.buffer);
    pending=null;
  }
  function update(check,fit,w,h) {
    if (pending && pending.check!==check) clear();
    if (pending) {
      const status=gl.clientWaitSync(pending.sync,0,0);
      if (status===gl.TIMEOUT_EXPIRED) return;
      if (status!==gl.WAIT_FAILED) {
        const data=new Uint8Array(pending.size);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pending.buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,data);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
        for (let i=3;i<data.length;i+=4) {
          check.probes++;
          if (data[i]<200) check.thin++;
        }
      }
      clear();
    }
    const now=performance.now();
    if (now-check.lastProbe<500 || gl.isContextLost()) return;
    check.lastProbe=now;
    const points=sleeveProbes(fit,w,h);
    if (!points.length) return;
    const buffer=gl.createBuffer(), size=4*points.length;
    if (!buffer) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,size,gl.STREAM_READ);
    points.forEach(([x,y],i)=>gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,4*i));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if (sync) pending={sync,buffer,size,check};
    else gl.deleteBuffer(buffer);
  }
  return {update,clear};
}
