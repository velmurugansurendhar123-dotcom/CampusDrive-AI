import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { adminService, passportService } from '../services/api';
import {
  ShieldAlert, ShieldCheck, KeyRound, GraduationCap, Trash2, FileText,
  ArrowLeft, RefreshCw, Clock, X, Save, Ban,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

/**
 * Student Control Panel — one page for admins to manage a single student:
 * block/unblock, reset password, edit academics, reassign coordinator,
 * jump to passport, archive (soft delete). Reached from Students → control.
 */
export const StudentControl: React.FC = () => {
  const { studentId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [blockReason, setBlockReason] = useState('');
  const [showBlock, setShowBlock] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [editing, setEditing] = useState(false);
  const [acad, setAcad] = useState<Record<string, any>>({});
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['student-control', studentId],
    queryFn: () => adminService.getStudentControl(studentId),
    enabled: !!studentId,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['student-control', studentId] });
  const done = (text: string) => { setBanner({ kind: 'ok', text }); refresh(); };
  const fail = (e: any) => setBanner({ kind: 'err', text: e?.response?.data?.detail ?? 'Action failed.' });

  const block = useMutation({ mutationFn: () => adminService.blockStudent(studentId, blockReason),
    onSuccess: () => { done('Student blocked.'); setShowBlock(false); setBlockReason(''); }, onError: fail });
  const unblock = useMutation({ mutationFn: () => adminService.unblockStudent(studentId),
    onSuccess: () => done('Student unblocked.'), onError: fail });
  const reset = useMutation({ mutationFn: () => adminService.resetStudentPassword(studentId, newPassword),
    onSuccess: () => { done('Password reset.'); setShowReset(false); setNewPassword(''); }, onError: fail });
  const saveAcad = useMutation({ mutationFn: () => adminService.updateStudentAcademics(studentId, acad),
    onSuccess: () => { done('Academics updated.'); setEditing(false); setAcad({}); }, onError: fail });
  const archive = useMutation({ mutationFn: () => adminService.softDeleteStudent(studentId),
    onSuccess: () => { setBanner({ kind: 'ok', text: 'Student archived. Redirecting…' }); setTimeout(() => navigate('/students'), 1200); }, onError: fail });
  const reassign = useMutation({ mutationFn: (coordId: string) => adminService.updateStudentAcademics(studentId, { coordinator_id: coordId }),
    onSuccess: () => done('Coordinator reassigned.'), onError: fail });
  const portalAccess = useMutation({ mutationFn: (enabled: boolean) => adminService.setPortalAccess(studentId, enabled),
    onSuccess: (r) => done(r.portal_access ? 'Portal access enabled.' : 'Portal access disabled.'), onError: fail });

  if (isLoading || !data) {
    return <div className="p-10 text-center text-xs text-slate-400">Loading control panel…</div>;
  }

  const s = data.student;
  const field = (key: string, fallback: any) => (acad[key] !== undefined ? acad[key] : fallback);

  return (
    <div className="space-y-6 max-w-4xl">
      <button onClick={() => navigate('/students')} className="flex items-center text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer">
        <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Back to Students
      </button>

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">{s.name}</h1>
          <p className="text-xs text-slate-400">
            {s.roll_number}{s.register_number ? ` · ${s.register_number}` : ''} | {s.department} {s.section} | Batch {s.batch}
          </p>
          <div className="flex items-center gap-2 mt-2">
            <Badge variant={s.placement_status === 'placed' ? 'success' : 'secondary'}>{String(s.placement_status).replace('_', ' ')}</Badge>
            {s.is_blocked && <Badge variant="danger">Blocked</Badge>}
            {s.last_login && (
              <span className="flex items-center text-[10px] text-slate-400">
                <Clock className="w-3 h-3 mr-1" /> Last login {new Date(s.last_login).toLocaleString()}
              </span>
            )}
            {!s.last_login && <span className="text-[10px] text-slate-400">Never logged in</span>}
          </div>
        </div>
        <button
          onClick={() => passportService.download(s.id, 'pdf', s.roll_number)}
          className="flex items-center px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 mr-1.5" /> Passport PDF
        </button>
      </div>

      {banner && (
        <div className={`p-3 rounded-xl border text-xs font-medium ${
          banner.kind === 'ok' ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400'
                               : 'bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-600'
        }`}>{banner.text}</div>
      )}

      {/* Block status */}
      {s.is_blocked && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl">
          <p className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center">
            <Ban className="w-4 h-4 mr-2" /> This student is blocked from registering
          </p>
          <p className="text-xs text-rose-600 dark:text-rose-400/80 mt-1">Reason: {s.block_reason}</p>
        </div>
      )}

      {/* Action grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Block / unblock */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center mb-2">
            <ShieldAlert className="w-4 h-4 mr-2 text-rose-500" /> Registration Access
          </h3>
          <p className="text-[11px] text-slate-400 mb-3">Blocking prevents new registrations. Existing ones are untouched.</p>
          {s.is_blocked ? (
            <button onClick={() => unblock.mutate()} disabled={unblock.isPending}
              className="w-full flex items-center justify-center py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer">
              <ShieldCheck className="w-4 h-4 mr-1.5" /> Unblock Student
            </button>
          ) : showBlock ? (
            <div className="space-y-2">
              <input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Reason for blocking"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              <div className="flex gap-2">
                <button onClick={() => blockReason.trim() && block.mutate()} disabled={block.isPending}
                  className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer">Confirm Block</button>
                <button onClick={() => setShowBlock(false)} className="px-3 py-2 text-xs font-semibold text-slate-500 cursor-pointer">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShowBlock(true)}
              className="w-full flex items-center justify-center py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer">
              <Ban className="w-4 h-4 mr-1.5" /> Block Student
            </button>
          )}
        </div>

        {/* Portal access toggle */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center mb-2">
            <KeyRound className="w-4 h-4 mr-2 text-cyan-500" /> Student Portal Access
          </h3>
          <p className="text-[11px] text-slate-400 mb-3">
            {s.portal_access === false
              ? 'Login is DISABLED. Data is preserved; the student cannot sign in.'
              : 'Login is enabled. Disable to block sign-in without deleting any data.'}
          </p>
          {s.portal_access === false ? (
            <button onClick={() => portalAccess.mutate(true)} disabled={portalAccess.isPending}
              className="w-full flex items-center justify-center py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer">
              <ShieldCheck className="w-4 h-4 mr-1.5" /> Enable Portal Access
            </button>
          ) : (
            <button onClick={() => portalAccess.mutate(false)} disabled={portalAccess.isPending}
              className="w-full flex items-center justify-center py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer">
              <Ban className="w-4 h-4 mr-1.5" /> Disable Portal Access
            </button>
          )}
        </div>

        {/* Reset password */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center mb-2">
            <KeyRound className="w-4 h-4 mr-2 text-indigo-500" /> Reset Password
          </h3>
          <p className="text-[11px] text-slate-400 mb-3">{s.has_login ? 'Set a new login password for this student.' : 'No login account linked.'}</p>
          {s.has_login && (showReset ? (
            <div className="space-y-2">
              <input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              <div className="flex gap-2">
                <button onClick={() => newPassword.length >= 6 && reset.mutate()} disabled={reset.isPending}
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer">Set Password</button>
                <button onClick={() => setShowReset(false)} className="px-3 py-2 text-xs font-semibold text-slate-500 cursor-pointer">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShowReset(true)}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer">Reset Password</button>
          ))}
        </div>
      </div>

      {/* Academics editor */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center">
            <GraduationCap className="w-4 h-4 mr-2 text-indigo-500" /> Academic Details
          </h3>
          {!editing ? (
            <button onClick={() => setEditing(true)} className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer">Edit</button>
          ) : (
            <div className="flex gap-2">
              <button onClick={() => saveAcad.mutate()} disabled={saveAcad.isPending}
                className="flex items-center px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer">
                <Save className="w-3 h-3 mr-1" /> Save
              </button>
              <button onClick={() => { setEditing(false); setAcad({}); }} className="text-[11px] font-semibold text-slate-500 cursor-pointer">Cancel</button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['CGPA', 'cgpa', s.cgpa], ['10th %', 'tenth_percentage', s.tenth_percentage],
            ['12th %', 'twelfth_percentage', s.twelfth_percentage], ['Arrears', 'standing_arrears', s.standing_arrears],
          ].map(([label, key, val]) => (
            <div key={key as string}>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">{label}</label>
              {editing ? (
                <input type="number" step="0.01" defaultValue={val as number}
                  onChange={(e) => setAcad((p) => ({ ...p, [key as string]: Number(e.target.value) }))}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              ) : (
                <span className="text-sm font-bold text-slate-900 dark:text-white">{val}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Coordinator + archive */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Assigned Coordinator</h3>
          <select
            defaultValue={s.coordinator_id ?? ''}
            onChange={(e) => e.target.value && reassign.mutate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
          >
            <option value="">— Unassigned —</option>
            {data.coordinators.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.department})</option>
            ))}
          </select>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/40 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-rose-600 flex items-center mb-2">
            <Trash2 className="w-4 h-4 mr-2" /> Archive Student
          </h3>
          <p className="text-[11px] text-slate-400 mb-3">Soft-delete: hides the student but preserves all placement history permanently.</p>
          <button
            onClick={() => { if (window.confirm(`Archive ${s.name}? Their history is kept but they'll be hidden from active lists.`)) archive.mutate(); }}
            className="w-full py-2 border border-rose-300 dark:border-rose-800 text-rose-600 rounded-xl text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
            Archive Student
          </button>
        </div>
      </div>

      {/* Block history */}
      {s.block_history && s.block_history.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Block History</h3>
          <div className="space-y-2">
            {[...s.block_history].reverse().map((h: any, i: number) => (
              <div key={i} className="flex items-center justify-between text-[11px] p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                <span className={`font-bold ${h.action === 'blocked' ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {h.action === 'blocked' ? 'Blocked' : 'Unblocked'}
                </span>
                <span className="text-slate-500 flex-1 mx-3 truncate">{h.reason}</span>
                <span className="text-slate-400">{h.by} · {new Date(h.at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default StudentControl;
