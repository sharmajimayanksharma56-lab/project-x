import { useEffect, useState } from 'react';
import {
  X, Battery, BatteryCharging, Wifi, Bluetooth, Radio, Sun, Volume2,
  Flashlight, Monitor, Loader2, CheckCircle2, XCircle, AlertTriangle, Trash2,
} from 'lucide-react';
import { supabase, type Device, type DeviceCommand } from '@/lib/supabase';

interface Props {
  device: Device;
  onClose: () => void;
}

const CONTROLS: { command: string; label: string; icon: React.ReactNode }[] = [
  { command: 'set-brightness', label: 'Brightness', icon: <Sun className="w-4 h-4" /> },
  { command: 'set-volume', label: 'Volume', icon: <Volume2 className="w-4 h-4" /> },
  { command: 'toggle-flashlight', label: 'Flashlight', icon: <Flashlight className="w-4 h-4" /> },
  { command: 'wifi-toggle', label: 'Wi-Fi', icon: <Wifi className="w-4 h-4" /> },
  { command: 'bluetooth-toggle', label: 'Bluetooth', icon: <Bluetooth className="w-4 h-4" /> },
  { command: 'hotspot-toggle', label: 'Hotspot', icon: <Radio className="w-4 h-4" /> },
];

export default function DeviceControlPanel({ device, onClose }: Props) {
  const [status, setStatus] = useState<Device | null>(device);
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  const [pendingCmd, setPendingCmd] = useState<string | null>(null);
  const [brightness, setBrightness] = useState(50);
  const [volume, setVolume] = useState(50);
  const [flashlight, setFlashlight] = useState(false);

  const refresh = async () => {
    const { data } = await supabase.from('devices').select('*').eq('id', device.id).maybeSingle();
    if (data) setStatus(data as Device);
  };

  useEffect(() => {
    refresh();
    const ch = supabase
      .channel(`panel-${device.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices', filter: `id=eq.${device.id}` }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_commands', filter: `device_id=eq.${device.id}` }, () => loadCommands())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id]);

  const loadCommands = async () => {
    const { data } = await supabase
      .from('device_commands')
      .select('*')
      .eq('device_id', device.id)
      .order('created_at', { ascending: false })
      .limit(8);
    setCommands((data as DeviceCommand[]) ?? []);
  };

  useEffect(() => { loadCommands(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [device.id]);

  const isOnline = !!status?.last_seen_at && status.is_online && Date.now() - new Date(status.last_seen_at).getTime() < 45_000;

  const sendCommand = async (command: string, value?: Record<string, unknown>) => {
    setPendingCmd(command);
    const { error } = await supabase
      .from('device_commands')
      .insert({ device_id: device.id, command, value: value ?? null });
    if (error) {
      setPendingCmd(null);
      return;
    }
    setTimeout(() => setPendingCmd((c) => (c === command ? null : c)), 30_000);
  };

  if (!status) return null;

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-navy-950/95 backdrop-blur-sm">
      <div className="max-w-lg mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-orbitron text-lg tracking-widest text-cyan-300">DEVICE CONTROL</h2>
            <p className="text-xs text-cyan-600">{status.device_name}</p>
          </div>
          <button onClick={onClose} className="text-cyan-500 hover:text-cyan-300">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className={`x-panel p-4 mb-4 flex items-center justify-between ${isOnline ? 'border-emerald-400/50' : ''}`}>
          <div className="text-sm text-cyan-200">
            {isOnline ? 'Connected — real-time updates active' : 'CLIENT offline — showing last known state'}
          </div>
          <div className={`px-2.5 py-1 rounded text-xs font-orbitron ${isOnline ? 'bg-emerald-500/15 text-emerald-300' : 'bg-navy-800 text-cyan-600'}`}>
            {isOnline ? 'CONNECTED' : 'OFFLINE'}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="x-panel p-4">
            <div className="x-label flex items-center gap-1.5 mb-2">
              {status.battery_charging ? <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> : <Battery className="w-3.5 h-3.5" />}
              Battery
            </div>
            <div className="x-stat-value">{status.battery_pct != null ? `${status.battery_pct}%` : 'N/A'}</div>
            <div className="text-xs text-cyan-600 mt-1">{status.battery_charging ? 'Charging' : 'On battery'}</div>
          </div>
          <div className="x-panel p-4">
            <div className="x-label flex items-center gap-1.5 mb-2"><Wifi className="w-3.5 h-3.5" /> Network</div>
            <div className="x-stat-value">{status.network_type ?? 'N/A'}</div>
            <div className="text-xs text-cyan-600 mt-1">
              Last seen {status.last_seen_at ? new Date(status.last_seen_at).toLocaleTimeString() : 'never'}
            </div>
          </div>
        </div>

        <div className="x-panel p-4 mb-6">
          <div className="x-label mb-4">Device controls</div>
          <div className="grid grid-cols-2 gap-3">
            {CONTROLS.map((c) => {
              const active = pendingCmd === c.command;
              const result = commands.find((cmd) => cmd.command === c.command && cmd.status !== 'pending');
              return (
                <div key={c.command} className="bg-navy-900/60 border border-cyan-500/20 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-cyan-200 flex items-center gap-1.5">{c.icon} {c.label}</span>
                    <button
                      onClick={() => sendCommand(c.command, c.command === 'toggle-flashlight' ? { on: !flashlight } : undefined)}
                      disabled={!isOnline || active}
                      className={`x-btn text-xs px-2.5 py-1 ${active ? '' : ''}`}
                    >
                      {active ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Send'}
                    </button>
                  </div>
                  {result && (
                    <div className={`text-xs flex items-start gap-1 ${result.status === 'done' ? 'text-emerald-300' : result.status === 'unsupported' ? 'text-amber-300' : 'text-rose-300'}`}>
                      {result.status === 'done' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        : result.status === 'unsupported' ? <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                      <span className="leading-snug">{result.result}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <div className="flex justify-between text-sm text-cyan-300 mb-2">
                <span className="flex items-center gap-1.5"><Sun className="w-4 h-4" /> Brightness</span>
                <span>{brightness}%</span>
              </div>
              <input
                type="range" min={0} max={100} value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                onMouseUp={() => sendCommand('set-brightness', { value: brightness })}
                onTouchEnd={() => sendCommand('set-brightness', { value: brightness })}
                className="w-full"
                disabled={!isOnline}
              />
            </div>
            <div>
              <div className="flex justify-between text-sm text-cyan-300 mb-2">
                <span className="flex items-center gap-1.5"><Volume2 className="w-4 h-4" /> Volume</span>
                <span>{volume}%</span>
              </div>
              <input
                type="range" min={0} max={100} value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                onMouseUp={() => sendCommand('set-volume', { value: volume })}
                onTouchEnd={() => sendCommand('set-volume', { value: volume })}
                className="w-full"
                disabled={!isOnline}
              />
            </div>
            <button
              onClick={() => { setFlashlight(!flashlight); sendCommand('toggle-flashlight', { on: !flashlight }); }}
              disabled={!isOnline}
              className={`x-btn w-full flex items-center justify-center gap-2 ${flashlight ? 'x-btn-primary' : ''}`}
            >
              <Flashlight className="w-4 h-4" /> Flashlight {flashlight ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="x-panel p-4 mb-6">
          <div className="x-label mb-3">Screen sharing</div>
          <p className="text-xs text-cyan-600 mb-3">
            The CLIENT must approve each screen-sharing session through the Android system dialog.
            Both sides see a visible indicator and can stop sharing at any time.
          </p>
          <button
            onClick={() => sendCommand('start-screen-share')}
            disabled={!isOnline}
            className="x-btn w-full flex items-center justify-center gap-2"
          >
            <Monitor className="w-4 h-4" /> Request Screen Share
          </button>
        </div>

        <div className="x-panel p-4 mb-6">
          <div className="x-label mb-3">Recent command results</div>
          {commands.length === 0 && <div className="text-sm text-cyan-700">No commands sent yet.</div>}
          <div className="space-y-2">
            {commands.map((c) => (
              <div key={c.id} className="flex items-start justify-between text-xs bg-navy-900/60 border border-cyan-500/15 rounded px-3 py-2">
                <div>
                  <span className="text-cyan-300 font-semibold">{c.command}</span>
                  <span className="text-cyan-700 ml-2">{new Date(c.created_at).toLocaleTimeString()}</span>
                  {c.result && <div className="text-cyan-500 mt-0.5">{c.result}</div>}
                </div>
                <span className={`px-2 py-0.5 rounded font-orbitron tracking-widest ${
                  c.status === 'done' ? 'bg-emerald-500/15 text-emerald-300'
                  : c.status === 'pending' ? 'bg-cyan-500/15 text-cyan-300'
                  : c.status === 'unsupported' ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-rose-500/15 text-rose-300'}`}>
                  {c.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={async () => { await supabase.from('devices').delete().eq('id', device.id); onClose(); }}
          className="x-btn x-btn-danger w-full flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" /> Unpair Device
        </button>
      </div>
    </div>
  );
}
