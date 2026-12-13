import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Globe,
  Layers,
  Mail,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import {
  CompanyAccount,
  CompanyPlanTier,
  CompanySeat,
  CompanySeatRole,
  CompanySeatStatus,
  NavSection,
  TaskItem,
} from '../types/os';
import { CompanyProvisionResponse, requestCompanyProvisioning } from '../lib/aiClient';

export interface CreateCompanyInput {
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
  initialSeats?: Array<{
    fullName: string;
    workEmail: string;
    department: string;
    seatRole: CompanySeatRole;
  }>;
  starterTasks?: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
  }>;
}

export interface CreateSeatInput {
  fullName: string;
  workEmail: string;
  department: string;
  seatRole: CompanySeatRole;
  seatStatus: CompanySeatStatus;
}

interface CompanyAccountViewProps {
  company: CompanyAccount | null;
  seats: CompanySeat[];
  userDisplayName: string;
  userEmail: string;
  globalSearch?: string;
  isAutomating?: boolean;
  onCreateCompany: (input: CreateCompanyInput) => Promise<void>;
  onUpdateCompany: (
    companyId: string,
    patch: Partial<Omit<CompanyAccount, 'id' | 'ownerId' | 'tenantCode' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onAddSeat: (companyId: string, input: CreateSeatInput) => Promise<void>;
  onUpdateSeatStatus: (companyId: string, seatId: string, nextStatus: CompanySeatStatus) => Promise<void>;
  onDeleteSeat: (companyId: string, seatId: string) => Promise<void>;
  onAutomateCompany: (params?: {
    emailOrDomain?: string;
    companyName?: string;
    industry?: string;
    phoneLine?: string;
    timezone?: string;
    planTier?: CompanyPlanTier;
    seatLimit?: number;
    slaDefaultHours?: number;
    workHoursWindow?: string;
    notes?: string;
  }) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

const PLAN_OPTIONS: Array<{
  tier: CompanyPlanTier;
  audience: string;
  defaultSeats: number;
  maxSeats: number;
  priceLabel: string;
  summary: string;
}> = [
  {
    tier: 'Business Starter',
    audience: 'For early-stage teams',
    defaultSeats: 15,
    maxSeats: 50,
    priceLabel: '$29 / seat / mo',
    summary: 'Unified Mail & Dialer, Predictive Calendar, and core Workflow Templates.',
  },
  {
    tier: 'Enterprise OS',
    audience: 'For scaling operations',
    defaultSeats: 50,
    maxSeats: 500,
    priceLabel: '$59 / seat / mo',
    summary: 'Multi-department seats, HD Video Conferencing, Capital BI, and custom Meta AI rules.',
  },
  {
    tier: 'Global Unlimited',
    audience: 'For multi-site organizations',
    defaultSeats: 250,
    maxSeats: 5000,
    priceLabel: '$95 / seat / mo',
    summary: 'Dedicated tenant SLA governance, Supertech Gn LAB metrology, and priority AI compute.',
  },
];

const SEAT_ROLES: CompanySeatRole[] = [
  'Company Admin',
  'Operations Manager',
  'Account Executive',
  'Lab Metrologist',
  'Analyst',
];

const TIMEZONES = [
  'America/Los_Angeles',
  'America/New_York',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
];

function inferCorporateDomain(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return 'company-os.com';
  const domain = parts[1].toLowerCase().trim();
  if (!domain || ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com'].includes(domain)) {
    return 'company-os.com';
  }
  return domain;
}

export const CompanyAccountView: React.FC<CompanyAccountViewProps> = ({
  company,
  seats,
  userDisplayName,
  userEmail,
  globalSearch = '',
  isAutomating = false,
  onCreateCompany,
  onUpdateCompany,
  onAddSeat,
  onUpdateSeatStatus,
  onDeleteSeat,
  onAutomateCompany,
  onNavigate,
}) => {
  // Company form state (shared for initial provisioning & settings edits)
  const [companyName, setCompanyName] = useState(company?.companyName || '');
  const [domain, setDomain] = useState(company?.domain || inferCorporateDomain(userEmail));
  const [primaryEmail, setPrimaryEmail] = useState(company?.primaryEmail || userEmail);
  const [phoneLine, setPhoneLine] = useState(company?.phoneLine || '+1 (415) 555-0190');
  const [industry, setIndustry] = useState(company?.industry || 'Enterprise Operations');
  const [timezone, setTimezone] = useState(company?.timezone || 'America/Los_Angeles');
  const [planTier, setPlanTier] = useState<CompanyPlanTier>(company?.planTier || 'Enterprise OS');
  const [seatLimit, setSeatLimit] = useState<number>(company?.seatLimit || 50);
  const [slaDefaultHours, setSlaDefaultHours] = useState<number>(company?.slaDefaultHours || 4);
  const [workHoursWindow, setWorkHoursWindow] = useState(company?.workHoursWindow || '08:30 - 17:30');
  const [aiAutoSchedule, setAiAutoSchedule] = useState<boolean>(company?.aiAutoSchedule ?? true);
  const [aiPolicySummary, setAiPolicySummary] = useState(company?.aiPolicySummary || '');
  const [customNotes, setCustomNotes] = useState('');
  const [domainEdited, setDomainEdited] = useState(false);
  const [expressEmail, setExpressEmail] = useState('COS@supertchgnlab.com');

  // Blueprint & submission states
  const [blueprint, setBlueprint] = useState<CompanyProvisionResponse | null>(null);
  const [isGeneratingBlueprint, setIsGeneratingBlueprint] = useState(false);
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // New seat form state
  const [showAddSeat, setShowAddSeat] = useState(false);
  const [seatFullName, setSeatFullName] = useState('');
  const [seatEmail, setSeatEmail] = useState('');
  const [seatDepartment, setSeatDepartment] = useState('Operations');
  const [seatRole, setSeatRole] = useState<CompanySeatRole>('Operations Manager');
  const [isAddingSeat, setIsAddingSeat] = useState(false);

  useEffect(() => {
    if (company) {
      setCompanyName(company.companyName);
      setDomain(company.domain);
      setPrimaryEmail(company.primaryEmail);
      setPhoneLine(company.phoneLine);
      setIndustry(company.industry);
      setTimezone(company.timezone);
      setPlanTier(company.planTier);
      setSeatLimit(company.seatLimit);
      setSlaDefaultHours(company.slaDefaultHours);
      setWorkHoursWindow(company.workHoursWindow);
      setAiAutoSchedule(company.aiAutoSchedule);
      setAiPolicySummary(company.aiPolicySummary);
    }
  }, [company]);

  const cleanDomain = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');

  const filteredSeats = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return seats;
    return seats.filter((s) =>
      `${s.fullName} ${s.workEmail} ${s.department} ${s.seatRole} ${s.seatStatus}`
        .toLowerCase()
        .includes(q)
    );
  }, [seats, globalSearch]);

  const activeSeatCount = seats.filter((s) => s.seatStatus !== 'suspended').length;
  const seatUtilization =
    company && company.seatLimit > 0
      ? Math.min(100, Math.round((activeSeatCount / company.seatLimit) * 100))
      : 0;

  const handleSelectPlan = (tier: CompanyPlanTier) => {
    setPlanTier(tier);
    const option = PLAN_OPTIONS.find((p) => p.tier === tier);
    if (option && (!company || seatLimit < option.defaultSeats)) {
      setSeatLimit(option.defaultSeats);
    }
  };

  const handlePrimaryEmailChange = (nextEmail: string) => {
    setPrimaryEmail(nextEmail);
    const atIdx = nextEmail.indexOf('@');
    if (atIdx !== -1 && !domainEdited) {
      const candidate = nextEmail.slice(atIdx + 1).trim().toLowerCase();
      if (candidate && candidate.includes('.')) {
        setDomain(candidate);
      }
    }
  };

  const handleApplyExampleSupertech = () => {
    setError(null);
    setCompanyName('Supertech Gn LAB');
    setDomain('supertchgnlab.com');
    setDomainEdited(true);
    setPrimaryEmail('COS@supertchgnlab.com');
    setPhoneLine('+1 (415) 555-0192');
    setIndustry('Metrology & Precision Geometry Lab');
    setTimezone('America/Los_Angeles');
    setPlanTier('Enterprise OS');
    setSeatLimit(50);
    setSlaDefaultHours(4);
    setWorkHoursWindow('08:30 - 17:30');
    setAiAutoSchedule(true);
    const charter =
      'Outlook OS corporate tenant for Supertech Gn LAB (supertchgnlab.com) anchored at COS@supertchgnlab.com. Default 4h SLA triage across engineering mail, Gn LAB geometry certification runs, and predictive team scheduling.';
    setAiPolicySummary(charter);
    setBlueprint({
      aiPolicySummary: charter,
      recommendedSeats: [
        {
          fullName: 'Chief of Staff (COS)',
          workEmail: 'COS@supertchgnlab.com',
          department: 'Executive Operations',
          seatRole: 'Company Admin',
        },
        {
          fullName: 'Lead Metrologist',
          workEmail: 'metrology@supertchgnlab.com',
          department: 'Supertech Gn LAB',
          seatRole: 'Lab Metrologist',
        },
        {
          fullName: 'Operations Director',
          workEmail: 'ops@supertchgnlab.com',
          department: 'Workflow Operations',
          seatRole: 'Operations Manager',
        },
        {
          fullName: 'Portfolio Analyst',
          workEmail: 'bi@supertchgnlab.com',
          department: 'Capital BI',
          seatRole: 'Analyst',
        },
      ],
      starterTasks: [
        {
          title: 'Activate COS@supertchgnlab.com Mail & Dialer SLA routing',
          priority: 'high',
          durationMinutes: 30,
        },
        {
          title: 'Verify Supertech Gn LAB Mother Gn baseline certificates',
          priority: 'high',
          durationMinutes: 45,
        },
      ],
    });
  };

  const handleGenerateBlueprint = async () => {
    if (!companyName.trim()) {
      setError('Enter your Company Name before generating a Meta AI account blueprint.');
      return;
    }
    setError(null);
    setSaveNotice(null);
    setIsGeneratingBlueprint(true);
    try {
      const result = await requestCompanyProvisioning({
        companyName: companyName.trim(),
        domain: cleanDomain || 'company-os.com',
        industry: industry.trim() || 'Enterprise Operations',
        seatLimit: Math.max(1, Math.min(5000, Number(seatLimit) || 25)),
        planTier,
        slaDefaultHours: Math.max(1, Math.min(720, Number(slaDefaultHours) || 4)),
        workHoursWindow: workHoursWindow.trim() || '08:30 - 17:30',
        notes: customNotes.trim(),
      });
      setBlueprint(result);
      setAiPolicySummary(result.aiPolicySummary);
      if (company) {
        await onUpdateCompany(company.id, { aiPolicySummary: result.aiPolicySummary });
        setSaveNotice('Meta AI corporate operating policy updated.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate company blueprint.');
    } finally {
      setIsGeneratingBlueprint(false);
    }
  };

  const handleSubmitCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaveNotice(null);

    if (!companyName.trim()) {
      setError('Company Name is required.');
      return;
    }
    if (!cleanDomain || cleanDomain.length < 3 || !cleanDomain.includes('.')) {
      setError('Enter a valid corporate domain (for example, acme-corp.com).');
      return;
    }
    if (!primaryEmail.trim() || !primaryEmail.includes('@')) {
      setError('Enter a valid primary admin email address.');
      return;
    }

    setIsSavingCompany(true);
    try {
      if (!company) {
        const defaultAdminSeat = {
          fullName: userDisplayName || 'Company Administrator',
          workEmail: primaryEmail.trim(),
          department: 'Executive Operations',
          seatRole: 'Company Admin' as CompanySeatRole,
        };
        const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
        const extraSeats = (blueprint?.recommendedSeats || [])
          .filter(
            (s) =>
              s.fullName?.trim() &&
              s.workEmail?.trim() &&
              s.workEmail.toLowerCase() !== defaultAdminSeat.workEmail.toLowerCase()
          )
          .slice(0, 4)
          .map((s) => ({
            fullName: s.fullName.trim().slice(0, 120),
            workEmail: s.workEmail.trim().slice(0, 160),
            department: (s.department || 'Operations').trim().slice(0, 80) || 'Operations',
            seatRole: SEAT_ROLES.includes(s.seatRole) ? s.seatRole : ('Operations Manager' as CompanySeatRole),
          }));

        const safeTasks = (blueprint?.starterTasks || [])
          .filter((t) => t.title?.trim())
          .slice(0, 4)
          .map((t) => ({
            title: t.title.trim().slice(0, 180),
            priority: validPriorities.includes(t.priority) ? t.priority : ('high' as TaskItem['priority']),
            durationMinutes: Math.min(480, Math.max(5, Number(t.durationMinutes) || 30)),
          }));

        await onCreateCompany({
          companyName: companyName.trim(),
          domain: cleanDomain,
          primaryEmail: primaryEmail.trim(),
          phoneLine: phoneLine.trim() || '+1 (415) 555-0190',
          industry: industry.trim() || 'Enterprise Operations',
          timezone,
          planTier,
          seatLimit: Math.max(1, Math.min(5000, Number(seatLimit) || 25)),
          slaDefaultHours: Math.max(1, Math.min(720, Number(slaDefaultHours) || 4)),
          workHoursWindow: workHoursWindow.trim() || '08:30 - 17:30',
          aiAutoSchedule,
          aiPolicySummary:
            aiPolicySummary.trim() ||
            `Outlook OS corporate tenant for ${companyName.trim()} (${cleanDomain}). Default ${slaDefaultHours}h SLA routing across ${workHoursWindow} with predictive calendar prioritization.`,
          initialSeats: [defaultAdminSeat, ...extraSeats],
          starterTasks: safeTasks,
        });
        setSaveNotice(`Company Outlook OS account provisioned for ${companyName.trim()}.`);
      } else {
        await onUpdateCompany(company.id, {
          companyName: companyName.trim(),
          domain: cleanDomain,
          primaryEmail: primaryEmail.trim(),
          phoneLine: phoneLine.trim() || '+1 (415) 555-0190',
          industry: industry.trim() || 'Enterprise Operations',
          timezone,
          planTier,
          seatLimit: Math.max(1, Math.min(5000, Number(seatLimit) || 25)),
          slaDefaultHours: Math.max(1, Math.min(720, Number(slaDefaultHours) || 4)),
          workHoursWindow: workHoursWindow.trim() || '08:30 - 17:30',
          aiAutoSchedule,
          aiPolicySummary: aiPolicySummary.trim(),
          status: 'active',
        });
        setSaveNotice('Company account configuration saved.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save company account.');
    } finally {
      setIsSavingCompany(false);
    }
  };

  const handleProvisionSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    setError(null);
    if (!seatFullName.trim() || !seatEmail.trim() || !seatEmail.includes('@')) {
      setError('Enter a full name and valid work email to provision a team seat.');
      return;
    }
    if (activeSeatCount >= company.seatLimit) {
      setError(`Seat limit reached (${company.seatLimit} seats). Increase seat allocation in Company Settings.`);
      return;
    }

    setIsAddingSeat(true);
    try {
      await onAddSeat(company.id, {
        fullName: seatFullName.trim(),
        workEmail: seatEmail.trim(),
        department: seatDepartment.trim() || 'Operations',
        seatRole,
        seatStatus: 'invited',
      });
      setSeatFullName('');
      setSeatEmail('');
      setShowAddSeat(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision seat.');
    } finally {
      setIsAddingSeat(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!company || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?company=${encodeURIComponent(company.tenantCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setSaveNotice(`Team invite code: ${company.tenantCode}`);
    }
  };

  // UNPROVISIONED STATE: Full 12-column Company Account Provisioning Studio
  if (!company) {
    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Create Your Company Outlook OS Account
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-provision in one click from a corporate email (like COS@supertchgnlab.com) or customize every setting below
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleApplyExampleSupertech}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <span>Fill Example: COS@supertchgnlab.com</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateBlueprint}
                disabled={isGeneratingBlueprint || !companyName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGeneratingBlueprint ? 'Drafting Blueprint...' : 'Draft Meta AI Blueprint'}</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#EBF3FC] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                One-Click Automated Company Provisioning
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Automatically derives company &amp; domain, generates Meta AI charter, provisions team seats, activates SLA workflows, and schedules Day-1 calendar blocks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="email"
                value={expressEmail}
                onChange={(e) => setExpressEmail(e.target.value)}
                placeholder="COS@supertchgnlab.com"
                className="px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 w-56"
              />
              <button
                type="button"
                onClick={() =>
                  onAutomateCompany({
                    emailOrDomain: expressEmail,
                    companyName: companyName.trim() || undefined,
                    industry: industry !== 'Enterprise Operations' ? industry : undefined,
                    phoneLine,
                    timezone,
                    planTier,
                    seatLimit,
                    slaDefaultHours,
                    workHoursWindow,
                    notes: customNotes,
                  })
                }
                disabled={isAutomating || !expressEmail.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{isAutomating ? 'Auto-Provisioning...' : 'Automate Account Setup'}</span>
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 7 Cols: Corporate Tenant Provisioning Form */}
          <form
            onSubmit={handleSubmitCompany}
            className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 flex flex-col justify-between"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0F6CBD]" />
                  <span>1. Corporate Identity &amp; Workspace Settings</span>
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Admin: {userEmail}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Company Name *
                  </span>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Supertech Gn LAB"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Corporate Domain *
                  </span>
                  <input
                    type="text"
                    required
                    value={domain}
                    onChange={(e) => {
                      setDomainEdited(true);
                      setDomain(e.target.value);
                    }}
                    placeholder="supertchgnlab.com"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Primary Company Email *
                  </span>
                  <input
                    type="email"
                    required
                    value={primaryEmail}
                    onChange={(e) => handlePrimaryEmailChange(e.target.value)}
                    placeholder="COS@supertchgnlab.com"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Corporate Phone Line (Caller ID)
                  </span>
                  <input
                    type="text"
                    value={phoneLine}
                    onChange={(e) => setPhoneLine(e.target.value)}
                    placeholder="+1 (415) 555-0190"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Industry
                  </span>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="Manufacturing, SaaS, Fitness Capital..."
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    HQ Timezone
                  </span>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Provisioned Seats
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={seatLimit}
                    onChange={(e) => setSeatLimit(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Default SLA (h)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={slaDefaultHours}
                      onChange={(e) => setSlaDefaultHours(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Work Window
                    </span>
                    <input
                      type="text"
                      value={workHoursWindow}
                      onChange={(e) => setWorkHoursWindow(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Optional Notes for Meta AI Governance Charter
                  </span>
                  <input
                    type="text"
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="e.g., 24/7 enterprise customer support desk, weekly video reviews, Gn LAB QA integration"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={aiAutoSchedule}
                    onChange={(e) => setAiAutoSchedule(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F6CBD]"
                  />
                  <span>Enable Meta AI predictive scheduling across company team seats</span>
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Plan: <span className="font-semibold text-slate-800 dark:text-slate-200">{planTier}</span> · {seatLimit} seats
              </p>
              <button
                type="submit"
                disabled={isSavingCompany}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isSavingCompany ? 'Creating Company Account...' : 'Create Company Account'}</span>
              </button>
            </div>
          </form>

          {/* Right 5 Cols: Plan Tier Matrix & Meta AI Blueprint Preview */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. Select Company Account Tier
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose the operating capacity for your organization
                </p>
              </div>

              <div className="space-y-2.5">
                {PLAN_OPTIONS.map((opt) => {
                  const selected = planTier === opt.tier;
                  return (
                    <button
                      key={opt.tier}
                      type="button"
                      onClick={() => handleSelectPlan(opt.tier)}
                      className={`w-full text-left p-4 rounded-lg border transition-colors space-y-1 ${
                        selected
                          ? 'bg-[#EBF3FC] dark:bg-blue-950/40 border-[#0F6CBD]'
                          : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {opt.tier}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#0F6CBD] dark:text-blue-400">
                          {opt.priceLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.audience} · Up to {opt.maxSeats} seats
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {opt.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Meta AI Provisioning Preview
              </p>
              {blueprint ? (
                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p className="leading-relaxed">{blueprint.aiPolicySummary}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Includes {blueprint.recommendedSeats.length} initial team seats · {blueprint.starterTasks.length} Day-1 rollout tasks
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Click &ldquo;Draft Meta AI Blueprint&rdquo; after entering your company name to auto-generate department seats, SLA charter, and Day-1 rollout tasks.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE COMPANY ACCOUNT CONSOLE
  return (
    <div className="space-y-5">
      {/* Header Ribbon */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {company.companyName}
            </h1>
            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
            <span className="text-xs font-mono text-[#0F6CBD] dark:text-blue-400">
              {company.tenantCode}
            </span>
            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Active Corporate Account
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {company.domain} · {company.industry} · {company.timezone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[#0F6CBD]" />}
            <span>{copiedInvite ? 'Invite Link Copied' : 'Copy Team Invite Link'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              setError(null);
              await onAutomateCompany({ emailOrDomain: company.primaryEmail });
              setSaveNotice('Automated seats, SLA workflows, and Day-1 calendar blocks synced.');
            }}
            disabled={isAutomating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{isAutomating ? 'Automating...' : 'Automate Rollout'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workloader')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Launch Workloader</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddSeat((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Team Seat</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {saveNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{saveNotice}</span>
          <button type="button" onClick={() => setSaveNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Seat Utilization</p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeSeatCount} / {company.seatLimit}
            </span>
            <span className="text-xs text-[#0F6CBD] dark:text-blue-400 font-mono tabular-nums">
              {seatUtilization}%
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {seats.filter((s) => s.seatStatus === 'invited').length} pending invites
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Account Plan Tier</p>
          <p className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
            {company.planTier}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Tenant {company.tenantCode}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Routing &amp; SLA Policy</p>
          <p className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {company.slaDefaultHours}h SLA
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Window {company.workHoursWindow}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Corporate Endpoints</p>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate font-mono">
            @{company.domain}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
            {company.phoneLine}
          </p>
        </div>
      </div>

      {/* 2-Column Operations Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 5 Cols: Company Account Settings & Meta AI Charter */}
        <form
          onSubmit={handleSubmitCompany}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Company Account Settings
            </h2>
            <button
              type="button"
              onClick={handleGenerateBlueprint}
              disabled={isGeneratingBlueprint}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGeneratingBlueprint ? 'Updating...' : 'Refresh AI Policy'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Organization Name
              </span>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Globe className="w-3 h-3" /> Domain
              </span>
              <input
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Phone className="w-3 h-3" /> Caller ID Line
              </span>
              <input
                type="text"
                value={phoneLine}
                onChange={(e) => setPhoneLine(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block sm:col-span-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Mail className="w-3 h-3" /> Primary Admin Email
              </span>
              <input
                type="email"
                value={primaryEmail}
                onChange={(e) => setPrimaryEmail(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Plan Tier
              </span>
              <select
                value={planTier}
                onChange={(e) => handleSelectPlan(e.target.value as CompanyPlanTier)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p.tier} value={p.tier}>
                    {p.tier}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Seat Allocation
              </span>
              <input
                type="number"
                min={1}
                max={5000}
                value={seatLimit}
                onChange={(e) => setSeatLimit(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                SLA Hours
              </span>
              <input
                type="number"
                min={1}
                max={720}
                value={slaDefaultHours}
                onChange={(e) => setSlaDefaultHours(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Work Window
              </span>
              <input
                type="text"
                value={workHoursWindow}
                onChange={(e) => setWorkHoursWindow(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            </label>

            <label className="space-y-1 block sm:col-span-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Meta AI Corporate Operating Policy
              </span>
              <textarea
                rows={3}
                value={aiPolicySummary}
                onChange={(e) => setAiPolicySummary(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md leading-relaxed"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={aiAutoSchedule}
                onChange={(e) => setAiAutoSchedule(e.target.checked)}
                className="rounded border-slate-300 text-[#0F6CBD]"
              />
              <span>Auto-schedule active</span>
            </label>

            <button
              type="submit"
              disabled={isSavingCompany}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {isSavingCompany ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        {/* Right 7 Cols: Team Seats & Role Directory */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F6CBD]" />
                <span>Team Seats &amp; Access Directory</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Provision corporate email seats and department permissions under {company.companyName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddSeat((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddSeat ? 'Close Form' : 'Provision Seat'}</span>
            </button>
          </div>

          {showAddSeat && (
            <form
              onSubmit={handleProvisionSeat}
              className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={seatFullName}
                  onChange={(e) => setSeatFullName(e.target.value)}
                  placeholder="Full Name *"
                  className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="email"
                  required
                  value={seatEmail}
                  onChange={(e) => setSeatEmail(e.target.value)}
                  placeholder={`name@${company.domain}`}
                  className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={seatDepartment}
                  onChange={(e) => setSeatDepartment(e.target.value)}
                  placeholder="Department"
                  className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <select
                  value={seatRole}
                  onChange={(e) => setSeatRole(e.target.value as CompanySeatRole)}
                  className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
                >
                  {SEAT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSeat(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSeat}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md"
                >
                  {isAddingSeat ? 'Provisioning...' : 'Save Seat'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5">Member</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {filteredSeats.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-5 text-center text-slate-500 dark:text-slate-400">
                      No seats match this filter. Click &ldquo;Provision Seat&rdquo; to add a corporate member.
                    </td>
                  </tr>
                ) : (
                  filteredSeats.map((seat) => (
                    <tr
                      key={seat.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {seat.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {seat.workEmail}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                        {seat.department}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                        {seat.seatRole}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-medium capitalize ${
                            seat.seatStatus === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : seat.seatStatus === 'invited'
                              ? 'text-[#0F6CBD] dark:text-blue-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {seat.seatStatus}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {seat.seatStatus !== 'active' ? (
                            <button
                              type="button"
                              onClick={() => onUpdateSeatStatus(company.id, seat.id, 'active')}
                              title="Activate seat"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Activate</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUpdateSeatStatus(company.id, seat.id, 'suspended')}
                              className="px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded"
                            >
                              Suspend
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteSeat(company.id, seat.id)}
                            aria-label={`Remove ${seat.fullName}`}
                            className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
