import fs from 'node:fs/promises';
import path from 'node:path';
import { events, evaluate, go, send, shot, socket, wait } from './dashboard-cdp.mjs';

const out = path.resolve('docs/product-redesign/visual-comparisons/task-9c3-2');
const runtime = 'http://127.0.0.1:4174/dashboard.html';
const reference = 'http://127.0.0.1:4174/design%20refrence%20html/SpendDesk-Dashboard-V5-Original.html';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLz6wAAAABJRU5ErkJggg==';
const results = { checks: {}, screenshots: [], consoleErrors: [], productionRequests: [] };
const setViewport = async (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const capture = async (file) => { await shot(path.join(out, file)); results.screenshots.push(file); };
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);

try {
  await fs.mkdir(out, { recursive: true });
  await evaluate(`Promise.all([
    navigator.serviceWorker.getRegistrations().then(items => Promise.all(items.map(item => item.unregister()))),
    caches.keys().then(keys => Promise.all(keys.map(key => caches.delete(key))))
  ])`);
  await go(runtime);
  await evaluate('localStorage.clear()');

  for (const [width, height] of [[320, 900], [390, 900], [750, 980], [1024, 1000], [1440, 1100]]) {
    await setViewport(width, height);
    await go(reference);
    await capture(`reference-${width}-light.png`);
    await click('[data-theme="dark"]');
    await wait(260);
    await capture(`reference-${width}-dark.png`);
    await go(`${runtime}?viewport=${width}`);
    await wait(300);
    await capture(`runtime-${width}-light.png`);
    await click('[data-theme="dark"]');
    await wait(280);
    await capture(`runtime-${width}-dark.png`);
  }

  await setViewport(390, 900);
  await go(`${runtime}?checks=1`);
  await wait(400);
  results.checks.hydratedRows = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('#sd5list > .transaction')];
    return document.querySelector('#sd5')?.dataset.runtimeReady === 'true' && rows.length === 5 && rows.every(row => Boolean(row.dataset.engineId));
  })()`);
  results.checks.recordsPresentation = await evaluate(`(() => {
    const panel = document.querySelector('.records-enhanced');
    return panel?.querySelector('b')?.textContent === 'Records' && getComputedStyle(panel.querySelector('.search')).display === 'none' && panel.querySelectorAll('.filters .chip').length === 4;
  })()`);
  await evaluate('document.querySelector(".records-enhanced").dataset.stabilityProbe = "preserved"');
  await click('[data-pop="filter"]'); await wait(80); await click('[data-payment="Card"]'); await wait(320);
  results.checks.filterChip = await evaluate(`document.querySelector('.sd5-filter-chip')?.textContent.includes('Card') && Boolean(document.querySelector('.sd5-clear-filters'))`);
  await capture('runtime-390-card-filter.png');
  await click('.sd5-filter-chip'); await wait(620);
  results.checks.filterRemovalStable = await evaluate(`document.querySelector('.records-enhanced')?.dataset.stabilityProbe === 'preserved' && !document.querySelector('.sd5-filter-chips') && document.querySelectorAll('#sd5list > .transaction').length === 5`);

  await click('[data-pop="calendar"]'); await wait(320);
  results.checks.mobileCalendar = await evaluate(`(() => { const layer=document.querySelector('.sd5-calendar-layer'), pop=layer?.querySelector('.calendar'); return Boolean(pop && getComputedStyle(layer).placeItems === 'center' && pop.getBoundingClientRect().width <= innerWidth - 20); })()`);
  await capture('runtime-390-header-calendar.png');
  await click('.sd5-calendar-layer [data-act="closepop"]'); await wait(260);

  await click('[data-dialog="Expense"]'); await wait(420);
  results.checks.formAndSegments = await evaluate(`(() => {
    const amount=document.querySelector('#sd5amount'), payment=document.querySelector('[data-pay="Cash"]'), expense=document.querySelector('.c1x-seg .selected');
    return Boolean(amount && document.querySelector('[data-form-date]') && payment?.classList.contains('selected') && expense?.textContent.includes('Expense'));
  })()`);
  await evaluate(`document.querySelector('#sd5amount').value='0'; document.querySelector('[data-act="save"]').click()`); await wait(100);
  results.checks.contextualValidation = await evaluate(`document.querySelector('#sd5amount-error')?.textContent.includes('greater than zero') && document.activeElement?.id === 'sd5amount'`);
  await evaluate(`(() => { const amount=document.querySelector('#sd5amount'); amount.value='123.45'; amount.dispatchEvent(new Event('input',{bubbles:true})); })()`); await wait(100);
  results.checks.amountClear = await evaluate(`document.querySelector('.sd5-clear-amount')?.classList.contains('visible')`);
  await click('[data-clear-amount]');
  results.checks.amountClearWorks = await evaluate(`document.querySelector('#sd5amount')?.value === ''`);
  await evaluate(`(() => { const amount=document.querySelector('#sd5amount'); amount.value='123.45'; amount.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await click('[data-form-date]'); await wait(160);
  results.checks.formCalendar = await evaluate(`Boolean(document.querySelector('.sd5-calendar-layer .calendar'))`);
  await click('.sd5-calendar-layer [data-act="done"]'); await wait(280);
  results.checks.calendarFocusRestore = await evaluate(`document.activeElement?.matches('[data-form-date]') === true`);
  await evaluate(`(() => { const bytes=Uint8Array.from(atob('${png}'), char => char.charCodeAt(0)); const file=new File([bytes],'receipt.png',{type:'image/png'}); const input=document.querySelector('#sd5receipt'); const transfer=new DataTransfer(); transfer.items.add(file); input.files=transfer.files; input.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await wait(380);
  results.checks.receiptAttachment = await evaluate(`Boolean(document.querySelector('.sd5-receipt-row img')) && document.querySelector('.sd5-receipt-row')?.textContent.includes('Receipt attached')`);
  await capture('runtime-390-expense-receipt.png');
  await click('[data-act="save"]'); await wait(320);
  results.checks.notesOptionalSave = await evaluate(`!document.querySelector('.c1x-sheet') && [...document.querySelectorAll('#sd5list .transaction')].some(row => row.textContent.includes('123.45'))`);
  const motionSample = await evaluate(`(() => { const node=document.querySelectorAll('.metrics .value')[1]; return { current:node?.textContent, target:node?.dataset.authoritativeValue }; })()`);
  await wait(620);
  results.checks.financialMotionTarget = await evaluate(`(() => { const node=document.querySelectorAll('.metrics .value')[1]; return Boolean(node?.dataset.authoritativeValue) && node.textContent === 'Rs ' + Number(node.dataset.authoritativeValue).toLocaleString('en-LK',{maximumFractionDigits:2}); })()`);
  results.checks.financialMotionObserved = Boolean(motionSample.target) && motionSample.current !== 'Rs ' + Number(motionSample.target).toLocaleString('en-LK',{maximumFractionDigits:2});

  const receiptRow = await evaluate(`([...document.querySelectorAll('#sd5list .transaction')].find(row => row.textContent.includes('123.45'))?.dataset.engineId) || ''`);
  await evaluate(`document.querySelector('#sd5list > .transaction[data-engine-id="${receiptRow}"]')?.click()`); await wait(260);
  results.checks.detailSheet = await evaluate(`Boolean(document.querySelector('.sd5-sheet-overlay.open'))`);
  await click('[data-sd5-sheet-edit]'); await wait(1000);
  results.checks.receiptPersistence = await evaluate(`(() => {
    const all = JSON.parse(localStorage.getItem('money_tracker_transactions_v2_guest') || '[]');
    const saved = all.find(transaction => transaction.id === '${receiptRow}');
    return Boolean(saved?.receiptImage && saved?.receiptMetadata?.name && document.querySelector('.c1x-sheet'));
  })()`);
  await click('[data-act="closedialog"]'); await wait(320);

  // Delete confirmation performs actual engine deletion, then verifies reload persistence.
  await evaluate(`document.querySelector('#sd5list > .transaction[data-engine-id="${receiptRow}"]')?.click()`); await wait(200);
  await click('[data-sd5-sheet-delete]'); await wait(160);
  results.checks.deleteConfirmation = await evaluate(`Boolean(document.querySelector('.sd5-delete-confirm [data-sd5-confirm-delete]'))`);
  await click('[data-sd5-confirm-delete]'); await wait(700);
  results.checks.deletePersists = await evaluate(`!document.querySelector('#sd5list > .transaction[data-engine-id="${receiptRow}"]')`);

  await click('[data-theme="dark"]'); await wait(280); await go(`${runtime}?persist-theme=1`); await wait(400);
  results.checks.themePersistence = await evaluate(`document.querySelector('.app')?.classList.contains('dark') === true`);
  await capture('runtime-390-dark-final.png');

  await setViewport(1024, 1000); await go(`${runtime}?desktop-calendar=1`); await click('[data-pop="calendar"]'); await wait(240);
  results.checks.desktopCalendarPosition = await evaluate(`getComputedStyle(document.querySelector('.sd5-calendar-layer')).backgroundColor === 'rgba(0, 0, 0, 0)'`);
  await capture('runtime-1024-header-calendar.png');
  await click('.sd5-calendar-layer [data-act="closepop"]');

  const requestUrls = events.filter(event => event.method === 'Network.requestWillBeSent').map(event => event.params.request.url);
  results.productionRequests = requestUrls.filter(url => !url.startsWith('http://127.0.0.1:4174/') && !url.startsWith('data:') && !url.startsWith('devtools:'));
  results.consoleErrors = events.filter(event => event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error').map(event => event.params.args.map(arg => arg.value || arg.description).join(' ')).filter(message => !message.includes('[vite] failed to connect'));
  await fs.writeFile(path.join(out, 'browser-results.json'), JSON.stringify(results, null, 2));
  const passed = Object.values(results.checks).every(Boolean) && results.consoleErrors.length === 0 && results.productionRequests.length === 0;
  if (!passed) throw new Error(JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  socket.close();
}
