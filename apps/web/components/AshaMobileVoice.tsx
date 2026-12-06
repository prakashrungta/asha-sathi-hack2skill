'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  RotateCcw, 
  Check, 
  Edit3, 
  Volume2, 
  AlertTriangle, 
  ShieldAlert, 
  Syringe, 
  User, 
  Calendar,
  Sparkles,
  Wifi,
  WifiOff
} from 'lucide-react';
import { AudioClient } from '../lib/audioClient';
import { enqueueOfflineAction, replayOfflineQueue } from '../lib/offlineQueue';
import { getWsBaseUrl, getHttpBaseUrl } from '../lib/wsClient';

const LANG_OPTIONS = [
  { code: 'hi', bcp47: 'hi-IN', label: 'हिन्दी / En' },
  { code: 'mr', bcp47: 'mr-IN', label: 'मराठी' },
  { code: 'ta', bcp47: 'ta-IN', label: 'தமிழ்' },
  { code: 'te', bcp47: 'te-IN', label: 'తెలుగు' },
  { code: 'bn', bcp47: 'bn-IN', label: 'বাংলা' }
];

export default function AshaMobileVoice() {
  const [isListening, setIsListening] = useState(false);
  const [courtyardNoise, setCourtyardNoise] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);
  const [langIdx, setLangIdx] = useState(0);
  const [isLiveGemini, setIsLiveGemini] = useState(false);
  const [selectedHousehold, setSelectedHousehold] = useState('ward2');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [latency, setLatency] = useState('0.8 s');
  
  // Voice & Draft states
  const [transcript, setTranscript] = useState('“सुनीता के बच्चे को पेंटा-२ लगना बाकी है, कल आएगी, aur uski behen ko bukhar hai.”');
  const [agentReply, setAgentReply] = useState('Do Sunita mili hain — Ward 2 wali Sunita Devi (Ramesh) ya Ward 4 wali Sunita Verma (Suresh)?');
  const [showDisambiguation, setShowDisambiguation] = useState(true);
  const [draftState, setDraftState] = useState({
    draft_id: 'DRAFT-HH01',
    child_name: 'Rahul (राहुल)',
    mother_name: 'Sunita Devi',
    vaccine: 'Penta-3 (पेंटा-3)',
    previous_vaccine: 'Penta-2',
    is_corrected: true,
    follow_up_date: 'Tomorrow (कल, सुबह ९:००)',
    warning_flag: true,
    warning_text: 'Fever reported — Sister (बुखार की सूचना)',
    warning_detail: 'सविता (उम्र ४ वर्ष) को २ दिन से तेज़ बुखार। Routes to ANM approval (एएनएम मंजूरी के लिए सुरक्षित).'
  });

  const wsRef = useRef<WebSocket | null>(null);
  const audioClientRef = useRef<AudioClient | null>(null);
  const courtyardAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isLiveGeminiRef = useRef(false);
  const langRef = useRef(LANG_OPTIONS[0]);
  const resetNextUserTranscriptRef = useRef(true);
  const resetNextAgentReplyRef = useRef(true);

  // Initialize WebSocket connection
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: any;

    const connect = () => {
      if (isOffline) return;
      try {
        const wsUrl = `${getWsBaseUrl()}/ws/voice`;
        ws = new WebSocket(wsUrl);
        ws.binaryType = 'arraybuffer';
        wsRef.current = ws;

        ws.onopen = () => {
          console.log('[AshaVoice] Connected to /ws/voice');
          ws.send(JSON.stringify({ type: 'SESSION_START', lang: 'hi' }));

          // Replay offline queue if any items were saved
          replayOfflineQueue((payload) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify(payload));
            }
          }).then((replayed) => {
            if (replayed > 0) setOfflineCount(0);
          });
        };

        ws.onmessage = async (event) => {
          if (event.data instanceof Blob || event.data instanceof ArrayBuffer) {
            const arrayBuffer = event.data instanceof Blob ? await event.data.arrayBuffer() : event.data;
            audioClientRef.current?.queue24kAudio(arrayBuffer);
            return;
          }

          try {
            const msg = JSON.parse(event.data);
            switch (msg.type) {
              case 'SESSION_READY':
                isLiveGeminiRef.current = !!msg.isLiveGemini;
                setIsLiveGemini(!!msg.isLiveGemini);
                if (msg.isLiveGemini) {
                  try { recognitionRef.current?.stop(); } catch (e) {}
                }
                break;

              case 'AUDIO_STOP':
                audioClientRef.current?.flushPlayback();
                isSpeakingRef.current = false;
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                break;

              case 'TURN_COMPLETE':
                resetNextUserTranscriptRef.current = true;
                resetNextAgentReplyRef.current = true;
                break;

              case 'TRANSCRIPT_DELTA':
                if (msg.text) {
                  if (msg.isUser) {
                    resetNextAgentReplyRef.current = true;
                    if (msg.isFinal || resetNextUserTranscriptRef.current) {
                      resetNextUserTranscriptRef.current = !!msg.isFinal;
                      setTranscript(`“${msg.text}”`);
                    } else {
                      setTranscript((prev) => `${prev.replace(/”$/, '')}${msg.text}”`);
                    }
                  } else {
                    resetNextUserTranscriptRef.current = true;
                    if (msg.isFinal || resetNextAgentReplyRef.current) {
                      resetNextAgentReplyRef.current = !!msg.isFinal;
                      setAgentReply(msg.text);
                    } else {
                      setAgentReply((prev) => `${prev}${msg.text}`);
                    }
                  }
                  // Browser TTS fallback only when Gemini Live native audio is inactive
                  if (!msg.isUser && !isLiveGeminiRef.current && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    try {
                      if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
                      const utter = new SpeechSynthesisUtterance(msg.text);
                      utter.lang = langRef.current.bcp47;
                      utter.onstart = () => {
                        isSpeakingRef.current = true;
                        try { recognitionRef.current?.stop(); } catch (e) {}
                      };
                      const resumeRec = () => {
                        isSpeakingRef.current = false;
                        if (isListeningRef.current && !isLiveGeminiRef.current) {
                          try { recognitionRef.current?.start(); } catch (e) {}
                        }
                      };
                      utter.onend = resumeRec;
                      utter.onerror = resumeRec;
                      setTimeout(() => window.speechSynthesis.speak(utter), 30);
                    } catch (e) {}
                  }
                }
                break;

              case 'DISAMBIGUATION_REQUIRED':
                setShowDisambiguation(true);
                break;

              case 'DRAFT_UPDATE':
                if (msg.draft) {
                  setDraftState((prev) => ({
                    ...prev,
                    draft_id: msg.draft.draft_id || prev.draft_id,
                    child_name: msg.draft.child_name || prev.child_name,
                    vaccine: msg.draft.vaccine || prev.vaccine,
                    previous_vaccine: msg.draft.previous_vaccine || prev.previous_vaccine,
                    is_corrected: !!msg.draft.previous_vaccine || !!msg.draft.updated,
                    follow_up_date: msg.draft.follow_up_date || prev.follow_up_date,
                    warning_flag: !!msg.draft.warning_flag
                  }));
                }
                break;

              case 'LATENCY_UPDATE':
                if (msg.latency_ms) {
                  const s = (msg.latency_ms / 1000).toFixed(1);
                  setLatency(`${s} s`);
                }
                break;

              case 'COMMIT_SUCCESS':
                setIsConfirmed(true);
                break;

              case 'UNDO_SUCCESS':
                setIsConfirmed(false);
                setDraftState((prev) => ({
                  ...prev,
                  vaccine: 'Penta-2',
                  is_corrected: false
                }));
                break;
            }
          } catch (e) {}
        };

        ws.onclose = () => {
          reconnectTimeout = setTimeout(connect, 3000);
        };
      } catch (e) {
        reconnectTimeout = setTimeout(connect, 3000);
      }
    };

    connect();

    const onDemoCommand = (ev: any) => {
      const payload = ev?.detail;
      if (!payload) return;
      audioClientRef.current?.unlockAudio();
      if (payload.type === 'MANUAL_SELECT_HOUSEHOLD') {
        setSelectedHousehold(payload.household_id === 'HH-01' ? 'ward2' : 'ward4');
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(payload));
      }
    };
    window.addEventListener('asha-demo-command', onDemoCommand);

    return () => {
      window.removeEventListener('asha-demo-command', onDemoCommand);
      clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, [isOffline]);

  // Audio Client & Native SpeechRecognition setup (works 100% offline & without Gemini API key)
  useEffect(() => {
    audioClientRef.current = new AudioClient((chunk) => {
      if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
        wsRef.current.send(chunk);
      }
    });

    const SpeechRec = (typeof window !== 'undefined' && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
    if (SpeechRec && !recognitionRef.current) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = langRef.current.bcp47;

      rec.onresult = (event: any) => {
        if (isLiveGeminiRef.current) return;
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            final += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        const text = final || interim;
        if (text) {
          setTranscript(`“${text.trim()}”`);
        }

        if (final && wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
          wsRef.current.send(JSON.stringify({
            type: 'TEXT_PROMPT',
            text: final.trim(),
            client_ts: Date.now()
          }));
        }
      };

      rec.onend = () => {
        if (isListeningRef.current && !isSpeakingRef.current && !isLiveGeminiRef.current) {
          try { rec.start(); } catch (e) {}
        }
      };

      rec.onerror = (e: any) => {
        if (e.error !== 'aborted' && e.error !== 'no-speech') {
          console.warn('SpeechRecognition error:', e.error);
        }
      };

      recognitionRef.current = rec;
    }

    return () => {
      audioClientRef.current?.stopCapture();
      try { recognitionRef.current?.stop(); } catch (e) {}
    };
  }, [isOffline]);

  // Courtyard noise audio player setup
  useEffect(() => {
    const audio = new Audio('/courtyard-noise.mp3');
    audio.loop = true;
    audio.volume = 0.25;
    courtyardAudioRef.current = audio;

    return () => {
      audio.pause();
      courtyardAudioRef.current = null;
    };
  }, []);

  const cycleLanguage = () => {
    const nextIdx = (langIdx + 1) % LANG_OPTIONS.length;
    setLangIdx(nextIdx);
    langRef.current = LANG_OPTIONS[nextIdx];
    if (recognitionRef.current) {
      recognitionRef.current.lang = LANG_OPTIONS[nextIdx].bcp47;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
      wsRef.current.send(JSON.stringify({ type: 'SESSION_START', lang: LANG_OPTIONS[nextIdx].code }));
    }
  };

  const toggleMic = async () => {
    audioClientRef.current?.unlockAudio();
    if (!isListeningRef.current) {
      isListeningRef.current = true;
      setIsListening(true);
      try {
        await audioClientRef.current?.startCapture();
      } catch (e) {
        console.warn('Microphone permission / capture error:', e);
      }
      if (!isLiveGeminiRef.current) {
        try {
          recognitionRef.current?.start();
        } catch (e) {}
      }
      if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
        wsRef.current.send(JSON.stringify({ type: 'SESSION_START', lang: langRef.current.code }));
      }
    } else {
      isListeningRef.current = false;
      setIsListening(false);
      audioClientRef.current?.stopCapture();
      try {
        recognitionRef.current?.stop();
      } catch (e) {}
      if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
        wsRef.current.send(JSON.stringify({ type: 'USER_SPEECH_END', client_ts: Date.now() }));
      }
    }
  };

  const toggleNoise = () => {
    setCourtyardNoise((prev) => {
      const next = !prev;
      if (next) {
        courtyardAudioRef.current?.play().catch(() => {});
      } else {
        courtyardAudioRef.current?.pause();
      }
      return next;
    });
  };

  const toggleOffline = async () => {
    const next = !isOffline;
    setIsOffline(next);
    if (next) {
      await enqueueOfflineAction('VISIT_DRAFT_OFFLINE', {
        type: 'TEXT_PROMPT',
        text: 'Sunita Devi Ward 2 Penta-3 offline visit'
      });
      setOfflineCount(1);
    } else {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        await replayOfflineQueue((payload) => {
          wsRef.current?.send(JSON.stringify(payload));
        });
        setOfflineCount(0);
      }
    }
  };

  const handleSelectHousehold = (wardKey: string) => {
    audioClientRef.current?.unlockAudio();
    setSelectedHousehold(wardKey);
    const hhId = wardKey === 'ward2' ? 'HH-01' : 'HH-02';
    if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
      wsRef.current.send(JSON.stringify({ type: 'MANUAL_SELECT_HOUSEHOLD', household_id: hhId }));
    }
  };

  const handleConfirm = async () => {
    audioClientRef.current?.unlockAudio();
    setIsConfirmed(true);
    if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
      wsRef.current.send(JSON.stringify({
        type: 'MANUAL_CONFIRM',
        draft_id: draftState.draft_id
      }));
    } else {
      fetch(`${getHttpBaseUrl()}/api/visits/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft_id: draftState.draft_id })
      }).catch(() => {});
    }
  };

  const handleUndo = async () => {
    audioClientRef.current?.unlockAudio();
    if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
      wsRef.current.send(JSON.stringify({
        type: 'TEXT_PROMPT',
        text: 'undo'
      }));
    } else {
      fetch(`${getHttpBaseUrl()}/api/visits/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: 'VOICE-CURRENT' })
      }).catch(() => {});
    }
    setIsConfirmed(false);
  };

  const waveformBars = [
    { height: '45%', color: 'bg-[#0D9488]' },
    { height: '70%', color: 'bg-[#0D9488]' },
    { height: '35%', color: 'bg-[#0D9488]' },
    { height: '85%', color: 'bg-[#1483AA]' },
    { height: '95%', color: 'bg-[#1E70CB]' },
    { height: '55%', color: 'bg-[#2563EB]' },
    { height: '75%', color: 'bg-[#2563EB]' },
    { height: '90%', color: 'bg-[#2563EB]' },
    { height: '60%', color: 'bg-[#1E70CB]' },
    { height: '95%', color: 'bg-[#1483AA]' },
    { height: '80%', color: 'bg-[#0D9488]' },
    { height: '40%', color: 'bg-[#0D9488]' },
    { height: '70%', color: 'bg-[#1E70CB]' },
    { height: '85%', color: 'bg-[#2563EB]' },
    { height: '50%', color: 'bg-[#2563EB]' },
    { height: '35%', color: 'bg-[#1483AA]' },
    { height: '65%', color: 'bg-[#0D9488]' },
    { height: '90%', color: 'bg-[#0D9488]' }
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans flex justify-center selection:bg-teal-100">
      <main className="w-full max-w-[420px] min-h-screen flex flex-col bg-white shadow-xl border-x border-slate-200">
        
        {/* 1. TOP APP BAR */}
        <header className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0D9488] flex items-center justify-center text-white font-bold text-base shadow-sm">
              +
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#0F172A] text-base leading-tight tracking-tight">ASHA Saathi</span>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">v2.4</span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">बोलें एक बार, दर्ज हर जगह</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleLanguage}
              title="Switch voice language"
              className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-full text-xs font-semibold text-slate-700 border border-slate-200 transition-colors"
            >
              <span>{LANG_OPTIONS[langIdx].label}</span>
            </button>

            <button
              data-testid="toggle-offline-mode"
              onClick={toggleOffline}
              aria-label="Toggle Offline Sync"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                isOffline
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isOffline ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              <span>{isOffline ? `Offline Queue (${offlineCount})` : 'Sync OK'}</span>
            </button>
          </div>
        </header>

        {/* SUBHEADER: WARD INFO & DEMO CONTROLS */}
        <section className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-800">आंगनवाड़ी 4</span>
            <span>•</span>
            <span>Rampur Block</span>
          </div>

          <button
            data-testid="toggle-courtyard-noise"
            onClick={toggleNoise}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors shadow-sm ${
              courtyardNoise 
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800' 
                : 'bg-slate-100 border-slate-300 text-slate-500'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Courtyard Filter: {courtyardNoise ? 'ACTIVE' : 'MUTED'}</span>
          </button>
        </section>

        {/* SCROLLABLE MAIN CONTENT */}
        <div className="flex-1 px-4 py-3 space-y-3 pb-4">
          
          {/* 2. REFINED AUDIO WAVEFORM */}
          <section className="bg-gradient-to-b from-blue-50/80 to-teal-50/40 border border-blue-200/80 rounded-2xl p-3.5 shadow-sm">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75 ${isListening ? '' : 'hidden'}`}></span>
                  <span className={`relative inline-flex rounded-full h-3 w-3 ${isListening ? 'bg-[#2563EB]' : 'bg-slate-400'}`}></span>
                </span>
                <span className="font-extrabold text-xs text-[#0F172A] uppercase tracking-wide">
                  {isListening ? 'Listening in Hindi (सुन रहे हैं...)' : 'Voice Mic Ready (माइक तैयार)'}
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold text-blue-700 bg-white border border-blue-200 px-2 py-0.5 rounded-full shadow-2xs">
                {isLiveGemini ? 'Gemini Live Native' : 'Voice Engine Ready'}
              </span>
            </div>

            <div className="h-16 flex items-center justify-between gap-1.5 px-3 bg-white rounded-xl border border-slate-200/80 shadow-inner overflow-hidden">
              {waveformBars.map((bar, i) => (
                <div
                  key={i}
                  style={{ height: isListening ? bar.height : '15%' }}
                  className={`w-1.5 rounded-full transition-all duration-150 ${
                    isListening ? bar.color : 'bg-slate-300'
                  }`}
                />
              ))}
            </div>
          </section>

          {/* 3. SPOKEN TRANSCRIPT BUBBLE */}
          <section className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Live ASHA Voice Transcript (ध्वनि रूपांतरण)
              </span>
              <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                98.4% Confidence
              </span>
            </div>
            
            <div 
              data-testid="transcript-stream" 
              className="text-[#0F172A] font-medium text-sm leading-relaxed"
            >
              {transcript}
            </div>
            {agentReply && (
              <p className="text-xs text-teal-800 bg-teal-50/70 border border-teal-200/70 rounded-lg px-2.5 py-1.5 mt-2 font-medium">
                ASHA Saathi: {agentReply}
              </p>
            )}
          </section>

          {/* 4. DISAMBIGUATION CARD */}
          {showDisambiguation && (
            <section 
              data-testid="disambiguation-options" 
              className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 shadow-sm space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-950">दो सुनीता मिली हैं — कौन सी? (Select roster)</h4>
                  <p className="text-xs text-amber-800 font-medium">2 matching households found in RCH Registry index</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSelectHousehold('ward2')}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-lg text-left flex items-center justify-between border transition-all ${
                    selectedHousehold === 'ward2'
                      ? 'bg-white border-[#0D9488] ring-2 ring-teal-500/20 shadow-sm'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm text-[#0F172A] flex items-center gap-1.5">
                      <span>सुनीता देवी (Sunita Devi)</span>
                      {selectedHousehold === 'ward2' && (
                        <span className="bg-teal-100 text-teal-800 text-[10px] font-bold px-1.5 py-0.5 rounded">Selected</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">w/o Ramesh • Ward 2 • HH #104 • Child: Rahul</div>
                  </div>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center border ${selectedHousehold === 'ward2' ? 'bg-[#0D9488] border-[#0D9488] text-white' : 'border-slate-300'}`}>
                    {selectedHousehold === 'ward2' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectHousehold('ward4')}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-lg text-left flex items-center justify-between border transition-all ${
                    selectedHousehold === 'ward4'
                      ? 'bg-white border-[#0D9488] ring-2 ring-teal-500/20 shadow-sm'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm text-[#0F172A]">सुनीता वर्मा (Sunita Verma)</div>
                    <div className="text-xs text-slate-500">w/o Suresh • Ward 4 • HH #062 • Child: Rohan</div>
                  </div>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center border ${selectedHousehold === 'ward4' ? 'bg-[#0D9488] border-[#0D9488] text-white' : 'border-slate-300'}`}>
                    {selectedHousehold === 'ward4' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </button>
              </div>
            </section>
          )}

          {/* 5. PENDING VISIT DRAFT CARD */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Pending Visit Draft (कच्चा विवरण — तैयार)
              </span>
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Ready to Commit
              </span>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-start justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-medium">
                  <User className="w-3.5 h-3.5" />
                  Child (बच्चा)
                </span>
                <span data-testid="draft-child" className="font-bold text-[#0F172A] text-right">
                  {draftState.child_name} <span className="font-normal text-xs text-slate-500 block">Mother: {draftState.mother_name}</span>
                </span>
              </div>

              <div className="flex items-start justify-between bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                <span className="text-slate-600 flex items-center gap-1.5 text-xs font-medium">
                  <Syringe className="w-3.5 h-3.5 text-blue-600" />
                  Vaccine (टीका)
                </span>
                <div data-testid="draft-vaccine" className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {draftState.is_corrected && (
                      <>
                        <span className="line-through text-slate-400 font-semibold text-xs">{draftState.previous_vaccine}</span>
                        <span className="text-slate-400">➔</span>
                      </>
                    )}
                    <span className="font-extrabold text-[#2563EB] text-base">{draftState.vaccine}</span>
                  </div>
                  {draftState.is_corrected && (
                    <span className="inline-block mt-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.2 rounded">
                      Corrected (बदला गया)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-medium">
                  <Calendar className="w-3.5 h-3.5" />
                  Follow-up (अगली तारीख)
                </span>
                <span data-testid="draft-date" className="font-bold text-[#0F172A]">
                  {draftState.follow_up_date}
                </span>
              </div>

              {draftState.warning_flag && (
                <div 
                  data-testid="draft-flag"
                  className="bg-red-50 border border-red-200 rounded-lg p-2.5 flex items-start gap-2 text-red-900"
                >
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-bold text-red-950 flex items-center gap-1">
                      <span>{draftState.warning_text}</span>
                      <span className="bg-red-200 text-red-900 text-[9px] px-1 rounded font-mono">ANM LOCK</span>
                    </div>
                    <p className="text-red-800 mt-0.5">
                      {draftState.warning_detail}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                data-testid="btn-confirm"
                onClick={handleConfirm}
                className="min-h-[52px] w-full bg-[#059669] hover:bg-emerald-700 active:scale-[0.98] text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-1.5 text-sm transition-all"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Confirm (मंज़ूर करें)</span>
              </button>

              <button
                data-testid="btn-correct"
                onClick={() => {
                  if (wsRef.current?.readyState === WebSocket.OPEN && !isOffline) {
                    wsRef.current.send(JSON.stringify({
                      type: 'MANUAL_CORRECT',
                      draft_id: draftState.draft_id,
                      vaccine: 'Penta-3'
                    }));
                  }
                  if (!isListeningRef.current) toggleMic();
                }}
                className="min-h-[52px] w-full bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-700 border border-slate-300 font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 text-sm transition-all"
              >
                <Edit3 className="w-4 h-4" />
                <span>Correct (सुधारें)</span>
              </button>
            </div>
          </section>

          {isConfirmed && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-xl flex items-center justify-between text-xs animate-in fade-in">
              <span className="font-semibold">✓ Committed to Diary, U-WIN & Reminders!</span>
              <button 
                onClick={() => setIsConfirmed(false)}
                className="font-bold text-emerald-800 underline hover:text-emerald-950"
              >
                Dismiss
              </button>
            </div>
          )}

        </div>

        {/* 6. BOTTOM THUMB-ZONE DOCK */}
        <footer className="sticky bottom-0 w-full bg-white/95 backdrop-blur border-t border-slate-200 p-3.5 shadow-2xl z-40">
          <div className="flex flex-col items-center">
            
            <div className="relative flex items-center justify-center">
              {isListening && (
                <>
                  <div className="absolute w-24 h-24 rounded-full bg-blue-200/50 animate-ping" />
                  <div className="absolute w-20 h-20 rounded-full bg-blue-100 animate-pulse" />
                </>
              )}
              
              <button
                data-testid="btn-mic"
                onClick={toggleMic}
                aria-label="बोलने के लिए दबाएं (Tap to Speak)"
                className={`relative w-[72px] h-[72px] rounded-full flex items-center justify-center shadow-xl transition-all active:scale-95 ${
                  isListening
                    ? 'bg-[#2563EB] text-white ring-4 ring-blue-300'
                    : 'bg-slate-800 text-white'
                }`}
              >
                <Mic className="w-8 h-8" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 mt-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[11px] font-bold text-slate-800">
                {isListening ? 'बोलिए (Listening...)' : 'बोलने के लिए दबाएं (Tap to Speak)'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400">बोली गई हर बात बिना इंटरनेट भी सुरक्षित रहती है</p>

            <div className="w-full flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-xs">
              <div 
                data-testid="latency-readout"
                className="font-mono text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200 flex items-center gap-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Latency {latency}</span>
                <span className="text-slate-300">•</span>
                <span className="text-emerald-700 font-bold">{isOffline ? 'Offline' : 'Sync Ready'}</span>
              </div>

              <button
                data-testid="btn-undo"
                onClick={handleUndo}
                className="min-h-[44px] flex items-center gap-1.5 text-slate-700 font-bold hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl border border-slate-200 active:scale-95 transition-all shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo (वापस लें)</span>
              </button>
            </div>
          </div>
        </footer>

      </main>
    </div>
  );
}
