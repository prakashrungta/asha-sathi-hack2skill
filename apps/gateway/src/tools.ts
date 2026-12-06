import { getDb } from './db.js';
import { checkDangerSigns, normalizeName } from './workflowRules.js';

export interface ToolContext {
  db?: any;
  sessionId?: string;
  onBroadcast?: (event: string, payload: any) => void;
}

// 1. find_household
export function find_household(args: { name_query: string; ward?: string }, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  const query = normalizeName(args.name_query);
  const ward = args.ward?.trim().toLowerCase();

  let sql = `SELECT * FROM households WHERE LOWER(mother_name) LIKE ? OR LOWER(child_name) LIKE ?`;
  const params: any[] = [`%${query}%`, `%${query}%`];

  if (ward) {
    sql += ` AND LOWER(ward) = ?`;
    params.push(ward);
  }

  const rows = db.prepare(sql).all(...params) as any[];

  const matches = rows.map(r => ({
    household_id: r.id,
    mother_name: r.mother_name,
    husband_name: r.husband_name,
    ward: r.ward,
    child_name: r.child_name,
    child_age_months: r.child_age_months,
    vaccines_completed: JSON.parse(r.vaccines_completed_json || '[]')
  }));

  const requires_clarification = matches.length !== 1;

  // Log action
  logAction(db, ctx.sessionId || 'SYSTEM', 'find_household', `Found ${matches.length} matches for "${args.name_query}"`, 12, {
    matches: matches.length,
    requires_clarification
  });

  return {
    match_count: matches.length,
    requires_clarification,
    matches,
    household: matches.length === 1 ? matches[0] : null
  };
}

// 2. check_duplicates
export function check_duplicates(args: { household_id: string; vaccine: string; visit_date?: string }, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  
  // Check recent diary / registry
  const recent = db.prepare(`
    SELECT * FROM programme_registry 
    WHERE household_id = ? AND vaccine = ? AND is_reverted = 0
  `).all(args.household_id, args.vaccine) as any[];

  // Also check completed list in household
  const hh = db.prepare(`SELECT * FROM households WHERE id = ?`).get(args.household_id) as any;
  const completed: string[] = hh ? JSON.parse(hh.vaccines_completed_json || '[]') : [];

  const isDuplicate = recent.length > 0 || completed.includes(args.vaccine);

  logAction(db, ctx.sessionId || 'SYSTEM', 'check_duplicates', `Duplicate check for ${args.vaccine}: ${isDuplicate ? 'FLAGGED' : 'CLEAR'}`, 8, {
    isDuplicate,
    household_id: args.household_id,
    vaccine: args.vaccine
  });

  return {
    duplicate_detected: isDuplicate,
    message: isDuplicate 
      ? `Warning: ${args.vaccine} was already logged or scheduled recently for this child.` 
      : `No duplicates found for ${args.vaccine}.`
  };
}

// 3. draft_visit
export function draft_visit(args: {
  draft_id?: string;
  household_id: string;
  child_name: string;
  vaccine: string;
  follow_up_date: string;
  symptoms: string[];
}, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  const sessionId = ctx.sessionId || 'SESSION-DEFAULT';

  // Deterministic danger-sign rule
  const warning_flag = checkDangerSigns(args.symptoms) ? 1 : 0;
  const symptomsJson = JSON.stringify(args.symptoms || []);
  const now = new Date().toISOString();

  let draftId = args.draft_id;

  if (draftId) {
    const existing = db.prepare(`SELECT * FROM visit_drafts WHERE draft_id = ?`).get(draftId) as any;
    if (existing) {
      // Overwrite / Update without duplicate draft
      db.prepare(`
        UPDATE visit_drafts
        SET child_name = ?, vaccine = ?, follow_up_date = ?, symptoms_json = ?, warning_flag = ?, status = 'PENDING_CONFIRMATION'
        WHERE draft_id = ?
      `).run(args.child_name, args.vaccine, args.follow_up_date, symptomsJson, warning_flag, draftId);

      logAction(db, sessionId, 'draft_visit_update', `Updated draft ${draftId}: ${existing.vaccine} -> ${args.vaccine}`, 15, {
        draft_id: draftId,
        previous_vaccine: existing.vaccine,
        updated_vaccine: args.vaccine,
        warning_flag: !!warning_flag
      });

      return {
        draft_id: draftId,
        household_id: args.household_id,
        child_name: args.child_name,
        vaccine: args.vaccine,
        previous_vaccine: existing.vaccine,
        follow_up_date: args.follow_up_date,
        symptoms: args.symptoms,
        warning_flag: !!warning_flag,
        status: 'PENDING_CONFIRMATION',
        updated: true
      };
    }
  }

  // Insert new draft
  draftId = draftId || `DRAFT-${Date.now()}`;
  db.prepare(`
    INSERT INTO visit_drafts (draft_id, session_id, household_id, child_name, vaccine, follow_up_date, symptoms_json, warning_flag, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_CONFIRMATION', ?)
  `).run(draftId, sessionId, args.household_id, args.child_name, args.vaccine, args.follow_up_date, symptomsJson, warning_flag, now);

  logAction(db, sessionId, 'draft_visit', `Draft created from voice: ${args.child_name} - ${args.vaccine}`, 14, {
    draft_id: draftId,
    vaccine: args.vaccine,
    warning_flag: !!warning_flag
  });

  return {
    draft_id: draftId,
    household_id: args.household_id,
    child_name: args.child_name,
    vaccine: args.vaccine,
    follow_up_date: args.follow_up_date,
    symptoms: args.symptoms,
    warning_flag: !!warning_flag,
    status: 'PENDING_CONFIRMATION',
    updated: false
  };
}

// 4. confirm_and_commit
export function confirm_and_commit(args: { draft_id: string; spoken_confirmation: boolean }, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  const sessionId = ctx.sessionId || 'SESSION-DEFAULT';

  // HARD GUARDRAIL: Reject without explicit spoken confirmation
  if (args.spoken_confirmation !== true) {
    throw new Error('HARD GUARDRAIL: Cannot commit without explicit spoken confirmation.');
  }

  const draft = db.prepare(`SELECT * FROM visit_drafts WHERE draft_id = ?`).get(args.draft_id) as any;
  if (!draft) {
    throw new Error(`Draft ${args.draft_id} not found.`);
  }

  if (draft.status !== 'PENDING_CONFIRMATION') {
    throw new Error(`Draft not in PENDING_CONFIRMATION state (current: ${draft.status}).`);
  }

  const now = new Date().toISOString();

  // ATOMIC SQLite TRANSACTION
  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Mark draft committed
    db.prepare(`UPDATE visit_drafts SET status = 'COMMITTED' WHERE draft_id = ?`).run(args.draft_id);

    // 2. Insert asha_diary
    const summaryText = `Child ${draft.child_name} due for ${draft.vaccine}; follow-up scheduled for ${draft.follow_up_date}. Symptoms: ${draft.symptoms_json}`;
    db.prepare(`
      INSERT INTO asha_diary (draft_id, household_id, summary_text, transcript_excerpt, created_at, is_reverted)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(args.draft_id, draft.household_id, summaryText, 'Spoken confirmation recorded.', now);

    // 3. Upsert programme_registry
    db.prepare(`
      INSERT INTO programme_registry (draft_id, household_id, child_name, vaccine, status, scheduled_date, updated_at, is_reverted)
      VALUES (?, ?, ?, ?, 'SCHEDULED', ?, ?, 0)
    `).run(args.draft_id, draft.household_id, draft.child_name, draft.vaccine, draft.follow_up_date, now);

    // 4. Update due_list with prev_state_json for undo
    const existingDue = db.prepare(`SELECT * FROM due_list WHERE household_id = ? AND child_name = ?`).get(draft.household_id, draft.child_name) as any;
    const dueId = existingDue ? existingDue.id : `DUE-${Date.now()}`;
    const prevStateJson = existingDue ? JSON.stringify(existingDue) : null;

    if (existingDue) {
      db.prepare(`
        UPDATE due_list 
        SET vaccine = ?, due_date = ?, priority_tag = 'due', status = 'DONE', prev_state_json = ?
        WHERE id = ?
      `).run(draft.vaccine, draft.follow_up_date, prevStateJson, dueId);
    } else {
      db.prepare(`
        INSERT INTO due_list (id, household_id, child_name, vaccine, due_date, priority_tag, status, prev_state_json)
        VALUES (?, ?, ?, ?, ?, 'due', 'DONE', ?)
      `).run(dueId, draft.household_id, draft.child_name, draft.vaccine, draft.follow_up_date, prevStateJson);
    }

    // 5. If clinical danger sign was flagged, automatically escalate to ANM queue
    if (draft.warning_flag === 1) {
      const anmId = `ANM-${Date.now()}`;
      const symptoms = JSON.parse(draft.symptoms_json || '[]').join(', ');
      db.prepare(`
        INSERT INTO anm_approvals (id, draft_id, category, household_id, summary, severity, status, reviewed_at)
        VALUES (?, ?, 'warning_sign', ?, ?, 'HIGH', 'PENDING', null)
      `).run(anmId, args.draft_id, draft.household_id, `Fever/warning reported for ${draft.child_name} family: ${symptoms}`);
      
      logAction(db, sessionId, 'escalate_to_anm', 'Warning sign sent to ANM approval queue', 10, {
        anm_id: anmId,
        category: 'warning_sign',
        severity: 'HIGH'
      });
    }

    // 6. Action log entry
    logAction(db, sessionId, 'confirm_and_commit', 'Diary, registry and due list updated', 20, {
      draft_id: args.draft_id,
      child_name: draft.child_name,
      vaccine: draft.vaccine
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    success: true,
    draft_id: args.draft_id,
    message: 'Diary, registry and due list updated'
  };
}

// 5. escalate_to_anm
export function escalate_to_anm(args: { draft_id: string; household_id: string; symptom_summary: string }, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  const sessionId = ctx.sessionId || 'SESSION-DEFAULT';
  const anmId = `ANM-${Date.now()}`;

  db.prepare(`
    INSERT INTO anm_approvals (id, draft_id, category, household_id, summary, severity, status, reviewed_at)
    VALUES (?, ?, 'warning_sign', ?, ?, 'HIGH', 'PENDING', null)
  `).run(anmId, args.draft_id, args.household_id, args.symptom_summary);

  logAction(db, sessionId, 'escalate_to_anm', 'Warning sign sent to ANM approval queue', 11, {
    anm_id: anmId,
    summary: args.symptom_summary
  });

  return {
    ticket_id: anmId,
    status: 'PENDING',
    category: 'warning_sign',
    message: 'Warning sign sent to ANM approval queue'
  };
}

// 6. undo_last
export function undo_last(args: { session_id?: string }, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  const sessionId = args.session_id || ctx.sessionId || 'SESSION-DEFAULT';

  // Find latest committed draft
  let draft = db.prepare(`
    SELECT * FROM visit_drafts 
    WHERE status = 'COMMITTED' AND session_id = ? 
    ORDER BY created_at DESC LIMIT 1
  `).get(sessionId) as any;

  if (!draft) {
    draft = db.prepare(`
      SELECT * FROM visit_drafts 
      WHERE status = 'COMMITTED' 
      ORDER BY created_at DESC LIMIT 1
    `).get() as any;
  }

  if (!draft) {
    return { undone: false, message: 'No committed visit found to undo.' };
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Mark draft UNDONE
    db.prepare(`UPDATE visit_drafts SET status = 'UNDONE' WHERE draft_id = ?`).run(draft.draft_id);

    // 2. Mark diary is_reverted = 1
    db.prepare(`UPDATE asha_diary SET is_reverted = 1 WHERE draft_id = ?`).run(draft.draft_id);

    // 3. Mark programme_registry is_reverted = 1
    db.prepare(`UPDATE programme_registry SET is_reverted = 1 WHERE draft_id = ?`).run(draft.draft_id);

    // 4. Restore due_list from prev_state_json
    const dueItem = db.prepare(`SELECT * FROM due_list WHERE household_id = ? AND child_name = ?`).get(draft.household_id, draft.child_name) as any;
    if (dueItem && dueItem.prev_state_json) {
      const prev = JSON.parse(dueItem.prev_state_json);
      db.prepare(`
        UPDATE due_list 
        SET vaccine = ?, due_date = ?, priority_tag = ?, status = ?, prev_state_json = NULL
        WHERE id = ?
      `).run(prev.vaccine, prev.due_date, prev.priority_tag, prev.status, dueItem.id);
    } else if (dueItem) {
      db.prepare(`DELETE FROM due_list WHERE id = ?`).run(dueItem.id);
    }

    // 5. If ANM ticket was created for this draft, mark it CANCELLED
    db.prepare(`UPDATE anm_approvals SET status = 'RESOLVED' WHERE draft_id = ?`).run(draft.draft_id);

    // 6. Action log
    logAction(db, sessionId, 'undo_last', 'Last visit commit undone', 18, {
      undone_draft_id: draft.draft_id
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    undone: true,
    draft_id: draft.draft_id,
    message: 'Last visit commit undone'
  };
}

// 7. get_due_list
export function get_due_list(args: { date?: string; filter?: 'all' | 'overdue' | 'zero-dose' } = {}, ctx: ToolContext = {}) {
  const db = ctx.db || getDb();
  let sql = `SELECT * FROM due_list`;
  const params: any[] = [];

  if (args.filter && args.filter !== 'all') {
    sql += ` WHERE priority_tag = ?`;
    params.push(args.filter);
  }

  // Custom ordering: zero-dose first, then overdue, then due
  sql += ` ORDER BY 
    CASE priority_tag
      WHEN 'zero-dose' THEN 1
      WHEN 'overdue' THEN 2
      ELSE 3
    END ASC, due_date ASC`;

  const rows = db.prepare(sql).all(...params) as any[];

  logAction(db, ctx.sessionId || 'SYSTEM', 'get_due_list', `Retrieved ${rows.length} due list items`, 9, {
    count: rows.length,
    filter: args.filter || 'all'
  });

  return {
    total: rows.length,
    items: rows
  };
}

function logAction(db: any, sessionId: string, eventType: string, message: string, latencyMs: number, payload: any) {
  const timestamp = new Date().toTimeString().split(' ')[0];
  try {
    db.prepare(`
      INSERT INTO action_log (session_id, timestamp, event_type, message, latency_ms, payload_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(sessionId, timestamp, eventType, message, latencyMs, JSON.stringify(payload));
  } catch (e) {
    // ignore log errors if DB is closing
  }
}

// Gemini Function Calling Tool Declarations Schema
export const GEMINI_TOOL_DECLARATIONS = [
  {
    name: 'find_household',
    description: 'Find a household by mother or child name, and optional ward. If ambiguous, returns requires_clarification=true.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name_query: { type: 'STRING', description: 'Mother or child name to search for (e.g. Sunita)' },
        ward: { type: 'STRING', description: 'Optional ward number (e.g. Ward 2)' }
      },
      required: ['name_query']
    }
  },
  {
    name: 'check_duplicates',
    description: 'Check if this vaccine was already recorded or scheduled for this child.',
    parameters: {
      type: 'OBJECT',
      properties: {
        household_id: { type: 'STRING', description: 'The household ID' },
        vaccine: { type: 'STRING', description: 'Vaccine name (e.g. Penta-3)' },
        visit_date: { type: 'STRING', description: 'Date of visit (e.g. 2026-11-29)' }
      },
      required: ['household_id', 'vaccine']
    }
  },
  {
    name: 'draft_visit',
    description: 'Draft or update an immunization visit pending explicit spoken confirmation. Scans for danger signs.',
    parameters: {
      type: 'OBJECT',
      properties: {
        draft_id: { type: 'STRING', description: 'Existing draft ID if updating / barging in' },
        household_id: { type: 'STRING', description: 'Target household ID' },
        child_name: { type: 'STRING', description: 'Child name' },
        vaccine: { type: 'STRING', description: 'Vaccine scheduled (e.g. Penta-3)' },
        follow_up_date: { type: 'STRING', description: 'Next visit or follow-up date (e.g. Tomorrow or 2026-11-30)' },
        symptoms: { 
          type: 'ARRAY', 
          items: { type: 'STRING' },
          description: 'Any clinical symptoms reported (e.g. fever, bukhar, vomiting)' 
        }
      },
      required: ['household_id', 'child_name', 'vaccine', 'follow_up_date']
    }
  },
  {
    name: 'confirm_and_commit',
    description: 'Commit the verified visit draft atomically to ASHA diary, U-WIN registry, and due list after spoken confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        draft_id: { type: 'STRING', description: 'The draft ID to commit' },
        spoken_confirmation: { type: 'BOOLEAN', description: 'Must be true only if ASHA explicitly confirmed' }
      },
      required: ['draft_id', 'spoken_confirmation']
    }
  },
  {
    name: 'escalate_to_anm',
    description: 'Escalate a danger sign or clinical issue to the ANM supervisory queue.',
    parameters: {
      type: 'OBJECT',
      properties: {
        draft_id: { type: 'STRING', description: 'Associated draft ID' },
        household_id: { type: 'STRING', description: 'Household ID' },
        symptom_summary: { type: 'STRING', description: 'Description of the danger sign reported' }
      },
      required: ['draft_id', 'household_id', 'symptom_summary']
    }
  },
  {
    name: 'undo_last',
    description: 'Undo the last committed visit for the active session, restoring previous registry & due-list state.',
    parameters: {
      type: 'OBJECT',
      properties: {
        session_id: { type: 'STRING', description: 'The session ID' }
      }
    }
  },
  {
    name: 'get_due_list',
    description: 'Fetch the prioritized immunization due list for today or given date filter.',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING', description: 'Optional date string' },
        filter: { type: 'STRING', enum: ['all', 'overdue', 'zero-dose'], description: 'Priority filter' }
      }
    }
  }
];
