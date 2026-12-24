import type { SessionSchedule } from './stage-backup-schedule';

const chevron='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/></svg>';
const check='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
let openPicker:HTMLDialogElement|null=null;
const pad=(n:number)=>String(n).padStart(2,'0');
function parseTime(value:string){const [h,m]=value.split(':').map(Number);return {hour:pad(h%12||12),minute:pad(m),period:h>=12?'PM':'AM'};}
function timeLabel(value:string){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return 'Choose time';const t=parseTime(value);return t.hour+':'+t.minute+' '+t.period;}
/** Menus only edit the native draft fields. Save remains the authenticated,
 * passphrase-protected schedule action; closing a time menu discards its draft. */
export function enhanceScheduleControls(root:HTMLElement,_read:()=>(Omit<Partial<SessionSchedule>,'mode'>&{mode?:string})|undefined){
  const section=root.querySelector<HTMLElement>('.a411-schedule');if(!section)return;
  for(const field of section.querySelectorAll<HTMLSelectElement|HTMLInputElement>('select[data-field],input[type="time"][data-field]')){
    if(field.disabled||field.dataset.sdPickerReady==='true')continue;
    field.dataset.sdPickerReady='true';
    const isTime=field instanceof HTMLInputElement;
    const trigger=document.createElement('button');trigger.type='button';trigger.className='a411-trigger'+(isTime?' a411-time-trigger':'');trigger.dataset.sdSchedulePicker='true';trigger.dataset.sdField=field.dataset.field;trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');
    const value=document.createElement('span');trigger.append(value);
    if(!isTime){const arrow=document.createElement('span');arrow.innerHTML=chevron;trigger.append(arrow);}
    const label=field.getAttribute('aria-label')||field.closest('.field')?.querySelector('label')?.textContent||'Choose';
    const update=()=>{value.textContent=isTime?timeLabel(field.value):(field as HTMLSelectElement).selectedOptions[0]?.textContent||'Choose';trigger.setAttribute('aria-label',label+': '+value.textContent);};
    update();field.hidden=true;field.insertAdjacentElement('afterend',trigger);field.addEventListener('change',update);
    trigger.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();if(openPicker||!field.isConnected||field.disabled)return;
      const dialog=document.createElement('dialog');dialog.className='a411-popup'+(isTime?' a411-time-popup':'');dialog.setAttribute('aria-label',label);
      const palette=getComputedStyle(section);for(const key of ['--sd-surface','--sd-surface-2','--sd-border','--sd-ink','--sd-ink-muted','--sd-positive','--sd-selected','--sd-hover','--sd-accent','--sd-font-sans','--sd-shadow-menu']){const val=palette.getPropertyValue(key);if(val)dialog.style.setProperty(key,val);}
      let settled=false;const close=()=>{if(settled)return;settled=true;window.removeEventListener('pagehide',close);if(dialog.open)dialog.close();dialog.remove();if(openPicker===dialog)openPicker=null;trigger.setAttribute('aria-expanded','false');queueMicrotask(()=>{const replacement=Array.from(root.querySelectorAll<HTMLElement>('[data-sd-schedule-picker]')).find(e=>e.dataset.sdField===field.dataset.field);if(trigger.isConnected)trigger.focus({preventScroll:true});else replacement?.focus({preventScroll:true});});};
      const commit=(v:string)=>{if(!field.isConnected||field.disabled||!root.contains(field)){close();return;}field.value=v;field.dispatchEvent(new Event('change',{bubbles:true}));close();};
      let focusTarget:HTMLElement|undefined;
      if(isTime){
        const draft=parseTime(/^([01]\d|2[0-3]):[0-5]\d$/.test(field.value)?field.value:'02:00');
        const columns=document.createElement('div');columns.className='a411-time-columns';
        const specs=[{key:'hour',label:'Hour',values:Array.from({length:12},(_,i)=>pad(i+1))},{key:'minute',label:'Minute',values:Array.from({length:60},(_,i)=>pad(i))},{key:'period',label:'AM or PM',values:['AM','PM']}] as const;
        for(const spec of specs){const col=document.createElement('div');col.className='a411-time-column';col.setAttribute('role','group');col.setAttribute('aria-label',spec.label);
          for(const v of spec.values){const b=document.createElement('button');b.type='button';b.className='a411-time-option';b.textContent=v;b.setAttribute('aria-label',spec.label+' '+v);b.setAttribute('aria-pressed',String(draft[spec.key]===v));b.addEventListener('click',()=>{draft[spec.key]=v;for(const child of col.querySelectorAll('button'))child.setAttribute('aria-pressed',String(child===b));b.scrollIntoView({block:'nearest'});});col.append(b);if(draft[spec.key]===v&&!focusTarget)focusTarget=b;}
          columns.append(col);
        }
        const done=document.createElement('button');done.type='button';done.className='a411-time-done';done.textContent='Done';done.addEventListener('click',()=>commit(pad(Number(draft.hour)%12+(draft.period==='PM'?12:0))+':'+draft.minute));dialog.append(columns,done);
      }else{
        const select=field as HTMLSelectElement;
        const list=document.createElement('div');list.className='a411-options';
        for(const opt of Array.from(select.options)){const b=document.createElement('button');b.type='button';b.className='a411-option';b.disabled=opt.disabled;b.setAttribute('aria-pressed',String(opt.value===select.value));const mark=document.createElement('span');mark.className='a411-mark';if(opt.value===select.value)mark.innerHTML=check;const name=document.createElement('span');name.textContent=opt.textContent;b.append(mark,name);b.addEventListener('click',()=>commit(opt.value));list.append(b);if(opt.value===select.value&&!opt.disabled)focusTarget=b;}
        dialog.append(list);
      }
      dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',close,{once:true});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
      window.addEventListener('pagehide',close,{once:true});
      document.body.append(dialog);openPicker=dialog;trigger.setAttribute('aria-expanded','true');
      try{dialog.showModal();const rect=trigger.getBoundingClientRect();const width=Math.min(isTime?194:field.dataset.field==='network'?176:140,window.innerWidth-24);dialog.style.width=width+'px';dialog.style.left=Math.max(12,Math.min(rect.right-width,window.innerWidth-width-12))+'px';const height=dialog.getBoundingClientRect().height;dialog.style.top=Math.max(12,Math.min(rect.bottom+5+height<=window.innerHeight-12?rect.bottom+5:rect.top-height-5,window.innerHeight-height-12))+'px';if(isTime)for(const selected of dialog.querySelectorAll<HTMLElement>('[aria-pressed="true"]'))selected.scrollIntoView({block:'nearest'});else focusTarget?.scrollIntoView({block:'nearest'});(focusTarget||dialog.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({preventScroll:true});}catch{close();}
    });
  }
}
