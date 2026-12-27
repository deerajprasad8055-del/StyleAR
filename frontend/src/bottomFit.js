const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Keep recent joints in camera coordinates. An ankle may be lost while
// the knee moves, so carry its offset relative to that knee for a few frames.
export function trackBottom(points,history) {
  let previous=history.lower;
  // A silhouette labels legs by screen order, Pose by anatomical side.
  // Match the prior ordering before smoothing a change of detector.
  if(previous?.[23] && previous[24] && points[23] && points[24] &&
      (previous[23].x-previous[24].x)*(points[23].x-points[24].x)<0){
    previous=previous.slice();
    for(const i of [23,25,27]) [previous[i],previous[i+1]]=[previous[i+1],previous[i]];
  }
  const next=points.slice();
  for(let i=23;i<=28;i++){
    const p=points[i], old=previous?.[i];
    if(!old || old.visibility<.3) continue;
    if(!p || p.visibility<.3){
      if((old.misses||0)<4){
        const parent=i>24 ? next[i-2] : null;
        const prevParent=previous[i-2];
        const dx=parent && prevParent ? parent.x-prevParent.x : 0;
        const dy=parent && prevParent ? parent.y-prevParent.y : 0;
        next[i]={...old,x:old.x+dx,y:old.y+dy,misses:(old.misses||0)+1};
      }
      continue;
    }
    const motion=Math.hypot(p.x-old.x,p.y-old.y);
    const gain=clamp((i<=24 ? .22 : .48)+motion*9,0,1);
    next[i]={...p,x:old.x+(p.x-old.x)*gain,y:old.y+(p.y-old.y)*gain,misses:0};
  }
  history.lower=next;
  return next;
}

export function bottomAlignment(points){
  const visible=i=>points?.[i]?.visibility>=.3 && points[i].x>0 && points[i].x<1 && points[i].y>0 && points[i].y<1;
  const a=points?.[23],b=points?.[24];
  const hips=visible(23)&&visible(24);
  const cx=hips?(a.x+b.x)/2:.5,cy=hips?(a.y+b.y)/2:0;
  const visibleLegs=hips && [25,26].every(i=>visible(i)&&points[i].y>cy+.04);
  const centered=hips && Math.abs(cx-.5)<.17;
  const level=hips && Math.abs(a.y-b.y)<.09;
  const framed=hips && cy>.055 && cy<.73;
  return {visibleLegs,centered,level,framed,ready:visibleLegs&&centered&&level&&framed};
}

// Store a contiguous material strip per leg. Source rows include arbitrary
// margins, tapered cuffs and an inseam that need not follow a straight line.
export function trouserAtlas(source,pixels,geometry){
  const {width:w,height:h}=source, mid=Math.floor(w/2);
  const out=document.createElement('canvas');
  out.width=mid*2;out.height=h;
  const ctx=out.getContext('2d');
  let split=0,first=h,last=0;
  const widths=[];
  // Anti-aliased product cutouts may still have an opaque white wedge
  // immediately above the open inseam. Locate it from sustained transparency.
  let gapStart=h,run=0;
  for(let y=Math.floor(.13*h);y<h;y++){
    run=pixels[4*(y*w+mid)+3]<145 ? run+1 : 0;
    if(run>=4){gapStart=y-3;break;}
  }
  for(let y=0;y<h;y++){
    const opaque=x=>pixels[4*(y*w+x)+3]>145;
    let l=0,r=w-1;
    while(l<mid&&!opaque(l))l++;
    while(r>=mid&&!opaque(r))r--;
    let a=mid-1,b=mid;
    while(a>l&&!opaque(a))a--;
    while(b<r&&!opaque(b))b++;
    if(Math.min(a-l,r-b)<.047*w)continue;
    if(!split && y>.12*h && b-a>.015*w)split=y;
    first=Math.min(first,y);last=y;
    widths[y]=(a-l+r-b)/2;
    // Canvas resampling can pull white pixels from beyond a source rect.
    // Trim the matte on the outer edges and the open inseam only. Keep
    // central details such as the fly intact above the split.
    const inset=Math.min(Math.max(4,Math.ceil(w*.006)),Math.floor(Math.min(a-l,r-b)*.16));
    const gap=b-a>1 || y>=gapStart-Math.min(.075*h,24);
    const inside=gap ? inset : 0;
    ctx.drawImage(source,l+inset,y,a-l+1-inset-inside,1,0,y,mid,1);
    ctx.drawImage(source,b+inside,y,r-b+1-inset-inside,1,mid,y,mid,1);
  }
  if(last-first<h*.55)throw Error('Include the waistband and both trouser legs in your crop.');
  geometry.pantRows=[(first+1)/h,(last-1)/h,clamp((split-first)/(last-first),.18,.43)];
  // The atlas normalizes both strips to the same width. Retain the
  // relative fabric width before stretching, ignoring irregular hem rows.
  const band=(lo,hi)=>{
    const samples=widths.slice(first+Math.floor(lo*(last-first)),first+Math.ceil(hi*(last-first)))
      .filter(Number.isFinite).sort((a,b)=>a-b);
    return samples[Math.floor(samples.length/2)];
  };
  const waist=band(.04,.12),calf=band(.76,.91);
  geometry.flare=waist && calf ? clamp((calf/waist-.78)/.90,0,1) : 0;
  return out;
}

export function legWidths(mask,width,height,hip,leg,span,side,history,flare=0){
  const cache=history.pantWidths??={};
  const sample=(x,y,nominal,max,index)=>{
    let target=nominal;
    if(mask){
      const step=width/mask.width, row=Math.floor(y*mask.height/height);
      const inside=d=>{
        const col=Math.floor((1-(x+side*d)/width)*mask.width);
        if(col<0 || col>=mask.width || row<0 || row>=mask.height)return false;
        const offset=4*(row*mask.width+col);
        // An arm touching the outside of the hip isn't extra trouser width.
        if(index===0 && d>.32*span && mask.data[offset+2]===128)return false;
        return mask.data[offset]>95;
      };
      // Probe the outer edge only. The opposite leg can touch the inner edge.
      if(inside(0))for(let d=step;d<=max*span;d+=step){
        if(!inside(d)&&!inside(d+step)){
          target=Math.max(nominal,d/span+.035);
          break;
        }
      }
    }
    const key=side+'/'+index;
    const prev=cache[key]??target;
    cache[key]=Math.max(target,prev-.035);
    return cache[key]*span;
  };
  const [kx,ky,ax,ay]=leg;
  return [sample(...hip,.57,.86,0),
    sample(hip[0]*.55+kx*.45,hip[1]*.55+ky*.45,.53+.06*flare,.79,1),
    sample(kx,ky,.47+.18*flare,.72,2),
    sample(kx*.3+ax*.7,ky*.3+ay*.7,.42+.34*flare,.66,3)];
}

export function visibleLowerPose(points){
  const visible=[23,24,25,26].every(i=>{
    const p=points?.[i];
    return p && p.visibility>=.3 && p.x>0 && p.x<1 && p.y>0 && p.y<1 &&
      (i<25 || p.y>points[i-2].y+.04);
  });
  if(!visible)return false;
  // Headless photos can produce high-confidence, collapsed hip landmarks.
  // Use the same minimum separation and knee clearance as the live lock.
  const [a,b,l,r]=points.slice(23,27);
  return Math.abs(a.x-b.x)>=.035 && Math.min(l.y,r.y)>(a.y+b.y)/2+.04;
}

// A cropped torso can be interpreted as a pelvis with arms for legs.
// Validate against a separate full-person segmentation, not Pose's own mask.
export function canHoldBottom(previous,mask,elapsed){
  if(elapsed<150)return true;
  if(elapsed>=350 || !mask || !visibleLowerPose(previous))return false;
  // Bridge a short loss only while the current frame supports both legs.
  return [23,24,25,26,27,28].every(i=>{
    const p=previous[i];
    if(!p || p.visibility<.3 || !(p.x>0 && p.x<1 && p.y>0 && p.y<1))return false;
    return mask.data[4*(Math.floor(p.y*mask.height)*mask.width+Math.floor(p.x*mask.width))]>100;
  });
}

export function lowerBodyPose(points,mask){
  const lower=legsFromMask(mask,true);
  const fallback=visibleLowerPose(lower) ? lower : null;
  if(!visibleLowerPose(points))return fallback;
  const {width:w,height:h,data}=mask;
  const inside=p=>{
    const x=Math.floor(p.x*w),y=Math.floor(p.y*h);
    // Allow a small displacement between the smoothed pose and current mask.
    const step=Math.max(1,Math.round(.018*h));
    for(let dy=-step;dy<=step;dy+=step)for(let dx=-step;dx<=step;dx+=step){
      if(x+dx>=0 && x+dx<w && y+dy>=0 && y+dy<h && data[4*((y+dy)*w+x+dx)]>100)return true;
    }
    return false;
  };
  const [a,b,l,r]=points.slice(23,27);
  const hip=(a.y+b.y)/2,span=Math.abs(a.x-b.x)*w/h;
  if(hip<.1 || Math.abs(a.y-b.y)>.86*span || !inside(l) || !inside(r) ||
     !inside({x:(a.x+b.x)/2,y:hip}))return fallback;
  const feet=points.slice(27,29).filter(p=>p && p.visibility>=.3);
  if(feet.some(p=>p.y<.99 && !inside(p)))return fallback;
  if(fallback){
    const height=lower[27].y-lower[23].y;
    if(Math.abs(hip-lower[23].y)>.23*height ||
       Math.abs(a.x+b.x-lower[23].x-lower[24].x)>.13 ||
       (feet.length===2 && Math.max(...feet.map(p=>p.y))<lower[27].y-.15*height))return fallback;
  }else{
    // Even when touching legs prevent joint inference, both detected
    // ankles cannot end far above the bottom of the person.
    const end=Math.max(...feet.map(p=>p.y));
    if(feet.length===2 && end<.83){
      const row=Math.floor((end+.15)*h);
      let count=0;
      for(let x=0;x<w;x++)if(data[4*(row*w+x)]>100)count++;
      if(count>w*.045)return null;
    }
  }
  return points;
}

// Photo and live fallback when the full-person detector misses a headless crop.
// Require two sustained legs joining one pelvis above the inseam.
export function legsFromMask({width:w,height:h,data},live=false){
  const rows=[];
  for(let y=0;y<h;y++){
    const runs=[];
    let start=-1;
    for(let x=0;x<=w;x++){
      if(x<w && data[4*(y*w+x)]>100){
        if(start<0)start=x;
      }else if(start>=0){
        if(x-start>w*(live?.014:.022))runs.push([start,x]);
        start=-1;
      }
    }
    rows.push(runs);
  }
  const bottom=rows.findLastIndex(r=>r.length);
  if(bottom<h*.55)return null;
  const pairs=[];
  for(let y=bottom;y>=0;y--){
    const r=rows[y].filter(([a,b])=>b-a>(live?.017:.028)*w && b-a<.4*w);
    // Stop at the pelvis. A detached hand must not replace a leg.
    const prior=pairs.at(-1)?.r;
    const continuous=!prior || r.every(([a,b],i)=>prior[i] &&
      Math.abs(a+b-prior[i][0]-prior[i][1])<.09*w);
    if(continuous && r.length===2 && r[1][0]-r[0][1]>.006*w && r[1][0]-r[0][1]<.46*w){
      pairs.push({y,r});
    }else if(pairs.length && pairs.at(-1).y-y>(live?.065:.035)*h)break;
  }
  if(pairs.length<(live?.15:.19)*h || pairs[0].y<bottom-.15*h)return null;
  const crotch=pairs.at(-1),length=bottom-crotch.y;
  const centers=pairs.slice(-Math.ceil(.2*pairs.length)).map(({r})=>(r[0][1]+r[1][0])*.5).sort((a,b)=>a-b);
  const mid=centers[Math.floor(centers.length/2)];
  let hipY=Math.round(crotch.y-.19*length);
  let pelvis=rows[hipY]?.find(([a,b])=>a<mid && b>mid && b-a>.09*w);
  if(!pelvis || hipY<h*.04)return null;
  const breadth=pelvis[1]-pelvis[0];
  // Loose shorts join the upper thighs in the mask, so the gap can
  // start well below the pelvis. Estimate the rise from the supported
  // torso width and bound it by visible leg length.
  if(live){
    const raised=Math.round(crotch.y-clamp(breadth*.5,.19*length,.40*length));
    const band=rows[raised]?.find(([a,b])=>a<mid && b>mid && b-a>.09*w);
    if(raised>h*.055 && band){hipY=raised;pelvis=band;}
  }
  const span=Math.min(breadth*.49,length*(live?.38:.26));
  const axis=clamp((pelvis[0]+pelvis[1])*.5,mid-.32*span,mid+.32*span);
  // Estimate the normal to the lower torso from several connected rows.
  // Ignore sudden width changes where an arm joins the silhouette.
  const slopes=[];
  for(let dy=Math.ceil(.32*span);dy<.85*span && dy<=hipY;dy++){
    const band=rows[hipY-dy].find(([a,b])=>a<axis && b>axis &&
      Math.abs(b-a-(pelvis[1]-pelvis[0]))<.22*breadth);
    if(band)slopes.push(((band[0]+band[1]-pelvis[0]-pelvis[1])*.5)/dy);
  }
  slopes.sort((a,b)=>a-b);
  const tilt=slopes.length>=4 ? clamp(slopes[Math.floor(slopes.length/2)],-.34,.34) : 0;
  const points=Array(33).fill(null);
  for(const side of [0,1]){
    const point=(x,y)=>({x:x/w,y:y/h,visibility:.65,z:0});
    points[23+side]=point(axis+(side-.5)*span,hipY+(side-.5)*span*tilt);
    // The last rows include shoes, so leave room below the ankle joint.
    for(const [index,fraction] of [[25,.42],[27,.84]]){
      const target=crotch.y+length*fraction;
      const near=pairs.filter(row=>Math.abs(row.y-target)<(live ? .085 : .04)*length);
      if(!near.length)return null;
      const x=near.reduce((sum,{r})=>sum+(r[side][0]+r[side][1])/2,0)/near.length;
      points[index+side]=point(x,target);
    }
  }
  return points;
}
