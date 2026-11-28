import { usePrivateFiles } from '../../hooks/usePrivateFiles';
import { AdminFilesManager } from './AdminFilesManager';

interface PrivateFilesManagerProps {
  isActive?: boolean;
  onAfterTransfer?: () => Promise<void>;
}

export function PrivateFilesManager({
  isActive = true,
  onAfterTransfer,
}: PrivateFilesManagerProps = {}) {
  const {
    files,
    loading,
    error,
    fetchFiles,
    uploadFile,
    downloadFile,
    deleteFile,
    deleteAllFiles,
    moveToPublic,
  } = usePrivateFiles();

  return (
    <AdminFilesManager
      scope="private"
      isActive={isActive}
      files={files}
      loading={loading}
      error={error}
      onRefresh={fetchFiles}
      onUploadFile={uploadFile}
      onDownloadFile={downloadFile}
      onDeleteFile={deleteFile}
      onDeleteAllFiles={deleteAllFiles}
      onMoveFile={moveToPublic}
      onAfterTransfer={onAfterTransfer ?? fetchFiles}
    />
  );
}
