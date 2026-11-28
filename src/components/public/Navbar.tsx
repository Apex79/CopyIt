import { Link, useLocation } from 'react-router-dom';
import { FileText, Shield, Globe } from 'lucide-react';
import { ThemeToggle } from '../shared/ThemeToggle';
import { InstallButton } from '../shared/InstallButton';

export function Navbar() {
  const location = useLocation();
  const isPublicFiles =
    location.pathname === '/files' || location.pathname === '/public-files';
  const isDocument = !isPublicFiles;

  return (
    <header className="macos-glass sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
      {/* Stationary top bar */}
      <div className="max-w-[1200px] mx-auto px-3 sm:px-8 lg:px-10">
        <div className="flex items-center justify-between h-14 gap-2 min-w-0">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 text-surface-900 dark:text-surface-100 hover:opacity-90 transition-opacity shrink-0"
          >
            <div className="w-7 h-7 rounded-lg bg-[#22A06B] flex items-center justify-center shadow-sm">
              <FileText size={15} className="text-white" />
            </div>
            <span className="font-semibold text-base sm:text-lg tracking-tight">CopyIt</span>
          </Link>

          {/* Right side */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <InstallButton />
            <ThemeToggle />
            <Link
              to="/admin-panel"
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] sm:min-w-0 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group"
              title="Admin Panel"
              aria-label="Admin Panel"
            >
              <Shield size={15} className="text-surface-400 group-hover:text-[#22A06B] transition-colors flex-shrink-0" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs below public navbar */}
      <div className="border-t border-[#DCE8E0]/70 dark:border-white/5 bg-[#F4F9F6]/60 dark:bg-[#111C16]/60 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-8 lg:px-10 py-2 sm:py-3">
          <nav
            aria-label="Public sections"
            className="inline-grid grid-cols-2 w-full sm:w-auto min-w-0 sm:min-w-[400px] border border-[#DCE8E0] dark:border-white/10 rounded-xl overflow-hidden bg-white/80 dark:bg-[#14201A]/90 shadow-2xs divide-x divide-[#DCE8E0] dark:divide-white/10"
          >
            <Link
              to="/"
              aria-current={isDocument ? 'page' : undefined}
              className={`flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[40px] py-2 sm:py-2.5 px-2 sm:px-6 text-xs sm:text-base transition-all min-w-0 ${
                isDocument
                  ? 'font-semibold text-[#14553A] dark:text-[#52C58F] bg-[#E1F3E9] dark:bg-[#176B48]/30 shadow-xs'
                  : 'font-medium text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <FileText
                size={15}
                className={`flex-shrink-0 ${
                  isDocument ? 'text-[#22A06B] dark:text-[#52C58F]' : 'text-surface-400'
                }`}
              />
              <span className="truncate">Published Document</span>
            </Link>

            <Link
              to="/files"
              aria-current={isPublicFiles ? 'page' : undefined}
              className={`flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[40px] py-2 sm:py-2.5 px-2 sm:px-6 text-xs sm:text-base transition-all min-w-0 ${
                isPublicFiles
                  ? 'font-semibold text-[#14553A] dark:text-[#52C58F] bg-[#E1F3E9] dark:bg-[#176B48]/30 shadow-xs'
                  : 'font-medium text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Globe
                size={15}
                className={`flex-shrink-0 ${
                  isPublicFiles ? 'text-[#22A06B] dark:text-[#52C58F]' : 'text-surface-400'
                }`}
              />
              <span className="truncate">Public Files</span>
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
