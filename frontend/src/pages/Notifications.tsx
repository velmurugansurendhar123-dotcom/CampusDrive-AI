import React, { useState, useEffect } from 'react';
import { notificationService } from '../services/api';
import { Notification, NotificationType } from '../types';
import { 
  Bell, CheckCircle2, AlertCircle, Calendar, MessageSquare, 
  Trash2, MailOpen, Filter
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

export const Notifications: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeFilter, setActiveFilter] = useState<'All' | NotificationType>('All');
  const [loading, setLoading] = useState(true);

  const fetchNotifs = async () => {
    setLoading(true);
    try {
      const list = await notificationService.getAll();
      setNotifications(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifs();
  }, []);

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const filteredNotifs = notifications.filter(n => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Alert' && n.type === 'Alert') return true;
    if (activeFilter === 'Deadline' && n.type === 'Deadline Alerts') return true;
    return n.type === activeFilter;
  });

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'Company Alerts':
      case 'Alert':
        return <AlertCircle className="w-5 h-5 text-indigo-500" />;
      case 'Deadline Alerts':
        return <Calendar className="w-5 h-5 text-rose-500" />;
      default:
        return <MessageSquare className="w-5 h-5 text-emerald-500" />;
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notification Hub</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Browse corporate recruitment alerts, registration cut-offs, and critical system warnings.
          </p>
        </div>
        
        <button
          onClick={handleMarkAllRead}
          disabled={notifications.filter(n => !n.read).length === 0}
          className="flex items-center px-4 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-semibold border border-indigo-150 dark:border-indigo-900/30 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <MailOpen className="w-4 h-4 mr-1.5" />
          Mark All Read
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Side: Filter Options */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs h-fit space-y-4">
          <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Filter Messages</span>
          
          <div className="flex flex-col space-y-2">
            {[
              { id: 'All', label: 'All Notifications', count: notifications.length },
              { id: 'Alert', label: 'Company Alerts', count: notifications.filter(n => n.type === 'Alert' || n.type === 'Company Alerts').length },
              { id: 'Deadline Alerts', label: 'Deadline Warnings', count: notifications.filter(n => n.type === 'Deadline Alerts').length },
              { id: 'General', label: 'General Updates', count: notifications.filter(n => n.type === 'General').length }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveFilter(item.id as any)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between ${
                  activeFilter === item.id 
                    ? 'bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/35 shadow-xs' 
                    : 'text-slate-600 dark:text-slate-450 hover:bg-slate-50 dark:hover:bg-slate-850'
                }`}
              >
                <span>{item.label}</span>
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-500 font-bold">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Right Side: Message Feed */}
        <div className="lg:col-span-3 space-y-4">
          {loading ? (
            <div className="text-center p-12 text-slate-400">Loading notifications...</div>
          ) : filteredNotifs.length === 0 ? (
            <div className="text-center py-16 text-slate-400 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Bell className="w-12 h-12 mx-auto text-slate-355 dark:text-slate-700 mb-2.5" />
              <h4 className="font-semibold text-slate-700 dark:text-slate-300">Clean Notification Inbox</h4>
              <p className="text-xs text-slate-500 mt-1">There are no matching notifications in this category.</p>
            </div>
          ) : (
            filteredNotifs.map((notif) => (
              <div 
                key={notif.id}
                className={`p-4 bg-white dark:bg-slate-900 border rounded-2xl shadow-xs transition-all flex items-start space-x-4 ${
                  notif.read 
                    ? 'border-slate-200 dark:border-slate-800 opacity-75' 
                    : 'border-indigo-150 dark:border-indigo-950 bg-slate-50/20 dark:bg-indigo-950/5 ring-1 ring-indigo-50 dark:ring-indigo-950/10'
                }`}
              >
                <div className="mt-0.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-850 shrink-0">
                  {getNotifIcon(notif.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{notif.title}</h4>
                      {!notif.read && (
                        <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                      {new Date(notif.date).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <p className="text-xs text-slate-650 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {notif.description}
                  </p>

                  <div className="flex items-center justify-between mt-3.5 pt-3.5 border-t border-slate-50 dark:border-slate-800/60">
                    <Badge variant={notif.type === 'Deadline Alerts' ? 'danger' : notif.type === 'Company Alerts' ? 'primary' : 'secondary'}>
                      {notif.type}
                    </Badge>

                    {!notif.read && (
                      <button
                        onClick={() => handleMarkRead(notif.id)}
                        className="flex items-center text-indigo-650 hover:text-indigo-755 dark:text-indigo-400 text-[10px] font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
export default Notifications;
