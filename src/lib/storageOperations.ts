import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getFileExt, getMimeTypeFromFileName } from './fileUtils';
import type { PrivateFile, PublicFile, UploadErrorDetails } from '../types';

export class FileStorageUploadError extends Error {
  public details: UploadErrorDetails;

  constructor(message: string, details: UploadErrorDetails) {
    super(message);
    this.name = 'FileStorageUploadError';
    this.details = details;
  }
}

export interface DeleteAllResult {
  deletedCount: number;
  failedCount: number;
  error?: string;
}

export interface FileTransferError extends Error {
  warning?: string;
  partialSuccess?: boolean;
}

export type StorageBucketName = 'private-files' | 'public-files';
export type FileTableName = 'private_files' | 'public_files';

function isNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = String((err as Record<string, unknown>).message || '').toLowerCase();
  const name = String((err as Record<string, unknown>).name || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('aborted') ||
    msg.includes('timeout') ||
    msg.includes('connection') ||
    name.includes('network') ||
    name.includes('abort')
  );
}

export function buildUniqueStoragePath(prefix: string, fileName: string): string {
  const timestamp = Date.now();
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${prefix}/${timestamp}_${suffix}_${safeName}`;
}

export async function ensureActiveAdminSession(): Promise<Session> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  let activeSession = sessionData?.session;

  if (sessionError || !activeSession) {
    const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError || !refreshData?.session) {
      const authMsg =
        refreshError?.message || sessionError?.message || 'No active session found.';
      throw new Error(authMsg);
    }
    activeSession = refreshData.session;
  }

  return activeSession;
}

export async function triggerBlobDownloadFromUrl(
  url: string,
  fileName: string
): Promise<void> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    window.URL.revokeObjectURL(blobUrl);
  }, 1000);
}

export async function uploadFileToStorage<T extends PrivateFile | PublicFile>(params: {
  bucket: StorageBucketName;
  table: FileTableName;
  folderPrefix: string;
  userColumn: 'uploaded_by' | 'created_by';
  file: File;
}): Promise<T> {
  const { bucket, table, folderPrefix, userColumn, file } = params;
  const fileExt = getFileExt(file.name);
  const detectedMime =
    file.type || getMimeTypeFromFileName(file.name) || 'application/octet-stream';

  console.info(`[${bucket}] Preparing upload:`, {
    name: file.name,
    type: file.type,
    detectedMime,
    size: file.size,
    lastModified: file.lastModified,
    extension: fileExt,
  });

  // 1. Session verification and auto-refresh
  let activeSession: Session;
  try {
    activeSession = await ensureActiveAdminSession();
  } catch (err) {
    const authMsg = err instanceof Error ? err.message : 'No active session found.';
    console.error(`[${bucket}] Auth check failed:`, authMsg);
    throw new FileStorageUploadError(
      'Your session has expired. Please sign in again.',
      {
        fileName: file.name,
        fileType: detectedMime,
        fileSize: file.size,
        lastModified: file.lastModified,
        fileExtension: fileExt,
        stage: 'auth_check',
        errorMessage: authMsg,
        errorName: 'AuthSessionError',
        statusCode: 401,
        timestamp: new Date().toISOString(),
      }
    );
  }

  // 2. File reading & memory detachment (prevents Android Scoped Storage stream locks)
  let uploadPayload: File | Blob = file;
  try {
    const buffer = await file.arrayBuffer();
    uploadPayload = new File([buffer], file.name, {
      type: detectedMime,
      lastModified: file.lastModified,
    });
  } catch (readErr: unknown) {
    console.warn(`[${bucket}] File memory read warning (falling back to original handle):`, readErr);
    if (
      readErr instanceof Error &&
      (readErr.name === 'NotReadableError' || readErr.name === 'SecurityError')
    ) {
      throw new FileStorageUploadError(
        'Could not read this file from your device. Please check device permissions and try again.',
        {
          fileName: file.name,
          fileType: detectedMime,
          fileSize: file.size,
          lastModified: file.lastModified,
          fileExtension: fileExt,
          stage: 'file_read',
          errorMessage: readErr.message,
          errorName: readErr.name,
          timestamp: new Date().toISOString(),
        }
      );
    }
    uploadPayload = file;
  }

  const path = buildUniqueStoragePath(folderPrefix, file.name);

  // 3. Upload to Supabase Storage with single retry for mobile network glitches
  let { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, uploadPayload, {
      cacheControl: '3600',
      contentType: detectedMime,
      upsert: false,
    });

  if (uploadError && isNetworkError(uploadError)) {
    console.warn(`[${bucket}] Storage upload network error, retrying in 1s...`, uploadError);
    await new Promise((r) => setTimeout(r, 1000));
    const retryResult = await supabase.storage
      .from(bucket)
      .upload(path, uploadPayload, {
        cacheControl: '3600',
        contentType: detectedMime,
        upsert: false,
      });
    uploadError = retryResult.error;
  }

  if (uploadError) {
    const rawErr = uploadError as unknown as Record<string, unknown>;
    const statusCode =
      (rawErr.statusCode as string | number) || (rawErr.status as string | number);
    const httpStatus = typeof rawErr.status === 'number' ? rawErr.status : undefined;

    console.error(`[${bucket}] Storage upload failed:`, {
      message: uploadError.message,
      name: uploadError.name,
      statusCode,
      httpStatus,
      error: uploadError,
    });

    let userMsg = 'Failed to upload file to storage.';
    if (isNetworkError(uploadError)) {
      userMsg =
        'Network connection interrupted or timed out. Please check your internet connection and try again.';
    } else if (
      String(uploadError.message).toLowerCase().includes('row-level security') ||
      String(statusCode) === '403'
    ) {
      userMsg =
        'Upload permission denied. Your session may have expired or lacks administrator authorization.';
    } else if (
      String(statusCode) === '413' ||
      String(uploadError.message).toLowerCase().includes('too large')
    ) {
      userMsg = 'The file exceeds the storage size limit (50MB).';
    } else if (uploadError.message) {
      userMsg = `Storage error: ${uploadError.message}`;
    }

    throw new FileStorageUploadError(userMsg, {
      fileName: file.name,
      fileType: detectedMime,
      fileSize: file.size,
      lastModified: file.lastModified,
      fileExtension: fileExt,
      stage: 'storage_upload',
      errorMessage: uploadError.message || 'Storage upload failed',
      errorName: uploadError.name || 'StorageError',
      statusCode,
      httpStatus,
      timestamp: new Date().toISOString(),
    });
  }

  // 4. Insert metadata into database table
  const insertPayload = {
    file_name: file.name,
    storage_path: path,
    file_size: file.size,
    mime_type: detectedMime,
    [userColumn]: activeSession.user.id,
  };

  const { data, error: insertError } = await supabase
    .from(table)
    .insert(insertPayload)
    .select()
    .single();

  if (insertError) {
    await supabase.storage.from(bucket).remove([path]);
    console.error(`[${bucket}] DB metadata insert failed:`, insertError);

    let userMsg = 'File uploaded to storage, but failed to save metadata to database.';
    if (insertError.message?.toLowerCase().includes('row-level security')) {
      userMsg =
        'Database permission denied: administrator authorization required. Please sign in again.';
    } else if (insertError.message) {
      userMsg = `Database error: ${insertError.message}`;
    }

    throw new FileStorageUploadError(userMsg, {
      fileName: file.name,
      fileType: detectedMime,
      fileSize: file.size,
      lastModified: file.lastModified,
      fileExtension: fileExt,
      stage: 'db_insert',
      errorMessage: insertError.message,
      errorName: insertError.code || 'PostgrestError',
      statusCode: insertError.code,
      timestamp: new Date().toISOString(),
    });
  }

  return data as T;
}

export async function deleteSingleFileFromStorage(params: {
  bucket: StorageBucketName;
  table: FileTableName;
  id: string;
  storagePath: string;
}): Promise<void> {
  const { bucket, table, id, storagePath } = params;

  const { error: storageError } = await supabase.storage
    .from(bucket)
    .remove([storagePath]);

  if (storageError) {
    console.error(`[${bucket}] Storage delete error:`, storageError);
    throw new Error('Failed to delete file from storage.');
  }

  const { error: dbError } = await supabase.from(table).delete().eq('id', id);

  if (dbError) {
    console.error(`[${table}] DB delete error:`, dbError);
    throw new Error('Failed to delete file record.');
  }
}

async function discoverExistingStoragePaths(
  bucket: StorageBucketName,
  seedFolders: string[]
): Promise<{ existingPaths: Set<string>; canListStorage: boolean }> {
  const existingPaths = new Set<string>();
  const visitedFolders = new Set<string>();
  const folderQueue: string[] = Array.from(new Set(['', ...seedFolders]));

  try {
    while (folderQueue.length > 0) {
      const folder = folderQueue.shift()!;
      if (visitedFolders.has(folder)) continue;
      visitedFolders.add(folder);

      let offset = 0;
      const limit = 1000;
      let hasMoreStorage = true;

      while (hasMoreStorage) {
        const { data: storageList, error: listErr } = await supabase.storage
          .from(bucket)
          .list(folder, { limit, offset });

        if (listErr) {
          console.warn(`[${bucket}] Could not list bucket folder "${folder}":`, listErr);
          return { existingPaths, canListStorage: false };
        }

        if (storageList && storageList.length > 0) {
          for (const item of storageList) {
            const fullPath = folder ? `${folder}/${item.name}` : item.name;
            if (item.id === null) {
              // Subfolder placeholder in Supabase Storage
              if (!visitedFolders.has(fullPath)) {
                folderQueue.push(fullPath);
              }
            } else {
              existingPaths.add(fullPath);
            }
          }
          if (storageList.length < limit) {
            hasMoreStorage = false;
          } else {
            offset += limit;
          }
        } else {
          hasMoreStorage = false;
        }
      }
    }

    return { existingPaths, canListStorage: true };
  } catch (err) {
    console.warn(`[${bucket}] Storage listing failed, falling back to direct removal:`, err);
    return { existingPaths, canListStorage: false };
  }
}

export async function bulkDeleteAllFilesFromStorage<T extends { id: string; storage_path: string }>(
  params: {
    bucket: StorageBucketName;
    table: FileTableName;
    onProgress?: (deleted: number, total: number) => void;
    onBatchDeleted?: (deletedIds: string[]) => void;
  }
): Promise<DeleteAllResult> {
  const { bucket, table, onProgress, onBatchDeleted } = params;

  // 1. Fetch all records from database with pagination (>1000 records safe)
  let allRecords: T[] = [];
  let from = 0;
  const pageSize = 1000;
  let hasMore = true;

  try {
    while (hasMore) {
      const { data, error: fetchErr } = await supabase
        .from(table)
        .select('id, storage_path')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (fetchErr) {
        console.error(`[${table}] Error fetching files for bulk delete:`, fetchErr);
        throw new Error(fetchErr.message || 'Failed to list files for deletion.');
      }

      if (data && data.length > 0) {
        allRecords = allRecords.concat(data as T[]);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      } else {
        hasMore = false;
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to query file records.';
    return { deletedCount: 0, failedCount: 0, error: msg };
  }

  if (allRecords.length === 0) {
    return { deletedCount: 0, failedCount: 0 };
  }

  const total = allRecords.length;
  let deletedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;

  // 2. Recursively discover existing Storage objects to handle stale metadata cleanly
  const distinctFolders = Array.from(
    new Set(
      allRecords.map((f) =>
        f.storage_path && f.storage_path.includes('/')
          ? f.storage_path.substring(0, f.storage_path.lastIndexOf('/'))
          : ''
      )
    )
  );

  const { existingPaths, canListStorage } = await discoverExistingStoragePaths(
    bucket,
    distinctFolders
  );

  // 3. Batch remove in chunks of 50
  const BATCH_SIZE = 50;
  for (let i = 0; i < allRecords.length; i += BATCH_SIZE) {
    const batch = allRecords.slice(i, i + BATCH_SIZE);
    let validIdsForDbDelete: string[] = [];

    if (canListStorage) {
      const filesNeedingStorageRemoval: T[] = [];
      const filesAlreadyRemovedFromStorage: T[] = [];

      for (const file of batch) {
        if (file.storage_path && existingPaths.has(file.storage_path)) {
          filesNeedingStorageRemoval.push(file);
        } else {
          filesAlreadyRemovedFromStorage.push(file);
        }
      }

      const pathsToRemove = filesNeedingStorageRemoval
        .map((f) => f.storage_path)
        .filter(Boolean);

      if (pathsToRemove.length > 0) {
        const { error: storageErr } = await supabase.storage
          .from(bucket)
          .remove(pathsToRemove);

        if (storageErr) {
          console.error(`[${bucket}] Storage bulk remove batch error:`, storageErr);
          failedCount += filesNeedingStorageRemoval.length;
          lastError = storageErr.message || 'Storage deletion failed';
        } else {
          validIdsForDbDelete.push(...filesNeedingStorageRemoval.map((f) => f.id));
        }
      }

      validIdsForDbDelete.push(...filesAlreadyRemovedFromStorage.map((f) => f.id));
    } else {
      const batchPaths = batch.map((f) => f.storage_path).filter(Boolean);
      const { error: storageErr } = await supabase.storage
        .from(bucket)
        .remove(batchPaths);

      if (storageErr) {
        console.error(`[${bucket}] Storage bulk remove batch error:`, storageErr);
        failedCount += batch.length;
        lastError = storageErr.message || 'Storage deletion failed';
        continue;
      } else {
        validIdsForDbDelete = batch.map((f) => f.id);
      }
    }

    if (validIdsForDbDelete.length === 0) continue;

    const { error: dbErr } = await supabase
      .from(table)
      .delete()
      .in('id', validIdsForDbDelete);

    if (dbErr) {
      console.error(`[${table}] DB metadata batch delete error:`, dbErr);
      failedCount += validIdsForDbDelete.length;
      lastError = dbErr.message
        ? `Storage objects removed, but metadata records could not be deleted: ${dbErr.message}`
        : 'Storage objects removed, but database metadata could not be deleted.';
    } else {
      deletedCount += validIdsForDbDelete.length;
      onBatchDeleted?.(validIdsForDbDelete);
      onProgress?.(deletedCount, total);
    }
  }

  return { deletedCount, failedCount, error: lastError };
}

/**
 * Safely transfers a file between Private Storage and Public Storage in 7 verified stages.
 * Never deletes the source object or metadata before destination verification and metadata creation succeed.
 */
export async function transferFileBetweenBuckets<
  TSource extends PrivateFile | PublicFile,
  TDest extends PrivateFile | PublicFile
>(params: {
  file: TSource;
  fromBucket: StorageBucketName;
  fromTable: FileTableName;
  toBucket: StorageBucketName;
  toTable: FileTableName;
  destPrefix: string;
  toUserColumn: 'uploaded_by' | 'created_by';
}): Promise<{ transferred: TDest; warning?: string }> {
  const {
    file,
    fromBucket,
    fromTable,
    toBucket,
    toTable,
    destPrefix,
    toUserColumn,
  } = params;

  // Stage 1: Validate administrator session, source DB record, and source storage object
  let activeSession: Session;
  try {
    activeSession = await ensureActiveAdminSession();
  } catch {
    throw new Error('Your administrator session has expired. Please sign in again.');
  }

  const { data: sourceRow, error: sourceRowErr } = await supabase
    .from(fromTable)
    .select('id, file_name, storage_path, file_size, mime_type')
    .eq('id', file.id)
    .maybeSingle();

  if (sourceRowErr) {
    throw new Error(`Failed to verify source file record: ${sourceRowErr.message}`);
  }
  if (!sourceRow) {
    throw new Error('Source file record no longer exists. Refreshing file list.');
  }

  const { data: sourceExists, error: sourceExistsErr } = await supabase.storage
    .from(fromBucket)
    .exists(sourceRow.storage_path);

  if (sourceExistsErr || !sourceExists) {
    throw new Error(
      `Source file object could not be found in ${fromBucket}. Transfer aborted with no changes made.`
    );
  }

  // Stage 2: Transfer object to a unique destination path
  const destPath = buildUniqueStoragePath(destPrefix, sourceRow.file_name);
  const { error: copyError } = await supabase.storage
    .from(fromBucket)
    .copy(sourceRow.storage_path, destPath, { destinationBucket: toBucket });

  if (copyError) {
    // Fallback to explicit download + upload if cross-bucket copy fails in Storage API
    const { data: downloadedBlob, error: dlErr } = await supabase.storage
      .from(fromBucket)
      .download(sourceRow.storage_path);

    if (dlErr || !downloadedBlob) {
      throw new Error(
        `Failed to transfer file to ${toBucket}: ${copyError.message || dlErr?.message || 'Unknown storage error'}. Original file remains intact in ${fromBucket}.`
      );
    }

    const { error: uploadErr } = await supabase.storage
      .from(toBucket)
      .upload(destPath, downloadedBlob, {
        cacheControl: '3600',
        contentType: sourceRow.mime_type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(
        `Failed to write file into ${toBucket}: ${uploadErr.message}. Original file remains intact in ${fromBucket}.`
      );
    }
  }

  // Stage 3: Verify the destination object before proceeding
  const { data: destInfo, error: destInfoErr } = await supabase.storage
    .from(toBucket)
    .info(destPath);

  let verified = !destInfoErr && Boolean(destInfo);
  if (verified && sourceRow.file_size > 0 && destInfo?.size != null) {
    if (destInfo.size !== sourceRow.file_size) {
      verified = false;
    }
  }

  if (!verified) {
    // Fallback existence check in case metadata info endpoint returned transient error
    const { data: destExists } = await supabase.storage.from(toBucket).exists(destPath);
    if (!destExists) {
      await supabase.storage.from(toBucket).remove([destPath]);
      throw new Error(
        `Destination object verification failed in ${toBucket}. Any partial destination file was cleaned up; original file remains safely in ${fromBucket}.`
      );
    }
  }

  // Stage 4: Create destination metadata row
  const { data: insertedRow, error: insertErr } = await supabase
    .from(toTable)
    .insert({
      file_name: sourceRow.file_name,
      storage_path: destPath,
      file_size: sourceRow.file_size,
      mime_type: sourceRow.mime_type,
      [toUserColumn]: activeSession.user.id,
    })
    .select()
    .single();

  if (insertErr || !insertedRow) {
    // Rollback destination object so no orphan remains
    const { error: rollbackObjErr } = await supabase.storage
      .from(toBucket)
      .remove([destPath]);
    const rollbackNote = rollbackObjErr
      ? `Destination object cleanup also failed (${rollbackObjErr.message}).`
      : 'Destination object was cleanly rolled back.';
    throw new Error(
      `Failed to save metadata in ${toTable}: ${insertErr?.message || 'Insert failed'}. ${rollbackNote} Original file remains intact in ${fromBucket}.`
    );
  }

  // Stage 5: Remove source object (ONLY after destination object and metadata are verified!)
  const { error: removeSourceObjErr } = await supabase.storage
    .from(fromBucket)
    .remove([sourceRow.storage_path]);

  if (removeSourceObjErr) {
    // Attempt to roll back the new destination row and destination object to prevent split state
    const { error: rbMetaErr } = await supabase
      .from(toTable)
      .delete()
      .eq('id', (insertedRow as TDest).id);
    const { error: rbObjErr } = await supabase.storage
      .from(toBucket)
      .remove([destPath]);

    const rollbackSucceeded = !rbMetaErr && !rbObjErr;

    if (fromBucket === 'public-files') {
      const stateMsg = rollbackSucceeded
        ? 'The move to Private Storage was rolled back cleanly.'
        : 'A copy may exist in both Private and Public Storage.';
      throw new Error(
        `WARNING: Failed to remove the object from Public Storage (${removeSourceObjErr.message}). The file may still be publicly accessible at its public URL. ${stateMsg}`
      );
    }

    const stateMsg = rollbackSucceeded
      ? 'The move to Public Storage was rolled back cleanly and the file remains only in Private Storage.'
      : 'A copy remains in both Private and Public Storage.';
    throw new Error(
      `Failed to remove the source object from Private Storage (${removeSourceObjErr.message}). ${stateMsg}`
    );
  }

  // Stage 6: Remove source metadata row
  const { error: removeSourceMetaErr } = await supabase
    .from(fromTable)
    .delete()
    .eq('id', sourceRow.id);

  if (removeSourceMetaErr) {
    // Source storage object is already removed and destination is complete; do NOT delete destination.
    return {
      transferred: insertedRow as TDest,
      warning: `File moved to ${toBucket} and source object removed, but stale metadata in ${fromTable} could not be deleted (${removeSourceMetaErr.message}).`,
    };
  }

  return { transferred: insertedRow as TDest };
}
