import { useEffect, useRef } from 'react';

export function useDialog(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(close);
  useEffect(() => { callback.current = close; }, [close]);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href],button:enabled,input:enabled,select:enabled,textarea:enabled'
    )).filter(el => el.getClientRects().length > 0);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    controls()[0]?.focus({preventScroll:true});
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') callback.current();
      if (event.key !== 'Tab') return;
      const items = controls();
      const first = items[0], last = items[items.length-1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
    dialog.addEventListener('keydown', handleKey);
    return () => {
      dialog.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus({preventScroll:true});
    };
  }, [open]);
  return ref;
}
