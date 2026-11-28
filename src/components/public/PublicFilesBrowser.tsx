import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Search,
  Download,
  Eye,
  Link2,
  Check,
  Globe,
  MoreHorizontal,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { usePublicFiles } from '../../hooks/usePublicFiles';
import { useToast } from '../shared/Toast';
import { TableSkeleton } from '../shared/LoadingStates';
import { FilePreviewModal } from '../shared/FilePreviewModal';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../ui/dropdown-menu';
import {
  formatFileSize,
  formatFileDate,
  getFileIcon,
  getFileExtLabel,
  getPreviewCategory,
  copyTextToClipboard,
} from '../../lib/fileUtils';
import type { PublicFile } from '../../types';

export function PublicFilesBrowser() {
  const { files, loading, error, fetchFiles, downloadFile, getShareLink } =
    usePublicFiles({ mode: 'public' });
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<PublicFile | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const downloadingFileIdRef = useRef<string | null>(null);

  useEffect(() => {
    downloadingFileIdRef.current = downloadingFileId;
  }, [downloadingFileId]);

  const filteredFiles = files.filter((file) =>
    file.file_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDownload = useCallback(
    async (file: PublicFile) => {
      if (downloadingFileIdRef.current) return;
      downloadingFileIdRef.current = file.id;
      setDownloadingFileId(file.id);

      try {
        await downloadFile(file);
        showToast(`Downloaded ${file.file_name}`, 'success');
      } catch (err) {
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
    [downloadFile, showToast]
  );

  const handleCopyLink = useCallback(
    async (file: PublicFile): Promise<boolean> => {
      const url = getShareLink(file);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        setCopiedId(file.id);
        setTimeout(() => {
          setCopiedId((current) => (current === file.id ? null : current));
        }, 2000);
        showToast(`Link copied for ${file.file_name}`, 'success');
      } else {
        showToast('Failed to copy link to clipboard.', 'error');
      }
      return ok;
    },
    [getShareLink, showToast]
  );

  if (loading) {
    return <TableSkeleton rows={5} />;
  }

  if (error) {
    return (
      <div className="macos-card p-12 text-center max-w-lg mx-auto my-8 space-y-4 animate-fade-in">
        <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
          <AlertCircle size={22} />
        </div>
        <p className="text-surface-700 dark:text-surface-300 font-medium text-sm sm:text-base">
          {error}
        </p>
        <button
          type="button"
          onClick={fetchFiles}
          className="macos-btn-secondary text-sm gap-1.5"
        >
          <RefreshCw size={14} />
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="macos-card overflow-hidden">
        {/* Header with count, refresh, and search */}
        <div className="p-3.5 sm:p-5 border-b border-surface-200 dark:border-surface-700">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#E1F3E9] dark:bg-[#176B48]/25 flex items-center justify-center shrink-0 text-[#176B48] dark:text-[#52C58F]">
                  <Globe size={16} />
                </div>
                <div className="min-w-0">
                  <h1 className="font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                    <span>Public Files</span>
                    <span className="text-sm font-normal text-surface-500">
                      ({files.length})
                    </span>
                  </h1>
                  <p className="text-xs text-surface-500 dark:text-surface-400">
                    Browse, preview supported files, and download directly
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={fetchFiles}
                className="macos-btn-ghost p-2 min-w-[38px] min-h-[38px] shrink-0 sm:hidden"
                title="Refresh files"
                aria-label="Refresh public files"
              >
                <RefreshCw size={15} />
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
              {files.length > 0 && (
                <div className="relative flex-1 min-w-0 sm:w-72">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-surface-400">
                    <Search size={16} />
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search public files..."
                    className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-[#18261E] border border-[#DCE8E0] dark:border-[rgba(220,232,224,0.15)] text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:outline-none focus:border-[#22A06B] focus:ring-2 focus:ring-[#22A06B]/20 transition-all shadow-xs"
                    aria-label="Search public files"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={fetchFiles}
                className="hidden sm:inline-flex macos-btn-ghost p-2.5 flex-shrink-0"
                title="Refresh files"
                aria-label="Refresh public files"
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Empty state */}
        {files.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#E1F3E9] dark:bg-[#176B48]/20 flex items-center justify-center mb-5 border border-[#22A06B]/20">
              <Globe size={28} className="text-[#22A06B]" />
            </div>
            <h2 className="text-xl font-semibold text-surface-900 dark:text-surface-100 mb-2 tracking-tight">
              No public files available
            </h2>
            <p className="text-sm text-surface-500 dark:text-surface-400 max-w-sm leading-relaxed">
              The administrator has not shared any public files yet. Please check back later.
            </p>
          </div>
        )}

        {/* No search results */}
        {files.length > 0 && filteredFiles.length === 0 && (
          <div className="py-14 text-center px-4">
            <p className="text-surface-500 dark:text-surface-400">
              No public files match &ldquo;{searchQuery}&rdquo;
            </p>
          </div>
        )}

        {/* Public file rows */}
        {filteredFiles.map((file) => {
          const IconComponent = getFileIcon(file.mime_type, file.file_name);
          const canPreview = getPreviewCategory(file.mime_type, file.file_name) !== null;
          const isDownloading = downloadingFileId === file.id;
          const isCopied = copiedId === file.id;

          return (
            <div
              key={file.id}
              className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-surface-100 dark:border-surface-800 last:border-0 hover:bg-[#EEF6F1]/50 dark:hover:bg-surface-800/40 transition-colors"
            >
              {/* Icon */}
              <div className="w-9 h-9 rounded-lg bg-[#E1F3E9] dark:bg-[#176B48]/20 flex items-center justify-center flex-shrink-0 text-[#176B48] dark:text-[#52C58F]">
                <IconComponent size={17} />
              </div>

              {/* Metadata */}
              <div className="flex-1 min-w-0">
                <span
                  className="font-medium text-sm sm:text-base text-surface-900 dark:text-surface-100 line-clamp-2 break-words sm:truncate sm:block leading-snug"
                  title={file.file_name}
                >
                  {file.file_name}
                </span>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-surface-500 dark:text-surface-400">
                  <span className="uppercase font-medium text-[#176B48] dark:text-[#52C58F]">
                    {getFileExtLabel(file.file_name)}
                  </span>
                  <span>•</span>
                  <span>{formatFileSize(file.file_size)}</span>
                  <span className="hidden xs:inline">•</span>
                  <span className="hidden xs:inline">{formatFileDate(file.created_at)}</span>
                </div>
              </div>

              {/* Actions - Desktop */}
              <div className="hidden sm:flex items-center gap-1.5 flex-shrink-0">
                {canPreview && (
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(file)}
                    className="macos-btn-ghost px-2.5 py-1.5 text-xs gap-1.5 text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-surface-100"
                    title="Preview file"
                    aria-label={`Preview ${file.file_name}`}
                  >
                    <Eye size={14} />
                    <span>Preview</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyLink(file)}
                  className="macos-btn-ghost px-2.5 py-1.5 text-xs gap-1.5 text-surface-600 dark:text-surface-300 hover:text-[#22A06B] dark:hover:text-[#52C58F]"
                  title="Copy public download link"
                  aria-label={`Copy link for ${file.file_name}`}
                >
                  {isCopied ? (
                    <>
                      <Check size={14} className="text-[#22A06B]" />
                      <span className="text-[#22A06B] dark:text-[#52C58F]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 size={14} />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(file)}
                  disabled={downloadingFileId !== null}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#E1F3E9] dark:bg-[#176B48]/25 text-[#14553A] dark:text-[#52C58F] hover:bg-[#22A06B] hover:text-white dark:hover:bg-[#22A06B] dark:hover:text-white transition-all cursor-pointer disabled:opacity-50 ${
                    isDownloading ? 'cursor-wait' : ''
                  }`}
                  title={isDownloading ? 'Downloading...' : 'Download file'}
                  aria-label={
                    isDownloading
                      ? `Downloading ${file.file_name}`
                      : `Download ${file.file_name}`
                  }
                >
                  {isDownloading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                      <span>Downloading...</span>
                    </>
                  ) : (
                    <>
                      <Download size={13} />
                      <span>Download</span>
                    </>
                  )}
                </button>
              </div>

              {/* Actions - Mobile quick download + dropdown */}
              <div className="sm:hidden flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownload(file)}
                  disabled={downloadingFileId !== null}
                  className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg bg-[#E1F3E9] dark:bg-[#176B48]/25 text-[#14553A] dark:text-[#52C58F] active:bg-[#22A06B] active:text-white transition-colors disabled:opacity-50"
                  aria-label={
                    isDownloading
                      ? `Downloading ${file.file_name}`
                      : `Download ${file.file_name}`
                  }
                >
                  {isDownloading ? (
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
                      type="button"
                      className="macos-btn-ghost min-w-[40px] min-h-[40px] p-2 justify-center"
                      aria-label={`Actions for ${file.file_name}`}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={4}
                    avoidCollisions={true}
                    collisionPadding={8}
                    className="min-w-[165px] p-1 shadow-lg border border-[#DCE8E0] dark:border-[rgba(220,232,224,0.15)] bg-white/95 dark:bg-[#131E18]/95 backdrop-blur-md rounded-xl"
                  >
                    {canPreview && (
                      <DropdownMenuItem
                        onSelect={() => setPreviewTarget(file)}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-surface-700 dark:text-surface-200 focus:bg-surface-100 dark:focus:bg-surface-800 rounded-lg cursor-pointer transition-colors"
                      >
                        <Eye size={14} />
                        <span>Preview</span>
                      </DropdownMenuItem>
                    )}

                    <DropdownMenuItem
                      onSelect={() => {
                        void handleCopyLink(file);
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-surface-700 dark:text-surface-200 focus:bg-surface-100 dark:focus:bg-surface-800 rounded-lg cursor-pointer transition-colors"
                    >
                      <Link2 size={14} />
                      <span>Copy Link</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onSelect={() => handleDownload(file)}
                      disabled={downloadingFileId !== null}
                      className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#22A06B] dark:text-[#52C58F] focus:text-[#176B48] dark:focus:text-[#52C58F] focus:bg-[#E1F3E9] dark:focus:bg-[#176B48]/20 rounded-lg cursor-pointer transition-colors"
                    >
                      {isDownloading ? (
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
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          );
        })}
      </div>

      {/* Safe File Preview Modal */}
      {previewTarget && (
        <FilePreviewModal
          file={previewTarget}
          onClose={() => setPreviewTarget(null)}
          onDownload={handleDownload}
          onCopyLink={handleCopyLink}
          downloading={downloadingFileId === previewTarget.id}
        />
      )}
    </div>
  );
}
