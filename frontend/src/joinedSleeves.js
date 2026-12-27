// A model's resting arms can form a single opaque run with the torso.
// Look for persistent folds or gaps on BOTH sides, away from the placket.
export function joinedSleeves({data,width:w,height:h},g,force=false){
  if(w<48 || h<48 || (!force && (!g.model_worn || g.singleShoulder ||
      g.sleeveless || g.longTop || h>1.75*w ||
      g.armpit_r[0]-g.armpit_l[0]<.81*w)))return null;
  const opaque=(x,y)=>data[4*(y*w+x)+3]>150;
  const light=(x,y)=>{
    const i=4*(y*w+x);
    return (data[i]+2*data[i+1]+data[i+2])/4;
  };
  const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
  const step=Math.max(1,Math.floor(h/100)),pad=Math.round(w*.055);
  function side(right){
    const at=x=>right?w-1-x:x;
    const folds=[];
    for(let y=Math.floor(.32*h);y<.84*h;y+=step){
      let score=.10, best;
      for(let x=Math.round(.12*w);x<.28*w;x++){
        const a=at(x-pad),b=at(x+pad);
        if(!opaque(a,y)||!opaque(b,y))continue;
        const ref=(light(a,y)+light(b,y))/2;
        const depth=opaque(at(x),y)?(ref-light(at(x),y))/(ref+20):1;
        if(depth>score){score=depth;best=x;}
      }
      if(best!=null)folds.push(best);
    }
    const seam=median(folds)??Math.round(.19*w);
    // Require sustained fabric beyond the seam below elbow height.
    const rows=[];
    for(let y=Math.floor(h*.25);y<h;y+=step){
      let count=0;
      for(let x=0;x<seam;x++)if(opaque(at(x),y))count++;
      if(count>.06*w)rows.push(y);
    }
    const support=folds.filter(x=>Math.abs(x-seam)<.045*w).length*step/h;
    return {seam,support,end:(rows.at(-2)??0)/h,coverage:rows.length*step/h};
  }
  const l=side(false),r=side(true);
  if(!force && [l,r].some(s=>s.support<.12 || s.coverage<.38 || s.end<.65))return null;
  const left=l.seam,right=w-r.seam,center=(left+right)/2;
  const tops=[-.37,.37].map(k=>{
    const x=Math.round(center+k*(right-left));
    let y=0;
    while(y<h && !opaque(x,y))y++;
    return y;
  });
  if(!force && Math.max(...tops)>.24*h)return null;
  return {
    armpit_l:[left,g.armpit_l[1]],armpit_r:[right,g.armpit_r[1]],
    collar:[center,g.collar[1]],seam_y:Math.min(.2*h,(tops[0]+tops[1])/2),
    sleeve_end:force?1:Math.min(1,Math.max(l.end,r.end)+.02),
    long_sleeves:true,shortCuff:false
  };
}
