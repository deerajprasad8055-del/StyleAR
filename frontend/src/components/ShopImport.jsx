import {useEffect,useRef,useState,useMemo} from 'react';
import {localImage,isolateProduct,cropCanvas} from '../shopImage';

const stages={
  preparing:'Preparing your photo',
  reading:'Checking the image',
  loading:'Loading the local clothing model',
  waiting:'Waiting for the clothing model',
  parsing:'Identifying clothing and skin',
  hanger:'Removing the backdrop from the hanging garment',
  isolating:'Separating the garment',
  measuring:'Measuring the garment',
  finishing:'Finishing the preview'
};

function CutoutProgress({stage}){
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const start=performance.now();
    const tick=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000);
    return ()=>clearInterval(tick);
  },[]);
  return <div className="w-full p-4 text-center text-sm">
    <p role="status">{stages[stage] || stages.reading}</p>
    <progress aria-label="Garment processing" className="my-3 block mx-auto h-2 w-3/4 accent-sky-400"/>
    <span className="text-xs tabular-nums text-slate-200">{seconds}s elapsed</span>
    {stage==='loading' && <p className="mt-2 text-xs">The first load can take a minute. Keep this window open.</p>}
  </div>;
}

export default function ShopImport({file,category,onApply,onClose,fixedCategory=false}) {
  const dialog=useRef(null), start=useRef(null);
  const [source,setSource]=useState(null), [crop,setCrop]=useState(null);
  const [kind,setKind]=useState(category), [strength,setStrength]=useState(32);
  const [sleeve,setSleeve]=useState('auto');
  const [longTop,setLongTop]=useState(null);
  const [fullLength,setFullLength]=useState(false);
  const [result,setResult]=useState(null), [error,setError]=useState('');
  const [stage,setStage]=useState('preparing');
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    let active=true;
    localImage(file).then(img=>{
      if(Math.min(img.width,img.height)<48) throw Error('Choose a larger image.');
      if(active)setSource(img);
    })
      .catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;node.close();};
  },[file]);
  useEffect(()=>{
    if (!source) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const item=await isolateProduct(source,crop,kind,strength,controller.signal,
          next=>{if(!controller.signal.aborted)setStage(next);});
        if(!controller.signal.aborted) setResult(item);
      } catch(e) { if(!controller.signal.aborted) setError(e.message); }
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[source,crop,kind,strength]);
  const preview=useMemo(()=>source && cropCanvas(source,null,800).toDataURL(),[source]);
  function edit(set,value) {
    if(!source) return;
    setStage('preparing');setResult(null);setError('');set(value);
  }
  function point(e) {
    const r=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.max(0,Math.min(1,v)));
  }
  return <dialog ref={dialog} onCancel={onClose}
    className="m-auto w-[94vw] max-w-2xl rounded-2xl bg-slate-950 p-5 text-white backdrop:bg-black/70">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold text-lg">Check your garment</h2>
      <select aria-label="Garment type" disabled={fixedCategory} className="rounded-lg bg-slate-800 p-2" value={kind}
        onChange={e=>edit(setKind,e.target.value)}>
        {['Tops','Bottoms','Dresses'].map(k=><option key={k}>{k}</option>)}
      </select>
    </div>
    <p className="my-3 text-sm text-slate-300">Use a clear front view with the whole garment visible. Try the full photo first. Drag to crop if needed.</p>
    <div className="grid grid-cols-2 gap-3">
      <div className="grid place-items-center rounded-lg bg-slate-800">
        {source && <div className="relative touch-none select-none cursor-crosshair overflow-hidden"
          onPointerDown={e=>{start.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>{
            if (!start.current) return;
            const [x,y]=start.current,[u,v]=point(e);
            edit(setCrop,[Math.min(x,u),Math.min(y,v),Math.abs(x-u),Math.abs(y-v)]);
          }}
          onLostPointerCapture={()=>{start.current=null;}}>
          <img draggable={false} src={preview} alt="Original product" className="max-h-[42vh] max-w-full block"/>
          {crop && <div className="absolute border-2 border-blue-400 pointer-events-none" style={{
            left:crop[0]*100+'%',top:crop[1]*100+'%',width:crop[2]*100+'%',height:crop[3]*100+'%',
            boxShadow:'0 0 0 100vw #02061799'}}/>}
        </div>}
      </div>
      <div className="grid place-items-center rounded-lg bg-slate-600">
        {result ? <img src={result.image} alt="Isolated garment" className="max-h-[42vh] max-w-full"/> :
          error ? <span role="alert" className="text-sm p-3">{error}</span> :
          <CutoutProgress key={JSON.stringify([kind,crop,strength])} stage={stage}/>}
      </div>
    </div>
    <div className="flex flex-wrap justify-between my-4 gap-2 text-sm">
      <button onClick={()=>edit(setCrop,null)} disabled={!crop} className="disabled:opacity-40">Reset crop</button>
      <label className="flex gap-2 items-center">{result?.geometry.model_worn ? 'Model removed · trim edges' : 'Background removal'}
        <input type="range" min="4" max="96" value={strength} onChange={e=>edit(setStrength,+e.target.value)}/>
      </label>
    </div>
    {kind==='Bottoms' && result && <p role="status" className="mb-3 text-sm text-slate-200">
      {result.geometry.separate_legs ? 'Two legs detected. Check that both cuffs and the waistband are visible.' :
        'Single panel detected. For trousers, reset the crop or adjust removal until both legs are detected.'}
    </p>}
    {kind==='Dresses' && <label className="flex items-center gap-2 mb-3 text-sm">
      <input type="checkbox" checked={fullLength} onChange={e=>setFullLength(e.target.checked)}/>
      Ankle-length dress · keep both ankles visible
    </label>}
    {kind==='Tops' && <label className="flex items-center gap-2 mb-3 text-sm">
      <input type="checkbox" checked={longTop ?? !!result?.geometry.longTop} onChange={e=>setLongTop(e.target.checked)}/>
      Long top / kurta · near knee length
    </label>}
    <div className="flex flex-wrap items-center gap-4 justify-end">
      {kind==='Tops' && <select aria-label="Sleeve length" className="mr-auto bg-slate-800 p-2 rounded-lg"
        value={sleeve} onChange={e=>setSleeve(e.target.value)}>
        <option value="auto">Auto sleeves {result && (result.geometry.singleShoulder?'· one shoulder':result.geometry.sleeveless?'· sleeveless':result.geometry.long_sleeves?'· long':'· short')}</option>
        <option value="none">Sleeveless</option>
        <option value="short">Short sleeves</option>
        <option value="long">Long sleeves</option>
      </select>}
      <button onClick={onClose}>Cancel</button>
      <button disabled={!result} className="rounded-xl px-4 py-2 bg-blue-600 font-bold disabled:opacity-40"
        onClick={()=>onApply(kind==='Tops' ? {...result,geometry:{
          ...result.geometry,longTop:longTop ?? result.geometry.longTop,
          forceLong:sleeve==='long',
          singleShoulder:sleeve==='auto'||sleeve==='none'?result.geometry.singleShoulder:null,
          sleeveless:sleeve==='none'||(sleeve==='auto' && !!result.geometry.sleeveless),
          long_sleeves:sleeve==='auto'?result.geometry.long_sleeves:sleeve==='long'
        }} : kind==='Dresses' ? {...result,geometry:{...result.geometry,fullLength}} : result)}>Use this garment</button>
    </div>
  </dialog>;
}
