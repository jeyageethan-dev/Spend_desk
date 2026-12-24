import { useEffect } from 'react';

type ScrollLockSnapshot = {
  scrollY: number;
  htmlOverflow: string;
  bodyOverflow: string;
  bodyPosition: string;
  bodyTop: string;
  bodyWidth: string;
};

let activeLocks = 0;
let snapshot: ScrollLockSnapshot | null = null;

const acquireScrollLock = () => {
  const html = document.documentElement;
  const body = document.body;

  if (activeLocks === 0) {
    snapshot = {
      scrollY: window.scrollY,
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
    };

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${snapshot.scrollY}px`;
    body.style.width = '100%';
  }

  activeLocks += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks !== 0 || !snapshot) return;

    const previous = snapshot;
    snapshot = null;
    html.style.overflow = previous.htmlOverflow;
    body.style.overflow = previous.bodyOverflow;
    body.style.position = previous.bodyPosition;
    body.style.top = previous.bodyTop;
    body.style.width = previous.bodyWidth;
    window.scrollTo(0, previous.scrollY);
  };
};

/**
 * Prevents the document behind a dialog from moving, including Safari's
 * rubber-band scroll. The original scroll position is restored exactly once
 * when the last mounted dialog closes.
 */
export const useModalScrollLock = (isOpen: boolean) => {
  useEffect(() => {
    if (!isOpen) return;
    return acquireScrollLock();
  }, [isOpen]);
};
