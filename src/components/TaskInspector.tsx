import React, { useEffect, useRef, useState } from 'react';
import {
  ArchiveX,
  ArrowUpRight,
  CheckCircle2,
  Inbox,
  Lightbulb,
  Trash2,
  X,
} from 'lucide-react';
import { Task, TaskBucket, TaskPriority, Workspace } from '../types/task';
import { BUCKET_META, formatExactDateTime, formatRelativeAge } from '../utils/taskReducer';

interface TaskInspectorProps {
  task: Task | null;
  workspaces: Workspace[];
  isOpen: boolean;
  isDesktopDocked: boolean;
  canReorder: boolean;
  focusTrigger: number;
  onClose: () => void;
  onSave: (
    taskId: string,
    patch: { title: string; notes: string; priority: TaskPriority; area: string; obeReason?: string }
  ) => void;
  onMoveBucket: (taskId: string, bucket: TaskBucket) => void;
  onMoveWorkspace: (taskId: string, workspaceId: string) => void;
  onMoveRank: (taskId: string, direction: 'up' | 'down') => void;
  onRequestObe: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onEditingFocusChange: (focused: boolean) => void;
}

export function TaskInspector({
  task,
  workspaces,
  isOpen,
  isDesktopDocked,
  canReorder,
  focusTrigger,
  onClose,
  onSave,
  onMoveBucket,
  onMoveWorkspace,
  onMoveRank,
  onRequestObe,
  onDelete,
  onEditingFocusChange,
}: TaskInspectorProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [area, setArea] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(2);
  const [obeReason, setObeReason] = useState('');
  const [error, setError] = useState('');
  const titleInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setNotes(task.notes);
      setArea(task.area);
      setPriority(task.priority);
      setObeReason(task.obeReason ?? '');
      setError('');
    }
  }, [task]);

  useEffect(() => {
    if (isOpen && focusTrigger > 0) {
      setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 0);
    }
  }, [isOpen, focusTrigger]);

  if (!isOpen || !task) return null;

  const isDirty =
    title.trim() !== task.title ||
    notes !== task.notes ||
    area.trim().toLowerCase() !== task.area ||
    priority !== task.priority ||
    (task.bucket === 'obe' && obeReason.trim() !== (task.obeReason ?? ''));

  const handleSave = (e?: React.FormEvent) => {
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
  };

  const panelBody = (
    <div className="flex h-full flex-col bg-[#0E1116] text-[#E6EAF0]">
      <div className="flex h-14 items-center justify-between border-b border-[#1D222C] px-5">
        <div className="flex items-center gap-2 font-mono text-xs text-[#8E98AB]">
          <span>Inspector</span>
          <span aria-hidden="true" className="text-[#3C4454]">
            ·
          </span>
          <span className="text-[#D2D8E2]">{BUCKET_META[task.bucket].shortLabel}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close task inspector (Esc)"
          aria-label="Close task inspector"
          className="rounded p-1.5 text-[#8A94A6] transition-colors hover:bg-[#171C24] hover:text-[#F1F4F8] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form
        onSubmit={handleSave}
        onFocus={() => onEditingFocusChange(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            onEditingFocusChange(false);
          }
        }}
        className="flex flex-1 flex-col overflow-y-auto px-5 py-4"
      >
        <div className="space-y-4">
          {/* Title */}
          <div>
            <label
              htmlFor="inspector-title"
              className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
            >
              Title
            </label>
            <textarea
              id="inspector-title"
              ref={titleInputRef}
              rows={2}
              maxLength={240}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.blur();
                  onEditingFocusChange(false);
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSave();
                }
              }}
              className="w-full resize-none rounded-md border border-[#242B37] bg-[#0B0D10] px-3 py-2 text-sm leading-snug text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
            {error && (
              <p role="alert" className="mt-1.5 font-mono text-xs text-[#F87171]">
                {error}
              </p>
            )}
          </div>

          {/* Priority & Area */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#8B95A7]">
                Priority
              </span>
              <div
                role="group"
                aria-label="Task priority"
                className="grid grid-cols-3 gap-1 rounded-md border border-[#242B37] bg-[#0B0D10] p-1"
              >
                {([1, 2, 3] as TaskPriority[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={priority === level}
                    title={`Set priority P${level} (:p${level} · p to cycle)`}
                    onClick={() => setPriority(level)}
                    className={`rounded py-1 font-mono text-xs transition-colors ${
                      priority === level
                        ? level === 1
                          ? 'bg-[#2B2214] text-[#F2A93B] font-semibold'
                          : 'bg-[#1D232E] text-[#F4F6F9] font-medium'
                        : 'text-[#7C8698] hover:text-[#D1D7E0]'
                    }`}
                  >
                    P{level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="inspector-area"
                className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
              >
                Area
              </label>
              <input
                id="inspector-area"
                type="text"
                maxLength={32}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="general"
                className="w-full rounded-md border border-[#242B37] bg-[#0B0D10] px-3 py-1.5 font-mono text-xs text-[#E6EAF0] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none h-[34px]"
              />
            </div>
          </div>

          {/* Workspace Assignment */}
          {workspaces.length > 1 && (
            <div>
              <label
                htmlFor="inspector-workspace"
                className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
              >
                Workspace
              </label>
              <select
                id="inspector-workspace"
                value={task.workspaceId}
                onChange={(e) => onMoveWorkspace(task.id, e.target.value)}
                className="h-[34px] w-full rounded-md border border-[#242B37] bg-[#0B0D10] px-2.5 font-mono text-xs text-[#E6EAF0] focus:border-[#E5A93C] focus:outline-none"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id} className="bg-[#0E1116] text-[#E6EAF0]">
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notes */}
          <div>
            <label
              htmlFor="inspector-notes"
              className="mb-1.5 block text-xs font-medium text-[#8B95A7]"
            >
              Notes
            </label>
            <textarea
              id="inspector-notes"
              rows={4}
              maxLength={4000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.blur();
                  onEditingFocusChange(false);
                }
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
              placeholder="Implementation context, links, or acceptance notes..."
              className="w-full resize-y rounded-md border border-[#242B37] bg-[#0B0D10] px-3 py-2 text-[13.5px] leading-relaxed text-[#DDE2EB] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          {/* OBE Reason (only when in OBE bucket) */}
          {task.bucket === 'obe' && (
            <div>
              <label
                htmlFor="inspector-obe-reason"
                className="mb-1.5 block text-xs font-medium text-[#E5A93C]"
              >
                OBE Reason
              </label>
              <input
                id="inspector-obe-reason"
                type="text"
                maxLength={240}
                value={obeReason}
                onChange={(e) => setObeReason(e.target.value)}
                placeholder="Why was this overcome by events?"
                className="w-full rounded-md border border-[#2D3442] bg-[#0B0D10] px-3 py-2 text-xs text-[#E6EAF0] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          )}

          {/* Save button */}
          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-[11px] text-[#6F798B]">
              {isDirty ? 'Unsaved edits' : 'Saved locally'}
            </span>
            <button
              type="submit"
              disabled={!isDirty}
              title="Save changes (Ctrl+Enter / ⌘Enter)"
              className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isDirty
                  ? 'bg-[#E5A93C] text-[#111317] hover:bg-[#EDB857]'
                  : 'bg-[#191E28] text-[#656F82] cursor-not-allowed'
              }`}
            >
              Save changes
            </button>
          </div>
        </div>

        {/* Exact Timestamps for Reporting */}
        <div
          data-testid="inspector-timestamps"
          className="mt-4 border-t border-[#1D222C] pt-3.5"
        >
          <div className="mb-1.5 text-xs font-medium text-[#8B95A7]">
            Dates
          </div>
          <dl className="space-y-1 font-mono text-[11px] tabular-nums">
            {task.bucket === 'completed' && (task.completedAt || task.updatedAt) && (
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[#34D399]">Completed</dt>
                <dd
                  data-testid="inspector-completed-date"
                  className="text-right text-[#E6EAF0] select-all"
                >
                  {formatExactDateTime(task.completedAt ?? task.updatedAt)}
                </dd>
              </div>
            )}
            {task.bucket === 'obe' && (task.obeAt || task.updatedAt) && (
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-[#E5A93C]">Marked OBE</dt>
                <dd
                  data-testid="inspector-obe-date"
                  className="text-right text-[#E6EAF0] select-all"
                >
                  {formatExactDateTime(task.obeAt ?? task.updatedAt)}
                </dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[#747E91]">Created</dt>
              <dd className="text-right text-[#9BA4B5] select-all">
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

        {/* Queue Rank Nudge (great for touch & quick tweaks) */}
        {canReorder && (
          <div className="mt-4 border-t border-[#1D222C] pt-3.5">
            <div className="mb-2 text-xs font-medium text-[#8B95A7]">
              Queue rank
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                title="Move task up in priority rank (K / Shift+↑)"
                onClick={() => onMoveRank(task.id, 'up')}
                className="rounded-md border border-[#252C38] bg-[#13171F] px-3 py-1.5 font-mono text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
              >
                Move up (K)
              </button>
              <button
                type="button"
                title="Move task down in priority rank (J / Shift+↓)"
                onClick={() => onMoveRank(task.id, 'down')}
                className="rounded-md border border-[#252C38] bg-[#13171F] px-3 py-1.5 font-mono text-xs text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
              >
                Move down (J)
              </button>
            </div>
          </div>
        )}

        {/* Buffer Transitions */}
        <div className="mt-4 border-t border-[#1D222C] pt-3.5">
          <div className="mb-2 text-xs font-medium text-[#8B95A7]">
            Move buffer
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {task.bucket !== 'active' && (
              <button
                type="button"
                title="Promote to Active queue (a)"
                onClick={() => onMoveBucket(task.id, 'active')}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#252C38] bg-[#13171F] px-2.5 py-2 text-xs font-medium text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
              >
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                <span>Active</span>
              </button>
            )}
            {task.bucket !== 'ideas' && (
              <button
                type="button"
                title="Move to Ideas & Research (:ideas)"
                onClick={() => onMoveBucket(task.id, 'ideas')}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#252C38] bg-[#13171F] px-2.5 py-2 text-xs font-medium text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#60A5FA] whitespace-nowrap"
              >
                <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                <span>Ideas</span>
              </button>
            )}
            {task.bucket !== 'backlog' && (
              <button
                type="button"
                title="Move to Backlog (b)"
                onClick={() => onMoveBucket(task.id, 'backlog')}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#252C38] bg-[#13171F] px-2.5 py-2 text-xs font-medium text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#F4F6F9] whitespace-nowrap"
              >
                <Inbox className="h-3.5 w-3.5 shrink-0" />
                <span>Backlog</span>
              </button>
            )}
            {task.bucket !== 'completed' && (
              <button
                type="button"
                title="Mark Completed (c / Space)"
                onClick={() => onMoveBucket(task.id, 'completed')}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#252C38] bg-[#13171F] px-2.5 py-2 text-xs font-medium text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#34D399] whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Done</span>
              </button>
            )}
            {task.bucket !== 'obe' && (
              <button
                type="button"
                title="Mark Overcome By Events (x)"
                onClick={() => onRequestObe(task.id)}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#252C38] bg-[#13171F] px-2.5 py-2 text-xs font-medium text-[#DCE1EA] transition-colors hover:border-[#3A4456] hover:text-[#E5A93C] whitespace-nowrap"
              >
                <ArchiveX className="h-3.5 w-3.5 shrink-0" />
                <span>OBE</span>
              </button>
            )}
          </div>
        </div>

        {/* Metadata Footer & Delete */}
        <div className="mt-auto border-t border-[#1D222C] pt-4 flex items-center justify-between">
          <div className="font-mono text-[11px] text-[#6E788B] tabular-nums">
            ID {task.id.slice(0, 10)}
          </div>
          <button
            type="button"
            title="Delete task (dd)"
            onClick={() => onDelete(task.id)}
            className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs text-[#9BA4B5] transition-colors hover:bg-[#2A191C] hover:text-[#F87171] whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </form>
    </div>
  );

  if (isDesktopDocked) {
    return (
      <aside className="w-[340px] shrink-0 border-l border-[#1D222C]">
        {panelBody}
      </aside>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Task inspector"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-[360px] max-w-[92vw] border-l border-[#1D222C]">
        {panelBody}
      </aside>
    </div>
  );
}
