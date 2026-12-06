import { getDb } from './db.js';

export function seedDatabase(customDb?: any) {
  const db = customDb || getDb();

  // Clear existing seed data if needed
  db.exec(`
    DELETE FROM action_log;
    DELETE FROM anm_approvals;
    DELETE FROM due_list;
    DELETE FROM programme_registry;
    DELETE FROM asha_diary;
    DELETE FROM visit_drafts;
    DELETE FROM households;
  `);

  // 1. Households
  const insertHousehold = db.prepare(`
    INSERT INTO households (id, mother_name, husband_name, ward, phone_mock, child_name, child_age_months, vaccines_completed_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertHousehold.run('HH-01', 'Sunita Devi', 'Ramesh', 'Ward 2', '+919876543210', 'Rahul', 4, JSON.stringify(['BCG', 'Penta-1', 'Penta-2']));
  insertHousehold.run('HH-02', 'Sunita Verma', 'Suresh', 'Ward 4', '+919876543211', 'Rohan', 9, JSON.stringify(['BCG', 'Penta-1', 'Penta-2', 'Penta-3']));
  insertHousehold.run('HH-03', 'Meena Kumari', 'Rajesh', 'Ward 2', '+919876543212', 'Asha', 11, JSON.stringify(['BCG', 'Penta-1', 'Penta-2', 'Penta-3']));
  insertHousehold.run('HH-04', 'Kavita Devi', 'Anil', 'Ward 1', '+919876543213', 'Baby of Kavita', 2, JSON.stringify([]));

  // 2. Pre-seeded Due List
  const insertDue = db.prepare(`
    INSERT INTO due_list (id, household_id, child_name, vaccine, due_date, priority_tag, status, prev_state_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertDue.run('DUE-01', 'HH-03', 'Asha', 'Measles-1', '2026-11-15', 'overdue', 'PENDING', null);
  insertDue.run('DUE-02', 'HH-04', 'Baby of Kavita', 'first dose', '2026-11-29', 'zero-dose', 'PENDING', null);

  // 3. Pre-seeded ANM Approvals
  const insertApproval = db.prepare(`
    INSERT INTO anm_approvals (id, draft_id, category, household_id, summary, severity, status, reviewed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertApproval.run('ANM-01', 'PRE-01', 'warning_sign', 'HH-01', 'ANC visit, S. Devi (Ward 3) — Severe swelling reported', 'HIGH', 'PENDING', null);
  insertApproval.run('ANM-02', 'PRE-02', 'name_unclear', 'HH-03', 'Name unclear audio: Moni or Mani (Ward 2)', 'MEDIUM', 'PENDING', null);

  // 4. Initial Action Log
  const insertLog = db.prepare(`
    INSERT INTO action_log (session_id, timestamp, event_type, message, latency_ms, payload_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const now = new Date().toTimeString().split(' ')[0];
  insertLog.run('SYS-INIT', now, 'SYSTEM_INIT', 'Synthetic U-WIN village registry seeded (Ward 2 & Ward 4)', 0.0, JSON.stringify({ seeded: true }));

  console.log('✅ Synthetic village dataset seeded successfully.');
}

if (process.argv[1]?.includes('seed.ts') || process.argv[1]?.includes('seed.js')) {
  seedDatabase();
}
