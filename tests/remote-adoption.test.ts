import test from 'node:test';
import assert from 'node:assert/strict';
import {mayAdoptRemote} from '../src/html-runtime/stage-remote-adoption.ts';
const clean={hasDraft:false,conflict:false,writing:false,online:true,editing:false};
test('clean online views receive verified remote updates',()=>assert.equal(mayAdoptRemote(clean),true));
test('unsaved edits, conflicts, ongoing writes and offline sessions are protected',()=>{for(const key of ['hasDraft','conflict','writing','editing'] as const)assert.equal(mayAdoptRemote({...clean,[key]:true}),false);assert.equal(mayAdoptRemote({...clean,online:false}),false);});

import {StageOfflineJournal, mergeStageRows, sameLedgerRows, snapshotHash, draftKey, recoveryDraftPrefix, tabDraftStorage} from '../src/html-runtime/stage-offline.ts';
import {projectStageWorkspace} from '../src/html-runtime/auth-stage.ts';
import {buildStageCandidate} from '../src/html-runtime/stage-persistence.ts';
import type {Transaction} from '../src/types/finance.ts';
const owner={id:'rebase-fixture',email:'rebase@example.invalid',user_metadata:{}};
const a:Transaction={id:'a',date:'2026-12-18',createdAt:1,type:'cash_added',category:'Cash Added',amount:1000,paymentMethod:'Cash',notes:'fixture'};
const b:Transaction={...a,id:'b',createdAt:2,amount:300};
const rows=(...transactions:Transaction[])=>({transactions,lendItems:[]});
test('rebase keeps independent edits, remote adds, and local deletes',()=>{
  const base=rows(a,b),local=rows({...a,amount:1200}),remote=rows(a,b,{...a,id:'c',createdAt:3});
  const merged=mergeStageRows(base,local,remote);
  assert.ok(merged);assert.deepEqual(merged.transactions.map(t=>[t.id,t.amount]),[['a',1200],['c',1000]]);
});
test('rebase refuses conflicting edits or delete versus edit of one record',()=>{
  assert.equal(mergeStageRows(rows(a),rows({...a,amount:1200}),rows({...a,amount:1300})),null);
  assert.equal(mergeStageRows(rows(a),rows(),rows({...a,amount:1300})),null);
});
test('verified row equality does not depend on order',()=>{
  assert.equal(sameLedgerRows(rows(a,b),rows(b,a)),true);
});
test('journal rebases a metadata-only cloud change and keeps the unsaved edit',async()=>{
  const initial=projectStageWorkspace(owner,null),cloud=buildStageCandidate(owner,null,{...initial,...rows(a)},1);
  const mem=new Map<string,string>(),storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>{mem.set(k,v)},removeItem:(k:string)=>{mem.delete(k)}};
  const journal=new StageOfflineJournal(owner,cloud,await snapshotHash(cloud),storage);
  journal.save({...initial,...rows({...a,amount:1200})});
  const newer={...cloud,updatedAt:2};
  const rebased=new StageOfflineJournal(owner,newer,await snapshotHash(newer),storage);
  assert.equal(rebased.conflict,false);assert.equal(rebased.hasDraft,true);
  assert.equal(rebased.restore(projectStageWorkspace(owner,newer)).transactions[0].amount,1200);
});
test('legacy conflict is retained exactly; recovery never deletes it without a verified copy',async()=>{
  const initial=projectStageWorkspace(owner,null),cloud=buildStageCandidate(owner,null,{...initial,...rows(a)},1);
  const mem=new Map<string,string>(),storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>{mem.set(k,v)},removeItem:(k:string)=>{mem.delete(k)}};
  const raw=JSON.stringify({version:1,ownerId:owner.id,baseHash:'0'.repeat(64),savedAt:1,...rows({...a,amount:1200})});
  mem.set(draftKey(owner.id),raw);
  const journal=new StageOfflineJournal(owner,cloud,await snapshotHash(cloud),storage);
  assert.equal(journal.conflict,true);assert.equal(mem.get(draftKey(owner.id)),raw);
  assert.equal(journal.legacyConflict,true);
  const recovered=journal.recoverLegacyConflict();
  assert.equal(recovered.conflict,false);assert.equal(recovered.hasDraft,false);
  const key=[...mem.keys()].find(k=>k.startsWith(recoveryDraftPrefix(owner.id)));
  assert.ok(key);assert.equal(mem.get(key),raw);assert.equal(mem.has(draftKey(owner.id)),false);
  assert.equal(recovered.restore(projectStageWorkspace(owner,cloud)).transactions[0].amount,1000);
});

test('automatic recovery never archives a competing edit with a known baseline',async()=>{
  const initial=projectStageWorkspace(owner,null),cloud=buildStageCandidate(owner,null,{...initial,...rows(a)},1);
  const mem=new Map<string,string>(),storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>{mem.set(k,v)},removeItem:(k:string)=>{mem.delete(k)}};
  const journal=new StageOfflineJournal(owner,cloud,await snapshotHash(cloud),storage);
  journal.save({...initial,...rows({...a,amount:1200})});
  const competing=buildStageCandidate(owner,cloud,{...initial,...rows({...a,amount:1300})},2);
  const conflict=new StageOfflineJournal(owner,competing,await snapshotHash(competing),storage);
  const retained=mem.get(draftKey(owner.id));
  assert.equal(conflict.conflict,true);assert.equal(conflict.legacyConflict,false);
  assert.equal(conflict.recoverLegacyConflict(),conflict);assert.equal(mem.get(draftKey(owner.id)),retained);
});
test('failed automatic recovery keeps the original legacy draft',async()=>{
  const initial=projectStageWorkspace(owner,null),cloud=buildStageCandidate(owner,null,{...initial,...rows(a)},1);
  const raw=JSON.stringify({version:1,ownerId:owner.id,baseHash:'0'.repeat(64),savedAt:1,...rows({...a,amount:1200})});
  const mem=new Map([[draftKey(owner.id),raw]]);
  const storage={getItem:(k:string)=>mem.get(k)??null,setItem:()=>{throw Error('Storage full');},removeItem:(k:string)=>{mem.delete(k)}};
  const conflict=new StageOfflineJournal(owner,cloud,await snapshotHash(cloud),storage);
  assert.throws(()=>conflict.recoverLegacyConflict(),/Storage full/);
  assert.equal(mem.get(draftKey(owner.id)),raw);
});


test('two tabs retain separate journals and merge independent edits without deleting each other',async()=>{
 const initial=projectStageWorkspace(owner,null),cloud=buildStageCandidate(owner,null,{...initial,...rows(a,b)},1);
 const mem=new Map<string,string>(),storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>{mem.set(k,v)},removeItem:(k:string)=>{mem.delete(k)}};
 const first=tabDraftStorage(owner.id,'',storage),second=tabDraftStorage(owner.id,':tab:fixture',storage),hash=await snapshotHash(cloud);
 const j1=new StageOfflineJournal(owner,cloud,hash,first),j2=new StageOfflineJournal(owner,cloud,hash,second);
 j1.save({...initial,...rows({...a,amount:1200},b)});j2.save({...initial,...rows(a,{...b,amount:400})});
 const next=buildStageCandidate(owner,cloud,j1.restore(projectStageWorkspace(owner,cloud)),2);j1.discard();
 assert.equal(j2.hasDraft,true);assert.ok(second.getItem(draftKey(owner.id)));
 const rebased=new StageOfflineJournal(owner,next,await snapshotHash(next),second);
 assert.equal(rebased.conflict,false);assert.deepEqual(rebased.restore(projectStageWorkspace(owner,next)).transactions.map(t=>[t.id,t.amount]),[['a',1200],['b',400]]);
});
