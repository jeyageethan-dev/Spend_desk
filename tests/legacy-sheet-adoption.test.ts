import assert from 'node:assert/strict';
import {test} from 'node:test';
import {legacySheetId,planLegacySheetAdoption} from '../supabase/functions/spenddesk-qa-integrations/legacy-sheet-adoption.ts';
const id='legacy-workbook-123456789';
const workspace={transactions:[],lendItems:[]};
const book={spreadsheetId:id,sheets:[
 {properties:{sheetId:1,title:'Dashboard',gridProperties:{rowCount:100,columnCount:20}}},
 {properties:{sheetId:2,title:'Transactions',gridProperties:{rowCount:100,columnCount:20}}},
 {properties:{sheetId:3,title:'Personal notes',gridProperties:{rowCount:100,columnCount:20}}},
]};
test('legacy workbook identity comes only from a matching saved link',()=>{
 assert.equal(legacySheetId({activeSheet:{id,url:'https://docs.google.com/spreadsheets/d/'+id+'/edit#gid=0'}}),id);
 assert.equal(legacySheetId({activeSheet:{id,url:'https://evil.invalid/spreadsheets/d/'+id+'/edit'}}),null);
 assert.equal(legacySheetId({activeSheet:{id,url:'https://docs.google.com/spreadsheets/d/other-workbook-123/edit'}}),null);
});
test('adoption preserves existing IDs and values, only archives conflicting titles',()=>{
 const before=JSON.stringify(book);
 const p=planLegacySheetAdoption(workspace,book,id,'a'.repeat(32),'2026-12-17','2026-12-17T00:00:00Z');
 assert.equal(JSON.stringify(book),before);
 assert.deepEqual(p.archived,['Dashboard','Transactions']);
 const req=p.requests as any[];
 assert.equal(req.some(r=>r.deleteSheet),false);
 assert.deepEqual(req.filter(r=>r.updateSheetProperties&&[1,2,3].includes(r.updateSheetProperties.properties.sheetId)).map(r=>r.updateSheetProperties.fields),['title','title']);
 assert.equal(req.some(r=>r.updateCells&&[1,2,3].includes(r.updateCells.range?.sheetId)),false);
 assert.equal(req.some(r=>r.addSheet?.properties?.title==='Dashboard'),true);
});
test('adoption rejects reserved IDs and pre-existing ownership markers',()=>{
 assert.throws(()=>planLegacySheetAdoption(workspace,{...book,sheets:[{...book.sheets[0],properties:{...book.sheets[0].properties,sheetId:200}}]},id,'a'.repeat(32),'2026-12-17','2026-12-17T00:00:00Z'));
 assert.throws(()=>planLegacySheetAdoption(workspace,{...book,developerMetadata:[{metadataKey:'spenddesk.qa.premium.owner'}]},id,'a'.repeat(32),'2026-12-17','2026-12-17T00:00:00Z'));
});
