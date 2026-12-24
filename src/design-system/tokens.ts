export const designTokens = {
  color: {
    light: { background: '#f0f2f5', surface: '#ffffff', text: '#1d2939', muted: '#596574', border: '#dde2e8', accent: '#356c58', accentSoft: '#edf3ef', success: '#356c58', error: '#b33e3e', warning: '#80591d', info: '#466d8e' },
    dark: { background: '#101315', surface: '#1b2023', text: '#f0f5f2', muted: '#a0aca6', border: '#363e3a', accent: '#98d5b4', accentSoft: '#263a30', success: '#98d5b4', error: '#ff9c9c', warning: '#edc98c', info: '#a8cce6' },
  },
  font: { sans: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', numeric: 'Manrope, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  type: {
    caption: { size: '12px', lineHeight: '16px', weight: 600, tracking: '0.01em' },
    body: { size: '14px', lineHeight: '20px', weight: 500, tracking: '0em' },
    label: { size: '13px', lineHeight: '18px', weight: 650, tracking: '0em' },
    heading: { size: '18px', lineHeight: '24px', weight: 750, tracking: '-0.02em' },
    metric: { size: '18px', lineHeight: '24px', weight: 750, tracking: '-0.02em' },
  },
  space: { 1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '20px', 6: '24px', 8: '32px' },
  radius: { control: '8px', card: '12px', sheet: '18px' },
  shadow: { surface: '0 8px 20px rgba(25, 35, 31, .06)', overlay: '0 14px 32px rgba(0, 0, 0, .18)' },
  icon: { small: '16px', control: '18px', navigation: '20px', stroke: 1.8 },
  layout: { mobile: '390px', tablet: '750px', desktop: '1440px', safeInset: 'env(safe-area-inset-bottom)' },
  overlay: { backdrop: 'rgba(15, 23, 42, .18)', blur: '5px', zIndex: 80 },
  zIndex: { dropdown: 40, overlay: 80, notification: 100 },
  motion: { sheetEnter: '400ms cubic-bezier(.22,1,.36,1)', drawerEnter: '440ms cubic-bezier(.22,1,.36,1)', exit: '240ms ease', dialogEnter: '280ms cubic-bezier(.22,1,.36,1)', forward: '280ms cubic-bezier(.22,1,.36,1)', reverse: '250ms cubic-bezier(.4,0,.6,1)', feedback: '3200ms' },
} as const;

export type ThemePreference = 'light' | 'dark' | 'system';
