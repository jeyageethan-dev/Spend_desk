import type { HtmlRuntimeState } from './contracts';

export type RuntimeListener = (state: Readonly<HtmlRuntimeState>) => void;

/** Small immutable store for a single MPA document. It owns no persistence and
 * accepts mutations only from controllers. */
export class HtmlRuntimeStore {
  private state: HtmlRuntimeState;
  private listeners = new Set<RuntimeListener>();

  constructor(initial: HtmlRuntimeState) {
    this.state = initial;
  }

  getState(): Readonly<HtmlRuntimeState> {
    return this.state;
  }

  update(update: (current: Readonly<HtmlRuntimeState>) => HtmlRuntimeState): void {
    this.state = update(this.state);
    this.listeners.forEach((listener) => listener(this.state));
  }

  subscribe(listener: RuntimeListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.listeners.clear();
  }
}
