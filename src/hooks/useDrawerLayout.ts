import { useLayoutEffect, useRef, useState } from 'react';

const WIDE_VIEW = '(min-width: 1600px)';
export const DRAWER_WIDTH = { min: 400, max: 680, initial: 460 };
const WIDTH_KEY = 'ecu_workbench_drawer_width';

export function clampWidth(px: number) {
  return Math.min(DRAWER_WIDTH.max, Math.max(DRAWER_WIDTH.min, Math.round(px)));
}

function readWidth() {
  try {
    const stored = Number(localStorage.getItem(WIDTH_KEY));
    if (Number.isFinite(stored) && stored > 0) return clampWidth(stored);
  } catch { /* Local storage may be disabled for file URLs. */ }
  return DRAWER_WIDTH.initial;
}

export function useDrawerLayout(itemId: string | null) {
  const open = !!itemId;
  const shell = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_VIEW).matches);
  const [expanded, setExpanded] = useState(false);
  const [width, setWidth] = useState(readWidth);
  const overlay = open && (!wide || expanded);

  useLayoutEffect(() => {
    const media = window.matchMedia(WIDE_VIEW);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const active = document.activeElement;
    if (open) {
      if (active instanceof HTMLElement && background.current?.contains(active)) {
        opener.current = active;
      }
    } else {
      setExpanded(false);
      if (opener.current?.isConnected && active === document.body) {
        opener.current.focus({ preventScroll: true });
      }
      opener.current = null;
    }
  }, [open, itemId]);

  useLayoutEffect(() => {
    const content = background.current!;
    if (overlay) content.inert = true;
    if (open && !document.querySelector('[aria-modal="true"]:not(#work-item-drawer)') &&
        (document.activeElement === document.body || content.contains(document.activeElement))) {
      panel.current?.focus({ preventScroll: true });
    }
    return () => { content.inert = false; };
  }, [open, overlay, itemId]);

  // Closing or maximizing during a pointer drag can unmount the separator before pointerup.
  useLayoutEffect(() => {
    shell.current?.style.setProperty('--detail-width', width + 'px');
  }, [width, open, expanded]);

  // During pointer capture change only the shared CSS width, avoiding page renders per pixel.
  function resize(px: number, commit: boolean) {
    const next = clampWidth(px);
    shell.current?.style.setProperty('--detail-width', next + 'px');
    if (commit) {
      setWidth(next);
      try {
        localStorage.setItem(WIDTH_KEY, String(next));
      } catch { /* Keep the session width even if persistence is unavailable. */ }
    }
  }

  return {
    shell, background, panel, width, resize, expanded, overlay,
    push: open && !overlay,
    toggleExpanded: () => setExpanded(value => !value),
  };
}

export type DrawerLayout = ReturnType<typeof useDrawerLayout>;
