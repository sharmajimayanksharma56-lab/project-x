import { useState } from 'react';
import { Shield, Smartphone, LogIn, ArrowLeft, Activity } from 'lucide-react';

interface Props {
  hasSession: boolean;
  warning?: string | null;
  onPickRole: (role: 'admin' | 'client') => void;
}

export default function RoleSelect({ hasSession, warning, onPickRole }: Props) {
  const [showHint, setShowHint] = useState(false);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <div className="relative mb-10">
        <div className="absolute inset-0 rounded-full bg-cyan-500/20 blur-3xl animate-orb-pulse" />
        <div className="relative w-28 h-28 rounded-full border-2 border-cyan-400/60 shadow-orb-glow flex items-center justify-center bg-navy-900">
          <div className="absolute inset-2 rounded-full border border-cyan-400/30 animate-orb-spin" style={{ borderTopColor: 'rgba(34,211,238,0.9)' }} />
          <span className="font-orbitron text-4xl font-extrabold text-cyan-300">X</span>
        </div>
      </div>

      <h1 className="font-orbitron text-3xl md:text-5xl font-extrabold tracking-widest text-cyan-300 text-center drop-shadow-[0_0_18px_rgba(34,211,238,0.5)]">
        PROJECT X-CORE
      </h1>
      <p className="mt-3 font-orbitron text-xs md:text-sm tracking-[0.4em] text-cyan-500/80 text-center uppercase">
        Control Your Universe
      </p>

      {warning && (
        <div className="mt-6 max-w-md w-full text-amber-200 text-sm bg-amber-500/10 border border-amber-400/40 rounded-lg px-4 py-3 text-center leading-relaxed">
          {warning}
        </div>
      )}

      <div className="mt-12 grid gap-5 w-full max-w-md">
        <button
          onClick={() => onPickRole('admin')}
          className="x-panel x-panel-glow group p-6 text-left transition-transform hover:scale-[1.02] active:scale-[0.99]"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-400/40">
              <Shield className="w-7 h-7 text-cyan-300" />
            </div>
            <div>
              <div className="font-orbitron font-semibold tracking-widest text-cyan-200">ADMIN MODE</div>
              <div className="text-sm text-cyan-500/80 mt-0.5">Sign in, pair a device, and control it</div>
            </div>
            <LogIn className="ml-auto w-5 h-5 text-cyan-500 group-hover:text-cyan-300 transition-colors" />
          </div>
        </button>

        <button
          onClick={() => onPickRole('client')}
          className="x-panel x-panel-glow group p-6 text-left transition-transform hover:scale-[1.02] active:scale-[0.99]"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-400/40">
              <Smartphone className="w-7 h-7 text-cyan-300" />
            </div>
            <div>
              <div className="font-orbitron font-semibold tracking-widest text-cyan-200">CLIENT MODE</div>
              <div className="text-sm text-cyan-500/80 mt-0.5">Share this phone with a trusted ADMIN</div>
            </div>
            <LogIn className="ml-auto w-5 h-5 text-cyan-500 group-hover:text-cyan-300 transition-colors" />
          </div>
        </button>

        <p className="text-center text-xs text-cyan-700 mt-1 flex items-center justify-center gap-1.5">
          <Activity className="w-3.5 h-3.5" />
          {hasSession ? 'Signed in — pick a mode to continue' : 'Sign-in required for either mode'}
        </p>

        <button
          onClick={() => setShowHint(!showHint)}
          className="text-cyan-600 hover:text-cyan-400 text-xs underline underline-offset-4 transition-colors"
        >
          How does this work?
        </button>
        {showHint && (
          <div className="x-panel p-4 text-sm text-cyan-400/90 leading-relaxed">
            PROJECT X-CORE links two phones with consent. The ADMIN phone shows a QR code; the CLIENT
            phone scans it and must explicitly approve the connection. Only after approval can the
            ADMIN see real device status and send supported controls. The CLIENT can stop sharing at
            any moment.
          </div>
        )}
      </div>

      {hasSession && (
        <button
          onClick={() => onPickRole('admin')}
          className="mt-6 flex items-center gap-2 text-cyan-600 hover:text-cyan-400 text-sm transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      )}
    </div>
  );
}
