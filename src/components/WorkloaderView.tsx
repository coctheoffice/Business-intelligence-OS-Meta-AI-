import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Layers,
  ListChecks,
  Mail,
  Play,
  Sparkles,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import { Customer, NavSection, TaskItem, Workflow, WorkflowTemplate } from '../types/os';
import {
  COMPANY_WORKFLOW_TEMPLATES,
  launchWorkloaderOperation,
} from '../lib/workflowTemplates';
import { requestWorkloaderCustomization } from '../lib/aiClient';

interface WorkloaderViewProps {
  ownerId: string;
  customers: Customer[];
  globalSearch?: string;
  onNavigate: (section: NavSection) => void;
}

const VALID_TRIGGERS: Workflow['trigger'][] = [
  'inbound_email',
  'missed_call',
  'sla_threshold',
  'daily_digest',
  'manual',
];

const VALID_PRIORITIES: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];

export const WorkloaderView: React.FC<WorkloaderViewProps> = ({
  ownerId,
  customers,
  globalSearch = '',
  onNavigate,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    COMPANY_WORKFLOW_TEMPLATES[0].id
  );
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>(
    customers.length > 0 ? 'existing' : 'new'
  );
  const [hasChosenMode, setHasChosenMode] = useState(false);

  useEffect(() => {
    if (!hasChosenMode && customers.length > 0 && targetMode === 'new') {
      setTargetMode('existing');
    }
  }, [customers.length, hasChosenMode, targetMode]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customers[0]?.id || ''
  );

  // New company fields
  const [newCompany, setNewCompany] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newIndustry, setNewIndustry] = useState('Enterprise Operations');
  const [newTier, setNewTier] = useState<Customer['tier']>('Enterprise');
  const [newSlaHours, setNewSlaHours] = useState(4);
  const [newMonthlyValue, setNewMonthlyValue] = useState(12000);

  // Customization & Launch state
  const [customNotes, setCustomNotes] = useState('');
  const [customizedMap, setCustomizedMap] = useState<Record<string, WorkflowTemplate>>({});
  const [includeKickoffEmail, setIncludeKickoffEmail] = useState(true);
  const [customizing, setCustomizing] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launchSuccess, setLaunchSuccess] = useState<{
    templateName: string;
    customerName: string;
    workflowsCreated: number;
    tasksCreated: number;
  } | null>(null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(COMPANY_WORKFLOW_TEMPLATES.map((t) => t.category)))],
    []
  );

  const filteredTemplates = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return COMPANY_WORKFLOW_TEMPLATES.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.category} ${t.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, globalSearch]);

  const baseTemplate =
    filteredTemplates.find((t) => t.id === selectedTemplateId) ||
    filteredTemplates[0] ||
    COMPANY_WORKFLOW_TEMPLATES[0];

  const activeTemplate = customizedMap[baseTemplate.id] || baseTemplate;

  const effectiveCustomerId = selectedCustomerId || customers[0]?.id || '';
  const selectedCustomer = customers.find((c) => c.id === effectiveCustomerId) || null;

  const handleCustomizeWithAI = async () => {
    const companyName =
      targetMode === 'existing' ? selectedCustomer?.company : newCompany.trim();
    const industry =
      targetMode === 'existing' ? selectedCustomer?.industry || 'Operations' : newIndustry.trim();
    const slaHours =
      targetMode === 'existing' ? selectedCustomer?.slaHours || 4 : newSlaHours;

    if (!companyName) {
      setError('Select an existing customer or enter a company name first.');
      return;
    }

    setError(null);
    setCustomizing(true);
    try {
      const custom = await requestWorkloaderCustomization({
        template: baseTemplate,
        company: companyName,
        industry,
        slaHours,
        customNotes: customNotes.trim(),
      });

      const hydrated: WorkflowTemplate = {
        ...baseTemplate,
        workflows: (custom.workflows || baseTemplate.workflows).map((wf) => ({
          name: wf.name,
          trigger: VALID_TRIGGERS.includes(wf.trigger as Workflow['trigger'])
            ? (wf.trigger as Workflow['trigger'])
            : 'manual',
          actionSummary: wf.actionSummary,
          aiPromptTemplate: wf.aiPromptTemplate,
        })),
        tasks: (custom.tasks || baseTemplate.tasks).map((t) => ({
          title: t.title,
          description: t.description,
          priority: VALID_PRIORITIES.includes(t.priority as TaskItem['priority'])
            ? (t.priority as TaskItem['priority'])
            : 'medium',
          durationMinutes: Math.min(480, Math.max(10, Number(t.durationMinutes) || 30)),
        })),
        kickoffEmail: custom.kickoffEmail || baseTemplate.kickoffEmail,
      };

      setCustomizedMap((prev) => ({ ...prev, [baseTemplate.id]: hydrated }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meta AI customization failed.');
    } finally {
      setCustomizing(false);
    }
  };

  const handleStartOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLaunchSuccess(null);

    if (targetMode === 'existing' && !selectedCustomer) {
      setError('Please select a customer account or switch to New Company.');
      return;
    }
    if (
      targetMode === 'new' &&
      (!newCompany.trim() || !newContact.trim() || !newEmail.trim() || !newPhone.trim())
    ) {
      setError('Please complete Company Name, Contact Name, Email, and Phone for the new company.');
      return;
    }

    setLaunching(true);
    try {
      const result = await launchWorkloaderOperation({
        ownerId,
        template: activeTemplate,
        existingCustomer: targetMode === 'existing' ? selectedCustomer : null,
        newCustomer:
          targetMode === 'new'
            ? {
                name: newContact.trim(),
                company: newCompany.trim(),
                email: newEmail.trim(),
                phone: newPhone.trim(),
                tier: newTier,
                industry: newIndustry.trim() || 'Operations',
                slaHours: newSlaHours,
                monthlyValue: newMonthlyValue,
              }
            : undefined,
        includeKickoffEmail,
      });

      setLaunchSuccess({
        templateName: activeTemplate.name,
        customerName: result.customerName,
        workflowsCreated: result.workflowsCreated,
        tasksCreated: result.tasksCreated,
      });

      if (targetMode === 'new') {
        setNewCompany('');
        setNewContact('');
        setNewEmail('');
        setNewPhone('');
        setTargetMode('existing');
      }
      setCustomNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start operation from template.');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[680px] lg:h-[calc(100vh-112px)]">
      {/* LEFT PANE: Company Workflow Template Catalog */}
      <aside className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0F6CBD]" />
                <span>Workloader Templates</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Start full company operations from prebuilt workflows
              </p>
            </div>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter template category"
            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                Category: {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {filteredTemplates.map((tpl) => {
            const isSelected = baseTemplate.id === tpl.id;
            const isCustomized = Boolean(customizedMap[tpl.id]);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedTemplateId(tpl.id);
                  setLaunchSuccess(null);
                  setError(null);
                }}
                className={`w-full text-left px-4 py-3.5 space-y-1.5 transition-colors ${
                  isSelected
                    ? 'bg-[#EBF3FC] dark:bg-blue-950/40'
                    : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {tpl.name}
                  </span>
                  {isCustomized && (
                    <span className="text-[10px] font-semibold text-[#0F6CBD] dark:text-blue-300 shrink-0">
                      AI Tailored
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tpl.category} · {tpl.workflows.length} rules · {tpl.tasks.length} tasks ·{' '}
                  <span className="font-mono tabular-nums">~{tpl.estimatedSetupMinutesSaved}m saved</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {tpl.summary}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT PANE: Target Company Assignment, Meta AI Tailoring & Launch */}
      <section className="flex-1 overflow-y-auto p-6 space-y-6">
        {launchSuccess && (
          <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                  Operation Started for {launchSuccess.customerName}
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  Loaded {launchSuccess.workflowsCreated} workflow rules and {launchSuccess.tasksCreated} tasks from &ldquo;{launchSuccess.templateName}&rdquo;.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('scheduler')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
              >
                <span>Open Calendar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workflows')}
                className="px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 rounded-md"
              >
                View Rules
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleStartOperation} className="space-y-6 max-w-4xl">
          {/* Header & Primary Launch CTA */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-400">
                {activeTemplate.category}
              </p>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {activeTemplate.name}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                {activeTemplate.summary}
              </p>
            </div>

            <button
              type="submit"
              disabled={launching}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{launching ? 'Starting Operation...' : 'Start Operation'}</span>
            </button>
          </div>

          {/* Step 1: Target Company Selection */}
          <div className="space-y-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0F6CBD]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1. Assign Company Workflow Target
                </h3>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                <button
                  type="button"
                  onClick={() => {
                    setHasChosenMode(true);
                    setTargetMode('existing');
                  }}
                  disabled={customers.length === 0}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    targetMode === 'existing'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 disabled:opacity-40'
                  }`}
                >
                  Existing Customer ({customers.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasChosenMode(true);
                    setTargetMode('new');
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    targetMode === 'new'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  New Company
                </button>
              </div>
            </div>

            {targetMode === 'existing' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <select
                  value={effectiveCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company} — {c.name} ({c.slaHours}h SLA · {c.tier})
                    </option>
                  ))}
                </select>
                {selectedCustomer && (
                  <div className="px-3.5 py-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between">
                    <span>{selectedCustomer.industry}</span>
                    <span className="font-mono tabular-nums">
                      ${selectedCustomer.monthlyValue.toLocaleString()}/mo
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="Company Name *"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={newContact}
                  onChange={(e) => setNewContact(e.target.value)}
                  placeholder="Primary Contact *"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email *"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone (+1 ...) *"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="text"
                  value={newIndustry}
                  onChange={(e) => setNewIndustry(e.target.value)}
                  placeholder="Industry"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <select
                  value={newTier}
                  onChange={(e) => setNewTier(e.target.value as Customer['tier'])}
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                >
                  <option value="Enterprise">Enterprise Tier</option>
                  <option value="Strategic">Strategic Tier</option>
                  <option value="Growth">Growth Tier</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={newSlaHours}
                  onChange={(e) => setNewSlaHours(Number(e.target.value))}
                  placeholder="SLA Hours"
                  className="px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={newMonthlyValue}
                  onChange={(e) => setNewMonthlyValue(Number(e.target.value))}
                  placeholder="Monthly Value ($)"
                  className="px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                />
              </div>
            )}

            {/* Meta AI Template Tailoring Bar */}
            <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Optional: Tell Meta AI how to tailor this template (e.g., focus on EU customs & 2h callback)"
                className="flex-1 px-2 py-1 text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCustomizeWithAI}
                disabled={customizing}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{customizing ? 'Tailoring...' : 'Tailor with Meta AI'}</span>
              </button>
            </div>
          </div>

          {/* Step 2: Blueprint Preview (Rules, Tasks, Kickoff Mail) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <WorkflowIcon className="w-3.5 h-3.5 text-[#0F6CBD]" />
                <span>Workflow Rules to Activate ({activeTemplate.workflows.length})</span>
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {activeTemplate.workflows.map((wf, idx) => (
                  <div key={idx} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {wf.name}
                      </p>
                      <span className="text-[11px] font-mono text-[#0F6CBD] dark:text-blue-400 shrink-0">
                        {wf.trigger}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {wf.actionSummary}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ListChecks className="w-3.5 h-3.5 text-[#0F6CBD]" />
                <span>Operational Task Sequence ({activeTemplate.tasks.length})</span>
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {activeTemplate.tasks.map((task, idx) => (
                  <div key={idx} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {idx + 1}. {task.title}
                      </p>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {task.durationMinutes}m · {task.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {task.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3: Kickoff Email Option */}
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={includeKickoffEmail}
                onChange={(e) => setIncludeKickoffEmail(e.target.checked)}
                className="rounded border-slate-300 text-[#0F6CBD]"
              />
              <Mail className="w-3.5 h-3.5 text-[#0F6CBD]" />
              <span>Log &amp; dispatch kickoff email upon starting operation</span>
            </label>
            <p className="text-xs text-slate-600 dark:text-slate-400 pl-6">
              Subject: <span className="font-medium text-slate-800 dark:text-slate-200">{activeTemplate.kickoffEmail.subject}</span>
            </p>
          </div>
        </form>
      </section>
    </div>
  );
};
