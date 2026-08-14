import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsService, studentService, companyService } from '../services/api';
import { FileText, Download, FileSpreadsheet, FileType, Filter } from 'lucide-react';

/**
 * Reports — all report types with pre-filters and PDF / Excel / CSV export.
 * Every report reads real database data via the backend reports endpoints.
 */
export const Reports: React.FC = () => {
  const [selected, setSelected] = useState<string>('placed');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: types = [] } = useQuery({
    queryKey: ['report-types'],
    queryFn: reportsService.getTypes,
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['report-companies'],
    queryFn: () => companyService.getAll(),
  });

  // departments + batches from the student list (for filter dropdowns)
  const { data: allStudents = [] } = useQuery({
    queryKey: ['report-filter-meta'],
    queryFn: () => studentService.getAll(),
  });

  const departments = Array.from(new Set(allStudents.map((s: any) => s.department))).sort();
  const batches = Array.from(new Set(allStudents.map((s: any) => s.batch))).sort();

  const active = types.find((t) => t.key === selected);

  const setFilter = (key: string, value: string) =>
    setFilters((p) => ({ ...p, [key]: value }));

  const handleDownload = async (fmt: 'excel' | 'pdf' | 'csv') => {
    if (!active) return;
    // validate required company_id filters
    if (active.filters.includes('company_id') && !filters.company_id) {
      setError('Please select a company/drive first.');
      return;
    }
    setError(null);
    setDownloading(fmt);
    try {
      const cleaned: Record<string, string> = {};
      for (const f of active.filters) {
        if (filters[f] && filters[f] !== 'All') cleaned[f] = filters[f];
      }
      await reportsService.download(selected, fmt, cleaned);
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? 'Download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
          <FileText className="w-5 h-5 mr-2 text-indigo-500" /> Reports
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Generate placement reports from live data. Choose a type, apply filters, and export.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Report type list */}
        <div className="lg:col-span-1 space-y-2">
          {types.map((t) => (
            <button
              key={t.key}
              onClick={() => { setSelected(t.key); setFilters({}); setError(null); }}
              className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                selected === t.key
                  ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-900'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
              }`}
            >
              <span className="text-sm font-bold text-slate-900 dark:text-white">{t.label}</span>
              {t.filters.length > 0 && (
                <span className="block text-[10px] text-slate-400 mt-0.5">
                  Filters: {t.filters.join(', ').replace('company_id', 'company')}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filters + export */}
        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">{active?.label}</h2>

            {active && active.filters.length > 0 ? (
              <div className="space-y-3 mb-5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center">
                  <Filter className="w-3 h-3 mr-1.5" /> Filters
                </p>
                {active.filters.includes('company_id') && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Company / Drive *</label>
                    <select
                      value={filters.company_id ?? ''}
                      onChange={(e) => setFilter('company_id', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
                    >
                      <option value="">Select a company…</option>
                      {companies.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name} — {c.role}</option>
                      ))}
                    </select>
                  </div>
                )}
                {active.filters.includes('department') && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Department</label>
                    <select
                      value={filters.department ?? 'All'}
                      onChange={(e) => setFilter('department', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
                    >
                      <option value="All">All departments</option>
                      {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                )}
                {active.filters.includes('batch') && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Batch</label>
                    <select
                      value={filters.batch ?? 'All'}
                      onChange={(e) => setFilter('batch', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
                    >
                      <option value="All">All batches</option>
                      {batches.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 mb-5">This report has no filters — it covers all records.</p>
            )}

            {error && <div className="p-2.5 mb-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-lg text-[11px] text-rose-600 font-medium">{error}</div>}

            <div className="grid grid-cols-3 gap-3">
              <button onClick={() => handleDownload('excel')} disabled={downloading !== null}
                className="flex flex-col items-center justify-center py-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-950/40 disabled:opacity-60 cursor-pointer">
                <FileSpreadsheet className="w-6 h-6 mb-1.5" />
                {downloading === 'excel' ? 'Generating…' : 'Excel'}
              </button>
              <button onClick={() => handleDownload('pdf')} disabled={downloading !== null}
                className="flex flex-col items-center justify-center py-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-400 rounded-xl text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-950/40 disabled:opacity-60 cursor-pointer">
                <FileType className="w-6 h-6 mb-1.5" />
                {downloading === 'pdf' ? 'Generating…' : 'PDF'}
              </button>
              <button onClick={() => handleDownload('csv')} disabled={downloading !== null}
                className="flex flex-col items-center justify-center py-4 bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/40 text-indigo-700 dark:text-indigo-400 rounded-xl text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-950/40 disabled:opacity-60 cursor-pointer">
                <Download className="w-6 h-6 mb-1.5" />
                {downloading === 'csv' ? 'Generating…' : 'CSV'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Reports;
