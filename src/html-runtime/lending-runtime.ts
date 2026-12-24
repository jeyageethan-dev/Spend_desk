import { workspaceDate } from './selected-workspace-date';
import { confirmStageAction } from './stage-confirmation';
import { enabled as salaryEnabled, makeSource, readSource } from './salary-ui';
import { canUndoLocally, deleteLendingWithUndo } from './undo-delete';
import { hasChangedFields } from './final-native-polish';
import { finishModalExit } from './interaction-motion';
import './lending-refinements.css';
import { calculateSummary } from '../lib/calculations';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import type { LendItem } from '../types/finance';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, decorateCompletedNavigation, navigateCompletedPreview, navigateToAuthentication } from './cumulative-preview';
import { renderDashboardHeader, renderDashboardSidebar } from './shared-dashboard-header';
import { installContextualAddMenu, lendingAddItems } from './shared-contextual-add';
import { closeSharedHeaderPopovers, installSharedNativePrecision, openRecordsCalendar, openSharedAccountMenu, openSharedConfirmation, openSharedSignOutConfirmation, showSharedToast } from './shared-native-ui';

type SourceL7Row = {
  id: number;
  name: string;
  type: 'Lent' | 'Borrowed';
  amount: number;
  date: string;
  status: 'Pending' | 'Settled';
  note: string;
  phone: string;
};
type LendingBridge = {
  root: HTMLElement;
  getRows(): SourceL7Row[];
  setData(rows: SourceL7Row[], wallet: number): void;
  getDateRange(): { start: string; end: string };
  setDateRange(range: { start: string; end: string }): void;
  getSelected(): number | null;
  closeSheet(defer?:boolean): void;
  toast(message: string): void;
  setDevice(device: 'Desktop' | 'Tablet' | 'Mobile'): void;
  setTheme(theme: 'Light' | 'Dark'): void;
};

const runtime = window as Window & { __spendDeskLendingL7?: LendingBridge };

const toSource = (item: LendItem, id: number): SourceL7Row => ({
  id,
  name: item.personName,
  type: item.type === 'lent' ? 'Lent' : 'Borrowed',
  amount: item.status === 'pending' ? Math.max(0, item.amount - (item.settledAmount || 0)) : item.amount,
  date: item.date,
  status: item.status === 'settled' ? 'Settled' : 'Pending',
  note: item.thingsOrReason,
  phone: item.phone || '',
});

const fromSource = (row: SourceL7Row): Omit<LendItem, 'id' | 'createdAt' | 'settledAt' | 'settlementTxId'> => ({
  personName: row.name,
  thingsOrReason: row.note || '',
  amount: Math.abs(row.amount),
  type: row.type === 'Lent' ? 'lent' : 'borrowed',
  status: row.status === 'Settled' ? 'settled' : 'pending',
  date: row.date,
  phone: row.phone || undefined,
});

export type LendingRuntimeOptions = { engine?: SpendDeskApplicationEngine; persistentShell?: boolean };
export type LendingRuntimeHandle = { dispose(): void; update(): void; setWorkspaceDate(date:string):void; resetTransient(): void };

export async function mountLendingRuntime(options: LendingRuntimeOptions = {}): Promise<LendingRuntimeHandle> {
  const bridge = runtime.__spendDeskLendingL7;
  if (!bridge) throw new Error('Lending bridge unavailable.');
  const root = bridge.root, engine = options.engine ?? new SpendDeskApplicationEngine('lending');
  const ownsEngine = !options.engine;
  if (ownsEngine) await engine.initialize();
  const abort = new AbortController();
  let sourceIdByEngineId = new Map<string, number>();
  let engineIdBySourceId = new Map<number, string>();
  let nextSourceId = 1;
  let selectionMode = false;
  const selectedSourceIds = new Set<number>();
  let selectionPressTimer: number | undefined;
  let suppressSelectionClick = false;
  let projectionSignature = '';

  // Seed fixture rows only when ?demo=1 is explicitly requested.
  if (new URLSearchParams(location.search).has('demo') && !engine.store.getState().workspace?.lendItems.length && !engine.store.getState().sync.pendingLendWrites) {
    [...bridge.getRows()].reverse().forEach(row => engine.lending.create(fromSource(row)));
  }

  const sourceIdFor = (item: LendItem) => {
    const existing = sourceIdByEngineId.get(item.id);
    if (existing) return existing;
    const id = nextSourceId++;
    sourceIdByEngineId.set(item.id, id);
    return id;
  };
  const decorateHeader = () => { renderDashboardHeader(root, 'Lend & Borrow'); renderDashboardSidebar(root, 'Lend & Borrow'); };
  const setViewport = () => {
    bridge.setDevice(innerWidth <= 620 ? 'Mobile' : innerWidth < 900 ? 'Tablet' : 'Desktop');
    decorateHeader();
  };
  const setTheme = (preference = readThemePreference()) => {
    bridge.setTheme(resolveTheme(preference) === 'dark' ? 'Dark' : 'Light');
    decorateHeader();
  };
  const commitTheme = (preference: 'light' | 'dark' | 'system') => {
    applyThemePreference(preference); engine.settings.setAppearance(preference); setTheme(preference);
  };
  const sync = () => {
    const workspace = engine.store.getState().workspace;
    if (!workspace) return;
    const valid = new Set(workspace.lendItems.map(item => item.id));
    sourceIdByEngineId = new Map([...sourceIdByEngineId].filter(([id]) => valid.has(id)));
    engineIdBySourceId = new Map();
    const rows = [...workspace.lendItems]
      .sort((left, right) => `${right.date}${right.createdAt}`.localeCompare(`${left.date}${left.createdAt}`))
      .map(item => {
        const sourceId = sourceIdFor(item); engineIdBySourceId.set(sourceId, item.id);
        return toSource(item, sourceId);
      });
    const wallet = calculateSummary(workspace.transactions, workspace.transactions).currentCashBalance;
    const signature = JSON.stringify([rows, wallet]);
    if (signature !== projectionSignature) {
      bridge.setData(rows, wallet);
      projectionSignature = signature;
    }
    decorateCompletedNavigation(root);
    decorateHeader();
    const headerStatus = root.querySelector<HTMLElement>('.header .sub');
    if (headerStatus) headerStatus.textContent = engine.store.getState().sync.phase === 'queued' ? 'Saved locally' : 'Local workspace';
    requestAnimationFrame(renderBulkSelection);
  };
  const stop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
  const closeCommittedLending=()=>{const sheet=root.querySelector<HTMLElement>('#f6layer .sheet');const close=()=>{bridge.closeSheet(Boolean(options.persistentShell));if(!options.persistentShell)sync();};if(sheet)finishModalExit(sheet,close);else close();};
  const requestSheetClose = (sheet: HTMLElement) => {
    if (root.querySelector('.sd-native-confirm')) return;
    const close = () => finishModalExit(sheet,()=>{if(sheet.isConnected&&root.closest('.ns-route.is-active'))bridge.closeSheet(true);});
    const form=sheet.querySelector<HTMLElement>('#f6form');
    if(form && !root.closest('[data-sd-route-reset]') && hasChangedFields(form)) {
      openSharedConfirmation(root,{title:'Discard changes?',message:'Your unsaved record will be lost.',confirmLabel:'Discard',destructive:true,onConfirm:close});
    } else close();
  };

  const notify = (message: string, positive = true) => showSharedToast(root, message, positive);
  const closeHeaderPopover = () => closeSharedHeaderPopovers(root);
  const openAccountPopover = () => {
    openSharedAccountMenu(root, action => {
      if (action === 'settings') { navigateCompletedPreview('settings'); return; }
      if (action === 'theme') { const next = resolveTheme(readThemePreference()) === 'dark' ? 'light' : 'dark'; commitTheme(next); return; }
      if (action === 'signout') { openSharedSignOutConfirmation(root, navigateToAuthentication); return; }
      notify(action === 'sheets' ? 'Google Sheets is not connected in this isolated preview' : 'Sign out is available when Authentication is integrated', false);
    });
  };
  const currentEngineId = () => {
    const sourceId = bridge.getSelected();
    return sourceId === null ? undefined : engineIdBySourceId.get(sourceId);
  };
  const selectedLendingItems = () => [...selectedSourceIds]
    .map(sourceId => engineIdBySourceId.get(sourceId))
    .filter((id): id is string => Boolean(id))
    .map(id => engine.store.getState().workspace?.lendItems.find(item => item.id === id))
    .filter((item): item is LendItem => Boolean(item));
  const visibleSourceIds = () => [...root.querySelectorAll<HTMLButtonElement>('.entry[data-record]')]
    .map(row => Number(row.dataset.record)).filter(Number.isFinite);
  const exitSelection = () => { selectionMode = false; selectedSourceIds.clear(); sync(); };
  const renderBulkSelection = () => {
    const panel = root.querySelector<HTMLElement>('.panel:has(.toolbar)');
    const toolbar = panel?.querySelector<HTMLElement>('.toolbar');
    if (!panel || !toolbar) return;
    panel.querySelector('.sd-lending-selection-head')?.remove();
    root.querySelector('.sd-lending-management')?.remove();
    if(selectionMode)root.querySelectorAll<HTMLDetailsElement>('.sd-person-group').forEach(group=>{group.open=true;});
    const visibleIds = new Set(visibleSourceIds());
    selectedSourceIds.forEach(id => { if (!engineIdBySourceId.has(id) || !visibleIds.has(id)) selectedSourceIds.delete(id); });
    toolbar.hidden = selectionMode;
    toolbar.querySelector('[data-sd-lend-selection="start"]')?.remove();
    root.querySelectorAll<HTMLButtonElement>('.entry[data-record]').forEach(row => {
      const sourceId = Number(row.dataset.record);
      row.classList.toggle('sd-lending-selection-row', selectionMode);
      row.classList.toggle('sd-lending-selected', selectionMode && selectedSourceIds.has(sourceId));
      if (selectionMode) row.setAttribute('aria-pressed', String(selectedSourceIds.has(sourceId))); else row.removeAttribute('aria-pressed');
      row.querySelector('.sd-lending-selection-circle')?.remove();
      if (selectionMode) {
        const circle = document.createElement('span');
        circle.className = `sd-lending-selection-circle${selectedSourceIds.has(sourceId) ? ' checked' : ''}`;
        circle.setAttribute('aria-hidden', 'true');
        circle.textContent = selectedSourceIds.has(sourceId) ? '✓' : '';
        row.prepend(circle);
      }
    });
    if (!selectionMode) return;
    const visible = visibleSourceIds();
    const selectedVisible = visible.filter(id => selectedSourceIds.has(id));
    const head = document.createElement('div');
    head.className = 'selectionhead sd-lending-selection-head';
    head.innerHTML = `<button type="button" class="clear" data-sd-lend-selection="cancel">Cancel</button><strong aria-live="polite">${selectedSourceIds.size} selected</strong><button type="button" class="clear" data-sd-lend-selection="all">${visible.length && selectedVisible.length === visible.length ? 'Deselect all' : 'Select all'}</button>`;
    toolbar.before(head);
    const selected = selectedLendingItems();
    const total = (type: LendItem['type']) => selected.filter(item => item.type === type).reduce((sum, item) => sum + (item.status==='pending' ? Math.max(0,item.amount-(item.settledAmount||0)) : item.amount), 0);
    const management = document.createElement('div');
    management.className = 'management sd-lending-management sd-bulk-management';
    management.innerHTML = `<div class="selectedtotals"><div><div class="label">Selected lent</div><strong class="income">Rs ${total('lent').toLocaleString('en-LK')}</strong></div><div class="right"><div class="label">Selected borrowed</div><strong class="borrowed">Rs ${total('borrowed').toLocaleString('en-LK')}</strong></div></div><div class="sd-bulk-actions"><button type="button" class="sd-bulk-cancel" data-sd-lend-selection="cancel">Cancel</button><button type="button" class="bulkbutton" data-sd-lend-selection="delete" ${selected.length ? '' : 'disabled'}>Delete selected (${selected.length})</button></div>`;
    const pending=selected.filter(x=>x.status==='pending');
    for(const type of ['lent','borrowed'] as const){const batch=pending.filter(x=>x.type===type);if(!batch.length)continue;const button=document.createElement('button');button.type='button';button.className='sd-bulk-payment';button.dataset.sdLendSelection=type==='lent'?'receive':'repay';button.textContent=type==='lent'?'Receive selected':'Repay selected';management.querySelector('.sd-bulk-actions')?.prepend(button);}
    root.querySelector('.app > .main')?.append(management);
  };
  const toggleSelection = (sourceId: number) => {
    if (selectedSourceIds.has(sourceId)) selectedSourceIds.delete(sourceId); else selectedSourceIds.add(sourceId);
    renderBulkSelection();
  };
  const installLendingDeletionAction = () => {
    const sheet = root.querySelector<HTMLElement>('.sheet');
    if (!sheet) return;
    {
      const form=sheet.querySelector<HTMLElement>('#f6form');
      if (form && !form.querySelector('.sd-lending-funds')) {
        const isBorrow = sheet.querySelector('.sheethead h3')?.textContent?.includes('Borrow') === true;
        const funds = document.createElement('div');
        funds.className = 'sd-lending-funds';
        if (!isBorrow && salaryEnabled(engine)) {
          const source = makeSource('Pay from');
          source.classList.add('sd-lending-funds-control');
          funds.append(source);
        } else {
          funds.innerHTML = `<span class="sd-lending-funds-label">${isBorrow ? 'Add to' : 'Pay from'}</span><strong class="sd-lending-funds-value">General balance</strong>`;
        }
        form.querySelector('.actions')?.before(funds);
      }
      const id=currentEngineId(),item=engine.store.getState().workspace?.lendItems.find(r=>r.id===id);
      if(item&&item.status==='pending'&&sheet.querySelector('[data-act="confirm"]')&&!sheet.querySelector('.sd-salary-repayment')){
        const box=document.createElement('div');box.className='sd-salary-repayment';const remaining=Math.round((item.amount-(item.settledAmount||0))*100)/100;const label=document.createElement('label');label.textContent='Repayment amount · LKR';const amount=document.createElement('input');amount.type='number';amount.inputMode='decimal';amount.min='.01';amount.step='.01';amount.name='salaryRepayment';amount.value=String(remaining);label.append(amount);box.append(label);if(salaryEnabled(engine)&&item.type==='borrowed')box.append(makeSource('Repay from'));else if(salaryEnabled(engine)){const source=document.createElement('p');source.className='sd-repay-return';source.textContent='Return to '+(item.salarySource||'General');box.append(source);}const hint=document.createElement('div');hint.className='sd-salary-line sd-repay-remaining';box.append(hint);const action=sheet.querySelector<HTMLButtonElement>('[data-act="confirm"]')!;const refresh=()=>{const n=Number(amount.value),valid=Number.isFinite(n)&&n>0&&n<=remaining;hint.textContent=valid?'Remaining after repayment · Rs '+(remaining-n).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2}):'Enter an amount within the outstanding balance.';action.disabled=!valid;const text=valid&&n<remaining?'Save repayment':'Mark as Settled';if(action.dataset.repayLabel!==text){action.dataset.repayLabel=text;const svg=action.querySelector('svg');action.replaceChildren();if(svg)action.append(svg);action.append(document.createTextNode(' '+text));}};amount.addEventListener('input',refresh);sheet.querySelector('.actions')?.before(box);refresh();

      }
    }
    if (sheet.querySelector('.sd-lending-delete-action')) return;
    // The approved L7 detail layout has one primary record action. Keep that
    // layout intact and add deletion as the final explicit, destructive
    // action only when an actual selected engine record is present.
    if (!sheet.querySelector('[data-act="confirm"]') || !currentEngineId()) return;
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'btn secondary delete sd-lending-delete-action';
    action.dataset.sdLendDelete = 'true';
    action.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16m-10 4v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg> Delete';
    const actions = sheet.querySelector<HTMLElement>('.actions');
    actions?.classList.add('sd-lending-detail-actions');
    actions?.querySelector('[data-act="confirm"]')?.insertAdjacentElement('afterend', action);
  };

  type SavedPerson={name:string;phone:string};
  const peopleKey=()=> 'spenddesk:persons:'+engine.workspace.getScope();
  const savedPeople=():SavedPerson[]=>{try{const value=JSON.parse(localStorage.getItem(peopleKey())||'[]');return Array.isArray(value)?value.filter(p=>typeof p?.name==='string'&&typeof p?.phone==='string'):[];}catch{return [];}};
  const personKey=(p:SavedPerson)=>p.name.trim().toLocaleLowerCase()+'|'+p.phone.trim();
  const personRecords=(person:SavedPerson)=>(engine.store.getState().workspace?.lendItems||[]).filter(x=>personKey({name:x.personName,phone:x.phone||''})===personKey(person));
  const allPeople=()=>[...new Map([...savedPeople(),...(engine.store.getState().workspace?.lendItems||[]).map(r=>({name:r.personName,phone:r.phone||''}))].filter(p=>p.name.trim()).map(p=>[personKey(p),p])).values()];
  const deleteSavedPerson=async(person:SavedPerson,after:()=>void)=>{
    const scope=engine.workspace.getScope();
    if(personRecords(person).length){notify('This person has linked records. Financial history is protected.',false);return;}
    if(!await confirmStageAction({title:'Delete person?',message:'Remove this saved person? Your financial records will not be deleted.',confirmLabel:'Delete person',destructive:true}))return;
    if(scope!==engine.workspace.getScope())return;
    try{engine.workspace.assertWritable();if(personRecords(person).length)throw Error('This person has linked records. Financial history is protected.');
      localStorage.setItem(peopleKey(),JSON.stringify(savedPeople().filter(p=>personKey(p)!==personKey(person))));after();notify('Person deleted');
    }catch(e){notify(e instanceof Error?e.message:'Unable to delete person',false);}
  };
  const showSavedPeople=()=>{
    if(document.querySelector('.sd-saved-people[open]'))return;
    const scope=engine.workspace.getScope(),dialog=document.createElement('dialog');dialog.className='sd-p2-confirm sd-saved-people';dialog.setAttribute('aria-label','Saved people');
    const title=document.createElement('h3');title.textContent='Saved people';const list=document.createElement('div');list.className='sd-saved-people-list';
    const done=document.createElement('button');done.type='button';done.textContent='Done';done.className='is-primary';
    const close=()=>{dialog.close();dialog.remove();};
    const render=()=>{list.replaceChildren();for(const person of savedPeople()){
      const row=document.createElement('div');row.className='sd-saved-person-row';const name=document.createElement('span');name.textContent=person.name+(person.phone?' · '+person.phone:'');
      const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.onclick=()=>{if(scope!==engine.workspace.getScope())return;close();createPerson(person);};
      const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.className='sd-saved-person-delete';remove.disabled=personRecords(person).length>0;remove.title=remove.disabled?'Linked financial records are protected':'Delete saved person';remove.onclick=()=>{if(scope===engine.workspace.getScope())void deleteSavedPerson(person,render);};
      row.append(name,edit,remove);list.append(row);
    }if(!list.childElementCount){const empty=document.createElement('p');empty.textContent='No saved people';list.append(empty);}};
    done.onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.append(title,list,done);render();document.body.append(dialog);dialog.showModal();
  };
  const createPerson=(existing?:SavedPerson)=>{
    if(engine.workspace.isStageWorkspace()&&!engine.workspace.isStageDraft())return;
    if(document.querySelector('.sd-create-person[open]'))return;
    const scope=engine.workspace.getScope();
    const dialog=document.createElement('dialog');dialog.className='sd-p2-confirm sd-create-person sd-sheet-name';dialog.setAttribute('aria-labelledby','sd-create-person-title');
    dialog.innerHTML='<form><h3 id="sd-create-person-title">Create person</h3><label>Name<input name="personName" required maxlength="100" autocomplete="name"></label><label>Phone (optional)<input name="personPhone" type="tel" maxlength="40" autocomplete="tel"></label><div class="sd-p2-confirm-actions"><button type="button" data-cancel>Cancel</button><button type="submit" class="is-primary">Save person</button></div></form>';
    if(!existing){const manage=document.createElement('button');manage.type='button';manage.className='sd-manage-saved-people';manage.textContent='Manage saved people';manage.onclick=()=>{dialog.close();dialog.remove();showSavedPeople();};dialog.querySelector('.sd-p2-confirm-actions')?.before(manage);}
    if(existing){dialog.querySelector('h3')!.textContent='Edit person';dialog.querySelector<HTMLInputElement>('[name=personName]')!.value=existing.name;dialog.querySelector<HTMLInputElement>('[name=personPhone]')!.value=existing.phone;dialog.querySelector<HTMLButtonElement>('[type=submit]')!.textContent='Save changes';}
    document.body.append(dialog);const close=()=>{finishModalExit(dialog,()=>{dialog.close();dialog.remove();});};
    dialog.querySelector('[data-cancel]')?.addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelector('form')!.addEventListener('submit',e=>{e.preventDefault();if(scope!==engine.workspace.getScope()){close();return;}const f=new FormData(dialog.querySelector('form')!);const person={name:String(f.get('personName')||'').trim(),phone:String(f.get('personPhone')||'').trim()};if(!person.name)return;if(allPeople().some(p=>personKey(p)===personKey(person)&&(!existing||personKey(existing)!==personKey(p)))){notify('Person already exists',false);return;}try{engine.workspace.assertWritable();if(existing){const ids=(engine.store.getState().workspace?.lendItems||[]).filter(x=>personKey({name:x.personName,phone:x.phone||''})===personKey(existing)).map(x=>x.id);if(ids.length)engine.lending.renamePerson(ids,person.name,person.phone);}localStorage.setItem(peopleKey(),JSON.stringify([...savedPeople().filter(p=>!existing||personKey(p)!==personKey(existing)),person]));close();sync();notify(existing?'Person updated':'Person saved');}catch(error){notify(error instanceof Error?error.message:'Unable to save person',false);}});
    try{dialog.showModal();}catch{dialog.remove();}
  };
  const batchPayment=(ids:string[],type:LendItem['type'])=>{
    if(document.querySelector('.sd-contact-payment[open]'))return;
    const scope=engine.workspace.getScope();
    const items=(engine.store.getState().workspace?.lendItems||[]).filter(x=>ids.includes(x.id)&&x.type===type&&x.status==='pending').sort((a,b)=>a.date.localeCompare(b.date)||a.createdAt-b.createdAt||a.id.localeCompare(b.id));
    const balance=(x:LendItem)=>Math.max(0,Math.round((x.amount-(x.settledAmount||0))*100));
    const total=items.reduce((n,x)=>n+balance(x),0);if(!total){notify('No outstanding records',false);return;}
    const fmt=(n:number)=>'Rs '+(n/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
    const dialog=document.createElement('dialog');dialog.className='sd-p2-confirm sd-sheet-name sd-contact-payment';dialog.setAttribute('aria-label',type==='lent'?'Receive payment':'Make repayment');
    dialog.innerHTML='<form><h3>'+ (type==='lent'?'Receive payment':'Make repayment')+'</h3><p data-total></p><label>Amount · LKR<input type="number" name="amount" min="0.01" step="0.01" required></label><button type="button" data-full>Full outstanding</button><div data-allocation></div><p data-remaining></p><div class="sd-p2-confirm-actions"><button type="button" data-cancel>Cancel</button><button type="submit" class="is-primary">Confirm payment</button></div></form>';
    const form=dialog.querySelector('form')!,input=form.querySelector<HTMLInputElement>('[name=amount]')!,submit=form.querySelector<HTMLButtonElement>('[type=submit]')!;
    input.max=String(total/100);input.value=(total/100).toFixed(2);form.querySelector('[data-total]')!.textContent=items.length+' records · Outstanding '+fmt(total);
    if(type==='borrowed'&&salaryEnabled(engine))form.querySelector('[data-allocation]')?.before(makeSource('Repay from'));
    const refresh=()=>{const amount=Math.round(Number(input.value)*100);submit.disabled=!Number.isSafeInteger(amount)||amount<=0||amount>total;let left=submit.disabled?0:amount;const list=form.querySelector('[data-allocation]')!;list.replaceChildren();for(const item of items){const allocated=Math.min(left,balance(item));left-=allocated;const row=document.createElement('div');row.className='sd-payment-allocation';const label=document.createElement('span');label.textContent=item.personName+' · '+item.date.slice(5);const value=document.createElement('strong');value.textContent=fmt(allocated);row.append(label,value);list.append(row);}form.querySelector('[data-remaining]')!.textContent='Remaining '+fmt(total-(submit.disabled?0:amount));};
    const close=()=>finishModalExit(dialog,()=>{dialog.close();dialog.remove();});
    form.querySelector('[data-cancel]')?.addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    form.querySelector('[data-full]')?.addEventListener('click',()=>{input.value=(total/100).toFixed(2);refresh();});input.addEventListener('input',refresh);
    form.addEventListener('submit',e=>{e.preventDefault();if(submit.disabled||scope!==engine.workspace.getScope())return;submit.disabled=true;try{engine.lending.settleMany(items.map(x=>x.id),Number(input.value),workspaceDate()?new Date(workspaceDate()+'T12:00:00'):new Date(),salaryEnabled(engine)&&type==='borrowed'?readSource(form):undefined);selectionMode=false;selectedSourceIds.clear();close();if(!options.persistentShell)sync();notify('Payment recorded');}catch(error){notify(error instanceof Error?error.message:'Payment failed',false);refresh();}});
    document.body.append(dialog);refresh();try{dialog.showModal();}catch{dialog.remove();}
  };
  let personMenu:HTMLElement|null=null,personMenuAnchor:HTMLButtonElement|null=null,personMenuAbort:AbortController|null=null;
  const closePersonMenu=(restoreFocus=false)=>{const anchor=personMenuAnchor;personMenuAbort?.abort();personMenuAbort=null;personMenu?.remove();personMenu=null;personMenuAnchor=null;anchor?.setAttribute('aria-expanded','false');if(restoreFocus&&anchor?.isConnected)anchor.focus({preventScroll:true});};
  const managePerson=(person:SavedPerson,visibleIds:number[],anchor:HTMLButtonElement)=>{
    if(personMenuAnchor===anchor){closePersonMenu(true);return;}closePersonMenu();
    const items=(engine.store.getState().workspace?.lendItems||[]).filter(x=>personKey({name:x.personName,phone:x.phone||''})===personKey(person));
    const menu=document.createElement('div');menu.className='sd-person-context-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Manage '+person.name);
    const icons:Record<string,string>={edit:'<path d="m15 5 4 4M4 20l4-1 12-12-4-4L4 15z"/>',receive:'<path d="M18 6 6 18M6 8v10h10"/>',repay:'<path d="M6 18 18 6M8 6h10v10"/>',select:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>'};
    const add=(label:string,icon:string,action:()=>void)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.tabIndex=-1;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.innerHTML=icons[icon];const labelNode=document.createElement('span');labelNode.textContent=label;b.append(svg,labelNode);b.onclick=()=>{closePersonMenu(true);action();};menu.append(b);};
    add('Edit person','edit',()=>createPerson(person));
    for(const type of ['lent','borrowed'] as const){const pending=items.filter(x=>x.status==='pending'&&x.type===type);if(pending.length)add(type==='lent'?'Receive payment':'Make repayment',type==='lent'?'receive':'repay',()=>batchPayment(pending.map(x=>x.id),type));}
    if(visibleIds.length)add('Select records','select',()=>{selectionMode=true;selectedSourceIds.clear();visibleIds.forEach(x=>selectedSourceIds.add(x));renderBulkSelection();});
    document.body.append(menu);personMenu=menu;personMenuAnchor=anchor;personMenuAbort=new AbortController();const signal=personMenuAbort.signal;
    anchor.setAttribute('aria-expanded','true');
    const rect=anchor.getBoundingClientRect(),width=menu.offsetWidth,height=menu.offsetHeight;
    menu.style.left=Math.max(8,Math.min(innerWidth-width-8,rect.right-width))+'px';
    menu.style.top=Math.max(8,rect.bottom+6+height<=innerHeight-8?rect.bottom+6:rect.top-height-6)+'px';
    document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target as Node)&&!anchor.contains(e.target as Node))closePersonMenu();},{capture:true,signal});
    document.addEventListener('scroll',()=>closePersonMenu(),{capture:true,passive:true,signal});
    window.addEventListener('resize',()=>closePersonMenu(),{signal});
    menu.addEventListener('keydown',e=>{const buttons=[...menu.querySelectorAll<HTMLButtonElement>('button')],i=buttons.indexOf(document.activeElement as HTMLButtonElement);if(e.key==='Escape'){e.preventDefault();closePersonMenu(true);}else if(e.key==='Tab'){closePersonMenu();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End'){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus({preventScroll:true});}},{signal});
    menu.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
  };
  installContextualAddMenu({
    root,
    trigger: () => root.querySelector<HTMLElement>('button[data-act="choose"]'),
    items: lendingAddItems,
    onAction: action => {
      if(action==='person'){createPerson();return;}
      const choose = root.querySelector<HTMLElement>('button[data-act="choose"]');
      if (!choose) return;
      choose.dataset.sdB2Bypass = 'true'; choose.click();
      window.setTimeout(() => root.querySelector<HTMLElement>(`[data-form="${action === 'lend' ? 'Lent' : 'Borrowed'}"]`)?.click(), 0);
    },
  });
  document.body.dataset.lendingLive = 'true';
  installSharedNativePrecision(root);
  setViewport(); setTheme(); sync();

  document.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (!root.contains(target)) {
      if (!target.closest('#native-shell')) closeHeaderPopover();
      return;
    }
    // Let the immutable L7 handler switch its preview device/theme first,
    // then decorate its newly rendered shell on the following turn.
    if (target.closest('[data-device],[data-theme]')) window.setTimeout(() => { decorateCompletedNavigation(root); decorateHeader(); }, 0);
    if(target.closest('[data-create-person]')){stop(event);createPerson();return;}
    const customDate = target.closest<HTMLElement>('.datebar');
    if (target.closest('[data-pop="calendar"],.datebar')) {
      stop(event); const range = bridge.getDateRange();
      openRecordsCalendar(root, { ...range, placement: customDate ? 'dropdown' : 'center', anchor: customDate, onApply: bridge.setDateRange });
      return;
    }
    if (target.closest('[data-pop="sync"]')) { stop(event); closeHeaderPopover(); notify('Local workspace · external sync disabled', false); return; }
    if (target.closest('[data-pop="account"]')) { stop(event); openAccountPopover(); return; }
    const route = completedPageFor(target);
    const navigation = target.closest<HTMLElement>('[data-page],.nav,.bottom > div');
    if (route && navigation) { stop(event); navigateCompletedPreview(route); return; }
    const selectionAction = target.closest<HTMLButtonElement>('[data-sd-lend-selection]')?.dataset.sdLendSelection;
    if (selectionAction === 'start') { stop(event); selectionMode = true; renderBulkSelection(); return; }
    if (selectionAction === 'cancel') { stop(event); exitSelection(); return; }
    if (selectionAction === 'all') {
      stop(event);
      const visible = visibleSourceIds();
      const allSelected = visible.length > 0 && visible.every(id => selectedSourceIds.has(id));
      visible.forEach(id => allSelected ? selectedSourceIds.delete(id) : selectedSourceIds.add(id));
      renderBulkSelection(); return;
    }
    if(selectionAction==='receive'||selectionAction==='repay'){stop(event);const type=selectionAction==='receive'?'lent':'borrowed';batchPayment(selectedLendingItems().filter(x=>x.status==='pending'&&x.type===type).map(x=>x.id),type);return;}
    if (selectionAction === 'delete') {
      stop(event);
      const selected = selectedLendingItems();
      if (!selected.length) return;
      openSharedConfirmation(root, {
        title: selected.length === 1 ? 'Delete record?' : `Delete ${selected.length} records?`,
        identity: selected.length === 1 ? `${selected[0].personName} · Rs ${selected[0].amount.toLocaleString('en-LK')}` : undefined,
        message: selected.some(item=>item.status==='settled') ? (canUndoLocally(engine)?'Linked repayments will also be removed. Undo restores them briefly.':'Linked repayments will also be removed.') : (canUndoLocally(engine)?'You can undo this briefly after deletion.':'This cannot be undone.'),
        confirmLabel: 'Delete', destructive: true,
        onConfirm: () => {
          try {
            deleteLendingWithUndo(engine,root,selected.map(item=>item.id));
            selectionMode = false; selectedSourceIds.clear(); if(!options.persistentShell)sync();
            
          } catch (error) { sync(); notify(error instanceof Error ? error.message : 'Delete failed', false); }
        },
      });
      return;
    }
    const entry = target.closest<HTMLButtonElement>('.entry[data-record]');
    if (entry && selectionMode) {
      stop(event);
      if (suppressSelectionClick) { suppressSelectionClick = false; return; }
      toggleSelection(Number(entry.dataset.record)); return;
    }
    const button = target.closest<HTMLButtonElement>('button');
    if (!button) {if(options.persistentShell&&target.matches('.overlay[data-backdrop]')){const sheet=root.querySelector<HTMLElement>('.sheet');if(sheet){stop(event);requestSheetClose(sheet);}}return;}
    if (options.persistentShell && button.dataset.act === 'close') {
      const sheet=root.querySelector<HTMLElement>('.sheet'); if(sheet){stop(event);requestSheetClose(sheet);return;}
    }
    if (button.dataset.act === 'confirm') {
      stop(event);
      const id = currentEngineId();
      const item = id ? engine.store.getState().workspace?.lendItems.find(record => record.id === id) : undefined;
      if (!item) { notify('Lending record was not found.', false); return; }
      const settling = item.status === 'pending';
      const repaymentField=root.querySelector<HTMLInputElement>('[name=salaryRepayment]');const repayment=repaymentField?Number(repaymentField.value):Math.max(0,item.amount-(item.settledAmount||0));const repaySource=salaryEnabled(engine)?readSource(root):undefined;
      if(settling&&(!Number.isFinite(repayment)||repayment<=0||repayment>item.amount-(item.settledAmount||0))){notify('Enter a valid repayment amount.',false);return;}
      openSharedConfirmation(root, {
        title: settling ? 'Confirm repayment?' : 'Re-open record?',
        identity: `${item.personName} · Rs ${(settling ? repayment : (item.settledAmount || item.amount)).toLocaleString('en-LK')}`,
        message: settling ? (item.type === 'lent' ? 'Confirm repayment received.' : 'Confirm repayment paid.') : 'Reverse the recorded repayment?',
        confirmLabel: settling ? 'Confirm repayment' : 'Re-open',
        onConfirm: () => {
          try {
            const next = settling?engine.lending.settle(id,repayment,workspaceDate()?new Date(workspaceDate()+'T12:00:00'):new Date(),repaySource):engine.lending.toggleSettlement(id);
            closeCommittedLending(); notify(next.status === 'settled' ? 'Settlement confirmed' : settling?'Repayment saved':'Record re-opened');
          } catch (error) { notify(error instanceof Error ? error.message : 'Settlement could not be completed.', false); }
        },
      });
      return;
    }
    if (button.dataset.sdLendDelete === 'true') {
      stop(event);
      const id = currentEngineId();
      const item = id ? engine.store.getState().workspace?.lendItems.find(record => record.id === id) : undefined;
      if (!item) { notify('Lending record was not found.', false); return; }
      openSharedConfirmation(root, {
        title: item.type === 'lent' ? 'Delete lending record?' : 'Delete borrowing record?',
        identity: `${item.personName || 'Record'} · Rs ${item.amount.toLocaleString('en-LK')}`,
        message: item.status === 'settled' ? (canUndoLocally(engine)?'Linked repayment will also be removed. Undo restores it briefly.':'The linked repayment will also be removed.') : (canUndoLocally(engine)?'You can undo this briefly after deletion.':'This cannot be undone.'),
        confirmLabel: 'Delete',
        destructive: true,
        onConfirm: () => {
          try { deleteLendingWithUndo(engine,root,[id]); closeCommittedLending(); }
          catch (error) { notify(error instanceof Error ? error.message : 'Delete failed', false); }
        },
      });
      return;
    }
    if (button.dataset.act === 'settle') {
      stop(event);
      const id = currentEngineId();
      if (!id) { notify('Lending record was not found.', false); return; }
      try {
        const item = engine.lending.toggleSettlement(id);
        closeCommittedLending(); notify(item.status === 'settled' ? 'Settlement confirmed' : 'Record re-opened');
      } catch (error) { notify(error instanceof Error ? error.message : 'Settlement could not be completed.', false); }
      return;
    }
    // The approved document's Reset demo button must never overwrite the
    // isolated engine workspace.
    if (button.dataset.act === 'reset') { stop(event); sync(); notify('Local data was preserved', false); return; }
    if (button.dataset.theme) {
      const preference = button.dataset.theme.toLowerCase() === 'dark' ? 'dark' : 'light';
      commitTheme(preference);
    }
  }, { capture: true, signal: abort.signal });

  let pressX=0,pressY=0;
  root.addEventListener('contextmenu',event=>{if('pointerType' in event&&(event as PointerEvent).pointerType==='touch'){event.preventDefault();return;}const row=(event.target as HTMLElement).closest<HTMLElement>('.entry[data-record]');if(!row)return;stop(event);selectionMode=true;suppressSelectionClick=false;toggleSelection(Number(row.dataset.record));},{capture:true,signal:abort.signal});
  document.addEventListener('pointermove',event=>{if(Math.hypot(event.clientX-pressX,event.clientY-pressY)>10)window.clearTimeout(selectionPressTimer);},{capture:true,signal:abort.signal});
  document.addEventListener('pointerdown', event => {
    const entry = (event.target as HTMLElement).closest<HTMLButtonElement>('.entry[data-record]');
    if (!entry || !root.contains(entry) || event.button !== 0 || event.pointerType === 'mouse') return;
    if (selectionMode) { suppressSelectionClick = false; return; }
    suppressSelectionClick=false;pressX=event.clientX;pressY=event.clientY;
    window.clearTimeout(selectionPressTimer);
    selectionPressTimer = window.setTimeout(() => {
      if(!entry.isConnected || (options.persistentShell && !root.closest('.ns-route.is-active')))return;
      selectionMode = true;
      selectedSourceIds.add(Number(entry.dataset.record));
      suppressSelectionClick = true;
      renderBulkSelection();
    }, 520);
  }, { capture: true, signal: abort.signal });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(name => document.addEventListener(name, () => window.clearTimeout(selectionPressTimer), { capture: true, signal: abort.signal }));

  document.addEventListener('submit', event => {
    const form = event.target as HTMLFormElement;
    if (!root.contains(form) || form.id !== 'f6form') return;
    stop(event);
    const fields = new FormData(form);
    const selectedKind = root.querySelector<HTMLInputElement>('.sheet form input[name="amount"]')?.closest('form')?.closest('.sheet')?.querySelector('.sheethead h3')?.textContent;
    const type = selectedKind?.includes('Borrow') ? 'borrowed' : 'lent';
    try {
      engine.lending.create({
        personName: String(fields.get('name') || '').trim(),
        thingsOrReason: String(fields.get('note') || '').trim(),
        amount: Number(fields.get('amount')),
        type,
        status: 'pending',
        date: String(fields.get('date') || ''),
        phone: String(fields.get('phone') || '').trim() || undefined,
        ...(salaryEnabled(engine)?{salarySource:type==='borrowed'?'General' as const:readSource(form)}:{}),
      });
      closeCommittedLending(); notify(engine.workspace.isStageWorkspace()?'Record saved on device':'Record saved');
    } catch (error) { notify(error instanceof Error ? error.message : 'Record could not be saved.', false); }
  }, { capture: true, signal: abort.signal });

  document.addEventListener('keydown', event => {
    if (options.persistentShell && !root.closest('.ns-route.is-active')) return;
    if (event.key === 'Escape' && selectionMode && !root.querySelector('.sheet,.sd-native-confirm,.sd-records-calendar-layer,.sd-b2-add-layer.open')) {stop(event);exitSelection();return;}
    if (((event.key === 'Enter' && event.shiftKey)||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')) && (event.target as HTMLElement).closest('.entry[data-record]')) {const entry=(event.target as HTMLElement).closest<HTMLElement>('.entry[data-record]')!;stop(event);selectionMode=true;toggleSelection(Number(entry.dataset.record));return;}
    if (event.key === 'Escape' && options.persistentShell && root.querySelector('.sheet') && !root.querySelector('.sd-native-confirm,.sd-records-calendar-layer') && !root.querySelector('.sheet [data-act="detail"]')) { const sheet=root.querySelector<HTMLElement>('.sheet')!;stop(event);requestSheetClose(sheet);return;}
    if (event.key === 'Escape' && root.querySelector('.sd-native-header-pop')) { stop(event); closeHeaderPopover(); return; }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const route = completedPageFor(event.target as Element); if (!route) return;
    stop(event); navigateCompletedPreview(route);
  }, { capture: true, signal: abort.signal });

  let resizeTimer: number | undefined;
  window.addEventListener('resize', () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { setViewport(); setTheme(); }, 100); }, { signal: abort.signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (readThemePreference() === 'system') setTheme('system'); }, { signal: abort.signal });
  let lastWorkspace=engine.store.getState().workspace,lastSettings=engine.store.getState().settings;
  const unsubscribe = options.persistentShell ? (()=>{}) : engine.store.subscribe(state => {
    if(state.workspace&&(state.workspace!==lastWorkspace||state.settings!==lastSettings)){lastWorkspace=state.workspace;lastSettings=state.settings;sync();}
  });
  // The approved L7 source re-renders its shell after its own device/theme
  // controls change. Restore the single shared Dashboard header only for a
  // newly-created source header; the renderer itself is left untouched.
  // Shared chrome is part of the detached source commit. Do not use a
  // post-render observer as a visible shell correction.
  // Unified contact ledger: keep original record IDs and source actions intact.
  const openContacts=new Set<string>();
  const contactAnimations=new WeakMap<HTMLDetailsElement,Animation>();
  const toggleContact=(wrap:HTMLDetailsElement,opening:boolean)=>{
    const reveal=wrap.querySelector<HTMLElement>(':scope > .sd-contact-reveal');if(!reveal)return;
    const from=wrap.open?reveal.getBoundingClientRect().height:0;
    contactAnimations.get(wrap)?.cancel();contactAnimations.delete(wrap);
    if(opening)wrap.open=true;
    wrap.dataset.contactOpening=String(opening);
    if(!opening&&personMenuAnchor&&wrap.contains(personMenuAnchor))closePersonMenu();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof reveal.animate!=='function'){wrap.open=opening;delete wrap.dataset.contactOpening;return;}
    const to=opening?reveal.scrollHeight:0;
    const animation=reveal.animate([{height:from+'px',opacity:from?1:0},{height:to+'px',opacity:opening?1:0}],{duration:180,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
    contactAnimations.set(wrap,animation);
    animation.finished.then(()=>{if(contactAnimations.get(wrap)!==animation)return;wrap.open=opening;delete wrap.dataset.contactOpening;contactAnimations.delete(wrap);animation.cancel();},()=>{});
  };
  const decorateGroups=()=>{
    const list=root.querySelector<HTMLElement>('#f6list');if(!list)return;
    const entries=[...list.querySelectorAll<HTMLButtonElement>('.entry[data-record]')];if(!entries.length)return;
    if(entries.every(e=>e.closest('.sd-unified-contact'))&&list.dataset.groupSelection===String(selectionMode))return;
    const data=new Map(bridge.getRows().map(x=>[x.id,x]));
    const records=new Map((engine.store.getState().workspace?.lendItems||[]).map(x=>[x.id,x]));
    list.dataset.groupSelection=String(selectionMode);
    const groups=new Map<string,HTMLButtonElement[]>();
    for(const entry of entries){const row=data.get(Number(entry.dataset.record));if(!row)continue;const k=(row.name.trim().toLocaleLowerCase()||'record-'+row.id)+'|'+row.phone.trim();const items=groups.get(k)||[];items.push(entry);groups.set(k,items);}
    const fmt=(n:number)=>'Rs '+n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
    const node=(tag:string,cls:string,label='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=label;return el;};
    const frag=document.createDocumentFragment();
    for(const [k,items] of groups){
      const first=data.get(Number(items[0].dataset.record))!;
      const wrap=document.createElement('details');wrap.className='sd-person-group sd-unified-contact';wrap.dataset.person=k;wrap.open=selectionMode||openContacts.has(k);

      const summary=document.createElement('summary');
      summary.addEventListener('click',event=>{
        if(selectionMode)return;event.preventDefault();
        const opening=wrap.dataset.contactOpening==='false'||(!wrap.open&&wrap.dataset.contactOpening!=='true');
        if(opening){openContacts.clear();openContacts.add(k);list.querySelectorAll<HTMLDetailsElement>('details.sd-unified-contact[open]').forEach(other=>{if(other!==wrap&&other.dataset.contactOpening!=='false')toggleContact(other,false);});}else openContacts.delete(k);
        toggleContact(wrap,opening);
      });
      const avatar=node('span','sd-contact-avatar',(first.name.trim()[0]||'?').toUpperCase());
      const copy=node('span','sd-person-copy');copy.append(node('b','',first.name||'Unnamed'),node('small','',items.length+' records'));
      const totals=node('span','sd-contact-totals');
      for(const type of ['Lent','Borrowed']){const sum=items.reduce((a,e)=>{const row=data.get(Number(e.dataset.record));return a+(row?.type===type&&row.status==='Pending'?row.amount:0);},0);if(sum>0)totals.append(node('strong',type==='Lent'?'lent':'borrowed',fmt(sum)));}
      if(!totals.childElementCount)totals.append(node('small','','—'));
      const chevron=node('span','sd-contact-chevron');summary.append(avatar,copy,totals,chevron);wrap.append(summary);
      const body=node('div','sd-contact-body');
      for(const entry of items){
        const row=data.get(Number(entry.dataset.record))!, record=records.get(engineIdBySourceId.get(row.id)||'');
        entry.dataset.loanTone=row.type==='Lent'?'lent':'borrowed';
        const icon=node('span','sd-contact-direction',row.type==='Lent'?'↗':'↙');
        const description=node('span','sd-contact-description');description.append(node('b','',row.note||row.type),node('small','',new Date(row.date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · '+row.type));
        const amount=node('span','sd-contact-amount');const paid=record?.settledAmount||0,original=record?.amount??row.amount;
        amount.append(node('strong','',fmt(original)),node('small','sd-contact-status '+(row.status==='Settled'?'settled':'pending'),row.status==='Settled'?'Settled':paid>0?'Partial':'Pending'));
        if(row.status!=='Settled'&&paid>0)amount.append(node('small','', (row.type==='Lent'?'Received ':'Repaid ')+fmt(paid)),node('small','','Bal. '+fmt(Math.max(0,original-paid))));
        entry.replaceChildren(icon,description,amount);body.append(entry);
      }
      const actions=node('div','sd-contact-actions');
      for(const kind of ['Lent','Borrowed']){const b=document.createElement('button');b.type='button';b.textContent=kind==='Lent'?'+ Lend':'+ Borrow';b.dataset.kind=kind;b.addEventListener('click',()=>{const choose=root.querySelector<HTMLElement>('button[data-act="choose"]');if(!choose)return;choose.dataset.sdB2Bypass='true';choose.click();root.querySelector<HTMLElement>('[data-form="'+kind+'"]')?.click();const form=root.querySelector<HTMLFormElement>('#f6form');const name=form?.querySelector<HTMLInputElement>('[name=name]'),phone=form?.querySelector<HTMLInputElement>('[name=phone]');if(name)name.value=first.name;if(phone)phone.value=first.phone;});actions.append(b);}
      const manage=document.createElement('button');manage.type='button';manage.className='sd-contact-more';manage.setAttribute('aria-label','Manage '+first.name);manage.textContent='⋯';manage.setAttribute('aria-haspopup','menu');manage.setAttribute('aria-expanded','false');manage.addEventListener('click',e=>{e.stopPropagation();managePerson({name:first.name,phone:first.phone},items.map(e=>Number(e.dataset.record)),manage);});actions.append(manage);
      body.append(actions);const reveal=node('div','sd-contact-reveal');reveal.append(body);wrap.append(reveal);frag.append(wrap);
    }
    closePersonMenu();list.replaceChildren(frag);
  };
  const decorateNames=()=>{const form=root.querySelector<HTMLElement>('#f6form');const date=form?.querySelector<HTMLInputElement>('[name=date]');if(date&&!date.dataset.globalDate){date.dataset.globalDate='true';if(workspaceDate())date.value=workspaceDate()!;}const input=form?.querySelector<HTMLInputElement>('[name=name]');if(!form||!input||form.querySelector('.sd-name-suggestions'))return;const box=document.createElement('div');box.className='sd-name-suggestions';box.hidden=true;input.after(box);const refresh=()=>{const q=input.value.trim().toLocaleLowerCase();const names=new Map<string,{name:string;phone:string}>();for(const r of allPeople()){const name=r.name.trim();if(name&&name.toLocaleLowerCase().includes(q))names.set(personKey(r),{name,phone:r.phone});}box.replaceChildren();for(const r of [...names.values()].slice(0,5)){const b=document.createElement('button');b.type='button';b.textContent=r.name+(r.phone?' · '+r.phone:'');b.onpointerdown=e=>e.preventDefault();b.onclick=()=>{input.value=r.name;const phone=form.querySelector<HTMLInputElement>('[name=phone]');if(phone)phone.value=r.phone;box.hidden=true;input.dispatchEvent(new Event('change',{bubbles:true}));};box.append(b);}box.hidden=box.childElementCount===0;};input.addEventListener('input',refresh);input.addEventListener('focus',refresh);input.addEventListener('blur',()=>setTimeout(()=>{if(!box.contains(document.activeElement))box.hidden=true;},120));};
  let personDate:HTMLElement|null=null,personAction:HTMLButtonElement|null=null;
  const matchPersonDate=()=>{
    const date=personDate,b=personAction;if(!date?.isConnected||!b?.isConnected)return;
    const visual=date.matches('button')?date:date.querySelector<HTMLElement>('button')||date;const style=getComputedStyle(visual),height=visual.getBoundingClientRect().height;if(!height)return;
    for(const prop of ['background','border','border-radius','box-shadow']){const value=style.getPropertyValue(prop);if(value&&b.style.getPropertyValue(prop)!==value)b.style.setProperty(prop,value,'important');}
    const icon=date.querySelector('svg');b.style.color=icon?getComputedStyle(icon).color:style.color;
    b.style.setProperty('--sd-person-date-size',height+'px');
    // The source date wrapper has asymmetric spacing. Align the actual painted
    // controls rather than their flex boxes, without moving the date control.
    b.style.setProperty('--sd-person-date-offset','0px');
    const target=visual.getBoundingClientRect(),actual=b.getBoundingClientRect();
    b.style.setProperty('--sd-person-date-offset',((target.top+target.height/2)-(actual.top+actual.height/2))+'px');
  };
  const personDateResize=new ResizeObserver(matchPersonDate);
  let personDateFrame=0;const schedulePersonDate=()=>{if(!personDateFrame)personDateFrame=requestAnimationFrame(()=>{personDateFrame=0;matchPersonDate();});};
  const personDateTheme=new MutationObserver(schedulePersonDate);
  personDateTheme.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme','style']});
  personDateTheme.observe(root,{attributes:true,attributeFilter:['class','data-theme']});
  const decoratePersonAction=()=>{
    const date=root.querySelector<HTMLElement>('.datebar');if(!date)return;
    if(personDate===date&&personAction?.isConnected)return;
    personDateResize.disconnect();personAction?.remove();
    const b=document.createElement('button');b.type='button';b.dataset.createPerson='true';b.className='sd-create-person-action';b.setAttribute('aria-label','Create person');b.title='Create person';b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M19 8v6m-3-3h6"/></svg>';
    date.before(b);date.parentElement?.classList.add('sd-person-date-actions');personDate=date;personAction=b;matchPersonDate();personDateResize.observe(date);
  };
  let navigationFrame=0;
  const navigationObserver = new MutationObserver(() => {if(navigationFrame)return;navigationFrame=requestAnimationFrame(()=>{navigationFrame=0;
    decorateGroups();decorateNames();decoratePersonAction();
    decorateCompletedNavigation(root);
    installLendingDeletionAction();
    const panel = root.querySelector<HTMLElement>('.panel:has(.toolbar)');
    if (panel && options.persistentShell && (selectionMode ? !panel.querySelector('.sd-lending-selection-head') || Boolean(panel.querySelector('.entry:not(.sd-lending-selection-row)')) : Boolean(panel.querySelector('[data-sd-lend-selection="start"]')))) renderBulkSelection();
  });});
  navigationObserver.observe(root, { childList: true, subtree: true });decorateGroups();decorateNames();decoratePersonAction();
  const dispose = () => { closePersonMenu();window.clearTimeout(selectionPressTimer); abort.abort(); cancelAnimationFrame(personDateFrame); personDateResize.disconnect(); personDateTheme.disconnect(); cancelAnimationFrame(navigationFrame); navigationObserver.disconnect(); unsubscribe(); if (ownsEngine) void engine.dispose(); };
  if (!options.persistentShell) window.addEventListener('pagehide', dispose, { once: true });
  root.dataset.runtimeReady = 'true'; root.dataset.runtimeRenderer = 'native-html';
  return { dispose, update: sync, setWorkspaceDate:(date)=>{bridge.setDateRange({start:date,end:date});sync();}, resetTransient:()=>{closePersonMenu();window.clearTimeout(selectionPressTimer);suppressSelectionClick=false;const wasSelecting=selectionMode;selectionMode=false;selectedSourceIds.clear();if(root.querySelector('#f6layer .sheet'))bridge.closeSheet(true);closeHeaderPopover();if(wasSelecting)renderBulkSelection();} };
}

if (!document.documentElement.dataset.nativeShellPreview) void mountLendingRuntime().catch(error => {
  console.error('Lending initialization failed', error);
  const root = document.getElementById('final6'); if (!root) return;
  root.innerHTML = '<section class="l7-runtime-error"><h1>Lending could not start</h1><p>Refresh the local preview and try again.</p></section>';
});
