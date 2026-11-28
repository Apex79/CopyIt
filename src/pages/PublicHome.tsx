import { DocumentViewer } from '../components/public/DocumentViewer';
import { CopyButton } from '../components/public/CopyButton';
import { EmptyState } from '../components/public/EmptyState';
import { DocumentSkeleton } from '../components/shared/LoadingStates';
import { usePublishedDocument } from '../hooks/useDocuments';

export function PublicHome() {
  const { document, loading, error } = usePublishedDocument();

  return (
    <main className="w-full max-w-[1200px] mx-auto px-3 sm:px-8 lg:px-10 py-4 sm:py-10">
      {/* Loading state */}
      {loading && <DocumentSkeleton />}

      {/* Error state */}
      {!loading && error && (
        <div className="macos-card p-12 text-center max-w-lg mx-auto my-16">
          <p className="text-surface-600 dark:text-surface-400 font-medium">{error}</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && !document && <EmptyState />}

      {/* Published Document macOS Window */}
      {!loading && !error && document && (
        <>
          <DocumentViewer document={document} />

          {/* Floating copy button for fast access while scrolling */}
          <CopyButton htmlContent={document.content || ''} variant="floating" />
        </>
      )}
    </main>
  );
}
