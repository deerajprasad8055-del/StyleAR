import React,{useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import SmartMirrorWebcam from './components/SmartMirrorWebcam';
import {localImage,isolateProduct} from './shopImage';
import './index.css';

// Read only the transparent WebGL layer, never the camera canvas.
function probe(canvas,fit,mask){
  const {width:w,height:h}=canvas;
  const copy=document.createElement('canvas');
  copy.width=Math.round(w/2);copy.height=Math.round(h/2);
  const ctx=copy.getContext('2d');
  ctx.drawImage(canvas,0,0,copy.width,copy.height);
  const pixels=ctx.getImageData(0,0,copy.width,copy.height).data;
  const ink=(x,y)=>x>=0 && x<w && y>=0 && y<h &&
    pixels[(Math.floor(y/2)*copy.width+Math.floor(x/2))*4+3]>128;
  const [cx,cy]=fit.center,s=fit.span;
  const legs=[fit.leftLeg,fit.rightLeg];
  const belt=[-.55,0,.55].filter(d=>ink(cx+d*s,cy+.12*s)).length;
  let joints=0,hits=0,total=0;
  for(const [i,[kx,ky,ax,ay]] of legs.entries()){
    joints+=Number(ink(kx,ky))+Number(ink(ax,ay));
    const [x,y]=fit.shoulders.slice(i*2,i*2+2);
    for(const [x0,y0,x1,y1] of [[x,y,kx,ky],[kx,ky,ax,ay]]){
      for(let j=1;j<=10;j++)for(let d=-6;d<=6;d++){
        const u=x0+(x1-x0)*j/10+d*.08*s,v=y0+(y1-y0)*j/10;
        if(!mask || u<=0 || u>=w || v<=0 || v>=h)continue;
        const index=4*(Math.floor(v*mask.height/h)*mask.width+Math.floor((1-u/w)*mask.width));
        if(mask.data[index]<150)continue;
        total++;hits+=Number(ink(u,v));
      }
    }
  }
  return {belt,joints,hits,total,copy};
}

function Check(){
  const [files,setFiles]=useState([]),[rows,setRows]=useState([]);
  const [active,setActive]=useState(null),[status,setStatus]=useState('Select product images to begin.');
  const [running,setRunning]=useState(false);
  const batch=useRef(null);
  async function next(run){
    if(batch.current!==run)return;
    if(run.index>=run.files.length){
      setStatus('Complete · '+run.index+' files checked');setRunning(false);return;
    }
    const file=run.files[run.index++];
    const label=run.index+'/'+run.files.length+' · '+file.name;
    setStatus('Preparing '+label);
    run.current=null;
    try{
      const item=await isolateProduct(await localImage(file),null,'Bottoms',32,AbortSignal.timeout(30000));
      if(batch.current!==run)return;
      if(!item.geometry.separate_legs)throw Error('Single panel');
      run.current={item,label,n:0,belt:0,joints:0,hits:0,total:0,last:0};
      setActive(item);setStatus(label+' · Waiting for both ankles');
    }catch(e){
      if(batch.current!==run)return;
      setRows(prev=>[...prev,{label,result:e.message}]);next(run);
    }
  }
  function observe(canvas,fit,points,item,mask){
    const run=batch.current,r=run?.current;
    if(!r || item.prepared!==r.item || performance.now()-r.last<190 || !mask || !item.geometry.pantRows)return;
    if(![27,28].every(i=>points[i]?.visibility>=.3 && points[i].y<.99 && points[i].y>0))return;
    r.last=performance.now();
    const p=probe(canvas,fit,mask);
    for(const k of ['belt','joints','hits','total'])r[k]+=p[k];
    r.n++;
    setStatus(r.label+' · '+r.n+'/12 live samples');
    if(r.n===6)r.preview=p.copy.toDataURL();
    if(r.n===12){
      const result='Waist '+r.belt+'/36 · Knees and ankles '+r.joints+'/48 · Mask '+r.hits+'/'+r.total;
      setRows(prev=>[...prev,{label:r.label,result,preview:r.preview}]);
      run.current=null;next(run);
    }
  }
  function stop(){
    batch.current=null;setRunning(false);setActive(null);setStatus('Camera stopped');
  }
  return <main className="min-h-screen bg-slate-950 text-slate-100 p-6">
    <div className="mx-auto max-w-6xl space-y-3">
      <h1 className="text-2xl font-bold">Live pants check</h1>
      <p>Size M · Full image · Removal 32. Face the camera and keep both feet visible. Only garment previews are retained in this tab.</p>
      <div className="flex gap-4 items-center">
        <input aria-label="Choose pants" type="file" multiple accept="image/*" disabled={running}
          className="file:bg-slate-700 file:rounded file:px-3 file:py-2 file:mr-2"
          onChange={e=>setFiles(Array.from(e.target.files).sort((a,b)=>a.name.localeCompare(b.name)))}/>
        <button className="bg-blue-600 px-4 py-2 rounded disabled:opacity-40" disabled={!files.length||running}
          onClick={()=>{setRows([]);setRunning(true);next(batch.current={files,index:0});}}>Run live checks</button>
        {active && <button onClick={stop}>Stop camera</button>}
      </div>
      <p role="status" className="text-cyan-300 font-semibold">{status}</p>
      <div style={{maxWidth:'min(900px, 95vh)',margin:'0 auto'}}>
        {active && <SmartMirrorWebcam garmentImage={active.image} preparedGarment={active}
          category="Bottoms" selectedSize="M" onOverlayFrame={observe}/>}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {rows.map(({label,result,preview})=><figure key={label} className="bg-slate-800 rounded p-2 text-xs">
          <figcaption>{label}</figcaption>
          {preview && <img className="bg-slate-500 w-full" alt="Garment layer" src={preview}/>}
          <p>{result}</p>
        </figure>)}
      </div>
    </div>
  </main>;
}
createRoot(document.getElementById('root')).render(<Check/>);
