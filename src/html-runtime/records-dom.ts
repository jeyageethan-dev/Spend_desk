/** Commit a keyed list in one DOM batch, with no per-row forced layouts. */
const listMarkup=new WeakMap<HTMLElement,string>();
export function patchM15Rows(list:HTMLElement,html:string){
  if(listMarkup.get(list)===html)return;
  const template=document.createElement('template');template.innerHTML=html;
  const old=new Map([...list.querySelectorAll<HTMLElement>(':scope > .record[data-record]')].map(row=>[row.dataset.record,row]));
  const fragment=document.createDocumentFragment();
  for(const next of [...template.content.children] as HTMLElement[]){
    const existing=next.classList.contains('record')&&next.dataset.record?old.get(next.dataset.record):undefined;
    if(existing){
      if(existing.className!==next.className)existing.className=next.className;
      if(existing.innerHTML!==next.innerHTML)existing.innerHTML=next.innerHTML;
      fragment.append(existing);
    }else fragment.append(next);
  }
  list.replaceChildren(fragment);listMarkup.set(list,html);
}

export function commitRecordsM15(root: HTMLElement, html: string) {
  // The Vite source boundary supplies the final shared shell before each
  // source render is committed. Keep this normalization here as well because
  // the M15 keyed renderer owns later filter/theme/device commits.
  const sourceShell = (window as Window & { __sdShellHtml?: (markup: string, page: string) => string }).__sdShellHtml;
  if (sourceShell) html = sourceShell(html, 'records');
  const template = document.createElement('template');
  template.innerHTML = html;
  const current = root.querySelector<HTMLElement>('.app');
  const next = template.content.querySelector<HTMLElement>('.app');
  const currentRecords = current?.querySelector<HTMLElement>('.records');
  const nextRecords = next?.querySelector<HTMLElement>('.records');
  const currentInner = current?.querySelector<HTMLElement>('.workspace-inner');
  const nextInner = next?.querySelector<HTMLElement>('.workspace-inner');
  if (!current || !next || !currentRecords || !nextRecords || !currentInner || !nextInner || current.className !== next.className) {
    root.innerHTML = html;
    return;
  }

  // Source-controlled header/toolbar/tab values must stay current; replacing
  // only these pieces leaves the record elements stable for the transition.
  const replace = (selector: string) => {
    const oldNode = current!.querySelector<HTMLElement>(selector);
    const newNode = next!.querySelector<HTMLElement>(selector);
    if (oldNode && newNode) oldNode.replaceWith(newNode.cloneNode(true));
    else if (oldNode) oldNode.remove();
  };
  replace(':scope > .main > .header');
  replace('.workspace-inner > .row.between');
  replace('.workspace-inner > .summary');
  replace('.surface > .toolbar');
  replace('.surface > .periodtabs');
  const currentTags = current.querySelector<HTMLElement>('.surface > .tags');
  const nextTags = next.querySelector<HTMLElement>('.surface > .tags');
  if (currentTags && nextTags) currentTags.replaceWith(nextTags.cloneNode(true));
  else if (currentTags) currentTags.remove();
  else if (nextTags) currentRecords.before(nextTags.cloneNode(true));

  patchM15Rows(currentRecords, nextRecords.innerHTML);

  // Selection mode swaps the bottom navigation for the approved management
  // panel, so it is intentionally source-replaced rather than animated.
  const currentTail = current.querySelector<HTMLElement>(':scope > .main > .tabs, :scope > .main > .management');
  const nextTail = next.querySelector<HTMLElement>(':scope > .main > .tabs, :scope > .main > .management');
  if (currentTail && nextTail && currentTail.outerHTML !== nextTail.outerHTML) currentTail.replaceWith(nextTail.cloneNode(true));
  else if (!currentTail && nextTail) current.querySelector('.main')?.append(nextTail.cloneNode(true));
  else if (currentTail && !nextTail) currentTail.remove();

  const oldVeil = current.querySelector(':scope > .veil'), newVeil = next.querySelector(':scope > .veil');
  if (oldVeil && newVeil && !current.classList.contains('open')) oldVeil.replaceWith(newVeil.cloneNode(true));
  const oldSheet = current.querySelector(':scope > .sheet'), newSheet = next.querySelector(':scope > .sheet');
  if (oldSheet && newSheet && !current.classList.contains('open')) oldSheet.replaceWith(newSheet.cloneNode(true));
}
