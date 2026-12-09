import React, { useRef, useState } from 'react';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  ADMIN_EMAIL,
  AllowedEmailEntry,
  LIMITS,
  isValidEmail,
  normalizeEmail,
} from '../lib/firestoreSync';
import { formatExactDateTime } from '../utils/taskReducer';
import { ModalDialog } from './ModalDialog';

interface AccessManagerModalProps {
  isOpen: boolean;
  entries: AllowedEmailEntry[];
  onAddEmail: (email: string, note: string) => Promise<void>;
  onRemoveEmail: (email: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Admin-only modal allowing the bootstrap admin to grant or revoke
 * cloud workspace access for specific Gmail / Google accounts.
 */
export function AccessManagerModal({
  isOpen,
  entries,
  onAddEmail,
  onRemoveEmail,
  onClose,
}: AccessManagerModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeEmail(emailInput);
    if (!isValidEmail(normalized)) {
      setError('Enter a valid Gmail or Google account email address.');
      return;
    }
    if (normalized === ADMIN_EMAIL) {
      setError('The primary admin account always has access.');
      return;
    }
    if (entries.some((entry) => entry.email === normalized)) {
      setError(`${normalized} is already approved.`);
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onAddEmail(normalized, noteInput.trim());
      setEmailInput('');
      setNoteInput('');
      emailRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (email: string) => {
    setBusy(true);
    setError('');
    try {
      await onRemoveEmail(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Cloud Access Allowlist"
      titleId="access-manager-title"
      testId="access-manager-modal"
      maxWidthClass="max-w-lg"
      icon={<ShieldCheck className="h-4 w-4 text-[#E5A93C]" />}
    >
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="border-b border-[#1A1F29] px-5 py-3 text-xs leading-relaxed text-[#8E98AB]">
          Only approved Google accounts can read or sync cloud workspaces. Enforcement runs
          server-side in Firestore security rules.
        </div>

        {/* Add Email Form */}
        <form onSubmit={handleAdd} className="border-b border-[#1A1F29] bg-[#0D1015] px-5 py-3.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={emailRef}
              type="email"
              maxLength={LIMITS.EMAIL_MAX}
              value={emailInput}
              disabled={busy}
              onChange={(e) => {
                setEmailInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="teammate@gmail.com"
              aria-label="Gmail address to approve"
              className="h-9 flex-1 rounded-md border border-[#252C38] bg-[#0B0D10] px-3 font-mono text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none"
            />
            <input
              type="text"
              maxLength={LIMITS.NOTE_MAX}
              value={noteInput}
              disabled={busy}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Label (optional)"
              aria-label="Optional note or name"
              className="h-9 w-full rounded-md border border-[#252C38] bg-[#0B0D10] px-3 text-xs text-[#F4F6F9] placeholder-[#656F82] focus:border-[#E5A93C] focus:outline-none sm:w-36"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#E5A93C] px-3.5 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#EDB857] disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Allow</span>
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 font-mono text-[11px] text-[#F87171]">
              {error}
            </p>
          )}
        </form>

        {/* Approved Accounts List */}
        <div className="max-h-[300px] overflow-y-auto px-5 py-3">
          <ul className="divide-y divide-[#1A202B]">
            {/* Primary Admin Row (Immutable) */}
            <li className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="truncate font-mono text-xs font-medium text-[#F4F6F9]">
                  {ADMIN_EMAIL}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#E5A93C]">
                  Primary admin · always allowed
                </div>
              </div>
            </li>

            {entries
              .filter((entry) => entry.email !== ADMIN_EMAIL)
              .map((entry) => (
                <li
                  key={entry.email}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-medium text-[#E6EAF0]">
                      {entry.email}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-[#7A8496]">
                      {entry.note && <span className="truncate text-[#9BA4B5]">{entry.note}</span>}
                      {entry.note && <span aria-hidden="true">·</span>}
                      <span>Added {formatExactDateTime(entry.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemove(entry.email)}
                    title={`Revoke access for ${entry.email}`}
                    aria-label={`Revoke access for ${entry.email}`}
                    className="shrink-0 rounded p-1.5 text-[#7B8598] transition-colors hover:bg-[#2A191C] hover:text-[#F87171] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
          </ul>

          {entries.filter((entry) => entry.email !== ADMIN_EMAIL).length === 0 && (
            <p className="py-4 text-center font-mono text-[11px] text-[#6E788B]">
              No additional Gmail accounts approved yet.
            </p>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
