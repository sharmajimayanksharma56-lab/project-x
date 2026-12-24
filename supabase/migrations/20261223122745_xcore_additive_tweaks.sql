/*
# PROJECT X-CORE: additive tweaks (retry with correct constraint name)

1. Modified Tables
- `devices`: add `admin_name` so the CLIENT can see who sent the pairing request.
- `connection_events`: keep history after a device is unpaired by switching the
  foreign key from CASCADE to SET NULL. Rows stay as an audit trail.
2. Security
- No policy changes; grants already exist.
*/
ALTER TABLE devices ADD COLUMN IF NOT EXISTS admin_name text;

ALTER TABLE connection_events DROP CONSTRAINT connection_events_device_id_fkey;
ALTER TABLE connection_events ADD CONSTRAINT connection_events_device_id_fkey
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL;