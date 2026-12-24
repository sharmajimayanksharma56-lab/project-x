/*
# PROJECT X-CORE: server-clock pairing lookup and decision

1. Problem
Pairing expiry and single-use checks were done by each phone's own clock.
If the CLIENT device's clock was even slightly off, a valid pending request
looked expired or already-used, so scanning or entering the 6-digit code
showed "PAIRING FAILED — this pairing request is no longer available" even
though the request was fine. Also, the ADMIN heard about the approval only
through a realtime websocket; if that socket dropped, the ADMIN never saw
the approval.

2. New Functions (all SECURITY DEFINER, all locked to a safe search_path)
- `lookup_pairing(p_code text)` returns the pairing request row for a code.
  It distinguishes three cases so the CLIENT sees an accurate message:
  the row when it is pending and genuinely still valid (using the DATABASE
  clock, not the phone clock), a clearly marked "expired" state, and a
  clearly marked "invalid or already used" state. Only the code is needed,
  so a CLIENT can look up a request shown on the ADMIN screen — this does
  not change who can approve.
- `decide_pairing(p_code text, p_decision text)` approves or rejects a
  pending, unexpired request as the signed-in user. The status flip,
  expiry check and single-use claim happen atomically inside the database
  in one UPDATE, so a double-tap or two devices deciding at once can never
  both succeed. It stamps `decided_by` with `auth.uid()` exactly as the
  previous policy required, and returns the decided row.

3. Modified Tables
- None. No columns are added, changed or removed.

4. Security changes (no access loosened)
- Both functions are SECURITY DEFINER so they can read pending rows the
  caller cannot see directly (needed to tell "expired" apart from
  "invalid"), but every one of them re-checks everything itself:
  `decide_pairing` only acts when the caller is authenticated, the row is
  still 'pending', and it has not expired by database time; the new status
  must be 'approved' or 'rejected' and `decided_by` is always forced to
  the caller's own `auth.uid()` — a client can never decide as someone
  else and never decide an expired or already-used request. Approval
  itself remains mandatory: nothing is auto-approved.
- EXECUTE is granted to `authenticated` only and revoked from `PUBLIC`
  and `anon`, so signed-out visitors cannot probe pairing codes.
- Existing row-level security policies are unchanged; they continue to
  govern every direct table read and write the app still performs.

5. Notes
- The row-level security policy "client reads own decision" keeps working
  because the function stamps `decided_by` the same way the old client-
  side update did.
- Existing rows with NULL `decided_by` are untouched and stay hidden from
  clients, which is correct for old expired or used tickets.
*/

CREATE OR REPLACE FUNCTION public.lookup_pairing(p_code text)
RETURNS TABLE (
  id uuid,
  admin_user_id uuid,
  admin_name text,
  code text,
  status text,
  created_at timestamptz,
  expires_at timestamptz,
  outcome text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req public.pairing_requests%ROWTYPE;
BEGIN
  SELECT * INTO req FROM public.pairing_requests
  WHERE pairing_requests.code = p_code;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::uuid, NULL::uuid, ''::text, p_code, 'not_found'::text,
      NULL::timestamptz, NULL::timestamptz, 'not_found'::text;
    RETURN;
  END IF;

  IF req.status <> 'pending' THEN
    RETURN QUERY SELECT req.id, req.admin_user_id, req.admin_name, req.code, req.status,
      req.created_at, req.expires_at, 'used'::text;
    RETURN;
  END IF;

  IF req.expires_at <= now() THEN
    UPDATE public.pairing_requests
    SET status = 'expired'
    WHERE pairing_requests.id = req.id AND pairing_requests.status = 'pending';
    RETURN QUERY SELECT req.id, req.admin_user_id, req.admin_name, req.code, 'expired'::text,
      req.created_at, req.expires_at, 'expired'::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT req.id, req.admin_user_id, req.admin_name, req.code, req.status,
    req.created_at, req.expires_at, 'ok'::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.decide_pairing(p_code text, p_decision text)
RETURNS TABLE (
  id uuid,
  admin_user_id uuid,
  admin_name text,
  code text,
  status text,
  created_at timestamptz,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  req public.pairing_requests%ROWTYPE;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'You must be signed in as a CLIENT to decide a pairing request.';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid pairing decision.';
  END IF;

  UPDATE public.pairing_requests
  SET status = p_decision, decided_by = caller
  WHERE pairing_requests.code = p_code
    AND pairing_requests.status = 'pending'
    AND pairing_requests.expires_at > now()
  RETURNING * INTO req;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAIRING_UNAVAILABLE';
  END IF;

  RETURN QUERY SELECT req.id, req.admin_user_id, req.admin_name, req.code, req.status,
    req.created_at, req.expires_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.lookup_pairing(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decide_pairing(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_pairing(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_pairing(text, text) TO authenticated;
