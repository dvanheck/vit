import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeymapModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const KEY_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string; description: string }>;
}> = [
  {
    title: 'Workspaces & Buffers',
    items: [
      { keys: 'w', description: 'Open workspace switcher & manager' },
      { keys: 'gt / gT', description: 'Cycle to next / previous workspace' },
      { keys: '{ / }', description: 'Previous / next workspace' },
      { keys: '1 2 3 4 5', description: 'Switch buffer (Active, Ideas, Backlog, Done, OBE)' },
      { keys: 'h / l', description: 'Previous / next buffer' },
    ],
  },
  {
    title: 'Motion & Prioritization',
    items: [
      { keys: 'j / k, ↓ / ↑', description: 'Move cursor down / up' },
      { keys: 'gg / G', description: 'Jump to top / bottom of queue' },
      { keys: 'J / K, Shift+↓ / ↑', description: 'Move selected task down / up in priority' },
      { keys: 'o / O', description: 'New task at bottom / top of current buffer' },
      { keys: 'I (Shift+i)', description: 'Capture idea to Ideas without leaving queue' },
    ],
  },
  {
    title: 'Queue Hygiene & OBE',
    items: [
      { keys: 'Enter / e', description: 'Open & edit selected task in inspector' },
      { keys: 'p', description: 'Cycle priority (P1 → P2 → P3)' },
      { keys: 'c / Space', description: 'Toggle completed state' },
      { keys: 'b / a', description: 'Move to Backlog / promote to Active' },
      { keys: 'x / dd / u', description: 'Mark OBE / delete / undo last change' },
    ],
  },
  {
    title: 'Search & Ex Commands',
    items: [
      { keys: '/', description: 'Focus live search filter' },
      { keys: ':ws <name>', description: 'Switch workspace (:ws-new, :move-ws)' },
      { keys: ':', description: 'Command bar (:new, :idea, :obe, :backlog, :p1)' },
      { keys: 'r / ?', description: 'Toggle relative ranks / this keymap' },
      { keys: 'Esc', description: 'Return to NORMAL mode / close panels' },
    ],
  },
];

export function KeymapModal({ isOpen, onClose }: KeymapModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="keymap-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#262D3B] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2430] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-4 w-4 text-[#E5A93C]" />
            <h2
              id="keymap-modal-title"
              className="font-[var(--font-display)] text-base font-semibold text-[#F4F6F9]"
            >
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            title="Close keyboard shortcuts (Esc / ?)"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded p-1.5 text-[#8A94A6] hover:bg-[#1B212C] hover:text-[#F4F6F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-6 p-6 sm:grid-cols-2">
          {KEY_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-[#E5A93C]">
                {group.title}
              </h3>
              <dl className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-baseline justify-between gap-3 border-b border-[#191E28] pb-1.5 text-xs"
                  >
                    <dt className="font-mono font-medium text-[#F1F4F8] whitespace-nowrap">
                      {item.keys}
                    </dt>
                    <dd className="text-right text-[#9BA4B5]">{item.description}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-[#1E2430] px-6 py-3 text-xs text-[#7E889A]">
          <span>Drag tasks onto any buffer or workspace in the sidebar to move them.</span>
          <button
            type="button"
            title="Close keyboard shortcuts (Esc / ?)"
            onClick={onClose}
            className="rounded border border-[#2B3342] bg-[#171C25] px-3 py-1 font-mono text-xs text-[#E6EAF0] hover:bg-[#202734]"
          >
            Close (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}
