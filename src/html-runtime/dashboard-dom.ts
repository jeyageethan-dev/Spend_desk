/** Batch record reconciliation: never measure or animate each ledger row.
 * Keep keyed nodes and their handlers, and commit the list once. */
const listMarkup=new WeakMap<HTMLElement,string>();
export function patchRecords(list:HTMLElement,html:string){
  if(listMarkup.get(list)===html)return;
  const template=document.createElement('template');template.innerHTML=html;
  const old=new Map([...list.querySelectorAll<HTMLElement>(':scope > .transaction[data-engine-id]')].filter(n=>n.dataset.engineId).map(n=>[n.dataset.engineId,n]));
  const fragment=document.createDocumentFragment();
  const labels=new Map<string,string>();let date='';
  for(const next of [...template.content.children] as HTMLElement[]){
    const id=next.dataset.engineId;
    if(next.classList.contains('transaction')&&!id)continue;
    const existing=id?old.get(id):undefined;
    const node=existing??next;
    if(existing){
      if(existing.querySelector('.grow')?.innerHTML!==next.querySelector('.grow')?.innerHTML||existing.querySelector(':scope > b')?.outerHTML!==next.querySelector(':scope > b')?.outerHTML||existing.querySelector(':scope > svg')?.outerHTML!==next.querySelector(':scope > svg')?.outerHTML)existing.innerHTML=next.innerHTML;
      for(const key of ['engineTime','engineDate','dateGrouped'] as const){const value=next.dataset[key];if(value===undefined)delete existing.dataset[key];else if(existing.dataset[key]!==value)existing.dataset[key]=value;}
    }
    const day=node.dataset.engineDate;
    if(node.dataset.dateGrouped==='true'&&day&&day!==date){
      const head=document.createElement('div');head.className='sd-record-date';
      let label=labels.get(day);if(!label){label=new Date(day+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});labels.set(day,label);}
      head.textContent=label;fragment.append(head);date=day;
    }
    fragment.append(node);
  }
  list.replaceChildren(fragment);listMarkup.set(list,html);
  if(list.closest('.sd5-selecting'))queueMicrotask(()=>(window as unknown as {__spendDeskDashboardV5?:{refreshRecordSelection?():void}}).__spendDeskDashboardV5?.refreshRecordSelection?.());
}

export function commitDashboard(root: HTMLElement, html: string) {
  const template = document.createElement('template'); template.innerHTML = html;
  const current = root.querySelector<HTMLElement>('.app'), next = template.content.querySelector<HTMLElement>('.app');
  if (!current || !next || !root.querySelector('.records-enhanced') || !template.content.querySelector('#sd5list')) { root.innerHTML = html; return; }
  current.className = next.className;
  const content = current.querySelector<HTMLElement>('.content')!, future = next.querySelector<HTMLElement>('.content')!;
  // Source content above Records can change between Home and its native record list.
  // Keep wallet/metric elements stable for amount interpolation. The budget panel
  // is source-owned though: its approved "budget not set" and runway layouts are
  // distinct, so replace only that panel when the source changes state.
  for (const selector of ['.wallet', '.metrics']) {
    const old = content.querySelector<HTMLElement>(selector), fresh = future.querySelector<HTMLElement>(selector);
    if (!fresh) old?.remove();
    else if (!old) content.insertBefore(fresh.cloneNode(true), content.querySelector('.records-enhanced'));
  }
  const oldBudget = content.querySelector<HTMLElement>('.panel:not(:has(#sd5list))');
  const freshBudget = future.querySelector<HTMLElement>('.panel:not(:has(#sd5list))');
  if (!freshBudget) oldBudget?.remove();
  else if (oldBudget) oldBudget.replaceWith(freshBudget.cloneNode(true));
  else content.insertBefore(freshBudget.cloneNode(true), content.querySelector('.records-enhanced'));
  const panel = content.querySelector<HTMLElement>('.records-enhanced')!;
  const freshPanel = future.querySelector('#sd5list')!.closest('.panel')!;
  panel.querySelectorAll<HTMLElement>('[data-period]').forEach(button => {
    button.classList.toggle('on', Boolean(freshPanel.querySelector(`[data-period="${button.dataset.period}"].on`)));
  });
  patchRecords(panel.querySelector('#sd5list')!, freshPanel.querySelector('#sd5list')!.innerHTML);
  const oldOverlay = current.querySelector(':scope > .overlay'), newOverlay = next.querySelector(':scope > .overlay');
  const signature = (node: Element | null) => node?.querySelector('h2,b')?.textContent + ':' + node?.querySelector('.c1x-seg .selected')?.textContent.trim();
  if (!newOverlay) oldOverlay?.remove();
  else if (!oldOverlay || signature(oldOverlay) !== signature(newOverlay)) { oldOverlay?.remove(); current.append(newOverlay.cloneNode(true)); }
  current.querySelectorAll('[data-page]').forEach(button => {
    const match = next.querySelector(`[data-page="${(button as HTMLElement).dataset.page}"].active`);
    button.classList.toggle('active', Boolean(match));
  });
}
