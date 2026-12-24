import { workspaceDate } from './selected-workspace-date';
import { enabled as salaryEnabled, projectSalaryReport, projectSalarySummary, bySource, salaryRows } from './salary-ui';
import { isInternalMovement } from '../lib/salaryLedger';
import { salaryPeriodSummary } from '../lib/salaryReport';
import './analytics-refinements.css';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import { getLocalDateString } from '../lib/calculations';
import type { Transaction } from '../types/finance';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, decorateCompletedNavigation, navigateCompletedPreview, navigateToAuthentication, openContextualTransactionAdd } from './cumulative-preview';
import { renderDashboardHeader, renderDashboardSidebar } from './shared-dashboard-header';
import { installContextualAddMenu, transactionAddItems } from './shared-contextual-add';
import { closeSharedHeaderPopovers, installSharedNativePrecision, openRecordsCalendar, openSharedAccountMenu, openSharedSignOutConfirmation, showSharedToast } from './shared-native-ui';

type Period = 'Day' | 'Week' | 'Month' | 'Year';
type SourcePeriod = { i: number[]; e: number[]; c: number[]; counts: number[]; labels: string[]; prev: number };
type SourceData = Record<Period, SourcePeriod>;
type P13Data = Record<Period, [number, number, number, number]>;
type ActivityRow = { name: string; amount: number; method: string; date: string };
type Activities = Record<Period, ActivityRow[][]>;
type PaymentActivities = Record<Period, [ActivityRow[], ActivityRow[]]>;
type A8Bridge = {
  root: HTMLElement;
  setData(data: SourceData, activities: Activities): void;
  setPeriod(period: Period): void;
  setDevice(device: 'mobile' | 'tablet' | 'desktop'): void;
  setTheme(theme: 'light' | 'dark'): void;
};
type P13Bridge = { root: HTMLElement; setData(data: P13Data): void; setPeriod(period: Period): void; setDevice(device: 'mobile' | 'tablet' | 'desktop'): void; setTheme(theme: 'light' | 'dark'): void; };

const runtime = window as Window & { __spendDeskAnalyticsA8?: A8Bridge; __spendDeskA8P13?: P13Bridge };
const categories = ['Food & groceries', 'Travel', 'Shopping', 'Utilities', 'Other'];
const money = (value: number) => `Rs ${Math.abs(value).toLocaleString('en-LK', { maximumFractionDigits: 2 })}`;
const iso = (date: Date) => getLocalDateString(date);
const asDate = (value: string) => new Date(`${value}T12:00:00`);
const addDays = (value: string, days: number) => { const date = asDate(value); date.setDate(date.getDate() + days); return iso(date); };
const isExpense = (transaction: Transaction) => !isInternalMovement(transaction) && (transaction.type === 'cash_expense' || transaction.type === 'card_expense');
const isIncome = (transaction: Transaction) => transaction.type === 'cash_added' && !transaction.isCarryForward && !isInternalMovement(transaction);
const categoryIndex = (transaction: Transaction) => {
  const text = `${transaction.category} ${transaction.notes}`.toLowerCase();
  if (/food|grocer|market|coffee|dining|meal/.test(text)) return 0;
  if (/travel|transport|fuel|taxi|bus|car|parking/.test(text)) return 1;
  if (/shopping|shop|online|cloth|order|parcel/.test(text)) return 2;
  if (/bill|utilit|phone|internet|electric|subscription/.test(text)) return 3;
  return 4;
};
const categoryName = (transaction: Transaction) => categories[categoryIndex(transaction)];
const within = (transactions: Transaction[], start: string, end: string) => transactions.filter(transaction => transaction.date >= start && transaction.date <= end);
const sum = (items: Transaction[], predicate: (item: Transaction) => boolean) => items.filter(predicate).reduce((total, item) => total + item.amount, 0);
const periodRange = (period: Period, anchor: string) => {
  const current = asDate(anchor);
  if (period === 'Day') return [anchor, anchor] as const;
  if (period === 'Week') { const weekDay = (current.getDay() + 6) % 7; const start = new Date(current); start.setDate(current.getDate() - weekDay); return [iso(start), addDays(iso(start), 6)] as const; }
  if (period === 'Month') return [`${anchor.slice(0, 7)}-01`, `${anchor.slice(0, 7)}-${String(new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate()).padStart(2, '0')}`] as const;
  return [`${anchor.slice(0, 4)}-01-01`, `${anchor.slice(0, 4)}-12-31`] as const;
};
const previousRange = (period: Period, anchor: string) => {
  const [start] = periodRange(period, anchor);
  if (period === 'Day') return [addDays(start, -1), addDays(start, -1)] as const;
  if (period === 'Week') return [addDays(start, -7), addDays(start, -1)] as const;
  const date = asDate(start);
  if (period === 'Month') { const previous = new Date(date.getFullYear(), date.getMonth() - 1, 1); return [iso(previous), iso(new Date(previous.getFullYear(), previous.getMonth() + 1, 0))] as const; }
  return [`${date.getFullYear() - 1}-01-01`, `${date.getFullYear() - 1}-12-31`] as const;
};
const formatShortDate = (date: string, period: Period) => asDate(date).toLocaleDateString('en-GB', period === 'Year' ? { month: 'short' } : { day: 'numeric', month: 'short' });

function bucketSpec(period: Period, anchor: string) {
  const [start] = periodRange(period, anchor);
  if (period === 'Day') return [{ label: asDate(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), start, end: start }];
  if (period === 'Week') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, index) => ({ label, start: addDays(start, index), end: addDays(start, index) }));
  if (period === 'Month') {
    const month = start.slice(0, 7), last = new Date(asDate(start).getFullYear(), asDate(start).getMonth() + 1, 0).getDate();
    return Array.from({ length: last }, (_, index) => {
      const day = index + 1;
      const date = `${month}-${String(day).padStart(2, '0')}`;
      return { label: String(day), start: date, end: date };
    });
  }
  const year = Number(start.slice(0, 4));
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(year, index, 1);
    return { label: month.toLocaleDateString('en-GB', { month: 'short' }), start: iso(month), end: iso(new Date(year, index + 1, 0)) };
  });
}

function buildProjection(transactions: Transaction[], anchor: string): { data: SourceData; payments: P13Data; activities: Activities; paymentActivities: PaymentActivities } {
  const data = {} as SourceData, payments = {} as P13Data, activities = {} as Activities, paymentActivities = {} as PaymentActivities;
  (['Day', 'Week', 'Month', 'Year'] as Period[]).forEach(period => {
    const [start, end] = periodRange(period, anchor), current = within(transactions, start, end);
    const previous = within(transactions, ...previousRange(period, anchor));
    const buckets = bucketSpec(period, anchor);
    const expenseRows = current.filter(isExpense);
    data[period] = {
      i: buckets.map(bucket => sum(within(current, bucket.start, bucket.end), isIncome)),
      e: buckets.map(bucket => sum(within(current, bucket.start, bucket.end), isExpense)),
      c: categories.map((_, index) => expenseRows.filter(transaction => categoryIndex(transaction) === index).reduce((total, transaction) => total + transaction.amount, 0)),
      counts: categories.map((_, index) => expenseRows.filter(transaction => categoryIndex(transaction) === index).length),
      labels: buckets.map(bucket => bucket.label),
      prev: sum(previous, isExpense),
    };
    const cash = expenseRows.filter(transaction => transaction.paymentMethod !== 'Card');
    const card = expenseRows.filter(transaction => transaction.paymentMethod === 'Card');
    payments[period] = [sum(cash, () => true), sum(card, () => true), cash.length, card.length];
    paymentActivities[period] = [cash, card].map(items => items
      .sort((left, right) => `${right.date}${right.time || ''}`.localeCompare(`${left.date}${left.time || ''}`))
      .map(transaction => ({ name: transaction.notes.trim() || categoryName(transaction), amount: transaction.amount, method: transaction.paymentMethod === 'Card' ? 'Card' : 'Cash', date: formatShortDate(transaction.date, period) }))) as [ActivityRow[], ActivityRow[]];
    activities[period] = categories.map((_, index) => expenseRows
      .filter(transaction => categoryIndex(transaction) === index)
      .sort((left, right) => `${right.date}${right.time || ''}`.localeCompare(`${left.date}${left.time || ''}`))
      .map(transaction => ({ name: transaction.notes.trim() || categoryName(transaction), amount: transaction.amount, method: transaction.paymentMethod === 'Card' ? 'Card' : 'Cash', date: formatShortDate(transaction.date, period) })));
  });
  return { data, payments, activities, paymentActivities };
}

export type AnalyticsRuntimeOptions = {
  engine?: SpendDeskApplicationEngine;
  persistentShell?: boolean;
  onContextualAdd?: (action: 'cash-in' | 'expense' | 'bank-sms') => void;
};
export type AnalyticsRuntimeHandle = { dispose(): void; update(): void };

export async function mountAnalyticsRuntime(options: AnalyticsRuntimeOptions = {}): Promise<AnalyticsRuntimeHandle> {
  const bridge = runtime.__spendDeskAnalyticsA8;
  if (!bridge) throw new Error('Analytics bridge unavailable.');
  const root = bridge.root, engine = options.engine ?? new SpendDeskApplicationEngine('analytics');
  const ownsEngine = !options.engine;
  if (ownsEngine) await engine.initialize();
  const abort = new AbortController();
  let salaryFilter='All';
  let selectedPeriod:Period='Month',selectedBucket=-1;
  let projectionAnchor = getLocalDateString(), selectedCalendarAnchor: string | null = null, latestProjection: ReturnType<typeof buildProjection> | null = null;
  let observedP13: HTMLElement | null = null;
  const device = () => innerWidth <= 620 ? 'mobile' : innerWidth < 900 ? 'tablet' : 'desktop';
  const anchorFrom = (transactions: Transaction[]) => transactions.map(item => item.date).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort().at(-1) || getLocalDateString();
  const activePeriod = (): Period => selectedPeriod;
  const applyPeriodCopy = (period: Period) => {
    const label = root.querySelector<HTMLElement>('.inner > .row.between > .label');
    if (!label) return;
    const date = asDate(projectionAnchor);
    label.textContent = period === 'Day' ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : period === 'Week' ? `Week of ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : period === 'Month' ? date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : String(date.getFullYear());
  };
  const renderSimpleAnalytics=()=>{
    const inner=root.querySelector<HTMLElement>('.inner'),workspace=engine.store.getState().workspace;if(!inner||!workspace)return;
    if(inner.classList.contains('sd-salary-view')){inner.classList.remove('a8-simple-active');inner.querySelector('.a8-simple-analytics')?.remove();return;}
    inner.classList.add('a8-simple-active');
    const salaryOn=salaryEnabled(engine);if(!salaryOn)salaryFilter='All';
    const allRows=workspace.transactions,rows=salaryOn?bySource(allRows,salaryFilter):allRows;
    const buckets=bucketSpec(selectedPeriod,projectionAnchor),index=selectedBucket>=0&&selectedBucket<buckets.length?selectedBucket:-1;
    const [periodStart,periodEnd]=periodRange(selectedPeriod,projectionAnchor),scope=index>=0?buckets[index]:{label:selectedPeriod==='Day'?buckets[0].label:selectedPeriod,start:periodStart,end:periodEnd};
    const scopeRows=within(rows,scope.start,scope.end),expenses=scopeRows.filter(isExpense),income=sum(scopeRows,isIncome),spent=sum(expenses,()=>true);
    const cash=expenses.filter(row=>row.paymentMethod!=='Card'),card=expenses.filter(row=>row.paymentMethod==='Card');
    const cashSpent=sum(cash,()=>true),cardSpent=sum(card,()=>true),transfers=sum(scopeRows,row=>row.salaryMovement==='withdraw');
    const salarySummary=salaryFilter==='Salary'?salaryPeriodSummary(salaryRows(engine),scope.start,scope.end):null;
    const summary=salarySummary?
      [['Opening Balance',salarySummary.opening,'neutral'],['Salary Received',salarySummary.earned,'income'],['Salary Spent',salarySummary.spent,'expense'],['Closing Balance',salarySummary.closing,'accent']] as const:
      [['Money Received',income,'income'],['Money Spent',spent,'expense'],['Cash Spending',cashSpent,'neutral'],['Card Spending',cardSpent,'neutral']] as const;
    const chart=buckets.map(bucket=>{const items=within(rows,bucket.start,bucket.end);return{...bucket,income:sum(items,isIncome),spent:sum(items,isExpense)};});
    const maximum=Math.max(1,...chart.flatMap(item=>[item.income,item.spent]));
    const selected=index>=0?chart[index]:null;
    const selectedSalary=selected&&salaryFilter==='Salary'?salaryPeriodSummary(salaryRows(engine),selected.start,selected.end):null;
    const categoryValues=salarySummary?[...salarySummary.cats].map(([name,amount])=>({name,amount,count:expenses.filter(row=>row.category===name).length})):[...expenses.reduce((map,row)=>map.set(categoryName(row),{name:categoryName(row),amount:(map.get(categoryName(row))?.amount||0)+row.amount,count:(map.get(categoryName(row))?.count||0)+1}),new Map<string,{name:string;amount:number;count:number}>()).values()];
    categoryValues.sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
    const records=[...scopeRows].filter(row=>isIncome(row)||isExpense(row)||row.salaryMovement==='withdraw').sort((a,b)=>`${b.date}${b.time||''}`.localeCompare(`${a.date}${a.time||''}`));
    const sourceControls=salaryOn?['All','General','Salary']:['All'];
    const periodLabel=scope.start===scope.end?asDate(scope.start).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):`${asDate(scope.start).toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${asDate(scope.end).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`;
    const signature=JSON.stringify([salaryFilter,selectedPeriod,selectedBucket,projectionAnchor,allRows,resolveTheme(readThemePreference())]);
    let panel=inner.querySelector<HTMLElement>(':scope > .a8-simple-analytics');if(!panel){panel=document.createElement('section');panel.className='a8-simple-analytics';inner.querySelector(':scope > .row.between')?.after(panel);}
    if(panel.dataset.signature===signature)return;panel.dataset.signature=signature;
    const summaryCards=summary.map(([label,value,tone])=>`<div class="a8-simple-metric ${tone}"><span>${label}</span><strong>${money(value)}</strong></div>`).join('');
    const bars=chart.map((item,itemIndex)=>`<button type="button" class="a8-simple-bucket${itemIndex===index?' selected':''}" data-a8-bucket="${itemIndex}" aria-pressed="${itemIndex===index}" aria-label="${escapeHtml(item.label)}: received ${money(item.income)}, spent ${money(item.spent)}"><span class="a8-simple-bars"><i class="income" style="height:${item.income?Math.max(5,item.income/maximum*100):0}%"></i><i class="expense" style="height:${item.spent?Math.max(5,item.spent/maximum*100):0}%"></i></span><small>${escapeHtml(item.label)}</small></button>`).join('');
    const selection=selected?`<div class="a8-simple-selection" aria-live="polite"><div><b>${escapeHtml(selected.label)}</b><span>${asDate(selected.start).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}${selected.start===selected.end?'':` – ${asDate(selected.end).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`}</span></div><dl><div><dt>Received</dt><dd>${money(selected.income)}</dd></div><div><dt>Spent</dt><dd>${money(selected.spent)}</dd></div>${selectedSalary?`<div><dt>Opening</dt><dd>${money(selectedSalary.opening)}</dd></div><div><dt>Closing</dt><dd>${money(selectedSalary.closing)}</dd></div>`:''}</dl></div>`:'';
    const categoriesMarkup=categoryValues.length?categoryValues.map(item=>`<div class="a8-simple-list-row"><div><b>${escapeHtml(item.name)}</b><small>${item.count} transaction${item.count===1?'':'s'}</small></div><strong>${money(item.amount)}</strong></div>`).join(''):'<p class="a8-simple-empty">No spending recorded for this period.</p>';
    const recordsMarkup=records.length?records.slice(0,12).map(row=>{const transfer=row.salaryMovement==='withdraw',received=isIncome(row);return`<div class="a8-simple-record"><span class="${transfer?'transfer':received?'income':'expense'}" aria-hidden="true"></span><div><b>${escapeHtml(row.notes.trim()||row.category)}</b><small>${transfer?'Bank → Cash transfer':received?'Money received':row.paymentMethod==='Card'?'Card spending':'Cash spending'} · ${asDate(row.date).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</small></div><strong>${money(row.amount)}</strong></div>`;}).join(''):'<p class="a8-simple-empty">No transactions recorded for this period.</p>';
    panel.innerHTML=`<div class="a8-simple-toolbar"><div class="a8-simple-segment" role="group" aria-label="Money source">${sourceControls.map(value=>`<button type="button" data-a8-source="${value}" aria-pressed="${salaryFilter===value}">${value==='All'?'All Money':value}</button>`).join('')}</div><div class="a8-simple-segment" role="group" aria-label="Analytics period">${(['Day','Week','Month','Year'] as Period[]).map(value=>`<button type="button" data-a8-simple-period="${value}" aria-pressed="${selectedPeriod===value}">${value}</button>`).join('')}</div></div><div class="a8-simple-period-copy"><div><span>Selected Period</span><b>${escapeHtml(periodLabel)}</b></div>${index>=0?'<button type="button" data-a8-clear-bucket>Show Full Period</button>':''}</div><section class="a8-simple-summary" aria-label="Period summary">${summaryCards}</section><section class="surface a8-simple-trends"><div class="a8-simple-title"><div><h3>Money Received & Spent</h3><p>Select a bar to update every section below.</p></div><span>LKR</span></div><div class="a8-simple-chart" style="--a8-columns:${chart.length}">${bars}</div><div class="a8-simple-legend"><span><i class="income"></i>Received</span><span><i class="expense"></i>Spent</span></div>${selection}</section><div class="a8-simple-grid"><section class="surface"><h3>Payment Breakdown</h3><div class="a8-simple-list-row"><div><b>Cash Spending</b><small>${cash.length} transaction${cash.length===1?'':'s'}</small></div><strong>${money(salarySummary?.cashSpent??cashSpent)}</strong></div><div class="a8-simple-list-row"><div><b>Card Spending</b><small>${card.length} transaction${card.length===1?'':'s'}</small></div><strong>${money(salarySummary?.cardSpent??cardSpent)}</strong></div>${salaryFilter==='Salary'?`<div class="a8-simple-list-row"><div><b>Bank → Cash Transfers</b><small>Internal movement · not income</small></div><strong>${money(salarySummary?.withdrawn??transfers)}</strong></div>`:''}</section><section class="surface"><h3>Spending by Category</h3>${categoriesMarkup}</section></div><section class="surface a8-simple-records"><div class="a8-simple-title"><div><h3>Transactions</h3><p>${escapeHtml(periodLabel)}</p></div><span>${records.length} record${records.length===1?'':'s'}</span></div>${recordsMarkup}</section>`;
  };
  const applyInsightCopy = (period: Period) => {
    if (!latestProjection) return;
    const surface = root.querySelector<HTMLElement>('.a8-insights-surface');
    const workspace = engine.store.getState().workspace;
    if (!surface || !workspace) return;
    const inner=root.querySelector<HTMLElement>('.inner');if(inner&&salaryEnabled(engine)){projectSalarySummary(surface,inner,engine,projectionAnchor);return;}
    const [start, end] = periodRange(period, projectionAnchor);
    const current = within(salaryEnabled(engine)?bySource(workspace.transactions,salaryFilter):workspace.transactions, start, end);
    const expenses = current.filter(isExpense);
    const income = sum(current, isIncome);
    const totalExpense = sum(expenses, () => true);
    const previousExpense = latestProjection.data[period].prev;
    const change = previousExpense > 0 ? (totalExpense - previousExpense) / previousExpense * 100 : null;
    const elapsedEnd = asDate(projectionAnchor) < asDate(end) ? projectionAnchor : end;
    const elapsedDays = Math.max(1, Math.floor((asDate(elapsedEnd).getTime() - asDate(start).getTime()) / 86400000) + 1);
    const spendingDays = new Set(expenses.map(transaction => transaction.date)).size;
    const largest = [...expenses].sort((left, right) => right.amount - left.amount || `${right.date}${right.time || ''}`.localeCompare(`${left.date}${left.time || ''}`))[0];
    const retained = income > 0 ? (income - totalExpense) / income * 100 : null;
    const icon = (name: 'trend' | 'calendar' | 'bag' | 'wallet') => {
      const paths = {
        trend: '<path d="M3 17 9 11l4 4 8-9"/><path d="M15 6h6v6"/>',
        calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 11h18"/>',
        bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
        wallet: '<path d="M4 7a3 3 0 0 1 3-3h11v16H7a3 3 0 0 1-3-3V7Z"/><path d="M4 8h15v7H4"/><path d="M15 12h.01"/>',
      };
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
    };
    const row = (name: Parameters<typeof icon>[0], question: string, subtitle: string, value: string, tone = '') => `<div class="a8-insight-row"><span class="a8-insight-icon">${icon(name)}</span><span class="a8-insight-copy"><b>${question}</b><small>${subtitle}</small></span><strong class="a8-insight-value ${tone}">${value}</strong></div>`;
    const changeValue = change === null ? '—' : `${change > 0 ? '+' : ''}${change.toFixed(1)}%`;
    const changeTone = change === null ? '' : change > 0 ? 'red' : 'green';
    const largestSubtitle = largest ? `${categoryName(largest)} · ${formatShortDate(largest.date, period)}` : 'No expense recorded';
    const retainedValue = retained === null ? '—' : `Rs ${retained.toFixed(2)}`;
    const retainedTone = retained === null ? '' : retained < 0 ? 'red' : 'green';
    surface.innerHTML = `<h3>Spending insights</h3><div class="insights a8-insights-questions">${row('trend', 'Am I spending more?', previousExpense > 0 ? 'Compared to previous period.' : 'No previous-period spending data.', changeValue, changeTone)}${row('calendar', 'How often do I spend?', 'Days with recorded expenses.', `${spendingDays} / ${elapsedDays}`)}${row('bag', 'What was my biggest purchase?', largestSubtitle, largest ? money(largest.amount) : '—')}${row('wallet', 'How much am I keeping?', 'For every Rs 100 earned.', retainedValue, retainedTone)}</div>`;
  };
  const applyOverviewCopy = (period: Period) => {
    if (!latestProjection) return;
    const overview = root.querySelector<HTMLElement>('.inner > .surface');
    const previous = latestProjection.data[period].prev;
    const comparison = overview?.querySelector<HTMLElement>(':scope > .divider + .row');
    const supporting = comparison?.nextElementSibling as HTMLElement | null;
    if (!overview || !comparison) return;
    const label = comparison.querySelector<HTMLElement>('.label');
    const value = comparison.querySelector<HTMLElement>('.money');
    if (previous <= 0) {
      if (label) label.textContent = 'Previous period';
      if (value) { value.textContent = '—'; value.classList.remove('green', 'red'); }
      if (supporting?.classList.contains('label')) supporting.textContent = 'No previous-period spending data';
    }
  };
  const decorateChrome = () => {
    decorateCompletedNavigation(root);
    renderDashboardHeader(root, 'Analytics');
    renderDashboardSidebar(root, 'Analytics');
  };
  const decorateDesktopAnalyticsLayout = () => {
    const inner = root.querySelector<HTMLElement>('.inner');
    if (!inner) return;
    const surfaces = [...inner.querySelectorAll<HTMLElement>(':scope > .surface')];
    surfaces.forEach(surface => {
      const title = surface.querySelector('h3')?.textContent?.trim();
      surface.classList.toggle('a8-overview-surface', title === 'Financial overview');
      surface.classList.toggle('a8-trends-surface', title === 'Income & spending trends');
      surface.classList.toggle('a8-category-surface', title === 'Category breakdown');
      surface.classList.toggle('a8-insights-surface', title === 'Spending insights' || title === 'Salary report');
    });
    inner.querySelector<HTMLElement>(':scope > #p13')?.classList.add('a8-payment-panel');
    projectSalaryReport(inner,engine);
  };
  const closeHeaderPopover = () => { root.querySelector<HTMLElement>('.a8-header-pop')?.remove(); closeSharedHeaderPopovers(root); };
  const showHeaderToast = (message: string, positive = true) => showSharedToast(root, message, positive);
  const openAccountPopover = () => {
    root.querySelector<HTMLElement>('.a8-header-pop.calendar')?.remove();
    openSharedAccountMenu(root, action => {
      if (action === 'settings') { navigateCompletedPreview('settings'); return; }
      if (action === 'theme') { const next = resolveTheme(readThemePreference()) === 'dark' ? 'light' : 'dark'; commitTheme(next); return; }
      if (action === 'signout') { openSharedSignOutConfirmation(root, navigateToAuthentication); return; }
      showHeaderToast(action === 'sheets' ? 'Google Sheets is not connected in this isolated preview' : 'Sign out is available when Authentication is integrated', false);
    });
  };
  const playContentMotion = () => {
    if (options.persistentShell || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll<HTMLElement>('.inner > .surface').forEach((surface, index) => {
      surface.classList.remove('a8-content-enter');
      void surface.offsetWidth;
      surface.style.animationDelay = `${Math.min(index, 2) * 35}ms`;
      surface.classList.add('a8-content-enter');
    });
  };
  const attachMotionHooks = () => {
    root.querySelectorAll<HTMLButtonElement>('.period-compact button, .inner > .period button').forEach(button => {
      if (button.dataset.a8MotionHook) return;
      button.dataset.a8MotionHook = 'true';
      // Bind directly to the approved control. Its original handler remains
      // authoritative; this only queues a small visual settle after it runs.
      button.addEventListener('click', () => window.setTimeout(playContentMotion, 0), { signal: abort.signal });
    });
  };
  const renderPaymentDetail = (paymentIndex: number, full = false) => {
    if (!latestProjection) return;
    const dialog = root.querySelector<HTMLElement>('#p13 .dialog');
    if (!dialog) return;
    const period = activePeriod(), method = paymentIndex ? 'Card & Digital' : 'Cash';
    const entries = latestProjection.paymentActivities[period][paymentIndex];
    const amount = latestProjection.payments[period][paymentIndex];
    const rows = entries.map(entry => `<div class="p13activity"><div><b>${escapeHtml(entry.name)}</b><small>${entry.method} · ${entry.date}</small></div><strong>− ${money(entry.amount)}</strong></div>`).join('') || '<p class="label" style="padding:12px 0">No transactions in this period.</p>';
    dialog.dataset.upgraded = '1'; dialog.dataset.methodSheet = '1'; dialog.dataset.runtimePayment = String(paymentIndex);
    dialog.classList.toggle('p13full', full);
    dialog.innerHTML = full
      ? `<div class="p13title"><span></span><h3>${period === 'Week' ? 'Weekly' : period === 'Year' ? 'Yearly' : 'Monthly'} transactions</h3><button class="close" data-close="1" aria-label="Close">×</button></div>${rows}`
      : `<div class="p13title"><span></span><h3>${method} spend details</h3><button class="close" data-close="1" aria-label="Close">×</button></div><div class="p13hero"><div><b>${method}</b><small>Payment method</small></div><strong>${money(amount)}</strong></div><h3 class="p13heading">${period === 'Week' ? 'Weekly' : period === 'Year' ? 'Yearly' : 'Monthly'} transactions</h3>${rows}<button class="p13-method-view" data-runtime-payment="${paymentIndex}">View all transactions →</button>`;
  };
  const syncP13 = (period = activePeriod()) => {
    if (!latestProjection) return;
    runtime.__spendDeskA8P13?.setData(latestProjection.payments);
    runtime.__spendDeskA8P13?.setPeriod(period);
    runtime.__spendDeskA8P13?.setDevice(device());
    runtime.__spendDeskA8P13?.setTheme(resolveTheme(readThemePreference()));
    observedP13 = root.querySelector<HTMLElement>('#p13');
  };
  const sync = () => {
    const transactions = engine.store.getState().workspace?.transactions || [];
    projectionAnchor = workspaceDate() || selectedCalendarAnchor || anchorFrom(transactions); latestProjection = buildProjection(salaryEnabled(engine)?bySource(transactions,salaryFilter):transactions, projectionAnchor);
    bridge.setData(latestProjection.data, latestProjection.activities);
    const period = activePeriod();
    syncP13(period);
    applyPeriodCopy(period); applyOverviewCopy(period); applyInsightCopy(period); decorateChrome(); decorateDesktopAnalyticsLayout(); attachMotionHooks(); renderSimpleAnalytics();
  };
  const setViewport = () => { bridge.setDevice(device()); window.setTimeout(sync, 0); };
  const setTheme = (preference = readThemePreference()) => { bridge.setTheme(resolveTheme(preference)); window.setTimeout(sync, 0); };
  const commitTheme = (preference: 'light' | 'dark' | 'system') => {
    applyThemePreference(preference); engine.settings.setAppearance(preference); setTheme(preference);
  };
  installContextualAddMenu({ root, trigger: () => root.querySelector<HTMLElement>('[data-pop="add"]') || [...root.querySelectorAll<HTMLElement>('.tab')].find(tab => tab.textContent?.trim().toLowerCase() === 'add') || null, items: transactionAddItems, onAction: action => { const next = action as 'cash-in'|'expense'|'bank-sms'; if (options.onContextualAdd) options.onContextualAdd(next); else openContextualTransactionAdd(next); } });
  document.body.dataset.analyticsLive = 'true'; installSharedNativePrecision(root); setViewport(); setTheme(); sync();

  // A8's approved renderer recreates its nested P13 Cash/Card panel whenever
  // a category, legend, sheet, or sort state changes. Rehydrate only that new
  // panel from the same engine projection; this prevents its source demo data
  // from reappearing after an otherwise unrelated A8 interaction.
  const p13Observer = new MutationObserver(() => {
    const current = root.querySelector<HTMLElement>('#p13');
    if (current && current !== observedP13) {
      syncP13();
      const period = activePeriod();
      applyPeriodCopy(period); applyOverviewCopy(period); applyInsightCopy(period); decorateDesktopAnalyticsLayout();
      playContentMotion();
    }
    // The immutable A8 renderer recreates its insights surface after period
    // and theme changes. Reapply the engine-derived rows only when that
    // source surface has replaced them; this avoids a mutation loop.
    if (!root.querySelector('.a8-insights-questions')) applyInsightCopy(activePeriod());
    decorateChrome(); attachMotionHooks();
  });
  p13Observer.observe(root, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (!root.contains(target)) return;
    const sourceControl=target.closest<HTMLButtonElement>('[data-a8-source]');
    if(sourceControl){event.preventDefault();event.stopImmediatePropagation();salaryFilter=sourceControl.dataset.a8Source||'All';selectedBucket=-1;sync();return;}
    const periodControl=target.closest<HTMLButtonElement>('[data-a8-simple-period]');
    if(periodControl){event.preventDefault();event.stopImmediatePropagation();selectedPeriod=periodControl.dataset.a8SimplePeriod as Period;selectedBucket=-1;bridge.setPeriod(selectedPeriod);sync();return;}
    const bucketControl=target.closest<HTMLButtonElement>('[data-a8-bucket]');
    if(bucketControl){event.preventDefault();event.stopImmediatePropagation();const next=Number(bucketControl.dataset.a8Bucket);selectedBucket=selectedBucket===next?-1:next;renderSimpleAnalytics();return;}
    if(target.closest('[data-a8-clear-bucket]')){event.preventDefault();event.stopImmediatePropagation();selectedBucket=-1;renderSimpleAnalytics();return;}
    const route = completedPageFor(target);
    if (route) { event.preventDefault(); event.stopImmediatePropagation(); navigateCompletedPreview(route); return; }
    const paymentMetric = target.closest<HTMLElement>('#p13 .metric[data-detail]');
    if (paymentMetric) { const index = Number(paymentMetric.dataset.detail); window.setTimeout(() => renderPaymentDetail(index), 0); return; }
    const paymentView = target.closest<HTMLElement>('#p13 [data-runtime-payment]');
    if (paymentView) { event.preventDefault(); event.stopImmediatePropagation(); renderPaymentDetail(Number(paymentView.dataset.runtimePayment), true); return; }
    if (target.closest('[data-pop="calendar"]')) { event.preventDefault(); event.stopImmediatePropagation(); openRecordsCalendar(root, { start: selectedCalendarAnchor || projectionAnchor, onApply: ({ start }) => { selectedCalendarAnchor = start || null; selectedBucket=-1; sync(); showHeaderToast(`Analytics updated for ${asDate(start || projectionAnchor).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`); } }); return; }
    if (target.closest('[data-pop="sync"]')) { event.preventDefault(); closeHeaderPopover(); showHeaderToast('Local workspace · external sync disabled', false); return; }
    if (target.closest('[data-pop="account"]')) { event.preventDefault(); openAccountPopover(); return; }
    const button = target.closest<HTMLElement>('[data-theme],[data-period],[data-device]');
    if (!button) return;
    window.setTimeout(() => {
      if (button.dataset.theme) commitTheme(button.dataset.theme as 'light' | 'dark');
      sync();
    }, 0);
  }, { capture: true, signal: abort.signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.querySelector('.a8-header-pop,.sd-native-header-pop')) { event.preventDefault(); closeHeaderPopover(); return; }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const route = completedPageFor(event.target as Element); if (!route) return;
    event.preventDefault(); event.stopImmediatePropagation(); navigateCompletedPreview(route);
  }, { capture: true, signal: abort.signal });
  let lastWorkspace=engine.store.getState().workspace,lastSettings=engine.store.getState().settings;
  const unsubscribe = options.persistentShell ? (()=>{}) : engine.store.subscribe(state => {
    if(state.workspace&&(state.workspace!==lastWorkspace||state.settings!==lastSettings)){lastWorkspace=state.workspace;lastSettings=state.settings;sync();}
  });
  let resizeTimer: number | undefined;
  window.addEventListener('resize', () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(setViewport, 100); }, { signal: abort.signal });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (readThemePreference() === 'system') setTheme('system'); }, { signal: abort.signal });
  const dispose = () => { abort.abort(); p13Observer.disconnect(); unsubscribe(); if (ownsEngine) void engine.dispose(); };
  if (!options.persistentShell) window.addEventListener('pagehide', dispose, { once: true });
  root.dataset.runtimeReady = 'true'; root.dataset.runtimeRenderer = 'native-html';
  return { dispose, update: sync };
}

function escapeHtml(value: string) {
  const node = document.createElement('span'); node.textContent = value; return node.innerHTML;
}

if (!document.documentElement.dataset.nativeShellPreview) void mountAnalyticsRuntime().catch(error => {
  console.error('Analytics initialization failed', error);
  const root = document.getElementById('a8'); if (!root) return;
  root.dataset.runtimeError = 'true';
  root.insertAdjacentHTML('beforeend', '<div class="analytics-runtime-error" role="alert"><section><h2>Analytics unavailable</h2><p>Local data could not be prepared. Reload to try again.</p></section></div>');
});
