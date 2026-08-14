import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { passportService } from '../services/api';
import {
  Search, Download, FileText, GraduationCap, Briefcase, Mail, MousePointerClick,
  CalendarClock, ChevronDown, ChevronUp, CheckCircle2, XCircle, Building2,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

/**
 * Placement Passport — search any student (roll no / register no / name)
 * and see their complete, permanent placement journey on one page,
 * downloadable as PDF or Excel. Company results jump to the Drive Pipeline.
 */

const STAGE_NICE: Record<string, string> = {
  registered: 'Registered', assessment: 'Aptitude/Assessment', technical: 'Technical',
  hr: 'HR', offer: 'Offer', joined: 'Joined', rejected: 'Rejected', eligible: 'Eligible',
};

const STATUS_PILL: Record<string, string> = {
  registered: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  assessment: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  technical: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400',
  hr: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400',
  offer: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  joined: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  rejected: 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
};

export const PlacementPassport: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedApp, setExpandedApp] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'pdf' | 'excel' | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const { data: results } = useQuery({
    queryKey: ['passport-search', debounced],
    queryFn: () => passportService.search(debounced),
    enabled: debounced.length >= 1 && !selectedId,
  });

  const { data: passport, isLoading: passportLoading } = useQuery({
    queryKey: ['passport', selectedId],
    queryFn: () => passportService.get(selectedId!),
    enabled: !!selectedId,
  });

  const handleDownload = async (fmt: 'pdf' | 'excel') => {
    if (!passport) return;
    setDownloading(fmt);
    try {
      await passportService.download(passport.student.id, fmt, passport.student.roll_number);
    } finally {
      setDownloading(null);
    }
  };

  const s = passport?.student;
  const stats = passport?.stats;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
          <FileText className="w-5 h-5 mr-2 text-indigo-500" /> Placement Passport
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Search any student to see their complete placement journey — permanent and downloadable.
        </p>
      </div>

      {/* Global search */}
      <div className="relative max-w-2xl">
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="w-4.5 h-4.5" />
        </span>
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelectedId(null); }}
          placeholder="Search by roll number, register number, student name, or company…"
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white shadow-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500/30"
        />

        {/* results dropdown */}
        {!selectedId && results && (results.students.length > 0 || results.companies.length > 0) && (
          <div className="absolute z-20 mt-2 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            {results.students.length > 0 && (
              <div>
                <p className="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Students</p>
                {results.students.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => { setSelectedId(st.id); setQuery(`${st.roll_number} — ${st.name}`); }}
                    className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-left"
                  >
                    <span className="text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">{st.name}</span>
                      <span className="text-slate-400 ml-2 font-mono">{st.roll_number}{st.register_number ? ` · ${st.register_number}` : ''}</span>
                      <span className="text-slate-400 ml-2">{st.department} · {st.batch}</span>
                    </span>
                    <Badge variant={st.placement_status === 'placed' ? 'success' : 'secondary'}>
                      {st.placement_status.replace('_', ' ')}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
            {results.companies.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800">
                <p className="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Companies → Drive Pipeline</p>
                {results.companies.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => navigate('/registrations')}
                    className="w-full px-4 py-2.5 flex items-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-left"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-400 mr-2" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{c.name}</span>
                    <span className="text-xs text-slate-400 ml-2">{c.role} · {c.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {passportLoading && (
        <div className="p-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          Building the passport…
        </div>
      )}

      {!selectedId && !passportLoading && (
        <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-xs text-slate-400">Search for a student above to open their Placement Passport.</p>
        </div>
      )}

      {passport && s && (
        <div className="space-y-5">
          {/* header card */}
          <div className="p-5 bg-gradient-to-r from-indigo-600 to-cyan-600 rounded-2xl text-white shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">{s.name}</h2>
              <p className="text-xs text-white/85 mt-0.5">
                {s.roll_number}{s.register_number ? ` · Reg: ${s.register_number}` : ''} | {s.department} {s.section} | Batch {s.batch}
              </p>
              <p className="text-xs text-white/85">{s.email}{s.phone ? ` · ${s.phone}` : ''}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold backdrop-blur-xs capitalize">
                {s.placement_status.replace('_', ' ')}
              </span>
              <button
                onClick={() => handleDownload('pdf')}
                disabled={downloading !== null}
                className="flex items-center px-3 py-1.5 bg-white text-indigo-700 rounded-xl text-xs font-bold shadow-md hover:bg-indigo-50 disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" /> {downloading === 'pdf' ? '…' : 'PDF'}
              </button>
              <button
                onClick={() => handleDownload('excel')}
                disabled={downloading !== null}
                className="flex items-center px-3 py-1.5 bg-white text-emerald-700 rounded-xl text-xs font-bold shadow-md hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" /> {downloading === 'excel' ? '…' : 'Excel'}
              </button>
            </div>
          </div>

          {/* stats strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {[
              ['Eligible Drives', stats.eligible_drives_total],
              ['Applied', stats.drives_applied],
              ['Attended', stats.drives_attended],
              ['Rejections', stats.rejections],
              ['Offers', stats.offers],
              ['Emails', stats.emails_received],
              ['Link Clicks', stats.link_clicks],
            ].map(([label, val]) => (
              <div key={label as string} className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
                <span className="block text-lg font-black text-slate-900 dark:text-white">{val}</span>
              </div>
            ))}
          </div>

          {/* academics + upcoming */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
                <GraduationCap className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Academics
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-400">CGPA:</span> <b className="text-slate-900 dark:text-white">{s.cgpa}</b></div>
                <div><span className="text-slate-400">Arrears:</span> <b className={s.standing_arrears > 0 ? 'text-rose-500' : 'text-emerald-500'}>{s.standing_arrears}</b></div>
                <div><span className="text-slate-400">10th:</span> <b className="text-slate-900 dark:text-white">{s.tenth_percentage}%</b></div>
                <div><span className="text-slate-400">12th:</span> <b className="text-slate-900 dark:text-white">{s.twelfth_percentage}%</b></div>
              </div>
              {passport.resume_score && (
                <p className="text-[11px] text-slate-500 mt-3">
                  Resume score: <b className="text-slate-900 dark:text-white">{passport.resume_score.score}/100</b>
                </p>
              )}
              {s.offers.length > 0 && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-2">
                  Offers: {s.offers.join(', ')}
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
                <CalendarClock className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Upcoming Eligible Drives (not applied)
              </h3>
              {passport.upcoming_drives.length === 0 ? (
                <p className="text-xs text-slate-400">None right now.</p>
              ) : (
                <div className="space-y-2">
                  {passport.upcoming_drives.map((u: any) => (
                    <div key={u.company_id} className="flex items-center justify-between text-xs p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                      <span className="font-bold text-slate-800 dark:text-white">{u.company} <span className="font-normal text-slate-400">— {u.role}, {u.package} LPA</span></span>
                      <span className="text-[10px] text-slate-400">deadline {(u.deadline || 'TBA').slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* applications with round-wise timeline */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
              <Briefcase className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Applications & Round-wise Journey
            </h3>
            {passport.applications.length === 0 ? (
              <p className="text-xs text-slate-400">No applications yet.</p>
            ) : (
              <div className="space-y-2">
                {passport.applications.map((a: any) => (
                  <div key={a.registration_id} className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                    <button
                      onClick={() => setExpandedApp(expandedApp === a.registration_id ? null : a.registration_id)}
                      className="w-full p-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white">{a.company}</span>
                        <span className="text-slate-400 hidden sm:inline">{a.role} · {a.package} LPA</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STATUS_PILL[a.status] ?? ''}`}>
                          {STAGE_NICE[a.status] ?? a.status}
                        </span>
                        {a.verified && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">✓ Verified</span>
                        )}
                        {a.source === 'self_confirmed' && !a.verified && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">Self-confirmed</span>
                        )}
                        {a.rejected_in_round && (
                          <span className="text-[10px] text-rose-500 font-semibold hidden sm:inline">
                            rejected in {STAGE_NICE[a.rejected_in_round] ?? a.rejected_in_round}
                          </span>
                        )}
                      </div>
                      {expandedApp === a.registration_id ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                    </button>

                    {expandedApp === a.registration_id && (
                      <div className="px-4 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {a.timeline.map((t: any, i: number, arr: any[]) => (
                          <div key={i} className="flex items-start">
                            <div className="flex flex-col items-center mr-3">
                              {t.stage === 'rejected' ? (
                                <XCircle className="w-4 h-4 text-rose-500 mt-0.5" />
                              ) : (
                                <CheckCircle2 className={`w-4 h-4 mt-0.5 ${i === arr.length - 1 ? 'text-indigo-500' : 'text-emerald-500'}`} />
                              )}
                              {i < arr.length - 1 && <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />}
                            </div>
                            <div className="pb-2 text-xs">
                              <span className="font-bold text-slate-800 dark:text-white">{STAGE_NICE[t.stage] ?? t.stage}</span>
                              <span className="text-slate-400 ml-2 text-[10px]">
                                {t.timestamp ? new Date(t.timestamp).toLocaleString() : ''}
                              </span>
                              {t.note && <p className="text-[10px] text-slate-500">{t.note}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* emails + clicks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
                <Mail className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Emails Sent ({passport.emails.length})
              </h3>
              {passport.emails.length === 0 ? (
                <p className="text-xs text-slate-400">No emails recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {passport.emails.map((e: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-[11px] p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        <b>{e.company}</b> · {e.kind.replace('_', ' ')}
                      </span>
                      <span className="shrink-0 ml-2 flex items-center gap-2">
                        <span className="text-slate-400">{e.at.slice(0, 10)}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          e.status === 'sent' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                          : 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400'
                        }`}>{e.status}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center">
                <MousePointerClick className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Link Clicks ({passport.clicks.length})
              </h3>
              {passport.clicks.length === 0 ? (
                <p className="text-xs text-slate-400">No tracked clicks yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {passport.clicks.map((c: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-[11px] p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                      <span className="text-slate-700 dark:text-slate-300"><b>{c.company}</b> — opened {c.destination} link</span>
                      <span className="text-slate-400 shrink-0 ml-2">{new Date(c.at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default PlacementPassport;
