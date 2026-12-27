import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  ArrowLeft, Upload, Sparkles, X, Download, Trash2, History, AlertCircle, 
  CheckCircle2, ShieldCheck, Settings2, Sun, Moon, Ruler, Check, Info, Palette, Lock, Box
} from 'lucide-react';
import PhotoResult from '../components/PhotoResult';
import {grades} from '../liveFit';
import SmartMirrorWebcam from '../components/SmartMirrorWebcam';
import ShopImport from '../components/ShopImport';
import PoseGuidance from '../components/PoseGuidance';
import SizeChartModal from '../components/SizeChartModal';
import { INVENTORY_ITEMS, getGarmentVariant, SIZE_CHART_SPECS } from '../data/garmentInventory';


const SmartMirror = ({ onBack, theme, setTheme, photoOnly=false }) => {
  const isDark = theme === 'dark';

  // ─── Inventory Garment state ───
  const [selectedInventoryItem, setSelectedInventoryItem] = useState(INVENTORY_ITEMS[0]);
  const [selectedColor, setSelectedColor] = useState(INVENTORY_ITEMS[0].colors[0]);
  const [selectedSize, setSelectedSize] = useState('M'); // XS, S, M, L, XL
  const [garmentCategory, setGarmentCategory] = useState(INVENTORY_ITEMS[0].category);
  const [isSizeChartOpen, setIsSizeChartOpen] = useState(false);

  // Custom upload state
  const [shopFile,setShopFile]=useState(null);
  const [uploads,setUploads]=useState([]);
  const [importCategory,setImportCategory]=useState(null);
  const [product,setProduct]=useState(null);
  const isCustomUpload=!!product;

  // Compute active variant details
  const currentVariant = useMemo(() => {
    if (product) {
      const specs = SIZE_CHART_SPECS[garmentCategory]?.[selectedSize] || SIZE_CHART_SPECS.Tops[selectedSize];
      return {
        garmentId: 'custom',
        name: product.file.name.replace(/\.[^.]+$/,'') || 'My garment',
        category: garmentCategory,
        type: 'custom',
        price: 'Custom Item',
        description: 'Your product image',
        colorName: 'Original',
        colorHex: '#3b82f6',
        image: product.image,
        size: selectedSize,
        stock: 1,
        isAvailable: true,
        measurements: specs,
        scaleMultiplier: specs.scaleMultiplier,
        fitLabel: specs.fitLabel
      };
    }
    return getGarmentVariant(selectedInventoryItem.id, selectedColor?.name, selectedSize);
  }, [product, selectedInventoryItem, selectedColor, selectedSize, garmentCategory]);

  const garmentImg = currentVariant.image;
  const garmentName = currentVariant.name;

  // ─── Pose alignment state ───
  const [poseLandmarks, setPoseLandmarks] = useState(null);
  const [poseStatus, setPoseStatus] = useState('waiting');
  const [isPoseReady, setIsPoseReady] = useState(false);
  const [overridePose, setOverridePose] = useState(false);

  // ─── Capture & Result state ───
  const [captureTrigger, setCaptureTrigger] = useState(0);
  const [mode,setMode]=useState(photoOnly ? '2D Capture Result' : 'Live fitting');
  const [camera,setCamera]=useState(!photoOnly);
  const [pair,setPair]=useState(null);
  const bottom=garmentCategory==='Tops' ? pair : null;
  const [photo,setPhoto]=useState(null);
  const [past,setPast]=useState(null);
  const selection=useMemo(()=>({image:garmentImg,category:garmentCategory,size:selectedSize,
    bottom,prepared:isCustomUpload ? product : null}),[garmentImg,garmentCategory,selectedSize,isCustomUpload,product,bottom]);
  useEffect(()=>setPast(null),[selection]);
  useEffect(()=>{
    const paste=e=>{
      if (shopFile || e.target.closest?.('input,textarea,[contenteditable=true]')) return;
      const image=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'));
      if (image) {
        e.preventDefault();
        setShopFile(image);
      } else if (e.clipboardData.getData('text/plain').trim()) {
        setError('Copy the image itself, or upload a screenshot. Shop links cannot be imported.');
      }
    };
    window.addEventListener('paste',paste);
    return ()=>window.removeEventListener('paste',paste);
  },[shopFile]);
  const [error, setError] = useState(null);

  // ─── History state ───
  const [history, setHistory] = useState(() => {
    const saved = localStorage.getItem('stylear_mirror_history');
    return saved ? JSON.parse(saved) : [];
  });

  const handlePoseReadyChange = useCallback((ready) => {
    setIsPoseReady(ready);
  }, []);

  // Category switch: filters available items
  const handleSelectCategory = (cat) => {
    setError(null);
    if (product) {
      // Keep the active selection intact until the new cutout is accepted.
      // Re-run shopper extraction on the original, never on a prior cutout.
      if (cat!==product.category) {
        setImportCategory(cat);
        setShopFile(product.file);
      }
      return;
    }
    setGarmentCategory(cat);
    const matchingItem = INVENTORY_ITEMS.find((p) => p.category === cat) || INVENTORY_ITEMS[0];
    setSelectedInventoryItem(matchingItem);
    setSelectedColor(matchingItem.colors[0]);
  };

  // Garment selection
  const handleSelectItem = (item) => {
    setSelectedInventoryItem(item);
    setGarmentCategory(item.category);
    setSelectedColor(item.colors[0]);
    setProduct(null);
    setError(null);
  };

  // Color selection
  const handleSelectColor = (color) => {
    setSelectedColor(color);
    setError(null);
  };

  // Size selection with instant 2D result re-fitting
  const handleSelectSize = async (sz) => {
    setSelectedSize(sz);
    setError(null);
  };
  const handleGarmentUpload=e=>{
    const files=Array.from(e.target.files);
    e.target.value='';
    if(files.length){
      setUploads(files);
      setShopFile(files[0]);
    }
  };

  const handleRemoveCustomGarment = () => {
    setProduct(null);
    const defaultItem = INVENTORY_ITEMS.find((p) => p.category === garmentCategory) || INVENTORY_ITEMS[0];
    setSelectedInventoryItem(defaultItem);
    setSelectedColor(defaultItem.colors[0]);
  };

  // Condition for enabling Try-On execution button
  const isTryOnEnabled = Boolean(garmentImg) && (isPoseReady || overridePose);

  const handleTryOnTrigger=()=>{
    if(mode==='Live fitting') setMode('2D Capture Result');
    setCaptureTrigger(t=>t+1);
  };

  const handleClearHistory = () => {
    if (window.confirm('Clear all try-on history?')) {
      setHistory([]);
      localStorage.removeItem('stylear_mirror_history');
    }
  };

  const availableSizes = ['XS', 'S', 'M', 'L', 'XL'];
  const categoryItems = INVENTORY_ITEMS.filter((item) => item.category === garmentCategory);

  return (
    <div className={`min-h-screen transition-colors duration-300 ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'}`}>
      {/* ── Navbar ── */}
      <header className={`sticky top-0 z-50 backdrop-blur-md border-b transition-colors ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-gray-200 shadow-sm'}`}>
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className={`p-2 rounded-xl transition-all ${isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-gray-100 text-slate-600'}`}
              title="Return to Home"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
              <h1 className="font-black text-sm tracking-widest uppercase bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
                StyleAR Smart Mirror
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSizeChartOpen(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-blue-500' : 'bg-white border-gray-300 text-slate-700 hover:border-blue-500'
              }`}
            >
              <Ruler size={13} className="text-blue-400" />
              Size Guide
            </button>

            <button
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className={`p-2 rounded-xl border transition-all ${isDark ? 'bg-slate-900 border-slate-800 text-amber-400 hover:bg-slate-800' : 'bg-white border-gray-200 text-slate-700 hover:bg-gray-50'}`}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Area ── */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Error notification */}
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-start gap-3 shadow-lg animate-in fade-in duration-200">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{error}</div>
            <button onClick={() => setError(null)} className="text-slate-400 hover:text-white">
              <X size={16} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ── Left Sidebar (Garment & Alignment Controls) ── */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {/* 1. Garment & Inventory Selection */}
            <div className={`p-5 rounded-3xl border transition-all ${isDark ? 'bg-slate-900/60 border-slate-800 shadow-xl' : 'bg-white border-gray-200 shadow-md'}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">1. Garment Selection</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 ${
                  currentVariant.isAvailable
                    ? 'bg-green-500/10 text-green-400 border-green-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}>
                  <CheckCircle2 size={11} /> {isCustomUpload ? 'Your image' : currentVariant.isAvailable ? `In Stock (${currentVariant.stock})` : 'Low Stock'}
                </span>
              </div>

              {/* Category Filter Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-slate-950/70 rounded-2xl border border-slate-800 mb-3.5 shadow-inner">
                {['Tops', 'Bottoms', 'Dresses'].map((cat) => {
                  const count = INVENTORY_ITEMS.filter((i) => i.category === cat).length;
                  const isActive = garmentCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`py-2 px-1 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400'
                          : 'bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800/80'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Garment Image Preview Card */}
              <div className="mb-3 rounded-xl bg-slate-900 px-3 py-3 text-sm text-white">
                <label htmlFor="garment-upload" className="font-bold cursor-pointer text-blue-300 hover:underline">
                  Upload product images
                </label> or paste with Ctrl+V
                {product && <button type="button" className="block mt-2 text-blue-300 hover:underline"
                  onClick={()=>setShopFile(product.file)}>Reprocess original image</button>}
                {uploads.length>1 && <div className="mt-2 flex gap-2 flex-wrap">
                  {uploads.map((file,i)=><button type="button" key={i} title={file.name}
                    aria-pressed={product?.file===file} className="rounded bg-slate-700 px-2 py-1 text-xs aria-pressed:bg-blue-600"
                    onClick={()=>setShopFile(file)}>{file.name.slice(-16)}</button>)}
                  <button className="text-xs underline" onClick={()=>setUploads([])}>Clear list</button>
                </div>}
                <p className="mt-1 text-xs text-slate-300">Copy an image or screenshot, not a link. Processed locally.</p>
              </div>
              {shopFile && <ShopImport file={shopFile} category={importCategory ?? garmentCategory}
                onClose={()=>{setShopFile(null);setImportCategory(null);}}
                onApply={item=>{
                  setError(null);
                  setProduct({...item,file:shopFile});
                  setImportCategory(null);
                  setGarmentCategory(item.category);
                  setShopFile(null);
                }}/>}
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950/60 border border-slate-800 flex items-center justify-center group mb-3">
                <img src={garmentImg} alt={garmentName} className="w-full h-full object-contain p-2" />
                {isCustomUpload && (
                  <button
                    onClick={handleRemoveCustomGarment}
                    className="absolute top-2.5 right-2.5 bg-slate-900/80 hover:bg-slate-950 p-2 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer z-10"
                    title="Reset to inventory preset"
                  >
                    <X size={14} />
                  </button>
                )}
                {/* Variant Tag overlay */}
                <div className="absolute bottom-2 left-2 right-2 bg-slate-950/80 backdrop-blur-md border border-slate-800 px-3 py-1.5 rounded-xl flex items-center justify-between text-[11px]">
                  <span className="font-extrabold text-white truncate max-w-[180px]">{garmentName}</span>
                  <span className="font-bold text-blue-400">{currentVariant.price}</span>
                </div>
              </div>

              {/* Color Selection Chips */}
              {!isCustomUpload && selectedInventoryItem.colors?.length > 0 && (
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                      <Palette size={11} className="text-blue-400" /> Color: <strong className="text-slate-200">{selectedColor.name}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedInventoryItem.colors.map((color) => {
                      const isColorActive = selectedColor.name === color.name;
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => handleSelectColor(color)}
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer ${
                            isColorActive ? 'border-blue-400 scale-110 shadow-md shadow-blue-500/20' : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{ backgroundColor: color.hex }}
                          title={color.name}
                        >
                          {isColorActive && (
                            <Check size={13} className={color.name === 'Crisp White' || color.name === 'Cream Linen' ? 'text-black' : 'text-white'} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Size Selection (XS, S, M, L, XL) */}
              <div className="mb-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                    <Ruler size={11} className="text-blue-400" /> Size Variant:
                  </span>
                  <button
                    onClick={() => setIsSizeChartOpen(true)}
                    className="text-[10px] font-bold text-blue-400 hover:text-blue-300 underline cursor-pointer"
                  >
                    View Size Chart
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {availableSizes.map((sz) => {
                    const isSzActive = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => handleSelectSize(sz)}
                        className={`py-2 text-xs font-black rounded-xl border transition-all cursor-pointer ${
                          isSzActive
                            ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/30 scale-[1.02]'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/50'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
                {/* Fit details badge */}
                <div className="mt-1.5 text-[10px] text-slate-400 flex items-center justify-between px-1">
                  <span>Visual size estimate only</span>
                  <span>Panel width vs M · <strong className="text-blue-400">{Math.round(grades[selectedSize]*100)}%</strong></span>
                </div>

                {/* Real-time size measurement strip in centimeters */}
                {!isCustomUpload && currentVariant.measurements && (
                  <div className="mt-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-1 shadow-inner">
                    {garmentCategory === 'Tops' && (
                      <>
                        <span>Shoulder: <strong className="text-blue-300 font-mono">{currentVariant.measurements.shoulderCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Chest: <strong className="text-blue-300 font-mono">{currentVariant.measurements.chestCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Waist: <strong className="text-blue-300 font-mono">{currentVariant.measurements.waistCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Length: <strong className="text-blue-300 font-mono">{currentVariant.measurements.lengthCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Sleeve: <strong className="text-blue-300 font-mono">{currentVariant.measurements.sleeveCm}cm</strong></span>
                      </>
                    )}
                    {garmentCategory === 'Bottoms' && (
                      <>
                        <span>Waist: <strong className="text-blue-300 font-mono">{currentVariant.measurements.waistCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Hip: <strong className="text-blue-300 font-mono">{currentVariant.measurements.hipCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Inseam: <strong className="text-blue-300 font-mono">{currentVariant.measurements.inseamCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Length: <strong className="text-blue-300 font-mono">{currentVariant.measurements.lengthCm}cm</strong></span>
                      </>
                    )}
                    {garmentCategory === 'Dresses' && (
                      <>
                        <span>Shoulder: <strong className="text-blue-300 font-mono">{currentVariant.measurements.shoulderCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Bust: <strong className="text-blue-300 font-mono">{currentVariant.measurements.bustCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Waist: <strong className="text-blue-300 font-mono">{currentVariant.measurements.waistCm}cm</strong></span>
                        <span className="text-slate-600">•</span>
                        <span>Length: <strong className="text-blue-300 font-mono">{currentVariant.measurements.lengthCm}cm</strong></span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Catalog item picker & Custom Upload toggle */}
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Inventory Catalog</span>
                  <input
                    type="file"
                    id="garment-upload"
                    multiple
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/avif"
                    onChange={handleGarmentUpload}
                    className="hidden"
                  />
                  <label
                    htmlFor="garment-upload"
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-blue-500/40 hover:border-blue-400 text-[10px] font-bold bg-blue-600/15 text-blue-300 hover:text-white cursor-pointer transition-all shadow-sm"
                    title="Choose a product photo"
                  >
                    <Upload size={11} /> Upload image
                  </label>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {categoryItems.map((item) => {
                    const isItemActive = !isCustomUpload && selectedInventoryItem.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col items-center gap-1 group ${
                          isItemActive
                            ? 'bg-blue-600/15 border-blue-500 shadow-md ring-1 ring-blue-500/40'
                            : 'bg-slate-950/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
                        }`}
                        title={item.name}
                      >
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-900/60 flex items-center justify-center">
                          <img src={item.colors[0]?.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        </div>
                        <span className="text-[9px] font-bold text-slate-300 truncate w-full text-center">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2. Alignment & Capture Module */}
            {camera &&
            <div className={`p-5 rounded-3xl border transition-all ${isDark ? 'bg-slate-900/60 border-slate-800 shadow-xl' : 'bg-white border-gray-200 shadow-md'}`}>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                <span>2. Alignment & Capture</span>
                <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
                  isTryOnEnabled ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}>
                  {isTryOnEnabled ? '✔ Person In Section' : '🔒 Locked (No Person)'}
                </span>
              </h3>

              {/* Posture alignment status indicator */}
              <div className="mb-3 p-3 rounded-2xl bg-slate-950/40 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck size={14} className={isPoseReady ? 'text-green-400' : 'text-amber-400'} />
                    {garmentCategory === 'Bottoms' ? 'Lower Body Alignment:' : garmentCategory === 'Dresses' ? 'Whole-Body Alignment:' : 'Upper Body Alignment:'}
                  </span>
                  <span className={`font-bold ${isPoseReady ? 'text-green-400' : 'text-amber-400'}`}>
                    {isPoseReady ? '✔ In Dotted Section' : 'Awaiting Person in Frame...'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                  <label htmlFor="pose-override-checkbox" className="text-[11px] font-semibold text-slate-400 cursor-pointer flex items-center gap-1.5 select-none">
                    <Settings2 size={13} className="text-slate-500" />
                    Manual Alignment Override
                  </label>
                  <input
                    type="checkbox"
                    id="pose-override-checkbox"
                    checked={overridePose}
                    onChange={(e) => setOverridePose(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-700 text-blue-600 focus:ring-blue-500 bg-slate-900 cursor-pointer"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              {mode==='Live fitting' ? (
                <div>
                  <button
                    onClick={handleTryOnTrigger}
                    disabled={!isTryOnEnabled}
                    className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-extrabold text-sm transition-all shadow-lg ${
                      isTryOnEnabled
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white shadow-blue-600/30 hover:scale-[1.01] active:scale-[0.98] cursor-pointer'
                        : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed shadow-none'
                    }`}
                  >
                    <Sparkles size={18} className={isTryOnEnabled ? 'animate-pulse text-white' : 'text-slate-500'} />
                    {isTryOnEnabled ? `Try On ${garmentName} (${selectedSize})` : `Locked • Step into Dotted Section`}
                  </button>
                  {!isTryOnEnabled && (
                    <p className="text-[11px] text-amber-400/90 text-center mt-2.5 font-medium leading-tight">
                      Stand inside the dotted human body silhouette on camera to unlock try-on.
                    </p>
                  )}
                </div>
              ) : (
                <button
                  onClick={()=>setMode('Live fitting')}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-extrabold text-sm bg-slate-800 hover:bg-slate-700 text-white transition-all shadow-md active:scale-98 cursor-pointer"
                >
                  Retake Photo / Back to Camera
                </button>
              )}
            </div>}

            {/* 3. History List */}
            {history.length > 0 && (
              <div className={`p-5 rounded-3xl border transition-all ${isDark ? 'bg-slate-900/60 border-slate-800 shadow-xl' : 'bg-white border-gray-200 shadow-md'}`}>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <History size={14} className="text-blue-400" /> Recent Try-Ons ({history.length})
                  </span>
                  <button
                    onClick={handleClearHistory}
                    className="text-[10px] text-slate-500 hover:text-red-400 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={11} /> Clear
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={()=>setPast(item)}
                      className="aspect-square rounded-xl overflow-hidden border border-slate-800 hover:border-blue-500 cursor-pointer transition-all hover:scale-105 relative group"
                    >
                      <img src={item.resultImg} alt="History" className="w-full h-full object-cover" />
                      <span className="absolute bottom-1 right-1 bg-slate-950/80 px-1 py-0.5 rounded text-[8px] font-black text-blue-300">
                        {item.garmentSize || 'M'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── Right Content Panel: Mirror / AR / Result Viewer ── */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            <div className="flex flex-wrap rounded-2xl bg-slate-900 p-1.5 gap-1">
              {['Live fitting','2D Capture Result','Compare View'].map(name=>
                <button key={name} aria-pressed={mode===name} onClick={()=>{
                  if(name==='Live fitting')setCamera(true);
                  setMode(name);
                }}
                  className={`flex-1 rounded-xl py-2.5 px-2 font-bold text-sm ${mode===name?'bg-blue-600 text-white':'text-slate-300 hover:bg-slate-800'}`}>{name}</button>)}
              {camera && <button className="px-3 text-sm text-blue-200" onClick={()=>{
                setCamera(false);
                setCaptureTrigger(0);
                setIsPoseReady(false);
                setPoseLandmarks(null);
                setPoseStatus('waiting');
                if(mode==='Live fitting')setMode('2D Capture Result');
              }}>Stop camera</button>}
            </div>
            {past && <div className="rounded-xl bg-slate-900 text-white p-3">
              Saved session <button className="float-right" onClick={()=>setPast(null)}>Close</button>
              <img src={past.resultImg} alt="Previously saved try-on" className="max-h-80 mx-auto"/>
            </div>}
            <PhotoResult mode={mode} photo={photo} setPhoto={setPhoto} selection={selection}
              name={garmentName} setPair={setPair} capture={camera ? handleTryOnTrigger : null}/>
            {camera && <div className="relative flex flex-col gap-5">
                <SmartMirrorWebcam
                  key="folded-forearms"
                  onPoseResults={(landmarks, status) => {
                    setPoseLandmarks(landmarks);
                    setPoseStatus(status);
                  }}
                  captureTrigger={captureTrigger}
                  onCapture={(url,lower)=>setPhoto({url,lower})}
                  isReady={isPoseReady || overridePose}
                  category={garmentCategory}
                  preparedGarment={selection.prepared}
                  bottom={bottom}
                  garmentImage={garmentImg}
                  garmentName={garmentName}
                  selectedSize={selectedSize}
                  onTryOnTrigger={handleTryOnTrigger}
                  onAlignmentChange={(aligned) => setIsPoseReady(aligned)}
                />

                <PoseGuidance
                  poseLandmarks={poseLandmarks}
                  poseStatus={poseStatus}
                  onReadyStateChange={handlePoseReadyChange}
                  category={garmentCategory}
                />
            </div>}
          </div>
        </div>
      </main>

      {/* ── Size Chart Modal ── */}
      <SizeChartModal
        isOpen={isSizeChartOpen}
        onClose={() => setIsSizeChartOpen(false)}
        category={garmentCategory}
        selectedSize={selectedSize}
        onSelectSize={(sz) => handleSelectSize(sz)}
      />
    </div>
  );
};

export default SmartMirror;
