import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Delete,
  FolderOpen,
  Inbox,
  Mail,
  Mic,
  MicOff,
  Pause,
  PenSquare,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  Reply,
  Search,
  Send,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { CommunicationLog, Customer, TaskItem } from '../types/os';
import { requestCommAssist } from '../lib/aiClient';

interface CommunicationsViewProps {
  customers: Customer[];
  communications: CommunicationLog[];
  initialDialCustomerId?: string | null;
  globalSearch?: string;
  onLogCommunication: (input: {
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
  }) => Promise<void>;
  onCreateFollowUpTask: (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => Promise<void>;
  onMarkCommHandled: (comm: CommunicationLog) => Promise<void>;
  onDeleteComm: (id: string) => Promise<void>;
  onStartVideoCall?: (customerId: string) => void;
}

type FolderType = 'all' | 'unread' | 'follow_up' | 'email' | 'phone' | 'handled';
type PaneMode = 'read' | 'compose' | 'dialer';

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
};

function playDtmfTone(key: string) {
  const freqs = DTMF_FREQS[key];
  if (!freqs || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.frequency.value = freqs[0];
    osc2.frequency.value = freqs[1];
    gain.gain.value = 0.05;
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();
    osc1.stop(ctx.currentTime + 0.1);
    osc2.stop(ctx.currentTime + 0.1);
    setTimeout(() => ctx.close().catch(() => undefined), 160);
  } catch {
    // Ignore audio context block
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const CommunicationsView: React.FC<CommunicationsViewProps> = ({
  customers,
  communications,
  initialDialCustomerId,
  globalSearch = '',
  onLogCommunication,
  onCreateFollowUpTask,
  onMarkCommHandled,
  onDeleteComm,
  onStartVideoCall,
}) => {
  const [folder, setFolder] = useState<FolderType>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCommId, setSelectedCommId] = useState<string>(communications[0]?.id || '');
  const [paneMode, setPaneMode] = useState<PaneMode>(initialDialCustomerId ? 'dialer' : 'read');

  // Compose / AI Reply state
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    initialDialCustomerId || customers[0]?.id || ''
  );
  const [emailPrompt, setEmailPrompt] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailTone, setEmailTone] = useState('Executive & Concise');
  const [aiSummary, setAiSummary] = useState('');
  const [suggestedTask, setSuggestedTask] = useState<{
    title: string;
    priority: TaskItem['priority'];
  } | null>(null);
  const [createTaskWithEmail, setCreateTaskWithEmail] = useState(true);
  const [assistingEmail, setAssistingEmail] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Softphone Dialer state
  const initialCust = customers.find((c) => c.id === (initialDialCustomerId || customers[0]?.id));
  const [dialNumber, setDialNumber] = useState(initialCust?.phone || '+1 (415) 890-3412');
  const [callActive, setCallActive] = useState(false);
  const [callPaused, setCallPaused] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callNotes, setCallNotes] = useState('');
  const [callOutcome, setCallOutcome] = useState<'connected' | 'voicemail' | 'scheduled_callback'>(
    'connected'
  );
  const [savingCall, setSavingCall] = useState(false);
  const [creatingTaskFromRead, setCreatingTaskFromRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialDialCustomerId) {
      setPaneMode('dialer');
      setSelectedCustomerId(initialDialCustomerId);
      const cust = customers.find((c) => c.id === initialDialCustomerId);
      if (cust) setDialNumber(cust.phone);
    }
  }, [initialDialCustomerId, customers]);

  useEffect(() => {
    if (callActive && !callPaused) {
      timerRef.current = window.setInterval(() => {
        setCallSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [callActive, callPaused]);

  const filteredList = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    return communications.filter((c) => {
      if (folder === 'unread' && c.status !== 'unread') return false;
      if (folder === 'follow_up' && c.status !== 'follow_up_needed') return false;
      if (folder === 'email' && c.channel !== 'email') return false;
      if (folder === 'phone' && c.channel !== 'phone') return false;
      if (folder === 'handled' && c.status !== 'handled') return false;
      if (customerFilter !== 'all' && c.customerId !== customerFilter) return false;
      if (q) {
        const hay = `${c.subject} ${c.customerName} ${c.body} ${c.contactAddress}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [communications, folder, customerFilter, localSearch, globalSearch]);

  const activeComm =
    filteredList.find((c) => c.id === selectedCommId) || filteredList[0] || null;

  const effectiveCustomerId = selectedCustomerId || customers[0]?.id || '';
  const selectedCustomer = customers.find((c) => c.id === effectiveCustomerId) || null;

  const counts = useMemo(
    () => ({
      all: communications.length,
      unread: communications.filter((c) => c.status === 'unread').length,
      follow_up: communications.filter((c) => c.status === 'follow_up_needed').length,
      email: communications.filter((c) => c.channel === 'email').length,
      phone: communications.filter((c) => c.channel === 'phone').length,
      handled: communications.filter((c) => c.status === 'handled').length,
    }),
    [communications]
  );

  const openComposeFor = (custId?: string, subjectPrefill?: string, promptPrefill?: string) => {
    setError(null);
    if (custId) setSelectedCustomerId(custId);
    setEmailSubject(subjectPrefill || '');
    setEmailPrompt(promptPrefill || '');
    setEmailBody('');
    setAiSummary('');
    setSuggestedTask(null);
    setPaneMode('compose');
  };

  const openDialerFor = (custId?: string, phoneNumber?: string) => {
    setError(null);
    if (custId) {
      setSelectedCustomerId(custId);
      const cust = customers.find((c) => c.id === custId);
      if (cust) setDialNumber(cust.phone);
    }
    if (phoneNumber) setDialNumber(phoneNumber);
    setPaneMode('dialer');
  };

  const handleDraftEmailWithAI = async () => {
    if (!selectedCustomer || !emailPrompt.trim()) return;
    setError(null);
    setAssistingEmail(true);
    try {
      const res = await requestCommAssist({
        mode: 'draft_email',
        customer: selectedCustomer,
        contextText: emailPrompt.trim(),
        tone: emailTone,
      });
      setEmailSubject(res.subject);
      setEmailBody(res.body);
      setAiSummary(res.aiSummary);
      const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
      setSuggestedTask({
        title: res.suggestedTaskTitle,
        priority: validPriorities.includes(res.suggestedPriority) ? res.suggestedPriority : 'medium',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to draft email.');
    } finally {
      setAssistingEmail(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !emailSubject.trim() || !emailBody.trim()) return;
    setError(null);
    setSendingEmail(true);
    try {
      await onLogCommunication({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.company,
        channel: 'email',
        direction: 'outbound',
        contactAddress: selectedCustomer.email,
        subject: emailSubject.trim(),
        body: emailBody.trim(),
        callDurationSeconds: 0,
        callOutcome: 'sent',
        aiSummary: aiSummary || `Outbound email dispatched to ${selectedCustomer.name}.`,
        status: 'handled',
      });

      if (createTaskWithEmail && suggestedTask?.title) {
        await onCreateFollowUpTask({
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.company,
          title: suggestedTask.title,
          description: `Follow-up from email: ${emailSubject.trim()}`,
          priority: suggestedTask.priority,
          dueDate: new Date().toISOString().slice(0, 10),
          durationMinutes: 30,
        });
      }

      setToast(`Sent & logged email to ${selectedCustomer.company}.`);
      setPaneMode('read');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSaveCallWithAI = async () => {
    if (!dialNumber.trim()) return;
    setError(null);
    setSavingCall(true);
    try {
      const cust = selectedCustomer || {
        id: 'external',
        ownerId: '',
        name: 'External Contact',
        company: 'External Contact',
        email: '',
        phone: dialNumber,
        tier: 'Growth' as const,
        industry: 'General',
        status: 'active' as const,
        slaHours: 8,
        monthlyValue: 0,
        avatarUrl: '',
        notes: '',
      };

      const notesText =
        callNotes.trim() || `Phone call (${callOutcome}) with ${cust.name} at ${dialNumber}.`;
      const res = await requestCommAssist({
        mode: 'summarize_call',
        customer: cust,
        contextText: notesText,
      });

      await onLogCommunication({
        customerId: cust.id,
        customerName: cust.company,
        channel: 'phone',
        direction: 'outbound',
        contactAddress: dialNumber.trim(),
        subject: res.subject || `Outbound Call — ${cust.company}`,
        body: notesText,
        callDurationSeconds: callSeconds,
        callOutcome,
        aiSummary: res.aiSummary,
        status:
          callOutcome === 'scheduled_callback' || callOutcome === 'voicemail'
            ? 'follow_up_needed'
            : 'handled',
      });

      if (res.suggestedTaskTitle) {
        const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
        await onCreateFollowUpTask({
          customerId: cust.id,
          customerName: cust.company,
          title: res.suggestedTaskTitle,
          description: res.aiSummary,
          priority: validPriorities.includes(res.suggestedPriority) ? res.suggestedPriority : 'high',
          dueDate: new Date().toISOString().slice(0, 10),
          durationMinutes: 30,
        });
      }

      setCallActive(false);
      setCallPaused(false);
      setCallSeconds(0);
      setCallNotes('');
      setToast(`Call summarized & logged for ${cust.company}.`);
      setPaneMode('read');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to summarize and save call.');
    } finally {
      setSavingCall(false);
    }
  };

  const handleConvertCommToTask = async (comm: CommunicationLog) => {
    setCreatingTaskFromRead(true);
    try {
      await onCreateFollowUpTask({
        customerId: comm.customerId || 'general',
        customerName: comm.customerName,
        title: `Follow up: ${comm.subject}`.slice(0, 180),
        description: comm.aiSummary || comm.body.slice(0, 300),
        priority: comm.status === 'follow_up_needed' ? 'high' : 'medium',
        dueDate: new Date().toISOString().slice(0, 10),
        durationMinutes: 30,
      });
      setToast(`Follow-up task added to Calendar for ${comm.customerName}.`);
    } finally {
      setCreatingTaskFromRead(false);
    }
  };

  const folderItems: Array<{ id: FolderType; label: string; count: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'all', label: 'All Communications', count: counts.all, icon: Inbox },
    { id: 'unread', label: 'Unread', count: counts.unread, icon: Mail },
    { id: 'follow_up', label: 'Needs Follow-Up', count: counts.follow_up, icon: FolderOpen },
    { id: 'email', label: 'Email Threads', count: counts.email, icon: Send },
    { id: 'phone', label: 'Phone Call Logs', count: counts.phone, icon: Phone },
    { id: 'handled', label: 'Handled Archive', count: counts.handled, icon: CheckCircle2 },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[680px] lg:h-[calc(100vh-112px)]">
      {/* PANE 1: Outlook Folder Tree & Customer Favorites */}
      <aside className="w-full lg:w-56 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between shrink-0">
        <div className="p-3 space-y-4 overflow-y-auto">
          {/* Primary Outlook Actions */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => openComposeFor(customerFilter !== 'all' ? customerFilter : customers[0]?.id)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-lg transition-colors whitespace-nowrap"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>New mail</span>
            </button>
            <button
              type="button"
              onClick={() => openDialerFor(customerFilter !== 'all' ? customerFilter : customers[0]?.id)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5 text-[#0F6CBD]" />
              <span>Phone dialer</span>
            </button>
          </div>

          {/* Folders */}
          <div className="space-y-0.5">
            <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Folders
            </p>
            {folderItems.map((item) => {
              const Icon = item.icon;
              const active = folder === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFolder(item.id);
                    setPaneMode('read');
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors ${
                    active
                      ? 'bg-[#EBF3FC] dark:bg-blue-950/60 text-[#0F6CBD] dark:text-blue-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80 shrink-0">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Customer Account Filter (Favorites) */}
          {customers.length > 0 && (
            <div className="space-y-0.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Customer Accounts
              </p>
              <button
                type="button"
                onClick={() => setCustomerFilter('all')}
                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md transition-colors truncate ${
                  customerFilter === 'all'
                    ? 'bg-slate-200/80 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800'
                }`}
              >
                All Accounts
              </button>
              {customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCustomerFilter(c.id)}
                  className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md transition-colors truncate ${
                    customerFilter === c.id
                      ? 'bg-slate-200/80 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800'
                  }`}
                >
                  {c.company}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* PANE 2: Message & Call Thread List */}
      <section className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col min-w-0 shrink-0">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {folderItems.find((f) => f.id === folder)?.label}
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setFolder('all')}
                className={`px-2 py-1 text-[11px] font-medium rounded ${
                  folder === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Focused
              </button>
              <button
                type="button"
                onClick={() => setFolder('unread')}
                className={`px-2 py-1 text-[11px] font-medium rounded ${
                  folder === 'unread'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Unread
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter messages or call logs..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#0F6CBD]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No items in this folder.
            </div>
          ) : (
            filteredList.map((comm) => {
              const isSelected = paneMode === 'read' && activeComm?.id === comm.id;
              const isUnreadOrAction = comm.status === 'unread' || comm.status === 'follow_up_needed';
              return (
                <button
                  key={comm.id}
                  type="button"
                  onClick={() => {
                    setSelectedCommId(comm.id);
                    setPaneMode('read');
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors flex flex-col gap-1 ${
                    isSelected
                      ? 'bg-[#EBF3FC] dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs truncate flex items-center gap-1.5 ${
                        isUnreadOrAction
                          ? 'font-bold text-slate-900 dark:text-slate-100'
                          : 'font-medium text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {comm.channel === 'phone' ? (
                        <Phone className="w-3 h-3 text-[#0F6CBD] shrink-0" />
                      ) : (
                        <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                      )}
                      <span className="truncate">{comm.customerName}</span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {comm.channel === 'phone'
                        ? formatSeconds(comm.callDurationSeconds)
                        : comm.direction === 'inbound'
                        ? 'In'
                        : 'Sent'}
                    </span>
                  </div>

                  <p
                    className={`text-xs truncate ${
                      isUnreadOrAction
                        ? 'font-semibold text-[#0F6CBD] dark:text-blue-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {comm.subject}
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {comm.aiSummary || comm.body}
                    </p>
                    {comm.status === 'follow_up_needed' && (
                      <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                        Follow-up
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* PANE 3: Reading / Compose / Softphone Dialer Workspace */}
      <section className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-900">
        {toast && (
          <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="px-5 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 flex items-center justify-between text-xs text-red-700 dark:text-red-300">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* READING PANE */}
        {paneMode === 'read' && (
          <>
            {!activeComm ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
                <Mail className="w-10 h-10 text-slate-300 dark:text-slate-700" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Select an email or phone log to read
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Use the folder actions on the left to draft an AI-assisted email or open the integrated phone dialer.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col overflow-y-auto">
                {/* Outlook Command Ribbon inside Reading Pane */}
                <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-slate-50/60 dark:bg-slate-950/40">
                  <button
                    type="button"
                    onClick={() =>
                      openComposeFor(
                        activeComm.customerId,
                        `Re: ${activeComm.subject.replace(/^Re:\s*/i, '')}`,
                        `Reply to ${activeComm.customerName} regarding: ${activeComm.body.slice(0, 140)}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>Reply with AI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openDialerFor(activeComm.customerId, activeComm.contactAddress)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-[#0F6CBD]" />
                    <span>Call Customer</span>
                  </button>

                  {onStartVideoCall && activeComm.customerId && (
                    <button
                      type="button"
                      onClick={() => onStartVideoCall(activeComm.customerId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Video className="w-3.5 h-3.5 text-[#0F6CBD]" />
                      <span>Video Meeting</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={creatingTaskFromRead}
                    onClick={() => handleConvertCommToTask(activeComm)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingTaskFromRead ? 'Adding...' : 'Create Task'}</span>
                  </button>

                  {activeComm.status !== 'handled' && (
                    <button
                      type="button"
                      onClick={() => onMarkCommHandled(activeComm)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Handled</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteComm(activeComm.id)}
                    className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                {/* Reading Body */}
                <div className="p-6 space-y-6">
                  <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {activeComm.subject}
                    </h2>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#EBF3FC] dark:bg-blue-950 flex items-center justify-center text-xs font-bold text-[#0F6CBD] dark:text-blue-300 shrink-0">
                          {activeComm.customerName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {activeComm.customerName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {activeComm.contactAddress} · {activeComm.direction} {activeComm.channel}
                          </p>
                        </div>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums text-right">
                        <div>Outcome: {activeComm.callOutcome.replace('_', ' ')}</div>
                        {activeComm.channel === 'phone' && (
                          <div>Duration: {formatSeconds(activeComm.callDurationSeconds)}</div>
                        )}
                      </div>
                    </div>
                  </div>

                  {activeComm.aiSummary && (
                    <div className="p-4 rounded-lg bg-[#F3F8FE] dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 space-y-1">
                      <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Meta AI Triage Summary</span>
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {activeComm.aiSummary}
                      </p>
                    </div>
                  )}

                  <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {activeComm.body}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* COMPOSE PANE */}
        {paneMode === 'compose' && (
          <div className="flex-1 flex flex-col overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Compose Message
              </h2>
              <button
                type="button"
                onClick={() => setPaneMode('read')}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Discard
              </button>
            </div>

            {customers.length === 0 ? (
              <p className="text-sm text-amber-600 dark:text-amber-400">
                Add a customer in People before sending customer emails.
              </p>
            ) : (
              <form onSubmit={handleSendEmail} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 py-1.5">
                    <span className="text-xs font-medium text-slate-500 w-10">To</span>
                    <select
                      value={effectiveCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="flex-1 text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id} className="dark:bg-slate-900">
                          {c.name} &lt;{c.email}&gt; — {c.company}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 py-1.5">
                    <span className="text-xs font-medium text-slate-500 w-10">Tone</span>
                    <select
                      value={emailTone}
                      onChange={(e) => setEmailTone(e.target.value)}
                      className="flex-1 text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                    >
                      <option value="Executive & Concise" className="dark:bg-slate-900">Executive & Concise</option>
                      <option value="Urgent SLA Recovery" className="dark:bg-slate-900">Urgent SLA Recovery</option>
                      <option value="Warm Onboarding Check-in" className="dark:bg-slate-900">Warm Onboarding Check-in</option>
                    </select>
                  </div>
                </div>

                {/* AI Assist Bar */}
                <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <input
                    type="text"
                    value={emailPrompt}
                    onChange={(e) => setEmailPrompt(e.target.value)}
                    placeholder="Ask AI to draft: e.g., Confirm Rotterdam sync fix & propose Thursday QBR"
                    className="flex-1 px-2 py-1 text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleDraftEmailWithAI}
                    disabled={assistingEmail || !emailPrompt.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{assistingEmail ? 'Drafting...' : 'Draft with AI'}</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  required
                  placeholder="Add a subject"
                  className="w-full py-2 text-sm font-medium border-b border-slate-200 dark:border-slate-800 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                />

                <textarea
                  rows={9}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  required
                  placeholder="Write your message..."
                  className="w-full py-2 text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none resize-y"
                />

                {suggestedTask && (
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createTaskWithEmail}
                      onChange={(e) => setCreateTaskWithEmail(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F6CBD]"
                    />
                    <span>
                      Schedule follow-up task: <strong>{suggestedTask.title}</strong> ({suggestedTask.priority})
                    </span>
                  </label>
                )}

                <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="submit"
                    disabled={sendingEmail || !emailSubject.trim() || !emailBody.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingEmail ? 'Sending...' : 'Send'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaneMode('read')}
                    className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* DIALER PANE */}
        {paneMode === 'dialer' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Integrated Softphone Dialer
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Place outbound customer calls, capture notes, and auto-create AI follow-up tasks.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {onStartVideoCall && effectiveCustomerId && (
                  <button
                    type="button"
                    onClick={() => onStartVideoCall(effectiveCustomerId)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Switch to Video Call</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPaneMode('read')}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Back to Thread
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5 space-y-4">
                <select
                  value={effectiveCustomerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCustomerId(id);
                    const cust = customers.find((c) => c.id === id);
                    if (cust) setDialNumber(cust.phone);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {customers.length === 0 ? (
                    <option value="">Manual Dial</option>
                  ) : (
                    customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.company}
                      </option>
                    ))
                  )}
                </select>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={dialNumber}
                      onChange={(e) => setDialNumber(e.target.value)}
                      className="w-full bg-transparent text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
                      aria-label="Phone number"
                    />
                    <button
                      type="button"
                      onClick={() => setDialNumber((p) => p.slice(0, -1))}
                      className="p-1 text-slate-400 hover:text-slate-700"
                      aria-label="Delete digit"
                    >
                      <Delete className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                    <span>{callActive ? (callPaused ? 'On Hold' : 'Connected') : 'Ready'}</span>
                    <span className={callActive ? 'text-emerald-600 font-semibold' : ''}>
                      {formatSeconds(callSeconds)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        playDtmfTone(d);
                        setDialNumber((p) => `${p}${d}`.slice(0, 24));
                      }}
                      className="h-11 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {!callActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCallSeconds(0);
                        setCallPaused(false);
                        setCallActive(true);
                      }}
                      disabled={!dialNumber.trim()}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-md"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Start Call</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setCallMuted((m) => !m)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        {callMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        <span>{callMuted ? 'Unmute' : 'Mute'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCallPaused((p) => !p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>{callPaused ? 'Resume' : 'Hold'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCallActive(false)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        <span>End</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="xl:col-span-7 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Call Notes & Outcome
                  </label>
                  <select
                    value={callOutcome}
                    onChange={(e) =>
                      setCallOutcome(
                        e.target.value as 'connected' | 'voicemail' | 'scheduled_callback'
                      )
                    }
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                  >
                    <option value="connected">Connected</option>
                    <option value="voicemail">Voicemail</option>
                    <option value="scheduled_callback">Callback Scheduled</option>
                  </select>
                </div>

                <textarea
                  rows={8}
                  value={callNotes}
                  onChange={(e) => setCallNotes(e.target.value)}
                  placeholder="Type call notes, commitments, or SLA updates..."
                  className="w-full p-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />

                <button
                  type="button"
                  onClick={handleSaveCallWithAI}
                  disabled={savingCall || !dialNumber.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{savingCall ? 'Summarizing & Logging...' : 'AI Summarize & Log Call'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
