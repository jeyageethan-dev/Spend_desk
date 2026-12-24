import { confirmStageAction, askSpreadsheetName } from './stage-confirmation';
import { syncPresentation } from './stage-sync-presentation';
import { inlineAction, resetInlineAction } from './stage-inline-action';
import { resolveWorkspaceAccess, canUseQAIntegrations, isQAIdentity, type WorkspaceAccess } from './stage-release-access';
import { readOnlySettingsAction, verifiedSignInMethod, validDateFormat, formatRecordDate, displayRecordDate } from './stage-settings-access';
import { nextScheduledBackupAt, backupTick, backupNetworkEligible, reportedBackupNetwork, backupNetworkSupported, type SessionSchedule } from './stage-backup-schedule';
import { StageAutoSync, ledgerSaveDelay } from './stage-auto-sync';
import { StagePersistence, validatedQAStageTransport, validatedWorkspaceCandidateTransport, sameSnapshot } from './stage-persistence';
import { exportLedgerBackup, previewLedgerBackup, prepareProtectedRestore, prepareProtectedLegacyRestore, isLegacyLocalBackup, buildAlertPreview, readTelegramStageStatus, minimumBackupPasswordLength, validBackupPassword } from './stage-backup-alerts';
import { buildSheetsPreview } from './stage-sheets';
import { StageOfflineJournal, openTabDraft, type StorageLike, snapshotHash, watchStageRemote, latestRecoveryDraft, sameLedgerRows, type RemoteNotice } from './stage-offline';
import { isDraftStage, isAuthStage, loadStageWorkspace, enterStageAuth, stageSignOut, stageError, stageClient, stageUrl, productionWorkspaceBuild } from './auth-stage';
import { isProductionWorkspaceUrl, productionWorkspaceRoot } from './production-workspace';
import { retrySheetsDelivery } from './stage-sheets-retry';
import { manualSheetsSync } from './stage-manual-sheets-sync';
import { isSalaryReportOpen, closeSalaryReport, resetSalaryRouteTransient } from './salary-ui';
import { installNativeDataStates } from './native-data-states';
import './dashboard-refinements.css';
import './records-refinements.css';
import './analytics-refinements.css';
import './lending-refinements.css';
import './integrations-refinements.css';
import './settings-refinements.css';
import { SpendDeskApplicationEngine } from './application-engine';
import { completedPageFor, navigateCompletedPreview, registerPersistentShellNavigator } from './cumulative-preview';
import { mountAnalyticsRuntime } from './analytics-runtime';
import { mountDashboardRuntime } from './dashboard-runtime';
import { mountIntegrationsRuntime } from './integrations-runtime';
import { mountLendingRuntime } from './lending-runtime';
import { mountRecordsRuntime } from './records-runtime';
import { mountSettingsRuntime } from './settings-runtime';
import { triggerHaptic } from './motion';
import { clearSignatureToast, showSignatureToast, signatureKind } from './signature-toast';
import { observeProgress, installSourceExitMotion } from './interaction-motion';
import { updateSmartSync, installValueMotion, installNativeTouchAndKeyboard } from './final-native-polish';
import { installRecordInteractionPolish } from './record-interaction-polish';
import { createSharedShellMarkup } from './shared-dashboard-header';
import { workspaceDate, selectWorkspaceDate } from './selected-workspace-date';
import { openRecordsCalendar, closeSharedHeaderPopovers, openSharedAccountMenu } from './shared-native-ui';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import { createShellOverlaySynchronizer } from './shell-overlays';
import './native-shell-preview.css';
import './premium-design-system.css';

type Route = 'dashboard' | 'records' | 'analytics' | 'lending' | 'integrations' | 'settings';
const roots: Record<Route, HTMLElement> = {
  dashboard: document.querySelector('#ns-dashboard')!,
  records: document.querySelector('#ns-records')!,
  analytics: document.querySelector('#ns-analytics')!,
  lending: document.querySelector('#ns-lending')!,
  integrations: document.querySelector('#ns-integrations')!,
  settings: document.querySelector('#ns-settings')!,
};
const navLabelByRoute: Record<Route, string> = {
  dashboard: 'Dashboard',
  records: 'Transactions',
  analytics: 'Analytics',
  lending: 'Lend & Borrow',
  integrations: 'Google Sheets',
  settings: 'Settings',
};
let active: Route = 'dashboard';
let lastNonSettingsRoute: Route = 'dashboard';
let syncShellSubpage: (() => void) | null = null;
let refreshRouteProjection: ((route:Route)=>void)|null=null;
let resetSettingsSubpages: (() => void) | null = null;
let resetIntegrationSubpages: ((destination: 'overview'|'sheets') => void) | null = null;
let syncShellModalChrome: (() => void) | null = null;
let resetRouteTransient: ((route: Route) => void) | null = null;
let refreshRouteStatus: ((route:Route)=>void)|null=null;
let closeStageSyncPopover: (() => void) | null = null;
let integrationsFromSettings = new URL(location.href).searchParams.get('from') === 'settings';
const engine = new SpendDeskApplicationEngine('dashboard');

function routeFromUrl(): Route {
  const candidate = new URL(location.href).searchParams.get('route');
  return candidate === 'records' || candidate === 'analytics' || candidate === 'lending' || candidate === 'integrations' || candidate === 'settings' ? candidate : 'dashboard';
}

function clickSource(selector: string) {
  roots[active].querySelector<HTMLElement>(selector)?.click();
}

/**
 * Each approved source page owns its own scrolling workspace. The persistent
 * shell records that workspace rather than changing document scroll, which
 * keeps fixed chrome stationary and gives History navigation native behaviour.
 */
function routeScroller(route: Route): HTMLElement | null {
  return roots[route].querySelector<HTMLElement>('.workspace, .content, .main > main');
}

function currentRouteScroll(route: Route): number {
  return routeScroller(route)?.scrollTop ?? 0;
}

function dismissActivePopovers(root: HTMLElement, preserveAccount = false) {
  if (!preserveAccount) closeSharedHeaderPopovers(root);
  root.querySelectorAll<HTMLElement>('.sd5-telegram-pop').forEach(n => n.remove());
  root.querySelector<HTMLElement>('[data-pop="telegram"]')?.setAttribute('aria-expanded', 'false');
  if (root.querySelector('.sd-b2-add-layer.open')) root.querySelector<HTMLElement>('.sd-b2-backdrop')?.click();
  if (root.querySelector('.pop, .filterpop')) root.querySelector<HTMLElement>('.wallet')?.click();
  if (root.querySelector('.menu')) root.querySelector<HTMLElement>('.toolbar .tool.active')?.click();
  root.querySelector<HTMLElement>('.sd-records-calendar-layer')?.dispatchEvent(new Event('sd-force-dismiss'));
}

function buildC4DockPath(width: number): string {
  const w = Math.max(280, Math.round(width));
  const cx = w / 2;
  const sL = (cx - 42).toFixed(1);
  const cL = (cx - 29).toFixed(1);
  const aL = (cx - 25).toFixed(1);
  const aR = (cx + 25).toFixed(1);
  const cR = (cx + 29).toFixed(1);
  const sR = (cx + 42).toFixed(1);
  return `M1 19Q1 1 19 1H${sL}Q${cL} 1 ${aL} 12A26 26 0 0 0 ${aR} 12Q${cR} 1 ${sR} 1H${w - 19}Q${w - 1} 1 ${w - 1} 19V42Q${w - 1} 59 ${w - 19} 59H19Q1 59 1 42Z`;
}

let prevBottomIdx = -1;
let capsuleTimer: number | undefined;
function syncBottomSignatureNav() {
  const dock = document.querySelector<HTMLElement>('#native-shell .ns-bottom > .sd-dashboard-bottom');
  if (!dock) return;
  const rect = dock.getBoundingClientRect();
  if (rect.width > 0) {
    const svg = dock.querySelector<SVGSVGElement>('.ns-dock-svg');
    const path = dock.querySelector<SVGPathElement>('.ns-dock-path');
    const w = Math.round(rect.width);
    svg?.setAttribute('viewBox', `0 0 ${w} 60`);
    path?.setAttribute('d', buildC4DockPath(w));
  }
  const capsule = dock.querySelector<HTMLElement>('.ns-nav-capsule');
  const buttons = [...dock.querySelectorAll<HTMLElement>(':scope > button')];
  const activeIdx = buttons.findIndex(b => b.classList.contains('active'));
  if (!capsule) return;
  window.clearTimeout(capsuleTimer);
  if (activeIdx < 0 || rect.width <= 0) {
    capsule.style.opacity = '0';
    prevBottomIdx = activeIdx;
    return;
  }
  const colW = rect.width / 5;
  const targetX = activeIdx * colW + (colW - 40) / 2;
  const crossesCenter = prevBottomIdx >= 0 && ((prevBottomIdx < 2 && activeIdx > 2) || (prevBottomIdx > 2 && activeIdx < 2));
  if (crossesCenter) {
    capsule.style.opacity = '0';
    capsuleTimer = window.setTimeout(() => {
      capsule.style.transform = `translate3d(${targetX.toFixed(1)}px, 0, 0)`;
      capsule.style.opacity = '1';
    }, 110);
  } else {
    capsule.style.transform = `translate3d(${targetX.toFixed(1)}px, 0, 0)`;
    capsule.style.opacity = '1';
  }
  prevBottomIdx = activeIdx;
}

let routeMotionTimer=0;
function setActive(next: Route, push = false, fromSettings = false, restoreScroll?: number) {
  const routeChanged=next!==active;
  if (routeChanged) {
    const outgoingScroll = currentRouteScroll(active);
    // Store the current route position before replacing its history entry.
    // This avoids document-level restoration and the resulting shell jump.
    history.replaceState({ ...(history.state || {}), route: active, scroll: outgoingScroll }, '', location.href);
    clearSignatureToast();
    closeStageSyncPopover?.();
    roots[active].querySelectorAll('.toast,.sd5-notification,.sd-native-toast').forEach(node=>node.remove());
    roots[active].dataset.sdRouteReset='true';
    dismissActivePopovers(roots[active]);
    resetInlineAction(roots[active]);
    resetRouteTransient?.(active);
    resetSalaryRouteTransient(roots[active]);
    delete roots[active].dataset.sdRouteReset;
    if (active !== 'settings' && !(active === 'integrations' && integrationsFromSettings)) {
      lastNonSettingsRoute = active;
    }
    if (active === 'settings' && !(next === 'integrations' && fromSettings)) resetSettingsSubpages?.();
    if (active === 'integrations') resetIntegrationSubpages?.('overview');
  }
  if (next === 'integrations') {
    if (push) integrationsFromSettings = fromSettings;
  } else {
    integrationsFromSettings = false;
  }
  Object.entries(roots).forEach(([route, root]) => {
    root.classList.toggle('is-active', route === next);
    root.classList.toggle('ns-from-settings', route === 'integrations' && next === 'integrations' && integrationsFromSettings);
  });
  active = next;
  if(push&&next==='settings'&&!fromSettings){resetInlineAction(roots.settings);resetSettingsSubpages?.();}
  if(next==='integrations'&&(push||routeChanged)){resetInlineAction(roots.integrations);resetIntegrationSubpages?.((push?fromSettings:integrationsFromSettings)?'overview':'sheets');}
  if(routeChanged||push)refreshRouteStatus?.(next);
  refreshRouteProjection?.(next);
  if(routeChanged){
    window.clearTimeout(routeMotionTimer);
    Object.values(roots).forEach(root=>root.classList.remove('sd-route-entering'));
    roots[next].classList.add('sd-route-entering');
    routeMotionTimer=window.setTimeout(()=>roots[next].classList.remove('sd-route-entering'),150);
  }
  syncShellModalChrome?.();
  const activePage = navLabelByRoute[next];
  document.querySelectorAll<HTMLElement>('#native-shell [data-page]').forEach(node => {
    const isCurrent = node.dataset.page === activePage;
    node.classList.toggle('active', isCurrent);
    node.setAttribute('aria-current', isCurrent ? 'page' : 'false');
  });
  if (push) {
    const url = new URL(location.href);
    if(productionWorkspaceBuild&&next==='dashboard')url.searchParams.delete('route');else url.searchParams.set('route', next);
    url.searchParams.delete('sub');
    if (next === 'integrations' && integrationsFromSettings) url.searchParams.set('from', 'settings');
    else url.searchParams.delete('from');
    history.pushState({ route: next, subDepth: 0, scroll: currentRouteScroll(next), fromSettings: next === 'integrations' && integrationsFromSettings }, '', url);
  }
  syncShellSubpage?.();
  syncBottomSignatureNav();
  const destinationScroll = restoreScroll ?? currentRouteScroll(next);
  requestAnimationFrame(() => {
    const scroller = routeScroller(next);
    if (scroller && scroller.scrollTop !== destinationScroll) scroller.scrollTop = destinationScroll;
  });
}

async function start() {
  if (productionWorkspaceBuild &&
      (!isProductionWorkspaceUrl(new URL(location.href)) ||
        import.meta.env.VITE_WORKSPACE_CANDIDATE !== 'true' || !isDraftStage())) {
    throw Error('Production workspace entry is unavailable.');
  }
  const stage = isAuthStage();
  let draft = isDraftStage();
  let draftLockUnavailable=false;
  // V2.09.3: automatic cloud save remains a server-gated QA canary only.
  let journal:StageOfflineJournal|undefined;
  let draftStorage:StorageLike=localStorage;
  let legacyRecovered=false;
  let releaseLock:(()=>void)|undefined;
  let stopRemote:(()=>void)|undefined;
  let retryCleanRemote:(()=>void)|undefined;
  let stageRemote:RemoteNotice='checking';
  let remoteChanged=false;
  let stageOwner:Parameters<typeof watchStageRemote>[0]|undefined;
  let stageBaseHash:string|undefined;
  let stageRemoteBase:Awaited<ReturnType<typeof loadStageWorkspace>>|undefined;
  let disposeStage: (()=>void)|undefined;
  let stageInvalidated=false;
  let workspaceSave:StagePersistence|undefined;
  let workspaceAccess:WorkspaceAccess='local';
  let candidateEndpoint: 'spenddesk-workspace-candidate' | 'spenddesk-workspace-qa-canary' = 'spenddesk-workspace-candidate';
  let saveBusy=false, saveUncertain=false, saveConflict=false, signOutBusy=false;
  let autoSync:StageAutoSync|undefined;
  const stageSyncLabel=()=>journal?.conflict||remoteChanged||saveConflict||saveUncertain?'Review':saveBusy?'Syncing':stageRemote==='offline'?'Offline':stageRemote==='unavailable'?'Review':workspaceSave?(journal?.hasDraft?'Pending':stageRemote==='current'?'Synced':'Checking'):'Local only';
  if(stage){
    const url=new URL(location.href);url.searchParams.delete('demo');url.searchParams.delete('add');
    if(productionWorkspaceBuild){url.pathname=new URL('app/',productionWorkspaceRoot).pathname;url.searchParams.delete('stage');url.searchParams.delete('draft');if(url.searchParams.get('route')==='dashboard')url.searchParams.delete('route');}
    history.replaceState(history.state,'',url);
    const invalidate=()=>{stageInvalidated=true;autoSync?.dispose();stopRemote?.();releaseLock?.();document.documentElement.removeAttribute('data-native-shell-ready');document.body.style.visibility='hidden';enterStageAuth();};
    const loaded=await loadStageWorkspace(invalidate);
    if(!loaded){invalidate();return;}
    disposeStage=loaded.dispose;stageOwner=loaded.user;stageRemoteBase=loaded;
    if(draft){
      const tab=await openTabDraft(loaded.user.id);
      releaseLock=tab?.release;if(tab)draftStorage=tab.storage;
      if(stageInvalidated){releaseLock?.();return;}
      if(!releaseLock){draft=false;draftLockUnavailable=true;}
    }
    if(draft){
      try{
        stageOwner=loaded.user;stageBaseHash=await snapshotHash(loaded.remote);
        journal=new StageOfflineJournal(loaded.user,loaded.remote,stageBaseHash,draftStorage);
        const qaCandidate = !productionWorkspaceBuild && isQAIdentity(loaded.user)
          && location.origin === 'https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app'
          && new URLSearchParams(location.search).get('qaCandidate') === '1';
        if (qaCandidate) candidateEndpoint = 'spenddesk-workspace-qa-canary';
        workspaceAccess=await resolveWorkspaceAccess(loaded.user,qaCandidate || import.meta.env.VITE_WORKSPACE_CANDIDATE==='true',async()=>{
          const {data,error}=await stageClient().functions.invoke(candidateEndpoint,{body:{action:'capabilities'}});
          if(error)throw error;return data;
        },async()=>{const {data,error}=await stageClient().auth.getUser();if(error)throw error;return data.user?.id||null;},qaCandidate || productionWorkspaceBuild);
        if(productionWorkspaceBuild&&workspaceAccess!=='candidate')throw Error('Production workspace enrollment is unavailable.');
        if(workspaceAccess!=='local')workspaceSave=new StagePersistence(loaded.user,loaded.remote,workspaceAccess==='qa'?validatedQAStageTransport():validatedWorkspaceCandidateTransport(candidateEndpoint));
        if(stageInvalidated){releaseLock?.();return;}
        if(workspaceSave&&journal.legacyConflict){
          try{journal=journal.recoverLegacyConflict();legacyRecovered=true;}catch{/* Preserve the original draft if recovery storage is unavailable. */}
        }
        engine.workspace.initializeDraft(loaded.user,journal.restore(loaded.workspace),loaded.remote);
        engine.workspace.setStageJournal(w=>journal!.save(w));
        if(journal.hasDraft)engine.workspace.markDraftChanged();
        if(journal.conflict)engine.workspace.lockStageDraft(true);
      }catch(error){releaseLock?.();loaded.dispose();throw error;}
      // Navigation does not grant write access; the stage action boundary below handles writes.
      roots.integrations.inert=false;roots.settings.inert=false;
      document.addEventListener('click',event=>{const t=event.target as Element;if(t.closest('#ns-route-host [data-pop="account"], #ns-route-host [data-pop="sync"]')){event.preventDefault();event.stopImmediatePropagation();}},true);
    } else {stageBaseHash=await snapshotHash(loaded.remote);engine.workspace.initializeReadOnly(loaded.user,loaded.workspace,loaded.remote);Object.values(roots).forEach(root=>root.inert=true);roots.settings.inert=false;roots.integrations.inert=false;}
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  } else if(new URLSearchParams(location.search).get('demo')==='1') {
    // Explicit demo always uses guest scope, even if the legacy app has a session.
    await engine.workspace.initialize();engine.synchronization.rehydrateQueue();
  } else await engine.initialize();
  const savedDateFormat=stageRemoteBase?.remote?.dateFormat;
  if(stage&&(validDateFormat(savedDateFormat)||canUseQAIntegrations(workspaceAccess)))window.__sdFormatDate=iso=>formatRecordDate(iso,validDateFormat(savedDateFormat)?savedDateFormat:'DD/MM/YYYY');
  const dashboard = await mountDashboardRuntime({ engine, persistentShell: true });
  const records = await mountRecordsRuntime({
    engine,
    persistentShell: true,
    onContextualAdd: action => {
      setActive('dashboard', true);
      dashboard.openAddAction(action);
    },
  });
  const analytics = await mountAnalyticsRuntime({
    engine,
    persistentShell: true,
    onContextualAdd: action => {
      setActive('dashboard', true);
      dashboard.openAddAction(action);
    },
  });
  const lending = await mountLendingRuntime({ engine, persistentShell: true });
  const integrations = await mountIntegrationsRuntime({
    engine,
    persistentShell: true,
    stageMode: stage,
    onContextualAdd: action => {
      setActive('dashboard', true);
      dashboard.openAddAction(action);
    },
  });
  const productionDelivery=productionWorkspaceBuild&&workspaceAccess==='candidate'
    &&import.meta.env.VITE_SPENDDESK_MANAGED_SHEETS==='true'
    &&import.meta.env.VITE_SPENDDESK_PRODUCTION_INTEGRATIONS==='true';
  // Bind production provider requests to the stage owner's actual session,
  // not a potentially switched account's implicit Authorization header.
  const invokeProductionProvider=async(name:string,body:Record<string,unknown>)=>{
    const c=stageClient();
    const {data:{session},error:sessionError}=await c.auth.getSession();
    if(sessionError||stageInvalidated||!session||!stageOwner||session.user.id!==stageOwner.id)throw Error('Workspace session changed');
    const ownerId=stageOwner.id;
    const {data:before,error:beforeError}=await c.auth.getUser(session.access_token);
    if(beforeError||before.user?.id!==ownerId||stageInvalidated)throw Error('Workspace session changed');
    const result=await c.functions.invoke(name,{body,headers:{Authorization:'Bearer '+session.access_token}});
    const {data:after,error:afterError}=await c.auth.getUser();
    if(afterError||after.user?.id!==ownerId||stageInvalidated)throw Error('Workspace session changed');
    return result;
  };
  // Verify the account-owned Telegram link even in read-only tabs and after
  // returning from Telegram authorization. A failed read is not a disconnect.
  let telegramReadBusy=false,telegramReadAgain=false;
  const refreshTelegramLink=async()=>{
    if(!stage||!stageOwner||stageInvalidated)return;
    if(telegramReadBusy){telegramReadAgain=true;return;}
    telegramReadBusy=true;const owner=stageOwner.id;
    try{
      const status=await readTelegramStageStatus(owner);
      if(stageInvalidated||stageOwner?.id!==owner||engine.store.getState().identity.userId!==owner)return;
      const telegram=status==='disconnected'?'disconnected':'connected';
      if(engine.store.getState().integrations.telegram!==telegram)engine.store.update(s=>({...s,integrations:{...s.integrations,telegram}}));
    }catch{/* Preserve last verified state. */}finally{telegramReadBusy=false;if(telegramReadAgain&&!stageInvalidated){telegramReadAgain=false;void refreshTelegramLink();}}
  };
  const onTelegramVisibility=()=>{if(document.visibilityState==='visible')void refreshTelegramLink();};
  if(stage){window.addEventListener('focus',onTelegramVisibility);window.addEventListener('online',onTelegramVisibility);document.addEventListener('visibilitychange',onTelegramVisibility);void refreshTelegramLink();}
  let googleAccountRevision:string|null=null;
  let googleAccountEmail:string|undefined;
  const projectVerifiedIntegrations = (state: any, verifiedHash=stageBaseHash) => {
    if(stageInvalidated)return;
    const telegram=state.telegram?.linked===true?'connected':'disconnected';
    if(engine.store.getState().integrations.telegram!==telegram)engine.store.update(s=>({...s,integrations:{...s.integrations,telegram}}));
    const revision=state.google==='connected'&&typeof state.googleRevision==='string'?state.googleRevision:null;
    if(revision!==googleAccountRevision){
      googleAccountRevision=revision;
      googleAccountEmail=undefined;
      if(revision){
        void (productionDelivery
          ? invokeProductionProvider('spenddesk-managed-sheets',{action:'google_account',revision})
          : stageClient().functions.invoke('spenddesk-qa-integrations',{body:{action:'google_account',revision}}))
          .then(({data,error})=>{
            if(error||stageInvalidated||googleAccountRevision!==revision||typeof data?.email!=='string')return;
            googleAccountEmail=data.email;
            integrations.setGoogleAccountEmail(googleAccountEmail);
          }).catch(()=>undefined);
      }
    }
    integrations.setVerifiedStatus({googleAccountEmail,googleConnectionRevision:revision,sheetResourceId:productionDelivery&&state.sheets.url?new URL(state.sheets.url).pathname.split('/')[3]:undefined,sheetCanTrash:productionDelivery&&state.sheets.state==='ready'&&state.sheets.available,sheetTitle:state.sheets.title,sheetAvailable:state.sheets.available,sheetHistory:state.sheets.history,backupVersions:state.drive.versions,reminders:state.telegram.reminders,reminderTime:state.telegram.time,reminderZone:state.telegram.zone,backupSuccess:state.telegram.backupSuccess,backupFailure:state.telegram.backupFailure,google:state.google==='connected',telegram:state.telegram.linked===true,sheetReady:state.sheets.configured===true,sheetAuto:state.sheets.auto===true,sheetSynced:typeof state.sheets.revision==='string'&&state.sheets.revision===verifiedHash,sheetConfirmedAt:state.sheets.confirmedAt??null,driveConfirmedAt:state.drive.confirmedAt??null,driveState:state.drive.state,sheetState:state.sheets.state,backup:state.drive.available===true&&state.drive.state==='ready',telegramAuto:state.telegram.auto===true,telegramAmounts:state.telegram.amounts===true,telegramLanguage:state.telegram.language==='தமிழ்'?'தமிழ்':'English'});
  };
  // Viewing an authenticated QA workspace must not imply a disconnected
  // provider merely because a different tab holds its exclusive draft lock.
  if (stage && !draft && stageOwner && isQAIdentity(stageOwner)) {
    void stageClient().functions.invoke('spenddesk-qa-integrations', { body: { action: 'status' } })
      .then(async ({ data, error }) => {
        if (error || !data || stageInvalidated) return;
        const verifiedHash=await snapshotHash(stageRemoteBase?.remote??null);
        if (!stageInvalidated) projectVerifiedIntegrations(data,verifiedHash);
      })
      .catch(() => undefined);
  }
  const settings = await mountSettingsRuntime({
    engine,
    persistentShell: true,
    stageMode: stage,
    signInMethod:verifiedSignInMethod(stageRemoteBase?.user.app_metadata),
    dateFormat:validDateFormat(savedDateFormat)?savedDateFormat:undefined,
    onContextualAdd: action => {
      setActive('dashboard', true);
      dashboard.openAddAction(action);
    },
  });
  resetRouteTransient = route => {
    const root = roots[route];
    // Cancel from the top down; never confirm a destructive action on leave.
    root.querySelectorAll<HTMLElement>('.sd-native-confirm,.sd-records-calendar-layer').forEach(node => node.dispatchEvent(new Event('sd-force-dismiss')));
    if (route === 'records') records.resetTransient();
    if (route === 'lending') lending.resetTransient();
    if (route === 'analytics') root.querySelectorAll<HTMLElement>('.overlay [data-close]').forEach(node=>node.click());
    if (route === 'settings' || route === 'integrations') {
      root.querySelector<HTMLElement>('[data-sd-clear-cancel]')?.click();
      root.querySelector<HTMLElement>('.overlay [data-a="close"],.overlay [data-act="close"],.overlay [data-close]')?.click();
    }
    if (route === 'dashboard') {
      root.querySelector<HTMLElement>('[data-sd5-exit-selection]')?.click();
      root.querySelector<HTMLElement>('.sd5-sheet-close')?.click();
      root.querySelector<HTMLElement>('[data-act="closedialog"]')?.click();
    }
  };
  registerPersistentShellNavigator((page, addAction, integration) => {
    const fromSettings = active === 'settings' && page === 'integrations';
    setActive(page, true, fromSettings);
    if(integration==='telegram'&&page==='integrations'){window.__spendDeskIntegrationsC1?.showTelegram();const url=new URL(location.href);url.searchParams.set('sub','telegram');history.replaceState({...history.state,sub:'telegram'},'',url);}
    if (addAction && (!stage || draft)) dashboard.openAddAction(addAction);
  });

  const shell = document.createElement('div');
  shell.className = 'native-shell-root';
  shell.id = 'native-shell';
  const chrome = createSharedShellMarkup('Dashboard');
  shell.innerHTML = `<div class="ns-header">${chrome.header}</div><div class="ns-side">${chrome.sidebar}</div><div class="ns-bottom">${chrome.bottom}</div>`;
  document.body.append(shell);
  let toggleStageSyncPopover: (() => void) | undefined;
  let signOutFromProfile: (() => void) | undefined;
  if(stage){
    // Allow only the shell navigation controls; all source forms and mutation
    // paths are deliberately unavailable until revision-safe persistence.
    shell.addEventListener('click',event=>{
      const target=event.target as Element;
      if(!target.closest('[data-page],[data-pop="account"],[data-pop="sync"],.sd-native-header-pop,.sd-auth-stage-bar,.ns-subpage-back')&&!(draft&&target.closest('[data-pop="calendar"],[data-pop="add"]'))){event.preventDefault();event.stopImmediatePropagation();}
    },true);
    // Sync is a status/recovery surface, not an integration menu. The QA-only
    // diagnostics are opt-in; native page actions reuse the same checked handlers.
    const managedSheetsPilot=workspaceAccess==='qa'
      &&location.origin==='https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app'
      &&new URLSearchParams(location.search).get('managedSheetsPilot')==='1';
    const showDiagnostics=!managedSheetsPilot&&canUseQAIntegrations(workspaceAccess)
      &&new URLSearchParams(location.search).get('qaTools')==='1';
    const feedback=(message:string,kind:'info'|'success'|'warning'|'error'='info')=>{if(!stageInvalidated)showSignatureToast(roots[active],message,kind==='success'||kind==='info',kind);};
    // Account access is separate from connected Google Drive/Sheets grants.
    // Only verified account metadata chooses a destination. Never invoke the demo dialog.
    let accountAccessBusy=false;
    document.addEventListener('click',event=>{
      const target=(event.target as Element)?.closest<HTMLElement>('#ns-settings [data-a="accessinfo"]');
      if(!target)return;
      event.preventDefault();event.stopImmediatePropagation();
      if(stageInvalidated||accountAccessBusy||signOutBusy)return;
      const method=verifiedSignInMethod(stageRemoteBase?.user.app_metadata);
      if(method==='Google'){window.open('https://myaccount.google.com/security','_blank','noopener,noreferrer');return;}
      if(method!=='Email'){feedback('Sign-in method could not be verified. No account action was taken.','warning');return;}
      if(!canUseQAIntegrations(workspaceAccess)){feedback('Password recovery is unavailable in this preview. Use the secure sign-in recovery flow.','info');return;}
      accountAccessBusy=true;
      void (async()=>{
        if(!await confirmStageAction({title:'Send password reset link?',message:'A recovery link will be sent to your verified sign-in email. Your financial records and connected services will not change. Save any pending records before opening the recovery link.',confirmLabel:'Send link'}))return;
        if(stageInvalidated||signOutBusy)return;
        const {data,error}=await stageClient().auth.getUser();
        const user=data.user;
        if(error||!user?.email||user.id!==stageOwner?.id||verifiedSignInMethod(user.app_metadata)!=='Email'||stageInvalidated)throw Error('Account not verified');
        const result=await stageClient().auth.resetPasswordForEmail(user.email,{redirectTo:stageUrl('auth',true).href});
        if(result.error||stageInvalidated)throw Error('Recovery request not confirmed');
        feedback('Recovery request accepted. Check your sign-in email.','success');
      })().catch(()=>feedback('Recovery request could not be confirmed. Try again later.','warning')).finally(()=>{accountAccessBusy=false;});
    },true);
    const bar=document.createElement('section');bar.className='sd-auth-stage-bar';bar.id='sd-stage-sync-popover';bar.hidden=true;bar.setAttribute('aria-label','Sync status and recovery');
    const summary=document.createElement('div');summary.className='sd-s4-summary';
    const mark=document.createElement('span');mark.className='sd-s4-mark';mark.setAttribute('aria-hidden','true');
    const summaryCopy=document.createElement('div');summaryCopy.className='sd-s4-copy';
    const heading=document.createElement('strong');heading.textContent='Checking';
    const notice=document.createElement('span');notice.setAttribute('role','status');summaryCopy.append(heading,notice);summary.append(mark,summaryCopy);
    let lastVerifiedAt:number|null=null;
    const renderSummary=(state:string,detail?:string)=>{const view=syncPresentation(state,lastVerifiedAt);if(bar.dataset.syncKind!==view.kind)bar.dataset.syncKind=view.kind;if(heading.textContent!==view.title)heading.textContent=view.title;const nextDetail=detail??view.description;if(notice.textContent!==nextDetail)notice.textContent=nextDetail;const icon=view.kind==='success'?'<path d="m5 12 4 4L19 6"/>':view.kind==='progress'?'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6"/>':view.kind==='warning'?'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01"/>':'<path d="M4 12h16"/>';if(mark.dataset.kind!==view.kind){mark.dataset.kind=view.kind;mark.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>';}};
    const deliveryNotice=document.createElement('span');deliveryNotice.setAttribute('role','status');deliveryNotice.hidden=!workspaceSave;deliveryNotice.textContent='QA integrations · external delivery requires connection and opt-in.';
    const qaInvoke=async(action:string,payload:Record<string,unknown>={})=>{
      if(stageInvalidated||!canUseQAIntegrations(workspaceAccess))throw Error('QA session required');
      const {data,error}=await stageClient().functions.invoke('spenddesk-qa-integrations',{body:{action,...payload}});
      if(error||!data||stageInvalidated)throw Error('Integration request not confirmed');
      return data;
    };
    const managedSheets=managedSheetsPilot||(productionWorkspaceBuild&&workspaceAccess==='candidate'
      &&import.meta.env.VITE_SPENDDESK_MANAGED_SHEETS==='true');
    const canUseSheets=managedSheets||canUseQAIntegrations(workspaceAccess);
    const canUseFullDelivery=productionDelivery||canUseQAIntegrations(workspaceAccess)&&!managedSheetsPilot;
    const deliveryInvoke=async(action:string,payload:Record<string,unknown>={})=>{
      if(!canUseFullDelivery||stageInvalidated)throw Error('Integration unavailable');
      if(!productionDelivery)return qaInvoke(action,payload);
      const {data,error}=await invokeProductionProvider('spenddesk-managed-sheets',{action,...payload});
      if(error||!data||stageInvalidated)throw Error('Integration request not confirmed');
      return data;
    };
    const telegramInvoke=(body:Record<string,unknown>)=>{
      if(!canUseFullDelivery||stageInvalidated)throw Error('Integration unavailable');
      return productionDelivery?invokeProductionProvider('telegram-connect',body):stageClient().functions.invoke('telegram-connect',{body});
    };
    const sheetsInvoke=async(action:string,payload:Record<string,unknown>={})=>{
      if(!managedSheets)return qaInvoke(action,payload);
      if(stageInvalidated)throw Error('Workspace session changed');
      const {data,error}=await (productionDelivery
        ? invokeProductionProvider('spenddesk-managed-sheets',{action,...payload})
        : stageClient().functions.invoke('spenddesk-managed-sheets',{body:{action,...payload}}));
      if(error||!data||stageInvalidated)throw Error('Sheets request not confirmed');
      return data;
    };
    let refreshIntegrationStatus:(()=>Promise<unknown>)|undefined;
    let deliveryChain=Promise.resolve();
    // Cloud sync uses the header and its status surface, not a detached floating banner.
    let inlineTrigger:HTMLElement|undefined;
    const startInline=(message:string,explicit?:HTMLElement)=>{
      const trigger=explicit??inlineTrigger;if(!trigger)return undefined;
      const root=trigger.closest<HTMLElement>('#ns-settings,#ns-integrations');
      if(!root)return undefined;
      return inlineAction(root,trigger,message,()=>root===roots.integrations?window.__spendDeskIntegrationsC1?.snapshot().page||'':window.__spendDeskSettingsC1?.snapshot().page||'');
    };
    const canDeliverRevision=(revision:string)=>!stageInvalidated&&!signOutBusy&&navigator.onLine&&stageBaseHash===revision;
    const retrySheets=async(revision:string, telegram:string)=>{
      const status=await retrySheetsDelivery({
        isCurrent:()=>canDeliverRevision(revision),
        send:async()=>(await sheetsInvoke('sheets_retry',{expectedHash:revision})).sheets,
        wait:delay=>new Promise(resolve=>window.setTimeout(resolve,delay)),
      });
      if(status==='synced'||status==='already_synced'){
        deliveryNotice.textContent='Sheets: '+status+' · Telegram: '+telegram;
        await refreshIntegrationStatus?.().catch(()=>undefined);
      }
    };
    const queueDelivery=(revision:string)=>{
      if(!canUseSheets)return;
      deliveryChain=deliveryChain.then(async()=>{
        if(!canDeliverRevision(revision))return;
        let result=await sheetsInvoke('after_save',{expectedHash:revision}).catch(()=>null);
        for(const delay of [500,1000,2000]){
          if(!canDeliverRevision(revision)||result?.telegram!=='retry_required')break;
          await new Promise(resolve=>window.setTimeout(resolve,delay));
          if(!canDeliverRevision(revision))return;
          result=await sheetsInvoke('after_save',{expectedHash:revision}).catch(()=>null);
        }
        if(!canDeliverRevision(revision))return;
        if(!result){
          deliveryNotice.textContent='Cloud saved · integration delivery not confirmed. Check status separately.';
          void retrySheets(revision,'unconfirmed');
          return;
        }
        deliveryNotice.textContent='Sheets: '+result.sheets+' · Telegram: '+result.telegram;
        if(['retry_required','review','unavailable'].includes(result.sheets)||result.telegram==='review')
          deliveryNotice.textContent='Cloud saved. Integration delivery needs attention.';
        if(result.sheets==='retry_required')void retrySheets(revision,result.telegram);
        if(result.telegram==='retry_required')deliveryNotice.textContent='Cloud saved. Telegram delivery is still pending.';
        await refreshIntegrationStatus?.().catch(()=>undefined);
      });
    };
    const syncTrigger=shell.querySelector<HTMLElement>('.ns-header [data-pop="sync"]')!;
    syncTrigger.setAttribute('aria-controls',bar.id);syncTrigger.setAttribute('aria-expanded','false');
    closeStageSyncPopover=()=>{bar.hidden=true;syncTrigger.setAttribute('aria-expanded','false');};
    toggleStageSyncPopover=()=>{if(!bar.hidden){closeStageSyncPopover?.();return;}closeSharedHeaderPopovers(roots[active]);bar.hidden=false;syncTrigger.setAttribute('aria-expanded','true');};
    document.addEventListener('pointerdown',event=>{const target=event.target as Node;if(!bar.contains(target)&&!syncTrigger.contains(target))closeStageSyncPopover?.();},true);
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!bar.hidden){closeStageSyncPopover?.();syncTrigger.focus({preventScroll:true});}},true);
    const exit=document.createElement('button');exit.type='button';exit.textContent='Sign out';
    const renderStageNotice=()=>{
      syncTrigger.dataset.stageSync=stageSyncLabel().toLowerCase();syncTrigger.setAttribute('aria-busy',String(saveBusy));
      if(!draft){renderSummary('Read only',draftLockUnavailable?'Safe local draft storage is unavailable. Choose Retry editing to reconnect.':'Cloud preview only.');checkSync.hidden=true;return;}
      const pending=journal?.hasDraft;
      const conflict=journal?.conflict||remoteChanged||saveConflict;
      const display=stageSyncLabel();
      renderSummary(display,saveUncertain?'Save not confirmed. Draft retained.':conflict?(pending?'Checking cloud changes. Your unsaved records are protected.':'Checking the latest cloud records.'):stageRemote==='unavailable'?'Cloud status unavailable.':legacyRecovered?'Cloud reopened automatically. Older unsynced changes are retained separately and were not applied.':undefined);
      engine.workspace.lockStageDraft(Boolean(journal?.conflict||saveConflict||remoteChanged&&workspaceAccess!=='candidate'||saveBusy||saveUncertain||signOutBusy),signOutBusy?'Signing out.':saveBusy?'Saving to cloud. Try again when sync finishes.':saveUncertain?'Save not confirmed. Open Sync status and choose Retry sync.':pending?'Reconciling cloud changes. Your unsaved records are protected.':'Refreshing cloud records. Close the open form to finish.');
      const recovery=Boolean(!workspaceSave||conflict||saveUncertain||stageRemote==='offline'||stageRemote==='unavailable');
      exportButton.hidden=!pending||!recovery;discard.hidden=!pending||!Boolean(conflict);discard.disabled=saveBusy||saveUncertain;reload.hidden=!(conflict&&!pending)||saveBusy;
      cloudSave.hidden=!workspaceSave||!pending;cloudSave.disabled=saveBusy||signOutBusy||(!saveUncertain&&(Boolean(journal?.conflict||remoteChanged)||stageRemote!=='current'))||!navigator.onLine;cloudSave.textContent=saveBusy?'Syncing…':saveUncertain||saveConflict?'Retry sync':'Sync now';checkSync.hidden=Boolean(pending&&workspaceSave);checkSync.disabled=saveBusy||signOutBusy||checkSync.getAttribute('aria-busy')==='true';
      autoSync?.observe(pending?journal!.draftRevision:null,Boolean(workspaceSave&&pending&&!stageInvalidated&&!conflict&&!saveBusy&&!saveUncertain&&!signOutBusy&&stageRemote==='current'&&navigator.onLine),productionDelivery?ledgerSaveDelay(stageRemoteBase?.remote,engine.store.getState().workspace):undefined);
      const label=shell.querySelector<HTMLElement>('.sd-dashboard-header [data-pop="sync"] .dateword:last-of-type');if(label&&label.textContent!==stageSyncLabel())label.textContent=stageSyncLabel();
    };
    const cloudSave=document.createElement('button');cloudSave.type='button';cloudSave.hidden=true;cloudSave.textContent='Save to cloud';
    const commitQA=async(manual:boolean)=>{
      if(!workspaceSave||!journal?.hasDraft||stageInvalidated||cloudSave.disabled||saveBusy)return;
      const w=engine.store.getState().workspace;if(!w)return;
      if(!manual&&(saveUncertain||stageRemote!=='current'||remoteChanged||saveConflict||journal.conflict))return;
      // Syncing a user's existing local draft is a normal save, not a destructive action.
      saveBusy=true;renderStageNotice();
      try{
        const result=await workspaceSave.commit(w);
        if(stageInvalidated)return;
        if(result==='conflict'){saveConflict=true;saveUncertain=false;feedback('Cloud changed. Checking for safe merge…','warning');startRemoteWatch();return;}
        // Only a confirmed write or unchanged snapshot can clear the local draft.
        saveUncertain=false;saveConflict=false;
        try{
          const confirmed=workspaceSave.getConfirmedSnapshot();
          const hash=await snapshotHash(confirmed);
          if(stageInvalidated)return;
          stopRemote?.();
          journal.discard();
          journal=new StageOfflineJournal(stageOwner!,confirmed,hash,draftStorage);
          stageBaseHash=hash;lastVerifiedAt=Date.now();stageRemoteBase={...stageRemoteBase!,remote:confirmed,workspace:w};
          remoteChanged=false;stageRemote='checking';
          engine.store.update(state=>({...state,sync:{...state.sync,phase:'idle'}}));
          startRemoteWatch();
          // Confirmed save is reflected in the header; avoid a toast for each automatic save.
          if(confirmed&&result!=='unchanged')queueDelivery(hash);
        }catch{saveConflict=true;notice.textContent='Cloud acknowledged · reload to review; export any retained draft.';return;}
      }catch{saveUncertain=true;feedback('Save not confirmed. Draft retained; retry from Sync status.','warning');}finally{saveBusy=false;if(!stageInvalidated)renderStageNotice();}
    };
    const syncSheetsNow=async(allowUnlinked=false)=>{
      if(!canUseSheets){if(allowUnlinked)return 'Cloud is up to date. Google Sheets is not linked.';throw Error('Sheets unavailable');}
      const revision=stageBaseHash;
      if(!revision)throw Error('Cloud revision unavailable');
      // The same serialized provider call serves both visible Sync now controls.
      // The server verifies expectedHash again before any Google write.
      const work=deliveryChain.then(()=>manualSheetsSync({
        revision,
        isCurrent:()=>canDeliverRevision(revision)&&!journal?.hasDraft&&!journal?.conflict&&!remoteChanged&&!saveConflict&&!saveUncertain&&!saveBusy,
        send:()=>sheetsInvoke('sheets_sync',{expectedHash:revision}),
        refresh:async()=>{await refreshIntegrationStatus?.();},
        allowUnlinked,
      }));
      deliveryChain=work.then(()=>undefined,()=>undefined);
      return work;
    };
    cloudSave.addEventListener('click',()=>{void (async()=>{await commitQA(true);if(!journal?.hasDraft&&!saveConflict&&!saveUncertain){try{feedback(await syncSheetsNow(true),'success');}catch{feedback('Cloud saved. Sheets sync not confirmed.','warning');}}})();});
    const checkSync=document.createElement('button');checkSync.type='button';checkSync.textContent='Sync now';
    let resolveRemoteCheck:((status:RemoteNotice)=>void)|undefined;
    const checkedNotice=document.createElement('span');checkedNotice.hidden=true;checkedNotice.setAttribute('role','status');
    checkSync.addEventListener('click',async()=>{
      if(checkSync.disabled||stageInvalidated)return;
      const report=(message:string)=>{checkedNotice.textContent=message;checkedNotice.hidden=false;};
      const complete=(message:string)=>{report(message);feedback(message,'success');};
      checkSync.disabled=true;checkSync.textContent='Syncing…';checkSync.setAttribute('aria-busy','true');report('Syncing…');
      try{
        if(!navigator.onLine){report('Offline. Your local draft is retained.');return;}
        if(!draft){report('Read-only session. Open an editing tab to sync.');return;}
        if(saveBusy||signOutBusy){report('Cloud action already running.');return;}
        if(stageRemote==='current'&&!remoteChanged&&!journal?.conflict&&!saveConflict&&!saveUncertain){complete(await syncSheetsNow(true));return;}
        const status=await new Promise<RemoteNotice>(resolve=>{const timer=window.setTimeout(()=>{resolveRemoteCheck=undefined;resolve('unavailable');},15000);resolveRemoteCheck=value=>{window.clearTimeout(timer);resolveRemoteCheck=undefined;resolve(value);};startRemoteWatch();});
        if(stageInvalidated)return;
        if(status==='current'){report('Syncing Google Sheets…');complete(await syncSheetsNow(true));}else report(status==='changed'?'Cloud changed. Review before editing.':'Cloud status not confirmed.');
      }catch{report('Sync not confirmed. Try again when online.');feedback('Sync not confirmed.','warning');}
      finally{checkSync.disabled=false;checkSync.textContent='Sync now';checkSync.removeAttribute('aria-busy');}
    });
    if(workspaceSave)autoSync=new StageAutoSync(()=>void commitQA(false));
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='Export draft';exportButton.hidden=true;
    const discard=document.createElement('button');discard.type='button';discard.textContent='Keep draft & reopen cloud';discard.hidden=true;
    const recoveryExport=document.createElement('button');recoveryExport.type='button';recoveryExport.textContent='Download retained draft';recoveryExport.hidden=!stageOwner||!latestRecoveryDraft(stageOwner.id,localStorage);
    const reload=document.createElement('button');reload.type='button';reload.textContent='Reload cloud';reload.hidden=true;
    exportButton.addEventListener('click',()=>{try{const url=URL.createObjectURL(new Blob([journal!.exportJson()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spenddesk-local-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{notice.textContent='Unable to export draft.';}});
    discard.addEventListener('click',async()=>{const revision=journal?.draftRevision;if(!await confirmStageAction({title:'Keep draft and reopen cloud?',message:'Your unsynced changes will be retained on this device as a recovery copy, not merged or deleted. The verified cloud workspace will reopen for editing. You can download the retained draft from Sync status.',confirmLabel:'Keep & reopen'}))return;if(stageInvalidated||saveBusy||saveUncertain||!journal?.hasDraft||journal.draftRevision!==revision)return;try{journal.archive();location.reload();}catch{notice.textContent='Unable to retain the draft safely. No changes discarded.';}});
    recoveryExport.addEventListener('click',()=>{try{if(stageInvalidated||!stageOwner||engine.store.getState().identity.userId!==stageOwner.id)return;const key=latestRecoveryDraft(stageOwner.id,localStorage),raw=key&&localStorage.getItem(key);if(!raw)throw Error('No recovery copy');const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spenddesk-retained-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{notice.textContent='Unable to download retained draft.';}});
    reload.addEventListener('click',()=>location.reload());
    if(draftLockUnavailable){const retry=document.createElement('button');retry.type='button';retry.textContent='Retry editing';retry.addEventListener('click',()=>location.reload());bar.append(retry);}
    const signOut=async()=>{
      if(exit.disabled||stageInvalidated||saveBusy||signOutBusy)return;
      if(!await confirmStageAction({title:'Sign out?',message:journal?.hasDraft?'Your unsynced draft will stay on this device. You can sign in again to recover it.':'You can sign in again at any time.',confirmLabel:'Sign out',destructive:true}))return;
      if(exit.disabled||stageInvalidated||saveBusy||signOutBusy)return;
      exit.disabled=true;signOutBusy=true;renderStageNotice();try{await stageSignOut();}catch(e){signOutBusy=false;exit.disabled=false;renderStageNotice();notice.textContent=stageError(e);showSignatureToast(roots[active],stageError(e),false,signatureKind(stageError(e),false));}
    };
    signOutFromProfile=()=>{void signOut();};
    // The page remains usable even for non-QA accounts or an unavailable
    // draft lock. Guard every source demo mutation before its handlers run.
    if(!workspaceSave){
      const lockedMessage=()=>draftLockUnavailable?'Safe local draft storage is unavailable. Retry editing to reconnect.':'This preview is read-only for cloud settings and integrations. No data was changed.';
      const deny=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation();feedback(lockedMessage(),'warning');};
      document.addEventListener('click',event=>{
        const el=event.target as HTMLElement;
        const root=el.closest('#ns-settings,#ns-integrations');if(!root)return;
        if(el.closest('select,input:not(#scsearch):not(#c1search)')){deny(event);return;}
        const b=el.closest<HTMLElement>('button,[data-a],[data-act],[data-toggle]');if(!b)return;
        if(b.closest('[data-page],[data-pop]'))return;
        const action=b.dataset.a||b.dataset.act||'';
        const decision=readOnlySettingsAction(root===roots.settings?'settings':'integrations',action,b.dataset.version,b.dataset.filter);
        if(decision==='integrations'){event.preventDefault();event.stopImmediatePropagation();setActive('integrations',true,true);return;}
        if(decision==='signout'){event.preventDefault();event.stopImmediatePropagation();void signOut();return;}
        if(decision!=='navigate')deny(event);
      },true);
      document.addEventListener('change',event=>{
        const el=event.target as HTMLElement;if(!el.closest('#ns-settings,#ns-integrations'))return;
        if(el.id==='scsearch'||el.id==='c1search')return;
        if(el.id==='sccurrency'&&el instanceof HTMLSelectElement)el.value=engine.store.getState().settings.currency;
        deny(event);
      },true);
      document.addEventListener('keydown',event=>{
        const el=event.target as HTMLElement;if(!el.closest('#ns-settings,#ns-integrations'))return;
        if(event.key==='Tab'||event.key==='Escape'||el.id==='scsearch'||el.id==='c1search')return;
        if(el.matches('input,select,textarea'))deny(event);
      },true);
    }
    bar.append(summary,checkSync,checkedNotice);
    if(showDiagnostics)bar.append(deliveryNotice);
    let reviewedConflict='';
    const offerConflictReview=(key:string)=>{
      if(stageInvalidated||saveBusy||saveUncertain||signOutBusy||!navigator.onLine||!journal?.hasDraft||reviewedConflict===key)return;
      if(document.documentElement.classList.contains('sd-shell-modal-active')||document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])'))return;
      reviewedConflict=key;
      queueMicrotask(()=>{if(!stageInvalidated&&!discard.hidden&&!discard.disabled)discard.click();});
    };
    // Only a genuinely open form in the visible route can defer a remote
    // snapshot. The persistent shell also mounts hidden sheets for other routes.
    const hasActiveEditor=()=>document.documentElement.classList.contains('sd-shell-modal-active')||
      [...roots[active].querySelectorAll<HTMLElement>('[aria-modal="true"]:not([hidden])'),...document.querySelectorAll<HTMLElement>('body > dialog[open]')].some(node=>{
        if(node.closest('#m15 .app:not(.open) .sheet'))return false;
        const style=getComputedStyle(node);
        return node.getClientRects().length>0&&style.display!=='none'&&style.visibility!=='hidden';
      });
    const startRemoteWatch=()=>{stopRemote?.();stopRemote=watchStageRemote(stageOwner!,stageBaseHash!,(status,snapshot)=>{
      if(stageInvalidated)return;
      if(!draft){
        if(status==='changed'&&snapshot&&stageOwner&&stageRemoteBase){
          stageBaseHash=snapshot.hash;stageRemoteBase={...stageRemoteBase,remote:snapshot.remote,workspace:snapshot.workspace};
          engine.workspace.initializeReadOnly(stageOwner,snapshot.workspace,snapshot.remote);
          stageRemote='current';lastVerifiedAt=Date.now();renderStageNotice();startRemoteWatch();
        }else{stageRemote=status;renderStageNotice();}
        return;
      }
      // Only adopt a verified remote snapshot if no local draft or write is outstanding.
      // A competing edit retains the journal and continues to require review.
      const local=engine.store.getState().workspace;
      const confirmedDraft=Boolean(status==='changed'&&snapshot?.remote&&local&&journal?.hasDraft&&saveUncertain&&!saveBusy&&!signOutBusy&&sameLedgerRows(local,snapshot.workspace));
      const editing=hasActiveEditor();
      const canAdopt=workspaceAccess==='candidate'&&status==='changed'&&snapshot?.remote&&stageRemoteBase&&workspaceSave&&journal&&(confirmedDraft?!editing:(!saveBusy&&!saveUncertain&&!signOutBusy&&navigator.onLine&&!editing));
      if(canAdopt&&snapshot&&stageRemoteBase&&stageOwner){
        try{
          let nextJournal=new StageOfflineJournal(stageOwner,snapshot.remote,snapshot.hash,draftStorage,{hash:stageBaseHash!,rows:stageRemoteBase.workspace});
          if(nextJournal.legacyConflict){nextJournal=nextJournal.recoverLegacyConflict();legacyRecovered=true;recoveryExport.hidden=false;feedback('Cloud reopened. Older unsynced changes retained separately.','info');}
          if(nextJournal.conflict){saveConflict=true;throw Error('Local draft retained');}
          const nextSave=new StagePersistence(stageOwner,snapshot.remote,validatedWorkspaceCandidateTransport(candidateEndpoint));
          autoSync?.cancel();journal=nextJournal;workspaceSave=nextSave;stageBaseHash=snapshot.hash;
          stageRemoteBase={...stageRemoteBase,remote:snapshot.remote,workspace:snapshot.workspace};
          remoteChanged=false;saveConflict=false;saveUncertain=false;stageRemote='current';lastVerifiedAt=Date.now();
          engine.workspace.initializeDraft(stageOwner,nextJournal.restore(snapshot.workspace),snapshot.remote);
          engine.workspace.setStageJournal(w=>journal!.save(w));
          if(journal.hasDraft)engine.workspace.markDraftChanged();
          renderStageNotice();resolveRemoteCheck?.('current');
          void refreshIntegrationStatus?.().catch(()=>undefined);
          startRemoteWatch();return;
        }catch{saveConflict=true;/* Preserve local state if the verified snapshot cannot safely be adopted. */}
      }
      stageRemote=status;if(status==='changed')remoteChanged=true;else if(status==='current'){remoteChanged=false;lastVerifiedAt=Date.now();if(!journal?.hasDraft&&!journal?.conflict&&!saveBusy&&!saveUncertain&&!signOutBusy)saveConflict=false;}
      renderStageNotice();if(status!=='checking')resolveRemoteCheck?.(status);
      if(!editing&&(saveConflict||journal?.conflict)&&journal?.hasDraft&&!saveBusy&&!saveUncertain)offerConflictReview(snapshot?.hash??stageBaseHash??'conflict');
    });};
    // A form open during a remote change must not permanently strand a clean
    // workspace. Recheck once after its overlay closes; never overwrite a draft.
    let cleanRecoveryRequested=false;
    retryCleanRemote=()=>{
      if(!draft||stageInvalidated||(!remoteChanged&&!journal?.conflict)||saveBusy||saveUncertain||signOutBusy||!navigator.onLine){cleanRecoveryRequested=false;return;}
      if(hasActiveEditor()){cleanRecoveryRequested=false;return;}
      if(!cleanRecoveryRequested){cleanRecoveryRequested=true;startRemoteWatch();}
    };
    if(draft){bar.append(cloudSave,exportButton,discard,recoveryExport,reload);engine.store.subscribe(renderStageNotice);}
    startRemoteWatch();
    window.addEventListener('pagehide',()=>{stageInvalidated=true;autoSync?.dispose();stopRemote?.();releaseLock?.();},{once:true});
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
    const sheetsPreview=document.createElement('button');sheetsPreview.type='button';sheetsPreview.textContent='Sheets preview';
    sheetsPreview.addEventListener('click',()=>{
      if(stageInvalidated||!window.confirm('Download a local Sheets mapping preview containing financial records? No Google upload will occur.'))return;
      try{const workspace=engine.store.getState().workspace;if(!workspace)throw Error('Workspace unavailable.');
        const preview=buildSheetsPreview(workspace);const url=URL.createObjectURL(new Blob([JSON.stringify(preview,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spenddesk-sheets-preview.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        notice.textContent=preview.warnings.length?'Sheets preview exported · review warnings':'Sheets preview exported · no upload';
      }catch{notice.textContent='Unable to export Sheets preview safely.';}
    });
    const backup=document.createElement('button');backup.type='button';backup.textContent='Encrypted backup';
    const restore=document.createElement('button');restore.type='button';restore.textContent='Restore preview';
    const telegram=document.createElement('button');telegram.type='button';telegram.textContent='Telegram status';
    const alerts=document.createElement('button');alerts.type='button';alerts.textContent='Alert preview';
    const current=()=>{const w=engine.store.getState().workspace;if(stageInvalidated||!stageRemoteBase||!w)throw Error('Workspace unavailable.');return w;};
    const askBackupPassphrase=(creating:boolean, uploadToDrive=false):Promise<string|null>=>new Promise(resolve=>{
      if(stageInvalidated){resolve(null);return;}
      const dialog=document.createElement('dialog');dialog.className='sd-stage-password-dialog';
      const form=document.createElement('form');form.method='dialog';
      const heading=document.createElement('h2');heading.id='sd-backup-password-title';
      heading.textContent=uploadToDrive?'Back up to Google Drive':creating?'Create encrypted backup':'Unlock backup';
      dialog.setAttribute('aria-labelledby',heading.id);form.append(heading);
      const label=document.createElement('label');label.htmlFor='sd-backup-password';label.textContent='Backup password';
      const field=document.createElement('div');field.className='sd-backup-password-field';
      const input=document.createElement('input');input.id=label.htmlFor;input.type='password';input.required=true;
      input.minLength=minimumBackupPasswordLength;input.maxLength=1024;input.autocomplete='off';input.spellcheck=false;
      const visibility=document.createElement('button');visibility.className='sd-backup-password-visibility';visibility.type='button';
      const showPassword=(visible:boolean)=>{
        input.type=visible?'text':'password';
        visibility.setAttribute('aria-label',visible?'Hide password':'Show password');
        visibility.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>${visible?'<path d="m3 3 18 18"/>':''}</svg>`;
      };
      showPassword(false);
      visibility.onclick=()=>showPassword(input.type==='password');
      field.append(input,visibility);form.append(label,field);
      if(creating){
        const hint=document.createElement('small');
        hint.id='sd-backup-password-hint';hint.textContent='Four digits or a longer password.';
        input.setAttribute('aria-describedby',hint.id);
        form.append(hint);
      }
      const controls=document.createElement('div');const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';const ok=document.createElement('button');ok.type='submit';ok.textContent=creating?'Continue':'Preview';controls.append(cancel,ok);form.append(controls);dialog.append(form);document.body.append(dialog);
      let result:string|null=null;
      cancel.onclick=()=>dialog.close();
      input.oninput=()=>input.setCustomValidity('');
      form.onsubmit=event=>{
        event.preventDefault();
        if(!validBackupPassword(input.value)){input.setCustomValidity('Use four digits or a longer backup password.');input.reportValidity();return;}
        result=input.value;dialog.close();
      };
      dialog.addEventListener('close',()=>{input.value='';dialog.remove();resolve(stageInvalidated?null:result);},{once:true});try{dialog.showModal();}catch{dialog.remove();resolve(null);}
    });
    backup.addEventListener('click',async()=>{if(stageInvalidated||backup.disabled)return;
      backup.disabled=true;try{if(!await confirmStageAction({title:'Export encrypted ledger backup?',message:'Includes transactions and lending records, including local drafts. Excludes receipts, phone numbers, settings and integration credentials. No Drive upload. Keep your passphrase safe.',confirmLabel:'Continue'}))return;if(stageInvalidated)return;const pass=await askBackupPassphrase(true);if(pass===null)return;const data=await exportLedgerBackup(stageRemoteBase!.user,stageRemoteBase!.remote,current(),pass);if(stageInvalidated)return;const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spenddesk-ledger-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);feedback('Encrypted ledger backup exported.','success');}catch{feedback('Unable to create backup safely.','error');}finally{backup.disabled=false;}});
    restore.addEventListener('click',()=>{if(stageInvalidated)return;const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.addEventListener('change',async()=>{const f=input.files?.[0];if(!f||stageInvalidated)return;if(f.size>20_000_000){notice.textContent='Backup exceeds local size limit.';return;}restore.disabled=true;try{const pass=await askBackupPassphrase(false);if(pass===null)return;const r=await previewLedgerBackup(stageRemoteBase!.user,stageRemoteBase!.remote,current(),await f.text(),pass);if(stageInvalidated)return;window.alert(`Backup preview only — no restore applied\nTransactions: ${r.transactions} (+${r.transactionChanges.added}, edited ${r.transactionChanges.changed}, absent ${r.transactionChanges.missing})\nLoans: ${r.lendItems} (+${r.lendingChanges.added}, edited ${r.lendingChanges.changed}, absent ${r.lendingChanges.missing})\nCash wallet: ${r.summary['Cash wallet']}\nSalary in bank: ${r.summary['Salary in bank']}\n${r.warnings.join('\n')}`);feedback('Backup reviewed · no changes applied.');}catch{feedback('Backup rejected: passphrase, account, format or ledger validation failed.','error');}finally{restore.disabled=false;}});input.click();});
    telegram.addEventListener('click',async()=>{if(stageInvalidated)return;telegram.disabled=true;try{const status=await readTelegramStageStatus(stageRemoteBase!.user.id);if(!stageInvalidated)notice.textContent=`Telegram: ${status} · no message sent`;}catch{if(!stageInvalidated)notice.textContent='Telegram status unavailable.';}finally{telegram.disabled=false;}});
    alerts.addEventListener('click',()=>{try{const plan=buildAlertPreview(stageRemoteBase!.workspace,current(),stageRemoteBase!.remote?.currency||'LKR');window.alert(`Telegram preview only · ${plan.length} possible notifications\n\n${plan.slice(0,8).map(x=>x.message).join('\n\n')}${plan.length>8?'\n…more records':''}`);}catch{notice.textContent='Unable to prepare alert preview.';}});
    if(workspaceSave){
      const sheetsStatus=document.createElement('button');sheetsStatus.type='button';sheetsStatus.textContent='Google Sheets status';
      const sheetsConnect=document.createElement('button');sheetsConnect.type='button';sheetsConnect.textContent='Connect Google Sheets';
      const sheetsAction=async(action:'status'|'start')=>{
        if(stageInvalidated||saveBusy||signOutBusy||!canUseSheets)return;
        sheetsStatus.disabled=true;sheetsConnect.disabled=true;const ui=startInline(action==='start'?'Opening secure Google authorization…':'Checking Google connection…');
        try{
          if(managedSheetsPilot){
            const message='Connect Google in the regular QA workspace before opening the Premium pilot.';
            if(ui)ui.finish(message,'info');else feedback(message,'info');
            return;
          }
          const c=stageClient();
          const {data,error}=await c.functions.invoke(managedSheets?'google-sheets-oauth':'spenddesk-qa-sheets-connect',{body:{action,...(productionDelivery&&action==='start'?{returnRoute:'native'}:{})}});
          if(stageInvalidated)return;
          if(error||!data)throw Error('Sheets connection unavailable');
          if(action==='status'){
            if(!['connected','disconnected','reconnect_required'].includes(data.status))throw Error('Invalid Sheets status');
            notice.textContent=data.status==='connected'?'Google Sheets connected':data.status==='reconnect_required'?'Google Sheets needs reconnection':'Google Sheets not connected';
          }else{
            const url=new URL(data.authorizationUrl);
            if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth'||url.username||url.password)throw Error('Invalid Google authorization URL');
            location.assign(url.href);
          }
        }catch{if(!stageInvalidated){if(ui)ui.finish('Google connection unavailable. Try again.','error');else feedback('Google connection unavailable. No spreadsheet data changed.','error');}}
        finally{sheetsStatus.disabled=false;sheetsConnect.disabled=false;}
      };
      sheetsStatus.addEventListener('click',()=>void sheetsAction('status'));
      sheetsConnect.addEventListener('click',()=>{if(!stageInvalidated)void sheetsAction('start');});
      if(showDiagnostics)bar.append(sheetsStatus,sheetsConnect);
      let qaToolsBusy=false;
      const canWriteVerifiedBase = () => !stageInvalidated && !journal?.hasDraft && !journal?.conflict && !remoteChanged && !saveConflict && !saveBusy && !saveUncertain && !signOutBusy && stageRemote === 'current' && navigator.onLine && !!stageBaseHash && !!stageRemoteBase;
      const clean = () => canWriteVerifiedBase() && !!stageRemoteBase?.remote;
      const requireClean=()=>{if(!clean())throw Error('Save pending records or reload verified cloud data first.');};
      const buttons:HTMLButtonElement[]=[];
      const toolActions=new Map<string, HTMLButtonElement>();
      toolActions.set('Connect Google Sheets',sheetsConnect);
      toolActions.set('Encrypted backup',backup);
      toolActions.set('Restore preview',restore);
      const sheetLink=document.createElement('a');sheetLink.hidden=true;sheetLink.target='_blank';sheetLink.rel='noopener noreferrer';sheetLink.textContent=managedSheets?'Open managed spreadsheet':'Open QA spreadsheet';sheetLink.style.cssText='grid-column:1/-1;padding:6px;color:var(--accent,var(--green));overflow-wrap:anywhere';
      const showSheetLink=(raw:unknown)=>{if(typeof raw!=='string')return;const url=new URL(raw),parts=url.pathname.split('/');if(url.origin==='https://docs.google.com'&&parts.length===5&&parts[1]==='spreadsheets'&&parts[2]==='d'&&/^[A-Za-z0-9_-]+$/.test(parts[3])&&parts[4]==='edit'){if(productionDelivery){url.search='';url.hash='gid=200';}sheetLink.href=url.href;sheetLink.hidden=false;}};
      let statusSequence=0,passiveStatusBusy=false;
      const refreshDelivery=async()=>{
        const request=++statusSequence;const state=await sheetsInvoke('status');
        if(request!==statusSequence||stageInvalidated)return state;
        deliveryNotice.textContent='Google: '+state.google+' · Sheets: '+(state.sheets.configured?'ready':'not set up')+' / '+state.sheets.state+' · Auto: '+(state.sheets.auto?'on':'off')+' · Telegram: '+(state.telegram.linked?'linked':'not linked')+' / '+state.telegram.state+' · Auto: '+(state.telegram.auto?'on':'off')+' · Drive: '+(state.drive.available?'backup available':'no backup')+' / '+state.drive.state;
        projectVerifiedIntegrations(state);
        if(state.google==='connected'&&state.sheets.url)showSheetLink(state.sheets.url);else sheetLink.hidden=true;
        return state;
      };
      if(canUseSheets){refreshIntegrationStatus=refreshDelivery;refreshRouteStatus=route=>{if(passiveStatusBusy||!['integrations','settings','dashboard'].includes(route))return;passiveStatusBusy=true;void refreshDelivery().catch(()=>undefined).finally(()=>{passiveStatusBusy=false;});};}
      const addTool=(label:string,work:(enabled?:boolean)=>Promise<string|void>,switchPreference=false)=>{
        const b=document.createElement('button');b.type='button';b.textContent=label;buttons.push(b);toolActions.set(label,b);if(showDiagnostics)bar.append(b);
        b.addEventListener('click',async()=>{
          if(qaToolsBusy||stageInvalidated||saveBusy||signOutBusy)return;
          const checked=switchPreference?inlineTrigger?.getAttribute('aria-checked'):null;
          const enabled=checked==='true'?false:checked==='false'?true:undefined;
          const sheetCreate=inlineTrigger?.getAttribute('data-act')==='createSheet';
          const pending=sheetCreate?'Preparing…':enabled===undefined?label+'…':enabled?'Enabling…':'Disabling…';
          qaToolsBusy=true;buttons.forEach(x=>x.disabled=true);const ui=startInline(pending);
          try{const message=await work(enabled);if(message&&!switchPreference){if(ui&&!sheetCreate)ui.finish(message,'success');else{ui?.cancel();feedback(message,'success');}}else ui?.cancel();}
          catch(e){if(!stageInvalidated){const message=e instanceof Error&&e.message==='Save pending records or reload verified cloud data first.'?e.message:switchPreference?'Couldn’t update. Tap the switch to retry.':'Request not confirmed. Check connection/status before retrying.';if(ui&&!sheetCreate)ui.finish(message,'error');else{ui?.cancel();feedback(message,'warning');}}}
          finally{qaToolsBusy=false;buttons.forEach(x=>x.disabled=false);}
        });
      };
      addTool('Integration status',async()=>{await refreshDelivery();return 'Connection status checked.';});
      const createSheetLabel=managedSheets?'Create managed spreadsheet':'Create QA spreadsheet';
      addTool(createSheetLabel,async()=>{
        requireClean();
        const state=await refreshDelivery();
        if(productionDelivery){
          const title=await askSpreadsheetName();if(title===null)return;
          if(state.sheets.available&&!await confirmStageAction({title:'Use new spreadsheet?',message:'The new spreadsheet will become active. Your previous file stays in Google Drive.',confirmLabel:'Create'}))return;
          requireClean();const expectedResource=state.sheets.url?new URL(state.sheets.url).pathname.split('/')[3]:null;
          const v=await sheetsInvoke('sheets_setup',{title,replace:true,expectedResource});
          if(v.configured!==true)throw Error('Creation not confirmed');
          showSheetLink(v.url);await refreshDelivery();if(active==='integrations')window.__spendDeskIntegrationsC1?.showSheets();return v.recovered===true?'Existing spreadsheet recovered.':'Spreadsheet created.';
        }
        if(state.sheets.available){if(state.sheets.url)showSheetLink(state.sheets.url);return 'Existing spreadsheet is ready.';}
        requireClean();const v=await sheetsInvoke('sheets_setup');showSheetLink(v.url);await refreshDelivery();return 'Spreadsheet ready.';
      });
      addTool('Sync Sheets now',async()=>{requireClean();return syncSheetsNow();});
      if(showDiagnostics){
        const result=document.createElement('p');result.setAttribute('role','status');
        let preflightHash:string|undefined;
        const premiumAction=async(action:'sheets_premium_preflight'|'sheets_premium_install'|'sheets_premium_refresh')=>{
          requireClean();
          const expectedHash=stageBaseHash!;
          if(action==='sheets_premium_install'&&preflightHash!==expectedHash){
            result.textContent='Run the premium preflight for the current cloud revision first.';
            return;
          }
          preflightHash=undefined;
          result.textContent=action==='sheets_premium_preflight'?'Checking premium installation…':action==='sheets_premium_install'?'Installing premium sheets…':'Refreshing managed premium sheets…';
          try{
            const {data,error}=await stageClient().functions.invoke('spenddesk-qa-integrations',{body:{action,expectedHash}});
            if(stageInvalidated)return;
            if(error){
              const context='context'in error?error.context:undefined;
              const body=context instanceof Response?await context.json().catch(()=>null):null;
              const code=body?.error;
              result.textContent=typeof code==='string'&&/^[a-z_]{1,45}$/.test(code)?'Premium request blocked · '+code:'Premium request unconfirmed. Check status before retrying.';
              return;
            }
            if(data?.mode==='read_only_preflight'&&Number.isInteger(data.requestCount)){
              if(data.operation==='install')preflightHash=expectedHash;
              result.textContent='Premium preflight passed · '+data.operation+' · '+data.requestCount+' requests';
            }else if(data?.installed===true&&data.revision===expectedHash){
              result.textContent='Premium sheets installed · existing spreadsheet retained';
              await refreshDelivery();
            }else if(action==='sheets_premium_refresh'&&data?.revision===expectedHash){
              result.textContent=data.sheets==='synced'?'Premium sheet refresh confirmed':'Premium sheet refresh unconfirmed · '+data.sheets;
              await refreshDelivery();
            }else result.textContent='Premium result unconfirmed. Check status before retrying.';
          }catch{result.textContent='Premium request unconfirmed. Check status before retrying.';}
        };
        addTool('Premium sheets preflight',()=>premiumAction('sheets_premium_preflight'));
        addTool('Install premium sheets',()=>premiumAction('sheets_premium_install'));
        addTool('Refresh premium sheets',()=>premiumAction('sheets_premium_refresh'));
        bar.append(result);
      }
      addTool('Toggle Sheets auto-sync',async requested=>{
        if(!productionDelivery)requireClean();else if(stageInvalidated||!navigator.onLine||signOutBusy)throw Error('Connection unavailable');
        const enabled=requested??!(await refreshDelivery()).sheets.auto;
        if(!productionDelivery)requireClean();
        const result=await sheetsInvoke('sheets_auto',{enabled});
        if(result.enabled!==enabled||(await refreshDelivery()).sheets.auto!==enabled)throw Error('Preference not confirmed');
        if(enabled&&stageBaseHash&&!journal?.hasDraft&&!saveBusy&&!saveConflict&&!saveUncertain&&!remoteChanged){try{await syncSheetsNow();}catch{feedback('Auto-sync enabled. Initial sync not confirmed.','warning');}}
      },true);
      addTool('Connect Telegram',async()=>{const {data,error}=await telegramInvoke({action:'create_link'});if(error||stageInvalidated)throw Error('Telegram unavailable');const url=new URL(data.deepLink);const parts=url.pathname.split('/');if(url.origin!=='https://t.me'||parts.length!==2||!/^[A-Za-z0-9_]+$/.test(parts[1])||!/^sdsk_[A-Za-z0-9_-]+$/.test(url.searchParams.get('start')||''))throw Error('Invalid link');location.assign(url.href);});
      addTool('Disconnect Telegram',async()=>{
        if(!await confirmStageAction({title:'Disconnect Telegram?',message:'SpendDesk will stop sending Telegram alerts to this chat.',confirmLabel:'Disconnect',destructive:true}))return;
        if(stageInvalidated)return;
        const {data,error}=await telegramInvoke({action:'disconnect'});
        if(error||data?.disconnected!==true||stageInvalidated)throw Error('Telegram disconnect not confirmed');
        if((await refreshDelivery()).telegram.linked)throw Error('Telegram disconnect not confirmed');
        return 'Telegram disconnected.';
      });
      addTool('Test Telegram',async()=>{if(stageInvalidated)return;const {data,error}=await telegramInvoke({action:'test'});if(error||!data?.delivered)throw Error('Delivery not confirmed');return 'Test message delivered.';});
      const saveTelegramPreference=async(patch:{amounts:boolean}|{language:'English'|'தமிழ்'})=>{
        const result=await deliveryInvoke('telegram_preferences',{patch});
        const verified=await refreshDelivery();
        if('amounts'in patch?(result.amounts!==patch.amounts||verified.telegram.amounts!==patch.amounts):(result.language!==patch.language||verified.telegram.language!==patch.language))throw Error('Preference not confirmed');
        return 'Telegram preference saved.';
      };
      addTool('Toggle Telegram amounts',async enabled=>{const state=await refreshDelivery();return saveTelegramPreference({amounts:enabled??(state.telegram.amounts!==true)});},true);
      addTool('Telegram English',async()=>saveTelegramPreference({language:'English'}));
      addTool('Telegram Tamil',async()=>saveTelegramPreference({language:'தமிழ்'}));
      const savePhase2Preference=async(patch:Record<string,unknown>)=>{
        const result=await deliveryInvoke('telegram_phase2_preferences',{patch});
        if(result.saved!==true)throw Error('Telegram preferences not confirmed');
        return refreshDelivery();
      };
      for(const [key,label] of [['reminders','Toggle reminders'],['backupSuccess','Toggle backup success'],['backupFailure','Toggle backup failure']]){
        addTool(label,async enabled=>{
          const next=enabled??((await refreshDelivery()).telegram[key]!==true);
          const verified=await savePhase2Preference({[key]:next});
          if(verified.telegram[key]!==next)throw Error('Telegram preference not confirmed');
        },true);
      }
      addTool('Save reminder schedule',async()=>{
        const draft=window.__spendDeskIntegrationsC1?.snapshot().reminderDraft;
        if(!draft)throw Error('Reminder schedule is unavailable');
        await savePhase2Preference({time:draft.time,zone:draft.zone});
        return 'Reminder schedule updated.';
      });
      let reminderInFlight=false;
      const tickReminder=()=>{
        if(stageInvalidated||reminderInFlight||!navigator.onLine||document.visibilityState!=='visible')return;
        reminderInFlight=true;
        void deliveryInvoke('telegram_reminder_tick').catch(()=>undefined).finally(()=>{reminderInFlight=false;});
      };
      if(canUseFullDelivery){
        const timer=window.setInterval(tickReminder,60_000);
        window.addEventListener('pagehide',()=>window.clearInterval(timer),{once:true});
      }
      const setSheetAttachment=async(attached:boolean)=>{
        const result=await sheetsInvoke('sheets_attachment',{attached});
        if(result.attached!==attached)throw Error('Spreadsheet link not confirmed');
        await refreshDelivery();
        return attached?'Managed spreadsheet linked.':'Spreadsheet unlinked. The file remains in Google Drive.';
      };
      addTool('Link managed spreadsheet',async()=>setSheetAttachment(true));
      let catalogRequest=0;
      const loadSheetCatalog=async()=>{
        if(!productionDelivery)return;
        const request=++catalogRequest,connection=googleAccountRevision;
        integrations.setSheetCatalog(undefined,true);
        try{
          const result=await sheetsInvoke('sheets_list');
          if(stageInvalidated||request!==catalogRequest||connection!==googleAccountRevision)return;
          const files=Array.isArray(result.files)?result.files.filter((file:any)=>typeof file.id==='string'&&/^[A-Za-z0-9_-]{15,256}$/.test(file.id)&&typeof file.name==='string'&&typeof file.created==='string'):[];
          integrations.setSheetCatalog(files,false,result.limited===true);
        }catch{if(!stageInvalidated&&request===catalogRequest&&connection===googleAccountRevision)integrations.setSheetCatalog(undefined,false,false,true);}
      };
      let selectingSheet=false;
      const selectCatalogSheet=async(id:string,trigger:HTMLElement)=>{
        if(selectingSheet||qaToolsBusy||saveBusy||signOutBusy)return;
        selectingSheet=true;
        const name=trigger.querySelector('h3')?.textContent?.trim()||'Spreadsheet';
        const ui=inlineAction(roots.integrations,trigger,'Linking…',()=>window.__spendDeskIntegrationsC1?.snapshot().page??'');
        const stillSelecting=()=>!stageInvalidated&&active==='integrations'&&window.__spendDeskIntegrationsC1?.snapshot().page==='selectSheet';
        try{
          requireClean();const state=await refreshDelivery();
          const expectedResource=state.sheets.url?new URL(state.sheets.url).pathname.split('/')[3]:null;
          if(expectedResource!==id||!state.sheets.configured){
            requireClean();const result=await sheetsInvoke('sheets_select',{id,expectedResource});
            if(result.selected!==true||result.id!==id)throw Error('Selection not confirmed');
          }
          const verified=await refreshDelivery();
          if(stageInvalidated)return;
          if(!verified.sheets.configured||!verified.sheets.url||new URL(verified.sheets.url).pathname.split('/')[3]!==id)throw Error('Selection not confirmed');
          ui.cancel();if(stillSelecting())window.__spendDeskIntegrationsC1?.showSheets();
          feedback(name+' linked successfully.','success');
          try{await syncSheetsNow();}catch{if(!stageInvalidated)feedback(name+' linked. Sync not confirmed.','warning');}
        }catch{if(!stageInvalidated){ui.finish('Link not confirmed. Tap to retry.','error');if(!stillSelecting())feedback('Spreadsheet selection not confirmed.','warning');}}
        finally{selectingSheet=false;}
      };
      addTool('Unlink managed spreadsheet',async()=>setSheetAttachment(false));
      if(productionDelivery)addTool('Delete spreadsheet',async()=>{
        requireClean();const state=await refreshDelivery();if(!state.sheets.url)throw Error('No spreadsheet selected');
        const expectedResource=new URL(state.sheets.url).pathname.split('/')[3];
        if(!await confirmStageAction({title:'Move to trash?',message:'This spreadsheet will move to Google Drive Trash. Your SpendDesk records stay safe.',confirmLabel:'Move to trash',destructive:true}))return;
        requireClean();const result=await sheetsInvoke('sheets_trash',{expectedResource,confirm:true});
        if(result.trashed!==true)throw Error('Trash not confirmed');await refreshDelivery();window.__spendDeskIntegrationsC1?.showSheets();return 'Spreadsheet moved to trash.';
      });
      addTool('Save spreadsheet name',async()=>{
        const name=roots.integrations.querySelector<HTMLInputElement>('#c1name')?.value.trim();
        if(!name)throw Error('Enter a spreadsheet name');
        const result=await sheetsInvoke('sheets_rename',{title:name});
        if(result.title!==name)throw Error('Spreadsheet rename not confirmed');
        roots.integrations.querySelector<HTMLElement>('[data-act="cancelDialog"]')?.click();
        await refreshDelivery();
        return 'Spreadsheet name saved.';
      });
      addTool('Toggle Telegram alerts',async requested=>{
        requireClean();
        const enabled=requested??!(await refreshDelivery()).telegram.auto;
        requireClean();
        const result=await deliveryInvoke('telegram_auto',{enabled});
        if(result.enabled!==enabled)throw Error('Preference not confirmed');
        const verified=await refreshDelivery();
        if(verified.telegram.auto!==enabled)throw Error('Preference not confirmed');
      },true);
      let backupPassword:string|null=null,backupDue=Infinity,backupTimer:number|undefined;
      let backupPlan:SessionSchedule={mode:'Daily',time:'02:00',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,day:'Monday',monthday:'1'};
      const showBackupSchedule=()=>integrations.setSessionBackup({...backupPlan,mode:backupPassword===null?'Manual':backupPlan.mode,enabled:backupPassword!==null,next:backupPassword===null?'Not scheduled':new Intl.DateTimeFormat(undefined,{timeZone:backupPlan.zone,dateStyle:'medium',timeStyle:'short'}).format(backupDue)});
      const stopBackupSchedule=(render=true)=>{backupPassword=null;backupDue=Infinity;if(backupTimer!==undefined)window.clearInterval(backupTimer);backupTimer=undefined;if(render&&!stageInvalidated)showBackupSchedule();};
      window.addEventListener('pagehide',()=>stopBackupSchedule(false),{once:true});
      const uploadEncryptedDriveBackup=async(pass:string,network?:'any'|'wifi',automatic=false)=>{
        requireClean();const hash=stageBaseHash!;const data=await exportLedgerBackup(stageRemoteBase!.user,stageRemoteBase!.remote,current(),pass);
        requireClean();if(stageBaseHash!==hash)throw Error('Cloud changed');
        if(!backupNetworkEligible(network,reportedBackupNetwork()))throw Error('Network condition not met');
        const v=await deliveryInvoke('drive_upload',{expectedHash:hash,backup:data,automatic});if(v.uploaded!==true)throw Error('Upload not confirmed');
        await refreshDelivery();
      };
      const tickBackup=async()=>{
        if(stageInvalidated){stopBackupSchedule(false);return;}
        if(backupPassword===null||backupTick(Date.now(),backupDue,clean()&&backupNetworkEligible(backupPlan.network,reportedBackupNetwork()),qaToolsBusy||!!document.querySelector('dialog[open]'))!=='run')return;
        qaToolsBusy=true;const pass=backupPassword;
        try{await uploadEncryptedDriveBackup(pass,backupPlan.network,true);if(backupPassword!==null&&!stageInvalidated){backupDue=nextScheduledBackupAt(Date.now(),backupPlan);showBackupSchedule();feedback('Scheduled encrypted Drive backup uploaded.','success');}}
        catch{stopBackupSchedule();feedback('Automatic backup paused: upload not confirmed. Check Drive status before enabling again.','warning');}
        finally{qaToolsBusy=false;}
      };
      addTool('Save backup schedule',async()=>{
        const field=window.__spendDeskIntegrationsC1?.snapshot().scheduleDraft;
        if(!field)throw Error('Schedule is unavailable');
        if(field.mode==='Manual'){stopBackupSchedule();return 'Manual backup mode saved.';}
        requireClean();
        const plan={mode:field.mode,time:field.time,zone:field.zone,day:field.day,monthday:field.monthday,network:field.network==='wifi'?'wifi':'any'} as SessionSchedule;
        if(plan.network==='wifi'&&!backupNetworkSupported(reportedBackupNetwork()))throw Error('Wi-Fi-only restriction is unavailable in this browser');
        nextScheduledBackupAt(Date.now(),plan);
        const state=await deliveryInvoke('status');if(state.google!=='connected'||state.drive.state!=='ready')throw Error('Drive connection not ready');
        const pass=await askBackupPassphrase(true);if(pass===null)return;
        requireClean();stopBackupSchedule(false);backupPlan=plan;backupDue=nextScheduledBackupAt(Date.now(),plan);backupPassword=pass;showBackupSchedule();backupTimer=window.setInterval(()=>void tickBackup(),30_000);
        return 'Schedule enabled for this unlocked session.';
      });
      addTool('Disconnect Google account',async()=>{
        if(!await confirmStageAction({title:'Disconnect Google account?',message:'Sheets sync and Drive backups will stop. Existing records and Google files stay safe.',confirmLabel:'Disconnect',destructive:true}))return;
        if(stageInvalidated||saveBusy||signOutBusy)throw Error('Action unavailable');
        const result=await deliveryInvoke('google_disconnect',{confirm:true});if(result.disconnected!==true)throw Error('Disconnect not confirmed');
        stopBackupSchedule(false);showBackupSchedule();
        const state=await refreshDelivery();if(state.google!=='disconnected')throw Error('Disconnect not confirmed');
        feedback('Google account disconnected.','success');
      });
      addTool('Backup to Google Drive',async()=>{requireClean();const pass=await askBackupPassphrase(true,true);if(pass===null)return;await uploadEncryptedDriveBackup(pass);return 'Encrypted backup uploaded.';});
      const restoreProtected=async(raw:string,hash:string,allowLegacyLocal=false)=>{
        requireClean();if(stageBaseHash!==hash)throw Error('Cloud changed');
        const legacy=allowLegacyLocal&&productionDelivery&&isLegacyLocalBackup(raw);
        if(legacy&&!await confirmStageAction({title:'Import older SpendDesk backup?',message:'This older local JSON file has no verified account identity. Continue only if it is your own backup. Only ledger records will be imported; settings and connected accounts stay unchanged. Set a password to protect the recovery copy.',confirmLabel:'This is my backup'}))return;
        const pass=await askBackupPassphrase(legacy);if(pass===null)return;
        requireClean();if(stageBaseHash!==hash)throw Error('Cloud changed');
        const plan=legacy
          ? await prepareProtectedLegacyRestore(stageRemoteBase!.user,stageRemoteBase!.remote,current(),raw,pass,true)
          : await prepareProtectedRestore(stageRemoteBase!.user,stageRemoteBase!.remote,current(),raw,pass);
        requireClean();if(stageBaseHash!==hash||!sameSnapshot(plan.before,{transactions:current().transactions,lendItems:current().lendItems}))throw Error('Cloud changed');
        const p=plan.preview;
        if(!await confirmStageAction({title:'Review restore',message:'Transactions: '+p.transactions+' (added '+p.transactionChanges.added+', changed '+p.transactionChanges.changed+', removed '+p.transactionChanges.missing+'). Loans: '+p.lendItems+' (added '+p.lendingChanges.added+', changed '+p.lendingChanges.changed+', removed '+p.lendingChanges.missing+'). Settings and connected accounts stay unchanged. Save an encrypted recovery file first.',confirmLabel:'Continue'}))return;
        requireClean();if(stageBaseHash!==hash||!sameSnapshot(plan.before,{transactions:current().transactions,lendItems:current().lendItems}))throw Error('Cloud changed');
        const url=URL.createObjectURL(new Blob([plan.recovery],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spenddesk-before-restore-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        if(!await confirmStageAction({title:'Replace current records?',message:'Confirm you have saved the encrypted recovery file. You need the same passphrase to open it.',confirmLabel:'Restore',destructive:true}))return;
        requireClean();if(stageBaseHash!==hash||!sameSnapshot(plan.before,{transactions:current().transactions,lendItems:current().lendItems}))throw Error('Cloud changed');
        engine.workspace.persistStageRows(plan.next.transactions,plan.next.lendItems);engine.workspace.markDraftChanged();
        return 'Restore staged. Cloud save follows normal conflict checks.';
      };
      if(productionDelivery)addTool('Move backup to trash',async()=>{
        const version=window.__spendDeskIntegrationsC1?.snapshot().selectedVersion;
        if(!version||version==='legacy')throw Error('Backup unavailable');
        if(!await confirmStageAction({title:'Move to trash?',message:'This backup will move to Google Drive trash. Your current records stay safe.',confirmLabel:'Move to trash',destructive:true}))return;
        if(stageInvalidated||window.__spendDeskIntegrationsC1?.snapshot().selectedVersion!==version)return;
        const result=await deliveryInvoke('drive_trash',{version,confirm:true});
        if(result.trashed!==true||result.version!==version)throw Error('Trash not confirmed');
        await refreshDelivery();
        window.__spendDeskIntegrationsC1?.showBackupHistory();
        return 'Backup moved to trash.';
      });
      addTool('Restore Drive backup',async()=>{requireClean();const hash=stageBaseHash!;const version=window.__spendDeskIntegrationsC1?.snapshot().selectedVersion;const d=await deliveryInvoke('drive_download',version?{version}:{});if(typeof d.backup!=='string')throw Error('Backup unavailable');return await restoreProtected(d.backup,hash);});
      const localRestore=document.createElement('button');localRestore.type='button';
      toolActions.set('Restore local backup',localRestore);
      localRestore.addEventListener('click',()=>{
        const trigger=inlineTrigger;
        if(qaToolsBusy||!clean()){feedback('Save pending records or reload verified cloud data first.','warning');return;}
        const hash=stageBaseHash!;const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
        input.addEventListener('change',async()=>{const f=input.files?.[0];if(!f||stageInvalidated)return;if(f.size>20_000_000){feedback('Backup exceeds local size limit.','warning');return;}
          if(qaToolsBusy)return;qaToolsBusy=true;localRestore.disabled=true;const ui=startInline('Reviewing encrypted backup…',trigger);
          try{const message=await restoreProtected(await f.text(),hash,true);if(message){if(ui)ui.finish(message,'success');else feedback(message,'info');}else ui?.cancel();}
          catch{const message='Restore not applied. Check passphrase, ownership, ledger validation and current cloud revision.';if(ui)ui.finish(message,'error');else feedback(message,'warning');}
          finally{qaToolsBusy=false;localRestore.disabled=false;}
        },{once:true});input.click();
      });
      const extendedQASettings=()=>canUseQAIntegrations(workspaceAccess)&&location.origin==='https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app';
      const saveSettings=async(patch:Record<string,unknown>)=>{
        if (workspaceAccess === 'candidate') {
          if (!canWriteVerifiedBase()) throw Error('Settings require a verified cloud workspace.');
        } else requireClean();
        const hash = stageBaseHash!;
        if((patch.category as {op?:string}|undefined)?.op==='remove'&&!await confirmStageAction({title:'Delete category?',message:'This category will be removed only if it is safe to delete. Existing records are protected.',confirmLabel:'Delete',destructive:true}))return;
        if(!canWriteVerifiedBase()||stageBaseHash!==hash)throw Error('Cloud changed');
        saveBusy=true;renderStageNotice();
        try{
          let v;
          if(workspaceAccess==='qa')v=await qaInvoke('settings',{expectedHash:hash,patch});
          else{
            if(workspaceAccess!=='candidate'||stageInvalidated)throw Error('Workspace unavailable');
            const {data:before,error:beforeError}=await stageClient().auth.getUser();
            if(beforeError||before.user?.id!==stageOwner?.id||stageInvalidated)throw Error('Account changed');
            const {data,error}=await stageClient().functions.invoke(candidateEndpoint,{body:{action:'settings',expectedHash:hash,patch}});
            const {data:after,error:afterError}=await stageClient().auth.getUser();
            if(error||afterError||after.user?.id!==stageOwner?.id||stageInvalidated)throw Error('Settings not confirmed');
            v=data;
          }
          if(v.result==='conflict'){saveConflict=true;throw Error('Cloud changed');}
          if(!['saved','already_saved'].includes(v.result))throw Error('Settings save not confirmed');
          location.reload();
        }catch(e){saveConflict=true;throw e;}finally{saveBusy=false;renderStageNotice();}
      };
      const saveSettingsFromPage=(patch:Record<string,unknown>,trigger?:HTMLElement)=>{
        if(qaToolsBusy||stageInvalidated||saveBusy||signOutBusy)return;
        qaToolsBusy=true;const ui=startInline('Saving settings…',trigger);
        void saveSettings(patch).then(()=>ui?.cancel()).catch(()=>{if(!stageInvalidated){const message='Settings not confirmed. Save pending records or reload verified cloud data first.';if(ui)ui.finish(message,'error');else feedback(message,'warning');}}).finally(()=>{qaToolsBusy=false;});
      };
      addTool('QA profile settings',async()=>{
        requireClean();const w=current();const name=window.prompt('Profile display name',w.profile.name||'');if(name===null)return;
        const currency=window.prompt('Currency label (no exchange-rate conversion)',engine.store.getState().settings.currency);if(currency===null)return;
        const daily=window.prompt('Daily refresh: true or false',String(engine.store.getState().settings.dailyRefresh));if(daily===null)return;
        if(!['true','false'].includes(daily.trim()))throw Error('Invalid settings');
        await saveSettings({name,currency,dailyRefresh:daily.trim()==='true'});
      });
      if(showDiagnostics)bar.append(sheetLink);
      if(canUseSheets)void refreshDelivery().then(state=>{
        if(productionDelivery&&state.google==='connected'&&window.__spendDeskIntegrationsC1?.snapshot().page==='selectSheet')void loadSheetCatalog();
        const url = new URL(location.href);
        const result = url.searchParams.get('google_sheets');
        if(!result||stageInvalidated)return;
        url.searchParams.delete('google_sheets');history.replaceState(history.state,'',url);
        if(result==='connected'&&state.google==='connected')feedback('Google account connected.','success');
        else if(result==='cancelled')feedback('Google authorization was cancelled.','info');
        else feedback('Google connection could not be completed. Please reconnect.','error');
      }).catch(()=>{if(!stageInvalidated){deliveryNotice.textContent='Integration status could not be verified. No connection is assumed.';feedback('Unable to verify Google connection.','warning');}});
      // Route original native actions into the authenticated QA operations.
      // Never permit the reference document's mock mutation handlers.
      const openTool=(name:string,trigger?:HTMLElement)=>{
        const button=toolActions.get(name);
        if(stageInvalidated)return;
        if(qaToolsBusy||saveBusy||signOutBusy)return;
        if(!button||button.disabled){if(trigger)startInline('',trigger)?.finish('Action unavailable.','error');else feedback('Action unavailable.','warning');return;}
        inlineTrigger=trigger;try{button.click();}finally{inlineTrigger=undefined;}
      };
      const saveNativeSettingsDialog=(trigger?:HTMLElement)=>{
        const source=window.__spendDeskSettingsC1?.snapshot();
        const name=roots.settings.querySelector<HTMLInputElement>('#scname')?.value.trim();
        if(!source||!name){feedback('Enter a name.','warning');return;}
        if(/[<>\x00-\x1f]/.test(name)||name.length>(source.dialog==='profile'?80:60)){feedback('Enter a valid name within the allowed length.','warning');return;}
        if(source.page==='account'&&source.dialog==='profile'){
          if(source.profileDraft?.busy){feedback('Wait for the photo to finish processing.','warning');return;}
          const patch:Record<string,unknown>={};if(name!==source.profile.name)patch.name=name;
          const photo=source.profileDraft?.avatar??null;
          if(source.profileDraft&&photo!==source.profile.avatar){if(!extendedQASettings()){feedback('Profile photo changes are not available in this preview.','warning');return;}if(photo!==null&&(!/^data:image\/(jpeg|png|webp);base64,/.test(photo)||photo.length>220000)){feedback('Choose a smaller JPG, PNG or WebP photo.','warning');return;}patch.avatar=photo;}
          if(!Object.keys(patch).length){roots.settings.querySelector<HTMLElement>('[data-a="close"]')?.click();return;}
          saveSettingsFromPage(patch,trigger);return;
        }
        if((source.dialog==='addcat'||source.dialog==='rename')&&source.categories.some(c=>String(c.id)!==(source.dialog==='rename'?String(source.selected):'')&&c.name.trim().toLowerCase()===name.toLowerCase())){feedback('This category name already exists.','warning');return;}
        if(source.page==='categories'&&source.dialog==='addcat'&&(source.filter==='Income'||source.filter==='Expense')){
          saveSettingsFromPage({category:{op:'add',id:'cat-'+crypto.randomUUID(),name,type:source.filter}},trigger);return;
        }
        if(source.page==='category'&&source.dialog==='rename'&&source.selected!==undefined){
          saveSettingsFromPage({category:{op:'rename',id:String(source.selected),name}},trigger);return;
        }
        feedback('This setting is not connected yet.','warning');
      };
      const stop=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation();};
      const unavailable=(event:Event)=>{stop(event);const trigger=(event.target as HTMLElement)?.closest<HTMLElement>('button,[data-a],[data-act],[data-toggle]');if(trigger)startInline('',trigger)?.finish('Not available in this preview. No data changed.','info');else feedback('This operation is not connected yet. No data was changed.','warning');};
      document.addEventListener('click',event=>{
        const el=event.target as HTMLElement;
        const root=el.closest('#ns-settings,#ns-integrations');
        if(!root||!workspaceSave)return;
        const b=el.closest<HTMLElement>('button,[data-a],[data-act],[data-toggle]');
        if(!b)return;
        if(b.closest('[data-page],[data-pop]'))return;
        const action=b.dataset.a||b.dataset.act||'';
        if(root===roots.settings){
          if(action==='go:integrations'){stop(event);setActive('integrations',true,true);return;}
          if(action==='signout'){stop(event);void signOut();return;}
          if(action==='profile'||action==='close')return;
          if(action==='pickphoto'||action==='removephoto'){const source=window.__spendDeskSettingsC1?.snapshot();if(extendedQASettings()&&source?.page==='account'&&source.dialog==='profile')return;unavailable(event);return;}
          if(action.startsWith('date:')){stop(event);const format=action.slice(5);if(!extendedQASettings()||!validDateFormat(format)){feedback('Date format changes are not available in this preview.','warning');return;}if(window.__spendDeskSettingsC1?.snapshot().dateFormat===format&&validDateFormat(savedDateFormat))return;saveSettingsFromPage({dateFormat:format},b);return;}
          if(action==='save'){stop(event);saveNativeSettingsDialog(b);return;}
          if(action==='addcat'||action==='rename'||action==='remove'){const source=window.__spendDeskSettingsC1?.snapshot();if(source?.page==='category'&&action!=='addcat'){const category=source.categories.find(c=>String(c.id)===String(source.selected));if(!category||category.id==='cat-salary'||(category.used||0)>0){stop(event);feedback('This category is protected or used by existing records.','warning');return;}}if(source?.page==='categories'||source?.page==='category')return;unavailable(event);return;}
          if(action==='confirmremove'){stop(event);const source=window.__spendDeskSettingsC1?.snapshot();if(source?.page==='category'&&source.dialog==='remove'&&source.selected!==undefined)saveSettingsFromPage({category:{op:'remove',id:String(source.selected)}},b);else feedback('No category selected.','warning');return;}
          if(action==='download'||action==='export'){stop(event);openTool('Encrypted backup',b);return;}
          if(action==='pick'||action==='restore'||action==='confirmrestore'){stop(event);openTool('Restore local backup',b);return;}
          if(action==='back'||action.startsWith('appearance:')||action.startsWith('filter:')||action.startsWith('category:')||action.startsWith('wallet:smart-')||['go:wallets','go:settings','go:account','go:access','go:appearance','go:formats','go:categories','go:privacy','go:data','go:import','go:export'].includes(action))return;
          unavailable(event);return;
        }
        if(managedSheets){
          const actions:Record<string,string>={
            'connect:sheets':'Connect Google Sheets', unlink:'Unlink managed spreadsheet',
            createSheet:createSheetLabel, sync:'Sync Sheets now',
          };
          if(productionDelivery&&action==='go:selectSheet'){stop(event);window.__spendDeskIntegrationsC1?.showSheetSelection();void loadSheetCatalog();return;}
          if(productionDelivery&&b.dataset.file){stop(event);void selectCatalogSheet(b.dataset.file,b);return;}
          if(b.dataset.file==='1'){stop(event);openTool('Link managed spreadsheet',b);return;}
          if(b.dataset.toggle==='auto'){stop(event);openTool('Toggle Sheets auto-sync',b);return;}
          if(action==='renameSheet'||action==='cancelDialog')return;
          if(action==='confirmDialog'&&window.__spendDeskIntegrationsC1?.snapshot().dialogAction==='rename'){stop(event);openTool('Save spreadsheet name',b);return;}
          if(action==='openSheet'&&!sheetLink.hidden){stop(event);window.open(sheetLink.href,'_blank','noopener,noreferrer');return;}
          if(actions[action]){stop(event);openTool(actions[action],b);return;}
        }
        if(action==='deleteSheet'&&productionDelivery){stop(event);openTool('Delete spreadsheet',b);return;}
        if(action==='trashBackup'&&productionDelivery){stop(event);openTool('Move backup to trash',b);return;}
        if(!canUseFullDelivery){
          if(readOnlySettingsAction('integrations',action,b.dataset.version,b.dataset.filter)==='navigate')return;
          unavailable(event);return;
        }
        if(window.__spendDeskIntegrationsC1?.snapshot().page==='schedule'&&['Manual','Daily','Weekly','Monthly'].includes(b.dataset.mode||''))return;
        if(window.__spendDeskIntegrationsC1?.snapshot().page==='schedule'&&b.dataset.sdSchedulePicker==='true')return;
        if(window.__spendDeskIntegrationsC1?.snapshot().page==='schedule'&&action==='cancelSchedule')return;
        const actions:Record<string,string>={
          'connect:sheets':'Connect Google Sheets','connect:drive':'Connect Google Sheets','connect:telegram':'Connect Telegram',
          'disconnect:sheets':'Disconnect Google account','disconnect:drive':'Disconnect Google account','disconnect:telegram':'Disconnect Telegram',
          'unlink':'Unlink managed spreadsheet','createSheet':createSheetLabel,'sync':'Sync Sheets now','backup':'Backup to Google Drive','restore':'Restore Drive backup',
          'saveSchedule':'Save backup schedule','saveReminders':'Save reminder schedule',
          'testMessage':'Test Telegram','openBot':'Connect Telegram','authorizeTelegram':'Connect Telegram',
          'openSheet':'Integration status',
        };
        if(b.dataset.file==='1'){stop(event);openTool('Link managed spreadsheet',b);return;}
        if(action==='renameSheet'||action==='cancelDialog')return;
        if(action==='confirmDialog'&&window.__spendDeskIntegrationsC1?.snapshot().dialogAction==='rename'){stop(event);openTool('Save spreadsheet name',b);return;}
        if(b.dataset.toggle==='lending'||b.dataset.toggle==='backupSuccess'||b.dataset.toggle==='backupFailure'){
          const label=b.dataset.toggle==='lending'?'Toggle reminders':b.dataset.toggle==='backupSuccess'?'Toggle backup success':'Toggle backup failure';
          stop(event);openTool(label,b);return;
        }
        if(b.dataset.toggle==='auto'){stop(event);openTool('Toggle Sheets auto-sync',b);return;}
        if(b.dataset.toggle==='transactions'){stop(event);openTool('Toggle Telegram alerts',b);return;}
        if(b.dataset.toggle==='amounts'){stop(event);openTool('Toggle Telegram amounts',b);return;}
        if(b.dataset.lang==='English'||b.dataset.lang==='தமிழ்'){stop(event);openTool(b.dataset.lang==='English'?'Telegram English':'Telegram Tamil',b);return;}
        if(action==='openSheet'&&!sheetLink.hidden){stop(event);window.open(sheetLink.href,'_blank','noopener,noreferrer');return;}
        if(actions[action]){stop(event);openTool(actions[action],b);return;}
        if(action==='back'||['go:sheets','go:drive','go:telegram','go:history','go:contents','go:syncHistory','go:activity','go:sheetSettings','go:selectSheet','go:schedule','go:reminders','go:language'].includes(action)||(!!b.dataset.version&&/^(legacy|[a-f0-9-]{36})$/.test(b.dataset.version))||Boolean(b.dataset.filter))return;
        unavailable(event);
      },true);
      document.addEventListener('change',event=>{
        const el=event.target as HTMLElement;
        if(el.closest('#ns-settings')&&el.id==='sccurrency'&&el instanceof HTMLSelectElement){stop(event);const currency=el.value;const previous=engine.store.getState().settings.currency;el.value=previous;if(currency===previous)return;if(!/^[A-Z]{3}$/.test(currency)){feedback('Choose a valid currency.','warning');return;}saveSettingsFromPage({currency},el);}
        else if(el.closest('#ns-settings,#ns-integrations')&&el instanceof HTMLInputElement&&el.type==='file'){const source=window.__spendDeskSettingsC1?.snapshot();if(el.id==='scphoto'&&extendedQASettings()&&source?.page==='account'&&source.dialog==='profile')return;unavailable(event);}
      },true);
      document.addEventListener('keydown',event=>{const el=event.target as HTMLElement;if(el.closest('#ns-settings')&&el.id==='scname'&&event.key==='Enter'){stop(event);saveNativeSettingsDialog();}},true);
    }
    if(showDiagnostics)bar.append(sheetsPreview,backup,restore,telegram,alerts);
    shell.append(bar);
    renderStageNotice();
  }
  const headerEl = shell.querySelector<HTMLElement>('.ns-header > .sd-dashboard-header')!;
  // Keep both responsive brand rows mounted. Only the contextual Back and
  // title change; replacing the header would remove the persistent logo.
  const headerBrand = headerEl.querySelector<HTMLElement>(':scope > .row:first-child')!;
  const sidebarBrand = shell.querySelector<HTMLElement>('.sd-dashboard-sidebar .brand')!;
  const createContextBack = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ns-subpage-back';
    button.setAttribute('aria-label', 'Back');
    button.hidden = true;
    button.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
    return button;
  };
  const compactBack = createContextBack();
  const desktopBack = createContextBack();
  headerBrand.prepend(compactBack);
  sidebarBrand.prepend(desktopBack);
  const contextTitle = document.createElement('span');
  contextTitle.className = 'ns-subpage-title';
  contextTitle.hidden = true;
  headerBrand.after(contextTitle);
  const subpageHistoryDepth: Record<Route, number> = {
    dashboard: 0,
    records: 0,
    analytics: 0,
    lending: 0,
    integrations: 0,
    settings: 0,
  };
  let lastSubpageTitle: Record<Route, string | null> = {
    dashboard: null,
    records: null,
    analytics: null,
    lending: null,
    integrations: null,
    settings: null,
  };
  let suppressSubpageHistory = false;

  const getRouteSubpageTitle = (route: Route): string | null => {
    if(route==='analytics')return isSalaryReportOpen()?'Salary report':null;
    if (route !== 'settings' && route !== 'integrations') return null;
    const root = roots[route];
    const hasBack = Boolean(root.querySelector('.main > header .back'));
    if (!hasBack) {
      // The root Settings page is a top-level destination, not a subpage.
      // Only source-owned nested pages are allowed to request the shared Back
      // control, so a main Settings visit keeps the normal command header.
      if (route === 'integrations' && integrationsFromSettings) return 'Integrations';
      return null;
    }
    return root.querySelector<HTMLElement>('.main > main h1')?.textContent?.trim() || (route === 'settings' ? 'Settings' : 'Integrations');
  };

  const renderSubpageHeader = () => {
    const title = getRouteSubpageTitle(active);
    const sourceBack = roots[active].querySelector<HTMLButtonElement>('.main > header .back');
    const showBack = Boolean(title);
    headerEl.classList.toggle('is-subpage', showBack);
    compactBack.hidden = desktopBack.hidden = !showBack;
    compactBack.disabled = desktopBack.disabled = Boolean(sourceBack?.disabled);
    contextTitle.hidden = !showBack;
    if (contextTitle.textContent !== (title || '')) contextTitle.textContent = title || '';
  };
  syncShellSubpage = renderSubpageHeader;
  resetSettingsSubpages = () => {
    suppressSubpageHistory = true;
    window.__spendDeskSettingsC1?.showOverview();
    subpageHistoryDepth.settings = 0;
    lastSubpageTitle.settings = 'settings';
    queueMicrotask(() => { suppressSubpageHistory = false; });
  };

  resetIntegrationSubpages = destination => {
    const bridge=window.__spendDeskIntegrationsC1;if(!bridge)return;
    suppressSubpageHistory=true;
    if(destination==='sheets')bridge.showSheets();else bridge.showOverview();
    subpageHistoryDepth.integrations=0;lastSubpageTitle.integrations=bridge.snapshot().page;
    queueMicrotask(()=>{suppressSubpageHistory=false;});
  };

  const syncSubpageObservation = (route: 'settings' | 'integrations') => {
    const nextTitle=route==='settings'?window.__spendDeskSettingsC1?.snapshot().page??'settings':window.__spendDeskIntegrationsC1?.snapshot().page??'overview';
    const prevTitle = lastSubpageTitle[route];
    if (nextTitle !== prevTitle) {
      lastSubpageTitle[route] = nextTitle;
      if (!suppressSubpageHistory && route === active) {
        resetInlineAction(roots[route]);
        if (nextTitle && roots[route].querySelector('.main > header .back')) {
          subpageHistoryDepth[route] += 1;
          const url = new URL(location.href);
          url.searchParams.set('route', route);
          url.searchParams.set('sub', nextTitle);
          history.pushState({ route, sub: nextTitle, subDepth: subpageHistoryDepth[route], fromSettings: route === 'integrations' && integrationsFromSettings }, '', url);
        } else if (subpageHistoryDepth[route] > 0) {
          subpageHistoryDepth[route] = 0;
          const url = new URL(location.href);
          url.searchParams.set('route', route);
          url.searchParams.delete('sub');
          history.replaceState({ route, subDepth: 0, fromSettings: route === 'integrations' && integrationsFromSettings }, '', url);
        }
      }
    }
    if (route === active) renderSubpageHeader();
  };

  const subpageObserver = new MutationObserver(() => {
    queueMicrotask(() => {
      syncSubpageObservation('settings');
      syncSubpageObservation('integrations');
    });
  });
  const reportObserver=new MutationObserver(()=>{if(active==='analytics')renderSubpageHeader();});
  reportObserver.observe(roots.analytics,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  subpageObserver.observe(roots.settings, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  subpageObserver.observe(roots.integrations, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

  let lastDark: boolean | null = null;
  const syncTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    if(shell.classList.contains('dark')!==isDark)shell.classList.toggle('dark',isDark);
    Object.values(roots).forEach(root=>{const app=root.querySelector('.app');if(app&&app.classList.contains('dark')!==isDark)app.classList.toggle('dark',isDark);});
    if (lastDark !== isDark) {
      lastDark = isDark;
      const win = window as Window & {
        __spendDeskRecordsM15?: { setTheme(theme: 'light' | 'dark'): void };
        __spendDeskAnalyticsA8?: { setTheme(theme: 'light' | 'dark'): void };
        __spendDeskA8P13?: { setTheme(theme: 'light' | 'dark'): void };
        __spendDeskLendingL7?: { setTheme(theme: 'Light' | 'Dark'): void };
        __spendDeskIntegrationsC1?: { setTheme(theme: 'Light' | 'Dark'): void };
        __spendDeskSettingsC1?: { setTheme(theme: 'Light' | 'Dark'): void };
      };
      win.__spendDeskRecordsM15?.setTheme(isDark ? 'dark' : 'light');
      win.__spendDeskAnalyticsA8?.setTheme(isDark ? 'dark' : 'light');
      win.__spendDeskA8P13?.setTheme(isDark ? 'dark' : 'light');
      win.__spendDeskLendingL7?.setTheme(isDark ? 'Dark' : 'Light');
      win.__spendDeskIntegrationsC1?.setTheme(isDark ? 'Dark' : 'Light');
      win.__spendDeskSettingsC1?.setTheme(isDark ? 'Dark' : 'Light');
    }
  };

  const syncHeaderMeta = () => {
    const sourceDate = roots.dashboard.querySelector('.sd-dashboard-header [data-pop="calendar"] .dateword')?.textContent;
    const shellDate = shell.querySelector('.sd-dashboard-header [data-pop="calendar"] .dateword');
    const chosen=workspaceDate();const label=chosen?displayRecordDate(chosen,()=>new Date(chosen+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})):sourceDate;if (label && shellDate && shellDate.textContent !== label) shellDate.textContent = label;
    const sourceSync = roots.dashboard.querySelector('.sd-dashboard-header [data-pop="sync"] .dateword:last-of-type')?.textContent;
    const shellSync = shell.querySelector('.sd-dashboard-header [data-pop="sync"] .dateword:last-of-type');
    if (sourceSync && shellSync && shellSync.textContent !== sourceSync) shellSync.textContent = sourceSync;
    updateSmartSync(shell, engine.store.getState());
    if(stage){const syncButton=shell.querySelector<HTMLElement>('[data-pop="sync"]');const label=draft?stageSyncLabel():'Read only';if(shellSync&&shellSync.textContent!==label)shellSync.textContent=label;syncButton?.setAttribute('aria-label',!draft?'Read-only cloud preview':workspaceSave?'Automatic cloud sync':'Local staging · cloud upload disabled');syncButton?.setAttribute('title',!draft?'Read-only cloud preview':workspaceSave?'Automatic cloud sync':'Local staging · cloud upload disabled');}
    const profile = engine.store.getState().workspace?.profile;
    const displayName = profile?.name?.trim() || 'My Wallet';
    const initial = displayName.charAt(0).toUpperCase() || 'M';
    const sideName = shell.querySelector<HTMLElement>('.sd-dashboard-sidebar .profile .copy b');
    if (sideName) { if (sideName.textContent !== displayName) sideName.textContent = displayName; sideName.title = displayName; }
    shell.querySelectorAll<HTMLElement>('.avatar').forEach(node => { if (node.textContent !== initial) node.textContent = initial; });
  };

  syncTheme();
  const themeObserver = new MutationObserver(()=>{if(lastDark!==document.documentElement.classList.contains('dark'))syncTheme();});
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // Route overlays stay in their original DOM so delegated runtime handlers,
  // focus and accounting actions are preserved. One state owner coordinates
  // modal visibility, chrome interaction and stacking for all six routes.
  const syncModalChrome = createShellOverlaySynchronizer(shell, () => roots[active]);
  syncShellModalChrome = syncModalChrome;
  let modalFrame=0;
  const scheduleModalChrome=()=>{if(!modalFrame)modalFrame=requestAnimationFrame(()=>{modalFrame=0;syncModalChrome();retryCleanRemote?.();});};
  const overlayNodes='.overlay,.veil,.modal,.sheet,.caloverlay,.caldialog,.sd-b2-add-layer,.sd5-sheet-overlay,.sd5-photo-overlay,.sd5-calendar-layer,.sd5-delete-confirm,.sd-records-calendar-layer,.sd-native-confirm';
  const modalObserver = new MutationObserver(changes=>{
    const root=roots[active];
    if(changes.some(change=>{
      if(!root.contains(change.target)||!(change.target instanceof Element))return false;
      if(change.type==='attributes')return change.target.matches(overlayNodes+',.app,.layer,.main');
      return [...change.addedNodes,...change.removedNodes].some(node=>node instanceof Element&&(node.matches(overlayNodes)||!!node.querySelector(overlayNodes)));
    }))scheduleModalChrome();
  });
  document.addEventListener('close',scheduleModalChrome,true);
  Object.values(roots).forEach(root => {
    modalObserver.observe(root, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'inert'],
    });
    // Visibility may change at the end of a CSS exit transition without any
    // DOM mutation (Records keeps its veil mounted while closed).
    root.addEventListener('transitionend', scheduleModalChrome, true);
    root.addEventListener('transitioncancel', scheduleModalChrome, true);
    root.addEventListener('animationend', scheduleModalChrome, true);
    root.addEventListener('toggle', scheduleModalChrome, true);
  });
  syncModalChrome();
  const routeHost=document.querySelector<HTMLElement>('#ns-route-host')!;
  const disposeProgress = observeProgress(routeHost);
  const disposeValueMotion = installValueMotion(routeHost);
  const disposeTouch = installNativeTouchAndKeyboard(routeHost);
  const updateConnectivity = () => updateSmartSync(shell,engine.store.getState());
  window.addEventListener('online',updateConnectivity);window.addEventListener('offline',updateConnectivity);
  const disposeRecordPolish=installRecordInteractionPolish(routeHost);
  const disposeExitMotion = Object.values(roots).map(installSourceExitMotion);
  const legacyNoticeSelector='.toast:not(.sd-native-toast),.sd5-notification:not(.sd-native-toast)';
  const legacyNotices = new MutationObserver(changes=>{
    const route=roots[active],found=new Set<HTMLElement>();
    for(const change of changes){if(!route.contains(change.target))continue;
      if(change.target instanceof HTMLElement){const parent=change.target.closest<HTMLElement>(legacyNoticeSelector);if(parent)found.add(parent);}
      for(const node of change.addedNodes){if(!(node instanceof HTMLElement))continue;
        if(node.matches(legacyNoticeSelector))found.add(node);node.querySelectorAll<HTMLElement>(legacyNoticeSelector).forEach(n=>found.add(n));
      }
    }
    for(const node of found){if(!route.contains(node))continue;const message=node.querySelector('.copy b')?.textContent?.trim()||node.textContent?.trim();
      if(!message)continue;node.remove();showSignatureToast(route,message,true,signatureKind(message,true));
    }
  });
  Object.values(roots).forEach(root=>legacyNotices.observe(root,{subtree:true,childList:true}));

  // Route adapters register document-capture "outside click" handlers. On a
  // second click of the persistent sidebar profile they used to dismiss the
  // existing menu before the hidden source trigger ran, which immediately
  // reopened it. Intercept only that already-open toggle at window capture,
  // before any route listener sees it.
  window.addEventListener('click', event => {
    const target = event.target as HTMLElement | null;
    const profile = target?.closest<HTMLElement>('#native-shell [data-pop="account"]');
    if (!profile) return;
    const openMenu = shell.querySelector<HTMLElement>('.sd-native-header-pop:not(.is-closing)');
    if (!openMenu) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeSharedHeaderPopovers(roots[active]);
  }, true);

  shell.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    // Menu buttons own their own click events; do not dismiss them at shell capture.
    if(stage && target.closest('.sd-native-header-pop,.sd-auth-stage-bar'))return;
    const subBack = target.closest<HTMLElement>('.ns-subpage-back');
    if (subBack) {
      if(active==='analytics'&&isSalaryReportOpen()){event.preventDefault();event.stopPropagation();closeSalaryReport();renderSubpageHeader();return;}
      triggerHaptic(6);
      event.preventDefault();
      event.stopPropagation();
      clearSignatureToast();
    roots[active].querySelectorAll('.toast,.sd5-notification,.sd-native-toast').forEach(node=>node.remove());
    dismissActivePopovers(roots[active]);
      const sourceBack = roots[active].querySelector<HTMLElement>('.main > header .back');
      if (sourceBack) {
        if (subpageHistoryDepth[active] > 0 && Number(history.state?.subDepth ?? 0) > 0) {
          history.back();
        } else {
          suppressSubpageHistory = true;
          sourceBack.click();
          queueMicrotask(() => {
            suppressSubpageHistory = false;
            renderSubpageHeader();
          });
        }
      } else if (active === 'integrations' && integrationsFromSettings) {
        if (history.state?.fromSettings) history.back();
        else setActive('settings', true);
      } else if (active === 'settings') {
        setActive(lastNonSettingsRoute, true);
      }
      return;
    }
    const pageButton = target.closest<HTMLElement>('[data-page]');
    if (pageButton) {
      triggerHaptic(6);
      event.preventDefault();
      event.stopPropagation();
      const page = pageButton.dataset.page?.toLowerCase();
      if (page === 'dashboard' || page === 'transactions' || page === 'analytics' || page === 'lend & borrow' || page === 'google sheets' || page === 'settings') {
        setActive(page === 'transactions' ? 'records' : page === 'analytics' ? 'analytics' : page === 'lend & borrow' ? 'lending' : page === 'google sheets' ? 'integrations' : page === 'settings' ? 'settings' : 'dashboard', true);
      } else {
        const fallback = completedPageFor(pageButton);
        if (fallback) navigateCompletedPreview(fallback);
      }
      return;
    }

    const control = target.closest<HTMLElement>('[data-pop]');
    if (!control) { dismissActivePopovers(roots[active]); return; }
    event.preventDefault();
    event.stopPropagation();
    const pop = control.dataset.pop;
    dismissActivePopovers(roots[active], pop === 'account');
    if (pop === 'calendar') {
      openRecordsCalendar(roots[active], {start:workspaceDate()||undefined,singleDate:true,onApply:({start})=>{selectWorkspaceDate(start);dashboard.setWorkspaceDate(start);records.setWorkspaceDate(start);analytics.update();lending.setWorkspaceDate(start);syncHeaderMeta();}});
    } else if (pop === 'sync') {
      if(stage)toggleStageSyncPopover?.();
      else clickSource('.sd-dashboard-header [data-pop="sync"]');
    } else if (pop === 'account') {
      control.focus({ preventScroll: true });
      if(stage){
        closeStageSyncPopover?.();
        // Do not invoke the legacy route/session handlers for an authenticated stage.
        openSharedAccountMenu(roots[active], action=>{
          if(action==='signout'){signOutFromProfile?.();return;}
          if(action==='theme'){applyThemePreference(resolveTheme(readThemePreference())==='dark'?'light':'dark');return;}
          if(action==='settings'||action==='sheets'){
            setActive(action==='settings'?'settings':'integrations',true);
            if(!workspaceSave)showSignatureToast(roots[active],'Cloud settings are read-only in this session.',false,signatureKind('Local preview',false));
          }
        });
        const account=shell.querySelector<HTMLElement>('.sd-native-header-pop:not(.is-closing) .sd-native-profile');
        const profile=engine.store.getState().workspace?.profile;
        const name=account?.querySelector('b');const email=account?.querySelector('span');
        if(name){name.textContent=profile?.name?.trim()||'My Wallet';name.title=name.textContent;}
        if(email){email.textContent=profile?.email||'Personal account';email.title=email.textContent;}
      }else if (control.closest('.sd-dashboard-sidebar')) clickSource('.sd-dashboard-sidebar .profile');
      else clickSource('.sd-dashboard-header [data-pop="account"]');
    } else if (pop === 'add') {
      control.focus({ preventScroll: true });
      clickSource(active === 'lending' ? 'button[data-act="choose"]' : '[data-pop="add"]');
    }
  }, true);

  let previousRender:ReturnType<typeof engine.store.getState>|undefined;
  const routeUpdates:Record<Route,()=>void>={dashboard:()=>dashboard.update(),records:()=>records.update(),analytics:()=>analytics.update(),lending:()=>lending.update(),settings:()=>settings.update(),integrations:()=>integrations.update()};
  const dirtyRoutes=new Set<Route>();
  let projectionFrame=0,projectionRetry=0;
  refreshRouteProjection=route=>{if(!dirtyRoutes.has(route))return;if(roots[route].querySelector('[data-sd110-exit]')){if(!projectionRetry)projectionRetry=window.setTimeout(()=>{projectionRetry=0;scheduleProjection();},240);return;}dirtyRoutes.delete(route);routeUpdates[route]();};
  const scheduleProjection=()=>{if(!projectionFrame)projectionFrame=requestAnimationFrame(()=>{projectionFrame=0;if(stageInvalidated)return;refreshRouteProjection?.(active);syncHeaderMeta();});};
  const onModalExitComplete=()=>{window.clearTimeout(projectionRetry);projectionRetry=0;scheduleProjection();};
  document.addEventListener('sd-modal-exit-complete',onModalExitComplete);
  const updateAll = () => {
    const state=engine.store.getState(),previous=previousRender;
    previousRender=state;
    // Defer inactive routes instead of rendering all five ledger/settings
    // views on the click stack. Refresh them before their next display.
    if(!previous||previous.workspace!==state.workspace||previous.identity!==state.identity||previous.settings!==state.settings){
      for(const route of ['dashboard','records','analytics','lending','settings'] as const)dirtyRoutes.add(route);
    }
    if(!previous||previous.identity!==state.identity||previous.settings!==state.settings){dirtyRoutes.add('integrations');syncTheme();}
    scheduleProjection();
  };

  const unsubscribe = engine.store.subscribe(updateAll);
  const restoreNativeLocation=(route:Route,sub:string|null)=>{
    if(route!=='settings'&&route!=='integrations')return;
    suppressSubpageHistory=true;resetInlineAction(roots[route]);
    if(route==='settings'){
      const key=sub&&/^[a-zA-Z]+$/.test(sub)?sub:'settings';
      window.__spendDeskSettingsC1?.restorePage(key);
      lastSubpageTitle.settings=window.__spendDeskSettingsC1?.snapshot().page??'settings';
    }else{
      const aliases:Record<string,string>={'Google Sheets':'sheets','Google Drive Backup':'drive','Spreadsheet settings':'sheetSettings','Select spreadsheet':'selectSheet','Sync history':'syncHistory','Backup history & restore':'history','Telegram alerts':'telegram','Integrations':integrationsFromSettings?'overview':'sheets'};
      const key=sub?(aliases[sub]??sub):(integrationsFromSettings?'overview':'sheets');
      window.__spendDeskIntegrationsC1?.restorePage(key);
      lastSubpageTitle.integrations=window.__spendDeskIntegrationsC1?.snapshot().page??'overview';
    }
    queueMicrotask(()=>{suppressSubpageHistory=false;renderSubpageHeader();});
  };
  const initialRoute=routeFromUrl(),initialSub=new URL(location.href).searchParams.get('sub');
  setActive(initialRoute);restoreNativeLocation(initialRoute,initialSub);
  if(initialRoute==='integrations'||initialRoute==='settings'){
    const key=lastSubpageTitle[initialRoute],url=new URL(location.href);
    if(key)url.searchParams.set('sub',key);
    history.replaceState({...history.state,route:initialRoute,sub:key},'',url);
  }
  const disposeDataStates=installNativeDataStates(engine,routeHost,stage);
  if(stageInvalidated)return;
  document.documentElement.dataset.nativeShellReady = 'true';
  document.getElementById('sd112-startup')?.remove();
  if(legacyRecovered)showSignatureToast(roots[active],'Cloud reopened automatically. Older unsynced changes are retained separately in Sync status.',true,'info');
  if(stage && draft && workspaceSave && active==='dashboard') window.dispatchEvent(new Event('spenddesk:offer-daily-carry'));

  const onPopState = (event: PopStateEvent) => {
    const nextRoute = routeFromUrl();
    const state = event.state as { subDepth?: number; fromSettings?: boolean; scroll?: number } | null;
    const targetDepth = Number(state?.subDepth ?? 0);
    integrationsFromSettings = nextRoute === 'integrations' && Boolean(state?.fromSettings || new URL(location.href).searchParams.get('from') === 'settings');
    const sub=new URL(location.href).searchParams.get('sub');
    setActive(nextRoute,false,integrationsFromSettings,Number(state?.scroll??0));
    if(nextRoute==='settings'||nextRoute==='integrations'){subpageHistoryDepth[nextRoute]=targetDepth;restoreNativeLocation(nextRoute,sub);refreshRouteStatus?.(nextRoute);}
  };
  window.addEventListener('popstate', onPopState);

  const triggerFilterAnimation = () => {
    const activeRoot = roots[active];
    requestAnimationFrame(() => {
      const targets = activeRoot.querySelectorAll<HTMLElement>('.rows, .list, .records-list, .cards, .empty');
      targets.forEach(el => {
        el.classList.remove('sd-filter-animating');
        void el.offsetWidth;
        el.classList.add('sd-filter-animating');
      });
    });
  };
  document.addEventListener('click', event => {
    const target = event.target as HTMLElement | null;
    if (!stage && target?.closest('.sd-native-header-pop [data-sd-account="sheets"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      clearSignatureToast();
    roots[active].querySelectorAll('.toast,.sd5-notification,.sd-native-toast').forEach(node=>node.remove());
    dismissActivePopovers(roots[active]);
      setActive('integrations', true);
      for (let i = 0; i < 4; i += 1) {
        const backBtn = roots.integrations.querySelector<HTMLElement>('.main > header .back');
        if (!backBtn) break;
        backBtn.click();
      }
      queueMicrotask(() => {
        const sheetsEntry = [...roots.integrations.querySelectorAll<HTMLElement>('button.entry')].find(el => /Google Sheets/i.test(el.textContent || ''));
        sheetsEntry?.click();
      });
      return;
    }
    if (target?.closest('#ns-route-host .tab, #ns-route-host .tabs button, #ns-route-host .chip, #ns-route-host .pill, #ns-route-host .filter, #ns-route-host .menu button, #ns-route-host .seg button, #ns-route-host [data-filter], #ns-route-host [data-tab]')) {
      triggerFilterAnimation();
    }
  }, true);

  const dockObserver = new ResizeObserver(() => syncBottomSignatureNav());
  const dockEl = shell.querySelector<HTMLElement>('.ns-bottom > .sd-dashboard-bottom');
  if (dockEl) dockObserver.observe(dockEl);
  syncBottomSignatureNav();

  window.addEventListener('beforeunload', () => {
    dockObserver.disconnect();
    window.removeEventListener('popstate', onPopState);
    registerPersistentShellNavigator(null);
    unsubscribe();cancelAnimationFrame(projectionFrame);window.clearTimeout(projectionRetry);document.removeEventListener('sd-modal-exit-complete',onModalExitComplete);window.clearTimeout(routeMotionTimer);refreshRouteProjection=null;
    themeObserver.disconnect();
    modalObserver.disconnect();cancelAnimationFrame(modalFrame);document.removeEventListener('close',scheduleModalChrome,true);
    Object.values(roots).forEach(root => {
      root.removeEventListener('transitionend', scheduleModalChrome, true);
      root.removeEventListener('transitioncancel', scheduleModalChrome, true);
      root.removeEventListener('animationend', scheduleModalChrome, true);
      root.removeEventListener('toggle', scheduleModalChrome, true);
    });
    disposeDataStates(); legacyNotices.disconnect(); disposeValueMotion(); disposeTouch(); window.removeEventListener('online',updateConnectivity);window.removeEventListener('offline',updateConnectivity); disposeProgress(); disposeRecordPolish(); disposeExitMotion.forEach(dispose=>dispose()); clearSignatureToast();
    syncShellModalChrome = null;
    closeStageSyncPopover?.();closeStageSyncPopover=null;
    subpageObserver.disconnect();
    dashboard.dispose();
    records.dispose();
    analytics.dispose();
    lending.dispose();
    integrations.dispose();
    settings.dispose();
    window.removeEventListener('focus',onTelegramVisibility);window.removeEventListener('online',onTelegramVisibility);document.removeEventListener('visibilitychange',onTelegramVisibility);
    autoSync?.dispose();stopRemote?.();releaseLock?.();disposeStage?.();void engine.dispose();
  }, { once: true });
}

void start().catch(error => {
  console.error(error);
  document.documentElement.dataset.nativeShellError = 'true';
  const status=document.getElementById('sd112-startup');
  if(status){status.setAttribute('role','alert');status.querySelector('span')!.textContent=isAuthStage()?'Unable to load your cloud workspace safely. Close other draft tabs, check internet/storage, then reload.':'Unable to load SpendDesk. Please reload.';status.querySelector('button')!.hidden=false;

  }
});
