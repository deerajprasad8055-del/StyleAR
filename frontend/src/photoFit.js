import {grades, liveFit, prepareGarment, createOverlay} from './liveFit';
import {cropCanvas} from './shopImage';
import {closeShoulderGaps} from './shoulderMask';
import {legsFromMask,visibleLowerPose} from './bottomFit';

function bounded(work,signal) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const cancel=()=>reject(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
  });
}

function runtime() {
  const frame=document.createElement('iframe');
  frame.hidden=true;
  frame.src='/parts.html';
  const ready=new Promise((resolve,reject)=>{
    frame.onload=()=>resolve(frame.contentWindow);
    frame.onerror=()=>reject(Error('Local tracker could not load.'));
  });
  document.body.appendChild(frame);
  return {frame,ready};
}

// Analyze an unmodified shopper image once. No live landmarks, server upload
// or fitted pixels enter this path. Mirror only the detector input since
// liveFit and its shaders map camera coordinates back into display space.
export async function analyzePhoto(image,signal=new AbortController().signal,bottoms=false,captured=null) {
  const original=cropCanvas(image,null,1600);
  const {width:w,height:h}=original;
  const camera=document.createElement('canvas');
  camera.width=w; camera.height=h;
  const ctx=camera.getContext('2d');
  ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(original,0,0);
  if(bottoms && captured && visibleLowerPose(captured.points))return {original,camera,...captured};
  const detector=runtime(), labels=runtime();
  let points, coverage, parts, segmented=false;
  try {
    const deadline=AbortSignal.any([signal,AbortSignal.timeout(30000)]);
    const api=await bounded(detector.ready,deadline);
    await bounded(api.photoPose(camera,results=>{
      points=results.poseLandmarks?.map(p=>({...p}));
      if (!results.segmentationMask) return;
      const mask=document.createElement('canvas');
      mask.width=Math.min(640,w); mask.height=Math.round(h*mask.width/w);
      const c=mask.getContext('2d');
      c.fillStyle='black';c.fillRect(0,0,mask.width,mask.height);
      c.drawImage(results.segmentationMask,0,0,mask.width,mask.height);
      coverage=c.getImageData(0,0,mask.width,mask.height);
    }),deadline);
    const needLegs=bottoms && !visibleLowerPose(points);
    if(!bottoms && (!points || !coverage))throw Error('No clear person found. Use a brighter, front-facing photo.');
    const needMask=needLegs || !coverage;
    if(needMask)coverage=new ImageData(Math.min(w,640),Math.round(h*Math.min(w,640)/w));
    try {
      const optional=AbortSignal.any([signal,AbortSignal.timeout(10000)]);
      const parser=await bounded(labels.ready,optional);
      parts=await bounded(parser.loadParts({trackHands:false}),optional);
      parts.apply(camera,coverage,null,needMask);
      if(!bottoms)closeShoulderGaps(coverage,points);
      segmented=true;
    } catch(e) { signal.throwIfAborted(); console.warn('Photo uses pose mask only',e); }
    if(needLegs)points=legsFromMask(coverage);
    if(!points || (needMask && !segmented))throw Error('Show the waistband and both legs with a small gap between your feet.');
    return {original,camera,points,coverage,segmented};
  } finally {
    parts?.close();
    detector.frame.remove(); labels.frame.remove();
  }
}

export async function fitPhoto(body,selection,signal,onPreview,cache=new Map()) {
  const {original,camera,points,coverage,segmented}=body;
  const {width:w,height:h}=original;
  const {image,category,size,prepared}=selection;
  const joints=category==='Tops'?[11,12]:category==='Bottoms'?[23,24,25,26]:[11,12,23,24,25,26];
  if (joints.some(i=>!points[i] || points[i].visibility<(category==='Bottoms' ? .30 : .45) ||
      points[i].x<0 || points[i].x>1 || points[i].y<0 || points[i].y>1))
    throw Error(category==='Tops'?'Show both shoulders clearly.':'Use a full-body photo with hips and knees visible.');
  const variants=category==='Tops' ? Object.keys(grades) : [size];
  const result=()=>({
    url:cache.get(size).url,
    measurements:variants.filter(v=>cache.has(v)).map(v=>cache.get(v).measurement)
  });
  if (variants.every(v=>cache.has(v))) return result();
  const pair=category==='Tops' && selection.bottom;
  if(pair && !visibleLowerPose(points))throw Error('Show both hips and knees for an outfit, or select Top only.');
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(20000)]);
  const [item,lower]=await bounded(Promise.all([
    prepareGarment(image,category,deadline,prepared),
    pair && prepareGarment(pair.image,'Bottoms',deadline,pair.prepared)
  ]),deadline);
  signal.throwIfAborted();
  const surface=document.createElement('canvas');
  const renderer=createOverlay(surface);
  let underlay=original;
  function measure(variant){
    const fit=liveFit(points,w,h,item,variant,{coverage,segmented,frame:camera});
    if (!fit) throw Error('Could not align this photo. Try a front-facing pose.');
    if (!renderer.draw(item,fit,w,h,coverage,camera,null)) throw Error('Photo rendering failed.');
    const output=document.createElement('canvas');
    output.width=w;output.height=h;
    const ctx=output.getContext('2d');
    ctx.drawImage(surface,0,0);
    // Measure actual opaque output before compositing. No live GPU
    // readback, and no estimate from the chosen size or chart.
    const alpha=ctx.getImageData(0,0,w,h).data;
    let area=0;
    for(let i=3;i<alpha.length;i+=4) if(alpha[i]>=128) area++;
    if(!area) throw Error('No garment pixels rendered. Try a clearer front view.');
    ctx.globalCompositeOperation='destination-over';
    ctx.drawImage(underlay,0,0);
    const url=output.toDataURL('image/png');
    const [cx,cy]=fit.center;
    const opaque=(x,y)=>x>=0 && x<w && y>=0 && y<h && alpha[4*(y*w+x)+3]>=128;
    const row=Math.round(cy+fit.span*1.10);
    const column=Math.round(cx);
    let left=column,right=column,hem=h-1;
    while(left>0 && opaque(left-1,row)) left--;
    while(right<w-1 && opaque(right+1,row)) right++;
    while(hem>0 && !opaque(column,hem)) hem--;
    const section=category==='Tops' && opaque(column,row) ?
      {width:left>0 && right<w-1 ? right-left+1:null,hem:hem<h-1 ? hem:null}:null;
    cache.set(variant,{url,measurement:{area,section,variant}});
  }
  try {
    if(lower){
      const fit=liveFit(points,w,h,lower,pair.size || 'M',{coverage,segmented,frame:camera});
      if(!fit || !renderer.draw(lower,fit,w,h,coverage,camera,null))throw Error('Could not fit the bottom. Try a full-body photo.');
      underlay=document.createElement('canvas');
      underlay.width=w;underlay.height=h;
      const ctx=underlay.getContext('2d');
      ctx.drawImage(original,0,0);
      ctx.drawImage(surface,0,0);
    }
    if (!cache.has(size)) measure(size);
    for (const variant of variants) {
      if (cache.has(variant)) continue;
      onPreview?.(result());
      // Give the browser a chance to paint and process size changes between GPU reads.
      await new Promise(resolve=>setTimeout(resolve,32));
      signal.throwIfAborted();
      try { measure(variant); }
      catch (error) { console.warn('Size comparison unavailable',variant,error); }
    }
    return result();
  } finally { renderer.dispose(true); }
}
