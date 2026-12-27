import model from './contourWeights.js';

// Causal regression over five observations of one torso edge or sleeve radius.
// Keep missing mask edges distinct from valid narrow sleeves.
export function contourWidth(cache,key,target,nominal,min,max) {
  const samples = cache[key] ??= [];
  samples.push(Number.isFinite(target) ? Math.min(max,Math.max(min,target)) : null);
  if (samples.length > 5) samples.shift();
  const valid = samples.filter(v=>v!==null);
  if (!valid.length) return nominal;
  if (samples.length < 5 || valid.length < 2) return valid.at(-1);
  const mid = (max+min)/2, scale = (max-min)/2;
  const x = samples.map(v=>v===null ? 0 : (v-mid)/scale)
    .concat(samples.map(v=>Number(v!==null)));
  const dot = (w,offset=0) => x.reduce((sum,v,i)=>sum+v*w[i+offset],0);
  let y = model.out[0]+dot(model.out,1);
  for (let j=0;j<model.bias.length;j++) {
    y += model.out[11+j]*Math.max(0,model.bias[j]+dot(model.weights[j]));
  }
  // Never extrapolate outside the measured envelope.
  return Math.max(Math.min(...valid),Math.min(Math.max(...valid),mid+scale*y));
}
