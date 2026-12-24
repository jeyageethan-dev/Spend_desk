import type { SpendDeskApplicationEngine } from './application-engine';
import { showSignatureToast } from './signature-toast';
export const canUndoLocally=(engine:SpendDeskApplicationEngine)=>(engine.workspace.isStageDraft?.()||(engine.workspace.getScope()==='guest'&&!engine.store.getState().identity.userId))&&document.documentElement.dataset.nativeShellPreview==='true';
/** Snapshot only the exact removed rows. The existing delete/upsert queue owns persistence. */
export function deleteTransactionsWithUndo(engine:SpendDeskApplicationEngine,root:HTMLElement,ids:string[]){
 const scope=engine.workspace.getScope();const workspace=engine.store.getState().workspace;if(!workspace)return;
 const items=workspace.transactions.filter(t=>ids.includes(t.id));if(!items.length)return;
 if(!canUndoLocally(engine)){engine.transactions.deleteMany(ids);showSignatureToast(root,'Transaction records deleted',true,'success');return;}
 const linked=new Set(workspace.lendItems.flatMap(l=>[...(l.settlementTxIds||[l.settlementTxId].filter(Boolean)),l.principalTxId].filter(Boolean)));
 if(items.some(t=>linked.has(t.id)))throw Error('Manage linked settlement records from Lend & Borrow.');
 engine.transactions.deleteMany(items.map(t=>t.id));
 showSignatureToast(root,`${items.length===1?'Transaction':`${items.length} transactions`} deleted`,true,'success',{label:'Undo',duration:6000,run:()=>engine.transactions.restoreDeleted(items,scope)});
}

export function deleteLendingWithUndo(engine:SpendDeskApplicationEngine,root:HTMLElement,ids:string[]){
 const scope=engine.workspace.getScope(),workspace=engine.store.getState().workspace;if(!workspace)return;
 const items=workspace.lendItems.filter(x=>ids.includes(x.id));if(!items.length)return;
 if(!canUndoLocally(engine)){engine.lending.deleteMany(items.map(item=>item.id));showSignatureToast(root,'Lending records deleted',true,'success');return;}
 const linkedIds=new Set(items.flatMap(l=>[...(l.settlementTxIds||[l.settlementTxId].filter(Boolean)),l.principalTxId].filter(Boolean)));
 const linked=workspace.transactions.filter(t=>linkedIds.has(t.id));
 engine.lending.deleteMany(items.map(item=>item.id));
 showSignatureToast(root,`${items.length===1?'Lending record':`${items.length} lending records`} deleted`,true,'success',{label:'Undo',duration:6000,run:()=>engine.lending.restoreDeleted(items,linked,scope)});
}
