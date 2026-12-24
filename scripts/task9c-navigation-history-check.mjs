import http from 'node:http';
import WebSocket from 'ws';

const get = url => new Promise((resolve, reject) => http.get(url, response => { let body=''; response.on('data', c => body += c); response.on('end', () => resolve(JSON.parse(body))); }).on('error', reject));
const pages = await get('http://127.0.0.1:9231/json/list');
const socket = new WebSocket((pages.find(page => page.type === 'page') || pages[0]).webSocketDebuggerUrl);
let number = 0; const responses = new Map();
socket.on('message', raw => { const message=JSON.parse(raw); if(message.id&&responses.has(message.id)){responses.get(message.id)(message);responses.delete(message.id);} });
await new Promise(resolve => socket.once('open', resolve));
const call = (method, params={}) => new Promise((resolve,reject)=>{const id=++number;const timer=setTimeout(()=>reject(new Error(method)),12000);responses.set(id,message=>{clearTimeout(timer);message.error?reject(new Error(message.error.message)):resolve(message.result)});socket.send(JSON.stringify({id,method,params}));});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const value = expression => call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}).then(result=>result.result.value);
const shell = () => value(`(()=>{const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};return {path:location.pathname,header:b('.header'),nav:b('.sd-dashboard-bottom')||b('.main>.tabs,.main>.bottom'),root:b('#sd5 .app,#m15 .app,#a8 .app,#final6 .app,#sc1 .app,#sdc1 .app'),theme:document.documentElement.className}})()`);
await call('Page.enable'); await call('Runtime.enable');
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
const result = { rapid: [], history: {} };
for (const route of ['dashboard','records','analytics','lending','settings','integrations','dashboard']) {
  await call('Page.navigate',{url:`http://127.0.0.1:4174/${route}.html`}); await wait(260); result.rapid.push(await shell());
}
await call('Page.navigate',{url:'http://127.0.0.1:4174/dashboard.html'}); await wait(360);
await call('Page.navigate',{url:'http://127.0.0.1:4174/records.html'}); await wait(360);
await value('history.back()'); await wait(500); result.history.back = await shell();
await value('history.forward()'); await wait(500); result.history.forward = await shell();
console.log(JSON.stringify(result,null,2)); socket.close();
