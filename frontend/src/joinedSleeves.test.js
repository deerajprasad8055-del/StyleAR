import test from 'node:test';
import assert from 'node:assert/strict';
import {joinedSleeves} from './joinedSleeves.js';
import {prepareGarment,sleeveAtlas} from './liveFit.js';

// The silhouette has a single wide run at chest height. Only the shading
// and, optionally, one small gap near a cuff distinguish arms from torso.
function shirt({shade=58,folds=true,gap=false,end=94}={}){
  const width=200,height=240,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const seam=Math.min(Math.abs(x-36),Math.abs(x-158));
    if(y<Math.abs(x-100)*.33 || (y>=height*end/100 && (x<36 || x>158)))continue;
    if(gap && x>=158 && x<165 && y>height*.65)continue;
    const v=folds && seam<3 ? shade*.4 : shade;
    data.set([v,v,v,255],4*(y*width+x));
  }
  return {data,width,height};
}
const broad={model_worn:true,armpit_l:[3,130],armpit_r:[197,130],collar:[100,41],
  long_sleeves:false,sleeve_end:null};

test('joined sleeves use bilateral folds across colors and partially separated cuffs',()=>{
  for(const options of [{shade:31},{shade:215,gap:true,end:85},{shade:118,end:98}]){
    const g=joinedSleeves(shirt(options),broad);
    assert.equal(g.long_sleeves,true);
    assert.ok(Math.abs(g.armpit_l[0]-36)<4 && Math.abs(g.armpit_r[0]-158)<4);
    assert.ok(Math.abs(g.sleeve_end-(options.end??94)/100)<.04);
    assert.ok(g.seam_y>0 && g.seam_y<30);
  }
});

test('leave flat lays, known panels, short sleeves and weak evidence alone',()=>{
  for(const flags of [{model_worn:false},{sleeveless:true},{singleShoulder:{}},
    {longTop:true},{armpit_l:[32,120],armpit_r:[168,120]}])
    assert.equal(joinedSleeves(shirt(),{...broad,...flags}),null);
  assert.equal(joinedSleeves(shirt({end:47}),broad),null);
  assert.equal(joinedSleeves(shirt({folds:false,gap:true}),broad),null);
});

test('manual Long rebuilds an unusably wide panel for prepared uploads',async t=>{
  const sample=shirt({folds:false});
  assert.equal(sleeveAtlas(sample,broad),null);
  const before={Image:globalThis.Image,document:globalThis.document};
  t.after(()=>{for(const [k,v] of Object.entries(before)){
    if(v===undefined)delete globalThis[k];else globalThis[k]=v;
  }});
  globalThis.Image=class {width=sample.width;height=sample.height;async decode(){}};
  const sides=new Set();
  globalThis.document={createElement:()=>({getContext:()=>({
    getImageData:()=>sample,drawImage:(_,x,y,w,h,dx)=>{if(w)sides.add(dx);}
  })})};
  const prepared={image:'test',category:'Tops',geometry:{...broad,long_sleeves:true,forceLong:true}};
  const item=await prepareGarment('test','Tops',undefined,prepared);
  assert.ok(item.sleeves);
  assert.equal(sides.size,2);
  assert.ok(item.geometry.armpit_r[0]-item.geometry.armpit_l[0]<150);
  assert.equal(prepared.geometry.armpit_l[0],3);
});
