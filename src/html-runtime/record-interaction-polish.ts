/** Shared record search polish. Source search/filter handlers still own the
 * queries and the financial records; this adapter changes presentation only. */
const xIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';
const searchIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>';
export function installRecordInteractionPolish(host:HTMLElement){
  const abort=new AbortController();
  const rootSelector='#sd5,#m15,#final6';
  const searchSelector='#sd5 .records-enhanced .search,#m15 .toolbar .search,#final6 .searchbox';
  const triggerSelector='[data-sd5-search-toggle],[data-tool="search"]';
  let queued=0;
  function activeRoot(){return host.querySelector<HTMLElement>('.ns-route.is-active')?.querySelector<HTMLElement>(rootSelector)||null;}
  function setAttr(node:Element,name:string,value:string){if(node.getAttribute(name)!==value)node.setAttribute(name,value);}
  function open(box:HTMLElement){return box.closest('#sd5')?box.classList.contains('is-open'):!box.hidden;}
  function decorate(){queued=0;
    const root=activeRoot();if(!root)return;
    root.querySelectorAll<HTMLElement>(searchSelector).forEach(box=>{
      if(!box.classList.contains('sd110-search'))box.classList.add('sd110-search');
      const input=box.querySelector<HTMLInputElement>('input');if(!input)return;
      setAttr(input,'aria-label',root.id==='final6'?'Search lending records':'Search transactions');
      setAttr(input,'autocomplete','off');setAttr(input,'enterkeyhint','search');
      const placeholder=root.id==='final6'?'Search records':'Search transactions';setAttr(input,'placeholder',placeholder);
      let clear=box.querySelector<HTMLButtonElement>('[data-sd110-search-clear]');
      if(!clear){clear=document.createElement('button');clear.type='button';clear.className='sd110-search-clear';clear.dataset.sd110SearchClear='true';clear.innerHTML=xIcon;box.append(clear);}
      setAttr(clear,'aria-label',input.value?'Clear search':'Close search');
      setAttr(clear,'title',input.value?'Clear search':'Close search');
      root.querySelectorAll<HTMLElement>(triggerSelector).forEach(trigger=>setAttr(trigger,'aria-expanded',String(open(box))));
    });
    if(!root.querySelector(searchSelector))root.querySelectorAll<HTMLElement>(triggerSelector).forEach(trigger=>setAttr(trigger,'aria-expanded','false'));
    // Source already exposes active filter indicators. Enhance only actual
    // filter state, not a temporary open menu or sort state.
    root.querySelectorAll<HTMLElement>('[data-tool="filter"],[data-pop="filter"]').forEach(button=>{
      const active=Boolean(button.querySelector('.dot,.filterdot,.indicator'))||button.getAttribute('aria-pressed')==='true';
      if(button.classList.contains('sd110-filter-active')!==active)button.classList.toggle('sd110-filter-active',active);
    });
    root.querySelectorAll<HTMLElement>('.records .empty,#f6list .empty,#sd5list .empty').forEach(empty=>{
      if(!empty.classList.contains('sd110-empty'))empty.classList.add('sd110-empty');
      if(!empty.querySelector('.sd110-empty-icon')){const icon=document.createElement('span');icon.className='sd110-empty-icon';icon.setAttribute('aria-hidden','true');icon.innerHTML=searchIcon;empty.prepend(icon);}
    });
  }
  function schedule(){if(!queued)queued=requestAnimationFrame(decorate);}
  function closeSearch(root:HTMLElement,box:HTMLElement){
    const trigger=root.querySelector<HTMLElement>(triggerSelector);if(!trigger)return;
    if(open(box))trigger.click();
    requestAnimationFrame(()=>root.querySelector<HTMLElement>(triggerSelector)?.focus({preventScroll:true}));schedule();
  }
  window.addEventListener('click',event=>{
    const target=event.target as HTMLElement,button=target.closest<HTMLButtonElement>('[data-sd110-search-clear]');if(!button)return;
    const root=activeRoot();if(!root?.contains(button))return;
    const box=button.closest<HTMLElement>('.sd110-search'),input=box?.querySelector<HTMLInputElement>('input');if(!box||!input)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true});schedule();}
    else closeSearch(root,box);
  },{capture:true,signal:abort.signal});
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;const root=activeRoot();if(!root||root.querySelector('.sd-native-confirm,.sd-records-calendar-layer,.app.open,.overlay,.sd5-sheet-overlay,.sd-b2-add-layer.open'))return;
    const box=root.querySelector<HTMLElement>(searchSelector);if(!box||!open(box))return;
    if(!box.contains(document.activeElement)&&!root.querySelector(triggerSelector)?.contains(document.activeElement))return;
    event.preventDefault();event.stopImmediatePropagation();closeSearch(root,box);
  },{capture:true,signal:abort.signal});
  host.addEventListener('input',schedule,{signal:abort.signal});
  host.addEventListener('click',schedule,{signal:abort.signal});
  const observer=new MutationObserver(schedule);observer.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  schedule();return()=>{abort.abort();observer.disconnect();cancelAnimationFrame(queued);};
}
