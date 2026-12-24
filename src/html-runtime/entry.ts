import { SpendDeskApplicationEngine } from './application-engine';
import { htmlRuntimePath, readHtmlRuntimeReturnRoute, rememberHtmlRuntimeReturnRoute } from './navigation';

const root = document.getElementById('spenddesk-html-runtime');

if (!root) {
  throw new Error('Spend Desk HTML runtime root is missing.');
}

const returnRoute = readHtmlRuntimeReturnRoute();
const engine = new SpendDeskApplicationEngine('foundation');
rememberHtmlRuntimeReturnRoute(engine.store.getState().route);

void engine.workspace.initialize().then(() => {
  root.dataset.runtimeReady = 'true';
  root.dataset.runtimeRoute = engine.store.getState().route;
  root.querySelector<HTMLElement>('[data-runtime-status]')!.textContent = 'Ready — engine initialized, no React mounted';
  root.querySelector<HTMLElement>('[data-return-route]')!.textContent = htmlRuntimePath(returnRoute);
});

window.addEventListener('pagehide', () => { void engine.dispose(); }, { once: true });
