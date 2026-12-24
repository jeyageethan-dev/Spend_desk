import assert from 'node:assert/strict';
import { test } from 'node:test';
import { managedSheetsAction, managedSheetsEnrollmentMatches, managedSheetsOrigin, managedSheetsOwner } from '../supabase/functions/spenddesk-qa-integrations/managed-sheets-access.ts';
import { QA_EMAIL, QA_ID } from '../supabase/functions/spenddesk-qa-integrations/shared/qaGoogleOAuth.ts';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const user = { id, email: ' Pilot@Example.invalid ', email_confirmed_at: '2026-12-16T00:00:00Z' };

test('managed Sheets requires an exact HTTPS origin', () => {
  assert.equal(managedSheetsOrigin('https://spenddesk.example.invalid'), 'https://spenddesk.example.invalid');
  for (const origin of [undefined, 'http://localhost:3000', 'https://*.example.invalid', 'https://example.invalid/', 'https://example.invalid?x=1']) {
    assert.equal(managedSheetsOrigin(origin), null);
  }
});

test('managed Sheets excludes the QA identity and binds enrollment to the verified owner', () => {
  const owner = managedSheetsOwner(user);
  assert.deepEqual(owner, { id, email: 'pilot@example.invalid' });
  for (const value of [
    { ...user, id: QA_ID },
    { ...user, email: QA_EMAIL },
    { ...user, email_confirmed_at: undefined },
    { ...user, is_anonymous: true },
    { ...user, id: id + '?foreign=true' },
  ]) {
    assert.equal(managedSheetsOwner(value), null);
  }
  assert.equal(managedSheetsEnrollmentMatches(id, [{ user_id: id }]), true);
  assert.equal(managedSheetsEnrollmentMatches(id, [{ user_id: QA_ID }]), false);
  assert.equal(managedSheetsEnrollmentMatches(id, []), false);
});

test('managed Sheets cannot accept a caller-selected account or workbook', () => {
  for (const request of [
    { action: 'sheets_sync', userId: QA_ID },
    { action: 'sheets_setup', spreadsheetId: 'other-workbook' },
    { action: 'google_disconnect' },
    { action: 'drive_download' },
    { action: 'telegram_auto', enabled: true },
    { action: 'save', expected: null, next: {} },
    { action: 'constructor' },
  ]) {
    assert.equal(managedSheetsAction(request), false);
  }
  assert.equal(managedSheetsAction({ action: 'sheets_sync', expectedHash: 'current-revision' }), true);
  assert.equal(managedSheetsAction({ action: 'status' }), true);
});

test('production delivery expands only explicit actions and never accepts foreign account identifiers', () => {
  const allowed = [
    { action: 'drive_upload', expectedHash: 'revision', backup: 'encrypted', automatic: false },
    { action: 'drive_download', version: 'legacy' },
    { action: 'google_account', revision: 'revision' },
    { action: 'google_disconnect', confirm: true },
    { action: 'telegram_auto', enabled: true },
    { action: 'telegram_preferences', patch: { amounts: false } },
    { action: 'telegram_phase2_preferences', patch: { reminders: true } },
    { action: 'telegram_reminder_tick' },
  ];
  for (const request of allowed) {
    assert.equal(managedSheetsAction(request), false);
    assert.equal(managedSheetsAction(request, true), true);
    assert.equal(managedSheetsAction({ ...request, userId: QA_ID }, true), false);
    assert.equal(managedSheetsAction({ ...request, resourceId: 'foreign' }, true), false);
  }
  assert.equal(managedSheetsAction({ action: 'save', next: {} }, true), false);
  assert.equal(managedSheetsAction({ action: 'settings', patch: {} }, true), false);
  assert.equal(managedSheetsAction({ action: '__proto__' }, true), false);
});


test('named spreadsheet creation is production gated and accepts no external workbook ID',()=>{
  assert.equal(managedSheetsAction({action:'sheets_setup',title:'My SpendDesk'}),false);
  assert.equal(managedSheetsAction({action:'sheets_setup',title:'My SpendDesk'},true),true);
  assert.equal(managedSheetsAction({action:'sheets_setup',title:'My SpendDesk',spreadsheetId:'foreign'},true),false);
});


test('backup trash accepts only owner-scoped version and confirmation in production',()=>{
  const request={action:'drive_trash',version:'00000000-0000-4000-8000-000000000001',confirm:true};
  assert.equal(managedSheetsAction(request),false);
  assert.equal(managedSheetsAction(request,true),true);
  assert.equal(managedSheetsAction({...request,resourceId:'foreign'},true),false);
  assert.equal(managedSheetsAction({...request,userId:'foreign'},true),false);
});


test('explicit production spreadsheet replacement and trash reject arbitrary target fields',()=>{
 const req={action:'sheets_setup',title:'New SpendDesk',replace:true,expectedResource:null};
 assert.equal(managedSheetsAction(req),false);assert.equal(managedSheetsAction(req,true),true);
 assert.equal(managedSheetsAction({...req,spreadsheetId:'foreign'},true),false);
 const trash={action:'sheets_trash',expectedResource:'known_sheet_id',confirm:true};
 assert.equal(managedSheetsAction(trash),false);assert.equal(managedSheetsAction(trash,true),true);
 assert.equal(managedSheetsAction({...trash,userId:'foreign'},true),false);
});

test('catalog operations are production-only and reject extra targeting fields',()=>{
 assert.equal(managedSheetsAction({action:'sheets_list'}),false);
 assert.equal(managedSheetsAction({action:'sheets_list'},true),true);
 assert.equal(managedSheetsAction({action:'sheets_select',id:'known_sheet_id',expectedResource:null},true),true);
 assert.equal(managedSheetsAction({action:'sheets_select',id:'known_sheet_id',expectedResource:null,userId:'foreign'},true),false);
});
