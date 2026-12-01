import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FolderKanban, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Workspace } from '../types/task';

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
  const filterInputRef = useRef<HTMLInputElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);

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
    const activeIdx = workspaces.findIndex((w) => w.id === activeWorkspaceId);
    setHighlightedIdx(activeIdx >= 0 ? activeIdx : 0);
    setTimeout(() => {
      filterInputRef.current?.focus();
    }, 0);
  }, [isOpen, activeWorkspaceId, workspaces]);

  useEffect(() => {
    setHighlightedIdx((prev) => {
      if (filteredWorkspaces.length === 0) return 0;
      return Math.min(prev, filteredWorkspaces.length - 1);
    });
  }, [filteredWorkspaces.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (editingId) {
          setEditingId(null);
          filterInputRef.current?.focus();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, editingId, onClose]);

  if (!isOpen) return null;

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
    // Quick 1-9 jump when search input is empty
    if (!query && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (workspaces[idx]) {
        e.preventDefault();
        onSelect(workspaces[idx].id);
        onClose();
      }
    }
  };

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
      data-testid="workspace-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-lg border border-[#262D3B] bg-[#11151B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2430] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-4 w-4 text-[#E5A93C]" />
            <h2
              id="workspace-modal-title"
              className="font-[var(--font-display)] text-[15px] font-semibold text-[#F4F6F9]"
            >
              Workspaces
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[11px] text-[#737D90] sm:inline">
              1–9 jump · ↑↓ select · Enter
            </span>
            <button
              type="button"
              title="Close workspace switcher (Esc)"
              onClick={onClose}
              aria-label="Close workspace switcher"
              className="rounded p-1 text-[#8A94A6] hover:bg-[#1B212C] hover:text-[#F4F6F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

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
              }}
              onKeyDown={handleFilterKeyDown}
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

                return (
                  <li
                    key={ws.id}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    className={`group flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                      isHighlighted
                        ? 'border-[#2D3647] bg-[#171D27] text-[#F4F6F9]'
                        : 'border-transparent text-[#B4BDCB] hover:bg-[#141922]'
                    }`}
                  >
                    {isEditing ? (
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
                          maxLength={40}
                          autoFocus
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingId(null);
                            }
                          }}
                          className="h-7 flex-1 rounded border border-[#E5A93C] bg-[#0B0D10] px-2 font-mono text-xs text-[#F4F6F9] focus:outline-none"
                        />
                        <button
                          type="submit"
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
                          <span className="truncate text-[13.5px] font-medium">
                            {ws.name}
                          </span>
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
                              setEditingId(ws.id);
                              setEditingName(ws.name);
                            }}
                            title="Rename workspace"
                            aria-label={`Rename ${ws.name}`}
                            className="rounded p-1 text-[#707A8C] opacity-75 transition-colors hover:bg-[#232B39] hover:text-[#F4F6F9] hover:opacity-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={workspaces.length <= 1}
                            onClick={() => onDelete(ws.id)}
                            title={
                              workspaces.length <= 1
                                ? 'Cannot delete your only workspace'
                                : `Delete ${ws.name} and its ${counts.total} tasks`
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
          className="border-t border-[#1E2430] bg-[#0D1015] px-5 py-3.5 rounded-b-lg"
        >
          <div className="flex items-center gap-2">
            <label htmlFor="new-workspace-name" className="sr-only">
              New workspace name
            </label>
            <input
              id="new-workspace-name"
              ref={createInputRef}
              type="text"
              maxLength={40}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (createError) setCreateError('');
              }}
              placeholder="New workspace name (e.g. Side Project, Finance)..."
              className="h-8 flex-1 rounded-md border border-[#252C38] bg-[#0B0D10] px-3 text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
            <button
              type="submit"
              title="Create workspace (Enter · or :ws-new <name>)"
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
            Tip: cycle workspaces anytime with <span className="text-[#B4BDCB]">gt / gT</span> or{' '}
            <span className="text-[#B4BDCB]">{'{ / }'}</span>, or run{' '}
            <span className="text-[#B4BDCB]">:ws &lt;name&gt;</span>.
          </div>
        </form>
      </div>
    </div>
  );
}
