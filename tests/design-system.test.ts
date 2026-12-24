import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the design system defines semantic light and dark tokens with a visible focus treatment', () => {
  const css = source('../src/index.css');

  assert.match(css, /--sd-bg:/);
  assert.match(css, /--sd-success:/);
  assert.match(css, /--sd-error:/);
  assert.match(css, /--sd-accent:/);
  assert.match(css, /:root\.dark/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
});

test('appearance follows a persisted or system setting and remains user-switchable', () => {
  const main = source('../src/main.tsx');
  const toggle = source('../src/components/ThemeToggle.tsx');
  const theme = source('../src/design-system/theme.ts');

  assert.match(main, /applyThemePreference\(readThemePreference\(\), false\)/);
  assert.match(theme, /spenddesk_theme/);
  assert.match(theme, /prefers-color-scheme: dark/);
  assert.match(theme, /installSystemThemeListener/);
  assert.match(toggle, /applyThemePreference\(nextTheme\)/);
  assert.match(toggle, /theme === 'light' \? 'dark'/);
});

test('the isolated Task 9B showcase only renders interactive preview content in development', () => {
  const preview = source('../src/designSystemPreview.tsx');
  const page = source('../design-system-preview.html');
  assert.match(preview, /import\.meta\.env\.PROD/);
  assert.match(preview, /Synthetic component states/);
  assert.match(page, /designSystemPreview\.tsx/);
});

test('password and email inputs retain visible labels and touch-safe password toggles', () => {
  const auth = source('../src/components/SignInScreen.tsx');

  assert.match(auth, /htmlFor="auth-email"/);
  assert.match(auth, /htmlFor="auth-password"/);
  assert.match(auth, /id="auth-email"/);
  assert.match(auth, /id="auth-password"/);
  assert.match(auth, /flex h-11 w-11 -translate-y-1\/2/);
});

test('high-frequency dialogs use the shared keyboard focus contract', () => {
  const hook = source('../src/hooks/useDialogA11y.ts');
  const confirm = source('../src/components/ConfirmModal.tsx');
  const transaction = source('../src/components/TransactionModal.tsx');
  const lending = source('../src/components/LendBorrowView.tsx');
  const carryForward = source('../src/components/DailyCarryForwardModal.tsx');
  const outOfWallet = source('../src/components/OutOfWalletModal.tsx');
  const smsParser = source('../src/components/SmsParserModal.tsx');

  assert.match(hook, /event\.key === 'Escape'/);
  assert.match(hook, /event\.key !== 'Tab'/);
  assert.match(hook, /returnFocusRef\.current\?\.focus/);
  assert.match(confirm, /useDialogA11y\(isOpen, dialogRef, onCancel, cancelRef\)/);
  assert.match(transaction, /useDialogA11y\(isOpen, overlayRef, handleClose, amountInputRef\)/);
  assert.match(lending, /useDialogA11y\(isModalOpen, dialogRef, handleCloseModal, amountInputRef\)/);
  assert.match(carryForward, /useDialogA11y\(Boolean\(offer\), dialogRef, onDismiss, closeButtonRef\)/);
  assert.match(outOfWallet, /useDialogA11y\(isOpen, dialogRef, onDismiss, closeButtonRef\)/);
  assert.match(smsParser, /useDialogA11y\(isOpen, dialogRef, onClose, closeButtonRef\)/);
});

test('nested edit dialogs release the shared page scroll lock after save', () => {
  const hook = source('../src/hooks/useModalScrollLock.ts');
  const transaction = source('../src/components/TransactionModal.tsx');
  const sheetSetup = source('../src/components/SheetSetupModal.tsx');

  assert.match(hook, /let activeLocks = 0/);
  assert.match(hook, /activeLocks \+= 1/);
  assert.match(hook, /activeLocks = Math\.max\(0, activeLocks - 1\)/);
  assert.match(hook, /if \(activeLocks !== 0 \|\| !snapshot\) return/);
  assert.match(hook, /body\.style\.position = previous\.bodyPosition/);
  assert.match(transaction, /useModalScrollLock\(isOpen\)/);
  assert.doesNotMatch(transaction, /document\.body\.style\.position = 'fixed'/);
  assert.match(sheetSetup, /useModalScrollLock\(Boolean\(phase\)\)/);
});

test('the synthetic demo is explicitly development-only and opt-in', () => {
  const demo = source('../src/lib/localDemo.ts');
  const app = source('../src/App.tsx');

  assert.match(demo, /import\.meta\.env\.DEV/);
  assert.match(demo, /get\('demo'\) === '1'/);
  assert.match(demo, /unavailable in production builds/);
  assert.match(app, /isLocalDemoAvailable\(\)/);
});
