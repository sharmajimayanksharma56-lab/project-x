import { useState } from 'react';
import { ArrowLeft, Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { supabase, ensureProfile } from '@/lib/supabase';

interface Props {
  role: 'admin' | 'client';
  onBack: () => void;
  onAuthenticated: (role: 'admin' | 'client', displayName: string) => void;
}

export default function AuthScreen({ role, onBack, onAuthenticated }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        if (!data.session) {
          setError('Account created. Please sign in.');
          setMode('signin');
          return;
        }
      }
      const { data: sessionData, error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) throw err;
      if (!sessionData.session) throw new Error('Sign-in failed');

      const fallbackName = email.split('@')[0] || 'Device Owner';
      const p = await ensureProfile(role, displayName || fallbackName);
      onAuthenticated(role, p.display_name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-cyan-500 hover:text-cyan-300 text-sm mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Choose role
        </button>

        <div className="x-panel x-panel-glow p-6">
          <div className="text-center mb-6">
            <div className="font-orbitron text-2xl font-bold tracking-widest text-cyan-300">
              {role === 'admin' ? 'ADMIN' : 'CLIENT'}
            </div>
            <div className="text-cyan-600 text-sm mt-1">
              {mode === 'signin' ? 'Sign in to continue' : 'Create your account'}
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="x-label block mb-1.5">Display name</label>
                <input
                  className="x-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="nickname"
                />
              </div>
            )}

            <div>
              <label className="x-label block mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-600" />
                <input
                  type="email"
                  required
                  className="x-input pl-10"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label className="x-label block mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-600" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  className="x-input pl-10 pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cyan-600 hover:text-cyan-300"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-rose-400 text-sm bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="x-btn x-btn-primary w-full flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {busy ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <button
            type="button"
            disabled={busy}
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
            className="w-full mt-4 text-sm text-cyan-500 hover:text-cyan-300 transition-colors"
          >
            {mode === 'signin'
              ? 'No account yet? Create one'
              : 'Already have an account? Sign in'}
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-cyan-700 leading-relaxed">
          {role === 'admin'
            ? 'ADMIN mode lets you pair and monitor a device that has explicitly approved you.'
            : 'CLIENT mode keeps you in control: you approve every connection and can stop sharing anytime.'}
        </p>
      </div>
    </div>
  );
}
