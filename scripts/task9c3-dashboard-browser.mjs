import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import WebSocket from 'ws';

const port = Number(process.env.TASK9C3_CDP_PORT || 9229);
const out = path.resolve('docs/product-redesign/visual-comparisons/task-9c3');
const reference = 'file:///Volumes/APPLE%20SSD/Development%20%26%20Projects/Projects/spend-desk-task-9c/design%20refrence%20html/SpendDesk-Dashboard-V5-Original.html';
const integrated = 'http://127.0.0.1:4174/design%20refrence%20html/SpendDesk-Dashboard-V5-Original.html';
const comparison = `${integrated}?preview=1`;
const sizes = [[320, 900], [390, 900], [750, 980], [1024, 1000], [1440, 1100]];

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find((item) => item.type === 'page');
if (!target) throw new Error('No isolated Chrome page is available.');
const socket = new WebSocket(target.webSocketDebuggerUrl);
let serial = 0;
const pending = new Map();
const events = [];
await new Promise((resolve, reject) => {
  socket.once('open', resolve);
  socket.once('error', reject);
});
socket.on('message', (buffer) => {
  const message = JSON.parse(buffer.toString());
  if (message.id) {
    const request = pending.get(message.id);
    pending.delete(message.id);
    message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
  } else events.push(message);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++serial;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Page evaluation failed.');
  return result.result.value;
};
const go = async (url) => {
  await send('Page.navigate', { url });
  await wait(900);
  await evaluate('document.readyState');
};
const screenshot = async (file) => {
  const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await fs.writeFile(path.join(out, file), Buffer.from(result.data, 'base64'));
};

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
await fs.mkdir(out, { recursive: true });
// Deterministic, isolated browser fixture: never reuse a user profile or a
// prior local demo workspace for comparison evidence.
await go(integrated);
await evaluate('localStorage.clear()');
await go('about:blank');

const results = { consoleErrors: [], screenshots: [], checks: {} };
for (const [width, height] of sizes) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await go(reference);
  await screenshot(`reference-${width}-light.png`);
  results.screenshots.push(`reference-${width}-light.png`);
  await evaluate("document.querySelector('[data-theme=dark]')?.click()");
  await wait(250);
  await screenshot(`reference-${width}-dark.png`);
  results.screenshots.push(`reference-${width}-dark.png`);

  await go(comparison);
  await evaluate("localStorage.setItem('spenddesk_theme','light')");
  await go(comparison);
  await wait(700);
  const ready = await evaluate("document.querySelector('#sd5')?.dataset.runtimeReady");
  if (ready !== 'true') throw new Error(`Dashboard adapter was not ready at ${width}px.`);
  await screenshot(`integrated-${width}-light.png`);
  results.screenshots.push(`integrated-${width}-light.png`);
  await evaluate("document.querySelector('[data-theme=dark]')?.click()");
  await wait(250);
  await screenshot(`integrated-${width}-dark.png`);
  results.screenshots.push(`integrated-${width}-dark.png`);
}

for (const [width, height] of sizes) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await go(integrated);
  await evaluate("localStorage.setItem('spenddesk_theme','light')");
  await go(integrated);
  await wait(250);
  await screenshot(`runtime-${width}-light.png`);
  await evaluate("document.querySelector('[data-theme=dark]')?.click()");
  await wait(120);
  await screenshot(`runtime-${width}-dark.png`);
}

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
await go(integrated);
await wait(700);
// This is deliberately synchronous: in headless Chrome an unresolved service-worker
// promise can prevent the CDP test from completing even though the page is usable.
// A controlled page is the browser-level proof that the local worker is active.
const offlineWorkerReady = await evaluate("Boolean(navigator.serviceWorker && navigator.serviceWorker.controller)");
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0, connectionType: 'none' });
await send('Page.reload', { ignoreCache: false });
await wait(700);
const offlineReloadWorks = await evaluate("document.querySelector('#sd5')?.dataset.runtimeReady === 'true'");
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'none' });
await go(integrated);
await wait(250);
const liveDateCorrect = await evaluate(`(() => {
  const now=new Date();
  const month=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'}).format(now);
  const date=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  return document.querySelector('#sd5')?.textContent.includes(month) && document.querySelector('[data-dialog="Cash In"]') && date;
})()`);
await evaluate("document.querySelector('[data-dialog=\"Cash In\"]')?.click()");
await wait(180);
await screenshot('integrated-390-cash-in-open.png');
const cashOpen = await evaluate("Boolean(document.querySelector('#sd5amount'))");
const formDateCorrect = await evaluate("document.querySelector('input[type=date]')?.value === new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)");
const dialogA11y = await evaluate("document.querySelector('.c1x-sheet')?.getAttribute('role') === 'dialog' && document.querySelector('.c1x-sheet')?.getAttribute('aria-modal') === 'true'");
const paymentSegmented = await evaluate("Boolean(document.querySelector('.sd5-pay-seg [data-sd5-payment=Cash]'))");
await evaluate("document.querySelector('[data-sd5-payment=Card]')?.click()");
const paymentSegmentedWorks = await evaluate("document.querySelector('#sd5payment')?.value === 'Card' && document.querySelector('[data-sd5-payment=Card]')?.classList.contains('selected')");
await evaluate(`(() => { const input=document.querySelector('#sd5receipt'); const data=new DataTransfer(); data.items.add(new File(['receipt'], 'receipt.png', {type:'image/png'})); input.files=data.files; input.dispatchEvent(new Event('change',{bubbles:true})); })()`);
await wait(120);
const receiptReady = await evaluate("Boolean(document.querySelector('.sd5-receipt img')) && document.querySelector('.sd5-receipt-state')?.textContent === 'Attachment ready to save'");
await evaluate("document.querySelector('[data-act=\"save\"]')?.click()");
await wait(80);
const validationShown = await evaluate("document.querySelector('#sd5error')?.textContent === 'Enter amount and description'");
await evaluate("document.querySelector('#sd5amount').value='1250';document.querySelector('#sd5desc').value='Pilot cash in';document.querySelector('[data-act=\"save\"]')?.click()");
await wait(300);
const cashSaved = await evaluate("document.querySelector('#sd5')?.textContent.includes('Pilot cash in')");
await evaluate("document.querySelector('[data-dialog=\"Expense\"]')?.click()");
await wait(180);
await screenshot('integrated-390-expense-open.png');
await evaluate("document.querySelector('.c1x-cat:nth-child(2)')?.click();document.querySelector('#sd5amount').value='325';document.querySelector('#sd5desc').value='Pilot expense';document.querySelector('[data-act=\"save\"]')?.click()");
await wait(300);
const expenseSaved = await evaluate("document.querySelector('#sd5')?.textContent.includes('Pilot expense')");
const expenseError = await evaluate("document.querySelector('#sd5error')?.textContent || ''");
await evaluate("document.querySelector('[data-pop=filter]')?.click()");
await wait(80);
await evaluate("document.querySelector('[data-payment=Cash]')?.click()");
await wait(100);
const filterChipShown = await evaluate("Boolean(document.querySelector('[data-sd5-filter-chip=payment]'))");
await evaluate("document.querySelector('[data-sd5-filter-chip=payment]')?.click()");
await wait(100);
const filterChipRemoved = await evaluate("!document.querySelector('[data-sd5-filter-chip=payment]')");
const telegramAccurate = await evaluate("document.querySelector('.telegram .row:last-child')?.textContent === 'Not connected'");
await go(integrated);
await wait(700);
const persisted = await evaluate("document.querySelector('#sd5')?.textContent.includes('Pilot cash in') && document.querySelector('#sd5')?.textContent.includes('Pilot expense')");
await screenshot('integrated-390-persisted-reload.png');
await wait(80);
const enhancedRows = await evaluate("document.querySelectorAll('.records-enhanced .transaction').length");
const stableRowIds = await evaluate("[...document.querySelectorAll('.records-enhanced .transaction')].every(row=>Boolean(row.dataset.engineId))");
await evaluate("document.querySelector('.records-enhanced .transaction')?.click()");
await wait(180);
await screenshot('integrated-390-transaction-details.png');
const detailsOpen = await evaluate("Boolean(document.querySelector('.sd5-sheet-overlay.open'))");
const detailDataCorrect = await evaluate("(() => { const row=document.querySelector('.records-enhanced .transaction'); const date=row?.dataset.engineId && document.querySelectorAll('.sd5-sheet-details b')[2]?.textContent; const time=document.querySelectorAll('.sd5-sheet-details b')[3]?.textContent; return Boolean(date && time && time !== '10:42 AM'); })()");
await evaluate("document.querySelector('[data-sd5-sheet-delete]')?.click()");
await wait(80);
const confirmationOpen = await evaluate("Boolean(document.querySelector('.sd5-delete-confirm'))");
await evaluate("document.querySelector('[data-sd5-confirm-delete]')?.click()");
await wait(250);
const deleted = await evaluate("!document.querySelector('#sd5')?.textContent.includes('Pilot expense')");
await evaluate("document.querySelector('[data-theme=dark]')?.click()");
await wait(100);
await go(integrated);
await wait(700);
const darkPersisted = await evaluate("Boolean(document.querySelector('#sd5 .app.dark'))");
const requestUrls = events.filter((event) => event.method === 'Network.requestWillBeSent').map((event) => event.params.request.url);
const productionRequests = requestUrls.filter((url) => !url.startsWith('http://127.0.0.1:4174/') && !url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('devtools:'));
results.checks = { offlineWorkerReady, offlineReloadWorks, liveDateCorrect, cashOpen, formDateCorrect, dialogA11y, paymentSegmented, paymentSegmentedWorks, receiptReady, validationShown, cashSaved, expenseSaved, filterChipShown, filterChipRemoved, telegramAccurate, persisted, enhancedRows, stableRowIds, detailsOpen, detailDataCorrect, confirmationOpen, deleted, darkPersisted, expenseError };
results.networkRequests = requestUrls;
results.productionRequests = productionRequests;
const rawConsoleErrors = events.filter((event) => event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error').map((event) => event.params.args.map((arg) => arg.value || arg.description).join(' '));
// The forced offline reload intentionally breaks Vite's development HMR socket.
// Keep it as evidence, but do not misclassify that expected transport warning as
// an application runtime error.
results.expectedOfflineWarnings = rawConsoleErrors.filter((message) => message.includes('[vite] failed to connect to websocket'));
results.consoleErrors = rawConsoleErrors.filter((message) => !message.includes('[vite] failed to connect to websocket'));
await fs.writeFile(path.join(out, 'browser-results.json'), JSON.stringify(results, null, 2));
socket.close();
if (![offlineWorkerReady, offlineReloadWorks, liveDateCorrect, cashOpen, formDateCorrect, dialogA11y, paymentSegmented, paymentSegmentedWorks, receiptReady, validationShown, cashSaved, expenseSaved, filterChipShown, filterChipRemoved, telegramAccurate, persisted, stableRowIds, detailsOpen, detailDataCorrect, confirmationOpen, deleted, darkPersisted].every(Boolean)) throw new Error(`Dashboard interaction checks failed: ${JSON.stringify(results.checks)}`);
if (results.consoleErrors.length) throw new Error(`Browser console errors: ${results.consoleErrors.join(' | ')}`);
if (productionRequests.length) throw new Error(`Unexpected non-local browser requests: ${productionRequests.join(' | ')}`);
console.log(JSON.stringify(results, null, 2));
