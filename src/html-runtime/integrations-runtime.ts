import { enhanceScheduleControls } from './schedule-controls';
import './integrations-refinements.css';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, decorateCompletedNavigation, navigateCompletedPreview, navigateToAuthentication, openContextualTransactionAdd } from './cumulative-preview';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import type { ThemePreference } from '../design-system/tokens';
import { renderDashboardHeader, renderDashboardSidebar } from './shared-dashboard-header';
import { installContextualAddMenu, transactionAddItems } from './shared-contextual-add';
import { closeSharedHeaderPopovers, installSharedNativePrecision, openRecordsCalendar, openSharedAccountMenu, openSharedSignOutConfirmation, showSharedToast } from './shared-native-ui';

type SessionBackupStatus = {enabled:boolean;next:string;time:string;mode?:'Manual'|'Daily'|'Weekly'|'Monthly';zone?:string;day?:string;monthday?:string;network?:'any'|'wifi'};
type SheetCatalogEntry={id:string;name:string;created:string};
type VerifiedStatus = { googleConnectionRevision?:string|null;sheetResourceId?:string;sheetCatalog?:SheetCatalogEntry[];sheetCatalogLoading?:boolean;sheetCatalogLimited?:boolean;sheetCatalogError?:boolean;sheetCanTrash?:boolean;googleAccountEmail?:string; sheetTitle?:string;sheetAvailable?:boolean;sheetHistory?:string[];backupVersions?:{id:string;createdAt:string;automatic:boolean|null;bytes:number|null}[];reminders?:boolean;reminderTime?:string;reminderZone?:string;backupSuccess?:boolean;backupFailure?:boolean; sessionBackup?:SessionBackupStatus; google:boolean; telegram:boolean; sheetReady:boolean; sheetAuto:boolean; sheetSynced:boolean; backup:boolean; telegramAuto:boolean;telegramAmounts?:boolean;telegramLanguage?:'English'|'தமிழ்';sheetConfirmedAt?:string|null;driveConfirmedAt?:string|null;driveState?:string;sheetState?:string };
const disconnectedStatus:VerifiedStatus={google:false,telegram:false,sheetReady:false,sheetAuto:false,sheetSynced:false,backup:false,telegramAuto:false};
type IntegrationBridge = {
  root: HTMLElement;
  snapshot: () => { page: string; dialogAction?:string; selectedVersion?:string; reminderDraft?:{time:string;zone:string}; scheduleDraft?:{mode?:string;time?:string;zone?:string;day?:string;monthday?:string;network?:'any'|'wifi'}; status: { sheets: boolean; drive: boolean; telegram: boolean } };
  showOverview:()=>void;
  restorePage:(key:string)=>void;
  showTelegram:()=>void;
  showBackupHistory:()=>void;
  showSheets:()=>void;
  showSheetSelection:()=>void;
  setStatus: (status: { sheets: boolean; drive: boolean; telegram: boolean }) => void;
  setVerifiedStatus: (status: VerifiedStatus) => void;
  setDevice: (device: 'Desktop' | 'Tablet' | 'Mobile') => void;
  setTheme: (theme: 'Light' | 'Dark') => void;
};
declare global { interface Window { __spendDeskIntegrationsC1?: IntegrationBridge } }

const device = (): 'Desktop' | 'Tablet' | 'Mobile' => window.innerWidth <= 620 ? 'Mobile' : window.innerWidth < 900 ? 'Tablet' : 'Desktop';
const localStatus = () => ({ sheets: false, drive: false, telegram: false });

function installBottomNav(root: HTMLElement): void {
  const main = root.querySelector<HTMLElement>('.app > .main');
  if (!main || main.querySelector('.sd-integrations-bottom')) return;
  main.insertAdjacentHTML('beforeend', `<nav class="bottom sd-integrations-bottom" aria-label="Primary navigation"><button type="button" data-page="Dashboard"><span>⌘</span><small>Home</small></button><button type="button" data-page="Records"><span>☰</span><small>Records</small></button><button type="button" data-sd-integrations-add aria-label="Add transaction"><span>＋</span><small>Add</small></button><button type="button" data-page="Lend & Borrow"><span>⇄</span><small>Lending</small></button><button type="button" data-page="Analytics"><span>▥</span><small>Analytics</small></button></nav>`);
}

export type IntegrationsRuntimeOptions = {
  engine?: SpendDeskApplicationEngine;
  persistentShell?: boolean;
  stageMode?: boolean;
  onContextualAdd?: (action: 'cash-in' | 'expense' | 'bank-sms') => void;
};
export type IntegrationsRuntimeHandle = { dispose(): void; update(): void; setVerifiedStatus(status:VerifiedStatus):void; setGoogleAccountEmail(email?:string):void; setSessionBackup(status:SessionBackupStatus):void;setSheetCatalog(files:SheetCatalogEntry[]|undefined,loading:boolean,limited?:boolean,error?:boolean):void };

export async function mountIntegrationsRuntime(options: IntegrationsRuntimeOptions = {}): Promise<IntegrationsRuntimeHandle> {
  const bridge = window.__spendDeskIntegrationsC1;
  if (!bridge) throw new Error('Integrations C1 source bridge was not installed.');
  const root = bridge.root;
  const engine = options.engine ?? new SpendDeskApplicationEngine('integrations');
  const ownsEngine = !options.engine;
  if (ownsEngine) await engine.initialize();
  const abort = new AbortController();

  let verifiedStatus=disconnectedStatus;
  let lastStatus='',lastTheme='',lastDevice='';
  const project = () => {
    const preference = readThemePreference();
    // Remote-service APIs are deliberately not called in local isolation.
    const nextTheme=resolveTheme(preference)==='dark'?'Dark':'Light',nextDevice=device();
    const status=JSON.stringify(options.stageMode?verifiedStatus:localStatus());
    if(status!==lastStatus){lastStatus=status;if(options.stageMode)bridge.setVerifiedStatus(verifiedStatus);else bridge.setStatus(localStatus());}
    if(nextTheme!==lastTheme){lastTheme=nextTheme;bridge.setTheme(nextTheme);}
    if(nextDevice!==lastDevice){lastDevice=nextDevice;bridge.setDevice(nextDevice);}
  };
  const syncChrome = () => {
    if(options.stageMode)enhanceScheduleControls(root,()=>bridge.snapshot().scheduleDraft);
    const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
    const header = app.querySelector<HTMLElement>(':scope > .main > header');
    // Detail subpages retain the original back button/title. Only overview
    // receives the shared Dashboard header shell.
    if (bridge.snapshot().page === 'overview') {
      header?.classList.add('header'); renderDashboardHeader(root, 'Integrations'); renderDashboardSidebar(root, 'Google Sheets');
    }
    installBottomNav(root); decorateCompletedNavigation(root);
  };
  project(); syncChrome(); installSharedNativePrecision(root);
  const updateSchedulePreview=()=>{if(options.stageMode)enhanceScheduleControls(root,()=>bridge.snapshot().scheduleDraft);};
  root.addEventListener('change',updateSchedulePreview,{signal:abort.signal});root.addEventListener('input',updateSchedulePreview,{signal:abort.signal});
  let chromeFrame=0;
  const observer = new MutationObserver(() => {if(!chromeFrame)chromeFrame=requestAnimationFrame(()=>{chromeFrame=0;syncChrome();});}); observer.observe(root, { childList: true, subtree: true });

  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { project(); syncChrome(); }, 80); }, { signal: abort.signal });
  root.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const calendar = target.closest<HTMLElement>('[data-pop="calendar"]');
    if (calendar) { event.preventDefault(); event.stopImmediatePropagation(); openRecordsCalendar(root, { onApply: () => showSharedToast(root, 'Date selected for this local view') }); return; }
    if (target.closest('[data-pop="sync"]')) { event.preventDefault(); event.stopImmediatePropagation(); showSharedToast(root, 'No remote service is connected', false); return; }
    if (target.closest('[data-pop="account"]')) {
      event.preventDefault(); event.stopImmediatePropagation();
      openSharedAccountMenu(root, action => {
        if (action === 'settings') { navigateCompletedPreview('settings'); return; }
        if (action === 'sheets') { showSharedToast(root, 'Google Sheets is not connected', false); return; }
        if (action === 'theme') { const next: ThemePreference = resolveTheme(readThemePreference()) === 'dark' ? 'light' : 'dark'; applyThemePreference(next); engine.settings.setAppearance(next); project(); return; }
        openSharedSignOutConfirmation(root, navigateToAuthentication);
      }); return;
    }
    const page = completedPageFor(target);
    if (page) { event.preventDefault(); event.stopImmediatePropagation(); navigateCompletedPreview(page); return; }
    // The original source presents demo connection flows. Keep their approved
    // UI, but never let them assert a real connection in this isolated app.
    if (target.closest<HTMLElement>('[data-act^="connect:"],[data-act="authorizeTelegram"]')) {
      event.preventDefault(); event.stopImmediatePropagation(); showSharedToast(root, 'Connection is unavailable in local isolation', false); return;
    }
  }, { capture: true, signal: abort.signal });
  document.addEventListener('click', event => { if (!root.contains(event.target as Node) && !(event.target as Element).closest('#native-shell')) closeSharedHeaderPopovers(root); }, { capture: true, signal: abort.signal });
  installContextualAddMenu({ root, trigger: () => root.querySelector<HTMLElement>('[data-pop="add"],[data-sd-integrations-add]'), items: transactionAddItems, onAction: action => { const next = action as 'cash-in' | 'expense' | 'bank-sms'; if (options.onContextualAdd) options.onContextualAdd(next); else openContextualTransactionAdd(next); } });
  const dispose = () => { abort.abort(); observer.disconnect();cancelAnimationFrame(chromeFrame);clearTimeout(resizeTimer); if (ownsEngine) void engine.dispose(); };
  if (!options.persistentShell) window.addEventListener('pagehide', dispose, { once: true });
  root.dataset.runtimeReady = 'true'; root.dataset.runtimeRenderer = 'native-html';
  return { dispose, update: () => { project(); syncChrome(); }, setVerifiedStatus:status=>{const sameConnection=status.google&&status.googleConnectionRevision===verifiedStatus.googleConnectionRevision;verifiedStatus={...status,sessionBackup:verifiedStatus.sessionBackup,sheetCatalog:sameConnection?verifiedStatus.sheetCatalog:undefined,sheetCatalogLoading:sameConnection?verifiedStatus.sheetCatalogLoading:undefined,sheetCatalogLimited:sameConnection?verifiedStatus.sheetCatalogLimited:undefined,sheetCatalogError:sameConnection?verifiedStatus.sheetCatalogError:undefined};project();syncChrome();}, setGoogleAccountEmail:email=>{verifiedStatus={...verifiedStatus,googleAccountEmail:email};project();syncChrome();}, setSessionBackup:status=>{verifiedStatus={...verifiedStatus,sessionBackup:status};project();syncChrome();},setSheetCatalog:(files,loading,limited,error)=>{verifiedStatus={...verifiedStatus,sheetCatalog:files??verifiedStatus.sheetCatalog,sheetCatalogLoading:loading,sheetCatalogLimited:limited,sheetCatalogError:error};project();syncChrome();} };
}
if (!document.documentElement.dataset.nativeShellPreview) void mountIntegrationsRuntime();
