import React, { useState, useRef, useEffect } from 'react';
import { ChevronsLeftRight } from 'lucide-react';

const BeforeAfterComparison = ({ beforeImage, afterImage, beforeLabel = "Before", afterLabel = "After" }) => {
  const [sliderPos, setSliderPos] = useState(50);
  const containerRef = useRef(null);
  const isDragging = useRef(false);

  const handleMove = (clientX) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPos(percentage);
  };

  const onMouseMove = (e) => {
    if (!isDragging.current) return;
    handleMove(e.clientX);
  };

  const onTouchMove = (e) => {
    if (!isDragging.current) return;
    if (e.touches && e.touches[0]) {
      handleMove(e.touches[0].clientX);
    }
  };

  const onStart = () => {
    isDragging.current = true;
  };

  const onEnd = () => {
    isDragging.current = false;
  };

  useEffect(() => {
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchend', onEnd);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={onMouseMove}
      onTouchMove={onTouchMove}
      onMouseDown={onStart}
      onTouchStart={onStart}
      className="relative w-full aspect-video rounded-3xl overflow-hidden select-none cursor-ew-resize border border-slate-800 shadow-2xl bg-slate-950"
    >
      {/* After Image (Bottom Layer) */}
      <img
        src={afterImage}
        alt="After Try On"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="absolute bottom-4 right-4 bg-blue-600/80 backdrop-blur-md px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-white shadow-lg z-10">
        {afterLabel}
      </div>

      {/* Before Image (Top Layer, Clipped) */}
      <div
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{
          clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
        }}
      >
        <img
          src={beforeImage}
          alt="Before Try On"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      </div>
      <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-white shadow-lg z-10">
        {beforeLabel}
      </div>

      {/* Slider Line & Drag Handle */}
      <div
        className="absolute top-0 bottom-0 w-1 bg-white/70 shadow-[0_0_10px_rgba(255,255,255,0.6)] cursor-ew-resize z-20 pointer-events-none"
        style={{ left: `${sliderPos}%` }}
      >
        {/* Handle node */}
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-slate-800 shadow-2xl flex items-center justify-center border-2 border-blue-500/80 cursor-ew-resize hover:scale-110 active:scale-95 transition-transform"
        >
          <ChevronsLeftRight size={18} className="stroke-[2.5]" />
        </div>
      </div>
    </div>
  );
};

export default BeforeAfterComparison;
