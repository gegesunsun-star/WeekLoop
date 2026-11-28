import { useUI } from '../store/ui';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);

  return (
    <>
      {toasts.map((t) => (
        <div key={t.id} className="toast in">
          <span className="toast-msg">{t.message}</span>
          {t.actionLabel && (
            <button
              className="toast-btn"
              onClick={() => {
                t.action?.();
                dismiss(t.id);
              }}
            >
              {t.actionLabel}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
