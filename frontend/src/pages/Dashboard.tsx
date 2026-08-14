import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { analyticsService, companyService, adminService } from '../services/api';
import { 
  Users, Building2, Calendar, ClipboardCheck, ArrowUpRight, 
  TrendingUp, Award, DollarSign, ArrowRight, Bell, Terminal, Clock, Play
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, Legend, LineChart, Line, PieChart, Pie
} from 'recharts';
import { Badge } from '../components/ui/Badge';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();

  // Queries using TanStack Query
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: analyticsService.getSummaryStats
  });

  const { data: charts, isLoading: chartsLoading } = useQuery({
    queryKey: ['dashboard-charts'],
    queryFn: analyticsService.getChartsData
  });

  const { data: companies, isLoading: companiesLoading } = useQuery({
    queryKey: ['dashboard-companies'],
    queryFn: companyService.getAll
  });

  const { data: logs, isLoading: logsLoading } = useQuery({
    queryKey: ['dashboard-logs'],
    queryFn: adminService.getSystemLogs
  });

  const activeCompanies = companies?.filter(c => c.status === 'Active') || [];
  const recentLogs = logs?.slice(0, 4) || [];

  if (statsLoading || chartsLoading || companiesLoading || logsLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded-md" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-96 lg:col-span-2 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  // Pre-configured colors for charts
  const COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

  return (
    <div className="space-y-8">
      {/* Welcome & Quick actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Placement Console</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time status of student records, drive registrations, and eligibility filters.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => navigate('/eligibility')}
            className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md hover:shadow-indigo-500/10 transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 mr-2" />
            Run Filter Engine
          </button>
          <button
            onClick={() => navigate('/students')}
            className="flex items-center px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Manage Students
          </button>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Total Students */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs glow-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Total Students</span>
            <span className="text-2xl font-bold text-slate-900 dark:text-white mt-1 block">{stats?.totalStudents}</span>
            <span className="text-[10px] font-semibold text-emerald-500 mt-1 block">100% Verified profiles</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Total Companies */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs glow-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Hiring Partners</span>
            <span className="text-2xl font-bold text-slate-900 dark:text-white mt-1 block">{stats?.totalCompanies}</span>
            <span className="text-[10px] font-semibold text-indigo-500 mt-1 block">{stats?.activeDrives} active drives</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        {/* Placed Students */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs glow-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Placed Count</span>
            <div className="flex items-baseline space-x-1.5 mt-1">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats?.placedStudents}</span>
              <span className="text-xs font-semibold text-slate-500">/ {stats?.totalStudents}</span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-500 mt-1 block">
              {stats && stats.totalStudents > 0 ? Math.round((stats.placedStudents / stats.totalStudents) * 100) : 0}% placement rate
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ClipboardCheck className="w-6 h-6" />
          </div>
        </div>

        {/* Average Package */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs glow-card flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Salary CTC (LPA)</span>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">{stats?.averagePackage}</span>
              <span className="text-xs font-medium text-indigo-500">Avg</span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-lg font-semibold text-slate-800 dark:text-slate-200">{stats?.highestPackage}</span>
              <span className="text-xs font-medium text-rose-500">Max</span>
            </div>
            <span className="text-[10px] font-semibold text-indigo-500 mt-1 block">CTC represented in LPA</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main Charts & Analytics Visuals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Placement Trends - Area Chart */}
        <div className="lg:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-96">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Annual Placement Progress</h3>
              <p className="text-[11px] text-slate-400">Total placed vs available intake trends over the years</p>
            </div>
            <div className="flex items-center space-x-1 text-xs text-indigo-500 font-semibold">
              <TrendingUp className="w-4 h-4" />
              <span>+8.2% YOY growth</span>
            </div>
          </div>
          <div className="flex-1 w-full min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts?.placementTrends}>
                <defs>
                  <linearGradient id="colorPlaced" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" className="dark:stroke-slate-800" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                    border: 'none', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px'
                  }} 
                />
                <Area type="monotone" dataKey="placed" name="Placed Students" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorPlaced)" />
                <Area type="monotone" dataKey="total" name="Total Intake" stroke="#06b6d4" strokeWidth={1} strokeDasharray="5 5" fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Department-wise Placement - Stacked Bar Chart */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-96">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Department Summary</h3>
            <p className="text-[11px] text-slate-400">Total placed vs remaining students by stream</p>
          </div>
          <div className="flex-1 w-full min-h-0 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.deptPlacement} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" className="dark:stroke-slate-800" />
                <XAxis type="number" stroke="#94a3b8" fontSize={10} tickLine={false} />
                <YAxis dataKey="department" type="category" stroke="#94a3b8" fontSize={10} tickLine={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                    border: 'none', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px' 
                  }} 
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', marginTop: '10px' }} />
                <Bar dataKey="placed" name="Placed" stackId="a" fill="#6366f1" radius={[0, 4, 4, 0]} />
                <Bar dataKey="unplaced" name="Unplaced" stackId="a" fill="#e2e8f0" radius={[0, 4, 4, 0]} className="dark:fill-slate-800" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Chart Row: Company Hiring & CGPA Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Company-wise Hiring */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-80">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Company Hiring Shares</h3>
            <p className="text-[11px] text-slate-400">Number of offers secured per hiring partner</p>
          </div>
          <div className="flex-1 w-full min-h-0 mt-4 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts?.companyHiring}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="count"
                >
                  {charts?.companyHiring.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                    border: 'none', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px' 
                  }} 
                />
                <Legend iconType="circle" layout="horizontal" align="center" verticalAlign="bottom" wrapperStyle={{ fontSize: '9px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CGPA Distribution */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-80">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">CGPA Range Distribution</h3>
            <p className="text-[11px] text-slate-400">Count of students clustered by academic performance</p>
          </div>
          <div className="flex-1 w-full min-h-0 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.cgpaDistribution}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" className="dark:stroke-slate-800" />
                <XAxis dataKey="range" stroke="#94a3b8" fontSize={9} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={9} tickLine={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                    border: 'none', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px' 
                  }} 
                />
                <Bar dataKey="count" name="Students" fill="#06b6d4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Funnel: Registration Status Tracker */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col h-80">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recruitment Funnel</h3>
            <p className="text-[11px] text-slate-400">Student count at each stages of recruitment</p>
          </div>
          <div className="flex-1 w-full min-h-0 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts?.registrationStatus}>
                <defs>
                  <linearGradient id="colorFunnel" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="status" stroke="#94a3b8" fontSize={8.5} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={9} tickLine={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                    border: 'none', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px' 
                  }} 
                />
                <Area type="monotone" dataKey="count" name="Students" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorFunnel)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Third row: Recent activities & Upcoming deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* System activity logs */}
        <div className="lg:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col max-h-[350px]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent System Activities</h3>
              <p className="text-[11px] text-slate-400">Chronological history of portal events</p>
            </div>
            <Terminal className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {recentLogs.map((log) => (
              <div 
                key={log.id} 
                className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800/30 flex items-start justify-between"
              >
                <div className="flex items-start space-x-3">
                  <div className="mt-0.5 p-1 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                      <span className="font-semibold text-slate-900 dark:text-white">{log.user}</span> ({log.role})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{log.action}</p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge variant={log.status === 'Success' ? 'success' : 'warning'}>
                    {log.status}
                  </Badge>
                  <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Drives & deadlines */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col max-h-[350px]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Registration Cutoffs</h3>
              <p className="text-[11px] text-slate-400">Upcoming company registration deadlines</p>
            </div>
            <Bell className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {activeCompanies.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-400">
                <span className="text-xs">No active cutoff targets</span>
              </div>
            ) : (
              activeCompanies.map((comp) => {
                const diffTime = Math.abs(new Date(comp.deadline).getTime() - new Date().getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                return (
                  <div 
                    key={comp.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800/30 flex items-center justify-between hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs">
                        {comp.logo}
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{comp.name}</h4>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">{comp.role}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block text-[10px] font-bold text-rose-500 bg-rose-50 dark:bg-rose-950/20 px-2 py-0.5 rounded border border-rose-100 dark:border-rose-900/30">
                        {diffDays} days left
                      </span>
                      <span className="block text-[9px] text-slate-400 dark:text-slate-500 mt-1">
                        {new Date(comp.deadline).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default Dashboard;
