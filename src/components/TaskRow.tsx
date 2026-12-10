import React from 'react';
import {
  ArchiveX,
  ArrowUpRight,
  Check,
  GripVertical,
  Inbox,
  Lightbulb,
  Minus,
  Pencil,
  Play,
  Trash2,
} from 'lucide-react';
import { Task } from '../types/task';
import {
  formatExactDateTime,
  formatRelativeAge,
  getTaskDisplayTimestamp,
} from '../utils/taskReducer';

interface TaskRowProps {
  task: Task;
  index: number;
  selectedIndex: number;
  relativeNumbers: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isDragging: boolean;
  completionPhase?: 'checking' | 'exiting';
  dropPlacement: 'before' | 'after' | null;
  canReorder: boolean;
  onSelect: (taskId: string) => void;
  onEdit: (taskId: string) => void;
  onStartFocus: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
  onMoveToBacklog: (taskId: string) => void;
  onPromoteToActive: (taskId: string) => void;
  onRequestObe: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string, event: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (taskId: string, event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (taskId: string, event: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

const PRIORITY_STYLE: Record<1 | 2 | 3, { label: string; className: string }> = {
  1: { label: 'P1', className: 'text-[#F2A93B] font-semibold' },
  2: { label: 'P2', className: 'text-[#A0AABB] font-medium' },
  3: { label: 'P3', className: 'text-[#737E91]' },
};

export function TaskRow({
  task,
  index,
  selectedIndex,
  relativeNumbers,
  isSelected,
  isFocused,
  isDragging,
  completionPhase,
  dropPlacement,
  canReorder,
  onSelect,
  onEdit,
  onStartFocus,
  onToggleComplete,
  onMoveToBacklog,
  onPromoteToActive,
  onRequestObe,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: TaskRowProps) {
  const isCompleted = task.bucket === 'completed';
  const isCheckingOff = Boolean(completionPhase);
  const isObe = task.bucket === 'obe';
  const isIdea = task.bucket === 'ideas';
  const priorityInfo = PRIORITY_STYLE[task.priority];
  const displayTime = getTaskDisplayTimestamp(task);
  const exactTimestamp = formatExactDateTime(displayTime.iso);

  const lineNumber =
    relativeNumbers && selectedIndex >= 0 && index !== selectedIndex
      ? String(Math.abs(index - selectedIndex)).padStart(2, ' ')
      : String(index + 1).padStart(2, '0');

  return (
    <div
      data-testid={`task-row-${task.id}`}
      data-selected={isSelected ? 'true' : 'false'}
      data-rank={index + 1}
      draggable={canReorder && !isCheckingOff}
      onDragStart={(e) => onDragStart(task.id, e)}
      onDragOver={(e) => onDragOver(task.id, e)}
      onDrop={(e) => onDrop(task.id, e)}
      onDragEnd={onDragEnd}
      className={`group relative overflow-hidden border-b px-3 py-2.5 transition-colors duration-150 sm:px-5 ${
        isCheckingOff
          ? 'border-[#1E3B2E] bg-[#0F1F18]'
          : isDragging
            ? 'border-[#181C24] opacity-40 bg-[#141820]'
            : isSelected
              ? 'border-[#181C24] bg-[#151A22]'
              : 'border-[#181C24] bg-transparent hover:bg-[#11151C]'
      }`}
    >
      {/* Drop insertion line */}
      {dropPlacement === 'before' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 z-10 h-[2px] bg-[#E5A93C]"
        />
      )}
      {dropPlacement === 'after' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-0 z-10 h-[2px] bg-[#E5A93C]"
        />
      )}

      <div
        className={`flex items-start gap-3 transition-all duration-300 ease-in ${
          completionPhase === 'exiting'
            ? '-translate-x-12 opacity-0 pointer-events-none'
            : 'translate-x-0 opacity-100'
        }`}
      >
      {/* Cursor + Line/Rank Gutter */}
      <div className="flex w-11 shrink-0 items-center justify-end gap-1.5 pt-0.5 font-mono text-xs tabular-nums select-none">
        <span
          aria-hidden="true"
          className={`w-2.5 text-center transition-opacity ${
            isSelected ? 'text-[#E5A93C] opacity-100' : 'opacity-0'
          }`}
        >
          ▸
        </span>
        <span className={isSelected ? 'text-[#E5A93C] font-medium' : 'text-[#5E6778]'}>
          {lineNumber}
        </span>
      </div>

      {/* Drag Handle */}
      <span
        aria-hidden="true"
        title={
          canReorder
            ? 'Drag to prioritize (J / K or Shift+↓ / ↑) or drop onto a sidebar buffer/workspace'
            : undefined
        }
        className={`hidden shrink-0 pt-0.5 text-[#555E6F] transition-colors sm:inline-flex ${
          canReorder
            ? 'cursor-grab active:cursor-grabbing group-hover:text-[#909AAE]'
            : 'opacity-25'
        }`}
      >
        <GripVertical className="h-4 w-4" />
      </span>

      {/* Completion / Ideas / OBE Status Toggle */}
      <button
        type="button"
        role="checkbox"
        aria-checked={isCompleted || isCheckingOff}
        title={
          isCompleted
            ? 'Reopen task to Active (c / Space)'
            : 'Mark completed (c / Space)'
        }
        aria-label={
          isCompleted
            ? `Reopen "${task.title}"`
            : isObe
              ? `Mark OBE task "${task.title}" completed`
              : `Mark "${task.title}" completed`
        }
        onClick={(e) => {
          e.stopPropagation();
          onToggleComplete(task.id);
        }}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5A93C] ${
          isCheckingOff
            ? 'scale-110 border-[#34D399] bg-[#34D399] text-[#071610]'
            : isCompleted
              ? 'border-[#34D399]/70 bg-[#34D399]/15 text-[#34D399]'
              : isObe
                ? 'border-[#384152] bg-[#12161D] text-[#7D8799] hover:border-[#E5A93C] hover:text-[#E5A93C]'
                : isIdea
                  ? 'border-[#334663] bg-[#101826] text-[#60A5FA] hover:border-[#60A5FA]'
                  : 'border-[#384152] bg-[#0E1116] text-transparent hover:border-[#E5A93C]'
        }`}
      >
        {isCheckingOff ? (
          <Check className="h-3.5 w-3.5 stroke-[3]" />
        ) : isObe ? (
          <Minus className="h-3 w-3 stroke-[2.5]" />
        ) : isIdea ? (
          <Lightbulb className="h-3 w-3 stroke-[2.2]" />
        ) : (
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        )}
      </button>

      {/* Multiline Task Title & Clean Unboxed Metadata */}
      <button
        type="button"
        onClick={() => onSelect(task.id)}
        onDoubleClick={() => onEdit(task.id)}
        title="Click to select (j / k) · Double-click to edit (Enter / e)"
        aria-label={`Select task "${task.title}"`}
        className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
      >
        <div
          className={`whitespace-pre-wrap break-words text-[14.5px] leading-snug transition-colors duration-150 ${
            isCheckingOff
              ? 'text-[#8ADBB8] line-through decoration-[#34D399]/80'
              : isCompleted
                ? 'text-[#848E9F] line-through decoration-[#4B5364]'
                : isObe
                  ? 'text-[#8F98A8] line-through decoration-[#5E6778]'
                  : isSelected
                    ? 'text-[#F6F8FB] font-medium'
                    : 'text-[#DCE1EA]'
          }`}
        >
          {task.title}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11.5px] leading-tight text-[#7B8598]">
          {isFocused && (
            <>
              <span className="font-semibold text-[#E5A93C]">Focusing</span>
              <span aria-hidden="true" className="text-[#3C4454]">
                ·
              </span>
            </>
          )}

          <span className={priorityInfo.className}>{priorityInfo.label}</span>
          <span aria-hidden="true" className="text-[#3C4454]">
            ·
          </span>
          <span className="text-[#8E98AB]">{task.area}</span>

          {isObe && task.obeReason && (
            <>
              <span aria-hidden="true" className="text-[#3C4454]">
                ·
              </span>
              <span className="max-w-[420px] truncate text-[#A9B2C3]">
                OBE: {task.obeReason}
              </span>
            </>
          )}

          {!isObe && task.notes && (
            <>
              <span aria-hidden="true" className="hidden text-[#3C4454] md:inline">
                ·
              </span>
              <span className="hidden max-w-[420px] truncate text-[#788296] md:inline">
                {task.notes}
              </span>
            </>
          )}

          <span aria-hidden="true" className="text-[#3C4454]">
            ·
          </span>
          <time
            dateTime={displayTime.iso}
            data-testid={`task-age-${task.id}`}
            title={exactTimestamp ? `${displayTime.label} ${exactTimestamp}` : undefined}
            className="tabular-nums text-[#6E788B] underline decoration-dotted decoration-transparent underline-offset-2 transition-colors hover:text-[#C5CEDD] hover:decoration-[#5B6577]"
          >
            {formatRelativeAge(displayTime.iso)}
          </time>
        </div>
      </button>

      {/* Row Quick Actions (visible on selected row or hover) */}
      <div
        className={`flex shrink-0 items-center gap-0.5 transition-opacity duration-150 ${
          isSelected || isFocused
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        {!isCompleted && !isObe && (
          <button
            type="button"
            data-testid={`focus-task-btn-${task.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onStartFocus(task.id);
            }}
            title="Start Focus timer on this task (f)"
            aria-label={`Start Focus timer on "${task.title}"`}
            className={`flex h-8 w-8 items-center justify-center rounded transition-colors focus-visible:outline-2 focus-visible:outline-[#E5A93C] ${
              isFocused
                ? 'bg-[#262013] text-[#E5A93C]'
                : 'text-[#8E98AB] hover:bg-[#1D232E] hover:text-[#E5A93C]'
            }`}
          >
            <Play className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          data-testid={`edit-task-btn-${task.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onEdit(task.id);
          }}
          title="Edit task details & dates (Enter / e)"
          aria-label={`Edit "${task.title}"`}
          className="flex h-8 w-8 items-center justify-center rounded text-[#8E98AB] transition-colors hover:bg-[#1D232E] hover:text-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        {task.bucket !== 'active' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPromoteToActive(task.id);
            }}
            title="Promote to Active (a)"
            aria-label={`Promote "${task.title}" to Active`}
            className="flex h-8 w-8 items-center justify-center rounded text-[#8E98AB] transition-colors hover:bg-[#1D232E] hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}

        {(task.bucket === 'active' || task.bucket === 'ideas') && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveToBacklog(task.id);
            }}
            title="Move to Backlog (b)"
            aria-label={`Move "${task.title}" to Backlog`}
            className="flex h-8 w-8 items-center justify-center rounded text-[#8E98AB] transition-colors hover:bg-[#1D232E] hover:text-[#E6EAF0] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <Inbox className="h-3.5 w-3.5" />
          </button>
        )}

        {task.bucket !== 'obe' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestObe(task.id);
            }}
            title="Mark OBE — Overcome By Events (x)"
            aria-label={`Mark "${task.title}" as OBE`}
            className="flex h-8 w-8 items-center justify-center rounded text-[#8E98AB] transition-colors hover:bg-[#1D232E] hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <ArchiveX className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task.id);
          }}
          title="Delete task (dd)"
          aria-label={`Delete "${task.title}"`}
          className="flex h-8 w-8 items-center justify-center rounded text-[#8E98AB] transition-colors hover:bg-[#2A191C] hover:text-[#F87171] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      </div>

      {/* Tactile "Completed" stamp revealed as task slides off-screen */}
      {isCheckingOff && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-0 flex items-center gap-2.5 px-5 font-mono text-xs font-semibold text-[#34D399] transition-all duration-200 delay-75 ${
            completionPhase === 'exiting'
              ? 'translate-x-0 opacity-100'
              : 'translate-x-4 opacity-0'
          }`}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-[4px] border border-[#34D399] bg-[#34D399]/20">
            <Check className="h-3.5 w-3.5 stroke-[2.8]" />
          </span>
          <span>Completed</span>
        </div>
      )}
    </div>
  );
}
