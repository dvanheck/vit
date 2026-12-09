import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FocusTimerController, formatTimerClock } from '../hooks/useFocusTimer';
import { Task } from '../types/task';
import { ModalDialog } from './ModalDialog';

interface FocusModeProps {
  timer: FocusTimerController;
  task: Task | null;
  onCompleteTask: (taskId: string) => void;
}

/**
 * Compact live Focus/Break timer bar docked above the task queue when minimized.
 */
export function FocusBar({ timer, task, onCompleteTask }: FocusModeProps) {
  if (timer.view !== 'bar' || !task) return null;

  const isBreak = timer.phase === 'break';
  const progress =
    timer.totalSeconds > 0
      ? Math.min(100, Math.max(0, ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100))
      : 0;

  return (
    <div
      data-testid="focus-bar"
      className="relative shrink-0 border-b border-[#252D3B] bg-[#10151E] px-4 py-2 sm:px-5"
    >
      {/* Subtle bottom progress rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[#1B2230]"
      >
        <div
          className={`h-full transition-[width] duration-300 ${
            isBreak ? 'bg-[#34D399]' : 'bg-[#E5A93C]'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={`flex shrink-0 items-center gap-1.5 font-mono text-xs font-semibold ${
              isBreak ? 'text-[#34D399]' : 'text-[#E5A93C]'
            }`}
          >
            {isBreak ? <Coffee className="h-3.5 w-3.5" /> : <Timer className="h-3.5 w-3.5" />}
            <span>{isBreak ? 'BREAK' : 'FOCUS'}</span>
          </span>

          <span
            data-testid="focus-bar-clock"
            className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#F4F6F9]"
          >
            {formatTimerClock(timer.remainingSeconds)}
          </span>

          <span aria-hidden="true" className="text-[#3C4454]">
            ·
          </span>

          <span className="min-w-0 truncate text-xs font-medium text-[#DCE1EA]">
            {task.title}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={timer.toggleRunning}
            title={timer.running ? 'Pause timer (t)' : 'Resume timer (t)'}
            aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
            className="flex h-7 items-center gap-1 rounded border border-[#283142] bg-[#161C27] px-2.5 font-mono text-[11px] font-medium text-[#F1F4F8] transition-colors hover:border-[#3B475C] hover:text-[#E5A93C] whitespace-nowrap"
          >
            {timer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{timer.running ? 'Pause' : 'Resume'}</span>
          </button>

          <button
            type="button"
            onClick={() => timer.switchPhase(isBreak ? 'focus' : 'break', true)}
            title={isBreak ? 'Switch to Focus timer (Shift+B)' : 'Take a Break (Shift+B)'}
            className="rounded border border-[#252C38] bg-[#13171F] px-2 py-1 font-mono text-[11px] text-[#9BA4B5] transition-colors hover:border-[#394356] hover:text-[#F4F6F9] whitespace-nowrap"
          >
            {isBreak ? 'Focus' : 'Break'}
          </button>

          <button
            type="button"
            onClick={timer.toggleMuted}
            title={timer.muted ? 'Unmute alarm chime (m)' : 'Mute alarm chime (m)'}
            aria-label={timer.muted ? 'Unmute alarm chime' : 'Mute alarm chime'}
            className="flex h-7 w-7 items-center justify-center rounded border border-[#252C38] bg-[#13171F] text-[#9BA4B5] transition-colors hover:border-[#394356] hover:text-[#F4F6F9]"
          >
            {timer.muted ? <VolumeX className="h-3.5 w-3.5 text-[#7A8496]" /> : <Volume2 className="h-3.5 w-3.5 text-[#E5A93C]" />}
          </button>

          {task.bucket !== 'completed' && (
            <button
              type="button"
              onClick={() => {
                onCompleteTask(task.id);
                timer.endSession();
              }}
              title="Mark focused task complete & end focus session (expand with Shift+F, then c)"
              className="flex h-7 items-center gap-1 rounded border border-[#214536] bg-[#10241C] px-2 font-mono text-[11px] font-medium text-[#34D399] transition-colors hover:bg-[#153125] whitespace-nowrap"
            >
              <CheckCircle2 className="h-3 w-3" />
              <span className="hidden sm:inline">Done</span>
            </button>
          )}

          <button
            type="button"
            onClick={timer.expandToModal}
            title="Expand Focus View (Shift+F)"
            aria-label="Expand Focus View"
            className="flex h-7 w-7 items-center justify-center rounded border border-[#252C38] bg-[#13171F] text-[#9BA4B5] transition-colors hover:border-[#394356] hover:text-[#F4F6F9]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={timer.endSession}
            title="End focus session (q)"
            aria-label="End focus session"
            className="flex h-7 w-7 items-center justify-center rounded text-[#7D8799] transition-colors hover:bg-[#1B212C] hover:text-[#F4F6F9]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Distraction-free Focus View modal with customizable Focus & Break minute inputs,
 * muteable Web Audio chime, minimize-to-bar toggle, and task completion action.
 */
export function FocusModal({ timer, task, onCompleteTask }: FocusModeProps) {
  const isOpen = timer.view === 'modal' && Boolean(task);

  // Full keyboard controls for Focus Mode (when not typing in minute inputs)
  useEffect(() => {
    if (!isOpen || !task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        if (e.key === 'Enter') {
          e.preventDefault();
          target.blur();
        }
        return;
      }
      const key = e.key.toLowerCase();
      if (e.key === ' ') {
        e.preventDefault();
        timer.toggleRunning();
      } else if (key === 'm') {
        e.preventDefault();
        timer.toggleMuted();
      } else if (key === 'r') {
        e.preventDefault();
        timer.resetTimer();
      } else if (key === '1') {
        e.preventDefault();
        timer.switchPhase('focus', false);
      } else if (key === '2') {
        e.preventDefault();
        timer.switchPhase('break', false);
      } else if (key === 'b') {
        e.preventDefault();
        timer.switchPhase(timer.phase === 'break' ? 'focus' : 'break', false);
      } else if (key === 't') {
        e.preventDefault();
        timer.testChime();
      } else if (key === 'c' && task.bucket !== 'completed') {
        e.preventDefault();
        onCompleteTask(task.id);
        timer.endSession();
      } else if (key === 'q') {
        e.preventDefault();
        timer.endSession();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCompleteTask, task, timer]);

  if (!task) return null;

  const isBreak = timer.phase === 'break';
  const progress =
    timer.totalSeconds > 0
      ? Math.min(100, Math.max(0, ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100))
      : 0;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={timer.minimizeToBar}
      title={isBreak ? 'Break Timer' : 'Focus Mode'}
      titleId="focus-modal-title"
      testId="focus-modal"
      maxWidthClass="max-w-lg"
      closeLabel="Minimize to timer bar"
      closeTitle="Minimize to timer bar (Esc)"
      icon={
        isBreak ? (
          <Coffee className="h-4 w-4 text-[#34D399]" />
        ) : (
          <Timer className="h-4 w-4 text-[#E5A93C]" />
        )
      }
      headerRight={
        <button
          type="button"
          data-testid="focus-minimize-btn"
          onClick={timer.minimizeToBar}
          title="Minimize to compact timer bar above task list (Esc)"
          className="flex items-center gap-1.5 rounded border border-[#252C38] bg-[#141922] px-2.5 py-1 font-mono text-[11px] text-[#9BA4B5] transition-colors hover:border-[#394356] hover:text-[#F4F6F9] whitespace-nowrap"
        >
          <Minimize2 className="h-3 w-3" />
          <span>Minimize</span>
        </button>
      }
    >
      <div className="overflow-y-auto px-6 py-5">
        {/* Phase Switcher */}
        <div
          role="group"
          aria-label="Timer phase"
          className="grid grid-cols-2 gap-1 rounded-md border border-[#1E2430] bg-[#0B0D10] p-1"
        >
          <button
            type="button"
            aria-pressed={!isBreak}
            title="Switch to Focus timer (1 · or b to toggle)"
            onClick={() => timer.switchPhase('focus', false)}
            className={`flex items-center justify-center gap-1.5 rounded py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
              !isBreak
                ? 'bg-[#1D232E] text-[#E5A93C]'
                : 'text-[#7E889A] hover:text-[#D0D6E0]'
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            <span>Focus ({timer.focusMinutes}m)</span>
          </button>
          <button
            type="button"
            aria-pressed={isBreak}
            title="Switch to Break timer (2 · or b to toggle)"
            onClick={() => timer.switchPhase('break', false)}
            className={`flex items-center justify-center gap-1.5 rounded py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
              isBreak
                ? 'bg-[#152822] text-[#34D399]'
                : 'text-[#7E889A] hover:text-[#D0D6E0]'
            }`}
          >
            <Coffee className="h-3.5 w-3.5" />
            <span>Break ({timer.breakMinutes}m)</span>
          </button>
        </div>

        {/* Focused Task Context */}
        <div className="mt-4 rounded-md border border-[#1D232E] bg-[#0C0F14] px-4 py-3">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#7A8496]">
            <span>P{task.priority} · {task.area}</span>
            {timer.completedSessions > 0 && (
              <span className="tabular-nums text-[#9BA4B5]">
                {timer.completedSessions} {timer.completedSessions === 1 ? 'session' : 'sessions'} completed
              </span>
            )}
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm font-medium leading-snug text-[#F4F6F9]">
            {task.title}
          </p>
          {task.notes.trim() && (
            <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap break-words border-t border-[#1A202B] pt-2 text-xs leading-relaxed text-[#8E98AB]">
              {task.notes}
            </p>
          )}
        </div>

        {/* Countdown Display */}
        <div className="mt-6 text-center">
          <div
            data-testid="focus-modal-clock"
            className={`font-mono text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl ${
              isBreak ? 'text-[#34D399]' : 'text-[#F6F8FB]'
            }`}
          >
            {formatTimerClock(timer.remainingSeconds)}
          </div>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#191F2A]">
            <div
              className={`h-full transition-[width] duration-300 ${
                isBreak ? 'bg-[#34D399]' : 'bg-[#E5A93C]'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>

          {timer.completionNotice && (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 font-mono text-xs text-[#E5A93C]"
            >
              {timer.completionNotice}
            </p>
          )}
        </div>

        {/* Primary Timer Controls */}
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            data-testid="focus-toggle-btn"
            onClick={timer.toggleRunning}
            title={timer.running ? 'Pause timer (Space)' : 'Start timer (Space)'}
            className={`flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] ${
              isBreak
                ? 'bg-[#34D399] text-[#0A1912] hover:bg-[#4ADE80]'
                : 'bg-[#E5A93C] text-[#111317] hover:bg-[#EDB857]'
            }`}
          >
            {timer.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{timer.running ? 'Pause' : 'Start'}</span>
          </button>

          <button
            type="button"
            onClick={timer.resetTimer}
            title="Reset current timer (r)"
            className="flex items-center gap-1.5 rounded-md border border-[#262D3B] bg-[#141922] px-3.5 py-2.5 text-xs font-medium text-[#C5CEDD] transition-colors hover:border-[#394356] hover:text-[#F4F6F9] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            data-testid="focus-mute-btn"
            onClick={timer.toggleMuted}
            title={timer.muted ? 'Unmute alarm chime (m)' : 'Mute alarm chime (m)'}
            className="flex items-center gap-1.5 rounded-md border border-[#262D3B] bg-[#141922] px-3.5 py-2.5 text-xs font-medium text-[#C5CEDD] transition-colors hover:border-[#394356] hover:text-[#F4F6F9] whitespace-nowrap"
          >
            {timer.muted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-[#7A8496]" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#E5A93C]" />
                <span>Chime on</span>
              </>
            )}
          </button>
        </div>

        {/* Custom Minute Inputs + Sound Preview */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#1D232E] pt-4">
          <div>
            <label
              htmlFor="focus-minutes-input"
              className="mb-1 block font-mono text-[11px] text-[#8B95A7]"
            >
              Focus minutes
            </label>
            <input
              id="focus-minutes-input"
              type="number"
              min={1}
              max={180}
              value={timer.focusMinutes}
              title="Custom focus duration (1–180 min · Enter to apply)"
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed)) timer.setFocusMinutes(parsed);
              }}
              className="w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-3 py-1.5 font-mono text-xs tabular-nums text-[#F4F6F9] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="break-minutes-input"
              className="mb-1 block font-mono text-[11px] text-[#8B95A7]"
            >
              Break minutes
            </label>
            <input
              id="break-minutes-input"
              type="number"
              min={1}
              max={60}
              value={timer.breakMinutes}
              title="Custom break duration (1–60 min · Enter to apply)"
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed)) timer.setBreakMinutes(parsed);
              }}
              className="w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-3 py-1.5 font-mono text-xs tabular-nums text-[#F4F6F9] focus:border-[#34D399] focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1D232E] pt-4">
          <button
            type="button"
            onClick={timer.testChime}
            title="Preview the completion chime sound (t)"
            className="font-mono text-[11px] text-[#7F899C] transition-colors hover:text-[#E5A93C] whitespace-nowrap"
          >
            Test chime
          </button>

          <div className="flex items-center gap-2">
            {task.bucket !== 'completed' && (
              <button
                type="button"
                onClick={() => {
                  onCompleteTask(task.id);
                  timer.endSession();
                }}
                title="Mark task done and exit Focus Mode (c)"
                className="flex items-center gap-1.5 rounded-md border border-[#214536] bg-[#10241C] px-3 py-1.5 text-xs font-medium text-[#34D399] transition-colors hover:bg-[#153125] whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Mark done</span>
              </button>
            )}
            <button
              type="button"
              onClick={timer.endSession}
              title="Stop timer and close Focus Mode (q)"
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[#8E98AB] transition-colors hover:bg-[#1B212C] hover:text-[#F4F6F9] whitespace-nowrap"
            >
              End session
            </button>
          </div>
        </div>

        <div className="mt-3 text-center font-mono text-[10.5px] text-[#667084]">
          Space play/pause · 1/2/b phase · r reset · m mute · t chime · c done · Esc minimize · q end
        </div>
      </div>
    </ModalDialog>
  );
}
