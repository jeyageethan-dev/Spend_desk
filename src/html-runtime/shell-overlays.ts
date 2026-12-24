/** Coordinates persistent chrome with source-owned modal layers. No DOM
 * reparenting: source runtimes rely on delegation and query their own app. */
const modalSelector = [
  '.sd-b2-add-layer.open',
  '#sd5 .overlay', '#sd5 .sd5-sheet-overlay', '#sd5 .sd5-photo-overlay',
  '#sd5 .sd5-calendar-layer', '#sd5 .sd5-delete-confirm',
  '#m15 .veil', '#m15 .modal',
  '#a8 .overlay', '#final6 .overlay', '#final6 .caloverlay',
  '#sdc1 .overlay', '#sc1 .overlay',
  '.sd-records-calendar-layer:not(.sd-records-calendar-dropdown-layer)',
  '.sd-native-confirm',
].join(',');

function isVisible(node: HTMLElement): boolean {
  const style = getComputedStyle(node);
  // Opacity is deliberately ignored: opening/closing animations can reach
  // zero while their layer is still present and owns the interaction.
  return !node.hidden && style.display !== 'none' && style.visibility !== 'hidden'
    && node.getClientRects().length > 0;
}

export function createShellOverlaySynchronizer(shell: HTMLElement, activeRoot: () => HTMLElement) {
  let marked = new Set<HTMLElement>();
  let background = new Set<HTMLElement>();
  let promoted: HTMLElement[] = [];
  let fallbackStack: HTMLElement[] = [];
  const sameStack = (a: HTMLElement[], b: HTMLElement[]) => a.length === b.length && a.every((node, i) => node === b[i]);
  const supportsTopLayer = typeof HTMLElement.prototype.showPopover === 'function';
  const unpromote = (node: HTMLElement) => {
    if (node.hasAttribute('popover')) { try { if (node.matches(':popover-open')) node.hidePopover(); } catch { /* detached or unsupported during source commit */ } }
    node.removeAttribute('popover'); node.removeAttribute('data-ns-toplayer');
  };
  return function synchronize(): void {
    const root = activeRoot();
    const doc = root.ownerDocument.documentElement;
    const setClass=(name:string,on:boolean)=>{if(doc.classList.contains(name)!==on)doc.classList.toggle(name,on);};
    // A browser can close a manual popover when its source DOM is moved or
    // replaced. Clear our stale attribute before testing source visibility:
    // the UA stylesheet hides closed popovers even if the source is open.
    for (const node of promoted) {
      if (!node.isConnected || !root.contains(node) || !node.matches(':popover-open')) unpromote(node);
    }
    const layers = [...root.querySelectorAll<HTMLElement>(modalSelector)].filter(node => {
      if (node.matches('#m15 .veil')) return Boolean(node.closest('.app.open'));
      return isVisible(node);
    });
    // An open Records sheet starts its veil transition from visibility:hidden.
    // Check the explicit source state too, so chrome cannot flash on entry.
    const recordsVeil = root.querySelector<HTMLElement>('#m15 .app.open > .veil');
    if (recordsVeil && !layers.includes(recordsVeil)) layers.unshift(recordsVeil);
    const dropdowns = [...root.querySelectorAll<HTMLElement>('.sd-records-calendar-dropdown-layer')].filter(isVisible);
    const dropdown = dropdowns.length > 0;
    // Use native top-layer painting, including ::backdrop, instead of raising
    // a route's opaque/contained stacking context above the persistent chrome.
    // Manual popovers preserve the original DOM and delegated event handlers.
    if (supportsTopLayer) {
      const desired: Array<{ node: HTMLElement; kind: string }> = [];
      for (const layer of layers) {
        // The Add action menu keeps its approved lightweight S2 treatment.
        const add = layer.matches('.sd-b2-add-layer');
        desired.push({node: layer, kind: add ? 'add' : 'backdrop'});
        // Records and Lending render their veil and sheet as siblings.
        if (layer.matches('#m15 .veil, #final6 .overlay, #final6 .caloverlay')) {
          const sibling = layer.nextElementSibling as HTMLElement | null;
          if (sibling?.matches('.sheet,.caldialog') && (isVisible(sibling) || layer.matches('#m15 .veil'))) desired.push({node:sibling,kind:'foreground'});
        }
      }
      for (const node of dropdowns) desired.push({node, kind:'dropdown'});
      const nodes = desired.map(item => item.node);
      // If a source layer remains present but the browser closed it, the
      // element identity alone is not proof that it is still in the top layer.
      // Promote the changed suffix; if any promotion fails, use the existing
      // CSS fallback for the entire stack (never leave a half-promoted modal).
      const failedBefore = nodes.length > 0 && sameStack(nodes, fallbackStack);
      if (!failedBefore && (!sameStack(nodes, promoted) || nodes.some(node => !node.matches(':popover-open')))) {
        let keep = 0;
        while (keep < nodes.length && keep < promoted.length && nodes[keep] === promoted[keep] && nodes[keep].matches(':popover-open')) keep++;
        for (const node of promoted.slice(keep).reverse()) unpromote(node);
        let succeeded = true;
        for (const {node,kind} of desired.slice(keep)) {
          node.setAttribute('data-ns-toplayer',kind); node.setAttribute('popover','manual');
          try { node.showPopover(); if (!node.matches(':popover-open')) succeeded = false; }
          catch { succeeded = false; }
          if (!succeeded) break;
        }
        if (!succeeded) {
          for (const node of nodes.slice().reverse()) unpromote(node);
          promoted = [];
          fallbackStack = nodes;
        } else {
          promoted = nodes;
          fallbackStack = [];
          const top = nodes.at(-1);
          if (top && !top.contains(root.ownerDocument.activeElement)) {
            const focus = top.querySelector<HTMLElement>('button:not([disabled]),input:not([disabled]):not([type=hidden]),[tabindex="0"]');
            if (focus && !top.classList.contains('sd-records-calendar-dropdown-layer')) focus.focus({preventScroll:true});
          }
        }
      }
      if (!nodes.length) fallbackStack = [];
      setClass('sd-shell-native-toplayer', nodes.length > 0 && sameStack(nodes, promoted) && nodes.every(node => node.matches(':popover-open')));
    }
    const nextBackground = new Set<HTMLElement>();
    if (layers.length) {
      root.querySelectorAll<HTMLElement>('.app > .main').forEach(main => {
        if (!layers.some(layer => main.contains(layer))) nextBackground.add(main);
        // If an overlay is owned by content, keep its ancestors unfiltered;
        // the original backdrop will blur that content instead.
      });
    }
    const nextMarked = new Set(layers);
    for (const node of marked) if (!nextMarked.has(node)) node.removeAttribute('data-ns-modal-backdrop');
    for (const node of background) if (!nextBackground.has(node)) node.removeAttribute('data-ns-modal-background');
    for (const node of nextBackground) if (!background.has(node)) node.setAttribute('data-ns-modal-background', '');
    layers.forEach((layer, index) => {
      const mode = index === 0 && nextBackground.size > 0 ? 'base' : 'nested';
      if (layer.getAttribute('data-ns-modal-backdrop') !== mode) layer.setAttribute('data-ns-modal-backdrop', mode);
    });
    marked = nextMarked;
    background = nextBackground;
    setClass('sd-shell-overlay-active', layers.length > 0 || dropdown);
    setClass('sd-shell-modal-active', layers.length > 0);
    // Inert blocks keyboard focus as well as clicks, without hiding or moving
    // persistent components. The source backdrop remains the dismissal target.
    const modalOpen = layers.length > 0;
    if (shell.inert !== modalOpen) shell.inert = modalOpen;
    // A source form can be replaced synchronously while its close animation is
    // committing. In that frame the observer may see no layer, but the old
    // route content can still carry the previous inert attribute. Clear only
    // the route scroll containers when the modal stack is definitely empty;
    // this makes edit-save reliable without touching source-owned modal state.
    if (!modalOpen && !dropdown) {
      root.querySelectorAll<HTMLElement>('.app > .main .content, .app > .main .workspace').forEach(node => {
        if (node.inert) node.inert = false;
        node.removeAttribute('inert');
      });
    }
  };
}
