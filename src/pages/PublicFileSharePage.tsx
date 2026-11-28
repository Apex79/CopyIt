import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  FileText,
  Download,
  Link2,
  Check,
  ArrowLeft,
  AlertCircle,
  FileX,
  RefreshCw,
  Globe,
  File as FileIcon,
  Image as ImageIcon,
  Video,
  Archive,
  Code,
  Music,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../components/shared/Toast';
import { ThemeToggle } from '../components/shared/ThemeToggle';
import { InstallButton } from '../components/shared/InstallButton';
import { MacosWindowHeader } from '../components/shared/MacosWindowHeader';
import {
  formatFileSize,
  formatFileDate,
  getFileExt,
  getFileExtLabel,
  getBrandedShareUrl,
  getPublicFileUrl,
  copyTextToClipboard,
} from '../lib/fileUtils';
import { triggerBlobDownloadFromUrl } from '../lib/storageOperations';
import type { PublicFile } from '../types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PUBLIC_SAFE_COLUMNS =
  'id, file_name, storage_path, file_size, mime_type, created_at';

function ShareFileIcon({
  mimeType,
  fileName,
}: {
  mimeType: string;
  fileName: string;
}) {
  const mime = (mimeType || '').toLowerCase();
  const ext = getFileExt(fileName);
  if (mime.startsWith('image/')) return <ImageIcon size={28} />;
  if (mime.startsWith('video/')) return <Video size={28} />;
  if (mime.startsWith('audio/')) return <Music size={28} />;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return <Archive size={28} />;
  if (
    [
      'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'cs',
      'rb', 'go', 'rs', 'php', 'html', 'css', 'json', 'xml', 'yaml', 'yml',
      'sh', 'bat', 'sql',
    ].includes(ext)
  ) {
    return <Code size={28} />;
  }
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'csv'].includes(ext)) {
    return <FileText size={28} />;
  }
  return <FileIcon size={28} />;
}

export function PublicFileSharePage() {
  const { fileId } = useParams<{ fileId: string }>();
  return <PublicFileShareContent key={fileId ?? 'missing'} fileId={fileId} />;
}

type SharePageStatus = 'loading' | 'ready' | 'not_found' | 'error';

function PublicFileShareContent({ fileId }: { fileId?: string }) {
  const { showToast } = useToast();
  const isValidId = Boolean(fileId && UUID_REGEX.test(fileId));

  const [status, setStatus] = useState<SharePageStatus>(() =>
    isValidId ? 'loading' : 'not_found'
  );
  const [file, setFile] = useState<PublicFile | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const downloadingRef = useRef(false);

  useEffect(() => {
    if (!isValidId || !fileId) return;

    let cancelled = false;

    async function loadFile() {
      try {
        // Resolve exclusively from public_files (never private_files or admin-only columns)
        const { data, error } = await supabase
          .from('public_files')
          .select(PUBLIC_SAFE_COLUMNS)
          .eq('id', fileId!)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          throw error;
        }

        if (!data) {
          setFile(null);
          setStatus('not_found');
          return;
        }

        setFile(data as PublicFile);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.error('Error resolving shared public file:', err);
        setErrorMessage('Unable to load shared file details. Please try again.');
        setStatus('error');
      }
    }

    void loadFile();

    return () => {
      cancelled = true;
    };
  }, [fileId, isValidId, reloadNonce]);

  const handleRetry = useCallback(() => {
    setErrorMessage(null);
    setStatus('loading');
    setReloadNonce((n) => n + 1);
  }, []);

  const handleDownload = useCallback(async () => {
    if (!file || downloadingRef.current) return;
    downloadingRef.current = true;
    setDownloading(true);

    try {
      const downloadUrl = getPublicFileUrl(file.storage_path, {
        download: file.file_name,
      });
      await triggerBlobDownloadFromUrl(downloadUrl, file.file_name);
      showToast(`Downloaded ${file.file_name}`, 'success');
    } catch (err) {
      console.error('Shared file download error:', err);
      // Verify whether the file was deleted or moved to Private Storage
      const { data: latest } = await supabase
        .from('public_files')
        .select('id')
        .eq('id', file.id)
        .maybeSingle();

      if (!latest) {
        setFile(null);
        setStatus('not_found');
        showToast('This file is no longer publicly available.', 'error');
      } else {
        showToast('Unable to download this file. Please try again.', 'error');
      }
    } finally {
      downloadingRef.current = false;
      setDownloading(false);
    }
  }, [file, showToast]);

  const handleCopyLink = useCallback(async () => {
    if (!file) return;
    const shareUrl = getBrandedShareUrl(file.id);
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      showToast('Share link copied!', 'success');
    } else {
      showToast('Failed to copy link to clipboard.', 'error');
    }
  }, [file, showToast]);

  return (
    <div className="min-h-dvh bg-surface-50 dark:bg-surface-950 flex flex-col">
      {/* Compact CopyIt Header */}
      <header className="macos-glass sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-8">
          <div className="flex items-center justify-between h-14 gap-2">
            <Link
              to="/"
              className="flex items-center gap-2 sm:gap-2.5 text-surface-900 dark:text-surface-100 hover:opacity-90 transition-opacity min-w-0"
            >
              <div className="w-7 h-7 rounded-lg bg-[#22A06B] flex items-center justify-center shadow-sm shrink-0">
                <FileText size={15} className="text-white" />
              </div>
              <span className="font-semibold text-base sm:text-lg tracking-tight">CopyIt</span>
            </Link>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <InstallButton />
              <ThemeToggle />
              <Link
                to="/files"
                className="macos-btn-ghost text-xs sm:text-sm gap-1.5 min-h-[36px] min-w-[36px] sm:min-w-0 px-2 sm:px-2.5 py-1.5"
                aria-label="Browse Public Files"
              >
                <Globe size={15} className="text-[#22A06B]" />
                <span className="hidden sm:inline">Public Files</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Card */}
      <main className="flex-1 flex items-center justify-center px-3 sm:px-4 py-5 sm:py-12">
        <div className="w-full max-w-lg min-w-0">
          {status === 'loading' && (
            <div className="macos-window animate-fade-in">
              <MacosWindowHeader title="CopyIt — Shared File" />
              <div className="p-6 sm:p-10 flex flex-col items-center text-center space-y-4">
                <div className="skeleton w-16 h-16 rounded-2xl" />
                <div className="skeleton h-6 w-3/4" />
                <div className="skeleton h-4 w-44" />
                <div className="flex flex-wrap gap-3 pt-4 w-full justify-center">
                  <div className="skeleton h-10 w-36 rounded-full" />
                  <div className="skeleton h-10 w-28 rounded-full" />
                </div>
              </div>
            </div>
          )}

          {status === 'not_found' && (
            <div className="macos-window animate-scale-in">
              <MacosWindowHeader title="CopyIt — File Unavailable" />
              <div className="p-6 sm:p-10 flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-surface-100 dark:bg-surface-800 flex items-center justify-center mb-5 text-surface-400">
                  <FileX size={28} />
                </div>
                <h1 className="text-xl font-semibold text-surface-900 dark:text-surface-100 tracking-tight">
                  File not found
                </h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 max-w-sm leading-relaxed">
                  This shared file link is invalid, or the file has been deleted or moved to Private Storage.
                </p>
                <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
                  <Link to="/" className="macos-btn-primary text-sm gap-1.5 min-h-[42px]">
                    <ArrowLeft size={15} />
                    <span>Back to CopyIt Homepage</span>
                  </Link>
                  <Link to="/files" className="macos-btn-secondary text-sm gap-1.5 min-h-[42px]">
                    <Globe size={15} />
                    <span>Browse Public Files</span>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="macos-window animate-scale-in">
              <MacosWindowHeader title="CopyIt — Shared File" />
              <div className="p-6 sm:p-10 flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-5 text-red-600 dark:text-red-400">
                  <AlertCircle size={28} />
                </div>
                <h1 className="text-xl font-semibold text-surface-900 dark:text-surface-100 tracking-tight">
                  Unable to load file
                </h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 max-w-sm leading-relaxed">
                  {errorMessage || 'An unexpected error occurred while fetching file details.'}
                </p>
                <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="macos-btn-primary text-sm gap-1.5 min-h-[42px]"
                  >
                    <RefreshCw size={15} />
                    <span>Try Again</span>
                  </button>
                  <Link to="/" className="macos-btn-secondary text-sm gap-1.5 min-h-[42px]">
                    <ArrowLeft size={15} />
                    <span>Back to CopyIt</span>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {status === 'ready' && file && (
            <div className="macos-window animate-scale-in">
              <MacosWindowHeader
                title="CopyIt — Shared Public File"
                badge={
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium text-[#176B48] dark:text-[#5cb98e] bg-[#E1F3E9] dark:bg-[#176B48]/25 border border-[#22A06B]/20">
                    <Globe size={11} />
                    Public File
                  </span>
                }
              />

              <div className="p-5 sm:p-9 bg-white dark:bg-[#131E18]">
                <div className="flex flex-col items-center text-center min-w-0">
                  {/* File-type icon */}
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#E1F3E9] dark:bg-[#176B48]/20 border border-[#22A06B]/20 flex items-center justify-center text-[#176B48] dark:text-[#52C58F] mb-4 sm:mb-5 shadow-xs">
                    <ShareFileIcon mimeType={file.mime_type} fileName={file.file_name} />
                  </div>

                  {/* Original filename */}
                  <h1 className="text-base sm:text-xl font-bold text-surface-900 dark:text-surface-100 break-words [overflow-wrap:anywhere] w-full max-w-full leading-snug">
                    {file.file_name}
                  </h1>

                  {/* Metadata chips: file type, file size, upload date */}
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs text-surface-500 dark:text-surface-400">
                    <span className="uppercase font-semibold px-2.5 py-0.5 rounded-full bg-[#E1F3E9] dark:bg-[#176B48]/25 text-[#176B48] dark:text-[#52C58F] border border-[#22A06B]/20">
                      {getFileExtLabel(file.file_name)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 font-medium">
                      {formatFileSize(file.file_size)}
                    </span>
                    <span>•</span>
                    <span>{formatFileDate(file.created_at)}</span>
                  </div>

                  {/* Primary Download + Copy Link actions */}
                  <div className="mt-6 sm:mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 w-full">
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className="macos-btn-primary min-h-[44px] py-3 px-6 justify-center gap-2 text-sm"
                    >
                      {downloading ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Downloading...</span>
                        </>
                      ) : (
                        <>
                          <Download size={16} />
                          <span>Download File</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="macos-btn-secondary min-h-[44px] py-3 px-5 justify-center gap-2 text-sm"
                    >
                      {copiedLink ? (
                        <>
                          <Check size={16} className="text-[#22A06B]" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 size={16} />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer link back to CopyIt homepage */}
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[#DCE8E0] dark:border-[rgba(220,232,224,0.1)] bg-[#FAFCFB] dark:bg-[#111A15] flex flex-wrap items-center justify-between gap-2 text-xs">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 font-medium text-[#176B48] dark:text-[#52C58F] hover:underline"
                >
                  <ArrowLeft size={14} />
                  <span>Back to CopyIt Homepage</span>
                </Link>
                <Link
                  to="/files"
                  className="text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 transition-colors"
                >
                  View all public files
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-[1200px] mx-auto px-3 sm:px-8 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] border-t border-[#DCE8E0] dark:border-[rgba(220,232,224,0.1)]">
        <p className="text-center text-xs text-surface-500 dark:text-surface-400">
          Powered by CopyIt — Publish and copy formatted content
        </p>
      </footer>
    </div>
  );
}
