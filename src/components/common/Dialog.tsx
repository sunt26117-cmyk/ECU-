import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: DialogSize;
  dismissOnScrim?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  headerIcon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  headerClassName?: string;
  panelClassName?: string;
  containerClassName?: string;
  closeLabel?: string;
  closeText?: string;
  hideHeader?: boolean;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-[400px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
  xl: 'max-w-[960px]',
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Track nested dialogs so only the topmost dialog intercepts Escape & Tab
const openDialogStack: string[] = [];
let savedBodyOverflow: string | null = null;

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => {
      if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') {
        return false;
      }
      return el.tabIndex >= 0;
    }
  );
}

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  dismissOnScrim = true,
  initialFocusRef,
  headerIcon,
  headerExtra,
  headerClassName = '',
  panelClassName = '',
  containerClassName = 'items-center justify-center p-4',
  closeLabel = '关闭弹窗',
  closeText,
  hideHeader = false,
  children,
}: DialogProps) {
  const titleId = useId();
  const dialogKey = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    // Record previously focused element before opening
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Lock body scroll on first dialog in stack
    if (openDialogStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogStack.push(dialogKey);

    // Move initial focus inside dialog
    const rafId = requestAnimationFrame(() => {
      const target = initialFocusRef?.current;
      if (target && panelRef.current?.contains(target)) {
        target.focus();
        return;
      }
      if (panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panelRef.current.focus();
        }
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle keyboard events if this dialog is at the top of the stack
      if (openDialogStack[openDialogStack.length - 1] !== dialogKey) return;

      if (e.key === 'Escape') {
        // Ignore Escape while IME composition is active
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !panelRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown, true);

      const idx = openDialogStack.lastIndexOf(dialogKey);
      if (idx >= 0) openDialogStack.splice(idx, 1);

      if (openDialogStack.length === 0 && savedBodyOverflow !== null) {
        document.body.style.overflow = savedBodyOverflow;
        savedBodyOverflow = null;
      }

      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        requestAnimationFrame(() => {
          if (prev.isConnected) prev.focus();
        });
      }
    };
  }, [open, dialogKey, initialFocusRef]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-[var(--z-modal)] flex bg-black/50 ${containerClassName}`}
      onMouseDown={(e) => {
        if (dismissOnScrim && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[88vh] w-full ${SIZE_CLASSES[size]} flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-modal)] focus:outline-none ${panelClassName}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {hideHeader ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <div
            className={`shrink-0 border-b border-[var(--border-hairline)] px-5 py-3.5 ${headerClassName}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {headerIcon && <div className="mt-0.5 shrink-0">{headerIcon}</div>}
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="text-base font-semibold leading-snug text-[var(--text-primary)]"
                  >
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="inline-flex shrink-0 items-center gap-1 rounded-md p-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                {closeText && <span className="px-1">{closeText}</span>}
                <X className="h-4 w-4" />
              </button>
            </div>
            {headerExtra && <div className="mt-3">{headerExtra}</div>}
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
