/** V2.02: explicit authenticated, read-only staging entry. Never shares the
 * legacy production session/storage or writes workspace rows. */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { DEFAULT_BUDGET_CONFIG } from '../lib/storage';
import type { CloudWorkspace } from '../lib/cloudWorkspace';
import type { RuntimeWorkspace } from './contracts';
import { getStoredSupabaseConfig, getSupabase } from '../lib/supabase';
import { isProductionWorkspaceUrl, isCleanWorkspaceUrl, isProductionAuthenticationUrl, productionSupabaseKey, productionSupabaseUrl, productionWorkspaceRoot } from './production-workspace';
import { resolveWorkspaceAccess } from './stage-release-access';

export const productionWorkspaceBuild = import.meta.env?.MODE === 'production-rollout';
export const isDraftStage = () => isAuthStage() && (productionWorkspaceBuild&&isCleanWorkspaceUrl(new URL(location.href))||new URLSearchParams(location.search).get('draft') === '1');
export const isAuthStage = () => productionWorkspaceBuild&&(isCleanWorkspaceUrl(new URL(location.href))||isProductionAuthenticationUrl(new URL(location.href)))||new URLSearchParams(location.search).get('stage') === 'auth';
// Public browser key only. RLS, not secrecy of this key, protects user rows.
let client: SupabaseClient | undefined;
export const stageClient = () => {
  if (productionWorkspaceBuild) {
    const configuredUrl = new URL(getStoredSupabaseConfig().url);
    if (!isProductionWorkspaceUrl(new URL(location.href)) ||
        configuredUrl.href !== productionSupabaseUrl + '/') {
      throw Error('Production workspace configuration is unavailable.');
    }
    return getSupabase();
  }
  return client ??= createClient(productionSupabaseUrl, productionSupabaseKey, {
    auth: { storageKey: 'spenddesk_v202_stage_auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });
};
export function stageUrl(page: 'auth' | 'shell', reset = false) {
  if(productionWorkspaceBuild&&page==='shell')return new URL('app/',productionWorkspaceRoot);
  if(productionWorkspaceBuild&&page==='auth'){
    const url=new URL('login/',productionWorkspaceRoot);
    if(reset)url.searchParams.set('page','reset');
    return url;
  }
  const url = new URL(page === 'auth' ? './authentication.html' : './native-shell-preview.html', location.href);
  url.search = 'stage=auth';
  if (productionWorkspaceBuild || isDraftStage()) url.searchParams.set('draft','1');
  if (reset) url.searchParams.set('page', 'reset');
  return url;
}
// Production authentication returns through the owner-verified root router.
export async function enterStageShell() {
  if (!productionWorkspaceBuild) { location.replace(stageUrl('shell').href); return; }
  const client = stageClient();
  const {data,error} = await client.auth.getSession();
  if (error || !data.session) throw Error('Authentication session unavailable');
  const owner = data.session.user;
  const access = await resolveWorkspaceAccess(owner, import.meta.env.VITE_WORKSPACE_CANDIDATE === 'true', async () => {
    const {data,error}=await client.functions.invoke('spenddesk-workspace-candidate',{body:{action:'capabilities'}});
    if(error)throw error;
    return data;
  }, async () => {
    const {data,error}=await client.auth.getUser();
    return error?null:data.user?.id??null;
  }, true);
  if(access==='candidate') location.replace(stageUrl('shell').href);
  else location.replace(productionWorkspaceRoot+'?workspace=legacy');
}
export const enterStageAuth = () => location.replace(stageUrl('auth').href);
export const stageAuthRedirect = (reset = false) => productionWorkspaceBuild ? productionWorkspaceRoot : stageUrl('auth', reset).href;
export async function stageSignOut() {
  // Do not invoke legacy signOutSupabase: that also deletes a Google token row.
  const { error } = await stageClient().auth.signOut({ scope: 'local' });
  if (error) throw error;
  enterStageAuth();
}
export const stageError = (error: unknown) => {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : '';
  if (/invalid login credentials/i.test(message)) return 'Email or password is incorrect.';
  if (/email not confirmed/i.test(message)) return 'Confirm your email first, then sign in.';
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Try again later.';
  if (/fetch|network/i.test(message)) return 'Unable to connect. Check your internet connection.';
  return 'Authentication or workspace request failed. Please try again.';
};

export function projectStageWorkspace(user: Pick<User, 'id' | 'email' | 'user_metadata'>, remote: CloudWorkspace | null): RuntimeWorkspace {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error('An email account is required.');
  if (remote && (remote.version !== 1 || !Array.isArray(remote.transactions) || !Array.isArray(remote.lendItems) || !Array.isArray(remote.categories) || !remote.budgetConfig || (remote.owner && remote.owner.trim().toLowerCase() !== email))) throw new Error('Workspace format or ownership needs review.');
  // Do not invent or backfill salary fields. Preserve all remote records unchanged.
  const deletedTx = new Set(remote?.deletedTxIds || []), deletedLend = new Set(remote?.deletedLendIds || []);
  const tx = (remote?.transactions || []).filter(x => !deletedTx.has(x.id));
  const lends = (remote?.lendItems || []).filter(x => !deletedLend.has(x.id));
  const isDate=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
  const isId=(v:unknown)=>typeof v==='string'&&v.length>0;
  if (tx.some(x=>!isId(x.id)||!isDate(x.date)||!Number.isFinite(x.amount)||x.amount<0||typeof x.category!=='string'||!['cash_added','cash_expense','card_expense'].includes(x.type)||!['Cash','Card','Bank Transfer'].includes(x.paymentMethod)) || lends.some(x=>!isId(x.id)||!isDate(x.date)||!Number.isFinite(x.amount)||x.amount<0||typeof x.personName!=='string'||!['lent','borrowed'].includes(x.type)||!['pending','settled'].includes(x.status)) || (remote?.categories||[]).some(x=>typeof x.name!=='string'||!isId(x.id)||!/^[a-zA-Z0-9_.:-]+$/.test(x.id))) throw new Error('Workspace records need compatibility review.');
  return {
    transactions: tx.map(x=>({...x, notes:typeof x.notes==='string'?x.notes:'',time:typeof x.time==='string'&&/^\d{1,2}:\d{2}$/.test(x.time)?x.time:undefined})),
    lendItems: lends,
    categories: remote?.categories || [], budget: remote?.budgetConfig || {...DEFAULT_BUDGET_CONFIG},
    activeSheet: remote?.activeSheet || null,
    profile: { name: remote?.profile?.name || user.user_metadata?.full_name || user.user_metadata?.name || email.split('@')[0], email, avatar: remote?.profile?.avatar || null },
  };
}
export async function loadStageWorkspace(onInvalidated: () => void) {
  const c = stageClient();
  let owner: string | undefined;
  let invalidated = false;
  const { data: { subscription } } = c.auth.onAuthStateChange((event, session) => {
    if (owner && (event === 'SIGNED_OUT' || !session || session.user.id !== owner || event === 'PASSWORD_RECOVERY')) {
      invalidated = true; onInvalidated();
    }
  });
  try {
    const {data:sessionData,error:sessionLoadError}=await c.auth.getSession();
    if(sessionLoadError)throw sessionLoadError;
    if(!sessionData.session){subscription.unsubscribe();return null;}
    const {data: {user}, error} = await c.auth.getUser();
    if(error)throw error;
    if(!user||user.id!==sessionData.session.user.id){subscription.unsubscribe();return null;}
    owner = user.id;
    const {data, error: readError} = await c.from('user_workspaces').select('workspace').eq('user_id', owner).maybeSingle();
    if (readError) throw readError;
    const {data: current, error: sessionError} = await c.auth.getUser();
    if (invalidated || sessionError || current.user?.id !== owner) { subscription.unsubscribe(); return null; }
    const remote = (data?.workspace ?? null) as CloudWorkspace | null;
    const workspace = projectStageWorkspace(user, remote);
    return {user, remote, workspace, dispose: () => subscription.unsubscribe()};
  } catch (error) { subscription.unsubscribe(); throw error; }
}
