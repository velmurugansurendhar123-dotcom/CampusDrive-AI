import axios from 'axios';
import {
  Student, Company, Registration, EligibilityRule, Notification, SystemLog, User,
  RegistrationStep, EligibilityCriteria, DriveTimelineStep,
} from '../types';

// ====================================================
// REAL FastAPI BACKEND CONNECTION (v2)
// Mappers are matched 1:1 to the shapes in src/types/index.ts,
// so every page renders exactly like it did with mock data.
// ====================================================

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('current_user');
      if (!window.location.pathname.includes('/login')) window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ----------------------------------------------------
// MAPPERS: backend (snake_case) -> frontend types
// ----------------------------------------------------

const cap = (s: string | null | undefined): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : '';

// Dynamic pipeline: unknown stage keys become readable labels ('online_assessment' -> 'Online Assessment')
const stageToLabel = (key: string) =>
  REG_STATUS_TO_UI[key] ?? String(key).split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// Student.placementStatus: 'Unplaced' | 'In-Process' | 'Placed'
const PLACEMENT_TO_UI: Record<string, Student['placementStatus']> = {
  not_placed: 'Unplaced',
  in_process: 'In-Process',
  placed: 'Placed',
};
const PLACEMENT_TO_API: Record<string, string> = {
  Unplaced: 'not_placed',
  'In-Process': 'in_process',
  Placed: 'placed',
};

// Company.status: 'Upcoming' | 'Active' | 'Completed'
const COMPANY_STATUS_TO_UI: Record<string, Company['status']> = {
  upcoming: 'Upcoming',
  active: 'Active',
  closed: 'Completed',
};
const COMPANY_STATUS_TO_API: Record<string, string> = {
  Upcoming: 'upcoming',
  Active: 'active',
  Completed: 'closed',
};

// Registration.status
const REG_STATUS_TO_UI: Record<string, string> = {
  eligible: 'Eligible',
  registered: 'Registered',
  not_registered: 'Not Registered',
  assessment: 'Assessment',
  technical: 'Technical',
  hr: 'HR',
  offer: 'Offer',
  joined: 'Joined',
  rejected: 'Rejected',
};
const REG_STATUS_TO_API: Record<string, string> = Object.fromEntries(
  Object.entries(REG_STATUS_TO_UI).map(([k, v]) => [v, k])
);

// Notification.type: 'Alert' | 'Deadline' | 'General' | 'Company Alerts' | 'Deadline Alerts'
const NOTIF_TYPE_TO_UI: Record<string, Notification['type']> = {
  company_alert: 'Company Alerts',
  deadline_alert: 'Deadline Alerts',
  reminder: 'Alert',
  general: 'General',
};

const mapStudent = (s: any): Student => ({
  id: s.id,
  rollNo: s.roll_number,
  name: s.name,
  email: s.email,
  phone: s.phone ?? '',
  department: s.department,
  section: s.section ?? '',
  cgpa: s.cgpa,
  tenthPercent: s.tenth_percentage,
  twelfthPercent: s.twelfth_percentage,
  standingArrears: s.standing_arrears,
  historyArrears: s.history_arrears,
  gender: (cap(s.gender) || 'Other') as Student['gender'],
  batch: s.batch,
  resumeUploaded: !!s.resume_url,
  resumeUrl: s.resume_url ?? undefined,
  placementStatus: PLACEMENT_TO_UI[s.placement_status] ?? 'Unplaced',
  skills: s.skills ?? [],
  // backend stores certificates as objects; the UI type expects strings
  certificates: (s.certificates ?? []).map((c: any) =>
    typeof c === 'string' ? c : c?.name ?? String(c)
  ),
  semesterHistory: s.semester_history ?? [],
  offers: (s.placement_history ?? []).map((p: any) => p.company),
});

const studentToApi = (s: Partial<Student> & Record<string, any>) => {
  const body: Record<string, any> = {};
  const set = (key: string, val: any) => {
    if (val !== undefined && val !== null && val !== '') body[key] = val;
  };
  set('roll_number', s.rollNo);
  set('name', s.name);
  set('email', s.email);
  set('phone', s.phone);
  set('department', s.department);
  set('section', s.section);
  set('batch', s.batch ?? '2022-2026');
  if (s.gender) body.gender = String(s.gender).toLowerCase();
  if (s.cgpa !== undefined) body.cgpa = Number(s.cgpa);
  if (s.tenthPercent !== undefined) body.tenth_percentage = Number(s.tenthPercent);
  if (s.twelfthPercent !== undefined) body.twelfth_percentage = Number(s.twelfthPercent);
  if (s.standingArrears !== undefined) body.standing_arrears = Number(s.standingArrears);
  if (s.historyArrears !== undefined) body.history_arrears = Number(s.historyArrears);
  if (s.skills) body.skills = s.skills;
  if (s.resumeUrl !== undefined) body.resume_url = s.resumeUrl;
  if (s.placementStatus) body.placement_status = PLACEMENT_TO_API[s.placementStatus] ?? 'not_placed';
  return body;
};

/** Derive the nested EligibilityCriteria the Company card expects
 *  from that company's saved rule conditions. */
const deriveCriteria = (conditions: any[]): EligibilityCriteria => {
  const criteria: EligibilityCriteria = {
    minCgpa: 0,
    minTenth: 0,
    minTwelfth: 0,
    maxArrears: 0,
    allowedDepartments: [],
  };
  for (const c of conditions ?? []) {
    const f = String(c.field);
    if (f === 'cgpa' && (c.operator === '>=' || c.operator === '>')) criteria.minCgpa = Number(c.value) || 0;
    if (f === 'tenth_percentage') criteria.minTenth = Number(c.value) || 0;
    if (f === 'twelfth_percentage') criteria.minTwelfth = Number(c.value) || 0;
    if (f === 'standing_arrears') criteria.maxArrears = Number(c.value) || 0;
    if (f === 'department' && Array.isArray(c.value)) criteria.allowedDepartments = c.value;
  }
  return criteria;
};

/** Build the drive timeline the Company details page renders,
 *  from the real dates + status. */
const buildTimeline = (c: any): DriveTimelineStep[] => {
  const now = new Date();
  const fmt = (d: string | null | undefined) => (d ? String(d).slice(0, 10) : '');
  const past = (d: string | null | undefined) => !!d && new Date(d) < now;
  const done = c.status === 'closed';
  return [
    { label: 'Registration Open', date: fmt(c.created_at), completed: true },
    { label: 'Registration Deadline', date: fmt(c.deadline), completed: done || past(c.deadline) },
    { label: 'Drive Day', date: fmt(c.drive_date), completed: done || past(c.drive_date) },
    { label: 'Results & Offers', date: fmt(c.drive_date), completed: done },
  ];
};

const mapCompany = (c: any, ruleConditions: any[] = []): Company => ({
  id: c.id,
  name: c.name,
  // The company card renders `logo` as TEXT (a single letter badge),
  // exactly like the original mock data ('G', 'M', 'T'...).
  logo: c.logo_url || c.name.charAt(0).toUpperCase(),
  role: c.role,
  packageLpa: c.package,
  location: c.location ?? '',
  deadline: c.deadline ? String(c.deadline).slice(0, 10) : '',
  registrationLink: c.registration_link ?? '',
  confirmationFormUrl: c.confirmation_form_url ?? '',
  confirmationFields: c.confirmation_fields ?? [],
  roles: c.roles ?? [],
  pipelineStages: c.pipeline_stages ?? [],
  jobDescription: c.job_description ?? c.description ?? '',
  eligibility: deriveCriteria(ruleConditions),
  status: COMPANY_STATUS_TO_UI[c.status] ?? 'Upcoming',
  timeline: buildTimeline(c),
});

const companyToApi = (c: Partial<Company> & Record<string, any>) => {
  const body: Record<string, any> = {};
  if (c.name !== undefined) body.name = c.name;
  if (c.role !== undefined) body.role = c.role;
  if (c.packageLpa !== undefined) body.package = Number(c.packageLpa);
  if (c.location !== undefined) body.location = c.location;
  if (c.jobDescription !== undefined) body.job_description = c.jobDescription;
  if (c.registrationLink !== undefined) body.registration_link = c.registrationLink;
  if ((c as any).confirmationFormUrl !== undefined) body.confirmation_form_url = (c as any).confirmationFormUrl || null;
  if ((c as any).confirmationFields !== undefined) body.confirmation_fields = (c as any).confirmationFields;
  if ((c as any).roles !== undefined) body.roles = (c as any).roles;
  if ((c as any).pipelineStages !== undefined) body.pipeline_stages = (c as any).pipelineStages;
  if (c.deadline !== undefined && c.deadline !== '') body.deadline = c.deadline;
  if ((c as any).driveDate !== undefined) body.drive_date = (c as any).driveDate;
  if (c.logo !== undefined && String(c.logo).startsWith('http')) body.logo_url = c.logo;
  if (c.status !== undefined) body.status = COMPANY_STATUS_TO_API[c.status] ?? 'upcoming';
  return body;
};

const mapUser = (u: any): User => ({
  id: u.id,
  name: u.full_name,
  email: u.email,
  role: cap(u.role) as User['role'],
  department: u.department ?? undefined,
  phone: u.phone ?? undefined,
  active: u.is_active,
  avatarUrl: u.photo_url ?? undefined,
});

const mapNotification = (n: any): Notification => ({
  id: n.id,
  title: n.title,
  description: n.message,
  type: NOTIF_TYPE_TO_UI[n.type] ?? 'General',
  date: n.created_at,
  read: n.is_read,
});

// Rule conditions: UI ('tenthPercent', 'NOT IN') <-> API ('tenth_percentage', 'NOT_IN')
const RULE_FIELD_TO_API: Record<string, string> = {
  cgpa: 'cgpa',
  tenthPercent: 'tenth_percentage',
  twelfthPercent: 'twelfth_percentage',
  standingArrears: 'standing_arrears',
  historyArrears: 'history_arrears',
  department: 'department',
};
const RULE_FIELD_TO_UI: Record<string, string> = {
  cgpa: 'cgpa',
  tenth_percentage: 'tenthPercent',
  twelfth_percentage: 'twelfthPercent',
  standing_arrears: 'standingArrears',
  history_arrears: 'historyArrears',
  department: 'department',
};

const ruleConditionToApi = (c: any) => ({
  field: RULE_FIELD_TO_API[c.field] ?? c.field,
  operator: c.operator === 'NOT IN' ? 'NOT_IN' : c.operator,
  value: c.value,
  logic: c.logic ?? 'AND',
});
const ruleConditionToUi = (c: any) => ({
  field: RULE_FIELD_TO_UI[c.field] ?? c.field,
  operator: c.operator === 'NOT_IN' ? 'NOT IN' : c.operator,
  value: c.value,
});

// Fetch every student across pages
const fetchAllStudents = async (): Promise<Student[]> => {
  const all: Student[] = [];
  let page = 1;
  for (;;) {
    const { data } = await apiClient.get('/students', { params: { page, page_size: 1000 } });
    all.push(...data.items.map(mapStudent));
    if (page >= data.total_pages) break;
    page += 1;
  }
  return all;
};

// Fetch companies together with their rules (for the eligibility card)
const fetchCompaniesWithCriteria = async (includeClosed = false): Promise<Company[]> => {
  const [{ data: companies }, rulesRes] = await Promise.all([
    apiClient.get('/companies', { params: { include_closed: includeClosed } }),
    apiClient.get('/eligibility/rules').catch(() => ({ data: [] })),
  ]);
  const ruleByCompany = new Map<string, any[]>();
  for (const r of rulesRes.data ?? []) {
    if (r.company_id && !ruleByCompany.has(r.company_id)) {
      ruleByCompany.set(r.company_id, r.conditions ?? []);
    }
  }
  return companies.map((c: any) => mapCompany(c, ruleByCompany.get(c.id) ?? []));
};

// ----------------------------------------------------
// AUTH SERVICE
// ----------------------------------------------------
export const authService = {
  login: async (email: string, password: string): Promise<User> => {
    const { data } = await apiClient.post('/auth/login', {
      email,
      password,
      remember_me: true,
    });
    localStorage.setItem('access_token', data.access_token);
    localStorage.setItem('refresh_token', data.refresh_token);
    const user = mapUser(data.user);
    localStorage.setItem('current_user', JSON.stringify(user));
    return user;
  },

  logout: async (): Promise<void> => {
    try { await apiClient.post('/auth/logout'); } catch { /* ignore */ }
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('current_user');
  },

  getCurrentUser: async (): Promise<User | null> => {
    const token = localStorage.getItem('access_token');
    if (!token) return null;
    try {
      const { data } = await apiClient.get('/auth/me');
      const user = mapUser(data);
      localStorage.setItem('current_user', JSON.stringify(user));
      return user;
    } catch {
      return null;
    }
  },

  forgotPassword: async (email: string): Promise<string> => {
    const { data } = await apiClient.post('/auth/forgot-password', { email });
    return data.message;
  },

  changePassword: async (oldPassword: string, newPassword: string): Promise<string> => {
    const { data } = await apiClient.post('/auth/change-password', {
      old_password: oldPassword,
      new_password: newPassword,
    });
    return data.message;
  },

  uploadUserPhoto: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post('/uploads/user-photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    // refresh the cached user so the header avatar updates
    try {
      const me = await apiClient.get('/auth/me');
      localStorage.setItem('current_user', JSON.stringify({
        id: me.data.id, name: me.data.full_name, email: me.data.email,
        role: me.data.role.charAt(0).toUpperCase() + me.data.role.slice(1),
        department: me.data.department ?? undefined, phone: me.data.phone ?? undefined,
        active: me.data.is_active, avatarUrl: me.data.photo_url ?? undefined,
      }));
    } catch { /* non-fatal */ }
    return data.photo_url as string;
  },

  updateProfile: async (updates: Partial<User>): Promise<User> => {
    const body: Record<string, any> = {};
    if (updates.name !== undefined) body.full_name = updates.name;
    if (updates.phone !== undefined) body.phone = updates.phone;
    if (updates.department !== undefined) body.department = updates.department;
    if (updates.avatarUrl !== undefined) body.photo_url = updates.avatarUrl;
    const { data } = await apiClient.put('/auth/me', body);
    const user = mapUser(data);
    localStorage.setItem('current_user', JSON.stringify(user));
    return user;
  },
};

// ----------------------------------------------------
// STUDENT SERVICE
// ----------------------------------------------------
export const studentService = {
  getAll: async (): Promise<Student[]> => fetchAllStudents(),

  getById: async (id: string): Promise<Student> => {
    const { data } = await apiClient.get(`/students/${id}`);
    return mapStudent(data);
  },

  getByEmail: async (email: string): Promise<Student> => {
    const { data } = await apiClient.get('/students', {
      params: { search: email, page_size: 5 },
    });
    const exact = data.items.find((s: any) => s.email === email) ?? data.items[0];
    if (!exact) throw new Error('Student not found');
    return mapStudent(exact);
  },

  create: async (student: Omit<Student, 'id' | 'semesterHistory' | 'offers'>): Promise<Student> => {
    const { data } = await apiClient.post('/students', studentToApi(student as any));
    return mapStudent(data);
  },

  update: async (id: string, updates: Partial<Student>): Promise<Student> => {
    const { data } = await apiClient.put(`/students/${id}`, studentToApi(updates as any));
    return mapStudent(data);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/students/${id}`);
  },

  bulkDelete: async (ids: string[]): Promise<void> => {
    await apiClient.post('/students/bulk-delete', { ids });
  },

  uploadResume: async (studentId: string, file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post(`/uploads/resume/${studentId}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.resume_url as string;
  },

  getMyDashboard: async () => {
    const { data } = await apiClient.get('/students/me/dashboard');
    return data as {
      is_blocked?: boolean; block_reason?: string | null;
      cards: { eligible_drives: number; applied: number; in_process: number; attended: number; offers: number; rejections: number; upcoming: number };
      placement_status: string;
      applications: { registration_id: string; company_id: string; company: string; role: string; package: number; status: string; status_label: string; verified: boolean; source: string }[];
      upcoming_drives: { company_id: string; company: string; role: string; package: number; deadline: string | null; registration_link?: string; confirmation_fields?: Array<{ key: string; label: string; type: string; required: boolean; options?: string[] }> }[];
    };
  },

  getMyProfile: async () => {
    const { data } = await apiClient.get('/students/me/profile');
    return data;
  },

  updateMyProfile: async (updates: { phone?: string; skills?: string[]; certificates?: any[] }) => {
    const { data } = await apiClient.put('/students/me/profile', updates);
    return data;
  },

  uploadRegistrationProof: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post('/uploads/registration-proof', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.proof_url as string;
  },

  getResumeScore: async (studentId: string): Promise<{
    score: number;
    found_sections: string[];
    missing_sections: string[];
    suggestions: string[];
    word_count: number;
  }> => {
    const { data } = await apiClient.get(`/uploads/resume-score/${studentId}`);
    return data;
  },

  uploadPhoto: async (studentId: string, file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post(`/uploads/photo/${studentId}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.photo_url as string;
  },

  bulkImport: async (
    students: Array<Omit<Student, 'id' | 'semesterHistory' | 'offers'>>
  ): Promise<Student[]> => {
    const imported: Student[] = [];
    for (const s of students) {
      try {
        const { data } = await apiClient.post('/students', studentToApi(s as any));
        imported.push(mapStudent(data));
      } catch {
        // skip duplicates / invalid rows
      }
    }
    return imported;
  },

  /** Upload the actual CSV file to the backend, which creates student
   *  records AND auto-creates login accounts (password = roll number). */
  bulkImportFile: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post('/students/bulk-import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data as {
      created: number; skipped: number; accounts_created: number;
      errors: { row: number; error: string }[]; login_info: string;
    };
  },
};

// ----------------------------------------------------
// COMPANY SERVICE
// ----------------------------------------------------
export const companyService = {
  getAll: async (includeClosed = false): Promise<Company[]> => fetchCompaniesWithCriteria(includeClosed),

  getById: async (id: string): Promise<Company> => {
    const [{ data: c }, rulesRes] = await Promise.all([
      apiClient.get(`/companies/${id}`),
      apiClient.get('/eligibility/rules').catch(() => ({ data: [] })),
    ]);
    const rule = (rulesRes.data ?? []).find((r: any) => r.company_id === id);
    return mapCompany(c, rule?.conditions ?? []);
  },

  create: async (company: Omit<Company, 'id'>): Promise<Company> => {
    const { data } = await apiClient.post('/companies', companyToApi(company as any));
    // If the form included eligibility criteria, save them as this company's rule
    const criteria = (company as any).eligibility as EligibilityCriteria | undefined;
    if (criteria) {
      const conditions: any[] = [];
      if (criteria.minCgpa > 0)
        conditions.push({ field: 'cgpa', operator: '>=', value: criteria.minCgpa, logic: 'AND' });
      if (criteria.minTenth > 0)
        conditions.push({ field: 'tenth_percentage', operator: '>=', value: criteria.minTenth, logic: 'AND' });
      if (criteria.minTwelfth > 0)
        conditions.push({ field: 'twelfth_percentage', operator: '>=', value: criteria.minTwelfth, logic: 'AND' });
      conditions.push({ field: 'standing_arrears', operator: '<=', value: criteria.maxArrears ?? 0, logic: 'AND' });
      if (criteria.allowedDepartments?.length)
        conditions.push({ field: 'department', operator: 'IN', value: criteria.allowedDepartments, logic: 'AND' });
      try {
        await apiClient.post('/eligibility/rules', {
          name: `${data.name} Criteria`,
          company_id: data.id,
          conditions,
        });
      } catch { /* rule save is best-effort */ }
    }
    return mapCompany(data, []);
  },

  update: async (id: string, updates: Partial<Company>): Promise<Company> => {
    const { data } = await apiClient.put(`/companies/${id}`, companyToApi(updates as any));
    return mapCompany(data, []);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/companies/${id}`);
  },
};

// ----------------------------------------------------
// ELIGIBILITY RULE SERVICE
// ----------------------------------------------------
export const eligibilityService = {
  getRules: async (): Promise<EligibilityRule[]> => {
    const { data } = await apiClient.get('/eligibility/rules');
    return data.map((r: any) => ({
      id: r.id,
      name: r.name,
      conditions: (r.conditions ?? []).map(ruleConditionToUi),
      createdAt: r.created_at,
    }));
  },

  saveRule: async (rule: Omit<EligibilityRule, 'id' | 'createdAt'>): Promise<EligibilityRule> => {
    const { data } = await apiClient.post('/eligibility/rules', {
      name: rule.name ?? 'Untitled Rule',
      company_id: (rule as any).companyId ?? null,
      conditions: (rule.conditions ?? []).map(ruleConditionToApi),
    });
    return {
      id: data.id,
      name: data.name,
      conditions: (data.conditions ?? []).map(ruleConditionToUi),
      createdAt: data.created_at,
    };
  },

  deleteRule: async (id: string): Promise<void> => {
    await apiClient.delete(`/eligibility/rules/${id}`);
  },

  // ---- Drive Alert campaign (review -> send -> retry) ----
  getDriveAlertStatus: async (companyId: string) => {
    const { data } = await apiClient.get(`/eligibility/drive-alert/${companyId}/status`);
    return data as {
      company_name: string; eligible_count: number; has_rule: boolean;
      sent: number; failed: number; pending: number; not_yet_emailed: number;
      failed_samples: { email: string; error: string }[];
    };
  },

  getDriveAlertPreview: async (companyId: string) => {
    const { data } = await apiClient.get(`/eligibility/drive-alert/${companyId}/preview`);
    return data as { subject: string; html: string; sample_student: string; eligible_count: number };
  },

  sendDriveAlert: async (companyId: string) => {
    const { data } = await apiClient.post(`/eligibility/drive-alert/${companyId}/send`);
    return data as { queued: number; message?: string };
  },

  retryDriveAlert: async (companyId: string) => {
    const { data } = await apiClient.post(`/eligibility/drive-alert/${companyId}/retry`);
    return data as { queued: number; message?: string };
  },

  getDriveFunnel: async (companyId: string) => {
    const { data } = await apiClient.get(`/eligibility/drive-funnel/${companyId}`);
    return data as {
      eligible: number; clicked: number; clicked_not_registered: number;
      registered_total: number; registered_portal: number;
      registered_self_confirmed: number; registered_company_list: number; verified: number;
    };
  },

  getDriveSegment: async (companyId: string, segment: string) => {
    const { data } = await apiClient.get(`/eligibility/drive-segments/${companyId}`, { params: { segment } });
    return data as {
      segment: string; count: number; by_department: Record<string, number>;
      students: {
        id: string; name: string; roll_number: string; register_number?: string | null;
        department: string; cgpa: number; email: string; emailed: boolean; clicked: boolean;
        registration_status: string | null; source: string | null; verified: boolean;
      }[];
    };
  },

  downloadDriveSegment: async (companyId: string, segment: string, companyName: string) => {
    const res = await apiClient.get(`/eligibility/drive-segments/${companyId}`, {
      params: { segment, fmt: 'excel' }, responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${companyName}_${segment}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  },

  sendTestAlert: async (companyId: string) => {
    const { data } = await apiClient.post(`/eligibility/drive-alert/${companyId}/test`);
    return data as { message: string };
  },

  evaluateRule: async (
    conditions: EligibilityRule['conditions']
  ): Promise<{ eligible: Student[]; notEligible: Student[]; percentEligible: number }> => {
    const { data } = await apiClient.post('/eligibility/evaluate', {
      conditions: (conditions ?? []).map(ruleConditionToApi),
    });
    return {
      eligible: data.eligible_students.map(mapStudent),
      notEligible: data.not_eligible_students.map(mapStudent),
      percentEligible: Math.round(data.eligibility_percentage),
    };
  },
};

// ----------------------------------------------------
// REGISTRATION TRACKER SERVICE
// ----------------------------------------------------
const mapRegistration = (r: any, studentsById: Map<string, Student>, companiesById: Map<string, any>): Registration => {
  const s: any = studentsById.get(r.student_id) ?? {};
  const c: any = companiesById.get(r.company_id) ?? {};
  return {
    id: r.id,
    studentId: r.student_id,
    studentName: s.name ?? 'Unknown',
    studentRollNo: s.rollNo ?? '',
    studentDepartment: s.department ?? '',
    companyId: r.company_id,
    companyName: c.name ?? 'Unknown',
    packageLpa: c.package ?? 0,
    status: stageToLabel(r.status) as RegistrationStep,
    statusKey: r.status,
    source: r.source ?? 'portal',
    verified: !!r.verified,
    timeline: (r.timeline ?? []).map((t: any) => ({
      stage: stageToLabel(t.stage),
      timestamp: t.timestamp && !String(t.timestamp).endsWith('Z') && !String(t.timestamp).includes('+')
        ? t.timestamp + 'Z' : t.timestamp,
      note: t.note ?? '',
    })),
    updatedAt: r.updated_at,
  } as unknown as Registration;
};

export const registrationService = {
  getAll: async (): Promise<Registration[]> => {
    const [{ data: regs }, students, { data: companiesRaw }] = await Promise.all([
      apiClient.get('/registrations'),
      fetchAllStudents(),
      apiClient.get('/companies'),
    ]);
    const studentsById = new Map(students.map((s) => [s.id, s]));
    const companiesById = new Map(companiesRaw.map((c: any) => [c.id, c]));
    return regs.map((r: any) => mapRegistration(r, studentsById, companiesById));
  },

  apply: async (studentId: string, companyId: string): Promise<Registration> =>
    registrationService.registerForDrive(studentId, companyId),

  updateStatus: async (id: string, status: RegistrationStep): Promise<Registration> => {
    const { data } = await apiClient.patch(`/registrations/${id}/status`, {
      status: REG_STATUS_TO_API[status as string] ?? String(status).toLowerCase(),
    });
    // fetch names for the denormalized fields
    const [student, company] = await Promise.all([
      apiClient.get(`/students/${data.student_id}`).then((r) => r.data).catch(() => ({})),
      apiClient.get(`/companies/${data.company_id}`).then((r) => r.data).catch(() => ({})),
    ]);
    return {
      id: data.id,
      studentId: data.student_id,
      studentName: student.name ?? 'Unknown',
      studentRollNo: student.roll_number ?? '',
      studentDepartment: student.department ?? '',
      companyId: data.company_id,
      companyName: company.name ?? 'Unknown',
      packageLpa: company.package ?? 0,
      status: (REG_STATUS_TO_UI[data.status] ?? cap(data.status)) as RegistrationStep,
      updatedAt: data.updated_at,
    };
  },

  /** Move many registrations to a status in ONE backend call. */
  bulkUpdateStatus: async (
    registrationIds: string[],
    opts: { stageKey?: string; action?: 'next' | 'reject' | 'no_show' | 'to_stage'; note?: string }
  ) => {
    const { data } = await apiClient.post('/registrations/bulk-status', {
      registration_ids: registrationIds,
      status: opts.stageKey ?? null,
      action: opts.action ?? 'to_stage',
      note: opts.note,
    });
    return data as { updated: number; status: string };
  },

  /** The drive's dynamic pipeline: ordered stages with students. */
  getPipelineView: async (companyId: string) => {
    const { data } = await apiClient.get(`/registrations/pipeline/${companyId}`);
    return data as {
      company: { id: string; name: string; roles: string[] };
      stages: {
        key: string; label: string; count: number;
        students: { registration_id: string; student_id: string; name: string; roll_number: string; department: string; cgpa: number; source: string; verified: boolean }[];
      }[];
    };
  },

  /** Upload a company shortlist CSV of roll numbers -> advance them all one round. */
  shortlistUpload: async (
    companyId: string,
    targetStatus: string,
    file: File,
    autoReject: boolean
  ) => {
    const form = new FormData();
    form.append('company_id', companyId);
    form.append('target_status', String(targetStatus)); // raw dynamic stage key
    form.append('auto_reject', String(autoReject));
    form.append('file', file);
    const { data } = await apiClient.post('/registrations/shortlist-upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data as {
      moved_to_status: number;
      target_status: string;
      auto_rejected: number;
      rolls_not_found_in_system: string[];
      rolls_without_registration: string[];
    };
  },

  /** Student confirms they completed the company's external registration form. */
  confirmExternal: async (
    studentId: string, companyId: string,
    proof?: { companyRegNumber?: string; proofUrl?: string; formResponses?: Record<string, any> }
  ) => {
    const { data } = await apiClient.post('/registrations/confirm-external', {
      student_id: studentId, company_id: companyId,
      company_reg_number: proof?.companyRegNumber || null,
      proof_url: proof?.proofUrl || null,
      form_responses: proof?.formResponses || null,
    });
    return data;
  },

  /** Upload the company's official applicant list -> verify/flag/auto-create. */
  reconcileUpload: async (companyId: string, file: File) => {
    const form = new FormData();
    form.append('company_id', companyId);
    form.append('file', file);
    const { data } = await apiClient.post('/registrations/reconcile-upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data as {
      verified: number;
      created_from_company_list: string[];
      claimed_but_missing_from_list: { roll_number: string; name: string; source: string }[];
      rolls_not_in_system: string[];
    };
  },

  registerForDrive: async (studentId: string, companyId: string): Promise<Registration> => {
    try {
      const { data } = await apiClient.post('/registrations', {
        student_id: studentId,
        company_id: companyId,
      });
      const [student, company] = await Promise.all([
        apiClient.get(`/students/${studentId}`).then((r) => r.data).catch(() => ({})),
        apiClient.get(`/companies/${companyId}`).then((r) => r.data).catch(() => ({})),
      ]);
      return {
        id: data.id,
        studentId,
        studentName: student.name ?? 'Unknown',
        studentRollNo: student.roll_number ?? '',
        studentDepartment: student.department ?? '',
        companyId,
        companyName: company.name ?? 'Unknown',
        packageLpa: company.package ?? 0,
        status: (REG_STATUS_TO_UI[data.status] ?? 'Registered') as RegistrationStep,
        updatedAt: data.updated_at,
      };
    } catch (err: any) {
      if (err.response?.status === 400) {
        const all = await registrationService.getAll();
        const existing = all.find((r) => r.studentId === studentId && r.companyId === companyId);
        if (existing) return existing;
      }
      throw err;
    }
  },
};

// ----------------------------------------------------
// REPORTS SERVICE
// ----------------------------------------------------
export const reportService = {
  generateReport: async (
    type: 'eligible' | 'registered' | 'placed' | 'department' | 'company',
    filterVal?: string
  ) => {
    if (type === 'placed') {
      const students = await fetchAllStudents();
      return students.filter((s) => s.placementStatus === 'Placed');
    }
    if (type === 'registered') {
      return registrationService.getAll();
    }
    if (type === 'eligible') {
      const { data } = await apiClient.post('/eligibility/evaluate', {
        conditions: [
          { field: 'cgpa', operator: '>=', value: 7.5, logic: 'AND' },
          { field: 'standing_arrears', operator: '==', value: 0, logic: 'AND' },
        ],
      });
      return data.eligible_students.map(mapStudent);
    }
    if (type === 'department') {
      const students = await fetchAllStudents();
      return students.filter((s) => s.department === (filterVal || 'CSE'));
    }
    const regs = await registrationService.getAll();
    return regs.filter((r) => r.companyName === (filterVal || ''));
  },
};

// ----------------------------------------------------
// NOTIFICATION SERVICE
// ----------------------------------------------------
export const notificationService = {
  getAll: async (): Promise<Notification[]> => {
    const { data } = await apiClient.get('/notifications');
    return data.map(mapNotification);
  },

  markAsRead: async (id: string): Promise<void> => {
    await apiClient.patch(`/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.patch('/notifications/read-all');
  },
};

// ----------------------------------------------------
// ADMIN SERVICE
// ----------------------------------------------------
export const adminService = {
  getDashboard: async () => {
    const { data } = await apiClient.get('/admin/dashboard');
    return data as {
      total_students: number; placed_students: number; placement_rate: number;
      blocked_students: number; total_companies: number; active_drives: number;
      total_registrations: number; total_users: number;
    };
  },

  getStudentControl: async (studentId: string) => {
    const { data } = await apiClient.get(`/admin/students/${studentId}/control`);
    return data as {
      student: any;
      coordinators: { id: string; name: string; department: string }[];
    };
  },

  blockStudent: async (studentId: string, reason: string) => {
    const { data } = await apiClient.post(`/admin/students/${studentId}/block`, { reason });
    return data;
  },

  unblockStudent: async (studentId: string) => {
    const { data } = await apiClient.post(`/admin/students/${studentId}/unblock`);
    return data;
  },

  resetStudentPassword: async (studentId: string, newPassword: string) => {
    const { data } = await apiClient.post(`/admin/students/${studentId}/reset-password`, { new_password: newPassword });
    return data;
  },

  updateStudentAcademics: async (studentId: string, updates: Record<string, any>) => {
    const { data } = await apiClient.put(`/admin/students/${studentId}/academics`, updates);
    return data;
  },

  softDeleteStudent: async (studentId: string) => {
    const { data } = await apiClient.post(`/admin/students/${studentId}/soft-delete`);
    return data;
  },

  setPortalAccess: async (studentId: string, enabled: boolean) => {
    const { data } = await apiClient.post(`/admin/students/${studentId}/portal-access`, null, { params: { enabled } });
    return data as { portal_access: boolean };
  },

  getSystemLogs: async (filters: Record<string, string> = {}): Promise<SystemLog[]> => {
    const params: Record<string, any> = { limit: 500 };
    for (const [k, v] of Object.entries(filters)) if (v && v !== 'All') params[k] = v;
    const { data } = await apiClient.get('/admin/logs', { params });
    // Backend stores timestamps in UTC without a zone marker; append 'Z' so the
    // browser converts them to the viewer's local time when formatting.
    return (data as SystemLog[]).map((l) => ({
      ...l,
      timestamp:
        l.timestamp && !l.timestamp.endsWith('Z') && !l.timestamp.includes('+')
          ? l.timestamp + 'Z'
          : l.timestamp,
    }));
  },

  getLogFilters: async () => {
    const { data } = await apiClient.get('/admin/logs/filters');
    return data as { users: string[]; modules: string[]; action_types: string[] };
  },

  exportLogs: async (fmt: 'excel' | 'pdf' | 'csv', filters: Record<string, string> = {}) => {
    const params: Record<string, any> = { fmt };
    for (const [k, v] of Object.entries(filters)) if (v && v !== 'All') params[k] = v;
    const res = await apiClient.get('/admin/logs/export', { params, responseType: 'blob' });
    const ext = fmt === 'excel' ? 'xlsx' : fmt;
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = `audit_log.${ext}`; a.click();
    URL.revokeObjectURL(url);
  },

  getUsers: async (): Promise<User[]> => {
    const { data } = await apiClient.get('/admin/users');
    return data.map(mapUser);
  },

  createUser: async (user: {
    name: string; email: string; password: string; role: string;
    phone?: string; department?: string;
  }): Promise<User> => {
    const { data } = await apiClient.post('/admin/users', {
      full_name: user.name,
      email: user.email,
      password: user.password,
      role: user.role.toLowerCase(),
      phone: user.phone,
      department: user.department,
    });
    return mapUser(data);
  },

  updateUserRole: async (userId: string, role: any): Promise<User> => {
    const { data } = await apiClient.put(`/admin/users/${userId}`, {
      role: String(role).toLowerCase(),
    });
    return mapUser(data);
  },

  toggleUserStatus: async (userId: string): Promise<User> => {
    const { data: users } = await apiClient.get('/admin/users');
    const target = users.find((u: any) => u.id === userId);
    if (!target) throw new Error('User not found');
    const { data } = await apiClient.put(`/admin/users/${userId}`, {
      is_active: !target.is_active,
    });
    return mapUser(data);
  },
};

// ----------------------------------------------------
// ANALYTICS & DASHBOARD SUMMARY SERVICE
// ----------------------------------------------------
export const analyticsService = {
  getOverview: async () => {
    const { data } = await apiClient.get('/analytics/overview');
    return data as {
      summary: {
        total_students: number; placed: number; placement_rate: number;
        total_drives: number; students_participated: number;
        students_selected: number; students_rejected: number;
        average_package: number; highest_package: number;
      };
      department_performance: { label: string; total: number; placed: number; rate: number }[];
      company_performance: { label: string; registered: number; selected: number; success_rate: number; package: number }[];
      round_conversion: { label: string; value: number }[];
      monthly_trend: { label: string; value: number }[];
    };
  },

  getSummaryStats: async () => {
    const { data } = await apiClient.get('/dashboard/stats');
    return {
      totalStudents: data.total_students,
      totalCompanies: data.total_companies,
      activeDrives: data.active_drives,
      upcomingDrives: data.upcoming_drives,
      eligibleStudents: data.eligible_students,
      registeredCount: data.registered_students,
      placedStudents: data.placed_students,
      highestPackage: data.highest_package,
      averagePackage: data.average_package,
    };
  },

  getChartsData: async () => {
    // Compute chart data in the EXACT shapes the dashboard charts expect
    // (matching the old mockData.ts arrays), from real backend data.
    const [{ data: charts }, { data: stats }, students, { data: companiesRaw }] =
      await Promise.all([
        apiClient.get('/dashboard/charts'),
        apiClient.get('/dashboard/stats'),
        fetchAllStudents(),
        apiClient.get('/companies'),
      ]);

    // { year, placed, total } — backend trend is monthly; label goes into `year`
    const placementTrends = (charts.placement_trend ?? []).map((p: any) => ({
      year: p.label,
      placed: p.value,
      total: stats.total_students,
    }));

    // { department, placed, unplaced, total } — computed live from students
    const deptMap = new Map<string, { placed: number; total: number }>();
    for (const s of students) {
      const d = deptMap.get(s.department) ?? { placed: 0, total: 0 };
      d.total += 1;
      if (s.placementStatus === 'Placed') d.placed += 1;
      deptMap.set(s.department, d);
    }
    const deptPlacement = Array.from(deptMap.entries()).map(([department, d]) => ({
      department,
      placed: d.placed,
      unplaced: d.total - d.placed,
      total: d.total,
    }));

    // { name, count, avgLpa } — package joined from companies
    const packageByName = new Map(companiesRaw.map((c: any) => [c.name, c.package]));
    const companyHiring = (charts.company_wise_hiring ?? []).map((p: any) => ({
      name: p.label,
      count: p.value,
      avgLpa: packageByName.get(p.label) ?? 0,
    }));

    // { range, count }
    const cgpaDistribution = (charts.cgpa_distribution ?? []).map((p: any) => ({
      range: p.label,
      count: p.value,
    }));

    // { status, count }
    const registrationStatus = (charts.registration_status ?? []).map((p: any) => ({
      status: p.label,
      count: p.value,
    }));

    return {
      placementTrends,
      deptPlacement,
      companyHiring,
      cgpaDistribution,
      registrationStatus,
    };
  },
};


// ----------------------------------------------------
// CALENDAR SERVICE
// ----------------------------------------------------
export interface CalendarEventItem {
  id: string;
  title: string;
  description?: string | null;
  event_type: 'deadline' | 'drive' | 'talk' | 'test' | 'results' | 'other';
  start_at: string;
  company_id?: string | null;
  custom: boolean;
}

export const calendarService = {
  getEvents: async (year: number, month: number): Promise<CalendarEventItem[]> => {
    const { data } = await apiClient.get('/calendar/events', { params: { year, month } });
    return data;
  },

  createEvent: async (event: {
    title: string; description?: string; event_type: string; start_at: string; company_id?: string | null;
  }) => {
    const { data } = await apiClient.post('/calendar/events', event);
    return data;
  },

  deleteEvent: async (id: string) => {
    await apiClient.delete(`/calendar/events/${id}`);
  },
};


// ----------------------------------------------------
// PLACEMENT PASSPORT SERVICE
// ----------------------------------------------------
export const passportService = {
  search: async (q: string) => {
    const { data } = await apiClient.get('/passport/search', { params: { q } });
    return data as {
      students: { id: string; name: string; roll_number: string; register_number?: string | null; department: string; batch: string; placement_status: string }[];
      companies: { id: string; name: string; role: string; status: string }[];
    };
  },

  get: async (studentId: string) => {
    const { data } = await apiClient.get(`/passport/${studentId}`);
    return data as any;
  },

  download: async (studentId: string, fmt: 'pdf' | 'excel', rollNumber: string) => {
    const res = await apiClient.get(`/passport/${studentId}/download`, {
      params: { fmt }, responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `passport_${rollNumber}.${fmt === 'pdf' ? 'pdf' : 'xlsx'}`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

// ----------------------------------------------------
// REPORTS SERVICE (Batch 4) - all report types + universal download
// ----------------------------------------------------
export const reportsService = {
  getTypes: async () => {
    const { data } = await apiClient.get('/reports/types');
    return data as { key: string; label: string; filters: string[] }[];
  },

  download: async (
    reportKey: string,
    fmt: 'excel' | 'pdf' | 'csv',
    filters: Record<string, string> = {},
  ) => {
    const path = reportKey.replace(/_/g, '-');
    const params = new URLSearchParams({ fmt, ...filters });
    const res = await apiClient.get(`/reports/${path}?${params.toString()}`, { responseType: 'blob' });
    const ext = fmt === 'excel' ? 'xlsx' : fmt;
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportKey}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  },
};


// ----------------------------------------------------
// DEPARTMENT MASTER CONFIG SERVICE (dynamic dept/sections)
// ----------------------------------------------------
export interface DepartmentConfig {
  id: string;
  name: string;
  code: string | null;
  sections: string[];
  enabled: boolean;
}

export const departmentService = {
  getAll: async (onlyEnabled = false): Promise<DepartmentConfig[]> => {
    const { data } = await apiClient.get('/departments', { params: { only_enabled: onlyEnabled } });
    return data;
  },
  create: async (payload: { name: string; code?: string; sections: string[]; enabled?: boolean }): Promise<DepartmentConfig> => {
    const { data } = await apiClient.post('/departments', payload);
    return data;
  },
  update: async (id: string, payload: Partial<{ name: string; code: string; sections: string[]; enabled: boolean }>): Promise<DepartmentConfig> => {
    const { data } = await apiClient.put(`/departments/${id}`, payload);
    return data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/departments/${id}`);
  },
};
