import './signature-toast.css';
export type ToastKind = 'success' | 'info' | 'warning' | 'error';
/** Legacy callers provide an outcome flag, not a severity inferred from the word delete. */
export function signatureKind(message: string, positive: boolean): ToastKind {
  const text=message.toLowerCase();
  if (/fail|error|unable|could not|not found|invalid|cannot|can't|not confirmed|enter a valid|choose a valid|check the date range/.test(text)) return 'error';
  if (/offline|disconnect|not connected|unavailable|insufficient|warning|interrupt|disabled|no remote service/.test(text)) return 'warning';
  if (!positive) return /isolated preview|local workspace|available when|preserved/.test(text)?'info':'error';
  return /sync|date selected|up to date/.test(text)?'info':'success';
}
const paths={check:'<circle cx="12" cy="12" r="9" class="sd109-mark-frame"/><path d="m7.8 12 2.8 2.8 5.6-6" pathLength="100" class="sd109-mark-draw"/>',trash:'<path d="M6.5 8v12h11V8M10 11v5m4-5v5"/><path class="sd109-mark-lid" d="M4.5 6h15M9 6V3.8h6V6"/>',sync:'<g class="sd109-mark-spin"><path d="M4 10a8 8 0 0 1 14-4l2 3m0-6v6h-6M20 14a8 8 0 0 1-14 4l-2-3m0 6v-6h6"/></g>',warning:'<path d="M10.5 4.8a1.7 1.7 0 0 1 3 0l8 13.4a1.7 1.7 0 0 1-1.5 2.6H4a1.7 1.7 0 0 1-1.5-2.6z" class="sd109-mark-frame"/><path d="M12 10v4.5m0 3v.2" pathLength="100" class="sd109-mark-draw"/>',error:'<circle cx="12" cy="12" r="9" class="sd109-mark-frame"/><path d="m8.5 8.5 7 7m0-7-7 7" pathLength="100" class="sd109-mark-draw"/>',undo:'<path d="M9 5 3 11l6 6m-6-6h10a7 7 0 0 1 7 7" pathLength="100" class="sd109-mark-draw"/>',link:'<path d="m10 13 4-4M8 16l-2 2a4 4 0 0 1-5-6l5-5a4 4 0 0 1 6 0m2 1 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" pathLength="100" class="sd109-mark-draw"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" pathLength="100" class="sd109-mark-draw"/>'};
let current: { node: HTMLElement; dispose:()=>void; timed:boolean; message:string } | undefined;
const pending: Array<{root:HTMLElement;message:string;positive:boolean;kind:ToastKind}>=[];
export function clearSignatureToast(){ current?.dispose(); current=undefined; pending.length=0; }
export type ToastAction = { label:string; run:()=>void; duration?:number };
export function showSignatureToast(root:HTMLElement,message:string,positive=true,explicitKind?:ToastKind,action?:ToastAction){
  if(root.closest('.ns-route')&&!root.closest('.ns-route.is-active'))return;
  const kind=explicitKind??signatureKind(message,positive), text=message.toLowerCase();
  const timed=kind==='success'||kind==='info';
  if(current){
    if(!action&&(current.message===message||pending.some(x=>x.message===message)))return;
    if(timed&&!action){if(!current.timed)return;pending.splice(0,pending.length,{root,message,positive,kind});return;}
    current.dispose();current=undefined;
  }
  const path=kind==='error'?paths.error:kind==='warning'?paths.warning:/delet|removed|cleared/.test(text)?paths.trash:/sync/.test(text)?paths.sync:/re-open/.test(text)?paths.undo:/export|backup/.test(text)?paths.download:/connected/.test(text)?paths.link:paths.check;
  const node=document.createElement('section');node.className=`sd109-toast sd109-${kind}`;node.setAttribute('role',kind==='error'?'alert':'status');node.setAttribute('aria-atomic','true');
  node.innerHTML=`<span class="sd109-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span><span class="sd109-toast-message"></span><button type="button" class="sd109-toast-close" aria-label="Dismiss notification"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true">${timed?'<circle class="sd109-timer-track" cx="16" cy="16" r="12.5"/><circle class="sd109-timer-ring" cx="16" cy="16" r="12.5" pathLength="100"/>':''}<path class="sd109-close-x" d="m12.5 12.5 7 7m0-7-7 7"/></svg></button>`;
  node.querySelector('.sd109-toast-message')!.textContent=message;
  if(action){const b=document.createElement('button');b.type='button';b.className='sd109-toast-action';b.textContent=action.label;node.querySelector('.sd109-toast-close')!.before(b);b.addEventListener('click',()=>{if(b.disabled)return;b.disabled=true;try{action.run();clearSignatureToast();showSignatureToast(root,'Records restored',true,'success');}catch(e){clearSignatureToast();showSignatureToast(root,e instanceof Error?e.message:'Restore failed',false,'error');}});}
  document.body.append(node);
  // Errors raised inside an active modal must remain visible above that modal.
  if(document.documentElement.classList.contains('sd-shell-native-toplayer')&&typeof node.showPopover==='function'){
    node.setAttribute('popover','manual');try{node.showPopover();}catch{node.removeAttribute('popover');}
  }
  const duration=action?.duration??2500;
  let frame=0,timeout=0,last=performance.now(),remaining=duration,hover=false,focus=false,closing=false;
  const ring=node.querySelector<SVGCircleElement>('.sd109-timer-ring');
  const dispose=()=>{cancelAnimationFrame(frame);clearTimeout(timeout);if(typeof node.hidePopover==='function'&&node.matches(':popover-open'))node.hidePopover();node.remove();};
  const dismiss=()=>{if(closing)return;closing=true;cancelAnimationFrame(frame);node.classList.add('sd109-toast-leaving');timeout=window.setTimeout(()=>{dispose();if(current?.node===node){current=undefined;const next=pending.shift();if(next)showSignatureToast(next.root,next.message,next.positive,next.kind);}},matchMedia('(prefers-reduced-motion: reduce)').matches?0:180);};
  const tick=(now:number)=>{if(!node.isConnected||closing)return;if(!hover&&!focus&&!document.hidden)remaining-=Math.max(0,now-last);last=now;ring?.style.setProperty('stroke-dashoffset',String(matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.min(100,100*(1-remaining/duration))));if(remaining<=0)dismiss();else frame=requestAnimationFrame(tick);};
  node.addEventListener('mouseenter',()=>hover=true);node.addEventListener('mouseleave',()=>hover=false);node.addEventListener('focusin',()=>focus=true);node.addEventListener('focusout',e=>{if(!node.contains(e.relatedTarget as Node|null))focus=false;});node.querySelector('.sd109-toast-close')!.addEventListener('click',dismiss);
  current={node,dispose,timed,message};if(timed)frame=requestAnimationFrame(tick);
}
