export type PlacementStatus = 'Unplaced' | 'In-Process' | 'Placed';

export interface SemesterHistory {
  semester: number;
  gpa: number;
}

export interface Student {
  id: string;
  rollNo: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  section: string;
  cgpa: number;
  tenthPercent: number;
  twelfthPercent: number;
  standingArrears: number;
  historyArrears: number;
  gender: 'Male' | 'Female' | 'Other';
  batch: string;
  resumeUploaded: boolean;
  resumeUrl?: string;
  placementStatus: PlacementStatus;
  skills: string[];
  certificates: string[];
  semesterHistory: SemesterHistory[];
  offers: string[];
}

export type CompanyStatus = 'Upcoming' | 'Active' | 'Completed';

export interface EligibilityCriteria {
  minCgpa: number;
  minTenth: number;
  minTwelfth: number;
  maxArrears: number;
  allowedDepartments: string[];
}

export interface DriveTimelineStep {
  label: string;
  date: string;
  completed: boolean;
}

export interface Company {
  id: string;
  name: string;
  logo: string;
  role: string;
  packageLpa: number; // LPA
  location: string;
  deadline: string;
  registrationLink: string;
  jobDescription: string;
  eligibility: EligibilityCriteria;
  status: CompanyStatus;
  timeline: DriveTimelineStep[];
  // Dynamic pipeline additions
  roles?: string[];
  pipelineStages?: { key: string; label: string }[];
  confirmationFormUrl?: string;
}

export type Operator = '>=' | '<=' | '==' | '!=' | 'IN' | 'NOT IN';

export interface RuleCondition {
  field: 'cgpa' | 'tenthPercent' | 'twelfthPercent' | 'standingArrears' | 'historyArrears' | 'department';
  operator: Operator;
  value: string | number | string[];
}

export interface EligibilityRule {
  id: string;
  name: string;
  conditions: RuleCondition[];
  createdAt: string;
}

export type RegistrationStep = 'Eligible' | 'Registered' | 'Assessment' | 'Technical' | 'HR' | 'Offer' | 'Joined';

export interface Registration {
  id: string;
  studentId: string;
  studentName: string;
  studentRollNo: string;
  studentDepartment: string;
  companyId: string;
  companyName: string;
  packageLpa: number;
  status: RegistrationStep;
  updatedAt: string;
  statusKey?: string;
  timeline?: { stage: string; timestamp: string; note?: string }[];
}

export type NotificationType = 'Alert' | 'Deadline' | 'General' | 'Company Alerts' | 'Deadline Alerts';

export interface Notification {
  id: string;
  title: string;
  description: string;
  type: NotificationType;
  date: string;
  read: boolean;
}

export interface SystemLog {
  id: string;
  timestamp: string;
  user: string;
  role: string;
  action: string;
  details: string;
  status: 'Success' | 'Warning' | 'Error';
}

export type UserRole = 'Admin' | 'Coordinator' | 'Student';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  avatarUrl?: string;
  phone?: string;
  active?: boolean;
}
