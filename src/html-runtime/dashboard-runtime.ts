import { workspaceDate } from './selected-workspace-date';
import { confirmStageAction } from './stage-confirmation';
import { attachSalarySplit, readSalarySplit, salaryPreview, enabled as salaryEnabled, salaryRows, salaryIcon, attachSource, setSource, readSource, projectSalaryWallet, sourceFilter, bySource, incomeCategories, categoryIsSalary } from './salary-ui';
import { sourceOf, salaryLedger, fundingLabel, isInternalMovement } from '../lib/salaryLedger';
import { calculateSummary } from '../lib/calculations';
import { canUndoLocally, deleteTransactionsWithUndo } from './undo-delete';
import { hasChangedFields } from './final-native-polish';
import './dashboard-refinements.css';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import { getLocalDateString } from '../lib/calculations';
import type { Transaction } from '../types/finance';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, decorateCompletedNavigation, navigateCompletedPreview, navigateToAuthentication } from './cumulative-preview';
import { commitDashboard, patchRecords } from './dashboard-dom';
import { FinancialMotion, animate, motion } from './motion';
import { finishModalExit } from './interaction-motion';
import { installContextualAddMenu, transactionAddItems } from './shared-contextual-add';
import { openRecordsCalendar, openSharedAccountMenu, openSharedConfirmation, openSharedSignOutConfirmation, showSharedToast } from './shared-native-ui';
import { renderDashboardHeader, renderDashboardSidebar } from './shared-dashboard-header';

type Filters = { payment: 'All'|'Cash'|'Card'; kind: 'All'|'Income'|'Expense'; range: [string,string]|null };
type Row = [string,'Cash'|'Card',number,string,string,string?,string?,string?,boolean?];
interface Bridge {
  root: HTMLElement; getRecords(): Row[]; replaceRecords(rows: Row[]): void;
  setProjection(rows:Row[],budget:number,meta:{today:string;monthLabel:string;daysLeft:string}):void;
  getBudget(): number; setBudget(value: number): void; getFilters(): Filters; setFilters(filters: Partial<Filters>): void;
  setRuntimeMeta(meta: { today: string; monthLabel: string; daysLeft: string }): void;
  setDevice(device: string): void; openDialog(name: string): void; closeDialog(): void;
  enhanceRecords(): void; toggleRecordSelection?(row: HTMLElement): void; refreshRecordSelection?(): void; icon(name: string): string; calendar(): string; setCalendar(year: number, month: number, dates: string[]): void;
}
type RuntimeWindow = Window & { __sdCommit?: typeof commitDashboard; __sdList?: (html: string) => void };
const runtime = window as RuntimeWindow;
const esc = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]!));
const money = (value: number, decimals = false) => 'Rs ' + value.toLocaleString('en-LK', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: 2 });
const prettyDate = (date: string) => window.__sdFormatDate?window.__sdFormatDate(date):new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
const iconFor = (t: Transaction) => t.type === 'cash_added' ? 'In' : /transport|travel/i.test(t.category) ? 'Car' : /bill|utilit/i.test(t.category) ? 'Phone' : /food|grocer|shop/i.test(t.category) ? 'Bag' : 'Out';
const focusable = 'button:not([disabled]),input:not([hidden]):not([disabled]),select:not([hidden]),[tabindex="0"]';

export type DashboardRuntimeOptions = { engine?: SpendDeskApplicationEngine; persistentShell?: boolean };
export type DashboardRuntimeHandle = { dispose(): void; update(): void; setWorkspaceDate(date:string):void; openAddAction(action: 'cash-in' | 'expense' | 'bank-sms'): void };

export async function mountDashboardRuntime(options: DashboardRuntimeOptions = {}): Promise<DashboardRuntimeHandle> {
  const bridge = (window as unknown as {__spendDeskDashboardV5: Bridge}).__spendDeskDashboardV5;
  if (!bridge) throw new Error('Dashboard bridge unavailable.');
  const root = bridge.root, engine = options.engine ?? new SpendDeskApplicationEngine('dashboard');
  const ownsEngine = !options.engine;
  if (ownsEngine) await engine.initialize();
  // Keep the original approved Dashboard fixture as the first local budget
  // default. It is captured before the runtime starts projecting engine state.
  const approvedDefaultBudget = bridge.getBudget();
  const comparison = new URLSearchParams(location.search).has('preview');
  // Comparison mode deliberately leaves the approved source renderer alone.
  // It is a visual baseline, never a second data projection or alternative UI.
  if (comparison) {
    root.dataset.runtimeReady = 'comparison';
    root.dataset.runtimeRenderer = 'approved-source-baseline';
    return { dispose() {}, update() {}, setWorkspaceDate() {}, openAddAction() {} };
  }
  const abort = new AbortController(), numbers = new FinancialMotion();
  let salaryFilter = 'All';
  let editing: string|null = null, submitting = false, closing = false;
  let receipt = '', receiptMeta: Transaction['receiptMetadata'], photoRevision = 0, photoLoading = false;
  let trigger: HTMLElement|null = null, lastModal: HTMLElement|null = null;
  let telegramPopover: HTMLElement|null = null;
  let calendar: HTMLElement|null = null, calendarTrigger: HTMLElement|null = null, calendarForm = false;
  let calendarDate = getLocalDateString(), calendarEnd = calendarDate, month = new Date(), picking = false;
  let chipsRevision = 0, observedScope = engine.workspace.getScope();
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s);
  const listen = (name: string, handler: EventListener, capture = false) => document.addEventListener(name, handler, {signal:abort.signal,capture});
  const stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const type = () => $('.c1x-seg .selected')?.dataset.dialog === 'Cash In' ? 'Cash In' : 'Expense';
  const openAccountPopover = () => openSharedAccountMenu(root, action => {
    if (action === 'settings') { navigateCompletedPreview('settings'); return; }
    if (action === 'theme') { setTheme(resolveTheme(readThemePreference()) === 'dark' ? 'light' : 'dark'); sync(); return; }
    if (action === 'signout') { openSharedSignOutConfirmation(root, navigateToAuthentication); return; }
    notify('Google Sheets is not connected in this isolated preview', false);
  });
  const resetReceipt = () => { photoRevision++; receipt = ''; receiptMeta = undefined; photoLoading = false; };
  const fieldError = (selector: string, message: string) => {
    const input = $<HTMLInputElement>(selector); if (!input) return;
    const id = input.id + '-error'; let text = $<HTMLElement>('#' + id);
    if (!text) { text = document.createElement('div'); text.id = id; text.className = 'sd5-field-error'; input.parentElement!.after(text); }
    text.textContent = message; input.setAttribute('aria-invalid', String(Boolean(message))); input.setAttribute('aria-describedby', id);
    if (message && !input.hidden) { input.focus({preventScroll:true}); input.scrollIntoView({block:'nearest'}); }
  };
  const formError = (message: string) => { const n = $('#sd5error'); if (n) { n.textContent = message; n.setAttribute('role','alert'); } };

  // Seed demo fixture data only when ?demo=1 is explicitly requested. Normal
  // runtime starts data-driven with zero transactions and no preset budget.
  const initialWorkspace = engine.store.getState().workspace;
  const demoSeed = new URLSearchParams(location.search).has('demo');
  const budgetSeedKey = `spenddesk:task-9c:dashboard-budget-seeded:${engine.workspace.getScope()}`;
  if (demoSeed && !initialWorkspace?.transactions.length && !engine.store.getState().sync.pendingTransactionWrites) {
    [...bridge.getRecords()].reverse().forEach(row => engine.transactions.create({date:row[3],time:'10:42',type:row[2]>0?'cash_added':row[1]==='Card'?'card_expense':'cash_expense',amount:Math.abs(row[2]),paymentMethod:row[1],category:({Groceries:'Food','Mobile bill':'Bills',Transport:'Transport','Online shopping':'Shopping','Cash received':'Cash Added'}[row[0]]||'Other'),notes:row[0]}));
  }
  if (demoSeed && initialWorkspace && !localStorage.getItem(budgetSeedKey)) {
    if (initialWorkspace.budget.monthlyBudget <= 0 && approvedDefaultBudget > 0) {
      engine.settings.updateBudget({ ...initialWorkspace.budget, monthlyBudget: approvedDefaultBudget });
    }
    localStorage.setItem(budgetSeedKey, '1');
  }
  document.body.dataset.dashboardLive = 'true'; runtime.__sdCommit = commitDashboard;
  runtime.__sdList = html => { const list = $('#sd5list'); if (list) patchRecords(list,html); queueMicrotask(enhance); };
  const setViewport = () => { bridge.setDevice(innerWidth<=620?'mobile':innerWidth<900?'tablet':'desktop'); };
  setViewport();
  // Dashboard has no source-preview sidebar. Apply the one shared shell after
  // each source device render so desktop and tablet match every other page.
  const decorateShell = () => {
    renderDashboardHeader(root, 'Dashboard');
    renderDashboardSidebar(root, 'Dashboard');
  };
  decorateShell();

  const projectionDate = () => {
    const selected = workspaceDate();
    if (selected) return selected;
    if (engine.workspace.isStageWorkspace()) return getLocalDateString();

    // Keep the approved local fixture anchored to its stored transaction dates.
    const dates = (engine.store.getState().workspace?.transactions || [])
      .map(transaction => transaction.date)
      .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date));
    return dates.sort().at(-1) || getLocalDateString();
  };
  const projectionMeta = (today: string) => {
    const now = new Date(today+'T12:00:00');
    const days = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate()-now.getDate();
    return { today, monthLabel: now.toLocaleDateString('en-GB',{month:'long',year:'numeric'}), daysLeft: `${days} days left` };
  };

  function projectTelegramStatus(){
    const state=engine.store.getState().integrations.telegram;
    const label=state==='connected'?'Connected':state==='disconnected'?'Not connected':'Checking…';
    const telegram=$<HTMLElement>('.telegram .row:last-child');
    if(telegram&&telegram.textContent?.trim()!==label){telegram.innerHTML='<span class="dot" style="background:'+(state==='connected'?'var(--sd-income,#326B56)':'var(--muted)')+'"></span>'+label;}
    const pop=telegramPopover?.querySelector('.sd5-telegram-status span:last-child');if(pop&&pop.textContent!==label)pop.textContent=label;
  }
  function projectFinancials() {
    const state = engine.store.getState(), workspace = state.workspace; if (!workspace) return;
    const today=projectionDate(), daily=engine.workspace.isStageWorkspace()||!!workspaceDate(), history=workspace.transactions.filter(t=>!daily||t.date<=today), period=daily?history.filter(t=>t.date===today):history, allSummary=calculateSummary(history,history), salaryOn=salaryEnabled(engine), summary=calculateSummary(history,salaryOn?bySource(period,salaryFilter):period);
    // General is a daily drawer; Salary is cumulative. Replaying the complete
    // history for both made old General cash leak into every selected day.
    const walletBalance=salaryOn?salaryLedger(history,{generalDay:today}).total:calculateSummary(period,period).currentCashBalance;
    const monthly = engine.transactions.summary({type:'custom',startDate:today.slice(0,7)+'-01',endDate:today});
    const now = new Date(today+'T12:00:00'), days = new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate();
    const budget = workspace.budget.monthlyBudget, remaining = budget-monthly.totalSpend;
    const wallet = $('.wallet .amount'); if (wallet) numbers.set('wallet',wallet,walletBalance,n=>money(n,true));
    projectSalaryWallet(root,engine,sync,notify);
    const filterHost=$('.records-enhanced');if(filterHost)sourceFilter(filterHost,engine,salaryFilter,v=>{salaryFilter=v;sync();});
    [summary.cashAdded,summary.cashSpent,summary.cardSpend,summary.totalSpend].forEach((value,i)=>{ const n=root.querySelectorAll<HTMLElement>('.metrics .value')[i]; if(n)numbers.set('metric'+i,n,value,money,600); });
    // The source owns both budget states: its original compact "not set" state
    // and its complete End-Money & Runway layout.  Do not manufacture a third
    // layout here; that was the visual regression introduced in 9C.3.1.
    const panel = $('[data-dialog="Monthly budget"]')?.closest('.panel');
    if(panel && panel.querySelector('.healthgrid')){
      const values=panel.querySelectorAll<HTMLElement>('.healthgrid .value');
      if(budget>0){numbers.set('remaining',values[0],remaining,money);numbers.set('runway',values[1],Math.max(0,remaining)/Math.max(1,days),money);} else values.forEach(n=>{n.textContent='—';n.removeAttribute('data-authoritative-value');});
      panel.querySelector<HTMLElement>('.progress>div')!.style.width=`${budget>0?Math.max(0,Math.min(100,monthly.totalSpend/budget*100)):0}%`;
      const footer=panel.querySelectorAll<HTMLElement>(':scope > .row.tiny:last-child span');footer[0].textContent=money(monthly.totalSpend)+' spent';footer[1].textContent=budget>0?'of '+money(budget):'Budget not set';
      const period=panel.querySelectorAll<HTMLElement>(':scope > .row.tiny:nth-child(2) span');period[0].textContent=now.toLocaleDateString('en-GB',{month:'long',year:'numeric'});period[1].textContent=`${days} days left`;
      panel.querySelector<HTMLElement>('[data-dialog]')!.textContent=budget>0?'Edit budget':'Set budget';
    }
    projectTelegramStatus();
    const syncLabel=$('.header [data-pop="sync"] .dateword:last-of-type');if(syncLabel)syncLabel.textContent=state.sync.phase==='queued'?'Saved locally':'Local';
    const date=$('.header [data-pop="calendar"] .dateword');if(date)date.textContent=(workspaceDate()?'':'Today, ')+prettyDate(today).replace(/ \d{4}$/,'');
  }
  function removeSourceDemoRows(){
    // The immutable source starts with visual sample rows. Once the engine
    // hydrates, only rows with a stable engine identity may remain. This is a
    // targeted cleanup, not a Records-card rebuild.
    root.querySelectorAll<HTMLElement>('#sd5list > .transaction[data-engine-id=""]').forEach(row => row.remove());
  }
  function sync(){const state=engine.store.getState();if(!state.workspace)return;
    const salaryOn=salaryEnabled(engine),ledger=salaryOn?salaryLedger(state.workspace.transactions):null;
    bridge.setProjection((salaryOn?bySource(state.workspace.transactions,salaryFilter):state.workspace.transactions).map(t=>[(t.notes.trim()||t.category),t.paymentMethod==='Card'?'Card':'Cash',t.type==='cash_added'?t.amount:-t.amount,t.date,iconFor(t),t.id,t.time,ledger?fundingLabel(t,ledger):'',isInternalMovement(t)]),state.workspace.budget.monthlyBudget,projectionMeta(projectionDate()));$('.app')?.classList.toggle('dark',resolveTheme(readThemePreference())==='dark');removeSourceDemoRows();projectFinancials();enhance();
  }

  async function chips(){const panel=$('.records-enhanced');if(!panel)return;
    panel.querySelectorAll('[data-act="reset"],[data-act="cleardate"]').forEach(n=>n.closest('.row.tiny')?.remove());
    const f=bridge.getFilters(),items:Array<[keyof Filters,string]>=[];
    if(f.payment!=='All')items.push(['payment',f.payment]);if(f.kind!=='All')items.push(['kind',f.kind]);if(f.range)items.push(['range',prettyDate(f.range[0])+(f.range[0]===f.range[1]?'':' – '+prettyDate(f.range[1]))]);
    let host=panel.querySelector<HTMLElement>('.sd5-filter-chips');const signature=JSON.stringify(items);
    if(host?.dataset.signature===signature||(!host&&!items.length))return;const revision=++chipsRevision;
    if(!host){host=document.createElement('div');host.className='sd5-filter-chips';panel.querySelector('.filters')!.after(host);}host.dataset.signature=signature;
    const keys=new Set(items.map(x=>x[0]));
    await Promise.all([...host.querySelectorAll<HTMLElement>('[data-filter-key]')].filter(n=>!keys.has(n.dataset.filterKey as keyof Filters)).map(async n=>{await animate(n,[{opacity:1,maxWidth:n.offsetWidth+'px'},{opacity:0,maxWidth:'0px',padding:'0px'}],200);n.remove();}));
    if(revision!==chipsRevision)return;
    if(!items.length){await animate(host,[{height:host.offsetHeight+'px',marginTop:'7px',marginBottom:'10px'},{height:'0px',marginTop:'0px',marginBottom:'0px',opacity:0}],260);if(revision===chipsRevision)host.remove();return;}
    host.querySelector('.sd5-clear-filters')?.remove();
    for(const[key,label]of items){let b=host.querySelector<HTMLElement>(`[data-filter-key="${key}"]`);if(!b){b=document.createElement('button');b.className='sd5-filter-chip';b.dataset.filterKey=key;host.append(b);void animate(b,[{opacity:0},{opacity:1}],160);}b.innerHTML=esc(label)+' <span aria-hidden="true">×</span>';b.setAttribute('aria-label','Remove '+label+' filter');}
    host.insertAdjacentHTML('beforeend','<button class="sd5-clear-filters" data-clear-filters>Clear all</button>');
  }
  function renderReceipt(){const host=$('.c1x-receipt');if(!host)return;
    host.innerHTML=receipt?`<div class="sd5-receipt-row"><button type="button" class="sd5-receipt-preview" data-preview-receipt><img src="${receipt}" alt="Receipt thumbnail"><span class="copy"><b>Receipt attached</b><small>Ready to save</small></span></button><button class="sd5-receipt-remove" data-remove-receipt aria-label="Remove receipt">×</button></div><input id="sd5receipt" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>`:`<label class="sd5-receipt-row"><span class="sd5-receipt-select">${bridge.icon('Google Sheets')}<span>${photoLoading?'Reading receipt…':'Attach receipt / bill photo'}</span></span><input id="sd5receipt" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>`;
    void animate(host,[{opacity:.4},{opacity:1}],240);
  }
  function amountState(){const input=$<HTMLInputElement>('#sd5amount');if(!input)return;const positive=Number(input.value)>0,clear=$('.sd5-clear-amount');clear?.classList.toggle('visible',positive);clear?.setAttribute('tabindex',positive?'0':'-1');const tone=type()==='Cash In'?'var(--sd-income,#286C58)':$<HTMLSelectElement>('#sd5payment')?.value==='Card'?'var(--sd-digital,#456681)':'var(--sd-expense,#A04B45)';input.style.setProperty('color',positive?tone:'var(--muted)','important');input.style.setProperty('-webkit-text-fill-color',positive?tone:'var(--muted)','important');
    const wrap=input.parentElement!,measure=wrap.querySelector<HTMLElement>('.sd5-amount-measure');if(measure){measure.textContent=input.value||'0.00';wrap.style.removeProperty('--sd5-amount-size');const reserve=88,maxWidth=Math.max(88,wrap.clientWidth-reserve);let width=measure.getBoundingClientRect().width;if(width>maxWidth){wrap.style.setProperty('--sd5-amount-size',`${Math.max(24,38*maxWidth/width)}px`);width=measure.getBoundingClientRect().width;}wrap.style.setProperty('--amount-half',width/2+'px');}if(positive)fieldError('#sd5amount','');input.dispatchEvent(new Event('salary-amount-change',{bubbles:true}));
  }
  let carryPrompted = '';
  async function offerDailyCarry() {
    if (!engine.workspace.isStageDraft() || activeModal() || document.querySelector('dialog[open]')) return;
    const day=getLocalDateString(), scope=engine.workspace.getScope(), key=scope+':'+day;
    if (workspaceDate() && workspaceDate()!==day || carryPrompted===key) return;
    const offer=engine.transactions.offerCarryForward(day);
    if(!offer) return;
    carryPrompted=key;
    const ok=await confirmStageAction({title:'Continue yesterday’s balance?',message:money(offer.amount,true)+' remaining from '+offer.fromLabel+'. Continue this balance into today?',confirmLabel:'Continue',cancelLabel:'Not now'});
    if(!ok || scope!==engine.workspace.getScope() || day!==getLocalDateString())return;
    try{if(engine.transactions.acceptCarryForward(day)){sync();notify('Yesterday balance continued');}}catch(e){notify((e as Error).message,false);}
  }
  function enhanceForm(){const form=$('.c1x-sheet');if(!form||form.dataset.enhanced)return;form.dataset.enhanced='true';
    form.querySelectorAll<HTMLElement>('.c1x-seg button').forEach(b=>{b.innerHTML=`<span class="c1x-type-icon ${b.dataset.dialog==='Cash In'?'in':'out'}">${bridge.icon(b.dataset.dialog==='Cash In'?'In':'Out')}</span>`+b.dataset.dialog;b.setAttribute('aria-pressed',String(b.classList.contains('selected')));});
    const amount=$<HTMLInputElement>('#sd5amount')!;amount.insertAdjacentHTML('beforebegin','<div class="sd5-amount-wrap"></div>');const wrap=amount.previousElementSibling!;wrap.append(amount);wrap.insertAdjacentHTML('beforeend','<span class="sd5-amount-measure" aria-hidden="true">0.00</span><button class="sd5-clear-amount" type="button" data-clear-amount aria-label="Clear amount" tabindex="-1">×</button>');amount.setAttribute('aria-label','Amount in LKR');
    form.querySelectorAll('p').forEach(node=>{if(node.textContent?.trim()==='Topping up physical wallet. This adds directly to Current Cash Balance.')node.remove();});
    const notes=$<HTMLInputElement>('#sd5desc')!;notes.previousElementSibling?.setAttribute('for','sd5desc');
    const cats=$('.c1x-cats');if(cats)cats.innerHTML=(engine.store.getState().workspace?.categories||[]).filter(cat=>!salaryPreview(engine)||!incomeCategories([cat]).length).map((cat,i)=>`<button type="button" class="c1x-cat ${i===0?'selected':''}" aria-pressed="${i===0}" data-category="${esc(cat.name)}">${esc(cat.name)}</button>`).join('');
    const pay=$<HTMLSelectElement>('#sd5payment')!;pay.hidden=true;pay.insertAdjacentHTML('afterend','<div class="sd5-pay-seg" role="group" aria-label="Payment mode">'+['Cash','Card'].map(p=>`<button type="button" data-pay="${p}" aria-pressed="${p==='Cash'}" class="${p==='Cash'?'selected':''}">${p}</button>`).join('')+'</div>');
    if(salaryPreview(engine)){
      const income=type()==='Cash In';const rec=editing?salaryRows(engine).find(t=>t.id===editing):undefined;
      const mode=form.querySelector<HTMLElement>('.sd5-pay-seg')!;mode.classList.add('sd-salary-payment');mode.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.innerHTML=salaryIcon(b.dataset.pay!)+b.dataset.pay);
      if(income){const options=incomeCategories(engine.store.getState().workspace?.categories||[]);if(options.length){const field=document.createElement('div');field.className='sd-income-categories';const label=document.createElement('p');label.className='c1x-label';label.textContent='Select category';const grid=document.createElement('div');grid.className='c1x-cats';for(const cat of options){const b=document.createElement('button');b.type='button';b.className='c1x-cat';b.dataset.category=categoryIsSalary(cat)?'Salary':cat.name;b.textContent=cat.name;const selected=rec?.category===b.dataset.category;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));grid.append(b);}field.append(label,grid);form.querySelector('.c1x-field')?.before(field);}mode.closest<HTMLElement>('.c1x-setting')!.hidden=true;}

      if(income||salaryEnabled(engine))attachSource(form,mode.closest('.c1x-setting')!,income?'Add to':'Spend from',rec?.salarySource||'General');if(income)attachSalarySplit(form,amount,rec);
      if(!income&&salaryEnabled(engine)){const sr=form.querySelector<HTMLElement>('.sd-salary-source');if(sr)sr.hidden=rec?.salaryMovement==='external';}
    }
    const date=form.querySelector<HTMLInputElement>('input[type=date]')!;if (!editing) {
      const selected = workspaceDate();
      if (selected || engine.workspace.isStageWorkspace()) date.value = selected || getLocalDateString();
    }
    if(!editing && type()==='Cash In' && engine.workspace.isStageDraft()){
      const carry=document.createElement('div');carry.className='sd5-carry-highlight';carry.hidden=true;
      carry.innerHTML='<span class="sd5-carry-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6"/></svg></span><strong data-carry-amount></strong><span class="sd5-carry-label">Yesterday’s balance</span><button type="button" data-continue-balance>Continue</button>';
      const action=carry.querySelector<HTMLButtonElement>('button')!,value=carry.querySelector<HTMLElement>('[data-carry-amount]')!,scope=engine.workspace.getScope();let saving=false;
      const refreshCarry=()=>{const offer=engine.transactions.offerCarryForward(date.value);carry.hidden=!offer||type()!=='Cash In'||scope!==engine.workspace.getScope();value.textContent=offer?money(offer.amount,true):'';action.disabled=saving||carry.hidden;};
      action.onclick=()=>{if(saving||scope!==engine.workspace.getScope()||type()!=='Cash In'||!engine.transactions.offerCarryForward(date.value))return;saving=true;action.disabled=true;try{if(engine.transactions.acceptCarryForward(date.value)){carry.hidden=true;void closeForm().then(()=>{if(!options.persistentShell)sync();notify('Yesterday balance continued');});}else{saving=false;refreshCarry();}}catch(e){saving=false;refreshCarry();notify((e as Error).message,false);}};
      date.addEventListener('change',refreshCarry);
      const notesField=notes.closest('.c1x-field')||notes.previousElementSibling||notes;
      const divider=notesField.previousElementSibling;
      if(divider?.matches('hr,.c1x-divider,.divider,.c1x-line'))divider.before(carry);else notesField.before(carry);
      refreshCarry();
    }
    const details=date.closest('.c1x-setting')?.parentElement; if(details){details.classList.add('sd-compact-transaction-details');details.querySelectorAll<HTMLElement>('.c1x-setting').forEach(row=>{row.style.borderBottom='';});const visible=[...details.querySelectorAll<HTMLElement>('.c1x-setting')].filter(row=>!row.hidden);visible.forEach((row,i)=>{row.style.borderBottom=i<visible.length-1?'1px solid var(--line)':'0';});}
    date.hidden=true;date.id='sd5date';date.insertAdjacentHTML('afterend',`<button type="button" class="sd5-date-trigger" data-form-date aria-label="Choose transaction date"><span>${prettyDate(date.value)}</span>${bridge.icon('Calendar')}</button>`);renderReceipt();amountState();
  }
  function activeModal(){return $('.sd5-photo-card')||$('.sd5-calendar-layer .calendar')||$('.sd5-delete-dialog')||$('.c1x-sheet')||$('.sd5-record-sheet')||$('.overlay .dialog');}
  function enhance(){decorateShell();bridge.enhanceRecords();decorateDashboardBulk();void chips();enhanceModal();}
  function enhanceModal(){enhanceForm();const modal=activeModal();
    if(modal&&modal!==lastModal){modal.setAttribute('role',modal.classList.contains('sd5-delete-dialog')?'alertdialog':'dialog');modal.setAttribute('aria-modal','true');if(!modal.hasAttribute('aria-label'))modal.setAttribute('aria-label',modal.querySelector('h2,h3,b')?.textContent||'Dashboard dialog');modal.querySelector<HTMLElement>(focusable)?.focus({preventScroll:true});}
    if(!modal&&lastModal)trigger?.focus({preventScroll:true});lastModal=modal;const content=$('.content');if(content)content.inert=Boolean(modal);
  }
  function releaseClosedFormScroll(){
    if(activeModal())return;
    const content=$('.content');
    if(content){content.inert=false;content.removeAttribute('inert');}
  }
  async function closeForm(immediate=false){
    const layer=$('.overlay');
    const commit=()=>{bridge.closeDialog();resetReceipt();editing=null;closing=false;enhanceModal();releaseClosedFormScroll();queueMicrotask(()=>{enhanceModal();releaseClosedFormScroll();});requestAnimationFrame(()=>{enhanceModal();releaseClosedFormScroll();});};
    if(immediate||root.closest('[data-sd-route-reset]')){commit();return;}
    if(closing)return;closing=true;
    const form=$('.c1x-sheet')||$('.overlay .dialog');const desktop=innerWidth>=900;
    if(form){
      // Match the entry motion with independent translate/scale properties:
      // the source's important positioning transform must remain untouched.
      form.inert=true;form.dataset.sd110Exit='true';
      const duration=desktop?190:220;
      if(layer){layer.dataset.sd110BackdropExit='true';layer.style.setProperty('--sd110-exit-duration',duration+'ms');}
      const frames:Keyframe[]=desktop?[{opacity:1,translate:'0 0',scale:1},{opacity:0,translate:'0 12px',scale:.965}]:[{opacity:1,translate:'0 0',scale:1},{opacity:0,translate:'0 36px',scale:1}];
      await animate(form,frames,duration,'cubic-bezier(.4,0,.6,1)');
    }
    if(layer&&layer!==$('.overlay')){closing=false;return;}
    commit();root.dispatchEvent(new Event('sd-modal-exit-complete',{bubbles:true}));
  }
  function requestFormClose(){
    if(!options.persistentShell||root.closest('[data-sd-route-reset]')){void closeForm();return;}
    if(closing||root.querySelector('.sd-native-confirm'))return;
    const form=$('.c1x-sheet')||$('.overlay .dialog');
    const record=editing?engine.store.getState().workspace?.transactions.find(t=>t.id===editing):undefined;
    const amount=$<HTMLInputElement>('#sd5amount'),notes=$<HTMLInputElement>('#sd5desc'),date=$<HTMLInputElement>('#sd5date');
    const changed=record&&amount?Number(amount.value)!==record.amount||notes?.value!==record.notes||date?.value!==record.date||receipt!==(record.receiptImage||'')||type()!==(record.type==='cash_added'?'Cash In':'Expense')||(($('.c1x-cat.selected')&&$('.c1x-cat.selected')?.dataset.category!==record.category)||(type()==='Expense'&&$('.sd5-pay-seg .selected')?.dataset.pay!==record.paymentMethod)):Boolean(form&&hasChangedFields(form)||receipt||photoLoading);
    if(changed||Boolean(record&&form&&record.salarySource!==undefined&&readSource(form)!==record.salarySource))openSharedConfirmation(root,{title:'Discard changes?',message:'Your unsaved changes will be lost.',confirmLabel:'Discard',destructive:true,onConfirm:()=>{void closeForm();}});
    else void closeForm();
  }
  async function closeCalendar(){const current=calendar;calendar=null;if(current){await animate(current,[{opacity:1},{opacity:0}],200,motion.close);current.remove();}enhance();calendarTrigger?.focus({preventScroll:true});}
  // The shared Calendar surface follows the approved Records calendar: a
  // single month heading and date grid, not Dashboard's former extra year row.
  function drawCalendar(){if(!calendar)return;bridge.setCalendar(month.getFullYear(),month.getMonth(),[calendarDate,calendarEnd]);calendar.innerHTML='<div class="pop calendar" role="dialog" aria-modal="true" aria-label="Choose date">'+bridge.calendar()+'</div>';calendar.querySelector<HTMLElement>(`[data-day="${calendarDate}"]`)?.focus({preventScroll:true});}
  function openCalendar(button:HTMLElement,form:boolean){calendar?.remove();calendarTrigger=button;calendarForm=form;calendarDate=form?$<HTMLInputElement>('#sd5date')!.value:bridge.getFilters().range?.[0]||getLocalDateString();calendarEnd=form?calendarDate:bridge.getFilters().range?.[1]||calendarDate;month=new Date(calendarDate+'T12:00:00');picking=false;calendar=document.createElement('div');calendar.className='sd5-calendar-layer'+(form?'':' header-calendar');$('.app')!.append(calendar);drawCalendar();enhance();}
  function notify(message:string,success=true){showSharedToast(root,message,success);}
  function decorateDashboardBulk(){
    if(!options.persistentShell)return;
    const bar=$('.sd5-m15-management'), panel=$('.records-enhanced');
    if(!bar||!panel)return;
    const main=$('.app > .main'); if(!main)return;
    bar.classList.add('sd-bulk-management');
    if(bar.parentElement!==main)main.append(bar);
    const totals=bar.querySelector('.sd5-m15-totals');totals?.classList.add('selectedtotals');
    totals?.querySelectorAll('span').forEach(n=>n.classList.add('label'));
    totals?.querySelector('strong')?.classList.add('income');
    totals?.querySelector('div:last-child strong')?.classList.add('expense');
    const del=bar.querySelector<HTMLButtonElement>('[data-sd5-bulk-delete]');
    if(del&&!del.closest('.sd-bulk-actions')){const actions=document.createElement('div');actions.className='sd-bulk-actions';const cancel=document.createElement('button');cancel.type='button';cancel.className='sd-bulk-cancel';cancel.dataset.sdDashboardCancel='true';cancel.textContent='Cancel';del.classList.add('bulkbutton');del.before(actions);actions.append(cancel,del);}
  }
  if(options.persistentShell){
    const select=(event:Event)=>{if(event.type==='contextmenu'&&'pointerType' in event&&(event as PointerEvent).pointerType==='touch'){event.preventDefault();return;}const row=(event.target as HTMLElement).closest<HTMLElement>('.records-enhanced .transaction[data-engine-id]');if(!row||!root.contains(row)||!row.dataset.engineId||row.inert)return;stop(event);bridge.toggleRecordSelection?.(row);decorateDashboardBulk();};
    listen('contextmenu',select,true);
    listen('keydown',((event:KeyboardEvent)=>{if((event.shiftKey&&event.key==='Enter')||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))select(event);else if(event.key==='Escape'&&$('.sd5-m15-management')&&!activeModal()){stop(event);$('[data-sd5-exit-selection]')?.click();}}) as EventListener,true);
    const observer=new MutationObserver(()=>decorateDashboardBulk());observer.observe(root,{childList:true,subtree:true});abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
  function closeTelegramPopover(){telegramPopover?.remove();telegramPopover=null;$<HTMLElement>('[data-pop="telegram"]')?.setAttribute('aria-expanded','false');}
  function openTelegramPopover(button:HTMLElement){
    if(telegramPopover){closeTelegramPopover();return;}
    const app=$('.app')!,triggerRect=button.getBoundingClientRect(),appRect=app.getBoundingClientRect();
    const value=engine.store.getState().integrations.telegram;const status=value==='connected'?'Connected':value==='disconnected'?'Not connected':'Checking…';
    const pop=document.createElement('div');pop.className='pop sd5-telegram-pop';pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Telegram alerts');
    pop.innerHTML=`<div class="sd5-telegram-head"><b>Telegram alerts</b><button type="button" data-close-telegram aria-label="Close Telegram alerts">×</button></div><div class="sd5-telegram-status"><span class="dot"></span><span>${status}</span></div><div class="rule"></div><button type="button" class="sd5-telegram-settings" data-telegram-settings>Manage settings ${bridge.icon('Right')}</button>`;
    app.append(pop);const left=Math.max(8,Math.min(app.clientWidth-pop.offsetWidth-8,triggerRect.right-appRect.left-pop.offsetWidth));let top=triggerRect.bottom-appRect.top+5;if(top+pop.offsetHeight>app.clientHeight-8)top=Math.max(8,triggerRect.top-appRect.top-pop.offsetHeight-5);pop.style.left=left+'px';pop.style.top=top+'px';telegramPopover=pop;button.setAttribute('aria-expanded','true');pop.querySelector<HTMLElement>('button')?.focus({preventScroll:true});
  }

  // The approved record-sheet handler focuses its close button. Some WebKit
  // versions scroll the underlying `.content` container as a side effect,
  // even though the sheet is an overlay. Keep the user's exact reading
  // position stable until the sheet closes.
  function preserveRecordScroll(row: HTMLElement) {
    const content = $('.content'); if (!content) return;
    const top = content.scrollTop, left = content.scrollLeft, pageTop = window.scrollY;
    const restore = () => {
      if (!$('.sd5-sheet-overlay')) return;
      content.scrollTo({ top, left, behavior: 'instant' });
      window.scrollTo({ top: pageTop, behavior: 'instant' });
    };
    // This is registered during capture, before the immutable source handler
    // focuses the sheet close button.  Capturing after that handler would
    // merely preserve the already-reset zero scroll position.
    requestAnimationFrame(() => requestAnimationFrame(restore));
    window.setTimeout(restore, 80);
    window.setTimeout(restore, 300);
  }

  // Dashboard V5 owns the transaction click handler. Capture its scroll
  // position before that source handler opens/focuses the sheet so the
  // underlying list cannot jump back to its first card.
  listen('click', event => {
    const row = (event.target as HTMLElement).closest<HTMLElement>('.records-enhanced .transaction');
    if (row && root.contains(row)) preserveRecordScroll(row);
  }, true);

  listen('click',(async(event:MouseEvent)=>{const target=event.target as HTMLElement;if(!root.contains(target)){closeTelegramPopover();return;}const navTarget=target.closest<HTMLElement>('[data-page],.nav,.tab');const route=completedPageFor(target);if(navTarget){stop(event);if(route)navigateCompletedPreview(route);return;}const b=target.closest<HTMLElement>('button');
    if(b?.dataset.sdDashboardCancel){stop(event);$('[data-sd5-exit-selection]')?.click();return;}
    if(telegramPopover&&!telegramPopover.contains(target)&&b?.dataset.pop!=='telegram')closeTelegramPopover();
    if(calendar&&(calendar.contains(target)||target===calendar)){stop(event);if(target===calendar||b?.dataset.act==='closepop'){await closeCalendar();return;}if(b?.dataset.year)month.setFullYear(month.getFullYear()+Number(b.dataset.year));if(b?.dataset.act==='prev'||b?.dataset.act==='next')month.setMonth(month.getMonth()+(b.dataset.act==='prev'?-1:1),1);if(b?.dataset.day){if(calendarForm||!picking){calendarDate=calendarEnd=b.dataset.day;picking=!calendarForm;}else{[calendarDate,calendarEnd]=[calendarDate,b.dataset.day].sort();picking=false;}}if(b?.dataset.act==='done'){if(calendarForm){$<HTMLInputElement>('#sd5date')!.value=calendarDate;$<HTMLInputElement>('#sd5date')!.dispatchEvent(new Event('change'));$('[data-form-date] span')!.textContent=prettyDate(calendarDate);}else{bridge.setFilters({range:[calendarDate,calendarEnd]});void chips();}await closeCalendar();return;}drawCalendar();return;}
    if(b?.matches('[data-pop="account"]')){stop(event);openAccountPopover();return;}
    if(b?.matches('[data-pop="calendar"]')){stop(event);const range=bridge.getFilters().range||[getLocalDateString(),getLocalDateString()];openRecordsCalendar(root,{start:range[0],end:range[1],onApply:selection=>{bridge.setFilters({range:[selection.start,selection.end]});void chips();}});return;}
    if(b?.matches('[data-form-date]')){stop(event);
      if (!options.persistentShell) { openCalendar(b,true); return; }
      const input=$<HTMLInputElement>('#sd5date'); if(!input)return;
      openRecordsCalendar(root,{start:input.value,end:input.value,singleDate:true,onApply:({start})=>{
        if(!start||!input.isConnected)return;input.value=start;
        const label=$('[data-form-date] span');if(label)label.textContent=prettyDate(start);
      }});return;
    }
    if(b?.hasAttribute('data-clear-amount')){stop(event);$<HTMLInputElement>('#sd5amount')!.value='';amountState();$<HTMLInputElement>('#sd5amount')!.focus();return;}
    if(b?.dataset.filterKey||b?.hasAttribute('data-clear-filters')){stop(event);if(b.hasAttribute('data-clear-filters')){salaryFilter='All';sync();}const key=b.dataset.filterKey as keyof Filters;bridge.setFilters(!key?{payment:'All',kind:'All',range:null}:key==='range'?{range:null}:{[key]:'All'});void chips();return;}
    if(b?.dataset.pay){stop(event);$<HTMLSelectElement>('#sd5payment')!.value=b.dataset.pay;b.parentElement!.querySelectorAll('button').forEach(n=>{n.classList.toggle('selected',n===b);n.setAttribute('aria-pressed',String(n===b));});const form=$('.c1x-sheet');const sr=form?.querySelector<HTMLElement>('.sd-salary-source');if(sr&&type()==='Expense')sr.hidden=!!(editing&&salaryRows(engine).find(t=>t.id===editing)?.salaryMovement==='external');amountState();return;}
    if(b?.classList.contains('c1x-cat')){stop(event);b.closest('.c1x-cats')!.querySelectorAll('button').forEach(n=>{n.classList.toggle('selected',n===b);n.setAttribute('aria-pressed',String(n===b));});if(type()==='Cash In'&&salaryPreview(engine))setSource($('.c1x-sheet')!,b.dataset.category==='Salary'?'Salary':'General');return;}
    if(b?.closest('.c1x-quick')){stop(event);const n=$<HTMLInputElement>('#sd5amount')!;n.value=String(Number(n.value||0)+Number(b.textContent!.replace(/[^\d.]/g,'')));amountState();return;}
    if(b?.hasAttribute('data-remove-receipt')){stop(event);await animate($('.c1x-receipt')!,[{opacity:1},{opacity:0}],220);resetReceipt();renderReceipt();return;}
    if(b?.hasAttribute('data-preview-receipt')){stop(event);const layer=document.createElement('div');layer.className='sd5-photo-overlay';layer.innerHTML=`<section class="sd5-photo-card" aria-label="Receipt preview"><img src="${receipt}" alt="Selected receipt"><div class="row"><button class="secondary" data-close-photo>Close</button><button class="primary" data-replace-photo>Replace receipt</button></div></section>`;$('.app')!.append(layer);enhance();return;}
    if(b?.hasAttribute('data-close-photo')||target.classList.contains('sd5-photo-overlay')){stop(event);$('.sd5-photo-overlay')?.remove();enhance();return;}
    if(b?.hasAttribute('data-replace-photo')){stop(event);$('.sd5-photo-overlay')?.remove();$<HTMLInputElement>('#sd5receipt')?.click();return;}
    if(b?.hasAttribute('data-close-telegram')){stop(event);closeTelegramPopover();return;}
    if(b?.hasAttribute('data-telegram-settings')){stop(event);closeTelegramPopover();navigateCompletedPreview('integrations','telegram');return;}
    if(b?.dataset.act==='closedialog'||target.classList.contains('overlay')){stop(event);requestFormClose();return;}
    if(b?.matches('[data-sd5-sheet-edit]')){stop(event);const overlay=b.closest('.sd5-sheet-overlay') as HTMLElement & {_recordRow?:HTMLElement};editing=overlay._recordRow?.dataset.engineId||null;const record=engine.store.getState().workspace?.transactions.find(t=>t.id===editing);if(!record)return;if(record.salaryMovement&&record.salaryMovement!=='external'){notify('Manage this linked or internal movement from its original action.',false);return;}overlay.remove();bridge.openDialog(record.type==='cash_added'?'Cash In':'Expense');enhanceForm();$<HTMLInputElement>('#sd5amount')!.value=String(record.amount);$<HTMLInputElement>('#sd5desc')!.value=record.notes;$<HTMLInputElement>('#sd5date')!.value=record.date;$('[data-form-date] span')!.textContent=prettyDate(record.date);$<HTMLButtonElement>(`[data-pay="${record.paymentMethod==='Card'?'Card':'Cash'}"]`)!.click();root.querySelectorAll<HTMLElement>('[data-category]').forEach(n=>n.classList.toggle('selected',n.dataset.category===record.category));receipt=record.receiptImage||'';receiptMeta=record.receiptMetadata;renderReceipt();amountState();enhanceModal();return;}
    if(options.persistentShell && b?.matches('[data-sd5-sheet-delete],[data-sd5-bulk-delete]')){
      stop(event);const overlay=b.closest('.sd5-sheet-overlay') as (HTMLElement & {_recordRow?:HTMLElement}) | null;
      const rows=overlay ? [overlay._recordRow] : [...root.querySelectorAll<HTMLElement>('.records-enhanced .sd5-selected')];
      const ids=[...new Set(rows.flatMap(row=>row?.dataset.engineId?[row.dataset.engineId]:[]))];if(!ids.length)return;
      openSharedConfirmation(root,{title:ids.length===1?'Delete transaction?':`Delete ${ids.length} transactions?`,identity:ids.length===1?(()=>{const t=engine.store.getState().workspace?.transactions.find(t=>t.id===ids[0]);return t?`${t.notes.trim()||t.category} · Rs ${t.amount.toLocaleString('en-LK')}`:undefined;})():undefined,message:canUndoLocally(engine)?'You can undo this briefly after deletion.':'This cannot be undone.',confirmLabel:'Delete',destructive:true,onConfirm:()=>{
        try{deleteTransactionsWithUndo(engine,root,ids);const close=()=>{overlay?.querySelector<HTMLElement>('.sd5-sheet-close')?.click();overlay?.remove();root.querySelector<HTMLElement>('[data-sd5-exit-selection]')?.click();enhanceModal();if(!options.persistentShell)sync();};if(overlay)finishModalExit(overlay as HTMLElement,close);else close();}
        catch(error){notify(error instanceof Error?error.message:'Delete failed',false);}
      }});return;
    }
    if(b?.matches('[data-sd5-confirm-delete]')){stop(event);const modal=b.closest('.sd5-delete-confirm') as HTMLElement & {_rows?:HTMLElement[];_after?:()=>void};const ids=(modal._rows||[]).flatMap(n=>n?.dataset.engineId?[n.dataset.engineId]:[]);try{deleteTransactionsWithUndo(engine,root,ids);modal._after?.();modal.remove();sync();}catch(e){b.insertAdjacentHTML('beforebegin','<p role="alert">'+esc((e as Error).message)+'</p>');}return;}
    if(b?.dataset.act==='save'){stop(event);if(submitting||closing)return;const budget=$<HTMLInputElement>('#sd5budget');if(budget){try{if(!Number.isFinite(Number(budget.value))||Number(budget.value)<0)throw new Error('Enter a valid budget.');engine.settings.updateBudget({...engine.store.getState().workspace!.budget,monthlyBudget:Number(budget.value)});await closeForm();if(!options.persistentShell)sync();notify('Budget updated');}catch(e){formError((e as Error).message);}return;}
      const amount=$<HTMLInputElement>('#sd5amount');if(!amount)return;if(!Number.isFinite(Number(amount.value))||Number(amount.value)<=0){fieldError('#sd5amount','Enter an amount greater than zero.');return;}if(photoLoading){fieldError('#sd5receipt','Wait for the receipt to finish loading.');return;}const date=$<HTMLInputElement>('#sd5date')!;if(!/^\d{4}-\d{2}-\d{2}$/.test(date.value)){fieldError('#sd5date','Choose a transaction date.');return;}
      submitting=true;b.setAttribute('disabled','');try{const income=type()==='Cash In',pay=$<HTMLSelectElement>('#sd5payment')!.value;
        const draft={date:date.value,time:editing?engine.store.getState().workspace!.transactions.find(t=>t.id===editing)!.time:new Date().toTimeString().slice(0,5),type:income?'cash_added' as const:pay==='Card'?'card_expense' as const:'cash_expense' as const,paymentMethod:income?'Cash' as const:pay==='Card'?'Card' as const:'Cash' as const,amount:Number(amount.value),category:income?($('.sd-income-categories .c1x-cat.selected')?.dataset.category||(editing?salaryRows(engine).find(t=>t.id===editing)?.category:undefined)||'Cash Added'):$('.c1x-cat.selected')?.dataset.category||'Other',notes:$<HTMLInputElement>('#sd5desc')!.value.trim(),receiptImage:receipt||undefined,receiptMetadata:receiptMeta,...(salaryPreview(engine)?{salarySource:income?(readSource($('.c1x-sheet')!)==='Salary'?'Salary' as const:undefined):salaryEnabled(engine)?readSource($('.c1x-sheet')!):undefined,salaryCashAmount:income?readSalarySplit($('.c1x-sheet')!):undefined,salaryMovement:!income&&pay==='Cash'&&editing&&salaryRows(engine).find(t=>t.id===editing)?.salaryMovement==='external'?'external' as const:undefined}:{})};
        const wasEditing=Boolean(editing);if(editing)engine.transactions.update(editing,draft);else engine.transactions.create(draft);await closeForm();if(!options.persistentShell)sync();notify(engine.workspace.isStageWorkspace()?(wasEditing?'Changes saved on device':'Transaction added on device'):(wasEditing?'Changes saved':'Transaction saved'));
      }catch(e){formError((e as Error).message);}finally{submitting=false;b.removeAttribute('disabled');}return;}
    if(b?.dataset.dialog==='Sign out'){stop(event);openSharedSignOutConfirmation(root,()=>navigateToAuthentication());return;}
    if(b?.dataset.dialog){if(b.closest('.c1x-seg')){stop(event);const amount=$<HTMLInputElement>('#sd5amount')!.value,notes=$<HTMLInputElement>('#sd5desc')!.value,date=$<HTMLInputElement>('#sd5date')!.value;bridge.openDialog(b.dataset.dialog);enhanceForm();$<HTMLInputElement>('#sd5amount')!.value=amount;$<HTMLInputElement>('#sd5desc')!.value=notes;$<HTMLInputElement>('#sd5date')!.value=date;$('[data-form-date] span')!.textContent=prettyDate(date);amountState();return;}trigger=b;editing=null;resetReceipt();}
    if(b?.dataset.pop==='telegram'){stop(event);openTelegramPopover(b);return;}
    if(b?.dataset.pop==='sync'){stop(event);notify('Local workspace · external sync disabled',false);return;}
    const row=target.closest<HTMLElement>('.transaction');if(row){trigger=row;setTimeout(()=>{const record=engine.store.getState().workspace?.transactions.find(t=>t.id===row.dataset.engineId),cells=root.querySelectorAll<HTMLElement>('.sd5-sheet-details b');if(record&&cells.length===4){cells[0].textContent=record.category;cells[1].textContent=record.paymentMethod;cells[2].textContent=prettyDate(record.date);cells[3].textContent=record.time||'—';const details=root.querySelector('.sd5-sheet-details');if(details&&salaryEnabled(engine)){const f=salaryLedger(salaryRows(engine)).funding.get(record.id);const line=document.createElement('div');line.className='sd-origin-detail';line.textContent='Source: '+sourceOf(record)+(f?.salary&&sourceOf(record)==='General'?' · Salary funds: LKR '+f.salary.toLocaleString('en-LK')+(f.general?' · Other General: LKR '+f.general.toLocaleString('en-LK'):''):'')+(f?.outside&&record.salaryMovement!=='external'?' · Out of Wallet: LKR '+f.outside.toLocaleString('en-LK'):'');root.querySelector('.sd-origin-detail')?.remove();details.after(line);}}enhance();},0);}
    if(b?.dataset.dialog){enhanceModal();return;}
    if(b&&(b.dataset.period||b.dataset.sort||b.dataset.device||b.dataset.theme||b.dataset.act==='theme'||b.dataset.act==='collapse'))setTimeout(()=>{enhance();projectFinancials();},0);
  }) as EventListener,true);
  listen('input',((event:Event)=>{if((event.target as HTMLElement).id==='sd5amount')amountState();}) as EventListener);
  listen('change',((event:Event)=>{const input=event.target as HTMLInputElement;if(input.id!=='sd5receipt')return;const file=input.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>3*1024*1024){fieldError('#sd5receipt','Choose a JPG, PNG, WebP or GIF image under 3 MB.');return;}const revision=++photoRevision,scope=engine.workspace.getScope();photoLoading=true;renderReceipt();const reader=new FileReader();const fail=()=>{if(revision!==photoRevision)return;photoLoading=false;renderReceipt();fieldError('#sd5receipt','This image could not be previewed. Choose another image.');};reader.onerror=fail;reader.onload=()=>{const image=new Image();image.onerror=fail;image.onload=()=>{if(revision!==photoRevision||scope!==engine.workspace.getScope()||!$('.c1x-sheet'))return;receipt=String(reader.result);receiptMeta={name:file.name,type:file.type,size:file.size};photoLoading=false;renderReceipt();};image.src=String(reader.result);};reader.readAsDataURL(file);}) as EventListener);
  listen('keydown',((event:KeyboardEvent)=>{
    if (options.persistentShell && !root.closest('.ns-route.is-active')) return;
    if((event.key==='Enter'||event.key===' ')&&completedPageFor(event.target as Element)){stop(event);navigateCompletedPreview(completedPageFor(event.target as Element)!);return;}
    if(calendar&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){const day=(document.activeElement as HTMLElement)?.dataset.day;if(day){stop(event);const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:1-d.getDate(),End:new Date(d.getFullYear(),d.getMonth()+1,0).getDate()-d.getDate()}[event.key]||0));month=d;drawCalendar();calendar.querySelector<HTMLElement>(`[data-day="${getLocalDateString(d)}"]`)?.focus();}return;}
    if(event.key==='Escape'&&telegramPopover){stop(event);closeTelegramPopover();return;}
    if(event.key==='Escape'&&activeModal()){stop(event);if($('.sd5-photo-overlay')){$('.sd5-photo-overlay')!.remove();enhance();}else if(calendar)void closeCalendar();else if($('.sd5-delete-confirm')){$('.sd5-delete-confirm')!.remove();enhance();}else if($('.c1x-sheet')||$('.overlay'))requestFormClose();else $('.sd5-sheet-close')?.click();return;}
    const modal=activeModal();if(event.key!=='Tab'||!modal)return;const controls=[...modal.querySelectorAll<HTMLElement>(focusable)].filter(n=>n.getClientRects().length);if(!controls.length)return;if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls.at(-1)!.focus();}else if(!event.shiftKey&&document.activeElement===controls.at(-1)){event.preventDefault();controls[0].focus();}
  }) as EventListener,true);
  const setTheme=(p:'light'|'dark'|'system')=>{applyThemePreference(p);engine.settings.setAppearance(p);$('.app')?.classList.toggle('dark',resolveTheme(p)==='dark');};
  listen('click',((event:MouseEvent)=>{const b=(event.target as HTMLElement).closest<HTMLElement>('[data-theme],[data-act="theme"]');if(!b)return;const preference=b.dataset.theme==='light'?'light':b.dataset.theme==='dark'?'dark':resolveTheme(readThemePreference())==='dark'?'light':'dark';setTheme(preference);}) as EventListener);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(readThemePreference()==='system')setTheme('system');},{signal:abort.signal});
  let resize:ReturnType<typeof setTimeout>;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>{setViewport();sync();setTheme(readThemePreference());},100);},{signal:abort.signal});
  let decorateFrame=0;
  const observer=new MutationObserver(()=>{if(options.persistentShell&&!root.closest('.ns-route.is-active'))return;if(activeModal()!==lastModal)enhanceModal();if(!decorateFrame)decorateFrame=requestAnimationFrame(()=>{decorateFrame=0;decorateCompletedNavigation(root);const h=$('.records-enhanced');if(h)sourceFilter(h,engine,salaryFilter,v=>{if(salaryFilter!==v){salaryFilter=v;sync();}});});});observer.observe(root,{childList:true,subtree:true});
  let lastTelegram=engine.store.getState().integrations.telegram;
  const unsubscribe=engine.store.subscribe(state=>{if(state.identity.storageScope!==observedScope){observedScope=state.identity.storageScope;resetReceipt();editing=null;bridge.closeDialog();numbers.dispose();sync();}if(lastTelegram!==state.integrations.telegram){lastTelegram=state.integrations.telegram;projectTelegramStatus();}});
  const openApprovedTransactionAction = (action: 'cash-in'|'expense'|'bank-sms') => {
    trigger = null; editing = null; resetReceipt();
    bridge.openDialog(action === 'cash-in' ? 'Cash In' : action === 'expense' ? 'Expense' : 'Bank SMS Reader');
    enhanceModal();
  };
  installContextualAddMenu({
    root,
    trigger: () => root.querySelector<HTMLElement>('[data-pop="add"]'),
    items: transactionAddItems,
    onAction: action => openApprovedTransactionAction(action as 'cash-in'|'expense'|'bank-sms'),
  });
  if(engine.workspace.isStageWorkspace()) { const today=getLocalDateString(); bridge.setRuntimeMeta(projectionMeta(today)); bridge.setFilters({range:null}); }
  sync();decorateCompletedNavigation(root);setTheme(readThemePreference());
  if(!options.persistentShell) void offerDailyCarry();
  else window.addEventListener('spenddesk:offer-daily-carry',()=>{void offerDailyCarry();},{signal:abort.signal});
  // Contextual Add actions on Records and Analytics deliberately reuse the
  // approved Dashboard chooser and C4.2 transaction flow, rather than
  // introducing a second form or state path on those pages.
  const contextualAction = new URLSearchParams(location.search).get('add');
  if (contextualAction) {
    history.replaceState(history.state, '', location.pathname);
    window.setTimeout(() => {
      if (contextualAction === 'cash-in' || contextualAction === 'expense' || contextualAction === 'bank-sms') openApprovedTransactionAction(contextualAction);
      else $<HTMLButtonElement>('[data-pop="add"]')?.click();
    }, 0);
  }
  // Development previews must never be controlled by yesterday's offline
  // shell. Register the offline worker only in a production build; explicitly
  // release an older local worker so each localhost refresh uses the current
  // Dashboard/Records/Lending/Analytics runtime.
  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) void navigator.serviceWorker.register('./dashboard-sw.js');
    else void navigator.serviceWorker.getRegistrations?.().then(registrations => Promise.all(registrations.map(registration => registration.unregister())));
  }
  const dispose=()=>{abort.abort();observer.disconnect();cancelAnimationFrame(decorateFrame);unsubscribe();numbers.dispose();photoRevision++;if(ownsEngine)void engine.dispose();};
  if(!options.persistentShell)window.addEventListener('pagehide',dispose,{once:true});root.dataset.runtimeReady='true';root.dataset.runtimeRenderer='native-html';
  return {dispose,update:sync,setWorkspaceDate:(date)=>{bridge.setFilters({range:[date,date]});sync();},openAddAction:openApprovedTransactionAction};
}
if(!document.documentElement.dataset.nativeShellPreview)void mountDashboardRuntime().catch(error=>{console.error('Dashboard initialization failed',error);const root=document.getElementById('sd5');if(!root)return;root.dataset.runtimeError='true';const n=document.createElement('section');n.className='panel';n.setAttribute('role','alert');n.innerHTML='<h2>Dashboard unavailable</h2><p>Local storage could not be prepared. Free browser storage and retry.</p><button type="button">Retry</button>';n.querySelector('button')!.onclick=()=>location.reload();root.prepend(n);});
