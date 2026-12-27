const poseAssets = import.meta.glob('../node_modules/@mediapipe/pose/*.{js,wasm,data,tflite,binarypb}', {
  eager: true, query: '?url&no-inline', import: 'default',
});
export const poseAsset = file => poseAssets['../node_modules/@mediapipe/pose/' + file];

let pending;
export function loadPose() {
  if (window.Pose) return Promise.resolve();
  if (!pending) pending=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=poseAsset('pose.js');
    script.onload=resolve;
    script.onerror=()=>{
      script.remove();
      pending=null;
      reject(new Error('Local pose runtime unavailable'));
    };
    document.head.appendChild(script);
  });
  return pending;
}
