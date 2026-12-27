import { fabricLight } from './fabricLight.js';

// The model unpads its output. Map the mirrored webcam crop back to
// shoulder-local coordinates before the original pose changes.
export function referencePose(points, width, height, x, crop) {
  const [a,b] = [11,12].map(i => [1-(points[i].x*width-x)/crop,points[i].y])
    .sort((l,r)=>l[0]-r[0]);
  const dx = (b[0]-a[0])*crop/height, dy = b[1]-a[1];
  if (!(dx>.12 && Math.abs(dy)<.36*dx)) throw Error('Face forward with level shoulders.');
  return {cx:(a[0]+b[0])/2,cy:(a[1]+b[1])/2,dx,dy};
}

// Reject skin, background and accessories. Erode by a few pixels and
// feather inwards so an uncertain edge falls back to the catalog fabric.
export function maskPanel(pixels, labels, w, h) {
  const distance = new Uint8Array(w*h);
  for (let y=1;y<h-1;y++) for (let x=1;x<w-1;x++) {
    const i=y*w+x;
    if (labels[4*i+1]>200) distance[i]=Math.min(16,1+Math.min(distance[i-1],distance[i-w]));
  }
  let count=0;
  for (let i=w*h-1;i>=0;i--) {
    if (distance[i]) distance[i]=Math.min(distance[i],1+Math.min(distance[i+1],distance[i+w]));
    const alpha = Math.min(255,Math.max(0,(distance[i]-4)*24));
    pixels[4*i+3]=alpha;
    if (!alpha) pixels.fill(0,4*i,4*i+3);
    count+=alpha/255;
  }
  return count/(w*h);
}

export async function reconstruct(blob, pose, parts) {
  const image = await createImageBitmap(blob);
  const canvas=document.createElement('canvas');
  const w=canvas.width=384, h=canvas.height=480;
  const ctx=canvas.getContext('2d');
  try {
    const dx=pose.dx*image.height, dy=pose.dy*image.height;
    const scale=320/(dx*dx+dy*dy);
    ctx.translate(w/2,48);
    ctx.transform(dx*scale,-dy*scale,dy*scale,dx*scale,0,0);
    ctx.translate(-pose.cx*image.width,-pose.cy*image.height);
    ctx.drawImage(image,0,0);
  } finally { image.close(); }
  const pixels=ctx.getImageData(0,0,w,h);
  const mask=ctx.createImageData(w,h);
  parts.apply(canvas,mask);
  if (maskPanel(pixels.data,mask.data,w,h)<.18) throw Error('Too little visible fabric. Move back and retry.');
  fabricLight(pixels.data,w,h);
  ctx.putImageData(pixels,0,0);
  return canvas;
}
