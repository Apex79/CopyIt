import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { getBrandedShareUrl, getPublicFileUrl } from '../lib/fileUtils';
import {
  uploadFileToStorage,
  triggerBlobDownloadFromUrl,
  deleteSingleFileFromStorage,
  bulkDeleteAllFilesFromStorage,
  transferFileBetweenBuckets,
  type DeleteAllResult,
} from '../lib/storageOperations';
import type { PrivateFile, PublicFile } from '../types';

const PUBLIC_SAFE_COLUMNS = 'id, file_name, storage_path, file_size, mime_type, created_at';

export function usePublicFiles(options?: { mode?: 'public' | 'admin' }) {
  const mode = options?.mode ?? 'public';
  const [files, setFiles] = useState<PublicFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Anonymous visitors only request public-safe columns (never created_by or updated_at)
      const columns = mode === 'admin' ? '*' : PUBLIC_SAFE_COLUMNS;
      const { data, error: fetchError } = await supabase
        .from('public_files')
        .select(columns)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setFiles((data as unknown as PublicFile[]) || []);
    } catch (err) {
      console.error('Error fetching public files:', err);
      setError('Unable to load public files. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  const uploadFile = useCallback(
    async (file: File): Promise<PublicFile> => {
      if (mode !== 'admin') {
        throw new Error('Unauthorized upload attempt.');
      }
      const data = await uploadFileToStorage<PublicFile>({
        bucket: 'public-files',
        table: 'public_files',
        folderPrefix: 'public',
        userColumn: 'created_by',
        file,
      });
      setFiles((prev) => [data, ...prev]);
      return data;
    },
    [mode]
  );

  const getShareLink = useCallback((file: PublicFile): string => {
    return getBrandedShareUrl(file.id);
  }, []);

  const downloadFile = useCallback(async (file: PublicFile): Promise<void> => {
    try {
      const downloadUrl = getPublicFileUrl(file.storage_path, {
        download: file.file_name,
      });
      await triggerBlobDownloadFromUrl(downloadUrl, file.file_name);
    } catch (err) {
      console.error('Public file download error:', err);
      throw new Error('Unable to download this file. Please try again.');
    }
  }, []);

  const deleteFile = useCallback(
    async (file: PublicFile): Promise<void> => {
      if (mode !== 'admin') {
        throw new Error('Unauthorized delete attempt.');
      }
      await deleteSingleFileFromStorage({
        bucket: 'public-files',
        table: 'public_files',
        id: file.id,
        storagePath: file.storage_path,
      });
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    },
    [mode]
  );

  const deleteAllFiles = useCallback(
    async (onProgress?: (deleted: number, total: number) => void): Promise<DeleteAllResult> => {
      if (mode !== 'admin') {
        throw new Error('Unauthorized delete attempt.');
      }
      const result = await bulkDeleteAllFilesFromStorage<PublicFile>({
        bucket: 'public-files',
        table: 'public_files',
        onProgress,
        onBatchDeleted: (deletedIds) => {
          setFiles((prev) => prev.filter((f) => !deletedIds.includes(f.id)));
        },
      });
      await fetchFiles();
      return result;
    },
    [fetchFiles, mode]
  );

  const moveToPrivate = useCallback(
    async (file: PublicFile): Promise<{ transferred: PrivateFile; warning?: string }> => {
      if (mode !== 'admin') {
        throw new Error('Unauthorized move attempt.');
      }
      const result = await transferFileBetweenBuckets<PublicFile, PrivateFile>({
        file,
        fromBucket: 'public-files',
        fromTable: 'public_files',
        toBucket: 'private-files',
        toTable: 'private_files',
        destPrefix: 'private',
        toUserColumn: 'uploaded_by',
      });
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      return result;
    },
    [mode]
  );

  return {
    files,
    loading,
    error,
    fetchFiles,
    uploadFile,
    downloadFile,
    getShareLink,
    deleteFile,
    deleteAllFiles,
    moveToPrivate,
  };
}
