import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import WebSocket from 'ws';

const origin = 'http://127.0.0.1:4174';
const output = path.resolve('docs/product-redesign/visual-comparisons/task-9c4/navigation-audit');
const request = url => new Promise((resolve, reject) => http.get(url, response => {
  let body = ''; response.on('data', chunk => { body += chunk; });
  response.on('end', () => resolve(JSON.parse(body)));
}).on('error', reject));

async function tab() {
  const pages = await request('http://127.0.0.1:9231/json/list');
  const page = pages.find(item => item.type === 'page') || pages[0];
  return page.webSocketDebuggerUrl;
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const socket = new WebSocket(await tab());
  let sequence = 0;
  const waiting = new Map();
  const events = new Map();
  socket.on('message', raw => {
    const message = JSON.parse(raw);
    if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
    if (message.method && events.has(message.method)) events.get(message.method)(message.params);
  });
  await new Promise(resolve => socket.once('open', resolve));
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`Timeout: ${method}`)); }, 12000);
    waiting.set(id, message => { clearTimeout(timer); message.error ? reject(new Error(message.error.message)) : resolve(message.result); });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = expression => call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then(result => result.result.value);
  const shot = async label => {
    const data = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await fs.writeFile(path.join(output, `${label}.png`), Buffer.from(data.data, 'base64'));
  };
  await call('Page.enable'); await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await call('Page.navigate', { url: `${origin}/dashboard.html` });
  await new Promise(resolve => setTimeout(resolve, 900));
  const rects = () => evaluate(`(()=>{const q=s=>document.querySelector(s);const r=e=>e?(()=>{const b=e.getBoundingClientRect();const c=getComputedStyle(e);return {x:b.x,y:b.y,w:b.width,h:b.height,display:c.display,transform:c.transform,transition:c.transition,opacity:c.opacity}})():null;const root=q('#sd5,#m15,#a8,#final6,#sc1,#sdc1');return {url:location.pathname,root:r(root),header:r(q('.header')),bottom:r(q('.tabs,.bottom')),side:r(q('aside,.side,.sidebar')),main:r(q('.content,.workspace,.main > main')),html:{className:document.documentElement.className,fontSize:getComputedStyle(document.documentElement).fontSize,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth},body:{bg:getComputedStyle(document.body).backgroundColor,scrollHeight:document.body.scrollHeight,clientHeight:document.body.clientHeight}}})()`);
  await shot('before-dashboard');
  const before = await rects();
  const frames = [];
  await call('Page.startScreencast', { format: 'png', quality: 100, everyNthFrame: 1 });
  let frameCount = 0;
  events.set('Page.screencastFrame', async frame => {
    frameCount += 1;
    if ([1, 2, 3, 5, 8, 12, 18].includes(frameCount)) await fs.writeFile(path.join(output, `before-nav-${String(frameCount).padStart(2, '0')}.png`), Buffer.from(frame.data, 'base64'));
    socket.send(JSON.stringify({ id: ++sequence, method: 'Page.screencastFrameAck', params: { sessionId: frame.sessionId } }));
  });
  await evaluate(`location.assign('${origin}/records.html')`);
  for (const delay of [0, 16, 40, 80, 140, 220, 420, 800]) { await new Promise(resolve => setTimeout(resolve, delay || 1)); frames.push({ delay, value: await rects() }); }
  await call('Page.stopScreencast');
  await shot('after-records');
  await fs.writeFile(path.join(output, 'before-navigation-metrics.json'), JSON.stringify({ before, frames }, null, 2));
  socket.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
