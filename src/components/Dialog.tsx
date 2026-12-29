import { useLayoutEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Dialog({
  title,
  children,
  onClose,
  wide,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement;
    const fallback = opener?.getAttribute('data-dialog-return');
    node.showModal();
    node.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true });
    return () => {
      node.close();
      // A completed check-in removes its own launch button.
      if (fallback) {
        queueMicrotask(() => {
          if (!opener?.isConnected && document.activeElement === document.body) {
            document.getElementById(fallback)?.focus({ preventScroll: true });
          }
        });
      }
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={wide ? 'modal modal--wide' : 'modal'}
      aria-labelledby={heading}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="modal__head">
        <h2 id={heading}>{title}</h2>
        <button className="icon-button" aria-label="Close" disabled={busy} onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
