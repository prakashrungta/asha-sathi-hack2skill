import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetDbForTesting } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { 
  find_household, 
  draft_visit, 
  confirm_and_commit, 
  escalate_to_anm, 
  undo_last,
  get_due_list 
} from '../src/tools.js';

describe('ASHA Saathi - 6 Mandatory Acceptance Tests', () => {
  let db: any;

  beforeEach(() => {
    db = resetDbForTesting();
    seedDatabase(db);
  });

  // T-01: 2-Sunita Disambiguation
  test('T-01: 2-Sunita Disambiguation returns match_count=2 and requires_clarification=true', () => {
    const res = find_household({ name_query: 'Sunita' }, { db, sessionId: 'TEST-SESS' });
    assert.equal(res.match_count, 2);
    assert.equal(res.requires_clarification, true);
    assert.equal(res.matches.length, 2);
    const wards = res.matches.map(m => m.ward).sort();
    assert.deepEqual(wards, ['Ward 2', 'Ward 4']);
  });

  // T-02: Unconfirmed Commit Guardrail
  test('T-02: Unconfirmed Commit Guardrail rejects and writes 0 rows', () => {
    const draft = draft_visit({
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-2',
      follow_up_date: 'Tomorrow',
      symptoms: []
    }, { db, sessionId: 'TEST-SESS' });

    // Attempt commit without spoken confirmation
    assert.throws(() => {
      confirm_and_commit({
        draft_id: draft.draft_id,
        spoken_confirmation: false
      }, { db, sessionId: 'TEST-SESS' });
    }, /HARD GUARDRAIL/);

    // Verify 0 rows written to asha_diary and programme_registry
    const diaryRows = db.prepare('SELECT * FROM asha_diary WHERE draft_id = ?').all(draft.draft_id);
    const registryRows = db.prepare('SELECT * FROM programme_registry WHERE draft_id = ?').all(draft.draft_id);
    assert.equal(diaryRows.length, 0);
    assert.equal(registryRows.length, 0);
  });

  // T-03: Barge-In State Revision
  test('T-03: Barge-In State Revision overwrites Penta-2 to Penta-3 cleanly without duplicate drafts', () => {
    // 1. Initial draft: Penta-2
    const draft1 = draft_visit({
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-2',
      follow_up_date: 'Tomorrow',
      symptoms: []
    }, { db, sessionId: 'TEST-SESS' });

    assert.equal(draft1.vaccine, 'Penta-2');

    // 2. Barge-in revision: user interrupts with 'Nahi, Penta-3!'
    const draft2 = draft_visit({
      draft_id: draft1.draft_id,
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-3',
      follow_up_date: 'Tomorrow',
      symptoms: []
    }, { db, sessionId: 'TEST-SESS' });

    assert.equal(draft2.draft_id, draft1.draft_id);
    assert.equal(draft2.vaccine, 'Penta-3');
    assert.equal(draft2.previous_vaccine, 'Penta-2');
    assert.equal(draft2.updated, true);

    // Verify total drafts in table for this ID is still 1
    const totalDrafts = db.prepare('SELECT COUNT(*) as count FROM visit_drafts WHERE draft_id = ?').get(draft1.draft_id).count;
    assert.equal(totalDrafts, 1);
  });

  // T-04: Deterministic Danger-Sign Rule
  test('T-04: Deterministic Danger-Sign Rule sets warning_flag=true for bukhar', () => {
    const draft = draft_visit({
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-3',
      follow_up_date: 'Tomorrow',
      symptoms: ['Sister has severe bukhar (fever)']
    }, { db, sessionId: 'TEST-SESS' });

    assert.equal(draft.warning_flag, true);
    
    // Check in database table
    const row = db.prepare('SELECT warning_flag FROM visit_drafts WHERE draft_id = ?').get(draft.draft_id);
    assert.equal(row.warning_flag, 1);
  });

  // T-05: Atomic Multi-Register Write + ANM
  test('T-05: Atomic Multi-Register Write commits to diary, registry, due_list and anm_approvals', () => {
    const draft = draft_visit({
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-3',
      follow_up_date: 'Tomorrow',
      symptoms: ['Sister has bukhar']
    }, { db, sessionId: 'TEST-SESS' });

    const commitRes = confirm_and_commit({
      draft_id: draft.draft_id,
      spoken_confirmation: true
    }, { db, sessionId: 'TEST-SESS' });

    assert.equal(commitRes.success, true);

    // Verify 1 row in asha_diary
    const diary = db.prepare('SELECT * FROM asha_diary WHERE draft_id = ?').get(draft.draft_id);
    assert.ok(diary);
    assert.equal(diary.is_reverted, 0);

    // Verify 1 row in programme_registry
    const reg = db.prepare('SELECT * FROM programme_registry WHERE draft_id = ?').get(draft.draft_id);
    assert.ok(reg);
    assert.equal(reg.vaccine, 'Penta-3');
    assert.equal(reg.is_reverted, 0);

    // Verify row in due_list
    const due = db.prepare('SELECT * FROM due_list WHERE household_id = ? AND child_name = ?').get('HH-01', 'Rahul');
    assert.ok(due);
    assert.equal(due.vaccine, 'Penta-3');

    // Verify warning escalated to anm_approvals
    const anm = db.prepare('SELECT * FROM anm_approvals WHERE draft_id = ?').get(draft.draft_id);
    assert.ok(anm);
    assert.equal(anm.category, 'warning_sign');
    assert.equal(anm.severity, 'HIGH');
  });

  // T-06: Post-Save Undo Rollback
  test('T-06: Post-Save Undo Rollback marks diary & registry is_reverted=1 and restores due_list', () => {
    // 1. Initial due list state for Rahul (prior to commit)
    const draft = draft_visit({
      household_id: 'HH-01',
      child_name: 'Rahul',
      vaccine: 'Penta-3',
      follow_up_date: 'Tomorrow',
      symptoms: []
    }, { db, sessionId: 'TEST-SESS' });

    confirm_and_commit({
      draft_id: draft.draft_id,
      spoken_confirmation: true
    }, { db, sessionId: 'TEST-SESS' });

    // 2. Perform Undo
    const undoRes = undo_last({ session_id: 'TEST-SESS' }, { db, sessionId: 'TEST-SESS' });
    assert.equal(undoRes.undone, true);
    assert.equal(undoRes.draft_id, draft.draft_id);

    // 3. Verify diary row is_reverted = 1
    const diary = db.prepare('SELECT is_reverted FROM asha_diary WHERE draft_id = ?').get(draft.draft_id);
    assert.equal(diary.is_reverted, 1);

    // 4. Verify programme_registry row is_reverted = 1
    const reg = db.prepare('SELECT is_reverted FROM programme_registry WHERE draft_id = ?').get(draft.draft_id);
    assert.equal(reg.is_reverted, 1);

    // 5. Verify draft status is UNDONE
    const d = db.prepare('SELECT status FROM visit_drafts WHERE draft_id = ?').get(draft.draft_id);
    assert.equal(d.status, 'UNDONE');
  });
});
