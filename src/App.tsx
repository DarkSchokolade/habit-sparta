import { Flame, Shield } from 'lucide-react';

export function App() {
  return (
    <div className="min-h-dvh bg-[#09090B] text-[#F4F4F5] flex flex-col">
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-10">
        <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 shadow-2xl">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF4D5A] to-[#F59E0B] text-white shadow-lg shadow-[#FF4D5A]/20">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Habit Sparta
              </h1>
              <p className="text-xs text-zinc-400">
                Local-first dark minimalist habit tracker
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#1A1A21]/80 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
              <Flame className="h-4 w-4 text-[#FF4D5A]" aria-hidden="true" />
              <span>Workspace scaffold ready</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              React, TypeScript, Tailwind CSS v4, Vitest, PWA manifest, and
              GitHub Pages configuration are initialized.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
