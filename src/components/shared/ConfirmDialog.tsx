import { AlertTriangle, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  details?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'default';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  const confirmButtonClass =
    variant === 'danger'
      ? 'macos-btn-danger'
      : variant === 'warning'
      ? 'macos-btn bg-amber-500 text-white hover:bg-amber-600'
      : 'macos-btn-primary';

  const content = (
    <div
      className="modal-backdrop z-50"
      onClick={() => {
        if (!loading) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div
        className="macos-card w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:p-6 animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {variant !== 'default' && (
              <div
                className={`p-2 rounded-full flex-shrink-0 ${
                  variant === 'danger'
                    ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                    : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'
                }`}
              >
                <AlertTriangle size={20} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 id="confirm-title" className="font-semibold text-surface-900 dark:text-surface-100 break-words [overflow-wrap:anywhere]">
                {title}
              </h3>
              <p className="mt-1 text-sm text-surface-500 dark:text-surface-400 leading-relaxed break-words [overflow-wrap:anywhere]">
                {message}
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            disabled={loading}
            className="macos-btn-ghost p-2 shrink-0 disabled:opacity-40"
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        {details && <div className="mb-4">{details}</div>}

        <div className="flex flex-wrap-reverse sm:flex-nowrap items-center justify-end gap-2.5 sm:gap-3 mt-5 sm:mt-6">
          <button
            onClick={onCancel}
            className="macos-btn-secondary min-h-[42px] flex-1 sm:flex-initial"
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`${confirmButtonClass} min-h-[42px] flex-1 sm:flex-initial`}
            disabled={loading}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
}
