import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, Globe } from 'lucide-react';
import { usePrivateFiles } from '../hooks/usePrivateFiles';
import { usePublicFiles } from '../hooks/usePublicFiles';
import { AdminFilesManager } from '../components/admin/AdminFilesManager';
import type { StorageScope } from '../types';

export function PrivateFilesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('section');
  const activeScope: StorageScope = rawSection === 'public' ? 'public' : 'private';

  const privateStorage = usePrivateFiles();
  const publicStorage = usePublicFiles({ mode: 'admin' });

  const handleSelectScope = useCallback(
    (scope: StorageScope) => {
      if (scope === 'public') {
        setSearchParams({ section: 'public' });
      } else {
        setSearchParams({});
      }
    },
    [setSearchParams]
  );

  const refreshBothCollections = useCallback(async () => {
    await Promise.all([privateStorage.fetchFiles(), publicStorage.fetchFiles()]);
  }, [privateStorage, publicStorage]);

  return (
    <div className="w-full">
      <main className="max-w-[1200px] mx-auto px-3 sm:px-8 py-5 sm:py-8">
        {/* Secondary segmented storage navigation: Private Files (default) vs Public Files */}
        <div className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div
            role="tablist"
            aria-label="Storage section"
            className="inline-grid grid-cols-2 w-full sm:w-auto sm:min-w-[340px] min-w-0 p-1 rounded-xl border border-[#DCE8E0] dark:border-white/10 bg-white/80 dark:bg-[#14201A]/90 shadow-2xs gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeScope === 'private'}
              onClick={() => handleSelectScope('private')}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] py-2 px-2.5 sm:px-4 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer min-w-0 ${
                activeScope === 'private'
                  ? 'bg-[#E1F3E9] dark:bg-[#176B48]/35 text-[#14553A] dark:text-[#52C58F] font-semibold shadow-2xs'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Lock
                size={14}
                className={
                  activeScope === 'private'
                    ? 'text-[#22A06B] dark:text-[#52C58F] shrink-0'
                    : 'text-surface-400 shrink-0'
                }
              />
              <span className="truncate">Private Files</span>
              <span className="text-[11px] sm:text-xs opacity-75 font-mono shrink-0">
                ({privateStorage.loading ? '…' : privateStorage.files.length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeScope === 'public'}
              onClick={() => handleSelectScope('public')}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] py-2 px-2.5 sm:px-4 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer min-w-0 ${
                activeScope === 'public'
                  ? 'bg-[#E1F3E9] dark:bg-[#176B48]/35 text-[#14553A] dark:text-[#52C58F] font-semibold shadow-2xs'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Globe
                size={14}
                className={
                  activeScope === 'public'
                    ? 'text-[#22A06B] dark:text-[#52C58F] shrink-0'
                    : 'text-surface-400 shrink-0'
                }
              />
              <span className="truncate">Public Files</span>
              <span className="text-[11px] sm:text-xs opacity-75 font-mono shrink-0">
                ({publicStorage.loading ? '…' : publicStorage.files.length})
              </span>
            </button>
          </div>
        </div>

        {/* Active Storage Section */}
        {activeScope === 'private' ? (
          <AdminFilesManager
            scope="private"
            isActive={true}
            files={privateStorage.files}
            loading={privateStorage.loading}
            error={privateStorage.error}
            onRefresh={privateStorage.fetchFiles}
            onUploadFile={privateStorage.uploadFile}
            onDownloadFile={privateStorage.downloadFile}
            onDeleteFile={privateStorage.deleteFile}
            onDeleteAllFiles={privateStorage.deleteAllFiles}
            onMoveFile={privateStorage.moveToPublic}
            onAfterTransfer={refreshBothCollections}
          />
        ) : (
          <AdminFilesManager
            scope="public"
            isActive={true}
            files={publicStorage.files}
            loading={publicStorage.loading}
            error={publicStorage.error}
            onRefresh={publicStorage.fetchFiles}
            onUploadFile={publicStorage.uploadFile}
            onDownloadFile={publicStorage.downloadFile}
            onDeleteFile={publicStorage.deleteFile}
            onDeleteAllFiles={publicStorage.deleteAllFiles}
            onMoveFile={publicStorage.moveToPrivate}
            onAfterTransfer={refreshBothCollections}
            getPublicLink={publicStorage.getShareLink}
          />
        )}
      </main>
    </div>
  );
}
