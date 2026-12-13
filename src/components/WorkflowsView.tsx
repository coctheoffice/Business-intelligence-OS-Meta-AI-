import React, { useState } from 'react';
import { Pause, Play, Plus, Sparkles, Trash2, Zap } from 'lucide-react';
import { CommunicationLog, Customer, TaskItem, Workflow } from '../types/os';
import { requestWorkflowExecution, requestWorkflowGeneration } from '../lib/aiClient';

interface WorkflowsViewProps {
  customers: Customer[];
  workflows: Workflow[];
  communications: CommunicationLog[];
  globalSearch?: string;
  onCreateWorkflow: (input: {
    customerId: string;
    customerName: string;
    name: string;
    trigger: Workflow['trigger'];
    actionSummary: string;
    aiPromptTemplate: string;
    estimatedMinutesSavedPerRun: number;
    initialTaskTitle?: string;
    initialTaskPriority?: TaskItem['priority'];
  }) => Promise<void>;
  onToggleWorkflowStatus: (wf: Workflow) => Promise<void>;
  onRecordWorkflowExecution: (
    wf: Workflow,
    minutesSaved: number,
    followUpTask?: { title: string; priority: TaskItem['priority']; durationMinutes: number; rationale: string }
  ) => Promise<void>;
  onDeleteWorkflow: (id: string) => Promise<void>;
}

const TRIGGER_LABELS: Record<Workflow['trigger'], string> = {
  inbound_email: 'Inbound Mail',
  missed_call: 'Missed Call',
  sla_threshold: 'SLA Threshold',
  daily_digest: 'Daily Digest',
  manual: 'On-Demand',
};

export const WorkflowsView: React.FC<WorkflowsViewProps> = ({
  customers,
  workflows,
  communications,
  globalSearch = '',
  onCreateWorkflow,
  onToggleWorkflowStatus,
  onRecordWorkflowExecution,
  onDeleteWorkflow,
}) => {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id || '');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [executionReport, setExecutionReport] = useState<{
    workflowName: string;
    summary: string;
    taskCreated: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveCustomerId = selectedCustomerId || customers[0]?.id || '';
  const selectedCustomer = customers.find((c) => c.id === effectiveCustomerId) || null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !selectedCustomer) return;
    setError(null);
    setGenerating(true);
    try {
      const generated = await requestWorkflowGeneration({
        prompt: prompt.trim(),
        customerName: selectedCustomer.company,
        customerIndustry: selectedCustomer.industry,
        slaHours: selectedCustomer.slaHours,
      });

      const validTriggers: Workflow['trigger'][] = [
        'inbound_email',
        'missed_call',
        'sla_threshold',
        'daily_digest',
        'manual',
      ];
      const trigger = validTriggers.includes(generated.trigger)
        ? generated.trigger
        : 'manual';

      const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
      const priority = validPriorities.includes(generated.initialTaskPriority)
        ? generated.initialTaskPriority
        : 'medium';

      await onCreateWorkflow({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.company,
        name: generated.name,
        trigger,
        actionSummary: generated.actionSummary,
        aiPromptTemplate: generated.aiPromptTemplate,
        estimatedMinutesSavedPerRun: generated.estimatedMinutesSavedPerRun || 15,
        initialTaskTitle: generated.initialTaskTitle,
        initialTaskPriority: priority,
      });
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate workflow.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExecuteRun = async (wf: Workflow) => {
    setError(null);
    setRunningId(wf.id);
    try {
      const customer = customers.find((c) => c.id === wf.customerId) || null;
      const customerComms = communications.filter((c) => c.customerId === wf.customerId);
      const result = await requestWorkflowExecution({
        workflow: wf,
        customer,
        recentComms: customerComms,
      });

      const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
      const priority = validPriorities.includes(result.followUpTaskPriority)
        ? result.followUpTaskPriority
        : 'medium';

      await onRecordWorkflowExecution(wf, result.minutesSaved || 15, {
        title: result.followUpTaskTitle,
        priority,
        durationMinutes: Math.min(240, Math.max(15, result.followUpTaskDuration || 30)),
        rationale: result.followUpRationale,
      });

      setExecutionReport({
        workflowName: wf.name,
        summary: result.executionSummary,
        taskCreated: result.followUpTaskTitle,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workflow execution failed.');
    } finally {
      setRunningId(null);
    }
  };

  const q = globalSearch.trim().toLowerCase();
  const filteredWorkflows = workflows.filter((wf) => {
    const matchesStatus = statusFilter === 'all' ? true : wf.status === statusFilter;
    const matchesSearch =
      !q ||
      wf.name.toLowerCase().includes(q) ||
      wf.customerName.toLowerCase().includes(q) ||
      wf.actionSummary.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Meta AI Workflow Rules Builder
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create Outlook-style mail, call, and SLA automation rules customized for any customer account.
          </p>
        </div>

        {customers.length === 0 ? (
          <p className="text-sm text-amber-600 dark:text-amber-400">
            Add at least one customer in People before creating customer-specific rules.
          </p>
        ) : (
          <form onSubmit={handleGenerate} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Customer Account
              </label>
              <select
                value={effectiveCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company} ({c.slaHours}h SLA)
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-7 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Rule Objective
              </label>
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., When inbound email mentions delay, draft carrier reply and schedule 30m block"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                disabled={generating || !prompt.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generating ? 'Building...' : 'Build Rule'}</span>
              </button>
            </div>
          </form>
        )}

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        {executionReport && (
          <div className="p-4 rounded-lg bg-[#F3F8FE] dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-300">
                Executed: {executionReport.workflowName}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {executionReport.summary}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Follow-up task added to Calendar: {executionReport.taskCreated}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExecutionReport(null)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Outlook Rules &amp; Automations ({filteredWorkflows.length})
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['all', 'active', 'paused'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {filteredWorkflows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Plus className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No workflow rules found. Use the Meta AI builder above to create one.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredWorkflows.map((wf) => (
              <div
                key={wf.id}
                className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {wf.name}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {wf.customerName} · {TRIGGER_LABELS[wf.trigger]} ·{' '}
                      <span
                        className={
                          wf.status === 'active'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-slate-500 font-medium'
                        }
                      >
                        {wf.status === 'active' ? 'Active' : 'Paused'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {wf.actionSummary}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{wf.runsCount} runs</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {Math.round(wf.timeSavedMinutes / 60)}h {wf.timeSavedMinutes % 60}m saved
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Last run: {wf.lastRunLabel}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleExecuteRun(wf)}
                    disabled={runningId === wf.id || wf.status === 'paused'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{runningId === wf.id ? 'Running...' : 'Run Now'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWorkflowStatus(wf)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    {wf.status === 'active' ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteWorkflow(wf.id)}
                    aria-label={`Delete ${wf.name}`}
                    className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
