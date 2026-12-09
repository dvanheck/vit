import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'An unexpected error occurred in the workspace.';
    if (error?.message) {
      if (error.message.includes('permission-denied') || error.message.includes('PERMISSION_DENIED')) {
        friendly = 'Access denied by database security rules. Please verify you are signed in with a verified Google account.';
      } else if (error.message.includes('Quota exceeded')) {
        friendly = 'Daily Firestore free-tier quota exceeded. Quota resets tomorrow.';
      } else {
        friendly = error.message.slice(0, 220);
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Workspace ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#0B0D10] p-6 text-[#E6EAF0]">
          <div className="w-full max-w-md rounded-lg border border-[#2A2024] bg-[#12151B] p-6">
            <h1 className="font-[var(--font-display)] text-base font-semibold text-[#F4F6F9]">
              Workspace connection interrupted
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#9BA4B5]">
              {this.state.message}
            </p>
            <button
              type="button"
              title="Reload Kachow workspace"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-md bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#EDB857]"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
