import React, { useState } from 'react';
import { Mail, Lock, ArrowLeft, ShieldCheck, Key, CheckCircle, AlertCircle, Sun, Moon } from 'lucide-react';
import axios from 'axios';
import Footer from '../components/Footer';

const ForgotPasswordPage = ({ onBack, theme, setTheme }) => {
  const isDark = theme === 'dark';
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState(1); // 1: Email, 2: OTP & New Password, 3: Success
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://127.0.0.1:8000/forgot-password', { email });
      if (response.data.status === 'success') {
        setStep(2);
      } else {
        setError(response.data.message);
      }
    } catch (err) {
      setError("Failed to connect to server. Please ensure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://127.0.0.1:8000/reset-password', {
        email,
        otp,
        new_password: newPassword
      });
      if (response.data.status === 'success') {
        setStep(3);
      } else {
        setError(response.data.message);
      }
    } catch (err) {
      setError("Reset failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen flex flex-col transition-colors duration-300"
      style={{
        backgroundImage: isDark ? 'url(/fashion_ar_bg.jpg)' : 'url(/fashion_ar_bg_light.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Theme-aware overlay */}
      <div
        className="absolute inset-0 backdrop-blur-[1px]"
        style={{ zIndex: 0, background: isDark ? 'rgba(6,12,26,0.72)' : 'rgba(255,255,255,0.18)' }}
      />

      <div className="flex-1 flex items-center justify-center p-4 relative overflow-hidden" style={{ zIndex: 1 }}>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-blue-400/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {step !== 3 && (
          <button 
            onClick={onBack}
            className={`flex items-center gap-2 mb-8 transition-colors group ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'}`}
          >
            <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
            Back to login
          </button>
        )}

        {/* Theme Toggle */}
        <button
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          className={`absolute top-0 right-0 p-2 rounded-xl border transition-all shadow-xl ${isDark ? 'bg-slate-800 border-slate-700 text-yellow-400 hover:bg-slate-700' : 'bg-white border-gray-200 text-slate-600 hover:bg-gray-100'}`}
        >
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <div className={`transition-all duration-300 border backdrop-blur-xl p-8 md:p-10 rounded-[32px] shadow-2xl ${isDark ? 'bg-slate-900/60 border-blue-500/20 shadow-blue-900/20' : 'bg-white border-gray-100 shadow-gray-200'}`}>
          
          {step === 1 && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="text-center mb-10">
                <div className="w-16 h-16 bg-blue-500/20 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-blue-500/30">
                  <ShieldCheck size={32} className="text-blue-400" />
                </div>
                <h2 className={`text-2xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Reset Password</h2>
                <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'} text-sm`}>Enter your email to receive a verification code</p>
              </div>

              <form onSubmit={handleSendOTP} className="space-y-6">
                {error && (
                  <div className="flex items-center gap-2 text-red-400 bg-red-400/10 p-3 rounded-xl border border-red-400/20 text-xs">
                    <AlertCircle size={16} />
                    {error}
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                    <input 
                      type="email" 
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/40 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500'}`}
                    />
                  </div>
                </div>
                <button 
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50"
                >
                  {loading ? 'Sending...' : 'Send OTP'}
                </button>
              </form>
            </div>
          )}

          {step === 2 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-500">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-blue-500/20 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-blue-500/30">
                  <Key size={32} className="text-blue-400" />
                </div>
                <h2 className={`text-2xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Verify OTP</h2>
                <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'} text-sm`}>We sent a code to <span className="text-blue-400">{email}</span></p>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                {error && (
                  <div className="flex items-center gap-2 text-red-400 bg-red-400/10 p-3 rounded-xl border border-red-400/20 text-xs">
                    <AlertCircle size={16} />
                    {error}
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Verification Code</label>
                  <input 
                    type="text" 
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className={`w-full border rounded-xl py-3 px-4 outline-none text-center text-2xl font-mono tracking-[10px] transition-all ${isDark ? 'bg-slate-800/40 border-slate-700 text-white focus:border-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 focus:border-blue-500'}`}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">New Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                    <input 
                      type="password" 
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/40 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500'}`}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Confirm Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                    <input 
                      type="password" 
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full border rounded-xl py-3 pl-12 pr-4 outline-none transition-all ${isDark ? 'bg-slate-800/40 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500' : 'bg-gray-50 border-gray-200 text-slate-800 placeholder-slate-400 focus:border-blue-500'}`}
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50 mt-4"
                >
                  {loading ? 'Resetting...' : 'Reset Password'}
                </button>
              </form>
            </div>
          )}

          {step === 3 && (
            <div className="text-center py-4 animate-in zoom-in duration-500">
              <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                <CheckCircle size={48} className="text-green-500" />
              </div>
              <h2 className={`text-2xl font-extrabold mb-2 ${isDark ? 'text-white' : 'text-slate-800'}`}>Password Updated!</h2>
              <p className={`${isDark ? 'text-slate-400' : 'text-slate-500'} mb-8`}>Your password has been reset successfully. You can now login with your new password.</p>
              <button 
                onClick={onBack}
                className={`w-full font-bold py-4 rounded-xl transition-all ${isDark ? 'bg-white text-slate-900 hover:bg-slate-100' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
              >
                Go to Login
              </button>
            </div>
          )}
        </div>
      </div>
      </div>
      <Footer isDark={isDark} />
    </div>
  );
};

export default ForgotPasswordPage;
