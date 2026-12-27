import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminLoginPage from './pages/AdminLoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import SmartMirror from './pages/SmartMirror';
import SmartMirrorWebcam from './components/SmartMirrorWebcam';
import PoseGuidance from './components/PoseGuidance';
import ShopImport from './components/ShopImport';
import PhotoResult from './components/PhotoResult';
import { grades } from './liveFit';
import SizeChartModal from './components/SizeChartModal';
import { INVENTORY_ITEMS, getGarmentVariant, SIZE_CHART_SPECS } from './data/garmentInventory';
import { 
  Sparkles, Shirt, Box, ChevronRight, LogOut, User, ArrowLeft, ShoppingCart, 
  Trash2, Check, Sun, Moon, Menu, X, Camera, Upload, Download, History, 
  AlertCircle, CheckCircle2, ShieldCheck, Settings2, Ruler, Palette, Info, Lock 
} from 'lucide-react';



// Main Try-On Application Component (Login Mode with Full Smart Mirror Live Capture & E-Commerce Integration)
const TryOnApp = ({ user, onLogout, theme, setTheme, onNavigate }) => {
  const isDark = theme === 'dark';
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // ─── Inventory Garment & Variant State ───
  const [selectedInventoryItem, setSelectedInventoryItem] = useState(INVENTORY_ITEMS[0]);
  const [selectedColor, setSelectedColor] = useState(INVENTORY_ITEMS[0].colors[0]);
  const [selectedSize, setSelectedSize] = useState('M'); // XS, S, M, L, XL
  const [garmentCategory, setGarmentCategory] = useState(INVENTORY_ITEMS[0].category);
  const [isSizeChartOpen, setIsSizeChartOpen] = useState(false);

  // Keep the active cutout unchanged until the new import is accepted.
  const [product,setProduct]=useState(null);
  const [pending,setPending]=useState(null);
  const [uploads,setUploads]=useState([]);
  const [camera,setCamera]=useState(true);
  const isCustomUpload=!!product;

  // Compute active variant details
  const currentVariant = useMemo(() => {
    if (product) {
      const specs = SIZE_CHART_SPECS[garmentCategory]?.[selectedSize] || SIZE_CHART_SPECS.Tops[selectedSize];
      return {
        garmentId: 'custom',
        name: product.file.name,
        category: garmentCategory,
        type: 'custom',
        price: 'Custom Item',
        description: 'Uploaded user garment image',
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

  // ─── Pose Alignment State ───
  const [poseLandmarks, setPoseLandmarks] = useState(null);
  const [poseStatus, setPoseStatus] = useState('waiting');
  const [isPoseReady, setIsPoseReady] = useState(false);
  const [overridePose, setOverridePose] = useState(false);

  // ─── Capture & Result State ───
  const [captureTrigger, setCaptureTrigger] = useState(0);
  const [photo,setPhoto]=useState(null);
  const [mode,setMode]=useState('Live fitting');
  const [pair,setPair]=useState(null);
  const [archive,setArchive]=useState(null);
  const bottom=garmentCategory==='Tops' ? pair : null;
  const selection=useMemo(()=>({
    image:garmentImg,category:garmentCategory,size:selectedSize,bottom,prepared:product
  }),[garmentImg,garmentCategory,selectedSize,bottom,product]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // ─── Try-On History State ───
  const [history, setHistory] = useState(() => {
    const saved = localStorage.getItem('stylear_mirror_history');
    return saved ? JSON.parse(saved) : [];
  });

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('stylear_mirror_history', JSON.stringify(history));
    } catch (e) {
      console.warn('Failed to save history to localStorage', e);
      if (e.name === 'QuotaExceededError' && history.length > 1) {
        setHistory((prev) => prev.slice(0, prev.length - 1));
      }
    }
  }, [history]);

  const handlePoseReadyChange = useCallback((ready) => {
    setIsPoseReady(ready);
  }, []);

  // ─── Cart & E-Commerce State ───
  const [cart, setCart] = useState(() => {
    const saved = localStorage.getItem('user_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedCartIds, setSelectedCartIds] = useState(() => {
    const saved = localStorage.getItem('user_selected_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [addedToCart, setAddedToCart] = useState(false);

  // Persist cart to localStorage
  useEffect(() => {
    localStorage.setItem('user_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('user_selected_cart', JSON.stringify(selectedCartIds));
  }, [selectedCartIds]);

  // Sync selection if cart changes
  useEffect(() => {
    if (selectedCartIds.length > 0) {
      const validIds = cart.map(i => i.cartId);
      setSelectedCartIds(prev => prev.filter(id => validIds.includes(id)));
    }
  }, [cart]);

  // Steps: 1: Live Smart Mirror Try-On, 5: Shopping Cart, 6: Checkout Details, 7: Order History, 8: Profile
  const [step, setStep] = useState(1);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    const saved = localStorage.getItem('saved_address');
    return saved ? JSON.parse(saved) : { 
      fullName: '', 
      phone: '', 
      addressLine1: '', 
      addressLine2: '', 
      city: '', 
      pincode: '', 
      landmark: '', 
      altPhone: '' 
    };
  });
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [orders, setOrders] = useState([]);

  // Fetch orders from backend
  useEffect(() => {
    if (step === 7 && user?.email) {
      const fetchOrders = async () => {
        try {
          const response = await axios.get(`http://127.0.0.1:8000/orders/${user.email}`);
          const parsedOrders = (response.data.orders || []).map(o => ({
            ...o,
            items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items,
            address: typeof o.address === 'string' ? JSON.parse(o.address) : o.address,
            totalPrice: o.total_price || o.totalPrice
          }));
          setOrders(parsedOrders);
        } catch (err) {
          console.error("Failed to fetch user orders:", err);
        }
      };
      fetchOrders();
    }
  }, [step, user]);

  // Category switch
  const handleSelectCategory = (cat) => {
    if(product){
      if(cat!==product.category)setPending({file:product.file,category:cat});
      return;
    }
    setAddedToCart(false);
    setArchive(null);
    setGarmentCategory(cat);
    setError(null);
    const matchingItem = INVENTORY_ITEMS.find(p=>p.category===cat) || INVENTORY_ITEMS[0];
    setSelectedInventoryItem(matchingItem);
    setSelectedColor(matchingItem.colors[0]);
  };

  // Garment selection
  const handleSelectItem = (item) => {
    setAddedToCart(false);
    setArchive(null);
    setSelectedInventoryItem(item);
    setGarmentCategory(item.category);
    setSelectedColor(item.colors[0]);
    setProduct(null);
    setError(null);
  };

  // Color selection
  const handleSelectColor = (color) => {
    setAddedToCart(false);
    setArchive(null);
    setSelectedColor(color);
    setError(null);
  };

  // PhotoResult reuses the original analysis and cached size comparisons.
  const handleSelectSize = sz => {
    setSelectedSize(sz);
    setAddedToCart(false);
    setError(null);
  };

  const handleGarmentUpload = e => {
    const files=Array.from(e.target.files);
    e.target.value='';
    if(!files.length)return;
    setUploads(files);
    setPending({file:files[0],category:garmentCategory});
  };

  useEffect(()=>{
    if(step!==1 || pending)return;
    const paste=e=>{
      if(e.target.closest?.('input,textarea,[contenteditable=true]'))return;
      const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'));
      if(!file)return;
      e.preventDefault();
      setPending({file,category:garmentCategory});
    };
    window.addEventListener('paste',paste);
    return ()=>window.removeEventListener('paste',paste);
  },[step,pending,garmentCategory]);

  const handleRemoveCustomGarment = () => {
    setAddedToCart(false);
    setArchive(null);
    setProduct(null);
    const defaultItem = INVENTORY_ITEMS.find((p) => p.category === garmentCategory) || INVENTORY_ITEMS[0];
    setSelectedInventoryItem(defaultItem);
    setSelectedColor(defaultItem.colors[0]);
  };

  // Add active garment to Cart
  const addToCart = (variant = currentVariant, size = selectedSize, color = selectedColor) => {
    const item = {
      id: variant.garmentId || selectedInventoryItem.id,
      cartId: Date.now(),
      name: variant.name,
      category: garmentCategory,
      price: variant.price || '$49.99',
      color: variant.colorName || color?.name || 'Default',
      size: size || 'M',
      image: variant.image,
      previewImage: variant.image,
    };
    setCart(prev => [...prev, item]);
    setSelectedCartIds(prev => [...prev, item.cartId]);
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2500);
  };

  const removeFromCart = (cartId) => {
    setCart(cart.filter(item => item.cartId !== cartId));
  };

  // Condition for enabling Try-On execution button
  const isTryOnEnabled = Boolean(garmentImg) && (isPoseReady || overridePose) && !loading;

  // Trigger snapshot capture
  const handleTryOnTrigger = () => {
    if (!garmentImg) {
      setError('Please select or upload a garment image first.');
      return;
    }
    if (!isPoseReady && !overridePose) {
      if (garmentCategory === 'Bottoms') {
        setError('No person detected in lower body dotted section! Please step into view so your hips and legs are aligned inside the dotted silhouette.');
      } else if (garmentCategory === 'Dresses') {
        setError('No person detected in whole-body dotted section! Please step back so your entire silhouette is aligned inside the dotted guide.');
      } else {
        setError('No person detected inside the dotted human body silhouette! Please step into the frame and align inside the dotted silhouette to try on.');
      }
      return;
    }
    setError(null);
    setCaptureTrigger((prev) => prev + 1);
  };

  const handleCapture = (url,lower) => {
    setPhoto({url,lower});
    setArchive(null);
    setMode(current=>current==='Live fitting' ? '2D Capture Result' : current);
    setCaptureTrigger(0);
  };

  const handleClearHistory = () => {
    if (window.confirm('Clear all try-on history?')) {
      setHistory([]);
      localStorage.removeItem('stylear_mirror_history');
    }
  };

  const requestPhoto = () => {
    setError(null);
    setCaptureTrigger(n=>n+1);
  };

  const availableSizes = ['XS', 'S', 'M', 'L', 'XL'];
  const categoryItems = INVENTORY_ITEMS.filter((item) => item.category === garmentCategory);

  return (
    <div className={`min-h-screen transition-colors duration-300 ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'} selection:bg-blue-500/30`}>
      {/* ── Top Header Navigation ── */}
      <header className={`sticky top-0 z-50 backdrop-blur-md border-b transition-colors ${isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-gray-200 shadow-sm'}`}>
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-gray-100 text-slate-600'}`}
              title="Open Menu"
            >
              <Menu size={22} />
            </button>
            <div 
              onClick={() => setStep(1)} 
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <div className="bg-blue-600 p-1.5 rounded-xl shadow-md shadow-blue-600/30 group-hover:scale-105 transition-transform">
                <Shirt className="text-white" size={18} />
              </div>
              <h1 className="font-black text-base tracking-widest uppercase bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Style<span className="text-blue-500">AR</span>
              </h1>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <div className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl bg-slate-900/60 border border-slate-800/80">
            <button
              onClick={() => setStep(1)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                step === 1 
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Camera size={13} />
              <span>Live Smart Mirror</span>
            </button>
            <button
              onClick={() => setStep(5)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                step === 5 
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <ShoppingCart size={13} />
              <span>Cart</span>
              {cart.length > 0 && (
                <span className="bg-blue-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-0.5">
                  {cart.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setStep(7)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                step === 7 
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Box size={13} />
              <span>My Orders</span>
            </button>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsSizeChartOpen(true)}
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                isDark ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-blue-500' : 'bg-white border-gray-300 text-slate-700 hover:border-blue-500'
              }`}
            >
              <Ruler size={13} className="text-blue-400" />
              Size Guide
            </button>

            <button 
              onClick={() => setStep(5)}
              className={`relative p-2 rounded-xl border transition-colors group cursor-pointer ${
                step === 5 
                  ? 'bg-blue-600/20 border-blue-500 text-blue-400' 
                  : isDark ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800' : 'bg-white border-gray-200 text-slate-600 hover:bg-gray-100'
              }`}
              title="View Cart"
            >
              <ShoppingCart size={18} />
              {cart.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] font-bold w-4 h-4 flex items-center justify-center rounded-full shadow-md">
                  {cart.length}
                </span>
              )}
            </button>

            {user ? (
              <button 
                onClick={() => setStep(8)}
                className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  step === 8 
                    ? 'bg-blue-600/20 border-blue-500 text-white' 
                    : isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-gray-200 text-slate-700 hover:bg-gray-50'
                }`}
                title="View Profile"
              >
                <div className="w-5 h-5 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-400 font-bold text-[10px]">
                  {user?.email?.[0]?.toUpperCase() || 'U'}
                </div>
                <span className="text-xs font-bold truncate max-w-[90px]">{user?.email?.split('@')[0]}</span>
              </button>
            ) : null}

            <button
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className={`p-2 rounded-xl border transition-all cursor-pointer ${isDark ? 'bg-slate-900 border-slate-800 text-amber-400 hover:bg-slate-800' : 'bg-white border-gray-200 text-slate-700 hover:bg-gray-50'}`}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {user && (
              <button 
                onClick={onLogout}
                className={`p-2 rounded-xl border transition-colors cursor-pointer ${isDark ? 'bg-slate-900 border-slate-800 hover:bg-red-500/10 text-slate-400 hover:text-red-400 hover:border-red-500/30' : 'bg-white border-gray-200 hover:bg-red-50 text-slate-600 hover:text-red-500'}`}
                title="Logout"
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ── Sidebar Drawer ── */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[100] animate-in fade-in duration-300"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside className={`fixed top-0 left-0 h-full w-80 z-[101] transition-transform duration-300 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} ${isDark ? 'bg-slate-900 border-r border-slate-800' : 'bg-white border-r border-gray-200 shadow-2xl'}`}>
        <div className="p-6 h-full flex flex-col">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-2">
              <div className="bg-blue-600 p-1.5 rounded-lg">
                <Shirt className="text-white" size={18} />
              </div>
              <h2 className={`font-black text-lg ${isDark ? 'text-white' : 'text-slate-900'}`}>StyleAR Navigation</h2>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-gray-100 text-slate-600'}`}
            >
              <X size={20} />
            </button>
          </div>

          <nav className="flex-1 space-y-2">
            {user ? (
              <button 
                onClick={() => { setStep(8); setIsSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl transition-all mb-4 cursor-pointer ${step === 8 ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : isDark ? 'bg-slate-800/50 hover:bg-slate-800 text-slate-200' : 'bg-gray-50 hover:bg-gray-100 text-slate-700'}`}
              >
                <div className="w-10 h-10 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-400 font-bold">
                  <User size={20} />
                </div>
                <div className="text-left min-w-0">
                  <p className="text-sm font-bold truncate">{user?.email?.split('@')[0]}</p>
                  <p className="text-[10px] text-slate-400 uppercase tracking-widest">View Profile</p>
                </div>
              </button>
            ) : null}

            <button 
              onClick={() => { setStep(1); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all cursor-pointer ${step === 1 ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-600 hover:bg-gray-100 hover:text-slate-900'}`}
            >
              <Camera size={20} />
              <span className="font-bold text-sm">Live Smart Mirror (Try-On)</span>
            </button>

            <button 
              onClick={() => { setStep(5); setIsSidebarOpen(false); }}
              className={`w-full flex items-center justify-between p-4 rounded-xl transition-all cursor-pointer ${step === 5 ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-600 hover:bg-gray-100 hover:text-slate-900'}`}
            >
              <div className="flex items-center gap-3">
                <ShoppingCart size={20} />
                <span className="font-bold text-sm">Shopping Cart</span>
              </div>
              {cart.length > 0 && (
                <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {cart.length}
                </span>
              )}
            </button>

            <button 
              onClick={() => { setStep(7); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all cursor-pointer ${step === 7 ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-600 hover:bg-gray-100 hover:text-slate-900'}`}
            >
              <Box size={20} />
              <span className="font-bold text-sm">My Orders</span>
            </button>

            <button 
              onClick={() => { setIsSizeChartOpen(true); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all cursor-pointer ${isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-600 hover:bg-gray-100 hover:text-slate-900'}`}
            >
              <Ruler size={20} />
              <span className="font-bold text-sm">Size Guide &amp; Specs</span>
            </button>

            <div className={`h-px my-4 ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`} />

            <button 
              onClick={() => { setTheme(isDark ? 'light' : 'dark'); }}
              className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all cursor-pointer ${isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-600 hover:bg-gray-100 hover:text-slate-900'}`}
            >
              {isDark ? <Sun size={20} className="text-yellow-400" /> : <Moon size={20} className="text-slate-400" />}
              <span className="font-bold text-sm">Switch to {isDark ? 'Light' : 'Dark'} Mode</span>
            </button>
          </nav>

          <div className="pt-6 border-t border-slate-800 mt-auto">
            <button 
              onClick={onLogout}
              className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all cursor-pointer ${user ? 'text-red-500 hover:bg-red-500/10' : 'text-blue-500 hover:bg-blue-500/10'}`}
            >
              {user ? <LogOut size={20} /> : <User size={20} />}
              <span className="font-bold text-sm">{user ? 'Logout' : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── STEP 1: Live Smart Mirror Try-On Mode (Primary View) ── */}
      {step === 1 && (
        <main className="max-w-7xl mx-auto px-4 py-6">
          {/* Error notification */}
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-start gap-3 shadow-lg animate-in fade-in duration-200">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{error}</div>
              <button onClick={() => setError(null)} className="text-slate-400 hover:text-white cursor-pointer">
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
                    <CheckCircle2 size={11} /> {currentVariant.isAvailable ? `In Stock (${currentVariant.stock})` : 'Low Stock'}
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

                <div className="mb-3 rounded-xl bg-slate-900 p-3 text-sm text-blue-200">
                  <label htmlFor="garment-upload-app" className="underline cursor-pointer">Upload product images</label> or paste with Ctrl+V
                  {product && <button className="block mt-2 underline" onClick={()=>setPending({file:product.file,category:garmentCategory})}>
                    Reprocess original image
                  </button>}
                  {uploads.length>1 && <div className="flex flex-wrap gap-2 mt-2">
                    {uploads.map((file,i)=><button type="button" key={i} title={file.name}
                      className="rounded px-2 py-1 text-xs bg-slate-700 aria-pressed:bg-blue-600"
                      aria-pressed={product?.file===file} onClick={()=>setPending({file,category:garmentCategory})}>
                      {file.name.slice(-16)}
                    </button>)}
                    <button className="underline" onClick={()=>setUploads([])}>Clear list</button>
                  </div>}
                </div>
                {pending && <ShopImport file={pending.file} category={pending.category}
                  onClose={()=>setPending(null)}
                  onApply={item=>{
                    setProduct({...item,file:pending.file});
                    setGarmentCategory(item.category);
                    setPending(null);
                    setAddedToCart(false);
                    setArchive(null);
                    setError(null);
                  }}/>}
                {/* Garment Image Preview Card */}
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

                {/* Quick Add To Cart Button directly on preview card */}
                {isCustomUpload ? <p className="mb-3 text-sm text-slate-400">Personal preview · select a Store item to add it to your cart.</p> :
                <div className="mb-3">
                  <button
                    type="button"
                    onClick={() => addedToCart ? setStep(5) : addToCart()}
                    className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      addedToCart
                        ? 'bg-green-500/20 text-green-400 border border-green-500/40 shadow-sm'
                        : isDark
                        ? 'bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30'
                        : 'bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200'
                    }`}
                  >
                    {addedToCart ? <Check size={14} /> : <ShoppingCart size={14} />}
                    {addedToCart ? 'Added to Cart! (View Cart)' : `Add to Cart (${currentVariant.price})`}
                  </button>
                </div>}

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
                    <span>Drape: <strong className="text-slate-200">{currentVariant.fitLabel}</strong></span>
                    <span>Panel vs M: <strong className="text-blue-400">{Math.round(grades[selectedSize] * 100)}%</strong></span>
                  </div>

                  {/* Real-time size measurement strip in centimeters */}
                  {currentVariant.measurements && (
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
                      id="garment-upload-app" multiple
                      accept="image/jpeg,image/jpg,image/png,image/webp,image/avif"
                      onChange={handleGarmentUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="garment-upload-app"
                      className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-blue-500/40 hover:border-blue-400 text-[10px] font-bold bg-blue-600/15 text-blue-300 hover:text-white cursor-pointer transition-all shadow-sm"
                      title="Choose a garment photo"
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
              <div className={`p-5 rounded-3xl border transition-all ${isDark ? 'bg-slate-900/60 border-slate-800 shadow-xl' : 'bg-white border-gray-200 shadow-md'}`}>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                  <span>2. Alignment &amp; Capture</span>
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
                    <label htmlFor="pose-override-checkbox-app" className="text-[11px] font-semibold text-slate-400 cursor-pointer flex items-center gap-1.5 select-none">
                      <Settings2 size={13} className="text-slate-500" />
                      Manual Alignment Override
                    </label>
                    <input
                      type="checkbox"
                      id="pose-override-checkbox-app"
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
                    onClick={()=>{setCamera(true);setMode('Live fitting');}}
                    className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-extrabold text-sm bg-slate-800 hover:bg-slate-700 text-white transition-all shadow-md active:scale-98 cursor-pointer"
                  >
                    Retake Photo / Back to Camera
                  </button>
                )}
              </div>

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
                        onClick={() => {
                          setArchive(item);
                        }}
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
              <div className="relative flex flex-col gap-5">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap rounded-2xl bg-slate-900 p-1.5 gap-1">
                    {['Live fitting','2D Capture Result','Compare View'].map(tab=>
                      <button key={tab} aria-pressed={mode===tab} onClick={()=>{if(tab==='Live fitting')setCamera(true);setMode(tab);}}
                        className={`flex-1 rounded-xl py-2.5 px-2 font-bold text-sm ${mode===tab?'bg-blue-600 text-white':'text-slate-300 hover:bg-slate-800'}`}>{tab}</button>)}
                    {camera && <button className="px-3 text-sm text-blue-200" onClick={()=>{
                      setCamera(false);
                      setCaptureTrigger(0);
                      setIsPoseReady(false);
                      setPoseLandmarks(null);
                      setPoseStatus('waiting');
                      if(mode==='Live fitting')setMode('2D Capture Result');
                    }}>Stop camera</button>}
                  </div>
                  {archive && <div className="rounded-xl bg-slate-900 text-white p-3">
                    Saved session <button className="float-right" onClick={()=>setArchive(null)}>Close</button>
                    <img src={archive.resultImg} alt="Previously saved try-on" className="max-h-80 mx-auto"/>
                    {archive.capturedImg && <button onClick={()=>handleCapture(archive.capturedImg,null)}>
                      Refit original with selected garment
                    </button>}
                  </div>}
                  {mode!=='Live fitting' && <div className="flex flex-wrap gap-3 items-center justify-between p-3 rounded-xl bg-slate-900 text-white">
                    <span className="text-sm">{garmentName} · {currentVariant.colorName} · {selectedSize}</span>
                    {!isCustomUpload && <button className="rounded-xl px-4 py-2 bg-blue-600 font-bold text-sm"
                      onClick={()=>addedToCart ? setStep(5) : addToCart()}>
                      {addedToCart ? 'View Cart' : 'Add to Cart ('+currentVariant.price+')'}
                    </button>}
                    {bottom && !isCustomUpload && <small className="w-full">Only the selected top is added to the cart.</small>}
                  </div>}
                  <PhotoResult mode={mode} photo={photo} setPhoto={setPhoto} selection={selection}
                    name={garmentName} setPair={setPair} capture={camera ? requestPhoto : null}/>
                </div>

                  {camera && <>
                  <SmartMirrorWebcam
                    preparedGarment={selection.prepared}
                    bottom={bottom}
                    onPoseResults={(landmarks, status) => {
                      setPoseLandmarks(landmarks);
                      setPoseStatus(status);
                    }}
                    captureTrigger={captureTrigger}
                    onCapture={handleCapture}
                    isReady={isPoseReady || overridePose}
                    category={garmentCategory}
                    garmentImage={garmentImg}
                    garmentName={garmentName}
                    selectedSize={selectedSize}
                    onTryOnTrigger={handleTryOnTrigger}
                    onAlignmentChange={(aligned) => setIsPoseReady(aligned)}
                    loading={loading}
                  />

                  <PoseGuidance
                    poseLandmarks={poseLandmarks}
                    poseStatus={poseStatus}
                    onReadyStateChange={handlePoseReadyChange}
                    category={garmentCategory}
                  />
                  </>}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ── STEP 5: Shopping Cart ── */}
      {step === 5 && (
        <main className="container mx-auto px-4 py-8 max-w-4xl">
          <button
            onClick={() => setStep(1)}
            className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-6 transition-colors group cursor-pointer"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Back to Live Smart Mirror
          </button>

          <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-extrabold gradient-text">Your Shopping Cart</h2>
            <p className="text-slate-400 text-sm">{cart.length} items</p>
          </div>

          <div className={`rounded-3xl overflow-hidden border transition-colors duration-300 ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-200'}`}>
            {orderPlaced ? (
              <div className={`p-8 md:p-12 text-center rounded-[32px] transition-colors duration-300 ${isDark ? 'bg-slate-900/40' : 'bg-white shadow-xl border border-gray-100'} animate-in fade-in zoom-in duration-500`}>
                <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-green-500/20">
                  <Check size={32} className="text-white" />
                </div>
                <h3 className={`text-3xl font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Order placed successfully!</h3>
                <p className="text-slate-400 mb-8 max-w-md mx-auto">
                  Confirmation sent to <span className="text-blue-400">{user?.email}</span>. 
                </p>
                
                {/* Tracking Progress */}
                <div className="max-w-2xl mx-auto mb-10">
                  <div className="flex justify-between mb-4">
                    <h4 className="text-sm font-bold uppercase tracking-widest text-slate-500">Track Order</h4>
                    <span className="text-xs text-blue-400 font-mono">AR-{Math.floor(Math.random() * 1000000)}</span>
                  </div>
                  <div className="relative pt-8 pb-4">
                    <div className="absolute top-0 left-0 w-full h-1 bg-slate-800 rounded-full">
                      <div className="absolute top-0 left-0 w-1/3 h-full bg-blue-500 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                    </div>
                    <div className="flex justify-between items-start text-[10px] md:text-xs font-bold uppercase tracking-wider">
                      <div className="flex flex-col items-center gap-2 text-blue-500">
                        <div className="w-3 h-3 rounded-full bg-blue-500 ring-4 ring-blue-500/20"></div>
                        <span>Ordered</span>
                      </div>
                      <div className="flex flex-col items-center gap-2 text-blue-400">
                        <div className="w-3 h-3 rounded-full bg-blue-400 ring-4 ring-blue-400/20"></div>
                        <span>Processing</span>
                      </div>
                      <div className="flex flex-col items-center gap-2 text-slate-600">
                        <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                        <span>Shipped</span>
                      </div>
                      <div className="flex flex-col items-center gap-2 text-slate-600">
                        <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                        <span>Delivered</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 max-w-2xl mx-auto text-left">
                  <div className={`border rounded-2xl p-5 transition-colors duration-300 ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-gray-50 border-gray-200'}`}>
                    <h5 className="text-[10px] font-bold text-slate-500 uppercase mb-3 tracking-widest">Shipping Address</h5>
                    <p className={`font-bold text-sm mb-1 ${isDark ? 'text-white' : 'text-slate-800'}`}>{deliveryAddress.fullName}</p>
                    <p className="text-slate-400 text-xs leading-relaxed">
                      {deliveryAddress.addressLine1}<br />
                      {deliveryAddress.addressLine2 && <>{deliveryAddress.addressLine2}<br /></>}
                      {deliveryAddress.city}, {deliveryAddress.pincode}
                    </p>
                    <p className="text-slate-500 text-[10px] mt-2 italic">Phone: {deliveryAddress.phone}</p>
                  </div>
                  <div className={`border rounded-2xl p-5 transition-colors duration-300 ${isDark ? 'bg-slate-800/40 border-slate-700/50' : 'bg-gray-50 border-gray-200'}`}>
                    <h5 className="text-[10px] font-bold text-slate-500 uppercase mb-3 tracking-widest">Delivery Details</h5>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-slate-500 text-xs">Standard Shipping:</span>
                        <span className="text-green-400 text-xs font-bold">FREE</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 text-xs">Estimated Date:</span>
                        <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>In 3-5 Business Days</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 text-xs">Courier:</span>
                        <span className="text-blue-400 text-xs font-bold">StyleAR Express</span>
                      </div>
                    </div>
                  </div>
                </div>

                <button 
                  onClick={() => {
                    setCart([]);
                    setOrderPlaced(false);
                    setStep(1);
                  }}
                  className="px-10 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-600/20 transform hover:scale-105 active:scale-95 cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            ) : cart.length === 0 ? (
              <div className={`p-20 text-center rounded-[32px] transition-colors duration-300 ${isDark ? 'bg-slate-900/40' : 'bg-white shadow-xl border border-gray-100'}`}>
                <ShoppingCart size={48} className="mx-auto text-slate-700 mb-4 opacity-50" />
                <h3 className={`text-xl font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Your cart is empty</h3>
                <p className="text-slate-500 mb-6">Find something you like and add it to your cart!</p>
                <button 
                  onClick={() => setStep(1)}
                  className="btn-primary px-8 py-3 cursor-pointer"
                >
                  Browse Garments
                </button>
              </div>
            ) : (
              <div className={`divide-y transition-colors duration-300 ${isDark ? 'divide-slate-800 bg-slate-900/40 rounded-[32px] border border-slate-800' : 'divide-gray-100 bg-white shadow-xl rounded-[32px] border border-gray-100'}`}>
                {cart.map((item) => {
                  const isSelected = selectedCartIds.includes(item.cartId);
                  return (
                    <div key={item.cartId} className={`p-6 flex items-center justify-between group transition-colors ${isSelected ? 'bg-blue-500/5' : 'hover:bg-slate-800/20'}`}>
                      <div className="flex items-center gap-6">
                        <input 
                          type="checkbox" 
                          checked={isSelected}
                          onChange={() => {
                            setSelectedCartIds(prev => 
                              prev.includes(item.cartId) 
                                ? prev.filter(id => id !== item.cartId) 
                                : [...prev, item.cartId]
                            );
                          }}
                          className="w-5 h-5 rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-900 cursor-pointer"
                        />
                        <div className={`w-20 h-24 rounded-2xl border overflow-hidden shrink-0 shadow-lg ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-gray-100 border-gray-200'}`}>
                          <img src={item.previewImage} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <h4 className={`font-bold text-lg ${isDark ? 'text-white' : 'text-slate-800'}`}>{item.name}</h4>
                          <p className="text-sm text-slate-500">{item.category} • Color: {item.color || 'Default'}</p>
                          <div className="flex items-center gap-4 mt-2">
                             <div className="flex flex-col">
                                <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Size</span>
                                <select 
                                  value={item.size}
                                  onChange={(e) => {
                                    const newCart = cart.map(c => c.cartId === item.cartId ? {...c, size: e.target.value} : c);
                                    setCart(newCart);
                                  }}
                                  className="bg-slate-800 border border-slate-700 text-white text-xs rounded-lg px-2 py-1 outline-none focus:border-blue-500 cursor-pointer"
                                >
                                  <option>XS</option>
                                  <option>S</option>
                                  <option>M</option>
                                  <option>L</option>
                                  <option>XL</option>
                                </select>
                             </div>
                             <p className="text-blue-400 font-bold mt-4">{item.price || '$49.99'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => removeFromCart(item.cartId)}
                          className="p-3 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"
                          title="Remove from cart"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className={`p-8 transition-colors duration-300 ${isDark ? 'bg-slate-900/50' : 'bg-gray-50'}`}>
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <span className="text-slate-400 font-medium">Selected Items:</span>
                      <span className={`ml-2 font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>{selectedCartIds.length}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 font-medium block text-sm">Total Price:</span>
                      <span className={`text-3xl font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                        ${cart.filter(i => selectedCartIds.includes(i.cartId)).reduce((total, item) => {
                          const price = parseFloat((item.price || '$49.99').replace('$', ''));
                          return total + price;
                        }, 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      if (selectedCartIds.length === 0) {
                        alert("Please select at least one item to checkout.");
                        return;
                      }
                      setStep(6);
                    }}
                    disabled={selectedCartIds.length === 0}
                    className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-4 rounded-2xl shadow-xl shadow-blue-600/20 transition-all transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed cursor-pointer"
                  >
                    Proceed to Checkout ({selectedCartIds.length})
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      {/* ── STEP 6: Checkout Details ── */}
      {step === 6 && (
        <main className="container mx-auto px-4 py-8 max-w-5xl">
          <button
            onClick={() => setStep(5)}
            className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-6 transition-colors group cursor-pointer"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Back to Cart
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-6">
              {/* Delivery Address */}
              <div className={`p-8 rounded-3xl border transition-colors duration-300 ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-200'}`}>
                <div className="flex items-center justify-between mb-6">
                  <h3 className={`text-xl font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                    <Box size={20} className="text-blue-400" />
                    Delivery Details
                  </h3>
                  <button 
                    onClick={() => setDeliveryAddress({ fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', pincode: '', landmark: '', altPhone: '' })}
                    className="text-[10px] font-bold text-slate-500 hover:text-white uppercase tracking-widest transition-colors cursor-pointer"
                  >
                    Clear Fields
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Full Name</label>
                      <input 
                        type="text" 
                        placeholder="John Doe"
                        value={deliveryAddress.fullName}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, fullName: e.target.value})}
                        className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Phone Number</label>
                      <input 
                        type="tel" 
                        placeholder="+1 234 567 890"
                        value={deliveryAddress.phone}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, phone: e.target.value})}
                        className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Address Line 1</label>
                    <input 
                      type="text" 
                      placeholder="House No, Street Name"
                      value={deliveryAddress.addressLine1}
                      onChange={(e) => setDeliveryAddress({...deliveryAddress, addressLine1: e.target.value})}
                      className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Address Line 2 (Optional)</label>
                    <input 
                      type="text" 
                      placeholder="Apartment, Suite, etc."
                      value={deliveryAddress.addressLine2}
                      onChange={(e) => setDeliveryAddress({...deliveryAddress, addressLine2: e.target.value})}
                      className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">City</label>
                      <input 
                        type="text" 
                        placeholder="New York"
                        value={deliveryAddress.city}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, city: e.target.value})}
                        className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Pincode / Zip Code</label>
                      <input 
                        type="text" 
                        placeholder="10001"
                        value={deliveryAddress.pincode}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, pincode: e.target.value})}
                        className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Landmark</label>
                      <input 
                        type="text" 
                        placeholder="Near Central Park"
                        value={deliveryAddress.landmark}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, landmark: e.target.value})}
                        className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Alternative Number</label>
                      <input 
                        type="tel" 
                        placeholder="Optional"
                        value={deliveryAddress.altPhone}
                        onChange={(e) => setDeliveryAddress({...deliveryAddress, altPhone: e.target.value})}
                        className={`w-full border rounded-xl px-4 py-3 outline-none focus:border-blue-500 transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white' : 'bg-gray-50 border-gray-200 text-slate-800'}`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className={`p-8 rounded-3xl border transition-colors duration-300 ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-200'}`}>
                <h3 className={`text-xl font-bold mb-6 flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                  <ShoppingCart size={20} className="text-blue-400" />
                  Payment Method
                </h3>
                <div className="space-y-3">
                  {[
                    { id: 'card', label: 'Credit / Debit Card', icon: '💳' },
                    { id: 'paypal', label: 'PayPal', icon: '🅿️' },
                    { id: 'cod', label: 'Cash on Delivery', icon: '💵' }
                  ].map((method) => (
                    <label 
                      key={method.id}
                      className={`flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all ${
                        paymentMethod === method.id 
                          ? 'border-blue-500 bg-blue-500/10' 
                          : `${isDark ? 'border-slate-800 bg-slate-900/20 hover:border-slate-700' : 'border-gray-200 bg-gray-50 hover:border-gray-300'}`
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input 
                          type="radio" 
                          name="payment" 
                          checked={paymentMethod === method.id}
                          onChange={() => setPaymentMethod(method.id)}
                          className="w-4 h-4 text-blue-600 bg-slate-800 border-slate-700 cursor-pointer"
                        />
                        <span className={`font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{method.label}</span>
                      </div>
                      <span className="text-xl">{method.icon}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className={`p-6 rounded-3xl border sticky top-24 transition-colors duration-300 ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-200'}`}>
                <h3 className={`font-bold text-lg mb-6 ${isDark ? 'text-white' : 'text-slate-800'}`}>Order Summary</h3>
                <div className="space-y-4 mb-6">
                  {cart.filter(item => selectedCartIds.includes(item.cartId)).map((item) => (
                    <div key={item.cartId} className="flex gap-3">
                      <div className="w-12 h-16 rounded-lg overflow-hidden bg-slate-900 border border-slate-800 shrink-0">
                        <img src={item.previewImage} alt={item.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-slate-800'}`}>{item.name}</p>
                        <p className="text-[10px] text-slate-500 uppercase">{item.category} • Size {item.size}</p>
                        <p className="text-blue-400 font-bold text-xs mt-0.5">{item.price || '$49.99'}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-slate-800 pt-4 mb-6">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Subtotal</span>
                    <span className={`font-medium ${isDark ? 'text-white' : 'text-slate-800'}`}>
                      ${cart.filter(i => selectedCartIds.includes(i.cartId)).reduce((total, item) => {
                        const price = parseFloat((item.price || '$49.99').replace('$', ''));
                        return total + price;
                      }, 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Shipping</span>
                    <span className="text-green-400 font-medium">FREE</span>
                  </div>
                  <div className={`flex justify-between text-lg font-bold mt-2 pt-2 border-t ${isDark ? 'border-slate-800/50' : 'border-gray-100'}`}>
                    <span className={`${isDark ? 'text-white' : 'text-slate-800'}`}>Total</span>
                    <span className={`${isDark ? 'text-white' : 'text-slate-800'}`}>
                      ${cart.filter(i => selectedCartIds.includes(i.cartId)).reduce((total, item) => {
                        const price = parseFloat((item.price || '$49.99').replace('$', ''));
                        return total + price;
                      }, 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <button 
                  onClick={async () => {
                    if (!deliveryAddress.fullName || !deliveryAddress.phone || !deliveryAddress.addressLine1 || !deliveryAddress.city || !deliveryAddress.pincode) {
                      alert("Please fill in all required delivery details.");
                      return;
                    }

                    setLoading(true);
                    try {
                      // Save address to localStorage for future use
                      localStorage.setItem('saved_address', JSON.stringify(deliveryAddress));

                      // Create and save the order for Admin to see
                      const selectedItems = cart.filter(item => selectedCartIds.includes(item.cartId));
                      const totalPrice = selectedItems.reduce((total, item) => {
                        const price = parseFloat((item.price || '$49.99').replace('$', ''));
                        return total + price;
                      }, 0).toFixed(2);

                      const orderData = {
                        id: `AR-${Math.floor(Math.random() * 1000000)}`,
                        items: selectedItems,
                        address: deliveryAddress,
                        totalPrice: `$${totalPrice}`,
                        paymentMethod: paymentMethod,
                        customerEmail: user?.email || 'Guest',
                      };

                      // 1. Call Backend to register order
                      const response = await axios.post('http://127.0.0.1:8000/order', orderData);

                      if (response.data.status === 'success' || response.data.status === 'partial_success') {
                        // 2. Save to local storage only if backend acknowledged
                        const newOrder = {
                          ...orderData,
                          timestamp: new Date().toISOString(),
                          status: 'Processing'
                        };

                        const allOrders = JSON.parse(localStorage.getItem('all_orders') || '[]');
                        allOrders.unshift(newOrder);
                        localStorage.setItem('all_orders', JSON.stringify(allOrders));

                        setOrderPlaced(true);
                        setStep(5);
                      } else {
                        alert("Failed to process order. Please try again.");
                      }
                    } catch (error) {
                      console.error("Order failed:", error);
                      alert("Server error. Please check if backend is running.");
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-2xl shadow-xl shadow-blue-600/20 transition-all transform hover:scale-[1.02] cursor-pointer"
                >
                  Place Order
                </button>
              </div>
            </div>
          </div>
        </main>
      )}
      
      {/* ── STEP 7: Order History & Tracking ── */}
      {step === 7 && (
        <main className="container mx-auto px-4 py-8 max-w-4xl">
          <button
            onClick={() => setStep(1)}
            className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-6 transition-colors group cursor-pointer"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Back to Live Smart Mirror
          </button>

          <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-extrabold gradient-text">My Order History</h2>
            <div className="px-4 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-full text-blue-400 text-xs font-bold uppercase tracking-widest">
              Live Tracking
            </div>
          </div>

          <div className="space-y-6">
            {(() => {
              const allUserOrders = orders;
              const itemsPerPage = 5;
              const totalPages = Math.ceil(allUserOrders.length / itemsPerPage);
              const paginatedOrders = allUserOrders.slice((orderPage - 1) * itemsPerPage, orderPage * itemsPerPage);

              if (allUserOrders.length === 0) {
                return (
                  <div className={`p-20 text-center rounded-[32px] border transition-colors duration-300 ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-100'}`}>
                    <Box size={48} className="mx-auto text-slate-700 mb-4 opacity-50" />
                    <h3 className={`text-xl font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>No orders found</h3>
                    <p className="text-slate-500 mb-6">You haven't placed any orders yet. Start shopping in the Live Smart Mirror to see them here!</p>
                    <button onClick={() => setStep(1)} className="btn-primary px-8 py-3 cursor-pointer">Explore Collections</button>
                  </div>
                );
              }

              return (
                <>
                  {paginatedOrders.map((order) => (
                    <div key={order.id} className={`p-6 md:p-8 rounded-[32px] border transition-all group duration-300 ${isDark ? 'glass border-slate-800 hover:border-slate-700' : 'bg-white shadow-xl border-gray-100 hover:border-gray-200'}`}>
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                        <div>
                          <div className="flex items-center gap-3 mb-1">
                            <span className="text-blue-400 font-mono font-bold">{order.id}</span>
                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 border rounded ${isDark ? 'text-slate-500 border-slate-800 bg-slate-900/50' : 'text-slate-400 border-gray-100 bg-gray-50'}`}>
                              {new Date(order.timestamp).toLocaleDateString()}
                            </span>
                          </div>
                          <h4 className={`font-bold text-lg ${isDark ? 'text-white' : 'text-slate-800'}`}>{order.items?.length} Items • {order.totalPrice}</h4>
                        </div>
                        <div className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest ${
                          order.status === 'Processing' ? 'bg-blue-500/10 text-blue-400' : 
                          order.status === 'Shipped' ? 'bg-amber-500/10 text-amber-400' : 
                          'bg-green-500/10 text-green-400'
                        }`}>
                          {order.status}
                        </div>
                      </div>

                      {/* Tracking Visualizer */}
                      <div className="relative pt-6 pb-10 border-t border-slate-800/50">
                        <div className="absolute top-6 left-0 w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div className={`h-full bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.6)] transition-all duration-1000 ${
                            order.status === 'Processing' ? 'w-1/3' : 
                            order.status === 'Shipped' ? 'w-2/3' : 'w-full'
                          }`}></div>
                        </div>
                        <div className="flex justify-between items-start text-[10px] font-black uppercase tracking-tighter md:tracking-widest mt-3">
                          <div className="flex flex-col items-center gap-2 text-blue-500">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-blue-500/20"></div>
                            <span>Placed</span>
                          </div>
                          <div className={`flex flex-col items-center gap-2 ${order.status !== 'Processing' ? 'text-blue-400' : 'text-slate-600'}`}>
                            <div className={`w-2.5 h-2.5 rounded-full ${order.status !== 'Processing' ? 'bg-blue-400 ring-4 ring-blue-400/20' : 'bg-slate-700'}`}></div>
                            <span>Shipped</span>
                          </div>
                          <div className={`flex flex-col items-center gap-2 ${order.status === 'Delivered' ? 'text-green-400' : 'text-slate-600'}`}>
                            <div className={`w-2.5 h-2.5 rounded-full ${order.status === 'Delivered' ? 'bg-green-400 ring-4 ring-green-400/20' : 'bg-slate-700'}`}></div>
                            <span>Delivered</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className={`rounded-2xl p-4 border transition-colors duration-300 ${isDark ? 'bg-slate-900/50 border-slate-800/50' : 'bg-gray-50 border-gray-100'}`}>
                          <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Delivery Address</p>
                          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            {order.address?.fullName}<br/>
                            {order.address?.addressLine1}, {order.address?.city}
                          </p>
                        </div>
                        <div className="flex -space-x-2 items-center justify-end">
                          {order.items?.map((item, i) => (
                            <div key={i} className="w-10 h-12 rounded-lg border border-slate-700 overflow-hidden bg-slate-900 shadow-xl transform transition-transform group-hover:translate-y-[-4px]" title={item.name}>
                              <img src={item.previewImage} alt={item.name} className="w-full h-full object-cover" />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-4 mt-10">
                      <button 
                        disabled={orderPage === 1}
                        onClick={() => setOrderPage(p => p - 1)}
                        className={`px-4 py-2 border rounded-lg text-sm font-bold disabled:opacity-50 transition-all cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700' : 'bg-white border-gray-200 text-slate-700 hover:bg-gray-50'}`}
                      >
                        Previous
                      </button>
                      <span className="text-slate-400 text-sm font-bold">
                        Page {orderPage} of {totalPages}
                      </span>
                      <button 
                        disabled={orderPage === totalPages}
                        onClick={() => setOrderPage(p => p + 1)}
                        className={`px-4 py-2 border rounded-lg text-sm font-bold disabled:opacity-50 transition-all cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700' : 'bg-white border-gray-200 text-slate-700 hover:bg-gray-50'}`}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </main>
      )}

      {/* ── STEP 8: Profile Page ── */}
      {step === 8 && (
        <main className="container mx-auto px-4 py-12">
          <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center gap-4 mb-10">
              <button 
                onClick={() => setStep(1)} 
                className={`p-3 rounded-2xl transition-all cursor-pointer ${isDark ? 'bg-slate-800 text-slate-400 hover:text-white' : 'bg-white text-slate-600 hover:text-slate-900 shadow-sm'}`}
              >
                <ArrowLeft size={20} />
              </button>
              <h2 className={`text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>My Profile</h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Profile Card */}
              <div className={`lg:col-span-1 p-8 rounded-[32px] border transition-all ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-100'}`}>
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-6">
                    <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-blue-500/20 bg-slate-800">
                      {photo?.url?.startsWith('data:image/') ? (
                        <img src={photo.url} alt="Profile" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">
                          <User size={64} />
                        </div>
                      )}
                    </div>
                    <button 
                      onClick={() => setStep(1)}
                      className="absolute bottom-1 right-1 bg-blue-600 w-8 h-8 rounded-full border-4 border-slate-900 flex items-center justify-center text-white hover:bg-blue-500 transition-colors shadow-lg cursor-pointer"
                      title="Open Live Smart Mirror"
                    >
                      <Camera size={14} />
                    </button>
                  </div>
                  <h3 className={`text-xl font-bold mb-1 ${isDark ? 'text-white' : 'text-slate-800'}`}>{user?.email?.split('@')[0]}</h3>
                  <p className="text-sm text-slate-500 mb-6 font-medium">{user?.email}</p>

                  <div className={`w-full p-4 rounded-2xl border ${isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-gray-50 border-gray-100'}`}>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Account Status</p>
                    <p className="text-xs font-bold text-green-400 uppercase">Verified Member</p>
                  </div>
                </div>
              </div>

              {/* Address & Details */}
              <div className="lg:col-span-2 space-y-6">
                <div className={`p-8 rounded-[32px] border transition-all ${isDark ? 'glass border-slate-800' : 'bg-white shadow-xl border-gray-100'}`}>
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <div className="bg-blue-600/20 p-2 rounded-xl">
                        <Box className="text-blue-400" size={20} />
                      </div>
                      <h4 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>Delivery Information</h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Full Name</p>
                      <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{deliveryAddress.fullName || 'Not provided'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Contact Phone</p>
                      <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{deliveryAddress.phone || 'Not provided'}</p>
                    </div>
                    <div className="md:col-span-2 space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Street Address</p>
                      <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                        {deliveryAddress.addressLine1}
                        {deliveryAddress.addressLine2 && `, ${deliveryAddress.addressLine2}`}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">City &amp; ZIP</p>
                      <p className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                        {deliveryAddress.city}{deliveryAddress.pincode && ` - ${deliveryAddress.pincode}`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-10 pt-8 border-t border-slate-800/50">
                    <button 
                      onClick={() => setStep(6)}
                      className="w-full btn-primary py-4 rounded-2xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      Change Delivery Address
                    </button>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => setStep(7)}
                    className={`p-6 rounded-[24px] border flex flex-col items-center gap-3 transition-all cursor-pointer ${isDark ? 'bg-slate-800/30 border-slate-800 hover:border-slate-700' : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm'}`}
                  >
                    <ShoppingCart className="text-blue-400" size={24} />
                    <span className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Order History</span>
                  </button>
                  <button 
                    onClick={() => setStep(1)}
                    className={`p-6 rounded-[24px] border flex flex-col items-center gap-3 transition-all cursor-pointer ${isDark ? 'bg-slate-800/30 border-slate-800 hover:border-slate-700' : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm'}`}
                  >
                    <Shirt className="text-purple-400" size={24} />
                    <span className={`text-sm font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Live Smart Mirror</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ── Global Size Chart Modal ── */}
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

function App() {
  const [currentPage, setCurrentPage] = useState('landing');
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'light';
  });
  const [mirrorReferrer, setMirrorReferrer] = useState('landing');

  // Synchronize theme with localStorage and root HTML element
  React.useEffect(() => {
    localStorage.setItem('theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.style.colorScheme = 'light';
    }
  }, [theme]);

  const handleLogin = (userData) => {
    setUser(userData);
    if (userData.role === 'admin') {
      setCurrentPage('admin-dashboard');
    } else {
      setCurrentPage('app');
    }
  };

  const handleRegister = (userData) => {
    setUser(userData);
    setCurrentPage('app');
  };

  const handleLogout = () => {
    setUser(null);
    setCurrentPage('landing');
  };

  return (
    <>
      {currentPage === 'landing' && (
        <LandingPage 
          onGetStarted={() => setCurrentPage('login')} 
          onGeneralTryOn={(photoOnly=false) => {
            setUser(null); 
            setMirrorReferrer('landing'); 
            setCurrentPage(photoOnly ? 'photo-mirror' : 'mirror');
          }}
          onAdminClick={() => setCurrentPage('admin-login')}
          theme={theme}
          setTheme={setTheme}
        />
      )}
      
      {currentPage === 'login' && (
        <LoginPage 
          onLogin={handleLogin} 
          onBack={() => setCurrentPage('landing')}
          onSwitchToRegister={() => setCurrentPage('register')}
          onForgotPassword={() => setCurrentPage('forgot-password')}
          theme={theme}
          setTheme={setTheme}
        />
      )}
      
      {currentPage === 'forgot-password' && (
        <ForgotPasswordPage 
          onBack={() => setCurrentPage('login')}
          theme={theme}
          setTheme={setTheme}
        />
      )}
      
      {currentPage === 'register' && (
        <RegisterPage 
          onRegister={handleRegister} 
          onBack={() => setCurrentPage('landing')}
          onSwitchToLogin={() => setCurrentPage('login')}
          theme={theme}
          setTheme={setTheme}
        />
      )}
      
      {currentPage === 'app' && (
        <TryOnApp 
          user={user} 
          onLogout={handleLogout} 
          theme={theme} 
          setTheme={setTheme} 
          onNavigate={(page) => {
            if (page === 'mirror') {
              setMirrorReferrer('app');
            }
            setCurrentPage(page);
          }} 
        />
      )}

      {currentPage === 'admin-login' && (
        <AdminLoginPage 
          onLogin={handleLogin} 
          onBack={() => setCurrentPage('landing')}
          theme={theme}
          setTheme={setTheme}
        />
      )}

      {currentPage === 'admin-dashboard' && (
        <AdminDashboard 
          onLogout={handleLogout} 
          theme={theme} 
          setTheme={setTheme} 
        />
      )}

      {(currentPage === 'mirror' || currentPage === 'photo-mirror') && (
        <SmartMirror 
          photoOnly={currentPage==='photo-mirror'}
          onBack={() => setCurrentPage(mirrorReferrer)} 
          theme={theme}
          setTheme={setTheme}
        />
      )}
    </>
  );
}

export default App;
