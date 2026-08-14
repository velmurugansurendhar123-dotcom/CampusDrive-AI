import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { studentService, registrationService } from '../services/api';
import {
  GraduationCap, FileText, CheckCircle2, AlertCircle, MapPin, Upload,
  Sparkles, Briefcase, Clock, XCircle, Award, CalendarClock, ChevronDown,
  ChevronUp, ExternalLink, ShieldCheck, RefreshCw, X,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

/**
 * Student Portal — dashboard-first redesign.
 * 7 clickable stat cards filter the applications list. Each application shows
 * a round-wise journey stepper. Registration confirmation supports an optional
 * company registration number + proof upload.
 */

const CARD_DEFS: { key: string; label: string; icon: React.ElementType; color: string; filter: string }[] = [
  { key: 'eligible_drives', label: 'Eligible Drives', icon: Sparkles, color: 'text-indigo-600', filter: 'eligible' },
  { key: 'applied', label: 'Applied', icon: Briefcase, color: 'text-cyan-600', filter: 'all' },
  { key: 'in_process', label: 'In Process', icon: Clock, color: 'text-amber-600', filter: 'in_process' },
  { key: 'attended', label: 'Rounds Attended', icon: CheckCircle2, color: 'text-emerald-600', filter: 'attended' },
  { key: 'offers', label: 'Offers', icon: Award, color: 'text-emerald-600', filter: 'offers' },
  { key: 'rejections', label: 'Rejections', icon: XCircle, color: 'text-rose-500', filter: 'rejected' },
  { key: 'upcoming', label: 'Upcoming', icon: CalendarClock, color: 'text-indigo-600', filter: 'upcoming' },
];

const STATUS_PILL: Record<string, string> = {
  registered: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  offer: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  joined: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  rejected: 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
};

export const StudentPortal: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState('all');
  const [expandedApp, setExpandedApp] = useState<string | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Registration-confirm modal
  const [confirmFor, setConfirmFor] = useState<{ companyId: string; company: string; fields?: any[]; registrationLink?: string } | null>(null);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [regNumber, setRegNumber] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [confirmError, setConfirmError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const { data: student } = useQuery({
    queryKey: ['portal-student-profile', user?.email],
    queryFn: () => studentService.getByEmail(user?.email || ''),
    enabled: !!user?.email,
  });

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: studentService.getMyDashboard,
    refetchInterval: 30000, // keep status fresh (polling; no websockets needed)
  });

  const { data: resumeScore } = useQuery({
    queryKey: ['portal-resume-score', student?.id],
    queryFn: () => studentService.getResumeScore(student!.id),
    enabled: !!student?.id && !!student?.resumeUploaded,
    retry: false,
  });

  // full registration records (for round timelines)
  const { data: allRegs = [] } = useQuery({
    queryKey: ['portal-registrations'],
    queryFn: registrationService.getAll,
  });

  const uploadResume = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => studentService.uploadResume(id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal-student-profile'] });
      queryClient.invalidateQueries({ queryKey: ['portal-resume-score'] });
      setResumeFile(null);
    },
    onError: () => setUploadError('Upload failed. Use a PDF or Word file up to 10MB.'),
  });

  const applyMutation = useMutation({
    mutationFn: (companyId: string) => registrationService.confirmExternal(student!.id, companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['portal-registrations'] });
    },
  });

  const timelineByCompany = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of allRegs as any[]) {
      if (r.studentRollNo === student?.rollNo) map.set(r.companyName, r);
    }
    return map;
  }, [allRegs, student]);

  const handleResumeUpload = () => {
    if (!resumeFile || !student) return;
    setUploadError(null);
    uploadResume.mutate({ id: student.id, file: resumeFile });
  };

  const submitConfirmation = async () => {
    if (!confirmFor || !student) return;
    // validate required custom fields
    const fields = confirmFor.fields ?? [];
    for (const f of fields) {
      if (f.required && !formValues[f.key] && formValues[f.key] !== false) {
        setConfirmError(`Please fill: ${f.label}`);
        return;
      }
    }
    setConfirming(true);
    setConfirmError('');
    try {
      let proofUrl: string | undefined;
      if (proofFile) proofUrl = await studentService.uploadRegistrationProof(proofFile);
      await registrationService.confirmExternal(student.id, confirmFor.companyId, {
        companyRegNumber: regNumber || undefined,
        proofUrl,
        formResponses: Object.keys(formValues).length ? formValues : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['student-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['portal-registrations'] });
      setConfirmFor(null);
      setRegNumber('');
      setProofFile(null);
    } catch (err: any) {
      setConfirmError(err?.response?.data?.detail ?? 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  };

  if (isLoading || !dashboard || !student) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[...Array(7)].map((_, i) => <div key={i} className="h-20 bg-slate-200 dark:bg-slate-800 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  const cards = dashboard.cards;
  const apps = dashboard.applications;
  const upcoming = dashboard.upcoming_drives;

  const filteredApps = apps.filter((a) => {
    if (activeFilter === 'all' || activeFilter === 'eligible') return true;
    if (activeFilter === 'in_process') return !['registered', 'rejected', 'offer', 'joined'].includes(a.status);
    if (activeFilter === 'attended') return !['registered', 'eligible'].includes(a.status);
    if (activeFilter === 'offers') return ['offer', 'joined'].includes(a.status);
    if (activeFilter === 'rejected') return a.status === 'rejected';
    return true;
  });

  const showUpcoming = activeFilter === 'upcoming' || activeFilter === 'eligible';

  return (
    <div className="space-y-6">
      {/* Blocked banner */}
      {dashboard.is_blocked && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl flex items-start">
          <AlertCircle className="w-5 h-5 text-rose-500 mr-3 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-rose-700 dark:text-rose-400">Your registration access is blocked</p>
            <p className="text-xs text-rose-600 dark:text-rose-400/80 mt-0.5">
              {dashboard.block_reason || 'Please contact the placement office for details.'}
            </p>
          </div>
        </div>
      )}

      {/* Welcome banner */}
      <div className="p-6 bg-gradient-to-r from-indigo-600 to-cyan-600 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-2 bg-white/10 w-fit px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-xs mb-2">
              <Sparkles className="w-3.5 h-3.5" /> <span>Student Placement Portal</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">Welcome back, {student.name}!</h1>
            <p className="text-xs text-white/85 mt-1">
              {student.rollNo} | {student.department} {student.section} | Batch {student.batch}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold backdrop-blur-xs capitalize hidden sm:block">
            {String(dashboard.placement_status).replace('_', ' ')}
          </span>
        </div>
      </div>

      {/* 7 clickable stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {CARD_DEFS.map((c) => {
          const Icon = c.icon;
          const active = activeFilter === c.filter;
          return (
            <button
              key={c.key}
              onClick={() => setActiveFilter(active ? 'all' : c.filter)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                active ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-900'
                       : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
              }`}
            >
              <Icon className={`w-4 h-4 mb-1 ${c.color}`} />
              <span className="block text-lg font-black text-slate-900 dark:text-white">{(cards as any)[c.key]}</span>
              <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider leading-tight">{c.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Applications / upcoming list */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {showUpcoming ? 'Eligible & Upcoming Drives' : activeFilter === 'all' ? 'My Applications' : `Filtered: ${CARD_DEFS.find(c => c.filter === activeFilter)?.label}`}
            </h2>
            {activeFilter !== 'all' && (
              <button onClick={() => setActiveFilter('all')} className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer">
                Clear filter
              </button>
            )}
          </div>

          {/* Upcoming eligible drives (apply / confirm) */}
          {showUpcoming && (
            <div className="space-y-2">
              {upcoming.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  <p className="text-xs text-slate-400">No eligible drives you haven't applied to right now.</p>
                </div>
              ) : (
                upcoming.map((u) => (
                  <div key={u.company_id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{u.company}</span>
                      <span className="text-slate-400 text-xs ml-2">{u.role} · {u.package} LPA</span>
                      {u.deadline && <p className="text-[10px] text-slate-400 mt-0.5">Deadline {u.deadline.slice(0, 10)}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => applyMutation.mutate(u.company_id)}
                        disabled={applyMutation.isPending}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-60 cursor-pointer"
                      >
                        Register
                      </button>
                      <button
                        onClick={() => { setConfirmFor({ companyId: u.company_id, company: u.company, fields: u.confirmation_fields, registrationLink: (u as any).registration_link }); setFormValues({}); setConfirmError(''); }}
                        className="px-3 py-2 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                      >
                        I've Registered ✓
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Applications with journey stepper */}
          {!showUpcoming && (
            <div className="space-y-2">
              {filteredApps.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  <p className="text-xs text-slate-400">No applications in this category.</p>
                </div>
              ) : (
                filteredApps.map((a) => {
                  const fullReg = timelineByCompany.get(a.company);
                  const timeline = fullReg?.timeline ?? [];
                  const expanded = expandedApp === a.registration_id;
                  return (
                    <div key={a.registration_id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                      <button
                        onClick={() => setExpandedApp(expanded ? null : a.registration_id)}
                        className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <div className="text-left">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">{a.company}</span>
                          <span className="text-slate-400 text-xs ml-2">{a.role} · {a.package} LPA</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STATUS_PILL[a.status] ?? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400'}`}>
                            {a.status_label}
                          </span>
                          {a.verified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />}
                          {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                        </div>
                      </button>

                      {expanded && (
                        <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800">
                          {timeline.length === 0 ? (
                            <p className="text-[11px] text-slate-400 py-2">No round history yet.</p>
                          ) : (
                            <div className="mt-2">
                              {timeline.map((t: any, i: number, arr: any[]) => (
                                <div key={i} className="flex items-start">
                                  <div className="flex flex-col items-center mr-3">
                                    {t.stage === 'Rejected' ? (
                                      <XCircle className="w-4 h-4 text-rose-500 mt-0.5" />
                                    ) : (
                                      <CheckCircle2 className={`w-4 h-4 mt-0.5 ${i === arr.length - 1 ? 'text-indigo-500' : 'text-emerald-500'}`} />
                                    )}
                                    {i < arr.length - 1 && <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />}
                                  </div>
                                  <div className="pb-2">
                                    <span className="text-xs font-bold text-slate-800 dark:text-white">{t.stage}</span>
                                    <span className="text-[10px] text-slate-400 ml-2">
                                      {t.timestamp ? new Date(t.timestamp).toLocaleString() : ''}
                                    </span>
                                    {t.note && <p className="text-[10px] text-slate-500">{t.note}</p>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right column: Document Center + Resume Score */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1 flex items-center">
              <FileText className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Document Center
            </h3>
            <p className="text-[11px] text-slate-400 mb-3">Your resume (optional)</p>

            {student.resumeUploaded && (
              <a href="#" className="flex items-center justify-between p-2.5 mb-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-xl">
                <span className="flex items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 mr-2" /> Resume uploaded
                </span>
                <Badge variant="success">READY</Badge>
              </a>
            )}

            <label className="block border border-dashed border-indigo-300 dark:border-indigo-800 rounded-xl p-4 text-center cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20">
              <Upload className="w-5 h-5 text-indigo-400 mx-auto mb-1" />
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {resumeFile ? resumeFile.name : 'Upload New Resume'}
              </span>
              <span className="block text-[10px] text-slate-400">PDF or Word, up to 10MB</span>
              <input type="file" accept=".pdf,.doc,.docx" className="hidden"
                onChange={(e) => { setResumeFile(e.target.files?.[0] ?? null); setUploadError(null); }} />
            </label>
            {resumeFile && (
              <button
                onClick={handleResumeUpload}
                disabled={uploadResume.isPending}
                className="w-full mt-2 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {uploadResume.isPending ? 'Uploading…' : 'Submit Resume'}
              </button>
            )}
            {uploadError && <p className="text-[11px] text-rose-500 mt-2">{uploadError}</p>}
          </div>

          {resumeScore && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
                <Sparkles className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Resume Score
              </h3>
              <div className="flex items-center space-x-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-black shrink-0 ${
                  resumeScore.score >= 75 ? 'bg-emerald-50 text-emerald-600' : resumeScore.score >= 50 ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
                }`}>{resumeScore.score}</div>
                <div className="flex-1">
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${resumeScore.score >= 75 ? 'bg-emerald-500' : resumeScore.score >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                      style={{ width: `${resumeScore.score}%` }} />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">{resumeScore.found_sections.length} sections detected</span>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
              <GraduationCap className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Credentials
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-400 block text-[10px] uppercase font-bold">CGPA</span><b className="text-indigo-600 text-base">{student.cgpa}</b></div>
              <div><span className="text-slate-400 block text-[10px] uppercase font-bold">Arrears</span><b className={`text-base ${student.standingArrears > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{student.standingArrears}</b></div>
            </div>
          </div>
        </div>
      </div>

      {/* Registration confirmation modal */}
      {confirmFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Confirm Registration</h3>
              <button onClick={() => setConfirmFor(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4.5 h-4.5" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-4">Confirm you've completed the <b>{confirmFor.company}</b> registration on the company's website.</p>

            {confirmError && <div className="p-2.5 mb-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-lg text-[11px] text-rose-600 font-medium">{confirmError}</div>}

            <div className="space-y-3">
              {confirmFor.registrationLink && (
                <a href={confirmFor.registrationLink} target="_blank" rel="noreferrer"
                  className="block text-center py-2 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 rounded-xl text-[11px] font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/30">
                  Open Company Registration Page &#8599;
                </a>
              )}
              {(confirmFor.fields ?? []).map((f: any) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    {f.label}{f.required && <span className="text-rose-500"> *</span>}
                  </label>
                  {f.type === 'select' ? (
                    <select value={formValues[f.key] ?? ''} onChange={(e) => setFormValues((p) => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white">
                      <option value="">Select…</option>
                      {(f.options ?? []).map((o: string) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.type === 'checkbox' ? (
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <input type="checkbox" checked={!!formValues[f.key]} onChange={(e) => setFormValues((p) => ({ ...p, [f.key]: e.target.checked }))} /> Yes
                    </label>
                  ) : (
                    <input type={f.type === 'number' ? 'number' : 'text'} value={formValues[f.key] ?? ''}
                      onChange={(e) => setFormValues((p) => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
                  )}
                </div>
              ))}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Company Registration Number (optional)</label>
                <input value={regNumber} onChange={(e) => setRegNumber(e.target.value)}
                  placeholder="e.g. the reference/application ID they gave you"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Proof Screenshot / PDF (optional)</label>
                <label className="block border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">{proofFile ? proofFile.name : 'Choose file'}</span>
                  <input type="file" accept=".png,.jpg,.jpeg,.pdf" className="hidden"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} />
                </label>
                <p className="text-[10px] text-slate-400 mt-1">Attaching proof helps the placement cell verify faster.</p>
              </div>
              <button
                onClick={submitConfirmation}
                disabled={confirming}
                className="w-full flex items-center justify-center py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
              >
                {confirming ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                Confirm Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default StudentPortal;
