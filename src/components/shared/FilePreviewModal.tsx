import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  Link2,
  Check,
  AlertCircle,
  FileWarning,
  Eye,
  FileText,
  File as FileIcon,
  Image as ImageIcon,
  Video,
  Archive,
  Code,
  Music,
} from 'lucide-react';
import {
  formatFileSize,
  getFileExt,
  getFileExtLabel,
  getPreviewCategory,
  getPublicFileUrl,
} from '../../lib/fileUtils';
import type { PublicFile } from '../../types';

const MAX_TEXT_PREVIEW_BYTES = 2 * 1024 * 1024; // 2 MB cap for inline text preview
const MAX_PDF_PREVIEW_PAGES = 30;

function PreviewHeaderIcon({
  mimeType,
  fileName,
}: {
  mimeType: string;
  fileName: string;
}) {
  const mime = (mimeType || '').toLowerCase();
  const ext = getFileExt(fileName);
  if (mime.startsWith('image/')) return <ImageIcon size={18} />;
  if (mime.startsWith('video/')) return <Video size={18} />;
  if (mime.startsWith('audio/')) return <Music size={18} />;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return <Archive size={18} />;
  if (
    [
      'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'cs',
      'rb', 'go', 'rs', 'php', 'html', 'css', 'json', 'xml', 'yaml', 'yml',
      'sh', 'bat', 'sql',
    ].includes(ext)
  ) {
    return <Code size={18} />;
  }
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'csv'].includes(ext)) {
    return <FileText size={18} />;
  }
  return <FileIcon size={18} />;
}

interface FilePreviewModalProps {
  file: PublicFile | null;
  onClose: () => void;
  onDownload: (file: PublicFile) => void;
  onCopyLink: (file: PublicFile) => Promise<boolean> | boolean;
  downloading?: boolean;
}

export function FilePreviewModal(props: FilePreviewModalProps) {
  if (!props.file) return null;
  return <FilePreviewModalInner key={props.file.id} {...props} file={props.file} />;
}

function FilePreviewModalInner({
  file,
  onClose,
  onDownload,
  onCopyLink,
  downloading = false,
}: Omit<FilePreviewModalProps, 'file'> & { file: PublicFile }) {
  const category = getPreviewCategory(file.mime_type, file.file_name);

  const [loading, setLoading] = useState(() => Boolean(category));
  const [error, setError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textTruncated, setTextTruncated] = useState(false);
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [pdfRenderedCount, setPdfRenderedCount] = useState<number>(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const pdfContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!category) return;

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    let activeLoadingTask: { destroy: () => Promise<void> } | null = null;
    const containerEl = pdfContainerRef.current;
    const rawUrl = getPublicFileUrl(file.storage_path);

    async function loadPreview() {
      try {
        const res = await fetch(rawUrl, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`Unable to fetch file for preview (HTTP ${res.status}).`);
        }

        if (cancelled) return;

        if (category === 'image') {
          const blob = await res.blob();
          if (cancelled) return;
          if ((blob.type || '').toLowerCase().includes('svg')) {
            throw new Error('SVG files cannot be previewed inline for security reasons.');
          }
          const url = URL.createObjectURL(blob);
          objectUrlToRevoke = url;
          setImageUrl(url);
          setLoading(false);
          return;
        }

        if (category === 'text') {
          const buffer = await res.arrayBuffer();
          if (cancelled) return;
          let view = new Uint8Array(buffer);
          if (view.byteLength > MAX_TEXT_PREVIEW_BYTES) {
            view = view.subarray(0, MAX_TEXT_PREVIEW_BYTES);
            setTextTruncated(true);
          }
          const decoder = new TextDecoder('utf-8', { fatal: false });
          setTextContent(decoder.decode(view));
          setLoading(false);
          return;
        }

        if (category === 'pdf') {
          const buffer = await res.arrayBuffer();
          if (cancelled) return;

          const [pdfjsLib, workerModule] = await Promise.all([
            import('pdfjs-dist'),
            import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
          ]);
          if (cancelled) return;
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

          const loadingTask = pdfjsLib.getDocument({ data: buffer });
          activeLoadingTask = loadingTask;
          const pdfDoc = await loadingTask.promise;
          if (cancelled) {
            await loadingTask.destroy();
            return;
          }

          setPdfPageCount(pdfDoc.numPages);
          const pagesToRender = Math.min(pdfDoc.numPages, MAX_PDF_PREVIEW_PAGES);
          setLoading(false);

          const targetContainer = pdfContainerRef.current;
          if (!targetContainer) {
            await loadingTask.destroy();
            return;
          }

          const containerWidth = Math.max(targetContainer.clientWidth - 8, 200);
          const dpr = Math.min(window.devicePixelRatio || 1, 2);

          for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
            if (cancelled) break;
            const page = await pdfDoc.getPage(pageNum);
            const unscaledViewport = page.getViewport({ scale: 1 });
            const scale = Math.min(containerWidth / unscaledViewport.width, 1.8);
            const viewport = page.getViewport({ scale });

            const pageWrap = document.createElement('div');
            pageWrap.className =
              'max-w-full bg-white rounded-xl shadow-sm border border-[#DCE8E0] dark:border-white/10 overflow-hidden flex flex-col items-center';

            const canvas = document.createElement('canvas');
            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `${Math.floor(viewport.width)}px`;
            canvas.style.height = `${Math.floor(viewport.height)}px`;
            canvas.style.maxWidth = '100%';
            canvas.style.height = 'auto';

            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.scale(dpr, dpr);
              await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            }

            if (cancelled) break;
            pageWrap.appendChild(canvas);

            if (pdfDoc.numPages > 1) {
              const pageLabel = document.createElement('div');
              pageLabel.className =
                'w-full text-center py-1.5 text-[11px] text-surface-500 bg-[#FAFCFB] border-t border-[#DCE8E0] font-mono';
              pageLabel.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;
              pageWrap.appendChild(pageLabel);
            }

            targetContainer.appendChild(pageWrap);
            setPdfRenderedCount(pageNum);
          }

          await pdfDoc.cleanup();
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Preview load error:', err);
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to preview this file. You can download it instead.'
          );
          setLoading(false);
        }
      }
    }

    loadPreview();

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
      if (activeLoadingTask) {
        void activeLoadingTask.destroy();
      }
      if (containerEl) {
        containerEl.innerHTML = '';
      }
    };
  }, [category, file.storage_path]);

  const handleCopy = async () => {
    const ok = await onCopyLink(file);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const modalContent = (
    <div
      className="modal-backdrop z-50 p-2 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-preview-title"
    >
      <div
        className="macos-card w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 py-3 border-b border-[#DCE8E0] dark:border-white/10 bg-[#FAFCFB] dark:bg-[#111A15]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#E1F3E9] dark:bg-[#176B48]/20 flex items-center justify-center text-[#176B48] dark:text-[#52C58F] flex-shrink-0">
              <PreviewHeaderIcon mimeType={file.mime_type} fileName={file.file_name} />
            </div>
            <div className="min-w-0">
              <h3
                id="file-preview-title"
                className="font-semibold text-sm sm:text-base text-surface-900 dark:text-surface-100 truncate"
                title={file.file_name}
              >
                {file.file_name}
              </h3>
              <div className="flex items-center gap-2 text-xs text-surface-500 dark:text-surface-400">
                <span className="uppercase font-medium">
                  {getFileExtLabel(file.file_name)}
                </span>
                <span>•</span>
                <span>{formatFileSize(file.file_size)}</span>
                {category === 'pdf' && pdfPageCount > 0 && (
                  <>
                    <span>•</span>
                    <span>
                      {pdfPageCount} {pdfPageCount === 1 ? 'page' : 'pages'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="macos-btn-secondary text-xs min-h-[36px] min-w-[36px] py-1.5 px-2 sm:px-3 gap-1.5"
              title="Copy public download link"
              aria-label="Copy public download link"
            >
              {copiedLink ? (
                <>
                  <Check size={14} className="text-[#22A06B]" />
                  <span className="hidden sm:inline">Copied</span>
                </>
              ) : (
                <>
                  <Link2 size={14} />
                  <span className="hidden sm:inline">Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDownload(file)}
              disabled={downloading}
              className="macos-btn-primary text-xs min-h-[36px] min-w-[36px] py-1.5 px-2.5 sm:px-3.5 gap-1.5"
              aria-label={downloading ? 'Downloading file' : `Download ${file.file_name}`}
            >
              {downloading ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span className="hidden sm:inline">
                {downloading ? 'Downloading...' : 'Download'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="macos-btn-ghost min-w-[36px] min-h-[36px] p-1.5 justify-center"
              aria-label="Close preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#F4F9F6] dark:bg-[#0D1612]">
          {loading && (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <div className="w-7 h-7 border-2 border-[#22A06B]/30 border-t-[#22A06B] rounded-full animate-spin" />
              <span className="text-sm text-surface-500 dark:text-surface-400">
                Loading preview...
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="py-16 flex flex-col items-center justify-center text-center max-w-md mx-auto gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
                <AlertCircle size={22} />
              </div>
              <p className="text-sm font-medium text-surface-800 dark:text-surface-200">
                {error}
              </p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="macos-btn-primary text-sm mt-1 gap-1.5"
              >
                <Download size={15} />
                Download File
              </button>
            </div>
          )}

          {!loading && !error && !category && (
            <div className="py-16 flex flex-col items-center justify-center text-center max-w-md mx-auto gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <FileWarning size={22} />
              </div>
              <h4 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Inline preview is unavailable for this file type
              </h4>
              <p className="text-xs text-surface-500 dark:text-surface-400 leading-relaxed">
                For safety and compatibility, only common raster images, PDFs, and plain text files are previewed inline. You can safely download this file instead.
              </p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="macos-btn-primary text-sm mt-2 gap-1.5"
              >
                <Download size={15} />
                Download {file.file_name}
              </button>
            </div>
          )}

          {!loading && !error && category === 'image' && imageUrl && (
            <div className="flex items-center justify-center min-h-[240px]">
              <img
                src={imageUrl}
                alt={file.file_name}
                className="max-w-full max-h-[68vh] rounded-xl shadow-md border border-[#DCE8E0] dark:border-white/10 object-contain bg-white dark:bg-[#131E18]"
              />
            </div>
          )}

          {!loading && !error && category === 'text' && textContent !== null && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-surface-500 dark:text-surface-400 px-1">
                <span className="inline-flex items-center gap-1.5">
                  <Eye size={13} className="text-[#22A06B]" />
                  Rendered safely as escaped plain text
                </span>
                {textTruncated && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Showing first 2 MB — download for complete file
                  </span>
                )}
              </div>
              <pre className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#131E18] border border-[#DCE8E0] dark:border-white/10 text-xs sm:text-sm font-mono text-surface-800 dark:text-surface-200 overflow-x-auto whitespace-pre-wrap break-words leading-relaxed shadow-xs">
                <code>{textContent}</code>
              </pre>
            </div>
          )}

          {/* PDF Canvas Mount */}
          {category === 'pdf' && !error && (
            <div className="space-y-4">
              {pdfPageCount > MAX_PDF_PREVIEW_PAGES && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-200 text-center">
                  Showing first {MAX_PDF_PREVIEW_PAGES} of {pdfPageCount} pages. Download the PDF to view all pages.
                </div>
              )}
              <div ref={pdfContainerRef} className="flex flex-col items-center gap-4" />
              {pdfPageCount > 0 &&
                pdfRenderedCount < Math.min(pdfPageCount, MAX_PDF_PREVIEW_PAGES) && (
                  <div className="text-center text-xs text-surface-500 dark:text-surface-400 py-2">
                    Rendering page {pdfRenderedCount + 1} of{' '}
                    {Math.min(pdfPageCount, MAX_PDF_PREVIEW_PAGES)}...
                  </div>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
