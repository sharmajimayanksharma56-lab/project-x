import { useEffect, useState } from 'react';
import {
  Smartphone, Battery, BatteryCharging, Wifi, WifiOff, QrCode, Trash2,
  Signal, Clock, Plus, LogOut, RefreshCw, Monitor,
} from 'lucide-react';
import { supabase, type Device } from '@/lib/supabase';
import PairingModal from '@/screens/admin/PairingModal';
import DeviceControlPanel from '@/screens/admin/DeviceControlPanel';

interface Props {
  userEmail: string;
  onSignOut: () => void;
  onSwitchRole: () => void;
}

export default function AdminDashboard({ userEmail, onSignOut, onSwitchRole }: Props) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPairing, setShowPairing] = useState(false);
  const [showControls, setShowControls] = useState<Device | null>(null);
  const [adminName, setAdminName] = useState('ADMIN');
  const [justPaired, setJustPaired] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('display_name')
      .single()
      .then(({ data }) => { if (data) setAdminName((data as { display_name: string }).display_name); });
  }, []);

  const loadDevices = async () => {
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { data } = await supabase
      .from('devices')
      .select('*')
      .eq('admin_user_id', userData.user.id)
      .order('created_at', { ascending: false });
    setDevices((data as Device[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { loadDevices(); }, []);

  useEffect(() => {
    const ch = supabase
      .channel('admin-devices')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, () => loadDevices())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unpair = async (device: Device) => {
    await supabase.from('devices').delete().eq('id', device.id);
    await supabase.from('connection_events').insert({
      device_id: null,
      actor: 'ADMIN',
      event: 'unpaired_by_admin',
      detail: `${adminName} removed ${device.device_name}`,
    });
    loadDevices();
  };

  const isRecentlySeen = (d: Device) =>
    !!d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < 45_000;

  return (
    <div className="min-h-screen px-4 py-8 max-w-4xl mx-auto">
      <header className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-orbitron text-xl md:text-2xl font-bold tracking-widest text-cyan-300">
            PROJECT X-CORE
          </h1>
          <p className="text-xs text-cyan-600 tracking-widest uppercase">Admin Console</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onSwitchRole} className="x-btn text-xs">Switch Role</button>
          <button onClick={onSignOut} className="x-btn x-btn-danger text-xs flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </header>

      <div className="x-panel p-4 mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Smartphone className="w-5 h-5 text-cyan-400" />
          <div>
            <div className="text-cyan-200 font-semibold">Linked devices</div>
            <div className="text-xs text-cyan-600">Signed in as {userEmail}</div>
          </div>
        </div>
        <div className="font-orbitron text-3xl text-cyan-300">{devices.length}</div>
      </div>

      <div className="grid gap-4 mb-6">
        {loading && <div className="text-cyan-600 text-center py-8">Loading devices…</div>}

        {!loading && devices.length === 0 && (
          <div className="x-panel p-8 text-center text-cyan-600">
            No devices linked yet. Tap "Add Device" to generate a pairing QR.
          </div>
        )}

        {devices.map((d) => {
          const online = isRecentlySeen(d) && d.is_online;
          return (
            <div key={d.id} className="x-panel p-4 flex items-center gap-4 hover:border-cyan-400/50 transition-colors">
              <div className={`p-2.5 rounded-lg border ${online ? 'bg-emerald-500/10 border-emerald-400/40' : 'bg-navy-800 border-navy-700'}`}>
                <Smartphone className={`w-6 h-6 ${online ? 'text-emerald-300' : 'text-cyan-700'}`} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="font-semibold text-cyan-100 truncate">{d.device_name}</div>
                <div className="text-xs text-cyan-600 flex flex-wrap items-center gap-2 mt-1">
                  <span className="flex items-center gap-1">
                    {d.battery_pct != null
                      ? <>
                          {d.battery_charging ? <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> : <Battery className="w-3.5 h-3.5" />}
                          {d.battery_pct}%
                        </>
                      : <>Battery unknown</>}
                  </span>
                  <span className="flex items-center gap-1">
                    {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                    {d.network_type ?? 'Network unknown'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {d.last_seen_at ? new Date(d.last_seen_at).toLocaleTimeString() : 'Never seen'}
                  </span>
                </div>
              </div>

              <div className={`px-2.5 py-1 rounded text-xs font-orbitron tracking-widest ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-navy-800 text-cyan-600'}`}>
                {online ? 'ONLINE' : 'OFFLINE'}
              </div>

              <div className="flex gap-2">
                <button onClick={() => setShowControls(d)} className="x-btn text-xs flex items-center gap-1">
                  <Monitor className="w-3.5 h-3.5" /> Controls
                </button>
                <button onClick={() => unpair(d)} className="x-btn x-btn-danger text-xs" title="Unpair device">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        onClick={() => setShowPairing(true)}
        className="x-btn x-btn-primary w-full py-3 flex items-center justify-center gap-2"
      >
        {devices.length === 0 ? <Plus className="w-4 h-4" /> : <QrCode className="w-4 h-4" />}
        Add Device
      </button>

      {showPairing && (
        <PairingModal
          adminName={adminName}
          onCancel={() => setShowPairing(false)}
          onPaired={async (pairingId) => {
            setShowPairing(false);
            await loadDevices();
            setJustPaired(pairingId);
          }}
        />
      )}

      {justPaired && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 px-4 py-2.5 rounded-lg text-sm shadow-cyan-glow-sm flex items-center gap-2">
          <Signal className="w-4 h-4" /> CLIENT approved — device linked
          <button onClick={() => setJustPaired(null)} className="ml-2 text-emerald-300 hover:text-white">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showControls && (
        <DeviceControlPanel
          device={showControls}
          onClose={() => { setShowControls(null); loadDevices(); }}
        />
      )}
    </div>
  );
}
