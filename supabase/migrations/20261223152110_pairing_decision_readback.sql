/*
# PROJECT X-CORE: let the deciding CLIENT read back a pairing decision

1. Problem
When a CLIENT approved or rejected a pairing request, the UPDATE succeeded but
the row returned to the client was empty. After the decision the row's status
is no longer 'pending', and the only SELECT policies let clients see 'pending'
rows and admins see their own rows. The updated row was therefore filtered out
by row level security, the client saw "PAIRING FAILED", and no device link was
created even though the approval went through.

2. Modified Tables
- `pairing_requests`: new column `decided_by uuid` (defaults to the deciding
  user when set) recording which authenticated user approved/rejected.

3. Security changes (no access loosened)
- Replaced the "client approves or rejects" UPDATE policy. The new policy
  still requires the row to be 'pending' before the decision and now also
  requires the client to stamp `decided_by` with their own user id, so a
  client can never decide as someone else.
- Added a SELECT policy letting a user read exactly the rows they decided
  (`decided_by = auth.uid()`), so the update can return the row it claimed.
  Admins keep their own read policy; expired/used rows stay hidden from
  clients who did not decide them.
- Approval itself remains mandatory: nothing here auto-approves.

4. Notes
- Existing rows get a NULL decided_by; they are old expired/used tickets and
  remain invisible to clients, which is correct.
*/
ALTER TABLE pairing_requests ADD COLUMN IF NOT EXISTS decided_by uuid;

DROP POLICY IF EXISTS "client approves or rejects" ON pairing_requests;
CREATE POLICY "client approves or rejects"
ON pairing_requests FOR UPDATE
TO authenticated
USING (status = 'pending')
WITH CHECK (status IN ('approved','rejected') AND decided_by = auth.uid());

DROP POLICY IF EXISTS "client reads own decision" ON pairing_requests;
CREATE POLICY "client reads own decision"
ON pairing_requests FOR SELECT
TO authenticated
USING (decided_by = auth.uid());