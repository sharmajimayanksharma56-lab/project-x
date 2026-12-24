import { useEffect, useState } from 'react';
import { RefreshCw, XCircle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import RoleSelect from '@/screens/RoleSelect';
import AuthScreen from '@/screens/AuthScreen';
import AdminDashboard from '@/screens/AdminDashboard';
import ClientDashboard from '@/screens/ClientDashboard';

export type Screen = 'role' | 'auth' | 'admin' | 'client';

export default function App() {
  const [screen, setScreen] = useState<Screen>('role');
  const [role, setRole] = useState<'admin' | 'client'>('admin');
  const [session, setSession] = useState<{ userId: string; email: string } | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setBooting(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setSession({ userId: data.session.user.id, email: data.session.user.email ?? '' });
        setScreen('role');
      }
      setBooting(false);
    }).catch((err: unknown) => {
      setBooting(false);
      setBootError(err instanceof Error ? err.message : 'Could not reach the backend.');
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (s?.user) {
        setSession({ userId: s.user.id, email: s.user.email ?? '' });
      } else {
        setSession(null);
        setScreen('role');
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setScreen('role');
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-16 h-16 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="x-panel x-panel-glow max-w-md w-full p-6 text-center">
          <div className="flex justify-center mb-4">
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-400/40">
              <XCircle className="w-7 h-7 text-rose-300" />
            </div>
          </div>
          <h1 className="font-orbitron tracking-widest text-rose-300 text-lg mb-2">CONNECTION FAILED</h1>
          <p className="text-cyan-300 text-sm mb-1">The app could not start properly.</p>
          <p className="text-cyan-600 text-xs mb-5 break-words">{bootError}</p>
          <button
            onClick={() => window.location.reload()}
            className="x-btn x-btn-primary flex items-center justify-center gap-2 w-full"
          >
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'role') {
    return (
      <RoleSelect
        hasSession={!!session}
        warning={
          !isSupabaseConfigured
            ? 'Backend not configured: sign-in and device pairing are disabled until the Supabase URL and key are provided.'
            : null
        }
        onPickRole={(r) => {
          setRole(r);
          setScreen(session ? (r === 'admin' ? 'admin' : 'client') : 'auth');
        }}
      />
    );
  }

  if (screen === 'auth' || !session) {
    return (
      <AuthScreen
        role={role}
        onBack={() => setScreen('role')}
        onAuthenticated={(r) => {
          setScreen(r === 'admin' ? 'admin' : 'client');
        }}
      />
    );
  }

  if (screen === 'admin') {
    return (
      <AdminDashboard
        userEmail={session.email}
        onSignOut={handleSignOut}
        onSwitchRole={() => {
          setScreen('role');
        }}
      />
    );
  }

  return (
    <ClientDashboard
      onSignOut={handleSignOut}
      onSwitchRole={() => {
        setScreen('role');
      }}
    />
  );
}
