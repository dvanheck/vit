import React, { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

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
      { keys: 'w', description: 'Workspace switcher (1–9 jump, F2 rename, Shift+⌫ del)' },
      { keys: 'gt / gT, { / }', description: 'Cycle next / previous workspace' },
      { keys: '1 2 3 4 5', description: 'Switch buffer (Active, Ideas, Backlog, Done, OBE)' },
      { keys: 'h / l, [ / ]', description: 'Previous / next buffer' },
      { keys: 'v', description: 'Cycle priority filter (All → P1 → P2 → P3)' },
    ],
  },
  {
    title: 'Motion & Queue Triage',
    items: [
      { keys: 'j / k, ↓ / ↑', description: 'Move cursor down / up (gg top, G bottom)' },
      { keys: 'J / K, Shift+↓ / ↑', description: 'Reorder selected task down / up' },
      { keys: 'o / O / Shift+I', description: 'New task bottom / top / capture idea' },
      { keys: 'c / Space / p', description: 'Toggle done / cycle priority (P1–P3)' },
      { keys: 'a / b / x / dd', description: 'Active / Backlog / mark OBE / delete' },
      { keys: 'u / Ctrl+R', description: 'Undo / redo last change' },
    ],
  },
  {
    title: 'Focus & Break Timer',
    items: [
      { keys: 'f / Shift+F', description: 'Start Focus timer / expand minimized bar' },
      { keys: 'Space (modal) / t (bar)', description: 'Start, pause, or resume active timer' },
      { keys: '1 / 2 / b / Shift+B', description: 'Switch Focus / Break phase (Shift+B in bar)' },
      { keys: 'r / m / t (modal)', description: 'Reset timer / mute chime / test chime' },
      { keys: 'c / Esc / q', description: 'Complete task / minimize to bar / end session' },
    ],
  },
  {
    title: 'Modals & Commands',
    items: [
      { keys: 'Enter / e', description: 'Edit task (Enter save & close, Shift+Enter newline)' },
      { keys: '1–3 / f / a i b c x', description: 'Task modal: priority, focus & buffer (outside text)' },
      { keys: '1–4 / ↑↓ (OBE)', description: 'Pick OBE preset reason · Enter confirms' },
      { keys: 'Shift+A / :access', description: 'Admin Allowlist (↑↓ select, Shift+⌫ revoke)' },
      { keys: '/  :  r  ?', description: 'Search · Ex cmd (:export, :ws) · Rel # · Keymap' },
      { keys: 'Esc', description: 'Close modals / clear filters / NORMAL mode' },
    ],
  },
];

export function KeymapModal({ isOpen, onClose }: KeymapModalProps) {
  // Also allow '?' to toggle the modal closed cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard Shortcuts"
      titleId="keymap-modal-title"
      maxWidthClass="max-w-2xl"
      closeLabel="Close keyboard shortcuts"
      closeTitle="Close keyboard shortcuts (Esc / ?)"
      icon={<Keyboard className="h-4 w-4 text-[#E5A93C]" />}
    >
      <div className="grid gap-6 overflow-y-auto p-6 sm:grid-cols-2">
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
    </ModalDialog>
  );
}
