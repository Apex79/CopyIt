import { useState, useCallback } from 'react';
import { AlertCircle, X, ChevronUp, ChevronDown, Check, Copy } from 'lucide-react';
import { formatFileSize } from '../../lib/fileUtils';
import type { UploadErrorDetails } from '../../types';

interface UploadDiagnosticsPanelProps {
  details: UploadErrorDetails;
  onDismiss: () => void;
  onCopied?: (ok: boolean) => void;
}

export function UploadDiagnosticsPanel({
  details,
  onDismiss,
  onCopied,
}: UploadDiagnosticsPanelProps) {
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [copiedError, setCopiedError] = useState(false);

  const handleCopyErrorDetails = useCallback(() => {
    const report = [
      'CopyIt Storage Upload Diagnostic Report',
      '---------------------------------------',
      `File Name: ${details.fileName}`,
      `File Size: ${details.fileSize} bytes (${formatFileSize(details.fileSize)})`,
      `File MIME: ${details.fileType}`,
      `File Extension: .${details.fileExtension}`,
      `Last Modified: ${new Date(details.lastModified).toISOString()}`,
      `Failure Stage: ${details.stage}`,
      `Error Name: ${details.errorName || 'None'}`,
      `Error Message: ${details.errorMessage}`,
      `Status Code: ${details.statusCode ?? 'N/A'}`,
      `HTTP Status: ${details.httpStatus ?? 'N/A'}`,
      `Timestamp: ${details.timestamp}`,
      `User Agent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
    ].join('\n');

    navigator.clipboard
      .writeText(report)
      .then(() => {
        setCopiedError(true);
        setTimeout(() => setCopiedError(false), 2000);
        onCopied?.(true);
      })
      .catch(() => {
        onCopied?.(false);
      });
  }, [details, onCopied]);

  return (
    <div className="mb-6 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/20 p-3.5 sm:p-4 transition-all">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center flex-shrink-0 mt-0.5">
            <AlertCircle size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-red-900 dark:text-red-200">
              Upload Failed
            </h4>
            <p className="text-sm text-red-700 dark:text-red-300 mt-0.5 break-words">
              {details.errorMessage}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-red-600 dark:text-red-400">
              <span className="font-medium bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded-md break-all">
                {details.fileName}
              </span>
              <span>{formatFileSize(details.fileSize)}</span>
              <span>•</span>
              <span>
                Stage:{' '}
                <strong className="capitalize">
                  {details.stage.replace('_', ' ')}
                </strong>
              </span>
              {details.statusCode && (
                <>
                  <span>•</span>
                  <span>Code: {String(details.statusCode)}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={onDismiss}
          className="text-red-400 hover:text-red-600 dark:hover:text-red-300 p-1 rounded-lg transition-colors"
          title="Dismiss"
          aria-label="Dismiss error"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mt-3 pt-3 border-t border-red-200/60 dark:border-red-900/30">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowTechnicalDetails((prev) => !prev)}
            className="text-xs font-medium text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100 flex items-center gap-1"
          >
            {showTechnicalDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showTechnicalDetails ? 'Hide Diagnostic Details' : 'View Diagnostic Details'}
          </button>
          <button
            onClick={handleCopyErrorDetails}
            className="text-xs font-medium text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100 flex items-center gap-1.5 px-2 py-1 rounded-md bg-red-100/70 dark:bg-red-900/40 transition-colors"
          >
            {copiedError ? (
              <Check size={13} className="text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy size={13} />
            )}
            <span>{copiedError ? 'Copied!' : 'Copy Diagnostics'}</span>
          </button>
        </div>

        {showTechnicalDetails && (
          <pre className="mt-2.5 p-3 rounded-xl bg-white/70 dark:bg-black/40 border border-red-200/50 dark:border-red-900/40 text-[11px] leading-relaxed text-surface-800 dark:text-surface-200 font-mono overflow-x-auto whitespace-pre-wrap">
            {`File Name: ${details.fileName}
File Type: ${details.fileType}
File Size: ${details.fileSize} bytes (${formatFileSize(details.fileSize)})
File Ext: .${details.fileExtension}
Last Modified: ${new Date(details.lastModified).toLocaleString()}
Failure Stage: ${details.stage}
Error Name: ${details.errorName || 'None'}
Error Message: ${details.errorMessage}
Status Code: ${details.statusCode ?? 'N/A'}
HTTP Status: ${details.httpStatus ?? 'N/A'}
Timestamp: ${details.timestamp}`}
          </pre>
        )}
      </div>
    </div>
  );
}
