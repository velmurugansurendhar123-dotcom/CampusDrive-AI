import { Student, Company, Registration, EligibilityRule, Notification, SystemLog } from '../types';

export const mockStudents: Student[] = [
  {
    id: 'stud-001',
    rollNo: '21CS101',
    name: 'Aditya Vardhan',
    email: 'aditya.v@college.edu',
    phone: '+91 98765 43210',
    department: 'CSE',
    section: 'A',
    cgpa: 8.85,
    tenthPercent: 92.4,
    twelfthPercent: 89.6,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Male',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'aditya_vardhan_resume.pdf',
    placementStatus: 'Placed',
    skills: ['React', 'Node.js', 'Python', 'Docker', 'AWS'],
    certificates: ['AWS Certified Solutions Architect', 'Google Cloud Digital Leader'],
    semesterHistory: [
      { semester: 1, gpa: 8.5 },
      { semester: 2, gpa: 8.7 },
      { semester: 3, gpa: 8.9 },
      { semester: 4, gpa: 9.1 },
      { semester: 5, gpa: 8.8 },
      { semester: 6, gpa: 9.0 }
    ],
    offers: ['Google', 'TCS']
  },
  {
    id: 'stud-002',
    rollNo: '21AI042',
    name: 'Priyanka Sharma',
    email: 'priyanka.s@college.edu',
    phone: '+91 91234 56789',
    department: 'AI&ML',
    section: 'B',
    cgpa: 9.12,
    tenthPercent: 95.0,
    twelfthPercent: 93.8,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Female',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'priyanka_sharma_resume.pdf',
    placementStatus: 'In-Process',
    skills: ['PyTorch', 'TensorFlow', 'Python', 'SQL', 'Tableau'],
    certificates: ['DeepLearning.AI TensorFlow Developer', 'Tableau Desktop Specialist'],
    semesterHistory: [
      { semester: 1, gpa: 9.0 },
      { semester: 2, gpa: 9.3 },
      { semester: 3, gpa: 9.1 },
      { semester: 4, gpa: 9.2 },
      { semester: 5, gpa: 9.0 },
      { semester: 6, gpa: 9.15 }
    ],
    offers: []
  },
  {
    id: 'stud-003',
    rollNo: '21IT023',
    name: 'Rahul Nair',
    email: 'rahul.n@college.edu',
    phone: '+91 88990 12345',
    department: 'IT',
    section: 'A',
    cgpa: 7.42,
    tenthPercent: 78.5,
    twelfthPercent: 76.2,
    standingArrears: 0,
    historyArrears: 1,
    gender: 'Male',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'rahul_nair_resume.pdf',
    placementStatus: 'Unplaced',
    skills: ['Java', 'Spring Boot', 'MySQL', 'JavaScript'],
    certificates: ['Oracle Certified Java Associate'],
    semesterHistory: [
      { semester: 1, gpa: 7.0 },
      { semester: 2, gpa: 7.2 },
      { semester: 3, gpa: 6.8 },
      { semester: 4, gpa: 7.5 },
      { semester: 5, gpa: 7.8 },
      { semester: 6, gpa: 7.6 }
    ],
    offers: []
  },
  {
    id: 'stud-004',
    rollNo: '21CS115',
    name: 'Sneha Reddy',
    email: 'sneha.r@college.edu',
    phone: '+91 77665 44321',
    department: 'CSE',
    section: 'B',
    cgpa: 7.95,
    tenthPercent: 82.0,
    twelfthPercent: 84.5,
    standingArrears: 1,
    historyArrears: 2,
    gender: 'Female',
    batch: '2022-2026',
    resumeUploaded: false,
    placementStatus: 'Unplaced',
    skills: ['C++', 'Data Structures', 'SQL', 'HTML/CSS'],
    certificates: [],
    semesterHistory: [
      { semester: 1, gpa: 8.2 },
      { semester: 2, gpa: 7.8 },
      { semester: 3, gpa: 7.5 },
      { semester: 4, gpa: 8.0 },
      { semester: 5, gpa: 7.9 },
      { semester: 6, gpa: 8.1 }
    ],
    offers: []
  },
  {
    id: 'stud-005',
    rollNo: '21EC087',
    name: 'Vikram Singh',
    email: 'vikram.s@college.edu',
    phone: '+91 99887 76655',
    department: 'ECE',
    section: 'C',
    cgpa: 8.15,
    tenthPercent: 86.4,
    twelfthPercent: 88.0,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Male',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'vikram_singh_resume.pdf',
    placementStatus: 'Placed',
    skills: ['Verilog', 'Embedded C', 'MATLAB', 'Python'],
    certificates: ['Embedded Systems IoT Specialist'],
    semesterHistory: [
      { semester: 1, gpa: 8.0 },
      { semester: 2, gpa: 8.1 },
      { semester: 3, gpa: 8.3 },
      { semester: 4, gpa: 8.2 },
      { semester: 5, gpa: 8.0 },
      { semester: 6, gpa: 8.3 }
    ],
    offers: ['Infosys']
  },
  {
    id: 'stud-006',
    rollNo: '21CS098',
    name: 'Meera Krishnan',
    email: 'meera.k@college.edu',
    phone: '+91 90001 20002',
    department: 'CSE',
    section: 'A',
    cgpa: 9.45,
    tenthPercent: 96.2,
    twelfthPercent: 95.8,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Female',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'meera_k_resume.pdf',
    placementStatus: 'Placed',
    skills: ['Go', 'Kubernetes', 'Python', 'Redis', 'PostgreSQL'],
    certificates: ['Certified Kubernetes Administrator', 'Google Cloud Professional Cloud Architect'],
    semesterHistory: [
      { semester: 1, gpa: 9.3 },
      { semester: 2, gpa: 9.6 },
      { semester: 3, gpa: 9.5 },
      { semester: 4, gpa: 9.4 },
      { semester: 5, gpa: 9.6 },
      { semester: 6, gpa: 9.3 }
    ],
    offers: ['Microsoft']
  },
  {
    id: 'stud-007',
    rollNo: '21AI012',
    name: 'Arjun Mehta',
    email: 'arjun.m@college.edu',
    phone: '+91 95551 23456',
    department: 'AI&ML',
    section: 'A',
    cgpa: 6.95,
    tenthPercent: 71.0,
    twelfthPercent: 73.5,
    standingArrears: 2,
    historyArrears: 4,
    gender: 'Male',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'arjun_mehta_resume.pdf',
    placementStatus: 'Unplaced',
    skills: ['Python', 'SQL', 'NLP', 'Git'],
    certificates: [],
    semesterHistory: [
      { semester: 1, gpa: 6.5 },
      { semester: 2, gpa: 6.8 },
      { semester: 3, gpa: 7.2 },
      { semester: 4, gpa: 6.9 },
      { semester: 5, gpa: 6.7 },
      { semester: 6, gpa: 7.0 }
    ],
    offers: []
  },
  {
    id: 'stud-008',
    rollNo: '21IT054',
    name: 'Deepika Rao',
    email: 'deepika.r@college.edu',
    phone: '+91 81112 34455',
    department: 'IT',
    section: 'B',
    cgpa: 8.35,
    tenthPercent: 88.0,
    twelfthPercent: 87.2,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Female',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'deepika_rao_resume.pdf',
    placementStatus: 'In-Process',
    skills: ['Angular', 'Node.js', 'Express', 'MongoDB'],
    certificates: ['FreeCodeCamp Full Stack Certificate'],
    semesterHistory: [
      { semester: 1, gpa: 8.1 },
      { semester: 2, gpa: 8.2 },
      { semester: 3, gpa: 8.4 },
      { semester: 4, gpa: 8.3 },
      { semester: 5, gpa: 8.5 },
      { semester: 6, gpa: 8.6 }
    ],
    offers: []
  },
  {
    id: 'stud-009',
    rollNo: '21EC011',
    name: 'Abhishek Sen',
    email: 'abhishek.s@college.edu',
    phone: '+91 97775 56644',
    department: 'ECE',
    section: 'A',
    cgpa: 7.82,
    tenthPercent: 81.5,
    twelfthPercent: 79.8,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Male',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'abhishek_sen_resume.pdf',
    placementStatus: 'Placed',
    skills: ['Python', 'Django', 'Embedded C', 'HTML/CSS'],
    certificates: [],
    semesterHistory: [
      { semester: 1, gpa: 7.5 },
      { semester: 2, gpa: 7.7 },
      { semester: 3, gpa: 7.8 },
      { semester: 4, gpa: 7.9 },
      { semester: 5, gpa: 7.6 },
      { semester: 6, gpa: 8.1 }
    ],
    offers: ['TCS']
  },
  {
    id: 'stud-010',
    rollNo: '21CS045',
    name: 'Kavya Pillai',
    email: 'kavya.p@college.edu',
    phone: '+91 92223 34455',
    department: 'CSE',
    section: 'C',
    cgpa: 8.62,
    tenthPercent: 91.0,
    twelfthPercent: 89.2,
    standingArrears: 0,
    historyArrears: 0,
    gender: 'Female',
    batch: '2022-2026',
    resumeUploaded: true,
    resumeUrl: 'kavya_p_resume.pdf',
    placementStatus: 'In-Process',
    skills: ['React Native', 'Swift', 'Kotlin', 'Firebase'],
    certificates: ['Google Associate Android Developer'],
    semesterHistory: [
      { semester: 1, gpa: 8.3 },
      { semester: 2, gpa: 8.5 },
      { semester: 3, gpa: 8.7 },
      { semester: 4, gpa: 8.4 },
      { semester: 5, gpa: 8.8 },
      { semester: 6, gpa: 8.9 }
    ],
    offers: []
  }
];

export const mockCompanies: Company[] = [
  {
    id: 'comp-001',
    name: 'Google',
    logo: 'G',
    role: 'Software Engineer',
    packageLpa: 32.5,
    location: 'Bangalore / Hyderabad',
    deadline: '2026-07-15T18:00:00Z',
    registrationLink: 'https://careers.google.com/campus',
    jobDescription: 'Seeking highly motivated software engineering graduates. Responsibilities include building scalable web applications, working on core infrastructure services, and solving complex algorithmic challenges.',
    eligibility: {
      minCgpa: 8.5,
      minTenth: 85,
      minTwelfth: 85,
      maxArrears: 0,
      allowedDepartments: ['CSE', 'AI&ML', 'IT']
    },
    status: 'Active',
    timeline: [
      { label: 'Registration Open', date: '2026-07-01', completed: true },
      { label: 'Coding Assessment', date: '2026-07-18', completed: false },
      { label: 'Technical Interviews', date: '2026-07-22', completed: false },
      { label: 'HR Interview', date: '2026-07-25', completed: false },
      { label: 'Final Offers Release', date: '2026-07-28', completed: false }
    ]
  },
  {
    id: 'comp-002',
    name: 'Microsoft',
    logo: 'M',
    role: 'Support Engineer & Consultant',
    packageLpa: 28.0,
    location: 'Hyderabad',
    deadline: '2026-07-20T23:59:00Z',
    registrationLink: 'https://careers.microsoft.com',
    jobDescription: 'Work closely with enterprise clients to troubleshoot and build hybrid cloud architectures. Requires strong knowledge of networking, operating systems, and scripting languages.',
    eligibility: {
      minCgpa: 8.0,
      minTenth: 80,
      minTwelfth: 80,
      maxArrears: 0,
      allowedDepartments: ['CSE', 'AI&ML', 'IT', 'ECE']
    },
    status: 'Active',
    timeline: [
      { label: 'Registration Open', date: '2026-07-02', completed: true },
      { label: 'Online Test', date: '2026-07-23', completed: false },
      { label: 'Technical Rounds', date: '2026-07-26', completed: false },
      { label: 'HR Final', date: '2026-07-29', completed: false }
    ]
  },
  {
    id: 'comp-003',
    name: 'TCS',
    logo: 'T',
    role: 'Systems Engineer (Digital & Ninja)',
    packageLpa: 7.2,
    location: 'PAN India',
    deadline: '2026-07-30T18:00:00Z',
    registrationLink: 'https://nextstep.tcs.com',
    jobDescription: 'TCS is hiring for Digital (high package) and Ninja roles. Involves software development, application maintenance, UI/UX designing, and cloud computing tasks.',
    eligibility: {
      minCgpa: 6.5,
      minTenth: 70,
      minTwelfth: 70,
      maxArrears: 1,
      allowedDepartments: ['CSE', 'AI&ML', 'IT', 'ECE']
    },
    status: 'Upcoming',
    timeline: [
      { label: 'Registration Opens Soon', date: '2026-07-10', completed: false },
      { label: 'TCS NQT Exam', date: '2026-08-05', completed: false },
      { label: 'Interviews', date: '2026-08-12', completed: false }
    ]
  },
  {
    id: 'comp-004',
    name: 'Amazon',
    logo: 'A',
    role: 'Cloud Architect Intern',
    packageLpa: 22.0,
    location: 'Bangalore',
    deadline: '2026-06-25T18:00:00Z',
    registrationLink: 'https://amazon.jobs',
    jobDescription: 'Amazon Web Services (AWS) team is looking for interns to support enterprise clients design modern cloud solutions. Involves cloud migrations, serverless setups, and cost optimization calculations.',
    eligibility: {
      minCgpa: 8.0,
      minTenth: 80,
      minTwelfth: 80,
      maxArrears: 0,
      allowedDepartments: ['CSE', 'AI&ML', 'IT']
    },
    status: 'Completed',
    timeline: [
      { label: 'Registration Open', date: '2026-06-10', completed: true },
      { label: 'Aptitude & Technical Test', date: '2026-06-20', completed: true },
      { label: 'Technical Interviews', date: '2026-06-24', completed: true },
      { label: 'Final Selected List Out', date: '2026-06-27', completed: true }
    ]
  },
  {
    id: 'comp-005',
    name: 'Infosys',
    logo: 'I',
    role: 'Power Programmer',
    packageLpa: 9.5,
    location: 'Pune / Mysore',
    deadline: '2026-07-08T18:00:00Z',
    registrationLink: 'https://infosys.com/careers',
    jobDescription: 'Specialized role working on cutting-edge platforms like Blockchain, Generative AI, Big Data, and cloud integrations. Focuses on full-stack Java/Python engineering.',
    eligibility: {
      minCgpa: 7.5,
      minTenth: 75,
      minTwelfth: 75,
      maxArrears: 0,
      allowedDepartments: ['CSE', 'AI&ML', 'IT', 'ECE']
    },
    status: 'Active',
    timeline: [
      { label: 'Registration Open', date: '2026-06-28', completed: true },
      { label: 'HackWithInfy Coding Round', date: '2026-07-12', completed: false },
      { label: 'System Design Interview', date: '2026-07-16', completed: false },
      { label: 'HR Round', date: '2026-07-18', completed: false }
    ]
  }
];

export const mockRegistrations: Registration[] = [
  {
    id: 'reg-001',
    studentId: 'stud-001',
    studentName: 'Aditya Vardhan',
    studentRollNo: '21CS101',
    studentDepartment: 'CSE',
    companyId: 'comp-001',
    companyName: 'Google',
    packageLpa: 32.5,
    status: 'HR',
    updatedAt: '2026-07-01T10:15:00Z'
  },
  {
    id: 'reg-002',
    studentId: 'stud-002',
    studentName: 'Priyanka Sharma',
    studentRollNo: '21AI042',
    studentDepartment: 'AI&ML',
    companyId: 'comp-001',
    companyName: 'Google',
    packageLpa: 32.5,
    status: 'Technical',
    updatedAt: '2026-07-01T09:30:00Z'
  },
  {
    id: 'reg-003',
    studentId: 'stud-006',
    studentName: 'Meera Krishnan',
    studentRollNo: '21CS098',
    studentDepartment: 'CSE',
    companyId: 'comp-002',
    companyName: 'Microsoft',
    packageLpa: 28.0,
    status: 'Offer',
    updatedAt: '2026-06-29T14:20:00Z'
  },
  {
    id: 'reg-004',
    studentId: 'stud-008',
    studentName: 'Deepika Rao',
    studentRollNo: '21IT054',
    studentDepartment: 'IT',
    companyId: 'comp-002',
    companyName: 'Microsoft',
    packageLpa: 28.0,
    status: 'Assessment',
    updatedAt: '2026-06-30T11:45:00Z'
  },
  {
    id: 'reg-005',
    studentId: 'stud-001',
    studentName: 'Aditya Vardhan',
    studentRollNo: '21CS101',
    studentDepartment: 'CSE',
    companyId: 'comp-003',
    companyName: 'TCS',
    packageLpa: 7.2,
    status: 'Eligible',
    updatedAt: '2026-07-01T08:00:00Z'
  },
  {
    id: 'reg-006',
    studentId: 'stud-005',
    studentName: 'Vikram Singh',
    studentRollNo: '21EC087',
    studentDepartment: 'ECE',
    companyId: 'comp-005',
    companyName: 'Infosys',
    packageLpa: 9.5,
    status: 'Joined',
    updatedAt: '2026-06-28T16:00:00Z'
  }
];

export const mockEligibilityRules: EligibilityRule[] = [
  {
    id: 'rule-001',
    name: 'Super Dream Offer Filter',
    conditions: [
      { field: 'cgpa', operator: '>=', value: 8.5 },
      { field: 'tenthPercent', operator: '>=', value: 85 },
      { field: 'twelfthPercent', operator: '>=', value: 85 },
      { field: 'standingArrears', operator: '==', value: 0 },
      { field: 'department', operator: 'IN', value: ['CSE', 'AI&ML', 'IT'] }
    ],
    createdAt: '2026-06-20T10:00:00Z'
  },
  {
    id: 'rule-002',
    name: 'Mass Recruitment Basic Filter',
    conditions: [
      { field: 'cgpa', operator: '>=', value: 6.5 },
      { field: 'tenthPercent', operator: '>=', value: 60 },
      { field: 'twelfthPercent', operator: '>=', value: 60 },
      { field: 'standingArrears', operator: '<=', value: 1 },
      { field: 'department', operator: 'IN', value: ['CSE', 'AI&ML', 'IT', 'ECE'] }
    ],
    createdAt: '2026-06-25T11:30:00Z'
  }
];

export const mockNotifications: Notification[] = [
  {
    id: 'notif-001',
    title: 'New Recruitment Drive Added',
    description: 'Microsoft has created a recruitment drive for Support Engineer. Registration deadline is 20th July 2026.',
    type: 'Company Alerts',
    date: '2026-07-01T04:30:00Z',
    read: false
  },
  {
    id: 'notif-002',
    title: 'Upcoming Registration Deadline',
    description: 'Registration for Google Software Engineer position closes in 2 days. Complete your profile details.',
    type: 'Deadline Alerts',
    date: '2026-07-01T08:00:00Z',
    read: false
  },
  {
    id: 'notif-003',
    title: 'Resume Screening Commenced',
    description: 'Resume screening for Infosys Power Programmer drive has started. Ensure your resume link is active.',
    type: 'General',
    date: '2026-06-30T10:00:00Z',
    read: true
  },
  {
    id: 'notif-004',
    title: 'Offer Confirmed - Meera Krishnan',
    description: 'Microsoft has confirmed the selection offer of Meera Krishnan (21CS098) with 28 LPA package.',
    type: 'Alert',
    date: '2026-06-29T14:30:00Z',
    read: true
  }
];

export const mockSystemLogs: SystemLog[] = [
  {
    id: 'log-001',
    timestamp: '2026-07-01T12:30:00Z',
    user: 'Dr. Ramesh Kumar',
    role: 'Placement Coordinator',
    action: 'Ran Eligibility Rule: Super Dream Offer Filter on CSE Department',
    details: 'System filtered 40 candidates in CSE. 32 matched criteria.',
    status: 'Success'
  },
  {
    id: 'log-002',
    timestamp: '2026-07-01T11:45:00Z',
    user: 'Admin Root',
    role: 'Admin',
    action: 'Modified Eligibility Criteria for Google software engineer drive',
    details: 'Updated minCgpa from 8.0 to 8.5 due to high applicant density.',
    status: 'Success'
  },
  {
    id: 'log-003',
    timestamp: '2026-07-01T09:12:00Z',
    user: 'Priyanka Sharma',
    role: 'Student',
    action: 'Uploaded resume: priyanka_sharma_resume.pdf',
    details: 'File processed, text elements extracted for criteria validation.',
    status: 'Success'
  },
  {
    id: 'log-004',
    timestamp: '2026-06-30T17:00:00Z',
    user: 'System Cron',
    role: 'System',
    action: 'Database sync: Synchronized 10 Student semester histories from CMS ERP API',
    details: 'Pulled latest GPA scores for current batch 2022-2026.',
    status: 'Success'
  },
  {
    id: 'log-005',
    timestamp: '2026-06-30T15:20:00Z',
    user: 'Admin Root',
    role: 'Admin',
    action: 'Failed login attempt from IP 192.168.1.155 (Invalid signature)',
    details: 'Invalid signature key used in authentication headers.',
    status: 'Warning'
  }
];

// Aggregated Analytics data for charts
export const analyticsPlacementTrends = [
  { year: '2022', placed: 82, total: 100 },
  { year: '2023', placed: 88, total: 110 },
  { year: '2024', placed: 95, total: 115 },
  { year: '2025', placed: 102, total: 120 },
  { year: '2026', placed: 75, total: 120 } // Ongoing
];

export const analyticsDeptPlacement = [
  { department: 'CSE', placed: 32, unplaced: 8, total: 40 },
  { department: 'AI&ML', placed: 15, unplaced: 5, total: 20 },
  { department: 'IT', placed: 20, unplaced: 10, total: 30 },
  { department: 'ECE', placed: 18, unplaced: 12, total: 30 }
];

export const analyticsCompanyHiring = [
  { name: 'Google', count: 2, avgLpa: 32.5 },
  { name: 'Microsoft', count: 1, avgLpa: 28.0 },
  { name: 'TCS', count: 2, avgLpa: 7.2 },
  { name: 'Infosys', count: 1, avgLpa: 9.5 }
];

export const analyticsCgpaDistribution = [
  { range: '6.0 - 7.0', count: 1 },
  { range: '7.0 - 7.5', count: 1 },
  { range: '7.5 - 8.0', count: 2 },
  { range: '8.0 - 8.5', count: 2 },
  { range: '8.5 - 9.0', count: 2 },
  { range: '9.0 - 10.0', count: 2 }
];

export const analyticsRegistrationStatus = [
  { status: 'Eligible', count: 20 },
  { status: 'Registered', count: 15 },
  { status: 'Assessment', count: 8 },
  { status: 'Technical', count: 5 },
  { status: 'HR', count: 3 },
  { status: 'Offer', count: 4 },
  { status: 'Joined', count: 1 }
];
