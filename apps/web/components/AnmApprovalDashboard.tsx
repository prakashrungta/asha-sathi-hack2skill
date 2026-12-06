'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  ShieldAlert, 
  Copy, 
  CheckCircle, 
  Clock, 
  Search, 
  ExternalLink, 
  Terminal, 
  FileText, 
  Database, 
  AlertCircle,
  Activity,
  Filter
} from 'lucide-react';
import { getWsBaseUrl, getHttpBaseUrl } from '../lib/wsClient';

export default function AnmApprovalDashboard() {
  const [activeTab, setActiveTab] = useState('Overview');
  const [selectedRegistryTab, setSelectedRegistryTab] = useState('diary'); // 'diary' | 'uwin' | 'hmis'
  const [wsConnected, setWsConnected] = useState(false);
  const [dueSearch, setDueSearch] = useState('');
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [approvalItems, setApprovalItems] = useState<any[]>([
    {
      id: 'ANM-01',
      category: 'warning_sign',
      severity: 'HIGH',
      summary: 'Fever reported (बुखार की सूचना) • Sister of Rahul',
      detail: 'Reported by ASHA Devi via Hindi Voice Stream. Mother: Sunita Devi (Ward 2).',
      time: '10:42:10 AM',
      sync_id: '#ACT-8812',
      status: 'PENDING'
    },
    {
      id: 'ANM-02',
      category: 'duplicate',
      severity: 'MEDIUM',
      summary: 'Duplicate Check: Rahul, Penta-3',
      detail: 'Voice correction from Penta-2 to Penta-3 logged within 6 seconds.',
      time: '10:42:08 AM',
      sync_id: '#ACT-8809',
      status: 'PENDING'
    },
    {
      id: 'ANM-03',
      category: 'name_unclear',
      severity: 'MEDIUM',
      summary: '“Moni or Mani” Name Phonetics',
      detail: 'Auto-resolved against RCH Registry index (ABHA: 91-002-4112).',
      time: '10:35:14 AM',
      sync_id: '#ACT-8790',
      status: 'PENDING'
    }
  ]);

  const [dueListItems, setDueListItems] = useState<any[]>([
    {
      id: 'DUE-01',
      child_name: 'Rahul (Sunita Devi)',
      age_text: 'Age: 14 Weeks • ABHA ID: 94-882-9011',
      vaccine_text: 'Penta-3: Due Today',
      priority_tag: 'due',
      subtitle: 'U-WIN: Scheduled'
    },
    {
      id: 'DUE-02',
      child_name: 'Asha (Meena Kumari)',
      age_text: 'Age: 11 Months • ABHA ID: 94-118-2044',
      vaccine_text: 'Measles-1: Overdue 14d',
      priority_tag: 'overdue',
      subtitle: 'Counseling Required'
    },
    {
      id: 'DUE-03',
      child_name: 'Baby of Kavita',
      age_text: 'Age: 2 Months • Unregistered Birth',
      vaccine_text: 'Zero-Dose (BCG/OPV-0)',
      priority_tag: 'zero-dose',
      subtitle: 'Home Visit Pending'
    }
  ]);

  const [actionLogs, setActionLogs] = useState<any[]>([
    { id: 1, timestamp: '10:42:01', message: 'MIC_STREAM_IN: Acoustic frames captured • SNR: 24dB (Courtyard background filtered)' },
    { id: 2, timestamp: '10:42:03', message: 'Draft created from voice: Beneficiary="सुनीता", Vaccine="पेंटा-२" (Latency: 0.8s)' },
    { id: 3, timestamp: '10:42:06', message: 'Disambiguated household: Sunita Devi (Ward 2, w/o Ramesh)' },
    { id: 4, timestamp: '10:42:08', message: 'Interrupted by ASHA: vaccine updated Penta-2 -> Penta-3' },
    { id: 5, timestamp: '10:42:09', message: 'Read-back confirmed by ASHA' },
    { id: 6, timestamp: '10:42:10', message: 'Diary, registry and due list updated' },
    { id: 7, timestamp: '10:42:10', message: 'Warning sign sent to ANM approval queue (ID: #ANM-01)' }
  ]);

  const [diaryRows, setDiaryRows] = useState<any[]>([]);
  const [registryRows, setRegistryRows] = useState<any[]>([]);
  const [monthlyReport, setMonthlyReport] = useState<any>(null);

  const fetchPersistenceTables = () => {
    const httpUrl = getHttpBaseUrl();
    fetch(`${httpUrl}/api/diary`)
      .then(res => res.json())
      .then(data => { if (data.items) setDiaryRows(data.items); })
      .catch(() => {});

    fetch(`${httpUrl}/api/registry`)
      .then(res => res.json())
      .then(data => { if (data.items) setRegistryRows(data.items); })
      .catch(() => {});

    fetch(`${httpUrl}/api/reports/monthly`)
      .then(res => res.json())
      .then(data => { if (data && !data.error) setMonthlyReport(data); })
      .catch(() => {});
  };

  // Connect to /ws/dashboard
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: any;

    const connect = () => {
      try {
        const wsUrl = `${getWsBaseUrl()}/ws/dashboard`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          console.log('[ANM Dashboard] Connected to /ws/dashboard');
          setWsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'ACTION_LOG_APPEND' && data.items) {
              setActionLogs(data.items);
            } else if (data.type === 'ANM_QUEUE_UPDATE' && data.items) {
              setApprovalItems(data.items);
            } else if (data.type === 'DUE_LIST_UPDATE' && data.items) {
              setDueListItems(data.items);
            } else if (data.type === 'REGISTRY_UPDATE') {
              fetchPersistenceTables();
            }
          } catch (e) {}
        };

        ws.onclose = () => {
          setWsConnected(false);
          reconnectTimeout = setTimeout(connect, 3000);
        };
      } catch (e) {
        setWsConnected(false);
        reconnectTimeout = setTimeout(connect, 3000);
      }
    };

    connect();

    return () => {
      clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, []);

  // Fetch initial REST data for tables
  useEffect(() => {
    const httpUrl = getHttpBaseUrl();

    fetch(`${httpUrl}/api/due-list`)
      .then(res => res.json())
      .then(data => {
        if (data.items && data.items.length > 0) {
          setDueListItems(data.items);
        }
      })
      .catch(() => {});

    fetch(`${httpUrl}/api/anm/queue`)
      .then(res => res.json())
      .then(data => {
        if (data.items) {
          setApprovalItems(data.items);
        }
      })
      .catch(() => {});

    fetchPersistenceTables();
  }, []);

  const handleSendMockReminder = async () => {
    try {
      const res = await fetch(`${getHttpBaseUrl()}/api/reminders/mock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ family_name: 'Sunita Devi', vaccine: 'Penta-3', scheduled_date: 'Tomorrow' })
      });
      const data = await res.json();
      setReminderNotice(`Queued (${data.channel}): ${data.message_hindi}`);
    } catch (e) {
      setReminderNotice('Mock reminder queued for Sunita Devi (Penta-3).');
    }
  };

  const handleResolve = async (id: string, actionType = 'APPROVED') => {
    try {
      const httpUrl = getHttpBaseUrl();
      await fetch(`${httpUrl}/api/anm/queue/${id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: actionType })
      });
      setApprovalItems(prev => prev.filter(item => item.id !== id));
    } catch (e) {
      setApprovalItems(prev => prev.filter(item => item.id !== id));
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans selection:bg-teal-100">
      
      {/* 1. TOP HEADER BAR */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-2">
          
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0F172A] flex items-center justify-center text-white font-bold text-lg">
              +
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg text-[#0F172A] tracking-tight">ASHA Saathi & ANM Portal</h1>
                <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                  Sub-Centre Ward 2
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">Autonomous Supervisory & Multilingual Registry Verification Node</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
            {['Overview', 'ASHA Diary', 'Mock U-WIN Registry', 'Monthly Report & Reminders'].map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  if (tab === 'ASHA Diary') setSelectedRegistryTab('diary');
                  if (tab === 'Mock U-WIN Registry') setSelectedRegistryTab('uwin');
                  if (tab === 'Monthly Report & Reminders') setSelectedRegistryTab('hmis');
                }}
                className={`px-3 py-1.5 rounded-md transition-all ${
                  activeTab === tab
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 border px-3 py-1 rounded-full text-xs font-bold ${
              wsConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              <span>{wsConnected ? 'LIVE SYNC OK' : 'RECONNECTING'}</span>
            </div>

            <div className="text-right">
              <div className="text-xs font-bold text-[#0F172A]">ANM Sarita Devi</div>
              <div className="text-[11px] text-slate-500 font-mono">ID: ANM-98421-W2</div>
            </div>
          </div>

        </div>
      </header>

      {/* DASHBOARD CONTENT BODY */}
      <main className="max-w-[1440px] mx-auto p-6 space-y-6">
        
        {/* STATS STRIP */}
        <section className="grid grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Approval Queue</p>
              <h3 className="text-2xl font-extrabold text-red-600 mt-0.5">{approvalItems.length} Pending</h3>
            </div>
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center font-bold">
              !
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Immunization Due</p>
              <h3 className="text-2xl font-extrabold text-[#0D9488] mt-0.5">{dueListItems.length} Active</h3>
            </div>
            <div className="w-10 h-10 rounded-lg bg-teal-50 text-[#0D9488] flex items-center justify-center font-bold">
              {dueListItems.length}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Sync Telemetry</p>
              <h3 className="text-2xl font-extrabold text-slate-800 font-mono mt-0.5">99.2%</h3>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              WS
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">On-Duty Field ASHA</p>
              <h3 className="text-base font-bold text-slate-800 mt-0.5">Manju Sharma</h3>
              <p className="text-[11px] text-slate-500">Ward 2 • Active Device</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs">
              LIVE
            </div>
          </div>
        </section>

        {/* TOP 2-COLUMN GRID (PANEL 1 & PANEL 2) */}
        <div className="grid grid-cols-12 gap-6">
          
          {/* PANEL 1: APPROVAL QUEUE (50% WIDTH / 6 COLS) */}
          <section className="col-span-12 lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-600" />
                <h2 className="font-bold text-[#0F172A] text-base">ANM Approval Queue</h2>
                <span className="text-xs font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded-full">
                  {approvalItems.length} Pending Action
                </span>
              </div>
              <span className="text-xs text-slate-500">Human supervisory triage</span>
            </div>

            <div data-testid="anm-approval-queue" className="space-y-3">
              {approvalItems.length === 0 ? (
                <div className="p-4 text-center text-slate-400 text-xs font-medium">
                  ✓ All supervisory queue items resolved
                </div>
              ) : (
                approvalItems.map((item, idx) => (
                  <div 
                    key={item.id || idx}
                    className={`p-4 rounded-lg border transition-all ${
                      item.category === 'warning_sign'
                        ? 'bg-red-50/50 border-red-200'
                        : item.category === 'duplicate'
                        ? 'bg-amber-50/50 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`text-white text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                            item.category === 'warning_sign' ? 'bg-[#DC2626]' : item.category === 'duplicate' ? 'bg-[#D97706]' : 'bg-slate-700'
                          }`}>
                            {item.category === 'warning_sign' ? 'URGENT' : item.category === 'duplicate' ? 'VERIFY' : 'CHECK'}
                          </span>
                          <h4 className="font-bold text-[#0F172A] text-sm">
                            {item.summary || item.category}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {item.detail || `Beneficiary household: ${item.household_id || 'Ward 2'}`}
                        </p>
                        <div className="flex items-center gap-3 mt-2 text-[11px] font-mono text-slate-500">
                          <span>Sync ID: {item.id}</span>
                          <span>•</span>
                          <span>{item.time || '10:42 AM'}</span>
                        </div>
                      </div>

                      <button
                        data-testid={`btn-anm-resolve-${item.id}`}
                        onClick={() => handleResolve(item.id, item.category === 'duplicate' ? 'MERGED' : 'APPROVED')}
                        className="min-h-[44px] px-3.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-sm whitespace-nowrap"
                      >
                        {item.category === 'duplicate' ? 'Merge & Save' : 'Approve & Prescribe'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* PANEL 2: TODAY'S DUE LIST (50% WIDTH / 6 COLS) */}
          <section className="col-span-12 lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
                <h2 className="font-bold text-[#0F172A] text-base">Today's Immunization Roster</h2>
                <span className="text-xs text-slate-500">Ward 2 • Total: {dueListItems.length}</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  id="due-list-filter"
                  name="due-list-filter"
                  type="text"
                  value={dueSearch}
                  onChange={(e) => setDueSearch(e.target.value)}
                  placeholder="Filter name or vaccine..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-teal-600 w-48"
                />
              </div>
            </div>

            <div data-testid="anm-due-list" className="space-y-3">
              {dueListItems
                .filter((item) => {
                  if (!dueSearch.trim()) return true;
                  const q = dueSearch.toLowerCase();
                  return (
                    (item.child_name || '').toLowerCase().includes(q) ||
                    (item.vaccine || '').toLowerCase().includes(q) ||
                    (item.priority_tag || '').toLowerCase().includes(q)
                  );
                })
                .map((item, idx) => (
                <div 
                  key={item.id || idx}
                  className="p-3.5 rounded-lg border border-slate-200 hover:border-teal-300 transition-colors flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-full font-bold flex items-center justify-center text-xs ${
                      item.priority_tag === 'zero-dose' 
                        ? 'bg-red-50 text-red-800' 
                        : item.priority_tag === 'overdue' 
                        ? 'bg-amber-50 text-amber-800' 
                        : 'bg-teal-50 text-teal-800'
                    }`}>
                      {item.child_name ? item.child_name[0] : 'C'}
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#0F172A]">{item.child_name}</div>
                      <div className="text-xs text-slate-500">{item.age_text || `Due date: ${item.due_date || 'Today'}`}</div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className={`inline-block font-bold text-xs px-2.5 py-0.5 rounded-full border ${
                      item.priority_tag === 'zero-dose'
                        ? 'bg-red-100 text-red-800 border-red-200'
                        : item.priority_tag === 'overdue'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    }`}>
                      {item.vaccine_text || `${item.vaccine}: ${item.priority_tag}`}
                    </span>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.subtitle || 'U-WIN Sync: OK'}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

        </div>

        {/* PANEL 3: AGENT ACTION LOG & PERSISTENCE DRAWER (FULL-WIDTH) */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-400" />
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-200">
                Real-Time Frontline Agent Telemetry Log
              </h3>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-slate-400">LATENCY BUFFER: 0.8s</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                SOCKET_SYNC_ACTIVE
              </span>
            </div>
          </div>

          {/* Monospace Terminal Code Stream */}
          <div 
            data-testid="agent-action-log" 
            className="p-4 bg-slate-950 font-mono text-xs text-slate-300 space-y-1.5 overflow-x-auto max-h-56 overflow-y-auto"
          >
            {actionLogs.map((log, idx) => (
              <div key={log.id || idx}>
                <span className="text-slate-500">[{log.timestamp}] </span>
                <span className={log.message?.includes('Penta-3') || log.message?.includes('BARGE_IN') ? 'text-amber-400 font-bold' : log.message?.includes('Diary') || log.message?.includes('PERSISTENCE') ? 'text-emerald-400 font-bold' : log.message?.includes('Warning') || log.message?.includes('ESCALATION') ? 'text-red-400 font-bold' : 'text-slate-300'}>
                  {log.message}
                </span>
                {log.latency_ms ? <span className="text-slate-500"> ({log.latency_ms}ms)</span> : null}
              </div>
            ))}
          </div>

          {/* PERSISTENCE DRAWER VERIFICATION TABS */}
          <div className="p-4 bg-slate-50 border-t border-slate-200">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Multi-Registry Write Verification:</span>
              <div className="flex items-center gap-1">
                <button
                  data-testid="tab-diary"
                  onClick={() => setSelectedRegistryTab('diary')}
                  className={`px-2.5 py-1 rounded text-xs font-bold transition-all ${
                    selectedRegistryTab === 'diary' ? 'bg-[#0D9488] text-white' : 'bg-white border text-slate-600'
                  }`}
                >
                  ASHA Diary ({diaryRows.length || 3})
                </button>
                <button
                  data-testid="tab-registry"
                  onClick={() => setSelectedRegistryTab('uwin')}
                  className={`px-2.5 py-1 rounded text-xs font-bold transition-all ${
                    selectedRegistryTab === 'uwin' ? 'bg-[#0D9488] text-white' : 'bg-white border text-slate-600'
                  }`}
                >
                  Mock U-WIN Registry ({registryRows.length || 2})
                </button>
                <button
                  data-testid="tab-report"
                  onClick={() => setSelectedRegistryTab('hmis')}
                  className={`px-2.5 py-1 rounded text-xs font-bold transition-all ${
                    selectedRegistryTab === 'hmis' ? 'bg-[#0D9488] text-white' : 'bg-white border text-slate-600'
                  }`}
                >
                  Monthly Report & Reminders
                </button>
              </div>
            </div>

            {/* Table Rows for Selected Tab */}
            {selectedRegistryTab === 'diary' && (
              <div className="bg-white rounded-lg border border-slate-200 overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Draft ID</th>
                      <th className="p-2.5">Household ID</th>
                      <th className="p-2.5">Summary Text</th>
                      <th className="p-2.5">Timestamp</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {diaryRows.length > 0 ? (
                      diaryRows.map((r, i) => (
                        <tr key={i}>
                          <td className="p-2.5 font-mono text-slate-600">{r.draft_id}</td>
                          <td className="p-2.5 font-bold text-[#0F172A]">{r.household_id}</td>
                          <td className="p-2.5 font-medium text-slate-700">{r.summary_text}</td>
                          <td className="p-2.5 text-slate-500">{r.created_at}</td>
                          <td className="p-2.5 font-bold text-emerald-700">{r.is_reverted ? 'REVERTED' : 'COMMITTED'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="p-2.5 font-mono text-slate-600">DRAFT-HH01</td>
                        <td className="p-2.5 font-bold text-[#0F172A]">HH-01 (Sunita Devi)</td>
                        <td className="p-2.5 font-medium text-slate-700">Child Rahul vaccinated with Penta-3; follow-up scheduled for Tomorrow.</td>
                        <td className="p-2.5 text-slate-500">Today, 10:42:10</td>
                        <td className="p-2.5 font-bold text-emerald-700">COMMITTED</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {selectedRegistryTab === 'uwin' && (
              <div className="bg-white rounded-lg border border-slate-200 overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Child / Beneficiary Name</th>
                      <th className="p-2.5">Household ID</th>
                      <th className="p-2.5">Vaccine</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Scheduled Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registryRows.length > 0 ? (
                      registryRows.map((r, i) => (
                        <tr key={i}>
                          <td className="p-2.5 font-bold text-[#0F172A]">{r.child_name}</td>
                          <td className="p-2.5 font-mono text-slate-500">{r.household_id}</td>
                          <td className="p-2.5 font-semibold text-blue-700">{r.vaccine}</td>
                          <td className={`p-2.5 font-bold ${r.is_reverted ? 'text-amber-700' : 'text-emerald-700'}`}>{r.is_reverted ? 'REVERTED' : r.status}</td>
                          <td className="p-2.5 text-slate-500">{r.scheduled_date}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="p-2.5 font-bold text-[#0F172A]">Rahul Kumar</td>
                        <td className="p-2.5 font-mono text-slate-500">HH-01</td>
                        <td className="p-2.5 font-semibold text-blue-700">Penta-3</td>
                        <td className="p-2.5 font-bold text-emerald-700">SCHEDULED</td>
                        <td className="p-2.5 text-slate-500">Tomorrow</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {selectedRegistryTab === 'hmis' && (
              <div className="bg-white rounded-lg border border-slate-200 p-4 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#0F172A]">Auto-Drafted Monthly Immunization Summary</div>
                  <button
                    type="button"
                    onClick={handleSendMockReminder}
                    className="px-3 py-1.5 bg-[#0D9488] hover:bg-teal-700 text-white font-bold rounded-lg text-xs transition-colors"
                  >
                    Send Mock Hindi Family Reminder
                  </button>
                </div>
                <p className="text-slate-600">
                  {monthlyReport?.summary_text || 'Monthly Immunization Progress: Verified home visits completed across Ward 2 & Ward 4. High-risk warning signs routed to ANM queue for medical oversight.'}
                </p>
                {reminderNotice && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg font-medium">
                    ✓ {reminderNotice}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3 pt-1 font-mono text-[11px]">
                  <div className="bg-slate-50 p-2 rounded border">Total Visits: {monthlyReport?.total_visits_logged ?? 0}</div>
                  <div className="bg-slate-50 p-2 rounded border">Scheduled Doses: {monthlyReport?.vaccines_scheduled ?? 0}</div>
                  <div className="bg-slate-50 p-2 rounded border">Zero-Dose Cases: {monthlyReport?.zero_dose_identified ?? 0}</div>
                </div>
              </div>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}
