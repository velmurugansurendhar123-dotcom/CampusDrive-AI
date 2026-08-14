import React, { useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { 
  Sun, Moon, Languages, Bell, Check
} from 'lucide-react';

export const Settings: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  // Load saved preferences (persisted in this browser)
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem('app_settings') || '{}'); } catch { return {}; }
  })();

  const [language, setLanguage] = useState(saved.language ?? 'English (US)');
  const [successMsg, setSuccessMsg] = useState('');

  // Notification toggles
  const [notifEmail, setNotifEmail] = useState(saved.notifEmail ?? true);
  const [notifDrives, setNotifDrives] = useState(saved.notifDrives ?? true);
  const [notifDeadlines, setNotifDeadlines] = useState(saved.notifDeadlines ?? true);
  const [notifReports, setNotifReports] = useState(saved.notifReports ?? false);

  const handleSaveSettings = () => {
    localStorage.setItem('app_settings', JSON.stringify({
      language, notifEmail, notifDrives, notifDeadlines, notifReports,
    }));
    setSuccessMsg('Settings saved. They will persist on this browser.');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings Console</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Adjust visual themes, update localized language, and filter notification rule configurations.
        </p>
      </div>

      <div className="max-w-3xl space-y-6">
        {/* Theme Settings */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center">
            <Sun className="w-4.5 h-4.5 mr-2 text-indigo-500" />
            Visual Preference
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => { if (theme === 'dark') toggleTheme(); }}
              className={`p-4 border rounded-xl flex flex-col items-center justify-center space-y-2 transition-all cursor-pointer ${
                theme === 'light' 
                  ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold' 
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <Sun className="w-6 h-6" />
              <span className="text-xs">Light Appearance</span>
            </button>

            <button
              onClick={() => { if (theme === 'light') toggleTheme(); }}
              className={`p-4 border rounded-xl flex flex-col items-center justify-center space-y-2 transition-all cursor-pointer ${
                theme === 'dark' 
                  ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold' 
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <Moon className="w-6 h-6" />
              <span className="text-xs">Dark Appearance</span>
            </button>
          </div>
        </div>

        {/* Localizations */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center">
            <Languages className="w-4.5 h-4.5 mr-2 text-indigo-500" />
            Localization & Language
          </h3>

          <div className="max-w-xs">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="English (US)">English (US)</option>
              <option value="English (UK)">English (UK)</option>
              <option value="Spanish">Español</option>
              <option value="French">Français</option>
            </select>
          </div>
        </div>

        {/* Notifications rules */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center">
            <Bell className="w-4.5 h-4.5 mr-2 text-indigo-500" />
            Notification Rules
          </h3>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">Email Digests</span>
                <span className="block text-[10px] text-slate-400 mt-0.5">Receive weekly roundups of placement statistics.</span>
              </div>
              <input
                type="checkbox"
                checked={notifEmail}
                onChange={(e) => setNotifEmail(e.target.checked)}
                className="h-4.5 w-4.5 text-indigo-600 rounded border-slate-300"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">Drive Announcements</span>
                <span className="block text-[10px] text-slate-400 mt-0.5">Alert immediately when a new partner drive is active.</span>
              </div>
              <input
                type="checkbox"
                checked={notifDrives}
                onChange={(e) => setNotifDrives(e.target.checked)}
                className="h-4.5 w-4.5 text-indigo-600 rounded border-slate-300"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">Deadline Alerts</span>
                <span className="block text-[10px] text-slate-400 mt-0.5">Send alert prompts 48 hours prior to drive cutoff dates.</span>
              </div>
              <input
                type="checkbox"
                checked={notifDeadlines}
                onChange={(e) => setNotifDeadlines(e.target.checked)}
                className="h-4.5 w-4.5 text-indigo-600 rounded border-slate-300"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">Dossier Updates</span>
                <span className="block text-[10px] text-slate-400 mt-0.5">Notify when department reports complete compiling.</span>
              </div>
              <input
                type="checkbox"
                checked={notifReports}
                onChange={(e) => setNotifReports(e.target.checked)}
                className="h-4.5 w-4.5 text-indigo-600 rounded border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Save button bar */}
        <div className="flex items-center justify-between pt-4">
          {successMsg && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center">
              <Check className="w-4 h-4 mr-1" />
              {successMsg}
            </span>
          )}
          
          <button
            onClick={handleSaveSettings}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md ml-auto cursor-pointer"
          >
            Save All Configurations
          </button>
        </div>
      </div>
    </div>
  );
};
export default Settings;
