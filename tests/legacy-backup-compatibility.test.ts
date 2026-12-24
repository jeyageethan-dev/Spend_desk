import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isLegacyLocalBackup,prepareProtectedLegacyRestore,exportLedgerBackup,prepareProtectedRestore} from '../src/html-runtime/stage-backup-alerts.ts';
import type {CloudWorkspace} from '../src/lib/cloudWorkspace';
import type {Transaction} from '../src/types/finance';

const user={id:'owner-test',email:'owner@example.invalid',user_metadata:{}};
const tx:Transaction={id:'t1',date:'2026-12-01',type:'cash_added',category:'Other',amount:500,paymentMethod:'Cash',notes:'legacy',createdAt:1};
const rows={transactions:[tx],lendItems:[]};
const empty={transactions:[],lendItems:[]};
const base:CloudWorkspace={version:1,owner:user.email,updatedAt:1,...empty,categories:[],budgetConfig:{monthlyBudget:0,lowCashThreshold:0,dailySpendLimit:0,notifyOnLimit:false},alertPhone:'',telegramAlertConfig:{enabled:false,chatId:''} as CloudWorkspace['telegramAlertConfig'],activeSheet:null,profile:{name:'Owner',email:user.email,avatar:null},currency:'LKR'};
const old=(transactions:Transaction[]=rows.transactions)=>JSON.stringify({version:'3.0.0',exportedAt:'2026-12-01T00:00:00Z',transactions,lendItems:[],categories:[],budgetConfig:{},alertPhone:''});
test('legacy backup is recognized only in the old local envelope and requires confirmation',async()=>{
 assert.equal(isLegacyLocalBackup(old()),true);
 assert.equal(isLegacyLocalBackup(JSON.stringify({version:'3.0.0',transactions:[]})),false);
 await assert.rejects(prepareProtectedLegacyRestore(user,base,empty,old(),'1234',false));
});
test('confirmed legacy import uses protected restore and retains a recovery file',async()=>{
 const plan=await prepareProtectedLegacyRestore(user,base,empty,old(),'1234',true);
 assert.deepEqual(plan.next.transactions,rows.transactions);
 assert.equal(JSON.parse(plan.recovery).format,'spenddesk-ledger-backup');
 assert.deepEqual(plan.before,empty);
 assert.equal(plan.preview.transactions,1);
});
test('legacy restore rejects duplicate IDs and refuses silent loss of protected fields',async()=>{
 await assert.rejects(prepareProtectedLegacyRestore(user,base,empty,old([tx,tx]),'1234',true));
 await assert.rejects(prepareProtectedLegacyRestore(user,base,empty,old([{...tx,receiptImage:'protected'}]),'1234',true));
});
test('existing encrypted backup remains account-bound and restorable',async()=>{
 const encrypted=await exportLedgerBackup(user,base,rows,'1234');
 assert.equal(isLegacyLocalBackup(encrypted),false);
 const plan=await prepareProtectedRestore(user,base,empty,encrypted,'1234');
 assert.equal(plan.next.transactions[0].amount,500);
 await assert.rejects(prepareProtectedRestore({...user,id:'other'},base,empty,encrypted,'1234'));
});
