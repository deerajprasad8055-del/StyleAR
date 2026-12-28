import test from 'node:test';
import assert from 'node:assert/strict';
import {bottomAlignment,legsFromMask,trackBottom,visibleLowerPose,lowerBodyPose,canHoldBottom} from './bottomFit.js';
import {fitOutfitBottom,outfitAlignment} from './outfit.js';
import {thumbnailMatte,topSilhouette,separateCuffs} from './shopImage.js';
import {dressProfile} from './liveFit.js';
import { bindGarment, cuffExtension, hemDrop, liveFit, poseReady, prepareGarment, sleeveAtlas } from './liveFit.js';
import { INVENTORY_ITEMS } from './data/garmentInventory.js';
import { referencePose, maskPanel } from './neuralPanel.js';
import { fabricLight } from './fabricLight.js';
import { matchHands } from './handMatte.js';
import { closeShoulderGaps } from './shoulderMask.js';
import { countFit, newCheck, sleeveProbes } from './motionCheck.js';

test('sleeve probes sample visible arms only, with WebGL coordinates and hand exclusion',()=>{
  const result=fit(pose());
  result.partsReady=1;
  const samples=sleeveProbes(result,1000,750);
  assert.ok(samples.length>=6);
  for(const [x,y] of samples) {
    assert.ok(y>=0 && y<450);
    for(const arm of [result.leftArm,result.rightArm])
      assert.ok(Math.hypot(x-arm[2],749-y-arm[3])>.37*result.span);
  }
  result.frontArms=[0,0];
  assert.deepEqual(sleeveProbes(result,1000,750),[]);
});

test('motion summary counts measured poses independently from timed prompts',()=>{
  const check=newCheck(0), result=fit(pose());
  countFit(check,result);
  assert.equal(check.down,1);
  result.leftArm=[150,300,10,300];
  result.rightArm=[850,300,990,300];
  countFit(check,result);
  assert.equal(check.sideways,1);
  result.frontArms=[0,1];
  countFit(check,result);
  assert.equal(check.sideways,1);
  assert.equal(check.overhead,0);
  assert.equal(check.frames,3);
});

test('a missing elbow keeps a lifted wrist briefly with current mask support',()=>{
  const p=pose(), data=new Uint8ClampedArray(100*75*4).fill(255);
  const history={segmented:true,coverage:{data,width:100,height:75}};
  p[13]={x:.82,y:.4,visibility:.95};
  p[15]={x:.82,y:.16,visibility:.98};
  fit(p,history);
  p[13].visibility=.1;
  assert.equal(fit(p,history).leftArm[3],120);
  data.fill(0);
  assert.equal(fit(p,history).frontArms[0],0);
  data.fill(255);
  for(let i=0;i<5;i++) fit(p,history);
  assert.equal(fit(p,history).frontArms[0],0);
});

test('duplicate hand detections cannot cut through two overlapping sleeves',()=>{
  const p=pose();
  p[15].x=p[16].x=.5;
  const h=Array.from({length:21},(_,i)=>({x:i===5?.56:.5,y:p[15].y}));
  assert.equal(matchHands(p,[h,structuredClone(h)],1000,750).length,1);
});

test('a lowered cuff follows continuous cloth and stops at skin, background or the frame edge',()=>{
  const data=new Uint8ClampedArray(200*200*4);
  const sample=(y=150)=>cuffExtension({data,width:200,height:200},200,200,[50,y-80],[50,y],100);
  for(let i=0;i<data.length;i+=4) data.set([255,255,0,255],i);
  assert.ok(sample()>.12 && sample()<.14);
  assert.equal(sample(195),0);
  const boundary=4*(157*200+150);
  data[boundary+2]=128;
  assert.equal(sample(),0);
  data[boundary+2]=0;
  data[boundary]=0;
  assert.equal(sample(),0);
});

test('only bridge supported shoulder notches on raised arms, preserving fingers and background',()=>{
  const p = pose();
  p[13] = {x:.9,y:.4,visibility:1};
  const data = new Uint8ClampedArray(300*200*4);
  const at = (x,y) => (y*300+x)*4;
  for(let y=60;y<100;y++) for(let x=155;x<257;x++) data.set([255,255,0,255],at(x,y));
  for(const y of [62,63,64,65,66]) data.fill(0,at(198,y),at(214,y));
  data[at(207,63)+2]=128;
  data.fill(0,at(207,76),at(208,76));
  data.fill(0,at(198,65),at(224,65));
  data.fill(0,at(198,66),at(257,66));
  closeShoulderGaps({data,width:300,height:200},p);
  assert.equal(data[at(207,62)+1],255);
  for(const y of [63,64,65,66]) assert.equal(data[at(207,y)+1],0);
  assert.equal(data[at(207,63)+2],128);
});
import { contourWidth } from './temporalContour.js';
import {waistBoundary,foldedJacketPanel} from './liveFit.js';
test('folded jacket sleeves narrow towards the hem without shrinking straight shirts',()=>{
  const g={long_sleeves:true,sleeve_end:.63};
  const widths=t=>({.54:686,.76:535,.94:389})[t];
  const panel=foldedJacketPanel(g,688,614,widths);
  assert.ok(panel>430 && panel<450);
  assert.equal(foldedJacketPanel(g,688,614,()=>686),null);
  assert.equal(foldedJacketPanel({...g,longTop:true},688,614,widths),null);
  assert.equal(foldedJacketPanel(g,688,915,widths),null);
});
test('low contrast hems require agreement across the waist',()=>{
  const dark=[18,20,25],light=[36,40,45];
  assert.ok(Math.abs(waistBoundary((x,d)=>d>1.04?light:dark)-1.04)<.04);
  assert.equal(waistBoundary((x,d)=>x>-.2 && d>1.04?light:dark),null);
});

test('waist requires a consistent transition across at least three columns',()=>{
  const shirt=[26,25,30],pants=[140,145,128];
  assert.equal(waistBoundary((x,d)=>x>0 && d>1 ? pants:shirt),null);
  assert.equal(waistBoundary(()=>shirt),null);
  assert.ok(Math.abs(waistBoundary((x,d)=>d>1.10 ? pants:shirt)-1.10)<.04);
});

test('independent sleeve contours survive missing edges and expire on sustained loss',()=>{
  const cache={};
  const read=(key,v)=>contourWidth(cache,key,v,.21,.175,.30);
  for(let i=0;i<6;i++) {
    assert.equal(read('left',.28),.28);
    assert.equal(read('right',.18),.18);
  }
  for(let i=0;i<4;i++) assert.equal(read('left',null),.28);
  assert.equal(read('left',null),.21);
  assert.equal(read('right',Infinity),.18);
  assert.equal(read('right',.30) <= .30,true);
});

test('finger detections follow the corresponding wrist across the torso',()=>{
  const p=pose();
  p[15].x=.36;
  p[16].x=.62;
  const hand=i=>Array.from({length:21},(_,j)=>({x:p[i].x+(j===5?.065:0),y:p[i].y}));
  const a=hand(15),b=hand(16);
  const match=hands=>matchHands(p,hands,1000,750);
  assert.equal(match([b,a]).find(m=>m.i===15).hand,a);
  assert.equal(match([a,a]).length,1);
  p[15].visibility=.05;
  assert.equal(match([a]).length,0);
  assert.equal(match([[],[{}]]).length,0);
});

test('crossing wrists retain both hands when the nearest match would strand one',()=>{
  const points = pose();
  points[15].x = .5;
  points[16].x = .60;
  const hand = x => Array.from({length:21},(_,j)=>({
    x:x+(j===5?.05:0), y:points[15].y
  }));
  const shared=hand(.53), leftOnly=hand(.43);
  for (const detections of [[shared,leftOnly],[leftOnly,shared]]) {
    const matches=matchHands(points,detections,1000,750);
    assert.equal(matches.length,2);
    assert.equal(matches.find(m=>m.i===15).hand,leftOnly);
    assert.equal(matches.find(m=>m.i===16).hand,shared);
  }
});

test('neural shading keeps folds without projecting a generated belt or extra buttons',()=>{
  const image=new Uint8ClampedArray(96*96*4);
  for(let i=0;i<96*96;i++){
    const y=Math.floor(i/96);
    const value=y===78 ? 5 : y>26&&y<42 ? 118 : 155;
    image.set([value,value,value,255],4*i);
  }
  image.set([255,255,255,255],4*(68*96+48));
  fabricLight(image,96,96);
  const at=y=>image[4*(y*96+48)];
  assert.ok(at(32)<145);
  assert.equal(at(78),160);
  // Compare with its own row because the broad window also sees the fold.
  assert.ok(Math.abs(at(68)-image[4*(68*96+12)])<=1);
  assert.throws(()=>fabricLight(new Uint8ClampedArray(64),4,4),/reliable/);
});

test('neural reference follows mirrored crop and rejects steep shoulder angles',()=>{
  const p=pose();
  const r=referencePose(p,1000,750,100,600);
  assert.ok(Math.abs(r.cx-1/3)<1e-6);
  assert.ok(Math.abs(r.dx-.4)<1e-6);
  assert.equal(r.dy,0);
  assert.equal(r.cy,.4);
  p[11].y=.72;
  assert.throws(()=>referencePose(p,1000,750,100,600),/shoulders/);
});

test('generated fabric excludes hands, uncertain boundaries and background',()=>{
  const pixels=new Uint8ClampedArray(64*64*4).fill(255);
  const labels=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<4096;i++) if(i%64<48) labels[4*i+1]=255;
  const hand=32*64+20;
  labels[4*hand+1]=0;
  const coverage=maskPanel(pixels,labels,64,64);
  assert.ok(coverage>.18 && coverage<.75);
  for(const i of [hand,hand+3,hand+32,hand+27,0]) assert.deepEqual([...pixels.slice(4*i,4*i+4)],[0,0,0,0]);
  assert.equal(pixels[4*(hand-16*64)+3],255);
});

test('cropped horizontal sleeve requires clothing all the way to the image edge',()=>{
  const p=pose(), data=new Uint8ClampedArray(100*75*4);
  const run=()=>fit(p,{coverage:{width:100,height:75,data},segmented:true});
  p[13]={x:.87,y:.4,visibility:1};
  p[15]={x:1.04,y:.4,visibility:.1};
  for(let y=26;y<34;y++) for(let x=85;x<100;x++) data.set([255,255,0,255],4*(100*y+x));
  assert.ok(run().leftArm[2]<0);
  assert.equal(run().frontArms[0],0);
  p[15]={x:.87,y:.16,visibility:1};
  assert.ok(run().leftArm[3]<150);
  p[15].visibility=.1;
  for(let y=26;y<34;y++) data[4*(100*y+95)+1]=0;
  assert.ok(run().leftArm[2]>0);
});

test('cuffs extend sideways and upwards only over continuous clothing',()=>{
  const data=new Uint8ClampedArray(200*200*4);
  const mask={data,width:200,height:200};
  for(let i=0;i<data.length;i+=4) data.set([255,255,0,255],i);
  const run=elbow=>cuffExtension(mask,200,200,elbow,[100,100],100);
  assert.ok(run([100,180])>.12 && run([20,100])>.12);
  for(let x=0;x<200;x++) data[4*(95*200+x)+2]=128;
  assert.equal(run([100,180]),0);
});

test('hem follows broad clothing only and stops at background or a narrow sleeve',()=>{
  const data=new Uint8ClampedArray(200*200*4);
  const run=()=>hemDrop({data,width:200,height:200},200,200,[100,30],[1,0],0,110,100);
  const fill=(from,to)=>{for(let y=130;y<150;y++) for(let x=from;x<to;x++) data.set([255,255,0,255],4*(200*y+x));};
  fill(50,85);
  assert.equal(run(),0);
  fill(85,151);
  assert.ok(run()>8 && run()<10);
  data.fill(0,4*200*140,4*200*141);
  assert.equal(run(),0);
});

function pose() {
  const points = Array(33).fill(null);
  for (const [i,x,y] of [[0,500,155],[2,480,130],[5,520,130],[9,480,183],[10,520,183],
    [11,350,300],[12,650,300],[13,310,485],[14,690,485],[15,295,650],[16,705,650]]) {
    points[i] = {x:1-x/1000, y:y/750, z:0, visibility:.99};
  }
  return points;
}
const item = {category:'Tops',texture:{width:300,height:350},sleeves:{},
  geometry:{collar:[150,0],seam_y:22,armpit_l:[60,180],armpit_r:[240,180],long_sleeves:true}};
const fit = (p,h={}) => liveFit(p,1000,750,item,'M',h);
test('small shoulder jitter is damped while deliberate tilt tracks immediately',()=>{
  const h={}, p=pose();
  fit(p,h);
  for(let i=0;i<30;i++){
    const offset=i%2 ? 4 : -4;
    p[11].y=(300-offset)/750;
    p[12].y=(300+offset)/750;
    const f=fit(p,h);
    assert.ok(Math.abs(f.rotation[1])<.012);
    assert.equal(f.shoulders[1],300-offset);
  }
  p[11].y=250/750;
  p[12].y=350/750;
  assert.ok(Math.abs(fit(p,h).rotation[1]-1/Math.sqrt(10))<.001);
  assert.equal(liveFit(p,1000,800,item,'M',h).rotation[1],
               liveFit(p,1000,800,item,'M',{}).rotation[1]);
});
test('model-worn neck openings are preserved independently of sleeve length',()=>{
  for(const long_sleeves of [false,true]){
    const top={...item,geometry:{...item.geometry,model_worn:true,long_sleeves}};
    assert.equal(liveFit(pose(),1000,750,top,'M',{}).preserveNeck,1);
  }
  assert.equal(fit(pose()).preserveNeck,0);
});
test('crossed forearms retain layer order through small depth jitter',()=>{
  const p=pose(),history={};
  p[15]={x:.37,y:.51,z:-.12,visibility:1};
  p[16]={x:.63,y:.53,z:-.22,visibility:1};
  const first=fit(p,history);
  assert.deepEqual(first.folded,[1,1]);
  p[15].z=-.23;
  assert.equal(fit(p,history).nearArm,first.nearArm);
  p[15].z=-.44;
  assert.notEqual(fit(p,history).nearArm,first.nearArm);
  assert.deepEqual(fit(pose(),history).folded,[0,0]);
});
test('long tops use knees instead of the regular top limit',()=>{
  const p=pose();
  for(const i of [23,24,25,26]) p[i]={x:i%2?.57:.43,y:i<25?.72:.97,visibility:1};
  const long=liveFit(p,1000,750,{...item,geometry:{...item.geometry,longTop:true}},'M',{});
  const hem=f=>f.center[1]+f.extent[1]*(1-f.anchor[1]);
  assert.ok(hem(long)>680 && hem(long)<730);
  assert.ok(hem(fit(p))<540);
});
test('a tall product photo and continuous trouser labels cannot pull a top past the hips',()=>{
  const p=pose(), history={segmented:true,coverage:{width:100,height:75,data:new Uint8ClampedArray(100*75*4)}};
  for(let i=0;i<history.coverage.data.length;i+=4) history.coverage.data.set([255,255,0,255],i);
  p[23]={x:.58,y:.88,visibility:1};
  p[24]={x:.42,y:.88,visibility:1};
  const tall={...item,texture:{width:300,height:650}};
  const hem=f=>f.center[1]+f.extent[1]*(1-f.anchor[1]);
  for(const size of ['XS','M','XL']) {
    const fitted=liveFit(p,1000,750,tall,size,history);
    assert.ok(hem(fitted)>610 && hem(fitted)<660);
    assert.equal(fitted.extent[0],liveFit(p,1000,750,item,size,{}).extent[0]);
  }
  p[23]=p[24]=null;
  assert.ok(hem(liveFit(p,1000,750,tall,'M',history))<660);
});
test('segmented tops keep distinct sizes when clothing continues below the waist',()=>{
  const points=pose();
  points[23]={x:.58,y:.88,visibility:1};
  points[24]={x:.42,y:.88,visibility:1};
  const coverage={width:100,height:75,data:new Uint8ClampedArray(100*75*4)};
  for(let i=0;i<coverage.data.length;i+=4) coverage.data.set([255,255,0,255],i);
  const fits=['XS','S','M','L','XL'].map(size=>
    liveFit(points,1000,750,item,size,{segmented:true,coverage}));
  const hem=f=>f.center[1]+f.extent[1]*(1-f.anchor[1]);
  for(let i=1;i<fits.length;i++){
    assert.ok(hem(fits[i])>hem(fits[i-1]));
    assert.ok(fits[i].halfPanel>fits[i-1].halfPanel);
    assert.deepEqual(fits[i].center,fits[0].center);
  }
});
test('a deeper wrist above the head remains visible while one behind the torso is hidden',()=>{
  const p=pose();
  p[13].y=.19;
  p[15]={x:.54,y:.10,z:.26,visibility:.94};
  const up=fit(p);
  assert.equal(up.frontArms[0],1);
  assert.equal(up.leftArm[3],75);
  p[13].y=.56;
  p[15].y=.66;
  const down=fit(p);
  assert.equal(down.frontArms[0],0);
  assert.deepEqual(down.leftArm.slice(0,2),down.leftArm.slice(2));
});
test('only detected foreground wrists can bring sleeves across the chest', () => {
  const p = pose();
  p[15].x = .45;
  p[15].y = .46;
  assert.deepEqual(fit(p).frontArms,[1,1]);
  p[15].z = .3;
  assert.deepEqual(fit(p).frontArms,[0,1]);
  p[13] = null;
  p[15].x = .68;
  p[15].y = .9;
  const hidden = fit(p);
  assert.deepEqual(hidden.leftArm.slice(0,2),hidden.leftArm.slice(2));
  p[16].visibility = 0;
  assert.deepEqual(fit(p).frontArms,[0,0]);
});

test('sleeve atlas skips disconnected torso strips on both sides', () => {
  const data = new Uint8Array(100*10*4);
  for (let i=0;i<1000;i++) {
    const x = i%100;
    if (x<15 || x>=85 || (x>=20 && x<80)) data[i*4+3]=255;
  }
  const starts = new Set();
  const previous = globalThis.document;
  globalThis.document = {createElement:()=>({getContext:()=>({
    getImageData:()=>({data}), drawImage:(_,x,y,w)=>{if(w) starts.add(x);},
  })})};
  try {
    sleeveAtlas({width:100,height:10},{armpit_l:[30],armpit_r:[70]});
    assert.deepEqual([...starts],[1,86]);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
test('a bowed pose needs face and bilateral clothing evidence',()=>{
  const p=pose();
  for(const i of [0,2,5,9,10]) p[i].y+=.16;
  const history={segmented:true};
  const mask={width:100,height:100,data:new Uint8ClampedArray(40000).fill(255)};
  const check=()=>poseReady(p,1000,750,'Tops',history,mask);
  assert.equal(Array.from({length:6},check).at(-1),true);
  mask.data[4*(50*100+44)+1]=0;
  assert.equal(check(),false);
});
test('low seated shoulders need a face and clothing before reacquisition', () => {
  const p = pose();
  for (const point of p) if (point) point.y += .40;
  const mask = {width:100,height:100,data:new Uint8ClampedArray(40000)};
  for (let i=0;i<40000;i+=4) mask.data[i]=255;
  const history = {segmented:true};
  const check = () => poseReady(p,1000,750,'Tops',history,mask);
  assert.equal(Array.from({length:6},check).at(-1),false);
  mask.data[4*(60*100+50)+2]=255;
  mask.data[4*(89*100+50)+1]=255;
  assert.equal(Array.from({length:6},check).at(-1),true);
  p[0].visibility=0;
  assert.equal(check(),false);
});
function standing() {
  const p = pose();
  for (const point of p.filter(Boolean)) {
    point.x = .5+(point.x-.5)/3;
    point.y = .10+point.y/3;
  }
  for (const [i,x,y] of [[23,.46,.43],[24,.54,.43],[25,.44,.65],[26,.56,.65],
    [27,.40,.9],[28,.60,.9]]) p[i] = {x:1-x,y,z:0,visibility:.98};
  return p;
}
test('enclosed studio background separates two long sleeves without erasing white buttons',()=>{
  const data=new Uint8ClampedArray(40000);
  for(let i=3;i<data.length;i+=4)data[i]=255;
  const image={width:100,height:100,data};
  const g={armpit_l:[1,56],armpit_r:[98,56]};
  const stripe=x=>{
    for(let y=44;y<86;y++)data.fill(255,4*(100*y+x),4*(100*y+x+3));
  };
  stripe(20);
  stripe(49);
  assert.equal(separateCuffs(image,g),null);
  stripe(77);
  const shape=separateCuffs(image,g);
  assert.deepEqual(shape.armpit_l,[23,56]);
  assert.deepEqual(shape.armpit_r,[77,56]);
  assert.ok(shape.long_sleeves);
  assert.equal(data[4*6021+3],0);
  assert.equal(data[4*6050+3],255);
});

test('a flared tee hem below the waist cannot extend short cuffs to the wrists',()=>{
  const data=new Uint8ClampedArray(40000);
  for(let y=0;y<100;y++){
    const margin=y<10?15:y<30?1:y<80?19:3;
    data.fill(255,4*(100*y+margin),4*(100*y+100-margin));
  }
  const classify=()=>topSilhouette({width:100,height:100,data},{seam_y:3,long_sleeves:true});
  assert.deepEqual(classify(),{long_sleeves:false,sleeve_end:.31,shortCuff:true});
  for(let y=30;y<80;y++)data.fill(255,y*400,y*400+32);
  assert.deepEqual(classify(),{});
});

test('one-shoulder tops keep their handedness and use the chest centre instead of the tie',()=>{
  for(const side of [-1,1]){
    const data=new Uint8ClampedArray(40000);
    for(let y=0;y<100;y++){
      const l=Math.max(0,75-2*y),r=y<30?95:76;
      for(let x=l;x<r;x++)data[4*(y*100+(side===1?x:99-x))+3]=255;
    }
    const geometry=topSilhouette({width:100,height:100,data},{long_sleeves:true});
    assert.equal(geometry.singleShoulder.side,side);
    assert.ok(geometry.sleeveless && !geometry.long_sleeves);
    const fit=liveFit(standing(),1000,750,{category:'Tops',texture:{width:100,height:100},
      geometry:{...geometry,collar:[50,15],armpit_l:[12,55],armpit_r:[63,55]}},'M');
    assert.equal(fit.hasSleeves,0);
    assert.equal(fit.anchor[0],side===1 ? .395 : .605);
  }
});

test('dark thumbnail preserves one-pixel straps and enclosed print, skips existing cutouts',()=>{
  const data=new Uint8ClampedArray(20*40*4).fill(255);
  const pixel=(x,y)=>4*(20*y+x);
  const image={data,width:20,height:40};
  assert.equal(thumbnailMatte(image,32),false);
  for(let y=2;y<39;y++)for(let x=5;x<=15;x++){
    if(y<12 && x!==5 && x!==15 || x===10 && y===20)continue;
    data.fill(28,pixel(x,y),pixel(x,y)+3);
  }
  data[3]=210;
  assert.equal(thumbnailMatte(image,32),true);
  assert.equal(data[3],0);
  for(const [x,y] of [[5,4],[15,7],[10,20]])assert.equal(data[pixel(x,y)+3],255);
  assert.equal(thumbnailMatte(image,32),false);
});

test('Inventory dress proportions follow shoulders, body mask and hips at S and M',()=>{
  for(const [w,h,waist,rows] of [[101,189,38,[54,50,57,99]],[102,196,39,[50,48,61,99]]]){
    const profile=dressProfile(t=>[0,rows[t<.1?0:t<.3?1:t<.6?2:3]-1],w,waist);
    const item={category:'Dresses',texture:{width:w,height:h},
      geometry:{bodice:waist,collar:[w/2,25],dressProfile:profile}};
    const p=standing();
    const render=(size,coverage)=>liveFit(p,1000,750,item,size,{coverage});
    for(const size of ['S','M']){
      const fit=render(size);
      const widths=[...fit.dressWidths,fit.dressShape[0]].map((n,i)=>n*profile[i]/w/fit.grade);
      assert.ok(widths[0]<fit.span && widths[1]<=fit.span && widths[2]<widths[1]);
      assert.ok(widths[4]<fit.span*2 && widths[4]>widths[3]);
      assert.ok(fit.anchor[1]<=.02 && Math.abs(fit.center[1]+fit.extent[1]*fit.dressShape[1]-.43*750)<1);
    }
    const coverage={width:1000,height:750,data:new Uint8Array(4*750000)};
    for(let y=175;y<350;y++)coverage.data.fill(255,4*(y*1000+462),4*(y*1000+538));
    assert.ok(render('M',coverage).dressWidths[1]<render('M').dressWidths[1]);
    p[23].x-=.03;p[24].x-=.03;
    assert.ok(Math.abs(render('M').dressShape[3]-30)<.01);
  }
});

test('uploaded ankle-length dresses match catalog maxi targeting and fall back with hidden ankles',()=>{
  const p=standing();
  const dress={category:'Dresses',texture:{width:300,height:800},
    geometry:{bodice:180,collar:[150,0]}};
  const hem=()=>liveFit(p,1000,750,dress,'M').extent[1];
  const short=hem();
  dress.geometry.fullLength=true;
  const long=hem();
  assert.ok(long>short+80);
  p[27].visibility=.1;
  assert.equal(hem(),short);
  p[27].visibility=.98;
  dress.geometry.fullLength=false;
  for(const style of ['inv-dress-evening','inv-dress-boho']){
    dress.geometry.style=style;
    assert.equal(hem(),long);
  }
});
test('maxi hem follows the wearer through a brief ankle dropout and resets on loss',()=>{
  const p=standing(),history={};
  const dress={category:'Dresses',texture:{width:300,height:800},
    geometry:{bodice:180,collar:[150,0],fullLength:true}};
  const hem=()=>liveFit(p,1000,750,dress,'M',history).extent[1];
  const initial=hem();
  p[27].visibility=.1;
  for(let i=0;i<4;i++)assert.ok(Math.abs(hem()-initial)<1);
  p[27].visibility=.98;
  assert.ok(Math.abs(hem()-initial)<1);
  p[27].visibility=.1;
  poseReady([],1000,750,'Dresses',history);
  assert.ok(hem()<initial-80);
});
test('maxi length tracks body scale while both ankles are out of view',()=>{
  const p=standing(),history={};
  const dress={category:'Dresses',texture:{width:300,height:800},
    geometry:{bodice:180,collar:[150,0],fullLength:true}};
  const fit=()=>liveFit(p,1000,750,dress,'M',history);
  const before=fit();
  p[27].visibility=p[28].visibility=0;
  for(const point of p.filter(Boolean)){
    point.x=.5+(point.x-.5)*1.1;
    point.y+=.03;
  }
  const after=fit();
  assert.ok(after.center[1]>before.center[1]);
  assert.ok(after.extent[1]>before.extent[1]);
  assert.ok(Math.abs(after.extent[1]/after.span-before.extent[1]/before.span)<1e-6);
});
test('maxi dropout respects sizing, expires gradually and reacquires both ankles',()=>{
  const p=standing(), history={};
  const dress={category:'Dresses',texture:{width:300,height:800},
    geometry:{bodice:180,collar:[150,0],fullLength:true}};
  const hem=(state,size='M')=>liveFit(p,1000,750,dress,size,state).extent[1];
  const initial=hem(history), xl=hem({},'XL');
  p[28].visibility=0;
  assert.ok(Math.abs(hem(history,'XL')-xl)<.01);
  const fallback=hem({});
  const drops=Array.from({length:20},()=>hem(history));
  assert.ok(drops[9]>fallback && drops[9]<initial);
  assert.ok(drops.every((v,i)=>!i || v<=drops[i-1]));
  assert.equal(drops.at(-1),fallback);
  p[28].visibility=.98;
  p[27].y=p[28].y=.82;
  const recovered=hem(history);
  assert.equal(recovered,hem({}));
  assert.ok(recovered>fallback && recovered<initial);
  p[27].visibility=0;
  assert.ok(Math.abs(hem(history)-recovered)<.01);
});
test('maxi history does not transfer to another dress, knee mode or camera resolution',()=>{
  const dress={category:'Dresses',texture:{width:300,height:800},
    geometry:{bodice:180,collar:[150,0],fullLength:true}};
  for(const change of ['garment','length','resolution']){
    const p=standing(),history={},item=structuredClone(dress);
    liveFit(p,1000,750,item,'M',history);
    p[27].visibility=0;
    if(change==='length') item.geometry.fullLength=false;
    const next=change==='garment'?dress:item;
    const height=change==='resolution'?720:750;
    const hem=state=>liveFit(p,1000,height,next,'M',state).extent[1];
    assert.equal(hem(history),hem({}),change);
  }
});
test('full-length dress locks at distance only with visible hips and knees', () => {
  const p=standing(), history={};
  const ready=()=>poseReady(p,1000,750,'Dresses',history);
  assert.equal(Array.from({length:6},ready).at(-1),true);
  p[25].visibility=0;
  assert.equal(ready(),false);
});
test('trousers follow knees and ankles while skirts keep a continuous silhouette', () => {
  const p=standing();
  const skirt={category:'Bottoms',texture:{width:240,height:350},
    geometry:{waist_cx:120,waist_w:140,waist_l:[50,12]}};
  const render=()=>liveFit(p,1000,750,skirt,'M');
  assert.deepEqual(render().leftLeg,[0,0,0,0]);
  skirt.geometry.separate_legs=true;
  const before=render();
  p[25].x=.6;
  assert.equal(render().leftLeg[0],400);
  assert.deepEqual(render().rightLeg,before.rightLeg);
  p[27].visibility=.1;
  assert.deepEqual(render().leftLeg,[400,487.5,400,675]);
  assert.deepEqual(render().rightLeg,before.rightLeg);
});
const pants={category:'Bottoms',texture:{width:420,height:800},
  geometry:{waist_cx:210,waist_w:310,waist_l:[55,40],separate_legs:true,pantRows:[.01,.99,.29]}};
test('outfit capture accepts a distant wearer but rejects missing knees and off-center shoulders',()=>{
  const p=standing();
  assert.ok(Math.abs(p[11].x-p[12].x)<.20);
  assert.equal(outfitAlignment(p).ready,true);
  p[26].visibility=.1;
  assert.equal(outfitAlignment(p).ready,false);
  p[26].visibility=.98;
  for(const i of [11,12]) p[i].x+=.2;
  assert.equal(outfitAlignment(p).ready,false);
  assert.equal(outfitAlignment(null).ready,false);
});
test('live outfit sizes are independent and missing knees release the lower layer',()=>{
  const p=standing(),history={},frame={span:155,segmented:false};
  const before=structuredClone(p);
  const render=size=>fitOutfitBottom(p,1000,750,pants,size,history,frame);
  const xs=render('XS'),xl=render('XL');
  assert.ok(xl.extent[0]>xs.extent[0]);
  assert.deepEqual(xs.leftLeg,xl.leftLeg);
  assert.deepEqual(p,before);
  assert.equal(frame.span,155);
  p[26]=null;
  assert.equal(render('M'),null);
  assert.equal(history.lower,null);
  p[26]=before[26];
  assert.ok(render('M').leftLeg[3]>0);
});
test('a skirt stays single-panel over the same pose as an outfit top',()=>{
  const skirt={...pants,geometry:{...pants.geometry,separate_legs:false}};
  const p=standing();
  const lower=fitOutfitBottom(p,1000,750,skirt,'M',{},{});
  assert.deepEqual(lower.leftLeg,[0,0,0,0]);
  assert.ok(lower.center[1]>fit(p).center[1]);
});
test('size changes reuse decoded pixels with independent fit settings',async t=>{
  const previous=globalThis.Image;
  t.after(()=>{globalThis.Image=previous;});
  globalThis.Image=class { async decode(){} };
  const prepared={image:'shirt',category:'Tops',geometry:{sleeveless:true,collar:[40,10]}};
  const load=signal=>prepareGarment('shirt','Tops',signal,prepared);
  const a=await load();
  a.geometry.collar[0]=72;
  const b=await load();
  assert.equal(b.texture,a.texture);
  assert.equal(b.geometry.collar[0],40);
  await assert.rejects(load(AbortSignal.abort()),{name:'AbortError'});
  prepared.geometry.longTop=true;
  assert.equal((await load()).geometry.longTop,true);
});
test('catalog switches reuse the same color and keep different colors distinct',async t=>{
  const previous=globalThis.Image;
  t.after(()=>{globalThis.Image=previous;});
  globalThis.Image=class { async decode(){} };
  const request=t.mock.method(globalThis,'fetch',async()=>({
    ok:true,arrayBuffer:async()=>new ArrayBuffer(1),
    json:async()=>({image:'cut',geometry:{sleeveless:true}})
  }));
  const load=color=>prepareGarment('http://127.0.0.1:8000/catalog/test/'+color+'.png','Tops');
  const first=await load('blue');
  assert.notEqual((await load('green')).texture,first.texture);
  assert.equal((await load('blue')).texture,first.texture);
  assert.equal(request.mock.callCount(),4);
});
test('two exposed straps fit from shoulder height without artificial sleeves',()=>{
  const data=new Uint8ClampedArray(100*150*4);
  const row=(y,l,r)=>data.fill(255,4*(100*y+l),4*(100*y+r));
  for(let y=0;y<150;y++){
    if(y<30){row(y,8,24);row(y,76,92);}
    else row(y,5,95);
  }
  const classify=()=>topSilhouette({data,width:100,height:150},{seam_y:9});
  const shape=classify();
  assert.equal(shape.sleeveless,true);
  const tank=liveFit(standing(),1000,750,{category:'Tops',texture:{width:100,height:150},
    geometry:{...shape,seam_y:9,collar:[50,30],armpit_l:[5,40],armpit_r:[95,40]}},'M');
  assert.equal(tank.anchor[1],.02);
  assert.equal(tank.hasSleeves,0);
  for(let y=0;y<30;y++)row(y,24,76);
  assert.ok(!classify().sleeveless);
});
test('loose cuffs require a sustained inward step and a stable lower hem',()=>{
  const data=new Uint8ClampedArray(100*110*4);
  const classify=()=>topSilhouette({data,width:100,height:110},{seam_y:6});
  for(let y=0;y<110;y++){
    const m=y<55?9:y<65?1:17;
    data.fill(255,4*(100*y+m),4*(100*y+100-m));
  }
  assert.equal(classify().shortCuff,true);
  for(let y=90;y<110;y++)data.fill(0,400*y,400*y+120);
  assert.ok(!classify().shortCuff);
});
test('stale uploads cannot fall through to catalog extraction',async()=>{
  const prepared={image:'cutout',category:'Tops'};
  await assert.rejects(prepareGarment('cutout','Bottoms',null,prepared),/Reprocess/);
  await assert.rejects(prepareGarment('other','Tops',null,prepared),/Reprocess/);
});
test('a raised knee keeps both leg vectors and a lost knee never draws a flat atlas',()=>{
  const p=standing();
  p[23].x=.64;p[24].x=.36;
  p[25].y=.48;
  assert.ok(bottomAlignment(p).ready);
  const fit=liveFit(p,1000,750,pants,'M');
  assert.equal(fit.leftLeg[1],360);
  assert.ok(fit.rightLeg[3]>0);
  p[25]=null;
  assert.equal(liveFit(p,1000,750,pants,'M'),null);
});
test('wide trouser legs expand below the hip without moving the waist or joints',()=>{
  const p=standing(),normal=liveFit(p,1000,750,pants,'M');
  const wide=liveFit(p,1000,750,{...pants,geometry:{...pants.geometry,flare:1}},'M');
  assert.deepEqual(wide.center,normal.center);
  assert.deepEqual(wide.leftLeg,normal.leftLeg);
  assert.equal(wide.leftRadii[0],normal.leftRadii[0]);
  assert.ok(wide.leftRadii[3]>normal.leftRadii[3]*1.5);
  assert.ok(wide.rightRadii[3]>normal.rightRadii[3]*1.5);
});
test('switching between anatomical and screen ordering keeps hips apart',()=>{
  const history={},p=standing();
  trackBottom(p,history);
  const reversed=p.slice();
  for(const i of [23,25,27]) [reversed[i],reversed[i+1]]=[p[i+1],p[i]];
  assert.deepEqual(trackBottom(reversed,history)[23].x,p[24].x);
});
test('a confident collapsed hip pair still requires the photo mask fallback',()=>{
  const p=standing();
  assert.ok(visibleLowerPose(p));
  p[24].x=p[23].x+.01;
  assert.equal(visibleLowerPose(p),false);
});
test('waist is hip-relative for all sizes including headless poses',()=>{
  const p=standing();
  const first=liveFit(p,1000,750,pants,'M');
  assert.ok(first.center[1]>295 && first.center[1]<305);
  p.fill(null,0,23);
  assert.ok(bottomAlignment(p).ready);
  for(const size of ['XS','S','M','L','XL']){
    const f=liveFit(p,1000,750,pants,size);
    assert.deepEqual(f.center,first.center);
    assert.deepEqual(f.leftLeg,first.leftLeg);
    assert.deepEqual(f.rightLeg,first.rightLeg);
  }
});
test('bottom filter damps waist jitter, carries a missing ankle and releases a lost track',()=>{
  const p=standing(),history={},ys=[];
  for(let i=0;i<30;i++){
    p[23].y=p[24].y=.43+(i%2?.008:-.008);
    const tracked=trackBottom(p,history);
    poseReady(tracked,1000,750,'Bottoms',history);
    if(i>8)ys.push(liveFit(tracked,1000,750,pants,'M',history).center[1]);
  }
  assert.ok(history.locked);
  assert.ok(Math.max(...ys)-Math.min(...ys)<4);
  p[27].visibility=.05;
  p[25].x-=.06;
  assert.ok(trackBottom(p,history)[27].x<p[27].x-.02);
  for(let n=0;n<6;n++)poseReady(trackBottom(Array(33).fill(null),history),1000,750,'Bottoms',history);
  assert.equal(history.locked,false);
});
test('a cropped pelvis and separated legs support a still pose, a solid rectangle does not',()=>{
  const mask={width:200,height:300,data:new Uint8Array(200*300*4)};
  const fill=(a,b,y0,y1)=>{for(let y=y0;y<y1;y++)for(let x=a;x<b;x++)mask.data[4*(y*200+x)]=255};
  fill(44,156,0,276);
  assert.equal(legsFromMask(mask),null);
  for(let y=93;y<276;y++)mask.data.fill(0,4*(y*200+88),4*(y*200+112));
  const p=legsFromMask(mask);
  assert.ok(bottomAlignment(p).ready);
  assert.ok(p[27].y>p[25].y && p[25].y>p[23].y);
  assert.equal(lowerBodyPose(p,mask),p);
  const wrong=p.map(j=>j && {...j,y:j.y*.46,visibility:1});
  assert.ok(visibleLowerPose(wrong));
  const live=legsFromMask(mask,true);
  assert.ok(live[23].y<p[23].y);
  assert.ok(live[24].x-live[23].x>p[24].x-p[23].x);
  assert.deepEqual(lowerBodyPose(wrong,mask),live);
  assert.deepEqual(lowerBodyPose(null,mask),live);
  const bent=p.map(j=>j && {...j});
  bent[25].x=.05;
  assert.deepEqual(lowerBodyPose(bent,mask),live);
});
test('headless sideways lean shifts and tilts the belt, and brief holds require both legs',()=>{
  for(const direction of [-1,1]){
    const mask={width:200,height:300,data:new Uint8Array(200*300*4)};
    for(let y=0;y<276;y++){
      const dx=direction*Math.round(Math.max(0,70-y)*.27);
      for(let x=44+dx;x<156+dx;x++){
        if(y<120 || x<88 || x>=112)mask.data[4*(y*200+x)]=255;
      }
    }
    const points=lowerBodyPose(null,mask);
    const f=liveFit(points,200,300,pants,'M');
    assert.ok(direction*f.rotation[1]<-.14);
    assert.ok(direction*(f.center[0]-100)<-2);
    assert.ok(canHoldBottom(points,mask,240));
    assert.ok(!canHoldBottom(points,mask,351));
    mask.data.fill(0);
    assert.ok(!canHoldBottom(points,mask,240));
  }
});
test('measured torso width grows for a broad silhouette without resizing the print', () => {
  const p=pose(), base=fit(p);
  const coverage={width:200,height:150,data:new Uint8Array(200*150*4)};
  for(let y=0;y<150;y++) for(let x=57;x<143;x++) coverage.data[(200*y+x)*4]=255;
  const h={coverage};
  const measured=Array.from({length:10},()=>fit(p,h)).at(-1);
  assert.ok(measured.torsoWidths[0]>.70);
  assert.deepEqual(measured.extent,base.extent);
  assert.ok(measured.armWidths.every(Number.isFinite));
  for(let y=0;y<150;y++) for(let x=57;x<65;x++) coverage.data[(200*y+x)*4]=0;
  const offset=Array.from({length:10},()=>fit(p,h)).at(-1);
  assert.ok(offset.torsoWidths[0] > offset.torsoWidths[2]+.08);
  assert.deepEqual(offset.extent,base.extent);
});
test('switching sizes replaces both textures once and lowers the tee neckline', () => {
  const tee = {...item,texture:{width:280,height:320},sleeves:{},
    geometry:{...item.geometry,long_sleeves:false}};
  const uniforms = {garment:{},sleeves:{}};
  bindGarment(uniforms,tee);
  let disposed = 0;
  for (const slot of Object.values(uniforms)) slot.value.addEventListener('dispose',()=>disposed++);
  bindGarment(uniforms,item);
  assert.equal(disposed,2);
  assert.equal(uniforms.garment.value.image,item.texture);
  assert.equal(uniforms.sleeves.value.image,item.sleeves);
  const torso = uniforms.garment.value;
  bindGarment(uniforms,item);
  assert.equal(uniforms.garment.value,torso);
  assert.ok(liveFit(pose(),1000,750,tee,'M').center[1] > fit(pose()).center[1]);
});
test('low-confidence wrist beside the body retains length until it moves behind', () => {
  const p = pose(), h = {};
  p[15].visibility = .08;
  for(let i=0;i<80;i++) assert.ok(fit(p,h).leftArm[3] > 630);
  p[15].x = .51;
  p[15].z = .3;
  const arm = fit(p,h).leftArm;
  assert.deepEqual(arm.slice(0,2),arm.slice(2));
});
test('wait for a plausible stable pose after loss or hand-sized detections', () => {
  const p = pose(), h = {}, ready = () => poseReady(p,1000,750,'Tops',h);
  assert.deepEqual(Array.from({length:6},ready),[false,false,false,false,false,true]);
  p[0].y = -.1;
  assert.equal(ready(),false);
  p[0].y = .2;
  assert.deepEqual(Array.from({length:6},ready),[false,false,false,false,false,true]);
  p[11].x = .38;
  assert.equal(ready(),false);
});
test('the raised sleeve follows its own wrist through a bend', () => {
  const p = pose(), before = fit(p);
  p[13].y = .28;
  p[15].y = .08;
  const after = fit(p);
  assert.equal(after.leftArm[3],60);
  assert.deepEqual(after.rightArm,before.rightArm);
  assert.deepEqual(after.center,before.center);
});
test('a raised wrist with a low elbow bridges brief loss only inside the silhouette', () => {
  const p = pose();
  const coverage = {width:100,height:75,data:new Uint8Array(100*75*4).fill(255)};
  const history = {segmented:true,coverage};
  p[15].visibility = .36;
  p[15].y = .25;
  const raised = fit(p,history).leftArm;
  assert.equal(raised[3],187.5);
  p[15].visibility = .02;
  assert.deepEqual(fit(p,history).leftArm,raised);
  coverage.data.fill(0);
  const lost = fit(p,history).leftArm;
  assert.deepEqual(lost.slice(0,2),lost.slice(2));
});
test('hand protection follows visible fingers and resets on wrist occlusion', () => {
  const p = pose();
  for (const i of [17,19,21]) p[i] = {x:.7,y:.94,visibility:.9};
  const fingers = fit(p).palms;
  assert.ok(Math.abs(fingers[0]-300)<.001);
  assert.equal(fingers[1],705);
  p[15].z = .5;
  p[15].x = .51;
  const hidden = fit(p);
  assert.deepEqual(hidden.palms.slice(0,2),hidden.leftArm.slice(0,2));
});
test('crossed hands retain their own finger edges and reject outliers', () => {
  const p = pose();
  for (const [i,x] of [[15,.46],[16,.54],[17,.42],[19,.38],[18,.58],[20,.62],[21,.99]]) {
    p[i] = {x,y:.57,z:-.1,visibility:.99};
  }
  const result = fit(p);
  assert.deepEqual(result.leftFingers.map(Math.round),[580,427,620,427]);
  assert.deepEqual(result.rightFingers.map(Math.round),[420,427,380,427]);
  p[17].visibility = 0;
  const lost = fit(p);
  assert.deepEqual(lost.leftFingers,[...lost.leftArm.slice(2),...lost.leftArm.slice(2)]);
});
test('hidden wrists do not grow a forearm and a dropped elbow retains its sleeve', () => {
  const p = pose(), h = {};
  const initial = fit(p,h);
  p[15].visibility = .02;
  p[13].visibility = .05;
  for(let i=0;i<10;i++){
    const arm = fit(p,h).leftArm;
    assert.ok(arm[1] > initial.shoulders[1]);
    assert.deepEqual(arm.slice(0,2),arm.slice(2));
  }
});
test('a cross-body pose cannot collapse the shirt width in one frame', () => {
  const p = pose(), h = {};
  const old = fit(p,h);
  p[11].x = .6;
  p[12].x = .4;
  p[15].x = .44;
  assert.ok(fit(p,h).span > old.span*.97);
});
test('catalog variants reference matching single-garment textures', () => {
  const urls = new Set();
  for(const item of INVENTORY_ITEMS) for(const color of item.colors){
    assert.equal(new URL(color.image).pathname, '/catalog/'+item.id+'/'+color.hex.slice(1)+'.png');
    urls.add(color.image);
  }
  assert.equal(urls.size,30);
});
test('empty silhouette and off-centre couch do not start a track', () => {
  const p = pose(), h = {};
  const mask = { width: 32, height: 24, data: new Uint8Array(32*24*4) };
  const ready = () => poseReady(p,1000,750,'Tops',h,mask);
  for(let i=0;i<12;i++) assert.equal(ready(),false);
  mask.data.fill(255);
  for(const point of p.filter(Boolean)) point.x += .3;
  for(let i=0;i<12;i++) assert.equal(ready(),false);
  for(const point of p.filter(Boolean)) point.x -= .3;
  for(let i=0;i<6;i++) ready();
  assert.equal(h.locked,true);
  mask.data.fill(0);
  assert.equal(ready(),false);
});
