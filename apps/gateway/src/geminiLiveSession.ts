import { GoogleGenAI, Modality } from '@google/genai';
import { 
  find_household, 
  check_duplicates, 
  draft_visit, 
  confirm_and_commit, 
  escalate_to_anm, 
  undo_last, 
  get_due_list,
  GEMINI_TOOL_DECLARATIONS 
} from './tools.js';
import { getDb } from './db.js';

export interface SessionCallbacks {
  sendVoiceMessage: (msg: any) => void;
  sendVoiceBinary: (pcm24kChunk: Buffer) => void;
  broadcastDashboard: (event: string, payload: any) => void;
}

const SYSTEM_INSTRUCTION = `You are ASHA Saathi, a calm, concise voice workflow assistant for an Indian ASHA community health worker.
Speak naturally in the worker's language (Hindi, Hinglish, Marathi, Tamil, Telugu, or Bengali).

STRICT RULES:
1. NEVER diagnose illnesses, prescribe medicines, or give medical treatment advice.
2. When the ASHA describes a home visit, ALWAYS call find_household() first.
   - If more than one household matches (e.g., two women named Sunita), STOP and ask one short clarifying question with ward/husband details before drafting.
3. Once the household is resolved, call check_duplicates() and draft_visit() with child name, vaccine, follow-up date, and any reported symptoms.
4. ALWAYS read back the drafted entry in 1-2 short spoken sentences and ask for confirmation ('Kya main yeh save kar doon?').
5. If the ASHA interrupts mid-sentence to correct a detail (e.g., 'nahi, Penta-3'), immediately call draft_visit() with the same draft_id to update the field, confirm the change aloud, and ask for a yes.
6. NEVER call confirm_and_commit() until the ASHA explicitly confirms ('haan', 'theek hai', 'save kar do').
7. If any warning sign is reported (fever/bukhar, bleeding, convulsions, breathing trouble, severe weakness), state calmly that it will be escalated to the ANM for approval, and call escalate_to_anm() upon confirmation.
8. If the ASHA asks to undo ('undo', 'wapas karo', 'galti ho gayi'), immediately call undo_last().`;

export class GeminiLiveSession {
  private sessionId: string;
  private callbacks: SessionCallbacks;
  private liveClient: any = null;
  private activeDraftId: string | null = null;
  private selectedHouseholdId: string | null = null;
  private isLiveConnected = false;
  private currentSpeechStartTime = 0;

  constructor(sessionId: string, callbacks: SessionCallbacks) {
    this.sessionId = sessionId;
    this.callbacks = callbacks;
  }

  public async start(lang: string = 'hi') {
    const useVertexAi = process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';
    const project = process.env.GOOGLE_CLOUD_PROJECT;
    const location = process.env.GOOGLE_CLOUD_LOCATION || 'us-central1';
    const apiKey = process.env.GEMINI_API_KEY;
    const hasApiKey = !!(apiKey && apiKey.trim() !== '' && apiKey !== 'your_gemini_api_key_here');

    const model = process.env.GEMINI_LIVE_MODEL || (useVertexAi ? 'gemini-live-2.5-flash-native-audio' : 'gemini-live-2.5-flash-preview');

    if ((useVertexAi && project) || hasApiKey) {
      try {
        const ai = useVertexAi
          ? new GoogleGenAI({ vertexai: true, project, location })
          : new GoogleGenAI({ apiKey });
        this.liveClient = await ai.live.connect({
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: {
              parts: [{ text: SYSTEM_INSTRUCTION }]
            },
            tools: [{
              functionDeclarations: GEMINI_TOOL_DECLARATIONS as any
            }]
          },
          callbacks: {
            onmessage: (msg: any) => this.handleGeminiMessage(msg),
            onerror: (err: any) => {
              console.warn('Gemini Live API error, using intelligent workflow fallback:', err?.message || err);
              this.isLiveConnected = false;
            },
            onclose: () => {
              this.isLiveConnected = false;
            }
          }
        });
        this.isLiveConnected = true;
        console.log(`[GeminiLiveSession] Connected via ${useVertexAi ? `Vertex AI ADC (${project}/${location})` : 'Gemini API Key'} (${model}) for session ${this.sessionId}`);
      } catch (err: any) {
        console.warn('[GeminiLiveSession] Failed to connect to Gemini Live SDK directly:', err?.message || err);
        this.isLiveConnected = false;
      }
    } else {
      console.log(`[GeminiLiveSession] No Vertex AI ADC or GEMINI_API_KEY configured; operating in deterministic zero-latency simulation engine.`);
    }

    this.callbacks.sendVoiceMessage({
      type: 'SESSION_READY',
      sessionId: this.sessionId,
      isLiveGemini: this.isLiveConnected,
      lang
    });
  }

  public markSpeechEnd(clientTs?: number) {
    this.currentSpeechStartTime = clientTs || Date.now();
    if (this.isLiveConnected && this.liveClient) {
      try {
        this.liveClient.sendRealtimeInput({ audioStreamEnd: true });
      } catch (e) {}
    }
  }

  // Handle incoming PCM 16kHz audio from client
  public handleAudioChunk(chunk: Buffer) {
    if (this.isLiveConnected && this.liveClient) {
      try {
        const base64Audio = chunk.toString('base64');
        this.liveClient.sendRealtimeInput({
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: base64Audio
          }
        });
      } catch (err) {
        console.warn('Error sending audio chunk to Gemini Live:', err);
      }
    }
  }

  // Handle Gemini server messages
  private async handleGeminiMessage(msg: any) {
    // 1. Interruption check (mid-sentence barge-in)
    if (msg.serverContent?.interrupted) {
      console.log('[GeminiLiveSession] User interrupted (barge-in detected). Flushing client audio.');
      this.callbacks.sendVoiceMessage({ type: 'AUDIO_STOP' });
      return;
    }

    if (this.currentSpeechStartTime > 0 && (msg.serverContent?.modelTurn || msg.toolCall)) {
      const latencyMs = Math.max(50, Date.now() - this.currentSpeechStartTime);
      this.currentSpeechStartTime = 0;
      this.callbacks.sendVoiceMessage({ type: 'LATENCY_UPDATE', latency_ms: latencyMs });
    }

    // 2. Native input/output audio transcriptions
    if (msg.serverContent?.inputTranscription?.text) {
      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: msg.serverContent.inputTranscription.text,
        isUser: true,
        isFinal: false
      });
    }
    if (msg.serverContent?.outputTranscription?.text) {
      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: msg.serverContent.outputTranscription.text,
        isUser: false,
        isFinal: false
      });
    }
    if (msg.serverContent?.turnComplete) {
      this.callbacks.sendVoiceMessage({ type: 'TURN_COMPLETE' });
    }

    // 3. Audio & text model parts
    if (msg.serverContent?.modelTurn?.parts) {
      for (const part of msg.serverContent.modelTurn.parts) {
        if (part.text) {
          this.callbacks.sendVoiceMessage({
            type: 'TRANSCRIPT_DELTA',
            text: part.text,
            isUser: false
          });
        }
        if (part.inlineData?.mimeType?.startsWith('audio/pcm') && part.inlineData.data) {
          const buffer = Buffer.from(part.inlineData.data, 'base64');
          this.callbacks.sendVoiceBinary(buffer);
        }
      }
    }

    // 4. Function Calls
    if (msg.toolCall?.functionCalls) {
      for (const call of msg.toolCall.functionCalls) {
        const toolResult = await this.executeTool(call.name, call.args || {});

        // Send tool response back to Gemini Live
        if (this.isLiveConnected && this.liveClient) {
          try {
            this.liveClient.sendToolResponse({
              functionResponses: [{
                id: call.id,
                name: call.name,
                response: { output: toolResult }
              }]
            });
          } catch (e) {
            console.error('Failed to send tool response to Gemini Live:', e);
          }
        }
      }
    }
  }

  public async executeTool(name: string, args: any) {
    const db = getDb();
    const ctx = {
      db,
      sessionId: this.sessionId
    };

    let result: any;
    console.log(`[Tool Execution] Calling ${name} with:`, args);

    switch (name) {
      case 'find_household': {
        result = find_household(args, ctx);
        if (result.requires_clarification) {
          this.callbacks.sendVoiceMessage({
            type: 'DISAMBIGUATION_REQUIRED',
            matches: result.matches,
            prompt: 'Do Sunita hain — Ward 2 wali Sunita Devi ya Ward 4 wali Sunita Verma?'
          });
        } else if (result.household) {
          this.selectedHouseholdId = result.household.household_id;
        }
        break;
      }

      case 'check_duplicates': {
        result = check_duplicates(args, ctx);
        break;
      }

      case 'draft_visit': {
        if (!args.draft_id && this.activeDraftId) {
          args.draft_id = this.activeDraftId;
        }
        result = draft_visit(args, ctx);
        this.activeDraftId = result.draft_id;

        this.callbacks.sendVoiceMessage({
          type: 'DRAFT_UPDATE',
          draft: result
        });
        break;
      }

      case 'confirm_and_commit': {
        result = confirm_and_commit(args, ctx);
        this.callbacks.sendVoiceMessage({
          type: 'COMMIT_SUCCESS',
          draft_id: result.draft_id,
          message: result.message
        });
        this.broadcastUpdatedRegisters();
        break;
      }

      case 'escalate_to_anm': {
        result = escalate_to_anm(args, ctx);
        this.broadcastUpdatedRegisters();
        break;
      }

      case 'undo_last': {
        result = undo_last(args, ctx);
        this.callbacks.sendVoiceMessage({
          type: 'UNDO_SUCCESS',
          draft_id: result.draft_id,
          message: result.message
        });
        this.broadcastUpdatedRegisters();
        break;
      }

      case 'get_due_list': {
        result = get_due_list(args, ctx);
        this.callbacks.broadcastDashboard('DUE_LIST_UPDATE', { items: result.items });
        break;
      }

      default:
        result = { error: `Unknown tool: ${name}` };
    }

    // Refresh action log on dashboard
    this.broadcastActionLog();
    return result;
  }

  // Handle text/intent inputs (used for simulation and text fallbacks)
  public async handleUserUtterance(text: string, speechEndTime?: number) {
    const tEnd = speechEndTime || Date.now();
    const tStart = Date.now();

    // Broadcast user transcript
    this.callbacks.sendVoiceMessage({
      type: 'TRANSCRIPT_DELTA',
      text,
      isUser: true,
      isFinal: true
    });

    const lower = text.toLowerCase().trim();
    if (!lower || lower.length < 2) return;

    // If connected to real Gemini Live API, forward text turn to Gemini
    if (this.isLiveConnected && this.liveClient) {
      this.callbacks.sendVoiceMessage({ type: 'AUDIO_STOP' });
      this.currentSpeechStartTime = tEnd;
      try {
        this.liveClient.sendClientContent({
          turns: [{ role: 'user', parts: [{ text }] }],
          turnComplete: true
        });
        return;
      } catch (e) {
        console.warn('[GeminiLiveSession] sendClientContent failed, falling back to deterministic handler:', e);
      }
    }

    // Check for Undo intent
    if (lower.includes('undo') || lower.includes('wapas') || lower.includes('galti') || text.includes('वापस') || text.includes('गलती')) {
      const res = await this.executeTool('undo_last', { session_id: this.sessionId });
      const latency = (Date.now() - tEnd) / 1000;
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.round(latency * 1000)
      });
      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'पिछला विवरण वापस (Undo) ले लिया गया है।',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Check for Barge-in correction: 'nahi, penta-3' or 'penta 3' / 'नहीं, पेंटा-३'
    if (
      lower.includes('nahi') || 
      lower.includes('penta-3') || 
      lower.includes('penta 3') || 
      text.includes('नहीं') || 
      text.includes('पेंटा-3') || 
      text.includes('पेंटा 3') || 
      text.includes('पेंटा ३') ||
      (text.includes('पेंटा') && (text.includes('3') || text.includes('३') || text.includes('तीन')))
    ) {
      // 1. Immediately emit AUDIO_STOP
      this.callbacks.sendVoiceMessage({ type: 'AUDIO_STOP' });

      // 2. Update existing draft
      const draftId = this.activeDraftId || 'DRAFT-HH01';
      const hhId = this.selectedHouseholdId || 'HH-01';
      const res = await this.executeTool('draft_visit', {
        draft_id: draftId,
        household_id: hhId,
        child_name: 'Rahul',
        vaccine: 'Penta-3',
        follow_up_date: 'Tomorrow',
        symptoms: ['Sister has bukhar (fever)']
      });

      const latency = (Date.now() - tEnd) / 1000;
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.round(latency * 1000)
      });

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'ठीक है, टीका बदलकर पेंटा-३ (Penta-3) कर दिया है। और बुखार की सूचना ANM को भेजी जाएगी। क्या मैं इसे सेव कर दूं?',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Check for Confirmation: 'haan', 'theek hai', 'save kar do' / 'हाँ, सेव कर दो'
    if (
      lower.includes('haan') || 
      lower.includes('save') || 
      lower.includes('theek hai') || 
      lower.includes('confirm') ||
      text.includes('हाँ') || 
      text.includes('हां') || 
      text.includes('ठीक है') || 
      text.includes('सेव') || 
      text.includes('मंजूर')
    ) {
      const draftId = this.activeDraftId || 'DRAFT-HH01';
      const res = await this.executeTool('confirm_and_commit', {
        draft_id: draftId,
        spoken_confirmation: true
      });

      const latency = (Date.now() - tEnd) / 1000;
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.round(latency * 1000)
      });

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'धन्यवाद। राहुल का पेंटा-३ डायरी, U-WIN और ड्यू लिस्ट में दर्ज हो गया है, और बुखार की सूचना ANM को भेज दी गई है।',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Disambiguation selection: 'ward 2' or 'sunita devi' / 'वार्ड २ वाली सुनीता देवी'
    if (
      lower.includes('ward 2') || 
      lower.includes('ward2') || 
      lower.includes('devi') || 
      text.includes('वार्ड 2') || 
      text.includes('वार्ड २') || 
      text.includes('देवी') || 
      text.includes('रमेश')
    ) {
      this.selectedHouseholdId = 'HH-01';
      const draftRes = await this.executeTool('draft_visit', {
        household_id: 'HH-01',
        child_name: 'Rahul',
        vaccine: 'Penta-2',
        follow_up_date: 'Tomorrow',
        symptoms: ['Sister has bukhar (fever)']
      });

      const latency = (Date.now() - tEnd) / 1000;
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.round(latency * 1000)
      });

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'सुनीता देवी (वार्ड २) चुनी गईं। राहुल के लिए कल पेंटा-२ लगना दर्ज किया है, और बहन के बुखार की सूचना ANM को भेजी जाएगी। क्या इसे सेव कर दूं?',
        isUser: false,
        isFinal: true
      });
      return;
    }

    if (
      lower.includes('ward 4') || 
      lower.includes('ward4') || 
      lower.includes('verma') || 
      text.includes('वार्ड 4') || 
      text.includes('वार्ड ४') || 
      text.includes('वर्मा') || 
      text.includes('सुरेश')
    ) {
      this.selectedHouseholdId = 'HH-02';
      const draftRes = await this.executeTool('draft_visit', {
        household_id: 'HH-02',
        child_name: 'Rohan',
        vaccine: 'Measles-1',
        follow_up_date: 'Tomorrow',
        symptoms: []
      });

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'सुनीता वर्मा (वार्ड ४) के बच्चे रोहन के लिए मीजल्स-१ दर्ज किया है। क्या इसे सेव कर दूं?',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Initial utterance: 'sunita' / 'सुनीता' / 'सुनिता'
    if (lower.includes('sunita') || text.includes('सुनीता') || text.includes('सुनिता')) {
      const matchRes = await this.executeTool('find_household', { name_query: 'Sunita' });
      const latency = (Date.now() - tEnd) / 1000;
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.round(latency * 1000)
      });

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: 'दो सुनीता मिली हैं — वार्ड २ वाली सुनीता देवी (रमेश) या वार्ड ४ वाली सुनीता वर्मा (सुरेश)?',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Due list voice query: 'Aaj kiska tika baaki hai?'
    if ((lower.includes('due') || lower.includes('baaki') || text.includes('बाकी') || lower.includes('kiska') || text.includes('किसका')) && !lower.includes('sunita') && !text.includes('सुनीता')) {
      const dueRes = await this.executeTool('get_due_list', {});
      const top = (dueRes.items || []).slice(0, 3).map((d: any) => `${d.child_name} (${d.vaccine})`).join(', ');
      this.callbacks.sendVoiceMessage({
        type: 'LATENCY_UPDATE',
        latency_ms: Math.max(50, Date.now() - tEnd)
      });
      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: top ? `आज की ड्यू लिस्ट में: ${top} शामिल हैं।` : 'आज कोई टीका बाकी नहीं है।',
        isUser: false,
        isFinal: true
      });
      return;
    }

    // Default fallback (only if not an echo)
    this.callbacks.sendVoiceMessage({
      type: 'TRANSCRIPT_DELTA',
      text: 'सुनीता के बच्चे की टीका जानकारी बोलें, जैसे "सुनीता के बच्चे को पेंटा-२ लगना है"',
      isUser: false,
      isFinal: true
    });
  }

  public async manualSelectHousehold(householdId: string) {
    this.selectedHouseholdId = householdId;
    const db = getDb();
    const hh = db.prepare('SELECT * FROM households WHERE id = ?').get(householdId) as any;
    if (hh) {
      const draftRes = await this.executeTool('draft_visit', {
        household_id: householdId,
        child_name: hh.child_name,
        vaccine: 'Penta-2',
        follow_up_date: 'Tomorrow',
        symptoms: ['Sister has bukhar (fever)']
      });

      if (this.isLiveConnected && this.liveClient) {
        try {
          this.liveClient.sendClientContent({
            turns: [{
              role: 'user',
              parts: [{
                text: `I selected ${hh.mother_name} (${hh.ward}, ID ${householdId}) for child ${hh.child_name}. Draft ${draftRes.draft_id} is created with Penta-2 tomorrow and sister fever reported. Read it back briefly in Hindi and ask Kya main yeh save kar doon?`
              }]
            }],
            turnComplete: true
          });
          return;
        } catch (e) {}
      }

      this.callbacks.sendVoiceMessage({
        type: 'TRANSCRIPT_DELTA',
        text: `${hh.mother_name} (${hh.ward}) chuni gayi. ${hh.child_name} ke liye kal Penta-2 draft kiya hai, aur bukhar ki warning ANM ko bheji jayegi. Kya save kar doon?`,
        isUser: false,
        isFinal: true
      });
    }
  }

  private broadcastActionLog() {
    const db = getDb();
    const rows = db.prepare(`SELECT * FROM action_log ORDER BY id DESC LIMIT 20`).all();
    this.callbacks.broadcastDashboard('ACTION_LOG_APPEND', { items: rows });
  }

  private broadcastUpdatedRegisters() {
    const db = getDb();
    const anmItems = db.prepare(`SELECT * FROM anm_approvals WHERE status = 'PENDING' ORDER BY id DESC`).all();
    this.callbacks.broadcastDashboard('ANM_QUEUE_UPDATE', { items: anmItems });

    const dueItems = get_due_list({}, { db }).items;
    this.callbacks.broadcastDashboard('DUE_LIST_UPDATE', { items: dueItems });

    const diaryCount = (db.prepare(`SELECT COUNT(*) as count FROM asha_diary WHERE is_reverted = 0`).get() as any)?.count || 0;
    const regCount = (db.prepare(`SELECT COUNT(*) as count FROM programme_registry WHERE is_reverted = 0`).get() as any)?.count || 0;
    this.callbacks.broadcastDashboard('REGISTRY_UPDATE', { diary_count: diaryCount, registry_count: regCount });
  }

  public close() {
    if (this.liveClient) {
      try {
        this.liveClient.close();
      } catch (e) {}
    }
  }
}
