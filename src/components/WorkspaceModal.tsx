import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, FolderKanban, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { LIMITS } from '../lib/firestoreSync';
import { Workspace } from '../types/task';
import { ModalDialog } from './ModalDialog';

interface WorkspaceModalProps {
  isOpen: boolean;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  taskCounts: Record<string, { active: number; total: number }>;
  onSelect: (workspaceId: string) => void;
  onCreate: (name: string) => void;
  onRename: (workspaceId: string, name: string) => void;
  onDelete: (workspaceId: string) => void;
  onClose: () => void;
}

export function WorkspaceModal({
  isOpen,
  workspaces,
  activeWorkspaceId,
  taskCounts,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onClose,
}: WorkspaceModalProps) {
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);
  const newNameInputRef = useRef<HTMLInputElement>(null);

  const filteredWorkspaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workspaces;
    return workspaces.filter((w) => w.name.toLowerCase().includes(q));
  }, [workspaces, query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setNewName('');
    setCreateError('');
    setEditingId(null);
    setConfirmDeleteId(null);
    const activeIdx = workspaces.findIndex((w) => w.id === activeWorkspaceId);
    setHighlightedIdx(activeIdx >= 0 ? activeIdx : 0);
    window.setTimeout(() => {
      filterInputRef.current?.focus();
    }, 0);
  }, [isOpen, activeWorkspaceId, workspaces]);

  useEffect(() => {
    setHighlightedIdx((prev) =>
      filteredWorkspaces.length === 0 ? 0 : Math.min(prev, filteredWorkspaces.length - 1)
    );
  }, [filteredWorkspaces.length]);

  const handleEscape = useCallback(() => {
    if (confirmDeleteId) {
      setConfirmDeleteId(null);
      filterInputRef.current?.focus();
      return true;
    }
    if (editingId) {
      setEditingId(null);
      filterInputRef.current?.focus();
      return true;
    }
    return false;
  }, [confirmDeleteId, editingId]);

  const handleCreateSubmit = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setCreateError('Enter a workspace name.');
      return;
    }
    if (workspaces.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
      setCreateError(`"${trimmed}" already exists.`);
      return;
    }
    setCreateError('');
    setNewName('');
    onCreate(trimmed);
    onClose();
  };

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'F2') {
      const chosen = filteredWorkspaces[highlightedIdx];
      if (chosen) {
        e.preventDefault();
        setConfirmDeleteId(null);
        setEditingId(chosen.id);
        setEditingName(chosen.name);
      }
      return;
    }
    if (e.shiftKey && (e.key === 'Backspace' || e.key === 'Delete') && !query) {
      const chosen = filteredWorkspaces[highlightedIdx];
      if (chosen && workspaces.length > 1) {
        e.preventDefault();
        setEditingId(null);
        setConfirmDeleteId(chosen.id);
      }
      return;
    }
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'j')) {
      e.preventDefault();
      if (filteredWorkspaces.length > 0) {
        setHighlightedIdx((i) => (i + 1) % filteredWorkspaces.length);
      }
      return;
    }
    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (filteredWorkspaces.length > 0) {
        setHighlightedIdx((i) => (i - 1 + filteredWorkspaces.length) % filteredWorkspaces.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredWorkspaces[highlightedIdx];
      if (chosen) {
        onSelect(chosen.id);
        onClose();
      } else if (query.trim()) {
        handleCreateSubmit(query);
      }
      return;
    }
    if (!query && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (workspaces[idx]) {
        e.preventDefault();
        onSelect(workspaces[idx].id);
        onClose();
      }
    }
  };

  const commitRename = (workspaceId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    onRename(workspaceId, trimmed);
    setEditingId(null);
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      onEscape={handleEscape}
      title="Workspaces"
      titleId="workspace-modal-title"
      testId="workspace-modal"
      maxWidthClass="max-w-lg"
      closeLabel="Close workspace switcher"
      closeTitle="Close workspace switcher (Esc)"
      icon={<FolderKanban className="h-4 w-4 text-[#E5A93C]" />}
      headerRight={
        <span className="hidden font-mono text-[11px] text-[#737D90] sm:inline">
          1–9 jump · ↑↓ select · Enter
        </span>
      }
    >
      {/* Filter Input */}
      <div className="border-b border-[#1A1F29] px-5 py-3">
        <div className="relative flex items-center">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#6D778A]"
          />
          <label htmlFor="workspace-filter-input" className="sr-only">
            Filter or switch workspace
          </label>
          <input
            id="workspace-filter-input"
            ref={filterInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIdx(0);
              if (confirmDeleteId) setConfirmDeleteId(null);
            }}
            onKeyDown={handleFilterKeyDown}
            title="Filter workspaces (↑/↓ select · 1–9 jump · F2 rename · Shift+Backspace delete · Enter switch or create)"
            placeholder="Jump to workspace or press 1–9..."
            className="h-9 w-full rounded-md border border-[#252C38] bg-[#0B0D10] pl-8 pr-3 font-mono text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
          />
        </div>
      </div>

      {/* Workspace List */}
      <div className="max-h-[280px] overflow-y-auto px-3 py-2">
        {filteredWorkspaces.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#808A9D]">
            <p>No workspace matches &ldquo;{query.trim()}&rdquo;.</p>
            <button
              type="button"
              title="Create this new workspace (Enter)"
              onClick={() => handleCreateSubmit(query)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#E5A93C] px-3 py-1.5 font-mono text-xs font-semibold text-[#111317] hover:bg-[#EDB857]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create &ldquo;{query.trim()}&rdquo;</span>
            </button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {filteredWorkspaces.map((ws, idx) => {
              const globalIndex = workspaces.findIndex((w) => w.id === ws.id);
              const isActive = ws.id === activeWorkspaceId;
              const isHighlighted = idx === highlightedIdx;
              const counts = taskCounts[ws.id] ?? { active: 0, total: 0 };
              const isEditing = editingId === ws.id;
              const isConfirmingDelete = confirmDeleteId === ws.id;

              return (
                <li
                  key={ws.id}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  className={`group flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                    isConfirmingDelete
                      ? 'border-[#54262C] bg-[#1E1215] text-[#F4F6F9]'
                      : isHighlighted
                        ? 'border-[#2D3647] bg-[#171D27] text-[#F4F6F9]'
                        : 'border-transparent text-[#B4BDCB] hover:bg-[#141922]'
                  }`}
                >
                  {isConfirmingDelete ? (
                    <div
                      role="alertdialog"
                      aria-label={`Confirm deleting workspace ${ws.name}`}
                      onKeyDown={(e) => {
                        if (e.key.toLowerCase() === 'y') {
                          e.preventDefault();
                          onDelete(ws.id);
                          setConfirmDeleteId(null);
                          filterInputRef.current?.focus();
                        } else if (e.key.toLowerCase() === 'n') {
                          e.preventDefault();
                          setConfirmDeleteId(null);
                          filterInputRef.current?.focus();
                        }
                      }}
                      className="flex flex-1 flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 text-xs">
                        <span className="font-medium text-[#FCA5A5]">
                          Delete &ldquo;{ws.name}&rdquo;
                        </span>
                        <span className="ml-1.5 font-mono text-[11px] text-[#A8B0BE]">
                          ({counts.total} {counts.total === 1 ? 'task' : 'tasks'} · undoable with u)
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          title="Cancel deletion (Esc / n)"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            filterInputRef.current?.focus();
                          }}
                          className="rounded border border-[#31394A] bg-[#151A22] px-2.5 py-1 text-[11px] font-medium text-[#CBD2DE] transition-colors hover:bg-[#1E2532] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          autoFocus
                          title={`Confirm deleting ${ws.name} (Enter / y)`}
                          onClick={() => {
                            onDelete(ws.id);
                            setConfirmDeleteId(null);
                            filterInputRef.current?.focus();
                          }}
                          className="rounded bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#EF4444] focus-visible:outline-2 focus-visible:outline-[#FCA5A5]"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(ws.id);
                      }}
                      className="flex flex-1 items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editingName}
                        maxLength={LIMITS.WORKSPACE_NAME_MAX}
                        autoFocus
                        onChange={(e) => setEditingName(e.target.value)}
                        className="h-7 flex-1 rounded border border-[#E5A93C] bg-[#0B0D10] px-2 font-mono text-xs text-[#F4F6F9] focus:outline-none"
                      />
                      <button
                        type="submit"
                        title="Save workspace name (Enter · Esc to cancel)"
                        aria-label="Save workspace name"
                        className="rounded bg-[#E5A93C] p-1 text-[#111317] hover:bg-[#EDB857]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={
                          globalIndex < 9
                            ? `Switch to ${ws.name} (press ${globalIndex + 1} or Enter)`
                            : `Switch to ${ws.name} (Enter)`
                        }
                        onClick={() => {
                          onSelect(ws.id);
                          onClose();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span className="w-4 shrink-0 font-mono text-[11px] tabular-nums text-[#6B7588]">
                          {globalIndex < 9 ? globalIndex + 1 : '·'}
                        </span>
                        <span className="truncate text-[13.5px] font-medium">{ws.name}</span>
                        {isActive && (
                          <span className="font-mono text-[11px] text-[#E5A93C] whitespace-nowrap">
                            current
                          </span>
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] tabular-nums text-[#747E91] whitespace-nowrap">
                          {counts.active} active · {counts.total} total
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setEditingId(ws.id);
                            setEditingName(ws.name);
                          }}
                          title="Rename workspace (F2)"
                          aria-label={`Rename ${ws.name}`}
                          className="rounded p-1 text-[#707A8C] opacity-75 transition-colors hover:bg-[#232B39] hover:text-[#F4F6F9] hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={workspaces.length <= 1}
                          onClick={() => {
                            setEditingId(null);
                            setConfirmDeleteId(ws.id);
                          }}
                          title={
                            workspaces.length <= 1
                              ? 'Cannot delete your only workspace'
                              : `Delete ${ws.name} and its ${counts.total} tasks (Shift+Backspace)`
                          }
                          aria-label={`Delete ${ws.name}`}
                          className={`rounded p-1 transition-colors ${
                            workspaces.length <= 1
                              ? 'cursor-not-allowed text-[#3A4252]'
                              : 'text-[#707A8C] opacity-75 hover:bg-[#2A191C] hover:text-[#F87171] hover:opacity-100'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Create New Workspace Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleCreateSubmit(newName);
        }}
        className="rounded-b-lg border-t border-[#1E2430] bg-[#0D1015] px-5 py-3.5"
      >
        <div className="flex items-center gap-2">
          <label htmlFor="new-workspace-name" className="sr-only">
            New workspace name
          </label>
          <input
            id="new-workspace-name"
            ref={newNameInputRef}
            type="text"
            maxLength={LIMITS.WORKSPACE_NAME_MAX}
            value={newName}
            title="New workspace name (Enter to create)"
            onChange={(e) => {
              setNewName(e.target.value);
              if (createError) setCreateError('');
            }}
            placeholder="New workspace name (e.g. Side Project, Finance)..."
            className="h-8 flex-1 rounded-md border border-[#252C38] bg-[#0B0D10] px-3 text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
          />
          <button
            type="submit"
            title="Create workspace (Enter · :ws-new <name>)"
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#E5A93C] px-3 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#EDB857] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Create</span>
          </button>
        </div>
        {createError && (
          <p role="alert" className="mt-1.5 font-mono text-[11px] text-[#F87171]">
            {createError}
          </p>
        )}
        <div className="mt-2 font-mono text-[11px] text-[#6B7588]">
          F2 rename · Shift+Backspace delete · <span className="text-[#B4BDCB]">gt / gT</span>{' '}
          cycle · <span className="text-[#B4BDCB]">:ws &lt;name&gt;</span>
        </div>
      </form>
    </ModalDialog>
  );
}
