import React, { useState, useEffect } from 'react';
import {
  Shirt, Sparkles, Shield, Zap, User, Settings,
  Sun, Moon, Camera, ShoppingBag, ArrowRight, Star, Lock,
  Globe, TrendingUp
} from 'lucide-react';
import Footer from '../components/Footer';

/* ─────────────────────────────────────────────────────────── */
/*  Animated Floating Particle                                  */
/* ─────────────────────────────────────────────────────────── */
const Particle = ({ style }) => (
  <div
    className="absolute rounded-full pointer-events-none animate-pulse"
    style={style}
  />
);

/* ─────────────────────────────────────────────────────────── */
/*  Stat Badge                                                  */
/* ─────────────────────────────────────────────────────────── */
const StatBadge = ({ value, label, isDark }) => (
  <div className={`flex flex-col items-center px-6 py-4 rounded-2xl border transition-colors backdrop-blur-md ${
    isDark ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white/50 border-white/70 shadow-sm'
  }`}>
    <span className={`text-2xl font-extrabold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent`}>{value}</span>
    <span className={`text-[10px] uppercase tracking-widest font-bold mt-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>{label}</span>
  </div>
);

/* ─────────────────────────────────────────────────────────── */
/*  Feature Card                                                */
/* ─────────────────────────────────────────────────────────── */
const FeatureCard = ({ icon, title, description, isDark, color = 'blue' }) => {
  const colors = {
    yellow: { bg: isDark ? 'bg-yellow-500/10 border-yellow-500/20' : 'bg-yellow-50 border-yellow-100', dot: 'bg-yellow-400' },
    blue:   { bg: isDark ? 'bg-blue-500/10 border-blue-500/20'   : 'bg-blue-50 border-blue-100',     dot: 'bg-blue-400'   },
    green:  { bg: isDark ? 'bg-green-500/10 border-green-500/20' : 'bg-green-50 border-green-100',   dot: 'bg-green-400'  },
  };
  const c = colors[color];
  return (
    <div className={`group p-6 rounded-2xl border transition-all duration-500 hover:scale-[1.03] hover:shadow-xl cursor-default backdrop-blur-md ${
      isDark ? 'glass border-white/8 hover:border-blue-500/40' : 'bg-white/50 border-white/70 shadow-md hover:border-blue-300/60'
    }`}>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 border group-hover:scale-110 transition-transform duration-300 ${c.bg}`}>
        {icon}
      </div>
      <h3 className={`text-sm font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
      <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{description}</p>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────── */
/*  Main Landing Page                                           */
/* ─────────────────────────────────────────────────────────── */
const LandingPage = ({ onGetStarted, onGeneralTryOn, onAdminClick, theme, setTheme }) => {
  const isDark = theme === 'dark';
  const [role, setRole] = useState('customer');
  const [hoveredCard, setHoveredCard] = useState(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const handleAdminToggle = () => {
    setRole('admin');
    if (onAdminClick) onAdminClick();
  };

  const particles = [
    { width: 6, height: 6, top: '15%', left: '8%', background: 'rgba(59,130,246,0.4)', animationDelay: '0s', animationDuration: '3s' },
    { width: 4, height: 4, top: '65%', left: '5%', background: 'rgba(99,102,241,0.35)', animationDelay: '1s', animationDuration: '4s' },
    { width: 8, height: 8, top: '30%', right: '7%', background: 'rgba(59,130,246,0.3)', animationDelay: '0.5s', animationDuration: '3.5s' },
    { width: 5, height: 5, top: '75%', right: '12%', background: 'rgba(167,139,250,0.4)', animationDelay: '2s', animationDuration: '5s' },
    { width: 3, height: 3, top: '50%', left: '15%', background: 'rgba(34,211,238,0.35)', animationDelay: '1.5s', animationDuration: '4.5s' },
  ];

  return (
    <div className={`relative min-h-screen flex flex-col transition-colors duration-300 ${isDark ? 'text-slate-200' : 'text-slate-800'} overflow-hidden`}>

      {/* ── Fixed Background Image (100% width) ── */}
      <div
        className="landing-bg-image"
        style={{ backgroundImage: isDark ? 'url(/fashion_ar_bg.jpg)' : 'url(/fashion_ar_bg_light.jpg)' }}
      />

      {/* ── Theme-aware overlay (fixed so it covers scrolled content too) ── */}
      <div
        className="fixed inset-0"
        style={{ zIndex: 1, background: isDark ? 'rgba(6,12,26,0.72)' : 'rgba(255,255,255,0.40)' }}
      />

      {/* ── Floating Orbs ── */}
      <div className={`auth-orb-1 fixed top-[15%] left-[10%] w-56 h-56 rounded-full blur-3xl pointer-events-none ${isDark ? 'bg-blue-600/20' : 'bg-blue-300/30'}`} style={{ zIndex: 2 }} />
      <div className={`auth-orb-2 fixed bottom-[20%] right-[8%] w-72 h-72 rounded-full blur-3xl pointer-events-none ${isDark ? 'bg-indigo-600/15' : 'bg-indigo-300/25'}`} style={{ zIndex: 2 }} />
      <div className={`auth-orb-3 fixed top-[55%] left-[60%] w-40 h-40 rounded-full blur-2xl pointer-events-none ${isDark ? 'bg-cyan-500/10' : 'bg-pink-300/20'}`} style={{ zIndex: 2 }} />

      {/* ── Floating particles ── */}
      {isDark && particles.map((p, i) => (
        <Particle key={i} style={{ ...p, zIndex: 2 }} />
      ))}

      {/* ── Top Nav Bar ── */}
      <nav className={`fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 py-4 border-b backdrop-blur-xl transition-colors ${
        isDark ? 'border-slate-800/60 bg-slate-900/50' : 'border-gray-200/80 bg-white/70'
      }`}>
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div className="bg-blue-600 p-1.5 rounded-lg shadow-lg shadow-blue-600/30">
            <Shirt size={18} className="text-white" />
          </div>
          <span className={`font-extrabold text-lg tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Style<span className="text-blue-400">AR</span>
          </span>
        </div>

        {/* Center pill tag */}
        <div className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
          isDark ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' : 'bg-blue-50 border-blue-200 text-blue-600'
        }`}>
          <Sparkles size={12} />
          Virtual fitting room
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className={`p-2 rounded-xl border backdrop-blur-md transition-all ${
              isDark ? 'bg-slate-800/60 border-slate-700 text-yellow-400 hover:bg-slate-700' : 'bg-white/80 border-gray-200 text-slate-600 hover:bg-gray-100'
            }`}
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <div className={`flex p-1 rounded-xl border shadow-xl ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-white/80 border-gray-200'}`}>
            <button
              onClick={() => setRole('customer')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                role === 'customer' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : `${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'}`
              }`}
            >
              <User size={14} />
              Customer
            </button>
            <button
              onClick={handleAdminToggle}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                role === 'admin' ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30' : `${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'}`
              }`}
            >
              <Settings size={14} />
              Admin
            </button>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="container mx-auto px-4 pt-36 pb-16 relative z-10 flex-shrink-0">
        <div className={`flex flex-col items-center text-center max-w-4xl mx-auto transition-all duration-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>

          {/* Eyebrow pill */}
          <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium mb-6 border ${
            isDark ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' : 'bg-blue-50 border-blue-200 text-blue-600'
          }`}>
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-ping inline-block opacity-75" />
            Live fitting and photo try-on
          </div>

          {/* Headline */}
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold mb-4 leading-tight tracking-tight">
            <span className={isDark ? 'text-white' : 'text-slate-900'}>Explore</span>
            <br />
            <span className="gradient-text">Virtual Fitting</span>
          </h1>

          <p className={`text-sm sm:text-base md:text-lg mb-8 max-w-2xl leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Upload a garment and see it move with you. Fit it to a single photo and compare both views.
          </p>

          {/* Stats strip */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            <StatBadge value="MediaPipe" label="Tracking"   isDark={isDark} />
            <StatBadge value="WebGL" label="Live fitting"   isDark={isDark} />
            <StatBadge value="FASHN" label="AI photo"   isDark={isDark} />
          </div>
        </div>
      </section>

      {/* ── Section: Choose Experience ── */}
      <section className="container mx-auto px-4 pb-20 relative z-10">
        <div className="text-center mb-10">
          <div className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full border mb-3 animate-pulse ${
            isDark ? 'text-blue-400 border-blue-500/30 bg-blue-500/10' : 'text-blue-600 border-blue-200 bg-blue-50'
          }`}>
            <Sparkles size={12} className="text-blue-400" />
            CORE PROJECT MODULES
          </div>
          <h2 className={`text-2xl sm:text-3xl font-extrabold mb-2 tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Select System Module
          </h2>
          <p className={`text-xs sm:text-sm max-w-md mx-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Open the mirror as a guest or sign in to shop and manage orders.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">

          {/* ── Card 1: General Try-On ── */}
          <div
            id="card-general-tryon"
            onClick={()=>onGeneralTryOn(false)}
            onMouseEnter={() => setHoveredCard('tryon')}
            onMouseLeave={() => setHoveredCard(null)}
            className={`group relative overflow-hidden rounded-3xl border-2 cursor-pointer transition-all duration-500 backdrop-blur-md ${
              isDark
                ? hoveredCard === 'tryon'
                  ? 'border-amber-400 shadow-[0_0_35px_rgba(245,158,11,0.25)] scale-[1.03] bg-slate-900/80'
                  : 'border-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.08)] bg-slate-900/50'
                : hoveredCard === 'tryon'
                  ? 'border-amber-500 shadow-[0_10px_30px_rgba(245,158,11,0.2)] scale-[1.03] bg-white/85'
                  : 'border-amber-300 shadow-[0_4px_15px_rgba(245,158,11,0.06)] bg-white/65'
            }`}
          >
            {/* Glow overlay */}
            <div className={`absolute inset-0 bg-gradient-to-br from-yellow-500/8 via-orange-500/5 to-transparent transition-opacity duration-500 ${hoveredCard === 'tryon' ? 'opacity-100' : 'opacity-0'}`} />
            {/* Top right blob */}
            <div className={`absolute -top-8 -right-8 w-36 h-36 bg-yellow-500/15 blur-3xl rounded-full transition-opacity duration-500 ${hoveredCard === 'tryon' ? 'opacity-100' : 'opacity-0'}`} />

            <div className="relative p-8 flex flex-col h-full">
              {/* Badges row */}
              <div className="flex items-center justify-between mb-6">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  isDark ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-yellow-50 text-yellow-600 border-yellow-200'
                }`}>
                  <Zap size={10} />
                  Free Access
                </span>
                <span className={`flex items-center gap-1 text-[10px] font-extrabold ${isDark ? 'text-amber-400 animate-pulse' : 'text-amber-600'}`}>
                  ⭐ PRIMARY DEMO
                </span>
              </div>

              {/* Icon */}
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 border transition-transform duration-300 group-hover:scale-110 ${
                isDark ? 'bg-yellow-500/10 border-yellow-500/20' : 'bg-yellow-50 border-yellow-100'
              }`}>
                <Camera size={26} className="text-yellow-400" />
              </div>

              <h2 className={`text-xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>General Try-On</h2>
              <p className={`text-sm leading-relaxed mb-5 flex-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Preview clothes with your webcam without signing in. Choose a catalog style or upload a garment image.
              </p>

              <ul className={`space-y-1.5 mb-6 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {['Live sleeve and hand tracking', 'Optional AI photo', 'Before and after comparison'].map(f => (
                  <li key={f} className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-yellow-400 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <div className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all duration-300 text-white shadow-lg ${
                hoveredCard === 'tryon'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 shadow-orange-500/30'
                  : 'bg-gradient-to-r from-amber-600 to-orange-600 shadow-orange-600/20'
              }`}>
                <Camera size={15} />
                Launch General Try-On
                <ArrowRight size={14} className={`transition-transform duration-300 ${hoveredCard === 'tryon' ? 'translate-x-1' : ''}`} />
              </div>
              <button className="mt-3 text-sm font-bold underline underline-offset-4 cursor-pointer"
                onClick={e=>{e.stopPropagation();onGeneralTryOn(true);}}>
                Try a photo without a camera
              </button>
            </div>
          </div>

          {/* ── Card 2: StyleAR Store ── */}
          <div
            id="card-stylear-store"
            onClick={onGetStarted}
            onMouseEnter={() => setHoveredCard('customer')}
            onMouseLeave={() => setHoveredCard(null)}
            className={`group relative overflow-hidden rounded-3xl border-2 cursor-pointer transition-all duration-500 backdrop-blur-md ${
              isDark
                ? hoveredCard === 'customer'
                  ? 'border-blue-400 shadow-[0_0_35px_rgba(59,130,246,0.25)] scale-[1.03] bg-slate-900/80'
                  : 'border-blue-500/40 shadow-[0_0_20px_rgba(59,130,246,0.08)] bg-slate-900/50'
                : hoveredCard === 'customer'
                  ? 'border-blue-500 shadow-[0_10px_30px_rgba(59,130,246,0.2)] scale-[1.03] bg-white/85'
                  : 'border-blue-300 shadow-[0_4px_15px_rgba(59,130,246,0.06)] bg-white/65'
            }`}
          >
            {/* Glow overlay */}
            <div className={`absolute inset-0 bg-gradient-to-br from-blue-600/10 via-indigo-500/8 to-transparent transition-opacity duration-500 ${hoveredCard === 'customer' ? 'opacity-100' : 'opacity-0'}`} />
            {/* Top right blob */}
            <div className={`absolute -top-8 -right-8 w-36 h-36 bg-blue-500/15 blur-3xl rounded-full transition-opacity duration-500 ${hoveredCard === 'customer' ? 'opacity-100' : 'opacity-0'}`} />

            {/* Full Experience ribbon */}
            <div className="absolute top-4 right-4">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-blue-600 text-white shadow-lg shadow-blue-600/30">
                ✦ Full Experience
              </span>
            </div>

            <div className="relative p-8 flex flex-col h-full">
              {/* Badge */}
              <div className="flex items-center mb-6">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  isDark ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-blue-50 text-blue-600 border-blue-200'
                }`}>
                  <Lock size={10} />
                  Sign In Required
                </span>
              </div>

              {/* Icon */}
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 border transition-transform duration-300 group-hover:scale-110 ${
                isDark ? 'bg-blue-600/10 border-blue-500/20' : 'bg-blue-50 border-blue-100'
              }`}>
                <ShoppingBag size={26} className="text-blue-400" />
              </div>

              <h2 className={`text-xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>StyleAR Store</h2>
              <p className={`text-sm leading-relaxed mb-5 flex-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Sign in to unlock the full StyleAR experience — save favourites, manage your shopping cart, place orders, and track deliveries with live status updates.
              </p>

              <ul className={`space-y-1.5 mb-6 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {['Shopping cart & checkout', 'Order tracking & history', 'Email confirmations & OTP reset'].map(f => (
                  <li key={f} className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <div className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white transition-all duration-300 shadow-lg ${
                hoveredCard === 'customer'
                  ? 'bg-gradient-to-r from-blue-500 to-indigo-500 shadow-blue-500/30'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-600 shadow-blue-600/20'
              }`}>
                <User size={15} />
                Login / Register
                <ArrowRight size={14} className={`transition-transform duration-300 ${hoveredCard === 'customer' ? 'translate-x-1' : ''}`} />
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* ── Feature Strip ── */}
      <section className="container mx-auto px-4 pb-20 relative z-10">
        <div className="max-w-4xl mx-auto">
          <div className={`text-center mb-8`}>
            <h2 className={`text-2xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>
              How the mirror works
            </h2>
            <p className={`text-sm ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              Live fitting runs in the browser. Captures and AI photos use the local server.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-2xl mx-auto">
            <FeatureCard
              icon={<Zap size={22} className="text-yellow-400" />}
              title="Live fitting"
              description="Body landmarks and clothing masks guide the garment as you move. Size changes the preview and cannot guarantee a physical fit."
              isDark={isDark}
              color="yellow"
            />
            <FeatureCard
              icon={<Shield size={22} className="text-green-400" />}
              title="Camera and captures"
              description="Live frames stay in your browser. Captures can remain in local history and on the server."
              isDark={isDark}
              color="green"
            />
          </div>
        </div>
      </section>

      {/* ── Tech Stack strip ── */}
      <section className="container mx-auto px-4 pb-24 relative z-10">
        <div className={`max-w-4xl mx-auto rounded-3xl border p-8 backdrop-blur-md ${
          isDark ? 'bg-slate-800/30 border-slate-700/40' : 'bg-white/50 border-white/60 shadow-lg'
        }`}>
          <div className="flex items-center gap-2 mb-6 justify-center">
            <TrendingUp size={16} className="text-blue-400" />
            <span className={`text-xs font-bold uppercase tracking-widest ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              Technology Stack
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {['React 19', 'FastAPI', 'SQLite3', 'MediaPipe', 'Three.js', 'FASHN', 'pygltflib', 'Tailwind CSS', 'Python 3.10+'].map(tech => (
              <span key={tech} className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all hover:scale-105 ${
                isDark ? 'bg-slate-700/50 border-slate-600/50 text-slate-300 hover:border-blue-500/50' : 'bg-gray-50 border-gray-200 text-slate-600 hover:border-blue-300'
              }`}>
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <Footer isDark={isDark} />
    </div>
  );
};

export default LandingPage;
