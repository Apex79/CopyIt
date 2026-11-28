import { useEffect, useRef, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { Navbar } from '../components/public/Navbar';

interface ViewSnapshot {
  key: string;
  node: React.ReactNode;
}

function getPublicRouteRank(pathname: string): number {
  if (pathname === '/files' || pathname === '/public-files') return 1;
  return 0;
}

export function PublicLayout() {
  const location = useLocation();
  const outlet = useOutlet();

  const [prevView, setPrevView] = useState<ViewSnapshot | null>(null);
  const [direction, setDirection] = useState<'forward' | 'backward' | null>(null);

  const prevPathRef = useRef(location.pathname);
  const prevOutletRef = useRef(outlet);

  // Preload PublicFilesPage so horizontal tab slides have no Suspense flash
  useEffect(() => {
    void import('./PublicFilesPage');
  }, []);

  useEffect(() => {
    const prevPath = prevPathRef.current;
    const nextPath = location.pathname;

    if (prevPath !== nextPath) {
      const prevRank = getPublicRouteRank(prevPath);
      const nextRank = getPublicRouteRank(nextPath);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!prefersReducedMotion && prevRank !== nextRank) {
        const dir = nextRank > prevRank ? 'forward' : 'backward';
        setPrevView({
          key: prevPath,
          node: prevOutletRef.current,
        });
        setDirection(dir);
        window.scrollTo(0, 0);

        const timer = setTimeout(() => {
          setPrevView(null);
          setDirection(null);
        }, 260);

        prevPathRef.current = nextPath;
        prevOutletRef.current = outlet;
        return () => clearTimeout(timer);
      } else {
        setPrevView(null);
        setDirection(null);
        prevPathRef.current = nextPath;
        prevOutletRef.current = outlet;
        window.scrollTo(0, 0);
      }
    } else {
      prevOutletRef.current = outlet;
    }
  }, [location.pathname, outlet]);

  return (
    <div className="min-h-dvh bg-surface-50 dark:bg-surface-950 flex flex-col">
      {/* Stationary public navbar with Published Document / Public Files tabs */}
      <Navbar />

      {/* Content area with horizontal directional slide transition */}
      <div className="flex-1 relative overflow-x-clip">
        {prevView && direction && (
          <div
            key={`prev-${prevView.key}`}
            className={`absolute top-0 left-0 w-full ${
              direction === 'forward' ? 'admin-slide-out-left' : 'admin-slide-out-right'
            }`}
            aria-hidden="true"
          >
            {prevView.node}
          </div>
        )}

        <div
          key={`current-${location.pathname}`}
          className={`relative w-full ${
            direction === 'forward'
              ? 'admin-slide-in-right'
              : direction === 'backward'
              ? 'admin-slide-in-left'
              : ''
          }`}
        >
          {outlet}
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-[1200px] mx-auto px-3 sm:px-8 lg:px-10 py-5 sm:py-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[#DCE8E0] dark:border-[rgba(220,232,224,0.1)]">
        <p className="text-center text-xs text-surface-500 dark:text-surface-400">
          Powered by CopyIt — Publish and copy formatted content
        </p>
      </footer>
    </div>
  );
}
