import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { registrationService, companyService } from '../services/api';
import { Registration, RegistrationStep } from '../types';
import { 
  ClipboardCheck, Building2, Search, ArrowRight, CheckCircle2, 
  HelpCircle, ChevronRight, RefreshCw, Star, UserPlus
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

export const RegistrationTracker: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedCompany, setSelectedCompany] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Queries
  const { data: companies = [] } = useQuery({
    queryKey: ['tracker-companies'],
    queryFn: companyService.getAll
  });

  const { data: registrations = [], isLoading } = useQuery({
    queryKey: ['tracker-registrations'],
    queryFn: registrationService.getAll
  });

  // Status Mutation
  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string, status: RegistrationStep }) => 
      registrationService.updateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tracker-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    }
  });

  const handleAdvanceStatus = (id: string, currentStatus: RegistrationStep) => {
    const steps: RegistrationStep[] = [
      'Eligible', 'Registered', 'Assessment', 'Technical', 'HR', 'Offer', 'Joined'
    ];
    const currentIndex = steps.indexOf(currentStatus);
    if (currentIndex < steps.length - 1) {
      const nextStatus = steps[currentIndex + 1];
      updateStatusMutation.mutate({ id, status: nextStatus });
    }
  };

  const handleDemoteStatus = (id: string, currentStatus: RegistrationStep) => {
    const steps: RegistrationStep[] = [
      'Eligible', 'Registered', 'Assessment', 'Technical', 'HR', 'Offer', 'Joined'
    ];
    const currentIndex = steps.indexOf(currentStatus);
    if (currentIndex > 0) {
      const prevStatus = steps[currentIndex - 1];
      updateStatusMutation.mutate({ id, status: prevStatus });
    }
  };

  // Funnel calculations
  const steps: RegistrationStep[] = [
    'Eligible', 'Registered', 'Assessment', 'Technical', 'HR', 'Offer', 'Joined'
  ];

  const getFunnelCounts = () => {
    const counts = steps.reduce((acc, step) => {
      acc[step] = 0;
      return acc;
    }, {} as Record<RegistrationStep, number>);

    registrations.forEach(r => {
      if (selectedCompany === 'All' || r.companyName === selectedCompany) {
        counts[r.status] += 1;
      }
    });

    return counts;
  };

  const funnelCounts = getFunnelCounts();
  const maxCount = Math.max(...Object.values(funnelCounts), 1);

  // Filters
  const filteredRegs = registrations.filter(r => {
    const matchesCompany = selectedCompany === 'All' || r.companyName === selectedCompany;
    const matchesSearch = r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          r.studentRollNo.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCompany && matchesSearch;
  });

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Registration Tracker</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Monitor placement drive pipelines, advance candidate rounds, and review registration volumes.
        </p>
      </div>

      {/* Funnel Progress Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-4">Recruitment Pipeline Funnel</h3>
        
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
          {steps.map((step) => {
            const count = funnelCounts[step];
            const pct = Math.round((count / maxCount) * 100);
            return (
              <div 
                key={step} 
                className="p-3 bg-slate-50 dark:bg-slate-850 rounded-xl border border-slate-100 dark:border-slate-800/40 text-center"
              >
                <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{step}</span>
                <span className="block text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{count}</span>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div 
                    className="bg-indigo-500 h-full transition-all duration-500" 
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter and Candidate Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-3">
            <Building2 className="w-5 h-5 text-indigo-500 shrink-0" />
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-850 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="All">All Corporate Drives</option>
              {companies.map(c => (
                <option key={c.id} value={c.name}>{c.name} - {c.role}</option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 max-w-sm">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Search candidate by name, roll..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-850 rounded-xl text-xs focus:outline-hidden text-slate-950 dark:text-white"
            />
          </div>
        </div>

        {/* Candidate List/Table */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="p-3 font-semibold text-slate-400">Candidate Name</th>
                <th className="p-3 font-semibold text-slate-400">Roll No</th>
                <th className="p-3 font-semibold text-slate-400">Company Drive</th>
                <th className="p-3 font-semibold text-slate-400">Salary CTC</th>
                <th className="p-3 font-semibold text-slate-400">Recruitment Phase</th>
                <th className="p-3 font-semibold text-slate-400 text-center">Pipeline Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading registrations...</td>
                </tr>
              ) : filteredRegs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <ClipboardCheck className="w-8 h-8 text-slate-350 dark:text-slate-700 mb-2" />
                      <span className="font-semibold text-slate-750 dark:text-slate-300">No active registrations found</span>
                      <span className="text-[10px] text-slate-500 mt-1">Select another drive or clear filters</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRegs.map((reg) => {
                  const currentStepIndex = steps.indexOf(reg.status);
                  return (
                    <tr key={reg.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{reg.studentName}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{reg.studentDepartment} Section A</p>
                        </div>
                      </td>
                      <td className="p-3 font-semibold text-slate-500">{reg.studentRollNo}</td>
                      <td className="p-3 font-bold text-indigo-600 dark:text-indigo-400">{reg.companyName}</td>
                      <td className="p-3 font-semibold text-slate-700 dark:text-slate-300">{reg.packageLpa} LPA</td>
                      <td className="p-3">
                        <Badge 
                          variant={
                            reg.status === 'Joined' || reg.status === 'Offer' ? 'success' : 
                            reg.status === 'Assessment' || reg.status === 'Technical' || reg.status === 'HR' ? 'warning' : 'primary'
                          }
                        >
                          {reg.status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center space-x-3.5">
                          {/* Step indicator */}
                          <div className="flex items-center space-x-1">
                            {steps.map((st, i) => (
                              <div 
                                key={st} 
                                className={`w-1.5 h-1.5 rounded-full ${
                                  i <= currentStepIndex 
                                    ? 'bg-indigo-500' 
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`} 
                                title={st}
                              />
                            ))}
                          </div>

                          {/* Action Advance/Demote */}
                          <div className="flex space-x-1 shrink-0">
                            <button
                              disabled={reg.status === 'Eligible' || updateStatusMutation.isPending}
                              onClick={() => handleDemoteStatus(reg.id, reg.status)}
                              className="px-1.5 py-0.5 border border-slate-250 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-[10px] font-bold rounded-md disabled:opacity-40"
                              title="Revert step"
                            >
                              Back
                            </button>
                            <button
                              disabled={reg.status === 'Joined' || updateStatusMutation.isPending}
                              onClick={() => handleAdvanceStatus(reg.id, reg.status)}
                              className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold rounded-md disabled:opacity-40"
                              title="Advance step"
                            >
                              Advance
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
export default RegistrationTracker;
