import { designTokens } from './tokens';

export const motionTokens = {
  sheet: { initial: { y: '100%', opacity: 1 }, animate: { y: 0, opacity: 1 }, exit: { y: '100%', opacity: 1 }, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
  dialog: { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 8 }, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
  timing: designTokens.motion,
} as const;
