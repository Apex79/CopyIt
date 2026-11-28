import { useState, useCallback, useRef, useEffect, type DragEvent } from 'react';
import {
  Upload,
  Download,
  Trash2,
  Search,
  MoreHorizontal,
  Lock,
  Globe,
  Eye,
  Link2,
  AlertTriangle,
  ArrowRightLeft,
  AlertCircle,
  X,
} from 'lucide-react';
import { useToast } from '../shared/Toast';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { UploadDiagnosticsPanel } from '../shared/UploadDiagnosticsPanel';
import { FilePreviewModal } from '../shared/FilePreviewModal';
import { DeleteAllFilesDialog } from './DeleteAllFilesDialog';
import { PublicUploadConfirmDialog } from './PublicUploadConfirmDialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../ui/dropdown-menu';
import {
  MAX_FILE_SIZE,
  formatFileSize,
  formatFileDate,
  getFileIcon,
  getFileExtLabel,
  getIsMac,
  extractClipboardFiles,
  getPreviewCategory,
  copyTextToClipboard,
} from '../../lib/fileUtils';
import { FileStorageUploadError, type DeleteAllResult } from '../../lib/storageOperations';
import type { PrivateFile, PublicFile, StorageScope, UploadErrorDetails } from '../../types';

type ManagedFile = PrivateFile | PublicFile;

interface AdminFilesManagerProps<T extends ManagedFile> {
  scope: StorageScope;
  isActive?: boolean;
  files: T[];
  loading: boolean;
  error?: string | null;
  onRefresh: () => Promise<void>;
  onUploadFile: (file: File) => Promise<T>;
  onDownloadFile: (file: T) => Promise<void>;
  onDeleteFile: (file: T) => Promise<void>;
  onDeleteAllFiles: (
    onProgress?: (deleted: number, total: number) => void
  ) => Promise<DeleteAllResult>;
  onMoveFile: (file: T) => Promise<{ transferred: ManagedFile; warning?: string }>;
  onAfterTransfer: () => Promise<void>;
  getPublicLink?: (file: T) => string;
}

export function AdminFilesManager<T extends ManagedFile>({
  scope,
  isActive = true,
  files,
  loading,
  error,
  onRefresh,
  onUploadFile,
  onDownloadFile,
  onDeleteFile,
  onDeleteAllFiles,
  onMoveFile,
  onAfterTransfer,
  getPublicLink,
}: AdminFilesManagerProps<T>) {
  const { showToast } = useToast();
  const isPublic = scope === 'public';

  const [searchQuery, setSearchQuery] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [pendingPublicFiles, setPendingPublicFiles] = useState<File[]>([]);

  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [moveTarget, setMoveTarget] = useState<T | null>(null);
  const [movingFileId, setMovingFileId] = useState<string | null>(null);
  const movingFileIdRef = useRef<string | null>(null);
  const [transferNotice, setTransferNotice] = useState<{
    type: 'error' | 'warning';
    message: string;
  } | null>(null);

  const [previewTarget, setPreviewTarget] = useState<T | null>(null);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const downloadingFileIdRef = useRef<string | null>(null);

  const [uploadErrorDetails, setUploadErrorDetails] = useState<UploadErrorDetails | null>(null);

  // Bulk Delete All State
  const [showDeleteAllDialog, setShowDeleteAllDialog] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);
  const [deleteAllProgress, setDeleteAllProgress] = useState('');
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);

  useEffect(() => {
    downloadingFileIdRef.current = downloadingFileId;
  }, [downloadingFileId]);

  useEffect(() => {
    movingFileIdRef.current = movingFileId;
  }, [movingFileId]);

  const isMac = getIsMac();
  const pasteShortcut = isMac ? 'Cmd+V' : 'Ctrl+V';

  const filteredFiles = files.filter((f) =>
    f.file_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Bulk Delete All handler
  const handleConfirmDeleteAll = useCallback(async () => {
    setDeleteAllLoading(true);
    setDeleteAllError(null);
    setDeleteAllProgress(`Starting deletion of ${files.length} files...`);

    try {
      const result = await onDeleteAllFiles((deleted, total) => {
        setDeleteAllProgress(`Deleting files (${deleted}/${total})...`);
      });

      if (result.failedCount === 0 && result.deletedCount > 0) {
        showToast(
          `Successfully deleted all ${result.deletedCount} ${isPublic ? 'public' : 'private'} files.`,
          'success'
        );
        setShowDeleteAllDialog(false);
        setDeleteAllError(null);
      } else if (result.failedCount > 0 && result.deletedCount > 0) {
        showToast(
          `Deleted ${result.deletedCount} files, but ${result.failedCount} failed to delete.`,
          'info'
        );
        setDeleteAllError(
          `${result.failedCount} files could not be deleted.${
            result.error ? ` (${result.error})` : ''
          } You can retry deleting the remaining files.`
        );
      } else if (result.failedCount > 0 && result.deletedCount === 0) {
        showToast(`Failed to delete files. ${result.error || ''}`.trim(), 'error');
        setDeleteAllError(result.error || 'Failed to delete files. Please try again.');
      } else {
        showToast('No files to delete.', 'info');
        setShowDeleteAllDialog(false);
      }
    } catch (err) {
      console.error('Delete all failed:', err);
      const msg =
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while deleting files.';
      showToast(msg, 'error');
      setDeleteAllError(msg);
    } finally {
      setDeleteAllLoading(false);
      setDeleteAllProgress('');
    }
  }, [onDeleteAllFiles, files.length, showToast, isPublic]);

  // Execute upload of validated files
  const executeUploadFiles = useCallback(
    async (validFiles: File[]) => {
      if (validFiles.length === 0) return;

      setUploading(true);
      let successCount = 0;
      let failCount = 0;
      let lastError: FileStorageUploadError | null = null;
      const errorMessages: string[] = [];

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        try {
          const progressMsg =
            validFiles.length > 1
              ? `Uploading ${file.name} (${i + 1}/${validFiles.length})...`
              : `Uploading ${file.name}...`;
          setUploadProgress(progressMsg);
          await onUploadFile(file);
          successCount++;
        } catch (err: unknown) {
          console.error('Upload failed:', file.name, err);
          failCount++;
          if (err instanceof FileStorageUploadError) {
            lastError = err;
            errorMessages.push(err.message);
          } else if (err instanceof Error) {
            errorMessages.push(err.message);
            lastError = new FileStorageUploadError(err.message, {
              fileName: file.name,
              fileType: file.type || 'unknown',
              fileSize: file.size,
              lastModified: file.lastModified,
              fileExtension: file.name.split('.').pop() || 'unknown',
              stage: 'storage_upload',
              errorMessage: err.message,
              errorName: err.name,
              timestamp: new Date().toISOString(),
            });
          } else {
            errorMessages.push('Unknown error');
          }
        }
      }

      setUploading(false);
      setUploadProgress(null);

      if (successCount > 0 && failCount === 0) {
        setUploadErrorDetails(null);
        const destLabel = isPublic ? 'Public Storage' : 'Private Storage';
        showToast(
          successCount === 1
            ? `File uploaded to ${destLabel}!`
            : `${successCount} files uploaded to ${destLabel}!`,
          'success'
        );
      } else if (successCount > 0 && failCount > 0) {
        if (lastError) {
          setUploadErrorDetails(lastError.details);
        }
        showToast(
          `${successCount} uploaded, ${failCount} failed. ${lastError?.message || ''}`.trim(),
          'info'
        );
      } else if (failCount > 0) {
        if (lastError) {
          setUploadErrorDetails(lastError.details);
          showToast(lastError.message, 'error');
        } else {
          const fallbackMsg =
            errorMessages[0] || 'Upload failed. Please check file and try again.';
          showToast(fallbackMsg, 'error');
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [onUploadFile, showToast, isPublic]
  );

  // Stage & validate incoming files; require explicit confirmation for Public Storage
  const queueOrUploadFiles = useCallback(
    (fileList: FileList | File[]) => {
      const rawFiles = Array.from(fileList);
      if (rawFiles.length === 0) return;

      const validFiles: File[] = [];
      for (const file of rawFiles) {
        if (file.size > MAX_FILE_SIZE) {
          showToast(
            `"${file.name}" exceeds the 50MB size limit (${formatFileSize(file.size)}).`,
            'error'
          );
        } else if (file.size === 0) {
          showToast(`"${file.name}" is empty (0 Bytes).`, 'error');
        } else {
          validFiles.push(file);
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (validFiles.length === 0) return;

      if (isPublic) {
        // Never upload publicly without explicit confirmation
        setPendingPublicFiles(validFiles);
      } else {
        executeUploadFiles(validFiles);
      }
    },
    [executeUploadFiles, isPublic, showToast]
  );

  // Keep refs for window paste event listener
  const queueOrUploadRef = useRef(queueOrUploadFiles);
  const uploadingRef = useRef(uploading);
  const hasBlockingDialogRef = useRef(false);

  useEffect(() => {
    queueOrUploadRef.current = queueOrUploadFiles;
  }, [queueOrUploadFiles]);

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  useEffect(() => {
    hasBlockingDialogRef.current = Boolean(
      deleteTarget ||
        moveTarget ||
        previewTarget ||
        showDeleteAllDialog ||
        pendingPublicFiles.length > 0
    );
  }, [deleteTarget, moveTarget, previewTarget, showDeleteAllDialog, pendingPublicFiles.length]);

  useEffect(() => {
    if (!isActive) return;

    const handlePaste = (e: ClipboardEvent) => {
      if (uploadingRef.current || hasBlockingDialogRef.current) {
        return;
      }

      const processedFiles = extractClipboardFiles(e.clipboardData);
      if (processedFiles.length === 0) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      queueOrUploadRef.current(processedFiles);
    };

    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('paste', handlePaste);
    };
  }, [isActive]);

  const handleDrag = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (uploadingRef.current) return;
      if (e.dataTransfer.files.length > 0) {
        queueOrUploadFiles(e.dataTransfer.files);
      }
    },
    [queueOrUploadFiles]
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (uploadingRef.current) return;
      if (e.target.files && e.target.files.length > 0) {
        queueOrUploadFiles(e.target.files);
      }
    },
    [queueOrUploadFiles]
  );

  const handleDownload = useCallback(
    async (file: T) => {
      if (downloadingFileIdRef.current) return;
      downloadingFileIdRef.current = file.id;
      setDownloadingFileId(file.id);

      try {
        await onDownloadFile(file);
        showToast(`Downloaded ${file.file_name}`, 'success');
      } catch (err) {
        console.error('Download failed:', err);
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to download this file. Please try again.';
        showToast(message, 'error');
      } finally {
        downloadingFileIdRef.current = null;
        setDownloadingFileId(null);
      }
    },
    [onDownloadFile, showToast]
  );

  const handleCopyPublicLink = useCallback(
    async (file: T): Promise<boolean> => {
      if (!getPublicLink) return false;
      const url = getPublicLink(file);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        showToast(`Public link copied for ${file.file_name}`, 'success');
      } else {
        showToast('Failed to copy public link to clipboard.', 'error');
      }
      return ok;
    },
    [getPublicLink, showToast]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await onDeleteFile(deleteTarget);
      showToast('File deleted.', 'info');
    } catch (err) {
      console.error('Delete failed:', err);
      showToast('Failed to delete file.', 'error');
    } finally {
      setDeleteLoading(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, onDeleteFile, showToast]);

  const handleConfirmMove = useCallback(async () => {
    if (!moveTarget || movingFileIdRef.current) return;
    movingFileIdRef.current = moveTarget.id;
    setMovingFileId(moveTarget.id);
    setTransferNotice(null);

    try {
      const result = await onMoveFile(moveTarget);
      if (result.warning) {
        setTransferNotice({ type: 'warning', message: result.warning });
        showToast('File moved with a warning. Review notice above.', 'info');
      } else {
        showToast(
          isPublic
            ? `"${moveTarget.file_name}" moved to Private Storage.`
            : `"${moveTarget.file_name}" moved to Public Storage.`,
          'success'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Transfer failed. Please verify the file state.';
      setTransferNotice({ type: 'error', message: msg });
      showToast(
        isPublic ? 'Failed to move file to Private Storage.' : 'Failed to move file to Public Storage.',
        'error'
      );
    } finally {
      try {
        await onAfterTransfer();
      } catch (refreshErr) {
        console.warn('Post-transfer refresh warning:', refreshErr);
      }
      movingFileIdRef.current = null;
      setMovingFileId(null);
      setMoveTarget(null);
    }
  }, [moveTarget, onMoveFile, onAfterTransfer, showToast, isPublic]);

  return (
    <div>
      {/* Section Header & Access Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
            {isPublic ? (
              <Globe size={20} className="text-[#22A06B]" />
            ) : (
              <Lock size={20} className="text-[#22A06B]" />
            )}
            <span>{isPublic ? 'Public Files' : 'Private Files'}</span>
          </h2>

          {isPublic ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40">
              <Globe size={11} />
              <span>Public Access — Anyone Can Download</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E1F3E9] dark:bg-[#176B48]/25 text-[#176B48] dark:text-[#52C58F] border border-[#22A06B]/20">
              <Lock size={11} />
              <span>Private Access — Admin Only</span>
            </span>
          )}
        </div>
      </div>

      {/* Explicit Public Upload Warning Banner */}
      {isPublic && (
        <div className="mb-4 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/90 dark:bg-amber-950/25 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle size={17} className="flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p className="font-medium leading-relaxed">
            Files uploaded here are publicly accessible and can be downloaded by anyone.
          </p>
        </div>
      )}

      {/* Upload Area */}
      <div
        className={`relative border-2 border-dashed rounded-2xl p-5 sm:p-8 text-center transition-all duration-200 cursor-pointer mb-6 ${
          dragActive
            ? 'border-[#22A06B] bg-[#E1F3E9]/50 dark:bg-[#176B48]/10'
            : isPublic
            ? 'border-amber-300/80 dark:border-amber-800/40 hover:border-[#22A06B]/60 hover:bg-[#EEF6F1]/50 dark:hover:bg-[#176B48]/5'
            : 'border-[#DCE8E0] dark:border-[rgba(220,232,224,0.15)] hover:border-[#22A06B]/50 hover:bg-[#EEF6F1]/50 dark:hover:bg-[#176B48]/5'
        } ${uploading ? 'pointer-events-none opacity-70' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !uploading && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label={`Upload ${isPublic ? 'public' : 'private'} files. Drag and drop, choose files, or press ${pasteShortcut} to upload`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            fileInputRef.current?.click();
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          multiple
          onChange={handleFileInputChange}
        />

        <div className="flex flex-col items-center gap-2">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
              isPublic
                ? 'bg-amber-100/80 dark:bg-amber-900/25'
                : 'bg-[#E1F3E9] dark:bg-[#176B48]/20'
            }`}
          >
            {uploading ? (
              <div className="w-5 h-5 border-2 border-[#22A06B]/30 border-t-[#22A06B] rounded-full animate-spin" />
            ) : isPublic ? (
              <Globe size={22} className="text-amber-600 dark:text-amber-400" />
            ) : (
              <Upload size={22} className="text-[#22A06B]" />
            )}
          </div>
          {uploading ? (
            <div>
              <p className="font-medium text-surface-700 dark:text-surface-300 text-sm">
                {uploadProgress || 'Uploading...'}
              </p>
            </div>
          ) : (
            <div>
              <p className="font-medium text-surface-700 dark:text-surface-300">
                Drag &amp; drop, choose files, or press{' '}
                <kbd className="px-1.5 py-0.5 text-xs font-semibold bg-[#E1F3E9] dark:bg-[#176B48]/30 text-[#176B48] dark:text-[#52C58F] rounded-md border border-[#22A06B]/20 font-mono shadow-xs">
                  {pasteShortcut}
                </kbd>{' '}
                to upload to{' '}
                <span className="font-semibold text-surface-900 dark:text-surface-100">
                  {isPublic ? 'Public Storage' : 'Private Storage'}
                </span>
              </p>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                or <span className="text-[#22A06B] font-medium">click to browse</span> from your device (max 50 MB per file)
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Transfer Rollback / Partial Failure Notice */}
      {transferNotice && (
        <div
          className={`mb-6 rounded-2xl border p-4 flex items-start justify-between gap-3 ${
            transferNotice.type === 'error'
              ? 'border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/20 text-red-800 dark:text-red-200'
              : 'border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/20 text-amber-800 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {transferNotice.type === 'error' ? 'File Move Failed' : 'Transfer Notice'}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm leading-relaxed">
                {transferNotice.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTransferNotice(null)}
            className="p-1 rounded-lg opacity-70 hover:opacity-100 transition-opacity"
            aria-label="Dismiss transfer notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Upload Error & Diagnostic Details Panel */}
      {uploadErrorDetails && (
        <UploadDiagnosticsPanel
          details={uploadErrorDetails}
          onDismiss={() => setUploadErrorDetails(null)}
          onCopied={(ok) =>
            showToast(
              ok ? 'Diagnostic details copied to clipboard!' : 'Failed to copy to clipboard.',
              ok ? 'success' : 'error'
            )
          }
        />
      )}

      {/* File List Card */}
      <div className="macos-card overflow-hidden">
        {/* Header with search and Delete All */}
        <div className="p-3.5 sm:p-4 border-b border-surface-200 dark:border-surface-700">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5 sm:gap-3 min-w-0">
              <h3 className="font-semibold text-surface-900 dark:text-surface-100">
                {isPublic ? 'Public Files' : 'Files'}
                <span className="ml-2 text-sm font-normal text-surface-500">
                  ({files.length})
                </span>
              </h3>

              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteAllError(null);
                    setShowDeleteAllDialog(true);
                  }}
                  disabled={loading || uploading || deleteAllLoading || movingFileId !== null}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200/80 dark:border-red-900/40 transition-colors disabled:opacity-40 disabled:pointer-events-none shadow-2xs shrink-0"
                  title={isPublic ? 'Delete all public files' : 'Delete all private files'}
                  aria-label={isPublic ? 'Delete all public files' : 'Delete all files'}
                >
                  <Trash2 size={13} />
                  <span>{isPublic ? 'Delete All Public' : 'Delete All'}</span>
                </button>
              )}
            </div>

            {files.length > 0 && (
              <div className="relative w-full sm:w-72 min-w-0">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-surface-400">
                  <Search size={16} />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isPublic ? 'Search public files...' : 'Search files...'}
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-[#18261E] border border-[#DCE8E0] dark:border-[rgba(220,232,224,0.15)] text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:outline-none focus:border-[#22A06B] focus:ring-2 focus:ring-[#22A06B]/20 transition-all shadow-xs"
                  aria-label={isPublic ? 'Search public files' : 'Search files'}
                />
              </div>
            )}
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="p-8 flex flex-col items-center gap-3">
            <div className="w-6 h-6 border-2 border-[#22A06B]/20 border-t-[#22A06B] rounded-full animate-spin" />
            <span className="text-sm text-surface-500 dark:text-surface-400">
              Loading files...
            </span>
          </div>
        )}

        {/* Load error */}
        {!loading && error && (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-red-600 dark:text-red-400 font-medium">{error}</p>
            <button type="button" onClick={onRefresh} className="macos-btn-secondary text-xs">
              Retry
            </button>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && files.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-100 dark:bg-surface-800 flex items-center justify-center mb-4">
              {isPublic ? (
                <Globe size={24} className="text-surface-400" />
              ) : (
                <Lock size={24} className="text-surface-400" />
              )}
            </div>
            <p className="text-surface-500 dark:text-surface-400 font-medium">
              {isPublic ? 'No public files uploaded yet' : 'No files uploaded yet'}
            </p>
            <p className="text-sm text-surface-400 dark:text-surface-500 mt-1 text-center max-w-sm">
              {isPublic
                ? 'Upload files here to share them publicly on the homepage. Anyone can browse and download them.'
                : `Upload files here to access them from your other devices. Drag & drop, choose files, or press ${pasteShortcut} to upload.`}
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="macos-btn-primary text-sm mt-4 gap-1.5"
            >
              <Upload size={15} />
              Upload File
            </button>
          </div>
        )}

        {/* No search results */}
        {!loading && !error && files.length > 0 && filteredFiles.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-surface-500 dark:text-surface-400">No files match your search</p>
          </div>
        )}

        {/* File list */}
        {!loading &&
          !error &&
          filteredFiles.map((file) => {
            const IconComponent = getFileIcon(file.mime_type, file.file_name);
            const canPreview = isPublic && getPreviewCategory(file.mime_type, file.file_name) !== null;
            const isMovingThis = movingFileId === file.id;
            const isBusy = downloadingFileId !== null || movingFileId !== null;

            return (
              <div
                key={file.id}
                className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 sm:py-3.5 border-b border-surface-100 dark:border-surface-800 last:border-0 hover:bg-[#EEF6F1]/50 dark:hover:bg-surface-800/40 transition-colors group"
              >
                {/* Icon */}
                <div className="w-8 h-8 sm:w-8 sm:h-8 rounded-lg bg-[#E1F3E9] dark:bg-[#176B48]/20 flex items-center justify-center flex-shrink-0 text-[#176B48] dark:text-[#52C58F]">
                  <IconComponent size={16} />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <span
                    className="font-medium text-sm sm:text-base text-surface-900 dark:text-surface-100 line-clamp-2 break-words sm:truncate sm:block leading-snug"
                    title={file.file_name}
                  >
                    {file.file_name}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-xs text-surface-500 dark:text-surface-400">
                    <span className="uppercase font-medium">{getFileExtLabel(file.file_name)}</span>
                    <span>{formatFileSize(file.file_size)}</span>
                    <span className="hidden sm:inline">{formatFileDate(file.created_at)}</span>
                  </div>
                </div>

                {/* Actions - Desktop */}
                <div
                  className={`hidden sm:flex items-center gap-1 transition-opacity ${
                    downloadingFileId === file.id || isMovingThis
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                  }`}
                >
                  {isPublic && canPreview && (
                    <button
                      onClick={() => setPreviewTarget(file)}
                      disabled={isBusy}
                      className="macos-btn-ghost p-2 text-surface-500 hover:text-surface-900 dark:hover:text-surface-100 disabled:opacity-50"
                      title="Preview"
                      aria-label={`Preview ${file.file_name}`}
                    >
                      <Eye size={15} />
                    </button>
                  )}

                  {isPublic && getPublicLink && (
                    <button
                      onClick={() => handleCopyPublicLink(file)}
                      disabled={isBusy}
                      className="macos-btn-ghost p-2 text-surface-500 hover:text-[#22A06B] dark:hover:text-[#52C58F] disabled:opacity-50"
                      title="Copy Public Link"
                      aria-label={`Copy public link for ${file.file_name}`}
                    >
                      <Link2 size={15} />
                    </button>
                  )}

                  <button
                    onClick={() => handleDownload(file)}
                    disabled={isBusy}
                    className={`macos-btn-ghost p-2 text-[#22A06B] dark:text-[#52C58F] hover:bg-[#E1F3E9] dark:hover:bg-[#176B48]/20 transition-all disabled:opacity-50 ${
                      downloadingFileId === file.id
                        ? 'cursor-wait bg-[#E1F3E9] dark:bg-[#176B48]/20 !opacity-100'
                        : ''
                    }`}
                    title={downloadingFileId === file.id ? 'Downloading...' : 'Download'}
                    aria-label={
                      downloadingFileId === file.id
                        ? `Downloading ${file.file_name}`
                        : `Download ${file.file_name}`
                    }
                  >
                    {downloadingFileId === file.id ? (
                      <span className="flex items-center gap-1.5 text-xs font-medium px-1">
                        <div className="w-3.5 h-3.5 border-2 border-[#22A06B]/30 border-t-[#22A06B] rounded-full animate-spin" />
                        <span className="hidden md:inline">Downloading...</span>
                      </span>
                    ) : (
                      <Download size={15} />
                    )}
                  </button>

                  <button
                    onClick={() => setMoveTarget(file)}
                    disabled={isBusy}
                    className="macos-btn-ghost p-2 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                    title={isPublic ? 'Move to Private' : 'Move to Public'}
                    aria-label={
                      isPublic
                        ? `Move ${file.file_name} to Private`
                        : `Move ${file.file_name} to Public`
                    }
                  >
                    {isMovingThis ? (
                      <div className="w-3.5 h-3.5 border-2 border-amber-500/30 border-t-amber-600 rounded-full animate-spin" />
                    ) : (
                      <ArrowRightLeft size={15} />
                    )}
                  </button>

                  <button
                    onClick={() => setDeleteTarget(file)}
                    disabled={isBusy}
                    className="macos-btn-ghost p-2 text-red-500 hover:text-red-700 disabled:opacity-50"
                    title="Delete"
                    aria-label={`Delete ${file.file_name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {/* Actions - Mobile quick download + menu */}
                <div className="sm:hidden flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownload(file)}
                    disabled={isBusy}
                    className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg bg-[#E1F3E9] dark:bg-[#176B48]/25 text-[#14553A] dark:text-[#52C58F] active:bg-[#22A06B] active:text-white transition-colors disabled:opacity-50"
                    aria-label={
                      downloadingFileId === file.id
                        ? `Downloading ${file.file_name}`
                        : `Download ${file.file_name}`
                    }
                  >
                    {downloadingFileId === file.id ? (
                      <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                    ) : (
                      <Download size={16} />
                    )}
                  </button>
                  <DropdownMenu
                    open={activeMenu === file.id}
                    onOpenChange={(open) => setActiveMenu(open ? file.id : null)}
                  >
                    <DropdownMenuTrigger asChild>
                      <button
                        className="macos-btn-ghost min-w-[40px] min-h-[40px] p-2 justify-center"
                        aria-label="File actions"
                      >
                        <MoreHorizontal size={17} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      sideOffset={4}
                      avoidCollisions={true}
                      collisionPadding={8}
                      className="min-w-[175px] p-1 shadow-lg border border-[#DCE8E0] dark:border-[rgba(220,232,224,0.15)] bg-white/95 dark:bg-[#131E18]/95 backdrop-blur-md rounded-xl"
                    >
                      {isPublic && canPreview && (
                        <DropdownMenuItem
                          onSelect={() => setPreviewTarget(file)}
                          disabled={isBusy}
                          className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-surface-700 dark:text-surface-200 focus:bg-surface-100 dark:focus:bg-surface-800 rounded-lg cursor-pointer transition-colors"
                        >
                          <Eye size={14} />
                          <span>Preview</span>
                        </DropdownMenuItem>
                      )}

                      {isPublic && getPublicLink && (
                        <DropdownMenuItem
                          onSelect={() => {
                            void handleCopyPublicLink(file);
                          }}
                          disabled={isBusy}
                          className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-surface-700 dark:text-surface-200 focus:bg-surface-100 dark:focus:bg-surface-800 rounded-lg cursor-pointer transition-colors"
                        >
                          <Link2 size={14} />
                          <span>Copy Link</span>
                        </DropdownMenuItem>
                      )}

                      <DropdownMenuItem
                        onSelect={() => handleDownload(file)}
                        disabled={isBusy}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#22A06B] dark:text-[#52C58F] focus:text-[#176B48] dark:focus:text-[#52C58F] focus:bg-[#E1F3E9] dark:focus:bg-[#176B48]/20 rounded-lg cursor-pointer transition-colors"
                      >
                        {downloadingFileId === file.id ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-[#22A06B]/30 border-t-[#22A06B] rounded-full animate-spin" />
                            <span>Downloading...</span>
                          </>
                        ) : (
                          <>
                            <Download size={14} />
                            <span>Download</span>
                          </>
                        )}
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onSelect={() => setMoveTarget(file)}
                        disabled={isBusy}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-amber-700 dark:text-amber-300 focus:bg-amber-50 dark:focus:bg-amber-950/40 rounded-lg cursor-pointer transition-colors"
                      >
                        {isPublic ? <Lock size={14} /> : <Globe size={14} />}
                        <span>{isPublic ? 'Move to Private' : 'Move to Public'}</span>
                      </DropdownMenuItem>

                      <DropdownMenuSeparator className="my-1 border-t border-surface-200 dark:border-surface-700" />

                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setDeleteTarget(file)}
                        disabled={isBusy}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 focus:bg-red-50 dark:focus:bg-red-950/40 focus:text-red-700 dark:focus:text-red-300 rounded-lg cursor-pointer transition-colors"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
      </div>

      {/* Explicit Public Upload Confirmation Dialog */}
      {isPublic && (
        <PublicUploadConfirmDialog
          files={pendingPublicFiles}
          loading={uploading}
          onConfirm={async () => {
            const filesToUpload = [...pendingPublicFiles];
            setPendingPublicFiles([]);
            await executeUploadFiles(filesToUpload);
          }}
          onCancel={() => {
            if (!uploading) {
              setPendingPublicFiles([]);
            }
          }}
        />
      )}

      {/* Safe Preview Modal (Public Files only) */}
      {isPublic && previewTarget && (
        <FilePreviewModal
          file={previewTarget as PublicFile}
          onClose={() => setPreviewTarget(null)}
          onDownload={(f) => handleDownload(f as T)}
          onCopyLink={(f) => handleCopyPublicLink(f as T)}
          downloading={downloadingFileId === previewTarget.id}
        />
      )}

      {/* Confirm individual delete dialog */}
      {deleteTarget && (
        <ConfirmDialog
          open={true}
          title={
            isPublic
              ? 'Delete this public file permanently?'
              : 'Delete this file permanently?'
          }
          message={`"${deleteTarget.file_name}" will be permanently removed${
            isPublic ? ' from Public Storage and the public homepage' : ''
          }. This action cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
          loading={deleteLoading}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Confirm Move between Private and Public Storage */}
      {moveTarget && (
        <ConfirmDialog
          open={true}
          title={
            isPublic
              ? 'Move file to Private Storage?'
              : 'Move file to Public Storage?'
          }
          message={
            isPublic
              ? `"${moveTarget.file_name}" will be transferred to Private Storage and removed from Public Storage.`
              : `"${moveTarget.file_name}" will be transferred to Public Storage and removed from Private Storage.`
          }
          details={
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-200 leading-relaxed flex items-start gap-2">
              <AlertTriangle size={15} className="flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                {isPublic
                  ? 'Removing the public object prevents future access through its original URL once removal takes effect, but cannot revoke previously downloaded copies or guarantee immediate removal from external caches.'
                  : 'Anyone visiting the public homepage or holding the public link will be able to access and download this file without authentication.'}
              </span>
            </div>
          }
          confirmLabel={isPublic ? 'Move to Private' : 'Move to Public'}
          variant="warning"
          loading={movingFileId === moveTarget.id}
          onConfirm={handleConfirmMove}
          onCancel={() => {
            if (!movingFileId) {
              setMoveTarget(null);
            }
          }}
        />
      )}

      {/* Delete all files confirmation dialog */}
      <DeleteAllFilesDialog
        open={showDeleteAllDialog}
        fileCount={files.length}
        loading={deleteAllLoading}
        progressText={deleteAllProgress}
        errorMessage={deleteAllError}
        storageTitle={isPublic ? 'Delete all public files?' : 'Delete all private files?'}
        storageDescription={
          isPublic
            ? 'This will permanently delete all files currently stored in your Public Files section. Public visitors will no longer see or download them. Private Files will not be affected.'
            : 'This will permanently delete all files currently stored in your Private Files section. Public Files will not be affected. This action cannot be undone.'
        }
        confirmButtonLabel={isPublic ? 'Delete All Public Files' : 'Delete All Files'}
        onConfirm={handleConfirmDeleteAll}
        onCancel={() => {
          if (!deleteAllLoading) {
            setShowDeleteAllDialog(false);
            setDeleteAllError(null);
          }
        }}
      />
    </div>
  );
}
