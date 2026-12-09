import React, { useEffect, useRef, useState } from 'react';
import { ArchiveX } from 'lucide-react';
import { LIMITS } from '../lib/firestoreSync';
import { Task } from '../types/task';
import { ModalDialog } from './ModalDialog';

interface ObePromptModalProps {
  task: Task | null;
  onConfirm: (taskId: string, reason: string) => void;
  onCancel: () => void;
}

const PRESET_REASONS = [
  'Superseded by newer decision',
  'Resolved upstream',
  'Requirements changed',
  'No longer relevant',
];

export function ObePromptModal({ task, onConfirm, onCancel }: ObePromptModalProps) {
  const [reason, setReason] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (task) {
      setReason(task.obeReason ?? '');
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }
  }, [task]);

  if (!task) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(task.id, reason.trim() || 'Overcome by events');
  };

  return (
    <ModalDialog
      isOpen={Boolean(task)}
      onClose={onCancel}
      title="Mark as Overcome By Events"
      titleId="obe-modal-title"
      maxWidthClass="max-w-md"
      closeLabel="Cancel marking OBE"
      closeTitle="Cancel (Esc)"
      icon={<ArchiveX className="h-4 w-4 text-[#E5A93C]" />}
    >
      <form onSubmit={handleSubmit} className="px-5 py-4">
        <p className="text-xs text-[#8E98AB]">Archiving task:</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-[#EAECEF]">
          {task.title}
        </p>

        <div className="mt-4">
          <label
            htmlFor="obe-reason-input"
            className="mb-1.5 block text-xs font-medium text-[#9BA4B5]"
          >
            Reason (optional)
          </label>
          <input
            id="obe-reason-input"
            ref={inputRef}
            type="text"
            maxLength={LIMITS.OBE_REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Superseded by RFC-42 or vendor deprecation..."
            className="w-full rounded-md border border-[#272F3D] bg-[#0B0D10] px-3 py-2 text-sm text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {PRESET_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setReason(preset)}
              className="rounded border border-[#242B37] bg-[#161B23] px-2.5 py-1 text-[11.5px] text-[#9BA4B5] transition-colors hover:border-[#394356] hover:text-[#F1F4F8] whitespace-nowrap"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[#1D232E] pt-3.5">
          <span className="font-mono text-[11px] text-[#6E788B]">
            Enter to confirm · Esc to cancel
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Cancel (Esc)"
              onClick={onCancel}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[#9BA4B5] hover:bg-[#1B212C] hover:text-[#F4F6F9] whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              title="Confirm and archive OBE (Enter)"
              className="rounded-md bg-[#E5A93C] px-3.5 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#EDB857] whitespace-nowrap"
            >
              Archive OBE
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
