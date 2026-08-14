import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsService, reportsService } from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Cell,
} from 'recharts';
import { TrendingUp, Award, Users, Briefcase, Download, Target } from 'lucide-react';

/**
 * Analytics — real database metrics with charts and per-section downloads.
 * Department placement %, company success rate, round conversion, monthly trend,
 * package stats, participation.
 */
const COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'];

export const Analytics: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: analyticsService.getOverview,
  });

  if (isLoading || !data) {
    return <div className="p-10 text-center text-xs text-slate-400">Loading analytics…</div>;
  }

  const s = data.summary;

  const statCards = [
    { label: 'Total Students', value: s.total_students, icon: Users, color: 'text-indigo-600' },
    { label: 'Placed', value: s.placed, icon: Award, color: 'text-emerald-600' },
    { label: 'Placement Rate', value: `${s.placement_rate}%`, icon: Target, color: 'text-emerald-600' },
    { label: 'Total Drives', value: s.total_drives, icon: Briefcase, color: 'text-cyan-600' },
    { label: 'Participated', value: s.students_participated, icon: Users, color: 'text-indigo-600' },
    { label: 'Selected', value: s.students_selected, icon: Award, color: 'text-emerald-600' },
    { label: 'Avg Package', value: `${s.average_package} LPA`, icon: TrendingUp, color: 'text-cyan-600' },
    { label: 'Highest Package', value: `${s.highest_package} LPA`, icon: TrendingUp, color: 'text-emerald-600' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
          <TrendingUp className="w-5 h-5 mr-2 text-indigo-500" /> Analytics
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Live placement metrics computed from real data.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
              <Icon className={`w-4 h-4 mb-1.5 ${c.color}`} />
              <span className="block text-xl font-black text-slate-900 dark:text-white">{c.value}</span>
              <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">{c.label}</span>
            </div>
          );
        })}
      </div>

      {/* Department performance */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Department Placement %</h3>
          <button onClick={() => reportsService.download('department_wise', 'excel')}
            className="flex items-center px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
            <Download className="w-3 h-3 mr-1" /> Excel
          </button>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data.department_performance}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="rate" name="Placement %" radius={[6, 6, 0, 0]}>
              {data.department_performance.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Company success rate */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Company Success Rate</h3>
            <button onClick={() => reportsService.download('company_wise', 'excel')}
              className="flex items-center px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
              <Download className="w-3 h-3 mr-1" /> Excel
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {data.company_performance.map((c) => (
              <div key={c.label} className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 w-24 truncate shrink-0">{c.label}</span>
                <div className="flex-1 bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-gradient-to-r from-indigo-500 to-cyan-500 h-full rounded-full" style={{ width: `${c.success_rate}%` }} />
                </div>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 w-20 text-right shrink-0">
                  {c.selected}/{c.registered} ({c.success_rate}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly trend */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Monthly Placement Trend</h3>
          {data.monthly_trend.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-16">No placement offers recorded yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={data.monthly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="value" name="Offers" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Round conversion */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Round-wise Distribution (all drives)</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data.round_conversion} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
            <YAxis type="category" dataKey="label" tick={{ fontSize: 10 }} width={90} />
            <Tooltip />
            <Bar dataKey="value" name="Students" radius={[0, 6, 6, 0]}>
              {data.round_conversion.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
export default Analytics;
