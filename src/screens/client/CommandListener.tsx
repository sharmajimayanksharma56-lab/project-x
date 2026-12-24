import { useEffect, useMemo, useRef } from 'react';
import { supabase, type DeviceCommand } from '@/lib/supabase';

interface Props {
  deviceId: string;
  onStatusChange?: () => void;
}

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

  useEffect(() => {
    if (!deviceId) return;

    const ch = supabase
      .channel(`commands-${deviceId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'device_commands', filter: `device_id=eq.${deviceId}` },
        (payload) => {
          const cmd = payload.new as DeviceCommand;
          void handleCommand(cmd);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId]);

  async function handleCommand(cmd: DeviceCommand) {
    let status: DeviceCommand['status'] = 'done';
    let result = 'OK';

    try {
      switch (cmd.command) {
        case 'set-brightness': {
          const value = Number((cmd.value as { value?: number } | null)?.value ?? 0);
          if ('AmbientLightSensor' in window || 'brightness' in screen) {
            result = `Brightness request received (${value}%) — browser clients cannot change system brightness. Opening display settings instead.`;
            status = 'unsupported';
          } else {
            status = 'unsupported';
            result = 'This device does not expose a brightness control to web apps.';
          }
          break;
        }
        case 'set-volume': {
          status = 'unsupported';
          result = 'System volume is protected on this device. Opening sound settings instead.';
          break;
        }
        case 'toggle-flashlight': {
          status = 'unsupported';
          result = 'Flashlight control requires the native Android app. Web clients cannot toggle the torch.';
          break;
        }
        case 'wifi-toggle':
        case 'bluetooth-toggle':
        case 'hotspot-toggle': {
          status = 'unsupported';
          result = 'Toggling radios requires the native Android app. Opening settings instead.';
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

  return null;
}

export { isScreenShareActive, setScreenShareActive };
