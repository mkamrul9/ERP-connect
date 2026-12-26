'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
export default function Dialog({ title, onClose, children, className = '', hideClose = false }: { title: string; onClose: () => void; children: ReactNode; className?: string; hideClose?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Touch keyboards should not cover the form before the person has seen it.
    if (matchMedia('(pointer: fine)').matches) dialog?.querySelector<HTMLElement>('input:not([type=radio]):not([type=checkbox]), textarea, select')?.focus();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} className={`workspace-dialog ${className}`} onCancel={event => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    onClose();
  }} onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}><div className="dialog-body"><div className="dialog-heading"><h2 id={titleId}>{title}</h2>{!hideClose && <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>}</div>{children}</div></dialog>;
}
