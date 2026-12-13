import { requestCompanyProvisioning, CompanyProvisionResponse } from './aiClient';
import {
  CompanyPlanTier,
  CompanySeatRole,
  TaskItem,
  WorkflowTrigger,
} from '../types/os';

export interface AutomatedCompanyBlueprint {
  companyName: string;
  domain: string;
  primaryEmail: string;
  phoneLine: string;
  industry: string;
  timezone: string;
  planTier: CompanyPlanTier;
  seatLimit: number;
  slaDefaultHours: number;
  workHoursWindow: string;
  aiAutoSchedule: boolean;
  aiPolicySummary: string;
  seats: Array<{
    fullName: string;
    workEmail: string;
    department: string;
    seatRole: CompanySeatRole;
  }>;
  workflows: Array<{
    name: string;
    trigger: WorkflowTrigger;
    actionSummary: string;
    aiPromptTemplate: string;
  }>;
  tasks: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
    scheduledStart: string;
  }>;
}

const VALID_SEAT_ROLES: CompanySeatRole[] = [
  'Company Admin',
  'Operations Manager',
  'Account Executive',
  'Lab Metrologist',
  'Analyst',
];

const VALID_PRIORITIES: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];

export function deriveCompanyFromEmail(rawEmail: string): {
  primaryEmail: string;
  domain: string;
  companyName: string;
  industry: string;
} {
  const trimmed = rawEmail.trim() || 'COS@supertchgnlab.com';
  const email = trimmed.includes('@') ? trimmed : `COS@${trimmed}`;
  const atIndex = email.indexOf('@');
  const domainPart = email
    .slice(atIndex + 1)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  const domain = domainPart && domainPart.includes('.') ? domainPart : 'supertchgnlab.com';

  if (domain === 'supertchgnlab.com' || domain === 'supertechgnlab.com') {
    return {
      primaryEmail: email,
      domain,
      companyName: 'Supertech Gn LAB',
      industry: 'Metrology & Precision Geometry Lab',
    };
  }

  const root = domain.split('.')[0] || 'Enterprise';
  const prettyName = root
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  return {
    primaryEmail: email,
    domain,
    companyName: prettyName ? `${prettyName} Corp` : 'Outlook OS Corp',
    industry: 'Enterprise Operations',
  };
}

export async function buildAutomatedCompanyBlueprint(params: {
  emailOrDomain: string;
  companyNameOverride?: string;
  industryOverride?: string;
  phoneLineOverride?: string;
  timezoneOverride?: string;
  planTierOverride?: CompanyPlanTier;
  seatLimitOverride?: number;
  slaDefaultHoursOverride?: number;
  workHoursWindowOverride?: string;
  notes?: string;
}): Promise<AutomatedCompanyBlueprint> {
  const derived = deriveCompanyFromEmail(params.emailOrDomain);
  const companyName = (params.companyNameOverride?.trim() || derived.companyName).slice(0, 120);
  const domain = derived.domain.slice(0, 120);
  const primaryEmail = derived.primaryEmail.slice(0, 160);
  const industry = (params.industryOverride?.trim() || derived.industry).slice(0, 80);
  const phoneLine = (params.phoneLineOverride?.trim() || '+1 (415) 555-0192').slice(0, 40);
  const timezone = (params.timezoneOverride?.trim() || 'America/Los_Angeles').slice(0, 60);
  const planTier: CompanyPlanTier = params.planTierOverride || 'Enterprise OS';
  const seatLimit = Math.min(5000, Math.max(5, Number(params.seatLimitOverride) || 50));
  const slaDefaultHours = Math.min(720, Math.max(1, Number(params.slaDefaultHoursOverride) || 4));
  const workHoursWindow = (params.workHoursWindowOverride?.trim() || '08:30 - 17:30').slice(0, 40);

  let aiResult: CompanyProvisionResponse | null = null;
  try {
    aiResult = await requestCompanyProvisioning({
      companyName,
      domain,
      industry,
      seatLimit,
      planTier,
      slaDefaultHours,
      workHoursWindow,
      notes: params.notes,
    });
  } catch {
    aiResult = null;
  }

  const aiPolicySummary =
    aiResult?.aiPolicySummary?.trim() ||
    `Automated Outlook OS corporate tenant for ${companyName} (${domain}) anchored at ${primaryEmail}. Enforces ${slaDefaultHours}h SLA triage across Mail, Phone Dialer, and predictive scheduling within ${workHoursWindow}.`;

  const adminLocal = primaryEmail.split('@')[0]?.toUpperCase() || 'COS';
  const defaultSeats: AutomatedCompanyBlueprint['seats'] = [
    {
      fullName: `${adminLocal} Admin (${companyName})`.slice(0, 120),
      workEmail: primaryEmail,
      department: 'Executive Operations',
      seatRole: 'Company Admin',
    },
    {
      fullName: 'Operations Lead',
      workEmail: `ops@${domain}`.slice(0, 160),
      department: 'Workflow Operations',
      seatRole: 'Operations Manager',
    },
    {
      fullName: 'Lab & QA Specialist',
      workEmail: `qa@${domain}`.slice(0, 160),
      department: 'Quality & Metrology',
      seatRole: 'Lab Metrologist',
    },
    {
      fullName: 'Analytics Lead',
      workEmail: `analytics@${domain}`.slice(0, 160),
      department: 'Business Intelligence',
      seatRole: 'Analyst',
    },
  ];

  const mergedSeats: AutomatedCompanyBlueprint['seats'] = [defaultSeats[0]];
  const seenEmails = new Set<string>([primaryEmail.toLowerCase()]);

  for (const seat of aiResult?.recommendedSeats || defaultSeats.slice(1)) {
    const email = (seat.workEmail || '').trim().slice(0, 160);
    if (!email || !email.includes('@') || seenEmails.has(email.toLowerCase())) continue;
    seenEmails.add(email.toLowerCase());
    mergedSeats.push({
      fullName: (seat.fullName || 'Team Operator').trim().slice(0, 120),
      workEmail: email,
      department: (seat.department || 'Operations').trim().slice(0, 80),
      seatRole: VALID_SEAT_ROLES.includes(seat.seatRole) ? seat.seatRole : 'Operations Manager',
    });
    if (mergedSeats.length >= 4) break;
  }

  while (mergedSeats.length < 3) {
    const fallback = defaultSeats[mergedSeats.length];
    if (!fallback) break;
    if (!seenEmails.has(fallback.workEmail.toLowerCase())) {
      seenEmails.add(fallback.workEmail.toLowerCase());
      mergedSeats.push(fallback);
    } else {
      break;
    }
  }

  const slotTimes = ['09:00', '10:30', '13:30'];
  const rawTasks =
    aiResult?.starterTasks && aiResult.starterTasks.length > 0
      ? aiResult.starterTasks
      : [
          {
            title: `Activate ${primaryEmail} SLA mail & phone routing`,
            priority: 'high' as const,
            durationMinutes: 30,
          },
          {
            title: `Verify ${companyName} team seats & predictive calendar`,
            priority: 'medium' as const,
            durationMinutes: 45,
          },
        ];

  const tasks: AutomatedCompanyBlueprint['tasks'] = rawTasks.slice(0, 3).map((t, idx) => ({
    title: (t.title || `Onboard ${companyName} module`).trim().slice(0, 180),
    priority: VALID_PRIORITIES.includes(t.priority) ? t.priority : 'high',
    durationMinutes: Math.min(480, Math.max(15, Number(t.durationMinutes) || 30)),
    scheduledStart: slotTimes[idx] || '14:30',
  }));

  const workflows: AutomatedCompanyBlueprint['workflows'] = [
    {
      name: `${companyName} Inbound SLA Triage`,
      trigger: 'inbound_email',
      actionSummary: `Automatically classify inbound @${domain} messages, draft Meta AI responses, and enforce ${slaDefaultHours}h SLA escalation.`,
      aiPromptTemplate: `Triage inbound emails for ${companyName} (${primaryEmail}) against ${slaDefaultHours}h SLA and route urgent items to ${primaryEmail}.`,
    },
    {
      name: `${companyName} Callback & Daily Digest`,
      trigger: 'missed_call',
      actionSummary: `Log missed calls on ${phoneLine}, schedule automated callback blocks inside ${workHoursWindow}, and summarize daily metrics.`,
      aiPromptTemplate: `Follow up missed customer calls for ${companyName} within ${slaDefaultHours}h and block calendar slots between ${workHoursWindow}.`,
    },
  ];

  return {
    companyName,
    domain,
    primaryEmail,
    phoneLine,
    industry,
    timezone,
    planTier,
    seatLimit,
    slaDefaultHours,
    workHoursWindow,
    aiAutoSchedule: true,
    aiPolicySummary,
    seats: mergedSeats,
    workflows,
    tasks,
  };
}
