import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { eligibilityService, studentService } from '../services/api';
import { EligibilityRule, RuleCondition, Student, Operator } from '../types';
import { 
  Sliders, Plus, Trash2, Cpu, RefreshCw, CheckCircle2, XCircle, 
  Download, FileSpreadsheet, FileText, ChevronRight, HelpCircle, Save, Check
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

export const EligibilityRuleBuilder: React.FC = () => {
  const queryClient = useQueryClient();
  const [ruleName, setRuleName] = useState('Custom Filter Profile');
  const [conditions, setConditions] = useState<RuleCondition[]>([
    { field: 'cgpa', operator: '>=', value: 7.5 },
    { field: 'standingArrears', operator: '==', value: 0 }
  ]);

  // Results State
  const [calculating, setCalculating] = useState(false);
  const [results, setResults] = useState<{
    eligible: Student[];
    notEligible: Student[];
    percentEligible: number;
  } | null>(null);
  
  const [activeTab, setActiveTab] = useState<'eligible' | 'notEligible'>('eligible');
  const [showSaveMessage, setShowSaveMessage] = useState(false);

  // Queries
  const { data: savedRules = [] } = useQuery({
    queryKey: ['eligibility-rules'],
    queryFn: eligibilityService.getRules
  });

  const saveRuleMutation = useMutation({
    mutationFn: eligibilityService.saveRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['eligibility-rules'] });
      setShowSaveMessage(true);
      setTimeout(() => setShowSaveMessage(false), 3000);
    }
  });

  const loadTemplateRule = (rule: EligibilityRule) => {
    setRuleName(rule.name);
    setConditions(rule.conditions);
    setResults(null);
  };

  const addConditionRow = () => {
    setConditions(prev => [
      ...prev,
      { field: 'cgpa', operator: '>=', value: 6.0 }
    ]);
  };

  const removeConditionRow = (index: number) => {
    setConditions(prev => prev.filter((_, idx) => idx !== index));
  };

  const updateConditionField = (index: number, field: RuleCondition['field']) => {
    setConditions(prev => {
      const updated = [...prev];
      updated[index] = {
        field,
        operator: field === 'department' ? 'IN' : '>=',
        value: field === 'department' ? ['CSE', 'IT'] : 0
      };
      return updated;
    });
  };

  const updateConditionOperator = (index: number, operator: Operator) => {
    setConditions(prev => {
      const updated = [...prev];
      updated[index].operator = operator;
      return updated;
    });
  };

  const updateConditionValue = (index: number, value: any) => {
    setConditions(prev => {
      const updated = [...prev];
      updated[index].value = value;
      return updated;
    });
  };

  const handleCalculate = async () => {
    setCalculating(true);
    setResults(null);
    try {
      const evaluation = await eligibilityService.evaluateRule(conditions);
      setResults(evaluation);
    } catch (err) {
      console.error(err);
    } finally {
      setCalculating(false);
    }
  };

  const handleSaveTemplate = () => {
    saveRuleMutation.mutate({
      name: ruleName,
      conditions
    });
  };

  const handleDownloadExcel = () => {
    if (!results) return;
    const headers = ['Roll No', 'Name', 'Department', 'CGPA', 'Standing Arrears', 'Status'];
    const rows = (activeTab === 'eligible' ? results.eligible : results.notEligible).map(s => [
      s.rollNo, s.name, s.department, s.cgpa, s.standingArrears, s.placementStatus
    ]);
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${ruleName.toLowerCase().replace(/ /g, '_')}_${activeTab}_roster.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPDF = () => {
    if (!results) return;
    const list = activeTab === 'eligible' ? results.eligible : results.notEligible;
    const title = `${ruleName} — ${activeTab === 'eligible' ? 'Eligible' : 'Not Eligible'} Students`;
    const rowsHtml = list
      .map(
        (s) =>
          `<tr><td>${s.rollNo}</td><td>${s.name}</td><td>${s.department}</td><td>${s.cgpa}</td><td>${s.standingArrears}</td><td>${s.placementStatus}</td></tr>`
      )
      .join('');
    const html = `<!DOCTYPE html><html><head><title>${title}</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}
      h1{font-size:18px;margin-bottom:4px} p{font-size:11px;color:#64748b;margin-top:0}
      table{width:100%;border-collapse:collapse;font-size:11px;margin-top:16px}
      th{background:#4F46E5;color:#fff;text-align:left;padding:8px}
      td{padding:7px 8px;border-bottom:1px solid #e2e8f0}
      tr:nth-child(even) td{background:#f8fafc}
    </style></head><body>
      <h1>${title}</h1>
      <p>Generated by CampusDrive AI • ${new Date().toLocaleString()} • ${list.length} students • ${results.percentEligible}% of pool eligible</p>
      <table><thead><tr><th>Roll No</th><th>Name</th><th>Department</th><th>CGPA</th><th>Standing Arrears</th><th>Status</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table>
      <script>window.onload = () => window.print();<\/script>
    </body></html>`;
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Eligibility Rule Builder</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Build visual AND-filters to map student eligibility parameters against recruiting guidelines.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: Rule Builder Canvas */}
        <div className="lg:col-span-2 space-y-6">
          {/* Main workspace */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex-1 max-w-sm">
                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Filter profile name</label>
                <input
                  type="text"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-semibold rounded-lg"
                />
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleSaveTemplate}
                  className="flex items-center px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 mr-1 text-slate-500" />
                  Save Template
                </button>
              </div>
            </div>

            {/* Rules container */}
            <div className="space-y-3 mt-5">
              <span className="inline-block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">IF criteria matches:</span>
              
              {conditions.map((cond, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/30">
                  <span className="text-xs font-semibold text-slate-400 w-8">
                    {idx === 0 ? 'IF' : 'AND'}
                  </span>

                  {/* Field selector */}
                  <select
                    value={cond.field}
                    onChange={(e) => updateConditionField(idx, e.target.value as any)}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="cgpa">CGPA</option>
                    <option value="standingArrears">Standing Arrears</option>
                    <option value="historyArrears">History Arrears</option>
                    <option value="tenthPercent">10th Grade %</option>
                    <option value="twelfthPercent">12th Grade %</option>
                    <option value="department">Department</option>
                  </select>

                  {/* Operator selector */}
                  <select
                    value={cond.operator}
                    onChange={(e) => updateConditionOperator(idx, e.target.value as any)}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {cond.field === 'department' ? (
                      <>
                        <option value="IN">IN</option>
                        <option value="NOT IN">NOT IN</option>
                      </>
                    ) : (
                      <>
                        <option value=">=">&gt;=</option>
                        <option value="<=">&lt;=</option>
                        <option value="==">==</option>
                        <option value="!=">!=</option>
                      </>
                    )}
                  </select>

                  {/* Value field */}
                  {cond.field === 'department' ? (
                    <input
                      type="text"
                      placeholder="e.g. CSE, IT"
                      value={Array.isArray(cond.value) ? cond.value.join(', ') : String(cond.value)}
                      onChange={(e) => updateConditionValue(idx, e.target.value.split(',').map(s => s.trim().toUpperCase()))}
                      className="flex-1 min-w-[120px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs rounded-lg"
                    />
                  ) : (
                    <input
                      type="number"
                      step="0.01"
                      value={typeof cond.value === 'number' ? cond.value : 0}
                      onChange={(e) => updateConditionValue(idx, Number(e.target.value))}
                      className="w-24 px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs rounded-lg font-bold"
                    />
                  )}

                  {/* Delete button */}
                  {conditions.length > 1 && (
                    <button
                      onClick={() => removeConditionRow(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 ml-auto transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={addConditionRow}
                className="flex items-center text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Condition
              </button>
              
              <button
                onClick={handleCalculate}
                disabled={calculating}
                className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
              >
                {calculating ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Evaluating pool...
                  </>
                ) : (
                  <>
                    <Cpu className="w-4 h-4 mr-1.5" />
                    Calculate Eligibility
                  </>
                )}
              </button>
            </div>
            
            {showSaveMessage && (
              <div className="mt-3 p-2 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold rounded-lg flex items-center justify-center">
                <Check className="w-4.5 h-4.5 mr-1.5" />
                Criteria rule saved successfully.
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Saved Filter templates */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5 flex items-center">
              <Sliders className="w-4 h-4 mr-2 text-indigo-500" />
              Templates
            </h3>
            <p className="text-[11px] text-slate-400 mb-4">Fast-load standard recruitment guideline profiles.</p>

            <div className="space-y-3">
              {savedRules.map((rule) => (
                <button
                  key={rule.id}
                  onClick={() => loadTemplateRule(rule)}
                  className="w-full text-left p-3 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 rounded-xl bg-slate-50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 flex items-center justify-between group transition-all"
                >
                  <div>
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white group-hover:text-indigo-500">{rule.name}</span>
                    <span className="block text-[9px] text-slate-400 mt-1">{rule.conditions.length} condition rules</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results View */}
      {results && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Analysis Results</h3>
              <p className="text-xs text-slate-500">Intake evaluation matching the criteria profile</p>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={handleDownloadExcel}
                className="flex items-center px-3.5 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-500" />
                Download Excel
              </button>
              <button
                onClick={handleDownloadPDF}
                className="flex items-center px-3.5 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 mr-2 text-rose-500" />
                Download PDF
              </button>
            </div>
          </div>

          {/* Cards stats grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/30 rounded-2xl flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Eligible Pool</span>
                <span className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 block">{results.eligible.length} students</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/30 rounded-2xl flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Not Eligible</span>
                <span className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 block">{results.notEligible.length} students</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/30 rounded-2xl flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Eligibility Rate</span>
                <span className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 block">{results.percentEligible}% eligible</span>
              </div>
            </div>
          </div>

          {/* Tab selector */}
          <div className="border-b border-slate-100 dark:border-slate-800">
            <div className="flex space-x-6">
              <button
                onClick={() => setActiveTab('eligible')}
                className={`pb-2.5 text-xs font-bold transition-all relative border-b-2 cursor-pointer ${
                  activeTab === 'eligible' 
                    ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600' 
                    : 'text-slate-400 border-transparent hover:text-slate-600'
                }`}
              >
                Eligible Student List ({results.eligible.length})
              </button>
              <button
                onClick={() => setActiveTab('notEligible')}
                className={`pb-2.5 text-xs font-bold transition-all relative border-b-2 cursor-pointer ${
                  activeTab === 'notEligible' 
                    ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600' 
                    : 'text-slate-400 border-transparent hover:text-slate-600'
                }`}
              >
                Not Eligible List ({results.notEligible.length})
              </button>
            </div>
          </div>

          {/* Student mini-table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="p-3 font-semibold text-slate-400">Roll No</th>
                  <th className="p-3 font-semibold text-slate-400">Name</th>
                  <th className="p-3 font-semibold text-slate-400">Department</th>
                  <th className="p-3 font-semibold text-slate-400">CGPA</th>
                  <th className="p-3 font-semibold text-slate-400">Standing Arrears</th>
                  <th className="p-3 font-semibold text-slate-400">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(activeTab === 'eligible' ? results.eligible : results.notEligible).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">No profiles in this category</td>
                  </tr>
                ) : (
                  (activeTab === 'eligible' ? results.eligible : results.notEligible).map((student) => (
                    <tr key={student.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="p-3 text-slate-500 font-semibold">{student.rollNo}</td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">{student.name}</td>
                      <td className="p-3">
                        <Badge variant="secondary">{student.department}</Badge>
                      </td>
                      <td className="p-3 font-bold text-indigo-500">{student.cgpa}</td>
                      <td className="p-3">
                        {student.standingArrears > 0 ? (
                          <span className="text-rose-500 font-semibold">{student.standingArrears} Arrears</span>
                        ) : (
                          <span className="text-emerald-500 font-medium">Clear</span>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge variant={student.resumeUploaded ? 'success' : 'danger'}>
                          {student.resumeUploaded ? 'Resume Ready' : 'Resume Missing'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
export default EligibilityRuleBuilder;
