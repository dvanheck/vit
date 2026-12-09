import { useCallback, useEffect, useRef, useState } from 'react';
import { playTimerChime } from '../utils/chime';
import { loadFocusPrefs, saveFocusPrefs } from '../utils/storage';

export type TimerPhase = 'focus' | 'break';
export type FocusViewMode = 'closed' | 'modal' | 'bar';

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function clampMinutes(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface FocusTimerController {
  taskId: string | null;
  phase: TimerPhase;
  view: FocusViewMode;
  focusMinutes: number;
  breakMinutes: number;
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  muted: boolean;
  completedSessions: number;
  completionNotice: string | null;
  startFocusForTask: (taskId: string) => void;
  toggleRunning: () => void;
  resetTimer: () => void;
  switchPhase: (nextPhase: TimerPhase, autoStart?: boolean) => void;
  setFocusMinutes: (minutes: number) => void;
  setBreakMinutes: (minutes: number) => void;
  toggleMuted: () => void;
  testChime: () => void;
  minimizeToBar: () => void;
  expandToModal: () => void;
  endSession: () => void;
}

export function useFocusTimer(): FocusTimerController {
  const initialPrefs = loadFocusPrefs();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [view, setView] = useState<FocusViewMode>('closed');
  const [focusMinutes, setFocusMinutesState] = useState<number>(initialPrefs.focusMinutes);
  const [breakMinutes, setBreakMinutesState] = useState<number>(initialPrefs.breakMinutes);
  const [muted, setMuted] = useState<boolean>(initialPrefs.muted);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(initialPrefs.focusMinutes * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [completedSessions, setCompletedSessions] = useState<number>(0);
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const breakMinutesRef = useRef(breakMinutes);
  breakMinutesRef.current = breakMinutes;
  const focusMinutesRef = useRef(focusMinutes);
  focusMinutesRef.current = focusMinutes;

  // Persist user timer preferences locally
  useEffect(() => {
    saveFocusPrefs({ focusMinutes, breakMinutes, muted });
  }, [focusMinutes, breakMinutes, muted]);

  // Live countdown ticker
  useEffect(() => {
    if (!running || view === 'closed') return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const finishedPhase = phaseRef.current;
          if (!mutedRef.current) {
            playTimerChime(finishedPhase === 'focus' ? 'focus-done' : 'break-done');
          }
          if (finishedPhase === 'focus') {
            setCompletedSessions((c) => c + 1);
            setCompletionNotice('Focus block complete — ready for a break.');
            setPhase('break');
            return breakMinutesRef.current * 60;
          } else {
            setCompletionNotice('Break complete — ready to jump back in.');
            setPhase('focus');
            return focusMinutesRef.current * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, view]);

  // Reflect active countdown in the browser tab title cleanly, reverting to "Kachow" when idle
  useEffect(() => {
    if (view === 'closed' || !taskId) {
      document.title = 'Kachow';
      return;
    }
    const clock = formatTimerClock(remainingSeconds);
    const prefix = phase === 'break' ? `Break ${clock}` : clock;
    document.title = `${running ? prefix : `Paused ${clock}`} · Kachow`;
    return () => {
      document.title = 'Kachow';
    };
  }, [view, taskId, remainingSeconds, running, phase]);

  const startFocusForTask = useCallback(
    (nextTaskId: string) => {
      const switchingTask = nextTaskId !== taskId || view === 'closed';
      setTaskId(nextTaskId);
      setView('modal');
      setCompletionNotice(null);
      if (switchingTask) {
        setPhase('focus');
        setRemainingSeconds(focusMinutesRef.current * 60);
        setRunning(true);
      }
    },
    [taskId, view]
  );

  const toggleRunning = useCallback(() => {
    setCompletionNotice(null);
    setRunning((r) => !r);
  }, []);

  const resetTimer = useCallback(() => {
    setRunning(false);
    setCompletionNotice(null);
    setRemainingSeconds(
      (phaseRef.current === 'focus' ? focusMinutesRef.current : breakMinutesRef.current) * 60
    );
  }, []);

  const switchPhase = useCallback((nextPhase: TimerPhase, autoStart = false) => {
    setPhase(nextPhase);
    setCompletionNotice(null);
    setRemainingSeconds(
      (nextPhase === 'focus' ? focusMinutesRef.current : breakMinutesRef.current) * 60
    );
    setRunning(autoStart);
  }, []);

  const setFocusMinutes = useCallback((rawMinutes: number) => {
    const clamped = clampMinutes(rawMinutes, 1, 180, 25);
    setFocusMinutesState(clamped);
    if (phaseRef.current === 'focus') {
      setRunning(false);
      setRemainingSeconds(clamped * 60);
      setCompletionNotice(null);
    }
  }, []);

  const setBreakMinutes = useCallback((rawMinutes: number) => {
    const clamped = clampMinutes(rawMinutes, 1, 60, 5);
    setBreakMinutesState(clamped);
    if (phaseRef.current === 'break') {
      setRunning(false);
      setRemainingSeconds(clamped * 60);
      setCompletionNotice(null);
    }
  }, []);

  const toggleMuted = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const testChime = useCallback(() => {
    playTimerChime(phaseRef.current === 'focus' ? 'focus-done' : 'break-done');
  }, []);

  const minimizeToBar = useCallback(() => {
    setView('bar');
  }, []);

  const expandToModal = useCallback(() => {
    setView('modal');
  }, []);

  const endSession = useCallback(() => {
    setRunning(false);
    setView('closed');
    setTaskId(null);
    setCompletionNotice(null);
    setPhase('focus');
    setRemainingSeconds(focusMinutesRef.current * 60);
  }, []);

  const totalSeconds = (phase === 'focus' ? focusMinutes : breakMinutes) * 60;

  return {
    taskId,
    phase,
    view,
    focusMinutes,
    breakMinutes,
    remainingSeconds,
    totalSeconds,
    running,
    muted,
    completedSessions,
    completionNotice,
    startFocusForTask,
    toggleRunning,
    resetTimer,
    switchPhase,
    setFocusMinutes,
    setBreakMinutes,
    toggleMuted,
    testChime,
    minimizeToBar,
    expandToModal,
    endSession,
  };
}
