CREATE SEQUENCE IF NOT EXISTS public.route_number_seq;
ALTER TABLE public.routes ADD COLUMN IF NOT EXISTS route_number bigint;
WITH o AS (SELECT id, row_number() OVER (ORDER BY created_at, id) n FROM public.routes WHERE route_number IS NULL)
UPDATE public.routes r SET route_number = o.n FROM o WHERE o.id = r.id;
SELECT setval('public.route_number_seq', GREATEST((SELECT COALESCE(max(route_number),0) FROM public.routes),1));
ALTER TABLE public.routes ALTER COLUMN route_number SET DEFAULT nextval('public.route_number_seq');
CREATE UNIQUE INDEX IF NOT EXISTS routes_route_number_key ON public.routes(route_number);
GRANT USAGE ON SEQUENCE public.route_number_seq TO service_role;

CREATE TABLE public.collection_corrections(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_event_id uuid NOT NULL REFERENCES public.collection_events(id) ON DELETE CASCADE,
  original_outcome public.driver_outcome NOT NULL,
  original_note text,
  original_response public.household_response NOT NULL,
  new_outcome public.driver_outcome NOT NULL,
  new_note text,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','pending_review','rejected')),
  requested_by uuid NOT NULL,
  reviewed_by uuid,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
GRANT SELECT ON public.collection_corrections TO authenticated;
GRANT ALL ON public.collection_corrections TO service_role;
ALTER TABLE public.collection_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dispatchers read corrections" ON public.collection_corrections FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY "Drivers read own corrections" ON public.collection_corrections FOR SELECT TO authenticated USING (requested_by = auth.uid() AND public.has_role(auth.uid(),'driver'));

CREATE OR REPLACE FUNCTION public._apply_correction(_c public.collection_corrections) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e collection_events;
BEGIN
  SELECT * INTO e FROM collection_events WHERE id=_c.collection_event_id FOR UPDATE;
  IF e.household_response IN ('pending','not_applicable') THEN
    UPDATE collection_events SET driver_outcome=_c.new_outcome, driver_note=_c.new_note,
      household_response = CASE WHEN _c.new_outcome='collected' THEN 'pending'::household_response ELSE 'not_applicable'::household_response END
      WHERE id=e.id;
    IF e.waste_request_id IS NOT NULL THEN
      IF _c.new_outcome='collected' THEN UPDATE waste_requests SET status='awaiting_confirmation', assigned_route_id=e.route_id WHERE id=e.waste_request_id AND status IN ('open','assigned','awaiting_confirmation');
      ELSE UPDATE waste_requests SET status='open', assigned_route_id=NULL WHERE id=e.waste_request_id AND status IN ('awaiting_confirmation','assigned'); END IF;
    END IF;
  ELSE
    -- household already answered: keep their response untouched, record corrected driver outcome only
    UPDATE collection_events SET driver_outcome=_c.new_outcome, driver_note=_c.new_note WHERE id=e.id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._apply_correction(public.collection_corrections) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.correct_collection(p_event uuid, p_outcome public.driver_outcome, p_note text, p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e collection_events; r routes; c collection_corrections; hn text;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO e FROM collection_events WHERE id=p_event FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Yozuv topilmadi'; END IF;
  SELECT * INTO r FROM routes WHERE id=e.route_id;
  IF r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yozuv sizga tegishli emas' USING ERRCODE='42501'; END IF;
  IF length(trim(COALESCE(p_reason,''))) < 5 THEN RAISE EXCEPTION 'Tuzatish sababini yozing (kamida 5 belgi)'; END IF;
  IF p_outcome = e.driver_outcome THEN RAISE EXCEPTION 'Yangi natija avvalgisidan farq qilishi kerak'; END IF;
  IF p_outcome IN ('partial','unable_to_collect') AND length(trim(COALESCE(p_note,''))) < 3 THEN RAISE EXCEPTION 'Izoh yoki sabab kiriting'; END IF;
  IF EXISTS(SELECT 1 FROM collection_corrections WHERE collection_event_id=p_event AND status='pending_review') THEN RAISE EXCEPTION 'Bu yozuv uchun tuzatish allaqachon ko‘rib chiqilmoqda'; END IF;
  INSERT INTO collection_corrections(collection_event_id,original_outcome,original_note,original_response,new_outcome,new_note,reason,status,requested_by)
  VALUES (p_event,e.driver_outcome,e.driver_note,e.household_response,p_outcome,NULLIF(trim(COALESCE(p_note,'')),''),trim(p_reason),
    CASE WHEN e.household_response IN ('pending','not_applicable') AND r.status='in_progress' THEN 'applied' ELSE 'pending_review' END, auth.uid()) RETURNING * INTO c;
  IF c.status='applied' THEN PERFORM _apply_correction(c);
  ELSE
    SELECT house_number INTO hn FROM households WHERE id=e.household_id;
    PERFORM _notify_dispatchers('correction_review', hn || '-uy: haydovchi tuzatish so‘radi', trim(p_reason), 'collection_event', p_event, 'correction:' || c.id);
  END IF;
  PERFORM _audit('collection_correction_' || c.status, 'collection_event', p_event, jsonb_build_object('correction', c.id, 'from', e.driver_outcome, 'to', p_outcome));
  RETURN c.id;
END $$;
REVOKE ALL ON FUNCTION public.correct_collection(uuid,public.driver_outcome,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_collection(uuid,public.driver_outcome,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_correction(p_correction uuid, p_approve boolean, p_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c collection_corrections;
BEGIN
  PERFORM _require('dispatcher');
  SELECT * INTO c FROM collection_corrections WHERE id=p_correction FOR UPDATE;
  IF c.id IS NULL OR c.status <> 'pending_review' THEN RAISE EXCEPTION 'Ko‘rib chiqiladigan tuzatish topilmadi'; END IF;
  IF length(trim(COALESCE(p_note,''))) < 3 THEN RAISE EXCEPTION 'Qaror izohini yozing'; END IF;
  UPDATE collection_corrections SET status=CASE WHEN p_approve THEN 'applied' ELSE 'rejected' END, reviewed_by=auth.uid(), reviewed_at=now(), review_note=trim(p_note) WHERE id=c.id;
  IF p_approve THEN PERFORM _apply_correction(c); END IF;
  PERFORM _audit(CASE WHEN p_approve THEN 'correction_approved' ELSE 'correction_rejected' END, 'collection_event', c.collection_event_id, jsonb_build_object('correction', c.id, 'note', p_note));
END $$;
REVOKE ALL ON FUNCTION public.review_correction(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_correction(uuid,boolean,text) TO authenticated;

-- link a new request only to an unresolved route whose stop for this household is still unhandled
CREATE OR REPLACE FUNCTION public.submit_waste_request(p_household uuid, p_amount waste_amount) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid; route_id uuid;
BEGIN
  IF NOT public.is_household_member(p_household) THEN RAISE EXCEPTION 'Bu xonadon sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM households WHERE id=p_household FOR UPDATE;
  IF EXISTS (SELECT 1 FROM waste_requests WHERE household_id = p_household AND status IN ('open','assigned','awaiting_confirmation','disputed')) THEN
    RAISE EXCEPTION 'Sizda allaqachon faol so‘rov bor'; END IF;
  INSERT INTO waste_requests(household_id, estimated_amount) VALUES (p_household, p_amount) RETURNING id INTO rid;
  SELECT r.id INTO route_id FROM routes r JOIN route_households rh ON rh.route_id=r.id AND rh.household_id=p_household
    WHERE r.status IN ('scheduled','in_progress','delayed')
      AND NOT EXISTS (SELECT 1 FROM collection_events e WHERE e.route_id=r.id AND e.household_id=p_household)
    ORDER BY r.planned_start_at LIMIT 1;
  IF route_id IS NOT NULL THEN
    UPDATE waste_requests SET status='assigned', assigned_route_id=route_id WHERE id=rid;
    PERFORM _audit('request_linked', 'waste_request', rid, jsonb_build_object('route', route_id, 'automatic', true));
  END IF;
  PERFORM _audit('request_created', 'waste_request', rid, jsonb_build_object('amount', p_amount, 'linked_route', route_id));
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.assign_open_requests(p_route uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r routes; n int;
BEGIN
  PERFORM _require('dispatcher');
  SELECT * INTO r FROM routes WHERE id=p_route FOR UPDATE;
  IF r.id IS NULL OR r.status NOT IN ('scheduled','in_progress','delayed') THEN RAISE EXCEPTION 'Faqat yakunlanmagan reysga so‘rov biriktirish mumkin'; END IF;
  INSERT INTO route_households SELECT p_route, h.id, h.street_id FROM households h JOIN route_streets rs ON rs.street_id=h.street_id AND rs.route_id=p_route WHERE h.active ON CONFLICT DO NOTHING;
  WITH u AS (UPDATE waste_requests w SET status='assigned', assigned_route_id=p_route
    FROM route_households rh WHERE rh.route_id=p_route AND rh.household_id=w.household_id AND w.status='open'
      AND NOT EXISTS (SELECT 1 FROM collection_events e WHERE e.route_id=p_route AND e.household_id=w.household_id) RETURNING w.id)
  SELECT count(*) INTO n FROM u;
  PERFORM _audit('requests_linked', 'route', p_route, jsonb_build_object('count', n));
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.assign_open_requests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_open_requests(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.start_route(p_route uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r routes; v vehicles; other int;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  -- serialize concurrent starts per driver and per vehicle (ordered to avoid deadlocks)
  PERFORM pg_advisory_xact_lock(hashtextextended('driver:' || r.driver_id::text, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('vehicle:' || r.vehicle_id::text, 0));
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.status <> 'scheduled' THEN RAISE EXCEPTION 'Yo‘nalishni hozir boshlab bo‘lmaydi'; END IF;
  SELECT * INTO v FROM vehicles WHERE id = r.vehicle_id;
  IF v.operational_status = 'broken' THEN RAISE EXCEPTION 'Mashina buzilgan — dispetcher zaxira transport biriktirishi kerak'; END IF;
  SELECT route_number INTO other FROM routes WHERE id <> p_route AND status='in_progress' AND driver_id=r.driver_id LIMIT 1;
  IF other IS NOT NULL THEN RAISE EXCEPTION 'Sizda boshqa faol reys bor (Reys №%). Avval uni yakunlang.', lpad(other::text,3,'0'); END IF;
  SELECT route_number INTO other FROM routes WHERE id <> p_route AND status='in_progress' AND vehicle_id=r.vehicle_id LIMIT 1;
  IF other IS NOT NULL THEN RAISE EXCEPTION 'Bu mashina boshqa faol reysda (Reys №%)', lpad(other::text,3,'0'); END IF;
  UPDATE routes SET status='in_progress', actual_started_at = COALESCE(actual_started_at, now()) WHERE id = p_route;
  PERFORM _audit('route_started', 'route', p_route);
END $$;

CREATE OR REPLACE FUNCTION public.dispatcher_summary() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM _require('dispatcher');
  RETURN jsonb_build_object(
    'open_requests', (SELECT count(*) FROM waste_requests WHERE status IN ('open','assigned')),
    'unscheduled_requests', (SELECT count(*) FROM waste_requests WHERE status = 'open'),
    'unassigned_on_routed_streets', (SELECT count(*) FROM waste_requests w JOIN households h ON h.id=w.household_id WHERE w.status='open' AND EXISTS(SELECT 1 FROM routes r JOIN route_streets rs ON rs.route_id=r.id WHERE rs.street_id=h.street_id AND r.status IN ('scheduled','in_progress','delayed'))),
    'scheduled_routes', (SELECT count(*) FROM routes WHERE status IN ('scheduled','in_progress','delayed')),
    'pending_confirmations', (SELECT count(*) FROM collection_events WHERE household_response = 'pending'),
    'open_disputes', (SELECT count(*) FROM disputes WHERE status <> 'resolved'),
    'explicit_delay_routes', (SELECT count(*) FROM routes WHERE status='delayed'),
    'overdue_routes', (SELECT count(*) FROM routes WHERE status IN ('scheduled','in_progress','delayed') AND planned_end_at < now()),
    'delayed_routes', (SELECT count(*) FROM routes WHERE status='delayed' OR (status IN ('scheduled','in_progress') AND planned_end_at < now())),
    'completed_late_routes', (SELECT count(*) FROM routes WHERE status='completed' AND actual_completed_at > planned_end_at),
    'broken_vehicles', (SELECT count(*) FROM vehicles WHERE operational_status='broken'),
    'pending_corrections', (SELECT count(*) FROM collection_corrections WHERE status='pending_review'));
END $$;

CREATE OR REPLACE FUNCTION public.operational_dataset() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM _require('dispatcher'); RETURN jsonb_build_object('rows',COALESCE((SELECT jsonb_agg(x) FROM (SELECT rh.household_id,h.house_number,s.id street_id,s.name street,r.id route_id,r.route_number,r.driver_id,p.full_name driver,r.vehicle_id,v.display_name vehicle,v.operational_status vehicle_status,r.planned_start_at,r.planned_end_at,r.actual_started_at,r.actual_completed_at,r.status route_status,r.delay_reason,r.is_demo,e.id event_id,e.driver_outcome,e.household_response,e.driver_recorded_at,e.household_responded_at,e.driver_note,EXISTS(SELECT 1 FROM disputes d WHERE d.collection_event_id=e.id AND d.status<>'resolved') open_dispute FROM route_households rh JOIN households h ON h.id=rh.household_id JOIN streets s ON s.id=rh.street_id JOIN routes r ON r.id=rh.route_id LEFT JOIN vehicles v ON v.id=r.vehicle_id LEFT JOIN profiles p ON p.id=r.driver_id LEFT JOIN collection_events e ON e.route_id=r.id AND e.household_id=h.id WHERE r.status<>'cancelled') x),'[]'), 'tickets',COALESCE((SELECT jsonb_agg(x) FROM (SELECT t.*,h.street_id,h.house_number,s.name street FROM service_tickets t JOIN households h ON h.id=t.household_id JOIN streets s ON s.id=h.street_id) x),'[]'),'requests',COALESCE((SELECT jsonb_agg(x) FROM(SELECT w.id,w.household_id,h.street_id,h.house_number,s.name street,w.assigned_route_id route_id,r.driver_id,w.created_at,w.is_demo,w.status,w.estimated_amount FROM waste_requests w JOIN households h ON h.id=w.household_id JOIN streets s ON s.id=h.street_id LEFT JOIN routes r ON r.id=w.assigned_route_id) x),'[]')); END $$;