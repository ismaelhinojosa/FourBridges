-- Four Bridges: durable production booking foundation. Install only in a dedicated
-- Supabase project approved by Four Bridges. Does not enable public reservations.
BEGIN;
CREATE SCHEMA IF NOT EXISTS fb_booking;
REVOKE ALL ON SCHEMA fb_booking FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA fb_booking TO service_role;

CREATE TABLE IF NOT EXISTS fb_booking.reservations (
  id uuid PRIMARY KEY,
  start_ms bigint NOT NULL,
  mode text NOT NULL CHECK (mode IN ('video','phone')),
  state text NOT NULL CHECK (state IN ('pending','approved','confirmed','rejected','expired')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  phone text NOT NULL DEFAULT '' CHECK (length(phone)<=32),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 150),
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 3000),
  language text NOT NULL CHECK (language IN ('es','en','pt')),
  ip_hash text NOT NULL CHECK (ip_hash ~ '^[0-9a-f]{64}$'),
  created_ms bigint NOT NULL,
  updated_ms bigint NOT NULL,
  expires_ms bigint NOT NULL,
  payment_verified_ms bigint,
  calendar_id text,
  event_id text,
  meet_url text,
  attempted boolean NOT NULL DEFAULT false,
  confirmation_lease uuid,
  confirmation_lease_until bigint NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS fb_booking_active_slot
  ON fb_booking.reservations(start_ms) WHERE state IN ('pending','approved','confirmed');
CREATE INDEX IF NOT EXISTS fb_booking_rate_email ON fb_booking.reservations(email,created_ms);
CREATE INDEX IF NOT EXISTS fb_booking_rate_ip ON fb_booking.reservations(ip_hash,created_ms);

CREATE TABLE IF NOT EXISTS fb_booking.outbox (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES fb_booking.reservations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('receipt','review','payment','payment_review','rejected','expired','confirmation','reminder')),
  due_ms bigint NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','sending','sent','uncertain','skipped')),
  lease uuid,
  lease_until bigint NOT NULL DEFAULT 0,
  sent_ms bigint,
  UNIQUE (reservation_id,kind)
);
CREATE INDEX IF NOT EXISTS fb_booking_due ON fb_booking.outbox(state,due_ms);
ALTER TABLE fb_booking.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_booking.outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fb_booking FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON fb_booking.reservations, fb_booking.outbox TO service_role;

-- This RPC is exclusively for the trusted server. The public website must only
-- return the minimum fields required for the visitor. No direct browser invocation.
CREATE OR REPLACE FUNCTION public.fb_booking_v1(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  op text := p->>'op';
  n bigint := floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  rid uuid;
  slot bigint;
  hold_minutes integer;
  local_slot timestamp;
  local_now timestamp := timezone('Europe/Madrid', clock_timestamp());
  r fb_booking.reservations%ROWTYPE;
  job fb_booking.outbox%ROWTYPE;
  lease_id uuid;
  result jsonb;
  key_email text;
  key_ip text;
  changed integer;
BEGIN
  IF op='health' THEN RETURN jsonb_build_object('ok',true,'schema',1); END IF;

  -- Holds are configurable business policy. Never expire a verified payment or
  -- a reservation with an ambiguous external calendar write.
  IF op IN ('busy','reserve','inspect','approve','reject','begin_confirmation','claim_mail','expire') THEN
    WITH expired AS (
      UPDATE fb_booking.reservations SET state='expired', updated_ms=n
      WHERE state IN ('pending','approved') AND expires_ms<=n
        AND payment_verified_ms IS NULL AND NOT attempted
      RETURNING id
    )
    INSERT INTO fb_booking.outbox(reservation_id,kind,due_ms)
      SELECT id,'expired',n FROM expired ON CONFLICT(reservation_id,kind) DO NOTHING;
  END IF;
  IF op='expire' THEN RETURN jsonb_build_object('ok',true); END IF;
  IF op='busy' THEN
    RETURN jsonb_build_object('ok',true,'busy',(
      SELECT coalesce(jsonb_agg(start_ms ORDER BY start_ms),'[]'::jsonb)
      FROM fb_booking.reservations
      WHERE state IN ('pending','approved','confirmed')
        AND start_ms>=n AND start_ms<=n+33*86400000::bigint
    ));
  END IF;

  IF op='reserve' THEN
    rid := (p->>'id')::uuid;
    slot := (p->>'time')::bigint;
    hold_minutes := (p->>'holdMinutes')::integer;
    key_email := lower(trim(p->>'email'));
    key_ip := p->>'ipHash';
    local_slot := timezone('Europe/Madrid',to_timestamp(slot/1000.0));
    IF rid IS NULL OR slot IS NULL OR hold_minutes IS NULL OR hold_minutes NOT BETWEEN 60 AND 10080
      OR slot%3600000<>0 OR slot<n+3600000 OR slot>n+33*86400000::bigint
      OR extract(isodow FROM local_slot)>5 OR extract(hour FROM local_slot) NOT BETWEEN 13 AND 19
      OR local_slot::date>(local_now+interval '1 month')::date
      OR coalesce(p->>'mode','') NOT IN ('video','phone')
      OR coalesce(p->>'language','') NOT IN ('es','en','pt')
      OR length(coalesce(key_email,'')) NOT BETWEEN 3 AND 254
      OR key_email !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$'
      OR coalesce(key_ip,'') !~ '^[0-9a-f]{64}$'
      OR length(trim(coalesce(p->>'name',''))) NOT BETWEEN 1 AND 100
      OR length(trim(coalesce(p->>'subject',''))) NOT BETWEEN 1 AND 150
      OR length(trim(coalesce(p->>'message',''))) NOT BETWEEN 1 AND 3000
      OR length(coalesce(p->>'phone',''))>32
      OR (p->>'mode'='phone' AND length(trim(coalesce(p->>'phone','')))=0)
      THEN RETURN jsonb_build_object('ok',false,'code','invalid'); END IF;
    -- Serialize rate checks for this IP and email (always lock in the same order).
    PERFORM pg_advisory_xact_lock(hashtextextended('fb-mail:'||key_email,0));
    PERFORM pg_advisory_xact_lock(hashtextextended('fb-ip:'||key_ip,0));
    SELECT * INTO r FROM fb_booking.reservations WHERE id=rid;
    IF FOUND THEN
      IF r.email=key_email AND r.ip_hash=key_ip AND r.start_ms=slot AND r.mode=p->>'mode'
        THEN RETURN jsonb_build_object('ok',true,'id',r.id,'state',r.state); END IF;
      RETURN jsonb_build_object('ok',false,'code','conflict');
    END IF;
    IF (SELECT count(*) FROM fb_booking.reservations WHERE email=key_email AND created_ms>n-86400000)>=3
      OR (SELECT count(*) FROM fb_booking.reservations WHERE ip_hash=key_ip AND created_ms>n-86400000)>=6
      THEN RETURN jsonb_build_object('ok',false,'code','rate_limit'); END IF;
    INSERT INTO fb_booking.reservations(id,start_ms,mode,state,name,email,phone,subject,message,language,ip_hash,created_ms,updated_ms,expires_ms)
    VALUES(rid,slot,p->>'mode','pending',trim(p->>'name'),key_email,trim(coalesce(p->>'phone','')),
      trim(p->>'subject'),trim(p->>'message'),p->>'language',key_ip,n,n,least(slot,n+hold_minutes*60000::bigint))
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','conflict'); END IF;
    INSERT INTO fb_booking.outbox(reservation_id,kind,due_ms) VALUES(rid,'receipt',n),(rid,'review',n);
    RETURN jsonb_build_object('ok',true,'id',rid,'state','pending');
  END IF;

  IF op='claim_mail' THEN
    -- A crashed or timed-out sender is ambiguous: do not auto-resend.
    UPDATE fb_booking.outbox SET state='uncertain',lease=NULL,lease_until=0
      WHERE state='sending' AND lease_until<=n;
    -- Discard stale mail after a later transition or after the appointment starts.
    UPDATE fb_booking.outbox j SET state='skipped'
      FROM fb_booking.reservations b
      WHERE j.reservation_id=b.id AND j.state='queued' AND (
        (j.kind IN ('receipt','review') AND (b.state<>'pending' OR b.start_ms<=n))
        OR (j.kind='payment' AND (b.state<>'approved' OR b.payment_verified_ms IS NOT NULL OR b.start_ms<=n))
        OR (j.kind='payment_review' AND b.state<>'approved')
        OR (j.kind IN ('confirmation','reminder') AND (b.state<>'confirmed' OR b.start_ms<=n))
        OR (j.kind='rejected' AND b.state<>'rejected')
        OR (j.kind='expired' AND b.state<>'expired')
      );
    SELECT j.* INTO job FROM fb_booking.outbox j
      WHERE j.state='queued' AND j.due_ms<=n
      ORDER BY CASE WHEN j.kind='reminder' THEN 0 WHEN j.kind='receipt' THEN 1 ELSE 2 END,j.due_ms,j.id
      LIMIT 1 FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',true,'job',NULL); END IF;
    lease_id := pg_catalog.gen_random_uuid();
    UPDATE fb_booking.outbox SET state='sending',lease=lease_id,lease_until=n+180000 WHERE id=job.id;
    SELECT * INTO r FROM fb_booking.reservations WHERE id=job.reservation_id;
    RETURN jsonb_build_object('ok',true,'job',to_jsonb(job)||jsonb_build_object('lease',lease_id),'reservation',to_jsonb(r)-'ip_hash');
  END IF;
  IF op='finish_mail' THEN
    IF coalesce(p->>'outcome','') NOT IN ('sent','uncertain','retry_safe') THEN RETURN jsonb_build_object('ok',false,'code','invalid'); END IF;
    UPDATE fb_booking.outbox SET
      state=CASE p->>'outcome' WHEN 'sent' THEN 'sent' WHEN 'retry_safe' THEN 'queued' ELSE 'uncertain' END,
      due_ms=CASE WHEN p->>'outcome'='retry_safe' THEN n+300000 ELSE due_ms END,
      sent_ms=CASE WHEN p->>'outcome'='sent' THEN n ELSE NULL END,lease=NULL,lease_until=0
      WHERE id=(p->>'id')::uuid AND state='sending' AND lease=(p->>'lease')::uuid;
    RETURN jsonb_build_object('ok',FOUND);
  END IF;

  IF op='purge' THEN
    -- Julia must approve a retention period before activation. Never silently
    -- remove unresolved external writes or ambiguous deliveries.
    hold_minutes := (p->>'retentionDays')::integer;
    IF hold_minutes IS NULL OR hold_minutes NOT BETWEEN 30 AND 3650 THEN RETURN jsonb_build_object('ok',false,'code','invalid'); END IF;
    DELETE FROM fb_booking.reservations b
      WHERE b.state IN ('confirmed','rejected','expired') AND b.start_ms<n-hold_minutes*86400000::bigint
      AND NOT EXISTS(SELECT 1 FROM fb_booking.outbox j WHERE j.reservation_id=b.id AND j.state IN ('queued','sending','uncertain'));
    GET DIAGNOSTICS changed=ROW_COUNT;
    RETURN jsonb_build_object('ok',true,'deleted',changed);
  END IF;

  rid := (p->>'id')::uuid;
  SELECT * INTO r FROM fb_booking.reservations WHERE id=rid FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','not_found'); END IF;
  IF op='inspect' THEN RETURN jsonb_build_object('ok',true,'reservation',to_jsonb(r)-'ip_hash'); END IF;

  IF op='approve' THEN
    hold_minutes := (p->>'holdMinutes')::integer;
    IF r.state<>'pending' OR r.expires_ms<=n OR r.start_ms<=n OR hold_minutes IS NULL OR hold_minutes NOT BETWEEN 60 AND 10080
      THEN RETURN jsonb_build_object('ok',false,'code','conflict'); END IF;
    UPDATE fb_booking.reservations SET state='approved',updated_ms=n,expires_ms=least(start_ms,n+hold_minutes*60000::bigint) WHERE id=rid;
    INSERT INTO fb_booking.outbox(reservation_id,kind,due_ms) VALUES(rid,'payment',n),(rid,'payment_review',n);
    RETURN jsonb_build_object('ok',true,'state','approved');
  END IF;
  IF op='reject' THEN
    IF r.state NOT IN ('pending','approved') OR r.payment_verified_ms IS NOT NULL OR r.attempted
      THEN RETURN jsonb_build_object('ok',false,'code','conflict'); END IF;
    UPDATE fb_booking.reservations SET state='rejected',updated_ms=n WHERE id=rid;
    INSERT INTO fb_booking.outbox(reservation_id,kind,due_ms) VALUES(rid,'rejected',n);
    RETURN jsonb_build_object('ok',true,'state','rejected');
  END IF;
  IF op='begin_confirmation' THEN
    IF r.state='confirmed' THEN RETURN jsonb_build_object('ok',true,'done',true,'reservation',to_jsonb(r)-'ip_hash'); END IF;
    IF r.state<>'approved' OR r.confirmation_lease_until>n
      OR (r.payment_verified_ms IS NULL AND (r.expires_ms<=n OR r.start_ms<=n))
      OR length(coalesce(p->>'calendarId','')) NOT BETWEEN 3 AND 254
      OR (r.calendar_id IS NOT NULL AND r.calendar_id<>p->>'calendarId')
      THEN RETURN jsonb_build_object('ok',false,'code','conflict'); END IF;
    -- Operator must have checked the actual bank transfer before this action.
    lease_id:=pg_catalog.gen_random_uuid();
    UPDATE fb_booking.reservations SET payment_verified_ms=coalesce(payment_verified_ms,n),calendar_id=p->>'calendarId',
      event_id='fb'||replace(rid::text,'-',''),confirmation_lease=lease_id,confirmation_lease_until=n+180000,updated_ms=n
      WHERE id=rid RETURNING * INTO r;
    RETURN jsonb_build_object('ok',true,'done',false,'lease',lease_id,'reservation',to_jsonb(r)-'ip_hash');
  END IF;
  IF op IN ('mark_attempted','release_confirmation','finish_confirmation') THEN
    IF r.state<>'approved' OR r.confirmation_lease IS DISTINCT FROM (p->>'lease')::uuid OR r.confirmation_lease IS NULL
      THEN RETURN jsonb_build_object('ok',false,'code','conflict'); END IF;
    IF op='mark_attempted' THEN
      UPDATE fb_booking.reservations SET attempted=true WHERE id=rid;
      RETURN jsonb_build_object('ok',true);
    END IF;
    IF op='release_confirmation' THEN
      UPDATE fb_booking.reservations SET confirmation_lease=NULL,confirmation_lease_until=0 WHERE id=rid;
      RETURN jsonb_build_object('ok',true);
    END IF;
    IF NOT r.attempted OR (r.mode='video' AND coalesce(p->>'meetUrl','') !~ '^https://meet\.google\.com/[a-z0-9-]+$')
      OR (r.mode='phone' AND coalesce(p->>'meetUrl','')<>'')
      THEN RETURN jsonb_build_object('ok',false,'code','invalid'); END IF;
    UPDATE fb_booking.reservations SET state='confirmed',meet_url=nullif(p->>'meetUrl',''),updated_ms=n,
      confirmation_lease=NULL,confirmation_lease_until=0 WHERE id=rid;
    INSERT INTO fb_booking.outbox(reservation_id,kind,due_ms) VALUES(rid,'confirmation',n),(rid,'reminder',r.start_ms-3600000)
      ON CONFLICT(reservation_id,kind) DO NOTHING;
    RETURN jsonb_build_object('ok',true,'state','confirmed');
  END IF;
  RETURN jsonb_build_object('ok',false,'code','invalid');
END;
$$;
REVOKE ALL ON FUNCTION public.fb_booking_v1(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fb_booking_v1(jsonb) TO service_role;
COMMIT;
