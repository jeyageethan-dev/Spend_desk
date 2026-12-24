import type { SpendDeskApplicationEngine } from './application-engine';
import './native-data-states.css';
/** Reflect real runtime state only. The normal local preview is ready immediately. */
export function installNativeDataStates(engine:SpendDeskApplicationEngine,host:HTMLElement,headerOwnsOffline=false){
 const node=document.createElement('div');node.className='sd113-data-state';node.setAttribute('role','status');node.hidden=true;const text=document.createElement('span');const retry=document.createElement('button');retry.type='button';retry.textContent='Reload';retry.hidden=true;retry.addEventListener('click',()=>location.reload());node.append(text,retry);host.before(node);
 const render=()=>{const s=engine.store.getState();const offline=!navigator.onLine||s.recovery.offline||s.sync.phase==='offline',error=s.phase==='error'||!!s.error||s.sync.phase==='error',busy=s.phase==='recovering'||s.recovery.restoring;
 node.hidden=!((offline&&!headerOwnsOffline)||error||busy);node.dataset.state=error?'error':busy?'loading':'offline';text.textContent=error?'Workspace or sync needs attention. Local data may still be available.':busy?'Restoring workspace…':offline?'Offline · using local workspace':'';retry.hidden=!error;node.setAttribute('role',error?'alert':'status');};
 const dispose=engine.store.subscribe(render);window.addEventListener('online',render);window.addEventListener('offline',render);return()=>{dispose();window.removeEventListener('online',render);window.removeEventListener('offline',render);node.remove();};
}
