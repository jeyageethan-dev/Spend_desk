import http from 'node:http';
import WebSocket from 'ws';

const pages = ['dashboard','records','analytics','lending','settings','integrations'];
const widths = [320,390,768,820,834,1024,1440];
const get = url => new Promise((resolve, reject) => http.get(url, response => { let text=''; response.on('data', c => text += c); response.on('end', () => resolve(JSON.parse(text))); }).on('error', reject));
const list = await get('http://127.0.0.1:9231/json/list');
const ws = new WebSocket((list.find(tab => tab.type === 'page') || list[0]).webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.on('message', raw => { const message=JSON.parse(raw); if(message.id&&pending.has(message.id)){pending.get(message.id)(message);pending.delete(message.id);} });
await new Promise(resolve => ws.once('open', resolve));
const call = (method, params={}) => new Promise((resolve,reject)=>{ const n=++id; const timer=setTimeout(()=>reject(new Error(method)),12000); pending.set(n,message=>{clearTimeout(timer);message.error?reject(new Error(message.error.message)):resolve(message.result)});ws.send(JSON.stringify({id:n,method,params})); });
const measure = () => call('Runtime.evaluate',{expression:`(()=>{const q=s=>document.querySelector(s);const b=e=>{if(!e)return null;const x=e.getBoundingClientRect();return [Math.round(x.x),Math.round(x.y),Math.round(x.width),Math.round(x.height)]};return {url:location.pathname,app:b(q('#sd5 .app,#m15 .app,#a8 .app,#final6 .app,#sc1 .app,#sdc1 .app')),header:b(q('.header')),bottom:b(q('.sd-dashboard-bottom')||q('.main>.tabs,.main>.bottom')),side:b(q('aside,.side,.sidebar')),main:b(q('.content,.workspace,.main>main')),scroll:[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.body.scrollHeight,document.body.clientHeight],theme:document.documentElement.className}})()`,returnByValue:true}).then(r=>r.result.value);
await call('Page.enable'); await call('Runtime.enable');
const result = {};
for (const theme of ['light', 'dark']) {
  result[theme] = {};
  for(const width of widths){
    result[theme][width]={};
    await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600});
    for(const page of pages){
      await call('Page.navigate',{url:`http://127.0.0.1:4174/${page}.html`});
      await new Promise(resolve=>setTimeout(resolve,300));
      await call('Runtime.evaluate',{expression:`localStorage.setItem('spenddesk_theme','${theme}');document.documentElement.classList.toggle('dark','${theme}'==='dark');document.documentElement.classList.toggle('sd-theme-prepaint-dark','${theme}'==='dark');document.documentElement.style.colorScheme='${theme}'`});
      await new Promise(resolve=>setTimeout(resolve,120));
      result[theme][width][page]=await measure();
    }
  }
}
console.log(JSON.stringify(result,null,2)); ws.close();
