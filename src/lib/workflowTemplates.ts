import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { Customer, WorkflowTemplate } from '../types/os';

export const COMPANY_WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'tpl-customer-onboarding',
    name: 'Enterprise Customer Onboarding',
    category: 'Client Operations',
    summary:
      'Launches automated welcome triage, SLA threshold monitoring, kickoff scheduling, and 7-day executive check-in.',
    estimatedSetupMinutesSaved: 95,
    workflows: [
      {
        name: 'Onboarding Milestone Digest',
        trigger: 'daily_digest',
        actionSummary:
          'Compiles daily onboarding blockers, verifies SLA readiness, and posts morning status brief.',
        aiPromptTemplate:
          'Summarize remaining onboarding checklist tasks for {{company}} against their {{slaHours}}h SLA.',
      },
      {
        name: 'Kickoff Inbound Email Triage',
        trigger: 'inbound_email',
        actionSummary:
          'Detects onboarding stakeholder replies, extracts credential requests, and queues follow-up tasks.',
        aiPromptTemplate:
          'Parse incoming onboarding requirements from {{company}} and draft immediate confirmation reply.',
      },
    ],
    tasks: [
      {
        title: 'Run technical kickoff & SLA alignment call',
        description: 'Confirm escalation contacts, reporting cadence, and automation boundaries.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Provision customer-specific workflow rules & alerts',
        description: 'Activate inbound mail triage and missed-call escalation routing.',
        priority: 'high',
        durationMinutes: 60,
      },
      {
        title: 'Verify live email & phone dialer endpoint test',
        description: 'Send test operational digest and verify dialer contact mapping.',
        priority: 'medium',
        durationMinutes: 30,
      },
      {
        title: 'Day-7 adoption & ROI baseline review',
        description: 'Audit first-week hours saved and adjust predictive scheduling weights.',
        priority: 'low',
        durationMinutes: 30,
      },
    ],
    kickoffEmail: {
      subject: 'Welcome to Outlook OS: Operational Kickoff & SLA Schedule',
      body: 'Hello team,\n\nWe have initialized your dedicated workflow automation workspace and SLA monitoring schedule. Our operations lead will connect on our kickoff call to finalize your escalation rules and daily digest cadence.\n\nBest regards,\nOperations Desk',
      aiSummary: 'Automated onboarding kickoff email queued upon Workloader activation.',
    },
  },
  {
    id: 'tpl-sla-escalation',
    name: 'Urgent SLA Escalation & Recovery',
    category: 'Support & Incident',
    summary:
      'Activates missed-call hotline escalation, rapid callback blocking, root-cause documentation, and recovery sign-off.',
    estimatedSetupMinutesSaved: 75,
    workflows: [
      {
        name: 'Hotline Missed Call Escalation',
        trigger: 'missed_call',
        actionSummary:
          'Converts missed customer hotline calls into urgent 30m callback slots and logs incident brief.',
        aiPromptTemplate:
          'Flag missed call from {{company}} as urgent SLA risk and schedule immediate callback.',
      },
      {
        name: 'SLA Breach Early Warning',
        trigger: 'sla_threshold',
        actionSummary:
          'Monitors open threads approaching 75% of SLA window and escalates to operations lead.',
        aiPromptTemplate:
          'Draft proactive SLA status update for {{company}} before threshold breach.',
      },
    ],
    tasks: [
      {
        title: 'Place immediate SLA recovery call to stakeholder',
        description: 'Acknowledge incident, confirm mitigation owner, and establish hourly update cadence.',
        priority: 'urgent',
        durationMinutes: 30,
      },
      {
        title: 'Audit communication logs & isolate root cause',
        description: 'Review recent inbound emails and telemetry logs for bottleneck verification.',
        priority: 'urgent',
        durationMinutes: 45,
      },
      {
        title: 'Deliver written RCA & preventive rule update',
        description: 'Send executive root-cause brief and confirm updated automation guardrails.',
        priority: 'high',
        durationMinutes: 30,
      },
    ],
    kickoffEmail: {
      subject: 'Priority SLA Recovery Plan Initiated',
      body: 'Hi team,\n\nWe have activated our priority SLA recovery workflow for your account. An executive callback slot and root-cause review are scheduled today, and we will keep you updated until full resolution.\n\nBest regards,\nOperations Desk',
      aiSummary: 'Proactive SLA recovery notice logged for immediate incident response.',
    },
  },
  {
    id: 'tpl-supply-chain',
    name: 'Logistics & Manifest Exception Ops',
    category: 'Supply Chain',
    summary:
      'Automates freight delay email parsing, carrier phone follow-up tasks, and daily port dwell tracking.',
    estimatedSetupMinutesSaved: 85,
    workflows: [
      {
        name: 'Carrier Delay Email Parser',
        trigger: 'inbound_email',
        actionSummary:
          'Extracts bill-of-lading IDs and delay hours from carrier emails and opens mitigation tasks.',
        aiPromptTemplate:
          'Extract shipment ID, port location, and revised ETA for {{company}}.',
      },
      {
        name: 'Daily Customs & Dwell Summary',
        trigger: 'daily_digest',
        actionSummary:
          'Consolidates open customs holds into a morning executive briefing.',
        aiPromptTemplate:
          'Summarize held shipments and priority carrier callbacks for {{company}}.',
      },
    ],
    tasks: [
      {
        title: 'Confirm revised port clearance window with carrier',
        description: 'Dial primary freight desk and log revised berth ETA.',
        priority: 'high',
        durationMinutes: 30,
      },
      {
        title: 'Re-route priority manifest batch & update SLA ETA',
        description: 'Adjust downstream warehouse dock schedule for delayed containers.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Dispatch end-of-day manifest status brief',
        description: 'Send consolidated clearance confirmation email to client logistics VP.',
        priority: 'medium',
        durationMinutes: 15,
      },
    ],
    kickoffEmail: {
      subject: 'Automated Manifest Exception & Carrier Tracking Active',
      body: 'Hello,\n\nYour logistics exception workflow is now live. Incoming carrier delay notices are automatically triaged and scheduled into our daily dispatch queue.\n\nBest regards,\nOperations Desk',
      aiSummary: 'Logistics workflow activation summary sent to customer logistics desk.',
    },
  },
  {
    id: 'tpl-inbound-revenue',
    name: 'Inbound Sales & Dialer Cadence',
    category: 'Revenue Operations',
    summary:
      'Routes inbound prospect emails, blocks discovery phone calls, and schedules proposal follow-ups.',
    estimatedSetupMinutesSaved: 65,
    workflows: [
      {
        name: 'Inbound Lead Fast-Response',
        trigger: 'inbound_email',
        actionSummary:
          'Drafts tailored discovery reply within SLA and schedules same-day intro call.',
        aiPromptTemplate:
          'Qualify inbound request from {{company}} and propose two discovery call times.',
      },
      {
        name: 'Unanswered Prospect Callback',
        trigger: 'missed_call',
        actionSummary:
          'Logs missed prospect call and queues next-morning follow-up dialer block.',
        aiPromptTemplate:
          'Create concise voicemail follow-up email and callback block for {{company}}.',
      },
    ],
    tasks: [
      {
        title: 'Conduct discovery & workflow scoping call',
        description: 'Map customer manual bottlenecks and quantify automation ROI targets.',
        priority: 'high',
        durationMinutes: 30,
      },
      {
        title: 'Draft customized business OS proposal & SLA matrix',
        description: 'Prepare tier pricing, expected hours saved, and rollout timeline.',
        priority: 'medium',
        durationMinutes: 60,
      },
      {
        title: 'Send proposal follow-up & confirm decision date',
        description: 'Log outbound email via Outlook OS composer and set reminder.',
        priority: 'medium',
        durationMinutes: 15,
      },
    ],
    kickoffEmail: {
      subject: 'Next Steps: Custom Workflow Blueprint & Discovery Call',
      body: 'Hi there,\n\nThank you for connecting with us. We have prepared an initial workflow automation scope tailored to your team and look forward to reviewing it on our discovery call.\n\nBest regards,\nRevenue Operations',
      aiSummary: 'Inbound revenue cadence initialized with discovery outreach.',
    },
  },
  {
    id: 'tpl-qbr-cycle',
    name: 'Quarterly Business Review (QBR) Cycle',
    category: 'Account Management',
    summary:
      'Coordinates executive metrics export, QBR deck preparation, scheduling outreach, and renewal action items.',
    estimatedSetupMinutesSaved: 70,
    workflows: [
      {
        name: 'QBR Metrics Aggregation',
        trigger: 'manual',
        actionSummary:
          'Gathers 90-day workflow run counts, hours saved, and SLA compliance stats.',
        aiPromptTemplate:
          'Compile executive ROI highlights and expansion opportunities for {{company}}.',
      },
      {
        name: 'Executive Follow-Up Tracker',
        trigger: 'inbound_email',
        actionSummary:
          'Captures QBR action items from executive email replies into prioritized tasks.',
        aiPromptTemplate:
          'Extract executive commitments from {{company}} QBR thread.',
      },
    ],
    tasks: [
      {
        title: 'Export 90-day workflow ROI & SLA compliance metrics',
        description: 'Verify total hours saved and call response latency benchmarks.',
        priority: 'medium',
        durationMinutes: 45,
      },
      {
        title: 'Host Executive QBR presentation & renewal review',
        description: 'Walk through Q4 operational wins and propose Q1 automation expansion.',
        priority: 'high',
        durationMinutes: 60,
      },
      {
        title: 'Distribute QBR summary & Q1 roadmap tasks',
        description: 'Send signed-off notes via Mail Composer and schedule follow-up checkpoints.',
        priority: 'medium',
        durationMinutes: 30,
      },
    ],
    kickoffEmail: {
      subject: 'Executive QBR Agenda & Operational Performance Summary',
      body: 'Hello,\n\nAhead of our upcoming Quarterly Business Review, we have compiled your workflow automation ROI metrics and proposed expansion workflows for next quarter.\n\nBest regards,\nAccount Operations',
      aiSummary: 'QBR preparation outreach logged for executive stakeholder.',
    },
  },
  {
    id: 'tpl-finance-compliance',
    name: 'Daily Finance & Compliance Audit',
    category: 'Finance & Risk',
    summary:
      'Automates morning ledger reconciliation digests, exception review tasks, and audit sign-off logs.',
    estimatedSetupMinutesSaved: 80,
    workflows: [
      {
        name: 'Morning Ledger Reconciliation Digest',
        trigger: 'daily_digest',
        actionSummary:
          'Flags unmatched invoices or KYC exceptions before 09:00 market open.',
        aiPromptTemplate:
          'List open compliance or billing discrepancies for {{company}} requiring controller sign-off.',
      },
      {
        name: 'Audit Exception Escalation',
        trigger: 'sla_threshold',
        actionSummary:
          'Escalates unverified compliance items older than SLA threshold.',
        aiPromptTemplate:
          'Generate audit escalation task and controller notification for {{company}}.',
      },
    ],
    tasks: [
      {
        title: 'Reconcile overnight billing & KYC exception queue',
        description: 'Verify flagged records and clear pending compliance holds.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Call finance controller on variance items',
        description: 'Confirm authorization codes via integrated dialer and log outcome.',
        priority: 'medium',
        durationMinutes: 15,
      },
      {
        title: 'Archive daily compliance sign-off report',
        description: 'Send audit completion confirmation to client finance director.',
        priority: 'low',
        durationMinutes: 15,
      },
    ],
    kickoffEmail: {
      subject: 'Daily Finance & Compliance Workflow Schedule Active',
      body: 'Hello,\n\nYour daily reconciliation and compliance audit workflow has been initialized. Morning exception summaries will route directly into your review queue prior to 09:00.\n\nBest regards,\nFinance Operations',
      aiSummary: 'Compliance audit cycle initialized and confirmation logged.',
    },
  },
  {
    id: 'tpl-fitness-acquisition',
    name: 'Fitness Capital Acquisition & Diligence',
    category: 'Fitness Capital BI',
    summary:
      'Standardizes gym/studio unit-economics underwriting, member churn audit, IC memo prep, and operator diligence calls.',
    estimatedSetupMinutesSaved: 110,
    workflows: [
      {
        name: 'Member Cohort & Churn Audit',
        trigger: 'inbound_email',
        actionSummary:
          'Parses operator POS exports and flags monthly churn spikes or LTV/CAC compression.',
        aiPromptTemplate:
          'Audit trailing 12-month member retention, ARPU, and EBITDA margin for {{company}}.',
      },
      {
        name: 'Weekly IC Capital Pipeline Digest',
        trigger: 'daily_digest',
        actionSummary:
          'Summarizes open fitness investment diligence milestones and payback variance.',
        aiPromptTemplate:
          'Compile IC diligence readiness brief for {{company}} within {{slaHours}}h.',
      },
    ],
    tasks: [
      {
        title: 'Underwrite 24-month club EBITDA & payback model',
        description: 'Validate rent-to-revenue ratio, trainer payroll %, and maintenance capex reserve.',
        priority: 'urgent',
        durationMinutes: 60,
      },
      {
        title: 'Host Investment Committee & operator diligence call',
        description: 'Review member cohort churn, CAC payback, and local competitive density.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Verify commercial lease assignment & equipment lien search',
        description: 'Confirm landlord consent terms and collateral filings ahead of IC vote.',
        priority: 'medium',
        durationMinutes: 45,
      },
    ],
    kickoffEmail: {
      subject: 'Fitness Capital Investment Diligence Checklist Initiated',
      body: 'Hello team,\n\nWe have opened our structured diligence workflow for your fitness platform. Please share trailing 12-month club-level P&Ls and member retention cohorts ahead of our Investment Committee review.\n\nBest regards,\nFitness Capital BI Desk',
      aiSummary: 'Fitness acquisition diligence request sent to operator team.',
    },
  },
  {
    id: 'tpl-fitness-capex-buildout',
    name: 'Studio Capex & Pre-Sale Launch Ops',
    category: 'Fitness Capital BI',
    summary:
      'Coordinates studio buildout draw schedules, founding-member pre-sale velocity tracking, and opening breakeven alerts.',
    estimatedSetupMinutesSaved: 90,
    workflows: [
      {
        name: 'Pre-Sale Membership Velocity Tracker',
        trigger: 'daily_digest',
        actionSummary:
          'Tracks founding member signups against opening breakeven target and CAC ceiling.',
        aiPromptTemplate:
          'Evaluate founding-member run-rate and studio launch capex variance for {{company}}.',
      },
      {
        name: 'Capex Draw & Permitting Escalation',
        trigger: 'sla_threshold',
        actionSummary:
          'Alerts investment lead when GC draw requests or buildout inspections slip schedule.',
        aiPromptTemplate:
          'Flag buildout milestone delay risk and contractor follow-up for {{company}}.',
      },
    ],
    tasks: [
      {
        title: 'Approve Tier-1 studio buildout capex draw tranche',
        description: 'Reconcile contractor invoices against HVAC, flooring, and equipment budget.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Audit founding-member CAC & opening waitlist conversion',
        description: 'Verify pre-sale velocity reaches >= 65% breakeven capacity prior to soft open.',
        priority: 'high',
        durationMinutes: 30,
      },
      {
        title: 'Schedule soft-open unit economics readiness review',
        description: 'Confirm instructor utilization schedule and POS billing integration.',
        priority: 'medium',
        durationMinutes: 30,
      },
    ],
    kickoffEmail: {
      subject: 'Studio Capex Draw & Pre-Sale Launch Operations Live',
      body: 'Hi team,\n\nYour studio capex milestone tracker and founding-member pre-sale intelligence workflow are now active. Weekly draw approvals and CAC velocity alerts will route automatically.\n\nBest regards,\nFitness Capital BI Desk',
      aiSummary: 'Studio buildout capex and pre-sale tracking workflow launched.',
    },
  },
  {
    id: 'tpl-gn-lab-verification',
    name: 'Supertech Gn LAB Geometry & Swatch QA',
    category: 'Supertech Gn LAB',
    summary:
      'Automates Mother Gn nD geometry verification intake, parula/turbo/jet colormap calibration, swatch delta-E sign-off, and metrology certificate delivery.',
    estimatedSetupMinutesSaved: 95,
    workflows: [
      {
        name: 'Mother Gn Boundary Residual Triage',
        trigger: 'inbound_email',
        actionSummary:
          'Parses incoming specimen CAD/MATLAB parameters (nx, ny, nz) and runs Mother Gn residual tolerance checks.',
        aiPromptTemplate:
          'Verify incoming Supertech Gn specimen specs for {{company}} against |x/a|^nx + |y/b|^ny = 1 and Th6 A(6)=23.131455.',
      },
      {
        name: 'Daily Metrology Certificate Digest',
        trigger: 'daily_digest',
        actionSummary:
          'Consolidates pending paint swatch ΔE approvals and isometric superellipsoid QA blocks.',
        aiPromptTemplate:
          'Summarize open Supertech Gn LAB verification certificates for {{company}} within {{slaHours}}h SLA.',
      },
    ],
    tasks: [
      {
        title: 'Verify 3D Superellipsoid isometric mesh & parula LUT',
        description: 'Validate view(35, 22) curvature continuity and 0.0–1.0 colormap scale.',
        priority: 'high',
        durationMinutes: 45,
      },
      {
        title: 'Calibrate paint swatch ΔE reflectance (emerald, gold, sapphire, cyan)',
        description: 'Cross-check surface finish batches against Supertech Gn LAB swatch tolerances.',
        priority: 'high',
        durationMinutes: 30,
      },
      {
        title: 'Issue signed Mother Gn Th6 & S28 verification certificate',
        description: 'Archive certified residual metrics and dispatch sign-off via Mail Composer.',
        priority: 'medium',
        durationMinutes: 20,
      },
    ],
    kickoffEmail: {
      subject: 'Supertech Gn LAB Verification Service Workflow Active',
      body: 'Hello team,\n\nYour Supertech Gn LAB metrology verification workflow is now initialized. Incoming nD geometry specimens, colormap specifications, and paint swatch calibration logs will be verified automatically.\n\nBest regards,\nSupertech Gn LAB Desk',
      aiSummary: 'Supertech Gn LAB verification service initialized for client.',
    },
  },
];

export interface LaunchWorkloaderParams {
  ownerId: string;
  template: WorkflowTemplate;
  existingCustomer: Customer | null;
  newCustomer?: {
    name: string;
    company: string;
    email: string;
    phone: string;
    tier: Customer['tier'];
    industry: string;
    slaHours: number;
    monthlyValue: number;
  };
  includeKickoffEmail: boolean;
}

export async function launchWorkloaderOperation(params: LaunchWorkloaderParams): Promise<{
  customerName: string;
  workflowsCreated: number;
  tasksCreated: number;
}> {
  const { ownerId, template, existingCustomer, newCustomer, includeKickoffEmail } = params;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  let targetCustomerId = existingCustomer?.id || '';
  let targetCompany = existingCustomer?.company || '';
  let targetEmail = existingCustomer?.email || '';
  let targetSla = existingCustomer?.slaHours || 4;

  if (!existingCustomer && newCustomer) {
    const custRef = doc(collection(db, 'customers'));
    targetCustomerId = custRef.id;
    targetCompany = newCustomer.company.slice(0, 120);
    targetEmail = newCustomer.email.slice(0, 160);
    targetSla = Math.min(720, Math.max(1, newCustomer.slaHours || 4));

    batch.set(custRef, {
      ownerId,
      name: newCustomer.name.slice(0, 120),
      company: targetCompany,
      email: targetEmail,
      phone: newCustomer.phone.slice(0, 40),
      tier: newCustomer.tier,
      industry: newCustomer.industry.slice(0, 80) || 'Operations',
      status: 'active',
      slaHours: targetSla,
      monthlyValue: Math.max(0, newCustomer.monthlyValue || 0),
      avatarUrl: '',
      notes: `Initialized via Workloader template: ${template.name}`,
      createdAt: now,
      updatedAt: now,
    });
  }

  let primaryWorkflowId = '';
  for (const wf of template.workflows) {
    const wfRef = doc(collection(db, 'workflows'));
    if (!primaryWorkflowId) primaryWorkflowId = wfRef.id;

    const hydratedPrompt = wf.aiPromptTemplate
      .replace(/\{\{company\}\}/g, targetCompany)
      .replace(/\{\{slaHours\}\}/g, String(targetSla));

    batch.set(wfRef, {
      ownerId,
      customerId: targetCustomerId,
      customerName: targetCompany,
      name: `${targetCompany}: ${wf.name}`.slice(0, 140),
      trigger: wf.trigger,
      actionSummary: wf.actionSummary.slice(0, 400),
      status: 'active',
      runsCount: 1,
      timeSavedMinutes: Math.round(
        (template.estimatedSetupMinutesSaved || 60) / Math.max(1, template.workflows.length)
      ),
      lastRunLabel: 'Workloader initialized',
      aiPromptTemplate: hydratedPrompt.slice(0, 1000),
      createdAt: now,
      updatedAt: now,
    });
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const t of template.tasks) {
    const taskRef = doc(collection(db, 'tasks'));
    batch.set(taskRef, {
      ownerId,
      customerId: targetCustomerId,
      customerName: targetCompany,
      title: t.title.slice(0, 180),
      description: t.description.slice(0, 1500),
      priority: t.priority,
      status: 'todo',
      dueDate: today,
      scheduledStart: '',
      durationMinutes: Math.min(480, Math.max(5, t.durationMinutes || 30)),
      aiConfidence: 0,
      aiRationale: '',
      workflowId: primaryWorkflowId,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (includeKickoffEmail && targetEmail) {
    const commRef = doc(collection(db, 'communications'));
    batch.set(commRef, {
      ownerId,
      customerId: targetCustomerId,
      customerName: targetCompany,
      channel: 'email',
      direction: 'outbound',
      contactAddress: targetEmail,
      subject: `${template.kickoffEmail.subject} — ${targetCompany}`.slice(0, 200),
      body: template.kickoffEmail.body.slice(0, 4000),
      callDurationSeconds: 0,
      callOutcome: 'sent',
      aiSummary: template.kickoffEmail.aiSummary.slice(0, 600),
      status: 'handled',
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workloader_batch');
  }

  return {
    customerName: targetCompany,
    workflowsCreated: template.workflows.length,
    tasksCreated: template.tasks.length,
  };
}
