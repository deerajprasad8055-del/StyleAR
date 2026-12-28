import {bottomAlignment,trackBottom,lowerBodyPose,canHoldBottom} from '../bottomFit';
import { createOverlay, liveFit, poseReady, prepareGarment } from '../liveFit';
import {fitOutfitBottom,outfitAlignment} from '../outfit';
import AiPhoto from './AiPhoto';
import { drawHands } from '../handMatte';
import { newCheck, countFit } from '../motionCheck';
import { closeShoulderGaps } from '../shoulderMask';
import { loadPose, poseAsset } from '../poseAssets';
import React, { useRef, useEffect, useState } from 'react';
import { Camera, AlertCircle, Lock, Sparkles } from 'lucide-react';

const motionSteps = [
  'Step back · arms down', 'Stretch both arms sideways', 'Bend elbows · palms forward',
  'Hold both wrists above your head', 'Cross wrists in an X over your chest', 'Hands behind your back', 'Lower arms',
];

const SmartMirrorWebcam = ({ 
  onPoseResults, 
  captureTrigger, 
  onCapture, 
  isReady, 
  category = 'Tops',
  garmentImage,
  preparedGarment,
  bottom=null,
  garmentName = 'Garment',
  selectedSize = 'M',
  onTryOnTrigger,
  onAlignmentChange,
  onOverlayFrame,
  loading: parentLoading = false
}) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const offscreenCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const poseInstanceRef = useRef(null);
  const latestLandmarks = useRef(null);
  const isPoseProcessingRef = useRef(false);

  const overlayCanvas = useRef(null);
  const frameObserver = useRef(onOverlayFrame);
  useEffect(()=>{frameObserver.current=onOverlayFrame;},[onOverlayFrame]);
  const overlay = useRef(null);
  const garment = useRef(null);
  const liveEnabled = useRef(true);
  const sizeRef = useRef(selectedSize);
  const lastPoseTime = useRef(0);
  const lowerCrop = useRef(null);
  const debug = useRef(0);
  const [layer,setLayer] = useState(0);
  const checkRef = useRef(null);
  const [report,setReport] = useState(null);
  const [motionStart,setMotionStart] = useState(null);
  const [elapsed,setElapsed] = useState(0);
  const finishCheck = () => {
    if (checkRef.current) setReport({...checkRef.current});
    checkRef.current = null;
    setMotionStart(null);
  };
  useEffect(()=>{
    if (motionStart === null) return;
    const timer = setInterval(()=>{
      const seconds = Math.floor((performance.now()-motionStart)/1000);
      if (seconds >= motionSteps.length*8) finishCheck();
      else setElapsed(seconds);
    },250);
    return ()=>clearInterval(timer);
  },[motionStart]);
  const profile = useRef({rows:[], updated:0});
  const [metrics,setMetrics] = useState('');
  const timing = useRef({sent:0, start:0, count:0, total:0});
  const [poseRate,setPoseRate] = useState('');
  const pendingFrame = useRef(null);
  const matchedFrame = useRef(null);
  const frameTime = useRef(-1);
  const bodyMask = useRef(null);
  const handMask = useRef(null);
  const [handCount,setHandCount]=useState(null);
  const fitHistory = useRef({});
  const lastRender = useRef(null);
  const [live, setLive] = useState(true);
  const [tracking, setTracking] = useState(false);
  const trackingMode = useRef(false);
  const [partsActive, setPartsActive] = useState(false);
  const segmenter = useRef(null);
  const [partsError, setPartsError] = useState('');
  const [poseStatus, setPoseStatus] = useState('Loading tracker');
  const [garmentStatus, setGarmentStatus] = useState('Preparing garment');
  const outfit=useRef(null);
  const [pairStatus,setPairStatus]=useState('');
  const pairImage=bottom?.image, pairPrepared=bottom?.prepared;
  useEffect(()=>{
    lastRender.current=null;
    if(!pairImage || category!=='Tops'){
      setPairStatus('');
      return;
    }
    const controller=new AbortController();
    const layer={history:{},size:bottom.size || 'M'};
    outfit.current=layer;
    setPairStatus('Preparing bottom');
    prepareGarment(pairImage,'Bottoms',controller.signal,pairPrepared).then(item=>{
      if(controller.signal.aborted)return;
      layer.canvas=document.createElement('canvas');
      layer.renderer=createOverlay(layer.canvas);
      layer.item=item;
      lastRender.current=null;
      setPairStatus('Show hips and knees');
    }).catch(()=>{
      if(!controller.signal.aborted)setPairStatus('Bottom unavailable');
    });
    return ()=>{
      controller.abort();
      layer.renderer?.dispose(true);
      outfit.current=null;
      lastRender.current=null;
    };
  },[pairImage,pairPrepared,category]);
  useEffect(()=>{
    if(outfit.current)outfit.current.size=bottom?.size || 'M';
    lastRender.current=null;
  },[bottom?.size]);

  useEffect(() => {
    checkRef.current = null;
    setReport(null);
    setMotionStart(null);
    liveEnabled.current = live;
    sizeRef.current = selectedSize;
    lastRender.current = null;
  }, [live, selectedSize, garmentImage, category]);

  useEffect(() => {
    const controller = new AbortController();
    garment.current = null;
    fitHistory.current = {};
    setGarmentStatus('Preparing garment');
    prepareGarment(garmentImage, category, controller.signal, preparedGarment).then(item => {
      if (controller.signal.aborted) return;
      overlay.current ??= createOverlay(overlayCanvas.current);
      garment.current = {...item,prepared:preparedGarment};
      lastRender.current = null;
      setGarmentStatus('Waiting for pose');
    }).catch(err => {
      if (!controller.signal.aborted) {
        console.warn('Live preview unavailable', err);
        setGarmentStatus('Preview unavailable · ' + err.message);
      }
    });
    return () => controller.abort();
  }, [garmentImage, category, preparedGarment]);

  useEffect(() => () => {
    overlay.current?.dispose();
    overlay.current = null;
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [personInSectionState, setPersonInSectionState] = useState(false);
  const personInSectionRef = useRef(false);
  const [guidanceTip, setGuidanceTip] = useState('Stand inside the dotted body silhouette');
  const guidanceTipRef = useRef('Stand inside the dotted body silhouette');

  // Keep callback refs in sync to avoid stale closures in event loops
  const onPoseResultsRef = useRef(onPoseResults);
  const onCaptureRef = useRef(onCapture);
  const isReadyRef = useRef(isReady);
  const categoryRef = useRef(category);
  const onAlignmentChangeRef = useRef(onAlignmentChange);

  useEffect(() => {
    onPoseResultsRef.current = onPoseResults;
    onCaptureRef.current = onCapture;
    isReadyRef.current = isReady;
    categoryRef.current = category;
    onAlignmentChangeRef.current = onAlignmentChange;
  }, [onPoseResults, onCapture, isReady, category, onAlignmentChange]);

  // ─── Capture frame on trigger ───
  useEffect(() => {
    if (captureTrigger > 0) {
      captureSnapshot();
    }
  }, [captureTrigger]);

  const captureSnapshot = () => {
    const video = videoRef.current;
    const offCanvas = offscreenCanvasRef.current;
    if (!video || !offCanvas || video.readyState < 2) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    offCanvas.width = vw;
    offCanvas.height = vh;

    const ctx = offCanvas.getContext('2d');
    // Mirror the capture image so it matches what the user sees in the screen!
    ctx.save();
    ctx.translate(vw, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(latestLandmarks.current && matchedFrame.current || video, 0, 0, vw, vh);
    ctx.restore();

    const dataUrl = offCanvas.toDataURL('image/png');
    // Preserve matched camera-space landmarks and coverage for cropped captures.
    const state=fitHistory.current;
    const lower=categoryRef.current==='Bottoms' && latestLandmarks.current && state.ready &&
      state.coverage && performance.now()-lastPoseTime.current<450
      ? {points:latestLandmarks.current.map(p=>p && {...p}),coverage:state.coverage,segmented:state.segmented}
      : null;
    onCaptureRef.current?.(dataUrl,lower);
  };

  // ─── Dynamic script loader ───


  // ─── Draw Anchors Helper ───
  const drawAnchors = (ctx, anchors, color, isAligned) => {
    anchors.forEach((a) => {
      ctx.beginPath();
      ctx.arc(a.x, a.y, isAligned ? 7 : 5, 0, 2 * Math.PI);
      ctx.fillStyle = isAligned ? '#22c55e' : color;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(a.x, a.y, isAligned ? 13 : 9, 0, 2 * Math.PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  };

  // ─── Draw Detailed Anatomical Dotted Silhouette Section ───
  const drawDottedSilhouette = (ctx, vw, vh, cat, isAligned, hasPerson, reason) => {
    const cx = vw / 2;
    const cy = vh / 2;

    const strokeColor = isAligned
      ? '#22c55e' // Vibrant Neon Green
      : hasPerson
      ? '#f59e0b' // Warning Amber
      : '#38bdf8'; // High-Tech Electric Cyan

    const glowColor = isAligned
      ? 'rgba(34, 197, 94, 0.28)'
      : hasPerson
      ? 'rgba(245, 158, 11, 0.20)'
      : 'rgba(56, 189, 248, 0.20)';

    const fillColor = isAligned
      ? 'rgba(34, 197, 94, 0.08)'
      : 'rgba(15, 23, 42, 0.25)';

    ctx.save();
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = isAligned ? 0 : -performance.now() / 60; // Subtle motion when scanning
    ctx.strokeStyle = strokeColor;
    ctx.shadowColor = strokeColor;
    ctx.shadowBlur = isAligned ? 16 : 8;

    if (cat === 'Bottoms') {
      // ─────────────────────────────────────────────────────────────
      // BOTTOMS: LOWER BODY DOTTED SILHOUETTE
      // ─────────────────────────────────────────────────────────────
      const waistY = cy - vh * 0.18;
      const hipY = cy - vh * 0.04;
      const crotchY = cy + vh * 0.08;
      const kneeY = cy + vh * 0.24;
      const ankleY = cy + vh * 0.42;

      const waistW = vw * 0.28;
      const hipW = vw * 0.34;

      // Waistband marker
      ctx.beginPath();
      ctx.moveTo(cx - waistW / 2, waistY);
      ctx.lineTo(cx + waistW / 2, waistY);
      ctx.stroke();

      // Full legs contour
      ctx.beginPath();
      ctx.moveTo(cx - waistW / 2, waistY);
      // Left outer hip curve
      ctx.bezierCurveTo(cx - hipW / 2, waistY + 20, cx - hipW / 2, hipY, cx - hipW / 2, hipY);
      ctx.lineTo(cx - vw * 0.14, kneeY);
      ctx.lineTo(cx - vw * 0.13, ankleY);
      ctx.lineTo(cx - vw * 0.05, ankleY);
      // Inseam up to crotch
      ctx.lineTo(cx - vw * 0.02, crotchY);
      ctx.lineTo(cx, crotchY - 10);
      ctx.lineTo(cx + vw * 0.02, crotchY);
      // Right inseam down
      ctx.lineTo(cx + vw * 0.05, ankleY);
      ctx.lineTo(cx + vw * 0.13, ankleY);
      ctx.lineTo(cx + vw * 0.14, kneeY);
      // Right hip
      ctx.bezierCurveTo(cx + hipW / 2, hipY, cx + hipW / 2, waistY + 20, cx + waistW / 2, waistY);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = fillColor;
      ctx.fill();

      // Anchors
      const anchors = [
        { x: cx - waistW / 2 + 10, y: waistY },
        { x: cx + waistW / 2 - 10, y: waistY },
        { x: cx - hipW / 2 + 15, y: hipY },
        { x: cx + hipW / 2 - 15, y: hipY },
        { x: cx - vw * 0.09, y: kneeY },
        { x: cx + vw * 0.09, y: kneeY },
      ];
      drawAnchors(ctx, anchors, strokeColor, isAligned);

    } else if (cat === 'Dresses') {
      // ─────────────────────────────────────────────────────────────
      // DRESSES: FULL BODY DOTTED SILHOUETTE
      // ─────────────────────────────────────────────────────────────
      const headY = cy - vh * 0.32;
      const headRx = vw * 0.065;
      const headRy = vh * 0.095;
      const neckY = headY + headRy;
      const shoulderY = cy - vh * 0.16;
      const shoulderW = vw * 0.32;
      const bustY = cy - vh * 0.08;
      const waistY = cy + vh * 0.02;
      const waistW = vw * 0.22;
      const hemY = cy + vh * 0.38;
      const hemW = vw * 0.44;

      // Head oval
      ctx.beginPath();
      ctx.ellipse(cx, headY, headRx, headRy, 0, 0, 2 * Math.PI);
      ctx.stroke();

      // Full dress body
      ctx.beginPath();
      ctx.moveTo(cx - vw * 0.03, neckY);
      ctx.bezierCurveTo(cx - vw * 0.07, shoulderY - 10, cx - shoulderW / 2 + 15, shoulderY, cx - shoulderW / 2, shoulderY);
      ctx.lineTo(cx - vw * 0.13, bustY);
      ctx.lineTo(cx - waistW / 2, waistY);
      ctx.bezierCurveTo(cx - waistW / 2 - 20, waistY + 40, cx - hemW / 2 + 20, hemY - 20, cx - hemW / 2, hemY);
      ctx.quadraticCurveTo(cx, hemY + 15, cx + hemW / 2, hemY);
      ctx.bezierCurveTo(cx + hemW / 2 - 20, hemY - 20, cx + waistW / 2 + 20, waistY + 40, cx + waistW / 2, waistY);
      ctx.lineTo(cx + vw * 0.13, bustY);
      ctx.lineTo(cx + shoulderW / 2, shoulderY);
      ctx.bezierCurveTo(cx + shoulderW / 2 - 15, shoulderY, cx + vw * 0.07, shoulderY - 10, cx + vw * 0.03, neckY);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = fillColor;
      ctx.fill();

      const anchors = [
        { x: cx - shoulderW / 2, y: shoulderY },
        { x: cx + shoulderW / 2, y: shoulderY },
        { x: cx - waistW / 2, y: waistY },
        { x: cx + waistW / 2, y: waistY },
        { x: cx, y: hemY },
      ];
      drawAnchors(ctx, anchors, strokeColor, isAligned);

    } else {
      // ─────────────────────────────────────────────────────────────
      // TOPS: ANATOMICAL UPPER BODY DOTTED SILHOUETTE
      // ─────────────────────────────────────────────────────────────
      const headY = cy - vh * 0.23;
      const headRx = vw * 0.075;
      const headRy = vh * 0.115;
      const neckY = headY + headRy - 4;
      const shoulderY = cy - vh * 0.03;
      const shoulderW = vw * 0.35;
      const armpitY = cy + vh * 0.10;
      const sleeveBottomY = cy + vh * 0.16;
      const waistY = cy + vh * 0.35;
      const waistW = vw * 0.25;

      // 1. Head Oval
      ctx.beginPath();
      ctx.ellipse(cx, headY, headRx, headRy, 0, 0, 2 * Math.PI);
      ctx.stroke();

      // Facial crosshair
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, headY - headRy + 10);
      ctx.lineTo(cx, headY + headRy - 10);
      ctx.moveTo(cx - headRx + 8, headY - 5);
      ctx.lineTo(cx + headRx - 8, headY - 5);
      ctx.stroke();
      ctx.restore();

      // 2. Torso, Collar & Sleeves
      ctx.beginPath();
      ctx.moveTo(cx - vw * 0.04, neckY);
      // Collar notch
      ctx.quadraticCurveTo(cx, neckY + 18, cx + vw * 0.04, neckY);
      // Right shoulder slope
      ctx.bezierCurveTo(cx + vw * 0.09, shoulderY - 12, cx + shoulderW / 2 - 15, shoulderY - 2, cx + shoulderW / 2, shoulderY);
      // Right sleeve outer
      ctx.lineTo(cx + vw * 0.22, sleeveBottomY);
      // Right sleeve cuff
      ctx.lineTo(cx + vw * 0.14, sleeveBottomY + 5);
      // Right armpit
      ctx.lineTo(cx + vw * 0.13, armpitY);
      // Right ribcage & waist
      ctx.bezierCurveTo(cx + vw * 0.13, armpitY + 30, cx + waistW / 2 + 8, waistY - 25, cx + waistW / 2, waistY);
      // Bottom hem
      ctx.quadraticCurveTo(cx, waistY + 12, cx - waistW / 2, waistY);
      // Left waist & ribcage
      ctx.bezierCurveTo(cx - waistW / 2 - 8, waistY - 25, cx - vw * 0.13, armpitY + 30, cx - vw * 0.13, armpitY);
      // Left sleeve cuff
      ctx.lineTo(cx - vw * 0.14, sleeveBottomY + 5);
      // Left sleeve outer
      ctx.lineTo(cx - vw * 0.22, sleeveBottomY);
      // Left shoulder
      ctx.lineTo(cx - shoulderW / 2, shoulderY);
      // Left neck slope
      ctx.bezierCurveTo(cx - shoulderW / 2 + 15, shoulderY - 2, cx - vw * 0.09, shoulderY - 12, cx - vw * 0.04, neckY);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = fillColor;
      ctx.fill();

      // Anchors
      const anchors = [
        { x: cx - shoulderW / 2, y: shoulderY },
        { x: cx + shoulderW / 2, y: shoulderY },
        { x: cx, y: cy + vh * 0.08 },
        { x: cx - waistW / 2, y: waistY },
        { x: cx + waistW / 2, y: waistY },
      ];
      drawAnchors(ctx, anchors, strokeColor, isAligned);
    }

    // Centered Watermark & Status inside the Silhouette
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px Inter, sans-serif';

    if (isAligned) {
      ctx.fillStyle = '#22c55e';
      ctx.fillText('✔ PERSON ALIGNED IN SECTION', cx, cy + vh * 0.17);
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillText('TRY-ON UNLOCKED & READY', cx, cy + vh * 0.22);
    } else if (hasPerson) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillText(reason ? reason.toUpperCase() : 'ALIGN INSIDE DOTTED SECTION', cx, cy + vh * 0.17);
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillText('Step inside dotted silhouette to unlock', cx, cy + vh * 0.22);
    } else {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.95)';
      ctx.fillText('👤 STAND INSIDE DOTTED BODY SILHOUETTE', cx, cy + vh * 0.17);
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.fillText('Position yourself in section to try on garment', cx, cy + vh * 0.22);
    }

    ctx.restore();
  };

  // ─── Main render loop (Drawing webcam + guide overlays) ───
  const renderLoop = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(renderLoop);
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }

    const ctx = canvas.getContext('2d');
    // Pair each overlay with the precise source frame used for inference.
    // A two-canvas swap avoids recording or copying a stream of photos.
    const renderStart = performance.now();
    const landmarks = performance.now() - lastPoseTime.current < 450 ? latestLandmarks.current : null;
    let fit = liveEnabled.current && garment.current && landmarks && fitHistory.current.ready && (
      lastRender.current === landmarks ? fitHistory.current.fit :
        liveFit(landmarks, vw, vh, garment.current, sizeRef.current, fitHistory.current)
    );
    if (!fit || lastRender.current !== landmarks) {
      ctx.save();
      ctx.translate(vw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(fit && matchedFrame.current || video, 0, 0, vw, vh);
      ctx.restore();
    }
    if (fit && lastRender.current !== landmarks) {
      fitHistory.current.fit = fit;
      const layer=outfit.current;
      if(layer?.item && !debug.current){
        try{
          const state=fitHistory.current;
          const lower=fitOutfitBottom(landmarks,vw,vh,layer.item,layer.size,layer.history,state);
          if(lower){
            if(!layer.renderer.draw(layer.item,lower,vw,vh,state.coverage,matchedFrame.current,state.hands))
              throw Error('Bottom rendering failed');
            // Composite over the mirrored video, below the shirt. The original
            // matchedFrame stays clean for photo capture and size changes.
            ctx.drawImage(layer.canvas,0,0);
          }
          if(layer.visible!==!!lower){
            layer.visible=!!lower;
            setPairStatus(lower?'Outfit':'Show hips and knees');
          }
        }catch(error){
          layer.item=null;
          setPairStatus('Bottom unavailable');
          console.warn('Outfit preview unavailable',error);
        }
      }
      const rendered = overlay.current.draw(garment.current, fit, vw, vh, fitHistory.current.coverage, matchedFrame.current, fitHistory.current.hands, debug.current, checkRef.current);
      if (rendered && !debug.current && frameObserver.current)
        frameObserver.current(overlayCanvas.current,fit,landmarks,garment.current,fitHistory.current.coverage);
      const log = profile.current;
      const row = fitHistory.current.sample;
      if (row && row !== log.last) {
        if (rendered && checkRef.current) countFit(checkRef.current,fit);
        const end = performance.now();
        row.wait = renderStart-row.ready;
        row.draw = end-renderStart;
        if (log.last && end-log.last.end < 450) row.interval = end-log.last.end;
        row.end = end;
        log.last = row;
        log.rows.push(row);
        if (log.rows.length > 120) log.rows.shift();
        if (end-log.updated > 1200) {
          log.updated = end;
          const summary = ['pose','mask','body','labels','hands','wait','draw','interval'].map(key=>{
            const values = log.rows.map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);
            const at = p => values[Math.floor(p*values.length)]?.toFixed(1) ?? '–';
            return key+' '+at(.5)+'/'+at(.95);
          });
          const d = segmenter.current?.delegates;
          setMetrics(overlay.current.adapter+' · body '+(d?.body ?? 'off')+' · hands '+(d?.hands ?? 'off')+
            '\nMedian/p95 ms ('+log.rows.length+' frames) · '+summary.join(' · '));
        }
      }
      if (!rendered) {
        fit = null;
        garment.current = null;
        setGarmentStatus('Preview unavailable · ' + String(overlay.current.error || 'graphics error').slice(0,180));
      }
      lastRender.current = landmarks;
    }
    const mode = !fit ? false : fit.leftLeg[3]>0 && fit.rightLeg[3]>0 ? 'Two-leg fit' :
      garment.current.category==='Bottoms' ? 'Single-panel fit' : 'Live fitting';
    if (trackingMode.current !== mode) {
      overlayCanvas.current.hidden = !fit;
      trackingMode.current = mode;
      setTracking(mode);
    }
    const cat = categoryRef.current;
    const isBottom = cat === 'Bottoms';
    const isDress = cat === 'Dresses';
    const cx = vw / 2;
    const cy = vh / 2;

    let isPersonInSection = false;
    let hasPerson = false;
    let misalignmentReason = '';

    if (landmarks && fitHistory.current.ready && landmarks.length >= 13) {
      const getMirroredCoords = (lm) => {
        if (!lm) return null;
        return {
          x: (1 - lm.x) * vw,
          y: lm.y * vh,
          visibility: lm.visibility || 0
        };
      };

      const mls = getMirroredCoords(landmarks[11]);
      const mrs = getMirroredCoords(landmarks[12]);
      const mlh = getMirroredCoords(landmarks[23]);
      const mrh = getMirroredCoords(landmarks[24]);
      if (isBottom) {
        const lower=bottomAlignment(landmarks);
        hasPerson=!!(mlh && mrh);
        isPersonInSection=lower.ready;
        if(!lower.visibleLegs || !lower.framed) misalignmentReason='Show your waist and both knees';
        else if(!lower.centered) misalignmentReason='Center your hips';
        else if(!lower.level) misalignmentReason='Level your hips';
      } else if (outfit.current) {
        const alignment=outfitAlignment(landmarks);
        hasPerson=!!(mls && mrs);
        isPersonInSection=alignment.ready;
        misalignmentReason=alignment.tip;
      } else if (isDress) {
        if (mls && mrs && mlh && mrh && mls.visibility > 0.35 && mrs.visibility > 0.35) {
          hasPerson = true;
          const shMidX = (mls.x + mrs.x) / 2;
          const shMidY = (mls.y + mrs.y) / 2;
          const targetShY = cy - vh * 0.16;

          const isCentered = Math.abs(shMidX - cx) < vw * 0.09;
          const isHeightGood = Math.abs(shMidY - targetShY) < vh * 0.11;
          const isLevel = Math.abs(mls.y - mrs.y) < vh * 0.07;
          const hasHips = mlh.visibility > 0.25 && mrh.visibility > 0.25;

          if (!isCentered) {
            misalignmentReason = shMidX < cx ? 'Move Right ➔' : '⬅ Move Left';
          } else if (!isHeightGood) {
            misalignmentReason = shMidY < targetShY ? 'Move Down' : 'Step Back for Full Dress';
          } else if (!isLevel) {
            misalignmentReason = 'Keep Shoulders Level';
          } else if (!hasHips) {
            misalignmentReason = 'Step Back for Whole Body';
          } else {
            isPersonInSection = true;
          }
        }
      } else {
        // TOPS
        if (mls && mrs && mls.visibility > 0.38 && mrs.visibility > 0.38) {
          hasPerson = true;
          const shMidX = (mls.x + mrs.x) / 2;
          const shMidY = (mls.y + mrs.y) / 2;
          const shSpan = Math.abs(mrs.x - mls.x);
          const targetShY = cy - vh * 0.03;

          const isCentered = Math.abs(shMidX - cx) < vw * 0.09;
          const isHeightGood = Math.abs(shMidY - targetShY) < vh * 0.11;
          const isSpanGood = shSpan >= vw * 0.20 && shSpan <= vw * 0.44;
          const isLevel = Math.abs(mls.y - mrs.y) < vh * 0.07;

          if (!isCentered) {
            misalignmentReason = shMidX < cx ? 'Move Right ➔' : '⬅ Move Left';
          } else if (shSpan < vw * 0.20) {
            misalignmentReason = 'Step Closer to Camera';
          } else if (shSpan > vw * 0.44) {
            misalignmentReason = 'Step Back into Dotted Silhouette';
          } else if (!isHeightGood) {
            misalignmentReason = shMidY < targetShY ? 'Adjust Camera / Step Down' : 'Adjust Camera / Step Up';
          } else if (!isLevel) {
            misalignmentReason = 'Level Your Shoulders';
          } else {
            isPersonInSection = true;
          }
        }
      }

      // Draw active body joints & skeleton lines
      if (hasPerson && !fit) {
        ctx.save();
        const activeColor = isPersonInSection ? '#22c55e' : '#f59e0b';
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([]);

        // Shoulder bridge
        if (mls && mrs) {
          ctx.beginPath();
          ctx.moveTo(mls.x, mls.y);
          ctx.lineTo(mrs.x, mrs.y);
          ctx.stroke();

          [mls, mrs].forEach((j) => {
            ctx.beginPath();
            ctx.arc(j.x, j.y, 6, 0, 2 * Math.PI);
            ctx.fillStyle = activeColor;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          });
        }

        // Hip bridge
        if (mlh && mrh) {
          ctx.beginPath();
          ctx.moveTo(mlh.x, mlh.y);
          ctx.lineTo(mrh.x, mrh.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Keep alignment guides off the garment while tracking.
    if (!fit) drawDottedSilhouette(ctx, vw, vh, outfit.current ? 'Dresses' : cat, isPersonInSection, hasPerson, misalignmentReason);

    // Update local state ONLY when actual alignment changes
    if (isPersonInSection !== personInSectionRef.current) {
      personInSectionRef.current = isPersonInSection;
      setPersonInSectionState(isPersonInSection);
      if (onAlignmentChangeRef.current) {
        onAlignmentChangeRef.current(isPersonInSection);
      }
    }

    const tip = isPersonInSection
      ? '✦ Person verified inside dotted section! Try-On Unlocked.'
      : hasPerson
      ? (misalignmentReason || 'Position your body inside the dotted silhouette')
      : 'Stand inside the dotted body silhouette to unlock try-on';

    if (tip !== guidanceTipRef.current) {
      guidanceTipRef.current = tip;
      setGuidanceTip(tip);
    }

    // Send at most one inference per camera frame.
    if (poseInstanceRef.current && !isPoseProcessingRef.current && video.readyState >= 2
        && frameTime.current !== video.currentTime) {
      frameTime.current = video.currentTime;
      const frame = pendingFrame.current ??= document.createElement('canvas');
      if (frame.width !== vw || frame.height !== vh) {
        frame.width = vw;
        frame.height = vh;
      }
      frame.getContext('2d').drawImage(video, 0, 0);
      isPoseProcessingRef.current = true;
      timing.current.sent = performance.now();
      poseInstanceRef.current.send({ image: frame })
        .catch((err) => {
          console.error("MediaPipe send error:", err);
          setPoseStatus('Pose error · ' + err.message);
        })
        .finally(() => {
          isPoseProcessingRef.current = false;
        });
    }

    rafRef.current = requestAnimationFrame(renderLoop);
  };

  // ─── Initialize camera and pose tracking ───
  useEffect(() => {
    let activeStream = null;
    let isMounted = true;
    let parts;
    // Legacy Pose and Tasks Vision use incompatible global WASM modules.
    // Isolate the runtime while retaining synchronous, same-frame masks.
    const runtime = document.createElement('iframe');
    runtime.hidden = true;
    runtime.src = '/parts.html';

    const initializeCamera = async () => {
      try {
        setLoading(true);
        // Request camera
        activeStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
        });

        if (!isMounted) {
          activeStream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (!videoRef.current) return;
        videoRef.current.srcObject = activeStream;
        await videoRef.current.play();

        // Start render loop
        rafRef.current = requestAnimationFrame(renderLoop);
        
        // Hide loader as soon as camera is ready
        setLoading(false);

        // Load MediaPipe script
        await loadPose();

        if (!isMounted) return;

        if (!window.Pose) {
          throw new Error('Local MediaPipe Pose library failed to load.');
        }

        const pose = new window.Pose({
          locateFile: poseAsset
        });

        pose.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          enableSegmentation: true,
          smoothSegmentation: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        pose.onResults((results) => {
          if (!isMounted) return;
          let landmarks=results.poseLandmarks;
          let lowerMask=null;
          let croppedMask=false;
          const bottom=categoryRef.current==='Bottoms';
          // Head-cropped wearers can lose the full-body detector even
          // with both legs in frame. Parse this exact pending frame once.
          if(bottom && parts){
            const frame=pendingFrame.current;
            const width=Math.min(512,frame.width);
            const mask=new ImageData(width,Math.round(frame.height*width/frame.width));
            try {
              parts.apply(frame,mask,null,true);
              landmarks=lowerBodyPose(landmarks,mask);
              lowerMask=mask;
              // A wide camera frame can compress a calf to only a few
              // model pixels. Retry a centered square, then put the mask
              // back in camera coordinates before validating any joints.
              if(!landmarks && width>1.3*mask.height){
                const crop=lowerCrop.current ??= document.createElement('canvas');
                const side=mask.height,offset=Math.floor((width-side)/2);
                if(crop.width!==side || crop.height!==side)crop.width=crop.height=side;
                crop.getContext('2d').drawImage(frame,(frame.width-frame.height)/2,0,
                  frame.height,frame.height,0,0,side,side);
                const detail=new ImageData(side,side);
                parts.apply(crop,detail,null,true);
                mask.data.fill(0);
                for(let y=0;y<side;y++){
                  mask.data.set(detail.data.subarray(y*side*4,(y+1)*side*4),(y*width+offset)*4);
                }
                landmarks=lowerBodyPose(results.poseLandmarks,mask);
                croppedMask=true;
              }
            } catch(err) {
              setPartsError(String(err).slice(0,160));
              parts.close();
              segmenter.current=parts=null;
            }
          }
          if (landmarks) {
            [matchedFrame.current, pendingFrame.current] = [pendingFrame.current, matchedFrame.current];
            const begin = performance.now();
            const sample = {pose:begin-timing.current.sent};
            const mask = results.segmentationMask;
            let coverage=lowerMask;
            let segmented = !!lowerMask;
            if (mask && !lowerMask) {
              const target = bodyMask.current ??= document.createElement('canvas');
              const maskWidth = Math.min(512, matchedFrame.current.width);
              const maskHeight = Math.round(maskWidth * matchedFrame.current.height / matchedFrame.current.width);
              if (target.width !== maskWidth || target.height !== maskHeight) {
                target.width = maskWidth;
                target.height = maskHeight;
              }
              const ctx = target.getContext('2d', { willReadFrequently: true });
              ctx.globalCompositeOperation = 'copy';
              ctx.filter = 'blur(1px)';
              ctx.drawImage(mask, 0, 0, target.width, target.height);
              // Flatten the alpha mask before sampling, preserving soft edges.
              ctx.filter = 'none';
              ctx.globalCompositeOperation = 'destination-over';
              ctx.fillStyle = '#000';
              ctx.fillRect(0, 0, target.width, target.height);
              coverage = ctx.getImageData(0,0,target.width,target.height);
              if (parts) {
                try {
                  const bodyStart = performance.now();
                  sample.mask = bodyStart-begin;
                  parts.apply(matchedFrame.current, coverage, sample);
                  if (garment.current?.sleeves) closeShoulderGaps(coverage,results.poseLandmarks);
                  sample.body = performance.now()-bodyStart-(sample.labels || 0);
                  // Upload the labelled ImageData directly, without a canvas round trip.
                  segmented = true;
                } catch (err) {
                  console.warn('Body segmentation failed', err);
                  setPartsError(String(err).slice(0,160));
                  parts.close();
                  segmenter.current = parts = null;
                }
              }
            } else if (!lowerMask) bodyMask.current = null;
            setPartsActive(segmented);
            const stats = timing.current;
            if (begin - lastPoseTime.current > 450) {
              fitHistory.current = {};
              Object.assign(stats,{start:stats.sent,count:0,total:0});
              setPoseRate('');
            }
            fitHistory.current.segmented = segmented;
            fitHistory.current.coverage = coverage;
            fitHistory.current.frame = matchedFrame.current;
            let refined=landmarks;
            fitHistory.current.hands=null;
            const wristInView=[15,16].some(i=>{
              const p=landmarks[i];
              return p && p.visibility>.23 && p.x>-.06 && p.x<1.06 && p.y>-.08 && p.y<1.08;
            });
            const handStart = performance.now();
            const detections=segmented && !croppedMask && wristInView && parts.hands();
            if (detections?.length) {
              const matte=handMask.current ??= document.createElement('canvas');
              if (matte.width!==coverage.width || matte.height!==coverage.height) {
                matte.width=coverage.width;
                matte.height=coverage.height;
              }
              const result=drawHands(matte,refined,detections,matte.width,matte.height);
              refined=result.points;
              if(result.count) fitHistory.current.hands=matte;
              setHandCount(result.count);
            } else setHandCount(detections ? 0 : null);
            if(detections) sample.hands = performance.now()-handStart;
            if(categoryRef.current==='Bottoms') refined=trackBottom(refined,fitHistory.current);
            fitHistory.current.ready = poseReady(refined, matchedFrame.current.width,
              matchedFrame.current.height, categoryRef.current, fitHistory.current, coverage);
            setPoseStatus(!bottom && landmarks[11].y + landmarks[12].y > 1.48
              ? 'Move back to show your torso' : 'Waiting for pose');
            sample.ready = lastPoseTime.current = performance.now();
            fitHistory.current.sample = sample;
            stats.count++;
            stats.total += sample.ready-stats.sent;
            if (sample.ready-stats.start >= 1200) {
              setPoseRate(' · '+Math.round(stats.count*1000/(sample.ready-stats.start))+' fps · '+Math.round(stats.total/stats.count)+' ms');
              Object.assign(stats,{start:sample.ready,count:0,total:0});
            }
            latestLandmarks.current = refined;
            if (onPoseResultsRef.current) {
              onPoseResultsRef.current(fitHistory.current.ready ? refined : null, fitHistory.current.ready ? 'detected' : 'lost');
            }
          } else {
            if(categoryRef.current==='Bottoms' && fitHistory.current.ready &&
                canHoldBottom(latestLandmarks.current,lowerMask,performance.now()-lastPoseTime.current)) return;
            latestLandmarks.current = null;
            setPoseStatus('Waiting for pose');
            fitHistory.current = {};
            if (onPoseResultsRef.current) {
              onPoseResultsRef.current(null, 'lost');
            }
          }
        });

        poseInstanceRef.current = pose;
        runtime.onload = async () => {
          try {
            const model = await runtime.contentWindow.loadParts();
            if (isMounted) segmenter.current = parts = model;
            else model.close();
          } catch (err) {
            if (isMounted) setPartsError(String(err).slice(0,160));
          }
        };
        document.body.appendChild(runtime);

      } catch (err) {
        console.error('Camera/MediaPipe init error:', err);
        if (isMounted) {
          setError('Unable to access camera or load posture detection models. Please allow camera permissions and try again.');
          setLoading(false);
        }
      }
    };

    initializeCamera();

    return () => {
      isMounted = false;
      segmenter.current = null;
      parts?.close();
      runtime.remove();
      cancelAnimationFrame(rafRef.current);
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      if (poseInstanceRef.current) {
        try {
          poseInstanceRef.current.close();
        } catch (e) {
          console.warn("Error closing pose instance:", e);
        }
      }
    };
  }, []);

  // Keep the hem and cuffs visible for full-body previews.
  const captureBelow = category === 'Bottoms' || category === 'Dresses' || Boolean(pairImage);
  const captureBar=(
    <>
      {motionStart === null && onTryOnTrigger && !loading && !error && (
        <div className={captureBelow
          ? 'flex min-h-12 items-center justify-center px-4'
          : 'absolute bottom-4 left-0 right-0 flex justify-center z-10 pointer-events-auto px-4'}>
          {personInSectionState ? (
            <button
              onClick={onTryOnTrigger}
              disabled={parentLoading}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-extrabold text-sm shadow-xl shadow-blue-500/40 flex items-center gap-2.5 transition-all hover:scale-105 active:scale-95 cursor-pointer animate-pulse ring-2 ring-blue-400/50"
              title="Person verified in dotted section! Click to try on."
            >
              <Sparkles size={18} className="text-yellow-300" />
              <span>Capture {garmentName} ({selectedSize})</span>
            </button>
          ) : tracking && !captureBelow ? null : (
            <div className="px-4 py-2.5 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center gap-2 shadow-2xl">
              <Lock size={14} className="text-amber-400 shrink-0" />
              <span className="truncate max-w-xs sm:max-w-md">{guidanceTip}</span>
            </div>
          )}
        </div>
      )}

    </>
  );

  return (
    <>
    <div className="relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl w-full aspect-video flex items-center justify-center group">
      {motionStart !== null && <div role="status" className="absolute top-12 z-20 bg-slate-950/90 text-white rounded-xl px-4 py-1 font-bold pointer-events-none">
        {motionSteps[Math.floor(elapsed/8)]} · {8-elapsed%8}s
      </div>}
      {/* Hidden raw video element */}
      <video
        ref={videoRef}
        className="hidden"
        playsInline
        muted
        autoPlay
      />

      {/* Render Canvas (Webcam mirror + skeletal guide) */}
      <canvas
        ref={canvasRef}
        className="w-full h-full object-cover"
        style={{ display: !loading && !error ? 'block' : 'none' }}
      />

      <canvas ref={overlayCanvas} hidden aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none" />

      {/* Hidden offscreen canvas for clean photo snapshots */}
      <canvas
        ref={offscreenCanvasRef}
        className="hidden"
      />

      {/* ── Top HUD Status Badges (Overlaid on Camera) ── */}
      {!loading && !error && (
        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between z-10 pointer-events-none">
          <span title={partsError || (tracking && partsActive && garment.current?.sleeves ? 'Live fabric shading · Hand count shows matched wrists' : '')} className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-950/80 text-white">
            {tracking ? '● '+tracking : !live ? 'Alignment guide' :
              garmentStatus === 'Waiting for pose' ? poseStatus : garmentStatus}
            {tracking && (partsActive ? ' · Body parts active' : ' · Pose only')}
            {tracking && pairStatus && ' · '+pairStatus}
            {tracking && <span title="Pose updates per second and average processing time">{poseRate}</span>}
            {tracking && handCount>0 && <span> · {handCount} {handCount===1?'hand':'hands'}</span>}
          </span>
          {live && <AiPhoto key={garmentImage} frame={matchedFrame} landmarks={latestLandmarks}
            garment={garment} segmenter={segmenter} tracking={!!tracking} lastPoseTime={lastPoseTime} category={category} />}
          <button type="button" onClick={() => setLive(value => !value)}
            className="pointer-events-auto rounded-full bg-slate-950/80 text-white px-3 py-1.5 text-xs font-bold">
            {live ? 'Show guide' : 'Show outfit'}
          </button>
        </div>
      )}

      {!captureBelow && captureBar}

      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center gap-4 z-20">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Camera className="text-blue-400 animate-pulse" size={16} /> Loading Camera Feed
            </span>
            <span className="text-xs text-slate-500">Initializing MediaPipe tracking systems...</span>
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {error && (
        <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center gap-4 z-20">
          <div className="bg-red-500/10 p-3 rounded-full border border-red-500/20 text-red-400">
            <AlertCircle size={36} />
          </div>
          <div className="space-y-1.5 max-w-sm">
            <h4 className="text-white font-bold text-sm uppercase tracking-wide">Webcam Error</h4>
            <p className="text-xs text-slate-400 leading-relaxed">{error}</p>
          </div>
        </div>
      )}
    </div>
    {captureBelow && captureBar}
    <details className="text-xs p-2 bg-slate-950 text-white rounded-lg">
      <summary className="cursor-pointer">Live diagnostics</summary>
      <label>Layer <select value={layer} disabled={motionStart!==null} className="bg-slate-800 p-1" onChange={event=>{
        debug.current = Number(event.target.value);
        setLayer(debug.current);
        lastRender.current = null;
      }}>
        {['Outfit','Clothing','Head','Hands','Sleeves','Final opacity'].map((name,i)=>
          <option key={name} value={i}>{name}</option>)}
      </select></label>
      <button className="ml-3" onClick={()=>{profile.current={rows:[],updated:0};setMetrics('')}}>Reset timings</button>
      <button type="button" disabled={!live} className="ml-3 bg-blue-700 px-3 py-1 rounded disabled:opacity-50" onClick={()=>{
        if (motionStart!==null) return finishCheck();
        setElapsed(0);
        setReport(null);
        const start=performance.now();
        debug.current=0;
        setLayer(0);
        lastRender.current=null;
        checkRef.current=newCheck(start);
        setMotionStart(start);
        profile.current={rows:[],updated:0};
        setMetrics('');
      }}>{motionStart === null ? 'Start motion check' : 'Stop motion check'}</button>
      {report && <div role="status" className="my-2 rounded-lg bg-slate-800 p-3 leading-5">
        <strong>Motion check · {report.frames} fitted frames</strong>
        <p>Arms down {report.down} · Sideways {report.sideways} · Overhead {report.overhead} · Crossed wrists {report.crossed} · Both hands detected {report.both}</p>
        <p>{report.probes ? report.thin+' of '+report.probes+' sleeve samples had low opacity. Check edges and hand overlap visually.' :
          'No sleeve samples. Use a sleeved top and keep both elbows in view.'}</p>
      </div>}
      <p className="whitespace-pre-wrap">{metrics || 'Waiting for a fitted frame'}</p>
    </details>
    </>
  );
};

export default SmartMirrorWebcam;
