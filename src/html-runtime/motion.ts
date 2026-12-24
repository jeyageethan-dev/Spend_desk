export const motion = { open: 'cubic-bezier(.22,1,.36,1)', close: 'cubic-bezier(.4,0,1,1)' };
export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const triggerHaptic = (ms = 8) => {
  if (!reducedMotion() && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
};
export const interpolateMoney = (from: number, to: number, progress: number) => progress >= 1 ? to : from + (to - from) * (1 - Math.pow(1 - Math.max(0, progress), 3));
/** Display-only values. Never read these numbers into the application engine. */
export class FinancialMotion {
  private values = new Map<string, { value: number; target: number; frame: number; node: HTMLElement }>();
  set(key: string, node: HTMLElement, target: number, format: (n: number) => string, duration = 350) {
    const old = this.values.get(key);
    if (old?.node === node && old.target === target) return;
    if (old) cancelAnimationFrame(old.frame);
    const current = { value: old?.value ?? target, target, frame: 0, node };
    this.values.set(key, current);
    node.dataset.authoritativeValue = String(target);
    node.setAttribute('aria-label', format(target));
    const from = current.value, start = performance.now();
    const tick = (now: number) => {
      if (this.values.get(key) !== current || !node.isConnected) return;
      const progress = reducedMotion() ? 1 : Math.min(1, (now - start) / duration);
      current.value = interpolateMoney(from, target, progress);
      node.textContent = format(current.value);
      if (progress < 1) current.frame = requestAnimationFrame(tick);
    };
    if (!old || old.value === target || reducedMotion()) { current.value = target; node.textContent = format(target); }
    else current.frame = requestAnimationFrame(tick);
  }
  dispose() { this.values.forEach(x => cancelAnimationFrame(x.frame)); this.values.clear(); }
}
export async function animate(node: HTMLElement, frames: Keyframe[], duration: number, easing = motion.open) {
  if (reducedMotion() || !node.isConnected) return;
  const animation = node.animate(frames, { duration, easing });
  await animation.finished.catch(() => undefined);
}
