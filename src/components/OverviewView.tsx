import React, { useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Hexagon,
  Mail,
  PhoneCall,
  Sparkles,
  TrendingUp,
  Video,
  Zap,
} from 'lucide-react';
import {
  CommunicationLog,
  CompanyAccount,
  Customer,
  GnVerificationRecord,
  InvestmentAsset,
  Meeting,
  NavSection,
  TaskItem,
  Workflow,
} from '../types/os';
import { AnalyticsChart } from './AnalyticsChart';

interface OverviewViewProps {
  company: CompanyAccount | null;
  seatsCount: number;
  customers: Customer[];
  workflows: Workflow[];
  tasks: TaskItem[];
  communications: CommunicationLog[];
  meetings: Meeting[];
  investments: InvestmentAsset[];
  verifications: GnVerificationRecord[];
  isRunningSchedule: boolean;
  onRunPredictiveSchedule: () => Promise<void>;
  onToggleTaskStatus: (task: TaskItem, nextStatus: TaskItem['status']) => Promise<void>;
  onMarkCommHandled: (comm: CommunicationLog) => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onQuickDial: (customerId: string) => void;
  onJoinMeetingRoom: (roomCode: string) => void;
  onLoadSampleData: () => Promise<void>;
  isSeeding: boolean;
  alreadySeeded: boolean;
  isAutomatingCompany: boolean;
  onAutomateCompany: (emailOrDomain: string) => Promise<void>;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  company,
  seatsCount,
  customers,
  workflows,
  tasks,
  communications,
  meetings,
  investments,
  verifications,
  isRunningSchedule,
  onRunPredictiveSchedule,
  onToggleTaskStatus,
  onMarkCommHandled,
  onNavigate,
  onQuickDial,
  onJoinMeetingRoom,
  onLoadSampleData,
  isSeeding,
  alreadySeeded,
  isAutomatingCompany,
  onAutomateCompany,
}) => {
  const [quickCompanyEmail, setQuickCompanyEmail] = useState('COS@supertchgnlab.com');
  const activeWorkflows = workflows.filter((w) => w.status === 'active');
  const totalTimeSavedMinutes = workflows.reduce((acc, w) => acc + (w.timeSavedMinutes || 0), 0);
  const totalHoursSaved = (totalTimeSavedMinutes / 60).toFixed(1);
  const scheduledTasks = tasks
    .filter((t) => t.status === 'scheduled' && t.scheduledStart)
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  const scheduledMinutes = scheduledTasks.reduce((acc, t) => acc + (t.durationMinutes || 0), 0);
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const openComms = communications.filter((c) => c.status !== 'handled');
  const totalMRR = customers.reduce((acc, c) => acc + (c.monthlyValue || 0), 0);

  const totalFitnessCapital = investments.reduce((acc, d) => acc + (d.capitalCommitted || 0), 0);
  const totalFitnessEbitda = investments.reduce(
    (acc, d) => acc + (d.annualRevenue || 0) * ((d.ebitdaMarginPercent || 0) / 100),
    0
  );
  const weightedFitnessIrr =
    totalFitnessCapital > 0
      ? investments.reduce(
          (acc, d) => acc + (d.projectedIrrPercent || 0) * (d.capitalCommitted || 0),
          0
        ) / totalFitnessCapital
      : 0;

  const isEmptyWorkspace =
    customers.length === 0 &&
    workflows.length === 0 &&
    tasks.length === 0 &&
    communications.length === 0 &&
    investments.length === 0 &&
    verifications.length === 0;

  if (isEmptyWorkspace) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-2xl mx-auto my-8 space-y-5">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Initialize Outlook OS using Meta AI
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Add your first customer or fitness investment asset to customize daily Meta AI workflows, predictive scheduling, Fitness Capital BI, and unified Mail &amp; Video—or load starter operations data to explore right away.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!company && (
            <>
              <button
                type="button"
                onClick={() => onAutomateCompany(quickCompanyEmail)}
                disabled={isAutomatingCompany}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {isAutomatingCompany
                    ? 'Auto-Provisioning...'
                    : `Auto-Provision ${quickCompanyEmail}`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Building2 className="w-4 h-4" />
                <span>Custom Company Setup</span>
              </button>
            </>
          )}
          {!alreadySeeded && (
            <button
              type="button"
              onClick={onLoadSampleData}
              disabled={isSeeding}
              className="px-5 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isSeeding ? 'Loading Operations Data...' : 'Load Sample Operations Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('capital')}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Open Fitness Capital BI
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workloader')}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Start from Workloader Template
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!company && (
        <div className="bg-[#EBF3FC] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F6CBD]" />
              <span>Automate Your Company Outlook OS Account</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Enter a corporate email (e.g. COS@supertchgnlab.com) to auto-provision the tenant, seats, workflows, and Day-1 calendar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="email"
              value={quickCompanyEmail}
              onChange={(e) => setQuickCompanyEmail(e.target.value)}
              placeholder="COS@supertchgnlab.com"
              className="px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 w-56"
            />
            <button
              type="button"
              onClick={() => onAutomateCompany(quickCompanyEmail)}
              disabled={isAutomatingCompany || !quickCompanyEmail.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isAutomatingCompany ? 'Provisioning...' : 'Auto-Provision'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-300 hover:bg-blue-100/60 dark:hover:bg-blue-900/40 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Customize</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Outlook Today Header Ribbon */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {company ? `${company.companyName} · Outlook Today` : 'Outlook Today · Meta AI Operations & Capital BI Brief'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {company
              ? `${company.domain} · ${company.planTier} · ${seatsCount} / ${company.seatLimit} seats · ${company.tenantCode}`
              : 'Real-time analytics across Fitness Capital BI, Mail & Phone Dialer, Calendar blocks, and Workflows'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('account')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>{company ? 'Company Account' : 'Set Up Company'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('gnlab')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Hexagon className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Gn LAB</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('capital')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Capital BI</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('meetings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Video Conference</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workloader')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <span>Open Workloader</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('communications')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Open Mail &amp; Dialer</span>
          </button>
          <button
            type="button"
            onClick={onRunPredictiveSchedule}
            disabled={isRunningSchedule || tasks.filter((t) => t.status !== 'completed').length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isRunningSchedule ? 'Optimizing...' : 'Run Meta AI Schedule'}</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Meta AI Rules
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeWorkflows.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {workflows.length} configured
            </span>
          </div>
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            {customers.length} customers · ${totalMRR.toLocaleString()}/mo
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Automation Hours Saved
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {totalHoursSaved}h
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {totalTimeSavedMinutes} mins
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {workflows.reduce((acc, w) => acc + (w.runsCount || 0), 0)} total workflow runs
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Calendar Focus Load
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {(scheduledMinutes / 60).toFixed(1)}h
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {scheduledTasks.length} events today
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tasks.filter((t) => t.status === 'todo').length} queued · {completedTasksCount} done
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Inbox &amp; Call Queue
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {openComms.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {communications.length} threads
            </span>
          </div>
          <p className={`text-xs ${openComms.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {openComms.length > 0 ? 'Unread or callback pending' : 'Inbox zero achieved'}
          </p>
        </div>
      </div>

      {/* Real-time analytics chart */}
      <AnalyticsChart
        workflowsCount={workflows.length}
        totalTimeSavedMinutes={totalTimeSavedMinutes}
        completedTasksCount={completedTasksCount}
        totalCommsCount={communications.length}
      />

      {/* 2-Column Operations Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Predictive Calendar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Blocks ordered by customer SLA urgency
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scheduler')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Calendar</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {scheduledTasks.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CalendarClock className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  No blocks scheduled yet. Run Meta AI Schedule to allocate time slots.
                </p>
              </div>
            ) : (
              scheduledTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="font-mono tabular-nums text-xs font-semibold text-[#0F6CBD] dark:text-blue-400 pt-0.5 shrink-0 w-12">
                      {task.scheduledStart}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{task.customerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{task.durationMinutes}m</span>
                        {task.aiConfidence > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {task.aiConfidence}% fit
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleTaskStatus(task, 'completed')}
                    title="Complete"
                    className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Mail &amp; Phone Activity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inbound messages and customer callbacks
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('communications')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Inbox</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {communications.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Mail className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  No messages or call logs yet.
                </p>
              </div>
            ) : (
              communications.slice(0, 5).map((comm) => (
                <div
                  key={comm.id}
                  className="px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      {comm.channel === 'phone' ? (
                        <PhoneCall className="w-4 h-4 text-[#0F6CBD] dark:text-blue-400" />
                      ) : (
                        <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {comm.subject}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{comm.customerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{comm.channel}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            comm.status === 'follow_up_needed'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : comm.status === 'unread'
                              ? 'text-[#0F6CBD] dark:text-blue-400 font-medium'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {comm.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {comm.customerId && (
                      <button
                        type="button"
                        onClick={() => onQuickDial(comm.customerId)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                      >
                        Dial
                      </button>
                    )}
                    {comm.status !== 'handled' && (
                      <button
                        type="button"
                        onClick={() => onMarkCommHandled(comm)}
                        className="px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Fitness Capital Investment BI Snapshot */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Fitness Capital Investment BI
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Portfolio underwriting yield, EBITDA run-rate, and IRR telemetry
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('capital')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Capital BI</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          {investments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No fitness capital assets tracked yet. Open Capital BI to load sample deals or model a new asset.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Tracked Assets</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-0.5">
                  {investments.length} deals
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Capital Committed</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-0.5">
                  ${(totalFitnessCapital / 1_000_000).toFixed(2)}M
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Annualized EBITDA</p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  ${(totalFitnessEbitda / 1_000_000).toFixed(2)}M
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Weighted IRR</p>
                <p className="text-sm font-bold text-[#0F6CBD] dark:text-blue-400 font-mono tabular-nums mt-0.5">
                  {weightedFitnessIrr.toFixed(1)}%
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Supertech Gn LAB Verification Snapshot */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Supertech Gn LAB Verification Services
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mother Gn nD geometry proofs, parula/turbo/jet colormap calibration, and paint swatch certification
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('gnlab')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Gn LAB</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-6 py-4">
          {verifications.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No Gn LAB certificates issued yet. Open Gn LAB to verify 3D superellipsoids, 2D superellipses, or swatches.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Certificates Issued</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-0.5">
                  {verifications.length} runs
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified Pass</p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  {verifications.filter((v) => v.verdict === 'verified').length} nominal
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Latest Specimen</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                  {verifications[0].certificateCode}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Finish / Map</p>
                <p className="text-sm font-bold text-[#0F6CBD] dark:text-blue-400 font-mono mt-0.5">
                  {verifications[0].colormap} · {verifications[0].swatchFinish}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Live & Upcoming Video Conferences */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Team Video Conferences
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One-click entry to live and scheduled Outlook conference rooms
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('meetings')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>All Meetings</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {meetings.filter((m) => m.status !== 'ended').length === 0 ? (
            <div className="px-6 py-6 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No upcoming team conferences scheduled right now.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('meetings')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Launch Conference Studio</span>
              </button>
            </div>
          ) : (
            meetings
              .filter((m) => m.status !== 'ended')
              .slice(0, 3)
              .map((m) => (
                <div
                  key={m.id}
                  className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {m.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {m.customerName} · {m.scheduledDate} {m.startTime} · Room {m.roomCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinMeetingRoom(m.roomCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Join Room</span>
                  </button>
                </div>
              ))
          )}
        </div>
      </section>
    </div>
  );
};
