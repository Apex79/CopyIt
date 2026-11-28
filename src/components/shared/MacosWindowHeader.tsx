import type { ReactNode } from 'react';

interface MacosWindowHeaderProps {
  title?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Purely decorative macOS application-window header.
 * Features red / yellow / green traffic lights and clean window title.
 */
export function MacosWindowHeader({
  title,
  badge,
  actions,
  className = '',
}: MacosWindowHeaderProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-[#DCE8E0] dark:border-[rgba(220,232,224,0.12)] bg-[#F8FCF9] dark:bg-[#111A15] select-none min-w-0 ${className}`}
    >
      {/* Decorative macOS Traffic Light Dots */}
      <div className="flex items-center gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#FF5F56] border border-[#E0443E]/50 inline-block shadow-sm" />
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123]/50 inline-block shadow-sm" />
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#27C93F] border border-[#1AAB29]/50 inline-block shadow-sm" />
        </div>

        {badge && <div className="ml-1 sm:ml-2 shrink-0">{badge}</div>}
      </div>

      {/* Centered Window Title */}
      {title && (
        <div className="text-xs font-medium text-surface-500 dark:text-surface-400 tracking-tight truncate min-w-0 flex-1 text-right sm:text-center">
          {title}
        </div>
      )}

      {/* Right Actions */}
      {actions && (
        <div className="flex items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
