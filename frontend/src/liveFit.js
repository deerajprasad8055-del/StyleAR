import * as THREE from 'three';
import { createProbeReader } from './motionCheck.js';
import { foldShader } from './foldShader.js';
import { contourWidth } from './temporalContour.js';
import {legWidths,trouserAtlas} from './bottomFit.js';
import {joinedSleeves} from './joinedSleeves.js';

export const grades = { XS: .88, S: .94, M: 1, L: 1.08, XL: 1.18 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// A pose-only wrist sometimes stops inside a dark cuff. Sample three
// parallel lines, keeping the center and at least one side on clothing.
export function cuffExtension(mask, width, height, elbow, wrist, span) {
  const dx=wrist[0]-elbow[0], dy=wrist[1]-elbow[1];
  const length=Math.hypot(dx,dy);
  if (!mask || length<.32*span) return 0;
  const cloth = (along,side) => {
    const x=Math.floor((1-(wrist[0]+(along*dx-side*dy)/length)/width)*mask.width);
    const y=Math.floor((wrist[1]+(along*dy+side*dx)/length)/height*mask.height);
    if (x<0 || x>=mask.width || y<0 || y>=mask.height) return false;
    const i=4*(y*mask.width+x);
    return mask.data[i]>95 && mask.data[i+1]>180 && mask.data[i+2]<24;
  };
  const step=Math.max(width/mask.width,height/mask.height);
  let end=0;
  for (let d=0; d<=Math.min(.18*span,.26*length); d+=step) {
    if (!cloth(d,0) || !(cloth(d,.05*span) || cloth(d,-.05*span))) break;
    end=d;
  }
  // The shader already covers the first 9.5% beyond a pose wrist.
  return Math.max(0,(end-.095*length)/length);
}

// Follow a cropped sleeve to the side of the image only if each sampled
// column contains a continuous band of clothing near the previous center.
function croppedSleeve(mask,width,height,shoulder,elbow,span,side) {
  const dx=side*(elbow[0]-shoulder[0]);
  const edge=side<0?0:width, distance=side*(edge-elbow[0]);
  if (!mask || dx<.28*span || Math.abs(elbow[1]-shoulder[1])>.65*dx ||
      distance<=0 || distance>.94*span) return null;
  const steps=Math.ceil(distance/(.05*span)), pixel=height/mask.height;
  let y=elbow[1];
  for(let k=0;k<=steps;k++){
    const x=elbow[0]+side*distance*k/steps;
    const col=clamp(Math.floor((1-x/width)*mask.width),0,mask.width-1);
    const row=Math.floor(y/pixel), radius=Math.ceil(.13*span/pixel);
    const cloth=v=>{
      if(v<0 || v>=mask.height) return false;
      const j=4*(v*mask.width+col);
      return mask.data[j]>65 && mask.data[j+1]>100 && mask.data[j+2]<48;
    };
    if (!cloth(row)) return null;
    let lo=row, hi=row;
    while(lo>row-radius && cloth(lo-1)) lo--;
    while(hi<row+radius && cloth(hi+1)) hi++;
    if ((hi-lo+1)*pixel<.05*span) return null;
    y=(lo+hi+1)*.5*pixel;
    if(Math.abs(y-elbow[1])>.33*span) return null;
  }
  return [edge+side*.025*span,y];
}

// The parser groups trousers and shirts together. Look for a coherent
// colour boundary across the waist, ignoring isolated shadows and hands.
export function waistBoundary(sample) {
  const edges=[],subtle=[];
  for (const side of [-.31,-.16,0,.16,.31]) {
    let best=0, boundary=0;
    for (let i=0;i<=18;i++) {
      const depth=.84+i*.02;
      const above=sample(side,depth-.035), below=sample(side,depth+.035);
      if(!above || !below) continue;
      const score=Math.hypot(...[0,1,2].map(k=>above[k]-below[k]));
      if(score>best){best=score;boundary=depth;}
    }
    if(best>56) edges.push(boundary);
    if(best>28) subtle.push(boundary);
  }
  edges.sort((a,b)=>a-b);
  const middle=edges[Math.floor(edges.length/2)];
  const consistent=edges.filter(d=>Math.abs(d-middle)<.068);
  if(consistent.length>=3)return consistent.reduce((a,b)=>a+b,0)/consistent.length;
  // A dark shirt over dark trousers needs a weaker contrast threshold.
  // Require agreement across the entire waist to exclude a shadow or arm.
  if(subtle.length===5 && Math.max(...subtle)-Math.min(...subtle)<=.06)
    return subtle.reduce((a,b)=>a+b,0)/5;
  return null;
}

function findWaist(history,x,y,span,torso,angle,lean,width,height) {
  if (!history.frame || !history.coverage || y+torso*.84>height) return null;
  const canvas=history.waistCanvas ??= document.createElement('canvas');
  if (canvas.width!==128) canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(history.frame,0,0,128,128);
  const pixels=ctx.getImageData(0,0,128,128).data;
  const mask=history.coverage;
  const [c,s]=angle;
  return waistBoundary((side,depth)=>{
    const v=torso*depth,u=span*side+lean*v;
    const px=1-(x+c*u-s*v)/width,py=(y+s*u+c*v)/height;
    if(px<0 || px>=1 || py<0 || py>=1) return null;
    const j=4*(Math.floor(py*mask.height)*mask.width+Math.floor(px*mask.width));
    if(mask.data[j]<115 || mask.data[j+2]>90) return null;
    const i=4*(Math.floor(py*128)*128+Math.floor(px*128));
    return pixels.subarray(i,i+3);
  });
}

// Only extend a top when cloth continues across the waist, not for
// a hanging arm on one side. Limit the extra length to a narrow hem band.
export function hemDrop(mask,width,height,center,rotation,lean,drop,span) {
  if (!mask || drop<.85*span) return 0;
  const [c,s]=rotation;
  const step=Math.max(width/mask.width,height/mask.height,.012*span);
  let extra=0;
  for(let d=-.045*span;d<=.135*span;d+=step){
    let count=0;
    const v=drop+d;
    for(const fraction of [-.4,-.2,0,.2,.4]){
      const u=fraction*span+lean*(v-.2*span);
      const x=Math.floor((1-(center[0]+c*u-s*v)/width)*mask.width);
      const y=Math.floor((center[1]+s*u+c*v)/height*mask.height);
      if(x<0 || x>=mask.width || y<0 || y>=mask.height) continue;
      const j=4*(y*mask.width+x);
      if(mask.data[j]>100 && mask.data[j+1]>160 && mask.data[j+2]<24) count++;
    }
    if(count<3) break;
    extra=Math.max(extra,d);
  }
  return extra;
}

// Share only decoded pixels. Each fit owns its geometry and pose state.
// Uploaded textures can be collected when their selection is released.
const uploads = new WeakMap(), catalog = new Map();
const freshFit = item => ({...item, geometry:structuredClone(item.geometry)});
export async function prepareGarment(source, category, signal, prepared) {
  signal?.throwIfAborted();
  if (prepared) {
    if (prepared.image !== source || prepared.category !== category)
      throw Error('Garment selection changed. Reprocess the original image.');
    const hit=uploads.get(prepared);
    const settings=JSON.stringify(prepared.geometry);
    if(hit && hit.source===source && hit.settings===settings && hit.item.category===category)
      return freshFit(hit.item);
    const item=await decodeGarment(prepared, category);
    signal?.throwIfAborted();
    uploads.set(prepared,{source,settings,item});
    return freshFit(item);
  }
  // Thumbnail requests can be cached without CORS headers. Use a distinct
  // resource key for the pixel-readable texture in Chromium.
  const builtIn=source.startsWith('http://127.0.0.1:8000/catalog/');
  const key=category+' '+source;
  if(builtIn && catalog.has(key)){
    const hit=catalog.get(key);
    catalog.delete(key);
    catalog.set(key,hit);
    return freshFit(hit);
  }
  const url = builtIn ? source + '?texture=1' : source;
  const photo = await fetch(url, { signal, cache: 'no-store' });
  if (!photo.ok) throw new Error('Garment unavailable');
  const response = await fetch('http://127.0.0.1:8000/live-garment?category=' + encodeURIComponent(category), {
    method: 'POST', signal, headers: { 'Content-Type': 'application/octet-stream' },
    body: await photo.arrayBuffer(),
  });
  if (!response.ok) throw new Error('Could not isolate garment');
  const item=await decodeGarment(await response.json(), category);
  signal?.throwIfAborted();
  if(!builtIn)return item;
  catalog.set(key,item);
  if(catalog.size>8)catalog.delete(catalog.keys().next().value);
  return freshFit(item);
}

async function decodeGarment({ image, geometry: original }, category) {
  const geometry = {...original};
  const texture = new Image();
  texture.src = image;
  await texture.decode();
  let sleeves = null;
  if (category === 'Tops') {
    if(!geometry.sleeveless && !geometry.singleShoulder){
      sleeves=sleeveAtlas(texture,geometry,geometry.sleeve_end ?? 1);
      if(!sleeves && geometry.forceLong){
        const canvas=document.createElement('canvas');
        canvas.width=texture.width;
        canvas.height=texture.height;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(texture,0,0);
        const pixels=ctx.getImageData(0,0,texture.width,texture.height);
        Object.assign(geometry,joinedSleeves(pixels,geometry,true));
        sleeves=sleeveAtlas(texture,geometry);
        if(!sleeves)throw Error('Cannot separate both sleeves. Choose a front view with visible cuffs.');
      }
    }
  }
  else {
    const source = document.createElement('canvas');
    const {width:w,height:h}=texture;
    source.width=w;
    source.height=h;
    const ctx=source.getContext('2d');
    ctx.drawImage(texture,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const bounds=(y,lo,hi)=>{
      const opaque=x=>pixels[4*(Math.floor(y*h)*w+x)+3]>120;
      while(lo<hi && !opaque(lo)) lo++;
      while(hi>lo && !opaque(hi)) hi--;
      return [lo,hi];
    };
    if (geometry.separate_legs) {
      return {texture:trouserAtlas(source,pixels,geometry),geometry,category,sleeves};
    } else if(category==='Dresses') {
      // Measure the narrow part of the bodice above the flared skirt.
      const rows=Array.from({length:16},(_,i)=>bounds(.23+i*.01,0,w-1))
        .filter(([a,b])=>b-a>w*.26).sort((a,b)=>(a[1]-a[0])-(b[1]-b[0]));
      const waist=rows[Math.floor(rows.length*.2)];
      if (waist) {
        geometry.bodice=waist[1]-waist[0];
        geometry.dressProfile=dressProfile(bounds,w,geometry.bodice);
        if (geometry.shoulder_span > geometry.bodice*1.36) {
          const inset=geometry.bodice*.56;
          sleeves=sleeveAtlas(texture,{armpit_l:[w/2-inset],armpit_r:[w/2+inset]},.28);
          geometry.long_sleeves=false;
        }
      }
    }
  }
  return { texture, geometry, category, sleeves };
}

// Unwrap only real fabric on each side of the torso. A rectangular atlas
// lets the shader bend each sleeve without stretching the chest lettering.
export function foldedJacketPanel(geometry,w,h,widthAt){
  if(geometry.style || !geometry.long_sleeves || geometry.longTop ||
     !(geometry.sleeve_end>.54 && geometry.sleeve_end<.75) || h>w*1.10)return null;
  // Elbows point outward while the cuffs touch the hem. A horizontal
  // slice through the elbows would put sleeve material on the chest.
  const [elbow,lower,hem]=[.54,.76,.94].map(widthAt);
  if(elbow<.94*w || lower>elbow-.10*w || hem>lower-.10*w || hem<.42*w || hem>.64*w)return null;
  return clamp(hem*1.13,.56*w,.69*w);
}

export function sleeveAtlas(image, geometry, fraction=1) {
  const { width: w, height: h } = image;
  let panel = geometry.armpit_r[0] - geometry.armpit_l[0];
  if (w < panel * 1.12) return null;
  const source = document.createElement('canvas');
  source.width = w;
  source.height = h;
  const ctx = source.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const folded=!geometry.model_worn && foldedJacketPanel(geometry,w,h,t=>{
    let n=0;
    for(let x=0;x<w;x++)if(pixels[4*(Math.floor(t*h)*w+x)+3]>145)n++;
    return n;
  });
  if(folded){
    panel=folded;
    geometry.armpit_l=[(w-panel)/2,geometry.armpit_l[1]];
    geometry.armpit_r=[(w+panel)/2,geometry.armpit_r[1]];
    fraction=.95;
  }
  if(folded || (geometry.model_worn && geometry.long_sleeves)){
    // Hanging cuffs can sit below the waistband. Measure the last
    // continuous center fabric without moving the chest artwork.
    const ends=[];
    for(let i=-3;i<=3;i++){
      const x=Math.round(w/2+i*panel*.06);
      let y=h-1;
      while(y>0 && pixels[4*(y*w+x)+3]<200)y--;
      ends.push(y);
    }
    const hem=ends.sort((a,b)=>a-b)[3];
    if(hem>.90*h && hem<h-3)geometry.hemInset=(h-hem+1)/h;
  }
  const atlas = document.createElement('canvas');
  atlas.width = h > 800 ? 1024 : 512;
  atlas.height = clamp(h,512,1536);
  const output = atlas.getContext('2d');
  for (const side of [0, 1]) {
    const seam = Math.round(side ? geometry.armpit_r[0] : geometry.armpit_l[0]);
    const rows = [];
    for (let y = 0; y < h*fraction; y++) {
      let first = -1, last = -1;
      // Scan from the outside on both arms. Starting at the right seam
      // can pick a strip of torso instead of the disconnected sleeve.
      // The upper yoke can extend past the underarm seam. Keep shoulder
      // embroidery out of the sleeve texture as the arm rotates.
      const inset=geometry.longTop && y<h*.34 ? .065*panel : 0;
      const taper=folded ? clamp((y/h-.56)/.39,0,1)*.115*w : 0;
      for (let k = 0; k < (side ? w-seam : seam)-inset+taper; k++) {
        const x = side ? w-1-k : k;
        if (pixels[(y*w+x)*4+3] < 185) continue;
        if (first >= 0 && Math.abs(x-last) > 1) {
          if (Math.abs(last-first) > panel * .07) break;
          first = x;
        }
        if (first < 0) first = x;
        last = x;
      }
      if (Math.abs(last-first) > Math.max(4, panel * .055)) {
        rows.push([Math.min(first,last), Math.max(first,last), y]);
      }
    }
    if (rows.length < .1 * h) return null;
    for (let v = 0; v < atlas.height; v++) {
      const [left, right, y] = rows[Math.floor(v * rows.length / atlas.height)];
      output.drawImage(image, left + 1, y, right - left - 2, 1,
        side * atlas.width/2, v, atlas.width/2, 1);
    }
  }
  return atlas;
}

// Reject isolated hands, clipped heads, and discontinuous jumps before
// updating any scale history. Only distinct pose results count toward lock.
export function poseReady(points, width, height, category, history, mask) {
  const visible = (i, min) => {
    const p = points?.[i];
    return p && p.visibility >= min && p.x > .01 && p.x < .99 && p.y > .01 && p.y < .99;
  };
  const bottom = category === 'Bottoms';
  const i = bottom ? 23 : 11;
  const reject = () => {
    history.locked = false;
    history.count = 0;
    history.span = null;
    history.tilt = null;
    history.fit = null;
    history.arms = {};
    history.contours = null;
    history.torsoRatio = null;
    history.waist = null;
    history.nearArm = null;
    history.hem = 0;
    history.maxi = null;
    history.lower=null;
    history.pantWidths=null;
    return false;
  };
  const confidence=bottom ? (history.locked ? .30 : .45) : .62;
  if (!visible(i, confidence) || !visible(i+1, confidence)) return reject();
  const a = points[i], b = points[i+1];
  const cx = (a.x+b.x)/2, cy = (a.y+b.y)/2;
  const dx = Math.abs(a.x-b.x), dy = Math.abs(a.y-b.y)*height/width;
  // A full-length wearer occupies less horizontal space. Require a
  // coherent hip and knee chain before accepting narrower shoulders.
  const full = !bottom && [23,24,25,26].every(j=>visible(j,.65)) &&
    [23,24].every(j=>points[j].y > cy+.13 && points[j+2].y > points[j].y+.08 &&
      Math.abs(points[j].x-cx) < dx);
  if (dx < (bottom ? .035 : full ? .075 : .115) || dx > .79 || dy > .86 * dx) return reject();
  if(bottom){
    if(![25,26].every(j=>visible(j,.30)&&points[j].y>cy+.04))return reject();
    if(mask && ![cx,a.x,b.x].some(x=>mask.data[4*(Math.floor(cy*mask.height)*mask.width+
      Math.floor(x*mask.width))]>90))return reject();
  }
  if (!bottom) {
    if (!visible(0,.7) || !visible(2,.55) || !visible(5,.55) ||
        !visible(9,.5) || !visible(10,.5)) return reject();
    const nose = points[0];
    // Reacquire near the centre. A small face-like patch at the edge
    // of a couch must not start a new track after the wearer walks away.
    // A seated wearer may have low shoulders. Require supporting face
    // and clothing labels before relaxing the lower frame boundary.
    const channel = (x, y, index) => mask.data[4 * (Math.floor(y * mask.height) *
      mask.width + Math.floor(x * mask.width)) + index];
    const seated = history.segmented && mask && dx > .22 && cy < .86 &&
      channel(nose.x,nose.y,2) > 200 && channel(cx,cy+.09,1) > 160;
    const standing = history.segmented && mask && dx >= .12 &&
      channel(nose.x,nose.y,2)>200 && channel(cx,cy+.09,1)>160 &&
      [23,24].every(j=>visible(j,.65) && points[j].y>cy+.16 &&
        Math.abs(points[j].x-cx)<dx);
    if (cy < .13 || (!seated && cy > (history.locked ? .81 : .74)) ||
        (!history.locked && (cx < .23 || cx > .77 || (!full && !standing && dx < .16)))) return reject();
    if (mask) {
      const sample = (x,y) => {
        const px = Math.floor(x * mask.width), py = Math.floor(y * mask.height);
        return mask.data[4 * (py * mask.width + px)] > 100;
      };
      if (!sample(nose.x,nose.y) || !sample(cx,cy) ||
          !sample(cx,Math.min(.96,cy+.22*dx*width/height)) ||
          !sample(cx-dx*.28,cy) || !sample(cx+dx*.28,cy)) return reject();
    }
    const eyes = Math.abs(points[2].x-points[5].x);
    const drop = (cy - nose.y)*height/width;
    // Looking down at a desk brings the nose close to the shoulder
    // line. Require a labelled face and clothing on both chest halves.
    const bowed = seated && eyes>.10*dx &&
      channel(cx-.2*dx,cy+.1,1)>160 && channel(cx+.2*dx,cy+.1,1)>160;
    if (eyes < .048*dx || eyes > .49*dx || Math.abs(nose.x-cx) > .7*dx ||
        drop < (bowed ? -.04 : .16)*dx || drop > 1.18*dx || nose.y < .055 ||
        (points[9].y + points[10].y)/2 <= nose.y) return reject();
  }
  if (history.count && (Math.abs(cx-history.cx) > .14 || Math.abs(cy-history.cy) > .19 ||
      dx < history.dx*.62 || dx > history.dx*1.58)) reject();
  Object.assign(history, { cx, cy, dx, count: (history.count || 0) + 1 });
  history.locked = history.count >= (bottom && history.segmented ? 3 : 6);
  return history.locked;
}

// Probe outwards from a bone in mirrored video pixels. Do not use a
// clipped ray or an arm merged with the torso as a width measurement.
function contourReader(mask, width, height, span, history) {
  const cache = history.contours ??= {};
  return (key, origin, normal, nominal, min, max, side=0) => {
    if (!mask) return nominal;
    const step = Math.max(1,width/mask.width);
    const radius = sign => {
      let misses = 0;
      for (let d = 0; d < span*max+step; d+=step) {
        const px = Math.floor((1-(origin[0]+sign*d*normal[0])/width)*mask.width);
        const py = Math.floor((origin[1]+sign*d*normal[1])/height*mask.height);
        if (px<0 || py<0 || px>=mask.width || py>=mask.height) break;
        misses = mask.data[4*(py*mask.width+px)] < 92 ? misses+1 : 0;
        if (misses === 2) return d/span;
      }
      return Infinity;
    };
    const measured = side ? radius(side) : Math.min(radius(1),radius(-1));
    const target = measured >= min && measured <= max ? measured+.018 : null;
    return contourWidth(cache,key,target,nominal,min,max);
  };
}

// Outer edges include both straps, even when the neckline is transparent.
// Median rows ignore isolated trim and gaps in a low-resolution cutout.
export function dressProfile(bounds,w,waist){
  const measure=(row,fallback)=>{
    const widths=[-.02,-.01,0,.01,.02].map(offset=>{
      const [a,b]=bounds(row+offset,0,w-1);
      return b-a+1;
    }).filter(v=>v>.55*waist).sort((a,b)=>a-b);
    return widths[Math.floor(widths.length/2)] ?? fallback;
  };
  return [measure(.05,waist),measure(.16,waist),waist,measure(.43,waist),measure(.89,w)];
}

// All coordinates below are in the mirrored camera's native pixels.
export function liveFit(points, width, height, item, size, history = {}) {
  const maxi = history.maxi;
  if (maxi && (maxi.item !== item || maxi.width !== width || maxi.height !== height || !points))
    history.maxi = null;
  if (!points || !item) return null;
  const point = (i, min = .35) => {
    const p = points[i];
    return p && (p.visibility ?? 1) >= min ? [(1 - p.x) * width, p.y * height] : null;
  };
  const bottom = item.category === 'Bottoms';
  const dress = item.category === 'Dresses';
  const index = bottom ? 23 : 11;
  const a = point(index,bottom ? .30 : .35), b = point(index + 1,bottom ? .30 : .35);
  if (!a || !b) return null;
  const flipped = a[0] > b[0];
  const [l, r] = flipped ? [b, a] : [a, b];
  let span = Math.hypot(r[0] - l[0], r[1] - l[1]);
  if (span < width * (bottom ? .035 : .06) || span > width * 1.2) return null;
  if(bottom){
    if(history.span && history.width===width)span=history.span+clamp(span-history.span,-.12*history.span,.12*history.span)*.45;
    history.span=span;
    history.width=width;
  }
  // Depth compensates for a foreshortened shoulder line during turns.
  // Limit changes per inference, not per display refresh.
  if (!bottom) {
    const dz = ((points[11].z ?? 0) - (points[12].z ?? 0)) * width;
    span = Math.min(span * 1.23, Math.hypot(span, .52 * dz));
    const across = [15,16].some(i => point(i,.46) &&
      Math.abs((1-points[i].x)*width - (a[0]+b[0])/2) < span*.44 && points[i].y*height > Math.min(a[1],b[1]));
    if (history.span && across) span = Math.max(span, history.span*.989);
    if (history.span && history.width === width) {
      const ratio = span / history.span;
      span = history.span * (1 + clamp((ratio - 1) * .38, -.025, .055));
    }
    history.span = span;
    history.width = width;
  }
  let angle = clamp(Math.atan2(r[1] - l[1], r[0] - l[0]), -.56, .56);
  // Filter small shoulder errors without delaying the elbow or wrist paths.
  const prev = history.tilt;
  if (!bottom && !dress && prev?.width === width && prev.height === height) {
    const delta = angle - prev.angle;
    angle = prev.angle + delta * clamp(.18 + 4 * Math.abs(delta), .18, 1);
  }
  history.tilt = bottom || dress ? null : {angle,width,height};
  const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
  const midY = i => {
    const p = point(i, .25), q = point(i + 1, .25);
    return p && q ? (p[1] + q[1]) / 2 : null;
  };
  const g = item.geometry, { width: w, height: h } = item.texture;
  const grade = grades[size] ?? 1;
  const panel = bottom ? g.waist_w : g.bodice || g.armpit_r[0] - g.armpit_l[0];
  const tank = !bottom && !dress && g.sleeveless && !g.singleShoulder;
  const seam = !bottom && !tank && (!dress || item.sleeves) && g.seam_y != null;
  // A low neckline lies below the strap tips. Attaching the neckline to
  // shoulder height sends the straps into the head on long dresses.
  const strapTop=(dress || tank) && !item.sleeves ? Math.min(g.collar[1],.02*h) : null;
  const anchor = bottom ? [g.waist_cx, g.waist_l[1]] : [g.collar[0], seam ? g.seam_y : strapTop ?? g.collar[1]];
  let destY = y - span * (seam ? (g.long_sleeves ? .207 : .132) : .1);
  let sx = span * (dress && g.bodice ? .86 : 1.24) /
    Math.max(10, dress && !g.bodice ? g.shoulder_span : panel, w * .32);
  if(tank){
    sx=1.12*span/w;
    anchor[0]=w*.5;
  }
  if(!bottom && !dress && g.singleShoulder){
    // Preserve the original alpha silhouette, including the hanging tie.
    // Place the knot on the shoulder line, not the midpoint of the neckline.
    anchor[0]=g.singleShoulder.center*w;
    anchor[1]=.055*h;
    destY=y-.055*span;
    sx=1.10*span/(g.singleShoulder.width*w);
  }
  let sy = sx;
  if (bottom) {
    const ankle = midY(27);
    // Hip landmarks, not the unreliable shoulder height of a cropped pose,
    // define the belt line. Pin its actual upper edge for every size.
    anchor[1]=0;
    destY = y - .28*span;
    sx = sy = span * 2.35 * .84 / Math.max(10, panel);
    if (g.separate_legs && ankle > y+span) sy = (ankle - destY) / Math.max(10, h - anchor[1]);
    else if (!g.separate_legs && midY(25) > y) {
      sy = clamp((midY(25)-destY+.25*span)/(h-anchor[1]), sx*.55, sx*1.1);
    }
  } else if (dress) {
    const hips = midY(23), knees = midY(25);
    if (hips > y + span * .65) {
      const fullLength = g.fullLength || ['inv-dress-evening','inv-dress-boho'].includes(g.style);
      const ankle = midY(27);
      const fallback = knees > hips ? (knees - y + span * .1) * 1.08 : (hips - y) * 2.1;
      let drop = fallback;
      if (!fullLength) history.maxi = null;
      else if (ankle > (knees || hips)) {
        drop = ankle - destY;
        history.maxi = {item,width,height,ratio:clamp(drop/span,1.5,6),missed:0};
      } else if (history.maxi) {
        // Hold six pose samples, then blend to the current knee estimate.
        // Store ungraded length so motion and size changes still apply.
        const held = history.maxi;
        const weight = clamp((18 - ++held.missed) / 12, 0, 1);
        drop += weight * (held.ratio * span - fallback);
        if (!weight) history.maxi = null;
      }
      sy = clamp(drop,1.5*span,6*span) / Math.max(10,h-anchor[1]);
    } else history.maxi = null;
  }
  // Only observed forearms may occlude the shirt front. Predicted extensions
  // still cover the outer silhouette during brief tracking dropouts.
  const frontArms = [0,0];
  const arm = (shoulder, i) => {
    const arms = history.arms ??= {};
    const old = arms[i];
    const side = shoulder === l ? -1 : 1;
    const tip = points[i+2];
    // A hand resting on the head is often deeper than the elbow. The
    // torso cannot hide the forearm if both joints are above the shoulder.
    const overhead = tip && tip.y*height < shoulder[1]-.18*span &&
      points[i]?.y*height < shoulder[1]-.10*span && (tip.visibility ?? 1) >= .31;
    const behind = !overhead && !tip?.trackedHand && tip?.z > (points[i]?.z ?? 0) + .13 &&
      Math.abs((1-tip.x)*width - x) < .65 * span;
    let elbow = point(i, old ? .28 : .48);
    const length = elbow && Math.hypot(elbow[0]-shoulder[0], elbow[1]-shoulder[1]);
    if (!elbow || length < .11 * span || length > 1.38 * span) {
      // Bridge brief dropouts relative to the moving shoulder. Afterward
      // keep only a mask-constrained cap instead of a free-floating arm.
      if (old && old.missed++ < 5) {
        elbow = [shoulder[0]+old.dx*span, shoulder[1]+old.dy*span];
      } else {
        elbow = [shoulder[0]+side*.1*span, shoulder[1]+.48*span];
      }
      const wrist = point(i+2,.55);
      // During a bend the elbow can disappear behind the hand. Keep the
      // measured wrist for at most five frames, with current arm evidence.
      if (old && old.missed <= 5 && wrist && !behind && history.segmented && history.coverage) {
        const mask = history.coverage;
        const supported = ([x,y]) => {
          const u=Math.floor((1-x/width)*mask.width), v=Math.floor(y/height*mask.height);
          if (u<0 || v<0 || u>=mask.width || v>=mask.height) return false;
          const j=4*(v*mask.width+u);
          return mask.data[j]>98 && (mask.data[j+1]>100 || mask.data[j+2]===128);
        };
        const reach=Math.hypot(wrist[0]-elbow[0],wrist[1]-elbow[1]);
        const mid=elbow.map((v,k)=>(v+wrist[k])*.5);
        if (reach>.12*span && reach<1.2*span && supported(elbow) && supported(mid)) {
          frontArms[side < 0 ? 0 : 1] = 1;
          return [...elbow,...wrist];
        }
      }
      if (!behind && wrist && wrist[1] > elbow[1]+.12*span && side*(wrist[0]-x) > .42*span &&
          Math.hypot(wrist[0]-elbow[0],wrist[1]-elbow[1]) < 1.2*span) {
        return [...elbow, ...wrist];
      }
      return [...elbow, ...elbow];
    }
    // A bent forearm can be raised while its elbow is still below the shoulder.
    const candidate = point(i+2,.31);
    const lifted = candidate && candidate[1] < elbow[1]-.18*span &&
      candidate[1] < shoulder[1]+.16*span;
    const raised = elbow[1] < shoulder[1] || lifted;
    const wrist = point(i + 2, raised ? .31 : old?.wrist ? .4 : .61);
    const reach = wrist && Math.hypot(wrist[0]-elbow[0], wrist[1]-elbow[1]);
    const reliable = Boolean(reach > .09 * span && reach < 1.35 * span && !behind);
    if (reliable) frontArms[side < 0 ? 0 : 1] = 1;
    // A wrist crossing the top of the camera is different from one
    // behind the back. Continue upward only within the person mask.
    const extendUp = raised && !behind && !reliable && elbow[1] < span * .84;
    const resting = !behind && !reliable && elbow[1] > shoulder[1]+.32*span &&
      side*(elbow[0]-x) > .44*span && (!tip || tip.y*height > elbow[1]+.12*span) &&
      (!tip || side*((1-tip.x)*width-x) > .39*span);
    const cropped = !reliable && !behind && g.long_sleeves && history.segmented &&
      croppedSleeve(history.coverage,width,height,shoulder,elbow,span,side);
    let end = elbow;
    if (cropped) end = cropped;
    else if (reliable) {
        end = wrist;
        if (g.long_sleeves && history.segmented && !tip.trackedHand &&
            (side*(wrist[0]-x)>.61*span || (raised && wrist[1]<shoulder[1]-.38*span &&
             Math.abs(wrist[0]-x)>.43*span)) && reach<1.12*span) {
          const extra = cuffExtension(history.coverage,width,height,elbow,wrist,span);
          end = wrist.map((v,k)=>v+(v-elbow[k])*extra);
        }
      }
    else if (!behind && old?.lifted && old.lost < 3 && history.segmented && history.coverage &&
        Math.abs(elbow[1]-shoulder[1]-old.dy*span) < .22*span) {
      // Keep the last bend only if the matching silhouette still supports it.
      const mask = history.coverage;
      const px = Math.floor((1-(elbow[0]+old.wx*span*.7)/width)*mask.width);
      const py = Math.floor((elbow[1]+old.wy*span*.7)/height*mask.height);
      if (px>=0 && px<mask.width && py>=0 && py<mask.height &&
          mask.data[4*(py*mask.width+px)]>110) {
        end = [elbow[0]+old.wx*span,elbow[1]+old.wy*span];
      }
    }
    else if (extendUp) end = [elbow[0], elbow[1]-.77*span];
    else if (resting) end = [elbow[0], elbow[1]+.62*span];
    arms[i] = { dx: (elbow[0]-shoulder[0])/span, dy: (elbow[1]-shoulder[1])/span,
      missed: 0, wrist: reliable, lost: reliable ? 0 : (old?.lost ?? 0)+1,
      lifted: end[1] < elbow[1]-.18*span,
      wx: (end[0]-elbow[0])/span, wy: (end[1]-elbow[1])/span };
    return [...elbow, ...end];
  };
  const hipL = point(23, .45), hipR = point(24, .45);
  let lean = 0;
  if (!bottom && hipL && hipR) {
    const heightToHip = (hipL[1]+hipR[1])/2 - y;
    if (heightToHip > .65 * span) {
      lean = clamp(((hipL[0]+hipR[0])/2-x) / heightToHip + Math.tan(angle), -.42, .42);
    }
  }
  const nose = point(0), mouth = midY(9);
  const jaw = mouth != null ? mouth + .215 * span :
    nose ? nose[1] + (y - nose[1]) * .55 + .06 * span : y - .29 * span;
  const leftArm = arm(l, flipped ? 14 : 13), rightArm = arm(r, flipped ? 13 : 14);
  // One depth order for the entire overlap. Ignore small depth reversals
  // from pose noise, especially when one wrist is tucked under the elbow.
  const folded=[leftArm,rightArm].map(([ex,ey,wx,wy],i)=>{
    const inward=(wx-ex)*(i ? -1 : 1)/span;
    return Number(!!g.long_sleeves && frontArms[i]===1 && inward>.22 &&
      Math.abs(wx-x)<.76*span && wy>y-.31*span && wy<y+1.32*span);
  });
  const depth=i=>.55*(points[i]?.z??0)+.45*(points[i+2]?.z??0);
  const dz=depth(flipped?14:13)-depth(flipped?13:14);
  if (!folded.every(Boolean) || history.nearArm==null || Math.abs(dz)>.055)
    history.nearArm=dz>0?1:0;
  const handPoints = (bones, index) => {
    const wrist = bones.slice(2);
    const tips = [index,index+2,index+4].map(i => point(i,.48)).filter(tip =>
      tip && Math.hypot(tip[0]-wrist[0],tip[1]-wrist[1]) < .46*span);
    if (tips.length < 2 || (bones[0]===wrist[0] && bones[1]===wrist[1])) {
      return {center:wrist,edges:[...wrist,...wrist]};
    }
    const center = wrist.map((_,axis) => tips.reduce((sum,tip) => sum+tip[axis],0)/tips.length);
    return {center,edges:[...tips[0],...tips[1]]};
  };
  const leftHand = handPoints(leftArm,flipped ? 18 : 17);
  const rightHand = handPoints(rightArm,flipped ? 17 : 18);
  const read = contourReader(history.coverage,width,height,span,history);
  const widths = (start,bones,key) => {
    const sample = (a,b,id,base,lo,hi) => {
      const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy);
      if (len < span*.19) {
        delete history.contours[key+id];
        return base;
      }
      return read(key+id,[a[0]+dx*.58,a[1]+dy*.58],[-dy/len,dx/len],base,lo,hi);
    };
    return [sample(start,bones,0,.217,.175,.30),sample(bones,bones.slice(2),1,.155,.115,.225)];
  };
  const rotation = [Math.cos(angle),Math.sin(angle)];
  let dressWidths=[1,1,1,1], dressShape=[1,1,0,0];
  if(dress && g.dressProfile){
    const [straps,chest,waist,seat,hem]=g.dressProfile;
    const hipY=midY(23);
    const depth=hipY>y+.65*span ? hipY-y : 1.4*span;
    const dx=hipL && hipR ? (hipL[0]+hipR[0])*.5-x : 0;
    const hips=hipL && hipR ? clamp(Math.abs(hipL[0]-hipR[0])/span+.37,.94,1.27) : 1.1;
    // Probe both sides independently so a lowered arm cannot widen the dress.
    const measure=(t,base,min,max)=>{
      const origin=[x+dx*t,y+depth*t];
      const edge=side=>read('dress'+t+'/'+side,origin,rotation,base/2,min/2,max/2,side);
      return edge(-1)+edge(1);
    };
    const bust=measure(.34,.99,.76,1.18);
    const belt=measure(.68,.84,.66,1.06);
    const hip=measure(1,hips,.9,1.38);
    // Scale the free skirt from the hip, retaining the source taper.
    const flare=clamp(hem/seat,1,1.62);
    const scale=(target,source)=>span*grade*w*target/source;
    const upper=scale(bust,item.sleeves ? waist*1.12 : chest);
    dressWidths=[item.sleeves ? upper : scale(.86,straps),upper,scale(belt,waist),scale(hip,seat)];
    sx=upper/(grade*w);
    const hipDrop=clamp((depth+y-destY)/(h*sy*grade),.25,.68);
    dressShape=[scale(hip*flare,hem),hipDrop,depth+y-destY,dx];
  }
  // Measure the torso in the rotated garment frame. Never let the flat-lay
  // aspect ratio or the trouser label determine a shirt's length.
  if (!bottom && !dress) {
    const rows=Math.max(1,h-anchor[1])*grade;
    const ratio=hipL && hipR && (((hipL[1]+hipR[1])*.5-y)*rotation[0] -
      ((hipL[0]+hipR[0])*.5-x)*rotation[1])/span;
    if (ratio>.72 && ratio<2.25) {
      const sample=clamp(ratio,.76,1.72);
      history.torsoRatio=history.torsoRatio==null ? sample :
        history.torsoRatio+.4*(sample-history.torsoRatio);
    }
    const torso=(history.torsoRatio ?? 1.38)*span;
    const offset=(y-destY)*rotation[0];
    if (g.longTop) {
      // Kurta mode follows the knee when observed, otherwise estimate
      // thigh length from the same person's torso.
      const knee=midY(25);
      const thigh=knee>y+torso ? clamp(knee-y-torso,.55*torso,1.25*torso) : .9*torso;
      sy=(offset+torso+.90*thigh+.20*torso*(grade-1))/rows;
    } else {
      const edge=findWaist(history,x,y,span,torso,rotation,lean,width,height);
      const target=edge==null ? .985 : clamp(edge+.045,.90,1.18);
      history.waist=history.waist==null ? target : history.waist+.35*(target-history.waist);
      // Measure the existing clothing once at the ungraded waist. Sampling
      // at each size's hem makes the correction undo shorter sizes.
      let drop=offset+torso*(edge==null ? .91 : history.waist);
      if (item.sleeves && history.segmented) {
        const measured=hemDrop(history.coverage,width,height,[x,destY],rotation,lean,drop,span);
        history.hem=Math.max(measured/span,(history.hem||0)-.018);
        drop=Math.min(offset+torso*history.waist,drop+history.hem*span);
      } else history.hem=0;
      const sizeDrop=torso*(edge==null && grade>1 ? .08 : .20)*(grade-1);
      sy=(drop+sizeDrop)/rows;
    }
  }
  if (bottom || dress || g.longTop) history.hem=0;
  const torso = (depth,side) => {
    const shift = Math.max(0,depth-.2)*lean;
    return read('torso'+depth+'/'+side,[x+span*(shift*rotation[0]-depth*rotation[1]),
      destY+span*(shift*rotation[1]+depth*rotation[0])],rotation,.62,.56,.83,side);
  };
  const leg = i => {
    const knee = point(i,.30);
    if (!bottom || !g.separate_legs || !knee || knee[1]<=y) return [0,0,0,0];
    let ankle=point(i+2,.30);
    if(!ankle || ankle[1]<knee[1]+.25*span){
      // Continue this leg independently when the foot leaves the image.
      const other=point(i===25?28:27,.3);
      const drop=knee[1]-y;
      ankle=[knee[0],other && other[1]>knee[1]+.5*drop ? other[1] : knee[1]+drop];
    }
    return [...knee,...ankle];
  };
  const leftLeg=leg(flipped ? 26 : 25),rightLeg=leg(flipped ? 25 : 26);
  // A two-strip atlas cannot be drawn as a single rectangular panel.
  if (bottom && g.separate_legs && !(leftLeg[3]>0 && rightLeg[3]>0)) return null;
  const radii=(hip,bone,side)=>bone[3] ? legWidths(history.coverage,width,height,hip,bone,span,side,history,g.flare) : [0,0,0,0];
  // Shift the belt along the normal to the hip line during a lean.
  const beltShift=bottom && g.separate_legs ? .28*span*clamp(rotation[1],-.34,.34) : 0;
  return {
    center: [x+beltShift, destY], rotation, span, frontArms,
    anchor: [anchor[0] / w, anchor[1] / h], extent: [w * sx * grade, h * sy * grade],
    shoulders: [...l, ...r], lean, partsReady: history.segmented ? 1 : 0,
    leftArm, rightArm, folded, nearArm:history.nearArm,
    detailedHands:[flipped?16:15,flipped?15:16].map(i=>points[i]?.trackedHand?1:0),
    palms: [...leftHand.center,...rightHand.center],
    leftFingers: leftHand.edges, rightFingers: rightHand.edges,
    armWidths: [...widths(l,leftArm,'l'),...widths(r,rightArm,'r')],
    torsoWidths: [torso(.52,-1),torso(1.15,-1),torso(.52,1),torso(1.15,1)],
    leftLeg,rightLeg,leftRadii:radii(l,leftLeg,-1),rightRadii:radii(r,rightLeg,1),
    pantRows:g.pantRows || [0,1,.3], isDress: dress ? 1 : 0, dressWidths, dressShape,
    preserveNeck: g.model_worn && !dress && !bottom ? 1 : 0,
    shortCuff: g.shortCuff && !g.long_sleeves ? clamp(g.sleeve_end*1.9,.43,.72) : 0,
    shortSleeves: g.long_sleeves ? 0 : 1, halfPanel: panel * sx * grade / 2,
    jaw: bottom ? -height : seam && !g.long_sleeves ? Math.max(jaw, y-.075*span) : jaw,
    faceX: nose ? .68 * nose[0] + .32 * x : x,
    hasSleeves: item.sleeves ? 1 : 0, grade, imageAspect: w / h,
    longPanel: !bottom && !dress && g.longTop ? 1 : 0,
    hemInset: g.hemInset || 0,
  };
}

// Inverse-map the fabric in one GPU pass. Only the area outside the torso
// seam stretches toward an elbow, keeping prints centred on the chest.
const fragmentShader = `
${foldShader}
uniform int debugMask;
uniform sampler2D fingers, cameraFrame;
uniform float fingersReady;
vec3 chroma(vec3 c) { return c/max(.12,c.r+c.g+c.b); }
float foldLuma(vec3 c) { return dot(c,vec3(.299,.587,.114)); }
float reconstructLight(vec2 uv, vec2 delta, float level) {
  // Pool over a body-relative area before inference. Raw centre samples
  // let existing lettering reappear as sharp relief on the new fabric.
  vec3 a=textureLod(cameraFrame,uv-delta,level).rgb;
  vec3 b=textureLod(cameraFrame,uv+delta,level).rgb;
  vec3 c=textureLod(cameraFrame,uv+vec2(delta.x,-delta.y),level).rgb;
  vec3 d=textureLod(cameraFrame,uv+vec2(-delta.x,delta.y),level).rgb;
  vec3 centerColor=textureLod(cameraFrame,uv,level).rgb;
  vec4 l=vec4(foldLuma(a),foldLuma(b),foldLuma(c),foldLuma(d));
  float avg=dot(l,vec4(.25));
  float range=max(max(l.x,l.y),max(l.z,l.w))-min(min(l.x,l.y),min(l.z,l.w));
  float diff=length(chroma(centerColor)-(chroma(a)+chroma(b)+chroma(c)+chroma(d))*.25);
  vec4 f=vec4((foldLuma(centerColor)-avg)/max(.16,avg),range/max(.16,avg),3.*diff,avg);
  return foldEstimate(clamp(f,-2.,2.))*(1.-smoothstep(.045,.16,diff));
}
uniform sampler2D garment, sleeves, silhouette;
uniform sampler2D neuralPanel;
uniform float neuralReady, shoulderDrop;
uniform float lean, maskReady, partsReady;
uniform vec2 resolution, center, rotation, anchor, extent;
uniform vec4 shoulders, leftArm, rightArm, palms;
uniform vec2 frontArms;
uniform vec2 folded;
uniform float nearArm;
uniform vec2 detailedHands;
uniform vec4 leftFingers, rightFingers;
uniform vec4 armWidths, leftLeg, rightLeg;
uniform vec4 leftRadii,rightRadii;
uniform vec3 pantRows;
uniform float hemInset;
uniform float isDress, shortCuff, preserveNeck;
uniform vec4 dressWidths, dressShape;
uniform vec4 torsoWidths;
uniform float imageAspect, span, jaw, faceX, halfPanel, shortSleeves, hasSleeves, grade;
uniform float longPanel;

// Follow the palm and each side of the hand independently of the other
// wrist. Skin near a crossed hand can be closer to the opposite sleeve.
float fingerMask(vec2 offset, vec2 axis, float radius) {
  float reach = dot(offset,axis)/max(1.,dot(axis,axis));
  float gap = length(offset-axis*clamp(reach,.13,1.))/span;
  return smoothstep(-.08,.14,reach)*(1.-smoothstep(radius,radius+.04,gap));
}
float handMask(vec2 p, vec4 arm, vec2 palm, vec4 tips, vec3 parts, float precise) {
  vec2 lower = arm.zw-arm.xy;
  vec2 offset = p-arm.zw;
  float d = length(offset)/span;
  if (length(lower)<.04*span || d>.68) return 0.;
  float forward = dot(offset,lower)/max(length(lower)*span,1.);
  float skin = smoothstep(.18,.44,parts.b);
  // Suppress isolated labels on the shirt without eroding a finger
  // connected to a larger area of exposed skin.
  if (skin > .0) {
    vec2 pos = vec2(1.)-p/resolution;
    vec2 stepUV = .024*span/resolution;
    vec2 dx = vec2(stepUV.x,0.), dy = vec2(0.,stepUV.y);
    float support = texture2D(silhouette,pos+dx).b+texture2D(silhouette,pos-dx).b+
                    texture2D(silhouette,pos+dy).b+texture2D(silhouette,pos-dy).b;
    skin *= smoothstep(.32,1.14,support);
  }
  vec2 axis = palm-arm.zw;
  // When a wrist bends back, the forearm is a poor predictor of where
  // the palm lies. Use the observed palm direction for that boundary.
  float palmForward = dot(offset,axis)/max(length(axis)*span,1.);
  float alongHand = mix(forward,palmForward,smoothstep(.04,.13,length(axis)/span));
  float hand = (1.-smoothstep(.23,.40,d))*skin*
    mix(smoothstep(-.035,.012,alongHand),1.,shortSleeves);
  // A grip frequently collapses the finger landmarks into the wrist.
  // An object can project sideways across the palm in that pose.
  float nearPalm = 1.-smoothstep(.30,.45,length(p-palm)/span);
  // Objects extend above a curled palm. Expand only the accessory
  // class here, keeping the bare forearm behind the sleeve.
  vec2 prop = (p-palm)/span;
  float upright = 1.-smoothstep(.19,.29,abs(prop.x));
  upright *= smoothstep(-.61,-.42,prop.y)*(1.-smoothstep(.0,.12,prop.y));
  float accessory = (1.-smoothstep(.012,.04,abs(parts.b-32./255.))) *
    max(nearPalm,upright)*(1.-smoothstep(.02,.14,parts.g));
  // A held object can be split across skin, accessory and unclassified
  // regions. Keep its interior together even with curled fingertips.
  float held = (1.-smoothstep(.13,.24,length(prop)))*smoothstep(.01,.08,forward)*
    (1.-smoothstep(.12,.20,abs(dot(offset,vec2(lower.y,-lower.x)))/max(1.,length(lower)*span)))*
    (1.-smoothstep(.02,.34,parts.g))*smoothstep(.30,.74,parts.r);
  // With a measured finger outline the broad skin fallback must stop
  // at the wrist plane, especially when the palm bends ninety degrees.
  if (precise>.5) {
    float wristEdge=smoothstep(-.024,.012,forward);
    float fringe=skin*(1.-smoothstep(.13,.245,length(prop)))*wristEdge;
    // The finger matte already identifies the palm. Unclassified pixels
    // beyond its outline can be the original chest print between two hands.
    return max(accessory*wristEdge,fringe);
  }
  // A crossed wrist often loses finger tracking. Unknown chest pixels
  // inside its predicted palm are insufficient evidence of a held object.
  float chest=1.-smoothstep(.35,.56,abs(p.x-center.x)/span);
  hand = max(hand,max(accessory*smoothstep(-.045,.015,alongHand),held*(1.-chest)));
  if (length(axis)<.045*span) return hand;
  float digits = max(fingerMask(offset,tips.xy-arm.zw,.053),
                      fingerMask(offset,tips.zw-arm.zw,.053));
  float shape = max(digits,fingerMask(offset,axis,.09));
  // Permit uncertain boundary labels inside the hand, but keep the
  // original shirt hidden in the spaces between fingers.
  float unknown = 1.-smoothstep(.135,.2,parts.b);
  float visible = max(skin,unknown*(1.-chest)*(1.-smoothstep(.06,.66,parts.g))*smoothstep(.16,.65,parts.r));
  float grip = (1.-smoothstep(.13,.22,length(p-palm)/span)) *
    smoothstep(-.015,.045,forward)*visible;
  return max(grip,max(hand,shape*visible));
}

float bareForearm(vec2 p, vec4 arm, vec3 labels) {
  vec2 axis=arm.zw-arm.xy;
  float t=dot(p-arm.xy,axis)/max(dot(axis,axis),1.);
  float dist=length(p-arm.xy-axis*clamp(t,0.,1.))/span;
  float skin=smoothstep(.28,.46,labels.b)*(1.-smoothstep(.55,.8,labels.b));
  return skin*(1.-smoothstep(.10,.17,dist))*smoothstep(-.10,.08,t)*(1.-smoothstep(1.,1.12,t));
}

// A folded forearm is one continuous textured strip, drawn over the
// complete chest. The shirt underneath cannot extend the cuff.
vec4 foldedLayer(vec2 p,vec4 arm,float side,float activeArm){
  if(activeArm<.5) return vec4(0.);
  vec2 bone=arm.zw-arm.xy;
  float len=max(1.,length(bone));
  vec2 dir=bone/len;
  float t=dot(p-arm.xy,dir)/len;
  vec2 delta=p-arm.xy-clamp(t,0.,1.)*bone;
  float radius=span*mix(.163,.108,smoothstep(.0,1.,t))*mix(1.,grade,.68);
  float alpha=(1.-smoothstep(radius-2.,radius+1.,length(delta)))*
    smoothstep(-.14,.13,t)*(1.-smoothstep(.94,1.015,t));
  if(alpha<.001) return vec4(0.);
  vec2 pos=vec2(1.)-p/resolution;
  if(maskReady>.5) alpha*=smoothstep(.04,.42,texture2D(silhouette,pos).r);
  float crossArm=clamp(dot(delta,vec2(dir.y,-dir.x))/radius,-1.,1.);
  vec2 uv=vec2(.25+.5*side+.239*crossArm,mix(.46,.012,clamp(t,0.,1.)));
  vec4 color=textureLod(sleeves,uv,0.);
  float shade=1.04-.21*crossArm*crossArm-.065*delta.y/radius;
  return vec4(color.rgb*shade,alpha*color.a);
}

// Project each fragment onto the two bones. A rounded cap closes the
// shoulder and the elbow while the cuff ends just before the hand.
vec4 sleeve(vec2 p, vec2 start, vec4 arm, float side, float panelAlpha, out float front) {
  front = 0.;
  if (arm.xy == vec2(0.)) return vec4(0.);
  vec2 upper = arm.xy - start;
  vec2 lower = arm.zw - arm.xy;
  bool separate=mix(folded.x,folded.y,side)>.5;
  if(separate) lower=vec2(0.);
  float t = dot(p - start, upper) / max(1., dot(upper, upper));
  float u = dot(p - arm.xy, lower) / max(1., dot(lower, lower));
  vec2 d1 = p - start - upper * clamp(t, 0., 1.);
  vec2 d2 = p - arm.xy - lower * clamp(u, 0., 1.);
  vec2 widths = side < .5 ? armWidths.xy : armWidths.zw;
  float tracked = mix(frontArms.x,frontArms.y,side)*(1.-shortSleeves);
  float lowerWidth = widths.y*span*max(.96,grade);
  float depth = tracked*smoothstep(.03,.32,u)*(1.-smoothstep(.96,1.02,u));
  // A curled wrist can lie over its own upper arm. Pixels beyond the
  // cuff still need the upper sleeve underneath the hand cutout.
  // Account for a loose existing cuff on the outside of the wrist.
  // Allow extension only where the same frame shows visible clothing.
  float cuffCloth = 0.;
  if (partsReady>.5 && shortSleeves<.5 && u>.05 && u<1.14 &&
      length(d2)<.31*span && length(lower)>.12*span) {
    vec3 labels=texture2D(silhouette,vec2(1.)-p/resolution).rgb;
    cuffCloth=smoothstep(.18,.68,labels.g)*smoothstep(.04,.37,labels.r);
  }
  // A segmented cuff can end diagonally across the wrist. Follow its
  // outer corners only when the same radial strip is cloth nearer the elbow.
  float cuffReach=.095*cuffCloth;
  if (u>.97 && u<1.14 && cuffCloth>.2 && length(lower)>.28*span) {
    vec3 inner=texture2D(silhouette,vec2(1.)-(p-.14*lower)/resolution).rgb;
    cuffReach+=.035*cuffCloth*smoothstep(.35,.9,inner.g)*smoothstep(.1,.5,inner.r);
  }
  bool forearm = !separate && dot(lower,lower)>1. && shortSleeves < .5 && u < 1.01+cuffReach && (dot(d2,d2) < dot(d1,d1) ||
    (depth > .5 && length(d2) < .82*lowerWidth));
  vec2 direction = normalize(forearm ? lower : upper);
  vec2 delta = forearm ? d2 : d1;
  float along = forearm ? 1.+u : mix(min(t,1.),t,shortSleeves);
  if (shortSleeves < .5 && dot(lower,lower) > 1.) {
    // Project around the bend instead of stretching one row across the elbow.
    vec2 bisector = normalize(upper)+normalize(lower);
    float joint = dot(p-arm.xy,bisector)/max(span*.65,length(upper)+length(lower));
    along = mix(1.+joint,along,smoothstep(.05,.24,length(p-arm.xy)/span));
  }
  // A collapsed lower bone is an occluded wrist. Never project the
  // rounded end of its upper arm across the front of the chest.
  bool occluded = dot(lower,lower) < 1.;
  float upperRadius = mix(max(.219,widths.x),widths.x,smoothstep(.0,.55,along));
  float radius = span * mix(1.,grade,.72) * mix(upperRadius,widths.y,smoothstep(.68,1.68,along));
  // Cover the outside of a bent elbow and taper smoothly into the cuff.
  if (shortSleeves < .5 && !occluded) {
    float bend = 1.-clamp(dot(normalize(upper),normalize(lower)),0.,1.);
    radius += span * .062 * bend * (1.-smoothstep(.07,.39,length(p-arm.xy)/span));
    radius *= 1.-.12*smoothstep(1.54,1.98,along);
  }
  // Shoulder and elbow landmarks follow bone centres. Loose fabric hangs
  // below a raised upper arm, so extend only its underside into the mask.
  if (!forearm && maskReady > .5) {
    float raised = smoothstep(.40,.85,abs(direction.x));
    radius += span * .105 * raised * smoothstep(.0,.12,delta.y/span) *
      (1.-smoothstep(.62,.94,t));
    if (partsReady>.5) {
      vec3 region = texture2D(silhouette,vec2(1.)-p/resolution).rgb;
      float cloth = region.g*smoothstep(.1,.54,region.r);
      radius = max(radius,span*.335*cloth*(1.-smoothstep(.78,1.08,t)));
    }
  }
  if (forearm) {
    radius += .072*span*cuffCloth*smoothstep(.15,.62,u);
    // Loose sleeves hang below a horizontal forearm, especially at the elbow.
    radius += .055*span*cuffCloth*smoothstep(.55,.93,abs(direction.x))*
      smoothstep(.03,.13,delta.y/span)*(1.-smoothstep(.75,1.,u));
  }
  float end = mix(2.015, .84*clamp(grade,.97,1.02), shortSleeves);
  if(shortCuff>0.)end=shortCuff*clamp(grade,.94,1.06);
  else if (partsReady > .5 && shortSleeves > .5) {
    vec3 region = texture2D(silhouette,vec2(1.)-p/resolution).rgb;
    // Allow a little extra drop over a visible undersleeve, bounded by the elbow.
    end += .055 + .085 * region.g;
    radius += .025 * span * region.g * smoothstep(.38,.76,t);
  }
  // Blend the root into the underlying bodice over a wider band. Leave
  // the silhouette and cuff sharp where there is no panel underneath.
  float root = 1.-smoothstep(.25,.84,along);
  float alpha = 1. - smoothstep(radius - 2., radius, length(delta));
  alpha *= 1.-panelAlpha*root*smoothstep(.56,.99,length(delta)/radius);
  float edgeEnd=end+(forearm ? cuffReach : 0.);
  alpha *= 1. - smoothstep(edgeEnd-.016, edgeEnd, along);
  // 'along' clamps to 1 at the elbow. Fading on it made the whole
  // visible elbow translucent whenever the wrist passed behind the back.
  if (occluded) alpha *= 1. - smoothstep(1.,1.29,t);
  if (alpha < .001) return vec4(0.);
  if (forearm) front = depth;
  float across = dot(delta, vec2(direction.y, -direction.x)) / radius;
  vec2 coord = vec2(side*.5 + .25 + .246*clamp(across,-1.,1.), 1.-clamp((along+.22)/(end+.22),.002,.998));
  vec4 color = texture2D(sleeves, coord);
  // Sample an inner strip instead of smearing one texel across a moving cuff.
  if (color.a < .8) {
    vec4 inner = texture2D(sleeves,vec2(side*.5+.25+.105*across,coord.y));
    if (inner.a < .8) inner = texture2D(sleeves,vec2(side*.5+.25,coord.y));
    color = mix(inner,color,smoothstep(.28,.8,color.a));
  }
  float shade = 1.03 - .17*across*across - .055*delta.y/radius;
  return vec4(color.rgb * shade, alpha * color.a);
}

// Map each half of a trouser image along its own hip-knee-ankle
// centreline. Blend into the common waistband above the crotch.
float legAxis(vec2 hip, vec4 leg, float y) {
  float thigh=max(1.,leg.y-hip.y), calf=max(1.,leg.w-leg.y);
  float bend=.14*min(thigh,calf);
  float above=mix(hip.x,leg.x,max(0.,(y-hip.y)/thigh));
  float below=mix(leg.x,leg.z,min(1.,(y-leg.y)/calf));
  return mix(above,below,smoothstep(leg.y-bend,leg.y+bend,y));
}

float pantRadius(vec2 hip,vec4 leg,vec4 widths,float y){
  float t=clamp((y-hip.y)/max(1.,leg.y-hip.y),0.,1.);
  float s=smoothstep(leg.y,mix(leg.y,leg.w,.72),y);
  float upper=mix(widths.x,widths.y,smoothstep(0.,.45,t));
  float lower=mix(upper,widths.z,smoothstep(.45,1.,t));
  return mix(lower,widths.w,s)*(1.+.60*(grade-1.));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y);
  vec2 d = p - center;
  vec2 q = mat2(rotation.x, -rotation.y, rotation.y, rotation.x) * d;
  q.x -= lean * max(0.,q.y - .2*span) * smoothstep(.2*span, .85*span, q.y);
  if(isDress>.5 && dressShape.z>0.){
    // Follow the hips, then let the skirt hang instead of extrapolating a lean.
    float t=clamp((d.y-shoulderDrop*span)/max(1.,dressShape.z-shoulderDrop*span),0.,1.);
    q=mix(q,vec2(d.x-dressShape.w*t,d.y),smoothstep(.02,.48,t));
  }
  // Keep the centre of the neck low while raising the sides over the
  // wearer's existing collar. Fade the correction before the chest print.
  if (hasSleeves > .5) {
    float lateral = abs(q.x)/span;
    float lift = mix(-.012,mix(.032,.048,shortSleeves),smoothstep(.07,.25,lateral));
    q.y += span * lift * (1.-smoothstep(.0,.28,q.y/span)) *
      (1.-smoothstep(.28,.50,lateral));
  }
  vec2 uv = anchor + q / extent;
  if (leftLeg.w > 0. && rightLeg.w > 0.) {
    float lx = legAxis(shoulders.xy,leftLeg,p.y);
    float rx = legAxis(shoulders.zw,rightLeg,p.y);
    float lw=pantRadius(shoulders.xy,leftLeg,leftRadii,p.y);
    float rw=pantRadius(shoulders.zw,rightLeg,rightRadii,p.y);
    float cuff=span*(.13+.26*(grade-1.));
    float ly=leftLeg.w+cuff,ry=rightLeg.w+cuff;
    float tilt=clamp(rotation.y/rotation.x,-.36,.36);
    float waist=center.y+tilt*(p.x-center.x);
    float shift=(center.x-.5*(shoulders.x+shoulders.z))*
      (1.-smoothstep(0.,.32*span,p.y-waist));
    lx+=shift;
    rx+=shift;
    float depth=(p.y-waist)/max(1.,.5*(ly+ry)-waist);
    // Keep the waistband continuous until the inseam, even in a wide stance.
    float split=smoothstep(max(.18,pantRows.z-.035),pantRows.z+.055,depth);
    float dl=(p.x-lx)/lw,dr=(p.x-rx)/rw;
    bool left=p.y>ry || (p.y<=ly && abs(dl)<abs(dr));
    float along=(p.y-waist)/max(1.,(left?ly:ry)-waist);
    float side=left?dl:dr;
    float across=(p.x-(lx-lw))/max(1.,rx+rw-lx+lw);
    float lateral=mix(abs(2.*across-1.),abs(side),split);
    if(lateral>1. || along<0. || along>1.)discard;
    uv.x=mix(clamp(across,.001,.999),(left ? .25 : .75)+.249*clamp(side,-1.,1.),split);
    uv.y=mix(pantRows.x,pantRows.y,mix(depth,along,split));
  }
  // Preserve the aspect ratio of the upper printed panel. Blend to
  // the measured torso drop near the hem, away from the logo.
  if (hasSleeves > .5) {
    // Keep the central print at its original scale. Absorb differences
    // between the measured silhouette and the pattern in the side panels.
    vec2 sideWidths = q.x < 0. ? torsoWidths.xy : torsoWidths.zw;
    float measured = mix(sideWidths.x,sideWidths.y,smoothstep(.52,1.15,q.y/span));
    float ease=max(0.,grade-.88)*.30;
    float extra = min(.15*span,max(0.,(measured+ease)*span-halfPanel))*smoothstep(.08,.42,q.y/span);
    // Dresses already have a measured width at each row. Applying the
    // shirt's side expansion again widens puff-sleeve dresses at the waist.
    if (isDress > .5) extra = 0.;
    float chestX=q.x;
    q.x -= sign(q.x)*extra*smoothstep(.44*halfPanel,halfPanel+extra,abs(q.x));
    uv.x = anchor.x + q.x / extent.x;
    float naturalY = anchor.y + q.y / extent.x * imageAspect;
    if (isDress < .5) {
      // Keep neck and placket close to their original aspect. Scale changes
      // go into the side panels and lower torso, not the wearer's neck.
      float neckZone=(1.-smoothstep(.12,.44,uv.y))*(1.-smoothstep(.17,.50,abs(q.x)/span));
      uv.x += q.x/extent.x*(grade-1.)*neckZone;
      naturalY=anchor.y+q.y/extent.x*imageAspect*mix(1.,grade,neckZone);
      float delta=naturalY-uv.y;
      uv.y+=delta*inversesqrt(1.+delta*delta*160.)*(1.-smoothstep(.21,.93,uv.y));
      if (longPanel>.5) {
        // Anchor the printed yoke to the shoulder line. Sample both axes
        // at one scale, independent of sleeve pose, waist and knee tracking.
        // Fade into the draped lower panel below the print.
        float width=extent.x/grade*.74;
        vec2 chest=anchor+vec2(chestX,q.y*imageAspect)/width;
        // Keep the side mapping monotone. Blending back to a smaller
        // horizontal coordinate mirrors the edge of embroidery onto the arm.
        float side=max(0.,abs(chestX)-.46*span);
        chest.x-=sign(chestX)*.68*side/width;
        float down=smoothstep(.40,.76,chest.y);
        uv.y=mix(chest.y,uv.y,down);
        uv.x=mix(chest.x,uv.x,smoothstep(.40,.65,chest.y));
        // Stay inside the fabric below the armholes. Crossing the alpha
        // gap here would pull the hanging sleeve back onto the torso.
        float torsoU=halfPanel/extent.x;
        float bound=torsoU*mix(1.34,.94,smoothstep(.30,.38,uv.y));
        // Ease into the side limit without repeating a column of embroidery.
        float margin=.18*bound;
        float outer=max(0.,abs(uv.x-anchor.x)-bound+margin);
        float excess=outer*outer/max(.0001,outer+margin);
        uv.x-=sign(uv.x-anchor.x)*excess*(1.-smoothstep(.54,.68,uv.y));
      }
    }
  }
  if(isDress>.5 && dressShape.z>0.){
    float v=q.y/extent.y;
    float hip=dressShape.y;
    uv.y=v<hip ? mix(anchor.y,.43,v/hip) :
      mix(.43,1.,(v-hip)/max(.01,1.-anchor.y-hip));
    float width=mix(dressWidths.x,dressWidths.y,smoothstep(.05,.16,uv.y));
    width=mix(width,dressWidths.z,smoothstep(.16,.28,uv.y));
    width=mix(width,dressWidths.w,smoothstep(.28,.43,uv.y));
    width=mix(width,dressShape.x,smoothstep(.43,.89,uv.y));
    uv.x=anchor.x+q.x/width;
  }
  if(hemInset>0. && uv.y<=1.)
    uv.y-=hemInset*smoothstep(.76,1.,uv.y);
  vec4 fabric = vec4(0.);
  float overheadSleeve = 0.;
  float sleeveAlpha = 0.;
  if (all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.)))) {
    vec2 st = vec2(uv.x, 1.-uv.y);
    fabric = texture2D(garment, st);
    // Tighten low-resolution RGB cutout edges and restore local contrast
    // without sharpening transparent pixels into a white fringe.
    vec2 texel = vec2(1./extent.x, 1./extent.y) * 1.35;
    vec4 nearby = (texture2D(garment, st+texel) + texture2D(garment, st-texel) +
      texture2D(garment, st+vec2(texel.x,-texel.y)) + texture2D(garment, st-vec2(texel.x,-texel.y))) * .25;
    fabric.rgb += .48 * (fabric.rgb - nearby.rgb) * step(.98, nearby.a);
    fabric.a = smoothstep(.18,.88,fabric.a);
    fabric.rgb *= 1. - .12 * (2.*uv.x-1.) * (2.*uv.x-1.);
  }
  if (neuralReady > .5 && fabric.a > .01) {
    vec2 local = q/span - vec2(0.,shoulderDrop);
    vec2 st = vec2(.5,.9)+local*vec2(1./1.2,-1./1.5);
    vec4 ai = texture2D(neuralPanel,clamp(st,.001,.999));
    float inside = (1.-smoothstep(.36,.56,abs(local.x))) *
      smoothstep(-.08,.065,local.y)*(1.-smoothstep(.65,1.04,local.y));
    // Keep seams, lettering and the placket in a single coordinate system.
    // The neural panel supplies relative illumination, never raw photo RGB.
    float lightGain = clamp(ai.r*255./160.,.71,1.2);
    fabric.rgb *= mix(1.,lightGain,inside*ai.a);
  }
  if (hasSleeves > .5) {
    float flare = isDress * smoothstep(.24,.54,uv.y);
    float limit = mix(halfPanel,extent.x*.5,flare);
    float shoulder = 1.-smoothstep(.0,.26,q.y/span);
    limit -= shoulder*mix(.115,.057,partsReady)*span;
    fabric.a *= 1. - smoothstep(limit-1.-shoulder*.05*span,limit+1.,abs(q.x));
    float frontA, frontB;
    vec4 a = sleeve(p, shoulders.xy, leftArm, 0., fabric.a, frontA);
    vec4 b = sleeve(p, shoulders.zw, rightArm, 1., fabric.a, frontB);
    float outside = smoothstep(.84,1.04,abs(q.x)/halfPanel);
    if (leftArm.zw == leftArm.xy) a.a *= max(outside,1.-fabric.a);
    if (rightArm.zw == rightArm.xy) b.a *= max(outside,1.-fabric.a);
    bool useA = a.a*(1.+frontA) > b.a*(1.+frontB);
    vec4 layer = useA ? a : b;
    float front = useA ? frontA : frontB;
    float person = 1.;
    if (maskReady > .5) {
      vec2 pos = vec2(1.) - p / resolution;
      vec2 dx = vec2(.004,0.);
      vec2 dy = vec2(0.,.007);
      person = (texture2D(silhouette,pos).r * 2. + texture2D(silhouette,pos+dx).r +
        texture2D(silhouette,pos-dx).r + texture2D(silhouette,pos+dy).r + texture2D(silhouette,pos-dy).r) / 6.;
      float cloth=texture2D(silhouette,pos).g*partsReady;
      // A dark horizontal sleeve may drop out of the pose silhouette.
      // Bridge only the inside of a visible forearm, with clothing evidence
      // or person pixels on both sides. Never extend beyond the wrist.
      if (shortSleeves<.5 && person<.38 && layer.a>.01 && front>.1) {
        vec4 bone=useA ? leftArm : rightArm;
        vec2 axis=bone.zw-bone.xy;
        float t=dot(p-bone.xy,axis)/max(1.,dot(axis,axis));
        float gap=length(p-bone.xy-t*axis)/span;
        if (t>.0 && t<.99 && gap<.14) {
          vec2 stepUV=normalize(vec2(-axis.y,axis.x))*.075*span/resolution;
          float bridge=min(texture2D(silhouette,pos+stepUV).r,
                           texture2D(silhouette,pos-stepUV).r);
          person=max(person,max(bridge,cloth)*.42*(1.-smoothstep(.09,.14,gap)));
        }
      }
      // Bridge short gaps along a raised sleeve only between two
      // confirmed cloth samples. Preserve skin and hair near the face.
      if (shortSleeves<.5 && partsReady>.5 && person<.38 && layer.a>.01) {
        vec4 arm=useA ? leftArm : rightArm;
        vec2 axis=arm.zw-arm.xy;
        float t=dot(p-arm.xy,axis)/max(1.,dot(axis,axis));
        if (axis.y<-.24*span && t>.15 && t<.85 &&
            length(p-arm.xy-t*axis)<.105*span && abs(p.x-faceX)>.34*span &&
            texture2D(silhouette,pos).b<.09) {
          vec2 delta=normalize(axis)*.095*span/resolution;
          vec3 support=min(texture2D(silhouette,pos+delta).rgb,texture2D(silhouette,pos-delta).rgb);
          person=max(person,.42*smoothstep(.35,.8,support.g)*smoothstep(.18,.65,support.r));
        }
      }
      // A raised shoulder can disappear from both masks against a bright
      // wall. Bridge a short notch along the humerus only when supported
      // by cloth on both sides and by the interior of the same arm.
      if (partsReady>.5 && person<.38 && layer.a>.01) {
        vec2 root = useA ? shoulders.xy : shoulders.zw;
        vec2 bone = (useA ? leftArm.xy : rightArm.xy)-root;
        float len = max(1.,length(bone));
        vec2 axis = bone/len;
        vec2 rel = (p-root)/span;
        float along = dot(rel,axis);
        vec2 toward = axis*along-rel;
        float radius = length(toward);
        if (abs(axis.x)>.60 && along>-.09 && along<min(.52,len/span) && radius<.215) {
          vec2 delta = axis*.16*span/resolution;
          vec3 aSide = texture2D(silhouette,pos+delta).rgb;
          vec3 bSide = texture2D(silhouette,pos-delta).rgb;
          vec3 inner = texture2D(silhouette,pos-toward*.8*span/resolution).rgb;
          float bridge = min(min(aSide.g,bSide.g),max(inner.g,cloth));
          float support = min(aSide.r,bSide.r);
          person = max(person,.42*smoothstep(.28,.78,bridge)*smoothstep(.14,.52,support)*
            (1.-smoothstep(.17,.215,radius)));
        }
      }
      layer.a *= max(smoothstep(.025,.38,person),cloth*smoothstep(.01,.13,person));
    }
    // Feather the shoulder/torso boundary within the actual silhouette.
    if (maskReady > .5) {
      float edge = mix(.17,.43,smoothstep(.0,.28,q.y/span));
      float fitted = 1.-isDress*smoothstep(.28,.38,uv.y);
      float torsoMask=person;
      // Larger garments can sit just outside the original silhouette.
      // Require nearby support towards the chest, taper at the shoulders
      // and never add a rectangular patch below the source hem.
      if (isDress<.5 && grade>.88 && person<.45 && fabric.a>.01 && abs(q.x)>.42*span) {
        vec2 shift=rotation*sign(q.x)*(.31*(grade-.88)*span)*smoothstep(.24,.70,q.y/span);
        vec3 support=texture2D(silhouette,vec2(1.)-(p-shift)/resolution).rgb;
        torsoMask=max(person,support.r*(1.-smoothstep(.22,.45,support.b)));
      }
      fabric.a *= mix(1.,smoothstep(.055,.44,torsoMask),fitted*smoothstep(edge,edge+.13,abs(q.x)/span));
    }
    sleeveAlpha = layer.a;
    // The chin parabola also cuts through a vertical upper arm.
    // Keep supported sleeve pixels outside the face, even behind the wrist.
    float raised = smoothstep(.23,.36,abs(p.x-faceX)/span) *
      smoothstep(.12,.55,max(person,partsReady*texture2D(silhouette,vec2(1.)-p/resolution).g));
    overheadSleeve = layer.a*max(front,raised)*(1.-smoothstep(-.08,.025,q.y/span));
    // The sleeve root sits under the yoke. Only a foreground forearm
    // should move across a print inside the shoulder line.
    float cover = max(front, smoothstep(mix(.34,.47,longPanel)*span,.62*span,abs(q.x)));
    float alpha = layer.a + fabric.a*(1.-layer.a);
    float weight = mix(layer.a*(1.-fabric.a),layer.a,cover);
    fabric.rgb = mix(fabric.rgb, layer.rgb, weight/max(.0001,alpha));
    fabric.a = alpha;
    // A segmentation hole at an underarm must not reveal the old shirt
    // inside the continuous bodice. Use the adjacent patterned fabric
    // from the same row and leave real openings and hems untouched.
    float core = (1.-smoothstep(.96,1.,abs(q.x)/halfPanel)) *
      max(1.-smoothstep(.33,.48,abs(q.x)/span),smoothstep(.06,.42,person));
    if (core > fabric.a && uv.y > .13 && uv.y < .83 && abs(q.x) > .18*span) {
      float inset = .43+.32*smoothstep(.26,1.,abs(q.x)/halfPanel);
      vec4 inside = texture2D(garment,vec2(anchor.x + sign(q.x)*inset*halfPanel/extent.x,1.-uv.y));
      fabric.rgb = mix(inside.rgb,fabric.rgb,fabric.a);
      fabric.a = max(fabric.a,core*inside.a);
    }
  }
  float distanceX = (p.x - faceX) / (.224 * span);
  float chin = smoothstep(0., 4., p.y - jaw + .19 * span * distanceX * distanceX);
  if (hasSleeves > .5) {
    float neck = mix(.108,.136,shortSleeves) - .15 * smoothstep(.0,.235,abs(q.x)/span);
    float opening = smoothstep(neck-.012,neck+.008,q.y/span);
    chin *= mix(opening,1.,smoothstep(.23,.36,abs(q.x)/span));
  }
  vec3 parts = texture2D(silhouette,vec2(1.)-p/resolution).rgb;
  // During a rapid lift the smoothed elbow may still be low. Cover only
  // labelled fabric connected to the shoulder in the current camera mask.
  if (partsReady>.5 && hasSleeves>.5 && shortCuff==0. && fabric.a<.99 && parts.g>.3) {
    float side = q.x<0. ? 0. : 1.;
    vec2 root = mix(shoulders.xy,shoulders.zw,side);
    vec2 offset = (p-root)/span;
    float reach = length(offset);
    vec2 elbow = mix(leftArm.xy,rightArm.xy,side);
    vec2 bone = elbow-root;
    float progress = clamp(dot(p-root,bone)/max(1.,dot(bone,bone)),0.,1.);
    float radial = length(p-root-progress*bone)/span;
    if (abs(q.x)>.32*span && reach<.79 && radial<.39 && length(bone)>.06*span) {
      vec3 mid = texture2D(silhouette,vec2(1.)-mix(root,p,.57)/resolution).rgb;
      vec3 nearEdge = texture2D(silhouette,vec2(1.)-mix(root,p,.82)/resolution).rgb;
      float attached = smoothstep(.36,.83,min(mid.g,nearEdge.g))*smoothstep(.24,.7,mid.r) *
        (1.-smoothstep(.31,.39,radial));
      float gap = attached*smoothstep(.32,.81,parts.g)*smoothstep(.07,.45,parts.r)*
        (1.-smoothstep(.61,.79,reach));
      vec4 cloth = texture2D(sleeves,vec2(.25+side*.5,.89-.43*reach));
      float added = gap*cloth.a*(1.-fabric.a);
      fabric.rgb = mix(fabric.rgb,cloth.rgb,added/max(.0001,fabric.a+added));
      fabric.a += added;
      sleeveAlpha = max(sleeveAlpha,gap*cloth.a);
      if (abs(p.x-faceX)>.32*span) overheadSleeve = max(overheadSleeve,gap*cloth.a);
    }
  }
  float shoulderWhite = 0.;
  if (hasSleeves > .5 && partsReady > .5 && abs(q.x) > .28*span &&
      fabric.a<.99 && abs(q.x)<.8*span && q.y > -.12*span && q.y < .56*span) {
    vec2 pos = vec2(1.)-p/resolution;
    vec3 rgb = texture2D(cameraFrame,pos).rgb;
    float low = min(rgb.r,min(rgb.g,rgb.b));
    float spread = max(rgb.r,max(rgb.g,rgb.b))-low;
    float support = texture2D(silhouette,pos+vec2(sign(q.x)*.04*span/resolution.x,0.)).r;
    shoulderWhite = smoothstep(.63,.85,low)*(1.-smoothstep(.08,.17,spread))*
      smoothstep(.36,.82,support)*smoothstep(.025,.24,parts.r);
  }
  // Pose often trims a bright shoulder against a bright background.
  // Allow confident clothing labels to extend the seam to the actual edge.
  if (hasSleeves > .5 && partsReady > .5 && fabric.a < .99 &&
      q.y < .56*span && q.y > -.22*span && abs(q.x) > .18*span) {
    float shoulder = 1.-smoothstep(.72,.86,abs(q.x)/span);
    vec2 pos = vec2(1.)-p/resolution;
    vec2 inward = vec2(sign(q.x),-1.)*.028*span/resolution;
    float adjacent = texture2D(silhouette,pos+inward).g;
    float aboveSeam = texture2D(silhouette,pos+vec2(0.,inward.y)).g;
    float evidence = max(parts.g*smoothstep(.015,.14,parts.r),
                         max(adjacent,aboveSeam)*smoothstep(.24,.64,parts.r));
    float lateral = .45+.34*smoothstep(.18,.84,abs(q.x)/span);
    float patchY = mix(.18,.43,longPanel)+.21*smoothstep(-.25,.60,q.y/span);
    vec4 panel = texture2D(garment,vec2(anchor.x+sign(q.x)*lateral*halfPanel/extent.x,
                                       1.-patchY));
    float patchAlpha = shoulder * smoothstep(.14,.75,evidence) * panel.a *
      (1.-smoothstep(.18,.48,parts.b)) * smoothstep(-.22,-.13,q.y/span) *
      (1.-smoothstep(.38,.54,q.y/span));
    patchAlpha = max(patchAlpha,shoulderWhite*panel.a*smoothstep(.25,.75,max(adjacent,parts.g)));
    float added = patchAlpha*(1.-fabric.a);
    fabric.rgb = mix(fabric.rgb,panel.rgb,added/max(.0001,fabric.a+added));
    fabric.a += added;
  }
  // Restrict seam extension to visible clothing close to the fitted panel.
  if (hasSleeves > .5 && partsReady > .5 && parts.g > .05 && fabric.a < .99 &&
      uv.y > .14 && uv.y < .96 && isDress < .5 && abs(q.x) > .62*halfPanel) {
    float edge = 1.-smoothstep(.035,.095,(abs(q.x)-halfPanel)/span);
    float seamX = .59+.22*smoothstep(.62,1.2,abs(q.x)/halfPanel);
    vec4 seam = texture2D(garment,vec2(anchor.x+sign(q.x)*seamX*halfPanel/extent.x,
                                      1.-mix(uv.y,.37+.58*uv.y,longPanel)));
    float fill = edge * seam.a * parts.g * smoothstep(.12,.55,parts.r);
    float added = fill*(1.-fabric.a);
    fabric.rgb = mix(fabric.rgb,seam.rgb,added/max(.0001,fabric.a+added));
    fabric.a += added;
  }
  float collarRepair = 0.;
  if (hasSleeves > .5 && maskReady > .5 && abs(distanceX) < 1.7 &&
      p.y > jaw-.30*span && p.y < jaw+.32*span && q.y > -.24*span) {
    vec2 pos = vec2(1.) - p/resolution;
    vec3 raw = texture2D(cameraFrame,pos).rgb;
    float white = smoothstep(.36,.62,min(raw.r,min(raw.g,raw.b))) *
                  (1.-smoothstep(.055,.14,max(raw.r,max(raw.g,raw.b))-min(raw.r,min(raw.g,raw.b))));
    // High collars can merge with neck skin in the low resolution mask.
    // Combine colour and clothing evidence inside the person silhouette.
    float clothing = max(white*smoothstep(.42,.87,parts.r),partsReady*parts.g);
    float side = smoothstep(.47,.76,abs(distanceX));
    float throat = smoothstep(-.15,-.09,(p.y-jaw)/span);
    float collarCoverage = clothing * smoothstep(.06,.42,parts.r) *
      max(side,throat) * smoothstep(-.24,-.16,q.y/span);
    // A lowered chin shifts the landmark estimate down. Recover only
    // neutral, bright collar pixels below the mouth and inside the mask.
    collarRepair = white * smoothstep(.22,.62,parts.r) * throat *
      (1.-smoothstep(1.18,1.52,abs(distanceX)));
    collarCoverage = max(collarCoverage,collarRepair);
    // A real opening left by removing the source model must stay transparent.
    if (fabric.a < .98 && collarCoverage > 0. &&
        (preserveNeck < .5 || abs(q.x) > .18*span)) {
      vec4 collar = texture2D(garment,vec2(uv.x,1.-max(uv.y,.21+.45*uv.y)));
      fabric.rgb = mix(collar.rgb, fabric.rgb, fabric.a);
      fabric.a = max(fabric.a,collarCoverage*collar.a);
    }
    chin = max(chin,collarCoverage);
    // Keep the high-contrast background beside the neck out of the
    // collar repair. Require supporting fabric above the shoulder line.
    float high = (1.-smoothstep(.012,.094,q.y/span)) *
      (1.-smoothstep(.23,.35,abs(q.x)/span));
    chin *= mix(1.,smoothstep(.38,.86,parts.r)*max(parts.g,1.-partsReady),high);
  }
  // The neck opening clips the bodice only. The head label below still
  // occludes the sleeve when the hand reaches behind the head.
  fabric.a = max(fabric.a*chin,overheadSleeve*partsReady);
  if(hasSleeves>.5 && max(folded.x,folded.y)>.5){
    vec4 a=foldedLayer(p,leftArm,0.,folded.x);
    vec4 b=foldedLayer(p,rightArm,1.,folded.y);
    vec4 top=mix(a,b,nearArm), under=mix(b,a,nearArm);
    fabric.rgb=mix(fabric.rgb,under.rgb,under.a);
    fabric.rgb=mix(fabric.rgb,top.rgb,top.a);
    fabric.a=max(fabric.a,max(a.a,b.a));
    sleeveAlpha=max(sleeveAlpha,max(a.a,b.a));
  }
  // All remaining stages only reduce opacity or shade visible pixels.
  if (fabric.a <= 0. && debugMask == 0) discard;
  float headAlpha = 0., handAlpha = 0.;
  if (partsReady > .5) {
    // Hair and face share a label. Dark fabric far from the head must
    // not punch a face-shaped hole in an outstretched sleeve.
    float head = smoothstep(.67,.96,parts.b)*(1.-collarRepair)*
      (1.-smoothstep(.42,.63,abs(p.x-faceX)/span))*
      (1.-smoothstep(.22,.52,(p.y-jaw)/span));
    float hand = max(frontArms.x*handMask(p,leftArm,palms.xy,leftFingers,parts,detailedHands.x),
                     frontArms.y*handMask(p,rightArm,palms.zw,rightFingers,parts,detailedHands.y));
    if(leftLeg.w>0. && rightLeg.w>0.){
      // A predicted palm or held object can punch a wedge through the
      // trousers. Require a skin label here. Measured fingers follow below.
      hand*=smoothstep(.28,.43,parts.b)*(1.-smoothstep(.55,.68,parts.b));
    }
    if(leftLeg.w>0. && rightLeg.w>0. && uv.y<.35){
      // Preserve exposed wrists beside the waist without cutting out bare legs.
      float skin=smoothstep(.31,.46,parts.b)*(1.-smoothstep(.56,.68,parts.b));
      float nearWrist=min(length(p-leftArm.zw),length(p-rightArm.zw))/span;
      hand=max(hand,skin*(1.-smoothstep(.24,.46,nearWrist))*
        smoothstep(.48,.74,abs(p.x-center.x)/span));
    }
    if (shortSleeves>.5 && hasSleeves>.5) {
      hand=max(hand,max(frontArms.x*bareForearm(p,leftArm,parts),
                        frontArms.y*bareForearm(p,rightArm,parts)));
    }
    if (fingersReady>.5) {
      vec2 uvHand=vec2(1.)-p/resolution;
      float matte=texture2D(fingers,uvHand).a;
      // The landmark outline recovers fingers mislabelled as clothing.
      // Keep strong skin labels around its edges for spread fingertips.
      // Recover the skin boundary of wide fingers without filling the
      // spaces between them or extending a cuff into the background.
      if (matte < 1. && parts.b>.28 && parts.b<.64) {
        vec2 stepUV = .018*span/resolution;
        vec2 x = vec2(stepUV.x,0.), y = vec2(0.,stepUV.y);
        float edge = max(max(texture2D(fingers,uvHand+x).a,texture2D(fingers,uvHand-x).a),
                         max(texture2D(fingers,uvHand+y).a,texture2D(fingers,uvHand-y).a));
        matte = max(matte,edge*smoothstep(.28,.47,parts.b)*smoothstep(.15,.55,parts.r));
      }
      hand=max(hand,matte);
    }
    headAlpha = head;
    handAlpha = hand;
    fabric.a *= 1.-max(head,hand);
    // Use broad lighting gradients only. Bound the gain to avoid copying
    // logos or strong colour boundaries from the original garment.
    if (hasSleeves > .5 && fabric.a > .01) {
      vec2 pos = vec2(1.)-p/resolution;
      vec2 offset = .045*span/resolution;
      vec3 light = (texture2D(cameraFrame,pos+offset).rgb+
        texture2D(cameraFrame,pos-offset).rgb+
        texture2D(cameraFrame,pos+vec2(offset.x,-offset.y)).rgb+
        texture2D(cameraFrame,pos+vec2(-offset.x,offset.y)).rgb)*.25;
      float brightness = dot(light,vec3(.299,.587,.114));
      float contour = clamp(abs(q.x)/max(halfPanel,1.),0.,1.);
      // Suppress ghost prints in the centre. Shape the chest with a
      // smooth highlight, reserving camera contrast for the outer folds.
      float edge = smoothstep(.42,.94,contour);
      float gain = mix(.965,.90+.14*smoothstep(.12,.86,brightness),edge);
      float highlight = 1.035-.13*contour*contour;
      float folds=0.;
      if(parts.g>.4) {
        float level=log2(max(2.,span*mix(.106,.053,edge)));
        folds=reconstructLight(pos,offset*1.78,level);
        folds*=smoothstep(.4,.9,parts.g)*mix(.27,.86,edge);
      }
      fabric.rgb *= gain*highlight*(1.+folds);
    }
  }
  if (debugMask != 0) {
    float value = debugMask == 1 ? parts.g*partsReady : debugMask == 2 ? headAlpha :
      debugMask == 3 ? handAlpha : debugMask == 4 ? sleeveAlpha : fabric.a;
    gl_FragColor = vec4(vec3(value),1.);
  } else gl_FragColor = fabric;
}`;

// WebGL allocates immutable texture storage on first upload. Replace the
// pair before rendering when switching between differently sized cutouts.
export function bindGarment(uniforms, item) {
  if (uniforms.garment.value?.image === item.texture) return;
  for (const [key, image] of [['garment', item.texture], ['sleeves', item.sleeves || item.texture]]) {
    uniforms[key].value?.dispose();
    const next = new THREE.Texture(image);
    next.needsUpdate = true;
    uniforms[key].value = next;
  }
}

export function createOverlay(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false,
    powerPreference: 'high-performance', depth: false, stencil: false });
  const probes = createProbeReader(renderer.getContext());
  let failed = false;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    failed = gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program) || 'graphics error';
    console.error('Live shader failed', gl.getShaderInfoLog(fragment), gl.getProgramInfoLog(program));
  };
  const camera = new THREE.Camera(), scene = new THREE.Scene();
  const cameraFrame = new THREE.Texture();
  cameraFrame.minFilter = THREE.LinearMipmapLinearFilter;
  cameraFrame.generateMipmaps = true;
  const silhouette = new THREE.Texture();
  silhouette.minFilter = THREE.LinearFilter;
  silhouette.generateMipmaps = false;
  const uniforms = { cameraFrame: { value: cameraFrame }, silhouette: { value: silhouette }, maskReady: { value: 0 }, sleeves: {}, garment: {}, resolution: { value: [1, 1] } };
  uniforms.debugMask={value:0};
  uniforms.neuralPanel={value:null};
  const fingers=new THREE.Texture();
  fingers.minFilter=THREE.LinearFilter;
  fingers.generateMipmaps=false;
  uniforms.fingers={value:null};
  uniforms.fingersReady={value:0};
  uniforms.neuralReady={value:0};
  uniforms.shoulderDrop={value:0};
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, fragmentShader,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
  });
  const plane = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(plane, material);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    get adapter() {
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    },
    get error() { return failed; },
    draw(item, fit, width, height, mask, frame, hands, debug = 0, check = null) {
      uniforms.debugMask.value=debug;
      uniforms.fingersReady.value=hands ? 1 : 0;
      uniforms.fingers.value=hands ? fingers : null;
      if (hands) {
        fingers.image=hands;
        fingers.needsUpdate=true;
      }
      cameraFrame.image = frame;
      cameraFrame.needsUpdate = true;
      uniforms.maskReady.value = mask ? 1 : 0;
      if (mask) {
        silhouette.image = mask;
        silhouette.needsUpdate = true;
      }
      if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
      bindGarment(uniforms, item);
      const ref=uniforms.neuralPanel;
      if ((ref.value?.image ?? null)!==(item.panel ?? null)) {
        ref.value?.dispose();
        ref.value=item.panel ? new THREE.Texture(item.panel) : null;
        if (ref.value) ref.value.needsUpdate=true;
      }
      uniforms.neuralReady.value=ref.value ? 1 : 0;
      uniforms.shoulderDrop.value=((fit.shoulders[1]+fit.shoulders[3])*.5-fit.center[1])/fit.span;
      uniforms.resolution.value = [width, height];
      for (const [key, value] of Object.entries(fit)) {
        uniforms[key] ??= {};
        uniforms[key].value = value;
      }
      renderer.render(scene, camera);
      if (check && !debug && !failed) probes.update(check,fit,width,height);
      else probes.clear();
      return !failed && !renderer.getContext().isContextLost();
    },
    dispose(releaseContext=false) {
      probes.clear();
      plane.dispose();
      material.dispose();
      cameraFrame.dispose();
      silhouette.dispose();
      fingers.dispose();
      uniforms.neuralPanel.value?.dispose();
      uniforms.sleeves.value?.dispose();
      uniforms.garment.value?.dispose();
      renderer.dispose();
      if (releaseContext) renderer.forceContextLoss();
    },
  };
}
