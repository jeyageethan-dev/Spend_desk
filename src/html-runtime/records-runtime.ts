import { attachSalarySplit, readSalarySplit, salaryPreview, enabled as salaryEnabled, salaryRows, attachSource, readSource, setSource, sourceFilter, bySource } from './salary-ui';
import { sourceOf, isInternalMovement, salaryLedger, fundingLabel } from '../lib/salaryLedger';
import { canUndoLocally, deleteTransactionsWithUndo } from './undo-delete';
import { hasChangedFields } from './final-native-polish';
import './records-refinements.css';
import { finishModalExit } from './interaction-motion';
import { commitRecordsM15, patchM15Rows } from './records-dom';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import type { Transaction } from '../types/finance';
import { getLocalDateString, getPresetRange } from '../lib/calculations';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, decorateCompletedNavigation, navigateCompletedPreview, navigateToAuthentication, openContextualTransactionAdd } from './cumulative-preview';
import { renderDashboardHeader, renderDashboardSidebar } from './shared-dashboard-header';
import { installContextualAddMenu, transactionAddItems } from './shared-contextual-add';
import { closeSharedHeaderPopovers, installSharedNativePrecision, openRecordsCalendar, openSharedAccountMenu, openSharedConfirmation, openSharedSignOutConfirmation, showSharedToast } from './shared-native-ui';

type SourceRow = [number, string, 'Cash' | 'Card', number, string, string, string, string, boolean?, string?];
type RecordsBridge = {
  root: HTMLElement;
  getRows(): SourceRow[];
  replaceRows(rows: SourceRow[], resolvePeriod?: (period: string) => [string, string] | undefined): void;
  getDateRange(): { start: string; end: string };
  setDateRange(range: { start: string; end: string }): void;
  getSelected(): number[];
  startSelection(id?: number): void;
  getDetail(): number | null;
  getEditing(): boolean;
  closeTransient(defer?:boolean): void;
  toast(message: string): void;
  setDevice(device: 'mobile' | 'tablet' | 'desktop'): void;
  setTheme(theme: 'light' | 'dark'): void;
};

const runtime = window as Window & {
  __spendDeskRecordsM15?: RecordsBridge;
  __m15Commit?: typeof commitRecordsM15;
  __m15List?: (html: string) => void;
};
const toSourceTime = (value?: string) => {
  if (!value) return "—";
  const [hour = '0', minute = '00'] = value.split(':');
  const raw = Number(hour), suffix = raw >= 12 ? 'PM' : 'AM', display = raw % 12 || 12;
  return `${String(display).padStart(2, '0')}:${minute} ${suffix}`;
};
const iconFor = (transaction: Transaction) => {
  if (transaction.type === 'cash_added') return 'cash';
  if (/bill|utilit|phone/i.test(`${transaction.category} ${transaction.notes}`)) return 'phone';
  if (/transport|travel|car/i.test(`${transaction.category} ${transaction.notes}`)) return 'car';
  if (/coffee|drink/i.test(`${transaction.category} ${transaction.notes}`)) return 'coffee';
  if (/shop|parcel/i.test(`${transaction.category} ${transaction.notes}`)) return 'parcel';
  return 'basket';
};
const fromSource = (row: SourceRow): Omit<Transaction, 'id' | 'createdAt'> => {
  const income = row[3] > 0;
  const [time = '10:42', suffix = 'AM'] = row[5].split(' ');
  const [hours = '10', minutes = '42'] = time.split(':');
  const hour = (Number(hours) % 12) + (suffix === 'PM' ? 12 : 0);
  return {
    date: row[4], time: `${String(hour).padStart(2, '0')}:${minutes}`,
    type: income ? 'cash_added' : row[2] === 'Card' ? 'card_expense' : 'cash_expense',
    amount: Math.abs(row[3]), paymentMethod: row[2], category: row[6], notes: row[1],
  };
};

export type RecordsRuntimeOptions = {
  engine?: SpendDeskApplicationEngine;
  persistentShell?: boolean;
  onContextualAdd?: (action: 'cash-in' | 'expense' | 'bank-sms') => void;
};
export type RecordsRuntimeHandle = { dispose(): void; update(): void; setWorkspaceDate(date:string):void; resetTransient(): void };

export async function mountRecordsRuntime(options: RecordsRuntimeOptions = {}): Promise<RecordsRuntimeHandle> {
  const bridge = runtime.__spendDeskRecordsM15;
  if (!bridge) throw new Error('Records bridge unavailable.');
  const root = bridge.root, engine = options.engine ?? new SpendDeskApplicationEngine('records');
  const ownsEngine = !options.engine;
  if (ownsEngine) await engine.initialize();
  const abort = new AbortController();
  const closeCommittedRecord=()=>{const sheet=root.querySelector<HTMLElement>('.app.open > .sheet');const close=()=>{bridge.closeTransient(Boolean(options.persistentShell));if(!options.persistentShell)sync();};if(sheet)finishModalExit(sheet,close);else close();};
  const closeMotionRoot = root as HTMLElement & { __sdRecordsCloseMotion?: typeof finishModalExit };
  if (options.persistentShell) closeMotionRoot.__sdRecordsCloseMotion = (sheet, complete) => {
    if(root.querySelector('.sd-native-confirm'))return;
    if(bridge.getEditing() && !root.closest('[data-sd-route-reset]') && hasChangedFields(sheet)) {
      openSharedConfirmation(root,{title:'Discard changes?',message:'Your edits will not be saved.',confirmLabel:'Discard',destructive:true,onConfirm:()=>finishModalExit(sheet,complete)});
    } else finishModalExit(sheet,complete);
  };
  let idByEngineId = new Map<string, number>();
  let engineIdBySourceId = new Map<number, string>();
  let nextSourceId = 1;
  let projectionSignature = '';let salaryFilter='All';
  runtime.__m15Commit = commitRecordsM15;
  runtime.__m15List = html => {
    const list = root.querySelector<HTMLElement>('.records');
    if (list) patchM15Rows(list, html);
  };

  // Seed fixture rows only when ?demo=1 is explicitly requested.
  if (new URLSearchParams(location.search).has('demo') && !engine.store.getState().workspace?.transactions.length && !engine.store.getState().sync.pendingTransactionWrites) {
    [...bridge.getRows()].reverse().forEach(row => engine.transactions.create(fromSource(row)));
  }

  const sourceIdFor = (transaction: Transaction) => {
    const previous = idByEngineId.get(transaction.id);
    if (previous) return previous;
    const id = nextSourceId++;
    idByEngineId.set(transaction.id, id);
    return id;
  };
  const sync = () => {
    const transactions = engine.store.getState().workspace?.transactions || [];
    const valid = new Set(transactions.map(transaction => transaction.id));
    idByEngineId = new Map([...idByEngineId].filter(([id]) => valid.has(id)));
    engineIdBySourceId = new Map();
    const salaryOn=salaryEnabled(engine),ledger=salaryOn?salaryLedger(transactions):null;
    const rows = (salaryOn?bySource(transactions,salaryFilter):transactions).map(transaction => {
      const id = sourceIdFor(transaction); engineIdBySourceId.set(id, transaction.id);
      const signed = transaction.type === 'cash_added' ? transaction.amount : -transaction.amount;
      return [id, transaction.notes.trim() || transaction.category, transaction.paymentMethod === 'Card' ? 'Card' : 'Cash', signed, transaction.date, toSourceTime(transaction.time), transaction.category, iconFor(transaction), isInternalMovement(transaction), ledger?fundingLabel(transaction,ledger):undefined] as SourceRow;
    });
    const stage = engine.workspace.isStageWorkspace();
    const signature = JSON.stringify([stage ? getLocalDateString() : null, rows]);
    if (signature !== projectionSignature) {
      bridge.replaceRows(rows, stage ? period => {
        const range = getPresetRange(period.toLowerCase());
        return range ? [range.startDate, range.endDate] : undefined;
      } : undefined);
      projectionSignature = signature;
    }
    const main=root.querySelector<HTMLElement>('.workspace-inner');if(main)sourceFilter(main,engine,salaryFilter,v=>{salaryFilter=v;sync();});
  };
  const setDevice = () => bridge.setDevice(innerWidth <= 620 ? 'mobile' : innerWidth < 900 ? 'tablet' : 'desktop');
  const setTheme = (preference = readThemePreference()) => {
    const resolved = resolveTheme(preference);
    bridge.setTheme(resolved);
  };
  const commitTheme = (preference: 'light' | 'dark' | 'system') => {
    applyThemePreference(preference); engine.settings.setAppearance(preference); setTheme(preference);
  };
  const stop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
  const decorateSelectionBar = () => {
    if (!options.persistentShell) return;
    const bar = root.querySelector<HTMLElement>('.main > .management');
    root.querySelector('[data-sd-record-select]')?.remove();
    if (!bar) return;
    bar.classList.add('sd-bulk-management');
    const deleteButton = bar.querySelector<HTMLButtonElement>('[data-bulkdelete]');
    if (!deleteButton || deleteButton.closest('.sd-bulk-actions')) return;
    const actions = document.createElement('div'); actions.className = 'sd-bulk-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'sd-bulk-cancel'; cancel.dataset.exit = '1'; cancel.textContent = 'Cancel';
    deleteButton.before(actions); actions.append(cancel, deleteButton);
  };
  if(options.persistentShell){
    const select=(event:Event)=>{if(event.type==='contextmenu'&&'pointerType' in event&&(event as PointerEvent).pointerType==='touch'){event.preventDefault();return;}const row=(event.target as HTMLElement).closest<HTMLElement>('.record[data-record]');if(!row||!root.contains(row)||row.inert)return;const id=Number(row.dataset.record);if(!Number.isFinite(id))return;stop(event);bridge.startSelection(id);};
    root.addEventListener('contextmenu',select,{capture:true,signal:abort.signal});
    root.addEventListener('keydown',event=>{if((event.shiftKey&&event.key==='Enter')||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))select(event);},{capture:true,signal:abort.signal});
  }
  const decorateHeader = () => {
    renderDashboardHeader(root, 'Transactions');
    renderDashboardSidebar(root, 'Transactions');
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
  // The shared mobile shell uses a real button with data-pop="add" while the
  // approved M15 reference uses a .tab. Resolve both at click time so a
  // source re-render cannot leave the centre Add control unbound.
  installContextualAddMenu({
    root,
    trigger: () => root.querySelector<HTMLElement>('[data-pop="add"]')
      || [...root.querySelectorAll<HTMLElement>('.tab')].find(tab => tab.textContent?.trim().toLowerCase() === 'add')
      || null,
    items: transactionAddItems,
    onAction: action => {
      const next = action as 'cash-in' | 'expense' | 'bank-sms';
      if (options.onContextualAdd) options.onContextualAdd(next);
      else openContextualTransactionAdd(next);
    },
  });
  document.body.dataset.recordsLive = 'true';
  installSharedNativePrecision(root);
  setDevice(); setTheme(); sync(); decorateCompletedNavigation(root); decorateHeader();

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (!root.contains(target)) {
      if (!target.closest('#native-shell')) closeHeaderPopover();
      return;
    }
    const customDate = target.closest<HTMLElement>('.datebar');
    if (target.closest('[data-pop="calendar"],.datebar') || (options.persistentShell && target.closest('[data-tool="calendar"]'))) {
      stop(event); const range = bridge.getDateRange();
      openRecordsCalendar(root, { ...range, placement: customDate ? 'dropdown' : 'center', anchor: customDate, onApply: bridge.setDateRange });
      return;
    }
    if (target.closest('[data-pop="sync"]')) { stop(event); closeHeaderPopover(); notify('Local workspace · external sync disabled', false); return; }
    if (target.closest('[data-pop="account"]')) { stop(event); openAccountPopover(); return; }
    const navTarget = target.closest<HTMLElement>('[data-page],.nav,.tab');
    const route = completedPageFor(target);
    if (navTarget) { stop(event); if (route) navigateCompletedPreview(route); return; }
    const button = target.closest<HTMLButtonElement>('button');
    if (!button) return;
    const data = button.dataset;
    if(options.persistentShell && data.back!==undefined && bridge.getEditing() && event.isTrusted){
      const sheet=button.closest<HTMLElement>('.sheet');
      if(sheet&&hasChangedFields(sheet)){stop(event);openSharedConfirmation(root,{title:'Discard changes?',message:'Your edits will not be saved.',confirmLabel:'Discard',destructive:true,onConfirm:()=>{if(button.isConnected)button.click();}});return;}
    }

    if (options.persistentShell && data.sdRecordSelect === 'true') { stop(event); bridge.startSelection(); return; }
    if (options.persistentShell && (data.singledelete !== undefined || data.bulkdelete !== undefined)) {
      stop(event);
      const detail = bridge.getDetail();
      const sourceIds = data.singledelete !== undefined && detail !== null ? [detail] : bridge.getSelected();
      const ids = [...new Set(sourceIds.map(id => engineIdBySourceId.get(id)).filter((id): id is string => Boolean(id)))];
      if (!ids.length) return;
      openSharedConfirmation(root, {
        title: ids.length === 1 ? 'Delete transaction?' : `Delete ${ids.length} transactions?`,
        identity: ids.length === 1 ? (() => {const item = engine.store.getState().workspace?.transactions.find(t=>t.id===ids[0]); return item ? `${item.notes.trim() || item.category} · Rs ${item.amount.toLocaleString('en-LK')}` : undefined;})() : undefined,
        message: canUndoLocally(engine)?'You can undo this briefly after deletion.':'This cannot be undone.', confirmLabel: 'Delete', destructive: true,
        onConfirm: () => {
          try { deleteTransactionsWithUndo(engine,root,ids); closeCommittedRecord();  }
          catch (error) { notify(error instanceof Error ? error.message : 'Delete failed', false); }
        },
      });
      return;
    }
    if (data.confirmdelete !== undefined) {
      stop(event);
      const sourceIds = bridge.getDetail() !== null ? [bridge.getDetail()!] : bridge.getSelected();
      const ids = sourceIds.map(id => engineIdBySourceId.get(id)).filter((id): id is string => Boolean(id));
      try {if (ids.length) deleteTransactionsWithUndo(engine,root,ids);
      closeCommittedRecord();}catch(e){notify(e instanceof Error?e.message:'Delete failed',false);} 
      return;
    }
    if(data.edit!==undefined){const sid=bridge.getDetail(),r=salaryRows(engine).find(t=>sid!==null&&t.id===engineIdBySourceId.get(sid));if(r?.salaryMovement&&r.salaryMovement!=='external'){stop(event);notify('Manage this movement from its original action.',false);return;}}
    if (data.save !== undefined && bridge.getEditing()) {
      stop(event);
      const sourceId = bridge.getDetail(), id = sourceId === null ? undefined : engineIdBySourceId.get(sourceId);
      const current = id ? engine.store.getState().workspace?.transactions.find(transaction => transaction.id === id) : undefined;
      const name = root.querySelector<HTMLInputElement>('#m15name')?.value.trim() || '';
      const amount = Number(root.querySelector<HTMLInputElement>('#m15amount')?.value);
      const payment = root.querySelector<HTMLSelectElement>('#m15pay')?.value === 'Card' ? 'Card' : 'Cash';
      const category = root.querySelector<HTMLSelectElement>('#m15cat')?.value || '';
      if (!current || !name || !category || !Number.isFinite(amount) || amount <= 0) {
        const error = root.querySelector<HTMLElement>('.sheet .error');
        if (error) error.textContent = 'Enter a valid name, amount and category.';
        return;
      }
      try {engine.transactions.update(current.id, {
        date: current.date, time: current.time,
        type: current.type === 'cash_added' ? 'cash_added' : payment === 'Card' ? 'card_expense' : 'cash_expense',
        amount, paymentMethod: payment, category, notes: name,
        receiptImage: current.receiptImage, receiptMetadata: current.receiptMetadata,
        ...(salaryPreview(engine)?{salarySource:current.type==='cash_added'?(readSource(root)==='Salary'?'Salary' as const:undefined):salaryEnabled(engine)?readSource(root):undefined,salaryCashAmount:current.type==='cash_added'?readSalarySplit(root):undefined,salaryMovement:current.salaryMovement==='external'&&payment==='Cash'?'external' as const:undefined}:{}),
      });
      closeCommittedRecord(); notify(engine.workspace.isStageWorkspace()?'Changes saved on device':'Transaction updated');}catch(e){notify((e as Error).message,false);}
      return;
    }
    if (data.reset !== undefined) {
      // Never allow a reference-preview reset to overwrite the local engine.
      stop(event); bridge.closeTransient(); sync(); return;
    }
    if (data.theme) {
      const preference = data.theme === 'dark' ? 'dark' : 'light';
      commitTheme(preference);
    }
  }, { capture: true, signal: abort.signal });

  document.addEventListener('keydown', (event) => {
    if (options.persistentShell && !root.closest('.ns-route.is-active')) return;
    if (event.key === 'Escape' && root.querySelector('.sd-native-header-pop')) { stop(event); closeHeaderPopover(); return; }
    if ((event.key === 'Enter' || event.key === ' ') && (event.target as HTMLElement).matches('[data-pop="sync"],[data-pop="account"]')) {
      stop(event);
      if ((event.target as HTMLElement).matches('[data-pop="sync"]')) notify('Local workspace · external sync disabled', false); else openAccountPopover();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const route = completedPageFor(event.target as Element);
    if (!route) return;
    stop(event); navigateCompletedPreview(route);
  }, { capture: true, signal: abort.signal });

  let resizeTimer: number | undefined;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { setDevice(); setTheme(); }, 100);
  }, { signal: abort.signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (readThemePreference() === 'system') setTheme('system');
  }, { signal: abort.signal });
  // Source keyed renders now commit through the Vite pre-paint shell boundary.
  // This observer keeps only non-visual navigation binding current; it must not
  // rewrite shared chrome after a render.
  const decorateSalaryDetail=()=>{if(!salaryPreview(engine))return;const sheet=root.querySelector<HTMLElement>('.sheet');const sid=bridge.getDetail();if(!sheet||sid===null)return;const record=salaryRows(engine).find(t=>t.id===engineIdBySourceId.get(sid));if(!record)return;
    if(bridge.getEditing()) {const pay=sheet.querySelector<HTMLSelectElement>('#m15pay');if(!pay||sheet.querySelector('.sd-salary-source'))return;if(record.type==='cash_added'||salaryEnabled(engine)){const row=attachSource(sheet,pay.closest('.field')!,record.type==='cash_added'?'Add to':'Spend from',record.salarySource||'General');const update=()=>{row.hidden=record.type!=='cash_added'&&record.salaryMovement==='external';};pay.addEventListener('change',update);update();if(record.type==='cash_added'){const amount=sheet.querySelector<HTMLInputElement>('#m15amount');if(amount)attachSalarySplit(sheet,amount,record);}}const cat=sheet.querySelector<HTMLSelectElement>('#m15cat');if(record.type==='cash_added'&&cat){const names=(engine.store.getState().workspace?.categories||[]).filter(c=>c.type==='Income'&&c.id!=='cat-salary').map(c=>c.name);const current=record.category;cat.replaceChildren(...[...new Set([current,...names])].map(n=>new Option(n,n,false,n===current)));}if(record.type==='cash_added'&&cat&&!cat.dataset.salaryBound){cat.dataset.salaryBound='true';cat.addEventListener('change',()=>setSource(sheet,cat.value.trim().toLowerCase()==='salary'?'Salary':'General'));}}
    else if(salaryEnabled(engine)&&!sheet.querySelector('.sd-salary-detail-label')){const facts=sheet.querySelector('.facts');if(facts){const line=document.createElement('div');line.className='fact sd-salary-detail-label';const label=document.createElement('span');label.className='label';label.textContent='Source';const val=document.createElement('strong');val.textContent=sourceOf(record);line.append(label,val);facts.append(line);const f=salaryLedger(salaryRows(engine)).funding.get(record.id);const add=(name:string,value:number)=>{if(!value)return;const row=document.createElement('div');row.className='fact sd-salary-detail-label';const label=document.createElement('span');label.className='label';label.textContent=name;const amount=document.createElement('strong');amount.textContent='LKR '+value.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});row.append(label,amount);facts.append(row);};if(f&&sourceOf(record)==='General'&&f.salary){add('Other General funds',f.general);add('Salary funds',f.salary);}if(f&&record.salaryMovement!=='external')add('Out of Wallet',f.outside);}}
  };
  let navigationFrame=0;
  const navigationObserver=new MutationObserver(()=>{if(options.persistentShell&&!root.closest('.ns-route.is-active'))return;if(navigationFrame)return;navigationFrame=requestAnimationFrame(()=>{navigationFrame=0;decorateCompletedNavigation(root);decorateSelectionBar();decorateSalaryDetail();const main=root.querySelector<HTMLElement>('.workspace-inner');if(main)sourceFilter(main,engine,salaryFilter,v=>{if(salaryFilter!==v){salaryFilter=v;sync();}});});});navigationObserver.observe(root,{childList:true,subtree:true});decorateSelectionBar();
  const dispose=()=>{abort.abort();delete closeMotionRoot.__sdRecordsCloseMotion;navigationObserver.disconnect();cancelAnimationFrame(navigationFrame);if(ownsEngine)void engine.dispose();};
  if(!options.persistentShell)window.addEventListener('pagehide',dispose,{once:true});root.dataset.runtimeReady='true';root.dataset.runtimeRenderer='native-html';
  return {dispose,update:sync,setWorkspaceDate:(date)=>{bridge.setDateRange({start:date,end:date});sync();},resetTransient:()=>{if(bridge.getDetail()!==null||bridge.getSelected().length||root.querySelector('.app.open,.management,.modal'))bridge.closeTransient();closeHeaderPopover();}};
}

if(!document.documentElement.dataset.nativeShellPreview)void mountRecordsRuntime().catch(error => {
  console.error('Records initialization failed', error);
  const root = document.getElementById('m15'); if (!root) return;
  root.dataset.runtimeError = 'true';
  root.insertAdjacentHTML('beforeend', '<div class="records-runtime-error" role="alert"><section><h2>Records unavailable</h2><p>Local data could not be prepared. Reload to try again.</p></section></div>');
});
