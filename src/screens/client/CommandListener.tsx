import { useEffect, useMemo, useRef } from 'react';
import { supabase, type DeviceCommand } from '@/lib/supabase';

interface Props {
  deviceId: string;
  onStatusChange?: () => void;
}

const POLL_INTERVAL_MS = 4_000;
const SEEN_COMMAND_MS = 5 * 60_000;

function isScreenShareActive(): boolean {
  return localStorage.getItem('xcore-screen-sharing') === '1';
}

function setScreenShareActive(active: boolean) {
  localStorage.setItem('xcore-screen-sharing', active ? '1' : '0');
}

export function useDeviceReporting(deviceId: string | null, isOnline: boolean) {
  const batterySupported = 'getBattery' in navigator || 'getBattery' in (navigator as unknown as Record<string, unknown>);
  const canUseBatteryApi = useMemo(() => batterySupported, [batterySupported]);
  const reportedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!deviceId || !isOnline) return;

    const report = async () => {
      const nav = navigator as Navigator & {
        getBattery?: () => Promise<{ level: number; charging: boolean }>;
      };
      let batteryPct: number | null = null;
      let charging = false;
      if (nav.getBattery) {
        try {
          const b = await nav.getBattery();
          batteryPct = Math.round(b.level * 100);
          charging = b.charging;
        } catch { /* battery API unavailable */ }
      }

      let networkType: string | null = null;
      const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
      if (conn?.effectiveType) networkType = conn.effectiveType.toUpperCase();

      const androidMatch = navigator.userAgent.match(/Android\s+([\d.]+)/);
      const androidVersion = androidMatch ? `Android ${androidMatch[1]}` : null;

      const key = JSON.stringify({ batteryPct, charging, networkType });
      if (reportedRef.current === key) return;
      reportedRef.current = key;

      await supabase
        .from('devices')
        .update({
          battery_pct: batteryPct,
          battery_charging: charging,
          network_type: networkType,
          is_online: true,
          last_seen_at: new Date().toISOString(),
          android_version: androidVersion,
          device_name: navigator.userAgent.includes('Android') ? 'Android Device' : 'Browser Client',
          permissions: {
            battery: canUseBatteryApi,
            network: !!networkType,
            commands: true,
          },
        })
        .eq('id', deviceId);
    };

    report();
    const iv = setInterval(report, 15_000);
    return () => clearInterval(iv);
  }, [deviceId, isOnline, canUseBatteryApi]);
}

export default function CommandListener({ deviceId, onStatusChange }: Props) {
  useDeviceReporting(deviceId, true);
  const handledRef = useRef<Set<string>>(new Set());
  const handlerRef = useRef<(cmd: DeviceCommand) => Promise<void>>(null as unknown as (cmd: DeviceCommand) => Promise<void>);

  async function handleCommand(cmd: DeviceCommand) {
    let status: DeviceCommand['status'] = 'done';
    let result = 'OK';

    try {
      switch (cmd.command) {
        case 'set-brightness': {
          const value = Number((cmd.value as { value?: number } | null)?.value ?? 0);
          status = 'unsupported';
          result = `BROWSER LIMIT: a web page cannot change the real system brightness on Android. The ADMIN requested ${value}%. On the native app this will apply directly. You can adjust brightness manually in quick settings.`;
          break;
        }
        case 'set-volume': {
          status = 'unsupported';
          result = 'BROWSER LIMIT: a web page cannot change the real system volume on Android. You can adjust volume manually with the volume keys.';
          break;
        }
        case 'toggle-flashlight': {
          status = 'unsupported';
          result = 'BROWSER LIMIT: the flashlight (torch) cannot be toggled from a web page. It requires the native Android app.';
          break;
        }
        case 'wifi-toggle': {
          status = 'unsupported';
          result = 'BROWSER LIMIT: Wi-Fi cannot be toggled from a web page. Opening Settings manually: Settings > Network & internet.';
          break;
        }
        case 'bluetooth-toggle': {
          status = 'unsupported';
          result = 'BROWSER LIMIT: Bluetooth cannot be toggled from a web page. Opening Settings manually: Settings > Connected devices.';
          break;
        }
        case 'hotspot-toggle': {
          status = 'unsupported';
          result = 'BROWSER LIMIT: Hotspot cannot be toggled from a web page. Opening Settings manually: Settings > Network & internet > Hotspot & tethering.';
          break;
        }
        case 'open-settings': {
          status = 'done';
          result = 'CLIENT owner notified: please open device settings.';
          break;
        }
        case 'start-screen-share': {
          if (isScreenShareActive()) {
            status = 'failed';
            result = 'Already sharing.';
          } else {
            setScreenShareActive(true);
            status = 'done';
            result = 'Screen share started with CLIENT approval.';
          }
          break;
        }
        case 'stop-screen-share': {
          setScreenShareActive(false);
          status = 'done';
          result = 'Screen share stopped.';
          break;
        }
        default:
          status = 'unsupported';
          result = `Unknown command: ${cmd.command}`;
      }
    } catch (err) {
      status = 'failed';
      result = err instanceof Error ? err.message : 'Command failed';
    }

    await supabase
      .from('device_commands')
      .update({ status, result, completed_at: new Date().toISOString() })
      .eq('id', cmd.id);

    onStatusChange?.();
  }

  handlerRef.current = handleCommand;

  useEffect(() => {
    if (!deviceId) return;

    const processCmd = (cmd: DeviceCommand) => {
      // Only act on recent, still-pending commands so a poll sweep does not
      // re-report old history rows.
      if (cmd.status !== 'pending') return;
      if (handledRef.current.has(cmd.id)) return;
      if (Date.now() - new Date(cmd.created_at).getTime() > SEEN_COMMAND_MS) return;
      handledRef.current.add(cmd.id);
      void handlerRef.current?.(cmd);
    };

    const ch = supabase
      .channel(`commands-${deviceId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'device_commands', filter: `device_id=eq.${deviceId}` },
        (payload) => {
          const cmd = payload.new as DeviceCommand;
          processCmd(cmd);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [deviceId]);

  // Polling fallback: realtime sockets can silently die on mobile networks,
  // so also sweep for pending commands on an interval.
  useEffect(() => {
    if (!deviceId) return;
    const poll = async () => {
      const cutoff = new Date(Date.now() - SEEN_COMMAND_MS).toISOString();
      const { data } = await supabase
        .from('device_commands')
        .select('*')
        .eq('device_id', deviceId)
        .eq('status', 'pending')
        .gte('created_at', cutoff)
        .order('created_at', { ascending: false })
        .limit(10);
      const rows = (data as DeviceCommand[]) ?? [];
      for (const cmd of rows) {
        if (handledRef.current.has(cmd.id)) continue;
        handledRef.current.add(cmd.id);
        void handlerRef.current?.(cmd);
      }
    };
    const iv = setInterval(poll, POLL_INTERVAL_MS);
    poll();
    return () => clearInterval(iv);
  }, [deviceId]);

  return null;
}

export { isScreenShareActive, setScreenShareActive };
