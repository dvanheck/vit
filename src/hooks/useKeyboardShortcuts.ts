import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TaskPriority, WorkspaceState } from '../types/task';
import {
  BUCKET_ORDER,
  cycleTaskPriority,
  cycleWorkspace,
  deleteTask,
  moveSelection,
  moveTaskToBucket,
  redoState,
  reorderTaskByStep,
  switchBucket,
  toggleTaskComplete,
  undoState,
} from '../utils/taskReducer';

interface UseKeyboardShortcutsOptions {
  enabled: boolean;
  commandMode: boolean;
  quickAddOpen: boolean;
  selectedTaskId: string | null;
  priorityFilter: TaskPriority | 'all';
  searchQuery: string;
  focusActive: boolean;
  canOpenAccessManager: boolean;
  setWorkspace: React.Dispatch<React.SetStateAction<WorkspaceState>>;
  applyWorkspaceMutation: (updater: (prev: WorkspaceState) => WorkspaceState) => void;
  openQuickAdd: (position: 'top' | 'bottom', asIdea?: boolean) => void;
  openTaskModal: () => void;
  startFocusOnSelected: () => void;
  expandOrStartFocus: () => void;
  toggleFocusRunning: () => void;
  toggleFocusMuted: () => void;
  toggleFocusPhase: () => void;
  endFocusSession: () => void;
  openObeModal: (taskId: string) => void;
  openWorkspaceModal: () => void;
  openAccessManager: () => void;
  openKeymap: () => void;
  openCommandMode: () => void;
  focusSearch: () => void;
  toggleRelativeNumbers: () => void;
  cyclePriorityFilter: () => void;
}

/**
 * Global Vim-inspired keyboard navigation & triage engine for NORMAL mode.
 * Automatically yields whenever any modal, command bar, quick-add bar, or text input is active.
 */
export function useKeyboardShortcuts({
  enabled,
  commandMode,
  quickAddOpen,
  selectedTaskId,
  priorityFilter,
  searchQuery,
  focusActive,
  canOpenAccessManager,
  setWorkspace,
  applyWorkspaceMutation,
  openQuickAdd,
  openTaskModal,
  startFocusOnSelected,
  expandOrStartFocus,
  toggleFocusRunning,
  toggleFocusMuted,
  toggleFocusPhase,
  endFocusSession,
  openObeModal,
  openWorkspaceModal,
  openAccessManager,
  openKeymap,
  openCommandMode,
  focusSearch,
  toggleRelativeNumbers,
  cyclePriorityFilter,
}: UseKeyboardShortcutsOptions) {
  const [pendingChord, setPendingChord] = useState<'' | 'g' | 'd'>('');
  const chordTimeoutRef = useRef<number | null>(null);

  const clearPendingChord = useCallback(() => {
    if (chordTimeoutRef.current !== null) {
      window.clearTimeout(chordTimeoutRef.current);
      chordTimeoutRef.current = null;
    }
    setPendingChord('');
  }, []);

  const armChord = useCallback(
    (chord: 'g' | 'd') => {
      clearPendingChord();
      setPendingChord(chord);
      chordTimeoutRef.current = window.setTimeout(() => {
        setPendingChord('');
        chordTimeoutRef.current = null;
      }, 900);
    },
    [clearPendingChord]
  );

  useEffect(() => {
    return () => {
      if (chordTimeoutRef.current !== null) {
        window.clearTimeout(chordTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const reorderSelected = (direction: 'up' | 'down') => {
      applyWorkspaceMutation((prev) => {
        if (!prev.selectedTaskId) return prev;
        if (prev.priorityFilter !== 'all' || prev.searchQuery.trim() !== '') {
          return { ...prev, lastMessage: 'Clear filters to reorder queue rank' };
        }
        return reorderTaskByStep(prev, prev.selectedTaskId, direction);
      });
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTextInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r' && !isTextInput) {
        event.preventDefault();
        applyWorkspaceMutation((prev) => redoState(prev));
        return;
      }

      if (isTextInput || commandMode || quickAddOpen || event.metaKey || event.ctrlKey) {
        return;
      }

      const key = event.key;

      // Multi-key chords: gg (top), gt (next workspace), gT (prev workspace), dd (delete)
      if (pendingChord === 'g') {
        clearPendingChord();
        if (key === 'g') {
          event.preventDefault();
          setWorkspace((prev) => moveSelection(prev, 'top'));
          return;
        }
        if (key === 't') {
          event.preventDefault();
          setWorkspace((prev) => cycleWorkspace(prev, 'next'));
          return;
        }
        if (key === 'T') {
          event.preventDefault();
          setWorkspace((prev) => cycleWorkspace(prev, 'prev'));
          return;
        }
      }

      if (pendingChord === 'd') {
        clearPendingChord();
        if (key === 'd') {
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId ? deleteTask(prev, prev.selectedTaskId) : prev
          );
          return;
        }
      }

      if (event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
        event.preventDefault();
        reorderSelected(key === 'ArrowUp' ? 'up' : 'down');
        return;
      }

      switch (key) {
        case 'w':
          event.preventDefault();
          openWorkspaceModal();
          break;
        case '{':
          event.preventDefault();
          setWorkspace((prev) => cycleWorkspace(prev, 'prev'));
          break;
        case '}':
          event.preventDefault();
          setWorkspace((prev) => cycleWorkspace(prev, 'next'));
          break;
        case 'j':
        case 'ArrowDown':
          event.preventDefault();
          setWorkspace((prev) => moveSelection(prev, 'down'));
          break;
        case 'k':
        case 'ArrowUp':
          event.preventDefault();
          setWorkspace((prev) => moveSelection(prev, 'up'));
          break;
        case 'J':
          event.preventDefault();
          reorderSelected('down');
          break;
        case 'K':
          event.preventDefault();
          reorderSelected('up');
          break;
        case 'g':
          event.preventDefault();
          armChord('g');
          break;
        case 'G':
          event.preventDefault();
          setWorkspace((prev) => moveSelection(prev, 'bottom'));
          break;
        case 'd':
          event.preventDefault();
          armChord('d');
          break;
        case '1':
        case '2':
        case '3':
        case '4':
        case '5': {
          event.preventDefault();
          const targetBucket = BUCKET_ORDER[Number(key) - 1];
          if (targetBucket) {
            setWorkspace((prev) => switchBucket(prev, targetBucket));
          }
          break;
        }
        case 'h':
        case '[':
          event.preventDefault();
          setWorkspace((prev) => {
            const idx = BUCKET_ORDER.indexOf(prev.activeBucket);
            return switchBucket(
              prev,
              BUCKET_ORDER[(idx - 1 + BUCKET_ORDER.length) % BUCKET_ORDER.length]
            );
          });
          break;
        case 'l':
        case ']':
          event.preventDefault();
          setWorkspace((prev) => {
            const idx = BUCKET_ORDER.indexOf(prev.activeBucket);
            return switchBucket(prev, BUCKET_ORDER[(idx + 1) % BUCKET_ORDER.length]);
          });
          break;
        case 'o':
          event.preventDefault();
          openQuickAdd('bottom', false);
          break;
        case 'O':
          event.preventDefault();
          openQuickAdd('top', false);
          break;
        case 'I':
          event.preventDefault();
          openQuickAdd('top', true);
          break;
        case 'f':
          if (selectedTaskId) {
            event.preventDefault();
            startFocusOnSelected();
          }
          break;
        case 'F':
          event.preventDefault();
          expandOrStartFocus();
          break;
        case 't':
          if (focusActive) {
            event.preventDefault();
            toggleFocusRunning();
          }
          break;
        case 'm':
          if (focusActive) {
            event.preventDefault();
            toggleFocusMuted();
          }
          break;
        case 'B':
          if (focusActive) {
            event.preventDefault();
            toggleFocusPhase();
          }
          break;
        case 'q':
          if (focusActive) {
            event.preventDefault();
            endFocusSession();
          }
          break;
        case 'A':
          if (canOpenAccessManager) {
            event.preventDefault();
            openAccessManager();
          }
          break;
        case 'v':
          event.preventDefault();
          cyclePriorityFilter();
          break;
        case 'b':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId ? moveTaskToBucket(prev, prev.selectedTaskId, 'backlog') : prev
          );
          break;
        case 'a':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId ? moveTaskToBucket(prev, prev.selectedTaskId, 'active') : prev
          );
          break;
        case 'c':
        case ' ':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId ? toggleTaskComplete(prev, prev.selectedTaskId) : prev
          );
          break;
        case 'x':
          event.preventDefault();
          if (selectedTaskId) openObeModal(selectedTaskId);
          break;
        case 'p':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId ? cycleTaskPriority(prev, prev.selectedTaskId) : prev
          );
          break;
        case 'u':
          event.preventDefault();
          applyWorkspaceMutation((prev) => undoState(prev));
          break;
        case 'e':
        case 'i':
        case 'Enter':
          if (selectedTaskId) {
            event.preventDefault();
            openTaskModal();
          }
          break;
        case 'r':
          event.preventDefault();
          toggleRelativeNumbers();
          break;
        case '/':
          event.preventDefault();
          focusSearch();
          break;
        case ':':
          event.preventDefault();
          openCommandMode();
          break;
        case '?':
          event.preventDefault();
          openKeymap();
          break;
        case 'Escape':
          clearPendingChord();
          if (searchQuery || priorityFilter !== 'all') {
            setWorkspace((prev) => ({
              ...prev,
              searchQuery: '',
              priorityFilter: 'all',
              lastMessage: 'Cleared active filters',
            }));
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    applyWorkspaceMutation,
    armChord,
    canOpenAccessManager,
    clearPendingChord,
    commandMode,
    cyclePriorityFilter,
    enabled,
    endFocusSession,
    expandOrStartFocus,
    focusActive,
    focusSearch,
    openAccessManager,
    openCommandMode,
    openKeymap,
    openObeModal,
    openQuickAdd,
    openTaskModal,
    openWorkspaceModal,
    pendingChord,
    priorityFilter,
    quickAddOpen,
    searchQuery,
    selectedTaskId,
    setWorkspace,
    startFocusOnSelected,
    toggleFocusMuted,
    toggleFocusPhase,
    toggleFocusRunning,
    toggleRelativeNumbers,
  ]);

  return { pendingChord, clearPendingChord };
}
