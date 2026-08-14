import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { companyService, registrationService, eligibilityService, apiClient } from '../services/api';
import { Registration, RegistrationStep } from '../types';
import {
  Building2, Users, ChevronRight, Upload, FileSpreadsheet, CheckSquare,
  Square, RefreshCw, Download, Filter, AlertCircle, Mail, Eye, Send,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

/**
 * Drive Pipeline — the placement officer's working view for a single drive:
 * stage funnel, filterable student list with multi-select bulk moves,
 * shortlist CSV upload (the real "after each round" workflow), and Excel export.
 */

const STAGES: RegistrationStep[] = [
  'Registered', 'Assessment', 'Technical', 'HR', 'Offer', 'Joined', 'Rejected',
] as RegistrationStep[];

const STAGE_COLORS: Record<string, string> = {
  Registered: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Assessment: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  Technical: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400',
  HR: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400',
  Offer: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  Joined: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Rejected: 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
};

export const DrivePipeline: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moveTarget, setMoveTarget] = useState<string>('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Shortlist upload panel state
  const fileRef = useRef<HTMLInputElement>(null);
  const [shortlistRound, setShortlistRound] = useState<string>('');
  const [autoReject, setAutoReject] = useState(false);
  const [uploading, setUploading] = useState(false);
  const reconcileRef = useRef<HTMLInputElement>(null);
  const [reconciling, setReconciling] = useState(false);
  const [activeSegment, setActiveSegment] = useState<string | null>(null);

  const [showPreview, setShowPreview] = useState(false);

  const { data: companies = [] } = useQuery({ queryKey: ['pipeline-companies'], queryFn: companyService.getAll });
  const { data: allRegs = [], isLoading } = useQuery({
    queryKey: ['pipeline-registrations'],
    queryFn: registrationService.getAll,
  });

  const companyId = selectedCompanyId || companies[0]?.id || '';
  const company = companies.find((c) => c.id === companyId);

  // Drive Alert campaign status (auto-refresh while emails are being sent)
  const { data: alert } = useQuery({
    queryKey: ['drive-alert-status', companyId],
    queryFn: () => eligibilityService.getDriveAlertStatus(companyId),
    enabled: !!companyId,
    refetchInterval: (q) => ((q.state.data as any)?.pending > 0 ? 3000 : false),
  });

  const { data: preview } = useQuery({
    queryKey: ['drive-alert-preview', companyId],
    queryFn: () => eligibilityService.getDriveAlertPreview(companyId),
    enabled: !!companyId && showPreview,
  });

  // Dynamic pipeline (ordered stages + students) for the selected drive
  const { data: pipelineView } = useQuery({
    queryKey: ['pipeline-view', companyId],
    queryFn: () => registrationService.getPipelineView(companyId),
    enabled: !!companyId,
  });
  const dynStages = pipelineView?.stages ?? [];
  const moveTargets = dynStages.filter((s) => s.key !== 'registered');

  const { data: driveFunnel } = useQuery({
    queryKey: ['drive-funnel', companyId],
    queryFn: () => eligibilityService.getDriveFunnel(companyId),
    enabled: !!companyId,
  });

  const { data: segmentData } = useQuery({
    queryKey: ['drive-segment', companyId, activeSegment],
    queryFn: () => eligibilityService.getDriveSegment(companyId, activeSegment!),
    enabled: !!companyId && !!activeSegment,
  });

  const refreshAlert = () => {
    queryClient.invalidateQueries({ queryKey: ['drive-alert-status', companyId] });
    queryClient.invalidateQueries({ queryKey: ['drive-funnel', companyId] });
  };

  const sendAlert = useMutation({
    mutationFn: () => eligibilityService.sendDriveAlert(companyId),
    onSuccess: (res) => {
      setBanner({ kind: 'ok', text: res.queued > 0 ? `Sending to ${res.queued} eligible students…` : (res.message ?? 'Nothing to send.') });
      refreshAlert();
    },
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Send failed.' }),
  });

  const retryAlert = useMutation({
    mutationFn: () => eligibilityService.retryDriveAlert(companyId),
    onSuccess: (res) => { setBanner({ kind: 'ok', text: `Retrying ${res.queued} failed emails…` }); refreshAlert(); },
  });

  const testAlert = useMutation({
    mutationFn: () => eligibilityService.sendTestAlert(companyId),
    onSuccess: (res) => setBanner({ kind: 'ok', text: res.message }),
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Test email failed.' }),
  });

  const regs = useMemo(
    () => (allRegs as Registration[]).filter((r) => r.companyId === companyId),
    [allRegs, companyId]
  );

  const funnel = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of STAGES) counts[s as string] = 0;
    for (const r of regs) counts[r.status as string] = (counts[r.status as string] ?? 0) + 1;
    return counts;
  }, [regs]);

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(regs.map((r) => r.studentDepartment).filter(Boolean)))],
    [regs]
  );

  const visible = regs.filter(
    (r) =>
      (stageFilter === 'All' || r.status === stageFilter) &&
      (deptFilter === 'All' || r.studentDepartment === deptFilter)
  );

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selectedIds.has(r.id));

  const toggleAll = () => {
    const next = new Set(selectedIds);
    if (allVisibleSelected) visible.forEach((r) => next.delete(r.id));
    else visible.forEach((r) => next.add(r.id));
    setSelectedIds(next);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['pipeline-registrations'] });
    setSelectedIds(new Set());
  };

  const afterBulk = (res: { updated: number }, verb: string) => {
    setBanner({ kind: 'ok', text: `${verb} ${res.updated} students. Emails + notifications sent automatically.` });
    refresh();
    queryClient.invalidateQueries({ queryKey: ['pipeline-view', companyId] });
  };

  const bulkMove = useMutation({
    mutationFn: () =>
      registrationService.bulkUpdateStatus(Array.from(selectedIds), { stageKey: String(moveTarget) }),
    onSuccess: (res) => afterBulk(res, 'Moved'),
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Bulk update failed.' }),
  });

  const bulkNext = useMutation({
    mutationFn: () =>
      registrationService.bulkUpdateStatus(Array.from(selectedIds), { action: 'next' }),
    onSuccess: (res) => afterBulk(res, 'Advanced'),
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Bulk update failed.' }),
  });

  const bulkReject = useMutation({
    mutationFn: () =>
      registrationService.bulkUpdateStatus(Array.from(selectedIds), { action: 'reject' }),
    onSuccess: (res) => afterBulk(res, 'Rejected'),
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Bulk update failed.' }),
  });

  const bulkNoShow = useMutation({
    mutationFn: () =>
      registrationService.bulkUpdateStatus(Array.from(selectedIds), { action: 'no_show' }),
    onSuccess: (res) => afterBulk(res, 'Marked No-Show'),
    onError: (err: any) => setBanner({ kind: 'err', text: err?.response?.data?.detail ?? 'Bulk update failed.' }),
  });

  const handleShortlistFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyId) return;
    if (!shortlistRound) { setBanner({ kind: 'err', text: 'Select the target round first.' }); e.target.value = ''; return; }
    setUploading(true);
    setBanner(null);
    try {
      const res = await registrationService.shortlistUpload(companyId, shortlistRound, file, autoReject);
      let text = `Shortlist processed: ${res.moved_to_status} students moved to ${shortlistRound}`;
      if (res.auto_rejected > 0) text += `, ${res.auto_rejected} auto-rejected`;
      if (res.rolls_not_found_in_system.length > 0)
        text += `. Unknown rolls: ${res.rolls_not_found_in_system.slice(0, 5).join(', ')}${res.rolls_not_found_in_system.length > 5 ? '…' : ''}`;
      if (res.rolls_without_registration.length > 0)
        text += `. Not registered for this drive: ${res.rolls_without_registration.slice(0, 5).join(', ')}${res.rolls_without_registration.length > 5 ? '…' : ''}`;
      setBanner({ kind: 'ok', text });
      refresh();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setBanner({ kind: 'err', text: typeof detail === 'string' ? detail : 'Shortlist upload failed.' });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleReconcileFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyId) return;
    setReconciling(true);
    setBanner(null);
    try {
      const res = await registrationService.reconcileUpload(companyId, file);
      let text = `Reconciled: ${res.verified} verified against the company's list`;
      if (res.created_from_company_list.length > 0)
        text += `, ${res.created_from_company_list.length} added from list (${res.created_from_company_list.slice(0, 4).join(', ')}${res.created_from_company_list.length > 4 ? '…' : ''})`;
      if (res.claimed_but_missing_from_list.length > 0)
        text += `. ⚠ Claimed but NOT on company list: ${res.claimed_but_missing_from_list.map((m) => m.roll_number).slice(0, 5).join(', ')}${res.claimed_but_missing_from_list.length > 5 ? '…' : ''}`;
      if (res.rolls_not_in_system.length > 0)
        text += `. Unknown rolls: ${res.rolls_not_in_system.slice(0, 4).join(', ')}`;
      setBanner({ kind: 'ok', text });
      refresh();
      refreshAlert();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setBanner({ kind: 'err', text: typeof detail === 'string' ? detail : 'Reconciliation failed.' });
    } finally {
      setReconciling(false);
      if (reconcileRef.current) reconcileRef.current.value = '';
    }
  };

  const exportExcel = async () => {
    try {
      const res = await apiClient.get('/reports/registered', {
        params: { company_id: companyId, fmt: 'excel' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${company?.name ?? 'drive'}_registrations.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setBanner({ kind: 'err', text: 'Export failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + drive selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Drive Pipeline</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Per-drive registrations, round progression, and bulk shortlisting.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-slate-400" />
          <select
            value={companyId}
            onChange={(e) => { setSelectedCompanyId(e.target.value); setSelectedIds(new Set()); setStageFilter('All'); }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.role}</option>
            ))}
          </select>
          <button
            onClick={exportExcel}
            className="flex items-center px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" /> Excel
          </button>
        </div>
      </div>

      {banner && (
        <div className={`flex items-start p-3 rounded-xl border text-xs font-medium ${
          banner.kind === 'ok'
            ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-600 dark:text-rose-400'
        }`}>
          <AlertCircle className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
          {banner.text}
        </div>
      )}

      {/* Dynamic pipeline funnel (this drive's own stages) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dynStages.map((stage, i) => (
          <button
            key={stage.key}
            onClick={() => setStageFilter(stageFilter === stage.label ? 'All' : stage.label)}
            className={`relative shrink-0 min-w-28 p-3 rounded-xl border text-left transition-all cursor-pointer ${
              stageFilter === stage.label
                ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-900'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">{stage.label}</span>
            <span className="block text-lg font-black text-slate-900 dark:text-white">{stage.count}</span>
            {i < dynStages.length - 1 && (
              <ChevronRight className="w-3 h-3 text-slate-300 absolute top-1/2 -right-2.5 -translate-y-1/2" />
            )}
          </button>
        ))}
      </div>

      {/* Drive Dashboard: clickable email/click/registration segments */}
      {driveFunnel && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Drive Dashboard — click a count to see the students</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[
              ['eligible', 'Eligible', driveFunnel.eligible, 'text-indigo-600'],
              ['emailed', 'Emailed', undefined, 'text-cyan-600'],
              ['clicked', 'Clicked Link', driveFunnel.clicked, 'text-cyan-600'],
              ['registered', 'Registered', driveFunnel.registered_total, 'text-emerald-600'],
              ['not_registered', 'Eligible, NOT Registered', undefined, 'text-rose-600'],
              ['claimed_unverified', 'Claimed, Unverified', driveFunnel.registered_self_confirmed, 'text-amber-600'],
            ].map(([seg, label, count, color]) => (
              <button
                key={seg as string}
                onClick={() => setActiveSegment(activeSegment === seg ? null : (seg as string))}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  activeSegment === seg
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider leading-tight">{label}</span>
                <span className={`block text-lg font-black ${color}`}>
                  {count !== undefined ? count : '→'}
                </span>
              </button>
            ))}
          </div>

          {activeSegment && segmentData && (
            <div className="mt-4 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {segmentData.count} students · {Object.entries(segmentData.by_department).map(([d, n]) => `${d}: ${n}`).join(' · ')}
                </span>
                <button
                  onClick={() => eligibilityService.downloadDriveSegment(companyId, activeSegment, company?.name ?? 'drive')}
                  className="flex items-center px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3 h-3 mr-1" /> Excel
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-[11px]">
                  <thead className="sticky top-0 bg-white dark:bg-slate-900">
                    <tr className="text-left text-[9px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                      <th className="px-3 py-2">Roll No</th>
                      <th className="px-2 py-2">Name</th>
                      <th className="px-2 py-2">Dept</th>
                      <th className="px-2 py-2">CGPA</th>
                      <th className="px-2 py-2">Emailed</th>
                      <th className="px-2 py-2">Clicked</th>
                      <th className="px-2 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {segmentData.students.map((st) => (
                      <tr key={st.id} className="border-b border-slate-50 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 font-mono font-semibold text-slate-600 dark:text-slate-400">{st.roll_number}</td>
                        <td className="px-2 py-1.5 font-semibold text-slate-900 dark:text-white">{st.name}</td>
                        <td className="px-2 py-1.5 text-slate-500">{st.department}</td>
                        <td className="px-2 py-1.5 text-slate-500">{st.cgpa}</td>
                        <td className="px-2 py-1.5">{st.emailed ? '✓' : '—'}</td>
                        <td className="px-2 py-1.5">{st.clicked ? '✓' : '—'}</td>
                        <td className="px-2 py-1.5 text-slate-500 capitalize">
                          {st.registration_status ?? 'not registered'}
                          {st.verified ? ' ✓' : st.source === 'self_confirmed' ? ' (claimed)' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Drive Alert campaign panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center mb-2">
          <Mail className="w-4.5 h-4.5 mr-2 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Drive Alert Emails</h3>
        </div>
        {!alert ? (
          <p className="text-[11px] text-slate-400">Loading eligibility…</p>
        ) : !alert.has_rule ? (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
            Define an eligibility rule for this drive first (Eligibility Engine) — alerts are sent only to eligible students.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400">
                {alert.eligible_count} eligible
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400">
                {alert.sent} sent
              </span>
              {driveFunnel && (
                <span className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-400">
                  {driveFunnel.clicked} clicked · {driveFunnel.verified} verified
                </span>
              )}
              {alert.pending > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 flex items-center">
                  <RefreshCw className="w-3 h-3 mr-1 animate-spin" /> {alert.pending} sending…
                </span>
              )}
              {alert.failed > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400">
                  {alert.failed} failed
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowPreview(!showPreview)}
                className="flex items-center px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 mr-1.5" /> {showPreview ? 'Hide Preview' : 'Preview Email'}
              </button>
              <button
                onClick={() => testAlert.mutate()}
                disabled={testAlert.isPending}
                className="flex items-center px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {testAlert.isPending ? <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 mr-1.5" />}
                Send Test to Me
              </button>
              <button
                onClick={() => {
                  if (alert.not_yet_emailed === 0) { setBanner({ kind: 'ok', text: 'All eligible students have already been emailed.' }); return; }
                  if (window.confirm(`Send the drive alert to ${alert.not_yet_emailed} eligible students?`)) sendAlert.mutate();
                }}
                disabled={sendAlert.isPending || alert.pending > 0}
                className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Send to {alert.not_yet_emailed} Students
              </button>
              {alert.failed > 0 && (
                <button
                  onClick={() => retryAlert.mutate()}
                  disabled={retryAlert.isPending}
                  className="flex items-center px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry Failed ({alert.failed})
                </button>
              )}
            </div>

            {alert.failed_samples.length > 0 && (
              <div className="mt-3 text-[10px] text-rose-500 space-y-0.5">
                {alert.failed_samples.map((f, i) => (
                  <p key={i}>{f.email}: {f.error}</p>
                ))}
              </div>
            )}

            {showPreview && preview && (
              <div className="mt-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Subject: {preview.subject} <span className="text-slate-400">· previewing as {preview.sample_student}</span>
                </div>
                <iframe title="email-preview" srcDoc={preview.html} className="w-full h-96 bg-white" />
              </div>
            )}
          </>
        )}
      </div>

      {/* Shortlist upload panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center mb-3">
          <FileSpreadsheet className="w-4.5 h-4.5 mr-2 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Upload Round Shortlist</h3>
        </div>
        <p className="text-[11px] text-slate-400 mb-3">
          Upload the company's shortlist (CSV of roll numbers). Matched students advance to the selected round;
          each one is emailed and notified automatically.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={shortlistRound}
            onChange={(e) => setShortlistRound(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            <option value="">Select round…</option>
            {moveTargets.map((s) => (
              <option key={s.key} value={s.key}>Move to: {s.label}</option>
            ))}
          </select>
          <label className="flex items-center text-[11px] font-semibold text-slate-600 dark:text-slate-400 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={autoReject}
              onChange={(e) => setAutoReject(e.target.checked)}
              className="mr-1.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Auto-reject students not on the list
          </label>
          <input ref={fileRef} type="file" accept=".csv,.txt" onChange={handleShortlistFile} className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading || !companyId}
            className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
          >
            {uploading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
            {uploading ? 'Processing…' : 'Upload Shortlist CSV'}
          </button>

          <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>

          <input ref={reconcileRef} type="file" accept=".csv,.txt" onChange={handleReconcileFile} className="hidden" />
          <button
            onClick={() => reconcileRef.current?.click()}
            disabled={reconciling || !companyId}
            title="Upload the COMPANY's official applicant list to verify who actually registered"
            className="flex items-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
          >
            {reconciling ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />}
            {reconciling ? 'Reconciling…' : 'Reconcile Company List'}
          </button>
        </div>
      </div>

      {/* Bulk action bar (appears when rows are selected) */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 p-3 bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 rounded-xl">
          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400">
            {selectedIds.size} selected
          </span>
          <button
            onClick={() => bulkNext.mutate()}
            disabled={bulkNext.isPending}
            className="flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            Move to Next Round →
          </button>
          <button
            onClick={() => { if (window.confirm(`Reject ${selectedIds.size} selected students?`)) bulkReject.mutate(); }}
            disabled={bulkReject.isPending}
            className="flex items-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            Reject
          </button>
          <button
            onClick={() => { if (window.confirm(`Mark ${selectedIds.size} students as No-Show?`)) bulkNoShow.mutate(); }}
            disabled={bulkNoShow.isPending}
            className="flex items-center px-3 py-1.5 bg-slate-600 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            No-Show
          </button>
          <select
            value={moveTarget}
            onChange={(e) => setMoveTarget(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            {moveTargets.map((s) => (
              <option key={s.key} value={s.key}>Move to: {s.label}</option>
            ))}
            <option value="rejected">Move to: Rejected</option>
          </select>
          <button
            onClick={() => { if (!moveTarget) { setBanner({ kind: 'err', text: 'Pick a target round in the dropdown.' }); return; } bulkMove.mutate(); }}
            disabled={bulkMove.isPending}
            className="flex items-center px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            {bulkMove.isPending ? <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckSquare className="w-3.5 h-3.5 mr-1.5" />}
            Apply
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* Registrations table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300">
            <Users className="w-4 h-4 mr-2 text-slate-400" />
            {visible.length} of {regs.length} registrations
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] font-semibold"
            >
              {departments.map((d) => (
                <option key={d} value={d}>{d === 'All' ? 'All Departments' : d}</option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading registrations…</div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No registrations {stageFilter !== 'All' ? `in ${stageFilter}` : ''} for this drive yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                  <th className="px-4 py-2.5 w-8">
                    <button onClick={toggleAll} className="cursor-pointer text-slate-400 hover:text-indigo-600">
                      {allVisibleSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                  <th className="px-2 py-2.5">Roll No</th>
                  <th className="px-2 py-2.5">Name</th>
                  <th className="px-2 py-2.5">Department</th>
                  <th className="px-2 py-2.5">Current Round</th>
                  <th className="px-2 py-2.5">Last Update</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr
                    key={r.id}
                    className={`border-b border-slate-50 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      selectedIds.has(r.id) ? 'bg-indigo-50/60 dark:bg-indigo-950/20' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <button onClick={() => toggleOne(r.id)} className="cursor-pointer text-slate-400 hover:text-indigo-600">
                        {selectedIds.has(r.id) ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 font-mono font-semibold text-slate-600 dark:text-slate-400">{r.studentRollNo}</td>
                    <td className="px-2 py-2.5 font-semibold text-slate-900 dark:text-white">{r.studentName}</td>
                    <td className="px-2 py-2.5 text-slate-500">{r.studentDepartment}</td>
                    <td className="px-2 py-2.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STAGE_COLORS[r.status as string] ?? ''}`}>
                        {r.status}
                      </span>
                      {(r as any).verified && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400" title="Verified against the company's official list">
                          ✓ Verified
                        </span>
                      )}
                      {(r as any).source === 'self_confirmed' && !(r as any).verified && (
                        <span className="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400" title="Student self-confirmed external registration">
                          Self-confirmed
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-slate-400">
                      {r.updatedAt ? new Date(r.updatedAt + (String(r.updatedAt).endsWith('Z') ? '' : 'Z')).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
export default DrivePipeline;
