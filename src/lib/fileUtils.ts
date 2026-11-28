import {
  FileText,
  File as FileIcon,
  Image,
  Video,
  Archive,
  Code,
  Music,
} from 'lucide-react';
import { supabase } from './supabase';

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB (Supabase Storage limit)

export type PreviewCategory = 'image' | 'pdf' | 'text' | null;

const SAFE_RASTER_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'avif',
  'ico',
]);

const SAFE_RASTER_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

/**
 * Active or executable web/script formats that must never be previewed inline as rendered DOM/SVG/HTML.
 */
const ACTIVE_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'svg',
  'svgz',
  'js',
  'mjs',
  'cjs',
  'vbs',
  'swf',
  'hta',
]);

const ACTIVE_MIME_SUBSTRINGS = [
  'text/html',
  'application/xhtml',
  'image/svg',
  'javascript',
  'ecmascript',
];

const SAFE_TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'yaml',
  'yml',
  'log',
  'ini',
  'toml',
  'conf',
  'cfg',
  'env',
  'py',
  'ts',
  'tsx',
  'jsx',
  'css',
  'scss',
  'sass',
  'less',
  'sql',
  'sh',
  'bash',
  'zsh',
  'bat',
  'ps1',
  'c',
  'cpp',
  'h',
  'hpp',
  'cs',
  'java',
  'go',
  'rs',
  'rb',
  'php',
  'kt',
  'swift',
  'dart',
  'r',
  'dockerfile',
  'gitignore',
]);

export function getFileExt(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? (parts.pop()?.toLowerCase() || '') : '';
}

export function getFileExtLabel(fileName: string): string {
  const ext = getFileExt(fileName);
  return ext ? ext.toUpperCase() : 'FILE';
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function formatFileDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getFileIcon(mimeType: string, fileName: string) {
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return Image;
  if (mime.startsWith('video/')) return Video;
  if (mime.startsWith('audio/')) return Music;
  const ext = getFileExt(fileName);
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return Archive;
  if (
    [
      'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'cs',
      'rb', 'go', 'rs', 'php', 'html', 'css', 'json', 'xml', 'yaml', 'yml',
      'sh', 'bat', 'sql',
    ].includes(ext)
  ) {
    return Code;
  }
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'csv'].includes(ext)) return FileText;
  return FileIcon;
}

export function getMimeTypeFromFileName(fileName: string): string {
  const ext = getFileExt(fileName);
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'bmp':
      return 'image/bmp';
    case 'avif':
      return 'image/avif';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    case 'ico':
      return 'image/x-icon';
    case 'pdf':
      return 'application/pdf';
    case 'doc':
      return 'application/msword';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'xls':
      return 'application/vnd.ms-excel';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'ppt':
      return 'application/vnd.ms-powerpoint';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'txt':
      return 'text/plain';
    case 'md':
    case 'markdown':
      return 'text/markdown';
    case 'csv':
      return 'text/csv';
    case 'rtf':
      return 'application/rtf';
    case 'odt':
      return 'application/vnd.oasis.opendocument.text';
    case 'zip':
      return 'application/zip';
    case 'rar':
      return 'application/x-rar-compressed';
    case '7z':
      return 'application/x-7z-compressed';
    case 'tar':
      return 'application/x-tar';
    case 'gz':
      return 'application/gzip';
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'json':
      return 'application/json';
    case 'xml':
      return 'application/xml';
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'js':
    case 'mjs':
    case 'cjs':
      return 'application/javascript';
    case 'ts':
      return 'text/typescript';
    case 'py':
      return 'text/x-python';
    case 'cpp':
    case 'c':
    case 'h':
      return 'text/x-c++src';
    case 'java':
      return 'text/x-java-source';
    case 'sql':
      return 'application/sql';
    default:
      return 'application/octet-stream';
  }
}

export function isPotentiallyActiveFile(mimeType: string, fileName: string): boolean {
  const ext = getFileExt(fileName);
  const mime = (mimeType || '').toLowerCase();
  if (ACTIVE_EXTENSIONS.has(ext)) return true;
  return ACTIVE_MIME_SUBSTRINGS.some((token) => mime.includes(token));
}

export function getPreviewCategory(mimeType: string, fileName: string): PreviewCategory {
  const ext = getFileExt(fileName);
  const mime = (mimeType || '').toLowerCase();

  // Never preview potentially active HTML, JS, SVG, or XML files inline
  if (isPotentiallyActiveFile(mime, fileName) || ext === 'xml' || mime === 'application/xml' || mime === 'text/xml') {
    return null;
  }

  // Safe raster images only
  if (SAFE_RASTER_EXTENSIONS.has(ext) || SAFE_RASTER_MIME_TYPES.has(mime)) {
    return 'image';
  }

  // PDF (rendered safely onto canvas via pdfjs-dist)
  if (ext === 'pdf' || mime === 'application/pdf') {
    return 'pdf';
  }

  // Plain text and non-executable code/data rendered as escaped text
  if (
    SAFE_TEXT_EXTENSIONS.has(ext) ||
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'text/csv' ||
    mime === 'application/json'
  ) {
    return 'text';
  }

  return null;
}

export function getPublicFileUrl(
  storagePath: string,
  options?: { download?: string | boolean }
): string {
  const { data } = supabase.storage
    .from('public-files')
    .getPublicUrl(
      storagePath,
      options?.download ? { download: options.download } : undefined
    );
  return data.publicUrl;
}

/**
 * Generates a CopyIt-branded sharing link on the current deployed domain (/f/:fileId).
 * Never exposes the raw Supabase Storage URL in shared links.
 */
export function getBrandedShareUrl(fileId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  return `${origin}/f/${encodeURIComponent(fileId)}`;
}

export function getIsMac(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /Mac|iPod|iPhone|iPad/.test(navigator.platform || '') ||
    /Macintosh|Mac OS X/.test(navigator.userAgent || '')
  );
}

export function isGenericImageFileName(fileName: string): boolean {
  if (!fileName || !fileName.trim()) return true;
  const name = fileName.trim().toLowerCase();
  if (name === 'blob' || name === 'image' || name === 'untitled') return true;
  return /^image\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name);
}

export function getExtensionFromMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'image/svg+xml':
      return 'svg';
    case 'image/bmp':
      return 'bmp';
    case 'image/avif':
      return 'avif';
    default: {
      const sub = mimeType.split('/')[1];
      return sub ? sub.replace(/[^a-zA-Z0-9]/g, '') : 'png';
    }
  }
}

export function extractClipboardFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];

  const extractedFiles: File[] = [];

  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file) {
        extractedFiles.push(file);
      }
    }
  } else if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          extractedFiles.push(file);
        }
      }
    }
  }

  if (extractedFiles.length === 0) return [];

  const timestamp = Date.now();
  return extractedFiles.map((file, idx) => {
    const isImage = file.type.startsWith('image/');
    if (isImage && isGenericImageFileName(file.name)) {
      const ext = getExtensionFromMime(file.type);
      const newName =
        extractedFiles.length > 1
          ? `pasted-image-${timestamp}-${idx + 1}.${ext}`
          : `pasted-image-${timestamp}.${ext}`;
      return new File([file], newName, { type: file.type || 'image/png' });
    }

    if (!file.name || file.name === 'blob') {
      const ext = file.type
        ? file.type.split('/')[1]?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'
        : 'bin';
      const newName =
        extractedFiles.length > 1
          ? `pasted-file-${timestamp}-${idx + 1}.${ext}`
          : `pasted-file-${timestamp}.${ext}`;
      return new File([file], newName, { type: file.type });
    }

    return file;
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
}
