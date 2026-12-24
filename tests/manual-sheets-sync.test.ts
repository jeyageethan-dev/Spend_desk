import test from 'node:test';
import assert from 'node:assert/strict';
import {manualSheetsSync} from '../src/html-runtime/stage-manual-sheets-sync.ts';
const revision='a'.repeat(64);
const fixture=()=>({revision,isCurrent:()=>true,send:async()=>({revision,sheets:'synced'}),refresh:async()=>{}});
test('manual sync requires a confirmed provider result and refreshes status',async()=>{
 let sent=0,refreshed=0;
 const result=await manualSheetsSync({...fixture(),send:async()=>{sent++;return {revision,sheets:'synced'}},refresh:async()=>{refreshed++}});
 assert.equal(result,'Spreadsheet synced.');assert.equal(sent,1);assert.equal(refreshed,1);
});
test('unlinked, stale and unconfirmed results are not reported as sheet success',async()=>{
 await assert.rejects(manualSheetsSync({...fixture(),send:async()=>({revision,sheets:'disabled'})}));
 assert.equal(await manualSheetsSync({...fixture(),allowUnlinked:true,send:async()=>({revision,sheets:'disabled'})}),'Cloud is up to date. Google Sheets is not linked.');
 await assert.rejects(manualSheetsSync({...fixture(),send:async()=>({revision:'other',sheets:'synced'})}));
 await assert.rejects(manualSheetsSync({...fixture(),send:async()=>({revision,sheets:'retry_required'})}));
 await assert.rejects(manualSheetsSync({...fixture(),isCurrent:()=>false}));
});
