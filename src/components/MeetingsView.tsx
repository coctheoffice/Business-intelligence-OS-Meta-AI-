import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Captions,
  Check,
  Copy,
  Download,
  Hand,
  LayoutGrid,
  Link2,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Radio,
  Send,
  Settings2,
  Smile,
  Sparkles,
  Trash2,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { Customer, Meeting, TaskItem } from '../types/os';
import { ASSET_PATHS } from '../lib/starterData';
import { requestMeetingAssist } from '../lib/aiClient';
import {
  ConferenceParticipant,
  PeerReaction,
  useConferenceRoom,
} from '../lib/useConferenceRoom';

interface MeetingsViewProps {
  customers: Customer[];
  meetings: Meeting[];
  userDisplayName: string;
  userPhotoUrl: string;
  initialCustomerId?: string | null;
  initialRoomCode?: string | null;
  globalSearch?: string;
  onCreateMeeting: (input: {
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
  }) => Promise<string>;
  onUpdateMeeting: (
    id: string,
    patch: Partial<Pick<Meeting, 'status' | 'notes' | 'aiSummary'>>
  ) => Promise<void>;
  onDeleteMeeting: (id: string) => Promise<void>;
  onCreateFollowUpTask: (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => Promise<void>;
}

interface LobbyConfig {
  roomCode: string;
  title: string;
  meetingRecordId: string | null;
  initialNotes: string;
}

const QUICK_REACTIONS = ['👍', '👏', '🎉', '✅'];

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
}

interface RemotePeerTileProps {
  participant: ConferenceParticipant;
  stream: MediaStream | undefined;
  isSpeaking: boolean;
  reaction?: PeerReaction;
  spotlight?: boolean;
  onPin?: () => void;
}

const RemotePeerTile: React.FC<RemotePeerTileProps> = ({
  participant,
  stream,
  isSpeaking,
  reaction,
  spotlight = false,
  onPin,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasVideo = Boolean(
    stream && (participant.camOn || participant.screenOn) && stream.getVideoTracks().length > 0
  );

  useEffect(() => {
    if (videoRef.current && stream && hasVideo) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, hasVideo]);

  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div
      onClick={onPin}
      className={`relative rounded-lg overflow-hidden bg-slate-900 border transition-colors flex items-center justify-center ${
        isSpeaking
          ? 'border-[#0F6CBD] ring-2 ring-[#0F6CBD]'
          : participant.handRaised
          ? 'border-amber-400'
          : 'border-slate-800'
      } ${spotlight ? 'min-h-[280px] sm:col-span-2' : 'min-h-[185px]'} ${
        onPin ? 'cursor-pointer' : ''
      }`}
    >
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className={`w-full h-full ${participant.screenOn ? 'object-contain' : 'object-cover'}`}
        />
      ) : (
        <div className="flex flex-col items-center gap-2 p-4">
          <img
            src={participant.photoUrl || ASSET_PATHS.claireAvatar}
            alt={participant.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border-2 border-slate-700"
          />
          <span className="text-xs text-slate-400">
            {participant.micOn ? (isSpeaking ? 'Speaking' : 'Audio connected') : 'Muted · Camera off'}
          </span>
        </div>
      )}

      {reaction && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-slate-950/90 border border-slate-700 text-base shadow-sm">
          {reaction.emoji}
        </div>
      )}

      {participant.handRaised && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500/90 text-slate-950 text-[11px] font-semibold inline-flex items-center gap-1">
          <Hand className="w-3 h-3" />
          <span>Hand raised</span>
        </div>
      )}

      {participant.screenOn && (
        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0F6CBD]/90 text-white text-[11px] font-medium">
          Sharing screen
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-xs">
        <span className="px-2 py-0.5 bg-slate-950/80 rounded text-white truncate">
          {participant.displayName}
        </span>
        <span className="px-1.5 py-0.5 bg-slate-950/80 rounded">
          {participant.micOn ? (
            <Mic className={`w-3.5 h-3.5 ${isSpeaking ? 'text-[#4EA8DE]' : 'text-emerald-400'}`} />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-red-400" />
          )}
        </span>
      </div>
    </div>
  );
};

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  customers,
  meetings,
  userDisplayName,
  userPhotoUrl,
  initialCustomerId,
  initialRoomCode,
  globalSearch = '',
  onCreateMeeting,
  onUpdateMeeting,
  onDeleteMeeting,
  onCreateFollowUpTask,
}) => {
  const conference = useConferenceRoom();

  const [filterTab, setFilterTab] = useState<'all' | 'upcoming' | 'ended'>('all');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>(meetings[0]?.id || '');
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode || '');

  // Pre-Join Lobby state
  const [lobbyConfig, setLobbyConfig] = useState<LobbyConfig | null>(null);
  const [lobbyName, setLobbyName] = useState(userDisplayName);

  // Schedule form state
  const [title, setTitle] = useState('');
  const [customerId, setCustomerId] = useState<string>(
    initialCustomerId || customers[0]?.id || 'internal'
  );
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('11:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [participantsInput, setParticipantsInput] = useState('');
  const [agenda, setAgenda] = useState('');
  const [addToCalendar, setAddToCalendar] = useState(true);
  const [generatingAgenda, setGeneratingAgenda] = useState(false);
  const [savingMeeting, setSavingMeeting] = useState(false);

  // Live Conference UI state
  const [activeMeetingRecordId, setActiveMeetingRecordId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [rightSubTab, setRightSubTab] = useState<'people' | 'chat' | 'notes' | 'agenda'>('chat');
  const [notesMode, setNotesMode] = useState<'notes' | 'transcript'>('notes');
  const [layoutMode, setLayoutMode] = useState<'gallery' | 'spotlight'>('gallery');
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [showReactionsBar, setShowReactionsBar] = useState(false);
  const [showDevicesBar, setShowDevicesBar] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [copiedState, setCopiedState] = useState<'code' | 'link' | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const lobbyVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const initializedRoomParamRef = useRef<string | null>(null);
  const joiningRecordIdRef = useRef<string | null>(null);

  const effectiveCustomerId = customerId || customers[0]?.id || 'internal';

  useEffect(() => {
    setLobbyName(userDisplayName);
  }, [userDisplayName]);

  useEffect(() => {
    if (initialCustomerId) {
      setCustomerId(initialCustomerId);
      const cust = customers.find((c) => c.id === initialCustomerId);
      if (cust) {
        setTitle(`Conference Sync — ${cust.company}`);
        setParticipantsInput(`${userDisplayName}, ${cust.name}`);
      }
      setShowScheduleForm(true);
    }
  }, [initialCustomerId, customers, userDisplayName]);

  // Open Pre-Join Lobby automatically when arriving via ?room=OUT-XXXX-XXXX invite link
  useEffect(() => {
    const code = initialRoomCode?.trim().toUpperCase();
    if (!code || initializedRoomParamRef.current === code) return;
    initializedRoomParamRef.current = code;
    setJoinCodeInput(code);
    const matching = meetings.find((m) => m.roomCode.toUpperCase() === code);
    setShowScheduleForm(false);
    setLobbyConfig({
      roomCode: code,
      title: matching?.title || `Conference Room ${code}`,
      meetingRecordId: matching?.id || null,
      initialNotes: matching?.notes || '',
    });
    void conference.startLobbyPreview({ enableMic: true, enableCam: false });
  }, [initialRoomCode, meetings, conference.startLobbyPreview]);

  // Bind local camera stream to <video> in either Lobby or Live Room
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = conference.localCameraStream;
    }
    if (lobbyVideoRef.current) {
      lobbyVideoRef.current.srcObject = conference.localCameraStream;
    }
  }, [conference.localCameraStream, conference.roomCode, conference.camOn, lobbyConfig]);

  useEffect(() => {
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = conference.localScreenStream;
    }
  }, [conference.localScreenStream, conference.roomCode, conference.screenOn]);

  useEffect(() => {
    if (conference.roomCode) {
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [conference.roomCode]);

  const filteredMeetings = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return meetings.filter((m) => {
      if (filterTab === 'upcoming' && m.status === 'ended') return false;
      if (filterTab === 'ended' && m.status !== 'ended') return false;
      if (q) {
        const hay = `${m.title} ${m.customerName} ${m.roomCode} ${m.participants.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [meetings, filterTab, globalSearch]);

  const activeMeeting =
    filteredMeetings.find((m) => m.id === selectedMeetingId) || filteredMeetings[0] || null;

  const liveMeetingRecord =
    meetings.find((m) => m.id === activeMeetingRecordId) ||
    meetings.find((m) => conference.roomCode && m.roomCode === conference.roomCode) ||
    null;

  const remoteParticipants = conference.participants.filter(
    (p) => p.peerId !== conference.selfPeerId
  );

  const openLobbyForMeeting = async (m: Meeting) => {
    setError(null);
    setSelectedMeetingId(m.id);
    setShowScheduleForm(false);
    setLobbyConfig({
      roomCode: m.roomCode,
      title: m.title,
      meetingRecordId: m.id,
      initialNotes: m.notes || '',
    });
    await conference.startLobbyPreview({ enableMic: true, enableCam: false });
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode) return;
    setError(null);
    const matching = meetings.find((m) => m.roomCode.toUpperCase() === cleanCode);
    setShowScheduleForm(false);
    setLobbyConfig({
      roomCode: cleanCode,
      title: matching?.title || `Conference Room ${cleanCode}`,
      meetingRecordId: matching?.id || null,
      initialNotes: matching?.notes || '',
    });
    await conference.startLobbyPreview({ enableMic: true, enableCam: false });
  };

  const handleConfirmLobbyJoin = async () => {
    if (!lobbyConfig) return;
    const cfg = lobbyConfig;
    setLobbyConfig(null);
    setElapsedSeconds(0);
    setActiveMeetingRecordId(cfg.meetingRecordId);
    await conference.joinRoom({
      roomCode: cfg.roomCode,
      title: cfg.title,
      displayName: lobbyName.trim() || userDisplayName,
      photoUrl: userPhotoUrl,
      startWithMic: conference.micOn,
      startWithVideo: conference.camOn,
      initialNotes: cfg.initialNotes,
    });
    if (cfg.meetingRecordId) {
      const rec = meetings.find((m) => m.id === cfg.meetingRecordId);
      if (rec && rec.status !== 'live') {
        await onUpdateMeeting(rec.id, { status: 'live' });
      }
    }
  };

  const handleCancelLobby = () => {
    conference.stopAllMedia();
    setLobbyConfig(null);
  };

  const handleMeetNow = async () => {
    setError(null);
    setLobbyConfig(null);
    const cust = customers.find((c) => c.id === effectiveCustomerId);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const participants = cust ? [userDisplayName, cust.name] : [userDisplayName, 'Operations Team'];
    setSavingMeeting(true);
    try {
      const id = await onCreateMeeting({
        customerId: cust?.id || 'internal',
        customerName: cust?.company || 'Internal Team',
        title: cust ? `Conference Call — ${cust.company}` : 'Live Team Conference',
        scheduledDate: new Date().toISOString().slice(0, 10),
        startTime: nowTime,
        durationMinutes: 45,
        participants,
        agenda: '1. Review active workflow status\n2. Resolve open SLA items\n3. Confirm action owners',
        status: 'live',
        addToCalendar: false,
      });
      setSelectedMeetingId(id);
      setActiveMeetingRecordId(id);
      setElapsedSeconds(0);
      setShowScheduleForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start instant conference.');
    } finally {
      setSavingMeeting(false);
    }
  };

  useEffect(() => {
    if (!activeMeetingRecordId || conference.roomCode || lobbyConfig) return;
    if (joiningRecordIdRef.current === activeMeetingRecordId) return;
    const target = meetings.find((m) => m.id === activeMeetingRecordId);
    if (target && target.status === 'live') {
      joiningRecordIdRef.current = activeMeetingRecordId;
      void conference.joinRoom({
        roomCode: target.roomCode,
        title: target.title,
        displayName: userDisplayName,
        photoUrl: userPhotoUrl,
        startWithMic: true,
        startWithVideo: true,
        initialNotes: target.notes || '',
      });
    }
  }, [
    activeMeetingRecordId,
    conference.roomCode,
    conference.joinRoom,
    lobbyConfig,
    meetings,
    userDisplayName,
    userPhotoUrl,
  ]);

  const handleGenerateAgenda = async () => {
    if (!title.trim()) {
      setError('Enter a meeting title before generating an agenda.');
      return;
    }
    setError(null);
    setGeneratingAgenda(true);
    try {
      const cust = customers.find((c) => c.id === effectiveCustomerId);
      const participants = participantsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await requestMeetingAssist({
        mode: 'generate_agenda',
        title: title.trim(),
        company: cust?.company || 'Internal Team',
        participants: participants.length > 0 ? participants : [userDisplayName],
        notesOrContext: agenda.trim(),
      });
      setAgenda(res.agenda || res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meta AI agenda generation failed.');
    } finally {
      setGeneratingAgenda(false);
    }
  };

  const handleCreateScheduledMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);
    setSavingMeeting(true);
    try {
      const cust = customers.find((c) => c.id === effectiveCustomerId);
      const parsedParticipants = participantsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const finalParticipants =
        parsedParticipants.length > 0
          ? parsedParticipants
          : [userDisplayName, cust?.name || 'Operations Team'];

      const id = await onCreateMeeting({
        customerId: cust?.id || 'internal',
        customerName: cust?.company || 'Internal Team',
        title: title.trim(),
        scheduledDate,
        startTime,
        durationMinutes,
        participants: finalParticipants,
        agenda: agenda.trim() || '1. Status alignment\n2. Workflow review\n3. Action items',
        status: 'scheduled',
        addToCalendar,
      });

      setSelectedMeetingId(id);
      setTitle('');
      setAgenda('');
      setParticipantsInput('');
      setShowScheduleForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule meeting.');
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleLeaveConference = () => {
    conference.leaveRoom();
    joiningRecordIdRef.current = null;
    setActiveMeetingRecordId(null);
    setPinnedPeerId(null);
    setShowDevicesBar(false);
    setShowReactionsBar(false);
  };

  const handleEndAndSummarize = async () => {
    if (!conference.roomCode) return;
    setSummarizing(true);
    setError(null);
    try {
      const meetingTitle =
        liveMeetingRecord?.title || conference.roomTitle || `Conference ${conference.roomCode}`;
      const companyName = liveMeetingRecord?.customerName || 'Conference Team';
      const participantNames =
        conference.participants.length > 0
          ? conference.participants.map((p) => p.displayName)
          : liveMeetingRecord?.participants || [userDisplayName];

      const combinedNotes = [
        conference.sharedNotes.trim(),
        conference.transcripts.length > 0
          ? `Transcript:\n${conference.transcripts
              .map((t) => `[${t.speakerName} ${t.time}]: ${t.text}`)
              .join('\n')}`
          : '',
        conference.chatMessages.length > 0
          ? `Chat:\n${conference.chatMessages
              .map((c) => `[${c.senderName} ${c.time}]: ${c.text}`)
              .join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await requestMeetingAssist({
        mode: 'summarize_meeting',
        title: meetingTitle,
        company: companyName,
        participants: participantNames,
        notesOrContext: combinedNotes || liveMeetingRecord?.agenda || 'Live team conference call.',
      });

      if (liveMeetingRecord) {
        await onUpdateMeeting(liveMeetingRecord.id, {
          status: 'ended',
          notes: (combinedNotes || 'Completed live conference call.').slice(0, 4000),
          aiSummary: (res.summary || 'Conference call completed.').slice(0, 1000),
        });
      }

      const validPriorities: TaskItem['priority'][] = ['urgent', 'high', 'medium', 'low'];
      for (const item of (res.actionItems || []).slice(0, 2)) {
        await onCreateFollowUpTask({
          customerId: liveMeetingRecord?.customerId || 'general',
          customerName: companyName,
          title: item.title.slice(0, 180),
          description: `Action item from conference: ${meetingTitle}`,
          priority: validPriorities.includes(item.priority) ? item.priority : 'medium',
          dueDate: new Date().toISOString().slice(0, 10),
          durationMinutes: Math.min(240, Math.max(15, item.durationMinutes || 30)),
        });
      }

      conference.leaveRoom();
      joiningRecordIdRef.current = null;
      setActiveMeetingRecordId(null);
      setPinnedPeerId(null);
      setShowDevicesBar(false);
      setShowReactionsBar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to summarize conference.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    conference.sendChatMessage(chatInput);
    setChatInput('');
  };

  const copyRoomCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedState('code');
    setTimeout(() => setCopiedState(null), 1800);
  };

  const copyInviteLink = (code: string) => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url);
    setCopiedState('link');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const latestCaption =
    conference.interimCaption ||
    (conference.transcripts.length > 0
      ? `${conference.transcripts[conference.transcripts.length - 1].speakerName}: ${
          conference.transcripts[conference.transcripts.length - 1].text
        }`
      : '');

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[680px] lg:h-[calc(100vh-112px)]">
      {/* LEFT PANE: Conference Rooms, Join by Code & Schedule */}
      <aside className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Conference &amp; Video Calls
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Multi-party WebRTC studio, captions &amp; Meta AI notes
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleMeetNow}
              disabled={savingMeeting}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Start Conference</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLobbyConfig(null);
                setShowScheduleForm(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Schedule</span>
            </button>
          </div>

          <form onSubmit={handleJoinByCode} className="flex items-center gap-1.5">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Room code (e.g. OUT-4B2K)"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono uppercase bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:normal-case placeholder:font-sans"
            />
            <button
              type="submit"
              disabled={!joinCodeInput.trim()}
              className="px-3 py-1.5 text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 disabled:opacity-50 rounded-md whitespace-nowrap"
            >
              Join
            </button>
          </form>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md">
            {(['all', 'upcoming', 'ended'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={`flex-1 py-1 text-[11px] font-medium rounded capitalize transition-colors ${
                  filterTab === tab
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {filteredMeetings.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Video className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No scheduled meetings yet. Start a conference or join by room code above.
              </p>
            </div>
          ) : (
            filteredMeetings.map((m) => {
              const isSelected = !showScheduleForm && !lobbyConfig && activeMeeting?.id === m.id;
              const isCurrentlyLiveHere = conference.roomCode === m.roomCode;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setShowScheduleForm(false);
                    setLobbyConfig(null);
                    setSelectedMeetingId(m.id);
                  }}
                  className={`w-full text-left px-4 py-3.5 space-y-1 transition-colors ${
                    isSelected
                      ? 'bg-[#EBF3FC] dark:bg-blue-950/40'
                      : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {m.title}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase shrink-0 ${
                        isCurrentlyLiveHere || m.status === 'live'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : m.status === 'scheduled'
                          ? 'text-[#0F6CBD] dark:text-blue-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {isCurrentlyLiveHere ? 'Connected' : m.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {m.customerName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {m.scheduledDate} {m.startTime}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {m.roomCode} · {m.participants.length} invited · {m.durationMinutes}m
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Live Room / Pre-Join Lobby / Schedule Form / Meeting Brief */}
      <section className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {error && (
          <div className="px-5 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* MODE 1: LIVE CONFERENCE STUDIO */}
        {conference.roomCode ? (
          <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
            {/* Video Stage */}
            <div className="flex-1 bg-slate-950 text-white flex flex-col justify-between p-4 min-h-[420px]">
              {/* Top Conference Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {liveMeetingRecord?.title || conference.roomTitle}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-emerald-400 shrink-0">
                      {conference.reconnecting
                        ? 'Reconnecting...'
                        : conference.connected
                        ? `${conference.participants.length} live`
                        : 'Connecting...'}
                    </span>
                    {conference.isRecording && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-red-400 shrink-0">
                        <Radio className="w-3 h-3" />
                        <span>REC {formatElapsed(conference.recordingSeconds)}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    {liveMeetingRecord?.customerName || 'Conference Room'} · {conference.roomCode}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {conference.recordingUrl && !conference.isRecording && (
                    <a
                      href={conference.recordingUrl}
                      download={`conference-${conference.roomCode}.webm`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-emerald-600 hover:bg-emerald-700 rounded text-white font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Recording</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setLayoutMode((prev) => (prev === 'gallery' ? 'spotlight' : 'gallery'))
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
                  >
                    {layoutMode === 'gallery' ? (
                      <Maximize2 className="w-3.5 h-3.5" />
                    ) : (
                      <LayoutGrid className="w-3.5 h-3.5" />
                    )}
                    <span>{layoutMode === 'gallery' ? 'Spotlight' : 'Gallery'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => copyRoomCode(conference.roomCode!)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 rounded text-slate-200 font-mono whitespace-nowrap"
                  >
                    {copiedState === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedState === 'code' ? 'Copied' : conference.roomCode}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => copyInviteLink(conference.roomCode!)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded text-white font-medium whitespace-nowrap"
                  >
                    {copiedState === 'link' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedState === 'link' ? 'Invite Copied' : 'Copy Invite Link'}</span>
                  </button>

                  <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400 pl-1">
                    {formatElapsed(elapsedSeconds)}
                  </span>
                </div>
              </div>

              {conference.mediaNotice && (
                <div className="my-2 px-3 py-1.5 rounded bg-slate-800/90 text-xs text-slate-300">
                  {conference.mediaNotice}
                </div>
              )}

              {/* Device Selector Bar when toggled */}
              {showDevicesBar && (
                <div className="my-2 p-3 rounded-lg bg-slate-900 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Microphone Input</label>
                    <select
                      value={conference.selectedAudioDeviceId}
                      onChange={(e) => void conference.switchAudioDevice(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-slate-200"
                    >
                      {conference.audioDevices.length === 0 ? (
                        <option value="">Default Microphone</option>
                      ) : (
                        conference.audioDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Microphone ${idx + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Camera Input</label>
                    <select
                      value={conference.selectedVideoDeviceId}
                      onChange={(e) => void conference.switchVideoDevice(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-slate-200"
                    >
                      {conference.videoDevices.length === 0 ? (
                        <option value="">Default Camera</option>
                      ) : (
                        conference.videoDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Camera ${idx + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
              )}

              {/* Multi-Party Video Grid */}
              <div
                className={`flex-1 py-4 grid gap-3 items-stretch overflow-y-auto ${
                  layoutMode === 'spotlight'
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : remoteParticipants.length <= 3
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {/* Local Screen Share Tile */}
                {conference.screenOn && (
                  <div className="sm:col-span-2 relative rounded-lg overflow-hidden bg-slate-900 border border-blue-500/60 min-h-[220px]">
                    <video
                      ref={screenVideoRef}
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain max-h-72"
                    />
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 text-[11px] bg-slate-950/80 rounded text-white">
                      Your Shared Screen
                    </span>
                  </div>
                )}

                {/* Local Participant Tile */}
                <div
                  className={`relative rounded-lg overflow-hidden bg-slate-900 border transition-colors ${
                    conference.speakingPeerIds[conference.selfPeerId]
                      ? 'border-[#0F6CBD] ring-2 ring-[#0F6CBD]'
                      : conference.handRaised
                      ? 'border-amber-400'
                      : 'border-slate-800'
                  } flex items-center justify-center min-h-[185px]`}
                >
                  {conference.camOn && conference.localCameraStream ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-4">
                      <img
                        src={userPhotoUrl || ASSET_PATHS.userAvatar}
                        alt={lobbyName || userDisplayName}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-full object-cover border-2 border-slate-700"
                      />
                      <span className="text-xs text-slate-400">
                        {conference.camOn ? 'Initializing camera...' : 'Camera off'}
                      </span>
                    </div>
                  )}

                  {conference.peerReactions[conference.selfPeerId] && (
                    <div className="absolute top-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-slate-950/90 border border-slate-700 text-base shadow-sm">
                      {conference.peerReactions[conference.selfPeerId].emoji}
                    </div>
                  )}

                  {conference.handRaised && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500/90 text-slate-950 text-[11px] font-semibold inline-flex items-center gap-1">
                      <Hand className="w-3 h-3" />
                      <span>Hand raised</span>
                    </div>
                  )}

                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-xs">
                    <span className="px-2 py-0.5 bg-slate-950/80 rounded text-white truncate">
                      {lobbyName || userDisplayName} (You)
                    </span>
                    <span className="px-1.5 py-0.5 bg-slate-950/80 rounded inline-flex items-center gap-1">
                      {conference.micOn ? (
                        <Mic
                          className={`w-3.5 h-3.5 ${
                            conference.speakingPeerIds[conference.selfPeerId]
                              ? 'text-[#4EA8DE]'
                              : 'text-emerald-400'
                          }`}
                        />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 text-red-400" />
                      )}
                    </span>
                  </div>
                </div>

                {/* Live Connected Remote Peers */}
                {remoteParticipants.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-3 min-h-[185px]">
                    <Users className="w-7 h-7 text-slate-500" />
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-200">
                        Waiting for conference attendees
                      </p>
                      <p className="text-[11px] text-slate-400 max-w-xs">
                        Share room code <span className="font-mono text-white">{conference.roomCode}</span> or copy the invite link to connect live audio, video, and screen sharing.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyInviteLink(conference.roomCode!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-md"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{copiedState === 'link' ? 'Copied Invite Link' : 'Copy Invite Link'}</span>
                    </button>
                  </div>
                ) : (
                  remoteParticipants.map((peer) => {
                    const isSpeaking = Boolean(conference.speakingPeerIds[peer.peerId]);
                    return (
                      <RemotePeerTile
                        key={peer.peerId}
                        participant={peer}
                        stream={conference.remoteStreams[peer.peerId]}
                        isSpeaking={isSpeaking}
                        reaction={conference.peerReactions[peer.peerId]}
                        spotlight={
                          layoutMode === 'spotlight' &&
                          (pinnedPeerId === peer.peerId || peer.screenOn || isSpeaking)
                        }
                        onPin={() =>
                          setPinnedPeerId((prev) => (prev === peer.peerId ? null : peer.peerId))
                        }
                      />
                    );
                  })
                )}
              </div>

              {/* Live Captions Bar */}
              {(conference.captionsOn || latestCaption) && (
                <div className="mb-2 px-3 py-2 rounded-md bg-slate-900/95 border border-slate-800 text-xs text-slate-100 flex items-center justify-between gap-3">
                  <span className="truncate">
                    {latestCaption || 'Listening for speech captions...'}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">CC</span>
                </div>
              )}

              {/* Quick Reactions Popover Bar */}
              {showReactionsBar && (
                <div className="mb-2 flex items-center justify-center gap-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700">
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          conference.sendReaction(emoji);
                          setShowReactionsBar(false);
                        }}
                        className="px-2 py-1 text-base hover:bg-slate-800 rounded transition-colors"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Conference Control Dock */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void conference.toggleMic()}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.micOn
                      ? 'bg-slate-800 hover:bg-slate-700 text-white'
                      : 'bg-red-600/20 text-red-300 border border-red-500/40'
                  }`}
                >
                  {conference.micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{conference.micOn ? 'Mute' : 'Unmute'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void conference.toggleCamera()}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.camOn
                      ? 'bg-[#0F6CBD] text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {conference.camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  <span>{conference.camOn ? 'Camera On' : 'Start Video'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void conference.toggleScreenShare()}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.screenOn
                      ? 'bg-[#0F6CBD] text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {conference.screenOn ? (
                    <MonitorOff className="w-4 h-4" />
                  ) : (
                    <MonitorUp className="w-4 h-4" />
                  )}
                  <span>{conference.screenOn ? 'Stop Share' : 'Share Screen'}</span>
                </button>

                <button
                  type="button"
                  onClick={conference.toggleCaptions}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.captionsOn
                      ? 'bg-[#0F6CBD] text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  <Captions className="w-4 h-4" />
                  <span>Captions</span>
                </button>

                <button
                  type="button"
                  onClick={conference.toggleRecording}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.isRecording
                      ? 'bg-red-600/25 text-red-300 border border-red-500/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  <Radio className="w-4 h-4" />
                  <span>{conference.isRecording ? 'Stop Rec' : 'Record'}</span>
                </button>

                <button
                  type="button"
                  onClick={conference.toggleHandRaise}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    conference.handRaised
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>{conference.handRaised ? 'Lower' : 'Raise'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowReactionsBar((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors whitespace-nowrap"
                >
                  <Smile className="w-4 h-4" />
                  <span>React</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDevicesBar((s) => !s)}
                  aria-label="Audio and video devices"
                  title="Audio & Video Devices"
                  className={`p-2 text-xs rounded-lg transition-colors ${
                    showDevicesBar
                      ? 'bg-[#0F6CBD] text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  <Settings2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleLeaveConference}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Leave</span>
                </button>

                <button
                  type="button"
                  onClick={handleEndAndSummarize}
                  disabled={summarizing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{summarizing ? 'Summarizing...' : 'End & Summarize'}</span>
                </button>
              </div>
            </div>

            {/* Right Conference Collaboration Panel */}
            <aside className="w-full xl:w-80 border-t xl:border-t-0 xl:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col shrink-0">
              <div className="p-2 border-b border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-1">
                {(['people', 'chat', 'notes', 'agenda'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRightSubTab(tab)}
                    className={`py-1.5 text-[11px] font-medium rounded capitalize transition-colors ${
                      rightSubTab === tab
                        ? 'bg-[#EBF3FC] dark:bg-blue-950/60 text-[#0F6CBD] dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab === 'people' ? `People (${conference.participants.length})` : tab}
                  </button>
                ))}
              </div>

              {rightSubTab === 'people' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Connected Live ({conference.participants.length})
                    </p>
                    <div className="space-y-2">
                      {conference.participants.map((p) => {
                        const speaking = Boolean(conference.speakingPeerIds[p.peerId]);
                        return (
                          <div
                            key={p.peerId}
                            className={`flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border ${
                              speaking
                                ? 'border-[#0F6CBD]'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={p.photoUrl || ASSET_PATHS.userAvatar}
                                alt={p.displayName}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-full object-cover shrink-0"
                              />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                                {p.displayName}
                                {p.peerId === conference.selfPeerId ? ' (You)' : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {p.handRaised && <Hand className="w-3.5 h-3.5 text-amber-500" />}
                              {p.camOn ? (
                                <Video className="w-3.5 h-3.5 text-[#0F6CBD]" />
                              ) : (
                                <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              {p.micOn ? (
                                <Mic
                                  className={`w-3.5 h-3.5 ${
                                    speaking ? 'text-[#0F6CBD]' : 'text-emerald-500'
                                  }`}
                                />
                              ) : (
                                <MicOff className="w-3.5 h-3.5 text-red-400" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {liveMeetingRecord && liveMeetingRecord.participants.length > 0 && (
                    <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Invited Roster
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {liveMeetingRecord.participants.join(' · ')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {rightSubTab === 'chat' && (
                <div className="flex-1 flex flex-col min-h-[260px]">
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {conference.chatMessages.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Live conference chat messages sync in real time with everyone in room{' '}
                        <span className="font-mono">{conference.roomCode}</span>.
                      </p>
                    ) : (
                      conference.chatMessages.map((msg) => (
                        <div key={msg.id} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {msg.senderName}
                              {msg.senderId === conference.selfPeerId ? ' (You)' : ''}
                            </span>
                            <span className="font-mono tabular-nums">{msg.time}</span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-200">{msg.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={handleSendChat}
                    className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message conference..."
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                    />
                    <button
                      type="submit"
                      className="p-1.5 text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
                      aria-label="Send message"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}

              {rightSubTab === 'notes' && (
                <div className="flex-1 p-4 flex flex-col gap-3 min-h-[260px]">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                    <button
                      type="button"
                      onClick={() => setNotesMode('notes')}
                      className={`flex-1 py-1 text-[11px] font-medium rounded ${
                        notesMode === 'notes'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Shared Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotesMode('transcript')}
                      className={`flex-1 py-1 text-[11px] font-medium rounded ${
                        notesMode === 'transcript'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Transcript ({conference.transcripts.length})
                    </button>
                  </div>

                  {notesMode === 'notes' ? (
                    <>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Shared notes sync across attendees and feed Meta AI wrap-up summaries.
                      </p>
                      <textarea
                        value={conference.sharedNotes}
                        onChange={(e) => conference.updateSharedNotes(e.target.value)}
                        placeholder="Capture decisions, blockers, and owner commitments..."
                        className="flex-1 min-h-[200px] w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 resize-none"
                      />
                    </>
                  ) : (
                    <div className="flex-1 overflow-y-auto space-y-2.5">
                      {conference.transcripts.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">
                          Enable Captions in the control dock to record a live multi-speaker transcript.
                        </p>
                      ) : (
                        conference.transcripts.map((t) => (
                          <div key={t.id} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {t.speakerName}
                              </span>
                              <span className="font-mono tabular-nums">{t.time}</span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-200">{t.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {rightSubTab === 'agenda' && (
                <div className="flex-1 p-4 overflow-y-auto space-y-2">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Conference Agenda
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">
                    {liveMeetingRecord?.agenda ||
                      '1. Team status alignment\n2. Workflow and SLA review\n3. Next action owners'}
                  </p>
                </div>
              )}
            </aside>
          </div>
        ) : lobbyConfig ? (
          /* MODE 2: PRE-JOIN STUDIO LOBBY (GREEN ROOM) */
          <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
            <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              {/* Camera Preview */}
              <div className="md:col-span-7 bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex flex-col justify-between min-h-[300px]">
                <div className="flex-1 relative flex items-center justify-center p-4">
                  {conference.camOn && conference.localCameraStream ? (
                    <video
                      ref={lobbyVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full max-h-[260px] object-cover rounded-lg"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2.5">
                      <img
                        src={userPhotoUrl || ASSET_PATHS.userAvatar}
                        alt={lobbyName}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-full object-cover border-2 border-slate-700"
                      />
                      <span className="text-xs text-slate-400">Camera is off</span>
                    </div>
                  )}
                </div>

                {/* Lobby Media Controls & Live Mic Meter */}
                <div className="p-3 bg-slate-900 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void conference.toggleMic()}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                          conference.micOn
                            ? 'bg-slate-800 text-white hover:bg-slate-700'
                            : 'bg-red-600/20 text-red-300 border border-red-500/40'
                        }`}
                      >
                        {conference.micOn ? (
                          <Mic className="w-3.5 h-3.5" />
                        ) : (
                          <MicOff className="w-3.5 h-3.5" />
                        )}
                        <span>{conference.micOn ? 'Mic On' : 'Mic Off'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void conference.toggleCamera()}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                          conference.camOn
                            ? 'bg-[#0F6CBD] text-white'
                            : 'bg-slate-800 text-white hover:bg-slate-700'
                        }`}
                      >
                        {conference.camOn ? (
                          <Video className="w-3.5 h-3.5" />
                        ) : (
                          <VideoOff className="w-3.5 h-3.5" />
                        )}
                        <span>{conference.camOn ? 'Camera On' : 'Camera Off'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 w-28">
                      <span className="text-[10px] font-mono text-slate-400">MIC</span>
                      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-100"
                          style={{ width: `${conference.localAudioLevel}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  {conference.mediaNotice && (
                    <p className="text-[11px] text-amber-300">{conference.mediaNotice}</p>
                  )}
                </div>
              </div>

              {/* Pre-Join Settings & Join CTA */}
              <div className="md:col-span-5 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-400 font-mono">
                      Room {lobbyConfig.roomCode}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {lobbyConfig.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Check your audio and video devices before entering the live conference.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={lobbyName}
                      onChange={(e) => setLobbyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Microphone
                    </label>
                    <select
                      value={conference.selectedAudioDeviceId}
                      onChange={(e) => void conference.switchAudioDevice(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      {conference.audioDevices.length === 0 ? (
                        <option value="">Default System Microphone</option>
                      ) : (
                        conference.audioDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Microphone ${idx + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Camera
                    </label>
                    <select
                      value={conference.selectedVideoDeviceId}
                      onChange={(e) => void conference.switchVideoDevice(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      {conference.videoDevices.length === 0 ? (
                        <option value="">Default Camera</option>
                      ) : (
                        conference.videoDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Camera ${idx + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmLobbyJoin()}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Video className="w-4 h-4" />
                    <span>Join Conference Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelLobby}
                    className="px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : showScheduleForm ? (
          /* MODE 3: SCHEDULE CONFERENCE MEETING FORM */
          <div className="flex-1 overflow-y-auto p-6">
            <form onSubmit={handleCreateScheduledMeeting} className="max-w-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Schedule Conference &amp; Video Meeting
                </h2>
                <button
                  type="button"
                  onClick={() => setShowScheduleForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Cancel
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Conference Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="e.g., Weekly Operations & Customer SLA Conference"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Customer / Account Context
                  </label>
                  <select
                    value={effectiveCustomerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="internal">Internal Team Operations</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company} ({c.name})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Participants (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={participantsInput}
                    onChange={(e) => setParticipantsInput(e.target.value)}
                    placeholder="e.g., Alex Mercer, Claire Vance, Engineering Lead"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Date
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Duration
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Agenda
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateAgenda}
                    disabled={generatingAgenda || !title.trim()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 bg-[#EBF3FC] dark:bg-blue-950/60 hover:bg-blue-100 disabled:opacity-50 rounded-md"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingAgenda ? 'Drafting...' : 'Generate Agenda with Meta AI'}</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={agenda}
                  onChange={(e) => setAgenda(e.target.value)}
                  placeholder="Outline discussion topics or generate automatically with Meta AI..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addToCalendar}
                  onChange={(e) => setAddToCalendar(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F6CBD]"
                />
                <span>Reserve time block in Outlook Calendar</span>
              </label>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingMeeting || !title.trim()}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md"
                >
                  {savingMeeting ? 'Scheduling...' : 'Create Conference Room'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowScheduleForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        ) : !activeMeeting ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
            <Video className="w-10 h-10 text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Start a live conference call or join by room code
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Outlook OS Conference Rooms provide pre-join device checks, multi-party WebRTC video, screen sharing, live captions, recording, and Meta AI wrap-up summaries.
            </p>
          </div>
        ) : (
          /* MODE 4: SELECTED CONFERENCE BRIEF & PRE-JOIN LOBBY TRIGGER */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-400">
                  {activeMeeting.customerName} · Room {activeMeeting.roomCode}
                </p>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeMeeting.title}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {activeMeeting.scheduledDate} at {activeMeeting.startTime}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeMeeting.durationMinutes} min</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{activeMeeting.status}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyInviteLink(activeMeeting.roomCode)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                >
                  {copiedState === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedState === 'link' ? 'Invite Copied' : 'Copy Invite Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void openLobbyForMeeting(activeMeeting)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>
                    {activeMeeting.status === 'ended' ? 'Rejoin Conference' : 'Join Live Conference'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteMeeting(activeMeeting.id)}
                  aria-label={`Delete ${activeMeeting.title}`}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-md"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#0F6CBD]" />
                <span>Invited Participants ({activeMeeting.participants.length})</span>
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {activeMeeting.participants.join(' · ')}
              </p>
            </div>

            {activeMeeting.aiSummary && (
              <div className="p-4 rounded-lg bg-[#F3F8FE] dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Meta AI Conference Summary</span>
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeMeeting.aiSummary}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#0F6CBD]" />
                <span>Agenda</span>
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">
                {activeMeeting.agenda}
              </p>
            </div>

            {activeMeeting.notes && (
              <div className="space-y-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Conference Notes &amp; Transcript
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">
                  {activeMeeting.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
