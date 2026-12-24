import './stage-confirmation.css';
export type StageConfirmation={title:string;message:string;confirmLabel:string;cancelLabel?:string;destructive?:boolean};
/** Native top-layer dialog. A second request cannot implicitly approve the first.
 * Fail closed when the browser cannot open the dialog. */
let active=false;
export function confirmStageAction(options:StageConfirmation):Promise<boolean>{
  if(active)return Promise.resolve(false);
  return new Promise(resolve=>{
    const previous=document.activeElement as HTMLElement|null;
    const dialog=document.createElement('dialog');dialog.className='sd-p2-confirm';dialog.setAttribute('aria-labelledby','sd-p2-confirm-title');dialog.setAttribute('aria-describedby','sd-p2-confirm-message');
    const title=document.createElement('h3');title.id='sd-p2-confirm-title';title.textContent=options.title;
    const message=document.createElement('p');message.id='sd-p2-confirm-message';message.textContent=options.message;
    const actions=document.createElement('div');actions.className='sd-p2-confirm-actions';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent=options.cancelLabel||'Cancel';
    const ok=document.createElement('button');ok.type='button';ok.textContent=options.confirmLabel;ok.className=options.destructive?'is-danger':'is-primary';
    actions.append(cancel,ok);dialog.append(title,message,actions);document.body.append(dialog);
    active=true;let settled=false;
    const finish=(approved:boolean)=>{if(settled)return;settled=true;active=false;window.removeEventListener('pagehide',onHide);if(dialog.open)dialog.close();dialog.remove();if(previous?.isConnected&&!previous.closest('[inert]'))previous.focus({preventScroll:true});resolve(approved);};
    const onHide=()=>finish(false);
    cancel.addEventListener('click',()=>finish(false));ok.addEventListener('click',()=>finish(true));
    dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});dialog.addEventListener('close',()=>finish(false));
    window.addEventListener('pagehide',onHide,{once:true});
    try{dialog.showModal();cancel.focus({preventScroll:true});}catch{finish(false);}
  });
}

/** A named workbook is created only after explicit submission. */
export function askSpreadsheetName():Promise<string|null>{
  if(active)return Promise.resolve(null);
  return new Promise(resolve=>{
    active=true;
    const previous=document.activeElement as HTMLElement|null;
    const dialog=document.createElement('dialog');dialog.className='sd-p2-confirm sd-sheet-name';dialog.setAttribute('aria-labelledby','sd-sheet-name-title');
    const form=document.createElement('form');
    const heading=document.createElement('h3');heading.id='sd-sheet-name-title';heading.textContent='Create spreadsheet';
    const label=document.createElement('label');label.htmlFor='sd-new-sheet-name';label.textContent='Spreadsheet name';
    const input=document.createElement('input');input.id=label.htmlFor;input.type='text';input.placeholder='SpendDesk';input.maxLength=100;input.required=true;input.autocomplete='off';
    const actions=document.createElement('div');actions.className='sd-p2-confirm-actions';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
    const ok=document.createElement('button');ok.type='submit';ok.className='is-primary';ok.textContent='Create';
    actions.append(cancel,ok);form.append(heading,label,input,actions);dialog.append(form);document.body.append(dialog);
    let settled=false;const finish=(value:string|null)=>{if(settled)return;settled=true;active=false;window.removeEventListener('pagehide',hide);if(dialog.open)dialog.close();dialog.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(value);};
    const hide=()=>finish(null);
    input.addEventListener('input',()=>input.setCustomValidity(''));
    form.addEventListener('submit',event=>{event.preventDefault();const value=input.value.trim();if(!value||value.length>100||/[\\x00-\\x1f\\x7f]/.test(value)){input.setCustomValidity('Enter a valid spreadsheet name.');input.reportValidity();return;}finish(value);});
    cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('close',()=>finish(null));window.addEventListener('pagehide',hide,{once:true});
    try{dialog.showModal();input.focus({preventScroll:true});}catch{finish(null);}
  });
}
