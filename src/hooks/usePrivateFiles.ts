import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import {
  FileStorageUploadError,
  uploadFileToStorage,
  triggerBlobDownloadFromUrl,
  deleteSingleFileFromStorage,
  bulkDeleteAllFilesFromStorage,
  transferFileBetweenBuckets,
  type DeleteAllResult,
} from '../lib/storageOperations';
import type { PrivateFile, PublicFile } from '../types';

export { FileStorageUploadError as PrivateFileUploadError };
export type { DeleteAllResult };

export function usePrivateFiles() {
  const [files, setFiles] = useState<PrivateFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('private_files')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setFiles(data || []);
    } catch (err) {
      console.error('Error fetching private files:', err);
      setError('Failed to load files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  const uploadFile = useCallback(async (file: File): Promise<PrivateFile> => {
    const data = await uploadFileToStorage<PrivateFile>({
      bucket: 'private-files',
      table: 'private_files',
      folderPrefix: 'private',
      userColumn: 'uploaded_by',
      file,
    });
    setFiles((prev) => [data, ...prev]);
    return data;
  }, []);

  const downloadFile = useCallback(async (file: PrivateFile): Promise<void> => {
    try {
      const { data, error: signError } = await supabase.storage
        .from('private-files')
        .createSignedUrl(file.storage_path, 60, {
          download: file.file_name,
        });

      if (signError || !data?.signedUrl) {
        console.error('Storage sign error:', signError);
        throw new Error('Unable to download this file. Please try again.');
      }

      await triggerBlobDownloadFromUrl(data.signedUrl, file.file_name);
    } catch (err) {
      console.error('Download error:', err);
      throw new Error('Unable to download this file. Please try again.');
    }
  }, []);

  const deleteFile = useCallback(async (file: PrivateFile): Promise<void> => {
    await deleteSingleFileFromStorage({
      bucket: 'private-files',
      table: 'private_files',
      id: file.id,
      storagePath: file.storage_path,
    });
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
  }, []);

  const deleteAllFiles = useCallback(
    async (onProgress?: (deleted: number, total: number) => void): Promise<DeleteAllResult> => {
      const result = await bulkDeleteAllFilesFromStorage<PrivateFile>({
        bucket: 'private-files',
        table: 'private_files',
        onProgress,
        onBatchDeleted: (deletedIds) => {
          setFiles((prev) => prev.filter((f) => !deletedIds.includes(f.id)));
        },
      });
      await fetchFiles();
      return result;
    },
    [fetchFiles]
  );

  const moveToPublic = useCallback(
    async (file: PrivateFile): Promise<{ transferred: PublicFile; warning?: string }> => {
      const result = await transferFileBetweenBuckets<PrivateFile, PublicFile>({
        file,
        fromBucket: 'private-files',
        fromTable: 'private_files',
        toBucket: 'public-files',
        toTable: 'public_files',
        destPrefix: 'public',
        toUserColumn: 'created_by',
      });
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      return result;
    },
    []
  );

  return {
    files,
    loading,
    error,
    fetchFiles,
    uploadFile,
    downloadFile,
    deleteFile,
    deleteAllFiles,
    moveToPublic,
  };
}
