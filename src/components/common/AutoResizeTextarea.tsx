import React, {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

export interface AutoResizeTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Maximum auto-expanded height in px before internal vertical scroll kicks in (0 = unlimited). Defaults to 360. */
  maxHeight?: number;
}

/**
 * Textarea that automatically grows and shrinks vertically to match its content.
 * Handles value updates, user input, font metrics, border-box sizing, and container width reflows.
 */
export const AutoResizeTextarea = forwardRef<
  HTMLTextAreaElement,
  AutoResizeTextareaProps
>(function AutoResizeTextarea(
  { maxHeight = 360, className = '', onInput, rows = 1, value, defaultValue, ...rest },
  forwardedRef
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  const adjustHeight = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;

    el.style.height = 'auto';
    const cs = window.getComputedStyle(el);
    const borderY =
      cs.boxSizing === 'border-box'
        ? (parseFloat(cs.borderTopWidth) || 0) +
          (parseFloat(cs.borderBottomWidth) || 0)
        : 0;
    const needed = Math.ceil(el.scrollHeight + borderY);

    if (maxHeight > 0 && needed > maxHeight) {
      el.style.height = `${maxHeight}px`;
      el.style.overflowY = 'auto';
    } else {
      el.style.height = `${needed}px`;
      el.style.overflowY = 'hidden';
    }
  }, [maxHeight]);

  useLayoutEffect(() => {
    adjustHeight();
  }, [adjustHeight, value, defaultValue, rows, className]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!innerRef.current) return;
      const w = innerRef.current.clientWidth;
      if (w !== lastWidth) {
        lastWidth = w;
        adjustHeight();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [adjustHeight]);

  const handleInput: NonNullable<
    React.TextareaHTMLAttributes<HTMLTextAreaElement>['onInput']
  > = (e) => {
    adjustHeight();
    onInput?.(e);
  };

  return (
    <textarea
      ref={setRefs}
      rows={rows}
      value={value}
      defaultValue={defaultValue}
      onInput={handleInput}
      className={`resize-none overflow-hidden ${className}`.trim()}
      {...rest}
    />
  );
});
