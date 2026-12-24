import test from 'node:test';
import assert from 'node:assert/strict';
import {nextScheduledBackupAt, backupTick, backupNetworkEligible} from '../src/html-runtime/stage-backup-schedule.ts';
const plan={mode:'Daily' as const,time:'20:00',zone:'Asia/Colombo',day:'Thursday',monthday:'31'};
const now=Date.parse('2026-12-17T13:30:00Z');
test('daily and weekly backup use the selected local time',()=>{
  assert.equal(nextScheduledBackupAt(now,plan),Date.parse('2026-12-17T14:30:00Z'));
  assert.equal(nextScheduledBackupAt(Date.parse('2026-12-17T14:30:00Z'),plan),Date.parse('2026-12-18T14:30:00Z'));
  assert.equal(nextScheduledBackupAt(Date.parse('2026-12-17T14:30:00Z'),{...plan,mode:'Weekly'}),Date.parse('2026-12-24T14:30:00Z'));
});
test('monthly last day and short month clamp',()=>{
  const expected=Date.parse('2027-02-28T14:30:00Z');
  const start=Date.parse('2027-02-01T00:00:00Z');
  assert.equal(nextScheduledBackupAt(start,{...plan,mode:'Monthly',monthday:'31'}),expected);
  assert.equal(nextScheduledBackupAt(start,{...plan,mode:'Monthly',monthday:'last'}),expected);
});
test('only due, eligible, idle sessions may upload',()=>{
  assert.equal(backupTick(100,100,true,false),'run');
  assert.equal(backupTick(99,100,true,false),'wait');
  assert.equal(backupTick(100,100,false,false),'wait');
  assert.equal(backupTick(100,100,true,true),'wait');
  assert.equal(backupNetworkEligible('wifi',undefined),false);
  assert.equal(backupNetworkEligible('wifi','wifi'),true);
});