import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { departmentService, DepartmentConfig } from '../services/api';
import {
  Building2, Plus, Trash2, Save, X, Check, Ban, Pencil, Layers,
} from 'lucide-react';

/**
 * Department & Section master configuration.
 * Fully dynamic — add / edit / delete / enable / disable departments and their
 * sections. Drive creation and student import load their dropdowns from here,
 * so the portal works for any college regardless of its structure.
 */
export const DepartmentConfigPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // new department form
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSections, setNewSections] = useState('A, B, C');
  const [adding, setAdding] = useState(false);

  // per-row section editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSections, setEditSections] = useState('');

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['departments-config'],
    queryFn: () => departmentService.getAll(false),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['departments-config'] });
  const ok = (text: string) => { setBanner({ kind: 'ok', text }); refresh(); };
  const fail = (e: any) => setBanner({ kind: 'err', text: e?.response?.data?.detail ?? 'Action failed.' });

  const parseSections = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

  const create = useMutation({
    mutationFn: () => departmentService.create({
      name: newName.trim(), code: newCode.trim() || undefined, sections: parseSections(newSections),
    }),
    onSuccess: () => { ok('Department added.'); setNewName(''); setNewCode(''); setNewSections('A, B, C'); setAdding(false); },
    onError: fail,
  });

  const toggleEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => departmentService.update(id, { enabled }),
    onSuccess: (d) => ok(d.enabled ? `${d.name} enabled.` : `${d.name} disabled.`),
    onError: fail,
  });

  const saveSections = useMutation({
    mutationFn: ({ id, sections }: { id: string; sections: string[] }) => departmentService.update(id, { sections }),
    onSuccess: () => { ok('Sections updated.'); setEditingId(null); },
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: (id: string) => departmentService.remove(id),
    onSuccess: () => ok('Department deleted.'),
    onError: fail,
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
          <Building2 className="w-5 h-5 mr-2 text-indigo-500" /> Departments & Sections
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure your college's departments and sections. Drive creation and student import use this list.
        </p>
      </div>

      {banner && (
        <div className={`p-3 rounded-xl border text-xs font-medium ${
          banner.kind === 'ok'
            ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-600'
        }`}>{banner.text}</div>
      )}

      {/* Add new department */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        {!adding ? (
          <button onClick={() => setAdding(true)}
            className="flex items-center px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer">
            <Plus className="w-4 h-4 mr-1.5" /> Add Department
          </button>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Department Name *</label>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. AI&ML"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code (optional)</label>
                <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="e.g. AM"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Sections (comma-separated)</label>
                <input value={newSections} onChange={(e) => setNewSections(e.target.value)} placeholder="A, B, C"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => newName.trim() && create.mutate()} disabled={create.isPending}
                className="flex items-center px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer">
                <Save className="w-3.5 h-3.5 mr-1.5" /> Save Department
              </button>
              <button onClick={() => setAdding(false)} className="px-3 py-2 text-xs font-semibold text-slate-500 cursor-pointer">Cancel</button>
            </div>
          </div>
        )}
      </div>

      {/* Department list */}
      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading departments…</div>
      ) : (
        <div className="space-y-2">
          {departments.map((d: DepartmentConfig) => (
            <div key={d.id} className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-xs ${
              d.enabled ? 'border-slate-200 dark:border-slate-800' : 'border-slate-200 dark:border-slate-800 opacity-60'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center">
                    <span className="text-[11px] font-black text-indigo-600 dark:text-indigo-400">{d.code || d.name.slice(0, 2)}</span>
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{d.name}</span>
                    {!d.enabled && <span className="ml-2 text-[10px] font-bold text-rose-500">DISABLED</span>}
                    <div className="flex items-center gap-1 mt-0.5">
                      <Layers className="w-3 h-3 text-slate-400" />
                      <span className="text-[11px] text-slate-400">
                        {d.sections.length ? d.sections.join(' · ') : 'No sections'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => { setEditingId(editingId === d.id ? null : d.id); setEditSections(d.sections.join(', ')); }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Edit sections">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => toggleEnabled.mutate({ id: d.id, enabled: !d.enabled })}
                    className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${d.enabled ? 'text-emerald-500' : 'text-slate-400'}`}
                    title={d.enabled ? 'Disable' : 'Enable'}>
                    {d.enabled ? <Check className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => { if (window.confirm(`Delete department "${d.name}"? Existing students keep their department value.`)) remove.mutate(d.id); }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {editingId === d.id && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Sections (comma-separated, any names)</label>
                    <input value={editSections} onChange={(e) => setEditSections(e.target.value)} placeholder="A, B, C or custom names"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs" />
                  </div>
                  <button onClick={() => saveSections.mutate({ id: d.id, sections: parseSections(editSections) })}
                    disabled={saveSections.isPending}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer">Save</button>
                  <button onClick={() => setEditingId(null)} className="px-3 py-2 text-xs font-semibold text-slate-500 cursor-pointer">Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default DepartmentConfigPage;
