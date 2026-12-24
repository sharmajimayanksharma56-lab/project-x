/*
# PROJECT X-CORE: make command delivery real, and honest about timeouts

1. Problem
The ADMIN could send commands, but the CLIENT phone never received them.
Supabase only broadcasts realtime events for tables that are members of the
`supabase_realtime` publication — and none of this project's tables were.
So the CLIENT's realtime subscription stayed silent forever, and the CLIENT
had no polling fallback either. Brightness/volume changes therefore never
took effect, even after 10-15 minutes. Separately, a command the CLIENT
never acknowledged sat as "pending" forever with no timeout, so the ADMIN
could not tell "waiting" from "broken".

2. Changes (no tables added or removed, no columns removed)
- Add `devices`, `device_commands` and `pairing_requests` to the
  `supabase_realtime` publication so INSERT/UPDATE/DELETE events actually
  reach both phones. Row level security on every table is unchanged, so
  realtime still only delivers rows each signed-in owner may read.
- Add a new command status value `timed_out`, used when the CLIENT never
  responded. The status check constraint is replaced accordingly.
- Add an index on `device_commands(device_id, created_at DESC)` so the
  control panel's recent-commands query and the client listener stay fast.

3. Security
- Publication membership does not bypass row level security: realtime
  applies the same SELECT policies as the Data API, so rows remain visible
  only to the two linked device owners.
- Grants are unchanged.

4. Notes
- `timed_out` is set by the ADMIN-side app after a grace period when a
  command was never acknowledged by the CLIENT. It is never faked as
  success — the control panel shows it as TIMED OUT.
*/
ALTER PUBLICATION supabase_realtime ADD TABLE public.devices;
ALTER PUBLICATION supabase_realtime ADD TABLE public.device_commands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pairing_requests;

ALTER TABLE device_commands DROP CONSTRAINT device_commands_status_check;
ALTER TABLE device_commands ADD CONSTRAINT device_commands_status_check
  CHECK (status IN ('pending', 'done', 'failed', 'unsupported', 'timed_out'));

CREATE INDEX IF NOT EXISTS device_commands_device_created_idx
  ON device_commands (device_id, created_at DESC);
