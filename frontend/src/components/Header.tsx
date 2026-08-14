import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { notificationService } from '../services/api';
import { Notification } from '../types';
import { 
  Sun, Moon, Bell, Menu, ChevronDown, Check, RefreshCw, AlertCircle, Calendar, MessageSquare
} from 'lucide-react';

interface HeaderProps {
  onMenuToggle: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuToggle }) => {
  const { user, switchRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);

  // Fetch notifications
  useEffect(() => {
    const fetchNotifs = async () => {
      const list = await notificationService.getAll();
      setNotifications(list);
    };
    fetchNotifs();
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleMarkOneRead = async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleRoleSwitch = async (role: 'Admin' | 'Coordinator' | 'Student') => {
    await switchRole(role);
    setShowRoleDropdown(false);
  };

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'Company Alerts':
        return <AlertCircle className="w-4 h-4 text-indigo-500" />;
      case 'Deadline Alerts':
        return <Calendar className="w-4 h-4 text-rose-500" />;
      default:
        return <MessageSquare className="w-4 h-4 text-emerald-500" />;
    }
  };

  return (
    <header className="h-16 px-6 bg-white/80 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
      {/* Mobile Menu Trigger & Breadcrumbs */}
      <div className="flex items-center space-x-4">
        <button 
          onClick={onMenuToggle}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="hidden sm:flex items-center space-x-2 text-sm">
          <span className="text-slate-400 font-medium">CampusDrive AI</span>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-slate-600 dark:text-slate-300 font-semibold capitalize">
            {user?.role === 'Coordinator' ? 'Placement Dashboard' : `${user?.role} Portal`}
          </span>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex items-center space-x-3.5">
        {/* Role Switcher (Demo helper) */}
        <div className="relative">
          <button
            onClick={() => setShowRoleDropdown(!showRoleDropdown)}
            className="flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/30 hover:bg-indigo-100/50 dark:hover:bg-indigo-900/50 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin-slow" />
            <span>Role: {user?.role === 'Coordinator' ? 'Placement Coord' : user?.role}</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          
          {showRoleDropdown && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowRoleDropdown(false)} />
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-20 py-1.5 transform origin-top-right transition-all">
                <p className="px-3 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">Simulate Role</p>
                {(['Coordinator', 'Student', 'Admin'] as const).map((roleOption) => (
                  <button
                    key={roleOption}
                    onClick={() => handleRoleSwitch(roleOption)}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                  >
                    <span>{roleOption === 'Coordinator' ? 'Placement Coordinator' : roleOption}</span>
                    {user?.role === roleOption && <Check className="w-4 h-4 text-indigo-500" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        {/* Notification Bell Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowNotifDropdown(!showNotifDropdown)}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors relative"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifDropdown && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowNotifDropdown(false)} />
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-20 overflow-hidden">
                <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
                  <h4 className="font-semibold text-slate-900 dark:text-white">Notifications</h4>
                  {unreadCount > 0 && (
                    <button 
                      onClick={handleMarkAllRead}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-sm">
                      No notifications yet
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div 
                        key={notif.id} 
                        className={`p-3.5 transition-colors ${notif.read ? 'bg-transparent' : 'bg-slate-50/50 dark:bg-indigo-950/10'}`}
                      >
                        <div className="flex items-start space-x-3">
                          <div className="mt-0.5 p-1 rounded-md bg-slate-100 dark:bg-slate-800">
                            {getNotifIcon(notif.type)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{notif.title}</p>
                              {!notif.read && (
                                <button 
                                  onClick={() => handleMarkOneRead(notif.id)}
                                  className="w-2 h-2 rounded-full bg-indigo-500" 
                                  title="Mark as read"
                                />
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{notif.description}</p>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 block mt-1">
                              {new Date(notif.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Divider */}
        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

        {/* User Badge */}
        <div className="flex items-center space-x-2">
          <img 
            src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=256'} 
            alt={user?.name}
            className="w-8 h-8 rounded-full object-cover ring-2 ring-indigo-500/10"
          />
        </div>
      </div>
    </header>
  );
};
export default Header;
