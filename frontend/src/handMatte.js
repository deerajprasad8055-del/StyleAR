// Match in unmirrored camera coordinates. Handedness from a selfie model
// alone is ambiguous when the hands cross or turn palm-down.
export function matchHands(points, detections, width, height) {
  const dist=(a,b)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height);
  if (!points?.[11] || !points[12]) return [];
  const span=dist(points[11],points[12]);
  if (!Number.isFinite(span) || span<1) return [];
  const options=[];
  for (const hand of detections) {
    if (hand?.length!==21 || hand.some(p=>!p || !Number.isFinite(p.x+p.y))) continue;
    const scale=dist(hand[5],hand[17]);
    if (scale<.035*span || scale>.55*span) continue;
    for (const i of [15,16]) {
      const wrist=points[i];
      if (!wrist || wrist.visibility<.24) continue;
      const separation=dist(hand[0],wrist);
      if (separation>=span*.37) continue;
      // Nearby wrists alone cannot disambiguate crossed hands. Compare
      // the pose index and pinky to the corresponding measured fingertips.
      let error=separation;
      for (const [offset,id] of [[2,20],[4,8]]) {
        const tip=points[i+offset];
        if (tip?.visibility>.65 && dist(tip,wrist)<span*.46) {
          error+=.22*Math.min(span*.35,dist(hand[id],tip));
        }
      }
      options.push({i,hand,scale,error});
    }
  }
  // A greedy nearest wrist can consume the only valid match for the
  // other hand during a crossing. Compare both assignments globally.
  let best = [], cost = Infinity;
  for (const a of options) {
    if (best.length < 2 && a.error < cost) {
      best = [a];
      cost = a.error;
    }
    if (a.i !== 15) continue;
    for (const b of options) {
      if (b.i !== 16 || a.hand === b.hand) continue;
      if ([0,5,9,17].every(id=>dist(a.hand[id],b.hand[id])<.12*Math.min(a.scale,b.scale))) continue;
      const total = a.error + b.error;
      if (best.length < 2 || total < cost) {
        best = [a,b];
        cost = total;
      }
    }
  }
  return best;
}

export function drawHands(canvas,points,hands,width,height) {
  const matches=matchHands(points,hands,width,height);
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,width,height);
  ctx.lineJoin=ctx.lineCap='round';
  ctx.strokeStyle=ctx.fillStyle='#fff';
  const refined=points.slice();
  for (const {hand,i,scale} of matches) {
    const path=(ids,radius,fill=false)=>{
      ctx.beginPath();
      for (const id of ids) ctx.lineTo(hand[id].x*width,hand[id].y*height);
      ctx.lineWidth=Math.max(2,scale*radius);
      if (fill) {ctx.closePath();ctx.fill();}
      ctx.stroke();
    };
    path([0,1,2,5,9,13,17],.24,true);
    for (const k of [1,5,9,13,17]) {
      // Keep gaps between distal fingers open when the hand is spread.
      const diameter=k===1?.32:k===17?.215:.255;
      path([k,k+1],diameter);
      path([k+1,k+2],diameter*.88);
      path([k+2,k+3],diameter*.74);
    }
    for (const [offset,id] of [[0,0],[2,20],[4,8],[6,4]]) {
      refined[i+offset]={...points[i+offset],x:hand[id].x,y:hand[id].y,visibility:1,trackedHand:true};
    }
  }
  return {points:refined,count:matches.length};
}
