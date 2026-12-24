import { reducedMotion, motion } from './motion';
/** Keep the source modal mounted and its backdrop alive until its own exit finishes. */
export function finishModalExit(layer:HTMLElement,complete:()=>void){
  if(layer.dataset.sd109Closing)return;
  const foreground=layer.matches('.sheet,.sd5-record-sheet,.sd-records-calendar,.caldialog')?layer:layer.querySelector<HTMLElement>('.sd-native-confirm-card,.sd-records-calendar,.sd5-record-sheet,.c1x-sheet,.dialog,.caldialog,.sd5-photo-card')||layer;
  const slide=foreground.matches('.sheet,.sd5-record-sheet,.c1x-sheet')&&innerWidth<900;
  const backdrop=layer.matches('.sheet,.caldialog')&&layer.previousElementSibling?.matches('.veil,.overlay,.caloverlay')?layer.previousElementSibling as HTMLElement:layer;
  const route=layer.closest<HTMLElement>('.ns-route');
  if(reducedMotion()||!layer.isConnected||route?.hasAttribute('data-sd-route-reset')){complete();return;}
  layer.dataset.sd109Closing='true'; foreground.dataset.sd110Exit='true'; backdrop.dataset.sd110BackdropExit='true';
  const previousInert=layer.inert;layer.inert=true;
  backdrop.style.setProperty('--sd110-exit-duration', slide?'180ms':'140ms');
  let done=false;let animation:Animation|undefined;
  const finish=()=>{if(done)return;done=true;clearTimeout(fallback);const valid=layer.isConnected&&(!route||route.classList.contains('is-active'));try{layer.inert=previousInert;if(valid)complete();}finally{animation?.cancel();delete layer.dataset.sd109Closing;delete foreground.dataset.sd110Exit;delete backdrop.dataset.sd110BackdropExit;backdrop.style.removeProperty('--sd110-exit-duration');route?.dispatchEvent(new Event('sd-modal-exit-complete',{bubbles:true}));}};
  const fallback=window.setTimeout(finish,230);
  try{
    animation=foreground.animate(slide?[{opacity:1,translate:'0 0'},{opacity:.7,translate:'0 100%'}]:[{opacity:1,scale:1},{opacity:0,scale:.98}],{duration:slide?180:140,easing:motion.close,fill:'forwards'});
    animation.finished.then(finish,finish);
  }catch{finish();}
}
/** Display-only progress interpolation across source re-renders. No model values modified. */
export function observeProgress(root:HTMLElement){
  const values=new Map<string,{value:number;node:HTMLElement;animation?:Animation}>();
  const selector='.progress > div[style*="width"],.progress > i[style*="width"],.track > i[style*="width"],.bar > i[style*="width"],.bar > span[style*="flex"],.bar > button[style*="flex"],.flow > span[style*="flex"],.track > span[style*="flex"],.track > span[style*="width"],.progress > span[style*="width"]';
  let scheduled=0;
  function update(){scheduled=0;const route=root.querySelector<HTMLElement>('.ns-route.is-active');if(!route)return;const next=new Set<string>();
    route.querySelectorAll<HTMLElement>(selector).forEach((node,index)=>{
      const flex=node.style.flexGrow||node.style.flex;const width=node.style.width;
      const mode=width.endsWith('%')?'width':flex?'flexGrow':null;if(!mode)return;
      const target=parseFloat(mode==='width'?width:flex);if(!Number.isFinite(target)||target<0)return;
      const category=node.closest<HTMLElement>('.catrow[data-detail]')?.dataset.detail;
      const key=`${route.id}:${category!==undefined?'category-'+category:index}:${mode}`;next.add(key);const old=values.get(key);
      if(old?.node===node&&old.value===target)return;
      let from=old?.value??target;
      if(old?.node.isConnected&&old.animation?.playState==='running'){const progress=old.animation.effect?.getComputedTiming().progress;if(typeof progress==='number'){const computed=getComputedStyle(old.node);const val=mode==='flexGrow'?parseFloat(computed.flexGrow):parseFloat(computed.width)/Math.max(1,old.node.parentElement?.clientWidth||1)*100;if(Number.isFinite(val))from=val;}}
      old?.animation?.cancel();
      const entry:{value:number;node:HTMLElement;animation?:Animation}={value:target,node};values.set(key,entry);
      if(!old||from===target||reducedMotion()||target===0)return;
      const prop=mode==='width'?'width':'flexGrow',a=mode==='width'?`${from}%`:String(from),b=mode==='width'?`${target}%`:String(target);
      entry.animation=node.animate([{[prop]:a},{[prop]:b}],{duration:560,easing:motion.open});
      entry.animation.finished.catch(()=>undefined);
    });
    for(const [key,entry] of values)if(key.startsWith(route.id+':')&&!next.has(key)){entry.animation?.cancel();values.delete(key);}
  }
  const schedule=()=>{if(!scheduled)scheduled=requestAnimationFrame(update);};
  const observer=new MutationObserver(schedule);observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['style','class']});schedule();
  return ()=>{observer.disconnect();cancelAnimationFrame(scheduled);values.forEach(x=>x.animation?.cancel());};
}

/** Animate an explicit source-owned dismissal, then replay its original handler.
 * Programmatic route teardown remains synchronous; actions such as Save/Delete
 * are never replayed or delayed by this listener. */
export function installSourceExitMotion(route:HTMLElement){
  // Native shared overlays own their own dismissal. Intercept legacy cancel
  // actions at window capture, before source document-capture handlers.
  const listener=(event:MouseEvent)=>{
    if(!event.isTrusted||!route.classList.contains('is-active'))return;
    const target=event.target as HTMLElement;
    if(!route.contains(target)||target.closest('.sd-native-confirm,.sd-records-calendar-layer,.sd-clear-data-overlay'))return;
    const button=target.closest<HTMLElement>('.sheet [data-close],.overlay [data-close],.overlay [data-a="close"],.overlay [data-act="close"],.sd5-photo-overlay [data-close-photo]');
    const backdrop=target.matches('.overlay,.veil,.sd5-photo-overlay')?target:null;
    if(!button&&!backdrop)return;
    const layer=button?.closest<HTMLElement>('.overlay,.sheet,.sd5-photo-overlay')|| (backdrop?.matches('.veil')?route.querySelector<HTMLElement>('#m15 .sheet'):backdrop);
    if(!layer||layer.closest('#final6')||layer.closest('#sd5')&&!layer.matches('.sd5-photo-overlay'))return;
    // M15 owns its dismissal via the native close bridge (including Escape
    // and swipe). Never replay a synthetic click or animate edit-to-detail.
    if(layer.matches('#m15 .sheet'))return;
    event.preventDefault();event.stopImmediatePropagation();
    finishModalExit(layer,()=>{if(route.classList.contains('is-active')&&layer.isConnected)(button||backdrop)?.click();});
  };
  window.addEventListener('click',listener,true);
  return ()=>window.removeEventListener('click',listener,true);
}
