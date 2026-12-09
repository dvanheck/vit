import React, { useEffect, useRef, useState } from 'react';
import { LIMITS } from '../lib/firestoreSync';
import { TaskBucket, TaskPriority } from '../types/task';
import { BUCKET_META } from '../utils/taskReducer';

interface QuickAddBarProps {
  isOpen: boolean;
  position: 'top' | 'bottom';
  bucket: TaskBucket;
  captureIdeaMode?: boolean;
  currentBufferLabel?: string;
  onSubmit: (payload: {
    rawTitle: string;
    priority: TaskPriority;
    position: 'top' | 'bottom';
    captureIdeaMode: boolean;
  }) => void;
  onCancel: () => void;
}

export function QuickAddBar({
  isOpen,
  position,
  bucket,
  captureIdeaMode = false,
  currentBufferLabel,
  onSubmit,
  onCancel,
}: QuickAddBarProps) {
  const [value, setValue] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(2);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen) {
      setError('');
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }
  }, [isOpen, position, captureIdeaMode]);

  if (!isOpen) return null;

  const lineCount = Math.min(4, Math.max(1, value.split('\n').length));

  const submitForm = () => {
    if (!value.trim()) {
      setError(
        captureIdeaMode
          ? 'Enter a research idea or thought before saving.'
          : 'Enter a task title before saving.'
      );
      return;
    }
    onSubmit({ rawTitle: value, priority, position, captureIdeaMode });
    setValue('');
    setPriority(2);
    setError('');
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitForm();
      }}
      aria-label={captureIdeaMode ? 'Capture research idea' : 'Create new task'}
      className="border-b border-[#252C38] bg-[#13171F] px-4 py-3 sm:px-5"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 pt-0.5">
          <span
            aria-hidden="true"
            className={`pt-0.5 font-mono text-xs font-semibold select-none ${
              captureIdeaMode ? 'text-[#60A5FA]' : 'text-[#E5A93C]'
            }`}
          >
            {captureIdeaMode ? '+IDEA' : position === 'top' ? '+01' : '+NEW'}
          </span>
          <label htmlFor="quick-add-task-input" className="sr-only">
            {captureIdeaMode ? 'New research idea' : 'New task title'}
          </label>
          <textarea
            id="quick-add-task-input"
            ref={inputRef}
            rows={lineCount}
            maxLength={LIMITS.TITLE_MAX}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setValue('');
                setError('');
                onCancel();
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitForm();
              }
            }}
            title="Enter to save · Shift+Enter for newline · !1/!2/!3 priority · #area tag · Esc cancel"
            placeholder={
              captureIdeaMode
                ? `Park a thought in Ideas (Shift+Enter for newline · stays in ${currentBufferLabel || 'current buffer'})...`
                : `Add to ${BUCKET_META[bucket].shortLabel} (!1 !2 !3, #area · Shift+Enter for newline)...`
            }
            className="w-full resize-none bg-transparent text-[14.5px] leading-snug text-[#F4F6F9] placeholder-[#6C7689] focus:outline-none"
          />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
          <div
            role="group"
            aria-label="New task priority"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setPriority((prev) => ((prev % 3) + 1) as TaskPriority);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setPriority((prev) => (prev === 1 ? 3 : ((prev - 1) as TaskPriority)));
              }
            }}
            className="flex items-center gap-0.5 rounded border border-[#242B37] bg-[#0D1015] p-0.5"
          >
            {([1, 2, 3] as TaskPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={priority === p}
                title={`Set priority P${p} (or type !${p} inline)`}
                onClick={() => setPriority(p)}
                className={`rounded px-2 py-1 font-mono text-[11px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C] ${
                  priority === p
                    ? p === 1
                      ? 'bg-[#2B2214] text-[#F2A93B]'
                      : 'bg-[#1D232E] text-[#F1F4F8]'
                    : 'text-[#7C8698] hover:text-[#D1D7E0]'
                }`}
              >
                P{p}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="Cancel (Esc)"
              onClick={() => {
                setValue('');
                setError('');
                onCancel();
              }}
              className="rounded px-3 py-1.5 text-xs font-medium text-[#8C96A8] transition-colors hover:bg-[#1B212C] hover:text-[#E6EAF0] whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              title={captureIdeaMode ? 'Save idea (Enter)' : 'Add task (Enter)'}
              className={`rounded px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                captureIdeaMode
                  ? 'bg-[#60A5FA] text-[#0B1220] hover:bg-[#7BB6FC]'
                  : 'bg-[#E5A93C] text-[#111317] hover:bg-[#EDB857]'
              }`}
            >
              {captureIdeaMode ? 'Save idea' : 'Add task'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 font-mono text-xs text-[#F87171]">
          {error}
        </p>
      )}
    </form>
  );
}
