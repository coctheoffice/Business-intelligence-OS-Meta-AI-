import { Customer, TaskItem, Workflow, CommunicationLog, WorkflowTemplate, InvestmentAsset } from '../types/os';

export interface PredictiveAllocation {
  taskId: string;
  recommendedStart: string;
  durationMinutes: number;
  confidence: number;
  rationale: string;
}

export interface PredictiveScheduleResponse {
  capacityInsight: string;
  utilizationForecastPercent: number;
  allocations: PredictiveAllocation[];
}

export interface GeneratedWorkflowResponse {
  name: string;
  trigger: Workflow['trigger'];
  actionSummary: string;
  aiPromptTemplate: string;
  estimatedMinutesSavedPerRun: number;
  initialTaskTitle: string;
  initialTaskPriority: TaskItem['priority'];
}

export interface ExecutedWorkflowResponse {
  executionSummary: string;
  minutesSaved: number;
  followUpTaskTitle: string;
  followUpTaskPriority: TaskItem['priority'];
  followUpTaskDuration: number;
  followUpRationale: string;
}

export interface CommAssistResponse {
  subject: string;
  body: string;
  aiSummary: string;
  suggestedTaskTitle: string;
  suggestedPriority: TaskItem['priority'];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function requestPredictiveSchedule(
  tasks: TaskItem[],
  customers: Customer[]
): Promise<PredictiveScheduleResponse> {
  return postJson<PredictiveScheduleResponse>('/api/ai/predictive-schedule', {
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      status: t.status,
      durationMinutes: t.durationMinutes,
      dueDate: t.dueDate,
      customerName: t.customerName,
    })),
    customers: customers.map((c) => ({
      name: c.name,
      company: c.company,
      tier: c.tier,
      slaHours: c.slaHours,
      status: c.status,
    })),
    currentDate: new Date().toISOString().slice(0, 10),
  });
}

export function requestWorkflowGeneration(params: {
  prompt: string;
  customerName: string;
  customerIndustry: string;
  slaHours: number;
}): Promise<GeneratedWorkflowResponse> {
  return postJson<GeneratedWorkflowResponse>('/api/ai/workflow-generate', params);
}

export function requestWorkflowExecution(params: {
  workflow: Workflow;
  customer: Customer | null;
  recentComms: CommunicationLog[];
}): Promise<ExecutedWorkflowResponse> {
  return postJson<ExecutedWorkflowResponse>('/api/ai/workflow-execute', {
    workflow: {
      name: params.workflow.name,
      trigger: params.workflow.trigger,
      actionSummary: params.workflow.actionSummary,
      aiPromptTemplate: params.workflow.aiPromptTemplate,
    },
    customer: params.customer
      ? {
          name: params.customer.name,
          company: params.customer.company,
          tier: params.customer.tier,
          slaHours: params.customer.slaHours,
          status: params.customer.status,
        }
      : {
          name: params.workflow.customerName,
          company: params.workflow.customerName,
          tier: 'Growth',
          slaHours: 8,
          status: 'active',
        },
    recentComms: params.recentComms.map((c) => ({
      channel: c.channel,
      subject: c.subject,
      body: c.body,
      status: c.status,
    })),
  });
}

export function requestCommAssist(params: {
  mode: 'draft_email' | 'summarize_call' | 'triage_inbound';
  customer: Customer;
  contextText: string;
  tone?: string;
}): Promise<CommAssistResponse> {
  return postJson<CommAssistResponse>('/api/ai/communication-assist', {
    mode: params.mode,
    customer: {
      name: params.customer.name,
      company: params.customer.company,
      tier: params.customer.tier,
      slaHours: params.customer.slaHours,
    },
    contextText: params.contextText,
    tone: params.tone,
  });
}

export interface CustomizedTemplatePayload {
  workflows: WorkflowTemplate['workflows'];
  tasks: WorkflowTemplate['tasks'];
  kickoffEmail: WorkflowTemplate['kickoffEmail'];
}

export function requestWorkloaderCustomization(params: {
  template: WorkflowTemplate;
  company: string;
  industry: string;
  slaHours: number;
  customNotes?: string;
}): Promise<CustomizedTemplatePayload> {
  return postJson<CustomizedTemplatePayload>('/api/ai/workloader-customize', {
    template: {
      name: params.template.name,
      summary: params.template.summary,
      workflows: params.template.workflows,
      tasks: params.template.tasks,
      kickoffEmail: params.template.kickoffEmail,
    },
    company: params.company,
    industry: params.industry,
    slaHours: params.slaHours,
    customNotes: params.customNotes,
  });
}

export interface MeetingAssistResponse {
  agenda: string;
  summary: string;
  actionItems: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
  }>;
}

export function requestMeetingAssist(params: {
  mode: 'generate_agenda' | 'summarize_meeting';
  title: string;
  company: string;
  participants: string[];
  notesOrContext?: string;
}): Promise<MeetingAssistResponse> {
  return postJson<MeetingAssistResponse>('/api/ai/meeting-assist', params);
}

export interface FitnessBiDiligenceResponse {
  aiThesis: string;
  aiRiskVerdict: string;
  recommendedTasks: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
  }>;
}

export interface FitnessBiPortfolioResponse {
  portfolioHeadline: string;
  capitalAllocationInsight: string;
  scenarioProjections: Array<{
    label: string;
    projectedPortfolioEbitda: number;
    blendedIrrPercent: number;
    keyDriver: string;
  }>;
}

export function requestFitnessBiAnalysis(params: {
  mode: 'deal_diligence';
  deal: InvestmentAsset;
}): Promise<FitnessBiDiligenceResponse>;
export function requestFitnessBiAnalysis(params: {
  mode: 'portfolio_forecast';
  portfolio: InvestmentAsset[];
}): Promise<FitnessBiPortfolioResponse>;
export function requestFitnessBiAnalysis(params: {
  mode: 'deal_diligence' | 'portfolio_forecast';
  deal?: InvestmentAsset;
  portfolio?: InvestmentAsset[];
}): Promise<FitnessBiDiligenceResponse | FitnessBiPortfolioResponse> {
  if (params.mode === 'deal_diligence' && params.deal) {
    const d = params.deal;
    return postJson<FitnessBiDiligenceResponse>('/api/ai/fitness-bi-analyze', {
      mode: 'deal_diligence',
      deal: {
        assetName: d.assetName,
        sector: d.sector,
        stage: d.stage,
        location: d.location,
        capitalCommitted: d.capitalCommitted,
        annualRevenue: d.annualRevenue,
        ebitdaMarginPercent: d.ebitdaMarginPercent,
        projectedIrrPercent: d.projectedIrrPercent,
        paybackMonths: d.paybackMonths,
        activeMembers: d.activeMembers,
        monthlyChurnPercent: d.monthlyChurnPercent,
        ltvCacRatio: d.ltvCacRatio,
        notes: d.notes,
      },
    });
  }

  return postJson<FitnessBiPortfolioResponse>('/api/ai/fitness-bi-analyze', {
    mode: 'portfolio_forecast',
    portfolio: (params.portfolio || []).map((d) => ({
      assetName: d.assetName,
      sector: d.sector,
      stage: d.stage,
      location: d.location,
      capitalCommitted: d.capitalCommitted,
      annualRevenue: d.annualRevenue,
      ebitdaMarginPercent: d.ebitdaMarginPercent,
      projectedIrrPercent: d.projectedIrrPercent,
      paybackMonths: d.paybackMonths,
      activeMembers: d.activeMembers,
      monthlyChurnPercent: d.monthlyChurnPercent,
      ltvCacRatio: d.ltvCacRatio,
    })),
  });
}

export interface GnLabVerifyResponse {
  verdict: 'verified' | 'tolerance_warning' | 'failed';
  aiLabReport: string;
  recommendedTasks: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
  }>;
}

export function requestGnLabVerification(params: {
  sampleName: string;
  verificationScope: string;
  exponentNx: number;
  exponentNy: number;
  exponentNz: number;
  semiAxisA: number;
  semiAxisB: number;
  semiAxisC: number;
  colormap: string;
  swatchFinish: string;
  viewAzimuth: number;
  viewElevation: number;
  computedArea: number;
  computedVolume: number;
  maxResidualError: number;
  notes?: string;
}): Promise<GnLabVerifyResponse> {
  return postJson<GnLabVerifyResponse>('/api/ai/gn-lab-verify', params);
}

export interface CompanyProvisionResponse {
  aiPolicySummary: string;
  recommendedSeats: Array<{
    fullName: string;
    workEmail: string;
    department: string;
    seatRole: 'Company Admin' | 'Operations Manager' | 'Account Executive' | 'Lab Metrologist' | 'Analyst';
  }>;
  starterTasks: Array<{
    title: string;
    priority: TaskItem['priority'];
    durationMinutes: number;
  }>;
}

export function requestCompanyProvisioning(params: {
  companyName: string;
  domain: string;
  industry: string;
  seatLimit: number;
  planTier: string;
  slaDefaultHours: number;
  workHoursWindow: string;
  notes?: string;
}): Promise<CompanyProvisionResponse> {
  return postJson<CompanyProvisionResponse>('/api/ai/company-provision', params);
}
