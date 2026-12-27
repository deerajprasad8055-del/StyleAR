import {useState} from 'react';
import {outfits} from '../data/outfits.js';
import pink from '../../../Inventory/Pink_single_shoulder.jpg?url';
import blue from '../../../Inventory/Light_blue_tshirt.jpg?url';
import jeans from '../../../Inventory/Screenshot 2026-10-31 132255.png?url';
import trousers from '../../../Inventory/Wtrouser2.jpg?url';
import floral from '../../../Inventory/Screenshot 2026-10-31 130752.png?url';
import dots from '../../../Inventory/Screenshot 2026-10-31 130840.png?url';

// These examples use the normal shopper import dialog and are preview-only.
const samples={
  Tops:[['One shoulder',pink],['Blue tee',blue]],
  Bottoms:[['Denim jeans',jeans],['Wide leg',trousers]],
  Dresses:[['Floral dress',floral],['Polka dot dress',dots]]
};

function Thumbnail({src}){
  return <img src={src} alt="" className="min-w-0 flex-1 h-full object-contain transition-transform group-hover:scale-105"/>;
}

export default function CatalogShelf({items,selection,onItem,onOutfit,onSample}){
  const [view,setView]=useState('Catalog');
  const [busy,setBusy]=useState(null);
  const [error,setError]=useState('');
  const {image,bottom,category}=selection;
  const card='group rounded-xl p-1 text-center min-w-0 border border-slate-700 bg-slate-900 hover:border-sky-400 aria-pressed:border-sky-400 aria-pressed:bg-blue-950 aria-pressed:ring-1 aria-pressed:ring-sky-400';
  const tile='flex items-center justify-center h-20 rounded-lg bg-gradient-to-br from-slate-100 to-slate-300 p-1.5';
  const caption='block text-white text-[11px] font-semibold mt-1 leading-tight';
  async function sample(name,url){
    setError('');
    setBusy(name);
    try {
      const response=await fetch(url);
      if(!response.ok)throw Error();
      const blob=await response.blob();
      if(!blob.type.startsWith('image/'))throw Error();
      onSample(new File([blob],name+(blob.type==='image/png'?'.png':'.jpg'),{type:blob.type}));
    }catch{
      setError('Could not open this sample. Try another image.');
    }finally{setBusy(null);}
  }
  return <section aria-label="Garment library" className="mb-3 rounded-2xl bg-slate-950 p-2.5 text-slate-300">
    <div className="flex flex-wrap gap-1 mb-2">
      {['Catalog','Complete outfits','Samples'].map(label=>
        <button key={label} type="button" aria-pressed={label===view} disabled={!!busy}
          onClick={()=>{setView(label);setError('');}}
          className="flex-auto rounded-lg py-1.5 px-1 text-xs font-semibold hover:text-white aria-pressed:bg-blue-600 aria-pressed:text-white">{label}</button>)}
    </div>
    {view==='Catalog' && <div className="grid grid-cols-4 gap-1.5">
      {items.map(item=>{
        const selected=item.colors.find(color=>color.image===image);
        return <button key={item.id} type="button" className={card} title={item.name}
          aria-label={item.name} aria-pressed={!!selected} onClick={()=>onItem(item)}>
          <span className={tile}><Thumbnail src={(selected||item.colors[0]).image}/></span>
          <span className={caption}>{item.shortName}</span>
        </button>;
      })}
    </div>}
    {view==='Complete outfits' && <>
      <div className="grid grid-cols-3 gap-2">
        {outfits.map(look=>{
          const {top,bottom:lower}=look;
          return <button key={look.name} type="button" className={card}
            title={top.color.name+' '+top.item.shortName+' + '+lower.color.name+' '+lower.item.shortName}
            aria-pressed={image===top.color.image && bottom?.image===lower.color.image}
            onClick={()=>onOutfit(look)}>
            <span className={tile}><Thumbnail src={top.color.image}/><Thumbnail src={lower.color.image}/></span>
            <span className={caption}>{look.name}</span>
            <span className="text-[10px] text-slate-300">+ {lower.item.shortName}</span>
          </button>;
        })}
      </div>
      <p className="text-xs mt-2">Show hips and knees. Choose bottom size or Top only beside the preview.</p>
    </>}
    {view==='Samples' && <>
      <div className="grid grid-cols-2 gap-2">
        {samples[category].map(([name,url])=><button key={name} className={card} type="button"
          disabled={!!busy} onClick={()=>sample(name,url)}>
          <span className={tile}><Thumbnail src={url}/></span>
          <span className={caption}>{busy===name?'Opening…':name}</span>
        </button>)}
      </div>
      <p className="text-xs mt-2" role="status">{error||'Try a product photo with automatic cutout. Preview only.'}</p>
    </>}
  </section>;
}

export function CatalogPreview({selection,name,price,onReset,onUnpair}){
  const {image,bottom,size}=selection;
  return <figure className="rounded-2xl overflow-hidden mb-3 bg-slate-900 text-white">
    <div className="relative w-full aspect-[5/3] flex items-center gap-2 p-3 bg-gradient-to-br from-slate-200 to-slate-400">
      <img src={image} alt={name} className="min-w-0 flex-1 h-full object-contain"/>
      {bottom && <img src={bottom.image} alt={bottom.name} className="min-w-0 flex-1 h-full object-contain"/>}
      {onReset && <button type="button" onClick={onReset} title="Reset to inventory preset"
        className="absolute top-2 right-2 bg-slate-900/90 px-2 py-1 rounded-lg text-xs">Reset</button>}
    </div>
    <figcaption className="px-3 py-2 text-xs">
      <div className="flex justify-between gap-2 font-semibold">
        <span className="min-w-0 truncate" title={name}>{name} · {size}</span>
        <span className="text-blue-300 shrink-0">{onReset?'Preview':(bottom?'Top ':'')+price}</span>
      </div>
      {bottom && <div className="flex items-center justify-between gap-2 mt-1 text-slate-300">
        <span className="min-w-0 truncate" title={bottom.name}>{bottom.name} · {bottom.size}</span>
        <button type="button" onClick={onUnpair} className="text-blue-300 underline shrink-0">Top only</button>
      </div>}
    </figcaption>
  </figure>;
}
