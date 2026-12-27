import { ImageSegmenter, HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmBinaryPath from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';

export async function loadParts({trackHands=true}={}) {
  const input = document.createElement('canvas');
  const context = input.getContext('2d');
  const create = delegate => ImageSegmenter.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
    baseOptions: { modelAssetPath: '/models/selfie_multiclass_256x256.tflite', delegate },
    runningMode: 'VIDEO', outputCategoryMask: true, outputConfidenceMasks: false,
  });
  const delegates = { body: 'GPU', hands: 'loading' };
  const model = await create('GPU').catch(() => create(delegates.body = 'CPU'));
  let hands, closed=false;
  const loadHands=delegate=>HandLandmarker.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
    baseOptions:{modelAssetPath:'/models/hand_landmarker.task',delegate},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.44,minTrackingConfidence:.46,
  });
  if (trackHands) loadHands('GPU').catch(()=>loadHands(delegates.hands='CPU')).then(detector=>{
    if(closed) detector.close();
    else { hands=detector; if(delegates.hands==='loading') delegates.hands='GPU'; }
  }).catch(err=>{ delegates.hands='off'; console.warn('Using pose hand fallback',err); });
  return {
    delegates,
    close: () => {closed=true;hands?.close();model.close();},
    hands() {
      if (!hands) return null;
      try { return hands.detectForVideo(input,performance.now()).landmarks; }
      catch(err) {
        console.warn('Using pose hand fallback',err);
        hands.close();
        hands=null;
        delegates.hands='off';
        return null;
      }
    },
    apply(frame, coverage, sample, useLabelsForMask=false) {
      const {width, height, data} = coverage;
      if (input.width !== width || input.height !== height) {
        input.width = width;
        input.height = height;
      }
      context.drawImage(frame, 0, 0, width, height);
      model.segmentForVideo(input, performance.now(), ({categoryMask}) => {
        if (categoryMask.width !== width || categoryMask.height !== height) throw Error('Mask size mismatch');
        const read = performance.now();
        const labels = categoryMask.getAsUint8Array();
        if(sample) sample.labels = performance.now()-read;
        // Keep Pose confidence in red. Green marks clothes, blue separates
        // hair/face from exposed skin. Consume the mask before WASM releases it.
        for (let i = 0; i < labels.length; i++) {
          const label = labels[i];
          if(useLabelsForMask)data[i*4]=label===0?0:255;
          data[i*4+1] = label === 4 ? 255 : 0;
          // Keep accessories distinct from background for items held in
          // front of the chest. Stay below the shader's skin threshold.
          data[i*4+2] = label === 1 || label === 3 ? 255 : label === 2 ? 128 : label === 5 ? 32 : 0;
        }
      });
    },
  };
}
