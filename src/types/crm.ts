export type ModuleId =
  | 'dashboard'
  | 'leads'
  | 'students'
  | 'admissions'
  | 'followups'
  | 'campaigns'
  | 'fees'
  | 'reports'
  | 'documents'
  | 'users'
  | 'whatsapp';

export type LeadPriority = 'Hot' | 'Warm' | 'Cold';

export type LeadStatus =
  | 'New Enquiry'
  | 'Contacted'
  | 'Qualified'
  | 'Counseling Done'
  | 'Converted'
  | 'Lost';

export type LeadSource =
  | 'Facebook'
  | 'Instagram'
  | 'Google Ads'
  | 'Website'
  | 'Walk-in'
  | 'Referral'
  | 'Organic';

export type AdmissionStage =
  | 'Enquiry'
  | 'Application Submitted'
  | 'Documents Pending'
  | 'Under Review'
  | 'Admission Confirmed'
  | 'Rejected'
  | 'Withdrawn';

export type FeeStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Refunded';

export type UserRole = 'Admin' | 'Manager' | 'Telecaller';

export type UserAccountStatus = 'Active' | 'Inactive';

export interface Lead {
  id: string;
  studentName: string;
  phone: string;
  email: string;
  city: string;
  interestedCourse: string;
  admissionYear: string;
  leadSource: LeadSource;
  campaignName: string;
  priority: LeadPriority;
  leadStatus: LeadStatus;
  assignedTelecaller: string;
  nextFollowUpDate: string;
  createdAt: string;
}

export interface Student {
  id: string;
  studentCode: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  enrolledCourse: string;
  batchYear: string;
  admissionStatus: AdmissionStage;
  counselor: string;
  guardianName: string;
  guardianPhone: string;
  joinedDate: string;
}

export interface AdmissionRecord {
  id: string;
  applicationNo: string;
  studentName: string;
  phone: string;
  course: string;
  batchYear: string;
  stage: AdmissionStage;
  counselor: string;
  updatedAt: string;
  remarks: string;
}

export interface FollowUpTask {
  id: string;
  contactName: string;
  phone: string;
  course: string;
  dueDate: string;
  dueTime: string;
  task: string;
  assignedTo: string;
  status: 'Pending' | 'Completed';
  outcome: string;
  notes: string;
}

export interface Campaign {
  id: string;
  name: string;
  channel: LeadSource;
  budget: number;
  status: 'Active' | 'Paused';
  startDate: string;
  notes: string;
}

export interface FeePaymentEntry {
  id: string;
  amount: number;
  date: string;
  mode: string;
  reference?: string;
}

export interface FeeRecord {
  id: string;
  studentName: string;
  course: string;
  totalFees: number;
  paidAmount: number;
  status: FeeStatus;
  lastPaymentDate: string;
  payments: FeePaymentEntry[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserAccountStatus;
  targetAdmissions: number;
}

export interface ActivityItem {
  id: string;
  type: 'lead' | 'student' | 'admission' | 'followup' | 'campaign' | 'fee' | 'user' | 'drive';
  message: string;
  actor: string;
  time: string;
}

export interface MonthlyMetric {
  month: string;
  enquiries: number;
  admissions: number;
}

export interface CrmDatabase {
  users: UserAccount[];
  activeUserId: string;
  campaigns: Campaign[];
  leads: Lead[];
  students: Student[];
  admissions: AdmissionRecord[];
  followUps: FollowUpTask[];
  fees: FeeRecord[];
  activities: ActivityItem[];
  monthlyBaseline: MonthlyMetric[];
}
