import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle2, ShoppingBag, Shirt, Layers } from 'lucide-react';

const GarmentSelector = ({ selectedId, onSelect, isDark = false }) => {
  const [garments, setGarments] = useState([]);
  const [activeCategory, setActiveCategory] = useState('Tops');

  useEffect(() => {
    const loadGarments = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('admin_garments') || '[]');
        setGarments(stored);
      } catch {
        setGarments([]);
      }
    };
    loadGarments();
    window.addEventListener('storage', loadGarments);
    const interval = setInterval(loadGarments, 2000);
    return () => {
      window.removeEventListener('storage', loadGarments);
      clearInterval(interval);
    };
  }, []);

  const categories = useMemo(() => {
    const cats = [...new Set(garments.map(g => g.category || 'Tops'))];
    // Ensure 'Tops' and 'Bottoms' are always there if they exist in data, and sorted
    return cats.sort((a, b) => (a === 'Tops' ? -1 : b === 'Tops' ? 1 : a.localeCompare(b)));
  }, [garments]);

  const filteredGarments = useMemo(() => {
    return garments.filter(g => (g.category || 'Tops') === activeCategory);
  }, [garments, activeCategory]);

  return (
    <div className="w-full">
      {garments.length === 0 ? (
        <div className={`flex flex-col items-center justify-center py-12 border border-dashed rounded-2xl ${
          isDark ? 'text-slate-500 border-slate-800 bg-slate-900/20' : 'text-slate-400 border-gray-300 bg-white/50'
        }`}>
          <ShoppingBag size={40} className="mb-3 opacity-20" />
          <p className="text-sm">No garments available yet.</p>
          <p className="text-[10px] mt-1">Clothes added by the admin will appear here.</p>
        </div>
      ) : (
        <>
          {/* Category Filter Tabs */}
          <div className={`flex items-center gap-2 mb-6 p-1 rounded-2xl w-fit border transition-colors ${
            isDark ? 'bg-slate-950/40 border-slate-800/50' : 'bg-gray-100 border-gray-200'
          }`}>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 ${
                  activeCategory === cat
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {cat === 'Tops' ? <Shirt size={16} /> : <Layers size={16} />}
                {cat}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                  activeCategory === cat ? 'bg-blue-500/50' : isDark ? 'bg-slate-800' : 'bg-gray-200'
                }`}>
                  {garments.filter(g => (g.category || 'Tops') === cat).length}
                </span>
              </button>
            ))}
          </div>

          {filteredGarments.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-12 border border-dashed rounded-2xl ${
              isDark ? 'text-slate-500 border-slate-800 bg-slate-900/10' : 'text-slate-400 border-gray-300 bg-white/50'
            }`}>
              <p className="text-sm">No items in {activeCategory} category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
              {filteredGarments.map((garment) => {
                const isSelected = selectedId === garment.id;
                return (
                  <div
                    key={garment.id}
                    onClick={() => onSelect(garment)}
                    className={`cursor-pointer rounded-xl overflow-hidden border transition-all duration-200 group relative ${
                      isSelected
                        ? 'border-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.4)] scale-[1.03]'
                        : isDark
                        ? 'border-slate-700/60 hover:border-slate-500 hover:scale-[1.02]'
                        : 'border-gray-200 hover:border-gray-400 bg-white shadow-sm hover:scale-[1.02]'
                    }`}
                  >
                    {/* Product Image */}
                    <div className={`aspect-[3/4] relative overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                      <img
                        src={garment.image}
                        alt={garment.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {isSelected && (
                        <div className="absolute top-1.5 right-1.5">
                          <CheckCircle2 size={18} className="text-blue-400 drop-shadow-lg fill-slate-900" />
                        </div>
                      )}
                    </div>

                    {/* Product Info */}
                    <div className={`p-2 transition-colors ${isDark ? 'bg-slate-900/80' : 'bg-white'}`}>
                      <p className={`text-xs font-semibold truncate leading-tight ${isDark ? 'text-white' : 'text-slate-800'}`}>{garment.name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span className={`text-[10px] truncate ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{garment.category}</span>
                        {garment.price && (
                          <span className="text-[10px] text-blue-500 font-bold">{garment.price}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default GarmentSelector;



