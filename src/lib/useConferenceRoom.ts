import { useCallback, useEffect, useRef, useState } from 'react';

export interface ConferenceParticipant {
  peerId: string;
  displayName: string;
  photoUrl: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  handRaised: boolean;
  joinedAt: number;
}

export interface ConferenceChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  time: string;
  text: string;
}

export interface ConferenceTranscriptEntry {
  id: string;
  speakerId: string;
  speakerName: string;
  time: string;
  text: string;
}

export interface PeerReaction {
  emoji: string;
  displayName: string;
  timestamp: number;
}

export interface JoinConferenceOptions {
  roomCode: string;
  title: string;
  displayName: string;
  photoUrl: string;
  startWithMic?: boolean;
  startWithVideo?: boolean;
  initialNotes?: string;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function makePeerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `peer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useConferenceRoom() {
  const peerIdRef = useRef<string>(makePeerId());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionalLeaveRef = useRef<boolean>(false);
  const activeJoinOptionsRef = useRef<JoinConferenceOptions | null>(null);

  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());

  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const localVideoStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserMapRef = useRef<Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; data: Uint8Array<ArrayBuffer> }>>(new Map());
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomTitle, setRoomTitle] = useState<string>('');
  const [participants, setParticipants] = useState<ConferenceParticipant[]>([]);
  const [chatMessages, setChatMessages] = useState<ConferenceChatMessage[]>([]);
  const [transcripts, setTranscripts] = useState<ConferenceTranscriptEntry[]>([]);
  const [interimCaption, setInterimCaption] = useState<string>('');
  const [sharedNotes, setSharedNotes] = useState<string>('');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>('');
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>('');

  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [speakingPeerIds, setSpeakingPeerIds] = useState<Record<string, boolean>>({});
  const [peerReactions, setPeerReactions] = useState<Record<string, PeerReaction>>({});
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const screenOnRef = useRef(screenOn);
  const handRaisedRef = useRef(handRaised);
  const captionsOnRef = useRef(captionsOn);
  micOnRef.current = micOn;
  camOnRef.current = camOn;
  screenOnRef.current = screenOn;
  handRaisedRef.current = handRaised;
  captionsOnRef.current = captionsOn;

  const captionsSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audios = devices.filter((d) => d.kind === 'audioinput');
      const videos = devices.filter((d) => d.kind === 'videoinput');
      setAudioDevices(audios);
      setVideoDevices(videos);
      if (audios.length > 0 && !selectedAudioDeviceId) {
        setSelectedAudioDeviceId(audios[0].deviceId);
      }
      if (videos.length > 0 && !selectedVideoDeviceId) {
        setSelectedVideoDeviceId(videos[0].deviceId);
      }
    } catch {
      // ignore enumeration errors
    }
  }, [selectedAudioDeviceId, selectedVideoDeviceId]);

  const broadcastMediaState = useCallback(
    (next?: { micOn?: boolean; camOn?: boolean; screenOn?: boolean; handRaised?: boolean }) => {
      sendWs({
        type: 'media:state',
        micOn: next?.micOn ?? micOnRef.current,
        camOn: next?.camOn ?? camOnRef.current,
        screenOn: next?.screenOn ?? screenOnRef.current,
        handRaised: next?.handRaised ?? handRaisedRef.current,
      });
    },
    [sendWs]
  );

  // Audio activity / speaking detector for local + remote streams
  const registerAudioAnalyser = useCallback((id: string, stream: MediaStream | null) => {
    const existing = analyserMapRef.current.get(id);
    if (existing) {
      try {
        existing.source.disconnect();
      } catch {
        // ignore
      }
      analyserMapRef.current.delete(id);
    }
    if (!stream || stream.getAudioTracks().length === 0 || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      analyserMapRef.current.set(id, { analyser, source, data });
    } catch {
      // ignore AudioContext restriction
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const nextSpeaking: Record<string, boolean> = {};
      let localLvl = 0;

      for (const [id, entry] of analyserMapRef.current.entries()) {
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) {
          sum += entry.data[i];
        }
        const avg = sum / Math.max(1, entry.data.length);
        const normalized = Math.min(100, Math.round((avg / 64) * 100));
        if (id === 'local') {
          localLvl = micOnRef.current ? normalized : 0;
          nextSpeaking[peerIdRef.current] = micOnRef.current && normalized > 14;
        } else {
          nextSpeaking[id] = normalized > 14;
        }
      }

      setLocalAudioLevel(localLvl);
      setSpeakingPeerIds(nextSpeaking);
    }, 200);

    return () => window.clearInterval(interval);
  }, []);

  const getCurrentOutgoingAudioTrack = (): MediaStreamTrack | null => {
    return localAudioStreamRef.current?.getAudioTracks()[0] || null;
  };

  const getCurrentOutgoingVideoTrack = (): MediaStreamTrack | null => {
    if (screenStreamRef.current?.getVideoTracks()[0]) {
      return screenStreamRef.current.getVideoTracks()[0];
    }
    if (localVideoStreamRef.current?.getVideoTracks()[0]) {
      return localVideoStreamRef.current.getVideoTracks()[0];
    }
    return null;
  };

  const closePeerConnection = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      pcsRef.current.delete(remotePeerId);
    }
    pendingIceRef.current.delete(remotePeerId);
    makingOfferRef.current.delete(remotePeerId);
    const analyser = analyserMapRef.current.get(remotePeerId);
    if (analyser) {
      try {
        analyser.source.disconnect();
      } catch {
        // ignore
      }
      analyserMapRef.current.delete(remotePeerId);
    }
    setRemoteStreams((prev) => {
      if (!(remotePeerId in prev)) return prev;
      const copy = { ...prev };
      delete copy[remotePeerId];
      return copy;
    });
  }, []);

  const syncTracksOnPeer = useCallback(
    async (remotePeerId: string, pc: RTCPeerConnection, shouldNegotiate: boolean) => {
      const audioTrack = getCurrentOutgoingAudioTrack();
      const videoTrack = getCurrentOutgoingVideoTrack();
      const senders = pc.getSenders();
      const audioSender = senders.find((s) => s.track?.kind === 'audio');
      const videoSender = senders.find((s) => s.track?.kind === 'video');

      let changed = false;

      if (audioTrack) {
        if (audioSender) {
          if (audioSender.track !== audioTrack) {
            await audioSender.replaceTrack(audioTrack);
          }
        } else {
          const stream = localAudioStreamRef.current || new MediaStream([audioTrack]);
          pc.addTrack(audioTrack, stream);
          changed = true;
        }
      }

      if (videoTrack) {
        if (videoSender) {
          if (videoSender.track !== videoTrack) {
            await videoSender.replaceTrack(videoTrack);
          }
        } else {
          const stream =
            screenStreamRef.current || localVideoStreamRef.current || new MediaStream([videoTrack]);
          pc.addTrack(videoTrack, stream);
          changed = true;
        }
      } else if (videoSender) {
        pc.removeTrack(videoSender);
        changed = true;
      }

      if (shouldNegotiate && changed) {
        try {
          makingOfferRef.current.set(remotePeerId, true);
          const offer = await pc.createOffer();
          if (pc.signalingState === 'stable') {
            await pc.setLocalDescription(offer);
            sendWs({
              type: 'webrtc:signal',
              targetPeerId: remotePeerId,
              signalType: 'offer',
              payload: pc.localDescription,
            });
          }
        } catch {
          // ignore transient negotiation errors
        } finally {
          makingOfferRef.current.set(remotePeerId, false);
        }
      }
    },
    [sendWs]
  );

  const syncAllPeersTracks = useCallback(async () => {
    for (const [remotePeerId, pc] of pcsRef.current.entries()) {
      await syncTracksOnPeer(remotePeerId, pc, true);
    }
  }, [syncTracksOnPeer]);

  const createPeerConnection = useCallback(
    (remotePeerId: string, initiateOffer: boolean) => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcsRef.current.set(remotePeerId, pc);

      const audioTrack = getCurrentOutgoingAudioTrack();
      if (audioTrack) {
        pc.addTrack(audioTrack, localAudioStreamRef.current || new MediaStream([audioTrack]));
      }
      const videoTrack = getCurrentOutgoingVideoTrack();
      if (videoTrack) {
        pc.addTrack(
          videoTrack,
          screenStreamRef.current || localVideoStreamRef.current || new MediaStream([videoTrack])
        );
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc:signal',
            targetPeerId: remotePeerId,
            signalType: 'ice',
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const incomingStream = event.streams[0];
        if (incomingStream) {
          setRemoteStreams((prev) => ({ ...prev, [remotePeerId]: incomingStream }));
          registerAudioAnalyser(remotePeerId, incomingStream);
        } else {
          setRemoteStreams((prev) => {
            const stream = prev[remotePeerId] || new MediaStream();
            stream.addTrack(event.track);
            registerAudioAnalyser(remotePeerId, stream);
            return { ...prev, [remotePeerId]: stream };
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeerConnection(remotePeerId);
        }
      };

      if (initiateOffer) {
        (async () => {
          try {
            makingOfferRef.current.set(remotePeerId, true);
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            sendWs({
              type: 'webrtc:signal',
              targetPeerId: remotePeerId,
              signalType: 'offer',
              payload: pc.localDescription,
            });
          } catch {
            // ignore offer failure on teardown
          } finally {
            makingOfferRef.current.set(remotePeerId, false);
          }
        })();
      }

      return pc;
    },
    [closePeerConnection, registerAudioAnalyser, sendWs]
  );

  const handleWebRTCSignal = useCallback(
    async (
      fromPeerId: string,
      signalType: 'offer' | 'answer' | 'ice',
      payload: unknown
    ) => {
      const pc = pcsRef.current.get(fromPeerId) || createPeerConnection(fromPeerId, false);

      if (signalType === 'offer') {
        const desc = payload as RTCSessionDescriptionInit;
        const polite = peerIdRef.current < fromPeerId;
        const offerCollision =
          Boolean(makingOfferRef.current.get(fromPeerId)) || pc.signalingState !== 'stable';
        if (offerCollision && !polite) {
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(desc));
        const queued = pendingIceRef.current.get(fromPeerId) || [];
        pendingIceRef.current.delete(fromPeerId);
        for (const cand of queued) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore stale candidate
          }
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'webrtc:signal',
          targetPeerId: fromPeerId,
          signalType: 'answer',
          payload: pc.localDescription,
        });
        return;
      }

      if (signalType === 'answer') {
        const desc = payload as RTCSessionDescriptionInit;
        if (pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          const queued = pendingIceRef.current.get(fromPeerId) || [];
          pendingIceRef.current.delete(fromPeerId);
          for (const cand of queued) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore stale candidate
            }
          }
        }
        return;
      }

      if (signalType === 'ice') {
        const cand = payload as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          const list = pendingIceRef.current.get(fromPeerId) || [];
          list.push(cand);
          pendingIceRef.current.set(fromPeerId, list);
        } else {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore
          }
        }
      }
    },
    [createPeerConnection, sendWs]
  );

  const stopCaptions = useCallback(() => {
    captionsOnRef.current = false;
    setCaptionsOn(false);
    setInterimCaption('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsRecording(false);
  }, []);

  const stopAllMedia = useCallback(() => {
    stopCaptions();
    stopRecording();
    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
    }
    if (localVideoStreamRef.current) {
      localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
      localVideoStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    registerAudioAnalyser('local', null);
    setLocalCameraStream(null);
    setLocalScreenStream(null);
    setMicOn(false);
    setCamOn(false);
    setScreenOn(false);
    setHandRaised(false);
    setLocalAudioLevel(0);
  }, [registerAudioAnalyser, stopCaptions, stopRecording]);

  // Pre-Join Lobby media preview
  const startLobbyPreview = useCallback(
    async (opts?: { enableMic?: boolean; enableCam?: boolean }) => {
      setMediaNotice(null);
      const wantMic = opts?.enableMic ?? true;
      const wantCam = opts?.enableCam ?? false;

      if (navigator.mediaDevices?.getUserMedia) {
        if (wantMic && !localAudioStreamRef.current) {
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              audio: selectedAudioDeviceId ? { deviceId: { exact: selectedAudioDeviceId } } : true,
            });
            localAudioStreamRef.current = audioStream;
            micOnRef.current = true;
            setMicOn(true);
            registerAudioAnalyser('local', audioStream);
          } catch {
            micOnRef.current = false;
            setMicOn(false);
            setMediaNotice('Microphone permission blocked or unavailable; you can join muted.');
          }
        }

        if (wantCam && !localVideoStreamRef.current) {
          try {
            const videoStream = await navigator.mediaDevices.getUserMedia({
              video: selectedVideoDeviceId ? { deviceId: { exact: selectedVideoDeviceId } } : true,
            });
            localVideoStreamRef.current = videoStream;
            setLocalCameraStream(videoStream);
            camOnRef.current = true;
            setCamOn(true);
          } catch {
            camOnRef.current = false;
            setCamOn(false);
            setMediaNotice('Camera permission blocked or unavailable; studio avatar will be used.');
          }
        }
      }
      await refreshDevices();
    },
    [refreshDevices, registerAudioAnalyser, selectedAudioDeviceId, selectedVideoDeviceId]
  );

  const connectSocket = useCallback(
    (opts: JoinConferenceOptions, attempt = 0) => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/conference`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setReconnecting(false);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: opts.roomCode,
            peerId: peerIdRef.current,
            displayName: opts.displayName,
            photoUrl: opts.photoUrl,
            title: opts.title,
            micOn: micOnRef.current,
            camOn: camOnRef.current,
            screenOn: screenOnRef.current,
            handRaised: handRaisedRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(data.type || '');

        if (type === 'room:init') {
          const list = Array.isArray(data.participants)
            ? (data.participants as ConferenceParticipant[])
            : [];
          const chat = Array.isArray(data.chat)
            ? (data.chat as ConferenceChatMessage[])
            : [];
          const trans = Array.isArray(data.transcripts)
            ? (data.transcripts as ConferenceTranscriptEntry[])
            : [];
          const notes = typeof data.sharedNotes === 'string' ? data.sharedNotes : '';
          if (typeof data.title === 'string' && data.title) {
            setRoomTitle(data.title);
          }
          setParticipants(list);
          setChatMessages(chat);
          setTranscripts(trans);
          if (notes) {
            setSharedNotes(notes);
          } else if (opts.initialNotes) {
            setSharedNotes(opts.initialNotes);
            ws.send(JSON.stringify({ type: 'notes:update', notes: opts.initialNotes }));
          }

          for (const p of list) {
            if (p.peerId !== peerIdRef.current) {
              createPeerConnection(p.peerId, true);
            }
          }
          return;
        }

        if (type === 'peer:joined') {
          const participant = data.participant as ConferenceParticipant;
          if (!participant?.peerId) return;
          setParticipants((prev) => {
            const exists = prev.some((p) => p.peerId === participant.peerId);
            return exists
              ? prev.map((p) => (p.peerId === participant.peerId ? participant : p))
              : [...prev, participant];
          });
          if (participant.peerId !== peerIdRef.current) {
            createPeerConnection(participant.peerId, false);
          }
          return;
        }

        if (type === 'peer:left') {
          const leftPeerId = String(data.peerId || '');
          setParticipants((prev) => prev.filter((p) => p.peerId !== leftPeerId));
          closePeerConnection(leftPeerId);
          return;
        }

        if (type === 'peer:media') {
          const targetId = String(data.peerId || '');
          setParticipants((prev) =>
            prev.map((p) =>
              p.peerId === targetId
                ? {
                    ...p,
                    micOn: Boolean(data.micOn),
                    camOn: Boolean(data.camOn),
                    screenOn: Boolean(data.screenOn),
                    handRaised: Boolean(data.handRaised),
                  }
                : p
            )
          );
          return;
        }

        if (type === 'webrtc:signal') {
          const fromPeerId = String(data.fromPeerId || '');
          const signalType = data.signalType as 'offer' | 'answer' | 'ice';
          if (fromPeerId && signalType) {
            void handleWebRTCSignal(fromPeerId, signalType, data.payload);
          }
          return;
        }

        if (type === 'chat:message') {
          const msg = data.message as ConferenceChatMessage;
          if (!msg?.id) return;
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          return;
        }

        if (type === 'transcript:added') {
          const entry = data.entry as ConferenceTranscriptEntry;
          if (!entry?.id) return;
          setTranscripts((prev) => (prev.some((t) => t.id === entry.id) ? prev : [...prev, entry]));
          return;
        }

        if (type === 'reaction:received') {
          const targetId = String(data.peerId || '');
          const emoji = String(data.emoji || '');
          const displayName = String(data.displayName || 'Participant');
          const ts = Number(data.timestamp) || Date.now();
          if (!targetId || !emoji) return;
          setPeerReactions((prev) => ({
            ...prev,
            [targetId]: { emoji, displayName, timestamp: ts },
          }));
          window.setTimeout(() => {
            setPeerReactions((prev) => {
              if (prev[targetId]?.timestamp !== ts) return prev;
              const copy = { ...prev };
              delete copy[targetId];
              return copy;
            });
          }, 3500);
          return;
        }

        if (type === 'notes:updated') {
          const notes = typeof data.notes === 'string' ? data.notes : '';
          setSharedNotes(notes);
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!intentionalLeaveRef.current && activeJoinOptionsRef.current) {
          setReconnecting(true);
          const delay = Math.min(8000, 1000 * Math.pow(2, attempt));
          reconnectTimerRef.current = window.setTimeout(() => {
            if (activeJoinOptionsRef.current) {
              connectSocket(activeJoinOptionsRef.current, attempt + 1);
            }
          }, delay);
        }
      };
    },
    [closePeerConnection, createPeerConnection, handleWebRTCSignal]
  );

  const joinRoom = useCallback(
    async (opts: JoinConferenceOptions) => {
      intentionalLeaveRef.current = false;
      activeJoinOptionsRef.current = opts;
      setMediaNotice(null);
      setRoomCode(opts.roomCode.toUpperCase());
      setRoomTitle(opts.title);
      setSharedNotes(opts.initialNotes || '');
      setChatMessages([]);
      setTranscripts([]);
      setParticipants([]);

      const wantMic = opts.startWithMic ?? true;
      const wantCam = opts.startWithVideo ?? false;

      if (navigator.mediaDevices?.getUserMedia) {
        if (wantMic) {
          if (localAudioStreamRef.current) {
            localAudioStreamRef.current.getAudioTracks().forEach((t) => {
              t.enabled = true;
            });
            micOnRef.current = true;
            setMicOn(true);
          } else {
            try {
              const audioStream = await navigator.mediaDevices.getUserMedia({
                audio: selectedAudioDeviceId
                  ? { deviceId: { exact: selectedAudioDeviceId } }
                  : true,
              });
              localAudioStreamRef.current = audioStream;
              micOnRef.current = true;
              setMicOn(true);
              registerAudioAnalyser('local', audioStream);
            } catch {
              micOnRef.current = false;
              setMicOn(false);
              setMediaNotice('Microphone permission blocked or unavailable; joined muted.');
            }
          }
        } else {
          if (localAudioStreamRef.current) {
            localAudioStreamRef.current.getAudioTracks().forEach((t) => {
              t.enabled = false;
            });
          }
          micOnRef.current = false;
          setMicOn(false);
        }

        if (wantCam) {
          if (!localVideoStreamRef.current) {
            try {
              const videoStream = await navigator.mediaDevices.getUserMedia({
                video: selectedVideoDeviceId
                  ? { deviceId: { exact: selectedVideoDeviceId } }
                  : true,
              });
              localVideoStreamRef.current = videoStream;
              setLocalCameraStream(videoStream);
              camOnRef.current = true;
              setCamOn(true);
            } catch {
              camOnRef.current = false;
              setCamOn(false);
            }
          } else {
            setLocalCameraStream(localVideoStreamRef.current);
            camOnRef.current = true;
            setCamOn(true);
          }
        } else {
          if (localVideoStreamRef.current) {
            localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
            localVideoStreamRef.current = null;
          }
          setLocalCameraStream(null);
          camOnRef.current = false;
          setCamOn(false);
        }
      }

      await refreshDevices();
      connectSocket(opts);
    },
    [connectSocket, refreshDevices, registerAudioAnalyser, selectedAudioDeviceId, selectedVideoDeviceId]
  );

  const leaveRoom = useCallback(() => {
    intentionalLeaveRef.current = true;
    activeJoinOptionsRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    sendWs({ type: 'room:leave' });
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    for (const remotePeerId of Array.from(pcsRef.current.keys())) {
      closePeerConnection(remotePeerId);
    }
    stopAllMedia();
    setConnected(false);
    setReconnecting(false);
    setRoomCode(null);
    setParticipants([]);
    setChatMessages([]);
    setTranscripts([]);
  }, [closePeerConnection, sendWs, stopAllMedia]);

  const toggleMic = useCallback(async () => {
    setMediaNotice(null);
    if (micOnRef.current) {
      if (localAudioStreamRef.current) {
        localAudioStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      setMicOn(false);
      micOnRef.current = false;
      broadcastMediaState({ micOn: false });
      return;
    }

    if (localAudioStreamRef.current && localAudioStreamRef.current.getAudioTracks().length > 0) {
      localAudioStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
      setMicOn(true);
      micOnRef.current = true;
      broadcastMediaState({ micOn: true });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Microphone API unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDeviceId ? { deviceId: { exact: selectedAudioDeviceId } } : true,
      });
      localAudioStreamRef.current = stream;
      registerAudioAnalyser('local', stream);
      setMicOn(true);
      micOnRef.current = true;
      await syncAllPeersTracks();
      broadcastMediaState({ micOn: true });
      await refreshDevices();
    } catch {
      setMediaNotice('Microphone permission blocked or no audio device detected.');
      setMicOn(false);
    }
  }, [broadcastMediaState, refreshDevices, registerAudioAnalyser, selectedAudioDeviceId, syncAllPeersTracks]);

  const toggleCamera = useCallback(async () => {
    setMediaNotice(null);
    if (camOnRef.current) {
      if (localVideoStreamRef.current) {
        localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        localVideoStreamRef.current = null;
      }
      setLocalCameraStream(null);
      setCamOn(false);
      camOnRef.current = false;
      await syncAllPeersTracks();
      broadcastMediaState({ camOn: false });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Camera API unavailable in this browser; using studio avatar tile.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: selectedVideoDeviceId ? { deviceId: { exact: selectedVideoDeviceId } } : true,
      });
      localVideoStreamRef.current = stream;
      setLocalCameraStream(stream);
      setCamOn(true);
      camOnRef.current = true;
      await syncAllPeersTracks();
      broadcastMediaState({ camOn: true });
      await refreshDevices();
    } catch {
      setMediaNotice('Camera permission blocked or no device detected; using studio avatar.');
      setCamOn(false);
    }
  }, [broadcastMediaState, refreshDevices, selectedVideoDeviceId, syncAllPeersTracks]);

  const switchAudioDevice = useCallback(
    async (deviceId: string) => {
      setSelectedAudioDeviceId(deviceId);
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: deviceId } },
        });
        if (localAudioStreamRef.current) {
          localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        stream.getAudioTracks().forEach((t) => {
          t.enabled = micOnRef.current;
        });
        localAudioStreamRef.current = stream;
        registerAudioAnalyser('local', stream);
        await syncAllPeersTracks();
      } catch {
        setMediaNotice('Could not switch microphone device.');
      }
    },
    [registerAudioAnalyser, syncAllPeersTracks]
  );

  const switchVideoDevice = useCallback(
    async (deviceId: string) => {
      setSelectedVideoDeviceId(deviceId);
      if (!camOnRef.current || !navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        if (localVideoStreamRef.current) {
          localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        localVideoStreamRef.current = stream;
        setLocalCameraStream(stream);
        await syncAllPeersTracks();
      } catch {
        setMediaNotice('Could not switch camera device.');
      }
    },
    [syncAllPeersTracks]
  );

  const stopScreenShareInternal = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setScreenOn(false);
    screenOnRef.current = false;
    await syncAllPeersTracks();
    broadcastMediaState({ screenOn: false });
  }, [broadcastMediaState, syncAllPeersTracks]);

  const toggleScreenShare = useCallback(async () => {
    setMediaNotice(null);
    if (screenOnRef.current) {
      await stopScreenShareInternal();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice('Screen sharing is not supported in this browser frame.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setLocalScreenStream(stream);
      setScreenOn(true);
      screenOnRef.current = true;
      await syncAllPeersTracks();
      broadcastMediaState({ screenOn: true });

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        void stopScreenShareInternal();
      });
    } catch {
      setMediaNotice('Screen share cancelled or blocked by browser permissions.');
      setScreenOn(false);
    }
  }, [broadcastMediaState, stopScreenShareInternal, syncAllPeersTracks]);

  const toggleHandRaise = useCallback(() => {
    const next = !handRaisedRef.current;
    setHandRaised(next);
    handRaisedRef.current = next;
    broadcastMediaState({ handRaised: next });
  }, [broadcastMediaState]);

  const sendReaction = useCallback(
    (emoji: string) => {
      sendWs({ type: 'reaction:send', emoji });
    },
    [sendWs]
  );

  const toggleCaptions = useCallback(() => {
    if (captionsOnRef.current) {
      stopCaptions();
      return;
    }
    if (!captionsSupported) {
      setMediaNotice('Live speech captions require a browser supporting Web Speech Recognition.');
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>).webkitSpeechRecognition;

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript?.trim() || '';
        if (!text) continue;
        if (res.isFinal) {
          const id = `${peerIdRef.current}-${Date.now()}-${i}`;
          sendWs({ type: 'transcript:add', id, text });
          setInterimCaption('');
        } else {
          interim += `${text} `;
        }
      }
      if (interim) setInterimCaption(interim.trim());
    };
    rec.onerror = () => {
      setMediaNotice('Live captions paused due to browser speech recognition error.');
      stopCaptions();
    };
    rec.onend = () => {
      if (captionsOnRef.current) {
        try {
          rec.start();
        } catch {
          stopCaptions();
        }
      }
    };
    try {
      rec.start();
      recognitionRef.current = rec;
      captionsOnRef.current = true;
      setCaptionsOn(true);
    } catch {
      setMediaNotice('Unable to start speech recognition.');
    }
  }, [captionsSupported, sendWs, stopCaptions]);

  // Recording timer
  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isRecording]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
      return;
    }

    const tracks: MediaStreamTrack[] = [];
    const videoTrack = getCurrentOutgoingVideoTrack();
    const audioTrack = getCurrentOutgoingAudioTrack();
    if (videoTrack) tracks.push(videoTrack);
    if (audioTrack) tracks.push(audioTrack);

    if (tracks.length === 0) {
      setMediaNotice('Enable your microphone, camera, or screen share to record.');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setMediaNotice('MediaRecorder is not supported in this browser.');
      return;
    }

    try {
      if (recordingUrl) {
        URL.revokeObjectURL(recordingUrl);
        setRecordingUrl(null);
      }
      const stream = new MediaStream(tracks);
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (recordedChunksRef.current.length > 0) {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          setRecordingUrl(url);
        }
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
    } catch {
      setMediaNotice('Failed to start recording in this browser.');
    }
  }, [isRecording, recordingUrl, stopRecording]);

  const sendChatMessage = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${peerIdRef.current}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      sendWs({ type: 'chat:send', id, text: clean });
    },
    [sendWs]
  );

  const updateSharedNotes = useCallback(
    (notes: string) => {
      setSharedNotes(notes);
      sendWs({ type: 'notes:update', notes });
    },
    [sendWs]
  );

  useEffect(() => {
    return () => {
      intentionalLeaveRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      for (const pc of pcsRef.current.values()) {
        try {
          pc.close();
        } catch {
          // ignore
        }
      }
      stopAllMedia();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, [stopAllMedia]);

  return {
    selfPeerId: peerIdRef.current,
    connected,
    reconnecting,
    roomCode,
    roomTitle,
    participants,
    chatMessages,
    transcripts,
    interimCaption,
    sharedNotes,
    remoteStreams,
    localCameraStream,
    localScreenStream,
    audioDevices,
    videoDevices,
    selectedAudioDeviceId,
    selectedVideoDeviceId,
    micOn,
    camOn,
    screenOn,
    handRaised,
    captionsOn,
    captionsSupported,
    isRecording,
    recordingUrl,
    recordingSeconds,
    localAudioLevel,
    speakingPeerIds,
    peerReactions,
    mediaNotice,
    startLobbyPreview,
    stopAllMedia,
    joinRoom,
    leaveRoom,
    toggleMic,
    toggleCamera,
    switchAudioDevice,
    switchVideoDevice,
    toggleScreenShare,
    toggleHandRaise,
    sendReaction,
    toggleCaptions,
    toggleRecording,
    sendChatMessage,
    updateSharedNotes,
  };
}
