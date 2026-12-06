import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, parse } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { GeminiLiveSession } from './geminiLiveSession.js';
import { 
  confirm_and_commit, 
  undo_last, 
  get_due_list 
} from './tools.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config(); // Fallback to CWD .env if present

const PORT = parseInt(process.env.PORT || '8080', 10);

// Initialize DB and ensure seeds
const db = getDb();
const count = (db.prepare('SELECT COUNT(*) as c FROM households').get() as any)?.c || 0;
if (count === 0) {
  seedDatabase(db);
}

// Active dashboard clients
const dashboardClients = new Set<WebSocket>();

function broadcastToDashboard(eventType: string, payload: any) {
  const message = JSON.stringify({ type: eventType, ...payload });
  for (const client of dashboardClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

// HTTP Server handling REST API
const server = http.createServer((req, res) => {
  const parsedUrl = parse(req.url || '', true);
  const pathname = parsedUrl.pathname || '';
  const method = req.method || 'GET';

  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Helper to parse JSON body
  const getBody = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', chunk => { data += chunk; });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch (e) {
          reject(e);
        }
      });
      req.on('error', reject);
    });
  };

  // REST endpoints
  if (pathname === '/api/due-list' && method === 'GET') {
    const filter = (parsedUrl.query.filter as any) || 'all';
    const result = get_due_list({ filter });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  if (pathname === '/api/anm/queue' && method === 'GET') {
    const rows = db.prepare(`SELECT * FROM anm_approvals WHERE status = 'PENDING' ORDER BY id DESC`).all();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ items: rows }));
    return;
  }

  if (pathname.startsWith('/api/anm/queue/') && pathname.endsWith('/resolve') && method === 'POST') {
    const parts = pathname.split('/');
    const ticketId = parts[parts.length - 2];
    getBody().then(body => {
      const newStatus = body.status || 'APPROVED';
      const now = new Date().toISOString();
      db.prepare(`UPDATE anm_approvals SET status = ?, reviewed_at = ? WHERE id = ?`).run(newStatus, now, ticketId);
      
      // Log action
      const timestamp = new Date().toTimeString().split(' ')[0];
      db.prepare(`
        INSERT INTO action_log (session_id, timestamp, event_type, message, latency_ms, payload_json)
        VALUES ('ANM-PORTAL', ?, 'ANM_TICKET_RESOLVE', ?, 12, ?)
      `).run(timestamp, `ANM approved ticket ${ticketId}`, JSON.stringify({ ticketId, newStatus }));

      // Broadcast update
      const pending = db.prepare(`SELECT * FROM anm_approvals WHERE status = 'PENDING' ORDER BY id DESC`).all();
      broadcastToDashboard('ANM_QUEUE_UPDATE', { items: pending });
      const logs = db.prepare(`SELECT * FROM action_log ORDER BY id DESC LIMIT 20`).all();
      broadcastToDashboard('ACTION_LOG_APPEND', { items: logs });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, ticketId, status: newStatus }));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return;
  }

  if (pathname === '/api/visits/confirm' && method === 'POST') {
    getBody().then(body => {
      const result = confirm_and_commit({
        draft_id: body.draft_id,
        spoken_confirmation: true
      });
      const logs = db.prepare(`SELECT * FROM action_log ORDER BY id DESC LIMIT 20`).all();
      broadcastToDashboard('ACTION_LOG_APPEND', { items: logs });
      const due = get_due_list({}).items;
      broadcastToDashboard('DUE_LIST_UPDATE', { items: due });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return;
  }

  if (pathname === '/api/visits/undo' && method === 'POST') {
    getBody().then(body => {
      const result = undo_last({ session_id: body.session_id });
      const logs = db.prepare(`SELECT * FROM action_log ORDER BY id DESC LIMIT 20`).all();
      broadcastToDashboard('ACTION_LOG_APPEND', { items: logs });
      const due = get_due_list({}).items;
      broadcastToDashboard('DUE_LIST_UPDATE', { items: due });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return;
  }

  if (pathname === '/api/diary' && method === 'GET') {
    const rows = db.prepare(`SELECT * FROM asha_diary ORDER BY id DESC`).all();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ items: rows }));
    return;
  }

  if (pathname === '/api/registry' && method === 'GET') {
    const rows = db.prepare(`SELECT * FROM programme_registry ORDER BY id DESC`).all();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ items: rows }));
    return;
  }

  if (pathname === '/api/reports/monthly' && method === 'GET') {
    const totalVisits = (db.prepare(`SELECT COUNT(*) as c FROM asha_diary WHERE is_reverted = 0`).get() as any)?.c || 0;
    const scheduled = (db.prepare(`SELECT COUNT(*) as c FROM programme_registry WHERE status = 'SCHEDULED' AND is_reverted = 0`).get() as any)?.c || 0;
    const overdue = (db.prepare(`SELECT COUNT(*) as c FROM due_list WHERE priority_tag = 'overdue'`).get() as any)?.c || 0;
    const zeroDose = (db.prepare(`SELECT COUNT(*) as c FROM due_list WHERE priority_tag = 'zero-dose'`).get() as any)?.c || 0;

    const report = {
      month: 'November 2026',
      sub_centre: 'Ward 2 & Ward 4, Primary Health Centre',
      total_visits_logged: totalVisits,
      vaccines_scheduled: scheduled,
      children_overdue: overdue,
      zero_dose_identified: zeroDose,
      generated_at: new Date().toISOString(),
      summary_text: `Monthly Immunization Progress: ${totalVisits} verified home visits completed. ${scheduled} follow-up doses booked on U-WIN. ${zeroDose} zero-dose children prioritized for outreach.`
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(report));
    return;
  }

  if (pathname === '/api/reminders/mock' && method === 'POST') {
    getBody().then(body => {
      const familyName = body.family_name || 'Sunita Devi';
      const phone = body.phone || '+919876543210';
      const vaccine = body.vaccine || 'Penta-3';
      const scheduledDate = body.scheduled_date || 'Kal (Tomorrow)';
      
      const reminder = {
        status: 'QUEUED',
        channel: 'HINDI_VOICE_CALL_AND_SMS',
        to: phone,
        recipient: familyName,
        message_hindi: `नमस्ते ${familyName} जी! आशा साथी से सूचना: कल ${vaccine} के टीके का समय है। कृपया स्वास्थ्य उप-केंद्र अवश्य पधारें।`,
        queued_at: new Date().toISOString()
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reminder));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return;
  }

  // Health check
  if (pathname === '/healthz' || (pathname === '/' && !process.env.NEXT_INTERNAL_URL)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy', service: 'asha-saathi-gateway' }));
    return;
  }

  // In single-port Cloud Run deployment, forward UI/static routes to internal Next.js server
  if (process.env.NEXT_INTERNAL_URL) {
    const target = new URL(process.env.NEXT_INTERNAL_URL);
    const proxyReq = http.request(
      {
        hostname: target.hostname,
        port: target.port || 3000,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: target.host }
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );
    proxyReq.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Next.js upstream unavailable: ${err.message}` }));
    });
    req.pipe(proxyReq, { end: true });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint not found' }));
});

// WebSocket Server
const wssVoice = new WebSocketServer({ noServer: true });
const wssDashboard = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const { pathname } = parse(request.url || '');

  if (pathname === '/ws/voice') {
    wssVoice.handleUpgrade(request, socket, head, ws => {
      wssVoice.emit('connection', ws, request);
    });
  } else if (pathname === '/ws/dashboard') {
    wssDashboard.handleUpgrade(request, socket, head, ws => {
      wssDashboard.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// /ws/voice Connection Handler
wssVoice.on('connection', (ws) => {
  const sessionId = `VOICE-${Date.now()}`;
  console.log(`[ws/voice] ASHA client connected: ${sessionId}`);

  let session: GeminiLiveSession | null = new GeminiLiveSession(sessionId, {
    sendVoiceMessage: (msg: any) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    },
    sendVoiceBinary: (chunk: Buffer) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(chunk);
      }
    },
    broadcastDashboard: (event: string, payload: any) => {
      broadcastToDashboard(event, payload);
    }
  });

  session.start('hi');

  ws.on('message', async (data, isBinary) => {
    if (isBinary) {
      // 16kHz PCM audio chunk from client AudioWorklet
      session?.handleAudioChunk(data as Buffer);
    } else {
      try {
        const text = data.toString();
        const msg = JSON.parse(text);

        switch (msg.type) {
          case 'SESSION_START':
            console.log(`[ws/voice] Session start requested: ${msg.lang}`);
            break;

          case 'TEXT_PROMPT':
            await session?.handleUserUtterance(msg.text, msg.client_ts);
            break;

          case 'MANUAL_SELECT_HOUSEHOLD':
            await session?.manualSelectHousehold(msg.household_id);
            break;

          case 'MANUAL_CONFIRM':
            await session?.executeTool('confirm_and_commit', {
              draft_id: msg.draft_id,
              spoken_confirmation: true
            });
            break;

          case 'MANUAL_CORRECT':
            await session?.executeTool('draft_visit', {
              draft_id: msg.draft_id,
              household_id: 'HH-01',
              child_name: 'Rahul',
              vaccine: msg.vaccine || 'Penta-3',
              follow_up_date: 'Tomorrow',
              symptoms: ['Sister has bukhar']
            });
            break;

          case 'USER_SPEECH_END':
            session?.markSpeechEnd(msg.client_ts);
            break;

          default:
            console.log('[ws/voice] Unknown message:', msg);
        }
      } catch (e) {
        console.error('[ws/voice] Error processing JSON frame:', e);
      }
    }
  });

  ws.on('close', () => {
    console.log(`[ws/voice] Client disconnected: ${sessionId}`);
    session?.close();
    session = null;
  });
});

// /ws/dashboard Connection Handler
wssDashboard.on('connection', (ws) => {
  console.log('[ws/dashboard] ANM Dashboard connected');
  dashboardClients.add(ws);

  // Send initial state snapshot immediately
  try {
    const logs = db.prepare(`SELECT * FROM action_log ORDER BY id DESC LIMIT 20`).all();
    const anmItems = db.prepare(`SELECT * FROM anm_approvals WHERE status = 'PENDING' ORDER BY id DESC`).all();
    const dueItems = get_due_list({}).items;
    const diaryCount = (db.prepare(`SELECT COUNT(*) as c FROM asha_diary WHERE is_reverted = 0`).get() as any)?.c || 0;
    const regCount = (db.prepare(`SELECT COUNT(*) as c FROM programme_registry WHERE is_reverted = 0`).get() as any)?.c || 0;

    ws.send(JSON.stringify({ type: 'ACTION_LOG_APPEND', items: logs }));
    ws.send(JSON.stringify({ type: 'ANM_QUEUE_UPDATE', items: anmItems }));
    ws.send(JSON.stringify({ type: 'DUE_LIST_UPDATE', items: dueItems }));
    ws.send(JSON.stringify({ type: 'REGISTRY_UPDATE', diary_count: diaryCount, registry_count: regCount }));
  } catch (err) {
    console.error('Failed to send initial dashboard snapshot:', err);
  }

  ws.on('close', () => {
    dashboardClients.delete(ws);
    console.log('[ws/dashboard] ANM Dashboard disconnected');
  });
});

server.listen(PORT, () => {
  console.log(`🚀 ASHA Saathi Realtime Gateway running on http://localhost:${PORT}`);
  console.log(`   /ws/voice     -> ws://localhost:${PORT}/ws/voice`);
  console.log(`   /ws/dashboard -> ws://localhost:${PORT}/ws/dashboard`);
});
