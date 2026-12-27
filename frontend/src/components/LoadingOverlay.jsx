import React from 'react';

const LoadingOverlay = ({ status }) => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-md">
      <div className="relative w-24 h-24 mb-8">
        <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div>
        <div className="absolute inset-4 border-4 border-indigo-500 rounded-full border-b-transparent animate-spin-slow"></div>
      </div>
      <h2 className="text-2xl font-bold gradient-text animate-pulse mb-2">
        {status || 'Processing AI Magic...'}
      </h2>
      <p className="text-slate-400 max-w-xs text-center">
        Our cloud GPUs are generating your 2D try-on and reconstructing the 3D geometry. This may take 20-30 seconds.
      </p>
      
      <style>{`
        .animate-spin-slow {
          animation: spin 3s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default LoadingOverlay;
