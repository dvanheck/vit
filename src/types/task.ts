export type TaskBucket = 'active' | 'ideas' | 'backlog' | 'completed' | 'obe';

export type TaskPriority = 1 | 2 | 3;

export type VimMode = 'NORMAL' | 'INSERT' | 'SEARCH' | 'COMMAND';

export interface Workspace {
  id: string;
  name: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  title: string;
  notes: string;
  bucket: TaskBucket;
  priority: TaskPriority;
  area: string;
  order: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  obeReason?: string;
  obeAt?: string;
}

export interface TaskStateSnapshot {
  tasks: Task[];
  workspaces: Workspace[];
  activeWorkspaceId: string;
  activeBucket: TaskBucket;
  selectedTaskId: string | null;
}

export interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  tasks: Task[];
  activeBucket: TaskBucket;
  selectedTaskId: string | null;
  priorityFilter: TaskPriority | 'all';
  searchQuery: string;
  undoStack: TaskStateSnapshot[];
  redoStack: TaskStateSnapshot[];
  lastMessage: string;
}

export type ParsedVimCommand =
  | { type: 'new'; title: string; priority?: TaskPriority; area?: string; position: 'top' | 'bottom' }
  | { type: 'capture-idea'; title: string; priority?: TaskPriority; area?: string }
  | { type: 'bucket'; target: TaskBucket }
  | { type: 'move'; target: TaskBucket; reason?: string }
  | { type: 'priority'; priority: TaskPriority }
  | { type: 'delete' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'sort'; by: 'priority' | 'recent' }
  | { type: 'clear-obe' }
  | { type: 'help' }
  | { type: 'filter'; query: string }
  | { type: 'ws-switch'; query: string }
  | { type: 'ws-create'; name: string }
  | { type: 'ws-move-task'; query: string }
  | { type: 'focus' }
  | { type: 'access' }
  | { type: 'export' }
  | { type: 'error'; message: string };
