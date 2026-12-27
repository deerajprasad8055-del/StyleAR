// Derive a shading field from the reconstructed garment. Narrow generated
// edges (buttons, lettering) and low-frequency exposure changes should not
// displace or recolor the actual product. Work once at calibration time.
export function fabricLight(data,w,h) {
  const stride=w+1;
  const sum=new Float64Array(stride*(h+1));
  const weights=new Float64Array(sum.length);
  const histogram=new Uint32Array(256);
  const luminance=new Uint8Array(w*h);
  let n=0;
  for(let i=0;i<w*h;i++) {
    const j=i*4;
    const l=luminance[i]=Math.round(.299*data[j]+.587*data[j+1]+.114*data[j+2]);
    if(data[j+3]>192) {
      histogram[l]++;
      n++;
    }
  }
  if(!n) throw Error('No reliable garment area. Try a front-facing pose.');
  let median=0, cumulative=histogram[0];
  while(cumulative<n/2) cumulative+=histogram[++median];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=y*w+x, k=(y+1)*stride+x+1;
    const l=luminance[i];
    const outlier=Math.abs(l-median)>Math.max(38,median*.44);
    const weight=outlier ? 0 : data[4*i+3]/255;
    sum[k]=sum[k-1]+sum[k-stride]-sum[k-stride-1]+l*weight;
    weights[k]=weights[k-1]+weights[k-stride]-weights[k-stride-1]+weight;
  }
  function mean(x,y,r) {
    const a=Math.max(0,x-r), b=Math.min(w,x+r+1);
    const c=Math.max(0,y-r)*stride, d=Math.min(h,y+r+1)*stride;
    const area=t=>t[d+b]-t[d+a]-t[c+b]+t[c+a];
    const weight=area(weights);
    return weight>0 ? area(sum)/weight : median;
  }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=4*(y*w+x);
    const local=mean(x,y,4), broad=mean(x,y,34);
    const detail=(local-broad)/Math.max(44,broad);
    const gain=Math.max(.71,Math.min(1.2,1+1.45*detail));
    data[i]=data[i+1]=data[i+2]=Math.round(160*gain);
  }
  return data;
}
