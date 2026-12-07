import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'ያልተጠበቀ ስህተት ተፈጥሯል።',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 p-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-emerald-950 dark:bg-[#13201B]">
            <h1 className="text-xl font-bold text-[#1D6B53] dark:text-emerald-400">
              ችግር ተፈጥሯል
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              መረጃውን በማስኬድ ላይ ስህተት አጋጥሟል። እባክዎ ገጹን እንደገና ይጫኑ ወይም በኢሜይል
              (alfewz18@gmail.com) ያሳውቁን።
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#165441]"
            >
              ገጹን እንደገና ጫን
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
