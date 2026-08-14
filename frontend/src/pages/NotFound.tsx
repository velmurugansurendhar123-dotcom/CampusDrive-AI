import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, ArrowLeft } from 'lucide-react';

export const NotFound: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6 text-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col items-center space-y-5 animate-scale-up">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 flex items-center justify-center shadow-inner">
          <HelpCircle className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white">404</h1>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-350 mt-1">Route Not Found</p>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            The page you are trying to visit might have been renamed, removed, or is temporarily offline.
          </p>
        </div>
        <Link
          to="/"
          className="w-full flex items-center justify-center p-3 bg-indigo-650 hover:bg-indigo-750 text-white rounded-2xl text-xs font-bold shadow-md hover:shadow-indigo-500/10 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
};
export default NotFound;
