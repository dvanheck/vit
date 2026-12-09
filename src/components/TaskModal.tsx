import React, { useEffect, useRef, useState } from 'react';
import {
  ArchiveX,
  ArrowUpRight,
  CheckCircle2,
  Inbox,
  Lightbulb,
  Play,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { LIMITS } from '../lib/firestoreSync';
import { Task, TaskBucket, TaskPriority, Workspace } from '../types/task';
import { BUCKET_META, formatExactDateTime, formatRelativeAge } from '../utils/taskReducer';
import { ModalDialog } from './ModalDialog';

interface TaskModalProps {
  task: Task | null;
  workspaces: Workspace[];
  isOpen: boolean;
  canReorder: boolean;
  onClose: () => void;
  onSave: (
    taskId: string,
    patch: { title: string; notes: string; priority: TaskPriority; area: string; obeReason?: string }
  ) => void;
  onStartFocus: (taskId: string) => void;
  onMoveBucket: (taskId: string, bucket: TaskBucket) => void;
  onMoveWorkspace: (taskId: string, workspaceId: string) => void;
  onMoveRank: (taskId: string, direction: 'up' | 'down') => void;
  onRequestObe: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

/**
 * Centered keyboard-first Task Editor Modal (replaces the docked side inspector).
 * Opens with Enter / e, closes cleanly on Esc from any field, and saves with Ctrl/Cmd+Enter.
 */
export function TaskModal({
  task,
  workspaces,
  isOpen,
  canReorder,
  onClose,
  onSave,
  onStartFocus,
  onMoveBucket,
  onMoveWorkspace,
  onMoveRank,
  onRequestObe,
  onDelete,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [area, setArea] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(2);
  const [obeReason, setObeReason] = useState('');
  const [error, setError] = useState('');
  const titleInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen && task) {
      setTitle(task.title);
      setNotes(task.notes);
      setArea(task.area);
      setPriority(task.priority);
      setObeReason(task.obeReason ?? '');
      setError('');
      window.setTimeout(() => {
        titleInputRef.current?.focus();
      }, 0);
    }
  }, [isOpen, task]);

  if (!task) return null;

  const isDirty =
    title.trim() !== task.title ||
    notes !== task.notes ||
    area.trim().toLowerCase() !== task.area ||
    priority !== task.priority ||
    (task.bucket === 'obe' && obeReason.trim() !== (task.obeReason ?? ''));

  const handleSave = (e?: React.FormEvent, closeAfter = false) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    setError('');
    onSave(task.id, {
      title: title.trim(),
      notes,
      priority,
      area: area.trim() || 'general',
      ...(task.bucket === 'obe' ? { obeReason: obeReason.trim() || 'Overcome by events' } : {}),
    });
    if (closeAfter) {
      onClose();
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <span>Edit Task</span>
          <span aria-hidden="true" className="font-mono text-xs text-[#454E61]">
            ·
          </span>
          <span className="font-mono text-xs font-normal text-[#9BA4B5]">
            {BUCKET_META[task.bucket].shortLabel}
          </span>
        </span>
      }
      titleId="task-modal-title"
      testId="task-modal"
      maxWidthClass="max-w-2xl"
      icon={<SlidersHorizontal className="h-4 w-4 text-[#E5A93C]" />}
      headerRight={
        <button
          type="button"
          onClick={() => {
            onClose();
            onStartFocus(task.id);
          }}
          title="Start Focus timer on this task (f)"
          className="flex items-center gap-1.5 rounded border border-[#3B2E17] bg-[#1F1A10] px-2.5 py-1 font-mono text-[11px] font-medium text-[#E5A93C] transition-colors hover:border-[#E5A93C]/60 hover:bg-[#2A2213] whitespace-nowrap"
        >
          <Play className="h-3 w-3" />
          <span>Focus</span>
        </button>
      }
    >
      <form
        onSubmit={(e) => handleSave(e, true)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            handleSave(undefined, true);
          }
        }}
        className="flex flex-1 flex-col overflow-y-auto px-5 py-4"
      >
        <div className="space-y-4">
          {/* Multiline Title */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="task-modal-title-input"
                className="text-xs font-medium text-[#8B95A7]"
              >
                Title (multiline supported)
              </label>
              <span className="font-mono text-[10.5px] tabular-nums text-[#667084]">
                {title.length}/{LIMITS.TITLE_MAX}
              </span>
            </div>
            <textarea
              id="task-modal-title-input"
              ref={titleInputRef}
              rows={3}
              maxLength={LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="Describe the task clearly (line breaks stay visible in the list)..."
              className="w-full resize-y rounded-md border border-[#252C38] bg-[#0B0D10] px-3 py-2 text-sm leading-snug text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
            {error && (
              <p role="alert" className="mt-1 font-mono text-xs text-[#F87171]">
                {error}
              </p>
            )}
          </div>

          {/* Workspace + Priority + Area Row */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="task-modal-workspace"
                className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
              >
                Workspace
              </label>
              <select
                id="task-modal-workspace"
                value={task.workspaceId}
                onChange={(e) => onMoveWorkspace(task.id, e.target.value)}
                className="h-9 w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-2.5 text-xs text-[#F4F6F9] focus:border-[#E5A93C] focus:outline-none"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#8B95A7]">
                Priority
              </span>
              <div
                role="group"
                aria-label="Task priority"
                className="grid h-9 grid-cols-3 gap-1 rounded-md border border-[#252C38] bg-[#0B0D10] p-1"
              >
                {([1, 2, 3] as TaskPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={priority === p}
                    title={`Set priority P${p} (p to cycle)`}
                    onClick={() => setPriority(p)}
                    className={`rounded font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                      priority === p
                        ? p === 1
                          ? 'bg-[#2B2214] text-[#F2A93B]'
                          : 'bg-[#1D232E] text-[#F4F6F9]'
                        : 'text-[#7C8698] hover:text-[#D1D7E0]'
                    }`}
                  >
                    P{p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="task-modal-area"
                className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
              >
                Area tag
              </label>
              <input
                id="task-modal-area"
                type="text"
                maxLength={LIMITS.AREA_MAX}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="infra, core, ops"
                className="h-9 w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-2.5 font-mono text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="task-modal-notes"
              className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
            >
              {task.bucket === 'ideas' ? 'Research notes & open questions' : 'Notes & context'}
            </label>
            <textarea
              id="task-modal-notes"
              rows={4}
              maxLength={LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                task.bucket === 'ideas'
                  ? 'Capture links, hypotheses, or what you want to investigate before promoting to Active...'
                  : 'Add implementation details, links, or handoff notes...'
              }
              className="w-full resize-y rounded-md border border-[#252C38] bg-[#0B0D10] px-3 py-2 text-xs leading-relaxed text-[#D7DCE5] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          {/* OBE Reason (only when in OBE bucket) */}
          {task.bucket === 'obe' && (
            <div>
              <label
                htmlFor="task-modal-obe-reason"
                className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
              >
                OBE reason
              </label>
              <input
                id="task-modal-obe-reason"
                type="text"
                maxLength={LIMITS.OBE_REASON_MAX}
                value={obeReason}
                onChange={(e) => setObeReason(e.target.value)}
                className="w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-3 py-2 text-xs text-[#DCE1EA] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          )}

          {/* Reporting Dates + Queue Rank & Buffer Actions */}
          <div className="grid gap-4 border-t border-[#1D232E] pt-4 sm:grid-cols-2">
            {/* Exact Dates */}
            <div data-testid="inspector-dates">
              <div className="mb-2 text-xs font-medium text-[#8B95A7]">Dates</div>
              <dl className="space-y-1.5 font-mono text-[11.5px] tabular-nums">
                {task.completedAt && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[#34D399]">Completed</dt>
                    <dd
                      data-testid="inspector-completed-at"
                      title={formatRelativeAge(task.completedAt)}
                      className="text-right text-[#E6EAF0] select-all"
                    >
                      {formatExactDateTime(task.completedAt)}
                    </dd>
                  </div>
                )}
                {task.obeAt && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[#E5A93C]">Marked OBE</dt>
                    <dd
                      data-testid="inspector-obe-at"
                      title={formatRelativeAge(task.obeAt)}
                      className="text-right text-[#E6EAF0] select-all"
                    >
                      {formatExactDateTime(task.obeAt)}
                    </dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[#747E91]">Created</dt>
                  <dd
                    data-testid="inspector-created-at"
                    title={formatRelativeAge(task.createdAt)}
                    className="text-right text-[#9BA4B5] select-all"
                  >
                    {formatExactDateTime(task.createdAt)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[#747E91]">Updated</dt>
                  <dd
                    title={formatRelativeAge(task.updatedAt)}
                    className="text-right text-[#9BA4B5] select-all"
                  >
                    {formatExactDateTime(task.updatedAt)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Buffer & Rank Quick Controls */}
            <div>
              <div className="mb-2 text-xs font-medium text-[#8B95A7]">Buffer &amp; rank</div>
              <div className="flex flex-wrap gap-1.5">
                {task.bucket !== 'active' && (
                  <button
                    type="button"
                    title="Promote to Active queue (a)"
                    onClick={() => onMoveBucket(task.id, 'active')}
                    className="flex items-center gap-1 rounded border border-[#252C38] bg-[#13171F] px-2.5 py-1.5 text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>Active</span>
                  </button>
                )}
                {task.bucket !== 'ideas' && (
                  <button
                    type="button"
                    title="Move to Ideas & Research (:ideas)"
                    onClick={() => onMoveBucket(task.id, 'ideas')}
                    className="flex items-center gap-1 rounded border border-[#252C38] bg-[#13171F] px-2.5 py-1.5 text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#60A5FA] whitespace-nowrap"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Ideas</span>
                  </button>
                )}
                {task.bucket !== 'backlog' && (
                  <button
                    type="button"
                    title="Move to Backlog (b)"
                    onClick={() => onMoveBucket(task.id, 'backlog')}
                    className="flex items-center gap-1 rounded border border-[#252C38] bg-[#13171F] px-2.5 py-1.5 text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#F4F6F9] whitespace-nowrap"
                  >
                    <Inbox className="h-3.5 w-3.5" />
                    <span>Backlog</span>
                  </button>
                )}
                {task.bucket !== 'completed' && (
                  <button
                    type="button"
                    title="Mark Completed (c / Space)"
                    onClick={() => onMoveBucket(task.id, 'completed')}
                    className="flex items-center gap-1 rounded border border-[#252C38] bg-[#13171F] px-2.5 py-1.5 text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#34D399] whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Done</span>
                  </button>
                )}
                {task.bucket !== 'obe' && (
                  <button
                    type="button"
                    title="Mark Overcome By Events (x)"
                    onClick={() => {
                      onClose();
                      onRequestObe(task.id);
                    }}
                    className="flex items-center gap-1 rounded border border-[#252C38] bg-[#13171F] px-2.5 py-1.5 text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
                  >
                    <ArchiveX className="h-3.5 w-3.5" />
                    <span>OBE</span>
                  </button>
                )}
                {canReorder && (
                  <>
                    <button
                      type="button"
                      title="Move task up in rank (K / Shift+↑)"
                      onClick={() => onMoveRank(task.id, 'up')}
                      className="rounded border border-[#252C38] bg-[#13171F] px-2 py-1.5 font-mono text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C]"
                    >
                      ↑ K
                    </button>
                    <button
                      type="button"
                      title="Move task down in rank (J / Shift+↓)"
                      onClick={() => onMoveRank(task.id, 'down')}
                      className="rounded border border-[#252C38] bg-[#13171F] px-2 py-1.5 font-mono text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C]"
                    >
                      ↓ J
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1D232E] pt-3.5">
          <button
            type="button"
            title="Delete task permanently (dd)"
            onClick={() => {
              onDelete(task.id);
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-md border border-[#3B2024] bg-[#1A1113] px-3 py-1.5 text-xs font-medium text-[#F87171] transition-colors hover:bg-[#261619] whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[11px] text-[#6E788B] sm:inline">
              Ctrl+Enter save · Esc close
            </span>
            <button
              type="button"
              onClick={onClose}
              title="Close without saving (Esc)"
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[#9BA4B5] transition-colors hover:bg-[#1B212C] hover:text-[#F4F6F9] whitespace-nowrap"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!isDirty}
              title="Save changes and close (Ctrl+Enter)"
              className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isDirty
                  ? 'bg-[#E5A93C] text-[#111317] hover:bg-[#EDB857]'
                  : 'cursor-not-allowed border border-[#252C38] bg-[#141820] text-[#626C7E]'
              }`}
            >
              Save changes
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
