import test from 'node:test';
import assert from 'node:assert/strict';
import {ledgerSaveDelay} from '../src/html-runtime/stage-auto-sync.ts';
const base={transactions:[{id:'a',amount:1}],lendItems:[{id:'b'}]};
test('non-destructive ledger changes save in one second',()=>{
 assert.equal(ledgerSaveDelay(base,{...base,transactions:[{id:'a',amount:2},{id:'c'}]}),1000);
});
test('deletions retain full undo window',()=>{
 assert.equal(ledgerSaveDelay(base,{...base,transactions:[]}),7000);
 assert.equal(ledgerSaveDelay(base,{...base,lendItems:[]}),7000);
 assert.equal(ledgerSaveDelay(null,base),7000);
});
