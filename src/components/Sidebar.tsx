import React, { useEffect } from 'react';
import {
  ArchiveX,
  CheckCircle2,
  Download,
  FolderKanban,
  Inbox,
  Keyboard,
  Layers,
  Lightbulb,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TaskBucket, TaskPriority, Workspace } from '../types/task';
import { BUCKET_META, BUCKET_ORDER } from '../utils/taskReducer';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

export interface AccountSummary {
  mode: 'cloud' | 'local';
  displayName: string;
  email: string;
  syncing: boolean;
}

interface SidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  workspaceCounts: Record<string, { active: number; total: number }>;
  dragOverWorkspaceId: string | null;
  activeBucket: TaskBucket;
  counts: Record<TaskBucket, number>;
  priorityFilter: TaskPriority | 'all';
  dragOverBucket: TaskBucket | null;
  mobileOpen: boolean;
  account: AccountSummary;
  isAdmin?: boolean;
  onCloseMobile: () => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onOpenWorkspaceModal: () => void;
  onDropTaskOnWorkspace: (workspaceId: string) => void;
  onDragOverWorkspace: (workspaceId: string | null) => void;
  onSelectBucket: (bucket: TaskBucket) => void;
  onSelectPriorityFilter: (filter: TaskPriority | 'all') => void;
  onDropTaskOnBucket: (bucket: TaskBucket) => void;
  onDragOverBucket: (bucket: TaskBucket | null) => void;
  onOpenKeymap: () => void;
  onOpenAccessManager?: () => void;
  onExportJson: () => void;
  onResetDemo: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

const BUCKET_ICONS: Record<TaskBucket, React.ComponentType<{ className?: string }>> = {
  active: Layers,
  ideas: Lightbulb,
  backlog: Inbox,
  completed: CheckCircle2,
  obe: ArchiveX,
};

export function Sidebar({
  workspaces,
  activeWorkspaceId,
  workspaceCounts,
  dragOverWorkspaceId,
  activeBucket,
  counts,
  priorityFilter,
  dragOverBucket,
  mobileOpen,
  account,
  isAdmin = false,
  onCloseMobile,
  onSelectWorkspace,
  onOpenWorkspaceModal,
  onDropTaskOnWorkspace,
  onDragOverWorkspace,
  onSelectBucket,
  onSelectPriorityFilter,
  onDropTaskOnBucket,
  onDragOverBucket,
  onOpenKeymap,
  onOpenAccessManager,
  onExportJson,
  onResetDemo,
  onSignInGoogle,
  onSignOut,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0E1116] text-[#E6EAF0] select-none">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[#1D222C] px-4">
        <BrandMark />
        <button
          type="button"
          onClick={onCloseMobile}
          title="Close navigation menu (Esc)"
          aria-label="Close navigation menu"
          className="rounded p-1.5 text-[#8A94A6] hover:bg-[#181D26] hover:text-[#E6EAF0] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Workspaces and task queues" className="flex-1 overflow-y-auto px-3 py-4">
        {/* Workspaces Section */}
        <div className="mb-5">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-medium tracking-wide text-[#7A8496]">
              Workspaces
            </span>
            <button
              type="button"
              data-testid="open-workspace-modal-btn"
              onClick={() => {
                onOpenWorkspaceModal();
                onCloseMobile();
              }}
              title="Manage or create workspaces (w)"
              aria-label="Manage or create workspaces"
              className="flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-[#8A94A6] transition-colors hover:bg-[#181D26] hover:text-[#E5A93C]"
            >
              <Plus className="h-3 w-3" />
              <span>w</span>
            </button>
          </div>

          <ul className="space-y-0.5" data-testid="workspace-list">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspaceId;
              const isDropTarget = dragOverWorkspaceId === ws.id;
              const activeCount = workspaceCounts[ws.id]?.active ?? 0;

              return (
                <li key={ws.id}>
                  <button
                    type="button"
                    data-testid={`workspace-nav-${ws.id}`}
                    title={`Switch to ${ws.name} (gt / gT to cycle · w to jump)`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => {
                      onSelectWorkspace(ws.id);
                      onCloseMobile();
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverWorkspaceId !== ws.id) {
                        onDragOverWorkspace(ws.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverWorkspaceId === ws.id) {
                        onDragOverWorkspace(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      onDropTaskOnWorkspace(ws.id);
                      onDragOverWorkspace(null);
                    }}
                    className={`group flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5A93C] ${
                      isDropTarget
                        ? 'border-[#E5A93C]/60 bg-[#E5A93C]/15 text-[#F6D38B]'
                        : isActive
                          ? 'border-[#272F3E] bg-[#171D27] text-[#F4F6F9]'
                          : 'border-transparent text-[#9BA4B5] hover:bg-[#141820] hover:text-[#E6EAF0]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FolderKanban
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive
                            ? 'text-[#E5A93C]'
                            : 'text-[#667082] group-hover:text-[#9BA4B5]'
                        }`}
                      />
                      <span className="truncate font-medium whitespace-nowrap">
                        {ws.name}
                      </span>
                    </span>
                    <span
                      data-testid={`workspace-count-${ws.id}`}
                      className={`ml-2 font-mono text-xs tabular-nums ${
                        isActive ? 'text-[#E6EAF0]' : 'text-[#6D778A]'
                      }`}
                    >
                      {activeCount}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Buffers Section */}
        <div className="border-t border-[#1A1F28] pt-4">
          <div className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-[#7A8496]">
            Buffers
          </div>

          <ul className="space-y-0.5">
            {BUCKET_ORDER.map((bucket) => {
              const meta = BUCKET_META[bucket];
              const Icon = BUCKET_ICONS[bucket];
              const isActive = activeBucket === bucket;
              const isDropTarget = dragOverBucket === bucket;

              return (
                <li key={bucket}>
                  <button
                    type="button"
                    data-testid={`bucket-nav-${bucket}`}
                    title={`Switch to ${meta.label} (${meta.bufferKey} · h / l to cycle)`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      onSelectBucket(bucket);
                      onCloseMobile();
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverBucket !== bucket) {
                        onDragOverBucket(bucket);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverBucket === bucket) {
                        onDragOverBucket(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      onDropTaskOnBucket(bucket);
                      onDragOverBucket(null);
                    }}
                    className={`group flex w-full items-center justify-between rounded-md border px-2.5 py-2 text-left text-[13.5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5A93C] ${
                      isDropTarget
                        ? 'border-[#E5A93C]/60 bg-[#E5A93C]/15 text-[#F6D38B]'
                        : isActive
                          ? 'border-[#272F3E] bg-[#171D27] text-[#F4F6F9]'
                          : 'border-transparent text-[#9BA4B5] hover:bg-[#141820] hover:text-[#E6EAF0]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`font-mono text-[11px] tabular-nums ${
                          isActive ? 'text-[#E5A93C]' : 'text-[#667082] group-hover:text-[#8A94A6]'
                        }`}
                      >
                        {meta.bufferKey}
                      </span>
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive
                            ? bucket === 'completed'
                              ? 'text-[#34D399]'
                              : bucket === 'ideas'
                                ? 'text-[#60A5FA]'
                                : bucket === 'obe'
                                  ? 'text-[#A0A8B8]'
                                  : 'text-[#E5A93C]'
                            : bucket === 'ideas'
                              ? 'text-[#5C89BF] group-hover:text-[#60A5FA]'
                              : 'text-[#737D8F] group-hover:text-[#9BA4B5]'
                        }`}
                      />
                      <span className="truncate font-medium whitespace-nowrap">
                        {meta.shortLabel}
                      </span>
                    </span>

                    <span
                      data-testid={`bucket-count-${bucket}`}
                      className={`ml-2 font-mono text-xs tabular-nums ${
                        isActive ? 'text-[#E6EAF0]' : 'text-[#747E91]'
                      }`}
                    >
                      {counts[bucket]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Priority Filter */}
        <div className="mt-5">
          <div className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-[#7A8496]">
            Priority Filter
          </div>
          <div
            role="group"
            aria-label="Filter tasks by priority"
            className="grid grid-cols-4 gap-1 rounded-md border border-[#1D222C] bg-[#0B0D10] p-1"
          >
            {(['all', 1, 2, 3] as const).map((level) => {
              const selected = priorityFilter === level;
              const label = level === 'all' ? 'All' : `P${level}`;
              return (
                <button
                  key={String(level)}
                  type="button"
                  aria-pressed={selected}
                  title={
                    level === 'all'
                      ? 'Show all priorities (v to cycle · Esc clears)'
                      : `Filter queue to P${level} tasks (v to cycle · Esc clears)`
                  }
                  onClick={() => onSelectPriorityFilter(level)}
                  className={`rounded py-1.5 font-mono text-xs font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5A93C] ${
                    selected
                      ? 'bg-[#1D232E] text-[#F3F5F8]'
                      : 'text-[#7E889A] hover:text-[#D0D6E0]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Keyboard tip */}
        <div className="mt-5 border-t border-[#1A1F28] px-2.5 pt-3.5 text-xs leading-relaxed text-[#7A8496]">
          Press <span className="font-mono text-[#B6C0D0]">gt / gT</span> to cycle workspaces or{' '}
          <span className="font-mono text-[#B6C0D0]">Shift+I</span> to capture an idea.
        </div>
      </nav>

      {/* Account & Utilities */}
      <div className="border-t border-[#1D222C] px-3 py-3 space-y-2">
        {/* Account strip */}
        <div className="rounded-md border border-[#1D232E] bg-[#0B0E13] px-2.5 py-2">
          {account.mode === 'cloud' ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-[#E6EAF0]">
                  {account.displayName}
                </div>
                <div className="truncate font-mono text-[10.5px] text-[#7A8496]">
                  {account.syncing ? 'Syncing cloud...' : account.email}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out of Google account"
                aria-label="Sign out of Google account"
                className="shrink-0 rounded p-1.5 text-[#8A94A6] transition-colors hover:bg-[#191F2A] hover:text-[#F4F6F9]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#CBD2DE]">
                  Local sandbox
                </div>
                <div className="font-mono text-[10.5px] text-[#7A8496]">
                  Browser storage only
                </div>
              </div>
              <button
                type="button"
                title="Sign in with Google for private cloud sync"
                onClick={onSignInGoogle}
                className="flex shrink-0 items-center gap-1 rounded bg-[#E5A93C] px-2 py-1 text-[11px] font-semibold text-[#111317] transition-colors hover:bg-[#EDB857] whitespace-nowrap"
              >
                <LogIn className="h-3 w-3" />
                <span>Sign in</span>
              </button>
            </div>
          )}
        </div>

        {account.mode === 'cloud' && isAdmin && onOpenAccessManager && (
          <button
            type="button"
            data-testid="open-access-manager-btn"
            title="Manage approved Gmail accounts (Shift+A · :access)"
            onClick={() => {
              onOpenAccessManager();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-[#9BA4B5] transition-colors hover:bg-[#161B23] hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E5A93C]" />
              <span>Access allowlist</span>
            </span>
            <span className="font-mono text-[10.5px] text-[#7A8496]">Shift+A</span>
          </button>
        )}

        <PWAInstallButton />

        <button
          type="button"
          title="Open keyboard shortcuts reference (?)"
          onClick={onOpenKeymap}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-[#9BA4B5] transition-colors hover:bg-[#161B23] hover:text-[#F1F4F8] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Keyboard className="h-3.5 w-3.5 text-[#7A8496]" />
            <span>Keyboard shortcuts</span>
          </span>
          <span className="font-mono text-[11px] text-[#7A8496]">?</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Export all workspaces and tasks as JSON (:export)"
            onClick={onExportJson}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#8A94A6] transition-colors hover:bg-[#161B23] hover:text-[#E6EAF0] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
          {account.mode === 'local' && (
            <button
              type="button"
              title="Reset local sandbox to sample workspaces"
              onClick={onResetDemo}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#8A94A6] transition-colors hover:bg-[#161B23] hover:text-[#E6EAF0] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-[#1D222C] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] border-r border-[#1D222C]">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
