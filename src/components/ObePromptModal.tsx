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
      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const isEmptyOrPreset =
            reason.trim() === '' || PRESET_REASONS.includes(reason.trim());

          if (isEmptyOrPreset && ['1', '2', '3', '4'].includes(e.key)) {
            const preset = PRESET_REASONS[Number(e.key) - 1];
            if (preset) {
              e.preventDefault();
              setReason(preset);
              inputRef.current?.focus();
            }
            return;
          }

          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const currentIdx = PRESET_REASONS.indexOf(reason.trim());
            const nextIdx =
              e.key === 'ArrowDown'
                ? (currentIdx + 1) % PRESET_REASONS.length
                : currentIdx <= 0
                  ? PRESET_REASONS.length - 1
                  : currentIdx - 1;
            setReason(PRESET_REASONS[nextIdx]);
            inputRef.current?.focus();
          }
        }}
        className="px-5 py-4"
      >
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
            title="Enter OBE reason · press 1–4 or ↑/↓ for presets · Enter confirm · Esc cancel"
            placeholder="e.g. Superseded by RFC-42 or vendor deprecation..."
            className="w-full rounded-md border border-[#272F3D] bg-[#0B0D10] px-3 py-2 text-sm text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {PRESET_REASONS.map((preset, idx) => (
            <button
              key={preset}
              type="button"
              title={`Use "${preset}" (press ${idx + 1} or ↑/↓)`}
              onClick={() => {
                setReason(preset);
                inputRef.current?.focus();
              }}
              className={`rounded border px-2.5 py-1 text-[11.5px] transition-colors whitespace-nowrap ${
                reason.trim() === preset
                  ? 'border-[#E5A93C]/60 bg-[#241E12] text-[#F4F6F9]'
                  : 'border-[#242B37] bg-[#161B23] text-[#9BA4B5] hover:border-[#394356] hover:text-[#F1F4F8]'
              }`}
            >
              <span aria-hidden="true" className="mr-1 font-mono text-[10.5px] text-[#667084]">
                {idx + 1}
              </span>
              {preset}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[#1D232E] pt-3.5">
          <span className="font-mono text-[11px] text-[#6E788B]">
            1–4 / ↑↓ preset · Enter confirm · Esc cancel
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
