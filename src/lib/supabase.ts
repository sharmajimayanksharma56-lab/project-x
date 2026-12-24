import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Created with placeholder strings when env vars are missing so that importing
// this module never throws and the app can render a readable error screen.
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://not-configured.invalid',
  supabaseAnonKey || 'not-configured'
);

export interface Profile {
  id: string;
  user_id: string;
  role: 'admin' | 'client';
  display_name: string;
  created_at: string;
}

export interface PairingRequest {
  id: string;
  admin_user_id: string;
  admin_name: string;
  code: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled';
  created_at: string;
  expires_at: string;
}

export interface Device {
  id: string;
  admin_user_id: string;
  client_user_id: string;
  device_name: string;
  android_version: string | null;
  battery_pct: number | null;
  battery_charging: boolean;
  network_type: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  permissions: Record<string, boolean>;
  admin_name: string | null;
  created_at: string;
}

export type CommandStatus = 'pending' | 'done' | 'failed' | 'unsupported' | 'timed_out';

export interface DeviceCommand {
  id: string;
  device_id: string;
  command: string;
  value: Record<string, unknown> | null;
  status: CommandStatus;
  result: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ConnectionEvent {
  id: string;
  device_id: string | null;
  actor: string;
  event: string;
  detail: string | null;
  created_at: string;
}

export async function ensureProfile(role: 'admin' | 'client', displayName: string): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing) {
    if (existing.role !== role || existing.display_name !== displayName) {
      const { data: updated, error } = await supabase
        .from('profiles')
        .update({ role, display_name: displayName })
        .eq('user_id', user.id)
        .select()
        .single();
      if (error) throw error;
      return updated as Profile;
    }
    return existing as Profile;
  }

  const { data: created, error } = await supabase
    .from('profiles')
    .insert({ role, display_name: displayName })
    .select()
    .single();
  if (error) throw error;
  return created as Profile;
}

export function generatePairingCode(): string {
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 10).toString()).join('');
}
