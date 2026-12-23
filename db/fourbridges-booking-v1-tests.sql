-- Run ONLY against a fresh, separate staging database after installing v1.
-- This test uses fictional data and rolls back every inserted row.
BEGIN;
DO $$
DECLARE
  now_ms bigint:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  t bigint;
  r1 uuid:=pg_catalog.gen_random_uuid();
  r2 uuid:=pg_catalog.gen_random_uuid();
  lease_id uuid;
  mail_id uuid;
  value jsonb;
  data jsonb;
BEGIN
  IF has_function_privilege('anon','public.fb_booking_v1(jsonb)','EXECUTE') OR
    has_function_privilege('authenticated','public.fb_booking_v1(jsonb)','EXECUTE') OR
    NOT has_function_privilege('service_role','public.fb_booking_v1(jsonb)','EXECUTE')
    THEN RAISE EXCEPTION 'RPC permissions are incorrect'; END IF;
  IF has_schema_privilege('anon','fb_booking','USAGE') OR has_schema_privilege('authenticated','fb_booking','USAGE')
    THEN RAISE EXCEPTION 'Private schema exposed'; END IF;
  SELECT floor(extract(epoch FROM (d AT TIME ZONE 'Europe/Madrid'))*1000)::bigint INTO t
    FROM generate_series(date_trunc('day',timezone('Europe/Madrid',clock_timestamp()))+interval '1 day 13 hours',
      date_trunc('day',timezone('Europe/Madrid',clock_timestamp()))+interval '7 days 13 hours',interval '1 day') d
    WHERE extract(isodow FROM d)<=5 LIMIT 1;
  data:=jsonb_build_object('op','reserve','id',r1,'time',t,'mode','video','name','Fictional Test','email','test@example.invalid',
    'phone','','subject','Test','message','Synthetic testing data','language','es','ipHash',repeat('a',64),'holdMinutes',120);
  value:=public.fb_booking_v1(data);
  IF value->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Reserve failed'; END IF;
  IF (public.fb_booking_v1(data)->>'id')::uuid IS DISTINCT FROM r1 THEN RAISE EXCEPTION 'Idempotent reserve failed'; END IF;
  value:=public.fb_booking_v1(data||jsonb_build_object('id',r2,'email','another@example.invalid'));
  IF value->>'code' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'Duplicate slot accepted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','begin_confirmation','id',r1,'calendarId','test@example.invalid'));
  IF value->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Confirmation before approval'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','approve','id',r1,'holdMinutes',120));
  IF value->>'state' IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Approval failed'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','approve','id',r1,'holdMinutes',120));
  IF value->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Repeated approval accepted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','begin_confirmation','id',r1,'calendarId','test@example.invalid'));
  lease_id:=(value->>'lease')::uuid;
  IF lease_id IS NULL THEN RAISE EXCEPTION 'Confirmation lease absent'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','begin_confirmation','id',r1,'calendarId','test@example.invalid'));
  IF value->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Concurrent confirmation accepted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','reject','id',r1));
  IF value->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Rejection after verified payment accepted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','finish_confirmation','id',r1,'lease',lease_id,'meetUrl','https://meet.google.com/abc-defg-hij'));
  IF value->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Confirmation without external attempt accepted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','mark_attempted','id',r1,'lease',lease_id));
  IF value->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Attempt not persisted'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','finish_confirmation','id',r1,'lease',lease_id,'meetUrl','https://meet.google.com/abc-defg-hij'));
  IF value->>'state' IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'Confirmation failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM fb_booking.outbox WHERE reservation_id=r1 AND kind='reminder' AND due_ms=t-3600000 AND state='queued')
    THEN RAISE EXCEPTION 'Wrong reminder schedule'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','begin_confirmation','id',r1,'calendarId','test@example.invalid'));
  IF value->>'done' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Repeated confirmation not idempotent'; END IF;
  -- Separate staging database must be empty except for this transaction.
  value:=public.fb_booking_v1(jsonb_build_object('op','claim_mail'));
  IF value->'job'->>'kind' NOT IN ('confirmation') OR value->'job'->>'kind' IS NULL
    THEN RAISE EXCEPTION 'Incorrect/stale job selected'; END IF;
  mail_id:=(value->'job'->>'id')::uuid;
  lease_id:=(value->'job'->>'lease')::uuid;
  value:=public.fb_booking_v1(jsonb_build_object('op','finish_mail','id',mail_id,'lease',lease_id,'outcome','sent'));
  IF value->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Mail completion failed'; END IF;
  value:=public.fb_booking_v1(jsonb_build_object('op','claim_mail'));
  IF value->'job' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Future reminder claimed too early'; END IF;
  RAISE NOTICE 'PASS: restrictions, slot uniqueness, state transitions, idempotency, confirmation and outbox schedule.';
END $$;
ROLLBACK;
