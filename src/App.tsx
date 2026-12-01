import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  ArrowDownUp,
  ChevronDown,
  FolderKanban,
  Lightbulb,
  Menu,
  PanelRight,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CommandBar } from './components/CommandBar';
import { KeymapModal } from './components/KeymapModal';
import { ObePromptModal } from './components/ObePromptModal';
import { QuickAddBar } from './components/QuickAddBar';
import { AccountSummary, Sidebar } from './components/Sidebar';
import { SignInScreen } from './components/SignInScreen';
import { TaskInspector } from './components/TaskInspector';
import { TaskRow } from './components/TaskRow';
import { WorkspaceModal } from './components/WorkspaceModal';
import { DEFAULT_WORKSPACE_ID, SEED_TASKS, SEED_WORKSPACES } from './data/seedTasks';
import { auth, googleProvider } from './lib/firebase';
import {
  ensureUserWorkspace,
  subscribeUserTasks,
  subscribeUserWorkspaces,
  syncTasksDiff,
  syncWorkspacesDiff,
} from './lib/firestoreSync';
import { TaskBucket, VimMode, WorkspaceState } from './types/task';
import {
  exportTasksJson,
  loadStoredActiveWorkspaceId,
  loadStoredTasks,
  loadStoredWorkspaces,
  saveStoredActiveWorkspaceId,
  saveStoredTasks,
  saveStoredWorkspaces,
} from './utils/storage';
import {
  BUCKET_META,
  BUCKET_ORDER,
  addTask,
  clearObeTasks,
  createInitialState,
  createWorkspace,
  cycleTaskPriority,
  cycleWorkspace,
  deleteTask,
  deleteWorkspace,
  getBucketCounts,
  getVisibleTasks,
  getWorkspaceTaskCounts,
  moveSelection,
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

function shouldAutostartLocal(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function loadLocalInitialState(): WorkspaceState {
  const workspaces = loadStoredWorkspaces();
  const activeWsId = loadStoredActiveWorkspaceId(workspaces);
  const tasks = loadStoredTasks(workspaces[0]?.id ?? DEFAULT_WORKSPACE_ID);
  return createInitialState(tasks, workspaces, activeWsId);
}

export default function App() {
  // Authentication & storage mode state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [localSandboxMode, setLocalSandboxMode] = useState<boolean>(() => shouldAutostartLocal());
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadLocalInitialState());

  // Responsive desktop breakpoint for docked inspector
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1280px)').matches : true
  );

  // UI interaction states
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPosition, setQuickAddPosition] = useState<'top' | 'bottom'>('bottom');
  const [captureIdeaMode, setCaptureIdeaMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1280px)').matches : true
  );
  const [inspectorFocusTrigger, setInspectorFocusTrigger] = useState(0);
  const [inspectorEditing, setInspectorEditing] = useState(false);
  const [obeTargetId, setObeTargetId] = useState<string | null>(null);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [keymapOpen, setKeymapOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [relativeNumbers, setRelativeNumbers] = useState(false);

  // Search & Command mode states
  const [searchFocused, setSearchFocused] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [commandText, setCommandText] = useState('');
  const [pendingChord, setPendingChord] = useState<'' | 'g' | 'd'>('');
  const chordTimeoutRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Drag-and-drop state
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    taskId: string;
    placement: 'before' | 'after';
  } | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<TaskBucket | null>(null);
  const [dragOverWorkspaceId, setDragOverWorkspaceId] = useState<string | null>(null);

  // Surface fatal Firestore errors to React ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsWideDesktop(event.matches);
      if (!event.matches) {
        setInspectorOpen(false);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setAuthBusy(false);
      if (firebaseUser) {
        setLocalSandboxMode(false);
        setAuthError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Firestore real-time subscriptions (ONLY when auth is ready and user is signed in)
  useEffect(() => {
    if (!authReady || !user) {
      setCloudLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribeWorkspaces: (() => void) | null = null;
    let unsubscribeTasks: (() => void) | null = null;
    setCloudLoading(true);

    ensureUserWorkspace(user)
      .then(() => {
        if (cancelled) return;

        unsubscribeWorkspaces = subscribeUserWorkspaces(
          user.uid,
          (remoteWorkspaces) => {
            if (cancelled) return;
            setWorkspace((prev) => {
              const activeValid = remoteWorkspaces.some((w) => w.id === prev.activeWorkspaceId);
              const nextActiveId = activeValid
                ? prev.activeWorkspaceId
                : remoteWorkspaces[0].id;
              const visible = getVisibleTasks(
                prev.tasks,
                prev.activeBucket,
                prev.priorityFilter,
                prev.searchQuery,
                nextActiveId
              );
              const stillExists = visible.some((t) => t.id === prev.selectedTaskId);
              return {
                ...prev,
                workspaces: remoteWorkspaces,
                activeWorkspaceId: nextActiveId,
                selectedTaskId: stillExists ? prev.selectedTaskId : (visible[0]?.id ?? null),
              };
            });
          },
          (err) => {
            if (!cancelled) {
              setCloudLoading(false);
              setFatalError(err);
            }
          }
        );

        unsubscribeTasks = subscribeUserTasks(
          user.uid,
          DEFAULT_WORKSPACE_ID,
          (remoteTasks) => {
            if (cancelled) return;
            setCloudLoading(false);
            setWorkspace((prev) => {
              const bucketVisible = getVisibleTasks(
                remoteTasks,
                prev.activeBucket,
                prev.priorityFilter,
                prev.searchQuery,
                prev.activeWorkspaceId
              );
              const stillExists = bucketVisible.some((t) => t.id === prev.selectedTaskId);
              return {
                ...prev,
                tasks: remoteTasks,
                selectedTaskId: stillExists
                  ? prev.selectedTaskId
                  : (bucketVisible[0]?.id ?? null),
              };
            });
          },
          (err) => {
            if (!cancelled) {
              setCloudLoading(false);
              setFatalError(err);
            }
          }
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setCloudLoading(false);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
      if (unsubscribeWorkspaces) unsubscribeWorkspaces();
      if (unsubscribeTasks) unsubscribeTasks();
    };
  }, [authReady, user]);

  // Persist workspaces and tasks to localStorage ONLY in local sandbox mode
  useEffect(() => {
    if (!user && localSandboxMode) {
      saveStoredWorkspaces(workspace.workspaces);
      saveStoredActiveWorkspaceId(workspace.activeWorkspaceId);
      saveStoredTasks(workspace.tasks);
    }
  }, [workspace.workspaces, workspace.activeWorkspaceId, workspace.tasks, user, localSandboxMode]);

  // Unified mutation helper: updates local React state optimistically and syncs diffs to Firestore when signed in
  const applyWorkspaceMutation = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (user) {
          const ops: Promise<void>[] = [];
          if (next.workspaces !== prev.workspaces) {
            ops.push(syncWorkspacesDiff(user.uid, prev.workspaces, next.workspaces));
          }
          if (next.tasks !== prev.tasks) {
            ops.push(syncTasksDiff(user.uid, prev.tasks, next.tasks));
          }
          if (ops.length > 0) {
            setCloudSyncing(true);
            void Promise.all(ops)
              .catch((err) => {
                setFatalError(err instanceof Error ? err : new Error(String(err)));
              })
              .finally(() => {
                setCloudSyncing(false);
              });
          }
        }
        return next;
      });
    },
    [user]
  );

  const handleSignInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to complete Google sign-in.'
        );
      }
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setLocalSandboxMode(false);
      // Clear any cloud tasks from memory immediately upon sign-out
      setWorkspace(loadLocalInitialState());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to sign out.');
    }
  }, []);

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

  const currentMode: VimMode = commandMode
    ? 'COMMAND'
    : searchFocused
      ? 'SEARCH'
      : quickAddOpen || inspectorEditing || Boolean(obeTargetId) || workspaceModalOpen
        ? 'INSERT'
        : 'NORMAL';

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

  const openQuickAdd = useCallback((position: 'top' | 'bottom', asIdea = false) => {
    setCommandMode(false);
    setCaptureIdeaMode(asIdea);
    setQuickAddPosition(asIdea ? 'top' : position);
    setQuickAddOpen(true);
  }, []);

  const handleExecuteCommand = useCallback(
    (raw: string) => {
      const parsed = parseVimCommand(raw);
      setCommandMode(false);
      setCommandText('');

      if (parsed.type === 'help') {
        setKeymapOpen(true);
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
    [applyWorkspaceMutation]
  );

  const showWorkspace = Boolean(user) || localSandboxMode;

  // Global Vim keyboard engine
  useEffect(() => {
    if (!showWorkspace) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (keymapOpen || obeTargetId || workspaceModalOpen) return;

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

      if (isTextInput || commandMode || quickAddOpen) {
        return;
      }

      if (event.metaKey || event.ctrlKey) {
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

      if ((event.shiftKey || event.altKey) && (key === 'ArrowUp' || key === 'ArrowDown')) {
        event.preventDefault();
        applyWorkspaceMutation((prev) => {
          if (!prev.selectedTaskId) return prev;
          if (prev.priorityFilter !== 'all' || prev.searchQuery.trim() !== '') {
            return { ...prev, lastMessage: 'Clear filters to reorder queue rank' };
          }
          return reorderTaskByStep(
            prev,
            prev.selectedTaskId,
            key === 'ArrowUp' ? 'up' : 'down'
          );
        });
        return;
      }

      switch (key) {
        case 'w':
          event.preventDefault();
          setWorkspaceModalOpen(true);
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
          applyWorkspaceMutation((prev) => {
            if (!prev.selectedTaskId) return prev;
            if (prev.priorityFilter !== 'all' || prev.searchQuery.trim() !== '') {
              return { ...prev, lastMessage: 'Clear filters to reorder queue rank' };
            }
            return reorderTaskByStep(prev, prev.selectedTaskId, 'down');
          });
          break;
        case 'K':
          event.preventDefault();
          applyWorkspaceMutation((prev) => {
            if (!prev.selectedTaskId) return prev;
            if (prev.priorityFilter !== 'all' || prev.searchQuery.trim() !== '') {
              return { ...prev, lastMessage: 'Clear filters to reorder queue rank' };
            }
            return reorderTaskByStep(prev, prev.selectedTaskId, 'up');
          });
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
          event.preventDefault();
          setWorkspace((prev) => switchBucket(prev, 'active'));
          break;
        case '2':
          event.preventDefault();
          setWorkspace((prev) => switchBucket(prev, 'ideas'));
          break;
        case '3':
          event.preventDefault();
          setWorkspace((prev) => switchBucket(prev, 'backlog'));
          break;
        case '4':
          event.preventDefault();
          setWorkspace((prev) => switchBucket(prev, 'completed'));
          break;
        case '5':
          event.preventDefault();
          setWorkspace((prev) => switchBucket(prev, 'obe'));
          break;
        case 'h':
        case '[': {
          event.preventDefault();
          setWorkspace((prev) => {
            const idx = BUCKET_ORDER.indexOf(prev.activeBucket);
            const nextBucket =
              BUCKET_ORDER[(idx - 1 + BUCKET_ORDER.length) % BUCKET_ORDER.length];
            return switchBucket(prev, nextBucket);
          });
          break;
        }
        case 'l':
        case ']': {
          event.preventDefault();
          setWorkspace((prev) => {
            const idx = BUCKET_ORDER.indexOf(prev.activeBucket);
            const nextBucket = BUCKET_ORDER[(idx + 1) % BUCKET_ORDER.length];
            return switchBucket(prev, nextBucket);
          });
          break;
        }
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
        case 'b':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId
              ? moveTaskToBucket(prev, prev.selectedTaskId, 'backlog')
              : prev
          );
          break;
        case 'a':
          event.preventDefault();
          applyWorkspaceMutation((prev) =>
            prev.selectedTaskId
              ? moveTaskToBucket(prev, prev.selectedTaskId, 'active')
              : prev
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
          if (workspace.selectedTaskId) {
            setObeTargetId(workspace.selectedTaskId);
          }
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
          if (workspace.selectedTaskId) {
            event.preventDefault();
            setInspectorOpen(true);
            setInspectorFocusTrigger((n) => n + 1);
          }
          break;
        case 'r':
          event.preventDefault();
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
          break;
        case '/':
          event.preventDefault();
          searchInputRef.current?.focus();
          break;
        case ':':
          event.preventDefault();
          setCommandText('');
          setCommandMode(true);
          break;
        case '?':
          event.preventDefault();
          setKeymapOpen(true);
          break;
        case 'Escape':
          clearPendingChord();
          if (workspace.searchQuery || workspace.priorityFilter !== 'all') {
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
    clearPendingChord,
    commandMode,
    keymapOpen,
    obeTargetId,
    openQuickAdd,
    pendingChord,
    quickAddOpen,
    showWorkspace,
    workspaceModalOpen,
    workspace.priorityFilter,
    workspace.searchQuery,
    workspace.selectedTaskId,
  ]);

  // Drag-and-drop handlers
  const handleDragStart = useCallback(
    (taskId: string, event: React.DragEvent<HTMLDivElement>) => {
      setDraggingTaskId(taskId);
      setWorkspace((prev) => ({ ...prev, selectedTaskId: taskId }));
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', taskId);
    },
    []
  );

  const handleDragOverRow = useCallback(
    (targetTaskId: string, event: React.DragEvent<HTMLDivElement>) => {
      if (!canReorder || !draggingTaskId || draggingTaskId === targetTaskId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const rect = event.currentTarget.getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      const placement: 'before' | 'after' = event.clientY < midpoint ? 'before' : 'after';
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
      setDraggingTaskId(null);
      setDropTarget(null);
    },
    [applyWorkspaceMutation, canReorder, draggingTaskId, dropTarget]
  );

  const handleDragEnd = useCallback(() => {
    setDraggingTaskId(null);
    setDropTarget(null);
    setDragOverBucket(null);
    setDragOverWorkspaceId(null);
  }, []);

  const handleDropTaskOnBucket = useCallback(
    (targetBucket: TaskBucket) => {
      if (!draggingTaskId) return;
      const draggedId = draggingTaskId;
      setDraggingTaskId(null);
      setDropTarget(null);
      setDragOverBucket(null);
      setDragOverWorkspaceId(null);
      if (targetBucket === 'obe') {
        setObeTargetId(draggedId);
        return;
      }
      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, draggedId, targetBucket));
    },
    [applyWorkspaceMutation, draggingTaskId]
  );

  const handleDropTaskOnWorkspace = useCallback(
    (targetWorkspaceId: string) => {
      if (!draggingTaskId) return;
      const draggedId = draggingTaskId;
      setDraggingTaskId(null);
      setDropTarget(null);
      setDragOverBucket(null);
      setDragOverWorkspaceId(null);
      applyWorkspaceMutation((prev) => moveTaskToWorkspace(prev, draggedId, targetWorkspaceId));
    },
    [applyWorkspaceMutation, draggingTaskId]
  );

  // Loading state while Firebase Auth initializes
  if (!authReady && !localSandboxMode) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#0B0D10] font-mono text-xs text-[#8A94A6]">
        Initializing workspace...
      </div>
    );
  }

  // Unauthenticated view: clean Sign-In Screen with local sandbox fallback
  if (!showWorkspace) {
    return (
      <SignInScreen
        loading={authBusy}
        error={authError}
        onSignInGoogle={() => {
          void handleSignInGoogle();
        }}
        onContinueLocal={() => {
          setWorkspace(loadLocalInitialState());
          setLocalSandboxMode(true);
        }}
      />
    );
  }

  const accountSummary: AccountSummary = user
    ? {
        mode: 'cloud',
        displayName: user.displayName || user.email?.split('@')[0] || 'Google Account',
        email: user.email || '',
        syncing: cloudSyncing,
      }
    : {
        mode: 'local',
        displayName: 'Local sandbox',
        email: '',
        syncing: false,
      };

  const activeBucketMeta = BUCKET_META[workspace.activeBucket];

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
          onCloseMobile={() => setMobileNavOpen(false)}
          onSelectWorkspace={(wsId) =>
            setWorkspace((prev) => switchWorkspace(prev, wsId))
          }
          onOpenWorkspaceModal={() => setWorkspaceModalOpen(true)}
          onDropTaskOnWorkspace={handleDropTaskOnWorkspace}
          onDragOverWorkspace={setDragOverWorkspaceId}
          onSelectBucket={(bucket) =>
            setWorkspace((prev) => switchBucket(prev, bucket))
          }
          onSelectPriorityFilter={(filter) =>
            setWorkspace((prev) => ({
              ...prev,
              priorityFilter: filter,
              lastMessage:
                filter === 'all' ? 'Showing all priorities' : `Filtered to P${filter}`,
            }))
          }
          onDropTaskOnBucket={handleDropTaskOnBucket}
          onDragOverBucket={setDragOverBucket}
          onOpenKeymap={() => setKeymapOpen(true)}
          onExportJson={() => {
            exportTasksJson(workspace.tasks, workspace.workspaces);
            setWorkspace((prev) => ({
              ...prev,
              lastMessage: `Exported ${prev.tasks.length} tasks across ${prev.workspaces.length} workspaces`,
            }));
          }}
          onResetDemo={() => {
            setWorkspace(createInitialState(SEED_TASKS, SEED_WORKSPACES));
          }}
          onSignInGoogle={() => {
            void handleSignInGoogle();
          }}
          onSignOut={() => {
            void handleSignOut();
          }}
        />

        {/* Center Main Buffer */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#0B0D10]">
          {/* Top Bar */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#1D222C] px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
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

            {/* Search Input & Primary Action */}
            <div className="flex shrink-0 items-center justify-end gap-2 sm:max-w-sm sm:flex-1">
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
                    onClick={() =>
                      setWorkspace((prev) => ({ ...prev, searchQuery: '' }))
                    }
                    className="absolute right-2 rounded p-0.5 text-[#7A8496] hover:text-[#E6EAF0]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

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
            <p className="truncate text-xs text-[#838D9F]">
              {activeBucketMeta.description}
            </p>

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

              <button
                type="button"
                data-testid="inspector-toggle-btn"
                title={
                  inspectorOpen
                    ? 'Hide task inspector (Enter / e to focus)'
                    : 'Show task inspector (Enter / e)'
                }
                onClick={() => setInspectorOpen((prev) => !prev)}
                aria-pressed={inspectorOpen}
                aria-label={inspectorOpen ? 'Hide task inspector' : 'Show task inspector'}
                className={`flex items-center gap-1 font-mono text-[11.5px] transition-colors whitespace-nowrap ${
                  inspectorOpen
                    ? 'text-[#E5A93C]'
                    : 'text-[#848E9F] hover:text-[#E6EAF0]'
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Inspector</span>
              </button>
            </div>
          </div>

          {/* Inline Quick Add / Idea Capture Bar (Top) */}
          {quickAddOpen && quickAddPosition === 'top' && (
            <QuickAddBar
              isOpen={quickAddOpen}
              position="top"
              bucket={captureIdeaMode ? 'ideas' : workspace.activeBucket}
              captureIdeaMode={captureIdeaMode}
              currentBufferLabel={activeBucketMeta.shortLabel}
              onSubmit={({ rawTitle, priority, position, captureIdeaMode: isIdeaCapture }) => {
                applyWorkspaceMutation((prev) =>
                  addTask(prev, {
                    rawTitle,
                    priority,
                    position,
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
          )}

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
              <div>
                {visibleTasks.map((task, idx) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    index={idx}
                    selectedIndex={selectedVisibleIndex}
                    relativeNumbers={relativeNumbers}
                    isSelected={task.id === workspace.selectedTaskId}
                    isDragging={draggingTaskId === task.id}
                    dropPlacement={
                      dropTarget?.taskId === task.id ? dropTarget.placement : null
                    }
                    canReorder={canReorder}
                    onSelect={(id) =>
                      setWorkspace((prev) => ({ ...prev, selectedTaskId: id }))
                    }
                    onInspect={(id) => {
                      setWorkspace((prev) => ({ ...prev, selectedTaskId: id }));
                      setInspectorOpen(true);
                      setInspectorFocusTrigger((n) => n + 1);
                    }}
                    onToggleComplete={(id) =>
                      applyWorkspaceMutation((prev) => toggleTaskComplete(prev, id))
                    }
                    onMoveToBacklog={(id) =>
                      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, id, 'backlog'))
                    }
                    onPromoteToActive={(id) =>
                      applyWorkspaceMutation((prev) => moveTaskToBucket(prev, id, 'active'))
                    }
                    onRequestObe={(id) => setObeTargetId(id)}
                    onDelete={(id) =>
                      applyWorkspaceMutation((prev) => deleteTask(prev, id))
                    }
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOverRow}
                    onDrop={handleDropOnRow}
                    onDragEnd={handleDragEnd}
                  />
                ))}
              </div>
            )}

            {/* Inline Quick Add Bar (Bottom) */}
            {quickAddOpen && quickAddPosition === 'bottom' && (
              <QuickAddBar
                isOpen={quickAddOpen}
                position="bottom"
                bucket={workspace.activeBucket}
                captureIdeaMode={false}
                onSubmit={({ rawTitle, priority, position }) => {
                  applyWorkspaceMutation((prev) =>
                    addTask(prev, { rawTitle, priority, position })
                  );
                  setQuickAddOpen(false);
                }}
                onCancel={() => setQuickAddOpen(false)}
              />
            )}
          </div>
        </main>

        {/* Contextual Right Task Inspector */}
        <TaskInspector
          task={selectedTask}
          workspaces={workspace.workspaces}
          isOpen={inspectorOpen && Boolean(selectedTask)}
          isDesktopDocked={isWideDesktop}
          canReorder={canReorder}
          focusTrigger={inspectorFocusTrigger}
          onClose={() => {
            setInspectorOpen(false);
            setInspectorEditing(false);
          }}
          onSave={(taskId, patch) => {
            applyWorkspaceMutation((prev) => updateTask(prev, taskId, patch));
          }}
          onMoveBucket={(taskId, bucket) => {
            applyWorkspaceMutation((prev) => moveTaskToBucket(prev, taskId, bucket));
          }}
          onMoveWorkspace={(taskId, targetWorkspaceId) => {
            applyWorkspaceMutation((prev) =>
              moveTaskToWorkspace(prev, taskId, targetWorkspaceId)
            );
          }}
          onMoveRank={(taskId, direction) => {
            applyWorkspaceMutation((prev) => reorderTaskByStep(prev, taskId, direction));
          }}
          onRequestObe={(taskId) => setObeTargetId(taskId)}
          onDelete={(taskId) => {
            applyWorkspaceMutation((prev) => deleteTask(prev, taskId));
          }}
          onEditingFocusChange={setInspectorEditing}
        />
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

      {/* Workspace Switcher & Manager Modal */}
      <WorkspaceModal
        isOpen={workspaceModalOpen}
        workspaces={workspace.workspaces}
        activeWorkspaceId={workspace.activeWorkspaceId}
        taskCounts={workspaceCounts}
        onSelect={(wsId) => setWorkspace((prev) => switchWorkspace(prev, wsId))}
        onCreate={(name) => applyWorkspaceMutation((prev) => createWorkspace(prev, name))}
        onRename={(wsId, name) =>
          applyWorkspaceMutation((prev) => renameWorkspace(prev, wsId, name))
        }
        onDelete={(wsId) => applyWorkspaceMutation((prev) => deleteWorkspace(prev, wsId))}
        onClose={() => setWorkspaceModalOpen(false)}
      />

      {/* OBE Reason Modal */}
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

      {/* Keyboard Shortcuts Reference Modal */}
      <KeymapModal isOpen={keymapOpen} onClose={() => setKeymapOpen(false)} />
    </div>
  );
}
