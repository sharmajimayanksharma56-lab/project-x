/*
# PROJECT X-CORE: tables, RLS, and grants

1. Purpose
A consent-based two-device management app. An ADMIN device links to a CLIENT
device through a short-lived pairing request that the CLIENT owner must
explicitly approve. The CLIENT always sees the connection and can revoke it.

2. New Tables
- `profiles`: one row per signed-in user. Stores the chosen role
  (admin | client) and a display name.
- `pairing_requests`: short-lived pairing tickets created by an ADMIN.
  Contains a 6-digit fallback code, an expiry time, and a status
  (pending | approved | rejected | expired | cancelled). Never stores secrets.
- `devices`: a linked CLIENT device. `admin_user_id` is the ADMIN owner,
  `client_user_id` is the approving CLIENT owner, and `device_name` plus
  `last_seen_at` hold real data reported by the CLIENT.
- `device_commands`: control actions sent by the ADMIN (set-brightness,
  set-volume, toggle-flashlight, open-settings, start-screen-share,
  stop-screen-share) with a status (pending | done | failed | unsupported)
  and the result the CLIENT reports back.
- `connection_events`: audit trail of pairing, approval, revocation,
  disconnection, and command activity.

3. Security
- RLS enabled on every table.
- Policies are scoped `TO authenticated` and use `auth.uid()`.
- Pairing requests: any authenticated user (the CLIENT) may read a pending
  request by code to review it, and may approve or reject it. Only the
  ADMIN creator may read their own requests, cancel them, or refresh them.
- Devices: visible to the ADMIN owner and the CLIENT owner only. Only the
  CLIENT can insert/update its own device rows or delete (unpair) them;
  only the ADMIN can delete (unpair) from their side.
- Commands: visible to both owners; insertable only by the ADMIN on a
  linked device; updatable only by the CLIENT (which reports results);
  deletable by either owner as part of unpairing.
- Events: visible to both owners, insertable by either, deletable by either.
- All grants are given to `authenticated` only in the same migration.

4. Notes
- Pairing expiry is enforced by the app (checks expires_at) and requests are
  single-use (status must be pending to be approved).
- A helper unique index makes the pairing code lookup fast.
*/
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'client')),
  display_name text NOT NULL DEFAULT 'Device Owner',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pairing_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  admin_name text NOT NULL DEFAULT 'ADMIN',
  code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE IF NOT EXISTS devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  device_name text NOT NULL DEFAULT 'Unknown Device',
  android_version text,
  battery_pct integer,
  battery_charging boolean NOT NULL DEFAULT false,
  network_type text,
  is_online boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  command text NOT NULL,
  value jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed','unsupported')),
  result text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS connection_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid REFERENCES devices(id) ON DELETE CASCADE,
  actor text NOT NULL,
  event text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE pairing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE connection_events ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "read own profile" ON profiles;
CREATE POLICY "read own profile" ON profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert own profile" ON profiles;
CREATE POLICY "insert own profile" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update own profile" ON profiles;
CREATE POLICY "update own profile" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- pairing_requests
DROP POLICY IF EXISTS "admin reads own requests" ON pairing_requests;
CREATE POLICY "admin reads own requests" ON pairing_requests FOR SELECT TO authenticated USING (auth.uid() = admin_user_id);
DROP POLICY IF EXISTS "client reads pending request by code" ON pairing_requests;
CREATE POLICY "client reads pending request by code" ON pairing_requests FOR SELECT TO authenticated USING (status = 'pending');
DROP POLICY IF EXISTS "admin creates requests" ON pairing_requests;
CREATE POLICY "admin creates requests" ON pairing_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = admin_user_id);
DROP POLICY IF EXISTS "client approves or rejects" ON pairing_requests;
CREATE POLICY "client approves or rejects" ON pairing_requests FOR UPDATE TO authenticated USING (status = 'pending') WITH CHECK (status IN ('approved','rejected'));
DROP POLICY IF EXISTS "admin cancels or refreshes" ON pairing_requests;
CREATE POLICY "admin cancels or refreshes" ON pairing_requests FOR UPDATE TO authenticated USING (auth.uid() = admin_user_id) WITH CHECK (auth.uid() = admin_user_id);
DROP POLICY IF EXISTS "admin deletes own requests" ON pairing_requests;
CREATE POLICY "admin deletes own requests" ON pairing_requests FOR DELETE TO authenticated USING (auth.uid() = admin_user_id);

-- devices
DROP POLICY IF EXISTS "owners read device" ON devices;
CREATE POLICY "owners read device" ON devices FOR SELECT TO authenticated USING (auth.uid() = admin_user_id OR auth.uid() = client_user_id);
DROP POLICY IF EXISTS "client registers device" ON devices;
CREATE POLICY "client registers device" ON devices FOR INSERT TO authenticated WITH CHECK (auth.uid() = client_user_id);
DROP POLICY IF EXISTS "client updates own device" ON devices;
CREATE POLICY "client updates own device" ON devices FOR UPDATE TO authenticated USING (auth.uid() = client_user_id) WITH CHECK (auth.uid() = client_user_id);
DROP POLICY IF EXISTS "either owner unpairs" ON devices;
CREATE POLICY "either owner unpairs" ON devices FOR DELETE TO authenticated USING (auth.uid() = admin_user_id OR auth.uid() = client_user_id);

-- device_commands
DROP POLICY IF EXISTS "owners read commands" ON device_commands;
CREATE POLICY "owners read commands" ON device_commands FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND (d.admin_user_id = auth.uid() OR d.client_user_id = auth.uid())));
DROP POLICY IF EXISTS "admin sends commands" ON device_commands;
CREATE POLICY "admin sends commands" ON device_commands FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND d.admin_user_id = auth.uid()));
DROP POLICY IF EXISTS "client reports command result" ON device_commands;
CREATE POLICY "client reports command result" ON device_commands FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND d.client_user_id = auth.uid())) WITH CHECK (status IN ('done','failed','unsupported'));
DROP POLICY IF EXISTS "owners clear commands" ON device_commands;
CREATE POLICY "owners clear commands" ON device_commands FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND (d.admin_user_id = auth.uid() OR d.client_user_id = auth.uid())));

-- connection_events
DROP POLICY IF EXISTS "owners read events" ON connection_events;
CREATE POLICY "owners read events" ON connection_events FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND (d.admin_user_id = auth.uid() OR d.client_user_id = auth.uid())));
DROP POLICY IF EXISTS "owners insert events" ON connection_events;
CREATE POLICY "owners insert events" ON connection_events FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND (d.admin_user_id = auth.uid() OR d.client_user_id = auth.uid())));
DROP POLICY IF EXISTS "owners delete events" ON connection_events;
CREATE POLICY "owners delete events" ON connection_events FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM devices d WHERE d.id = device_id AND (d.admin_user_id = auth.uid() OR d.client_user_id = auth.uid())));

GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON pairing_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON devices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON device_commands TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON connection_events TO authenticated;