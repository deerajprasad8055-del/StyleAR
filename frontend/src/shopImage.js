import {joinedSleeves} from './joinedSleeves.js';

export async function localImage(file) {
  if (!file || !/^image\/(png|jpe?g|webp|avif)$/i.test(file.type))
    throw Error('Copy the product image itself, or choose a PNG, JPEG, WebP or AVIF file.');
  if (file.size > 16*1024*1024) throw Error('Choose an image under 16 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.width*image.height > 24000000) throw Error('Choose an image under 24 megapixels.');
    return image;
  } finally { URL.revokeObjectURL(url); }
}

export function cropCanvas(image, box, limit=2048) {
  const [x,y,w,h] = box || [0,0,1,1];
  const width=w*image.width, height=h*image.height;
  if (Math.min(width,height)<48) throw Error('Choose a larger crop with the whole garment visible.');
  const scale=Math.min(1,limit/Math.max(width,height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(width*scale);
  canvas.height=Math.round(height*scale);
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,x*image.width,y*image.height,width,height,0,0,canvas.width,canvas.height);
  return canvas;
}

// Tiny dark-on-white dress thumbnails sometimes have one-pixel straps.
// Remove only the connected neutral backdrop, without eroding those straps
// or erasing light patterns enclosed by the fabric.
export function thumbnailMatte({data,width:w,height:h},tolerance){
  if(w>300 || h>400 || w>=h)return false;
  for(let i=3;i<data.length;i+=4)if(data[i]<200)return false;
  const gray=i=>(data[i*4]+data[i*4+1]+data[i*4+2])/3;
  let light=0,dark=0;
  for(let y=0;y<h;y++){
    for(const i of [y*w,y*w+w-1]){
      if(gray(i)>232)light++;
    }
    if(gray(y*w+Math.floor(w/2))<125)dark++;
  }
  if(light<h*1.85 || dark<h*.5)return false;
  const queue=new Int32Array(w*h),seen=new Uint8Array(w*h);
  let n=0;
  const visit=i=>{
    if(seen[i])return;
    seen[i]=1;
    const value=gray(i);
    if(value<205-tolerance*.35)return;
    queue[n++]=i;
  };
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
  for(let j=0;j<n;j++){
    const i=queue[j];
    data[4*i+3]=0;
    if(i%w)visit(i-1);
    if(i%w<w-1)visit(i+1);
    if(i>=w)visit(i-w);
    if(i<w*(h-1))visit(i+w);
  }
  // Unblend the light background from antialiased dark edges. Keep fine
  // straps opaque enough to survive the renderer's alpha threshold.
  for(let i=0;i<w*h;i++){
    if(!seen[i] || !data[4*i+3] || gray(i)<80)continue;
    const alpha=Math.max(.58,1-(gray(i)-60)/210);
    for(let c=0;c<3;c++)data[4*i+c]=245+(data[4*i+c]-245)/alpha;
    data[4*i+3]=255*alpha;
  }
  return true;
}

// A tied shoulder projects past the body on one side. Measure relative to
// the chest, since the middle of the image includes the loose end of the tie.
export function singleShoulder({data,width:w,height:h}){
  const row=t=>{
    const start=Math.floor(h*t)*w;
    let l=0,r=w-1;
    while(l<w && data[4*(start+l)+3]<128)l++;
    while(r>=l && data[4*(start+r)+3]<128)r--;
    return [l,r];
  };
  const [left,right]=row(.36),width=right-left+1,center=(left+right+1)/2;
  if(width<w*.58 || width>h*.96)return null;
  const [a,b]=row(.07);
  const side=a>center ? 1 : b<center ? -1 : 0;
  if(!side || b-a<.07*width || b-a>.62*width)return null;
  // Require the same bare side through the upper chest and a continuous
  // diagonal towards the opposite underarm. Reject long hanging sleeves.
  let previous=Infinity;
  for(const t of [.05,.10,.15,.20,.25,.30]){
    const [l,r]=row(t);
    const inner=(side>0 ? l-center : center-r)/width;
    if(r<l || inner>previous+.06 || (t<=.15 && inner<.04) ||
        (t===.25 && inner>0) || (t===.30 && inner>-.22))return null;
    previous=inner;
  }
  for(const t of [.45,.6,.75,.9]){
    const [l,r]=row(t);
    if(r-l<width*.58 || r-l>width*1.12 || Math.abs((l+r)/2-center)>.12*width)return null;
  }
  return {side,center:center/w,width:width/w};
}

// Find a pair of projecting cuffs followed by a sustained inward step.
// Fabric that widens again below the waist belongs to the hem.
export function topSilhouette(pixels,geometry){
  const shape=singleShoulder(pixels);
  if(shape)return {singleShoulder:shape,sleeveless:true,long_sleeves:false,sleeve_end:null,seam_y:null};
  const {data,width:w,height:h}=pixels;
  // Two separated straps above a broad, continuous torso distinguish
  // tanks from crew necks, open plackets and hanging long sleeves.
  const coverage=(y,a,b)=>{
    const start=Math.floor(y*h)*w;
    let count=0;
    for(let x=Math.floor(a*w);x<Math.floor(b*w);x++)
      if(data[4*(start+x)+3]>=128)count++;
    return count/w;
  };
  if(h>w && [.04,.065,.09].every(y=>coverage(y,.40,.60)<.015 &&
      coverage(y,0,.40)>.045 && coverage(y,.60,1)>.045 &&
      coverage(y,0,1)<.62) &&
      [.31,.46,.64,.8].every(y=>coverage(y,0,1)>.71 && coverage(y,.27,.73)>.42)){
    return {sleeveless:true,long_sleeves:false,sleeve_end:null};
  }
  if(geometry.longTop || geometry.seam_y==null || h>w*1.85)return {};
  const edges=Array.from({length:78},(_,i)=>{
    const offset=Math.floor(h*i/100)*w;
    let l=0,r=w-1;
    while(l<w && data[4*(offset+l)+3]<128)l++;
    while(r>=l && data[4*(offset+r)+3]<128)r--;
    return [Math.min(l,w-1-r)/w,Math.max(l,w-1-r)/w];
  });
  const peak=edges.findIndex(([,outer],i)=>i>=8 && i<55 && outer<.035);
  if(peak<0 || edges.slice(peak,peak+10).filter(([,outer])=>outer<.075).length<3)return {};
  for(let i=peak+3;i<=63;i++){
    if(edges[i][0]<.125 || edges[i][1]<.135)continue;
    // Check both edges independently. A folded arm on one side is not
    // enough evidence to shorten the other sleeve.
    if(edges.slice(i).some(([min,max])=>min<.10 || max>.33))return {};
    // A late cuff needs a distinct step on both sides, not a tapered waist.
    if(i>46){
      if(!edges.slice(i-9,i).some(([,outer])=>outer<.055))continue;
      // Folded jacket cuffs continue to taper below the elbows.
      if(coverage(.88,0,1)<coverage(.72,0,1)-.085)return {};
    }
    return {long_sleeves:false,sleeve_end:(i+1)/100,shortCuff:true};
  }
  return {};
}

// A white studio backdrop can be trapped between a cuff and the hem.
// Only open paired, narrow channels bounded by darker cloth for many rows.
export function separateCuffs({data,width:w,height:h},g){
  if(g.armpit_r[0]-g.armpit_l[0]<.84*w)return null;
  const rows=[];
  const bright=i=>data[i+3]>128 && Math.min(data[i],data[i+1],data[i+2])>223;
  const gap=(y,side)=>{
    const at=x=>4*(y*w+(side ? w-1-x : x));
    const fabric=x=>{
      const i=at(x);
      return data[i+3]>160 && Math.max(data[i],data[i+1],data[i+2])<205;
    };
    const pad=Math.ceil(.018*w);
    for(let x=Math.floor(.105*w);x<.33*w;x++){
      if(!bright(at(x)))continue;
      const a=x;
      while(x<.36*w && bright(at(x)))x++;
      if(x-a>=Math.max(2,.005*w) && x-a<.085*w && fabric(a-pad) && fabric(x+pad))
        return side ? [w-x,w-a] : [a,x];
    }
  };
  for(let y=Math.floor(h*.33);y<.95*h;y++){
    const l=gap(y,0),r=gap(y,1);
    if(l && r && Math.abs(l[1]+r[0]-w)<.095*w)rows.push({y,l,r});
  }
  if(rows.length<h*.14 || rows[0].y>.61*h || rows.at(-1).y<.69*h)return null;
  const median=key=>rows.map(key).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
  const left=median(row=>row.l[1]),right=median(row=>row.r[0]);
  const panel=right-left;
  if(panel<.43*w || panel>.77*w)return null;
  const first=x=>{
    let y=0;
    while(y<h && data[4*(y*w+Math.round(x))+3]<128)y++;
    return y;
  };
  const seam=(first(left+.13*panel)+first(right-.13*panel))/2;
  if(seam>.20*h)return null;
  for(let y=Math.floor(h*.33);y<.97*h;y++){
    for(const side of [0,1]){
      const run=gap(y,side);
      if(!run || Math.abs(side ? run[0]-right : run[1]-left)>.08*w)continue;
      for(let x=run[0];x<run[1];x++)data[4*(y*w+x)+3]=0;
    }
  }
  return {armpit_l:[left,g.armpit_l[1]],armpit_r:[right,g.armpit_r[1]],
    seam_y:seam,long_sleeves:true,sleeve_end:1};
}

export async function isolateProduct(image,box,category,tolerance,signal,onStage) {
  onStage?.('preparing');
  const canvas=cropCanvas(image,box);
  if(category==='Dresses' && canvas.width<=300 && canvas.height<=400){
    const ctx=canvas.getContext('2d');
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    if(thumbnailMatte(pixels,tolerance))ctx.putImageData(pixels,0,0);
  }
  const body=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if (!body) throw Error('Could not read the selected area.');
  const params=new URLSearchParams({category,tolerance,shopper:true});
  const endpoint='http://127.0.0.1:8000/live-garment';
  const job=onStage && globalThis.crypto?.randomUUID?.();
  let timer,finished=false;
  async function poll(){
    try{
      const response=await fetch(endpoint+'/progress/'+job,{signal,cache:'no-store'});
      if(!response.ok)return;
      const {stage}=await response.json();
      if(stage && !finished && !signal?.aborted)onStage(stage);
    }catch{ /* Progress is optional. The upload reports its own errors. */ }
    if(!finished && !signal?.aborted)timer=setTimeout(poll,750);
  }
  if(job){
    params.set('job',job);
    timer=setTimeout(poll,350);
  }
  onStage?.('reading');
  let result;
  try{
    const response=await fetch(endpoint+'?'+params,{
      method:'POST',body,signal,headers:{'Content-Type':'application/octet-stream'}
    });
    result=await response.json();
    if (!response.ok) throw Error(result.detail || 'Could not isolate the item.');
  }finally{
    finished=true;
    clearTimeout(timer);
  }
  onStage?.('finishing');
  if(category==='Tops'){
    const cut=new Image();
    cut.src=result.image;
    await cut.decode();
    if(Math.min(cut.width,cut.height)>=48){
      if(result.geometry.model_worn){
        const canvas=cropCanvas(cut,null,Math.max(cut.width,cut.height));
        const pixels=canvas.getContext('2d').getImageData(0,0,cut.width,cut.height);
        Object.assign(result.geometry,joinedSleeves(pixels,result.geometry));
      }else if(result.geometry.armpit_r[0]-result.geometry.armpit_l[0]>=.84*cut.width){
        const original=cropCanvas(cut,null,Math.max(cut.width,cut.height));
        const ctx=original.getContext('2d');
        const rgba=ctx.getImageData(0,0,cut.width,cut.height);
        const cuffs=separateCuffs(rgba,result.geometry);
        if(cuffs){
          ctx.putImageData(rgba,0,0);
          return {...result,category,image:original.toDataURL(),geometry:{...result.geometry,...cuffs}};
        }
      }
      const sample=cropCanvas(cut,null,320);
      const pixels=sample.getContext('2d').getImageData(0,0,sample.width,sample.height);
      const shape=topSilhouette(pixels,result.geometry);
      if(!result.geometry.model_worn || shape.sleeveless || shape.shortCuff)
        Object.assign(result.geometry,shape);
    }
  }
  const g=result.geometry;
  if(category==='Tops' && !g.long_sleeves && !g.sleeveless && g.sleeve_end>0 && g.sleeve_end<=.5)
    g.shortCuff=true;
  return {...result,category};
}
