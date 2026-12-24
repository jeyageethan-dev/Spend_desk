import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { stageClient } from './auth-stage';
import { resolveWorkspaceAccess } from './stage-release-access';
import { isProductionWorkspaceUrl, productionWorkspaceDestination, productionAuthenticationDestination } from './production-workspace';
import '../index.css';

const root = document.getElementById('root')!;
const here = new URL(location.href);

async function mountLegacy() {
  const [{default:App},{ErrorBoundary}]=await Promise.all([import('../App'),import('../ErrorBoundary')]);
  createRoot(root).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
}

async function mountApprovedWelcome() {
  document.title = 'SpendDesk';
  root.innerHTML = '<div class="y5-shell" id="y5-shell" data-theme="light"><div class="app" id="y5-app" data-page="welcome"></div></div>';
  await import('./authentication-runtime');
}

async function start() {
  if (!isProductionWorkspaceUrl(here)) {
    root.textContent = 'This build is configured for the SpendDesk production site.';
    return;
  }
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }
  if (import.meta.env.VITE_WORKSPACE_CANDIDATE !== 'true' || here.searchParams.get('workspace') === 'legacy') {
    await mountLegacy();
    return;
  }
  const authDestination = productionAuthenticationDestination(here);
  if (authDestination && (here.hash || here.searchParams.has('code') || here.searchParams.has('error') || here.searchParams.has('error_code') || here.searchParams.has('type'))) {
    location.replace(authDestination.href);
    return;
  }
  try {
    const client = stageClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const owner = data.session?.user;
    if (!owner) {
      await mountApprovedWelcome();
      return;
    }
    const destination = productionWorkspaceDestination(here);
    if (destination) {
      const access = await resolveWorkspaceAccess(owner, true, async () => {
        const { data, error } = await client.functions.invoke('spenddesk-workspace-candidate', {
          body: { action: 'capabilities' },
        });
        if (error) throw error;
        return data;
      }, async () => {
        const { data, error } = await client.auth.getUser();
        return error ? null : data.user?.id ?? null;
      }, true);
      if (access === 'candidate') {
        location.replace(destination.href);
        return;
      }
    }
  } catch {
    // Keep the approved public welcome screen available when session verification fails.
  }
  await mountApprovedWelcome();
}

void start();
