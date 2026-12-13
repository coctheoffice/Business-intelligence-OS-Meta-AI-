import { Timestamp } from 'firebase/firestore';

export type CustomerTier = 'Enterprise' | 'Growth' | 'Strategic';
export type CustomerStatus = 'active' | 'onboarding' | 'at_risk';

export type WorkflowTrigger =
  | 'inbound_email'
  | 'missed_call'
  | 'sla_threshold'
  | 'daily_digest'
  | 'manual';
export type WorkflowStatus = 'active' | 'paused';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'scheduled' | 'completed';

export type CommChannel = 'email' | 'phone';
export type CommDirection = 'inbound' | 'outbound';
export type CommOutcome = 'connected' | 'voicemail' | 'scheduled_callback' | 'sent' | 'received';
export type CommStatus = 'unread' | 'handled' | 'follow_up_needed';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  workspaceName: string;
  role: 'operator';
  seeded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  tier: CustomerTier;
  industry: string;
  status: CustomerStatus;
  slaHours: number;
  monthlyValue: number;
  avatarUrl: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Workflow {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  name: string;
  trigger: WorkflowTrigger;
  actionSummary: string;
  status: WorkflowStatus;
  runsCount: number;
  timeSavedMinutes: number;
  lastRunLabel: string;
  aiPromptTemplate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  scheduledStart: string;
  durationMinutes: number;
  aiConfidence: number;
  aiRationale: string;
  workflowId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommunicationLog {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  channel: CommChannel;
  direction: CommDirection;
  contactAddress: string;
  subject: string;
  body: string;
  callDurationSeconds: number;
  callOutcome: CommOutcome;
  aiSummary: string;
  status: CommStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type MeetingStatus = 'scheduled' | 'live' | 'ended';

export interface Meeting {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  title: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  roomCode: string;
  participants: string[];
  agenda: string;
  notes: string;
  aiSummary: string;
  status: MeetingStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type InvestmentSector =
  | 'Boutique Studio'
  | 'Multi-Site Gym'
  | 'Recovery & Longevity'
  | 'Connected Fitness Tech'
  | 'Real Estate Buildout';

export type InvestmentStage = 'pipeline' | 'diligence' | 'approved' | 'deployed' | 'exited';

export interface InvestmentAsset {
  id: string;
  ownerId: string;
  assetName: string;
  sector: InvestmentSector;
  stage: InvestmentStage;
  location: string;
  capitalCommitted: number;
  annualRevenue: number;
  ebitdaMarginPercent: number;
  projectedIrrPercent: number;
  paybackMonths: number;
  activeMembers: number;
  monthlyChurnPercent: number;
  ltvCacRatio: number;
  aiThesis: string;
  aiRiskVerdict: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type GnVerificationScope =
  | '3D Superellipsoid'
  | '2D Superellipse'
  | 'Colormap & Swatch'
  | 'Mother Gn Theorem';

export type GnColormap = 'parula' | 'turbo' | 'jet';

export type GnSwatchFinish =
  | 'emerald'
  | 'gold'
  | 'silver'
  | 'orange'
  | 'sapphire'
  | 'rose gold'
  | 'pearl white'
  | 'cyan';

export type GnVerdict = 'verified' | 'tolerance_warning' | 'failed';

export interface GnVerificationRecord {
  id: string;
  ownerId: string;
  certificateCode: string;
  sampleName: string;
  verificationScope: GnVerificationScope;
  exponentNx: number;
  exponentNy: number;
  exponentNz: number;
  semiAxisA: number;
  semiAxisB: number;
  semiAxisC: number;
  colormap: GnColormap;
  swatchFinish: GnSwatchFinish;
  viewAzimuth: number;
  viewElevation: number;
  computedArea: number;
  computedVolume: number;
  maxResidualError: number;
  verdict: GnVerdict;
  aiLabReport: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CompanyPlanTier = 'Business Starter' | 'Enterprise OS' | 'Global Unlimited';
export type CompanySeatRole =
  | 'Company Admin'
  | 'Operations Manager'
  | 'Account Executive'
  | 'Lab Metrologist'
  | 'Analyst';
export type CompanySeatStatus = 'active' | 'invited' | 'suspended';

export interface CompanyAccount {
  id: string;
  ownerId: string;
  companyName: string;
  domain: string;
  primaryEmail: string;
  phoneLine: string;
  industry: string;
  timezone: string;
  planTier: CompanyPlanTier;
  seatLimit: number;
  tenantCode: string;
  slaDefaultHours: number;
  workHoursWindow: string;
  aiAutoSchedule: boolean;
  aiPolicySummary: string;
  status: 'active' | 'provisioning';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CompanySeat {
  id: string;
  ownerId: string;
  companyId: string;
  fullName: string;
  workEmail: string;
  department: string;
  seatRole: CompanySeatRole;
  seatStatus: CompanySeatStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type NavSection =
  | 'overview'
  | 'account'
  | 'capital'
  | 'gnlab'
  | 'communications'
  | 'scheduler'
  | 'meetings'
  | 'customers'
  | 'workflows'
  | 'workloader';

export interface WorkflowTemplate {
  id: string;
  name: string;
  category: string;
  summary: string;
  estimatedSetupMinutesSaved: number;
  workflows: Array<{
    name: string;
    trigger: WorkflowTrigger;
    actionSummary: string;
    aiPromptTemplate: string;
  }>;
  tasks: Array<{
    title: string;
    description: string;
    priority: TaskPriority;
    durationMinutes: number;
  }>;
  kickoffEmail: {
    subject: string;
    body: string;
    aiSummary: string;
  };
}
