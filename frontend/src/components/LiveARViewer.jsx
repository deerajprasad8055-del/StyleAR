import React, { useRef, useEffect, useState, Suspense } from 'react';
import Webcam from 'react-webcam';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { loadPose, poseAsset } from '../poseAssets';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.warn("Failed to load 3D model (might still be generating):", error);
  }

  render() {
    if (this.state.hasError) {
      return null; // Render nothing if the model fails to load
    }
    return this.props.children;
  }
}

const GarmentModel = ({ url, poseLandmarks, isReady, category = 'Tops', scaleMultiplier = 1.0, size = 'M' }) => {
  const { scene } = useGLTF(url,false,false);
  const meshRef = useRef();
  const { viewport } = useThree();
  const isBottom = category === 'Bottoms';

  // Center and measure the 3D model geometry inside a normalized group
  const { centeredScene, meshSize } = React.useMemo(() => {
    const clone = scene.clone();
    const box = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    // Offset so local (0, 0, 0) is precisely at the geometric center of the garment
    clone.position.sub(center);
    return { centeredScene: clone, meshSize: size };
  }, [scene]);

  useFrame(() => {
    if (poseLandmarks && meshRef.current && isReady) {
      const leftShoulder = poseLandmarks[11];
      const rightShoulder = poseLandmarks[12];
      const leftHip = poseLandmarks[23];
      const rightHip = poseLandmarks[24];

      const leftKnee = poseLandmarks[25];
      const rightKnee = poseLandmarks[26];
      const leftAnkle = poseLandmarks[27];
      const rightAnkle = poseLandmarks[28];

      if (isBottom) {
        // --- BOTTOMS: HIP & LOWER BODY ANCHORING ---
        if (leftHip && rightHip && (leftHip.visibility || 1) > 0.20 && (rightHip.visibility || 1) > 0.20) {
          const hipCenterX = (leftHip.x + rightHip.x) / 2;
          const hipCenterY = (leftHip.y + rightHip.y) / 2;
          const dx = leftHip.x - rightHip.x;
          const dy = leftHip.y - rightHip.y;
          const dz = (leftHip.z || 0) - (rightHip.z || 0);
          const hipDist = Math.sqrt(dx * dx + dy * dy);

          // Measure shoulder span if available for proportional body sizing
          let shoulderDist = null;
          if (leftShoulder && rightShoulder && (leftShoulder.visibility || 1) > 0.2 && (rightShoulder.visibility || 1) > 0.2) {
            const sdx = leftShoulder.x - rightShoulder.x;
            const sdy = leftShoulder.y - rightShoulder.y;
            shoulderDist = Math.sqrt(sdx * sdx + sdy * sdy);
          }

          // Natural waistband sits ~32% above the hip joints towards the waist/navel
          let waistCenterY = hipCenterY;
          if (leftShoulder && rightShoulder && (leftShoulder.visibility || 1) > 0.2) {
            const shoulderCenterY = (leftShoulder.y + rightShoulder.y) / 2;
            waistCenterY = hipCenterY - ((hipCenterY - shoulderCenterY) * 0.32);
          } else {
            waistCenterY = hipCenterY - 0.08;
          }

          // Compute leg length from waist down to ankles or knees
          let legSpanY = 0;
          if (leftAnkle && rightAnkle && (leftAnkle.visibility || 1) > 0.2 && (rightAnkle.visibility || 1) > 0.2) {
            const ankleCenterY = (leftAnkle.y + rightAnkle.y) / 2;
            legSpanY = Math.max(0.35, ankleCenterY - waistCenterY);
          } else if (leftKnee && rightKnee && (leftKnee.visibility || 1) > 0.2 && (rightKnee.visibility || 1) > 0.2) {
            const kneeCenterY = (leftKnee.y + rightKnee.y) / 2;
            legSpanY = Math.max(0.35, (kneeCenterY - waistCenterY) * 1.95);
          } else {
            legSpanY = Math.max(0.40, hipDist * 4.5);
          }

          const viewportX = -((hipCenterX - 0.5) * viewport.width);
          // In Three.js, Y increases upwards. MediaPipe Y increases downwards (0 at top, 1 at bottom).
          const waistViewportY = -((waistCenterY - 0.5) * viewport.height);

          // MediaPipe hip landmarks (23 & 24) are internal pelvis markers. Real outer hip width with clothing
          // matches ~2.45x hip joint distance or ~1.15x shoulder width.
          const hipSpanNorm = Math.max(
            hipDist * 2.45,
            shoulderDist ? shoulderDist * 1.15 : 0
          );
          const targetWidthInViewport = Math.max(0.8, hipSpanNorm * viewport.width);
          const targetHeightInViewport = Math.max(1.2, legSpanY * viewport.height * 1.06);

          const baseWidth = meshSize.x > 0.001 ? meshSize.x : 1.0;
          const baseHeight = meshSize.y > 0.001 ? meshSize.y : 1.0;

          // Unified Size Factor (XS=0.88, S=0.94, M=1.00, L=1.07, XL=1.15)
          const SIZE_FACTORS = { 'XS': 0.88, 'S': 0.94, 'M': 1.00, 'L': 1.07, 'XL': 1.15 };
          const activeSizeMult = (SIZE_FACTORS[size] || 1.0) * (scaleMultiplier || 1.0);

          const scaleByWidth = targetWidthInViewport / baseWidth;
          const scaleByHeight = targetHeightInViewport / baseHeight;
          // Scale to fit both lower body width and length naturally with size multiplier
          const scaleFactor = Math.max(scaleByWidth, scaleByHeight * 0.96) * (SIZE_FACTORS[size] || 1.0);

          const modelHeight = baseHeight * scaleFactor;
          // In centered group, mesh center is at 0. Top waistband is at +modelHeight * 0.50.
          // Align the waistband precisely to the user's natural waistline.
          const targetViewportY = waistViewportY - (modelHeight * 0.49);

          const targetYaw = Math.abs(dx) > 0.01 ? Math.atan2(dz, Math.abs(dx)) : 0;
          const targetRoll = Math.abs(dx) > 0.01 ? Math.atan2(dy, dx) : 0;

          // Damp and clamp rotations to prevent flipping sideways or tilting crookedly
          const clampedYaw = Math.max(-0.16, Math.min(0.16, targetYaw * 0.35));
          const clampedRoll = Math.max(-0.10, Math.min(0.10, targetRoll * 0.45));
          const snugZ = -0.15; // snug fit against body surface

          const LERP_FACTOR = 0.24;
          meshRef.current.position.lerp(new THREE.Vector3(viewportX, targetViewportY, snugZ), LERP_FACTOR);
          meshRef.current.scale.lerp(new THREE.Vector3(scaleFactor, scaleFactor, scaleFactor), LERP_FACTOR);
          meshRef.current.rotation.y += (clampedYaw - meshRef.current.rotation.y) * LERP_FACTOR;
          meshRef.current.rotation.z += (-clampedRoll - meshRef.current.rotation.z) * LERP_FACTOR;
        }
      } else {
        // --- TOPS / DRESSES: SHOULDER ANCHORING ---
        if (leftShoulder && rightShoulder && (leftShoulder.visibility || 1) > 0.30 && (rightShoulder.visibility || 1) > 0.30) {
          const shoulderCenterX = (leftShoulder.x + rightShoulder.x) / 2;
          const shoulderCenterY = (leftShoulder.y + rightShoulder.y) / 2;

          const dx = leftShoulder.x - rightShoulder.x;
          const dy = leftShoulder.y - rightShoulder.y;
          const dz = (leftShoulder.z || 0) - (rightShoulder.z || 0);
          const shoulderDist = Math.sqrt(dx * dx + dy * dy);

          const viewportX = -((shoulderCenterX - 0.5) * viewport.width);
          const shoulderViewportY = -((shoulderCenterY - 0.5) * viewport.height);

          const isDress = category === 'Dresses';
          const baseWidth = meshSize.x > 0.001 ? meshSize.x : 1.0;
          const baseHeight = meshSize.y > 0.001 ? meshSize.y : 1.0;
          const meshAspect = baseWidth / baseHeight;

          // Unified Size Factor (XS=0.88, S=0.94, M=1.00, L=1.07, XL=1.15)
          const SIZE_FACTORS = { 'XS': 0.88, 'S': 0.94, 'M': 1.00, 'L': 1.07, 'XL': 1.15 };
          const activeSizeMult = (SIZE_FACTORS[size] || 1.0) * (scaleMultiplier || 1.0);

          // Anatomical torso coverage:
          let torsoMultiplier = 1.25;
          if (isDress) {
            torsoMultiplier = 1.35;
          } else if (meshAspect >= 1.20) {
            // Garment with long spread arms/sleeves
            torsoMultiplier = 1.80;
          } else if (meshAspect >= 0.80) {
            // Standard short-sleeve tee or tailored shirt
            torsoMultiplier = 1.25;
          } else {
            // Slim / sleeveless / tank top (calibrated to chest width)
            torsoMultiplier = 1.05;
          }

          // Apply selected unified size scale synchronously (XS to XL)
          const targetWidthInViewport = Math.max(0.38, shoulderDist * viewport.width * torsoMultiplier * activeSizeMult);
          let scaleFactor = targetWidthInViewport / baseWidth;

          // For dresses, also respect length down to knees if tracked
          if (isDress && leftKnee && rightKnee && (leftKnee.visibility || 1) > 0.25) {
            const kneeCenterY = (leftKnee.y + rightKnee.y) / 2;
            const kneeViewportY = -((kneeCenterY - 0.5) * viewport.height);
            const targetDressHeight = Math.abs(shoulderViewportY - kneeViewportY) * 1.08;
            const lengthScale = targetDressHeight / baseHeight;
            scaleFactor = Math.max(scaleFactor, lengthScale * 0.95);
          }

          const modelHeight = baseHeight * scaleFactor;
          // Align shoulder seams / straps directly over shoulder joints;
          // Pulls tank tops and tees down to rest on the body rather than floating in air.
          const topAnchorFraction = isDress ? 0.30 : (meshAspect < 0.75 ? 0.42 : 0.38);
          const targetViewportY = shoulderViewportY - (modelHeight * topAnchorFraction);

          const targetYaw = Math.abs(dx) > 0.01 ? Math.atan2(dz, Math.abs(dx)) : 0;
          const targetRoll = Math.abs(dx) > 0.01 ? Math.atan2(dy, dx) : 0;

          // Damp and clamp rotations to avoid wild tilt and flipping
          const clampedYaw = Math.max(-0.16, Math.min(0.16, targetYaw * 0.35));
          const clampedRoll = Math.max(-0.10, Math.min(0.10, targetRoll * 0.45));
          const snugZ = -0.15; // snug fit against body surface

          const LERP_FACTOR = 0.24;
          meshRef.current.position.lerp(new THREE.Vector3(viewportX, targetViewportY, snugZ), LERP_FACTOR);
          meshRef.current.scale.lerp(new THREE.Vector3(scaleFactor, scaleFactor, scaleFactor), LERP_FACTOR);
          meshRef.current.rotation.y += (clampedYaw - meshRef.current.rotation.y) * LERP_FACTOR;
          meshRef.current.rotation.z += (-clampedRoll - meshRef.current.rotation.z) * LERP_FACTOR;
        }
      }
    }
  });

  return (
    <group ref={meshRef} visible={isReady}>
      <primitive object={centeredScene} />
    </group>
  );
};

const LiveARViewer = ({ garmentMeshUrl, category = 'Tops', scaleMultiplier = 1.0, size = 'M' }) => {
  const webcamRef = useRef(null);
  const [poseLandmarks, setPoseLandmarks] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [trackingError,setTrackingError]=useState('');
  const [meshUrl,setMeshUrl]=useState(null);
  const [retry,setRetry]=useState(0);
  const [timedOut,setTimedOut]=useState(false);
  const meshExists=meshUrl===garmentMeshUrl;

  useEffect(()=>{
    setMeshUrl(null);
    setTimedOut(false);
    if (!garmentMeshUrl) return;
    const controller=new AbortController();
    let timer;
    const deadline=setTimeout(()=>{
      controller.abort();
      clearTimeout(timer);
      setTimedOut(true);
    },60000);
    const checkMesh=async()=>{
      try {
        const response=await fetch(garmentMeshUrl,{method:'HEAD',signal:controller.signal,cache:'no-store'});
        if (response.ok && !controller.signal.aborted) {
          clearTimeout(deadline);
          setMeshUrl(garmentMeshUrl);
          return;
        }
      } catch {
        // The local API may be restarting during generation.
      }
      if (!controller.signal.aborted) timer=setTimeout(checkMesh,1000);
    };
    checkMesh();
    return ()=>{
      clearTimeout(deadline);
      clearTimeout(timer);
      controller.abort();
    };
  },[garmentMeshUrl,retry]);

  useEffect(() => {

    let pose = null;
    let isActive = true;
    let rafId = null;

    const initAR = async () => {
      await loadPose();
      if (!isActive) return;
      pose = new window.Pose({ locateFile: poseAsset });

      pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      const processVideo = async () => {
        if (!isActive || !pose) return;
        if (webcamRef.current && webcamRef.current.video && webcamRef.current.video.readyState >= 2) {
          try {
            await pose.send({ image: webcamRef.current.video });
          } catch (e) {
            if(isActive) {
              setIsReady(false);
              setTrackingError('Body tracking stopped. Reload to retry.');
            }
            return;
          }
        }
        if (isActive) {
          rafId = requestAnimationFrame(processVideo);
        }
      };

      pose.onResults((results) => {
        if (!isActive) return;
        if (results.poseLandmarks) {
          setPoseLandmarks(results.poseLandmarks);
          setIsReady(true);
        } else {
          setPoseLandmarks(null);
          setIsReady(false);
        }
      });

      // Start the video processing loop
      processVideo();

    };

    initAR().catch(()=>{if(isActive) setTrackingError('Local body tracker unavailable. Reload to retry.');});

    return () => {
      isActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      if (pose) {
        pose.close();
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[400px] flex items-center justify-center bg-black rounded-2xl overflow-hidden">
      <Webcam
        ref={webcamRef}
        className="absolute inset-0 w-full h-full object-cover z-0"
        onUserMediaError={()=>setTrackingError('Camera unavailable. Check camera access and reload.')}
        mirrored={true}
        videoConstraints={{ facingMode: "user" }}
      />
      
      <div className="absolute inset-0 w-full h-full z-10 pointer-events-none">
        <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
          <ambientLight intensity={1.5} />
          <directionalLight position={[10, 10, 10]} intensity={2} />
          <hemisphereLight intensity={0.6} groundColor="#81786e" />
          {garmentMeshUrl && meshExists && (
            <ErrorBoundary>
              <Suspense fallback={null}>
                <GarmentModel 
                  url={garmentMeshUrl} 
                  poseLandmarks={poseLandmarks} 
                  isReady={isReady} 
                  category={category} 
                  scaleMultiplier={scaleMultiplier} 
                  size={size} 
                />
              </Suspense>
            </ErrorBoundary>
          )}
        </Canvas>
      </div>

      {timedOut && garmentMeshUrl && (
        <button className="absolute bottom-4 left-4 z-30 rounded bg-slate-900 p-3 text-white" onClick={()=>setRetry(n=>n+1)}>
          Model unavailable. Retry
        </button>
      )}
      {!timedOut && !meshExists && garmentMeshUrl && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/40 backdrop-blur-sm pointer-events-none">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4 shadow-[0_0_15px_rgba(59,130,246,0.5)]"></div>
          <p className="text-white font-bold tracking-wide drop-shadow-md">Assembling 3D AR Model...</p>
          <p className="text-blue-300 text-xs mt-1 drop-shadow-md">Calibrating 3D drape to body landmarks...</p>
        </div>
      )}

      {!isReady && trackingError && <div className="absolute inset-x-0 top-0 z-30 bg-slate-900 text-white p-3">{trackingError}</div>}
      {!isReady && !trackingError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/20 z-20 text-white font-bold">
           <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
           Keep your shoulders and hips in view
        </div>
      )}
    </div>
  );
};

export default LiveARViewer;
