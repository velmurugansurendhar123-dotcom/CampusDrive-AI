import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminService } from '../services/api';
import { User, SystemLog, UserRole } from '../types';
import { 
  Shield, Users, Sliders, FileText, Search, 
  Settings, RefreshCw, CheckCircle2, UserCog, ToggleLeft, ToggleRight, UserPlus, X } from 'lucide-react';
import { Badge } from '../components/ui/Badge';

export const AdminPanel: React.FC = () => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  // Map sidebar routes -> tabs so /admin/users, /admin/roles, /admin/logs
  // open the matching tab instead of always starting on the first one.
  const tabFromPath = (path: string): 'users' | 'parameters' | 'logs' => {
    if (path.includes('/admin/logs')) return 'logs';
    if (path.includes('/admin/roles')) return 'parameters';
    return 'users';
  };

  const [activeTab, setActiveTab] = useState<'users' | 'parameters' | 'logs'>(
    tabFromPath(location.pathname)
  );

  // When the sidebar navigates to a different admin route, switch tabs
  useEffect(() => {
    setActiveTab(tabFromPath(location.pathname));
  }, [location.pathname]);

  // When a tab is clicked, keep the URL in sync (so the sidebar highlight matches)
  const goToTab = (tab: 'users' | 'parameters' | 'logs') => {
    setActiveTab(tab);
    const target = tab === 'logs' ? '/admin/logs' : tab === 'parameters' ? '/admin/roles' : '/admin/users';
    if (location.pathname !== target) navigate(target);
  };
  const [userSearch, setUserSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logFilters, setLogFilters] = useState<Record<string, string>>({ module: 'All', user: 'All', action_type: 'All', date_from: '', date_to: '' });
  const [exporting, setExporting] = useState(false);
  const { data: logFilterOptions } = useQuery({
    queryKey: ['log-filters'],
    queryFn: adminService.getLogFilters,
  });

  // System Parameter Inputs
  const [academicYear, setAcademicYear] = useState('2022-2026');
  const [minCgpaFloor, setMinCgpaFloor] = useState(6.0);
  const [maxArrearCeiling, setMaxArrearCeiling] = useState(2);
  const [paramSuccess, setParamSuccess] = useState(false);

  // Queries
  const { data: adminStats } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminService.getDashboard,
  });

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: adminService.getUsers
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery({
    queryKey: ['admin-logs'],
    queryFn: () => adminService.getSystemLogs(logFilters)
  });

  // Mutations
  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string, role: UserRole }) => 
      adminService.updateUserRole(userId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    }
  });

  // ---- Add User modal state ----
  const [showAddUser, setShowAddUser] = useState(false);
  const [nuName, setNuName] = useState('');
  const [nuEmail, setNuEmail] = useState('');
  const [nuPassword, setNuPassword] = useState('');
  const [nuRole, setNuRole] = useState('coordinator');
  const [nuDept, setNuDept] = useState('Placement Cell');
  const [nuError, setNuError] = useState('');

  const createUserMutation = useMutation({
    mutationFn: () => adminService.createUser({
      name: nuName, email: nuEmail, password: nuPassword, role: nuRole, department: nuDept,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setShowAddUser(false);
      setNuName(''); setNuEmail(''); setNuPassword(''); setNuRole('coordinator'); setNuDept('Placement Cell'); setNuError('');
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      setNuError(typeof detail === 'string' ? detail : 'Failed to create user.');
    },
  });

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setNuError('');
    if (!nuName || !nuEmail || nuPassword.length < 6) {
      setNuError('Fill all fields; password needs at least 6 characters.');
      return;
    }
    createUserMutation.mutate();
  };

  const toggleUserMutation = useMutation({
    mutationFn: (userId: string) => adminService.toggleUserStatus(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    }
  });

  const handleUpdateRole = (userId: string, role: UserRole) => {
    updateRoleMutation.mutate({ userId, role });
  };

  const handleToggleStatus = (userId: string) => {
    toggleUserMutation.mutate(userId);
  };

  const handleSaveParameters = (e: React.FormEvent) => {
    e.preventDefault();
    setParamSuccess(true);
    setTimeout(() => setParamSuccess(false), 3000);
  };

  // Filter logs & users
  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(userSearch.toLowerCase()) || 
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredLogs = logs.filter(l => 
    l.action.toLowerCase().includes(logSearch.toLowerCase()) || 
    l.user.toLowerCase().includes(logSearch.toLowerCase()) ||
    l.details.toLowerCase().includes(logSearch.toLowerCase())
  );

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admin Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage coordinator roles, configure system threshold parameters, and audit logs.
        </p>

      {adminStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
          {[
            ['Total Students', adminStats.total_students, 'text-indigo-600'],
            ['Placed', adminStats.placed_students, 'text-emerald-600'],
            ['Placement Rate', adminStats.placement_rate + '%', 'text-emerald-600'],
            ['Blocked', adminStats.blocked_students, 'text-rose-500'],
            ['Active Drives', adminStats.active_drives, 'text-cyan-600'],
            ['Registrations', adminStats.total_registrations, 'text-indigo-600'],
          ].map(([label, val, color]) => (
            <div key={label as string} className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center shadow-xs">
              <span className={`block text-xl font-black ${color}`}>{val}</span>
              <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">{label}</span>
            </div>
          ))}
        </div>
      )}

      </div>

      {/* Sub-Tabs Selector */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex space-x-6">
          <button
            onClick={() => goToTab('users')}
            className={`pb-2.5 text-xs font-bold transition-all relative border-b-2 cursor-pointer ${
              activeTab === 'users' 
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600' 
                : 'text-slate-400 border-transparent hover:text-slate-600'
            }`}
          >
            <span className="flex items-center">
              <Users className="w-4 h-4 mr-2" />
              User Authorization
            </span>
          </button>
          <button
            onClick={() => goToTab('parameters')}
            className={`pb-2.5 text-xs font-bold transition-all relative border-b-2 cursor-pointer ${
              activeTab === 'parameters' 
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600' 
                : 'text-slate-400 border-transparent hover:text-slate-600'
            }`}
          >
            <span className="flex items-center">
              <Sliders className="w-4 h-4 mr-2" />
              System Thresholds
            </span>
          </button>
          <button
            onClick={() => goToTab('logs')}
            className={`pb-2.5 text-xs font-bold transition-all relative border-b-2 cursor-pointer ${
              activeTab === 'logs' 
                ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600' 
                : 'text-slate-400 border-transparent hover:text-slate-600'
            }`}
          >
            <span className="flex items-center">
              <FileText className="w-4 h-4 mr-2" />
              Audit Logs
            </span>
          </button>
        </div>
      </div>

      {/* Tab Panel contents */}
      <div className="space-y-6">
        {/* Users list tab */}
        {activeTab === 'users' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active System Accounts</h3>
                <p className="text-[11px] text-slate-400">Map coordinator roles and activate account statuses.</p>
              </div>

              <div className="flex items-center gap-2 flex-1 max-w-lg">
              <button
                onClick={() => { setShowAddUser(true); setNuError(''); }}
                className="flex items-center px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Add User
              </button>
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Search accounts by name, email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-hidden text-slate-950 dark:text-white"
                />
              </div>
              </div>
            </div>

            {/* Table */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3 font-semibold text-slate-400">Profile</th>
                    <th className="p-3 font-semibold text-slate-400">Email</th>
                    <th className="p-3 font-semibold text-slate-400">Role Designation</th>
                    <th className="p-3 font-semibold text-slate-400">Account status</th>
                    <th className="p-3 font-semibold text-slate-400 text-center">Settings Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usersLoading ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">Fetching rosters...</td>
                    </tr>
                  ) : filteredUsers.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-bold text-slate-900 dark:text-white">{item.name}</td>
                      <td className="p-3 text-slate-500 font-semibold">{item.email}</td>
                      <td className="p-3">
                        <select
                          value={item.role}
                          onChange={(e) => handleUpdateRole(item.id, e.target.value as UserRole)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          <option value="Coordinator">Coordinator</option>
                          <option value="Student">Student</option>
                          <option value="Admin">Admin</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <Badge variant={item.active ? 'success' : 'secondary'}>
                          {item.active ? 'Active Account' : 'Deactivated'}
                        </Badge>
                      </td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => handleToggleStatus(item.id)}
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-500 transition-colors"
                          title="Toggle Account Status"
                        >
                          {item.active ? (
                            <ToggleRight className="w-6 h-6 text-indigo-500" />
                          ) : (
                            <ToggleLeft className="w-6 h-6" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Threshold parameters tab */}
        {activeTab === 'parameters' && (
          <div className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center">
              <Settings className="w-4.5 h-4.5 mr-2 text-indigo-500" />
              Configure System Parameters
            </h3>

            <form onSubmit={handleSaveParameters} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-455 mb-1.5">Academic Intake Year</label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-205 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-455 mb-1.5">CGPA Floor Threshold</label>
                  <input
                    type="number"
                    step="0.1"
                    value={minCgpaFloor}
                    onChange={(e) => setMinCgpaFloor(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-205 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-455 mb-1.5">Arrear Ceiling Cap</label>
                  <input
                    type="number"
                    value={maxArrearCeiling}
                    onChange={(e) => setMaxArrearCeiling(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-205 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                {paramSuccess && (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center">
                    <CheckCircle2 className="w-4.5 h-4.5 mr-1" />
                    Threshold parameters updated.
                  </span>
                )}
                
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-md ml-auto cursor-pointer"
                >
                  Save Global Parameters
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Audit Logs tab */}
        {activeTab === 'logs' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Audit Tracking Activity</h3>
                <p className="text-[11px] text-slate-455">System logs recording configurations, user creations, and exports.</p>
              </div>

              <div className="flex items-center gap-2 flex-1 max-w-lg">
              <button
                onClick={() => { setShowAddUser(true); setNuError(''); }}
                className="flex items-center px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Add User
              </button>
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Search logs by user, action..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-hidden text-slate-950 dark:text-white"
                />
              </div>
              </div>
            </div>

            {/* Filter bar */}
            <div className="flex flex-wrap items-end gap-2 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Module</label>
                <select value={logFilters.module} onChange={(e) => setLogFilters((p) => ({ ...p, module: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
                  <option value="All">All modules</option>
                  {(logFilterOptions?.modules ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">User</label>
                <select value={logFilters.user} onChange={(e) => setLogFilters((p) => ({ ...p, user: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-40">
                  <option value="All">All users</option>
                  {(logFilterOptions?.users ?? []).map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Action Type</label>
                <select value={logFilters.action_type} onChange={(e) => setLogFilters((p) => ({ ...p, action_type: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-44">
                  <option value="All">All actions</option>
                  {(logFilterOptions?.action_types ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">From</label>
                <input type="date" value={logFilters.date_from} onChange={(e) => setLogFilters((p) => ({ ...p, date_from: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">To</label>
                <input type="date" value={logFilters.date_to} onChange={(e) => setLogFilters((p) => ({ ...p, date_to: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
              </div>
              {(logFilters.module !== 'All' || logFilters.user !== 'All' || logFilters.action_type !== 'All' || logFilters.date_from || logFilters.date_to) && (
                <button onClick={() => setLogFilters({ module: 'All', user: 'All', action_type: 'All', date_from: '', date_to: '' })}
                  className="px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer">Clear</button>
              )}
              <div className="ml-auto flex items-end gap-1.5">
                <button onClick={async () => { setExporting(true); try { await adminService.exportLogs('excel', logFilters); } finally { setExporting(false); } }}
                  disabled={exporting}
                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold disabled:opacity-60 cursor-pointer">Excel</button>
                <button onClick={async () => { setExporting(true); try { await adminService.exportLogs('pdf', logFilters); } finally { setExporting(false); } }}
                  disabled={exporting}
                  className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold disabled:opacity-60 cursor-pointer">PDF</button>
                <button onClick={async () => { setExporting(true); try { await adminService.exportLogs('csv', logFilters); } finally { setExporting(false); } }}
                  disabled={exporting}
                  className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold disabled:opacity-60 cursor-pointer">CSV</button>
              </div>
            </div>

            {/* Logs List */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs max-h-[500px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3 font-semibold text-slate-400">Timestamp</th>
                    <th className="p-3 font-semibold text-slate-400">User</th>
                    <th className="p-3 font-semibold text-slate-400">Module</th>
                    <th className="p-3 font-semibold text-slate-400">Action Type</th>
                    <th className="p-3 font-semibold text-slate-400">IP</th>
                    <th className="p-3 font-semibold text-slate-400">Details</th>
                    <th className="p-3 font-semibold text-slate-400">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logsLoading ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">Loading audit records...</td>
                    </tr>
                  ) : filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="p-3 text-slate-400 shrink-0 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="p-3 font-bold text-slate-800 dark:text-slate-200">{log.user}</td>
                      <td className="p-3"><span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400">{log.module ?? 'General'}</span></td>
                      <td className="p-3 font-semibold text-indigo-500">{log.action}</td>
                      <td className="p-3 text-slate-400 font-mono text-[10px]">{log.ip_address ?? '-'}</td>
                      <td className="p-3 text-slate-600 dark:text-slate-400 truncate max-w-xs">{log.details}</td>
                      <td className="p-3">
                        <Badge variant={log.status === 'Success' ? 'success' : 'warning'}>
                          {log.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add User modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center">
                <UserPlus className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Add User
              </h3>
              <button onClick={() => setShowAddUser(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              {nuError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-lg text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                  {nuError}
                </div>
              )}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Full Name</label>
                <input value={nuName} onChange={(e) => setNuName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Email</label>
                <input type="email" value={nuEmail} onChange={(e) => setNuEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Password</label>
                <input type="password" value={nuPassword} onChange={(e) => setNuPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Role</label>
                  <select value={nuRole} onChange={(e) => setNuRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white">
                    <option value="coordinator">Coordinator</option>
                    <option value="admin">Admin</option>
                    <option value="student">Student</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Department</label>
                  <input value={nuDept} onChange={(e) => setNuDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
                </div>
              </div>
              <button
                type="submit"
                disabled={createUserMutation.isPending}
                className="w-full flex items-center justify-center py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
              >
                {createUserMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}
                Create Account
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default AdminPanel;
