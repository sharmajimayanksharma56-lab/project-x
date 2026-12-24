import { useEffect, useRef, useState } from 'react';
import {
  X, Battery, BatteryCharging, Wifi, Bluetooth, Radio, Sun, Volume2,
  Flashlight, Loader2, CheckCircle2, XCircle, AlertTriangle, Trash2,
  Monitor, Clock,
} from 'lucide-react';
import { supabase, type Device, type DeviceCommand, type CommandStatus } from '@/lib/supabase';

interface Props {
  device: Device;
  onClose: () => void;
}

interface ControlDef {
  command: string;
  label: string;
  icon: React.ReactNode;
  kind: 'toggle';
}

const CONTROLS: ControlDef[] = [
  { command: 'toggle-flashlight', label: 'Flashlight', icon: <Flashlight className="w-4 h-4" />, kind: 'toggle' },
  { command: 'wifi-toggle', label: 'Wi-Fi', icon: <Wifi className="w-4 h-4" />, kind: 'toggle' },
  { command: 'bluetooth-toggle', label: 'Bluetooth', icon: <Bluetooth className="w-4 h-4" />, kind: 'toggle' },
  { command: 'hotspot-toggle', label: 'Hotspot', icon: <Radio className="w-4 h-4" />, kind: 'toggle' },
];

const SLIDERS: ControlDef[] = [
  { command: 'set-brightness', label: 'Brightness', icon: <Sun className="w-4 h-4" />, kind: 'toggle' },
  { command: 'set-volume', label: 'Volume', icon: <Volume2 className="w-4 h-4" />, kind: 'toggle' },
];

const TIMED_OUT_STATUSES: CommandStatus[] = ['pending', 'timed_out'];
const RESPONSE_GRACE_MS = 45_000;
const ONLINE_WINDOW_MS = 45_000;

function StatusPill({ cmd }: { cmd: DeviceCommand }) {
  if (cmd.status === 'pending') {
    const ageMs = Date.now() - new Date(cmd.created_at).getTime();
    if (ageMs > RESPONSE_GRACE_MS) {
      return (
        <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-amber-500/15 text-amber-300 flex items-center gap-1">
          <Clock className="w-3 h-3" /> TIMED OUT
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-cyan-500/15 text-cyan-300 flex items-center gap-1">
        <Loader2 className="w-3 h-3 animate-spin" /> PENDING
      </span>
    );
  }
  if (cmd.status === 'timed_out') {
    return (
      <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-amber-500/15 text-amber-300 flex items-center gap-1">
        <Clock className="w-3 h-3" /> TIMED OUT
      </span>
    );
  }
  if (cmd.status === 'done') {
    return (
      <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-emerald-500/15 text-emerald-300 flex items-center gap-1">
        <CheckCircle2 className="w-3 h-3" /> APPLIED
      </span>
    );
  }
  if (cmd.status === 'unsupported') {
    return (
      <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-amber-500/15 text-amber-300 flex items-center gap-1">
        <AlertTriangle className="w-3 h-3" /> UNSUPPORTED
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded font-orbitron tracking-widest text-xs bg-rose-500/15 text-rose-300 flex items-center gap-1">
      <XCircle className="w-3 h-3" /> FAILED
    </span>
  );
}

function ToggleSwitch({
  on, disabled, onChange,
}: { on: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full border transition-all duration-200
        focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60
        disabled:opacity-40 disabled:pointer-events-none
        ${on
          ? 'bg-cyan-500/20 border-cyan-400 shadow-cyan-glow-sm'
          : 'bg-navy-800 border-cyan-500/25'}`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full transition-all duration-200
          ${on
            ? 'translate-x-8 bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]'
            : 'translate-x-1 bg-cyan-700'}`}
      />
      <span
        className={`absolute font-orbitron text-[9px] tracking-widest transition-opacity
          ${on ? 'left-2 text-cyan-300 opacity-100' : 'left-2 text-cyan-300 opacity-0'}`}
      >
        ON
      </span>
      <span
        className={`absolute font-orbitron text-[9px] tracking-widest transition-opacity
          ${on ? 'right-2 text-cyan-600 opacity-0' : 'right-2 text-cyan-500 opacity-100'}`}
      >
        OFF
      </span>
    </button>
  );
}

export default function DeviceControlPanel({ device, onClose }: Props) {
  const [status, setStatus] = useState<Device | null>(device);
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  const [brightness, setBrightness] = useState(50);
  const [volume, setVolume] = useState(50);
  const [flashlight, setFlashlight] = useState(false);
  const [wifi, setWifi] = useState(false);
  const [bluetooth, setBluetooth] = useState(false);
  const [hotspot, setHotspot] = useState(false);
  const [sending, setSending] = useState<Set<string>>(new Set());
  const [, forceTick] = useState(0);
  const tickRef = useRef(forceTick);

  const refresh = async () => {
    const { data } = await supabase.from('devices').select('*').eq('id', device.id).maybeSingle();
    if (data) setStatus(data as Device);
  };

  const loadCommands = async () => {
    const { data } = await supabase
      .from('device_commands')
      .select('*')
      .eq('device_id', device.id)
      .order('created_at', { ascending: false })
      .limit(20);
    setCommands((data as DeviceCommand[]) ?? []);
  };

  useEffect(() => {
    refresh();
    loadCommands();
    const ch = supabase
      .channel(`panel-${device.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices', filter: `id=eq.${device.id}` }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_commands', filter: `device_id=eq.${device.id}` }, () => loadCommands())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id]);

  // Rerender every second so PENDING commands flip to TIMED OUT on screen
  // even if no realtime event arrives.
  useEffect(() => {
    const iv = setInterval(() => tickRef.current((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, []);

  const isOnline = !!status?.last_seen_at && status.is_online && Date.now() - new Date(status.last_seen_at).getTime() < ONLINE_WINDOW_MS;

  const latestResultFor = (command: string): DeviceCommand | undefined =>
    commands.find((c) => c.command === command);

  const sendCommand = async (command: string, value?: Record<string, unknown>) => {
    setSending((prev) => {
      const next = new Set(prev);
      next.add(command);
      return next;
    });
    const { error } = await supabase
      .from('device_commands')
      .insert({ device_id: device.id, command, value: value ?? null });
    if (error) {
      setSending((prev) => {
        const next = new Set(prev);
        next.delete(command);
        return next;
      });
      return;
    }
    await loadCommands();
    setSending((prev) => {
      const next = new Set(prev);
      next.delete(command);
      return next;
    });
  };

  const handleSliderChange = (command: string, value: number) => {
    if (command === 'set-brightness') setBrightness(value);
    else setVolume(value);
  };

  const handleSliderCommit = (command: string, value: number) => {
    if (isOnline) sendCommand(command, { value });
  };

  const handleToggle = (control: ControlDef) => {
    const current = control.command === 'toggle-flashlight' ? flashlight
      : control.command === 'wifi-toggle' ? wifi
      : control.command === 'bluetooth-toggle' ? bluetooth
      : hotspot;
    const next = !current;
    if (control.command === 'toggle-flashlight') setFlashlight(next);
    else if (control.command === 'wifi-toggle') setWifi(next);
    else if (control.command === 'bluetooth-toggle') setBluetooth(next);
    else setHotspot(next);
    if (isOnline) sendCommand(control.command, { on: next });
  };

  const latestFor = (command: string) => commands.find((c) => c.command === command);
  const inFlight = (command: string) => sending.has(command);
  const hasTimedOut = (command: string) => {
    const c = latestFor(command);
    if (!c) return false;
    return c.status === 'timed_out' || (c.status === 'pending' && Date.now() - new Date(c.created_at).getTime() > RESPONSE_GRACE_MS);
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

        {!isOnline && (
          <div className="mb-4 flex items-start gap-2 text-amber-200 text-sm bg-amber-500/10 border border-amber-400/40 rounded-lg px-3 py-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Controls are disabled because the CLIENT is not reporting. The CLIENT phone must have
              the app open in CLIENT mode for commands to arrive.
            </span>
          </div>
        )}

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
          <div className="x-label mb-4">Device switches</div>
          <div className="grid grid-cols-1 gap-3">
            {CONTROLS.map((c) => {
              const on = c.command === 'toggle-flashlight' ? flashlight
                : c.command === 'wifi-toggle' ? wifi
                : c.command === 'bluetooth-toggle' ? bluetooth
                : hotspot;
              const timedOut = hasTimedOut(c.command);
              return (
                <div key={c.command} className="bg-navy-900/60 border border-cyan-500/20 rounded-lg p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-cyan-300">{c.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm text-cyan-200 font-semibold">{c.label}</div>
                      {inFlight(c.command) && (
                        <div className="text-xs text-cyan-500 flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Sending…
                        </div>
                      )}
                      {timedOut && (
                        <div className="text-xs text-amber-300 mt-0.5">
                          No response from CLIENT — change not confirmed.
                        </div>
                      )}
                    </div>
                  </div>
                  <ToggleSwitch
                    on={on}
                    disabled={!isOnline || inFlight(c.command)}
                    onChange={() => handleToggle(c)}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-5 space-y-6">
            {SLIDERS.map((s) => {
              const value = s.command === 'set-brightness' ? brightness : volume;
              const timedOut = hasTimedOut(s.command);
              return (
                <div key={s.command}>
                  <div className="flex justify-between text-sm text-cyan-300 mb-2">
                    <span className="flex items-center gap-1.5">{s.icon} {s.label}</span>
                    <span className="flex items-center gap-2">
                      {inFlight(s.command) && <Loader2 className="w-3 h-3 animate-spin text-cyan-500" />}
                      {value}%
                    </span>
                  </div>
                  <input
                    type="range" min={0} max={100} value={value}
                    onChange={(e) => handleSliderChange(s.command, Number(e.target.value))}
                    onMouseUp={() => handleSliderCommit(s.command, s.command === 'set-brightness' ? brightness : volume)}
                    onTouchEnd={() => handleSliderCommit(s.command, s.command === 'set-brightness' ? brightness : volume)}
                    onKeyUp={() => handleSliderCommit(s.command, s.command === 'set-brightness' ? brightness : volume)}
                    className="w-full"
                    disabled={!isOnline}
                  />
                  {timedOut && (
                    <div className="text-xs text-amber-300 mt-1.5">
                      No response from CLIENT — change not confirmed.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="x-panel p-4 mb-6">
          <div className="x-label mb-3">Screen sharing</div>
          <p className="text-xs text-cyan-600 mb-3">
            The CLIENT must approve each screen-sharing session. Both sides see a visible indicator
            and can stop sharing at any time.
          </p>
          <button
            onClick={() => sendCommand('start-screen-share')}
            disabled={!isOnline}
            className="x-btn w-full flex items-center justify-center gap-2"
          >
            <Monitor className="w-4 h-4" /> Request Screen Share
          </button>
          {(() => {
            const c = latestFor('start-screen-share');
            return c ? <div className="mt-2"><StatusPill cmd={c} /></div> : null;
          })()}
        </div>

        <div className="x-panel p-4 mb-6">
          <div className="x-label mb-3">Recent command results</div>
          {commands.length === 0 && <div className="text-sm text-cyan-700">No commands sent yet.</div>}
          <div className="space-y-2">
            {commands.slice(0, 8).map((c) => (
              <div key={c.id} className="flex items-start justify-between text-xs bg-navy-900/60 border border-cyan-500/15 rounded px-3 py-2">
                <div>
                  <span className="text-cyan-300 font-semibold">{c.command}</span>
                  <span className="text-cyan-700 ml-2">{new Date(c.created_at).toLocaleTimeString()}</span>
                  {c.result && <div className="text-cyan-500 mt-0.5 leading-snug">{c.result}</div>}
                </div>
                <StatusPill cmd={c} />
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
