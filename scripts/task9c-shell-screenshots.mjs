import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import WebSocket from 'ws';

const request = url => new Promise((resolve, reject) => http.get(url, response => { let text=''; response.on('data', c => text += c); response.on('end', () => resolve(JSON.parse(text))); }).on('error', reject));
const targets = await request('http://127.0.0.1:9231/json/list');
const socket = new WebSocket((targets.find(tab => tab.type === 'page') || targets[0]).webSocketDebuggerUrl);
let id=0; const pending=new Map();
socket.on('message', raw=>{const m=JSON.parse(raw);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}});
await new Promise(resolve=>socket.once('open',resolve));
const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>reject(new Error(method)),12000);pending.set(n,m=>{clearTimeout(timer);m.error?reject(new Error(m.error.message)):resolve(m.result)});socket.send(JSON.stringify({id:n,method,params}))});
const output=path.resolve('docs/product-redesign/visual-comparisons/task-9c4/navigation-audit/sidebar-screenshots');
await fs.mkdir(output,{recursive:true}); await call('Page.enable'); await call('Runtime.enable');
for(const width of [768,1024,1440]) for(const page of ['dashboard','records','analytics','lending','settings','integrations']){
  await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:`http://127.0.0.1:4174/${page}.html`});
  await new Promise(resolve=>setTimeout(resolve,360));
  const image=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(output,`${width}-${page}.png`),Buffer.from(image.data,'base64'));
}
socket.close();
