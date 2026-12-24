import type { HtmlRuntimeState } from './contracts';
import { reducedMotion, motion, interpolateMoney, triggerHaptic } from './motion';

// Idle is not proof of cloud synchronization: native preview is local-first.
export type SyncVisual = 'local'|'queued'|'syncing'|'offline'|'error';
export function syncVisual(state: Pick<HtmlRuntimeState,'sync'|'recovery'>, online: boolean): SyncVisual {
  if (!online || state.recovery.offline || state.sync.phase === 'offline') return 'offline';
  if (state.sync.phase === 'syncing') return 'syncing';
  if (state.sync.phase === 'error') return 'error';
  if (state.sync.phase === 'queued' || state.sync.pendingTransactionWrites || state.sync.pendingLendWrites || state.sync.settingsDirty) return 'queued';
  return 'local';
}
const syncIcons: Record<SyncVisual,string> = {
  local:'<path d="M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6M4 14a8 8 0 0 0 14 4l3-3m0 6v-6h-6"/>',
  queued:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  syncing:'<path d="M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6M4 14a8 8 0 0 0 14 4l3-3m0 6v-6h-6"/>',
  offline:'<path d="m3 3 18 18M4 10a13 13 0 0 1 3-2m4-1a13 13 0 0 1 9 3M8 15a6 6 0 0 1 8 0M12 19h.01"/>',
  error:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4v.1"/>'
};
export function updateSmartSync(shell: HTMLElement,state: HtmlRuntimeState) {
  const button=shell.querySelector<HTMLButtonElement>('.ns-header [data-pop="sync"]'); if(!button)return;
  const phase=syncVisual(state,navigator.onLine);
  const label={local:'Local workspace · cloud sync not confirmed',queued:'Changes saved locally · pending sync',syncing:'Sync in progress',offline:'Offline · local workspace',error:'Sync failed'}[phase];
  if(button.dataset.sd112Sync===phase)return;
  button.dataset.sd112Sync=phase;button.title=label;button.setAttribute('aria-label',label);
  const svg=button.querySelector('svg');if(svg)svg.innerHTML=syncIcons[phase];
}

type AmountEntry={node:Text; target:string; displayed:string; value:number; frame:number};
// Animate only known summary labels, preserving the original currency span,
// precision, and true source text. Never animate inputs or selected record IDs.
export function parseAmountText(text:string){
  const m=text.match(/^(\s*(?:[+−-]\s*)?(?:Rs\s*)?)(\d[\d,]*(?:\.\d{1,2})?)(\s*)$/);if(!m)return null;
  const value=Number(m[2].replace(/,/g,''));if(!Number.isFinite(value))return null;
  return {prefix:m[1],value,suffix:m[3],precision:(m[2].split('.')[1]||'').length};
}
const summarySelectors='#m15 .summary .amount,#m15 .summary .net,#final6 .summary .money,#a8 .a8-overview-surface .value,#a8 .a8-overview-surface .row .money,#a8 #p13 .metrics .amount';
export function installValueMotion(host:HTMLElement){
  const amounts=new Map<string,AmountEntry>();
  let chart:{signature:string;bars:{x:number;y:number;h:number;w:number;fill:string}[];node:SVGSVGElement;animation:Animation[]}|undefined;
  let raf=0;let lastRoute='';
  function update(){raf=0;const route=host.querySelector<HTMLElement>('.ns-route.is-active');if(!route)return;
    if(lastRoute!==route.id){amounts.forEach(x=>{cancelAnimationFrame(x.frame);if(x.node.isConnected&&x.node.data===x.displayed)x.node.data=x.target;});amounts.clear();chart?.animation.forEach(a=>a.cancel());chart=undefined;lastRoute=route.id;}
    route.querySelectorAll<HTMLElement>(summarySelectors).forEach((el,index)=>{
      const node=[...el.childNodes].filter((n):n is Text=>n.nodeType===Node.TEXT_NODE).find(n=>parseAmountText(n.data));if(!node)return;
      const key=route.id+':'+index,old=amounts.get(key);if(old?.node===node&&node.data===old.displayed)return;
      const parsed=parseAmountText(node.data);if(!parsed)return;
      const target=node.data; if(old)cancelAnimationFrame(old.frame);
      const oldParsed=old&&parseAmountText(old.target);
      el.setAttribute('aria-label',el.textContent?.trim()||target.trim());
      const entry:AmountEntry={node,target,displayed:target,value:parsed.value,frame:0};amounts.set(key,entry);
      if(!old||!oldParsed||oldParsed.prefix!==parsed.prefix||old.value===parsed.value||reducedMotion())return;
      const from=old.value,start=performance.now();
      const tick=(now:number)=>{if(amounts.get(key)!==entry||!node.isConnected||node.data!==entry.displayed)return;const p=Math.min(1,(now-start)/350);entry.value=interpolateMoney(from,parsed.value,p);entry.displayed=p===1?target:parsed.prefix+entry.value.toLocaleString('en-LK',{minimumFractionDigits:parsed.precision,maximumFractionDigits:parsed.precision})+parsed.suffix;node.data=entry.displayed;if(p<1)entry.frame=requestAnimationFrame(tick);};
      entry.frame=requestAnimationFrame(tick);
    });
    const svg=route.querySelector<SVGSVGElement>('#a8 svg.chart');if(!svg||chart?.node===svg)return;
    const nodes=[...svg.querySelectorAll<SVGRectElement>('rect.bar')];
    const bars=nodes.map(n=>({x:Number(n.getAttribute('x')),y:Number(n.getAttribute('y')),h:Number(n.getAttribute('height')),w:Number(n.getAttribute('width')),fill:n.getAttribute('fill')||''}));
    const signature=[...svg.querySelectorAll('text')].map(n=>n.textContent).join('|');
    const prev=chart;prev?.animation.forEach(a=>a.cancel());chart={signature,bars,node:svg,animation:[]};
    if(!prev||reducedMotion()||(JSON.stringify(prev.bars)===JSON.stringify(bars)&&prev.signature===signature))return;
    if(prev.signature===signature&&prev.bars.length===bars.length&&bars.every((b,i)=>b.x===prev.bars[i].x&&b.w===prev.bars[i].w&&b.fill===prev.bars[i].fill&&Math.abs(b.y+b.h-prev.bars[i].y-prev.bars[i].h)<.1)){
      nodes.forEach((n,i)=>{const b=bars[i],a=prev.bars[i];if(b.h<=0||a.h===b.h)return;n.style.transformBox='fill-box';n.style.transformOrigin='center bottom';const anim=n.animate([{transform:`scaleY(${a.h/b.h})`},{transform:'scaleY(1)'}],{duration:450,easing:motion.open});chart!.animation.push(anim);anim.finished.catch(()=>undefined);});
    }else{const anim=svg.animate([{opacity:.65},{opacity:1}],{duration:180,easing:'ease-out'});chart.animation.push(anim);anim.finished.catch(()=>undefined);}
  }
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(update);};
  const observer=new MutationObserver(schedule);observer.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});schedule();
  return()=>{observer.disconnect();cancelAnimationFrame(raf);amounts.forEach(x=>cancelAnimationFrame(x.frame));chart?.animation.forEach(a=>a.cancel());};
}

export function hasChangedFields(container:HTMLElement){
  if(container.querySelector('.sd-salary-source[data-changed=true]'))return true;
  return [...container.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input,textarea,select')].some(field=>{
    if(field instanceof HTMLInputElement){if(field.type==='file')return Boolean(field.files?.length);if(['checkbox','radio'].includes(field.type))return field.checked!==field.defaultChecked;return field.value!==field.defaultValue;}
    if(field instanceof HTMLTextAreaElement)return field.value!==field.defaultValue;
    return [...field.options].some(option=>option.selected!==(option.defaultSelected||!Array.from(field.options).some(x=>x.defaultSelected)&&option.index===0));
  });
}

// Use the actual visible keyboard viewport, not a fixed keyboard estimate.
export function installNativeTouchAndKeyboard(host:HTMLElement){
  const abort=new AbortController();const viewport=window.visualViewport;
  const update=()=>{const field=document.activeElement;const editable=field instanceof HTMLElement&&field.matches('input:not([type="hidden"]),textarea,[contenteditable="true"]');const active=editable&&viewport&&viewport.scale===1;const offset=active?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;document.documentElement.style.setProperty('--sd112-keyboard',`${offset}px`);if(active&&offset>0)document.documentElement.style.setProperty('--sd112-visible-height',`${viewport.height}px`);else document.documentElement.style.removeProperty('--sd112-visible-height');};
  viewport?.addEventListener('resize',update,{signal:abort.signal});viewport?.addEventListener('scroll',update,{signal:abort.signal});document.addEventListener('focusin',update,{signal:abort.signal});document.addEventListener('focusout',()=>requestAnimationFrame(update),{signal:abort.signal});
  host.addEventListener('pointerup',event=>{if(event.pointerType==='touch'&&(event.target as Element).closest('button:not(:disabled)'))triggerHaptic(5);},{signal:abort.signal});
  return()=>{abort.abort();document.documentElement.style.removeProperty('--sd112-keyboard');document.documentElement.style.removeProperty('--sd112-visible-height');};
}
