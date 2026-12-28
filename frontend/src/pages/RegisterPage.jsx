import React, { useState } from 'react';
import { Mail, Lock, User, UserPlus, ArrowLeft, Sun, Moon } from 'lucide-react';
import axios from 'axios';
import {storeURL} from '../store';
import Footer from '../components/Footer';

const RegisterPage = ({ onRegister, onBack, onSwitchToLogin, theme, setTheme }) => {
  const isDark = theme === 'dark';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const response = await axios.post(storeURL + '/register', { name, email, password });
      
      if (response.data.status === 'success') {
        onRegister(response.data.user);
      } else {
        alert(response.data.message);
      }
    } catch (err) {
      alert("Registration failed. Please check if backend is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen flex flex-col transition-colors duration-300"
      style={{
        backgroundImage: isDark ? 'url(/fashion_ar_bg.jpg)' : 'url(/fashion_ar_bg_light.jpg)',
        backgroundSize: '100% 100%',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Theme-aware overlay */}
      <div
        className="absolute inset-0 backdrop-blur-[1px]"
        style={{ zIndex: 0, background: isDark ? 'rgba(6,12,26,0.72)' : 'rgba(255,255,255,0.18)' }}
      />

      <div className="flex-1 flex items-center justify-center p-4 relative overflow-hidden" style={{ zIndex: 1 }}>
      {/* Ambient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-indigo-400/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-slate-400 hover:text-white mb-8 transition-colors group"
        >
          <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
          Back to home
        </button>

        {/* Theme Toggle */}
        <button
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          className={`absolute top-0 right-0 p-2 rounded-xl border transition-all shadow-xl ${isDark ? 'bg-slate-800 border-slate-700 text-yellow-400 hover:bg-slate-700' : 'bg-white border-gray-200 text-slate-600 hover:bg-gray-100'}`}
        >
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <div className={`transition-all duration-300 border backdrop-blur-xl p-8 md:p-10 rounded-[32px] shadow-2xl ${isDark ? 'glass border-white/10 shadow-indigo-900/10' : 'bg-white border-gray-100 shadow-gray-200'}`}>
          <div className="text-center mb-10">
            <h2 className={`text-3xl font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Create Account</h2>
            <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Join the future of digital fashion</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Full Name</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input 
                  type="text" 
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Email Address</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input 
                  type="password" 
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-900/50 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'}`}
                />
              </div>
            </div>

            <div className="pt-2">
              <button 
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 disabled:opacity-50"
              >
                <UserPlus size={20} />
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>
            </div>
          </form>

          <p className="text-center mt-8 text-slate-400 text-sm">
            Already have an account? 
            <button 
              onClick={onSwitchToLogin}
              className="text-blue-400 font-bold ml-1 hover:text-blue-300"
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
      </div>
      <Footer isDark={isDark} />
    </div>
  );
};

export default RegisterPage;
