import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { referencePose, reconstruct } from '../neuralPanel';

const categories = { Tops: 'tops', Bottoms: 'bottoms', Dresses: 'one-pieces' };

function snapshot(source, x, width, mirror) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, -x, 0);
  return new Promise((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(Error('Could not capture frame.')), 'image/png'));
}

export default function AiPhoto({ frame, landmarks, garment, segmenter, lastPoseTime, tracking, category }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState('');
  const request = useRef(null);
  useEffect(() => () => {
    request.current?.abort();
    if (photo) URL.revokeObjectURL(photo);
  }, [photo]);

  const [panel,setPanel] = useState(()=>garment.current?.panel ?? null);
  async function capture(neural=false) {
    const source = frame.current, points = landmarks.current, item = garment.current;
    if (!points?.[11] || !points[12]) {
      setError('Show both shoulders for AI photo. For a lower-body crop use 2D Capture Result.');
      return;
    }
    if (!source || !item || performance.now()-lastPoseTime.current > 450) {
      setError('Wait for a steady pose.');
      return;
    }
    setBusy(neural ? 'fabric' : 'photo');
    setError('');
    const controller = new AbortController();
    request.current = controller;
    try {
      // Crop the same unpainted frame as the landmarks. Keep visible wrists
      // and hips inside the crop without stretching the person to portrait.
      const { width, height } = source;
      const center = (points[11].x+points[12].x)*width/2;
      const reach = [11,12,13,14,15,16,23,24,27,28]
        .filter(i => points[i]?.visibility > .55)
        .map(i => Math.abs(points[i].x*width-center)+height*.09);
      const crop = Math.min(width, Math.ceil(2*Math.max(height/3,...reach)));
      const x = Math.max(0,Math.min(width-crop,Math.round(center-crop/2)));
      const pose = neural && referencePose(points,width,height,x,crop);
      const [person, cloth] = await Promise.all([
        snapshot(source,x,crop,true), snapshot(item.texture,0,item.texture.width,false),
      ]);
      const header = new DataView(new ArrayBuffer(4));
      header.setUint32(0,person.size);
      const response = await fetch('http://127.0.0.1:8000/ai-try-on?category='+categories[category], {
        method: 'POST', body: new Blob([header, person, cloth], {type:'application/octet-stream'}),
        signal: controller.signal,
      });
      if (!response.ok) throw Error((await response.json()).detail);
      const blob = await response.blob();
      if (controller.signal.aborted || garment.current!==item) return;
      if (neural) {
        if (!segmenter.current) throw Error('Body segmentation unavailable.');
        const result = await reconstruct(blob,pose,segmenter.current);
        if (!controller.signal.aborted && garment.current===item) {
          item.panel=result;
          setPanel(result);
        }
      } else setPhoto(URL.createObjectURL(blob));
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (!categories[category]) return null;
  const fabricActive = panel && garment.current?.panel===panel;
  return <>
    <button type="button" disabled={busy || !tracking} onClick={()=>capture()}
      title="Generate a still photo locally from the current webcam frame"
      className="pointer-events-auto rounded-full bg-indigo-600 disabled:bg-slate-700 text-white px-3 py-1.5 text-xs font-bold">
      {busy==='fabric' ? 'Building AI fabric…' : busy ? 'Generating locally…' : 'AI photo'}
    </button>
    {category==='Tops' && !busy && <button type="button" disabled={!fabricActive && (!tracking || !segmenter.current)}
      className="pointer-events-auto rounded-full bg-teal-800 disabled:bg-slate-700 text-white px-3 py-1.5 text-xs font-bold"
      title="Face forward, hands away from chest. Reconstruct the shirt locally once, then track it live."
      onClick={()=>{
        if (!fabricActive) return capture(true);
        garment.current.panel=null;
        setPanel(null);
      }}>{fabricActive ? 'AI fabric on · Reset' : 'AI fabric'}</button>}
    {error && <button role="alert" onClick={() => setError('')}
      className="absolute top-10 left-0 pointer-events-auto bg-slate-950 text-white rounded-xl p-2 text-xs">{error} ×</button>}
    {photo && createPortal(<div role="dialog" aria-label="Generated try-on photo" aria-modal="true"
      className="fixed inset-0 z-[999] bg-slate-950/95 flex flex-col gap-3 items-center justify-center text-white">
      <img src={photo} className="max-h-[80vh] max-w-full object-contain" alt="Local AI try-on result" />
      <p className="text-sm">AI photo · Details may differ from the garment</p>
      <button autoFocus onClick={() => setPhoto('')} className="rounded-full bg-indigo-600 px-5 py-2">Back to live fitting</button>
    </div>, document.body)}
  </>;
}
