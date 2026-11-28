import { useEffect } from 'react';
import { useUI } from '../store/ui';
import { Icon } from './Icons';

export function Modal() {
  const modal = useUI((s) => s.modal);
  const closeModal = useUI((s) => s.closeModal);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        modal.onCancel?.();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, closeModal]);

  if (!modal) return null;

  const confirm = async () => {
    const keep = modal.onConfirm ? await modal.onConfirm() : undefined;
    if (keep !== false) closeModal();
  };
  const cancel = () => {
    modal.onCancel?.();
    closeModal();
  };

  return (
    <>
      <div className="overlay" style={{ zIndex: 99 }} onClick={cancel} />
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{modal.title}</h3>
          <button className="icon-btn small" onClick={cancel} aria-label="关闭">
            <Icon name="x" size={15} />
          </button>
        </div>
        <div className="modal-body">{modal.body}</div>
        {(modal.confirmLabel || modal.cancelLabel) && (
          <div className="modal-foot">
            {modal.cancelLabel && (
              <button className="btn ghost" onClick={cancel}>
                {modal.cancelLabel}
              </button>
            )}
            {modal.confirmLabel && (
              <button className={`btn ${modal.danger ? 'danger' : 'primary'}`} onClick={confirm}>
                {modal.confirmLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
