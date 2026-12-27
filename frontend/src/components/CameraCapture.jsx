import React, { useRef, useState, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import { Camera, RefreshCw, Check, Image as ImageIcon, Sparkles, AlertCircle, Info, ShieldCheck } from 'lucide-react';

const CameraCapture = ({ onCapture, category: initialCategory = 'Tops', onCategoryChange }) => {
  const webcamRef = useRef(null);
  const fileInputRef = useRef(null);
  const [imgSrc, setImgSrc] = useState(null);
  const [activeCategory, setActiveCategory] = useState(initialCategory || 'Tops');

  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory]);

  const handleSelectCategory = (cat) => {
    setActiveCategory(cat);
    if (onCategoryChange) {
      onCategoryChange(cat);
    }
  };

  const capture = useCallback(() => {
    const imageSrc = webcamRef.current.getScreenshot();
    setImgSrc(imageSrc);
  }, [webcamRef]);

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImgSrc(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const retake = () => {
    setImgSrc(null);
  };

  const confirm = () => {
    onCapture(imgSrc);
  };

  const isTops = activeCategory === 'Tops';
  const isBottoms = activeCategory === 'Bottoms';
  const isDresses = activeCategory === 'Dresses';

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-2xl mx-auto">
      {/* ── Category Guidance Selector ── */}
      {!imgSrc && (
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <Sparkles size={14} className="text-blue-400" />
            <span>Garment Category Guide:</span>
          </div>
          <div className="inline-flex p-1 bg-slate-950/80 rounded-xl border border-slate-800">
            {['Tops', 'Bottoms', 'Dresses'].map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`px-3 py-1 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {cat === 'Tops' ? '👕 Tops' : cat === 'Bottoms' ? '👖 Bottoms' : '👗 Dresses'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Camera Viewport Container ── */}
      <div className="relative rounded-3xl overflow-hidden shadow-2xl border-2 border-blue-500/30 w-full aspect-[4/3] bg-slate-950 flex items-center justify-center">
        {!imgSrc ? (
          <>
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/png"
              className="w-full h-full object-cover"
              mirrored={true}
              videoConstraints={{ facingMode: "user" }}
            />

            {/* ── High-Precision SVG Dotted Human Body Silhouette Overlay ── */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center select-none">
              {/* CSS Animation for futuristic marching dashes */}
              <style>{`
                @keyframes svgDashMarch {
                  to { stroke-dashoffset: -28; }
                }
                .svg-dotted-silhouette {
                  stroke-dasharray: 7 7;
                  animation: svgDashMarch 2.2s linear infinite;
                }
                .svg-anchor-ring {
                  stroke-dasharray: 4 4;
                  animation: svgDashMarch 1.5s linear infinite;
                }
              `}</style>

              <svg 
                viewBox="0 0 500 500" 
                className="w-full h-full max-h-full" 
                preserveAspectRatio="xMidYMid meet"
              >
                <defs>
                  {/* Subtle radial glow filter for anchors */}
                  <filter id="glowEffect" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <linearGradient id="bodyFillGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* ═════════════════════════════════════════════════════════════ */}
                {/* 1. TOPS: UPPER BODY FOCUS (~1.5m Optimal Distance)            */}
                {/* ═════════════════════════════════════════════════════════════ */}
                {isTops && (
                  <g className="transition-all duration-300">
                    {/* Head Oval & Centering Crosshairs */}
                    <ellipse
                      cx="250"
                      cy="88"
                      rx="42"
                      ry="54"
                      fill="url(#bodyFillGrad)"
                      stroke="#38bdf8"
                      strokeWidth="2.2"
                      className="svg-dotted-silhouette"
                    />
                    {/* Crosshairs */}
                    <line x1="250" y1="70" x2="250" y2="106" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="3 3" opacity="0.65" />
                    <line x1="234" y1="88" x2="266" y2="88" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="3 3" opacity="0.65" />

                    {/* Neck and Collar Notch Guide */}
                    <path d="M 235 142 L 235 166 M 265 142 L 265 166" fill="none" stroke="#38bdf8" strokeWidth="2" className="svg-dotted-silhouette" />
                    <path d="M 235 166 Q 250 180 265 166" fill="none" stroke="#38bdf8" strokeWidth="2.2" className="svg-dotted-silhouette" />

                    {/* Upper Torso & Shoulder Contour */}
                    <path
                      d="M 235 166 
                         C 200 170 148 185 125 198 
                         L 105 275 L 140 270 
                         L 165 245 
                         L 172 385 
                         L 328 385 
                         L 335 245 
                         L 360 270 L 395 275 
                         L 375 198 
                         C 352 185 300 170 265 166 Z"
                      fill="url(#bodyFillGrad)"
                      stroke="#38bdf8"
                      strokeWidth="2.4"
                      className="svg-dotted-silhouette"
                    />

                    {/* Target Shoulder Anchor Rings (Ensures Top Aligns to Shoulder Seams) */}
                    <circle cx="135" cy="198" r="14" fill="none" stroke="#38bdf8" strokeWidth="2" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="135" cy="198" r="4" fill="#38bdf8" />
                    <text x="135" y="176" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" letterSpacing="0.5">
                      L SHOULDER
                    </text>

                    <circle cx="365" cy="198" r="14" fill="none" stroke="#38bdf8" strokeWidth="2" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="365" cy="198" r="4" fill="#38bdf8" />
                    <text x="365" y="176" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" letterSpacing="0.5">
                      R SHOULDER
                    </text>

                    {/* Waistline Hem Reference */}
                    <line x1="172" y1="385" x2="328" y2="385" stroke="#38bdf8" strokeWidth="2.2" strokeDasharray="5 5" />
                    <text x="250" y="405" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="bold" letterSpacing="0.8">
                      WAISTLINE / SHIRT HEM
                    </text>

                    {/* Left & Right Optimal Distance Brackets */}
                    <path d="M 80 180 L 60 180 L 60 380 L 80 380" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <path d="M 420 180 L 440 180 L 440 380 L 420 380" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <text x="50" y="285" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" transform="rotate(-90 50 285)" opacity="0.6">
                      ← OPTIMAL DISTANCE (~1.5m) →
                    </text>
                  </g>
                )}

                {/* ═════════════════════════════════════════════════════════════ */}
                {/* 2. BOTTOMS: LOWER BODY FOCUS (~2.2m Optimal Distance)         */}
                {/* ═════════════════════════════════════════════════════════════ */}
                {isBottoms && (
                  <g className="transition-all duration-300">
                    {/* Natural Waistband Bar (Aligns Pants to Waist) */}
                    <path d="M 160 100 Q 250 110 340 100" fill="none" stroke="#38bdf8" strokeWidth="3" className="svg-dotted-silhouette" />
                    
                    {/* Waistband Anchor Target Rings */}
                    <circle cx="160" cy="100" r="13" fill="none" stroke="#38bdf8" strokeWidth="2" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="160" cy="100" r="3.5" fill="#38bdf8" />
                    
                    <circle cx="340" cy="100" r="13" fill="none" stroke="#38bdf8" strokeWidth="2" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="340" cy="100" r="3.5" fill="#38bdf8" />
                    <text x="250" y="86" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="bold" letterSpacing="0.8">
                      ALIGN WAISTBAND HERE
                    </text>

                    {/* Pants & Lower Body Contour (Hips, Thighs, Inseam, Knees, Ankles) */}
                    <path
                      d="M 160 100 
                         C 140 150 135 185 138 220 
                         L 155 330 
                         L 165 440 
                         L 220 440 
                         L 225 330 
                         L 248 235 
                         L 252 235 
                         L 275 330 
                         L 280 440 
                         L 335 440 
                         L 345 330 
                         L 362 220 
                         C 365 185 360 150 340 100 Z"
                      fill="url(#bodyFillGrad)"
                      stroke="#38bdf8"
                      strokeWidth="2.4"
                      className="svg-dotted-silhouette"
                    />

                    {/* Knee Reference Line */}
                    <line x1="155" y1="330" x2="225" y2="330" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.6" />
                    <line x1="275" y1="330" x2="345" y2="330" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.6" />
                    <text x="250" y="334" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" opacity="0.7">
                      KNEE LINE
                    </text>

                    {/* Ankle Hem Guides */}
                    <text x="192" y="458" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" opacity="0.8">
                      LEFT ANKLE
                    </text>
                    <text x="308" y="458" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" opacity="0.8">
                      RIGHT ANKLE
                    </text>

                    {/* Distance Bracket Indicators */}
                    <path d="M 100 90 L 80 90 L 80 450 L 100 450" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <path d="M 400 90 L 420 90 L 420 450 L 400 450" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <text x="68" y="275" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" transform="rotate(-90 68 275)" opacity="0.6">
                      ← OPTIMAL DISTANCE (~2.2m) →
                    </text>
                  </g>
                )}

                {/* ═════════════════════════════════════════════════════════════ */}
                {/* 3. DRESSES: FULL-BODY HEAD TO HEM (~2.8m Optimal Distance)    */}
                {/* ═════════════════════════════════════════════════════════════ */}
                {isDresses && (
                  <g className="transition-all duration-300">
                    {/* Head Oval at Top */}
                    <ellipse
                      cx="250"
                      cy="55"
                      rx="32"
                      ry="42"
                      fill="url(#bodyFillGrad)"
                      stroke="#38bdf8"
                      strokeWidth="2"
                      className="svg-dotted-silhouette"
                    />
                    <line x1="250" y1="40" x2="250" y2="70" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.6" />
                    <line x1="236" y1="55" x2="264" y2="55" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.6" />

                    {/* Shoulder Seams with Target Anchor Rings */}
                    <circle cx="168" cy="125" r="11" fill="none" stroke="#38bdf8" strokeWidth="1.8" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="168" cy="125" r="3" fill="#38bdf8" />
                    <text x="168" y="108" textAnchor="middle" fill="#38bdf8" fontSize="8" fontWeight="bold">
                      SHOULDER
                    </text>

                    <circle cx="332" cy="125" r="11" fill="none" stroke="#38bdf8" strokeWidth="1.8" className="svg-anchor-ring" filter="url(#glowEffect)" />
                    <circle cx="332" cy="125" r="3" fill="#38bdf8" />
                    <text x="332" y="108" textAnchor="middle" fill="#38bdf8" fontSize="8" fontWeight="bold">
                      SHOULDER
                    </text>

                    {/* Full Dress Silhouette: Bust, Tapered Natural Waist, Flared Hemline */}
                    <path
                      d="M 238 98 
                         C 215 105 185 115 168 125 
                         L 182 175 
                         C 188 200 195 218 198 230 
                         C 175 300 150 365 125 435 
                         Q 250 458 375 435 
                         C 350 365 325 300 302 230 
                         C 305 218 312 200 318 175 
                         L 332 125 
                         C 315 115 285 105 262 98 Z"
                      fill="url(#bodyFillGrad)"
                      stroke="#38bdf8"
                      strokeWidth="2.4"
                      className="svg-dotted-silhouette"
                    />

                    {/* Natural Waistline Indicator */}
                    <circle cx="198" cy="230" r="7" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                    <circle cx="302" cy="230" r="7" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                    <line x1="198" y1="230" x2="302" y2="230" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4 4" />
                    <text x="250" y="222" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" letterSpacing="0.6">
                      NATURAL WAIST
                    </text>

                    {/* Dress Hemline Indicator */}
                    <text x="250" y="468" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="bold" letterSpacing="0.8">
                      DRESS HEM / KNEES
                    </text>

                    {/* Distance Bracket Indicators */}
                    <path d="M 85 45 L 65 45 L 65 450 L 85 450" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <path d="M 415 45 L 435 45 L 435 450 L 415 450" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.4" />
                    <text x="52" y="250" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="bold" transform="rotate(-90 52 250)" opacity="0.6">
                      ← FULL BODY DISTANCE (~2.8m) →
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* ── Top HUD Distance & Alignment Guidance Pill ── */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-center pointer-events-none z-10">
              <div className="px-3.5 py-1.5 rounded-full bg-slate-950/80 backdrop-blur-md border border-sky-500/40 text-sky-300 text-[11px] font-extrabold flex items-center gap-2 shadow-lg">
                <ShieldCheck size={14} className="text-sky-400" />
                <span>
                  {isTops && "Stand ~1.5m away • Align shoulders inside rings & waist to hem"}
                  {isBottoms && "Stand ~2.2m away • Align waistband to natural waist & legs inside guide"}
                  {isDresses && "Stand ~2.8m away • Align head at top, waist at center & hem at knees"}
                </span>
              </div>
            </div>
          </>
        ) : (
          <img src={imgSrc} alt="captured" className="w-full h-full object-cover" />
        )}
        
        {/* ── Bottom Controls Bar ── */}
        <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-4 z-10">
          {!imgSrc ? (
            <>
              <button
                onClick={capture}
                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 p-4 rounded-full shadow-xl transition-all hover:scale-110 active:scale-95 cursor-pointer ring-2 ring-white/20"
                title="Capture Photo inside Dotted Silhouette"
              >
                <Camera size={28} className="text-white" />
              </button>
              <button
                onClick={() => fileInputRef.current.click()}
                className="bg-slate-800/90 hover:bg-slate-700 p-4 rounded-full shadow-xl transition-all hover:scale-110 active:scale-95 cursor-pointer border border-slate-700"
                title="Upload Photo from Gallery"
              >
                <ImageIcon size={28} className="text-white" />
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*"
                className="hidden"
              />
            </>
          ) : (
            <>
              <button
                onClick={retake}
                className="bg-slate-800 hover:bg-slate-700 p-3.5 rounded-full shadow-lg transition-all hover:scale-110 cursor-pointer border border-slate-700"
                title="Retake / Change Photo"
              >
                <RefreshCw size={22} className="text-white" />
              </button>
              <button
                onClick={confirm}
                className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 px-6 py-3.5 rounded-full shadow-xl transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-2 font-bold text-sm text-white"
                title="Confirm & Proceed to Try-On"
              >
                <Check size={20} className="text-white" />
                Confirm Photo
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Distance & Posture Guidance Instructions ── */}
      <div className="w-full p-3 rounded-2xl bg-slate-900/60 border border-slate-800 text-xs text-slate-300 space-y-1.5 shadow-sm">
        <div className="flex items-center gap-2 font-bold text-sky-400">
          <Info size={14} />
          <span>Distance Guidance (Neither too close nor too far):</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-400 pt-1">
          <div className="p-2 rounded-xl bg-slate-950/50 border border-slate-800/80">
            <span className="font-bold text-amber-400 block mb-0.5">⚠️ Too Close</span>
            <span>Shoulders/waist extend outside the frame edges. Step back into the guides.</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-950/50 border border-slate-800/80">
            <span className="font-bold text-amber-400 block mb-0.5">⚠️ Too Far</span>
            <span>Body is smaller than the inner dotted frame. Step forward to fill rings.</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-950/50 border border-green-500/30">
            <span className="font-bold text-green-400 block mb-0.5">✔ Optimal Fit</span>
            <span>Body contours fill the dotted silhouette for precise 2D & 3D AR alignment.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CameraCapture;
