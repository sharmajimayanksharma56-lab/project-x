import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase, generatePairingCode, type PairingRequest } from '@/lib/supabase';

interface Props {
  adminName: string;
  onCancel: () => void;
  onPaired: (deviceId: string) => void;
}

const PAIRING_URL_BASE = `${window.location.origin}${window.location.pathname}#/pair?code=`;

export default function PairingModal({ adminName, onCancel, onPaired }: Props) {
  const [request, setRequest] = useState<PairingRequest | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const createRequest = async () => {
    setError(null);
    const code = generatePairingCode();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Not signed in'); return; }

    const { data, error: err } = await supabase
      .from('pairing_requests')
      .insert({ admin_user_id: user.id, admin_name: adminName, code })
      .select()
      .single();
    if (err) { setError(err.message); return; }
    setRequest(data as PairingRequest);
  };

  useEffect(() => { createRequest(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    if (!request) return;
    QRCode.toDataURL(PAIRING_URL_BASE + request.code, {
      width: 320,
      margin: 2,
      color: { dark: '#22d3ee', light: '#060b14' },
      errorCorrectionLevel: 'M',
    }).then(setQrDataUrl).catch(() => setError('Failed to build QR'));
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((new Date(request.expires_at).getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const ch = supabase
      .channel(`pairing-${request.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'pairing_requests', filter: `id=eq.${request.id}` },
        (payload) => {
          const row = payload.new as PairingRequest;
          if (row.status === 'approved') {
            onPaired(row.id);
          } else if (row.status === 'rejected') {
            setError('The CLIENT rejected the request.');
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [request, onPaired]);

  // Poll as a fallback: if the realtime socket silently drops, the ADMIN
  // would otherwise sit on WAITING FOR CLIENT even after approval.
  useEffect(() => {
    if (!request) return;
    const poll = async () => {
      const { data } = await supabase
        .from('pairing_requests')
        .select('status')
        .eq('id', request.id)
        .maybeSingle();
      if (!data) return;
      if (data.status === 'approved') onPaired(request.id);
      else if (data.status === 'rejected') setError('The CLIENT rejected the request.');
    };
    const iv = setInterval(poll, 3000);
    return () => clearInterval(iv);
  }, [request, onPaired]);

  const refresh = async () => {
    if (!request) return;
    await supabase.from('pairing_requests').delete().eq('id', request.id).eq('status', 'pending');
    setRequest(null);
    setQrDataUrl(null);
    createRequest();
  };

  const expired = secondsLeft <= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="x-panel x-panel-glow w-full max-w-sm p-6 relative">
        <div className="font-orbitron tracking-widest text-cyan-300 text-lg text-center">PAIR DEVICE</div>

        {error && (
          <div className="mt-3 text-rose-300 text-sm bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2 text-center">
            {error}
          </div>
        )}

        {!request && !error && <div className="py-10 text-center text-cyan-500">Generating…</div>}

        {request && (
          <>
            <div className="mt-5 flex flex-col items-center">
              <div className="relative p-3 rounded-xl bg-navy-900 border border-cyan-400/40 shadow-cyan-glow">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Pairing QR" className="w-56 h-56" />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center text-cyan-700">Building QR…</div>
                )}
                {expired && (
                  <div className="absolute inset-0 rounded-xl bg-navy-950/90 flex items-center justify-center">
                    <span className="font-orbitron text-rose-300 tracking-widest text-sm">EXPIRED</span>
                  </div>
                )}
              </div>

              <div className="mt-5 text-center">
                <div className="x-label">Fallback pairing code</div>
                <div className="font-orbitron text-3xl font-bold tracking-[0.35em] text-cyan-200 mt-1">
                  {request.code}
                </div>
              </div>

              <div className="mt-4 text-sm text-cyan-500">
                {expired
                  ? 'This request has expired.'
                  : `Expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}
              </div>

              {!expired && !error && (
                <div className="mt-3 flex items-center gap-2 text-cyan-400 text-sm">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                  WAITING FOR CLIENT…
                </div>
              )}
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button onClick={refresh} className="x-btn">Refresh</button>
              <button onClick={onCancel} className="x-btn x-btn-danger">Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
