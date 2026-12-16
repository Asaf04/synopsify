import { useEffect, useState } from 'react';

/** Transient message. `toast` = { id, text, kind } — a new id re-shows it. */
export default function Toast({ toast }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return undefined;
    setVisible(true);
    const h = setTimeout(() => setVisible(false), 2400);
    return () => clearTimeout(h);
  }, [toast]);
  return (
    <div className={`toast${visible ? ' show' : ''}${toast?.kind === 'error' ? ' toast-error' : ''}`}
         role="status" aria-live="polite" aria-atomic="true">
      {toast?.text}
    </div>
  );
}
