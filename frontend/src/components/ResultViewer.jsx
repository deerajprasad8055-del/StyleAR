import React, { useState } from 'react';
import { Download, RefreshCw, Sparkles, Eye, Maximize2, X, Wand2 } from 'lucide-react';
import BeforeAfterComparison from './BeforeAfterComparison';
import SmartMirrorWebcam from './SmartMirrorWebcam';

const ResultViewer = ({ 
  capturedImg, 
  resultImg, 
  aiResultImg, 
  meshUrl, 
  garmentImage,
  garmentMeshUrl, 
  onRetake, 
  onDownload, 
  category = 'Tops', 
  scaleMultiplier = 1.0,
  size = 'M',
  onSelectSize,
  isReFitting = false,
  isDark = true 
}) => {
  const [viewMode, setViewMode] = useState('live_ar'); // Defaults to 'live_ar' (Live AR Try-On First)
  const [lightboxSrc, setLightboxSrc] = useState(null);

  const tabs = [
    { key: 'live_ar',   label: 'Live fitting',   icon: <Sparkles size={13} /> },
    { key: 'result',    label: '📷 2D Capture Result',  icon: <Sparkles size={13} /> },
    { key: 'slider',    label: '↔ Compare View',        icon: <Eye size={13} /> },
  ];

  const activeImage = resultImg;

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* ── Tab Bar ── */}
      <div className="flex justify-center">
        <div className={`inline-flex p-1.5 rounded-2xl border gap-1.5 shadow-xl flex-wrap justify-center transition-colors ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'
        }`}>
          {tabs.map((mode) => (
            <button
              key={mode.key}
              onClick={() => setViewMode(mode.key)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                viewMode === mode.key
                  ? mode.key === 'ai_result'
                    ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white shadow-lg shadow-purple-600/30'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30'
                  : isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-gray-100'
              }`}
            >
              {mode.icon}
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── 2D CAPTURE RESULT ── */}
      {viewMode === 'result' && (
        <div className="relative rounded-3xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-950 flex flex-col w-full min-h-[460px]">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
              <span className="text-xs font-black uppercase tracking-widest text-slate-200">2D Model Try-On Output</span>
            </div>

            {/* Interactive Size Selector Toolbar for 2D Mode */}
            <div className="flex items-center gap-1.5 bg-slate-950/90 px-2 py-1 rounded-xl border border-slate-800/80">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Fit Size:</span>
              {['XS', 'S', 'M', 'L', 'XL'].map((sz) => (
                <button
                  key={sz}
                  onClick={() => onSelectSize && onSelectSize(sz)}
                  disabled={isReFitting}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                    size === sz
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30 scale-105'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  } ${isReFitting ? 'opacity-50 cursor-not-allowed' : ''}`}
                  title={`Adjust 2D fit to size ${sz}`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 rounded-full font-bold">
                Size {size}
              </span>
              <button
                onClick={() => setLightboxSrc(resultImg)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Expand Full Screen"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          </div>

          {/* Image with Refitting Loading Overlay */}
          <div className="relative flex-1 flex items-center justify-center p-4 bg-slate-950/60 min-h-[380px]">
            {isReFitting && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-150">
                <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-bold text-blue-300 tracking-wide">Fitting Size {size} Body Drape...</span>
              </div>
            )}
            <img
              src={resultImg}
              alt="2D Model Try-On Output"
              className="max-w-full max-h-[60vh] object-contain rounded-2xl shadow-2xl cursor-zoom-in transition-transform hover:scale-[1.01]"
              onClick={() => setLightboxSrc(resultImg)}
            />
          </div>

          {/* Footer status bar */}
          <div className="px-5 py-2.5 border-t border-slate-800 bg-slate-900/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={13} className="text-blue-400 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-widest text-green-400">
                2D Try-On Fitted (Size {size})
              </span>
            </div>
            <span className="text-[10px] text-slate-500 font-bold">Click any size button above to adjust garment drape</span>
          </div>
        </div>
      )}

      {/* ── SLIDER: Before/After comparison ── */}
      {viewMode === 'slider' && (
        <div className="relative rounded-3xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-950 aspect-video w-full">
          <BeforeAfterComparison
            beforeImage={capturedImg}
            afterImage={activeImage}
            beforeLabel="Camera Capture"
            afterLabel="Try-On Fit Output"
          />
        </div>
      )}

      {/* ── LIVE AR VIEW (PRIMARY) ── */}
      {viewMode === 'live_ar' && (
        <SmartMirrorWebcam garmentImage={garmentImage} category={category} selectedSize={size} />
      )}
      {/* ── Action Controls ── */}
      <div className="flex flex-wrap sm:flex-nowrap gap-3 justify-center">
        <button
          onClick={onRetake}
          className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl font-bold text-sm bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white transition-all shadow-md active:scale-95 cursor-pointer"
        >
          <RefreshCw size={17} />
          Try Another Garment / Retake
        </button>

        <button
          onClick={() => onDownload(activeImage)}
          className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white transition-all shadow-lg shadow-green-600/25 active:scale-95 animate-in fade-in zoom-in-50 duration-300 cursor-pointer"
        >
          <Download size={17} />
          Download Try-On Image
        </button>
      </div>

      {/* ── Lightbox ── */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            className="absolute top-5 right-5 p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            onClick={() => setLightboxSrc(null)}
          >
            <X size={20} />
          </button>
          <img
            src={lightboxSrc}
            alt="Expanded Try-On"
            className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

export default ResultViewer;
