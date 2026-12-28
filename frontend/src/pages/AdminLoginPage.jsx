import React, { useState } from 'react';
import { Mail, Lock, Shield, ArrowLeft, AlertCircle, Sun, Moon } from 'lucide-react';
import Footer from '../components/Footer';
import {storeURL} from '../store';

const AdminLoginPage = ({ onLogin, onBack, theme, setTheme }) => {
  const isDark = theme === 'dark';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const response = await fetch(storeURL + '/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email, password})
      });
      const result = await response.json();
      if (response.ok && result.status === 'success' && result.user?.role === 'admin') {
        onLogin(result.user);
      } else {
        setError('Invalid admin credentials. Please try again.');
      }
    } catch {
      setError('Cannot reach the local login service.');
    }
  };

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${isDark ? 'bg-[#0f172a]' : 'bg-gray-50'}`}>
      <div className="flex-1 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-purple-700/20 blur-[140px] rounded-full pointer-events-none"></div>
      <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-indigo-600/10 blur-[100px] rounded-full pointer-events-none"></div>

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

        <div className={`transition-all duration-300 border backdrop-blur-xl p-8 md:p-10 rounded-[32px] shadow-2xl ${isDark ? 'bg-slate-900/60 border-purple-500/20 shadow-purple-900/20' : 'bg-white border-gray-100 shadow-gray-200'}`}>
          {/* Header */}
          <div className="text-center mb-10">
            <div className="w-16 h-16 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-purple-600/30">
              <Shield size={32} className="text-white" />
            </div>
            <h2 className={`text-3xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Welcome, Admin</h2>
            <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'} text-sm`}>Access the Admin Control Panel</p>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl mb-6">
              <AlertCircle size={16} className="shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Admin Email</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-purple-400" size={18} />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin email"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/60 border-slate-700 text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500'}`}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={`text-sm font-medium ml-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-purple-400" size={18} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/60 border-slate-700 text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500'}`}
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-4 rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-purple-600/30 mt-2"
            >
              <Shield size={20} />
              Admin Sign In
            </button>
          </form>

          <p className="text-center mt-8 text-slate-500 text-xs">
            Admin access only. Unauthorized access is prohibited.
          </p>
        </div>
      </div>
      </div>
      <Footer isDark={isDark} />
    </div>
  );
};

export default AdminLoginPage;
