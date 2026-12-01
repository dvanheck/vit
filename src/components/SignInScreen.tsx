import React from 'react';
import { ArchiveX, Layers, Lightbulb, Lock } from 'lucide-react';

interface SignInScreenProps {
  loading: boolean;
  error: string | null;
  onSignInGoogle: () => void;
  onContinueLocal: () => void;
}

export function SignInScreen({
  loading,
  error,
  onSignInGoogle,
  onContinueLocal,
}: SignInScreenProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#0B0D10] text-[#E6EAF0]">
      <header className="flex h-14 items-center justify-between border-b border-[#1A1F28] px-6">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="font-mono text-sm font-semibold text-[#E5A93C]"
          >
            &gt;_
          </span>
          <span
            data-testid="brand-wordmark"
            className="font-mono text-[15px] font-semibold tracking-tight text-[#F4F6F9] whitespace-nowrap"
          >
            vit
          </span>
        </div>
        <button
          type="button"
          onClick={onContinueLocal}
          className="text-xs text-[#8E98AB] transition-colors hover:text-[#E6EAF0] whitespace-nowrap"
        >
          Local sandbox
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="grid w-full max-w-4xl items-center gap-12 lg:grid-cols-12">
          {/* Left: Editorial Terminal Overview */}
          <div className="lg:col-span-7">
            <h1 className="font-[var(--font-display)] text-3xl font-semibold tracking-tight text-[#F6F8FB] sm:text-4xl [text-wrap:balance]">
              Keyboard-first vi tasks, synced to your private workspace.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#9BA4B5]">
              Prioritize active work with drag-and-drop or Vim motions, capture half-formed research ideas without losing focus, defer to Backlog, and archive obsolete items as OBE.
            </p>

            <dl className="mt-8 space-y-4 border-t border-[#1C212B] pt-6 text-sm">
              <div className="flex items-start gap-3">
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A93C]" />
                <div>
                  <dt className="font-medium text-[#EAECEF]">
                    Five clean workflow buffers
                  </dt>
                  <dd className="mt-0.5 text-xs leading-relaxed text-[#8791A4]">
                    Active Queue, Ideas &amp; Research, Backlog, Completed, and Overcome By Events (OBE).
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                <div>
                  <dt className="font-medium text-[#EAECEF]">
                    Zero-context-switch idea capture
                  </dt>
                  <dd className="mt-0.5 text-xs leading-relaxed text-[#8791A4]">
                    Press <span className="font-mono text-[#D2D8E2]">Shift+I</span> anywhere to log a research spark straight to Ideas while staying in your active queue.
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                <div>
                  <dt className="font-medium text-[#EAECEF]">
                    Strict per-account data isolation
                  </dt>
                  <dd className="mt-0.5 text-xs leading-relaxed text-[#8791A4]">
                    Every Google account has its own private cloud workspace enforced by server-side Firestore security rules.
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          {/* Right: Sign-In Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-[#222834] bg-[#10141B] p-6 sm:p-7">
              <div className="font-mono text-xs text-[#8E98AB]">
                Cloud Workspace
              </div>
              <h2 className="mt-1.5 font-[var(--font-display)] text-lg font-semibold text-[#F4F6F9]">
                Sign in to sync everywhere
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#8A94A6]">
                Use your Gmail or Google account to access your private task queues from any browser or device.
              </p>

              <button
                type="button"
                disabled={loading}
                onClick={onSignInGoogle}
                className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-md bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#111317] transition-colors hover:bg-[#EDB857] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.14 14.68 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.17s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.27z" />
                </svg>
                <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded border border-[#452429] bg-[#211316] px-3 py-2 font-mono text-xs text-[#FCA5A5]"
                >
                  {error}
                </p>
              )}

              <div className="mt-5 border-t border-[#1D232E] pt-4">
                <button
                  type="button"
                  onClick={onContinueLocal}
                  className="w-full rounded-md border border-[#262D3B] bg-[#141922] px-4 py-2 text-xs font-medium text-[#B7C0D0] transition-colors hover:border-[#394356] hover:text-[#F4F6F9]"
                >
                  Try local sandbox (browser only)
                </button>
              </div>

              <div className="mt-4 flex items-center gap-2 font-mono text-[11px] text-[#6E788B]">
                <ArchiveX className="h-3.5 w-3.5 shrink-0" />
                <span>Verified Google OAuth · Zero cross-user access</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
