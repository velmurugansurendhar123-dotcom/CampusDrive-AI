import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, Users, Building2, Sliders, ClipboardCheck, 
  FileText, BarChart3, Bell, Settings, User, LogOut, Shield, 
  GraduationCap, Briefcase, ChevronLeft, Menu, CalendarDays, FileSearch } from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, setIsOpen }) => {
  const { user, logout } = useAuth();

  const getNavigation = () => {
    if (!user) return [];

    switch (user.role) {
      case 'Coordinator':
        return [
          { to: '/', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/students', label: 'Students', icon: Users },
          { to: '/companies', label: 'Companies', icon: Building2 },
          { to: '/eligibility', label: 'Eligibility Engine', icon: Sliders },
          { to: '/registrations', label: 'Registrations', icon: ClipboardCheck },
          { to: '/calendar', label: 'Calendar', icon: CalendarDays },
          { to: '/reports', label: 'Reports', icon: FileText },
          { to: '/analytics', label: 'Analytics', icon: BarChart3 },
          { to: '/notifications', label: 'Notifications', icon: Bell },
          { to: '/profile', label: 'Profile', icon: User },
          { to: '/settings', label: 'Settings', icon: Settings },
        ];
      case 'Student':
        return [
          { to: '/', label: 'Student Portal', icon: LayoutDashboard },
          { to: '/student/drives', label: 'Eligible Drives', icon: Briefcase },
          { to: '/student/profile', label: 'Academic Profile', icon: GraduationCap },
          { to: '/calendar', label: 'Calendar', icon: CalendarDays },
          { to: '/notifications', label: 'Notifications', icon: Bell },
          { to: '/profile', label: 'Profile', icon: User },
          { to: '/settings', label: 'Settings', icon: Settings },
        ];
      case 'Admin':
        return [
          { to: '/', label: 'Admin Panel', icon: Shield },
          { to: '/admin/users', label: 'Manage Users', icon: Users },
          { to: '/students', label: 'Students', icon: GraduationCap },
          { to: '/admin/roles', label: 'Roles & Depts', icon: Sliders },
          { to: '/admin/departments', label: 'Departments', icon: Building2 },
          { to: '/admin/logs', label: 'System Logs', icon: FileText },
          { to: '/passport', label: 'Placement Passport', icon: FileSearch },
          { to: '/calendar', label: 'Calendar', icon: CalendarDays },
          { to: '/notifications', label: 'Notifications', icon: Bell },
          { to: '/profile', label: 'Profile', icon: User },
          { to: '/settings', label: 'Settings', icon: Settings },
        ];
      default:
        return [];
    }
  };

  const navItems = getNavigation();

  return (
    <>
      {/* Backdrop for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-xs lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside className={`
        fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800/80
        flex flex-col transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:h-full
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Brand Section */}
        <div className="h-16 px-6 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
              <span className="text-white font-extrabold text-sm tracking-wider">CD</span>
            </div>
            <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
              CampusDrive AI
            </span>
          </div>
          <button 
            className="lg:hidden p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            onClick={() => setIsOpen(false)}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* User Info Capsule */}
        <div className="p-4 mx-4 my-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800/30 flex items-center space-x-3">
          <img 
            src={user?.avatarUrl || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=256'} 
            alt={user?.name}
            className="w-10 h-10 rounded-lg object-cover ring-2 ring-indigo-500/10"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user?.name}</p>
            <span className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30">
              {user?.role === 'Coordinator' ? 'Placement Coord.' : user?.role}
            </span>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-4 py-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setIsOpen(false)}
                className={({ isActive }) => `
                  group flex items-center px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200
                  ${isActive 
                    ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 shadow-sm border border-indigo-100/50 dark:border-indigo-900/20' 
                    : 'text-slate-600 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }
                `}
              >
                <Icon className={`
                  w-4.5 h-4.5 mr-3 transition-colors duration-200
                  ${item.icon === LayoutDashboard ? 'group-hover:text-indigo-500' : ''}
                `} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Footer Logout */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80">
          <button
            onClick={() => logout()}
            className="w-full flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:text-white hover:bg-rose-600 dark:text-rose-400 dark:hover:text-white dark:hover:bg-rose-500/80 transition-all duration-200 border border-transparent hover:shadow-md hover:shadow-rose-500/10"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
};
export default Sidebar;
