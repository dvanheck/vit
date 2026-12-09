import React, { useEffect, useRef } from 'react';
import { VimMode } from '../types/task';

interface CommandBarProps {
  mode: VimMode;
  pendingChord: string;
  commandText: string;
  lastMessage: string;
  canUndo: boolean;
  onCommandTextChange: (val: string) => void;
  onExecuteCommand: (raw: string) => void;
  onExitCommandMode: () => void;
  onOpenCommandMode: () => void;
  onUndo: () => void;
}

const COMMAND_SUGGESTIONS = [
  ':ws ',
  ':ws-new ',
  ':move-ws ',
  ':new ',
  ':top ',
  ':idea ',
  ':ideas',
  ':obe ',
  ':backlog',
  ':active',
  ':done',
  ':p1',
  ':p2',
  ':p3',
  ':sort priority',
  ':clear-obe',
  ':focus',
  ':access',
  ':export',
  ':undo',
  ':help',
];

const MODE_BADGE_STYLES: Record<VimMode, string> = {
  NORMAL: 'bg-[#E5A93C] text-[#111317]',
  INSERT: 'bg-[#34D399] text-[#0B1410]',
  SEARCH: 'bg-[#60A5FA] text-[#0A1322]',
  COMMAND: 'bg-[#CBD5E1] text-[#0F172A]',
};

export function CommandBar({
  mode,
  pendingChord,
  commandText,
  lastMessage,
  canUndo,
  onCommandTextChange,
  onExecuteCommand,
  onExitCommandMode,
  onOpenCommandMode,
  onUndo,
}: CommandBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === 'COMMAND') {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }
  }, [mode]);

  const matchingSuggestion =
    mode === 'COMMAND' && commandText.length > 0
      ? COMMAND_SUGGESTIONS.find((s) =>
          s.toLowerCase().startsWith(`:${commandText.toLowerCase()}`)
        )
      : undefined;

  return (
    <footer
      aria-label="Vim mode and command bar"
      className="flex h-9 shrink-0 items-center justify-between gap-3 border-t border-[#1D222C] bg-[#0B0D10] px-3 font-mono text-xs sm:px-4"
    >
      {/* Left: Mode Indicator + Command Input or Status Message */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          data-testid="vim-mode-indicator"
          className={`shrink-0 rounded-[3px] px-2 py-0.5 text-[11px] font-semibold tracking-wide select-none ${MODE_BADGE_STYLES[mode]}`}
        >
          {mode}
        </span>

        {mode === 'COMMAND' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onExecuteCommand(commandText);
            }}
            className="flex min-w-0 flex-1 items-center gap-1"
          >
            <span aria-hidden="true" className="text-[#E5A93C] font-semibold">
              :
            </span>
            <label htmlFor="vim-command-input" className="sr-only">
              Vim command input
            </label>
            <input
              id="vim-command-input"
              ref={inputRef}
              type="text"
              value={commandText}
              onChange={(e) => onCommandTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  onExitCommandMode();
                } else if (e.key === 'Tab' && matchingSuggestion) {
                  e.preventDefault();
                  onCommandTextChange(matchingSuggestion.slice(1));
                }
              }}
              placeholder="ws <name> | new <task> | idea <thought> | focus | export | access"
              title="Run a Vim command · Tab autocompletes · Enter runs · Esc cancels"
              className="w-full bg-transparent text-xs text-[#F4F6F9] placeholder-[#616B7D] focus:outline-none"
            />
          </form>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">
            {pendingChord && (
              <span className="shrink-0 text-[#E5A93C] font-semibold">
                {pendingChord}…
              </span>
            )}
            <span
              data-testid="status-message"
              className="truncate text-[11.5px] text-[#949EB0]"
            >
              {lastMessage}
            </span>
            {canUndo && (
              <button
                type="button"
                title="Undo last change (u)"
                onClick={onUndo}
                className="hidden shrink-0 text-[11px] text-[#E5A93C] hover:underline sm:inline whitespace-nowrap"
              >
                Undo (u)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Real interactive command trigger & compact key hints */}
      <div className="hidden shrink-0 items-center gap-3 text-[11px] text-[#6F798B] md:flex">
        <span>w spaces</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>gt next</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>j/k move</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>J/K rank</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>f focus</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>I idea</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <span>x obe</span>
        <span aria-hidden="true" className="text-[#2C3340]">
          ·
        </span>
        <button
          type="button"
          title="Open Vim Ex command bar (:)"
          onClick={onOpenCommandMode}
          className="text-[#9BA4B5] transition-colors hover:text-[#E5A93C] whitespace-nowrap"
        >
          : command
        </button>
      </div>
    </footer>
  );
}
