import { useCallback, useEffect, useState } from 'react';
import {
  Shield, QrCode, Keyboard, LogOut, Trash2, Wifi, WifiOff,
  Battery, BatteryCharging, MonitorX, Radio,
} from 'lucide-react';
import { supabase, type Device } from '@/lib/supabase';
import QRScanner from '@/screens/client/QRScanner';
import CommandListener, { isScreenShareActive, setScreenShareActive } from '@/screens/client/CommandListener';
import { useDeviceReporting } from '@/screens/client/CommandListener';
import PairingDeepLink from '@/screens/client/PairingDeepLink';

interface Props {
  onSignOut: () => void;
  onSwitchRole: () => void;
}

export default function ClientDashboard({ onSignOut, onSwitchRole }: Props) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [deepLinkCode, setDeepLinkCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(isScreenShareActive());

  const loadDevices = useCallback(async () => {
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { data } = await supabase
      .from('devices')
      .select('*')
      .eq('client_user_id', userData.user.id)
      .order('created_at', { ascending: false });
    setDevices((data as Device[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { loadDevices(); }, [loadDevices]);

  useEffect(() => {
    const ch = supabase
      .channel('client-devices')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, () => loadDevices())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadDevices]);

  useDeviceReporting(devices[0]?.id ?? null, devices.length > 0);

  useEffect(() => {
    const hash = window.location.hash;
    const match = hash.match(/code=([0-9]{6})/);
    if (match) setDeepLinkCode(match[1]);
  }, []);

  const handleScan = async (scanned: string) => {
    setScanning(false);
    const match = scanned.match(/code=([0-9]{6})/);
    const code = match ? match[1] : scanned.trim();
    if (!/^[0-9]{6}$/.test(code)) {
      setError('That QR did not contain a valid PROJECT X-CORE pairing code.');
      return;
    }
    setDeepLinkCode(code);
  };

  const submitManualCode = () => {
    if (/^[0-9]{6}$/.test(manualCode.trim())) {
      setDeepLinkCode(manualCode.trim());
      setError(null);
    } else {
      setError('Enter the 6-digit code shown on the ADMIN screen.');
    }
  };

  const handleDeepLinkDone = async (
    status: 'approved' | 'rejected' | 'error',
    info?: { adminName: string; adminUserId: string }
  ) => {
    setDeepLinkCode(null);
    window.location.hash = '';
    if (status === 'approved' && info) {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;
      const ua = navigator.userAgent;
      const androidMatch = ua.match(/Android\s+([\d.]+)/);
      const { error: insertError } = await supabase.from('devices').insert({
        admin_user_id: info.adminUserId,
        client_user_id: userData.user.id,
        device_name: ua.includes('Android') ? `Android ${androidMatch?.[1] ?? ''}`.trim() : 'Browser Client',
        android_version: androidMatch ? `Android ${androidMatch[1]}` : null,
        admin_name: info.adminName,
        is_online: true,
        last_seen_at: new Date().toISOString(),
        permissions: { battery: true, network: true, commands: true },
      });
      if (insertError) {
        setError(`Pairing approved but the device link could not be saved: ${insertError.message}`);
      }
      loadDevices();
    } else if (status === 'rejected') {
      setError('You rejected the pairing request.');
    }
  };

  const disconnect = async (d: Device) => {
    await supabase.from('devices').delete().eq('id', d.id);
    await supabase.from('connection_events').insert({
      device_id: null,
      actor: 'CLIENT',
      event: 'unpaired_by_client',
      detail: `CLIENT revoked access for ${d.admin_name ?? 'the ADMIN'}`,
    });
    loadDevices();
  };

  const stopSharing = async (d: Device) => {
    setScreenShareActive(false);
    setSharing(false);
    await supabase.from('device_commands').insert({
      device_id: d.id,
      command: 'stop-screen-share',
      value: { initiatedBy: 'client' },
    });
  };

  const isRecentlySeen = (d: Device) =>
    !!d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < 45_000;

  return (
    <div className="min-h-screen px-4 py-8 max-w-4xl mx-auto">
      <CommandListener deviceId={devices[0]?.id ?? null} onStatusChange={loadDevices} />

      <header className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-orbitron text-xl md:text-2xl font-bold tracking-widest text-cyan-300">
            PROJECT X-CORE
          </h1>
          <p className="text-xs text-cyan-600 tracking-widest uppercase">Client — You're in control</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onSwitchRole} className="x-btn text-xs">Switch Role</button>
          <button onClick={onSignOut} className="x-btn x-btn-danger text-xs flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </header>

      {sharing && (
        <div className="x-panel p-4 mb-6 flex items-center justify-between border-amber-400/60">
          <div className="flex items-center gap-3">
            <Radio className="w-5 h-5 text-amber-300 animate-pulse" />
            <div>
              <div className="text-amber-200 font-semibold">Screen sharing is ACTIVE</div>
              <div className="text-xs text-cyan-600">The ADMIN can see your screen</div>
            </div>
          </div>
          <button onClick={() => devices[0] && stopSharing(devices[0])} className="x-btn x-btn-danger text-xs flex items-center gap-1.5">
            <MonitorX className="w-3.5 h-3.5" /> Stop Sharing
          </button>
        </div>
      )}

      {error && (
        <div className="text-rose-300 text-sm bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-3 mb-6">
          {error}
        </div>
      )}

      <div className="grid gap-4 mb-6">
        {loading && <div className="text-cyan-600 text-center py-8">Checking connections…</div>}

        {!loading && devices.length === 0 && (
          <div className="x-panel p-8 text-center text-cyan-600">
            No ADMIN is linked. Scan a QR or enter a code below to start a pairing request.
          </div>
        )}

        {devices.map((d) => {
          const online = isRecentlySeen(d) && d.is_online;
          return (
            <div key={d.id} className="x-panel p-4">
              <div className="flex items-center gap-4">
                <div className={`p-2.5 rounded-lg border ${online ? 'bg-emerald-500/10 border-emerald-400/40' : 'bg-navy-800 border-navy-700'}`}>
                  <Shield className={`w-6 h-6 ${online ? 'text-emerald-300' : 'text-cyan-700'}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-cyan-100">{d.admin_name ?? 'ADMIN'} is linked to this device</div>
                  <div className="text-xs text-cyan-600 flex flex-wrap gap-2 mt-1">
                    <span className="flex items-center gap-1">
                      {d.battery_pct != null
                        ? <>
                            {d.battery_charging ? <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> : <Battery className="w-3.5 h-3.5" />}
                            {d.battery_pct}%
                          </>
                        : <>Battery private</>}
                    </span>
                    <span className="flex items-center gap-1">
                      {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                      {online ? `Sharing status · ${d.network_type ?? 'unknown network'}` : 'Not reporting'}
                    </span>
                  </div>
                </div>
                <div className={`px-2.5 py-1 rounded text-xs font-orbitron tracking-widest ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-navy-800 text-cyan-600'}`}>
                  {online ? 'SHARING' : 'PAUSED'}
                </div>
              </div>

              <div className="mt-3 flex justify-end gap-2">
                {sharing && (
                  <button onClick={() => stopSharing(d)} className="x-btn x-btn-danger text-xs flex items-center gap-1.5">
                    <MonitorX className="w-3.5 h-3.5" /> Stop Sharing
                  </button>
                )}
                <button onClick={() => disconnect(d)} className="x-btn x-btn-danger text-xs flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5" /> Disconnect ADMIN
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <button onClick={() => setScanning(true)} className="x-btn x-btn-primary py-3 flex items-center justify-center gap-2">
          <QrCode className="w-4 h-4" /> Scan QR
        </button>
        <div className="flex gap-2">
          <input
            className="x-input flex-1 text-center font-orbitron tracking-widest"
            placeholder="000000"
            inputMode="numeric"
            maxLength={6}
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value.replace(/\D/g, ''))}
          />
          <button onClick={submitManualCode} className="x-btn flex items-center gap-1.5 shrink-0">
            <Keyboard className="w-4 h-4" /> Enter
          </button>
        </div>
      </div>

      {scanning && <QRScanner onScan={handleScan} onClose={() => setScanning(false)} />}

      {deepLinkCode && (
        <PairingDeepLink code={deepLinkCode} onDone={handleDeepLinkDone} />
      )}
    </div>
  );
}
