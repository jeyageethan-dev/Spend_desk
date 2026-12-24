import { isAuthStage, isDraftStage, stageClient, stageUrl, enterStageShell, stageError, stageAuthRedirect } from './auth-stage';
import { clearSignatureToast } from './signature-toast';
import './authentication-runtime.css';
import { readThemePreference, resolveTheme } from '../design-system/theme';
import { showSharedToast } from './shared-native-ui';

type AuthPage = 'welcome' | 'signin' | 'signup' | 'recover' | 'reset';

const POLICY = { min: 8, max: 128 };
const paths: Record<string, string> = {
  wallet: 'M4 5h15a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h11M21 10h-6a2.5 2.5 0 0 0 0 5h6',
  back: 'M15 5l-7 7 7 7',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9 8a3 3 0 0 1 6 0c0 2-3 2-3 4M12 16h.01',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  off: 'M3 3l18 18M10 5c8-1 12 7 12 7s-1 2-4 4M6 6c-3 2-4 6-4 6s4 7 10 7c2 0 4-.5 5-1',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M9 5l7 7-7 7',
  doc: 'M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h6',
};

const icon = (name: string, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0" aria-hidden="true"><path d="${paths[name]}"/></svg>`;

const defs = `<defs><linearGradient id="metal" x1="0%" y1="0%" x2="85%" y2="100%"><stop stop-color="var(--m1)"/><stop offset=".35" stop-color="var(--m2)"/><stop offset=".72" stop-color="#719782"/><stop offset="1" stop-color="var(--m3)"/></linearGradient><linearGradient id="bevel" x2="100%" y2="100%"><stop stop-color="#EDF5F0"/><stop offset=".45" stop-color="var(--m2)"/><stop offset="1" stop-color="var(--m3)"/></linearGradient><linearGradient id="plate" x2="100%" y2="100%"><stop stop-color="var(--light)"/><stop offset="1" stop-color="var(--art)"/></linearGradient><linearGradient id="green" x2="90%" y2="100%"><stop stop-color="#8BAD99"/><stop offset="1" stop-color="#326B56"/></linearGradient><linearGradient id="phone" x2="0%" y2="100%"><stop stop-color="var(--art)"/><stop offset="1" stop-color="var(--bg)"/></linearGradient><linearGradient id="phonefade" x2="0%" y2="100%"><stop offset=".62" stop-color="white"/><stop offset=".86" stop-color="#aaa"/><stop offset="1" stop-color="black"/></linearGradient><mask id="phonemask" maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="320" style="mask-type:luminance"><rect width="360" height="320" fill="url(#phonefade)"/></mask><radialGradient id="ground"><stop stop-color="#416F58" stop-opacity=".24"/><stop offset="1" stop-color="#416F58" stop-opacity="0"/></radialGradient><filter id="sh" x="-60%" y="-60%" width="220%" height="240%"><feDropShadow dx="2" dy="9" stdDeviation="6" flood-color="#254B37" flood-opacity=".18"/></filter><filter id="cs" x="-40%" y="-40%" width="180%" height="210%"><feDropShadow dy="5" stdDeviation="4" flood-color="#254B37" flood-opacity=".17"/></filter></defs>`;

const plate = (w: number, h: number, rad = 13) =>
  `<rect y="3" width="${w}" height="${h}" rx="${rad}" fill="var(--edge)" opacity=".7"/><rect width="${w}" height="${h}" rx="${rad}" fill="url(#plate)" stroke="var(--edge)" stroke-width=".7"/><rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="${rad - 1.5}" stroke="var(--shine)" stroke-width=".65" fill="none"/>`;

const welcomeArt = () =>
  `<svg class="art" viewBox="0 0 360 320" aria-hidden="true">${defs}<g class="stage" mask="url(#phonemask)"><rect x="77" y="10" width="206" height="406" rx="37" fill="url(#metal)"/><rect x="81" y="14" width="198" height="398" rx="33" fill="var(--edge)"/><rect x="85" y="18" width="190" height="390" rx="30" fill="url(#phone)" stroke="var(--shine)"/><rect x="156" y="27" width="48" height="5" rx="2.5" fill="var(--edge)"/><path d="M91 67V47Q91 24 115 24H250" stroke="var(--shine)" fill="none"/><rect x="74" y="65" width="3" height="23" rx="1.5" fill="var(--detail)"/><rect x="74" y="98" width="3" height="28" rx="1.5" fill="var(--detail)"/><rect x="283" y="83" width="3" height="34" rx="1.5" fill="var(--detail)"/></g><g class="object c1"><g transform="translate(179 38) rotate(8 72 45)" filter="url(#cs)"><rect y="3" width="144" height="90" rx="13" fill="#416F58"/><rect width="144" height="90" rx="13" fill="url(#green)" stroke="#AEC8B8" stroke-width=".65"/><rect x="2" y="2" width="140" height="86" rx="11" fill="none" stroke="#FFFFFF40"/><rect x="14" y="17" width="20" height="16" rx="3" fill="#D5E5DA"/><path d="M14 22h20m-20 6h20m-14-11v16m7-16v16" fill="none" stroke="#829F8D" stroke-width=".6"/><path d="M14 58h40m-40 7h25M14 78h4m4 0h4m4 0h4m4 0h4" stroke="#E1EEE5" opacity=".65" stroke-width="1.6" stroke-linecap="round"/>${[0, 1, 2, 3].map(i => `<path d="M${99 + i * 8} 2Q${82 + i * 8} 39 142 ${67 - i * 8}" fill="none" stroke="#F2F6F3" opacity=".22" stroke-width=".55"/>`).join('')}<path d="M124 16q6 6 0 12m4-16q9 10 0 20" stroke="#E1EEE5" fill="none" stroke-width=".8"/><circle cx="120" cy="73" r="8" fill="#DCEAE1" opacity=".65"/><circle cx="128" cy="73" r="8" fill="#DCEAE1" opacity=".3"/></g></g><g class="object c2"><g transform="translate(24 96) rotate(-6 103 68)" filter="url(#cs)">${plate(206, 136, 16)}<path d="M15 18h49m-49 7h28M177 18h1m4 0h1m4 0h1" stroke="var(--detail)" stroke-width="1.8" stroke-linecap="round"/><circle cx="54" cy="78" r="28" fill="none" stroke="var(--edge)" stroke-width="7.5"/><circle cx="54" cy="78" r="28" fill="none" stroke="#83AA93" stroke-width="7.5" stroke-dasharray="98 176" transform="rotate(-90 54 78)" stroke-linecap="round"/><circle cx="54" cy="78" r="28" fill="none" stroke="#326B56" stroke-width="7.5" stroke-dasharray="43 176" stroke-dashoffset="-111" transform="rotate(-90 54 78)" stroke-linecap="round"/><path d="M44 76h20m-17 6h14M16 121h21m10 0h24" stroke="var(--detail)" stroke-width="1.4" stroke-linecap="round"/><path d="M108 48h84m-84 17h84m-84 17h84m-84 17h84m-84 17h84" stroke="var(--edge)" stroke-width=".55"/>${[18, 26, 21, 35, 29, 45, 39, 55].map((h, i) => `<rect x="${110 + i * 10.5}" y="${117 - h}" width="5.4" height="${h}" rx="1.6" fill="${i === 7 ? '#326B56' : '#8DAE99'}"/>`).join('')}<path d="M110 125h22m29 0h29" stroke="var(--detail)" stroke-width="1.3" stroke-linecap="round"/></g></g><g class="object c3"><g transform="translate(170 200) rotate(5 80 45)" filter="url(#cs)">${plate(160, 90)}<path d="M12 13h38" stroke="var(--detail)" stroke-width="2" stroke-linecap="round"/>${[0, 1, 2].map(i => `<rect x="12" y="${21 + i * 21}" width="16" height="16" rx="4" fill="var(--art)"/><path d="M17 ${29 + i * 21}h6${i === 0 ? 'm-3-3v6' : ''}" fill="none" stroke="var(--accent)" stroke-width="1.1"/><path d="M36 ${25 + i * 21}h31m-31 6h19M123 ${29 + i * 21}h22" stroke="var(--detail)" stroke-width="1.4" stroke-linecap="round"/>`).join('')}<path d="M12 39h136m-136 21h136" stroke="var(--edge)" stroke-width=".5"/></g></g></svg>`;

const accessArt = () => {
  const d = 'M-22-62H44Q60-62 60-47V50Q60 65 44 65H-22';
  const a = 'M-79-12H-10V-35Q-10-40-5-36L40-3Q45 1 40 6L-5 39Q-10 43-10 37V15H-79Q-85 15-85 9V-6Q-85-12-79-12Z';
  return `<g transform="translate(180 102) rotate(-7)" filter="url(#sh)"><path d="${d}" transform="translate(5 5)" stroke="var(--m3)" stroke-width="18" stroke-linecap="round" fill="none"/><path d="${d}" stroke="url(#metal)" stroke-width="16" stroke-linecap="round" fill="none"/><path d="M-22-69H44Q67-69 67-47" stroke="#E7F1EA" stroke-width="1.1" opacity=".8" fill="none"/><path d="M-15-47 28-57Q33-58 33-51V51Q33 57 28 57L-15 45Z" fill="url(#plate)" stroke="var(--edge)"/><path d="M-12-45 28-53V53L-12 44Z" fill="none" stroke="var(--shine)" stroke-width=".8"/><path d="${a}" transform="translate(4 4)" fill="var(--m3)"/><path d="${a}" fill="url(#metal)" stroke="var(--m2)" stroke-width=".7"/><path d="M-78-9H-7V-34L37 0" fill="none" stroke="#E6F0E9" opacity=".8" stroke-width="1.1"/></g>`;
};

const profileArt = () =>
  `<g transform="translate(177 102) rotate(-5)" filter="url(#sh)"><circle cx="-12" cy="-39" r="31" fill="var(--m3)" transform="translate(4 4)"/><circle cx="-12" cy="-39" r="31" fill="url(#metal)" stroke="var(--m2)"/><circle cx="-12" cy="-39" r="28" fill="none" stroke="url(#bevel)" stroke-width=".85"/><path d="M-63 57V39a51 51 0 0 1 102 0v18q0 8-8 8h-86q-8 0-8-8Z" fill="var(--m3)" transform="translate(4 4)"/><path d="M-63 57V39a51 51 0 0 1 102 0v18q0 8-8 8h-86q-8 0-8-8Z" fill="url(#metal)" stroke="var(--m2)"/><path d="M-59 40Q-58 4-25-8" stroke="#E5F0E9" stroke-width="1.2" fill="none"/><circle cx="46" cy="-4" r="25" fill="var(--m3)" transform="translate(3 4)"/><circle cx="46" cy="-4" r="25" fill="url(#plate)" stroke="var(--edge)"/><circle cx="46" cy="-4" r="22" stroke="var(--shine)" fill="none"/><path d="M46-17V9M33-4h26" stroke="var(--accent)" stroke-width="4.3" stroke-linecap="round"/></g>`;

const keyArt = () =>
  `<g transform="translate(180 102) rotate(6)" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#sh)"><g stroke="var(--m3)" stroke-width="20" transform="translate(4 4)"><circle cx="32" cy="-34" r="33"/><path d="M9-10-58 58m20-20 15 15m0-30 15 15"/></g><g stroke="url(#metal)" stroke-width="17.5"><circle cx="32" cy="-34" r="33"/><path d="M9-10-58 58m20-20 15 15m0-30 15 15"/></g><path d="M-7-36a39 39 0 0 1 45-37M5-2-60 63" stroke="#E7F1EA" opacity=".8" stroke-width="1.2"/></g>`;

const art = (page: AuthPage) =>
  page === 'welcome'
    ? welcomeArt()
    : `<svg class="art" viewBox="30 -10 300 230" aria-hidden="true">${defs}<ellipse class="shadow" cx="180" cy="187" rx="82" ry="13" fill="url(#ground)"/><g class="object">${page === 'signin' ? accessArt() : page === 'signup' ? profileArt() : keyArt()}</g></svg>`;

const pulse = () => {
  const d = 'M0 285C45 284 69 235 102 251S159 262 198 193S253 211 291 150S355 164 389 104S456 111 500 30';
  return `<svg class="pulse" viewBox="0 0 500 360" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="area" x2="0%" y2="100%"><stop stop-color="var(--detail)" stop-opacity=".22"/><stop offset="1" stop-color="var(--detail)" stop-opacity="0"/></linearGradient><linearGradient id="fadeX" x2="100%" y2="0%"><stop stop-color="white" stop-opacity="0"/><stop offset=".08" stop-color="white" stop-opacity=".08"/><stop offset=".24" stop-color="white"/><stop offset=".76" stop-color="white"/><stop offset=".92" stop-color="white" stop-opacity=".08"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient><linearGradient id="fadeY" x2="0%" y2="100%"><stop stop-color="white" stop-opacity="0"/><stop offset=".18" stop-color="white"/><stop offset=".76" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient><mask id="mx" maskUnits="userSpaceOnUse" x="0" y="0" width="500" height="360" style="mask-type:alpha"><rect width="500" height="360" fill="url(#fadeX)"/></mask><mask id="my" maskUnits="userSpaceOnUse" x="0" y="0" width="500" height="360" style="mask-type:alpha"><rect width="500" height="360" fill="url(#fadeY)"/></mask></defs><g mask="url(#mx)"><g mask="url(#my)"><g stroke="var(--detail)" stroke-width=".5" opacity=".21" fill="none"><path d="M0 60H500M0 120H500M0 180H500M0 240H500M0 300H500M70 0V360M140 0V360M210 0V360M280 0V360M350 0V360M420 0V360"/></g><path class="area" d="${d}V360H0Z" fill="url(#area)"/><path class="lineDraw" pathLength="1" d="${d}" fill="none" stroke="var(--detail)" stroke-opacity=".8" stroke-width="1.5"/><path class="detail-reveal" d="${d}" transform="translate(0 25)" fill="none" stroke="var(--detail)" stroke-opacity=".45" stroke-width=".7"/></g></g></svg>`;
};

const googleSvg = `<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.5 9.5 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 5.6-8.9 5.6-15.1z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.2c-1.9 1.3-4.3 2-6.8 2-5.3 0-9.8-3.6-11.4-8.4H5.7v5.4A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7V15H5.7a20 20 0 0 0 0 18z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3l5.9-5.9A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.7 15l6.9 5.5C14.2 15.6 18.7 12 24 12z"/></svg>`;

const fieldMarkup = (page: AuthPage, id: string, type: string, ph: string, ico: string) => {
  const guide = id === 'pass' && (page === 'signup' || page === 'reset');
  const ac = id === 'name' ? 'name' : id === 'email' ? 'email' : page === 'signin' ? 'current-password' : 'new-password';
  return `<div class="fieldwrap"><div class="field">${icon(ico, 15)}<input id="f-${id}" type="${type}" aria-label="${ph}" placeholder="${ph}" autocomplete="${ac}" ${type === 'email' ? 'inputmode="email" autocapitalize="none" spellcheck="false"' : ''} aria-describedby="err-${id}${guide ? ' password-guide' : ''}" required>${type === 'password' ? `<button class="eye" type="button" data-a="eye" aria-label="Show ${id === 'confirm' ? 'confirmation password' : 'password'}">${icon('eye', 16)}</button>` : ''}</div><div id="err-${id}" class="field-error" aria-live="polite"></div>${guide ? `<div id="password-guide" class="password-guide" hidden><div class="strength-bars" aria-hidden="true"><span></span><span></span><span></span></div><div class="strength-caption"><span>Estimated strength</span><span class="strength-label" role="status" aria-live="polite"></span></div><div class="tip">Use at least ${POLICY.min} characters. A longer, unique password is stronger.</div></div>` : ''}</div>`;
};

const legalMarkup = (consent: boolean) =>
  `<div class="legal">${consent
    ? 'By signing up, you agree to our <a href="/terms.html?from=authentication" data-a="terms">Terms</a> and acknowledge our <a href="/privacy.html?from=authentication" data-a="privacy">Privacy Policy</a>.'
    : '<a href="/terms.html?from=authentication" data-a="terms">Terms of Service</a> · <a href="/privacy.html?from=authentication" data-a="privacy">Privacy Policy</a>'}</div>`;

const countChars = (v: string) => Array.from(v).length;

function install() {
  const shell = document.getElementById('y5-shell');
  const root = document.getElementById('y5-app');
  if (!shell || !root) throw new Error('Authentication root unavailable.');

  const applyTheme = () => {
    const dark = resolveTheme(readThemePreference()) === 'dark';
    shell.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  };
  applyTheme();
  window.addEventListener('storage', e => { if (e.key === 'spenddesk_theme') applyTheme(); });

  const initialPageFromUrl = (): AuthPage => {
    const queryPage = new URLSearchParams(location.search).get('page')?.toLowerCase().trim();
    const hashPage = location.hash.replace(/^#/, '').toLowerCase().trim();
    const pathPage = /\/signup\/(?:index\.html)?$/.test(location.pathname) ? 'signup' : /\/login\/(?:index\.html)?$/.test(location.pathname) ? 'signin' : '';
    const candidate = queryPage || hashPage || pathPage;
    return candidate === 'signin' || candidate === 'signup' || candidate === 'recover' || candidate === 'reset' ? candidate : 'welcome';
  };

  let page: AuthPage = initialPageFromUrl();
  const live = isAuthStage();
  let recoveryAuthorized = false;
  let booting = live;
  const callbackUrl = new URL(location.href);
  const callbackParams = new URLSearchParams(callbackUrl.hash.slice(1));
  const returningFromAuth = live && (callbackUrl.searchParams.has('code') || callbackParams.has('access_token') || callbackUrl.searchParams.has('error') || callbackParams.has('error'));
  const setGoogleBusy = (label: string | null) => {
    const button = root.querySelector<HTMLButtonElement>('button[data-a="google"]');
    if (!button) return;
    button.disabled = !!label;
    button.setAttribute('aria-busy', String(!!label));
    button.innerHTML = label ? `<span class="sd-auth-spinner" aria-hidden="true"></span><span role="status">${label}</span>` : `${googleSvg} Continue with Google`;
  };
  const trail: AuthPage[] = [];
  let submitting = false;
  let lastNotice = '';

  const setNotice = (msg = '', kind: 'success' | 'info' | 'error' = 'info') => {
    const existing = document.querySelector<HTMLElement>('.sd109-toast');
    if (!msg) {
      clearSignatureToast();
      lastNotice = '';
      return;
    }
    // Forms retain their own V4 field-level feedback. Page-level outcomes use
    // the one shared app notification and never duplicate a local message.
    if (existing && lastNotice === msg) return;
    clearSignatureToast();
    lastNotice = msg;
    showSharedToast(shell, msg, kind === 'success', kind);
  };

  const estimateStrength = (v: string): 1 | 2 | 3 => {
    const n = countChars(v);
    const lower = v.toLowerCase();
    const unique = new Set(Array.from(lower)).size;
    const compact = lower.replace(/[^\p{L}\p{N}]/gu, '');
    const predictable =
      /^(?:password|passw0rd|qwerty|letmein|welcome|admin|iloveyou|123456|spenddesk|abc123)(?:[0-9!@#$%^&*_. -]*)$/i.test(v) ||
      /^(.*?)(?:\1){2,}$/u.test(v) ||
      /^(?:0123456789|1234567890|abcdefghijklmnopqrstuvwxyz|qwertyuiop)+$/i.test(compact);
    const personal = [root.querySelector<HTMLInputElement>('#f-name')?.value, root.querySelector<HTMLInputElement>('#f-email')?.value?.split('@')[0]]
      .filter((x): x is string => Boolean(x))
      .flatMap(x => x.toLowerCase().split(/[ ._-]+/))
      .filter(x => x.length >= 4);
    if (!v.trim() || n < 10 || n > POLICY.max || unique < 5 || predictable || personal.some(x => lower.includes(x))) return 1;
    const words = v.trim().split(/\s+/).filter(Boolean);
    const types = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].filter(re => re.test(v)).length;
    if (n >= POLICY.min && unique >= 10 && ((n >= 24 && words.length >= 4 && new Set(words.map(w => w.toLowerCase())).size >= 4) || (n >= 20 && types >= 3) || (n >= 32 && unique >= 15))) {
      return 3;
    }
    return 2;
  };

  const updateGuide = () => {
    const g = root.querySelector<HTMLElement>('#password-guide');
    const p = root.querySelector<HTMLInputElement>('#f-pass');
    if (!g || !p) return;
    const v = p.value;
    g.hidden = !v;
    if (!v) return;
    const score = estimateStrength(v);
    const level = ['weak', 'fair', 'strong'][score - 1];
    const label = ['Weak', 'Fair', 'Strong'][score - 1];
    g.dataset.level = level;
    g.querySelectorAll('.strength-bars span').forEach((el, j) => el.classList.toggle('active', j < score));
    const status = g.querySelector<HTMLElement>('.strength-label');
    if (status && status.textContent !== label) status.textContent = label;
  };

  const shake = (input: HTMLInputElement) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const f = input.closest<HTMLElement>('.field');
    if (!f) return;
    f.classList.remove('shake');
    void f.offsetWidth;
    f.classList.add('shake');
    f.addEventListener('animationend', () => f.classList.remove('shake'), { once: true });
  };

  const validateField = (input: HTMLInputElement): string => {
    const id = input.id.slice(2);
    const v = input.value;
    if (id === 'name') {
      if (!v.trim()) return 'Enter your full name.';
      if (countChars(v.trim()) > 120) return 'Use 120 characters or fewer.';
    }
    if (id === 'email') {
      const trimmed = v.trim();
      if (!trimmed) return 'Enter your email address.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmed) || countChars(trimmed) > 254) return 'Enter a valid email address.';
    }
    if (id === 'pass') {
      if (!v) return 'Enter your password.';
      if (page === 'signup' || page === 'reset') {
        if (!v.trim()) return 'Password cannot contain only whitespace.';
        if (countChars(v) < POLICY.min) return `Use at least ${POLICY.min} characters.`;
        if (countChars(v) > POLICY.max) return `Use ${POLICY.max} characters or fewer.`;
      }
    }
    if (id === 'confirm') {
      if (!v) return 'Confirm your password.';
      const pass = root.querySelector<HTMLInputElement>('#f-pass');
      if (pass && v !== pass.value) return 'Passwords do not match.';
    }
    return '';
  };

  const showError = (input: HTMLInputElement, msg: string, animate = false): boolean => {
    const wrap = input.closest<HTMLElement>('.fieldwrap');
    const err = wrap?.querySelector<HTMLElement>('.field-error');
    if (!wrap || !err) return true;
    wrap.classList.toggle('invalid', Boolean(msg));
    if (msg) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    const changed = err.dataset.message !== msg;
    if (changed) {
      err.dataset.message = msg;
      err.textContent = msg;
    }
    if (msg && animate && changed) shake(input);
    return !msg;
  };

  const render = (initialNotice = '') => {
    root.dataset.page = page;
    const heading = (t: string, s: string) => `<div class="heading"><h1>${t}</h1><p>${s}</p></div>`;
    const social = `<button type="button" class="google" data-a="google">${googleSvg} Continue with Google</button><div class="sep">or continue with email</div>`;
    let c = '';
    if (page === 'welcome') {
      c = heading('Welcome to SpendDesk', 'Your personal finance workspace.') +
        '<button type="button" class="primary" data-a="signin">Log in</button>' +
        '<button type="button" class="secondary" data-a="signup">Create account</button>' +
        legalMarkup(false);
    } else if (page === 'signin') {
      c = heading('Welcome back', 'Log in to your SpendDesk account.') +
        `<form novalidate>${social}${fieldMarkup(page, 'email', 'email', 'Email address', 'mail')}${fieldMarkup(page, 'pass', 'password', 'Password', 'lock')}<div class="forgot"><button class="link" type="button" data-a="recover">Forgot password?</button></div><button class="primary" type="submit">Log in</button></form>` +
        `<div class="switch">New to SpendDesk? <button type="button" class="link" data-a="signup">Create account</button></div>` +
        legalMarkup(false);
    } else if (page === 'signup') {
      c = heading('Create your account', 'Start managing your finances.') +
        `<form novalidate>${social}${fieldMarkup(page, 'name', 'text', 'Full name', 'user')}${fieldMarkup(page, 'email', 'email', 'Email address', 'mail')}${fieldMarkup(page, 'pass', 'password', 'Password', 'lock')}${fieldMarkup(page, 'confirm', 'password', 'Confirm password', 'lock')}<button class="primary" type="submit">Create account</button></form>` +
        `<div class="switch">Already have an account? <button type="button" class="link" data-a="signin">Log in</button></div>` +
        legalMarkup(true);
    } else if (page === 'recover') {
      c = heading('Reset password', 'Enter your registered email address.') +
        `<form novalidate>${fieldMarkup(page, 'email', 'email', 'Email address', 'mail')}<button class="primary" type="submit">Continue</button></form>` +
        legalMarkup(false);
    } else {
      c = heading('Create a new password', 'Choose a new password for your account.') +
        `<form novalidate>${fieldMarkup(page, 'pass', 'password', 'New password', 'lock')}${fieldMarkup(page, 'confirm', 'password', 'Confirm new password', 'lock')}<button class="primary" type="submit">Update password</button></form>` +
        legalMarkup(false);
    }

    root.innerHTML = `<header>${page === 'welcome' ? '' : `<button type="button" class="iconbtn back" data-a="back" aria-label="Back">${icon('back', 18)}</button>`}<div class="brand"><span class="mark">${icon('wallet', 19)}</span>Spend Desk</div><div class="spacer"></div><button type="button" class="iconbtn" data-a="help" aria-label="Help">${icon('help', 18)}</button></header><main><section class="visual"><div class="ambient"></div>${pulse()}${art(page)}</section><section class="panel">${c}</section></main><dialog class="dialog" aria-label="Account help"><div class="dialoghead">Account help<button type="button" class="iconbtn" data-a="close" aria-label="Close">${icon('close')}</button></div><p>Find help with your SpendDesk account.</p>${[['recover', 'Reset your password', 'lock'], ['trouble', 'Trouble logging in?', 'help'], ['terms', 'Terms of Service', 'doc'], ['privacy', 'Privacy Policy', 'doc']].map(a => `<button type="button" class="helpitem" data-a="${a[0]}">${icon(a[2])}${a[1]}${icon('arrow', 14)}</button>`).join('')}</dialog>`;
    updateGuide();
    if (initialNotice) setNotice(initialNotice);
  };

  const go = (next: AuthPage, mode: 'push' | 'replace' = 'push') => {
    if (next === page) return;
    clearSignatureToast(); lastNotice='';
    if (mode === 'push') trail.push(page);
    page = next;
    submitting = false;
    let url = new URL(location.href);
    const productionRoute = /\/spend-desk\/(?:login|signup)\//.test(location.pathname);
    if (productionRoute && (next === 'welcome' || next === 'signin' || next === 'signup')) {
      const root = new URL('/spend-desk/', location.origin);
      url = next === 'welcome' ? root : new URL(next === 'signin' ? 'login/' : 'signup/', root);
    } else {
      if (next === 'welcome') url.searchParams.delete('page');
      else url.searchParams.set('page', next);
    }
    url.hash = '';
    history[mode === 'push' ? 'pushState' : 'replaceState']({ page: next }, '', url);
    const motion=()=>render();
    const transition=(document as Document & {startViewTransition?:(update:()=>void)=>unknown}).startViewTransition;
    if(transition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)transition.call(document,motion);else motion();
  };

  window.addEventListener('popstate', () => {
    const next = initialPageFromUrl();
    if (next !== page) {
      page = next;
      submitting = false;
      render();
    }
  });

  root.addEventListener('click', e => {
    const target = e.target as HTMLElement;
    const b = target.closest<HTMLElement>('[data-a]');
    if (!b) return;
    e.preventDefault();
    if (live && (booting || submitting)) return;
    const a = b.dataset.a;
    const dialog = root.querySelector<HTMLDialogElement>('dialog');
    if (a === 'help') dialog?.showModal();
    else if (a === 'close') dialog?.close();
    else if (a === 'back') {
      if (trail.length > 0) {
        trail.pop();
        history.back();
      } else if (page !== 'welcome') {
        // A directly opened recovery/reset URL has no internal history entry.
        // Replace its route so Back never leaves a stale query page behind.
        go('welcome', 'replace');
      } else {
        location.href = live ? stageUrl('shell').href : new URL('./native-shell-preview.html',location.href).href;
      }
    } else if (a === 'trouble' && dialog) {
      const p = dialog.querySelector('p');
      if (p) p.textContent = 'Check your email and password, or use Google if it was your original sign-in method.';
    } else if (a === 'eye') {
      const i = b.parentElement?.querySelector<HTMLInputElement>('input');
      if (!i) return;
      const show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      b.innerHTML = icon(show ? 'off' : 'eye');
      b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    } else if (a === 'google') {
      if (!live) { setNotice('Google sign-in is unavailable in this local preview.', 'error'); return; }
      submitting = true;
      setGoogleBusy('Connecting to Google…');
      const failed = (error: unknown) => { submitting = false; setGoogleBusy(null); setNotice(stageError(error),'error'); };
      void Promise.resolve().then(() => stageClient().auth.signInWithOAuth({provider:'google',options:{redirectTo:stageAuthRedirect()}})).then(({error})=>{if(error) failed(error);}).catch(failed);
    } else if (a === 'terms') {
      if (dialog?.open) dialog.close();
      location.href = new URL('./terms.html?from=authentication'+(live?'&stage=auth'+(isDraftStage()?'&draft=1':''):''),location.href).href;
    } else if (a === 'privacy') {
      if (dialog?.open) dialog.close();
      location.href = new URL('./privacy.html?from=authentication'+(live?'&stage=auth'+(isDraftStage()?'&draft=1':''):''),location.href).href;
    } else if (a === 'signin' || a === 'signup' || a === 'recover' || a === 'reset') {
      if (dialog?.open) dialog.close();
      go(a);
    }
  });

  root.addEventListener('focusout', e => {
    const i = e.target as HTMLElement;
    if (!(i instanceof HTMLInputElement) || !i.closest('form')) return;
    const related = (e as FocusEvent).relatedTarget as HTMLElement | null;
    if (related?.closest('.field') === i.closest('.field')) return;
    i.dataset.touched = 'true';
    showError(i, validateField(i), true);
  });

  root.addEventListener('input', e => {
    const i = e.target as HTMLElement;
    if (!(i instanceof HTMLInputElement) || !i.closest('form')) return;
    setNotice();
    if (i.dataset.touched || i.getAttribute('aria-invalid') === 'true') showError(i, validateField(i));
    if (i.id === 'f-name' || i.id === 'f-email') updateGuide();
    if (i.id === 'f-pass') {
      updateGuide();
      const c = root.querySelector<HTMLInputElement>('#f-confirm');
      if (c && (c.dataset.touched || c.value || c.getAttribute('aria-invalid') === 'true')) {
        showError(c, validateField(c));
      }
    }
  });

  root.addEventListener('submit', async e => {
    e.preventDefault();
    if (submitting || booting) return;
    setNotice();
    const form = e.target as HTMLFormElement;
    const inputs = [...form.querySelectorAll<HTMLInputElement>('input')];
    let firstInvalid: HTMLInputElement | null = null;
    inputs.forEach(i => {
      i.dataset.touched = 'true';
      if (!showError(i, validateField(i))) {
        shake(i);
        if (!firstInvalid) firstInvalid = i;
      }
    });
    if (firstInvalid) {
      (firstInvalid as HTMLInputElement).focus();
      return;
    }

    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    submitting = true;
    if (submitBtn) submitBtn.disabled = true;
    if (live) {
      const field = (name:string) => form.querySelector<HTMLInputElement>('#f-'+name)?.value || '';
      const c = stageClient();
      try {
        if (page === 'signin') {
          const {error} = await c.auth.signInWithPassword({email:field('email').trim(),password:field('pass')});
          if(error) throw error;
          await enterStageShell();
        } else if (page === 'signup') {
          const {data,error} = await c.auth.signUp({email:field('email').trim(),password:field('pass'),options:{data:{full_name:field('name').trim()},emailRedirectTo:stageAuthRedirect()}});
          if(error) throw error;
          if(data.session) { const result=await c.auth.signOut({scope:'local'});if(result.error)throw result.error; }
          go('signin','replace');setNotice(data.session?'Account created. Sign in to continue.':'Check your email to confirm your account.','success');
        } else if (page === 'recover') {
          const {error}=await c.auth.resetPasswordForEmail(field('email').trim(),{redirectTo:stageAuthRedirect(true)});
          if(error)throw error;
          setNotice('If this account exists, a password reset link has been sent.','success');
        } else if (page === 'reset') {
          if(!recoveryAuthorized)throw new Error('Open the password recovery link first.');
          const {error}=await c.auth.updateUser({password:field('pass')});if(error)throw error;
          recoveryAuthorized=false;const result=await c.auth.signOut({scope:'local'});if(result.error)throw result.error;
          go('signin','replace');setNotice('Password updated. Sign in again.','success');
        }
      } catch(error) {setNotice(stageError(error),'error');}
      finally {submitting=false;if(submitBtn)submitBtn.disabled=false;}
      return;
    }
    window.setTimeout(() => {
      submitting = false;
      if (submitBtn) submitBtn.disabled = false;
      setNotice(page === 'recover'
        ? 'Password recovery is unavailable in this local preview.'
        : page === 'reset'
          ? 'Password reset is unavailable in this local preview.'
          : 'Sign-in is unavailable in this local preview.', 'error');
    }, 180);
  });

  const signedOutNotice = location.search.includes('signedout=1')
    ? 'You are signed out of this local preview. No live account state changed.'
    : '';
  if(signedOutNotice){const url=new URL(location.href);url.searchParams.delete('signedout');history.replaceState(history.state,'',url);}
  render(live ? '' : signedOutNotice);
  if (returningFromAuth && page !== 'reset') setGoogleBusy('Signing you in…');
  window.addEventListener('pageshow', event => {
    if (event.persisted) { submitting = false; setGoogleBusy(null); }
  });
  if (live) {
    const c=stageClient();
    const {data:{subscription}}=c.auth.onAuthStateChange((event)=>{
      if(event==='PASSWORD_RECOVERY') {recoveryAuthorized=true;queueMicrotask(()=>{go('reset','replace');});}
      if(event==='SIGNED_OUT') recoveryAuthorized=false;
    });
    void c.auth.getSession().then(async ({data,error})=>{
      booting=false;
      if(error){setGoogleBusy(null);setNotice(stageError(error),'error');return;}
      if(recoveryAuthorized){go('reset','replace');return;}
      if(page==='reset'){setNotice('Open your password recovery email in this browser.','info');return;}
      if(data.session) { setGoogleBusy('Signing you in…'); await enterStageShell(); return; }
      setGoogleBusy(null);
      if (returningFromAuth) setNotice('Sign-in was not completed. Please try again.','error');
    }).catch(error=>{booting=false;setGoogleBusy(null);setNotice(stageError(error),'error');});
    window.addEventListener('pagehide',()=>subscription.unsubscribe(),{once:true});
  }
  document.body.dataset.authenticationLive = 'true';
  root.dataset.runtimeReady = 'true';
  root.dataset.runtimeRenderer = 'native-authentication-y51';
}

try {
  install();
} catch (error) {
  console.error('Authentication initialization failed', error);
}
