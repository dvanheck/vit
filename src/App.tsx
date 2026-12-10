import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  FolderKanban,
  Lightbulb,
  Menu,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AccessManagerModal } from './components/AccessManagerModal';
import { CommandBar } from './components/CommandBar';
import { FocusBar, FocusModal } from './components/FocusMode';
import { KeymapModal } from './components/KeymapModal';
import { ObePromptModal } from './components/ObePromptModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { QuickAddBar } from './components/QuickAddBar';
import { Sidebar } from './components/Sidebar';
import { SignInScreen } from './components/SignInScreen';
import { TaskModal } from './components/TaskModal';
import { TaskRow } from './components/TaskRow';
import { WorkspaceModal } from './components/WorkspaceModal';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useWorkspaceSync } from './hooks/useWorkspaceSync';
import { TaskBucket, VimMode } from './types/task';
import { exportTasksJson } from './utils/storage';
import {
  BUCKET_META,
  addTask,
  clearObeTasks,
  createWorkspace,
  deleteTask,
  deleteWorkspace,
  getBucketCounts,
  getVisibleTasks,
  getWorkspaceTaskCounts,
  moveTaskToBucket,
  moveTaskToWorkspace,
  parseVimCommand,
  redoState,
  renameWorkspace,
  reorderTaskByStep,
  reorderTaskRelativeToTarget,
  resolveWorkspaceByQuery,
  setTaskPriority,
  sortBucket,
  switchBucket,
  switchWorkspace,
  toggleTaskComplete,
  undoState,
  updateTask,
} from './utils/taskReducer';

export default function App() {
  const {
    authReady,
    user,
    authBusy,
    authError,
    accessStatus,
    isAdmin,
    showWorkspace,
    cloudLoading,
    fatalError,
    allowedEmails,
    accountSummary,
    workspace,
    setWorkspace,
    applyWorkspaceMutation,
    handleSignInGoogle,
    handleSignOut,
    enterLocalSandbox,
    handleResetDemo,
    handleAddAllowedEmail,
    handleRemoveAllowedEmail,
  } = useWorkspaceSync();

  const focusTimer = useFocusTimer();

  // Modal & UI interaction states
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPosition, setQuickAddPosition] = useState<'top' | 'bottom'>('bottom');
  const [captureIdeaMode, setCaptureIdeaMode] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [obeTargetId, setObeTargetId] = useState<string | null>(null);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [keymapOpen, setKeymapOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [relativeNumbers, setRelativeNumbers] = useState(false);

  // Search & Command mode states
  const [searchFocused, setSearchFocused] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [commandText, setCommandText] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Drag-and-drop state
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    taskId: string;
    placement: 'before' | 'after';
  } | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<TaskBucket | null>(null);
  const [dragOverWorkspaceId, setDragOverWorkspaceId] = useState<string | null>(null);

  // Tactile check-off animation state per task ('checking' -> 'exiting' -> commit)
  const [completingPhases, setCompletingPhases] = useState<
    Record<string, 'checking' | 'exiting'>
  >({});
  const completionTimersRef = useRef<Map<string, number[]>>(new Map());

  useEffect(() => {
    const timers = completionTimersRef.current;
    return () => {
      timers.forEach((ids) => ids.forEach((id) => window.clearTimeout(id)));
      timers.clear();
    };
  }, []);

  // Surface fatal Firestore errors to React ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  // Derived data scoped to active workspace
  const activeWorkspace = useMemo(
    () =>
      workspace.workspaces.find((w) => w.id === workspace.activeWorkspaceId) ??
      workspace.workspaces[0],
    [workspace.workspaces, workspace.activeWorkspaceId]
  );

  const workspaceCounts = useMemo(
    () => getWorkspaceTaskCounts(workspace.tasks),
    [workspace.tasks]
  );

  const counts = useMemo(
    () => getBucketCounts(workspace.tasks, workspace.activeWorkspaceId),
    [workspace.tasks, workspace.activeWorkspaceId]
  );

  const visibleTasks = useMemo(
    () =>
      getVisibleTasks(
        workspace.tasks,
        workspace.activeBucket,
        workspace.priorityFilter,
        workspace.searchQuery,
        workspace.activeWorkspaceId
      ),
    [
      workspace.tasks,
      workspace.activeBucket,
      workspace.priorityFilter,
      workspace.searchQuery,
      workspace.activeWorkspaceId,
    ]
  );

  const selectedTask = useMemo(
    () => workspace.tasks.find((t) => t.id === workspace.selectedTaskId) ?? null,
    [workspace.tasks, workspace.selectedTaskId]
  );

  const focusedTask = useMemo(
    () => (focusTimer.taskId ? workspace.tasks.find((t) => t.id === focusTimer.taskId) ?? null : null),
    [workspace.tasks, focusTimer.taskId]
  );

  // End Focus session cleanly if the focused task is removed
  useEffect(() => {
    if (focusTimer.taskId && !focusedTask) {
      focusTimer.endSession();
    }
  }, [focusTimer, focusedTask]);

  const selectedVisibleIndex = useMemo(
    () => visibleTasks.findIndex((t) => t.id === workspace.selectedTaskId),
    [visibleTasks, workspace.selectedTaskId]
  );

  const obeTargetTask = useMemo(
    () => (obeTargetId ? workspace.tasks.find((t) => t.id === obeTargetId) ?? null : null),
    [workspace.tasks, obeTargetId]
  );

  const canReorder =
    workspace.priorityFilter === 'all' && workspace.searchQuery.trim() === '';

  const anyModalOpen =
    taskModalOpen ||
    focusTimer.view === 'modal' ||
    keymapOpen ||
    Boolean(obeTargetId) ||
    workspaceModalOpen ||
    accessModalOpen;

  const currentMode: VimMode = commandMode
    ? 'COMMAND'
    : searchFocused
      ? 'SEARCH'
      : quickAddOpen || anyModalOpen
        ? 'INSERT'
        : 'NORMAL';

  const openQuickAdd = useCallback((position: 'top' | 'bottom', asIdea = false) => {
    setCommandMode(false);
    setCaptureIdeaMode(asIdea);
    setQuickAddPosition(asIdea ? 'top' : position);
    setQuickAddOpen(true);
  }, []);

  const handleOpenTaskModal = useCallback(
    (taskId?: string) => {
      if (taskId) {
        setWorkspace((prev) => ({ ...prev, selectedTaskId: taskId }));
      }
      setTaskModalOpen(true);
    },
    [setWorkspace]
  );

  const handleStartFocus = useCallback(
    (taskId: string) => {
      setWorkspace((prev) => ({ ...prev, selectedTaskId: taskId }));
      focusTimer.startFocusForTask(taskId);
    },
    [focusTimer, setWorkspace]
  );

  const handleToggleComplete = useCallback(
    (taskId: string) => {
      if (completionTimersRef.current.has(taskId)) return;

      const targetTask = workspace.tasks.find((t) => t.id === taskId);
      const isVisibleUncompleted =
        Boolean(targetTask) &&
        targetTask?.bucket !== 'completed' &&
        visibleTasks.some((t) => t.id === taskId);
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (!isVisibleUncompleted || prefersReducedMotion) {
        applyWorkspaceMutation((prev) => toggleTaskComplete(prev, taskId));
        return;
      }

      setCompletingPhases((prev) => ({ ...prev, [taskId]: 'checking' }));

      const slideTimer = window.setTimeout(() => {
        setCompletingPhases((prev) => (prev[taskId] ? { ...prev, [taskId]: 'exiting' } : prev));
      }, 220);

      const commitTimer = window.setTimeout(() => {
        completionTimersRef.current.delete(taskId);
        setCompletingPhases((prev) => {
          if (!(taskId in prev)) return prev;
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
        applyWorkspaceMutation((prev) => toggleTaskComplete(prev, taskId));
      }, 720);

      completionTimersRef.current.set(taskId, [slideTimer, commitTimer]);
    },
    [applyWorkspaceMutation, visibleTasks, workspace.tasks]
  );

  const handleExecuteCommand = useCallback(
    (raw: string) => {
      const parsed = parseVimCommand(raw);
      setCommandMode(false);
      setCommandText('');

      if (parsed.type === 'help') {
        setKeymapOpen(true);
        return;
      }
      if (parsed.type === 'focus') {
        if (workspace.selectedTaskId) {
          focusTimer.startFocusForTask(workspace.selectedTaskId);
        } else {
          setWorkspace((prev) => ({ ...prev, lastMessage: 'Select a task first to start Focus Mode' }));
        }
        return;
      }
      if (parsed.type === 'access') {
        if (isAdmin && accountSummary.mode === 'cloud') {
          setAccessModalOpen(true);
        } else {
          setWorkspace((prev) => ({
            ...prev,
            lastMessage: 'Allowlist manager is available only for the signed-in admin account',
          }));
        }
        return;
      }
      if (parsed.type === 'export') {
        exportTasksJson(workspace.tasks, workspace.workspaces);
        setWorkspace((prev) => ({
          ...prev,
          lastMessage: `Exported ${prev.tasks.length} tasks across ${prev.workspaces.length} workspaces`,
        }));
        return;
      }

      applyWorkspaceMutation((prev) => {
        switch (parsed.type) {
          case 'new':
            return addTask(prev, {
              rawTitle: parsed.title,
              priority: parsed.priority,
              area: parsed.area,
              position: parsed.position,
            });
          case 'capture-idea':
            return addTask(prev, {
              rawTitle: parsed.title,
              bucket: 'ideas',
              priority: parsed.priority,
              area: parsed.area,
              position: 'top',
              stayInCurrentBucket: true,
            });
          case 'bucket':
            return switchBucket(prev, parsed.target);
          case 'ws-switch': {
            const target = resolveWorkspaceByQuery(prev.workspaces, parsed.query);
            if (!target) {
              return {
                ...prev,
                lastMessage: `No workspace matching "${parsed.query}" · use :ws-new ${parsed.query}`,
              };
            }
            return switchWorkspace(prev, target.id);
          }
          case 'ws-create':
            return createWorkspace(prev, parsed.name);
          case 'ws-move-task': {
            if (!prev.selectedTaskId) {
              return { ...prev, lastMessage: 'No task selected' };
            }
            const target = resolveWorkspaceByQuery(prev.workspaces, parsed.query);
            if (!target) {
              return { ...prev, lastMessage: `No workspace matching "${parsed.query}"` };
            }
            return moveTaskToWorkspace(prev, prev.selectedTaskId, target.id);
          }
          case 'move':
            if (!prev.selectedTaskId) {
              return { ...prev, lastMessage: 'No task selected' };
            }
            return moveTaskToBucket(prev, prev.selectedTaskId, parsed.target, {
              obeReason: parsed.reason,
            });
          case 'priority':
            if (!prev.selectedTaskId) {
              return { ...prev, lastMessage: 'No task selected' };
            }
            return setTaskPriority(prev, prev.selectedTaskId, parsed.priority);
          case 'delete':
            if (!prev.selectedTaskId) {
              return { ...prev, lastMessage: 'No task selected' };
            }
            return deleteTask(prev, prev.selectedTaskId);
          case 'undo':
            return undoState(prev);
          case 'redo':
            return redoState(prev);
          case 'sort':
            return sortBucket(prev, prev.activeBucket, parsed.by);
          case 'clear-obe':
            return clearObeTasks(prev);
          case 'filter':
            return {
              ...prev,
              searchQuery: parsed.query,
              lastMessage: parsed.query
                ? `Filtered by "${parsed.query}"`
                : 'Cleared search filter',
            };
          case 'error':
            return { ...prev, lastMessage: parsed.message };
        }
      });
    },
    [
      accountSummary.mode,
      applyWorkspaceMutation,
      focusTimer,
      isAdmin,
      setWorkspace,
      workspace.selectedTaskId,
      workspace.tasks,
      workspace.workspaces,
    ]
  );

  // Global Vim keyboard engine
  const { pendingChord } = useKeyboardShortcuts({
    enabled: showWorkspace && !anyModalOpen,
    commandMode,
    quickAddOpen,
    selectedTaskId: workspace.selectedTaskId,
    priorityFilter: workspace.priorityFilter,
    searchQuery: workspace.searchQuery,
    focusActive: focusTimer.view === 'bar' && Boolean(focusedTask),
    canOpenAccessManager: isAdmin && accountSummary.mode === 'cloud',
    setWorkspace,
    applyWorkspaceMutation,
    openQuickAdd,
    openTaskModal: () => setTaskModalOpen(true),
    startFocusOnSelected: () => {
      if (workspace.selectedTaskId) {
        focusTimer.startFocusForTask(workspace.selectedTaskId);
      }
    },
    expandOrStartFocus: () => {
      if (focusTimer.view === 'bar' && focusedTask) {
        focusTimer.expandToModal();
      } else if (workspace.selectedTaskId) {
        focusTimer.startFocusForTask(workspace.selectedTaskId);
      }
    },
    toggleFocusRunning: focusTimer.toggleRunning,
    toggleFocusMuted: focusTimer.toggleMuted,
    toggleFocusPhase: () => {
      focusTimer.switchPhase(focusTimer.phase === 'break' ? 'focus' : 'break', true);
    },
    endFocusSession: focusTimer.endSession,
    openObeModal: (taskId) => setObeTargetId(taskId),
    openWorkspaceModal: () => setWorkspaceModalOpen(true),
    openAccessManager: () => setAccessModalOpen(true),
    openKeymap: () => setKeymapOpen(true),
    openCommandMode: () => {
      setCommandText('');
      setCommandMode(true);
    },
    focusSearch: () => searchInputRef.current?.focus(),
    toggleCompleteSelected: () => {
      if (workspace.selectedTaskId) {
        handleToggleComplete(workspace.selectedTaskId);
      }
    },
    toggleRelativeNumbers: () => {
      setRelativeNumbers((prev) => {
        const next = !prev;
        setWorkspace((w) => ({
          ...w,
          lastMessage: next
            ? 'Enabled relative Vim line numbers'
            : 'Switched to absolute queue ranks',
        }));
        return next;
      });
    },
    cyclePriorityFilter: () => {
      setWorkspace((prev) => {
        const order: Array<'all' | 1 | 2 | 3> = ['all', 1, 2, 3];
        const nextFilter = order[(order.indexOf(prev.priorityFilter) + 1) % order.length];
        return {
          ...prev,
          priorityFilter: nextFilter,
          lastMessage:
            nextFilter === 'all' ? 'Showing all priorities' : `Filtered to P${nextFilter}`,
        };
      });
    },
  });

  // Drag-and-drop handlers
  const clearDragState = useCallback(() => {
    setDraggingTaskId(null);
    setDropTarget(null);
    setDragOverBucket(null);
    setDragOverWorkspaceId(null);
  }, []);

  const handleDragStart = useCallback(
    (taskId: string, event: React.DragEvent<HTMLDivElement>) => {
      setDraggingTaskId(taskId);
      setWorkspace((prev) => ({ ...prev, selectedTaskId: taskId }));
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', taskId);
    },
    [setWorkspace]
  );

  const handleDragOverRow = useCallback(
    (targetTaskId: string, event: React.DragEvent<HTMLDivElement>) => {
      if (!canReorder || !draggingTaskId || draggingTaskId === targetTaskId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const rect = event.currentTarget.getBoundingClientRect();
      const placement: 'before' | 'after' =
        event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setDropTarget((prev) =>
        prev?.taskId === targetTaskId && prev.placement === placement
          ? prev
          : { taskId: targetTaskId, placement }
      );
    },
    [canReorder, draggingTaskId]
  );

  const handleDropOnRow = useCallback(
    (targetTaskId: string, event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const draggedId = draggingTaskId || event.dataTransfer.getData('text/plain');
      if (draggedId && draggedId !== targetTaskId && canReorder) {
        const placement = dropTarget?.placement ?? 'after';
        applyWorkspaceMutation((prev) =>
          reorderTaskRelativeToTarget(prev, draggedId, targetTaskId, placement)
        );
      }
      clearDragState();
    },
    [applyWorkspaceMutation, canReorder, clearDragState, draggingTaskId, dropTarget]
  );

  const handleDropTaskOnBucket = useCallback(
    (targetBucket: TaskBucket) => {
      if (!draggingTaskId) return;
      const draggedId = draggingTaskId;
      clearDragState();
      if (targetBucket === 'obe') {
        setObeTargetId(draggedId);
        return;
      }
      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, draggedId, targetBucket));
    },
    [applyWorkspaceMutation, clearDragState, draggingTaskId]
  );

  const handleDropTaskOnWorkspace = useCallback(
    (targetWorkspaceId: string) => {
      if (!draggingTaskId) return;
      const draggedId = draggingTaskId;
      clearDragState();
      applyWorkspaceMutation((prev) => moveTaskToWorkspace(prev, draggedId, targetWorkspaceId));
    },
    [applyWorkspaceMutation, clearDragState, draggingTaskId]
  );

  // Initializing auth or verifying allowlist
  if ((!authReady || (user && accessStatus === 'checking')) && !showWorkspace) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#0B0D10] font-mono text-xs text-[#8A94A6]">
        {user ? 'Verifying account access...' : 'Initializing Kachow...'}
      </div>
    );
  }

  // Unauthenticated or invite-only denied view
  if (!showWorkspace) {
    return (
      <SignInScreen
        loading={authBusy}
        error={authError}
        deniedEmail={accessStatus === 'denied' ? (user?.email ?? 'this account') : null}
        onSignInGoogle={() => {
          void handleSignInGoogle();
        }}
        onSignOut={() => {
          void handleSignOut();
        }}
        onContinueLocal={enterLocalSandbox}
      />
    );
  }

  const activeBucketMeta = BUCKET_META[workspace.activeBucket];

  const renderQuickAdd = (position: 'top' | 'bottom') => {
    if (!quickAddOpen || quickAddPosition !== position) return null;
    return (
      <QuickAddBar
        isOpen={quickAddOpen}
        position={position}
        bucket={captureIdeaMode ? 'ideas' : workspace.activeBucket}
        captureIdeaMode={captureIdeaMode}
        currentBufferLabel={activeBucketMeta.shortLabel}
        onSubmit={({ rawTitle, priority, position: pos, captureIdeaMode: isIdeaCapture }) => {
          applyWorkspaceMutation((prev) =>
            addTask(prev, {
              rawTitle,
              priority,
              position: pos,
              bucket: isIdeaCapture ? 'ideas' : prev.activeBucket,
              stayInCurrentBucket: isIdeaCapture,
            })
          );
          setQuickAddOpen(false);
          setCaptureIdeaMode(false);
        }}
        onCancel={() => {
          setQuickAddOpen(false);
          setCaptureIdeaMode(false);
        }}
      />
    );
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#0B0D10] text-[#E6EAF0]">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Sidebar */}
        <Sidebar
          workspaces={workspace.workspaces}
          activeWorkspaceId={workspace.activeWorkspaceId}
          workspaceCounts={workspaceCounts}
          dragOverWorkspaceId={dragOverWorkspaceId}
          activeBucket={workspace.activeBucket}
          counts={counts}
          priorityFilter={workspace.priorityFilter}
          dragOverBucket={dragOverBucket}
          mobileOpen={mobileNavOpen}
          account={accountSummary}
          isAdmin={isAdmin}
          onCloseMobile={() => setMobileNavOpen(false)}
          onSelectWorkspace={(wsId) => setWorkspace((prev) => switchWorkspace(prev, wsId))}
          onOpenWorkspaceModal={() => setWorkspaceModalOpen(true)}
          onDropTaskOnWorkspace={handleDropTaskOnWorkspace}
          onDragOverWorkspace={setDragOverWorkspaceId}
          onSelectBucket={(bucket) => setWorkspace((prev) => switchBucket(prev, bucket))}
          onSelectPriorityFilter={(filter) =>
            setWorkspace((prev) => ({
              ...prev,
              priorityFilter: filter,
              lastMessage: filter === 'all' ? 'Showing all priorities' : `Filtered to P${filter}`,
            }))
          }
          onDropTaskOnBucket={handleDropTaskOnBucket}
          onDragOverBucket={setDragOverBucket}
          onOpenKeymap={() => setKeymapOpen(true)}
          onOpenAccessManager={() => setAccessModalOpen(true)}
          onExportJson={() => {
            exportTasksJson(workspace.tasks, workspace.workspaces);
            setWorkspace((prev) => ({
              ...prev,
              lastMessage: `Exported ${prev.tasks.length} tasks across ${prev.workspaces.length} workspaces`,
            }));
          }}
          onResetDemo={handleResetDemo}
          onSignInGoogle={() => {
            void handleSignInGoogle();
          }}
          onSignOut={() => {
            void handleSignOut();
          }}
        />

        {/* Full-Width Main Buffer */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#0B0D10]">
          {/* Top Bar */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#1D222C] px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                title="Open navigation menu"
                aria-label="Open navigation menu"
                className="rounded p-1.5 text-[#9BA4B5] hover:bg-[#171C24] hover:text-[#F4F6F9] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  data-testid="active-workspace-trigger"
                  onClick={() => setWorkspaceModalOpen(true)}
                  title="Switch or manage workspaces (w · gt / gT)"
                  className="flex shrink-0 items-center gap-1.5 rounded px-1.5 py-1 font-mono text-xs font-medium text-[#E5A93C] transition-colors hover:bg-[#171C24] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[110px] truncate sm:max-w-[160px]">
                    {activeWorkspace?.name ?? 'Work'}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                <span aria-hidden="true" className="font-mono text-xs text-[#3C4454]">
                  /
                </span>
                <h1 className="truncate font-[var(--font-display)] text-[15px] font-semibold tracking-tight text-[#F4F6F9] whitespace-nowrap">
                  <span className="sm:hidden">{activeBucketMeta.shortLabel}</span>
                  <span className="hidden sm:inline">{activeBucketMeta.label}</span>
                </h1>
                <span className="hidden font-mono text-xs text-[#6E788B] tabular-nums md:inline whitespace-nowrap">
                  {visibleTasks.length} {visibleTasks.length === 1 ? 'item' : 'items'}
                </span>
              </div>
            </div>

            {/* Search Input, Focus Trigger & Primary Action */}
            <div className="flex shrink-0 items-center justify-end gap-2 sm:max-w-md sm:flex-1">
              <div className="relative hidden w-full items-center sm:flex">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#6D778A]"
                />
                <label htmlFor="workspace-search-input" className="sr-only">
                  Search tasks
                </label>
                <input
                  id="workspace-search-input"
                  ref={searchInputRef}
                  type="text"
                  value={workspace.searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onChange={(e) =>
                    setWorkspace((prev) => ({
                      ...prev,
                      searchQuery: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setWorkspace((prev) => ({ ...prev, searchQuery: '' }));
                      e.currentTarget.blur();
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Filter queue (/)"
                  title="Filter queue (/)"
                  className="h-8 w-full rounded-md border border-[#222834] bg-[#101319] pl-8 pr-7 font-mono text-xs text-[#EAECEF] placeholder-[#687285] transition-colors focus:border-[#E5A93C] focus:outline-none"
                />
                {workspace.searchQuery && (
                  <button
                    type="button"
                    title="Clear search filter (Esc)"
                    aria-label="Clear search query"
                    onClick={() => setWorkspace((prev) => ({ ...prev, searchQuery: '' }))}
                    className="absolute right-2 rounded p-0.5 text-[#7A8496] hover:text-[#E6EAF0]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {selectedTask && selectedTask.bucket !== 'completed' && selectedTask.bucket !== 'obe' && (
                <button
                  type="button"
                  data-testid="header-focus-btn"
                  title="Start Focus timer on selected task (f)"
                  onClick={() => handleStartFocus(selectedTask.id)}
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#3B2E17] bg-[#1A160E] px-2.5 text-xs font-medium text-[#E5A93C] transition-colors hover:border-[#E5A93C]/60 hover:bg-[#241E12] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
                >
                  <Play className="h-3 w-3" />
                  <span className="hidden md:inline">Focus</span>
                </button>
              )}

              <button
                type="button"
                data-testid="new-task-btn"
                title="New task (o bottom · O top)"
                onClick={() => openQuickAdd('bottom', false)}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#E5A93C] px-3 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#EDB857] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>New task</span>
              </button>
            </div>
          </header>

          {/* Subtle Workspace Sub-toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#181C24] bg-[#0D1015] px-4 py-2 text-xs text-[#808A9D] sm:px-5">
            <p className="truncate text-xs text-[#838D9F]">{activeBucketMeta.description}</p>

            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                data-testid="capture-idea-btn"
                title="Capture research idea without leaving queue (Shift+I)"
                onClick={() => openQuickAdd('top', true)}
                className="flex items-center gap-1 font-mono text-[11.5px] text-[#7FB5F9] transition-colors hover:text-[#A5CBFB] whitespace-nowrap"
              >
                <Lightbulb className="h-3 w-3" />
                <span>Capture idea</span>
              </button>

              {selectedTask && (
                <button
                  type="button"
                  data-testid="edit-selected-btn"
                  title="Edit selected task details & dates (Enter / e)"
                  onClick={() => setTaskModalOpen(true)}
                  className="flex items-center gap-1 font-mono text-[11.5px] text-[#9BA4B5] transition-colors hover:text-[#F4F6F9] whitespace-nowrap"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              )}

              {workspace.activeBucket === 'obe' && counts.obe > 0 && (
                <button
                  type="button"
                  title="Clear all OBE tasks in this workspace (:clear-obe)"
                  onClick={() => applyWorkspaceMutation((prev) => clearObeTasks(prev))}
                  className="flex items-center gap-1 font-mono text-[11.5px] text-[#9BA4B5] transition-colors hover:text-[#F87171] whitespace-nowrap"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear OBE</span>
                </button>
              )}

              {(workspace.activeBucket === 'active' ||
                workspace.activeBucket === 'ideas' ||
                workspace.activeBucket === 'backlog') &&
                visibleTasks.length > 1 && (
                  <button
                    type="button"
                    title="Sort buffer by priority (:sort priority)"
                    onClick={() =>
                      applyWorkspaceMutation((prev) =>
                        sortBucket(prev, prev.activeBucket, 'priority')
                      )
                    }
                    className="hidden items-center gap-1 font-mono text-[11.5px] text-[#9BA4B5] transition-colors hover:text-[#E5A93C] sm:flex whitespace-nowrap"
                  >
                    <ArrowDownUp className="h-3 w-3" />
                    <span>Sort by priority</span>
                  </button>
                )}

              <button
                type="button"
                title="Toggle relative Vim line numbers (r)"
                onClick={() => setRelativeNumbers((r) => !r)}
                aria-pressed={relativeNumbers}
                className="hidden font-mono text-[11.5px] text-[#848E9F] transition-colors hover:text-[#E6EAF0] md:inline whitespace-nowrap"
              >
                {relativeNumbers ? 'Rel #' : 'Rank #'}
              </button>
            </div>
          </div>

          {/* Minimized Focus Timer Bar */}
          <FocusBar
            timer={focusTimer}
            task={focusedTask}
            onCompleteTask={handleToggleComplete}
          />

          {/* Inline Quick Add / Idea Capture Bar (Top) */}
          {renderQuickAdd('top')}

          {/* Task Buffer List */}
          <div data-testid="task-list" className="min-h-0 flex-1 overflow-y-auto">
            {cloudLoading ? (
              <div className="space-y-0 px-4 py-3 sm:px-5">
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="flex h-[52px] items-center gap-3 border-b border-[#181C24]"
                  >
                    <div className="h-3 w-8 rounded bg-[#161B23]" />
                    <div className="h-4 w-4 rounded bg-[#161B23]" />
                    <div className="h-3.5 w-2/3 rounded bg-[#161B23]" />
                  </div>
                ))}
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-[var(--font-display)] text-base font-medium text-[#D6DCE6]">
                  {workspace.searchQuery || workspace.priorityFilter !== 'all'
                    ? 'No matching items in this buffer'
                    : workspace.activeBucket === 'ideas'
                      ? `No research ideas parked in ${activeWorkspace?.name ?? 'this workspace'}`
                      : workspace.activeBucket === 'obe'
                        ? 'No tasks marked Overcome By Events'
                        : workspace.activeBucket === 'backlog'
                          ? 'Backlog is clear'
                          : workspace.activeBucket === 'completed'
                            ? 'No completed tasks yet'
                            : `${activeWorkspace?.name ?? 'Workspace'} queue is empty`}
                </p>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#7E889A]">
                  {workspace.searchQuery || workspace.priorityFilter !== 'all'
                    ? 'Adjust or clear your search query and priority filter to see all items.'
                    : workspace.activeBucket === 'ideas'
                      ? 'Press Shift+I from anywhere to capture half-formed thoughts to investigate later.'
                      : workspace.activeBucket === 'obe'
                        ? 'Press x on any task or idea to archive it as OBE with context.'
                        : 'Press o to add a new task, 1–5 for buffers, or w to switch workspaces.'}
                </p>
                <div className="mt-5 flex items-center gap-2.5">
                  {workspace.searchQuery || workspace.priorityFilter !== 'all' ? (
                    <button
                      type="button"
                      title="Clear active filters (Esc)"
                      onClick={() =>
                        setWorkspace((prev) => ({
                          ...prev,
                          searchQuery: '',
                          priorityFilter: 'all',
                          lastMessage: 'Cleared filters',
                        }))
                      }
                      className="rounded-md border border-[#2A3242] bg-[#151A22] px-3.5 py-2 text-xs font-medium text-[#EAECEF] hover:bg-[#1C232E]"
                    >
                      Clear filters
                    </button>
                  ) : (
                    <button
                      type="button"
                      title="Add first item (o)"
                      onClick={() => openQuickAdd('bottom', false)}
                      className="rounded-md bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#EDB857]"
                    >
                      {workspace.activeBucket === 'ideas' ? 'Capture first idea' : 'Add first task'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div role="list" aria-label={activeBucketMeta.label}>
                {visibleTasks.map((task, index) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    index={index}
                    selectedIndex={selectedVisibleIndex}
                    relativeNumbers={relativeNumbers}
                    isSelected={task.id === workspace.selectedTaskId}
                    isFocused={focusTimer.view !== 'closed' && focusTimer.taskId === task.id}
                    isDragging={draggingTaskId === task.id}
                    completionPhase={completingPhases[task.id]}
                    dropPlacement={dropTarget?.taskId === task.id ? dropTarget.placement : null}
                    canReorder={canReorder}
                    onSelect={(taskId) =>
                      setWorkspace((prev) => ({ ...prev, selectedTaskId: taskId }))
                    }
                    onEdit={handleOpenTaskModal}
                    onStartFocus={handleStartFocus}
                    onToggleComplete={handleToggleComplete}
                    onMoveToBacklog={(taskId) =>
                      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, taskId, 'backlog'))
                    }
                    onPromoteToActive={(taskId) =>
                      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, taskId, 'active'))
                    }
                    onRequestObe={(taskId) => setObeTargetId(taskId)}
                    onDelete={(taskId) =>
                      applyWorkspaceMutation((prev) => deleteTask(prev, taskId))
                    }
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOverRow}
                    onDrop={handleDropOnRow}
                    onDragEnd={clearDragState}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Inline Quick Add Bar (Bottom) */}
          {renderQuickAdd('bottom')}
        </main>
      </div>

      {/* Bottom Vim Mode & Command Bar */}
      <CommandBar
        mode={currentMode}
        pendingChord={pendingChord}
        commandText={commandText}
        lastMessage={workspace.lastMessage}
        canUndo={workspace.undoStack.length > 0}
        onCommandTextChange={setCommandText}
        onExecuteCommand={handleExecuteCommand}
        onExitCommandMode={() => {
          setCommandMode(false);
          setCommandText('');
        }}
        onOpenCommandMode={() => {
          setCommandText('');
          setCommandMode(true);
        }}
        onUndo={() => applyWorkspaceMutation((prev) => undoState(prev))}
      />

      {/* Centered Keyboard-First Task Editor Modal */}
      <TaskModal
        task={selectedTask}
        workspaces={workspace.workspaces}
        isOpen={taskModalOpen}
        canReorder={canReorder}
        onClose={() => setTaskModalOpen(false)}
        onSave={(taskId, patch) =>
          applyWorkspaceMutation((prev) => updateTask(prev, taskId, patch))
        }
        onStartFocus={handleStartFocus}
        onMoveBucket={(taskId, bucket) =>
          applyWorkspaceMutation((prev) => moveTaskToBucket(prev, taskId, bucket))
        }
        onMoveWorkspace={(taskId, workspaceId) =>
          applyWorkspaceMutation((prev) => moveTaskToWorkspace(prev, taskId, workspaceId))
        }
        onMoveRank={(taskId, direction) =>
          applyWorkspaceMutation((prev) => reorderTaskByStep(prev, taskId, direction))
        }
        onRequestObe={(taskId) => setObeTargetId(taskId)}
        onDelete={(taskId) => applyWorkspaceMutation((prev) => deleteTask(prev, taskId))}
      />

      {/* Distraction-Free Focus & Break Timer Modal */}
      <FocusModal
        timer={focusTimer}
        task={focusedTask}
        onCompleteTask={handleToggleComplete}
      />

      {/* Workspace Switcher & Manager Modal */}
      <WorkspaceModal
        isOpen={workspaceModalOpen}
        workspaces={workspace.workspaces}
        activeWorkspaceId={workspace.activeWorkspaceId}
        taskCounts={workspaceCounts}
        onSelect={(workspaceId) =>
          setWorkspace((prev) => switchWorkspace(prev, workspaceId))
        }
        onCreate={(name) =>
          applyWorkspaceMutation((prev) => createWorkspace(prev, name))
        }
        onRename={(workspaceId, name) =>
          applyWorkspaceMutation((prev) => renameWorkspace(prev, workspaceId, name))
        }
        onDelete={(workspaceId) =>
          applyWorkspaceMutation((prev) => deleteWorkspace(prev, workspaceId))
        }
        onClose={() => setWorkspaceModalOpen(false)}
      />

      {/* OBE Reason Prompt Modal */}
      <ObePromptModal
        task={obeTargetTask}
        onConfirm={(taskId, reason) => {
          applyWorkspaceMutation((prev) =>
            moveTaskToBucket(prev, taskId, 'obe', { obeReason: reason })
          );
          setObeTargetId(null);
        }}
        onCancel={() => setObeTargetId(null)}
      />

      {/* Admin-Only Cloud Access Allowlist Modal */}
      <AccessManagerModal
        isOpen={accessModalOpen && isAdmin && accountSummary.mode === 'cloud'}
        entries={allowedEmails}
        onAddEmail={handleAddAllowedEmail}
        onRemoveEmail={handleRemoveAllowedEmail}
        onClose={() => setAccessModalOpen(false)}
      />

      {/* Keyboard Shortcuts Reference Modal */}
      <KeymapModal isOpen={keymapOpen} onClose={() => setKeymapOpen(false)} />

      {/* PWA Offline Status Toast */}
      <OfflineIndicator />
    </div>
  );
}
