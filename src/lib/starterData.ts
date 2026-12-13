import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const ASSET_PATHS = {
  heroWorkspace: '/src/assets/images/hero_meridian_workspace_1797148614633.jpg',
  userAvatar: '/src/assets/images/avatar_alex_mercer_1797148613744.jpg',
  claireAvatar: '/src/assets/images/avatar_claire_vance_1797148611591.jpg',
  marcusAvatar: '/src/assets/images/avatar_marcus_chen_1797148612210.jpg',
  elenaAvatar: '/src/assets/images/avatar_elena_rostova_1797148613016.jpg',
};

export async function seedSampleWorkspace(ownerId: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const cust1Ref = doc(collection(db, 'customers'));
  const cust2Ref = doc(collection(db, 'customers'));
  const cust3Ref = doc(collection(db, 'customers'));

  batch.set(cust1Ref, {
    ownerId,
    name: 'Claire Vance',
    company: 'Northstar Logistics',
    email: 'claire.vance@northstarlog.io',
    phone: '+1 (415) 890-3412',
    tier: 'Enterprise',
    industry: 'Supply Chain',
    status: 'active',
    slaHours: 4,
    monthlyValue: 18500,
    avatarUrl: ASSET_PATHS.claireAvatar,
    notes: 'Requires automated customs exception alerts and bi-weekly executive QBR scheduling.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(cust2Ref, {
    ownerId,
    name: 'Marcus Chen',
    company: 'Kestrel Robotics',
    email: 'm.chen@kestrelrobotics.com',
    phone: '+1 (650) 412-9981',
    tier: 'Strategic',
    industry: 'Industrial Hardware',
    status: 'at_risk',
    slaHours: 2,
    monthlyValue: 24000,
    avatarUrl: ASSET_PATHS.marcusAvatar,
    notes: 'Priority escalation path active for firmware rollout tickets and inbound support calls.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(cust3Ref, {
    ownerId,
    name: 'Elena Rostova',
    company: 'Vespera Capital',
    email: 'erostova@vesperacap.com',
    phone: '+1 (212) 604-7720',
    tier: 'Growth',
    industry: 'Financial Services',
    status: 'onboarding',
    slaHours: 8,
    monthlyValue: 9200,
    avatarUrl: ASSET_PATHS.elenaAvatar,
    notes: 'Onboarding automated compliance digest and daily portfolio reconciliation tasks.',
    createdAt: now,
    updatedAt: now,
  });

  const wf1Ref = doc(collection(db, 'workflows'));
  const wf2Ref = doc(collection(db, 'workflows'));
  const wf3Ref = doc(collection(db, 'workflows'));

  batch.set(wf1Ref, {
    ownerId,
    customerId: cust1Ref.id,
    customerName: 'Northstar Logistics',
    name: 'Customs Exception Email Triage',
    trigger: 'inbound_email',
    actionSummary: 'Parses freight delay emails, drafts carrier response, and schedules SLA mitigation task.',
    status: 'active',
    runsCount: 42,
    timeSavedMinutes: 630,
    lastRunLabel: 'Today, 08:40',
    aiPromptTemplate: 'Identify shipment ID, port delay hours, and draft immediate SLA update for Claire Vance.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(wf2Ref, {
    ownerId,
    customerId: cust2Ref.id,
    customerName: 'Kestrel Robotics',
    name: 'Missed Call Escalation Protocol',
    trigger: 'missed_call',
    actionSummary: 'Logs unanswered hotline calls, creates urgent callback block, and dispatches confirmation email.',
    status: 'active',
    runsCount: 19,
    timeSavedMinutes: 285,
    lastRunLabel: 'Yesterday, 16:15',
    aiPromptTemplate: 'Summarize missed call urgency against 2h Strategic SLA and slot next available callback window.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(wf3Ref, {
    ownerId,
    customerId: cust3Ref.id,
    customerName: 'Vespera Capital',
    name: 'Morning Portfolio Compliance Digest',
    trigger: 'daily_digest',
    actionSummary: 'Compiles pending onboarding KYC tasks and queues daily client status summary.',
    status: 'active',
    runsCount: 14,
    timeSavedMinutes: 210,
    lastRunLabel: 'Today, 07:30',
    aiPromptTemplate: 'Consolidate open onboarding blockers and draft executive morning readiness note.',
    createdAt: now,
    updatedAt: now,
  });

  const task1Ref = doc(collection(db, 'tasks'));
  const task2Ref = doc(collection(db, 'tasks'));
  const task3Ref = doc(collection(db, 'tasks'));
  const task4Ref = doc(collection(db, 'tasks'));

  batch.set(task1Ref, {
    ownerId,
    customerId: cust2Ref.id,
    customerName: 'Kestrel Robotics',
    title: 'Resolve firmware telemetry drop & call Marcus Chen',
    description: 'Review overnight node packet loss and deliver root-cause brief before 2h SLA cutoff.',
    priority: 'urgent',
    status: 'scheduled',
    dueDate: '2026-12-13',
    scheduledStart: '09:00',
    durationMinutes: 45,
    aiConfidence: 96,
    aiRationale: 'Prioritized first due to 2h Strategic SLA and at-risk account status.',
    workflowId: wf2Ref.id,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(task2Ref, {
    ownerId,
    customerId: cust1Ref.id,
    customerName: 'Northstar Logistics',
    title: 'Approve Q4 automated carrier routing rules',
    description: 'Validate updated port dwell thresholds in Northstar customized workflow.',
    priority: 'high',
    status: 'scheduled',
    dueDate: '2026-12-13',
    scheduledStart: '10:30',
    durationMinutes: 60,
    aiConfidence: 91,
    aiRationale: 'Grouped into morning deep-work window after urgent escalation call.',
    workflowId: wf1Ref.id,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(task3Ref, {
    ownerId,
    customerId: cust3Ref.id,
    customerName: 'Vespera Capital',
    title: 'Finalize SOC-2 audit data export pipeline',
    description: 'Complete onboarding checklist item #4 and send confirmation email to Elena Rostova.',
    priority: 'medium',
    status: 'todo',
    dueDate: '2026-12-14',
    scheduledStart: '',
    durationMinutes: 45,
    aiConfidence: 0,
    aiRationale: '',
    workflowId: wf3Ref.id,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(task4Ref, {
    ownerId,
    customerId: cust1Ref.id,
    customerName: 'Northstar Logistics',
    title: 'Prepare December SLA performance review deck',
    description: 'Export weekly automation hours saved and call response latency metrics.',
    priority: 'low',
    status: 'completed',
    dueDate: '2026-12-12',
    scheduledStart: '14:00',
    durationMinutes: 30,
    aiConfidence: 94,
    aiRationale: 'Completed ahead of schedule during afternoon reporting block.',
    workflowId: wf1Ref.id,
    createdAt: now,
    updatedAt: now,
  });

  const comm1Ref = doc(collection(db, 'communications'));
  const comm2Ref = doc(collection(db, 'communications'));
  const comm3Ref = doc(collection(db, 'communications'));

  batch.set(comm1Ref, {
    ownerId,
    customerId: cust2Ref.id,
    customerName: 'Kestrel Robotics',
    channel: 'phone',
    direction: 'inbound',
    contactAddress: '+1 (650) 412-9981',
    subject: 'Urgent telemetry alert on Assembly Line B',
    body: 'Marcus called reporting intermittent sensor latency after firmware 4.2 push. Requested callback with engineering summary before 10:00 AM.',
    callDurationSeconds: 264,
    callOutcome: 'scheduled_callback',
    aiSummary: 'Inbound escalation from Kestrel Robotics; callback scheduled in 09:00 block.',
    status: 'follow_up_needed',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(comm2Ref, {
    ownerId,
    customerId: cust1Ref.id,
    customerName: 'Northstar Logistics',
    channel: 'email',
    direction: 'inbound',
    contactAddress: 'claire.vance@northstarlog.io',
    subject: 'Re: Rotterdam Hub Automated Manifest Sync',
    body: 'Hi team, the new manifest workflow cut our manual exception sorting by half this week. Can we expand the rule to cover Hamburg inbound manifests starting Monday?',
    callDurationSeconds: 0,
    callOutcome: 'received',
    aiSummary: 'Positive automation feedback + expansion request for Hamburg manifest rules.',
    status: 'unread',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(comm3Ref, {
    ownerId,
    customerId: cust3Ref.id,
    customerName: 'Vespera Capital',
    channel: 'email',
    direction: 'outbound',
    contactAddress: 'erostova@vesperacap.com',
    subject: 'Onboarding Checkpoint: Automated Compliance Digest Live',
    body: 'Hi Elena, your daily portfolio compliance digest workflow is now active. All KYC verification logs will route directly into your morning briefing.',
    callDurationSeconds: 0,
    callOutcome: 'sent',
    aiSummary: 'Outbound confirmation sent regarding Vespera onboarding automation milestone.',
    status: 'handled',
    createdAt: now,
    updatedAt: now,
  });

  const meetRef = doc(collection(db, 'meetings'));
  batch.set(meetRef, {
    ownerId,
    customerId: cust1Ref.id,
    customerName: 'Northstar Logistics',
    title: 'Northstar Automation & SLA Alignment Sync',
    scheduledDate: new Date().toISOString().slice(0, 10),
    startTime: '14:00',
    durationMinutes: 30,
    roomCode: 'OUT-NSL-402',
    participants: ['Operations Lead', 'Claire Vance', 'Freight Dispatch Lead'],
    agenda: '1. Review Rotterdam manifest automation savings\n2. Confirm Hamburg expansion rollout\n3. Align Q1 SLA targets',
    notes: '',
    aiSummary: '',
    status: 'scheduled',
    createdAt: now,
    updatedAt: now,
  });

  const inv1Ref = doc(collection(db, 'investments'));
  const inv2Ref = doc(collection(db, 'investments'));

  batch.set(inv1Ref, {
    ownerId,
    assetName: 'Apex Athletic Flagship',
    sector: 'Multi-Site Gym',
    stage: 'deployed',
    location: 'Austin, TX (4 Clubs)',
    capitalCommitted: 3800000,
    annualRevenue: 6400000,
    ebitdaMarginPercent: 27.5,
    projectedIrrPercent: 24.8,
    paybackMonths: 26,
    activeMembers: 4250,
    monthlyChurnPercent: 2.6,
    ltvCacRatio: 4.8,
    aiThesis:
      'High-density multi-site operator generating $1,505/member annual yield with strong 27.5% club-level EBITDA margin and disciplined 26-month capex payback.',
    aiRiskVerdict: 'Low underwriting risk; monitor lease escalations on Q3 Domain club expansion.',
    notes: 'Q4 member retention reached 97.4% following cold-plunge recovery suite addition.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(inv2Ref, {
    ownerId,
    assetName: 'Kinetix Recovery & Longevity Labs',
    sector: 'Recovery & Longevity',
    stage: 'diligence',
    location: 'Miami & Tampa, FL',
    capitalCommitted: 1650000,
    annualRevenue: 2350000,
    ebitdaMarginPercent: 31.0,
    projectedIrrPercent: 28.4,
    paybackMonths: 27,
    activeMembers: 1180,
    monthlyChurnPercent: 2.2,
    ltvCacRatio: 5.4,
    aiThesis:
      'Premium longevity membership model combining contrast therapy, hyperbaric oxygen, and DEXA diagnostics with high recurring ARPU and 31% EBITDA margin.',
    aiRiskVerdict: 'Moderate regulatory & clinical staffing risk during multi-city expansion.',
    notes: 'IC technical walkthrough scheduled with medical director and Florida commercial broker.',
    createdAt: now,
    updatedAt: now,
  });

  const ver1Ref = doc(collection(db, 'verifications'));
  batch.set(ver1Ref, {
    ownerId,
    certificateCode: 'GNL-2026',
    sampleName: '3D Superellipsoid Reference — n=2',
    verificationScope: '3D Superellipsoid',
    exponentNx: 2,
    exponentNy: 2,
    exponentNz: 2,
    semiAxisA: 1.4,
    semiAxisB: 1.15,
    semiAxisC: 0.95,
    colormap: 'parula',
    swatchFinish: 'sapphire',
    viewAzimuth: 35,
    viewElevation: 22,
    computedArea: 5.057964,
    computedVolume: 6.406755,
    maxResidualError: 0,
    verdict: 'verified',
    aiLabReport:
      'Verified 3D Superellipsoid (nx=2, ny=2, nz=2) against Mother Gn integral bounds with zero boundary residual error under parula view(35, 22) and sapphire finish calibration.',
    notes: 'Baseline MATLAB-style isometric mesh verification plate.',
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'users', ownerId), {
    seeded: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}

export async function seedFitnessCapitalPortfolio(ownerId: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const deals = [
    {
      assetName: 'Apex Athletic Flagship',
      sector: 'Multi-Site Gym',
      stage: 'deployed',
      location: 'Austin, TX (4 Clubs)',
      capitalCommitted: 3800000,
      annualRevenue: 6400000,
      ebitdaMarginPercent: 27.5,
      projectedIrrPercent: 24.8,
      paybackMonths: 26,
      activeMembers: 4250,
      monthlyChurnPercent: 2.6,
      ltvCacRatio: 4.8,
      aiThesis:
        'High-density multi-site operator generating $1,505/member annual yield with strong 27.5% club-level EBITDA margin and disciplined 26-month capex payback.',
      aiRiskVerdict: 'Low underwriting risk; monitor lease escalations on Q3 Domain club expansion.',
      notes: 'Q4 member retention reached 97.4% following cold-plunge recovery suite addition.',
    },
    {
      assetName: 'Kinetix Recovery & Longevity Labs',
      sector: 'Recovery & Longevity',
      stage: 'diligence',
      location: 'Miami & Tampa, FL',
      capitalCommitted: 1650000,
      annualRevenue: 2350000,
      ebitdaMarginPercent: 31.0,
      projectedIrrPercent: 28.4,
      paybackMonths: 27,
      activeMembers: 1180,
      monthlyChurnPercent: 2.2,
      ltvCacRatio: 5.4,
      aiThesis:
        'Premium longevity membership model combining contrast therapy, hyperbaric oxygen, and DEXA diagnostics with high recurring ARPU and 31% EBITDA margin.',
      aiRiskVerdict: 'Moderate regulatory & clinical staffing risk during multi-city expansion.',
      notes: 'IC technical walkthrough scheduled with medical director and Florida commercial broker.',
    },
    {
      assetName: 'Forma Reformer Studio Group',
      sector: 'Boutique Studio',
      stage: 'approved',
      location: 'Chicago & Denver (6 Studios)',
      capitalCommitted: 2100000,
      annualRevenue: 3900000,
      ebitdaMarginPercent: 24.0,
      projectedIrrPercent: 21.9,
      paybackMonths: 27,
      activeMembers: 2650,
      monthlyChurnPercent: 3.4,
      ltvCacRatio: 3.9,
      aiThesis:
        'High-utilization Pilates reformer portfolio averaging 84% class fill rate across urban neighborhoods with rapid 90-day studio ramp to cash-flow breakeven.',
      aiRiskVerdict: 'Instructor wage inflation and studio buildout permitting timeline risk.',
      notes: 'Approved at $2.1M senior preferred tranche; Denver Cherry Creek lease signed.',
    },
    {
      assetName: 'StrideOS Connected Telemetry',
      sector: 'Connected Fitness Tech',
      stage: 'pipeline',
      location: 'San Francisco, CA',
      capitalCommitted: 1200000,
      annualRevenue: 1950000,
      ebitdaMarginPercent: 18.5,
      projectedIrrPercent: 31.5,
      paybackMonths: 39,
      activeMembers: 18400,
      monthlyChurnPercent: 1.8,
      ltvCacRatio: 6.2,
      aiThesis:
        'B2B2C biometric coaching & retention SaaS deployed across 140 commercial gyms, driving measurable 22% churn reduction for partner operators.',
      aiRiskVerdict: 'Longer 39-month cash payback offset by 6.2x LTV/CAC and enterprise SaaS retention.',
      notes: 'Evaluating Series A co-investment alongside two multi-site gym portfolio operators.',
    },
  ];

  for (const deal of deals) {
    const ref = doc(collection(db, 'investments'));
    batch.set(ref, {
      ownerId,
      ...deal,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_fitness_portfolio');
  }
}

export async function seedGnLabBenchmarks(ownerId: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const records = [
    {
      certificateCode: 'GNL-2001',
      sampleName: '3D Superellipsoid Reference — n=2',
      verificationScope: '3D Superellipsoid',
      exponentNx: 2,
      exponentNy: 2,
      exponentNz: 2,
      semiAxisA: 1.4,
      semiAxisB: 1.15,
      semiAxisC: 0.95,
      colormap: 'parula',
      swatchFinish: 'sapphire',
      viewAzimuth: 35,
      viewElevation: 22,
      computedArea: 5.057964,
      computedVolume: 6.406755,
      maxResidualError: 0,
      verdict: 'verified',
      aiLabReport:
        'Verified 3D Superellipsoid (n=2) under MATLAB parula colormap and view(35, 22); boundary residual converged to 0.00e+0.',
      notes: 'Canonical isometric superellipsoid benchmark matching Supertech Gn LAB reference plate.',
    },
    {
      certificateCode: 'GNL-6006',
      sampleName: 'Mother Gn Th6 Benchmark — n=6',
      verificationScope: 'Mother Gn Theorem',
      exponentNx: 6,
      exponentNy: 6,
      exponentNz: 6,
      semiAxisA: 2.45,
      semiAxisB: 2.45,
      semiAxisC: 1.6,
      colormap: 'parula',
      swatchFinish: 'cyan',
      viewAzimuth: 35,
      viewElevation: 22,
      computedArea: 23.138654,
      computedVolume: 36.26142,
      maxResidualError: 0,
      verdict: 'verified',
      aiLabReport:
        'Th6 A(6) integral verified within 0.03% of 23.131455 theorem target; S28 = 22/28 symmetry parity confirmed.',
      notes: 'Superellipse squircle regime verification with cyan #00E5FF reference finish.',
    },
    {
      certificateCode: 'GNL-1001',
      sampleName: '2D Astroid Diamond Verification — n=1',
      verificationScope: '2D Superellipse',
      exponentNx: 1,
      exponentNy: 1,
      exponentNz: 1,
      semiAxisA: 1.2,
      semiAxisB: 1.2,
      semiAxisC: 1.0,
      colormap: 'turbo',
      swatchFinish: 'orange',
      viewAzimuth: 35,
      viewElevation: 22,
      computedArea: 2.88,
      computedVolume: 1.92,
      maxResidualError: 0,
      verdict: 'verified',
      aiLabReport:
        'L1 diamond regime verified with exact Dirichlet area 2.880000 and turbo gradient reflectance alignment.',
      notes: 'Sharp-vertex diamond corner convergence inspection.',
    },
    {
      certificateCode: 'GNL-9024',
      sampleName: 'Asymptotic Superbox — n=24 (Anisotropic)',
      verificationScope: 'Colormap & Swatch',
      exponentNx: 24,
      exponentNy: 6,
      exponentNz: 18,
      semiAxisA: 1.35,
      semiAxisB: 1.1,
      semiAxisC: 1.0,
      colormap: 'jet',
      swatchFinish: 'rose gold',
      viewAzimuth: 42,
      viewElevation: 26,
      computedArea: 5.5421,
      computedVolume: 10.684,
      maxResidualError: 0.00018,
      verdict: 'tolerance_warning',
      aiLabReport:
        'Anisotropic exponent differential (nx=24 vs ny=6) flagged for curvature-transition tolerance review on rose gold metallic finish.',
      notes: 'Requires optical profilometer confirmation before final production sign-off.',
    },
  ];

  for (const rec of records) {
    const ref = doc(collection(db, 'verifications'));
    batch.set(ref, {
      ownerId,
      ...rec,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_gn_lab_benchmarks');
  }
}
