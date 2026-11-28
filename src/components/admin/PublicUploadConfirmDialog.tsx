import { createPortal } from 'react-dom';
import { Globe, AlertTriangle, X, Upload } from 'lucide-react';
import { formatFileSize } from '../../lib/fileUtils';

interface PublicUploadConfirmDialogProps {
  files: File[];
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function PublicUploadConfirmDialog({
  files,
  loading = false,
  onConfirm,
  onCancel,
}: PublicUploadConfirmDialogProps) {
  if (files.length === 0) return null;

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  const content = (
    <div
      className="modal-backdrop z-50"
      onClick={() => {
        if (!loading) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-upload-confirm-title"
    >
      <div
        className="macos-card w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:p-6 animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2.5 sm:gap-3 mb-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="p-2.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex-shrink-0">
              <Globe size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h3
                id="public-upload-confirm-title"
                className="font-semibold text-base text-surface-900 dark:text-surface-100 break-words"
              >
                Publish {files.length === 1 ? 'file' : `${files.length} files`} to Public Storage?
              </h3>
              <p className="mt-1 text-xs text-surface-500 dark:text-surface-400">
                Total size: {formatFileSize(totalBytes)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="macos-btn-ghost p-1.5 shrink-0 disabled:opacity-40"
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            Files uploaded here are publicly accessible and can be downloaded by anyone.
          </span>
        </div>

        <div className="max-h-40 overflow-y-auto mb-5 rounded-xl border border-[#DCE8E0] dark:border-white/10 bg-surface-50 dark:bg-surface-800/40 divide-y divide-surface-100 dark:divide-surface-800">
          {files.map((file, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 text-xs min-w-0"
            >
              <span className="font-medium text-surface-800 dark:text-surface-200 truncate min-w-0">
                {file.name}
              </span>
              <span className="text-surface-500 dark:text-surface-400 font-mono flex-shrink-0">
                {formatFileSize(file.size)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap-reverse sm:flex-nowrap items-center justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="macos-btn-secondary text-sm min-h-[42px] flex-1 sm:flex-initial"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="macos-btn-primary text-sm min-h-[42px] flex-1 sm:flex-initial gap-1.5"
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <Upload size={15} />
                <span>Publish Publicly</span>
              </>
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
