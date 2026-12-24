export type InlineTone='pending'|'success'|'error'|'info';
type Identity={attribute:string;value:string};
const identity=(el:HTMLElement):Identity|undefined=>{for(const attribute of ['data-file','data-act','data-toggle','data-a','id']){const value=el.getAttribute(attribute);if(value)return {attribute,value};}};
const current=new WeakMap<HTMLElement,()=>void>();
export function resetInlineAction(root:HTMLElement){current.get(root)?.();current.delete(root);root.querySelectorAll('.sd-inline-action-status').forEach(n=>n.remove());}
/** Scoped to the originating action and page. Reattach after native rendering,
 * never invent a successful result. Only the caller can confirm completion. */
export function inlineAction(root:HTMLElement,trigger:HTMLElement,initial:string,page:()=>string){
  current.get(root)?.();
  const id=identity(trigger),origin=page();
  // The spreadsheet actions sit in a two-button grid. Never insert a sibling
  // status element there: it becomes a third grid cell and shifts the buttons.
  const buttonOnly=id?.attribute==='data-act'&&id.value==='createSheet';
  let tone:InlineTone='pending',message=initial,disposed=false;
  let button:HTMLElement|undefined;
  const note=document.createElement('div');note.className='sd-inline-action-status';note.setAttribute('role','status');note.setAttribute('aria-live','polite');
  const updateSwitchStatus=(target:HTMLElement|undefined,text?:string)=>{
    if(!target)return false;
    const status=target.closest('.entry')?.querySelector<HTMLElement>('[data-sd-switch-status]');
    if(!status)return false;
    const label=text??'';
    status.hidden=!label;
    if(status.textContent!==label)status.textContent=label;
    return true;
  };
  const clearButton=()=>{updateSwitchStatus(button);button?.removeAttribute('data-sd-inline-busy');button?.removeAttribute('aria-busy');button?.removeAttribute('data-sd-inline-label');button=undefined;};
  const apply=()=>{
    if(disposed)return;
    if(page()!==origin||root.closest('.ns-route:not(.is-active)')){dispose();return;}
    const next=trigger.isConnected?trigger:id?Array.from(root.querySelectorAll<HTMLElement>('['+id.attribute+']')).find(el=>el.getAttribute(id.attribute)===id.value):undefined;
    if(next!==button){clearButton();button=next;}
    if(!button){note.remove();return;}
    if(tone==='pending'){button.setAttribute('data-sd-inline-busy','true');button.setAttribute('aria-busy','true');}
    else{button.removeAttribute('data-sd-inline-busy');button.removeAttribute('aria-busy');}
    if(buttonOnly){
      if(tone==='pending')button.setAttribute('data-sd-inline-label',message||'Preparing…');
      else button.removeAttribute('data-sd-inline-label');
      note.remove();return;
    }
    if(updateSwitchStatus(button,tone==='pending'?message:undefined)&&tone==='pending'){note.remove();return;}
    if(!message){note.remove();return;}
    if(note.dataset.tone!==tone)note.dataset.tone=tone;
    if(note.textContent!==message)note.textContent=message;
    if(id?.attribute==='data-file'){const label=button.querySelector('.grow');if(label&&note.parentElement!==label){label.append(note);return;}if(label)return;}
    const anchor=button.closest<HTMLElement>('.entry')??button;
    if(anchor.nextElementSibling!==note)anchor.insertAdjacentElement('afterend',note);
  };
  const observer=new MutationObserver(apply);observer.observe(root,{childList:true,subtree:true});
  const dispose=()=>{if(disposed)return;disposed=true;observer.disconnect();clearButton();note.remove();if(current.get(root)===dispose)current.delete(root);};
  current.set(root,dispose);apply();
  return {finish(text:string,kind:Exclude<InlineTone,'pending'>='info'){if(disposed)return;tone=kind;message=text;apply();},cancel(){dispose();}};
}
