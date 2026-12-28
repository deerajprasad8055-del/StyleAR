import React, { useState } from 'react';
import { Mail, Lock, LogIn, ArrowLeft, UserCircle, AlertCircle, Sun, Moon } from 'lucide-react';
import axios from 'axios';
import {storeURL} from '../store';
import Footer from '../components/Footer';

const LoginPage = ({ onLogin, onBack, onSwitchToRegister, onForgotPassword, theme, setTheme }) => {
  const isDark = theme === 'dark';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(storeURL + '/login', { email, password });
      
      if (response.data.status === 'success') {
        onLogin(response.data.user);
      } else {
        setError(response.data.message);
      }
    } catch (err) {
      setError("Failed to connect to server. Please check if backend is running.");
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden">

      {/* ── Animated Background Image (Ken Burns zoom+pan) ── */}
      <div
        className="auth-bg-image"
        style={{ backgroundImage: isDark ? 'url(/fashion_ar_bg.jpg)' : 'url(/fashion_ar_bg_light.jpg)' }}
      />

      {/* ── Theme-aware overlay ── */}
      <div
        className="absolute inset-0"
        style={{ zIndex: 1, background: isDark ? 'rgba(6,12,26,0.68)' : 'rgba(255,255,255,0.22)' }}
      />

      {/* ── Floating Orbs ── */}
      <div className={`auth-orb-1 absolute top-[15%] left-[10%] w-56 h-56 rounded-full blur-3xl pointer-events-none ${isDark ? 'bg-blue-600/20' : 'bg-blue-300/30'}`} style={{ zIndex: 2 }} />
      <div className={`auth-orb-2 absolute bottom-[20%] right-[8%] w-72 h-72 rounded-full blur-3xl pointer-events-none ${isDark ? 'bg-indigo-600/15' : 'bg-indigo-300/25'}`} style={{ zIndex: 2 }} />
      <div className={`auth-orb-3 absolute top-[55%] left-[60%] w-40 h-40 rounded-full blur-2xl pointer-events-none ${isDark ? 'bg-cyan-500/10' : 'bg-pink-300/20'}`} style={{ zIndex: 2 }} />

      <div className="flex-1 flex items-center justify-center p-4 relative" style={{ zIndex: 3 }}>
      <div className="w-full max-w-md">
        <button
          onClick={onBack}
          className={`flex items-center gap-2 mb-8 transition-colors group ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
        >
          <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
          Back to home
        </button>

        {/* Theme Toggle */}
        <button
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          className={`absolute top-4 right-4 p-2 rounded-xl border transition-all shadow-xl ${isDark ? 'bg-slate-800 border-slate-700 text-yellow-400 hover:bg-slate-700' : 'bg-white/80 border-gray-200 text-slate-600 hover:bg-white'}`}
        >
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <div className={`auth-card-enter transition-all duration-300 border backdrop-blur-xl p-8 md:p-10 rounded-[32px] shadow-2xl ${isDark ? 'bg-slate-900/60 border-blue-500/20 shadow-blue-900/20' : 'bg-white/85 border-gray-100 shadow-gray-200'}`}>

          <div className="text-center mb-10">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-cyan-500 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-blue-600/30">
              <UserCircle size={32} className="text-white" />
            </div>
            <h2 className={`text-3xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Welcome, Customer</h2>
            <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'} text-sm`}>Sign in to your StyleAR account</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Email Address</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/60 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center ml-1">
                <label className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Password</label>
                <button 
                  type="button" 
                  onClick={onForgotPassword}
                  className="text-xs text-blue-400 hover:text-blue-300"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                <input 
                  type="password" 
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/60 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                />
              </div>
            </div>

            <button 
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white font-bold py-4 rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 mt-2 disabled:opacity-50"
            >
              <LogIn size={20} />
              {loading ? 'Signing in...' : 'Customer Sign In'}
            </button>
          </form>

          <p className="text-center mt-8 text-slate-400 text-sm">
            Don't have an account? 
            <button 
              onClick={onSwitchToRegister}
              className="text-blue-400 font-bold ml-1 hover:text-blue-300"
            >
              Sign up
            </button>
          </p>
        </div>
      </div>
      </div>
      <Footer isDark={isDark} />
    </div>
  );
};

export default LoginPage;
