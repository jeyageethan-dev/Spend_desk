import './authentication-runtime.css';
import { readThemePreference, resolveTheme } from '../design-system/theme';

export type LegalDocKind = 'terms' | 'privacy';

const DOCUMENTS: Record<LegalDocKind, { title: string; sections: Array<[string, string]> }> = {
  terms: {
    title: 'Terms of Service',
    sections: [
      ['1. About SpendDesk', 'SpendDesk is intended to help users organize personal financial records, track income and expenses, manage budgets, and monitor lending and borrowing.'],
      ['2. Your account', 'You are responsible for providing accurate account information and protecting your sign-in credentials. Do not use another person’s account without authorization.'],
      ['3. Your financial records', 'Review entries, balances and calculations before relying on them. SpendDesk is a record-management tool and does not provide professional financial, tax or investment advice.'],
      ['4. Acceptable use', 'Use the service lawfully. Do not attempt unauthorized access, misuse integrations, or interfere with the operation of the service.'],
      ['5. Connected services', 'Optional third-party services may have their own terms and permission requirements. Review these before connecting an account.'],
      ['6. Changes and support [Owner Review Required]', 'The final terms should explain service availability, account closure, applicable law, changes to these terms, and the verified support contact.'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['1. Overview', 'This policy is intended to describe how SpendDesk handles personal information and financial records. The final policy must reflect the actual deployed application.'],
      ['2. Information involved', 'Information may include your name, email address, financial entries, categories, budget settings and lending or borrowing records, depending on the features you use.'],
      ['3. Purpose of processing', 'The intended purposes include account access, organizing financial records, generating summaries and enabling features you choose to use.'],
      ['4. Storage and connected services', 'In the current local runtime, records are stored locally in your browser. Planned integrations (Google Sheets, Google Drive, Telegram) remain inactive until explicitly connected.'],
      ['5. Security and retention', 'You can export a backup or permanently delete local workspace records from Settings → Data & privacy → Clear My All Data.'],
      ['6. Your privacy choices [Owner Review Required]', 'The published policy should explain available access, correction, export and deletion controls, applicable privacy rights and the verified contact for privacy requests.'],
    ],
  },
};

const paths: Record<string, string> = {
  wallet: 'M4 5h15a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h11M21 10h-6a2.5 2.5 0 0 0 0 5h6',
  back: 'M15 5l-7 7 7 7',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9 8a3 3 0 0 1 6 0c0 2-3 2-3 4M12 16h.01',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M9 5l7 7-7 7',
  doc: 'M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
};

const icon = (name: string, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0" aria-hidden="true"><path d="${paths[name]}"/></svg>`;

export function renderLegalPage(kind: LegalDocKind): void {
  const doc = DOCUMENTS[kind];
  const params = new URLSearchParams(location.search);
  const from = params.get('from');
  const suffix = from ? `?from=${encodeURIComponent(from)}${params.get('stage')==='auth'?'&stage=auth'+(params.get('draft')==='1'?'&draft=1':''):''}` : '';

  const applyTheme = () => {
    const dark = resolveTheme(readThemePreference()) === 'dark';
    const shell = document.getElementById('y5-legal-shell');
    if (shell) shell.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  };

  const goBack = () => {
    if (from === 'authentication') {
      if (history.length > 1) { history.back(); return; }
      location.href = new URL('./authentication.html'+(params.get('stage')==='auth'?'?stage=auth'+(params.get('draft')==='1'?'&draft=1':''):''),location.href).href;
      return;
    }
    if (from === 'settings') { location.href = '/native-shell-preview.html?route=settings'; return; }
    if (history.length > 1) { history.back(); return; }
    location.href = '/native-shell-preview.html';
  };

  document.body.innerHTML = `
    <div class="y5-shell" id="y5-legal-shell" data-theme="light">
      <div class="app" data-page="${kind}">
        <header>
          <button type="button" class="iconbtn back" data-a="back" aria-label="Back">${icon('back', 18)}</button>
          <div class="brand"><span class="mark">${icon('wallet', 19)}</span>Spend Desk</div>
          <div class="spacer"></div>
          <button type="button" class="iconbtn" data-a="help" aria-label="Help">${icon('help', 18)}</button>
        </header>
        <main style="display:block;max-width:730px;padding:10px 20px 36px;margin:0 auto;width:100%">
          <section class="panel" style="max-width:100%;padding:27px 24px;background:var(--surface);border:1px solid var(--line);border-radius:14px">
            <article class="doc">
              <h1 style="text-align:left;margin:0 0 10px;font-size:21px;font-weight:650;color:var(--ink)">${doc.title}</h1>
              <div class="draft" style="font-size:11px;color:var(--muted);padding-bottom:13px;border-bottom:1px solid var(--line)">Draft for review · Not yet effective</div>
              ${doc.sections.map(([h, p]) => `<h2 style="font-size:14px;margin:21px 0 6px;font-weight:650;color:var(--ink)">${h}</h2><p style="font-size:13px;line-height:1.8;color:var(--muted);margin:0">${p}</p>`).join('')}
              <div class="docfooter" style="margin-top:25px;border-top:1px solid var(--line);padding-top:16px">
                <button type="button" class="secondary" data-a="back">Back</button>
                <div class="legal"><a href="/terms.html${suffix}">Terms of Service</a> · <a href="/privacy.html${suffix}">Privacy Policy</a></div>
              </div>
            </article>
          </section>
        </main>
        <dialog class="dialog" aria-label="Account help">
          <div class="dialoghead">Account help<button type="button" class="iconbtn" data-a="close" aria-label="Close">${icon('close')}</button></div>
          <p>Find help with your SpendDesk account.</p>
          <button type="button" class="helpitem" data-a="recover">${icon('lock')}Reset your password${icon('arrow', 14)}</button>
          <button type="button" class="helpitem" data-a="trouble">${icon('help')}Trouble logging in?${icon('arrow', 14)}</button>
          <button type="button" class="helpitem" data-a="terms">${icon('doc')}Terms of Service${icon('arrow', 14)}</button>
          <button type="button" class="helpitem" data-a="privacy">${icon('doc')}Privacy Policy${icon('arrow', 14)}</button>
        </dialog>
      </div>
    </div>
  `;

  applyTheme();
  window.addEventListener('storage', event => { if (event.key === 'spenddesk_theme') applyTheme(); });

  document.body.addEventListener('click', e => {
    const b = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-a]');
    if (!b) return;
    e.preventDefault();
    const a = b.dataset.a;
    const dialog = document.querySelector<HTMLDialogElement>('dialog');
    if (a === 'back') goBack();
    else if (a === 'help') dialog?.showModal();
    else if (a === 'close') dialog?.close();
    else if (a === 'trouble' && dialog) {
      const p = dialog.querySelector('p');
      if (p) p.textContent = 'Check your email and password, or use Google if it was your original sign-in method.';
    } else if (a === 'recover') {
      location.href = new URL('./authentication.html?page=recover'+(params.get('stage')==='auth'?'&stage=auth'+(params.get('draft')==='1'?'&draft=1':''):''),location.href).href;
    } else if (a === 'terms') {
      location.href = `/terms.html${suffix}`;
    } else if (a === 'privacy') {
      location.href = `/privacy.html${suffix}`;
    }
  });

  document.documentElement.dataset.legalPageReady = 'true';
}
