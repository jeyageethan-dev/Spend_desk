/**
 * LOCAL DEVELOPMENT-ONLY visual harness for Task 9B. It uses synthetic data
 * and presentation primitives only; it is not imported by the application.
 */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Bell, Check, CreditCard, Search, X } from 'lucide-react';
import './index.css';
import { DsAmount, DsButton, DsField, DsIconButton, DsSegmentedControl, DsStatus, DsSurface } from './design-system/components';
import { applyThemePreference, installSystemThemeListener, readThemePreference } from './design-system/theme';
import type { ThemePreference } from './design-system/tokens';

const previewStyle: React.CSSProperties = { minHeight: '100vh', background: 'var(--sd-bg)', color: 'var(--sd-text)', fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif', padding: 'clamp(16px, 4vw, 52px)' };

function Preview() {
  const [preference, setPreference] = useState<ThemePreference>(readThemePreference);
  const [period, setPeriod] = useState('Month');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(false);

  useEffect(() => installSystemThemeListener(() => setPreference(readThemePreference)), []);
  const changeTheme = (value: ThemePreference) => { applyThemePreference(value); setPreference(value); };

  if (import.meta.env.PROD) {
    return <main style={previewStyle}><p>This local design-system preview is unavailable in production builds.</p></main>;
  }

  return <main style={previewStyle}>
    <div style={{ maxWidth: 980, margin: '0 auto', display: 'grid', gap: 22 }}>
      <header style={{ display: 'flex', gap: 16, justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div><p style={{ margin: 0, color: 'var(--sd-accent)', fontSize: 12, fontWeight: 750, letterSpacing: '.08em' }}>LOCAL-ONLY · TASK 9B</p><h1 style={{ margin: '6px 0 0', fontSize: 'clamp(24px, 4vw, 34px)', letterSpacing: '-.035em' }}>Shared design system</h1><p style={{ color: 'var(--sd-muted)', margin: '7px 0 0', fontSize: 14 }}>Synthetic component states; no workspace, account, or external service is used.</p></div>
        <div className="ds-segmented" role="group" aria-label="Appearance preference">
          {(['light', 'dark', 'system'] as const).map(value => <button key={value} aria-pressed={preference === value} onClick={() => changeTheme(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 16 }}>
        <DsSurface style={{ padding: 18 }}><DsStatus>Synced securely</DsStatus><h2 style={{ fontSize: 16, margin: '14px 0 4px' }}>Financial amount</h2><p style={{ color: 'var(--sd-muted)', fontSize: 13, margin: 0 }}>Tabular figures preserve readability.</p><div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}><DsAmount value="Rs 24,500" tone="income" /><DsAmount value="− Rs 1,200" tone="expense" /></div></DsSurface>
        <DsSurface style={{ padding: 18 }}><h2 style={{ fontSize: 16, margin: '0 0 14px' }}>Controls</h2><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}><DsButton onClick={() => { setLoading(true); window.setTimeout(() => setLoading(false), 1000); }} loading={loading}>{loading ? 'Saving' : 'Save changes'}</DsButton><DsButton tone="secondary">Cancel</DsButton><DsButton tone="destructive">Delete</DsButton><DsIconButton aria-label="Search"><Search size={17} /></DsIconButton></div><div style={{ marginTop: 18 }}><DsSegmentedControl value={period} onChange={setPeriod} options={['Week', 'Month', 'Year']} /></div></DsSurface>
        <DsSurface style={{ padding: 18 }}><h2 style={{ fontSize: 16, margin: '0 0 14px' }}>Form and feedback</h2><div style={{ display: 'grid', gap: 13 }}><DsField label="Amount" placeholder="Enter amount" error="A valid amount is required" /><DsField label="Notes" placeholder="Optional note" /><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><DsStatus tone="warning">Needs review</DsStatus><DsButton tone="secondary" onClick={() => setNotice(!notice)}>{notice ? <><Check size={15} />Shown</> : <><Bell size={15} />Show notice</>}</DsButton></div></div></DsSurface>
      </div>

      <DsSurface style={{ padding: 18, overflow: 'hidden' }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><div><h2 style={{ fontSize: 16, margin: 0 }}>Sheet and dialog motion</h2><p style={{ color: 'var(--sd-muted)', fontSize: 13, margin: '5px 0 0' }}>400 ms sheet entrance; reduced motion is respected.</p></div><CreditCard color="var(--sd-accent)" /></div><div className="ds-preview-sheet" aria-live="polite"><div className="ds-preview-handle" /><strong>Payment method</strong><p>Cash is selected for this synthetic preview.</p><DsButton tone="secondary" onClick={() => setNotice(false)}>Close</DsButton></div></DsSurface>
      {notice && <div className="ds-preview-notice" role="status"><Check size={17} /> Shared feedback state shown locally.<button aria-label="Dismiss notice" onClick={() => setNotice(false)}><X size={16} /></button></div>}
    </div>
  </main>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Preview /></React.StrictMode>);
