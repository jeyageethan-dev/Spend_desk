import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import {defineConfig} from 'vite';

const dashboardReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Dashboard-V5-Original.html');
const recordsReference = path.resolve(__dirname, 'design refrence html/SpendDesk-M15-Records-Sheet-Fixed.html');
const analyticsReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Analytics-Complete-Fixed.html');
const lendingReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Lend-and-Borrow-L7-Filter-Integrated.html');
const settingsReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Settings-Complete-Original.html');
const integrationsReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Integrations-Original.html');
const authenticationReference = path.resolve(__dirname, 'design refrence html/SpendDesk-Authentication-C1-Original.html');

// This runs before immutable source markup is parsed. Native reference pages
// initialise their own preview fixture to Light, so delaying theme restoration
// until an ES module runs produces a visible Light flash on MPA navigation.
// It only establishes semantic variables; each page runtime still owns its
// actual source state and normal theme controls.
const nativeThemePrepaint = `<script>(function(){try{var p=localStorage.getItem('spenddesk_theme');var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var h=document.documentElement;h.classList.toggle('dark',d);h.classList.toggle('sd-theme-prepaint-dark',d);h.style.colorScheme=d?'dark':'light';if(location.hostname==='127.0.0.1'&&navigator.serviceWorker){navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister()}))})}}catch(_){}})();</script><style>/* Navigation motion is deliberately disabled during shell stabilization. */@view-transition{navigation:none}html.sd-theme-prepaint-dark{background:#050506;color-scheme:dark}html.sd-theme-prepaint-dark #sd5 .app,html.sd-theme-prepaint-dark #m15 .app,html.sd-theme-prepaint-dark #a8 .app,html.sd-theme-prepaint-dark #final6 .app,html.sd-theme-prepaint-dark #sc1 .app{--bg:#050506!important;--panel:#101012!important;--soft:#19191c!important;--line:#29292d!important;--ink:#fafafa!important;--muted:#99999f!important;--accent:#8bc4a6!important;--green:#8bc4a6!important;--duo:#203329!important;--red:#e85c5c!important;--onaccent:#fafafa!important;background:var(--bg)!important;color:var(--ink)!important}</style>`;
// The original references are framed preview documents (body padding, fixed
// cards and source controls). Applying this geometry only after their modules
// load made every MPA navigation briefly reflow. This is deliberately inline
// and runs before parsing the reference body, so the source and hydrated page
// have exactly the same shell from their first painted frame.
const nativeShellPrepaint = `<style>
html,body{width:100%;height:100%;min-height:100dvh;margin:0!important;padding:0!important;overflow:hidden!important;background:#E3E9E5}html.sd-theme-prepaint-dark,html.sd-theme-prepaint-dark body{background:#050506!important}
#sd5,#m15,#a8,#final6,#sc1{width:100%;height:100dvh;margin:0!important;padding:0!important}
#sd5,#m15,#a8,#final6,#sc1,#sdc1{animation:none!important;transition:none!important;transform:none!important}
#sd5>:not(.app),#m15>:not(.app),#a8>:not(.app),#final6>:not(.app),#sc1>:not(.app){display:none!important}
#sd5 .app,#m15 .app,#a8 .app,#final6 .app,#sc1 .app,#sdc1 .app{--bg:#E3E9E5!important;--panel:#F0F3F1!important;--side:#EBF0ED!important;--field:#E9EEEB!important;--ink:#1D1D1F!important;--muted:#535C58!important;--sub:#535C58!important;--line:#CCD8D0!important;--accent:#326B56!important;--green:#286C58!important;--red:#A04B45!important;--blue:#456681!important;--duo:#D5E4DA!important;--soft:#D5E4DA!important;--track:#D1DBD5!important;width:100%!important;max-width:none!important;height:100dvh!important;min-height:0!important;margin:0!important;border:0!important;border-radius:0!important;overflow:hidden!important}
#sd5 .header,#m15 .header,#a8 .header,#final6 .header,#sc1 .header{height:52px!important;min-height:52px!important;box-sizing:border-box!important;flex-shrink:0!important}
#sd5 .app,#m15 .app,#a8 .app,#final6 .app,#sc1 .app,#sdc1 .app,
#sd5 .header,#m15 .header,#a8 .header,#final6 .header,#sc1 .header,#sdc1 .header,
#sd5 .side,#m15 .side,#a8 .side,#final6 .side,#sc1 .side,#sdc1 .side{animation:none!important;transition:none!important;transform:none!important}
#sd5 .mobile>.main>.tabs,#m15 .mobile .tabs,#a8 .mobile .tabs,#final6 .mobile .bottom,#sc1 .mobile .bottom{height:61px!important;min-height:61px!important;box-sizing:border-box!important;flex-shrink:0!important}
/* Diagnosis mode: no source page-level transform or fade is allowed to run
   during a document hand-off. Component sheets/popovers retain their own
   approved motion; only the application shell/content root is frozen. */
#sd5 .app>:is(.main,.side,.sidebar),#m15 .app>:is(.main,.side,.sidebar),#a8 .app>:is(.main,.side,.sidebar),#final6 .app>:is(.main,.side,.sidebar),#sc1 .app>:is(.main,.side,.sidebar),#sdc1 .app>:is(.main,.side,.sidebar),#sd5 .sd-dashboard-bottom,#m15 .sd-dashboard-bottom,#a8 .sd-dashboard-bottom,#final6 .sd-dashboard-bottom,#sc1 .sd-dashboard-bottom,#sdc1 .sd-dashboard-bottom{animation:none!important;transition:none!important;transform:none!important}
#sd5 .content,#m15 .workspace,#a8 .workspace,#final6 .content,#sc1 .content,#sdc1 .content{animation:none!important;transition:none!important;transform:none!important}
@media(max-width:620px){#sd5 .sd-dashboard-bottom,#m15 .sd-dashboard-bottom,#a8 .sd-dashboard-bottom,#final6 .mobile .main .sd-dashboard-bottom,#sc1 .sd-dashboard-bottom,#sdc1 .sd-dashboard-bottom{position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:40!important;margin:0!important}}
@media(prefers-reduced-motion:reduce){#sd5 *,#m15 *,#a8 *,#final6 *,#sc1 *{scroll-behavior:auto!important}}
</style>`;
// Settings and Integrations use different immutable source root IDs. Keep the
// same first-paint shell contract so a native MPA hand-off cannot flash Light
// theme or re-measure the header/nav before its adapter mounts.
const settingsAndIntegrationsPrepaint = `<style>html.sd-theme-prepaint-dark #sdc1 .app{--bg:#050506!important;--panel:#101012!important;--soft:#19191c!important;--line:#29292d!important;--ink:#fafafa!important;--muted:#99999f!important;--green:#8bc4a6!important;background:var(--bg)!important;color:var(--ink)!important}#sdc1{width:100%;height:100dvh;margin:0!important;padding:0!important}#sdc1>:not(.app){display:none!important}#sdc1 .app{width:100%!important;max-width:none!important;height:100dvh!important;margin:0!important;border:0!important;border-radius:0!important;overflow:hidden!important}#sdc1 .header{height:52px!important;min-height:52px!important;box-sizing:border-box!important;flex-shrink:0!important}#sdc1 .mobile .bottom{height:61px!important;min-height:61px!important;box-sizing:border-box!important;flex-shrink:0!important}</style>`;
// This boundary runs before an approved source document's first inline render.
// It converts the source-produced shell in a detached template, then commits
// only the final shared Dashboard shell. Legacy source header/sidebar/nav DOM
// therefore never enters the live document, while the approved page content
// remains untouched.
const nativeSharedShellBoundary = `<script>(function(){var L='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 7 8-4 8 4-8 4z" fill="currentColor"></path><path d="m4 12 8 4 8-4M4 17l8 4 8-4"></path></svg>';var I={Dashboard:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>',Transactions:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M4 6h16M4 12h16M4 18h11"></path></svg>',Analytics:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M3 3v18h18M8 16v-5M13 16V7M18 16V4"></path></svg>','Lend & Borrow':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M3 8h17l-4-4M21 16H4l4 4"></path></svg>','Google Sheets':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><rect x="5" y="3" width="14" height="18" rx="2"></rect><path d="M8 10h8M8 14h8M12 10v8"></path></svg>',Settings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"></path></svg>'};var order=['Dashboard','Transactions','Analytics','Lend & Borrow','Google Sheets','Settings'];function nav(n,a){return '<button type="button" class="nav '+(n===a?'active':'')+'" data-page="'+n+'" title="'+n+'">'+I[n]+'<span class="copy">'+n+'</span></button>'}function side(a){return '<aside class="side sidebar sd-dashboard-sidebar"><div class="brand"><div class="logo">'+L+'</div><span class="copy">SpendDesk</span></div><div class="group">OVERVIEW</div>'+nav('Dashboard',a)+nav('Transactions',a)+nav('Analytics',a)+'<div class="group">MONEY</div>'+nav('Lend & Borrow',a)+'<div class="group">WORKSPACE</div>'+nav('Google Sheets',a)+nav('Settings',a)+'<button type="button" class="profile" data-pop="account"><div class="avatar">M</div><div class="copy"><b>My Wallet</b><div class="tiny">Personal account</div></div></button></aside>'}function header(){return '<div class="row"><div class="logo">'+L+'</div><b style="font-size:15px;margin-left:4px">SpendDesk</b></div><div class="row"><button type="button" class="plain" data-pop="calendar" aria-label="Calendar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M7 2v6M17 2v6M3 11h18"></path></svg><span class="tiny desktoponly dateword">Today</span></button><button type="button" class="plain" data-pop="sync" aria-label="Sync"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M20 7a9 9 0 0 0-15-2L2 9m0-6v6h6M4 17a9 9 0 0 0 15 2l3-4m0 6v-6h-6"></path></svg></button><button type="button" class="plain" data-pop="account" aria-label="Account"><div class="avatar">M</div></button></div>'}function tabs(a,p){var add=p==='lending'?'data-act="choose"':'data-pop="add"';return '<nav class="tabs bottom sd-dashboard-bottom"><button data-page="Dashboard" class="'+(a==='Dashboard'?'active':'')+'">'+I.Dashboard+'<span>Home</span></button><button data-page="Transactions" class="'+(a==='Transactions'?'active':'')+'">'+I.Transactions+'<span>Records</span></button><button '+add+'>'+I.Settings.replace(/<circle[^>]*><\\/circle><path[^>]*><\\/path>/,'<path d="M12 5v14M5 12h14"></path>')+'<span>Add</span></button><button data-page="Lend & Borrow" class="'+(a==='Lend & Borrow'?'active':'')+'">'+I['Lend & Borrow']+'<span>Lending</span></button><button data-page="Analytics" class="'+(a==='Analytics'?'active':'')+'">'+I.Analytics+'<span>Analytics</span></button></nav>'}function apply(html,p){var t=document.createElement('template');t.innerHTML=html;var app=t.content.querySelector('.app');if(!app)return html;var map={dashboard:'Dashboard',records:'Transactions',analytics:'Analytics',lending:'Lend & Borrow',settings:'Settings',integrations:'Google Sheets'};var active=map[p]||'Dashboard',mobile=app.classList.contains('mobile');var main=app.querySelector(':scope>.main');var h=main&&main.querySelector(':scope>header');if(h&&!h.querySelector('.back')){h.className='header sd-dashboard-header';h.innerHTML=header()}var old=app.querySelector(':scope>aside');if(!mobile){if(old)old.outerHTML=side(active);else if(main)main.insertAdjacentHTML('beforebegin',side(active))}else if(old)old.remove();var bottom=main&&main.querySelector(':scope>.tabs,:scope>.bottom');if(mobile&&bottom)bottom.outerHTML=tabs(active,p);return t.innerHTML}window.__sdShellHtml=apply;window.__sdShellCommit=function(root,html,p){root.innerHTML=apply(html,p)};window.__sdCommit=function(root,html){window.__sdShellCommit(root,html,'dashboard')};window.__m15Commit=function(root,html){window.__sdShellCommit(root,html,'records')};window.__sdShellAppCommit=function(app,html,p){var wrap=document.createElement('template');wrap.innerHTML='<div class="app">'+html+'</div>';var result=apply(wrap.innerHTML,p);var next=document.createElement('template');next.innerHTML=result;app.innerHTML=next.content.querySelector('.app').innerHTML};})();</script><style>.sd-dashboard-header{height:52px!important;min-height:52px!important;padding:0 12px!important;display:flex!important;align-items:center!important;justify-content:space-between!important;background:var(--panel)!important;border-bottom:1px solid var(--line)!important;color:var(--ink)!important;flex-shrink:0}.sd-dashboard-header .row{display:flex;align-items:center;gap:5px}.sd-dashboard-header .logo,.sd-dashboard-sidebar .logo{background:linear-gradient(145deg,#356c58,#173b30);color:#dceee3;width:24px;height:24px;border-radius:6px;display:grid;place-items:center;flex-shrink:0}.sd-dashboard-header .logo svg{width:18px;height:18px}.sd-dashboard-header .plain{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:none;border:0;color:var(--muted);padding:7px;border-radius:5px;min-height:32px}.sd-dashboard-header .plain svg{width:18px;height:18px}.sd-dashboard-header .avatar,.sd-dashboard-sidebar .avatar{width:28px;height:28px;border-radius:50%;background:var(--soft);color:var(--accent,var(--green));display:grid;place-items:center;font-size:11px}.sd-dashboard-sidebar{width:190px!important;margin:0!important;padding:0!important;gap:0!important;background:var(--side,var(--panel))!important;border-right:1px solid var(--line)!important;display:flex!important;flex-direction:column!important;color:var(--ink)!important}.sd-dashboard-sidebar .brand{height:53px;display:flex;align-items:center;gap:8px;padding:0 15px;font-size:15px;font-weight:700}.sd-dashboard-sidebar .group{font-size:10px;color:var(--muted);letter-spacing:.6px;padding:20px 16px 7px}.sd-dashboard-sidebar .nav{width:100%;height:39px;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--muted);padding:0 16px;text-align:left;font-size:12px}.sd-dashboard-sidebar .nav svg{width:18px;height:18px}.sd-dashboard-sidebar .nav.active{background:var(--soft);color:var(--accent,var(--green));box-shadow:inset 2px 0 var(--accent,var(--green));font-weight:600}.sd-dashboard-sidebar .profile{margin-top:auto;width:100%;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);padding:13px;display:flex;gap:8px;align-items:center;text-align:left}.sd-dashboard-sidebar .tiny{font-size:10px;color:var(--muted)}.sd-dashboard-bottom{height:61px!important;min-height:61px!important;display:flex!important;background:var(--panel)!important;border-top:1px solid var(--line)!important;flex-shrink:0!important}.sd-dashboard-bottom button{flex:1;border:0;background:none;color:var(--muted);font-size:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px}.sd-dashboard-bottom svg{width:20px;height:20px}.sd-dashboard-bottom .active{color:var(--accent,var(--green));font-weight:600}@media(min-width:621px){.sd-dashboard-header{height:53px!important;min-height:53px!important;padding:0 15px!important}.sd-dashboard-header .row{gap:8px}.tablet .sd-dashboard-sidebar{width:54px!important}.tablet .sd-dashboard-sidebar .copy,.tablet .sd-dashboard-sidebar .group{display:none}.tablet .sd-dashboard-sidebar .nav,.tablet .sd-dashboard-sidebar .brand,.tablet .sd-dashboard-sidebar .profile{justify-content:center;padding-left:0;padding-right:0}}</style>`;
const nativeSharedShellAppCommitFix = `<script>(function(){var original=window.__sdShellHtml;var icon={home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>',records:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M4 6h16M4 12h16M4 18h11"></path></svg>',add:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M12 5v14M5 12h14"></path></svg>',lend:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M3 8h17l-4-4M21 16H4l4 4"></path></svg>',analytics:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55"><path d="M3 3v18h18M8 16v-5M13 16V7M18 16V4"></path></svg>'};function bottom(page){var settings=page==='settings';return '<nav class="tabs bottom sd-dashboard-bottom '+(settings?'sd-settings-bottom':'sd-integrations-bottom')+'" aria-label="Primary navigation"><button data-page="Dashboard">'+icon.home+'<span>Home</span></button><button data-page="Transactions">'+icon.records+'<span>Records</span></button><button '+(page==='lending'?'data-act="choose"':'data-pop="add"')+'>'+icon.add+'<span>Add</span></button><button data-page="Lend & Borrow">'+icon.lend+'<span>Lending</span></button><button data-page="Analytics">'+icon.analytics+'<span>Analytics</span></button></nav>'}window.__sdShellHtml=function(html,page){var result=original(html,page);if(page!=='settings'&&page!=='integrations')return result;var t=document.createElement('template');t.innerHTML=result;var app=t.content.querySelector('.app');var main=app&&app.querySelector(':scope>.main');if(app&&app.classList.contains('mobile')&&main&&!main.querySelector(':scope>.tabs,:scope>.bottom'))main.insertAdjacentHTML('beforeend',bottom(page));return t.innerHTML};window.__sdShellAppCommit=function(app,html,page){var wrap=document.createElement('template');wrap.innerHTML='<div class="'+app.className+'">'+html+'</div>';var result=window.__sdShellHtml(wrap.innerHTML,page);var next=document.createElement('template');next.innerHTML=result;app.innerHTML=next.content.querySelector('.app').innerHTML};})();</script>`;
// L7 reserves a source-preview footer gap on mobile. Remove it at the same
// prepaint boundary so the shared bottom navigation occupies the identical
// fixed 61px track as Dashboard/Records/Analytics before source hydration.
/* The source-boundary shell is generated before the module runtime. Keep its
   account row literal in sync with the shared sidebar markup: it owns exactly
   one chevron, including on first paint. */
const nativeSharedProfileChevronFix = `<script>(function(){var original=window.__sdShellHtml;if(!original)return;var bare='<button type="button" class="profile" data-pop="account"><div class="avatar">M</div><div class="copy"><b>My Wallet</b><div class="tiny">Personal account</div></div></button>';var complete='<button type="button" class="profile" data-pop="account"><div class="avatar">M</div><div class="copy"><b>My Wallet</b><div class="tiny">Personal account</div></div><svg class="ns-profile-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>';window.__sdShellHtml=function(html,page){return original(html,page).split(bare).join(complete)};window.__sdShellAppCommit=function(app,html,page){var wrap=document.createElement('template');wrap.innerHTML='<div class="'+app.className+'">'+html+'</div>';var result=window.__sdShellHtml(wrap.innerHTML,page);var next=document.createElement('template');next.innerHTML=result;app.innerHTML=next.content.querySelector('.app').innerHTML};})();</script>`;
const nativeLendingShellPrepaint = `<style>#final6 .mobile .main{height:calc(100dvh - 52px)!important;min-height:0!important;display:flex!important;flex-direction:column!important}#final6 .mobile .content{flex:1 1 auto!important;min-height:0!important;padding-bottom:61px!important}#final6 .mobile .sd-dashboard-bottom{position:absolute!important;left:0!important;right:0!important;bottom:0!important;margin:0!important}</style>`;
const withNativeThemePrepaint = (html: string) => html
  .replace('</head>', `${nativeThemePrepaint}${nativeShellPrepaint}${settingsAndIntegrationsPrepaint}${nativeSharedShellBoundary}${nativeSharedShellAppCommitFix}${nativeSharedProfileChevronFix}${nativeLendingShellPrepaint}</head>`);
const withUnifiedShellRuntime = (html: string, runtime: string) => withNativeThemePrepaint(html)
  .replace('</body>', `<script type="module" src="${runtime}"></script></body>`);

/*
 * The approved Dashboard remains an HTML document.  This plugin makes a
 * runtime-only copy when Vite serves/builds it: the source file on disk is
 * never edited.  The first insertion exposes the source document's own
 * closure-backed state to the modular adapter; the second loads that adapter
 * after every approved script has installed its interaction handlers.
 */
const dashboardBridge = `window.__spendDeskDashboardV5={root:r,getRecords:()=>records.map(x=>[...x]),replaceRecords:next=>{records=next.map(x=>[...x]);render()},setProjection:(next,value,meta)=>{records=next.map(x=>[...x]);budget=value;today=meta.today||today;dashboardMonthLabel=meta.monthLabel||dashboardMonthLabel;dashboardDaysLeft=meta.daysLeft||dashboardDaysLeft;render()},getBudget:()=>budget,setBudget:next=>{budget=next;render()},getFilters:()=>({payment,kind,range:range?[...range]:null}),setFilters:next=>{if('payment'in next)payment=next.payment;if('kind'in next)kind=next.kind;if('range'in next)range=next.range;render()},setRuntimeMeta:next=>{today=next.today||today;dashboardMonthLabel=next.monthLabel||dashboardMonthLabel;dashboardDaysLeft=next.daysLeft||dashboardDaysLeft;render(true)},setDevice:next=>{device=next;collapsed=false;render(true)},openDialog:next=>{dialog=next;pop='';const app=r.querySelector('.app');if(!app){render();return}drawPop();app.querySelector(':scope > .overlay')?.remove();if(dialog)app.insertAdjacentHTML('beforeend',form())},closeDialog:()=>{dialog='';pop='';const app=r.querySelector('.app');if(!app)return;app.querySelector(':scope > .overlay')?.remove();drawPop()}};`;

const nativeDashboardRuntime = {
  name: 'spenddesk-native-dashboard-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/dashboard.html')) return html;
    html = fs.readFileSync(dashboardReference, 'utf8');
    const withLiveClock = html
      .replace("const today='2026-11-26';let records=", "let today='2026-11-26',dashboardMonthLabel='November 2026',dashboardDaysLeft='4 days left';let records=")
      .replaceAll('<div class="row between tiny"><span>November 2026</span><span>4 days left</span></div>', '<div class="row between tiny"><span>${dashboardMonthLabel}</span><span>${dashboardDaysLeft}</span></div>')
      .replace('<div class="transaction">${ic(x[4])}', '<div class="transaction" data-engine-id="${esc(x[5]||\'\')}" data-engine-time="${esc(x[6]||\'\')}" data-engine-date="${esc(x[3])}" data-date-grouped="${sort!==\'Highest\'&&sort!==\'Lowest\'}">${ic(x[4])}');
    if (withLiveClock === html) throw new Error('Dashboard live-data bridge anchors were not found in the approved source.');
    const stable = withLiveClock
      .replace('<div class="tiny">${x[1]} · ${fmt(x[3])}</div>', '<div class="tiny">${x[1]}${x[7]?" · "+esc(x[7]):""}${sort===\'Highest\'||sort===\'Lowest\'?" · "+fmt(x[3]):""}</div>')
      .replace("<b style=\"font-size:12px;color:${x[2]>0?'var(--accent)':'var(--ink)'}\">", "<b class=\"sd-semantic-amount\" data-tone=\"${x[8]?'neutral':x[2]>0?'income':x[1]==='Card'?'digital':'expense'}\" style=\"font-size:12px\">")
      .replace('r.innerHTML=`<div class="controls">', 'const runtimeHtml=`<div class="controls">')
    .replace("if(d.dialog)dialog=d.dialog;if(d.act==='closedialog')dialog='';", "if(d.dialog){window.__spendDeskDashboardV5.openDialog(d.dialog);return}if(d.act==='closedialog'){window.__spendDeskDashboardV5.closeDialog();return}")
    .replace("c.addEventListener('scroll',()=>{if(pop){pop='';drawPop()}});", "if(!c.dataset.sdScrollBound){c.dataset.sdScrollBound='true';c.addEventListener('scroll',()=>{if(pop){pop='';drawPop()}},{passive:true})}")
    .replace("setTimeout(()=>sheet.remove(),280);", "sheet.inert=true;setTimeout(()=>sheet.remove(),100);")
    .replace("setTimeout(enhance,0);", "if(!root.dataset.runtimeReady||root.dataset.runtimeReady==='comparison')setTimeout(enhance,0);")
      .replace(';const c=r.querySelector(\'.content\');', ';if(window.__sdCommit)window.__sdCommit(r,runtimeHtml);else r.innerHTML=runtimeHtml;const c=r.querySelector(\'.content\');')
      .replaceAll("r.querySelector('#sd5list').innerHTML=list()", "window.__sdList?window.__sdList(list()):r.querySelector('#sd5list').innerHTML=list()")
      .replace('if(l)l.innerHTML=list()', 'if(l){if(window.__sdList)window.__sdList(list());else l.innerHTML=list()}')
      .replace("x[3]>='2026-11-23'&&x[3]<='2026-11-29'", "x[3]>=weekStart()&&x[3]<=today")
      .replace("x[3].startsWith('2026-11')", "x[3].startsWith(today.slice(0,7))")
      .replace("(kind==='All'||(kind==='Income'?x[2]>0:x[2]<0))", "(kind==='All'||(!x[8]&&(kind==='Income'?x[2]>0:x[2]<0)))")
    .replace('function list(){', "function weekStart(){const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}function list(){")
    .replace("${budget?`<div class=\"healthgrid\"><div><div class=\"tiny\">Remaining budget</div><div class=\"value\">${money(remaining)}</div></div><div><div class=\"tiny\">Daily runway</div><div class=\"value\" style=\"color:var(--accent)\">${money(Math.max(0,remaining)/4)}</div></div></div><div class=\"progress\"><div style=\"width:${Math.min(100,spent/budget*100)}%;${remaining<0?'background:#b34e4e':''}\"></div></div><div class=\"row between tiny\"><span>${money(spent)} spent</span><span>of ${money(budget)}</span></div>`:'<p class=\"tiny\">Monthly budget not set.</p><button class=\"primary\" data-dialog=\"Monthly budget\">Set monthly budget</button>'}", "<div class=\"healthgrid\"><div><div class=\"tiny\">Remaining budget</div><div class=\"value\">${budget?money(remaining):'—'}</div></div><div><div class=\"tiny\">Daily runway</div><div class=\"value\" style=\"color:var(--accent)\">${budget?money(Math.max(0,remaining)/4):'—'}</div></div></div><div class=\"progress\"><div style=\"width:${budget?Math.min(100,spent/budget*100):0}%;${budget&&remaining<0?'background:#b34e4e':''}\"></div></div><div class=\"row between tiny\"><span>${money(spent)} spent</span><span>${budget?'of '+money(budget):'Budget not set'}</span></div>");
    const bridged = stable.replace(/render\(\)\}\)\(\);\s*<\/script>/, `render();${dashboardBridge}window.__spendDeskDashboardV5.calendar=()=>calendar();window.__spendDeskDashboardV5.setCalendar=(y,m,dates)=>{year=y;month=m;draft=dates};window.__spendDeskDashboardV5.icon=ic;window.__spendDeskDashboardV5.refresh=()=>render();window.__spendDeskDashboardV5.list=()=>list();window.__spendDeskDashboardV5.setPeriod=p=>{period=p;render()};})();//bridge\n</script>`);
    if (bridged === withLiveClock) throw new Error('Dashboard runtime bridge anchor was not found in the approved source.');
    const withRecordsHook = bridged.replace('  enhance();\n  root.addEventListener', '  window.__spendDeskDashboardV5.enhanceRecords=enhance;\n  enhance();\n  root.addEventListener');
    if (withRecordsHook === bridged) throw new Error('Dashboard Records enhancement anchor was not found in the approved source.');
    // The approved enhancement focuses the sheet close button immediately
    // after appending the overlay. Native focus without preventScroll asks
    // Safari/Chromium to reveal that button by scrolling the underlying
    // dashboard content. The overlay is already fully visible, so preserving
    // focus while suppressing that automatic scroll is the correct behaviour.
    const scrollSafeRecordSheet = withRecordsHook.replace(
      "overlay.querySelector('.sd5-sheet-close').focus();",
      "overlay.querySelector('.sd5-sheet-close').focus({preventScroll:true});",
    );
    if (scrollSafeRecordSheet === withRecordsHook) throw new Error('Dashboard record-sheet focus anchor was not found in the approved source.');
    return withUnifiedShellRuntime(scrollSafeRecordSheet, '/src/html-runtime/dashboard-runtime.ts');
  }},
};

/*
 * Records follows the same native-document rule as Dashboard: Vite copies the
 * immutable approved file at runtime, then exposes only the source closure's
 * data boundary to a TypeScript adapter. The approved source remains untouched.
 */
const recordsProjection = `(next, resolvePeriod) => {
  data = next.map(row => [...row]);
  original = data.map(row => [...row]);
  runtimePeriodRange = resolvePeriod;
  if (resolvePeriod) {
    [today] = periodRange('Today');
    if (quick !== 'Custom') [start, end] = periodRange(quick);
  } else {
    const latest = data.map(row => row[4]).filter(Boolean).sort().at(-1);
    if (latest && !customStart) {
      today = latest;
      if (quick === 'Today') start = end = latest;
    }
  }
  render();
}`;
const recordsPeriodSource = /const periodRange=p=>([^;]*);/;
const recordsPeriodReplacement = 'let runtimePeriodRange; const periodRange=p=>runtimePeriodRange?.(p) ?? ($1);';

const recordsBridge = `window.__spendDeskRecordsM15={root:r,getRows:()=>data.map(x=>[...x]),replaceRows:${recordsProjection},getDateRange:()=>({start:customStart,end:customEnd}),setDateRange:next=>{customStart=next.start;customEnd=next.end;start=next.start;end=next.end;quick='Custom';clearSelection();render()},getSelected:()=>selectedRows().map(x=>x[0]),startSelection:()=>{selecting=true;menu='';chosen.clear();updateSelection()},getDetail:()=>detail,getEditing:()=>editing,closeTransient:()=>{modal='';detail=null;editing=false;menu='';clearSelection();render()},toast,setDevice:next=>{device=next;collapsed=false;render()},setTheme:next=>{dark=next==='dark';render()}};`;
const nativeSelectionRecordsBridge = `window.__spendDeskRecordsM15={root:r,getRows:()=>data.map(x=>[...x]),replaceRows:${recordsProjection},getDateRange:()=>({start:customStart,end:customEnd}),setDateRange:next=>{customStart=next.start;customEnd=next.end;start=next.start;end=next.end;quick='Custom';clearSelection();render()},getSelected:()=>selectedRows().map(x=>x[0]),startSelection:id=>{stopHold();suppress=false;if(id!=null){if(selecting)toggle(id);else enter(id)}else{selecting=true;menu='';chosen.clear();updateSelection()}},getDetail:()=>detail,getEditing:()=>editing,closeTransient:(defer=false)=>{stopHold();clearTimeout(closeTimer);suppress=false;modal='';detail=null;editing=false;menu='';clearSelection();app().classList.remove('open');app().querySelector('.modal')?.remove();r.querySelector('.main').inert=false;sheet().inert=true;if(!defer)render()},toast,setDevice:next=>{device=next;collapsed=false;render()},setTheme:next=>{dark=next==='dark';render()}};`;

const sourceBody = (html: string) => html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
const sourceStyles = (html: string) => [...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/gi)].map(match => match[0]).join('\n');
function transformDashboardSource(html: string): string {
  return html
    .replace("const fmt=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});","const fmt=d=>window.__sdFormatDate?window.__sdFormatDate(d):new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});")
    .replace('<div class="tiny">${x[1]} · ${fmt(x[3])}</div>', '<div class="tiny">${x[1]}${x[7]?" · "+esc(x[7]):""}${sort===\'Highest\'||sort===\'Lowest\'?" · "+fmt(x[3]):""}</div>')
    .replace("<b style=\"font-size:12px;color:${x[2]>0?'var(--accent)':'var(--ink)'}\">", "<b class=\"sd-semantic-amount\" data-tone=\"${x[8]?'neutral':x[2]>0?'income':x[1]==='Card'?'digital':'expense'}\" style=\"font-size:12px\">")
    .replace("const today='2026-11-26';let records=", "let today='2026-11-26',dashboardMonthLabel='November 2026',dashboardDaysLeft='4 days left';let records=")
    .replaceAll('<div class="row between tiny"><span>November 2026</span><span>4 days left</span></div>', '<div class="row between tiny"><span>${dashboardMonthLabel}</span><span>${dashboardDaysLeft}</span></div>')
    .replace('<div class="transaction">${ic(x[4])}', '<div class="transaction" data-engine-id="${esc(x[5]||\'\')}" data-engine-time="${esc(x[6]||\'\')}" data-engine-date="${esc(x[3])}" data-date-grouped="${sort!==\'Highest\'&&sort!==\'Lowest\'}">${ic(x[4])}')
    .replace('r.innerHTML=`<div class="controls">', 'const runtimeHtml=`<div class="controls">')
    .replace("if(d.dialog)dialog=d.dialog;if(d.act==='closedialog')dialog='';", "if(d.dialog){window.__spendDeskDashboardV5.openDialog(d.dialog);return}if(d.act==='closedialog'){window.__spendDeskDashboardV5.closeDialog();return}")
    .replace("c.addEventListener('scroll',()=>{if(pop){pop='';drawPop()}});", "if(!c.dataset.sdScrollBound){c.dataset.sdScrollBound='true';c.addEventListener('scroll',()=>{if(pop){pop='';drawPop()}},{passive:true})}")
    .replace("setTimeout(()=>sheet.remove(),280);", "sheet.inert=true;setTimeout(()=>sheet.remove(),100);")
    .replace("setTimeout(enhance,0);", "if(!root.dataset.runtimeReady||root.dataset.runtimeReady==='comparison')setTimeout(enhance,0);")
    .replace(';const c=r.querySelector(\'.content\');', ';if(window.__sdCommit)window.__sdCommit(r,runtimeHtml);else r.innerHTML=runtimeHtml;const c=r.querySelector(\'.content\');')
    .replaceAll("r.querySelector('#sd5list').innerHTML=list()", "window.__sdList?window.__sdList(list()):r.querySelector('#sd5list').innerHTML=list()")
    .replace('if(l)l.innerHTML=list()', 'if(l){if(window.__sdList)window.__sdList(list());else l.innerHTML=list()}')
    .replace("x[3]>='2026-11-23'&&x[3]<='2026-11-29'", "x[3]>=weekStart()&&x[3]<=today")
    .replace("x[3].startsWith('2026-11')", "x[3].startsWith(today.slice(0,7))")
    .replace("(kind==='All'||(kind==='Income'?x[2]>0:x[2]<0))", "(kind==='All'||(!x[8]&&(kind==='Income'?x[2]>0:x[2]<0)))")
    .replace('function list(){', "function weekStart(){const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}function list(){")
    .replace("${budget?`<div class=\"healthgrid\"><div><div class=\"tiny\">Remaining budget</div><div class=\"value\">${money(remaining)}</div></div><div><div class=\"tiny\">Daily runway</div><div class=\"value\" style=\"color:var(--accent)\">${money(Math.max(0,remaining)/4)}</div></div></div><div class=\"progress\"><div style=\"width:${Math.min(100,spent/budget*100)}%;${remaining<0?'background:#b34e4e':''}\"></div></div><div class=\"row between tiny\"><span>${money(spent)} spent</span><span>of ${money(budget)}</span></div>`:'<p class=\"tiny\">Monthly budget not set.</p><button class=\"primary\" data-dialog=\"Monthly budget\">Set monthly budget</button>'}", "<div class=\"healthgrid\"><div><div class=\"tiny\">Remaining budget</div><div class=\"value\">${budget?money(remaining):'—'}</div></div><div><div class=\"tiny\">Daily runway</div><div class=\"value\" style=\"color:var(--accent)\">${budget?money(Math.max(0,remaining)/4):'—'}</div></div></div><div class=\"progress\"><div style=\"width:${budget?Math.min(100,spent/budget*100):0}%;${budget&&remaining<0?'background:#b34e4e':''}\"></div></div><div class=\"row between tiny\"><span>${money(spent)} spent</span><span>${budget?'of '+money(budget):'Budget not set'}</span></div>")
    .replace(/render\(\)\}\)\(\);\s*<\/script>/, `render();${dashboardBridge}window.__spendDeskDashboardV5.calendar=()=>calendar();window.__spendDeskDashboardV5.setCalendar=(y,m,dates)=>{year=y;month=m;draft=dates};window.__spendDeskDashboardV5.icon=ic;window.__spendDeskDashboardV5.refresh=()=>render();window.__spendDeskDashboardV5.list=()=>list();window.__spendDeskDashboardV5.setPeriod=p=>{period=p;render()};})();//bridge\n</script>`)
    .replace('  enhance();\n  root.addEventListener', '  window.__spendDeskDashboardV5.enhanceRecords=enhance;window.__spendDeskDashboardV5.toggleRecordSelection=row=>{const panel=row.closest(".records-enhanced");if(panel){row.classList.toggle("sd5-selected");syncM15Bulk(panel)}};window.__spendDeskDashboardV5.refreshRecordSelection=()=>{const panel=root.querySelector(".records-enhanced");if(panel)syncM15Bulk(panel)};\n  enhance();\n  root.addEventListener')
    .replace("row.addEventListener('pointerdown',()=>{hold=setTimeout(toggle,500)})", "row.addEventListener('pointerdown',e=>{if(e.button!==0||e.pointerType==='mouse')return;delete row.dataset.sd5Held;const x=e.clientX,y=e.clientY;const gesture=new AbortController();const stop=()=>{clearTimeout(hold);gesture.abort()};row.addEventListener('pointermove',m=>{if(Math.hypot(m.clientX-x,m.clientY-y)>10)stop()},{signal:gesture.signal});['pointerup','pointercancel','pointerleave'].forEach(k=>row.addEventListener(k,stop,{once:true,signal:gesture.signal}));hold=setTimeout(()=>{gesture.abort();if(row.isConnected&&root.closest('.ns-route.is-active'))toggle()},500)})")
    .replace("panel.querySelectorAll('.sd5-selected')","panel.querySelectorAll('.sd5-selected[data-engine-id]:not([inert])')")
    .replace("overlay.querySelector('.sd5-sheet-close').focus();", "overlay.querySelector('.sd5-sheet-close').focus({preventScroll:true});")
    .replace("if(!sheet)return;\n    const content=root.querySelector('.content');", "if(!sheet||sheet.dataset.sdClosing)return;sheet.dataset.sdClosing='true';\n    const content=root.querySelector('.content');")
    .replace("function showSheet(row){\n    closeSheet();", "function showSheet(row){\n    closeSheet();root.querySelector('.sd5-sheet-overlay[data-sd-closing]')?.remove();")
    .replace("if(box?.classList.contains('is-open'))box.querySelector('input')?.focus();return}", "if(box?.classList.contains('is-open'))box.querySelector('input')?.focus({preventScroll:true});else{const input=box?.querySelector('input');if(input&&input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}}return}");
}

function transformRecordsSource(html: string): string {
  return html
    .replace("const fmt=(s,year=false)=>new Date(s+'T12:00:00').toLocaleDateString","const fmt=(s,year=false)=>window.__sdFormatDate?window.__sdFormatDate(s):new Date(s+'T12:00:00').toLocaleDateString")
    .replace('${cat===c?\'selected\':\'\'}>${c}</option>', '${cat===c?\'selected\':\'\'}>${esc(c)}</option>')
    .replace('const totals=a=>[a.reduce', 'const totals=rows=>{const a=rows.filter(x=>!x[8]);return [a.reduce')
    .replace('Math.max(0,-Math.round(x[3]*100)),0)/100];', 'Math.max(0,-Math.round(x[3]*100)),0)/100]};')
    .replace("(type==='All'||(type==='Income'?x[3]>0:x[3]<0))", "(type==='All'||(!x[8]&&(type==='Income'?x[3]>0:x[3]<0)))")
    .replace("${x[5]}</div></span><span class=\"right\">", '${x[5]}${x[9]?" · "+esc(x[9]):""}</div></span><span class="right">')
    .replace("class=\"money ${x[3]>0?'green':'expense'}\"", "class=\"money sd-semantic-amount\" data-tone=\"${x[8]?'neutral':x[3]>0?'income':x[2]==='Card'?'digital':'expense'}\"")
    .replace('const original=[[1,', 'let original=[[1,')
    .replace("const today='2026-11-15'", "let today='2026-11-15'")
    .replace(recordsPeriodSource, recordsPeriodReplacement)
    .replace('r.innerHTML=`<div class="switches">', 'const runtimeHtml=`<div class="switches">')
    .replace(";r.querySelector('.workspace').scrollTop=scroll;", ";if(window.__m15Commit)window.__m15Commit(r,runtimeHtml);else r.innerHTML=runtimeHtml;r.querySelector('.workspace').scrollTop=scroll;")
    .replaceAll("r.querySelector('.records').innerHTML=list()", "window.__m15List?window.__m15List(list()):r.querySelector('.records').innerHTML=list()")
    .replaceAll("r.querySelector('.sidebar').inert=true", "r.querySelector('.sidebar')?.setAttribute('inert','')")
    .replaceAll("r.querySelector('.sidebar').inert=false", "r.querySelector('.sidebar')?.removeAttribute('inert')")
    .replace("if(!b||e.button!==0)return;suppress=false","if(!b||e.button!==0||e.pointerType==='mouse')return;suppress=false")
    .replace('function close(){', `function close(){if(r.__sdRecordsCloseMotion&&app().classList.contains('open')){const closingSheet=sheet();r.__sdRecordsCloseMotion(closingSheet,()=>{if(sheet()!==closingSheet||!app().classList.contains('open'))return;clearTimeout(closeTimer);detail=null;editing=false;closingSheet.inert=true;app().classList.remove('open');r.querySelector('.main').inert=false;r.querySelector('.sidebar')?.removeAttribute('inert');requestAnimationFrame(()=>{if(!app().classList.contains('open')&&r.closest('.ns-route.is-active'))(lastFocus?.isConnected?lastFocus:r.querySelector('[data-tool="search"]'))?.focus({preventScroll:true})})});return;}`)
    .replace('render();\n})();', `render();${nativeSelectionRecordsBridge}\n})();`);
}

function transformAnalyticsSource(html: string): string {
  const mutable = html
    .replace('<b>${x.name}</b><div class="label">${x.method}', '<b>${String(x.name??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]))}</b><div class="label">${x.method}')
    .replace('const data={Week:[10600,5400,8,5],Month:[24500,24150,27,19],Year:[315000,309000,310,242],Empty:[0,0,0,0]};', 'let data={Week:[10600,5400,8,5],Month:[24500,24150,27,19],Year:[315000,309000,310,242],Empty:[0,0,0,0]};')
    .replace(/const activity=.*?\nconst activityRows=/, 'let activity=(i,n=4)=>[];\nconst activityRows=')
    .replace('const data={Week:{i:[0,5000,15000,0,5000,0,0],e:[2450,1200,4100,450,3200,3600,1000],c:[6000,4100,3200,1700,1000],counts:[5,3,2,2,1],labels:[\'Mon\',\'Tue\',\'Wed\',\'Thu\',\'Fri\',\'Sat\',\'Sun\'],prev:18500},Month:{i:[25000,10000,50000,0],e:[12500,9400,18200,8550],c:[18000,12500,8400,5750,4000],counts:[18,12,7,4,5],labels:[\'1–7\',\'8–14\',\'15–21\',\'22–30\'],prev:53200},Year:{i:[80000,70000,90000,80000,70000,90000,80000,75000,85000,80000,75000,85000],e:[48000,56000,52000,45000,61000,49000,55000,51000,59000,48000,54000,46000],c:[224000,160000,108000,82000,50000],counts:[216,144,84,48,60],labels:[\'Jan\',\'Feb\',\'Mar\',\'Apr\',\'May\',\'Jun\',\'Jul\',\'Aug\',\'Sep\',\'Oct\',\'Nov\',\'Dec\'],prev:648000}};', 'let data={Week:{i:[0,5000,15000,0,5000,0,0],e:[2450,1200,4100,450,3200,3600,1000],c:[6000,4100,3200,1700,1000],counts:[5,3,2,2,1],labels:[\'Mon\',\'Tue\',\'Wed\',\'Thu\',\'Fri\',\'Sat\',\'Sun\'],prev:18500},Month:{i:[25000,10000,50000,0],e:[12500,9400,18200,8550],c:[18000,12500,8400,5750,4000],counts:[18,12,7,4,5],labels:[\'1–7\',\'8–14\',\'15–21\',\'22–30\'],prev:53200},Year:{i:[80000,70000,90000,80000,70000,90000,80000,75000,85000,80000,75000,85000],e:[48000,56000,52000,45000,61000,49000,55000,51000,59000,48000,54000,46000],c:[224000,160000,108000,82000,50000],counts:[216,144,84,48,60],labels:[\'Jan\',\'Feb\',\'Mar\',\'Apr\',\'May\',\'Jun\',\'Jul\',\'Aug\',\'Sep\',\'Oct\',\'Nov\',\'Dec\'],prev:648000}};');
  if (mutable === html) throw new Error('Analytics runtime data anchors were not found in the approved source.');
  const p13Bridged = mutable.replace('render();\n};</script><script>\n(()=>{', "render();window.__spendDeskA8P13={root:r,setData:next=>{data=next;render()},setPeriod:next=>{period=next;render()},setDevice:next=>{device=next;render()},setTheme:next=>{dark=next==='dark';render()}};\n};</script><script>\n(()=>{");
  if (p13Bridged === mutable) throw new Error('Analytics Cash/Card bridge anchor was not found in the approved source.');
  const shellBound = p13Bridged
    .replace("function render(jump=false,focus=null){let scroll=r.querySelector('.workspace')?.scrollTop||0;r.innerHTML=", "function render(jump=false,focus=null){let scroll=r.querySelector('.workspace')?.scrollTop||0;const runtimeHtml=")
    .replace("</div><div class=\"foot\">A8 · Signature Category Breakdown · Interactive sample</div>`;window.__a8Device", "</div><div class=\"foot\">A8 · Signature Category Breakdown · Interactive sample</div>`;if(window.__sdShellCommit)window.__sdShellCommit(r,runtimeHtml,'analytics');else r.innerHTML=runtimeHtml;window.__a8Device");
  if (shellBound === p13Bridged) throw new Error('Analytics shared-shell anchors were not found in the approved source.');
  const bridged = shellBound.replace('render();\n})();', "render();window.__spendDeskAnalyticsA8={root:r,setData:(next,activities)=>{data=next;activity=(i,n=4)=>(activities?.[period]?.[i]||[]).slice(0,n);render()},setPeriod:next=>{period=next;sel=trend=detail=-1;render()},setDevice:next=>{device=next;render()},setTheme:next=>{dark=next==='dark';render()}};\n})();");
  if (bridged === p13Bridged) throw new Error('Analytics A8 bridge anchor was not found in the approved source.');
  return bridged;
}

function transformLendingSource(html: string): string {
  const shellBound = html
    .replace("date=(d,full=false)=>new Date(d+'T12:00:00').toLocaleDateString","date=(d,full=false)=>window.__sdFormatDate?window.__sdFormatDate(d):new Date(d+'T12:00:00').toLocaleDateString")
    .replace('function closeSheet(){modal=null;drag=null;r.querySelector(\'#f6layer\').innerHTML=\'\';r.querySelector(\'.main\').inert=false;refresh()}', 'function closeSheet(refreshContent=true){modal=null;drag=null;r.querySelector(\'#f6layer\').innerHTML=\'\';r.querySelector(\'.main\').inert=false;if(refreshContent)refresh()}')
    .replace('function shell(){r.innerHTML=', 'function shell(){const runtimeHtml=')
    .replace('</div>`;refresh();if(modal)openSheet()}', "</div>`;if(window.__sdShellCommit)window.__sdShellCommit(r,runtimeHtml,'lending');else r.innerHTML=runtimeHtml;refresh();if(modal)openSheet()}");
  if (shellBound === html) throw new Error('Lending shared-shell anchors were not found in the approved source.');
  const bridged = shellBound.replace('shell();\n})();', `shell();${lendingBridge}\n})();`);
  if (bridged === html) throw new Error('Lending runtime bridge anchor was not found in the approved source.');
  return bridged;
}

function transformIntegrationsSource(html: string): string {
  // I6 keeps the approved reference intact and transforms only the runtime service pages.
  const i7Schedule = "function schedule(){let d=draft;return `<h1>Backup schedule</h1><div style=\"margin-top:22px\">${group([['Manual','Back up whenever you choose'],['Daily','Every day at your preferred time'],['Weekly','Once a week'],['Monthly','Once a month']].map(([m,t])=>`<button class=\"entry\" data-mode=\"${m}\"><div class=\"grow\"><h3>${m}</h3><div class=\"muted\">${t}</div></div><span class=\"radio ${d.mode===m?'on':''}\"></span></button>`).join(''))}</div>${d.mode==='Manual'?'':label('Schedule preferences')+group((d.mode==='Weekly'?select('Day of week','day',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']):d.mode==='Monthly'?select('Day of month','monthday',[...Array.from({length:31},(_,i)=>String(i+1)),['last','Last day']]):'')+timefield('Backup time','time')+select('Time zone','zone',zones()))+note('Backups are scheduled to run even when your device is offline.')+label('Backup retention')+group(select('Keep automatic backups','retention',[['7','Last 7 backups'],['15','Last 15 backups'],['30','Last 30 backups'],['90','Last 90 backups'],['all','Keep all backups']]))+note('Manual backups and the last verified backup are protected.')}<div class=\"actions\">${btn('Cancel','back')}${btn('Save schedule','saveSchedule','primary')}</div>`}";
  const i6Sheets = "function sheets(){let f=active();return head('sheets','Google Sheets',S.sheets)+(!S.sheets?connectCard('sheets','Connect your Google account','Use your own spreadsheet to manage and sync your financial records.',[['file','Create or select a spreadsheet'],['sync','Keep your records in sync'],['shield','Control your connection anytime']]):`${label('Google account')}${group(`<div class=\"entry\"><div class=\"grow\"><strong>Personal Google account</strong><div class=\"muted\">personal@example.com</div></div><span class=\"green\">${ic('check')}</span></div>`)}${label('Active spreadsheet')}${group(f?`<div class=\"entry\">${logo('sheets',29)}<div class=\"grow\"><h3>${esc(f.name)}</h3><div class=\"muted\">Linked spreadsheet</div></div><span class=\"green\">${ic('check')}</span></div>${link('Open spreadsheet','openSheet','external')}${link('Spreadsheet settings','go:sheetSettings','edit')}`:`<div class=\"entry\"><div class=\"grow\"><h3>No spreadsheet linked</h3><div class=\"muted\">Create or select a spreadsheet to sync.</div></div></div>`)}<div class=\"actions\" style=\"margin-top:9px\">${btn(ic('plus',16)+' Create new','createSheet','soft')}${btn(f?'Change sheet':'Select sheet','go:selectSheet')}</div>${label('Synchronization')}${group(toggle('auto','Automatic sync',S.auto,'',!f)+fact('Last sync',S.lastSync)+`<button class=\"entry green\" data-act=\"sync\" ${busy||!f?'disabled':''}><span class=\"${busy?'spin':''}\">${ic('sync')}</span><span>${busy?'Syncing…':'Sync now'}</span></button>`+link('Sync history','go:syncHistory','history'))}${label('Account management')}${group(link('Disconnect Google account','disconnect:sheets','logout','','danger'))}${note('Disconnecting stops sync. Your existing records and spreadsheets are not deleted.')}`)}";
  const i6Drive = "function drive(){return head('drive','Google Drive Backup',S.drive,S.driveHealth)+(!S.drive?connectCard('drive','Connect your Google account','Keep a private backup of your Spend Desk workspace in your own Google Drive.',[['cloud','Manual and automatic backups'],['history','Restore previous backup versions'],['shield','Control your backup anytime']]):`${!S.driveHealth?`<div class=\"warning\">Automatic backups are paused until you reconnect.<div style=\"margin-top:10px\">${btn('Reconnect Google account','connect:drive','full')}</div></div>`:''}<div class=\"group\" style=\"padding:17px 14px\"><div class=\"row\"><span class=\"tile\">${ic('shield',23)}</span><div class=\"grow\"><h3>${S.backupFailed?'Backup unsuccessful':S.lastBackup?'Last backup successful':'No backups yet'}</h3><div class=\"muted\">${S.backupFailed?'Your previous backup is protected.':S.lastBackup?S.lastBackup+' · Verified':'Create your first backup.'}</div></div></div><div style=\"height:1px;background:var(--line);margin:15px 0 0\"></div>${fact('Next backup',nextBackup())}${btn(ic(busy?'sync':'cloud')+' '+(busy?stage:'Back up now'),'backup','primary full',busy||!S.driveHealth)}</div>${S.unsynced?`<div class=\"warning\">${S.unsynced} records awaiting sync</div>`:''}${label('Backup schedule')}${group(link('Automatic backup','go:schedule','clock',scheduleDesc())+(S.schedule.mode==='Manual'?'':fact('Time zone',S.schedule.zone)))}${S.schedule.mode==='Manual'?'':note('Scheduled backups are designed to run even when the app is closed.')}${label('Google account')}${group(`<div class=\"entry\"><div class=\"grow\"><strong>Personal Google account</strong><div class=\"muted\">personal@example.com</div></div><span class=\"green\">${ic('check')}</span></div><div class=\"entry\">${ic('folder')}<div class=\"grow\">Backup location<div class=\"muted\">My Drive / Spend Desk / Backups</div></div></div>`)}${label('Backup management')}${group(link('Backup history & restore','go:history','history')+link('Backup contents','go:contents','file'))}${label('Account management')}${group(link('Disconnect Google account','disconnect:drive','logout','','danger'))}${note('Disconnecting stops future backups. Existing backup files remain in your Google Drive.')}`)}";
  if(!html.includes(i6Sheets)||!html.includes(i6Drive)||!html.includes(i7Schedule)) throw new Error('I6 service source anchors not found');
  const shellBound = html
    .replace("function sheetRows(){let files=S.files.filter(f=>f.name.toLowerCase().includes(search.toLowerCase()));return files.length?files.map(f=>`<button class=\"entry\" data-file=\"${f.id}\">${logo('sheets',28)}<div class=\"grow\"><h3>${esc(f.name)}</h3><div class=\"muted\">${f.created}</div></div><span class=\"muted\">${ic(f.id===S.active?'check':'chev',16)}</span></button>`).join(''):'<div class=\"entry muted\">No matching spreadsheets</div>'}","function sheetRows(){let files=S.files.filter(f=>f.name.toLowerCase().includes(search.toLowerCase()));const rows=files.map(f=>`<button class=\"entry sd-sheet-choice\" data-file=\"${esc(String(f.id))}\" ${f.id===S.active?'aria-current=\"true\"':''}>${logo('sheets',28)}<div class=\"grow\"><h3>${esc(f.name)}</h3>${f.created?`<div class=\"muted\">${esc(f.created)}</div>`:''}</div>${f.id===S.active?'<span class=\"sd-sheet-linked\">Linked</span>':`<span class=\"muted\">${ic('chev',16)}</span>`}</button>`).join('');return rows+(S.sheetCatalogLoading?(files.length?'':'<div class=\"entry muted\">Loading spreadsheets…</div>'):S.sheetCatalogError?'<div class=\"entry muted\">Could not load spreadsheets. Reopen to retry.</div>':!files.length?'<div class=\"entry muted\">No matching spreadsheets</div>':'')+(S.sheetCatalogLimited?'<div class=\"entry muted\">Showing recent accessible SpendDesk spreadsheets.</div>':'')}")
    .replace("f.owned?link('Move to trash','trashSheet','trash','Move the Google file to trash.','danger')","S.sheetCanTrash?link('Move to trash','deleteSheet','trash','Move to Google Drive trash.','danger')")
    .replace(i6Sheets, "function i6Identity(k,t,on,health=true){if(!on)return head(k,t,on,health);const identity=k==='telegram'?(S.telegramUsername||'Telegram account'):(S.googleAccountEmail||'Google account');return `<div class=\"row i6-identity\" style=\"margin:3px 0 20px;gap:12px;align-items:center\">${logo(k)}<div class=\"grow\" style=\"min-width:0;overflow-wrap:anywhere\"><div style=\"font-size:14px;font-weight:600;line-height:1.4\">${esc(identity)}</div><div class=\"status ${health?'connected':''}\" ${health?'':'style=\"color:var(--amber)\"'}>${health?ic('check',14):''}${health?'Connected':'Reconnect required'}</div></div></div>`}function i6GoogleAccount(service){return '<div class=\"sd-google-disconnect-group\">'+group(link('Disconnect Google account','disconnect:'+service,'logout','','danger'))+'</div>'}\nfunction sheets(){let f=active();return `<section class=\"i6-service i6-sheets\">`+i6Identity('sheets','Google Sheets',S.sheets)+(!S.sheets?connectCard('sheets','Connect your Google account','Sync your financial records with your spreadsheet.',[['file','Create or select a spreadsheet'],['sync','Keep your records in sync'],['shield','Manage your connection anytime']]):`${label('Active spreadsheet')}${group(f?`<div class=\"entry i6-sheet-identity\"><span class=\"tile i6-file-icon\">${ic('file',20)}</span><div class=\"grow\"><h3>${esc(f.name)}</h3><div class=\"muted\">Linked spreadsheet</div></div><span class=\"green\">${ic('check',16)}</span></div>${link('Open spreadsheet','openSheet','external')}${link('Spreadsheet settings','go:sheetSettings','edit')}`:`<div class=\"entry\"><div class=\"grow\"><h3>No spreadsheet linked</h3><div class=\"muted\">Create or select a spreadsheet to sync.</div></div></div>`)}<div class=\"actions i6-sheet-actions\">${btn(ic('plus',16)+' Create new','createSheet','soft')}${btn(f?'Change sheet':'Select sheet','go:selectSheet')}</div>${label('Synchronization')}${group(toggle('auto','Automatic sync',S.auto,'',!f)+fact('Last sync',S.lastSync)+`<div class=\"i6-primary-action\">${btn(ic('sync',18)+' '+(busy?'Syncing…':'Sync now'),'sync','primary full',busy||!f)}</div>`+link('Sync history','go:syncHistory','history'))}${i6GoogleAccount('sheets')}`)+`</section>`}")
    .replace(i7Schedule, "function l3Draft(){return {...S.schedule,zone:S.schedule.enabled?S.schedule.zone:Intl.DateTimeFormat().resolvedOptions().timeZone,network:S.schedule.network||'any',lastRepeat:S.schedule.mode==='Manual'?(S.schedule.lastRepeat||'Daily'):S.schedule.mode}}function l3Dirty(d,s){if(d.mode!==s.mode)return true;if(d.mode==='Manual')return false;return d.time!==s.time||d.zone!==s.zone||(d.network||'any')!==(s.network||'any')||(d.mode==='Weekly'&&d.day!==s.day)||(d.mode==='Monthly'&&String(d.monthday)!==String(s.monthday))}function a43Ordinal(n){return n+([11,12,13].includes(n)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'))}function schedule(){let d=draft,on=d.mode!=='Manual',repeat=on?d.mode:(d.lastRepeat||'Daily');const network=typeof navigator.connection?.type==='string'&&['wifi','cellular','ethernet','bluetooth','wimax','other','none'].includes(navigator.connection.type);return `<section class=\"i7-schedule a43-schedule a411-schedule\"><h1>Backup schedule</h1><div class=\"group a411-group\"><button type=\"button\" class=\"entry a43-auto\" data-mode=\"${on?'Manual':repeat}\" aria-pressed=\"${on}\" aria-label=\"Automatic backup\"><span class=\"grow\"><span class=\"l3-mode-title\">Automatic backup</span><span class=\"l3-mode-note\">${on?(S.schedule.mode==='Manual'?'Automatic backup selected':'Scheduled backup'):'Manual backup only'}</span></span><span class=\"a43-switch ${on?'on':''}\" aria-hidden=\"true\"></span></button></div>${on?`<div class=\"group a411-group\">${select('Repeat','mode',['Daily','Weekly','Monthly'])}${d.mode==='Weekly'?select('Repeat on','day',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']):d.mode==='Monthly'?select('Day of month','monthday',[...Array.from({length:31},(_,i)=>[String(i+1),a43Ordinal(i+1)]),['last','Last day']]):''}${timefield('Time','time')}</div><div class=\"group a411-group\">${select('Network','network',[['any','Any network'],['wifi',network?'Wi-Fi only':'Wi-Fi only · unavailable']]).replace('value=\"wifi\"',network?'value=\"wifi\"':'value=\"wifi\" disabled')}</div>${note('Backups run while SpendDesk is open and unlocked. Unlock again after reload or sign-out.')}${!network?note('Wi-Fi-only is unavailable in this browser.'):''}`:note('Use Back up now in Google Drive to create a backup.')}${l3Dirty(d,S.schedule)?`<div class=\"actions i7-schedule-actions a43-actions a411-actions\">${btn('Cancel','cancelSchedule')}${btn(on?'Save schedule':'Save changes','saveSchedule','primary')}</div>`:''}</section>`}")
    .replace(i6Drive, "function drive(){return `<section class=\"i6-service i6-drive\">`+i6Identity('drive','Google Drive Backup',S.drive,S.driveHealth)+(!S.drive?connectCard('drive','Connect your Google account','Keep an encrypted backup in your Google Drive.',[['cloud','Manual and automatic backups'],['history','Restore backup versions'],['shield','Manage your connection anytime']]):`${!S.driveHealth?`<div class=\"warning\">Automatic backups are paused until you reconnect.<div style=\"margin-top:10px\">${btn('Reconnect Google account','connect:drive','full')}</div></div>`:''}<div class=\"group i6-backup-summary\"><div class=\"row i6-backup-identity\"><span class=\"tile\">${ic('shield',23)}</span><div class=\"grow\"><h3>${S.backupFailed?'Backup unsuccessful':S.lastBackup?'Last backup successful':'No backups yet'}</h3><div class=\"muted\">${S.backupFailed?'Your previous backup is protected.':S.lastBackup||'Create your first backup.'}</div></div></div>${fact('Next backup',nextBackup())}<div class=\"i6-primary-action\">${btn(ic(busy?'sync':'cloud',18)+' '+(busy?stage:'Back up now'),'backup','primary full',busy||!S.driveHealth)}</div></div>${S.unsynced?`<div class=\"warning\">${S.unsynced} records awaiting sync</div>`:''}${label('Backup management')}${group(link('Backup schedule','go:schedule','clock',scheduleDesc())+(S.schedule.mode==='Manual'?'':fact('Time zone',S.schedule.zone))+link('Backup history & restore','go:history','history'))}${S.schedule.mode==='Manual'?'':note('Scheduled backups run in this open, unlocked session.')}${i6GoogleAccount('drive')}`)+`</section>`}")
    .replace("head('telegram','Telegram',S.telegram,healthy)", "i6Identity('telegram','Telegram',S.telegram,healthy)")
    .replace("+label('Telegram account')+group(account+link(", "+group(account+link(")
    .replace('selected=+d.version;', "selected=S.versions.find(v=>String(v.id)===d.version)?.id;")
    .replace('Only one daily reminder when there are due or overdue items. Settled items are excluded.', 'One reminder per local day for due or overdue items while SpendDesk QA is open and online. Settled items are excluded.')
    .replaceAll('personal@example.com','Connected Google account')
    .replace('My Drive / Spend Desk / Backups','Connected Google Drive')
    .replace("['Income & expense records','Wallets & balances','Lending & borrowing','Categories & preferences','Workspace settings','Non-sensitive sync metadata']", "['Income & expense records','Lending & borrowing']")
    .replace('Your current data will be backed up before restoring.','Restore requires review and confirmation before cloud save.')
    .replace("Backups are scheduled to run even when your device is offline.","Encrypted scheduled backups run while this app is open and online. Unlock again after reload or sign-out.")
    .replace("Scheduled backups are designed to run even when the app is closed.","Scheduled backups run in this open, unlocked session.")
    .replace("Manual backups and the last verified backup are protected.","Retention cleanup is not enabled. Uploaded backup files remain in Drive; SpendDesk shows the 30 most recent verified backups.")
    .replace("group(select('Keep automatic backups','retention',[['7','Last 7 backups'],['15','Last 15 backups'],['30','Last 30 backups'],['90','Last 90 backups'],['all','Keep all backups']]))","group(select('Keep automatic backups','retention',[['7','Last 7 backups'],['15','Last 15 backups'],['30','Last 30 backups'],['90','Last 90 backups'],['all','Keep all backups']]).replace('<select','<select disabled'))")
    .replace("v.size+' KB'","v.size==='—'?'Not recorded':v.size+' KB'")
    .replace("${v.size} KB","${v.size==='—'?'—':v.size+' KB'}")
    .replace("if(p==='schedule')draft={...S.schedule};", "if(p==='schedule')draft=l3Draft();")
    .replace("root.addEventListener('change',e=>{if(e.target.id==='c1scenario')scenario=e.target.value;if(e.target.id==='c1message'){messageType=e.target.value;refresh()}if(e.target.dataset.field)draft[e.target.dataset.field]=e.target.value});", "root.addEventListener('change',e=>{if(e.target.id==='c1scenario')scenario=e.target.value;if(e.target.id==='c1message'){messageType=e.target.value;refresh()}if(e.target.dataset.field){draft[e.target.dataset.field]=e.target.value;if(page==='schedule'){if(e.target.dataset.field==='mode')draft.lastRepeat=draft.mode;refresh();}}});")
    .replace("let a=d.act||'';if(a.startsWith('go:'))", "let a=d.act||'';if(a==='cancelSchedule'&&page==='schedule'){draft=l3Draft();refresh();return}if(a.startsWith('go:'))")
    .replace('if(d.mode){draft.mode=d.mode;refresh();return}', "if(d.mode){if(d.mode==='Manual'&&draft.mode!=='Manual')draft.lastRepeat=draft.mode;draft.mode=d.mode;refresh();return}")
    .replace("function scheduleDesc(){let d=S.schedule;", "function scheduleDesc(){if(S.sessionBackup)return S.sessionBackup.enabled?S.sessionBackup.mode+' · '+fmt(S.sessionBackup.time)+' · app open':'Manual only';let d=S.schedule;")
    .replace("function nextBackup(){let d=S.schedule;", "function nextBackup(){if(S.sessionBackup)return esc(S.sessionBackup.next||'Not scheduled');let d=S.schedule;")
    .replace('function render(anim=\'\'){root.innerHTML=', 'function render(anim=\'\'){const runtimeHtml=')
    .replace("</div>`;if(dialog)modal()}", "</div>`;if(window.__sdShellCommit)window.__sdShellCommit(root,runtimeHtml,'integrations');else root.innerHTML=runtimeHtml;if(dialog)modal()}");
  if (shellBound === html) throw new Error('Integrations shared-shell anchors were not found in the approved source.');
  const bridged = shellBound.replace('render();\n})();', `render();${integrationsBridge}\n})();`);
  if (bridged === html) throw new Error('Integrations runtime bridge anchor was not found in the approved source.');
  return bridged;
}

function transformSettingsSource(html: string): string {
  const shellBound = html.replace("case'category':selected=Number(p[1]);", "case'category':selected=S.categories.find(x=>String(x.id)===p[1])?.id;").replace("case'wallet':selected=Number(p[1]);", "case'wallet':selected=S.wallets.find(x=>String(x.id)===p[1])?.id;").replace("app.innerHTML=side+'<div class=\"main\">", "var runtimeHtml=side+'<div class=\"main\">").replace("</div>';if(dialog)draw()}", "</div>';if(window.__sdShellAppCommit)window.__sdShellAppCommit(app,runtimeHtml,'settings');else app.innerHTML=runtimeHtml;if(dialog)draw()}");
  if (shellBound === html) throw new Error('Settings shared-shell anchors were not found in the approved source.');
  const bridged = shellBound.replace('render();\n})();', `render();${settingsBridge}\n})();`);
  if (bridged === html) throw new Error('Settings runtime bridge anchor was not found in the approved source.');
  return bridged
    .replace("c.width=c.height=512","c.width=c.height=256")
    .replace("c.toDataURL('image/webp',.85)","c.toDataURL('image/webp',.75)")
    .replace("drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,512,512)","drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,256,256)")
    .replace("Download a JSON backup","Download an encrypted ledger backup")
    .replace("Spend Desk JSON backup","SpendDesk encrypted ledger backup")
    .replace("Select a backup file previously exported from Spend Desk.","Select an encrypted ledger backup. Your account and passphrase will be verified before restore.")
    .replace("(S.method==='Google'?'Google':'Email &amp; password')","(S.method==='Google'?'Google':S.method==='Email'?'Email &amp; password':'Not verified')")
    .replace("S.method==='Google'?'Manage Google account':'Change password','accessinfo'","S.method==='Google'?'Manage Google account':S.method==='Email'?'Change password':'Account security','accessinfo'")
    .replace("S.method==='Google'?'Google credentials are managed by Google.':'Password changes require secure identity verification.'","S.method==='Google'?'Google credentials are managed by Google.':S.method==='Email'?'Password changes require secure identity verification.':'Sign-in method could not be verified.'")
    .replace("head('Wallets &amp; accounts','addwallet')","'<h1>Wallets &amp; accounts</h1>'")
    .replace("Manage the accounts you use to record your income and expenses.","Balances are calculated from your records. Card &amp; Digital shows tracked spending, not a bank balance.")
    .replace("if(page==='category'||page==='wallet'){var x=current(),cat=page==='category',blocked=x.used||(!cat&&x.balance!==0);","if(page==='wallet'&&current()?.readOnly){var w=current();return '<h1>Account details</h1>'+group('<div class=\"identity\"><span class=\"walleticon\">'+ic(walletIcon(w),22)+'</span><div class=\"grow\"><h2>'+esc(w.name)+'</h2><div class=\"muted\">'+esc(w.type)+'</div></div></div>')+label(w.metric==='spending'?'All-time tracked spending':'Current balance')+group('<div class=\"balance\"><div class=\"amount\">'+money(w.balance)+'</div></div>')+note('Calculated from existing records. No manual balance edits.')}if(page==='category'||page==='wallet'){var x=current(),cat=page==='category',blocked=x.used||(!cat&&x.balance!==0);");
}

const nativeShellPreview = { name: 'spenddesk-native-shell-preview', transformIndexHtml: { order: 'pre' as const, handler(_html: string, context: { path: string }) {
  if (!context.path.endsWith('/native-shell-preview.html') && !context.path.endsWith('/app/index.html')) return _html;
  const dashboard = transformDashboardSource(fs.readFileSync(dashboardReference, 'utf8'));
  const records = transformRecordsSource(fs.readFileSync(recordsReference, 'utf8'));
  const analytics = transformAnalyticsSource(fs.readFileSync(analyticsReference, 'utf8'));
  const lending = transformLendingSource(fs.readFileSync(lendingReference, 'utf8'));
  const integrations = transformIntegrationsSource(fs.readFileSync(integrationsReference, 'utf8'));
  const settings = transformSettingsSource(fs.readFileSync(settingsReference, 'utf8'));
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SpendDesk</title>${nativeThemePrepaint}${nativeShellPrepaint}${settingsAndIntegrationsPrepaint}${nativeSharedShellBoundary}${nativeSharedShellAppCommitFix}${nativeSharedProfileChevronFix}${nativeLendingShellPrepaint}<style>body{visibility:hidden}html[data-native-shell-ready] body{visibility:visible}#sd112-startup{visibility:visible;position:fixed;inset:0;z-index:10000;background:#E3E9E5;color:#535C58;display:grid;place-content:center;justify-items:center;gap:14px;font:500 13px Inter,system-ui,sans-serif}html.dark #sd112-startup{background:#050506;color:#AEAEB2}#sd112-startup i{width:24px;height:24px;border:2px solid #CCD8D0;border-top-color:#326B56;border-radius:50%;animation:sd112load .9s linear infinite}html[data-native-shell-error] #sd112-startup i{display:none}#sd112-startup button{font:inherit;padding:8px 16px;border:1px solid #CCD8D0;border-radius:8px;background:transparent;color:inherit}@keyframes sd112load{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){#sd112-startup i{animation:none}}</style>${sourceStyles(dashboard)}${sourceStyles(records)}${sourceStyles(analytics)}${sourceStyles(lending)}${sourceStyles(integrations)}${sourceStyles(settings)}</head><body><div id="sd112-startup" role="status"><i aria-hidden="true"></i><span>Opening SpendDesk…</span><div class="sd113-skeleton" aria-hidden="true"><span></span><span></span><span></span></div><button type="button" hidden onclick="location.reload()">Reload</button></div><main id="ns-route-host"><section id="ns-dashboard" class="ns-route">${sourceBody(dashboard)}</section><section id="ns-records" class="ns-route">${sourceBody(records)}</section><section id="ns-analytics" class="ns-route">${sourceBody(analytics)}</section><section id="ns-lending" class="ns-route">${sourceBody(lending)}</section><section id="ns-integrations" class="ns-route">${sourceBody(integrations)}</section><section id="ns-settings" class="ns-route">${sourceBody(settings)}</section></main><script>document.documentElement.dataset.nativeShellPreview='true'</script><script type="module" src="/src/html-runtime/native-shell-preview.ts"></script></body></html>`;
}}};

const nativeRecordsRuntime = {
  name: 'spenddesk-native-records-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/records.html')) return html;
    html = fs.readFileSync(recordsReference, 'utf8');
    const liveCompatible = html
      .replace('const original=[[1,', 'let original=[[1,')
      .replace("const today='2026-11-15'", "let today='2026-11-15'")
      .replace(recordsPeriodSource, recordsPeriodReplacement);
    if (liveCompatible === html) throw new Error('Records live-data bridge anchors were not found in the approved source.');
    const patchable = liveCompatible
      .replace('r.innerHTML=`<div class="switches">', 'const runtimeHtml=`<div class="switches">')
      .replace(";r.querySelector('.workspace').scrollTop=scroll;", ";if(window.__m15Commit)window.__m15Commit(r,runtimeHtml);else r.innerHTML=runtimeHtml;r.querySelector('.workspace').scrollTop=scroll;")
      .replaceAll("r.querySelector('.records').innerHTML=list()", "window.__m15List?window.__m15List(list()):r.querySelector('.records').innerHTML=list()");
    if (patchable === liveCompatible) throw new Error('Records keyed-render anchors were not found in the approved source.');
    // The approved M15 preview always includes a desktop sidebar. The shared
    // mobile shell deliberately removes that unused element, so source detail
    // sheets must not abort halfway through opening while toggling its inert
    // state. Keep the source behaviour on tablet/desktop and make only the
    // absent-mobile-sidebar case a no-op.
    const mobileSafe = patchable
      .replaceAll("r.querySelector('.sidebar').inert=true", "r.querySelector('.sidebar')?.setAttribute('inert','')")
      .replaceAll("r.querySelector('.sidebar').inert=false", "r.querySelector('.sidebar')?.removeAttribute('inert')");
    const bridged = mobileSafe.replace('render();\n})();', `render();${recordsBridge}\n})();`);
    if (bridged === mobileSafe) throw new Error('Records runtime bridge anchor was not found in the approved source.');
    return withUnifiedShellRuntime(bridged, '/src/html-runtime/records-runtime.ts');
  }},
};

/* Analytics has two approved source-owned documents inside one HTML file: the
 * A8 page and its P13 Cash/Card panel.  The runtime bridge only swaps their
 * demo data boundary; all source markup, CSS, charts, sheets, and handlers
 * remain in the immutable reference document. */
const nativeAnalyticsRuntime = {
  name: 'spenddesk-native-analytics-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/analytics.html')) return html;
    return withUnifiedShellRuntime(transformAnalyticsSource(fs.readFileSync(analyticsReference, 'utf8')), '/src/html-runtime/analytics-runtime.ts');
  }},
};

/* L7 is also an immutable, source-owned document. The bridge exposes only
 * its closure data boundary so the adapter can project the shared financial
 * engine into its approved markup and intercept real writes before the demo
 * fixture can mutate itself. */
const lendingBridge = `window.__spendDeskLendingL7={root:r,getRows:()=>data.map(x=>({...x})),setData:(next,nextWallet)=>{data=next.map(x=>({...x}));wallet=nextWallet;if(selected!=null&&!data.some(item=>item.id===selected)){selected=null;modal=null;r.querySelector('#f6layer').innerHTML='';r.querySelector('.main').inert=false}refresh()},getDateRange:()=>({start:customFrom,end:customTo}),setDateRange:next=>{customFrom=next.start;customTo=next.end;from=next.start;to=next.end;period='Custom date range';refresh()},getSelected:()=>selected,closeSheet:(defer=false)=>closeSheet(!defer),toast:notify,setDevice:next=>{device=next;shell()},setTheme:next=>{theme=next;shell()}};`;
const nativeLendingRuntime = {
  name: 'spenddesk-native-lending-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/lending.html')) return html;
    return withUnifiedShellRuntime(transformLendingSource(fs.readFileSync(lendingReference, 'utf8')), '/src/html-runtime/lending-runtime.ts');
  }},
};

/* Settings C1 is a complete, self-contained approved document.  The bridge
 * deliberately exposes its closure state rather than duplicating its forms,
 * dialogs, category UI, import/export or motion in a separate renderer. */
const settingsBridge = `window.__spendDeskSettingsC1={root:root,restorePage:key=>{if(dialog)close();go(['account','appearance','formats','categories','wallets','integrations','data','access','privacy'].includes(key)?key:key==='category'?'categories':key==='wallet'?'wallets':'settings',true)},showOverview:()=>{if(dialog)close();go('settings',true)},snapshot:()=>({profile:{name:S.name,email:S.email,avatar:S.photo||null},appearance:S.appearance,currency:S.currency,dateFormat:S.date,profileDraft:dialog==='profile'?{avatar:draftPhoto||null,busy:photoBusy}:undefined,categories:S.categories.map(x=>({...x})),page:page,dialog:dialog,filter:filter,selected:selected}),setData:next=>{if(next.method)S.method=next.method;if(next.profile){S.name=next.profile.name||S.name;if('email'in next.profile)S.email=next.profile.email??'';S.photo=next.profile.avatar||''}if(next.appearance)S.appearance=next.appearance;if(next.currency)S.currency=next.currency;if(next.dateFormat)S.date=next.dateFormat;if(next.wallets)S.wallets=next.wallets.map(x=>({...x}));if(next.categories)S.categories=next.categories.map((x,i)=>({id:x.id||i+1,name:x.name,type:x.type||(/salary|income|freelance/i.test(x.name)?'Income':'Expense'),used:x.used||0,icon:x.icon||'category'}));resolve();render()},setDevice:next=>{device=next;render()},setTheme:next=>{theme=next;render()}};`;
const nativeSettingsRuntime = {
  name: 'spenddesk-native-settings-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/settings.html')) return html;
    return withUnifiedShellRuntime(transformSettingsSource(fs.readFileSync(settingsReference, 'utf8')), '/src/html-runtime/settings-runtime.ts');
  }},
};

/* Integrations C1 stays an original source-owned document. Local isolation
 * explicitly projects disconnected service state, so the approved UI never
 * claims a real Google/Drive/Telegram connection during local review. */
const integrationsBridge = `const sdDateLabel=x=>{const d=new Date(x);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(d):'Backup'};const sdConfirmedTime=x=>{if(!x)return '';const d=new Date(x);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(d):''};window.__spendDeskIntegrationsC1={root:root,restorePage:key=>{if(dialog)close();const parent={sheetSettings:'sheets',selectSheet:'sheets',syncHistory:'sheets',schedule:'drive',history:'drive',contents:'drive',reminders:'telegram',language:'telegram',messagePreview:'telegram',activity:'overview'}[key];if(parent){home(parent);go(key)}else if(['overview','sheets','drive','telegram'].includes(key))home(key);else if(key==='detail'){home('drive');go('history')}else home('overview')},showOverview:()=>home('overview'),showSheets:()=>home('sheets'),showTelegram:()=>home('telegram'),showBackupHistory:()=>{home('drive');go('history')},showSheetSelection:()=>go('selectSheet'),snapshot:()=>({page:page,dialogAction:dialog?.action,selectedVersion:page==='detail'?String(selected):undefined,reminderDraft:page==='reminders'?{time:draft.time,zone:draft.zone}:undefined,scheduleDraft:page==='schedule'?{...draft}:undefined,status:{sheets:S.sheets,drive:S.drive,telegram:S.telegram}}),setStatus:next=>{S.googleAccountEmail=null;S.sheets=!!next.sheets;S.drive=!!next.drive;S.telegram=!!next.telegram;S.active=S.sheets?(S.active||S.files[0]?.id||null):null;S.auto=S.sheets&&S.auto;S.driveHealth=S.drive;S.tgHealth=S.telegram;render()},setVerifiedStatus:next=>{const previous=content(),previousRows=page==='selectSheet'?sheetRows():null;S.sheetCanTrash=next.sheetCanTrash===true;S.googleAccountEmail=next.google?next.googleAccountEmail:null;S.sheets=!!next.google;S.drive=!!next.google;S.telegram=!!next.telegram;S.sheetCatalogLoading=!!next.sheetCatalogLoading;S.sheetCatalogLimited=!!next.sheetCatalogLimited;S.sheetCatalogError=!!next.sheetCatalogError;const known=next.google?(next.sheetCatalog||[]).map(f=>({id:f.id,name:f.name,created:sdDateLabel(f.created),createdRaw:f.created,owned:true})):[];const resource=next.sheetResourceId||(next.sheetAvailable||next.sheetReady?1:null);if(resource){const found=known.find(f=>f.id===resource);if(found)found.name=next.sheetTitle||found.name;else known.push({id:resource,name:next.sheetTitle||'SpendDesk',created:'',createdRaw:'',owned:false});}S.files=known.sort((a,b)=>String(b.createdRaw).localeCompare(String(a.createdRaw))||a.name.localeCompare(b.name));S.active=next.sheetReady?resource:null;S.auto=!!next.sheetAuto;S.lastSync=sdConfirmedTime(next.sheetConfirmedAt)||(next.sheetSynced?'Time not recorded':'Not yet confirmed');if(!next.sheetSynced&&next.sheetConfirmedAt)S.lastSync+=' · Updates pending';S.lastBackup=next.backup?(sdConfirmedTime(next.driveConfirmedAt)||'Time not recorded'):null;S.versions=next.google?(next.backupVersions?.length?next.backupVersions.map(v=>({id:v.id,date:sdDateLabel(v.createdAt),full:'Encrypted ledger backup',time:sdConfirmedTime(v.createdAt)||'Time not recorded',type:v.automatic===true?'Automatic':v.automatic===false?'Manual':'Not recorded',size:v.bytes===null?'—':String(Math.ceil(v.bytes/1024)),valid:true})):next.backup?[{id:'legacy',date:'Latest available backup',full:'Latest encrypted ledger backup',time:sdConfirmedTime(next.driveConfirmedAt)||'Time not recorded',type:'Not recorded',size:'—',valid:true}]:[]):[];S.activity=[...(next.sheetConfirmedAt?[{title:'Google Sheets synced',time:sdConfirmedTime(next.sheetConfirmedAt)}]:[]),...(next.driveConfirmedAt?[{title:'Google Drive backup completed',time:sdConfirmedTime(next.driveConfirmedAt)}]:[])];S.syncLogs=next.sheetHistory?.length?next.sheetHistory.map(sdConfirmedTime):next.sheetConfirmedAt?[sdConfirmedTime(next.sheetConfirmedAt)]:[];S.sessionBackup=next.sessionBackup||{enabled:false,next:'Not scheduled',time:'02:00',mode:'Manual',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,day:'Monday',monthday:'1'};S.schedule={...S.schedule,...S.sessionBackup,mode:S.sessionBackup.enabled?S.sessionBackup.mode:'Manual',retention:'all'};S.prefs={...S.prefs,transactions:!!next.telegramAuto,lending:next.reminders===true,time:next.reminderTime||'09:00',zone:next.reminderZone||'Asia/Colombo',backupSuccess:next.backupSuccess===true,backupFailure:next.backupFailure===true,amounts:next.telegramAmounts===true,language:next.telegramLanguage==='தமிழ்'?'தமிழ்':'English'};S.driveHealth=S.drive;S.tgHealth=S.telegram;S.unsynced=0;S.backupFailed=next.driveState==='review';if(page==='selectSheet'){const list=root.querySelector('#c1files'),rows=sheetRows();if(list&&rows!==previousRows)list.innerHTML=rows;else if(!list&&previous!==content())refresh()}else if(previous!==content())refresh()},setDevice:next=>{if(device!==next){device=next;render()}},setTheme:next=>{if(theme!==next){theme=next;render()}}};`;
const nativeIntegrationsRuntime = {
  name: 'spenddesk-native-integrations-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/integrations.html')) return html;
    return withUnifiedShellRuntime(transformIntegrationsSource(fs.readFileSync(integrationsReference, 'utf8')), '/src/html-runtime/integrations-runtime.ts');
  }},
};

/* C1 Authentication remains source-owned. The runtime uses the original
 * markup, CSS, SVG and validation state machine directly, while forcing its
 * hidden preview scenario to the honest local-backend-unavailable result.
 * No auth provider, OAuth flow, demo account, or production endpoint runs. */
const nativeAuthenticationRuntime = {
  name: 'spenddesk-native-authentication-runtime',
  transformIndexHtml: { order: 'pre' as const, handler(html: string, context: { path: string }) {
    if (!context.path.endsWith('/authentication.html')) return html;
    return html;
  }},
};

// Local development only. The legacy production index remains the rollback path.
const nativeStageDevEntry = {name:'spenddesk-stage-dev-entry',configureServer(server:import('vite').ViteDevServer){
  server.middlewares.use((req,res,next)=>{
    const host=(req.headers.host||'').replace(/:\d+$/,'');
    if(req.method==='GET'&&req.url==='/'&&['localhost','127.0.0.1','[::1]'].includes(host)){
      res.statusCode=302;res.setHeader('Location','/authentication.html?stage=auth&draft=1&page=signin');res.end();return;
    }
    next();
  });
}};
const releaseRehearsalEntry = {
  name: 'spenddesk-release-rehearsal-entry',
  transformIndexHtml: {
    order: 'pre' as const,
    handler(html: string, context: { path: string }) {
      if (context.path !== '/index.html') return html;
      return html.replace(
        '<script type="module" src="/src/main.tsx"></script>',
        '<a href="./authentication.html?stage=auth&amp;draft=1&amp;page=signin">Open SpendDesk</a>' +
          '<script>location.replace(new URL("./authentication.html?stage=auth&draft=1&page=signin", location.href).href)</script>',
      );
    },
  },
};
const productionRolloutEntry = {
  name: 'spenddesk-production-rollout-entry',
  transformIndexHtml: {
    order: 'pre' as const,
    handler(html: string, context: { path: string }) {
      if (context.path !== '/index.html') return html;
      return html.replace('/src/main.tsx', '/src/html-runtime/production-entry.tsx');
    },
  },
};

export default defineConfig(({ mode, command }) => {
  const releaseRehearsal = command === 'build' && mode === 'release-rehearsal';
  const productionRollout = command === 'build' && mode === 'production-rollout';
  return {
    base: mode === 'production' || releaseRehearsal || productionRollout ? './' : '/',
    plugins: [releaseRehearsal && releaseRehearsalEntry, productionRollout && productionRolloutEntry, nativeStageDevEntry, react(), nativeShellPreview, nativeDashboardRuntime, nativeRecordsRuntime, nativeAnalyticsRuntime, nativeLendingRuntime, nativeSettingsRuntime, nativeIntegrationsRuntime, nativeAuthenticationRuntime],
    build: {
      // The existing React entry remains the rollback/regression path. The
      // native entry proves Vite can ship a direct HTML screen without React.
      rollupOptions: {
        input: {
          app: path.resolve(__dirname, 'index.html'),
          'html-runtime': path.resolve(__dirname, 'html-runtime.html'),
          'native-shell-preview': path.resolve(__dirname, 'native-shell-preview.html'),
          'workspace-app': path.resolve(__dirname, 'app/index.html'),
          login: path.resolve(__dirname, 'login/index.html'),
          signup: path.resolve(__dirname, 'signup/index.html'),
          dashboard: path.resolve(__dirname, 'dashboard.html'),
          records: path.resolve(__dirname, 'records.html'),
          analytics: path.resolve(__dirname, 'analytics.html'),
          lending: path.resolve(__dirname, 'lending.html'),
          settings: path.resolve(__dirname, 'settings.html'),
          integrations: path.resolve(__dirname, 'integrations.html'),
          authentication: path.resolve(__dirname, 'authentication.html'),
          terms: path.resolve(__dirname, 'terms.html'),
          privacy: path.resolve(__dirname, 'privacy.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
