import {useEffect,useRef,useState} from 'react';
import {localImage} from '../shopImage';
import {analyzePhoto,fitPhoto} from '../photoFit';
import {INVENTORY_ITEMS} from '../data/garmentInventory';
import ShopImport from './ShopImport';
const pairs=INVENTORY_ITEMS.filter(item=>item.category==='Bottoms').flatMap(item=>
  item.colors.map(color=>({image:color.image,name:item.name+' · '+color.name})));

function OutfitPicker({bottom,setPair}){
  const [file,setFile]=useState(null);
  return <div className="flex flex-wrap gap-2 items-center text-sm">
    <label className="flex items-center gap-2 min-w-0 max-w-full">Outfit
      <select aria-label="Outfit bottom" className="min-w-0 rounded-lg bg-slate-800 p-2"
        value={bottom?.prepared ? 'upload' : bottom?.image || ''}
        onChange={e=>{
          const choice=pairs.find(p=>p.image===e.target.value);
          setPair(choice ? {...choice,size:bottom?.size || 'M'} : null);
        }}>
        <option value="">Top only</option>
        {bottom?.prepared && <option value="upload">{bottom.name}</option>}
        {pairs.map(p=><option key={p.image} value={p.image}>{p.name}</option>)}
      </select>
    </label>
    {bottom && <label>Bottom size
      <select className="ml-2 rounded-lg bg-slate-800 p-2"
        value={bottom.size || 'M'} onChange={e=>setPair({...bottom,size:e.target.value})}>
        {['XS','S','M','L','XL'].map(size=><option key={size}>{size}</option>)}
      </select>
    </label>}
    <label className="cursor-pointer text-blue-200 underline">Upload bottom
      <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={e=>{setFile(e.target.files[0] || null);e.target.value='';}}/>
    </label>
    {file && <ShopImport file={file} category="Bottoms" fixedCategory onClose={()=>setFile(null)}
      onApply={prepared=>{
        setPair({name:file.name,image:prepared.image,prepared,size:bottom?.size || 'M'});
        setFile(null);
      }}/>}
  </div>;
}

export default function PhotoResult({mode,photo,setPhoto,selection,name,capture,setPair}) {
  const [analysis,setAnalysis]=useState(null);
  const [output,setOutput]=useState(null);
  const bottoms=selection.category==='Bottoms';
  const renders=useRef(null);
  const [attempt,retry]=useState(0);
  const body=photo && analysis?.photo===photo && analysis.bottoms===bottoms ? analysis.body : null;
  const result=body && output?.body===body && output.selection===selection ? output : null;
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    setAnalysis(null);
    if(!photo) return;
    async function detect(){
      let input;
      if(photo.url){
        input=new Image();input.src=photo.url;await input.decode();
      } else input=await localImage(photo.file);
      if(signal.aborted) return;
      const data=await analyzePhoto(input,signal,bottoms,photo.lower);
      if(!signal.aborted) setAnalysis({photo,bottoms,body:{...data,before:data.original.toDataURL()}});
    }
    detect().catch(e=>{if(!signal.aborted)setAnalysis({photo,error:e?.message || 'Photo analysis failed.'});});
    return ()=>controller.abort();
  },[photo,bottoms]);
  useEffect(()=>{
    setOutput(null);
    if(!body) { renders.current=null; return; }
    const {image,category,prepared,bottom}=selection;
    const last=renders.current;
    if(last?.body!==body || last.image!==image || last.category!==category || last.prepared!==prepared || last.bottom!==bottom)
      renders.current={body,image,category,prepared,bottom,cache:new Map()};
    const controller=new AbortController();
    const finish=value=>{
      if(!controller.signal.aborted) setOutput({body,selection,...value});
    };
    fitPhoto(body,selection,controller.signal,value=>finish({...value,comparing:true}),renders.current.cache)
      .then(finish).catch(e=>finish({error:e?.name==='TimeoutError' ?
        'Garment preparation timed out. Check the local server and retry.' :
        e?.message || 'Could not fit this garment.'}));
    return ()=>controller.abort();
  },[body,selection,attempt]);
  const picker=selection.category==='Tops' && <OutfitPicker bottom={selection.bottom} setPair={setPair}/>;
  if(mode==='Live fitting')return picker ? <section className="rounded-xl bg-slate-900 text-white p-3">{picker}</section> : null;
  const error=result?.error || (photo && analysis?.photo===photo && analysis.error);
  return <section className="p-4 rounded-2xl bg-slate-900 text-white space-y-3">
    <div className="flex gap-4 flex-wrap items-center">
      {capture && <button className="rounded-lg bg-blue-600 px-4 py-2 font-bold" onClick={capture}>Capture camera photo</button>}
      <label className="cursor-pointer text-blue-200 hover:underline">Upload shopper photo
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)setPhoto({file});}}/>
      </label>
      {['male','female'].map((model,i)=><button key={model} className="rounded-lg bg-slate-700 px-3 py-2 text-sm"
        onClick={()=>setPhoto({url:'/catalogs/'+model+'_catalog_tryon.jpg'})}>Sample {i+1}</button>)}
      {photo && <button onClick={()=>setPhoto(null)}>Clear photo</button>}
    </div>
    {picker}
    <p className="text-xs text-slate-300">{bottoms?'Show your waistband, knees and ankles with a small gap between your legs. Your head can be outside the frame.':'Face forward with arms apart. Include your legs for outfits and long garments.'} Your photo stays in this tab. {capture?'The live camera is below.':'Camera off.'}</p>
    {result?.url && result.measurements ? <>
      <div className={mode==='Compare View'?'grid grid-cols-2 gap-2':''}>
        {mode==='Compare View' && <figure>Original<img src={body.before} alt="Original shopper" className="max-h-[55vh] mx-auto"/></figure>}
        <figure>{name} · {selection.size}<img src={result.url} alt="Fitted shopper photo" className="max-h-[55vh] mx-auto"/></figure>
      </div>
      <button className="inline-block font-bold text-blue-200" onClick={()=>{
        const link=document.createElement('a');
        link.download='stylear-fit.png';
        link.href=result.url;
        link.click();
      }}>Download 2D result</button>
      <details open className="text-xs text-slate-300">
        <summary className="cursor-pointer">Rendered {selection.bottom?'top ':''}size on this photo</summary>
        {result.measurements.map(({variant,area,section})=>
          <p key={variant} className="my-1">{variant} · {area.toLocaleString('en-US')} garment pixels
            {section?.width && ` · Torso width ${section.width} px`}
            {section?.hem && ` · Hem row ${section.hem} px`}</p>)}
        {result.comparing && <p role="status">Comparing sizes…</p>}
        <p>Pixel counts include visible sleeves and vary with occlusion. A larger hem row means a lower hem. Clipped measurements are omitted.</p>
      </details>
    </> : <p role="status">{error || (body?'Fitting the garment…':photo?'Finding your pose…':'Capture or upload a shopper photo to start.')}
      {error && <button className="ml-3 underline" onClick={()=>body ? retry(n=>n+1) : setPhoto({...photo})}>Retry</button>}
    </p>}
  </section>;
}
