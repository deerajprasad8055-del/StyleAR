import {bottomAlignment} from '../bottomFit';
import {outfitAlignment} from '../outfit';
import React, { useEffect, useState, useRef } from 'react';
import { Check, X, ShieldAlert, Sparkles, Lock, ShieldCheck } from 'lucide-react';

const PoseGuidance = ({ poseLandmarks, poseStatus, onReadyStateChange, category = 'Tops' }) => {
  const prevReadyRef = useRef(null);
  const isBottom = category === 'Bottoms';
  const paired = category === 'Outfit';
  const isDress = category === 'Dresses' || paired;

  const [checks, setChecks] = useState({
    visible: false,
    level: false,
    hipsTracked: false,
    centered: false,
  });

  const [guidanceMsg, setGuidanceMsg] = useState('Waiting for camera...');

  useEffect(() => {
    const notifyReadyState = (state) => {
      if (prevReadyRef.current !== state) {
        prevReadyRef.current = state;
        if (onReadyStateChange) {
          onReadyStateChange(state);
        }
      }
    };

    if (poseStatus === 'waiting') {
      setChecks({ visible: false, level: false, hipsTracked: false, centered: false });
      setGuidanceMsg('Initializing camera & pose tracking...');
      notifyReadyState(false);
      return;
    }

    if (poseStatus === 'lost' || !poseLandmarks) {
      setChecks({ visible: false, level: false, hipsTracked: false, centered: false });
      if (isBottom) {
        setGuidanceMsg('Step into view! Lower body (hips, knees & legs) must be inside the dotted silhouette.');
      } else if (isDress) {
        setGuidanceMsg('Step back so your whole body is visible inside the dotted silhouette.');
      } else {
        setGuidanceMsg('Stand inside the dotted human body silhouette to unlock try-on.');
      }
      notifyReadyState(false);
      return;
    }

    if (paired) {
      const {checks,tip,ready}=outfitAlignment(poseLandmarks);
      setChecks(checks);
      setGuidanceMsg(tip || 'Whole outfit aligned. Capture is ready.');
      notifyReadyState(ready);
      return;
    }

    // MediaPipe Pose Landmark Indices:
    // 11 = Left Shoulder, 12 = Right Shoulder
    // 23 = Left Hip, 24 = Right Hip
    // 25 = Left Knee, 26 = Right Knee
    // 27 = Left Ankle, 28 = Right Ankle
    const ls = poseLandmarks[11];
    const rs = poseLandmarks[12];
    const lh = poseLandmarks[23];
    const rh = poseLandmarks[24];
    const lk = poseLandmarks[25];
    const rk = poseLandmarks[26];

    if (isBottom) {
      // ─────────────────────────────────────────────────────────────
      // BOTTOMS: Lower Body In Dotted Section
      // ─────────────────────────────────────────────────────────────
      if (!lh || !rh) {
        setChecks({ visible: false, level: false, hipsTracked: false, centered: false });
        setGuidanceMsg('Lower body not detected! Step into the dotted silhouette so hips and legs are visible.');
        notifyReadyState(false);
        return;
      }

      const {visibleLegs:lowerBodyFullyVisible,level:hipsLevel,centered,framed:waistlineFramed}=bottomAlignment(poseLandmarks);
      const hipMidX=(lh.x+rh.x)/2;

      setChecks({
        visible: lowerBodyFullyVisible,
        level: hipsLevel,
        hipsTracked: waistlineFramed,
        centered,
      });

      if (!lowerBodyFullyVisible) {
        setGuidanceMsg('Keep your waist and knees visible. Include both ankles for a full-length fit.');
      } else if (!centered) {
        setGuidanceMsg(hipMidX < 0.5 ? 'Move right into the dotted frame ➔' : '⬅ Move left into the dotted frame');
      } else if (!hipsLevel) {
        setGuidanceMsg('Stand straight with even weight on both legs.');
      } else if (!waistlineFramed) {
        setGuidanceMsg('Position your waistline inside the dotted waistband area.');
      } else {
        setGuidanceMsg('✦ Perfect! Lower body aligned in dotted section. Try-On Unlocked.');
      }

      const isReady = lowerBodyFullyVisible && hipsLevel && centered && waistlineFramed;
      notifyReadyState(isReady);

    } else if (isDress) {
      // ─────────────────────────────────────────────────────────────
      // DRESSES: Whole Body In Dotted Section
      // ─────────────────────────────────────────────────────────────
      if (!ls || !rs || !lh || !rh) {
        setChecks({ visible: false, level: false, hipsTracked: false, centered: false });
        setGuidanceMsg('Step back so your entire body from head to knees is visible in the dotted silhouette.');
        notifyReadyState(false);
        return;
      }

      const shouldersVis = (ls.visibility || 0) > 0.35 && (rs.visibility || 0) > 0.35;
      const hipsVis = (lh.visibility || 0) > 0.30 && (rh.visibility || 0) > 0.30;
      const lowerVis = (lk && rk && (lk.visibility || 0) > 0.25 && (rk.visibility || 0) > 0.25);
      
      const wholeBodyVisible = shouldersVis && hipsVis && lowerVis;
      const postureLevel = Math.abs(ls.y - rs.y) < 0.07 && Math.abs(lh.y - rh.y) < 0.08;
      const bodyMidX = (ls.x + rs.x + lh.x + rh.x) / 4;
      const centered = Math.abs(bodyMidX - 0.5) < 0.10;
      const fullLengthFramed = ls.y > 0.12 && lh.y < 0.75;

      setChecks({
        visible: wholeBodyVisible,
        level: postureLevel,
        hipsTracked: fullLengthFramed,
        centered,
      });

      if (!shouldersVis) {
        setGuidanceMsg('Keep your upper body and shoulders inside the dotted silhouette.');
      } else if (!hipsVis || !lowerVis) {
        setGuidanceMsg('Step back so your full body down to knees fits the dotted silhouette.');
      } else if (!centered) {
        setGuidanceMsg(bodyMidX < 0.5 ? 'Move right into the dotted frame ➔' : '⬅ Move left into the dotted frame');
      } else if (!postureLevel) {
        setGuidanceMsg('Stand tall and straight with level shoulders.');
      } else if (!fullLengthFramed) {
        setGuidanceMsg('Adjust distance to align with the dotted dress frame.');
      } else {
        setGuidanceMsg('✦ Perfect! Whole-body pose aligned in dotted section. Try-On Unlocked.');
      }

      const isReady = wholeBodyVisible && postureLevel && centered && fullLengthFramed;
      notifyReadyState(isReady);

    } else {
      // ─────────────────────────────────────────────────────────────
      // TOPS: Upper Body In Dotted Section
      // ─────────────────────────────────────────────────────────────
      if (!ls || !rs) {
        setChecks({ visible: false, level: false, hipsTracked: false, centered: false });
        setGuidanceMsg('Step into frame so your upper body & shoulders are in the dotted silhouette.');
        notifyReadyState(false);
        return;
      }

      const minVis = 0.38;
      const upperBodyVisible = (ls.visibility || 0) > minVis && (rs.visibility || 0) > minVis;
      const shouldersLevel = Math.abs(ls.y - rs.y) < 0.07;
      const shoulderMidX = (ls.x + rs.x) / 2;
      const shoulderMidY = (ls.y + rs.y) / 2;
      const shoulderSpan = Math.abs(rs.x - ls.x);

      const centered = Math.abs(shoulderMidX - 0.5) < 0.09;
      const chestInFrame = shoulderMidY >= 0.22 && shoulderMidY <= 0.60 && shoulderSpan >= 0.20 && shoulderSpan <= 0.44;

      setChecks({
        visible: upperBodyVisible,
        level: shouldersLevel,
        hipsTracked: chestInFrame,
        centered,
      });

      if (!upperBodyVisible) {
        setGuidanceMsg('Step into the dotted silhouette so your upper body and shoulders are detected.');
      } else if (!centered) {
        setGuidanceMsg(shoulderMidX < 0.5 ? 'Move right into the dotted frame ➔' : '⬅ Move left into the dotted frame');
      } else if (shoulderSpan < 0.20) {
        setGuidanceMsg('Step closer to fill the dotted silhouette.');
      } else if (shoulderSpan > 0.44) {
        setGuidanceMsg('Step back into the dotted silhouette.');
      } else if (shoulderMidY < 0.22) {
        setGuidanceMsg('Adjust camera or step down into the dotted frame.');
      } else if (shoulderMidY > 0.60) {
        setGuidanceMsg('Adjust camera or step up into the dotted frame.');
      } else if (!shouldersLevel) {
        setGuidanceMsg('Stand straight. Keep your shoulders level.');
      } else {
        setGuidanceMsg('✦ Perfect! Body aligned inside dotted section. Try-On Unlocked.');
      }

      const isReady = upperBodyVisible && shouldersLevel && centered && chestInFrame;
      notifyReadyState(isReady);
    }

  }, [poseLandmarks, poseStatus, onReadyStateChange, isBottom, isDress, paired]);

  const checkList = isBottom
    ? [
        { label: 'Lower Body (Hips & Legs) Visible', status: checks.visible },
        { label: 'Hips Level & Straight', status: checks.level },
        { label: 'Centered Inside Dotted Silhouette', status: checks.centered },
        { label: 'Waistline & Legs In Dotted Section', status: checks.hipsTracked },
      ]
    : isDress
    ? [
        { label: 'Whole Body (Head to Knees) Visible', status: checks.visible },
        { label: 'Shoulders & Hips Level', status: checks.level },
        { label: 'Centered Inside Dotted Silhouette', status: checks.centered },
        { label: 'Full Silhouette In Dotted Section', status: checks.hipsTracked },
      ]
    : [
        { label: 'Upper Body & Shoulders Visible', status: checks.visible },
        { label: 'Shoulders Level & Straight', status: checks.level },
        { label: 'Centered Inside Dotted Silhouette', status: checks.centered },
        { label: 'Upper Torso In Target Section', status: checks.hipsTracked },
      ];

  const passedCount = Object.values(checks).filter(Boolean).length;
  const progressPercent = (passedCount / 4) * 100;
  const isFullyVerified = passedCount === 4;

  const headerTitle = isBottom
    ? 'Lower Body Alignment Check'
    : isDress
    ? 'Whole-Body Alignment Check'
    : 'Upper Body Alignment Check';

  return (
    <div className="glass p-5 rounded-3xl border border-slate-700/50 shadow-2xl transition-all duration-300">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-extrabold text-sm tracking-wide text-slate-300 uppercase flex items-center gap-2">
          <Sparkles size={16} className={isFullyVerified ? "text-green-400" : "text-blue-400 animate-pulse"} />
          {headerTitle}
        </h3>
        <span className={`text-xs font-black px-2.5 py-1 rounded-full flex items-center gap-1.5 ${
          isFullyVerified ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
        }`}>
          {isFullyVerified ? <ShieldCheck size={13} /> : <Lock size={12} />}
          {passedCount}/4 Verified
        </span>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-slate-800 rounded-full mb-5 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 rounded-full ${
            isFullyVerified
              ? 'bg-gradient-to-r from-green-500 to-emerald-400 shadow-[0_0_10px_rgba(34,197,94,0.5)]'
              : 'bg-gradient-to-r from-blue-500 to-indigo-400'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="space-y-2.5">
        {checkList.map((item, idx) => (
          <div
            key={idx}
            className={`flex items-center justify-between p-2.5 rounded-xl border transition-colors ${
              poseStatus === 'waiting'
                ? 'border-slate-800 bg-slate-900/10'
                : item.status
                ? 'border-green-500/20 bg-green-500/5 text-green-400 font-bold'
                : 'border-slate-800 bg-slate-900/20 text-slate-500'
            }`}
          >
            <span className="text-xs font-semibold">{item.label}</span>
            {poseStatus === 'waiting' ? (
              <div className="w-4 h-4 rounded-full border-2 border-slate-700 border-t-transparent animate-spin" />
            ) : item.status ? (
              <div className="bg-green-500/20 p-0.5 rounded-full">
                <Check size={12} className="text-green-400 stroke-[3]" />
              </div>
            ) : (
              <div className="bg-slate-800 p-0.5 rounded-full">
                <X size={12} className="text-slate-500 stroke-[3]" />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Guidance Message Banner */}
      <div className={`mt-4 p-3.5 rounded-2xl border text-xs font-bold flex gap-2.5 items-start ${
        isFullyVerified
          ? 'bg-green-500/10 border-green-500/20 text-green-400'
          : 'bg-slate-900/50 border-slate-800 text-slate-300'
      }`}>
        <ShieldAlert size={16} className={`shrink-0 mt-0.5 ${isFullyVerified ? 'text-green-400' : 'text-amber-400'}`} />
        <span className="leading-relaxed">{guidanceMsg}</span>
      </div>
    </div>
  );
};

export default PoseGuidance;
