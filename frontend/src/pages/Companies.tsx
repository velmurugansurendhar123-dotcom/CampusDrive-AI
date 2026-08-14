import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { companyService, departmentService } from '../services/api';
import { Company, CompanyStatus } from '../types';
import { 
  Building2, Plus, Edit2, Trash2, Calendar, MapPin, DollarSign, 
  ExternalLink, FileText, CheckCircle2, ChevronRight, X, Clock, HelpCircle
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useForm } from 'react-hook-form';


/** Checklist multi-select for departments, loaded from the master config.
 *  Writes the selected department names into a hidden input named
 *  `allowedDepartments` (comma-separated) so the existing FormData submit
 *  logic keeps working unchanged. Supports "All Departments". */
const DepartmentChecklist: React.FC<{ initial?: string[] }> = ({ initial = [] }) => {
  const { data: departments = [] } = useQuery({
    queryKey: ['drive-departments'],
    queryFn: () => departmentService.getAll(true), // only enabled
  });
  const allNames = departments.map((d) => d.name);
  const [selected, setSelected] = useState<string[]>(initial);

  const allChecked = allNames.length > 0 && allNames.every((n) => selected.includes(n));
  const toggle = (name: string) =>
    setSelected((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  const toggleAll = () => setSelected(allChecked ? [] : [...allNames]);

  return (
    <div>
      <input type="hidden" name="allowedDepartments" value={selected.join(', ')} />
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-xs font-bold text-slate-600 dark:text-slate-400">Eligible Departments</label>
        <button type="button" onClick={toggleAll}
          className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer">
          {allChecked ? 'Clear all' : 'Select All Departments'}
        </button>
      </div>
      {departments.length === 0 ? (
        <p className="text-[11px] text-slate-400 p-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
          No departments configured yet. Add them under Admin - Departments.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5 p-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 max-h-32 overflow-y-auto">
          {departments.map((d) => {
            const on = selected.includes(d.name);
            return (
              <button type="button" key={d.id} onClick={() => toggle(d.name)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  on ? 'bg-indigo-600 text-white border-indigo-600'
                     : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}>
                {on ? '✓ ' : ''}{d.name}
              </button>
            );
          })}
        </div>
      )}
      {selected.length > 0 && (
        <p className="text-[10px] text-slate-400 mt-1">{selected.length} selected: {selected.join(', ')}</p>
      )}
    </div>
  );
};

export const Companies: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  // Dynamic job roles + custom pipeline stages for the drive being created/edited
  const [extraRoles, setExtraRoles] = useState<string[]>([]);
  const [roleInput, setRoleInput] = useState('');
  const [pipelineStages, setPipelineStages] = useState<string[]>([]);
  const [stageInput, setStageInput] = useState('');
  // In-portal confirmation form: custom fields the student fills when confirming
  const [confirmFields, setConfirmFields] = useState<Array<{ key: string; label: string; type: string; required: boolean; options?: string[] }>>([]);
  const [cfLabel, setCfLabel] = useState('');
  const [cfType, setCfType] = useState('text');
  const [cfRequired, setCfRequired] = useState(false);
  const [cfOptions, setCfOptions] = useState('');

  const addConfirmField = () => {
    const label = cfLabel.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const field: any = { key, label, type: cfType, required: cfRequired };
    if (cfType === 'select') field.options = cfOptions.split(',').map((o) => o.trim()).filter(Boolean);
    setConfirmFields((p) => [...p, field]);
    setCfLabel(''); setCfType('text'); setCfRequired(false); setCfOptions('');
  };

  // Queries & Mutations
  const [showClosed, setShowClosed] = useState(false);
  const { data: companies = [], isLoading } = useQuery({
    queryKey: ['companies-list', showClosed],
    queryFn: () => companyService.getAll(showClosed)
  });

  const createMutation = useMutation({
    mutationFn: companyService.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies-list'] });
      setIsAddOpen(false);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string, data: Partial<Company> }) => companyService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies-list'] });
      setEditingCompany(null);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: companyService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies-list'] });
      setActiveCompany(null);
    }
  });

  const getStatusVariant = (status: CompanyStatus) => {
    switch (status) {
      case 'Active': return 'success';
      case 'Upcoming': return 'warning';
      case 'Completed': return 'secondary';
      default: return 'primary';
    }
  };

  const handleAddSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    
    // Parse allowed departments
    const deptsStr = fd.get('allowedDepartments') as string;
    const allowedDepartments = deptsStr.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

    const companyData: Omit<Company, 'id'> = {
      name: fd.get('name') as string,
      logo: (fd.get('name') as string)[0].toUpperCase(),
      role: fd.get('role') as string,
      packageLpa: Number(fd.get('packageLpa')),
      location: fd.get('location') as string,
      deadline: new Date(fd.get('deadline') as string).toISOString(),
      registrationLink: fd.get('registrationLink') as string,
      confirmationFormUrl: (fd.get('confirmationFormUrl') as string) || '',
      confirmationFields: confirmFields,
      roles: extraRoles,
      pipelineStages: pipelineStages,
      jobDescription: fd.get('jobDescription') as string,
      eligibility: {
        minCgpa: Number(fd.get('minCgpa')),
        minTenth: Number(fd.get('minTenth')),
        minTwelfth: Number(fd.get('minTwelfth')),
        maxArrears: Number(fd.get('maxArrears')),
        allowedDepartments
      },
      status: fd.get('status') as CompanyStatus,
      timeline: [
        { label: 'Registration Open', date: new Date().toISOString().split('T')[0], completed: true },
        { label: 'Coding Assessment', date: fd.get('deadline') as string, completed: false },
        { label: 'Technical Interviews', date: fd.get('deadline') as string, completed: false }
      ]
    };

    createMutation.mutate(companyData);
  };

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingCompany) return;
    const fd = new FormData(e.currentTarget);
    const deptsStr = fd.get('allowedDepartments') as string;
    const allowedDepartments = deptsStr.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

    const updates: Partial<Company> = {
      name: fd.get('name') as string,
      role: fd.get('role') as string,
      packageLpa: Number(fd.get('packageLpa')),
      location: fd.get('location') as string,
      deadline: new Date(fd.get('deadline') as string).toISOString(),
      registrationLink: fd.get('registrationLink') as string,
      confirmationFormUrl: (fd.get('confirmationFormUrl') as string) || '',
      confirmationFields: confirmFields,
      roles: extraRoles,
      pipelineStages: pipelineStages,
      jobDescription: fd.get('jobDescription') as string,
      eligibility: {
        minCgpa: Number(fd.get('minCgpa')),
        minTenth: Number(fd.get('minTenth')),
        minTwelfth: Number(fd.get('minTwelfth')),
        maxArrears: Number(fd.get('maxArrears')),
        allowedDepartments
      },
      status: fd.get('status') as CompanyStatus
    };

    updateMutation.mutate({ id: editingCompany.id, data: updates });
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Add Button */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Recruitment Drives</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure partner company details, cut-off guidelines, and active stages.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowClosed((v) => !v)}
            className={`flex items-center px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              showClosed
                ? 'bg-slate-700 text-white border-slate-700'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
            }`}
            title="Closed drives are hidden by default once their deadline passes"
          >
            {showClosed ? 'Hide closed drives' : 'Show closed drives'}
          </button>
          <button
            onClick={() => { setExtraRoles([]); setPipelineStages([]); setRoleInput(''); setStageInput(''); setConfirmFields([]); setIsAddOpen(true); }}
            className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md hover:shadow-indigo-500/10 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create Drive
          </button>
        </div>
      </div>

      {/* Grid of recruitment drives */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
          <div className="col-span-full text-center p-12 text-slate-400 text-sm">
            Fetching drives...
          </div>
        ) : companies.length === 0 ? (
          <div className="col-span-full text-center py-16 text-slate-400 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <Building2 className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <h4 className="font-semibold text-slate-700 dark:text-slate-300">No company drives defined</h4>
            <p className="text-xs text-slate-500 mt-1">Create your first recruitment drive by clicking Create Drive above.</p>
          </div>
        ) : (
          companies.map((comp) => (
            <div 
              key={comp.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col hover:border-slate-300 dark:hover:border-slate-700 transition-all hover:-translate-y-0.5 glow-card"
            >
              {/* Header block */}
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-cyan-500 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
                    {comp.logo}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">{comp.name}</h3>
                    <span className="text-slate-400 dark:text-slate-500 text-[11px] font-semibold">{comp.role}</span>
                  </div>
                </div>
                <Badge variant={getStatusVariant(comp.status)}>{comp.status}</Badge>
              </div>

              {/* Financial & Location summaries */}
              <div className="grid grid-cols-2 gap-4 mt-5 py-3 border-y border-slate-100 dark:border-slate-800/80">
                <div>
                  <span className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Salary CTC</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center mt-1">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-500 mr-0.5 shrink-0" />
                    {comp.packageLpa} LPA
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Location</span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center mt-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
                    {comp.location}
                  </span>
                </div>
              </div>

              {/* Deadline & Eligibility checks */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">CGPA Target</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">Min {comp.eligibility.minCgpa}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Reg. Cutoff</span>
                  <span className="font-semibold text-rose-500 bg-rose-50 dark:bg-rose-950/20 px-1.5 py-0.5 rounded border border-rose-100 dark:border-rose-900/30">
                    {new Date(comp.deadline).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              </div>

              {/* Action options */}
              <div className="flex items-center space-x-2 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  onClick={() => setActiveCompany(comp)}
                  className="flex-1 flex items-center justify-center px-3 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  View Blueprint
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </button>
                
                <button
                  onClick={() => { setExtraRoles((comp as any).roles ?? []); setPipelineStages((comp as any).pipelineStages ?? []); setRoleInput(''); setStageInput(''); setConfirmFields((comp as any).confirmationFields ?? []); setEditingCompany(comp); }}
                  className="p-2 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl transition-colors cursor-pointer"
                  title="Edit details"
                >
                  <Edit2 className="w-4 h-4" />
                </button>

                <button
                  onClick={() => {
                    if (confirm(`Delete ${comp.name}'s recruitment drive?`)) {
                      deleteMutation.mutate(comp.id);
                    }
                  }}
                  className="p-2 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-600 dark:hover:text-rose-450 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl transition-colors cursor-pointer"
                  title="Delete drive"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Slide-out Blueprint Details Drawer */}
      {activeCompany && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
            onClick={() => setActiveCompany(null)}
          />

          {/* Drawer Body */}
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl flex flex-col p-6 overflow-y-auto animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center">
                <Building2 className="w-5 h-5 mr-2 text-indigo-500" />
                Drive Blueprint
              </h3>
              <button 
                onClick={() => setActiveCompany(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile summary */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center space-x-4 mb-5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 text-white font-extrabold flex items-center justify-center text-xl">
                {activeCompany.logo}
              </div>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white">{activeCompany.name}</h4>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{activeCompany.role}</p>
                <Badge variant={getStatusVariant(activeCompany.status)} className="mt-2">
                  {activeCompany.status}
                </Badge>
              </div>
            </div>

            {/* General info details */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-3 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Salary package</span>
                <span className="text-base font-bold text-slate-850 dark:text-white mt-1 block">{activeCompany.packageLpa} LPA</span>
              </div>
              <div className="p-3 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Deadline</span>
                <span className="text-xs font-semibold text-rose-500 mt-1.5 block">
                  {new Date(activeCompany.deadline).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>

            {/* Job Description */}
            <div className="space-y-2 mb-6">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Role Description</h5>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCompany.jobDescription}
              </p>
            </div>

            {/* Eligibility Requirements */}
            <div className="space-y-4 mb-6">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Cutoff Criteria</h5>
              <div className="grid grid-cols-2 gap-3.5">
                <div className="flex items-center space-x-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-400">Min CGPA: <span className="font-bold text-slate-900 dark:text-white">{activeCompany.eligibility.minCgpa}</span></span>
                </div>
                <div className="flex items-center space-x-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-400">Max Standing Arrear: <span className="font-bold text-slate-900 dark:text-white">{activeCompany.eligibility.maxArrears}</span></span>
                </div>
                <div className="flex items-center space-x-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-400">10th Std Cutoff: <span className="font-bold text-slate-900 dark:text-white">{activeCompany.eligibility.minTenth}%</span></span>
                </div>
                <div className="flex items-center space-x-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-400">12th Std Cutoff: <span className="font-bold text-slate-900 dark:text-white">{activeCompany.eligibility.minTwelfth}%</span></span>
                </div>
              </div>
              
              <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
                <span className="block text-[10px] font-bold text-slate-400 uppercase mb-2">Eligible streams</span>
                <div className="flex flex-wrap gap-1.5">
                  {activeCompany.eligibility.allowedDepartments.map((d) => (
                    <span key={d} className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold border border-indigo-100/50 dark:border-indigo-900/30">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Stepper Timeline Progress */}
            <div className="space-y-4 mb-6">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Recruitment Timeline</h5>
              <div className="relative border-l-2 border-indigo-100 dark:border-indigo-900 ml-3 pl-5 space-y-5">
                {activeCompany.timeline.map((step, idx) => (
                  <div key={idx} className="relative">
                    <div className={`absolute -left-[27px] top-0.5 w-3.5 h-3.5 rounded-full border-2 ${
                      step.completed 
                        ? 'bg-indigo-600 border-indigo-650' 
                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                    }`} />
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">{step.label}</span>
                    <span className="block text-[10px] text-slate-400 mt-0.5">{step.date}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Actions Links */}
            <div className="space-y-3 mt-auto border-t border-slate-100 dark:border-slate-800 pt-5">
              <a
                href={activeCompany.registrationLink}
                target="_blank"
                rel="noreferrer"
                className="w-full flex items-center justify-center p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Launch Partner Portal
                <ExternalLink className="w-4 h-4 ml-1.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Create Drive Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Create Partner Drive">
        <form onSubmit={handleAddSubmit} className="space-y-4 text-left">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Company Name</label>
              <input type="text" name="name" placeholder="e.g. Google" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Role</label>
              <input type="text" name="role" placeholder="e.g. Software Engineer" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Salary CTC (LPA)</label>
              <input type="number" step="0.1" name="packageLpa" placeholder="e.g. 15" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Office Location</label>
              <input type="text" name="location" placeholder="e.g. Bangalore" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Cutoff Date</label>
              <input type="date" name="deadline" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Drive Status</label>
              <select name="status" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs">
                <option value="Active">Active</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min CGPA</label>
              <input type="number" step="0.1" name="minCgpa" placeholder="7.5" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min 10th %</label>
              <input type="number" name="minTenth" placeholder="75" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min 12th %</label>
              <input type="number" name="minTwelfth" placeholder="75" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Allowed Arrears</label>
              <input type="number" name="maxArrears" placeholder="0" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>
            <div>
              <DepartmentChecklist />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Redirect URL</label>
            <input type="url" name="registrationLink" placeholder="https://careers.google.com" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Confirmation Form (optional)</label>
            <input type="url" name="confirmationFormUrl" placeholder="Google / Microsoft Form URL to confirm registration" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
          </div>

          <div className="p-3 border border-indigo-100 dark:border-indigo-900/30 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">In-Portal Confirmation Form (recommended)</label>
            <p className="text-[11px] text-slate-400 mb-2">Add fields students fill inside the portal when they click "I've Registered". Responses save to your database and export to Excel &mdash; no external form needed.</p>
            <div className="flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-40">
                <input value={cfLabel} onChange={(e) => setCfLabel(e.target.value)} placeholder="Field label e.g. Preferred Location"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs" />
              </div>
              <select value={cfType} onChange={(e) => setCfType(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="select">Dropdown</option>
                <option value="checkbox">Yes/No</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} /> Required
              </label>
              <button type="button" onClick={addConfirmField}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer">+ Add Field</button>
            </div>
            {cfType === 'select' && (
              <input value={cfOptions} onChange={(e) => setCfOptions(e.target.value)} placeholder="Dropdown options, comma-separated e.g. Yes, No, Maybe"
                className="w-full mt-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs" />
            )}
            {confirmFields.length > 0 && (
              <div className="mt-2 space-y-1">
                {confirmFields.map((f, i) => (
                  <div key={i} className="flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]">
                    <span><b className="text-slate-700 dark:text-slate-300">{f.label}</b> <span className="text-slate-400">({f.type}{f.required ? ', required' : ''}{f.options ? `: ${f.options.join('/')}` : ''})</span></span>
                    <button type="button" onClick={() => setConfirmFields(confirmFields.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-rose-500 cursor-pointer">&#10005;</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Roles (add one or more)</label>
            <div className="flex gap-2">
              <input value={roleInput} onChange={(e) => setRoleInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = roleInput.trim(); if (v && !extraRoles.includes(v)) setExtraRoles([...extraRoles, v]); setRoleInput(''); } }}
                placeholder="e.g. Data Analyst" className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
              <button type="button" onClick={() => { const v = roleInput.trim(); if (v && !extraRoles.includes(v)) setExtraRoles([...extraRoles, v]); setRoleInput(''); }}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer">+ Add Role</button>
            </div>
            {extraRoles.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {extraRoles.map((r) => (
                  <span key={r} className="flex items-center px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40 rounded-lg text-[11px] font-semibold">
                    {r}<button type="button" onClick={() => setExtraRoles(extraRoles.filter((x) => x !== r))} className="ml-1.5 hover:text-rose-500 cursor-pointer">&#10005;</button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-1">No roles added &mdash; the primary role above will be used.</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Recruitment Pipeline Stages</label>
            <p className="text-[11px] text-slate-400 mb-1.5">Custom rounds between Registered and Selected. Leave empty to use the default Assessment &rarr; Technical &rarr; HR.</p>
            <div className="flex gap-2">
              <input value={stageInput} onChange={(e) => setStageInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = stageInput.trim(); if (v && !pipelineStages.includes(v)) setPipelineStages([...pipelineStages, v]); setStageInput(''); } }}
                placeholder="e.g. Group Discussion" className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
              <button type="button" onClick={() => { const v = stageInput.trim(); if (v && !pipelineStages.includes(v)) setPipelineStages([...pipelineStages, v]); setStageInput(''); }}
                className="px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer">+ Add Stage</button>
              <button type="button" onClick={() => setPipelineStages(['Assessment', 'Technical', 'HR'])}
                className="px-2.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap">Use default trio</button>
              {pipelineStages.length > 0 && (
                <button type="button" onClick={() => setPipelineStages([])} className="px-2.5 py-2 text-[11px] font-semibold text-slate-500 cursor-pointer">Clear</button>
              )}
            </div>
            {pipelineStages.length > 0 && (
              <div className="flex items-center flex-wrap gap-1 mt-2 text-[11px]">
                <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-semibold text-slate-500">Registered</span>
                {pipelineStages.map((st) => (
                  <React.Fragment key={st}>
                    <span className="text-slate-300">&rarr;</span>
                    <span className="flex items-center px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 rounded font-semibold">
                      {st}<button type="button" onClick={() => setPipelineStages(pipelineStages.filter((x) => x !== st))} className="ml-1 hover:text-rose-500 cursor-pointer">&#10005;</button>
                    </span>
                  </React.Fragment>
                ))}
                <span className="text-slate-300">&rarr;</span>
                <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 rounded font-semibold">Selected</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Description & Responsibilities</label>
            <textarea name="jobDescription" rows={3} placeholder="Provide details on scope, tech stacks, and team structure..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required></textarea>
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100 dark:border-slate-850">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold"
            >
              Save Drive
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Drive Modal */}
      {editingCompany && (
        <Modal isOpen={!!editingCompany} onClose={() => setEditingCompany(null)} title="Update Partner Drive">
          <form onSubmit={handleEditSubmit} className="space-y-4 text-left">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Company Name</label>
                <input type="text" name="name" defaultValue={editingCompany.name} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Role</label>
                <input type="text" name="role" defaultValue={editingCompany.role} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Salary CTC (LPA)</label>
                <input type="number" step="0.1" name="packageLpa" defaultValue={editingCompany.packageLpa} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Office Location</label>
                <input type="text" name="location" defaultValue={editingCompany.location} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Cutoff Date</label>
                <input type="date" name="deadline" defaultValue={editingCompany.deadline.split('T')[0]} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Drive Status</label>
                <select name="status" defaultValue={editingCompany.status} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs">
                  <option value="Active">Active</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min CGPA</label>
                <input type="number" step="0.1" name="minCgpa" defaultValue={editingCompany.eligibility.minCgpa} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min 10th %</label>
                <input type="number" name="minTenth" defaultValue={editingCompany.eligibility.minTenth} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Min 12th %</label>
                <input type="number" name="minTwelfth" defaultValue={editingCompany.eligibility.minTwelfth} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Allowed Arrears</label>
                <input type="number" name="maxArrears" defaultValue={editingCompany.eligibility.maxArrears} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
              </div>
              <div>
                <DepartmentChecklist initial={editingCompany.eligibility.allowedDepartments} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Redirect URL</label>
              <input type="url" name="registrationLink" defaultValue={editingCompany.registrationLink} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Registration Confirmation Form (optional)</label>
              <input type="url" name="confirmationFormUrl" defaultValue={(editingCompany as any).confirmationFormUrl ?? ''} placeholder="Google / Microsoft Form URL to confirm registration" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
            </div>

            <div className="p-3 border border-indigo-100 dark:border-indigo-900/30 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">In-Portal Confirmation Form (recommended)</label>
              <p className="text-[11px] text-slate-400 mb-2">Add fields students fill inside the portal when they click "I've Registered". Responses save to your database and export to Excel &mdash; no external form needed.</p>
              <div className="flex flex-wrap gap-2 items-end">
                <div className="flex-1 min-w-40">
                  <input value={cfLabel} onChange={(e) => setCfLabel(e.target.value)} placeholder="Field label e.g. Preferred Location"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs" />
                </div>
                <select value={cfType} onChange={(e) => setCfType(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="select">Dropdown</option>
                  <option value="checkbox">Yes/No</option>
                </select>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} /> Required
                </label>
                <button type="button" onClick={addConfirmField}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer">+ Add Field</button>
              </div>
              {cfType === 'select' && (
                <input value={cfOptions} onChange={(e) => setCfOptions(e.target.value)} placeholder="Dropdown options, comma-separated e.g. Yes, No, Maybe"
                  className="w-full mt-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs" />
              )}
              {confirmFields.length > 0 && (
                <div className="mt-2 space-y-1">
                  {confirmFields.map((f, i) => (
                    <div key={i} className="flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px]">
                      <span><b className="text-slate-700 dark:text-slate-300">{f.label}</b> <span className="text-slate-400">({f.type}{f.required ? ', required' : ''}{f.options ? `: ${f.options.join('/')}` : ''})</span></span>
                      <button type="button" onClick={() => setConfirmFields(confirmFields.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-rose-500 cursor-pointer">&#10005;</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Roles (add one or more)</label>
              <div className="flex gap-2">
                <input value={roleInput} onChange={(e) => setRoleInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = roleInput.trim(); if (v && !extraRoles.includes(v)) setExtraRoles([...extraRoles, v]); setRoleInput(''); } }}
                  placeholder="e.g. Data Analyst" className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
                <button type="button" onClick={() => { const v = roleInput.trim(); if (v && !extraRoles.includes(v)) setExtraRoles([...extraRoles, v]); setRoleInput(''); }}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer">+ Add Role</button>
              </div>
              {extraRoles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {extraRoles.map((r) => (
                    <span key={r} className="flex items-center px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40 rounded-lg text-[11px] font-semibold">
                      {r}<button type="button" onClick={() => setExtraRoles(extraRoles.filter((x) => x !== r))} className="ml-1.5 hover:text-rose-500 cursor-pointer">&#10005;</button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Recruitment Pipeline Stages</label>
              <p className="text-[11px] text-slate-400 mb-1.5">Custom rounds between Registered and Selected.</p>
              <div className="flex gap-2">
                <input value={stageInput} onChange={(e) => setStageInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = stageInput.trim(); if (v && !pipelineStages.includes(v)) setPipelineStages([...pipelineStages, v]); setStageInput(''); } }}
                  placeholder="e.g. Group Discussion" className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
                <button type="button" onClick={() => { const v = stageInput.trim(); if (v && !pipelineStages.includes(v)) setPipelineStages([...pipelineStages, v]); setStageInput(''); }}
                  className="px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer">+ Add Stage</button>
                <button type="button" onClick={() => setPipelineStages(['Assessment', 'Technical', 'HR'])}
                  className="px-2.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap">Use default trio</button>
                {pipelineStages.length > 0 && (
                  <button type="button" onClick={() => setPipelineStages([])} className="px-2.5 py-2 text-[11px] font-semibold text-slate-500 cursor-pointer">Clear</button>
                )}
              </div>
              {pipelineStages.length > 0 && (
                <div className="flex items-center flex-wrap gap-1 mt-2 text-[11px]">
                  <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-semibold text-slate-500">Registered</span>
                  {pipelineStages.map((st) => (
                    <React.Fragment key={st}>
                      <span className="text-slate-300">&rarr;</span>
                      <span className="flex items-center px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 rounded font-semibold">
                        {st}<button type="button" onClick={() => setPipelineStages(pipelineStages.filter((x) => x !== st))} className="ml-1 hover:text-rose-500 cursor-pointer">&#10005;</button>
                      </span>
                    </React.Fragment>
                  ))}
                  <span className="text-slate-300">&rarr;</span>
                  <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 rounded font-semibold">Selected</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Job Description & Responsibilities</label>
              <textarea name="jobDescription" rows={3} defaultValue={editingCompany.jobDescription} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" required></textarea>
            </div>

            <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100 dark:border-slate-850">
              <button
                type="button"
                onClick={() => setEditingCompany(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold"
              >
                Update Drive
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
export default Companies;
