import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  titleId: string;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  testId?: string;
  closeLabel?: string;
  closeTitle?: string;
  /** Optional custom Escape handler; return true to indicate Escape was already handled. */
  onEscape?: () => boolean | void;
  children: React.ReactNode;
}

/**
 * Shared accessible modal primitive centralizing backdrop dismissal,
 * capture-phase Escape handling, and consistent obsidian chrome across dialogs.
 */
export function ModalDialog({
  isOpen,
  onClose,
  title,
  titleId,
  icon,
  headerRight,
  maxWidthClass = 'max-w-lg',
  testId,
  closeLabel = 'Close dialog',
  closeTitle = 'Close (Esc)',
  onEscape,
  children,
}: ModalDialogProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      const handled = onEscape?.();
      if (!handled) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose, onEscape]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={testId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[90dvh] w-full flex-col rounded-lg border border-[#262D3B] bg-[#11151B] text-[#E6EAF0] shadow-2xl ${maxWidthClass}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1E2430] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon}
            <h2
              id={titleId}
              className="truncate font-[var(--font-display)] text-[15px] font-semibold text-[#F4F6F9]"
            >
              {title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            {headerRight}
            <button
              type="button"
              title={closeTitle}
              onClick={onClose}
              aria-label={closeLabel}
              className="rounded p-1.5 text-[#8A94A6] transition-colors hover:bg-[#1B212C] hover:text-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
