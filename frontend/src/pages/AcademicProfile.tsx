import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { studentService } from '../services/api';
import { useState } from 'react';
import {
  GraduationCap, BookOpen, Award, Briefcase, Sparkles, TrendingUp,
  Plus, X, Lock, Save,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';

/**
 * Academic Profile — the student's full academic record:
 * scores, semester-wise GPA history, skills, certificates, placement history.
 * All data comes live from the backend student record.
 */
export const AcademicProfile: React.FC = () => {
  const { user } = useAuth();

  const { data: student, isLoading, isError } = useQuery({
    queryKey: ['academic-profile', user?.email],
    queryFn: () => studentService.getByEmail(user?.email || ''),
    enabled: !!user?.email,
    retry: false,
  });

  const queryClient = useQueryClient();
  const [editingSkills, setEditingSkills] = useState(false);
  const [skillInput, setSkillInput] = useState('');
  const [localSkills, setLocalSkills] = useState<string[] | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const skills = localSkills ?? student?.skills ?? [];

  const saveProfile = useMutation({
    mutationFn: (updates: { phone?: string; skills?: string[] }) => studentService.updateMyProfile(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['academic-profile'] });
      setSaved(true);
      setEditingSkills(false);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const addSkill = () => {
    const s = skillInput.trim();
    if (s && !skills.includes(s)) setLocalSkills([...skills, s]);
    setSkillInput('');
  };
  const removeSkill = (s: string) => setLocalSkills(skills.filter((x) => x !== s));

  const maxGpa = 10;

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          ))}
        </div>
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
      </div>
    );
  }

  if (isError || !student) {
    return (
      <div className="p-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
        <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300">No student record linked</h2>
        <p className="text-xs text-slate-400 mt-1">
          This account ({user?.email}) is not linked to a student academic record.
        </p>
      </div>
    );
  }



  const scoreCards = [
    { label: 'CGPA', value: student.cgpa, accent: 'text-indigo-600 dark:text-indigo-400' },
    { label: '10th %', value: `${student.tenthPercent}%`, accent: 'text-cyan-600 dark:text-cyan-400' },
    { label: '12th %', value: `${student.twelfthPercent}%`, accent: 'text-cyan-600 dark:text-cyan-400' },
    {
      label: 'Standing Arrears',
      value: student.standingArrears,
      accent: student.standingArrears > 0 ? 'text-rose-500' : 'text-emerald-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="p-6 bg-gradient-to-r from-indigo-600 to-cyan-600 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center space-x-2 bg-white/10 w-fit px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-xs mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Academic Profile</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold">{student.name}</h1>
          <p className="text-xs text-white/80 mt-1">
            {student.rollNo} | {student.department} Section {student.section} | Batch {student.batch}
          </p>
        </div>
        <div className="absolute -bottom-6 -right-6 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
      </div>

      {/* Academics read-only note */}
      <div className="flex items-center text-[11px] text-slate-400 -mt-2">
        <Lock className="w-3 h-3 mr-1.5" /> Academic details (CGPA, marks, arrears) are managed by the placement office and can't be edited here. You can edit your skills below.
      </div>

      {/* Score cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {scoreCards.map((card) => (
          <div
            key={card.label}
            className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs text-center"
          >
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {card.label}
            </span>
            <span className={`block text-2xl font-black mt-1 ${card.accent}`}>{card.value}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Semester history */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center">
            <TrendingUp className="w-4.5 h-4.5 mr-2 text-indigo-500" />
            Semester GPA History
          </h3>
          {student.semesterHistory.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No semester records available yet.</p>
          ) : (
            <div className="space-y-3">
              {student.semesterHistory.map((sem) => (
                <div key={sem.semester} className="flex items-center space-x-3">
                  <span className="text-[10px] font-bold text-slate-400 w-14 shrink-0 uppercase">
                    Sem {sem.semester}
                  </span>
                  <div className="flex-1 bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-indigo-500 to-cyan-500 h-full rounded-full transition-all"
                      style={{ width: `${(sem.gpa / maxGpa) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-10 text-right shrink-0">
                    {sem.gpa}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Skills + history arrears */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center">
              <BookOpen className="w-4.5 h-4.5 mr-2 text-indigo-500" />
              Skills
            </h3>
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span key={skill} className="flex items-center px-3 py-1 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40 rounded-lg text-[11px] font-semibold">
                  {skill}
                  {editingSkills && (
                    <button onClick={() => removeSkill(skill)} className="ml-1.5 text-indigo-400 hover:text-rose-500 cursor-pointer"><X className="w-3 h-3" /></button>
                  )}
                </span>
              ))}
              {skills.length === 0 && !editingSkills && <p className="text-xs text-slate-400">No skills added yet.</p>}
            </div>

            {editingSkills ? (
              <div className="mt-3 space-y-2">
                <div className="flex gap-2">
                  <input value={skillInput} onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }}
                    placeholder="Add a skill" className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs" />
                  <button onClick={addSkill} className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => saveProfile.mutate({ skills })} disabled={saveProfile.isPending}
                    className="flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60 cursor-pointer">
                    <Save className="w-3.5 h-3.5 mr-1" /> Save
                  </button>
                  <button onClick={() => { setEditingSkills(false); setLocalSkills(null); }} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer">Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setEditingSkills(true)} className="mt-3 text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer">+ Edit skills</button>
            )}
            {saved && <p className="text-[11px] text-emerald-600 font-semibold mt-2">Saved ✓</p>}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center">
              <Award className="w-4.5 h-4.5 mr-2 text-indigo-500" />
              Certificates
            </h3>
            {student.certificates.length === 0 ? (
              <p className="text-xs text-slate-400">No certificates uploaded yet.</p>
            ) : (
              <ul className="space-y-2">
                {student.certificates.map((cert, i) => (
                  <li
                    key={i}
                    className="flex items-center text-xs text-slate-700 dark:text-slate-300 p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-100 dark:border-slate-800"
                  >
                    <Award className="w-3.5 h-3.5 text-amber-500 mr-2 shrink-0" />
                    {cert}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Placement history */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center">
          <Briefcase className="w-4.5 h-4.5 mr-2 text-indigo-500" />
          Placement History
          <span className="ml-3">
            <Badge variant={student.placementStatus === 'Placed' ? 'success' : 'secondary'}>
              {student.placementStatus}
            </Badge>
          </span>
        </h3>
        {student.offers.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            No offers yet — keep applying to eligible drives!
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {student.offers.map((company, i) => (
              <div
                key={i}
                className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-400"
              >
                {company}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default AcademicProfile;
