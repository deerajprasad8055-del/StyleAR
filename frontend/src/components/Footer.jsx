import React from 'react';
import { Shirt, Github, Mail, Heart } from 'lucide-react';

const Footer = ({ isDark = true }) => {
  const year = new Date().getFullYear();
  return (
    <footer className={`relative z-10 border-t mt-auto transition-colors duration-300 ${
      isDark ? 'border-slate-800/60 bg-slate-900/40 backdrop-blur-md' : 'border-gray-200 bg-white/80 backdrop-blur-md'
    }`}>
      <div className="container mx-auto px-6 py-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">

          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="bg-blue-600 p-1.5 rounded-lg shadow-lg shadow-blue-600/30">
              <Shirt size={16} className="text-white" />
            </div>
            <span className={`font-extrabold text-sm tracking-tight ${isDark ? 'text-white' : 'text-slate-800'}`}>
              Style<span className="text-blue-400">AR</span>
            </span>
            <span className={`hidden sm:inline text-xs ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>
              — AI-Powered Virtual Try-On
            </span>
          </div>

          {/* Center copyright */}
          <p className={`text-xs flex items-center gap-1.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            © {year} StyleAR · Made with
            <Heart size={11} className="text-red-400 fill-red-400" />
            for the future of fashion
          </p>

          {/* Links */}
          <div className="flex items-center gap-4">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className={`p-2 rounded-lg transition-all ${
                isDark ? 'text-slate-500 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-800 hover:bg-gray-100'
              }`}
              title="GitHub"
            >
              <Github size={16} />
            </a>
            <a
              href="mailto:support@stylear.ai"
              className={`p-2 rounded-lg transition-all ${
                isDark ? 'text-slate-500 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-800 hover:bg-gray-100'
              }`}
              title="Contact"
            >
              <Mail size={16} />
            </a>
            <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${
              isDark ? 'bg-slate-800 text-slate-500' : 'bg-gray-100 text-slate-400'
            }`}>
              Academic Demo
            </span>
          </div>

        </div>
      </div>
    </footer>
  );
};

export default Footer;
