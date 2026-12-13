import React, { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Building2,
  Calendar,
  Hexagon,
  Layers,
  LogOut,
  Mail,
  Moon,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Video,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  ASSET_PATHS,
  seedFitnessCapitalPortfolio,
  seedGnLabBenchmarks,
  seedSampleWorkspace,
} from './lib/starterData';
import { buildAutomatedCompanyBlueprint } from './lib/companyAutomation';
import { requestPredictiveSchedule } from './lib/aiClient';
import {
  CommunicationLog,
  CompanyAccount,
  CompanyPlanTier,
  CompanySeat,
  CompanySeatStatus,
  Customer,
  GnVerificationRecord,
  InvestmentAsset,
  Meeting,
  NavSection,
  TaskItem,
  UserProfile,
  Workflow,
} from './types/os';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInView } from './components/SignInView';
import { OverviewView } from './components/OverviewView';
import {
  CompanyAccountView,
  CreateCompanyInput,
  CreateSeatInput,
} from './components/CompanyAccountView';
import { WorkflowsView } from './components/WorkflowsView';
import { SchedulerView } from './components/SchedulerView';
import { CommunicationsView } from './components/CommunicationsView';
import { CustomersView } from './components/CustomersView';
import { WorkloaderView } from './components/WorkloaderView';
import { MeetingsView } from './components/MeetingsView';
import { CapitalBIView, CreateInvestmentInput } from './components/CapitalBIView';
import { CreateVerificationInput, GnLabView } from './components/GnLabView';

const RAIL_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Dashboard', icon: BarChart3 },
  { id: 'account', label: 'Company Account', icon: Building2 },
  { id: 'gnlab', label: 'Gn LAB', icon: Hexagon },
  { id: 'capital', label: 'Capital BI', icon: TrendingUp },
  { id: 'communications', label: 'Mail & Dialer', icon: Mail },
  { id: 'scheduler', label: 'Calendar', icon: Calendar },
  { id: 'meetings', label: 'Meetings & Video', icon: Video },
  { id: 'workloader', label: 'Workloader', icon: Layers },
  { id: 'workflows', label: 'Workflows', icon: WorkflowIcon },
  { id: 'customers', label: 'People', icon: Users },
];

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [companies, setCompanies] = useState<CompanyAccount[]>([]);
  const [companySeats, setCompanySeats] = useState<CompanySeat[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [communications, setCommunications] = useState<CommunicationLog[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [investments, setInvestments] = useState<InvestmentAsset[]>([]);
  const [verifications, setVerifications] = useState<GnVerificationRecord[]>([]);

  const activeCompany = companies[0] || null;

  const [selectedRoomCode, setSelectedRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? code.trim().toUpperCase() : null;
  });

  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    selectedRoomCode ? 'meetings' : 'overview'
  );
  const [globalSearch, setGlobalSearch] = useState('');
  const [darkMode, setDarkMode] = useState(false);

  const [isSeeding, setIsSeeding] = useState(false);
  const [isAutomatingCompany, setIsAutomatingCompany] = useState(false);
  const [isRunningSchedule, setIsRunningSchedule] = useState(false);
  const [scheduleInsight, setScheduleInsight] = useState<{
    capacityInsight: string;
    utilizationForecastPercent: number;
  } | null>(null);
  const [dialCustomerId, setDialCustomerId] = useState<string | null>(null);
  const [videoCustomerId, setVideoCustomerId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const newProfile: UserProfile = {
              uid: nextUser.uid,
              email: nextUser.email || 'operator@outlook-os.ai',
              displayName: nextUser.displayName || 'Operations Lead',
              photoURL: nextUser.photoURL || ASSET_PATHS.userAvatar,
              workspaceName: 'Outlook OS Workspace',
              role: 'operator',
              seeded: false,
            };
            await setDoc(userRef, {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setProfile(newProfile);
          } else {
            setProfile(snap.data() as UserProfile);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${nextUser.uid}`);
        }
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;

    const qCompanies = query(collection(db, 'companies'), where('ownerId', '==', uid), limit(10));
    const qCustomers = query(collection(db, 'customers'), where('ownerId', '==', uid), limit(50));
    const qWorkflows = query(collection(db, 'workflows'), where('ownerId', '==', uid), limit(50));
    const qTasks = query(collection(db, 'tasks'), where('ownerId', '==', uid), limit(50));
    const qComms = query(collection(db, 'communications'), where('ownerId', '==', uid), limit(50));
    const qMeetings = query(collection(db, 'meetings'), where('ownerId', '==', uid), limit(50));
    const qInvestments = query(collection(db, 'investments'), where('ownerId', '==', uid), limit(50));
    const qVerifications = query(collection(db, 'verifications'), where('ownerId', '==', uid), limit(50));

    const unsubCompanies = onSnapshot(
      qCompanies,
      (snap) => setCompanies(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompanyAccount))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'companies')
    );
    const unsubCust = onSnapshot(
      qCustomers,
      (snap) => setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Customer))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
    );
    const unsubWf = onSnapshot(
      qWorkflows,
      (snap) => setWorkflows(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Workflow))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'workflows')
    );
    const unsubTasks = onSnapshot(
      qTasks,
      (snap) => setTasks(snap.docs.map((d) => ({ id: d.id, ...d.data() } as TaskItem))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
    );
    const unsubComms = onSnapshot(
      qComms,
      (snap) =>
        setCommunications(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as CommunicationLog))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'communications')
    );
    const unsubMeetings = onSnapshot(
      qMeetings,
      (snap) => setMeetings(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Meeting))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
    );
    const unsubInvestments = onSnapshot(
      qInvestments,
      (snap) =>
        setInvestments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as InvestmentAsset))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'investments')
    );
    const unsubVerifications = onSnapshot(
      qVerifications,
      (snap) =>
        setVerifications(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as GnVerificationRecord))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'verifications')
    );

    return () => {
      unsubCompanies();
      unsubCust();
      unsubWf();
      unsubTasks();
      unsubComms();
      unsubMeetings();
      unsubInvestments();
      unsubVerifications();
    };
  }, [authReady, uid]);

  const activeCompanyId = activeCompany?.id;

  useEffect(() => {
    if (!authReady || !uid || !activeCompanyId) {
      setCompanySeats([]);
      return;
    }
    const qSeats = query(
      collection(db, 'companies', activeCompanyId, 'seats'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubSeats = onSnapshot(
      qSeats,
      (snap) => setCompanySeats(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompanySeat))),
      (err) => handleFirestoreError(err, OperationType.LIST, `companies/${activeCompanyId}/seats`)
    );
    return unsubSeats;
  }, [authReady, uid, activeCompanyId]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleLoadSampleData = async () => {
    if (!uid) return;
    setIsSeeding(true);
    try {
      await seedSampleWorkspace(uid);
      setProfile((prev) => (prev ? { ...prev, seeded: true } : prev));
    } finally {
      setIsSeeding(false);
    }
  };

  const handleRunPredictiveSchedule = async () => {
    if (!uid) return;
    setBannerError(null);
    setIsRunningSchedule(true);
    try {
      const result = await requestPredictiveSchedule(tasks, customers);
      setScheduleInsight({
        capacityInsight: result.capacityInsight,
        utilizationForecastPercent: result.utilizationForecastPercent,
      });

      const batch = writeBatch(db);
      const validIds = new Set(tasks.map((t) => t.id));
      let updates = 0;

      for (const alloc of result.allocations) {
        if (!validIds.has(alloc.taskId)) continue;
        batch.update(doc(db, 'tasks', alloc.taskId), {
          status: 'scheduled',
          scheduledStart: alloc.recommendedStart.slice(0, 40),
          durationMinutes: Math.min(480, Math.max(5, Number(alloc.durationMinutes) || 30)),
          aiConfidence: Math.min(100, Math.max(0, Math.round(alloc.confidence || 90))),
          aiRationale: (alloc.rationale || '').slice(0, 500),
          updatedAt: serverTimestamp(),
        });
        updates++;
      }

      if (updates > 0) {
        await batch.commit();
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Predictive scheduler failed.');
    } finally {
      setIsRunningSchedule(false);
    }
  };

  const handleToggleTaskStatus = async (task: TaskItem, nextStatus: TaskItem['status']) => {
    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${task.id}`);
    }
  };

  const handleCreateTask = async (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'tasks'), {
        ownerId: uid,
        customerId: input.customerId,
        customerName: input.customerName,
        title: input.title.slice(0, 180),
        description: input.description.slice(0, 1500),
        priority: input.priority,
        status: 'todo',
        dueDate: input.dueDate.slice(0, 40),
        scheduledStart: '',
        durationMinutes: input.durationMinutes,
        aiConfidence: 0,
        aiRationale: '',
        workflowId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tasks', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
    }
  };

  const handleCreateWorkflow = async (input: {
    customerId: string;
    customerName: string;
    name: string;
    trigger: Workflow['trigger'];
    actionSummary: string;
    aiPromptTemplate: string;
    estimatedMinutesSavedPerRun: number;
    initialTaskTitle?: string;
    initialTaskPriority?: TaskItem['priority'];
  }) => {
    if (!uid) return;
    try {
      const wfRef = await addDoc(collection(db, 'workflows'), {
        ownerId: uid,
        customerId: input.customerId,
        customerName: input.customerName,
        name: input.name.slice(0, 140),
        trigger: input.trigger,
        actionSummary: input.actionSummary.slice(0, 400),
        status: 'active',
        runsCount: 1,
        timeSavedMinutes: input.estimatedMinutesSavedPerRun,
        lastRunLabel: 'Just created',
        aiPromptTemplate: input.aiPromptTemplate.slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.initialTaskTitle) {
        await addDoc(collection(db, 'tasks'), {
          ownerId: uid,
          customerId: input.customerId,
          customerName: input.customerName,
          title: input.initialTaskTitle.slice(0, 180),
          description: `Generated by workflow: ${input.name}`,
          priority: input.initialTaskPriority || 'medium',
          status: 'todo',
          dueDate: new Date().toISOString().slice(0, 10),
          scheduledStart: '',
          durationMinutes: 30,
          aiConfidence: 0,
          aiRationale: '',
          workflowId: wfRef.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workflows');
    }
  };

  const handleToggleWorkflowStatus = async (wf: Workflow) => {
    try {
      await updateDoc(doc(db, 'workflows', wf.id), {
        status: wf.status === 'active' ? 'paused' : 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workflows/${wf.id}`);
    }
  };

  const handleRecordWorkflowExecution = async (
    wf: Workflow,
    minutesSaved: number,
    followUpTask?: {
      title: string;
      priority: TaskItem['priority'];
      durationMinutes: number;
      rationale: string;
    }
  ) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'workflows', wf.id), {
        runsCount: (wf.runsCount || 0) + 1,
        timeSavedMinutes: (wf.timeSavedMinutes || 0) + minutesSaved,
        lastRunLabel: 'Just now',
        updatedAt: serverTimestamp(),
      });

      if (followUpTask) {
        await addDoc(collection(db, 'tasks'), {
          ownerId: uid,
          customerId: wf.customerId,
          customerName: wf.customerName,
          title: followUpTask.title.slice(0, 180),
          description: followUpTask.rationale.slice(0, 1500),
          priority: followUpTask.priority,
          status: 'todo',
          dueDate: new Date().toISOString().slice(0, 10),
          scheduledStart: '',
          durationMinutes: followUpTask.durationMinutes,
          aiConfidence: 0,
          aiRationale: '',
          workflowId: wf.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workflows/${wf.id}`);
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'workflows', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workflows/${id}`);
    }
  };

  const handleLogCommunication = async (input: {
    customerId: string;
    customerName: string;
    channel: CommunicationLog['channel'];
    direction: CommunicationLog['direction'];
    contactAddress: string;
    subject: string;
    body: string;
    callDurationSeconds: number;
    callOutcome: CommunicationLog['callOutcome'];
    aiSummary: string;
    status: CommunicationLog['status'];
  }) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'communications'), {
        ownerId: uid,
        customerId: input.customerId,
        customerName: input.customerName,
        channel: input.channel,
        direction: input.direction,
        contactAddress: input.contactAddress.slice(0, 160),
        subject: input.subject.slice(0, 200),
        body: input.body.slice(0, 4000),
        callDurationSeconds: input.callDurationSeconds,
        callOutcome: input.callOutcome,
        aiSummary: input.aiSummary.slice(0, 600),
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'communications');
    }
  };

  const handleMarkCommHandled = async (comm: CommunicationLog) => {
    try {
      await updateDoc(doc(db, 'communications', comm.id), {
        status: 'handled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `communications/${comm.id}`);
    }
  };

  const handleDeleteComm = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'communications', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `communications/${id}`);
    }
  };

  const handleCreateCustomer = async (input: {
    name: string;
    company: string;
    email: string;
    phone: string;
    tier: Customer['tier'];
    industry: string;
    slaHours: number;
    monthlyValue: number;
    notes: string;
  }) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'customers'), {
        ownerId: uid,
        name: input.name.slice(0, 120),
        company: input.company.slice(0, 120),
        email: input.email.slice(0, 160),
        phone: input.phone.slice(0, 40),
        tier: input.tier,
        industry: input.industry.slice(0, 80),
        status: 'active',
        slaHours: input.slaHours,
        monthlyValue: input.monthlyValue,
        avatarUrl: '',
        notes: input.notes.slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'customers');
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'customers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
    }
  };

  const handleQuickDial = (customerId: string) => {
    setDialCustomerId(customerId);
    setActiveSection('communications');
  };

  const handleQuickVideoCall = (customerId: string) => {
    setSelectedRoomCode(null);
    setVideoCustomerId(customerId);
    setActiveSection('meetings');
  };

  const handleJoinMeetingRoom = (roomCode: string) => {
    setVideoCustomerId(null);
    setSelectedRoomCode(roomCode.trim().toUpperCase());
    setActiveSection('meetings');
  };

  const handleCreateMeeting = async (input: {
    customerId: string;
    customerName: string;
    title: string;
    scheduledDate: string;
    startTime: string;
    durationMinutes: number;
    participants: string[];
    agenda: string;
    status: Meeting['status'];
    addToCalendar: boolean;
  }): Promise<string> => {
    if (!uid) return '';
    const part1 = Math.random().toString(36).slice(2, 6).toUpperCase();
    const part2 = Math.random().toString(36).slice(2, 6).toUpperCase();
    const roomCode = `OUT-${part1}-${part2}`;

    try {
      const ref = await addDoc(collection(db, 'meetings'), {
        ownerId: uid,
        customerId: input.customerId.slice(0, 128),
        customerName: input.customerName.slice(0, 120),
        title: input.title.slice(0, 180),
        scheduledDate: input.scheduledDate.slice(0, 40),
        startTime: input.startTime.slice(0, 20),
        durationMinutes: Math.min(480, Math.max(5, input.durationMinutes)),
        roomCode,
        participants: input.participants.slice(0, 12),
        agenda: input.agenda.slice(0, 2000),
        notes: '',
        aiSummary: '',
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.addToCalendar) {
        await addDoc(collection(db, 'tasks'), {
          ownerId: uid,
          customerId: input.customerId.slice(0, 128),
          customerName: input.customerName.slice(0, 120),
          title: `Team Meeting: ${input.title}`.slice(0, 180),
          description: `Video Room ${roomCode}`,
          priority: 'high',
          status: 'scheduled',
          dueDate: input.scheduledDate.slice(0, 40),
          scheduledStart: input.startTime.slice(0, 40),
          durationMinutes: Math.min(480, Math.max(5, input.durationMinutes)),
          aiConfidence: 100,
          aiRationale: `Scheduled team video meeting (${roomCode}).`,
          workflowId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'meetings');
    }
  };

  const handleUpdateMeeting = async (
    id: string,
    patch: Partial<Pick<Meeting, 'status' | 'notes' | 'aiSummary'>>
  ) => {
    try {
      await updateDoc(doc(db, 'meetings', id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetings/${id}`);
    }
  };

  const handleDeleteMeeting = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'meetings', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `meetings/${id}`);
    }
  };

  const handleCreateInvestment = async (input: CreateInvestmentInput) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'investments'), {
        ownerId: uid,
        assetName: input.assetName.slice(0, 160),
        sector: input.sector,
        stage: input.stage,
        location: input.location.slice(0, 120),
        capitalCommitted: input.capitalCommitted,
        annualRevenue: input.annualRevenue,
        ebitdaMarginPercent: input.ebitdaMarginPercent,
        projectedIrrPercent: input.projectedIrrPercent,
        paybackMonths: input.paybackMonths,
        activeMembers: input.activeMembers,
        monthlyChurnPercent: input.monthlyChurnPercent,
        ltvCacRatio: input.ltvCacRatio,
        aiThesis: '',
        aiRiskVerdict: '',
        notes: input.notes.slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'investments');
    }
  };

  const handleUpdateInvestment = async (
    id: string,
    patch: Partial<Omit<InvestmentAsset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => {
    try {
      await updateDoc(doc(db, 'investments', id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `investments/${id}`);
    }
  };

  const handleDeleteInvestment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'investments', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `investments/${id}`);
    }
  };

  const handleLoadFitnessPortfolio = async () => {
    if (!uid) return;
    await seedFitnessCapitalPortfolio(uid);
  };

  const handleStartIcVideoCall = async (deal: InvestmentAsset) => {
    const meetingId = await handleCreateMeeting({
      customerId: deal.id,
      customerName: deal.assetName,
      title: `IC Diligence Review: ${deal.assetName}`,
      scheduledDate: new Date().toISOString().slice(0, 10),
      startTime: new Date().toTimeString().slice(0, 5),
      durationMinutes: 45,
      participants: [user?.displayName || 'Managing Partner', 'Fitness Operating Partner', 'IC Analyst'],
      agenda: `1. Unit economics (${deal.sector}, ${deal.location})\n2. EBITDA margin (${deal.ebitdaMarginPercent}%) & monthly churn (${deal.monthlyChurnPercent}%)\n3. Capital commitment ($${deal.capitalCommitted.toLocaleString()}) & payback (${deal.paybackMonths}m)`,
      status: 'live',
      addToCalendar: true,
    });
    if (meetingId) {
      setSelectedRoomCode(null);
      setVideoCustomerId(deal.id);
      setActiveSection('meetings');
    }
  };

  const handleCreateVerification = async (input: CreateVerificationInput) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'verifications'), {
        ownerId: uid,
        certificateCode: input.certificateCode.slice(0, 40),
        sampleName: input.sampleName.slice(0, 160),
        verificationScope: input.verificationScope,
        exponentNx: input.exponentNx,
        exponentNy: input.exponentNy,
        exponentNz: input.exponentNz,
        semiAxisA: input.semiAxisA,
        semiAxisB: input.semiAxisB,
        semiAxisC: input.semiAxisC,
        colormap: input.colormap,
        swatchFinish: input.swatchFinish,
        viewAzimuth: input.viewAzimuth,
        viewElevation: input.viewElevation,
        computedArea: input.computedArea,
        computedVolume: input.computedVolume,
        maxResidualError: input.maxResidualError,
        verdict: input.verdict,
        aiLabReport: input.aiLabReport.slice(0, 2000),
        notes: input.notes.slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'verifications');
    }
  };

  const handleUpdateVerification = async (
    id: string,
    patch: Partial<Omit<GnVerificationRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => {
    try {
      await updateDoc(doc(db, 'verifications', id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `verifications/${id}`);
    }
  };

  const handleDeleteVerification = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'verifications', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `verifications/${id}`);
    }
  };

  const handleLoadGnLabSuite = async () => {
    if (!uid) return;
    await seedGnLabBenchmarks(uid);
  };

  const handleScheduleLabVideoReview = async (record: {
    sampleName: string;
    certificateCode: string;
    summary: string;
  }) => {
    const meetingId = await handleCreateMeeting({
      customerId: '',
      customerName: 'Supertech Gn LAB',
      title: `Gn LAB Audit (${record.certificateCode}): ${record.sampleName}`,
      scheduledDate: new Date().toISOString().slice(0, 10),
      startTime: new Date().toTimeString().slice(0, 5),
      durationMinutes: 30,
      participants: [user?.displayName || 'Lead Metrologist', 'Geometry QA Lead', 'Surface Finish Lab'],
      agenda: `1. Verify ${record.certificateCode} boundary convergence\n2. Inspect colormap & swatch ΔE alignment\n3. Notes: ${record.summary.slice(0, 300)}`,
      status: 'live',
      addToCalendar: true,
    });
    if (meetingId) {
      setSelectedRoomCode(null);
      setVideoCustomerId(null);
      setActiveSection('meetings');
    }
  };

  const handleCreateCompany = async (input: CreateCompanyInput) => {
    if (!uid) return;
    const slug =
      input.companyName
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4) || 'CORP';
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const tenantCode = `COS-${slug}-${rand}`;

    try {
      const companyRef = await addDoc(collection(db, 'companies'), {
        ownerId: uid,
        companyName: input.companyName.slice(0, 120),
        domain: input.domain.slice(0, 120),
        primaryEmail: input.primaryEmail.slice(0, 160),
        phoneLine: input.phoneLine.slice(0, 40),
        industry: input.industry.slice(0, 80),
        timezone: input.timezone.slice(0, 60),
        planTier: input.planTier,
        seatLimit: Math.min(5000, Math.max(1, input.seatLimit)),
        tenantCode,
        slaDefaultHours: Math.min(720, Math.max(1, input.slaDefaultHours)),
        workHoursWindow: input.workHoursWindow.slice(0, 40),
        aiAutoSchedule: Boolean(input.aiAutoSchedule),
        aiPolicySummary: input.aiPolicySummary.slice(0, 2000),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', uid), {
        workspaceName: input.companyName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, workspaceName: input.companyName } : prev));

      if (input.initialSeats && input.initialSeats.length > 0) {
        await Promise.all(
          input.initialSeats.slice(0, 5).map((seat, idx) =>
            addDoc(collection(db, 'companies', companyRef.id, 'seats'), {
              ownerId: uid,
              companyId: companyRef.id,
              fullName: seat.fullName.slice(0, 120),
              workEmail: seat.workEmail.slice(0, 160),
              department: seat.department.slice(0, 80),
              seatRole: seat.seatRole,
              seatStatus: idx === 0 ? 'active' : 'invited',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      }

      if (input.starterTasks && input.starterTasks.length > 0) {
        await Promise.all(
          input.starterTasks.slice(0, 4).map((t) =>
            addDoc(collection(db, 'tasks'), {
              ownerId: uid,
              customerId: '',
              customerName: input.companyName.slice(0, 120),
              title: t.title.slice(0, 180),
              description: `Company Outlook OS Day-1 onboarding task for ${input.companyName}`,
              priority: t.priority,
              status: 'todo',
              dueDate: new Date().toISOString().slice(0, 10),
              scheduledStart: '',
              durationMinutes: Math.min(480, Math.max(5, Number(t.durationMinutes) || 30)),
              aiConfidence: 0,
              aiRationale: '',
              workflowId: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'companies');
    }
  };

  const handleUpdateCompany = async (
    companyId: string,
    patch: Partial<Omit<CompanyAccount, 'id' | 'ownerId' | 'tenantCode' | 'createdAt' | 'updatedAt'>>
  ) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'companies', companyId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      if (patch.companyName) {
        await updateDoc(doc(db, 'users', uid), {
          workspaceName: patch.companyName.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev ? { ...prev, workspaceName: patch.companyName || prev.workspaceName } : prev
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `companies/${companyId}`);
    }
  };

  const handleAddSeat = async (companyId: string, input: CreateSeatInput) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'companies', companyId, 'seats'), {
        ownerId: uid,
        companyId,
        fullName: input.fullName.slice(0, 120),
        workEmail: input.workEmail.slice(0, 160),
        department: input.department.slice(0, 80),
        seatRole: input.seatRole,
        seatStatus: input.seatStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `companies/${companyId}/seats`);
    }
  };

  const handleUpdateSeatStatus = async (
    companyId: string,
    seatId: string,
    nextStatus: CompanySeatStatus
  ) => {
    try {
      await updateDoc(doc(db, 'companies', companyId, 'seats', seatId), {
        seatStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `companies/${companyId}/seats/${seatId}`);
    }
  };

  const handleDeleteSeat = async (companyId: string, seatId: string) => {
    try {
      await deleteDoc(doc(db, 'companies', companyId, 'seats', seatId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `companies/${companyId}/seats/${seatId}`);
    }
  };

  const handleAutomateCompanyProvisioning = async (params?: {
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
    redirectToAccount?: boolean;
  }) => {
    if (!uid) return;
    setBannerError(null);
    setIsAutomatingCompany(true);
    try {
      const targetEmail =
        params?.emailOrDomain?.trim() ||
        activeCompany?.primaryEmail ||
        'COS@supertchgnlab.com';

      const bp = await buildAutomatedCompanyBlueprint({
        emailOrDomain: targetEmail,
        companyNameOverride: params?.companyName || activeCompany?.companyName,
        industryOverride: params?.industry || activeCompany?.industry,
        phoneLineOverride: params?.phoneLine || activeCompany?.phoneLine,
        timezoneOverride: params?.timezone || activeCompany?.timezone,
        planTierOverride: params?.planTier || activeCompany?.planTier,
        seatLimitOverride: params?.seatLimit || activeCompany?.seatLimit,
        slaDefaultHoursOverride: params?.slaDefaultHours || activeCompany?.slaDefaultHours,
        workHoursWindowOverride: params?.workHoursWindow || activeCompany?.workHoursWindow,
        notes: params?.notes,
      });

      let companyId = activeCompany?.id || '';
      const today = new Date().toISOString().slice(0, 10);

      if (!activeCompany) {
        const slug =
          bp.companyName
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .slice(0, 4) || 'CORP';
        const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
        const tenantCode = `COS-${slug}-${rand}`;

        const companyRef = await addDoc(collection(db, 'companies'), {
          ownerId: uid,
          companyName: bp.companyName,
          domain: bp.domain,
          primaryEmail: bp.primaryEmail,
          phoneLine: bp.phoneLine,
          industry: bp.industry,
          timezone: bp.timezone,
          planTier: bp.planTier,
          seatLimit: bp.seatLimit,
          tenantCode,
          slaDefaultHours: bp.slaDefaultHours,
          workHoursWindow: bp.workHoursWindow,
          aiAutoSchedule: true,
          aiPolicySummary: bp.aiPolicySummary,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        companyId = companyRef.id;

        await updateDoc(doc(db, 'users', uid), {
          workspaceName: bp.companyName,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, workspaceName: bp.companyName } : prev));

        await addDoc(collection(db, 'communications'), {
          ownerId: uid,
          customerId: '',
          customerName: bp.companyName,
          channel: 'email',
          direction: 'outbound',
          contactAddress: bp.primaryEmail,
          subject: `Outlook OS Company Account Activated · ${bp.primaryEmail}`,
          body: `Automated tenant ${tenantCode} provisioned for ${bp.companyName} (${bp.domain}). ${bp.seats.length} team seats, ${bp.workflows.length} SLA automation workflows, and ${bp.tasks.length} scheduled rollout blocks are active.`,
          callDurationSeconds: 0,
          callOutcome: 'sent',
          aiSummary: `Company account ${bp.primaryEmail} provisioned and operational.`,
          status: 'handled',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'companies', activeCompany.id), {
          aiPolicySummary: bp.aiPolicySummary,
          updatedAt: serverTimestamp(),
        });
      }

      if (companyId) {
        const existingSeatEmails = new Set(companySeats.map((s) => s.workEmail.toLowerCase()));
        const seatsToAdd = bp.seats.filter(
          (s) => !existingSeatEmails.has(s.workEmail.toLowerCase())
        );
        const remainingSeatBudget = Math.max(
          0,
          (activeCompany?.seatLimit ?? bp.seatLimit) - companySeats.length
        );
        await Promise.all(
          seatsToAdd.slice(0, remainingSeatBudget).map((seat, idx) =>
            addDoc(collection(db, 'companies', companyId, 'seats'), {
              ownerId: uid,
              companyId,
              fullName: seat.fullName,
              workEmail: seat.workEmail,
              department: seat.department,
              seatRole: seat.seatRole,
              seatStatus: !activeCompany && idx === 0 ? 'active' : 'invited',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      }

      const existingWfNames = new Set(workflows.map((w) => w.name.toLowerCase()));
      const newWorkflows = bp.workflows.filter((w) => !existingWfNames.has(w.name.toLowerCase()));
      await Promise.all(
        newWorkflows.map((wf) =>
          addDoc(collection(db, 'workflows'), {
            ownerId: uid,
            customerId: '',
            customerName: bp.companyName,
            name: wf.name.slice(0, 140),
            trigger: wf.trigger,
            actionSummary: wf.actionSummary.slice(0, 400),
            status: 'active',
            runsCount: 1,
            timeSavedMinutes: 35,
            lastRunLabel: 'Auto-provisioned',
            aiPromptTemplate: wf.aiPromptTemplate.slice(0, 1000),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );

      const existingTaskTitles = new Set(tasks.map((t) => t.title.toLowerCase()));
      const newTasks = bp.tasks.filter((t) => !existingTaskTitles.has(t.title.toLowerCase()));
      await Promise.all(
        newTasks.map((t) =>
          addDoc(collection(db, 'tasks'), {
            ownerId: uid,
            customerId: '',
            customerName: bp.companyName,
            title: t.title,
            description: `Automated rollout task for ${bp.companyName} (${bp.primaryEmail})`,
            priority: t.priority,
            status: 'scheduled',
            dueDate: today,
            scheduledStart: t.scheduledStart,
            durationMinutes: t.durationMinutes,
            aiConfidence: 94,
            aiRationale: `Auto-scheduled during Outlook OS company onboarding for ${bp.domain}.`,
            workflowId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        )
      );

      if (params?.redirectToAccount) {
        setActiveSection('account');
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Automated company setup failed.');
    } finally {
      setIsAutomatingCompany(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F2F1] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Loading Outlook OS...
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInView onSignIn={handleSignIn} error={authError} />;
  }

  const unreadCount = communications.filter((c) => c.status !== 'handled').length;

  return (
    <div className="min-h-screen bg-[#F3F2F1] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* OUTLOOK COBALT TOP HEADER BAR (48px) */}
      <header className="h-12 bg-[#0F6CBD] dark:bg-slate-900 dark:border-b dark:border-slate-800 text-white px-4 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm font-bold tracking-tight whitespace-nowrap shrink-0">
            Outlook OS
          </span>
        </div>

        {/* Centered Outlook Global Search */}
        <div className="flex-1 max-w-xl mx-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-blue-100 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search mail, calendar, people, and Meta AI workflows..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white/15 dark:bg-slate-800 hover:bg-white/20 focus:bg-white focus:text-slate-900 dark:focus:bg-slate-800 dark:focus:text-slate-100 placeholder:text-blue-100 dark:placeholder:text-slate-400 focus:placeholder:text-slate-400 rounded-md transition-colors focus:outline-none"
            />
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('account')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-50 hover:text-white bg-white/10 hover:bg-white/20 rounded transition-colors whitespace-nowrap shrink-0 max-w-[180px]"
            title="Manage Company Outlook OS Account"
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {activeCompany ? activeCompany.companyName : 'Set Up Company'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRunPredictiveSchedule}
            disabled={isRunningSchedule || tasks.filter((t) => t.status !== 'completed').length === 0}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#0F6CBD] bg-white hover:bg-blue-50 disabled:opacity-60 rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isRunningSchedule ? 'Scheduling...' : 'Meta AI Schedule'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle theme"
            className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <img
            src={user.photoURL || ASSET_PATHS.userAvatar}
            alt={user.displayName || 'Operator'}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover border border-white/30 shrink-0 hidden sm:block"
          />

          <button
            type="button"
            onClick={() => signOut(auth)}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* BODY: OUTLOOK FAR-LEFT APP RAIL + WORKSPACE VIEWPORT */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Far-Left App Rail */}
        <nav
          aria-label="Outlook OS modules"
          className="bg-slate-100 dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex md:flex-col items-center justify-around md:justify-start gap-1 p-1.5 md:w-14 shrink-0"
        >
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`relative w-full md:w-11 h-10 md:h-11 rounded-md flex flex-col md:flex-row items-center justify-center transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-[#0F6CBD] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.id === 'communications' && unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 text-[9px] font-mono font-bold text-white bg-[#0F6CBD] rounded-full min-w-[14px] h-[14px] px-1 flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 lg:p-5 overflow-y-auto">
          <div className="max-w-[1440px] mx-auto space-y-4">
            {bannerError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-4 text-xs text-red-700 dark:text-red-300">
                <span>{bannerError}</span>
                <button
                  type="button"
                  onClick={() => setBannerError(null)}
                  className="font-medium underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeSection === 'overview' && (
              <OverviewView
                company={activeCompany}
                seatsCount={companySeats.filter((s) => s.seatStatus !== 'suspended').length}
                customers={customers}
                workflows={workflows}
                tasks={tasks}
                communications={communications}
                meetings={meetings}
                investments={investments}
                verifications={verifications}
                isRunningSchedule={isRunningSchedule}
                onRunPredictiveSchedule={handleRunPredictiveSchedule}
                onToggleTaskStatus={handleToggleTaskStatus}
                onMarkCommHandled={handleMarkCommHandled}
                onNavigate={setActiveSection}
                onQuickDial={handleQuickDial}
                onJoinMeetingRoom={handleJoinMeetingRoom}
                onLoadSampleData={handleLoadSampleData}
                isSeeding={isSeeding}
                alreadySeeded={Boolean(profile?.seeded)}
                isAutomatingCompany={isAutomatingCompany}
                onAutomateCompany={(email) =>
                  handleAutomateCompanyProvisioning({
                    emailOrDomain: email,
                    redirectToAccount: true,
                  })
                }
              />
            )}

            {activeSection === 'account' && (
              <CompanyAccountView
                company={activeCompany}
                seats={companySeats}
                userDisplayName={user.displayName || profile?.displayName || 'Company Admin'}
                userEmail={user.email || profile?.email || 'admin@company-os.com'}
                globalSearch={globalSearch}
                isAutomating={isAutomatingCompany}
                onCreateCompany={handleCreateCompany}
                onUpdateCompany={handleUpdateCompany}
                onAddSeat={handleAddSeat}
                onUpdateSeatStatus={handleUpdateSeatStatus}
                onDeleteSeat={handleDeleteSeat}
                onAutomateCompany={handleAutomateCompanyProvisioning}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'gnlab' && (
              <GnLabView
                verifications={verifications}
                globalSearch={globalSearch}
                onCreateVerification={handleCreateVerification}
                onUpdateVerification={handleUpdateVerification}
                onDeleteVerification={handleDeleteVerification}
                onLoadBenchmarkSuite={handleLoadGnLabSuite}
                onCreateFollowUpTask={handleCreateTask}
                onScheduleLabVideoReview={handleScheduleLabVideoReview}
              />
            )}

            {activeSection === 'capital' && (
              <CapitalBIView
                investments={investments}
                globalSearch={globalSearch}
                onCreateInvestment={handleCreateInvestment}
                onUpdateInvestment={handleUpdateInvestment}
                onDeleteInvestment={handleDeleteInvestment}
                onLoadSamplePortfolio={handleLoadFitnessPortfolio}
                onCreateFollowUpTask={handleCreateTask}
                onStartIcVideoCall={handleStartIcVideoCall}
              />
            )}

            {activeSection === 'communications' && (
              <CommunicationsView
                customers={customers}
                communications={communications}
                initialDialCustomerId={dialCustomerId}
                globalSearch={globalSearch}
                onLogCommunication={handleLogCommunication}
                onCreateFollowUpTask={handleCreateTask}
                onMarkCommHandled={handleMarkCommHandled}
                onDeleteComm={handleDeleteComm}
                onStartVideoCall={handleQuickVideoCall}
              />
            )}

            {activeSection === 'scheduler' && (
              <SchedulerView
                customers={customers}
                tasks={tasks}
                isRunningSchedule={isRunningSchedule}
                scheduleInsight={scheduleInsight}
                globalSearch={globalSearch}
                onRunPredictiveSchedule={handleRunPredictiveSchedule}
                onCreateTask={handleCreateTask}
                onToggleTaskStatus={handleToggleTaskStatus}
                onDeleteTask={handleDeleteTask}
                onJoinRoom={handleJoinMeetingRoom}
              />
            )}

            {activeSection === 'workflows' && (
              <WorkflowsView
                customers={customers}
                workflows={workflows}
                communications={communications}
                globalSearch={globalSearch}
                onCreateWorkflow={handleCreateWorkflow}
                onToggleWorkflowStatus={handleToggleWorkflowStatus}
                onRecordWorkflowExecution={handleRecordWorkflowExecution}
                onDeleteWorkflow={handleDeleteWorkflow}
              />
            )}

            {activeSection === 'workloader' && uid && (
              <WorkloaderView
                ownerId={uid}
                customers={customers}
                globalSearch={globalSearch}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'meetings' && (
              <MeetingsView
                customers={customers}
                meetings={meetings}
                userDisplayName={user.displayName || 'Operations Lead'}
                userPhotoUrl={user.photoURL || ASSET_PATHS.userAvatar}
                initialCustomerId={videoCustomerId}
                initialRoomCode={selectedRoomCode}
                globalSearch={globalSearch}
                onCreateMeeting={handleCreateMeeting}
                onUpdateMeeting={handleUpdateMeeting}
                onDeleteMeeting={handleDeleteMeeting}
                onCreateFollowUpTask={handleCreateTask}
              />
            )}

            {activeSection === 'customers' && (
              <CustomersView
                customers={customers}
                workflows={workflows}
                communications={communications}
                globalSearch={globalSearch}
                onCreateCustomer={handleCreateCustomer}
                onDeleteCustomer={handleDeleteCustomer}
                onQuickDial={handleQuickDial}
                onQuickEmail={() => setActiveSection('communications')}
                onQuickVideoCall={handleQuickVideoCall}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
