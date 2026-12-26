import React from 'react';

/** Keeps the menus alive when one screen fails, and offers a way back in. */
export class ScreenGuard extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  declare props: { children: React.ReactNode };
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error('This screen stopped:', error);
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-[50svh] flex-1 place-items-center p-6 text-center" role="alert">
        <div className="space-y-4">
          <p className="text-lg font-bold text-white">This screen didn’t load.</p>
          <button type="button" onClick={() => window.location.reload()} className="min-h-[48px] rounded-xl bg-sky-400 px-6 text-sm font-bold text-slate-950 hover:bg-sky-300 cursor-pointer">
            Reload the game
          </button>
        </div>
      </div>
    );
  }
}
