import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { studentService } from '../services/api';
import { Student, PlacementStatus } from '../types';
import { 
  Search, Filter, ChevronDown, ChevronUp, Plus, Edit2, Trash2, 
  Download, Upload, Eye, X, GraduationCap, Award, SlidersHorizontal,
  CheckCircle2, AlertCircle, FileText, ChevronLeft, ChevronRight
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

// Zod Validation Schema for Student Form
const studentFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  rollNo: z.string().min(4, 'Roll number must be at least 4 characters'),
  email: z.string().email('Please enter a valid academic email address'),
  phone: z.string().min(10, 'Phone number must be at least 10 digits'),
  department: z.string().min(1, 'Please select a department'),
  section: z.string().min(1, 'Please enter section'),
  cgpa: z.preprocess(val => Number(val), z.number().min(0).max(10, 'CGPA must be between 0 and 10')),
  tenthPercent: z.preprocess(val => Number(val), z.number().min(0).max(100, 'Percentage must be between 0 and 100')),
  twelfthPercent: z.preprocess(val => Number(val), z.number().min(0).max(100, 'Percentage must be between 0 and 100')),
  standingArrears: z.preprocess(val => Number(val), z.number().min(0, 'Cannot be negative')),
  historyArrears: z.preprocess(val => Number(val), z.number().min(0, 'Cannot be negative')),
  gender: z.enum(['Male', 'Female', 'Other'] as const),
  batch: z.string().min(4, 'Batch is required'),
  resumeUploaded: z.boolean().default(false),
  placementStatus: z.enum(['Unplaced', 'In-Process', 'Placed'] as const),
  skills: z.string()
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

export const Students: React.FC = () => {
  const queryClient = useQueryClient();
  
  // Table State
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [minCgpa, setMinCgpa] = useState('');
  const [maxArrears, setMaxArrears] = useState('All');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<keyof Student>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Selection state
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  
  // Drawer/Modal States
  const [activeDetailStudent, setActiveDetailStudent] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any[]>([]);

  // Queries & Mutations
  const { data: students = [], isLoading } = useQuery({
    queryKey: ['students-list'],
    queryFn: studentService.getAll
  });

  const createMutation = useMutation({
    mutationFn: studentService.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      setIsAddOpen(false);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string, data: Partial<Student> }) => studentService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      setEditingStudent(null);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: studentService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      setSelectedStudentIds([]);
    }
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: studentService.bulkDelete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      setSelectedStudentIds([]);
    }
  });

  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);

  const bulkImportMutation = useMutation({
    mutationFn: (file: File) => studentService.bulkImportFile(file),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      setImportResult(
        `${res.created} students imported, ${res.accounts_created} login accounts created` +
        (res.skipped ? ` (${res.skipped} duplicates skipped).` : '.') +
        ` Students log in with their roll number as both username and password.`
      );
      setImportFile(null);
      setImportPreview([]);
      setTimeout(() => { setIsImportOpen(false); setImportResult(null); }, 4000);
    },
    onError: (e: any) => setImportError(e?.response?.data?.detail ?? 'Import failed.'),
  });

  // Form setups
  const { register, handleSubmit, reset, formState: { errors } } = useForm<any>({
    resolver: zodResolver(studentFormSchema)
  });

  const handleSort = (field: keyof Student) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const toggleSelectAll = () => {
    if (selectedStudentIds.length === filteredStudents.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredStudents.map(s => s.id));
    }
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedStudentIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Filter logic
  const filteredStudents = students.filter(student => {
    const matchesSearch = student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          student.rollNo.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = selectedDept === 'All' || student.department === selectedDept;
    const matchesStatus = selectedStatus === 'All' || student.placementStatus === selectedStatus;
    const matchesCgpa = minCgpa === '' || student.cgpa >= parseFloat(minCgpa);
    const matchesArrears = maxArrears === 'All' || student.standingArrears <= parseInt(maxArrears);

    return matchesSearch && matchesDept && matchesStatus && matchesCgpa && matchesArrears;
  });

  // Sorting logic
  const sortedStudents = [...filteredStudents].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    if (typeof valA === 'number' && typeof valB === 'number') {
      return sortOrder === 'asc' ? valA - valB : valB - valA;
    }
    return sortOrder === 'asc' 
      ? String(valA).localeCompare(String(valB)) 
      : String(valB).localeCompare(String(valA));
  });

  // Pagination
  const totalPages = Math.ceil(sortedStudents.length / itemsPerPage);
  const currentStudents = sortedStudents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Bulk actions
  const handleDeleteSelected = () => {
    if (confirm(`Delete ${selectedStudentIds.length} students?`)) {
      bulkDeleteMutation.mutate(selectedStudentIds);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Roll No', 'Name', 'Email', 'Department', 'CGPA', 'Standing Arrears', 'Status'];
    const rows = filteredStudents.map(s => [
      s.rollNo, s.name, s.email, s.department, s.cgpa, s.standingArrears, s.placementStatus
    ]);
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `campusdrive_students_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Parse the uploaded CSV/XLSX into a real preview (reads YOUR file, not samples)
  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setImportError(null);

    const normalize = (rows: any[]) =>
      rows
        .filter((r) => r && (r.roll_number || r.rollNo || r['Roll Number']))
        .map((r) => ({
          name: r.name ?? r.Name ?? '',
          rollNo: r.roll_number ?? r.rollNo ?? r['Roll Number'] ?? '',
          email: r.email ?? r.Email ?? '',
          department: r.department ?? r.Department ?? r.dept ?? '',
          cgpa: Number(r.cgpa ?? r.CGPA ?? 0),
        }));

    const name = file.name.toLowerCase();
    if (!name.endsWith('.csv')) {
      // Excel files are sent to the backend as-is (it parses them); preview needs CSV.
      setImportPreview([]);
      setImportError('Preview works for .csv files. Excel (.xlsx) files will still import correctly on the server — or save your sheet as .csv to see a preview.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) { setImportError('The file has no data rows.'); return; }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const idx = (k: string) => headers.indexOf(k);
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',');
        const get = (k: string) => (idx(k) >= 0 ? (cols[idx(k)] || '').trim() : '');
        return {
          name: get('name'),
          rollNo: get('roll_number'),
          email: get('email'),
          department: get('department'),
          cgpa: Number(get('cgpa') || 0),
        };
      }).filter((r) => r.rollNo);
      if (rows.length === 0) setImportError('No valid rows found. Check that your headers match the template (roll_number, name, email, department, batch).');
      setImportPreview(rows);
    };
    reader.readAsText(file);
  };

  // Send the ACTUAL file to the backend (creates records + login accounts).
  const submitImport = () => {
    if (!importFile) return;
    bulkImportMutation.mutate(importFile);
  };

  const onAddSubmit = (data: StudentFormValues) => {
    createMutation.mutate({
      ...data,
      skills: data.skills.split(',').map(s => s.trim()).filter(Boolean),
      certificates: [],
      resumeUploaded: data.resumeUploaded || false,
      resumeUrl: data.resumeUploaded ? `${data.name.replace(/\s+/g, '_')}_Resume.pdf` : undefined
    });
  };

  return (
    <div className="space-y-6">
      {/* Header and top controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Student Roster</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Browse profile credentials, upload resumes, and review filter statuses.
          </p>
        </div>
        
        {/* Action button cluster */}
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleExportCSV}
            className="flex items-center px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 mr-2" />
            Export CSV
          </button>
          <button
            onClick={() => setIsImportOpen(true)}
            className="flex items-center px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 mr-2" />
            Bulk Import
          </button>
          <button
            onClick={() => {
              reset({
                name: '', rollNo: '', email: '', phone: '', department: 'CSE', section: 'A',
                cgpa: 8.0, tenthPercent: 85, twelfthPercent: 85, standingArrears: 0,
                historyArrears: 0, gender: 'Male', batch: '2022-2026', resumeUploaded: true,
                placementStatus: 'Unplaced', skills: 'JavaScript, Python' as any
              });
              setIsAddOpen(true);
            }}
            className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md hover:shadow-indigo-500/10 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Student
          </button>
        </div>
      </div>

      {/* Search and Filters panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1 relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4.5 h-4.5" />
            </span>
            <input
              type="text"
              placeholder="Search students by name, roll number..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-900 dark:text-white"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center px-4 py-2 border rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              showFilters 
                ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/50' 
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            <Filter className="w-3.5 h-3.5 mr-2" />
            Filters
            {showFilters ? <ChevronUp className="w-3.5 h-3.5 ml-1.5" /> : <ChevronDown className="w-3.5 h-3.5 ml-1.5" />}
          </button>
        </div>

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            {/* Department */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Department</label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-950 dark:text-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">All Departments</option>
                <option value="CSE">CSE</option>
                <option value="AI&ML">AI&ML</option>
                <option value="IT">IT</option>
                <option value="ECE">ECE</option>
              </select>
            </div>

            {/* Placement Status */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-950 dark:text-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">All Statuses</option>
                <option value="Unplaced">Unplaced</option>
                <option value="In-Process">In-Process</option>
                <option value="Placed">Placed</option>
              </select>
            </div>

            {/* Min CGPA */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Minimum CGPA</label>
              <input
                type="number"
                step="0.1"
                placeholder="e.g. 7.5"
                value={minCgpa}
                onChange={(e) => setMinCgpa(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-950 dark:text-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {/* Standing Arrears */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Max Standing Arrears</label>
              <select
                value={maxArrears}
                onChange={(e) => setMaxArrears(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-950 dark:text-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">Any Arrears</option>
                <option value="0">0 Arrears (Clear)</option>
                <option value="1">1 Arrear Max</option>
                <option value="2">2 Arrears Max</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Action Actions Info Bar */}
      {selectedStudentIds.length > 0 && (
        <div className="flex items-center justify-between p-3.5 bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30 rounded-xl">
          <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            Selected {selectedStudentIds.length} students
          </span>
          <button
            onClick={handleDeleteSelected}
            className="flex items-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            Delete Selection
          </button>
        </div>
      )}

      {/* Student Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/50 border-b border-slate-200/60 dark:border-slate-800">
                <th className="p-4 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={filteredStudents.length > 0 && selectedStudentIds.length === filteredStudents.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('name')}>
                  <div className="flex items-center">
                    <span>Student</span>
                    {sortBy === 'name' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />)}
                  </div>
                </th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Roll Number</th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Department</th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider cursor-pointer" onClick={() => handleSort('cgpa')}>
                  <div className="flex items-center">
                    <span>CGPA</span>
                    {sortBy === 'cgpa' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />)}
                  </div>
                </th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider" onClick={() => handleSort('standingArrears')}>
                  <div className="flex items-center cursor-pointer">
                    <span>Arrears</span>
                    {sortBy === 'standingArrears' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />)}
                  </div>
                </th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Resume</th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Placement Status</th>
                <th className="p-4 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400 text-sm">
                    Fetching rosters...
                  </td>
                </tr>
              ) : currentStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400 text-sm">
                    <div className="flex flex-col items-center justify-center">
                      <GraduationCap className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-2" />
                      <span className="font-semibold text-slate-600 dark:text-slate-300">No students match filter criteria</span>
                      <span className="text-xs text-slate-500 mt-1">Adjust search parameters and try again</span>
                    </div>
                  </td>
                </tr>
              ) : (
                currentStudents.map((student) => (
                  <tr 
                    key={student.id} 
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="p-4 text-center">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(student.id)}
                        onChange={() => toggleSelectStudent(student.id)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-600 dark:text-slate-300 text-xs">
                          {student.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{student.name}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">{student.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-xs font-medium text-slate-700 dark:text-slate-300">{student.rollNo}</td>
                    <td className="p-4 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Badge variant="secondary">{student.department}</Badge>
                    </td>
                    <td className="p-4 text-xs font-bold text-indigo-600 dark:text-indigo-400">{student.cgpa}</td>
                    <td className="p-4 text-xs font-medium">
                      {student.standingArrears > 0 ? (
                        <span className="text-rose-600 font-semibold">{student.standingArrears} Arrears</span>
                      ) : (
                        <span className="text-emerald-600 font-medium">0 (Clear)</span>
                      )}
                    </td>
                    <td className="p-4 text-xs">
                      {student.resumeUploaded ? (
                        <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Uploaded
                        </span>
                      ) : (
                        <span className="flex items-center text-rose-500 dark:text-rose-400/80 font-medium">
                          <AlertCircle className="w-3.5 h-3.5 mr-1" />
                          Missing
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-xs">
                      <Badge 
                        variant={
                          student.placementStatus === 'Placed' ? 'success' : 
                          student.placementStatus === 'In-Process' ? 'warning' : 'secondary'
                        }
                      >
                        {student.placementStatus}
                      </Badge>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-center space-x-2">
                        <button 
                          onClick={() => setActiveDetailStudent(student)}
                          className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => navigate(`/students/${student.id}/control`)}
                          className="p-1 rounded-md text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                          title="Control Panel (block, reset password, edit)"
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => {
                            setEditingStudent(student);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => {
                            if (confirm(`Delete ${student.name}'s record?`)) {
                              deleteMutation.mutate(student.id);
                            }
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, sortedStudents.length)} of {sortedStudents.length} profiles
            </span>
            <div className="flex items-center space-x-1">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                {currentPage} / {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Student Details Sidebar Drawer (Glass Panel overlay) */}
      {activeDetailStudent && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
            onClick={() => setActiveDetailStudent(null)}
          />

          {/* Drawer container */}
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl flex flex-col p-6 overflow-y-auto animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center">
                <GraduationCap className="w-5 h-5 mr-2 text-indigo-500" />
                Profile Dossier
              </h3>
              <button 
                onClick={() => setActiveDetailStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Summary Card */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center space-x-4 mb-5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 text-white font-extrabold flex items-center justify-center text-xl shadow-md shadow-indigo-500/10">
                {activeDetailStudent.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white">{activeDetailStudent.name}</h4>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{activeDetailStudent.rollNo} | Sec {activeDetailStudent.section}</p>
                <Badge variant={activeDetailStudent.placementStatus === 'Placed' ? 'success' : 'secondary'} className="mt-2">
                  {activeDetailStudent.placementStatus}
                </Badge>
              </div>
            </div>

            {/* Academics Grid */}
            <div className="space-y-4 mb-6">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5">Academic Record</h5>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                  <span className="block text-[10px] font-medium text-slate-400">Current CGPA</span>
                  <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 block">{activeDetailStudent.cgpa}</span>
                </div>
                <div className="p-3.5 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                  <span className="block text-[10px] font-medium text-slate-400">Standing Arrears</span>
                  <span className={`text-lg font-bold mt-0.5 block ${activeDetailStudent.standingArrears > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {activeDetailStudent.standingArrears}
                  </span>
                </div>
                <div className="p-3.5 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                  <span className="block text-[10px] font-medium text-slate-400">10th Standard %</span>
                  <span className="text-base font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">{activeDetailStudent.tenthPercent}%</span>
                </div>
                <div className="p-3.5 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800/50 rounded-xl">
                  <span className="block text-[10px] font-medium text-slate-400">12th Standard %</span>
                  <span className="text-base font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">{activeDetailStudent.twelfthPercent}%</span>
                </div>
              </div>
            </div>

            {/* Semester History Table */}
            <div className="space-y-3 mb-6">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5">GPA Timeline</h5>
              <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900">
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <th className="p-2 text-center font-bold text-slate-400 uppercase">Semester</th>
                      <th className="p-2 text-center font-bold text-slate-400 uppercase">GPA Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeDetailStudent.semesterHistory.map((sem) => (
                      <tr key={sem.semester} className="border-b border-slate-50 dark:border-slate-800/60 last:border-0">
                        <td className="p-2 text-center font-semibold text-slate-600 dark:text-slate-400">Semester {sem.semester}</td>
                        <td className="p-2 text-center font-bold text-indigo-500">{sem.gpa}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Skills & Certificates */}
            <div className="space-y-4 mb-6">
              <div>
                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-2.5">Key Core Skills</h5>
                <div className="flex flex-wrap gap-1.5">
                  {activeDetailStudent.skills.map((skill) => (
                    <span 
                      key={skill}
                      className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold border border-indigo-100/50 dark:border-indigo-900/20"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-2.5">Certificates & Badges</h5>
                {activeDetailStudent.certificates.length === 0 ? (
                  <p className="text-xs text-slate-400">No verified micro-credentials recorded</p>
                ) : (
                  <div className="space-y-2">
                    {activeDetailStudent.certificates.map((cert) => (
                      <div 
                        key={cert} 
                        className="flex items-center text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-2 rounded-lg border border-slate-100 dark:border-slate-800/40"
                      >
                        <Award className="w-4 h-4 text-amber-500 mr-2 shrink-0" />
                        <span className="font-medium truncate">{cert}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Documents Verification section */}
            <div className="space-y-3 mt-auto border-t border-slate-100 dark:border-slate-800 pt-5">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Academic Attachments</h5>
              {activeDetailStudent.resumeUploaded ? (
                <a
                  href={`#download-${activeDetailStudent.resumeUrl}`}
                  className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 rounded-xl bg-slate-50/50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                >
                  <span className="flex items-center">
                    <FileText className="w-4.5 h-4.5 text-rose-500 mr-2.5" />
                    {activeDetailStudent.resumeUrl}
                  </span>
                  <span className="text-indigo-500">Download</span>
                </a>
              ) : (
                <div className="p-3 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-400">
                  No attachments loaded
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Create Student Profile">
        <form onSubmit={handleSubmit(onAddSubmit)} className="space-y-4 text-left">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                placeholder="e.g. Ramesh Kumar"
                {...register('name')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              {errors.name && <p className="text-[10px] text-rose-500 mt-1">{(errors.name as any)?.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Roll Number</label>
              <input
                type="text"
                placeholder="e.g. 21CS105"
                {...register('rollNo')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              {errors.rollNo && <p className="text-[10px] text-rose-500 mt-1">{(errors.rollNo as any)?.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Academic Email</label>
              <input
                type="email"
                placeholder="name@college.edu"
                {...register('email')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              {errors.email && <p className="text-[10px] text-rose-500 mt-1">{(errors.email as any)?.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Phone Number</label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                {...register('phone')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              {errors.phone && <p className="text-[10px] text-rose-500 mt-1">{(errors.phone as any)?.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Dept</label>
              <select
                {...register('department')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="CSE">CSE</option>
                <option value="AI&ML">AI&ML</option>
                <option value="IT">IT</option>
                <option value="ECE">ECE</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Section</label>
              <input
                type="text"
                placeholder="e.g. A"
                {...register('section')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Gender</label>
              <select
                {...register('gender')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">CGPA</label>
              <input
                type="number"
                step="0.01"
                placeholder="e.g. 8.5"
                {...register('cgpa')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Standing Arrears</label>
              <input
                type="number"
                placeholder="0"
                {...register('standingArrears')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">History Arrears</label>
              <input
                type="number"
                placeholder="0"
                {...register('historyArrears')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">10th %</label>
              <input
                type="number"
                placeholder="90"
                {...register('tenthPercent')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">12th %</label>
              <input
                type="number"
                placeholder="90"
                {...register('twelfthPercent')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Graduation Batch</label>
              <input
                type="text"
                placeholder="2022-2026"
                {...register('batch')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Technical Skills (comma-separated)</label>
            <input
              type="text"
              placeholder="e.g. React, Node.js, Python"
              {...register('skills')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="add-resume-uploaded"
              {...register('resumeUploaded')}
              className="rounded border-slate-300 text-indigo-600"
            />
            <label htmlFor="add-resume-uploaded" className="text-xs text-slate-600 dark:text-slate-400 font-semibold select-none">
              Mark resume document as verified / uploaded
            </label>
          </div>

          <div className="flex justify-end space-x-2.5 pt-4 border-t border-slate-100 dark:border-slate-850">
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
              Save Student
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      {editingStudent && (
        <Modal isOpen={!!editingStudent} onClose={() => setEditingStudent(null)} title="Update Student Profile">
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const data = {
                name: formData.get('name') as string,
                email: formData.get('email') as string,
                phone: formData.get('phone') as string,
                cgpa: Number(formData.get('cgpa')),
                standingArrears: Number(formData.get('standingArrears')),
                placementStatus: formData.get('placementStatus') as PlacementStatus
              };
              updateMutation.mutate({ id: editingStudent.id, data });
            }} 
            className="space-y-4 text-left"
          >
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                name="name"
                defaultValue={editingStudent.name}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  name="email"
                  defaultValue={editingStudent.email}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Phone</label>
                <input
                  type="text"
                  name="phone"
                  defaultValue={editingStudent.phone}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">CGPA</label>
                <input
                  type="number"
                  step="0.01"
                  name="cgpa"
                  defaultValue={editingStudent.cgpa}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Standing Arrears</label>
                <input
                  type="number"
                  name="standingArrears"
                  defaultValue={editingStudent.standingArrears}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Placement Status</label>
                <select
                  name="placementStatus"
                  defaultValue={editingStudent.placementStatus}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                >
                  <option value="Unplaced">Unplaced</option>
                  <option value="In-Process">In-Process</option>
                  <option value="Placed">Placed</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end space-x-2.5 pt-4 border-t border-slate-100 dark:border-slate-850">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold"
              >
                Update Record
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Bulk Import Modal */}
      <Modal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} title="Bulk Import Student Records">
        <div className="space-y-4 text-left">
          <p className="text-xs text-slate-500">
            Upload a CSV or Excel spreadsheet containing undergraduate student profiles. The spreadsheet columns must map precisely to our schema fields.
          </p>

          <div className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center hover:border-indigo-500 transition-colors">
            <input
              type="file"
              accept=".csv,.xlsx"
              id="csv-file-picker"
              onChange={handleImportFileChange}
              className="hidden"
            />
            <label htmlFor="csv-file-picker" className="cursor-pointer flex flex-col items-center">
              <Upload className="w-8 h-8 text-slate-400 mb-2.5" />
              <span className="text-xs font-semibold text-indigo-600">Click to upload template sheet</span>
              <span className="text-[10px] text-slate-400 mt-1">Accepts .CSV, .XLSX (Max size 5MB)</span>
            </label>
          </div>

          {importError && (
            <div className="p-2.5 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-lg text-[11px] text-rose-600 font-medium">{importError}</div>
          )}
          {importResult && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-lg text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">{importResult}</div>
          )}

          {importFile && (
            <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs">
              <div className="flex items-center min-w-0">
                <FileText className="w-5 h-5 text-indigo-500 mr-2 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{importFile.name}</span>
              </div>
              <button 
                onClick={() => {
                  setImportFile(null);
                  setImportPreview([]);
                  setImportError(null);
                }}
                className="text-rose-500 font-bold hover:underline"
              >
                Remove
              </button>
            </div>
          )}

          {importPreview.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Preview parsed records ({importPreview.length})</h5>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900">
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className="p-2 font-semibold">Name</th>
                      <th className="p-2 font-semibold">Roll No</th>
                      <th className="p-2 font-semibold">Dept</th>
                      <th className="p-2 font-semibold">CGPA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.map((item, index) => (
                      <tr key={index} className="border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                        <td className="p-2 text-slate-700 dark:text-slate-300">{item.name}</td>
                        <td className="p-2 text-slate-500">{item.rollNo}</td>
                        <td className="p-2 text-slate-500">{item.department}</td>
                        <td className="p-2 font-bold text-indigo-500">{item.cgpa}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100 dark:border-slate-850">
            <button
              onClick={() => {
                setIsImportOpen(false);
                setImportFile(null);
                setImportPreview([]);
              }}
              className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={submitImport}
              disabled={importPreview.length === 0}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              Import Data
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
export default Students;
