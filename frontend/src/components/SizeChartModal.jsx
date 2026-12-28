import React, { useState } from 'react';
import { X, Ruler, Check, Info } from 'lucide-react';
import { SIZE_CHART_SPECS } from '../data/garmentInventory';

const SizeChartModal = ({ isOpen, onClose, category = 'Tops', selectedSize = 'M', onSelectSize }) => {
  const [unit, setUnit] = useState('cm'); // 'cm' or 'in'

  if (!isOpen) return null;

  const specs = SIZE_CHART_SPECS[category] || SIZE_CHART_SPECS.Tops;
  const sizes = ['XS', 'S', 'M', 'L', 'XL'];

  const convert = (valCm) => {
    if (valCm === undefined || valCm === null) return '-';
    if (unit === 'in') {
      return (valCm / 2.54).toFixed(1) + '"';
    }
    return valCm + ' cm';
  };

  return (
    <div className="fixed inset-0 z-[300] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div 
        className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full p-6 text-slate-200 flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Ruler size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                Garment Size Guide &amp; Measurements
                <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">
                  {category} · {unit === 'in' ? 'inches' : 'cm'}
                </span>
              </h3>
              <p className="text-xs text-slate-400">Exact physical garment dimensions in centimeters (cm) calibrated for try-on fitting</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Unit Toggle & Guide Note */}
        <div className="flex items-center justify-between gap-3 bg-slate-950/60 p-3 rounded-2xl border border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <Info size={14} className="text-blue-400 shrink-0" />
            <span>Select a size to apply custom scaling in both 2D and 3D AR Try-On.</span>
          </div>
          <div className="inline-flex p-1 bg-slate-900 rounded-xl border border-slate-700/60 shrink-0">
            <button
              onClick={() => setUnit('cm')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                unit === 'cm' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              cm
            </button>
            <button
              onClick={() => setUnit('in')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                unit === 'in' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              inches
            </button>
          </div>
        </div>

        {/* Size Chart Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/30">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-800/60 text-slate-300 font-extrabold uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Size</th>
                {category === 'Tops' && (
                  <>
                    <th className="py-3 px-4">Shoulder Span ({unit})</th>
                    <th className="py-3 px-4">Chest ({unit})</th>
                    <th className="py-3 px-4">Waist ({unit})</th>
                    <th className="py-3 px-4">Length ({unit})</th>
                    <th className="py-3 px-4">Sleeve ({unit})</th>
                  </>
                )}
                {category === 'Bottoms' && (
                  <>
                    <th className="py-3 px-4">Waist ({unit})</th>
                    <th className="py-3 px-4">Hips ({unit})</th>
                    <th className="py-3 px-4">Inseam ({unit})</th>
                    <th className="py-3 px-4">Length ({unit})</th>
                  </>
                )}
                {category === 'Dresses' && (
                  <>
                    <th className="py-3 px-4">Shoulder ({unit})</th>
                    <th className="py-3 px-4">Bust ({unit})</th>
                    <th className="py-3 px-4">Waist ({unit})</th>
                    <th className="py-3 px-4">Hips ({unit})</th>
                    <th className="py-3 px-4">Length ({unit})</th>
                  </>
                )}
                <th className="py-3 px-4">Fit Drape</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {sizes.map((sz) => {
                const s = specs[sz] || {};
                const isSelected = selectedSize === sz;
                return (
                  <tr
                    key={sz}
                    onClick={() => onSelectSize && onSelectSize(sz)}
                    className={`transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/15 border-l-4 border-l-blue-500'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-black text-white text-sm">
                      <span className="flex items-center gap-1.5">
                        {sz}
                        {isSelected && <Check size={13} className="text-blue-400" />}
                      </span>
                    </td>
                    {category === 'Tops' && (
                      <>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.shoulderCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.chestCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.waistCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.lengthCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.sleeveCm)}</td>
                      </>
                    )}
                    {category === 'Bottoms' && (
                      <>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.waistCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.hipCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.inseamCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.lengthCm)}</td>
                      </>
                    )}
                    {category === 'Dresses' && (
                      <>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.shoulderCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.bustCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.waistCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.hipCm)}</td>
                        <td className="py-3.5 px-4 text-slate-300 font-mono">{convert(s.lengthCm)}</td>
                      </>
                    )}
                    <td className="py-3.5 px-4">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        isSelected
                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}>
                        {s.fitLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelectSize) onSelectSize(sz);
                          onClose();
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                      >
                        {isSelected ? 'Active' : 'Choose'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <span>* Sizing calibrated according to international ISO clothing standards in centimeters.</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default SizeChartModal;
