import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface LookupRow {
  id: string;
  admin_user_id: string;
  admin_name: string;
  code: string;
  status: string;
  created_at: string;
  expires_at: string;
  outcome: 'ok' | 'expired' | 'used' | 'not_found';
}

interface DecidedRow {
  id: string;
  admin_user_id: string;
  admin_name: string;
  code: string;
  status: string;
  created_at: string;
  expires_at: string;
}

interface Props {
  code: string;
  onDone: (
    status: 'approved' | 'rejected' | 'error',
    info?: { adminName: string; adminUserId: string }
  ) => void;
}

const ERROR_TEXT: Record<LookupRow['outcome'], string> = {
  expired:
    'This pairing code has expired. Ask the ADMIN to tap Refresh and scan the new code.',
  used: 'This pairing code was already used or cancelled. Ask the ADMIN to generate a new one.',
  not_found:
    'This pairing code is invalid or was already used. Ask the ADMIN to generate a new one.',
  ok: '',
};

export default function PairingDeepLink({ code, onDone }: Props) {
  const [request, setRequest] = useState<LookupRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deciding, setDeciding] = useState(false);

  const lookup = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase.rpc('lookup_pairing', { p_code: code });

    if (err) {
      setError('Could not reach the backend to check this code. Check your connection and try again.');
    } else {
      const row = (Array.isArray(data) ? data[0] : data) as LookupRow | undefined;
      if (row && row.outcome === 'ok') {
        setRequest(row);
        setError(null);
      } else {
        setRequest(null);
        setError(
          row
            ? ERROR_TEXT[row.outcome]
            : 'This pairing code is invalid or was already used. Ask the ADMIN to generate a new one.'
        );
      }
    }
    setLoading(false);
  }, [code]);

  useEffect(() => { lookup(); }, [lookup]);

  const decide = async (decision: 'approved' | 'rejected') => {
    if (!request || deciding) return;
    setDeciding(true);

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setError('You must be signed in as a CLIENT to approve.');
      setDeciding(false);
      return;
    }

    const { data, error: err } = await supabase.rpc('decide_pairing', {
      p_code: request.code,
      p_decision: decision,
    });

    if (err || !data) {
      setRequest(null);
      setError(
        err?.message?.includes('PAIRING_UNAVAILABLE')
          ? 'This pairing request expired or was already used just now. Ask the ADMIN to tap Refresh and try again.'
          : err?.message?.includes('signed in')
            ? 'You must be signed in as a CLIENT to approve.'
            : 'This pairing request expired or was already used just now. Ask the ADMIN to tap Refresh and try again.'
      );
      setDeciding(false);
      return;
    }

    const row = (Array.isArray(data) ? data[0] : data) as DecidedRow;
    onDone(decision, { adminName: row.admin_name, adminUserId: row.admin_user_id });
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="text-cyan-400 font-orbitron tracking-widest">CHECKING CODE…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
        <div className="x-panel x-panel-glow max-w-sm w-full p-6 text-center">
          <div className="font-orbitron tracking-widest text-rose-300 mb-3">PAIRING FAILED</div>
          <p className="text-cyan-400 text-sm">{error}</p>
          <button onClick={() => onDone('error')} className="x-btn x-btn-primary mt-6 w-full">Close</button>
        </div>
      </div>
    );
  }

  if (!request) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="x-panel x-panel-glow max-w-sm w-full p-6">
        <div className="font-orbitron tracking-widest text-cyan-300 mb-2">PAIRING REQUEST</div>
        <p className="text-cyan-200 text-sm">
          <span className="font-semibold">{request.admin_name}</span> wants to connect to this device.
        </p>
        <div className="mt-3 text-center">
          <div className="font-orbitron text-2xl tracking-[0.3em] text-cyan-200">{request.code}</div>
          <div className="text-xs text-cyan-600 mt-1">Verify this matches the ADMIN screen</div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            onClick={() => decide('rejected')}
            disabled={deciding}
            className="x-btn x-btn-danger"
          >
            Reject
          </button>
          <button
            onClick={() => decide('approved')}
            disabled={deciding}
            className="x-btn x-btn-primary"
          >
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
