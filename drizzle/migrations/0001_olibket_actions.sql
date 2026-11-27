
CREATE OR REPLACE FUNCTION public._audit(_action text, _etype text, _eid uuid, _meta jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.audit_events(actor_user_id, action, entity_type, entity_id, metadata) VALUES (auth.uid(), _action, _etype, _eid, _meta);
$$;
CREATE OR REPLACE FUNCTION public._notify(_user uuid, _type text, _title text, _body text, _etype text, _eid uuid, _dedupe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nid uuid;
BEGIN
  INSERT INTO public.notifications(recipient_user_id, type, title, body, related_entity_type, related_entity_id, dedupe_key)
  VALUES (_user, _type, _title, _body, _etype, _eid, _dedupe)
  ON CONFLICT (dedupe_key) DO NOTHING RETURNING id INTO nid;
  IF nid IS NOT NULL THEN
    INSERT INTO public.notification_deliveries(notification_id, channel, delivery_status) VALUES (nid, 'in_app', 'sent');
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public._notify_dispatchers(_type text, _title text, _body text, _etype text, _eid uuid, _dedupe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid;
BEGIN
  FOR u IN SELECT user_id FROM public.user_roles WHERE role = 'dispatcher' LOOP
    PERFORM public._notify(u, _type, _title, _body, _etype, _eid, CASE WHEN _dedupe IS NULL THEN NULL ELSE _dedupe || ':' || u END);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public._notify_household(_household uuid, _type text, _title text, _body text, _etype text, _eid uuid, _dedupe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid;
BEGIN
  FOR u IN SELECT user_id FROM public.household_members WHERE household_id = _household LOOP
    PERFORM public._notify(u, _type, _title, _body, _etype, _eid, CASE WHEN _dedupe IS NULL THEN NULL ELSE _dedupe || ':' || u END);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public._notify_route_households(_route uuid, _type text, _title text, _body text, _dedupe text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid;
BEGIN
  FOR u IN SELECT DISTINCT m.user_id FROM public.route_streets rs JOIN public.households h ON h.street_id = rs.street_id AND h.active
           JOIN public.household_members m ON m.household_id = h.id WHERE rs.route_id = _route LOOP
    PERFORM public._notify(u, _type, _title, _body, 'route', _route, CASE WHEN _dedupe IS NULL THEN NULL ELSE _dedupe || ':' || u END);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public._require(_role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), _role) THEN
    RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE = '42501';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public._fmt(_t timestamptz) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT to_char(_t AT TIME ZONE 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI')
$$;
REVOKE EXECUTE ON FUNCTION public._audit, public._notify, public._notify_dispatchers, public._notify_household,
  public._notify_route_households, public._require FROM PUBLIC, anon, authenticated;

-- Household: submit waste request
CREATE OR REPLACE FUNCTION public.submit_waste_request(p_household uuid, p_amount public.waste_amount)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid uuid;
BEGIN
  IF NOT public.is_household_member(p_household) THEN RAISE EXCEPTION 'Bu xonadon sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM waste_requests WHERE household_id = p_household AND status IN ('open','assigned','awaiting_confirmation','disputed')) THEN
    RAISE EXCEPTION 'Sizda allaqachon faol so‘rov bor';
  END IF;
  INSERT INTO waste_requests(household_id, estimated_amount) VALUES (p_household, p_amount) RETURNING id INTO rid;
  PERFORM _audit('request_created', 'waste_request', rid, jsonb_build_object('amount', p_amount));
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.withdraw_waste_request(p_request uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r waste_requests;
BEGIN
  SELECT * INTO r FROM waste_requests WHERE id = p_request FOR UPDATE;
  IF r.id IS NULL OR NOT public.is_household_member(r.household_id) THEN RAISE EXCEPTION 'So‘rov topilmadi' USING ERRCODE='42501'; END IF;
  IF r.status <> 'open' OR r.assigned_route_id IS NOT NULL THEN RAISE EXCEPTION 'Rejalashtirilgan so‘rovni bekor qilib bo‘lmaydi'; END IF;
  UPDATE waste_requests SET status='closed', closed_at=now(), closure_reason='Xonadon tomonidan bekor qilindi' WHERE id = p_request;
  PERFORM _audit('request_withdrawn', 'waste_request', p_request);
END $$;

-- Street demand (aggregate, visible to every signed-in user)
CREATE OR REPLACE FUNCTION public.street_demand()
RETURNS TABLE(street_id uuid, name text, neighborhood text, latitude double precision, longitude double precision,
  demand_threshold_percent int, maximum_wait_days int, last_completed_collection_at timestamptz,
  active_households int, demand_households int, unscheduled_households int, request_count int,
  oldest_open_at timestamptz, next_route_id uuid, next_route_status public.route_status,
  next_route_start timestamptz, next_route_end timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.name, s.neighborhood, s.latitude, s.longitude, s.demand_threshold_percent, s.maximum_wait_days, s.last_completed_collection_at,
    (SELECT count(*)::int FROM households h WHERE h.street_id = s.id AND h.active),
    (SELECT count(DISTINCT w.household_id)::int FROM waste_requests w JOIN households h ON h.id = w.household_id AND h.active
       WHERE h.street_id = s.id AND w.status IN ('open','assigned')),
    (SELECT count(DISTINCT w.household_id)::int FROM waste_requests w JOIN households h ON h.id = w.household_id AND h.active
       WHERE h.street_id = s.id AND w.status = 'open'),
    (SELECT count(*)::int FROM waste_requests w JOIN households h ON h.id = w.household_id WHERE h.street_id = s.id AND w.status IN ('open','assigned')),
    (SELECT min(w.created_at) FROM waste_requests w JOIN households h ON h.id = w.household_id WHERE h.street_id = s.id AND w.status IN ('open','assigned')),
    nr.id, nr.status, nr.planned_start_at, nr.planned_end_at
  FROM streets s
  LEFT JOIN LATERAL (SELECT r.* FROM routes r JOIN route_streets rs ON rs.route_id = r.id
     WHERE rs.street_id = s.id AND r.status IN ('scheduled','in_progress','delayed') ORDER BY r.planned_start_at LIMIT 1) nr ON true
  WHERE s.active AND auth.uid() IS NOT NULL
  ORDER BY s.name
$$;

-- Dispatcher: schedule route
CREATE OR REPLACE FUNCTION public.schedule_route(p_street_ids uuid[], p_vehicle uuid, p_driver uuid, p_start timestamptz, p_end timestamptz, p_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid uuid; v vehicles; i int; sname text;
BEGIN
  PERFORM _require('dispatcher');
  SELECT id INTO rid FROM routes WHERE idempotency_key = p_key;
  IF rid IS NOT NULL THEN RETURN rid; END IF;
  IF p_street_ids IS NULL OR array_length(p_street_ids,1) IS NULL THEN RAISE EXCEPTION 'Kamida bitta ko‘cha tanlang'; END IF;
  IF p_end <= p_start THEN RAISE EXCEPTION 'Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak'; END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'Mashina topilmadi'; END IF;
  IF v.operational_status = 'broken' THEN RAISE EXCEPTION 'Buzilgan mashinani biriktirib bo‘lmaydi'; END IF;
  IF NOT has_role(p_driver, 'driver') THEN RAISE EXCEPTION 'Tanlangan foydalanuvchi haydovchi emas'; END IF;
  IF EXISTS (SELECT 1 FROM routes WHERE vehicle_id = p_vehicle AND status IN ('scheduled','in_progress','delayed')
             AND tstzrange(planned_start_at, planned_end_at) && tstzrange(p_start, p_end)) THEN
    RAISE EXCEPTION 'Bu mashina shu vaqtda boshqa yo‘nalishga biriktirilgan'; END IF;
  IF EXISTS (SELECT 1 FROM routes WHERE driver_id = p_driver AND status IN ('scheduled','in_progress','delayed')
             AND tstzrange(planned_start_at, planned_end_at) && tstzrange(p_start, p_end)) THEN
    RAISE EXCEPTION 'Bu haydovchi shu vaqtda boshqa yo‘nalishda'; END IF;
  SELECT s.name INTO sname FROM routes r JOIN route_streets rs ON rs.route_id = r.id JOIN streets s ON s.id = rs.street_id
    WHERE rs.street_id = ANY(p_street_ids) AND r.status IN ('scheduled','in_progress','delayed') LIMIT 1;
  IF sname IS NOT NULL THEN RAISE EXCEPTION '«%» uchun faol jadval allaqachon bor. Avval uni o‘zgartiring.', sname; END IF;

  INSERT INTO routes(driver_id, vehicle_id, planned_start_at, planned_end_at, idempotency_key, created_by)
  VALUES (p_driver, p_vehicle, p_start, p_end, p_key, auth.uid()) RETURNING id INTO rid;
  FOR i IN 1..array_length(p_street_ids,1) LOOP
    INSERT INTO route_streets(route_id, street_id, stop_order) VALUES (rid, p_street_ids[i], i);
  END LOOP;
  UPDATE waste_requests w SET status='assigned', assigned_route_id = rid
    FROM households h WHERE h.id = w.household_id AND h.street_id = ANY(p_street_ids) AND w.status = 'open';
  UPDATE vehicles SET operational_status='assigned' WHERE id = p_vehicle;
  PERFORM _notify_route_households(rid, 'schedule', 'Chiqindi olib ketish rejalashtirildi',
    'Ko‘changizga mashina keladi: ' || _fmt(p_start) || ' – ' || to_char(p_end AT TIME ZONE 'Asia/Tashkent','HH24:MI') || '. Chiqindini vaqtida chiqaring.', 'schedule:' || rid);
  PERFORM _notify(p_driver, 'route_assigned', 'Yangi yo‘nalish biriktirildi',
    v.display_name || ', ' || _fmt(p_start) || ' – ' || to_char(p_end AT TIME ZONE 'Asia/Tashkent','HH24:MI'), 'route', rid, 'route_assigned:' || rid);
  PERFORM _audit('route_scheduled', 'route', rid, jsonb_build_object('streets', p_street_ids, 'vehicle', p_vehicle, 'driver', p_driver));
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.start_route(p_route uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r routes;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF r.status <> 'scheduled' THEN RAISE EXCEPTION 'Yo‘nalishni hozir boshlab bo‘lmaydi'; END IF;
  UPDATE routes SET status='in_progress', actual_started_at = COALESCE(actual_started_at, now()) WHERE id = p_route;
  PERFORM _audit('route_started', 'route', p_route);
END $$;

CREATE OR REPLACE FUNCTION public.record_collection(p_route uuid, p_household uuid, p_outcome public.driver_outcome, p_note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r routes; req waste_requests; eid uuid; hn text; resp public.household_response;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF r.status <> 'in_progress' THEN RAISE EXCEPTION 'Avval yo‘nalishni boshlang'; END IF;
  SELECT h.house_number INTO hn FROM households h JOIN route_streets rs ON rs.street_id = h.street_id WHERE h.id = p_household AND rs.route_id = p_route;
  IF hn IS NULL THEN RAISE EXCEPTION 'Xonadon bu yo‘nalishda emas'; END IF;
  SELECT id INTO eid FROM collection_events WHERE route_id = p_route AND household_id = p_household;
  IF eid IS NOT NULL THEN RETURN eid; END IF; -- retry-safe
  IF p_outcome IN ('partial','unable_to_collect') AND length(trim(COALESCE(p_note,''))) < 3 THEN
    RAISE EXCEPTION 'Izoh yoki sabab kiriting'; END IF;
  SELECT * INTO req FROM waste_requests WHERE household_id = p_household AND status IN ('open','assigned') FOR UPDATE;
  resp := CASE WHEN p_outcome = 'collected' THEN 'pending' ELSE 'not_applicable' END;
  INSERT INTO collection_events(route_id, household_id, waste_request_id, driver_outcome, driver_note, household_response)
  VALUES (p_route, p_household, req.id, p_outcome, NULLIF(trim(COALESCE(p_note,'')),''), resp) RETURNING id INTO eid;
  IF p_outcome = 'collected' THEN
    IF req.id IS NOT NULL THEN UPDATE waste_requests SET status='awaiting_confirmation', assigned_route_id = p_route WHERE id = req.id; END IF;
    PERFORM _notify_household(p_household, 'confirm', 'Chiqindingiz olib ketildimi?', 'Haydovchi chiqindi olib ketilganini qayd etdi. Iltimos, tasdiqlang yoki e’tiroz bildiring.', 'collection_event', eid, 'confirm:' || eid);
  ELSE
    IF req.id IS NOT NULL THEN UPDATE waste_requests SET status='open', assigned_route_id = NULL WHERE id = req.id; END IF;
    PERFORM _notify_household(p_household, 'attempt', CASE p_outcome WHEN 'not_presented' THEN 'Chiqindi chiqarilmagan deb qayd etildi'
       WHEN 'partial' THEN 'Chiqindi qisman olindi' ELSE 'Chiqindini olib ketib bo‘lmadi' END,
       COALESCE('Haydovchi izohi: ' || NULLIF(trim(COALESCE(p_note,'')),''), 'So‘rovingiz ochiq qoladi.'), 'collection_event', eid, 'attempt:' || eid);
    IF p_outcome IN ('partial','unable_to_collect') THEN
      PERFORM _notify_dispatchers('driver_alert', hn || '-xonadon: ' || CASE p_outcome WHEN 'partial' THEN 'qisman olindi' ELSE 'olib ketib bo‘lmadi' END,
        COALESCE(p_note,''), 'collection_event', eid, 'driver_alert:' || eid);
    END IF;
  END IF;
  PERFORM _audit('collection_recorded', 'collection_event', eid, jsonb_build_object('outcome', p_outcome, 'household', p_household, 'had_request', req.id IS NOT NULL));
  RETURN eid;
END $$;

CREATE OR REPLACE FUNCTION public.report_breakdown(p_route uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r routes;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF r.status NOT IN ('scheduled','in_progress') THEN RAISE EXCEPTION 'Bu yo‘nalish holatida buni qayd etib bo‘lmaydi'; END IF;
  IF length(trim(COALESCE(p_note,''))) < 3 THEN RAISE EXCEPTION 'Qisqa izoh kiriting'; END IF;
  UPDATE vehicles SET operational_status='broken' WHERE id = r.vehicle_id;
  UPDATE routes SET status='delayed', delay_reason = 'Mashina buzildi: ' || trim(p_note) WHERE id = p_route;
  PERFORM _notify_dispatchers('breakdown', 'Mashina buzildi', trim(p_note) || '. Almashtiruvchi mashina yoki yangi vaqt belgilang.', 'route', p_route, 'breakdown:' || p_route || ':' || extract(epoch from now())::bigint);
  PERFORM _notify_route_households(p_route, 'delay', 'Chiqindi olib ketish kechikadi',
    'Mashina nosozligi sababli kechikish bor. Yangi vaqt tasdiqlangach xabar beramiz.', 'delay:' || p_route || ':' || extract(epoch from now())::bigint);
  PERFORM _audit('vehicle_breakdown', 'route', p_route, jsonb_build_object('vehicle', r.vehicle_id, 'note', p_note));
END $$;

CREATE OR REPLACE FUNCTION public.reassign_route(p_route uuid, p_vehicle uuid, p_start timestamptz, p_end timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r routes; v vehicles;
BEGIN
  PERFORM _require('dispatcher');
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.id IS NULL OR r.status NOT IN ('scheduled','delayed','in_progress') THEN RAISE EXCEPTION 'Yo‘nalishni o‘zgartirib bo‘lmaydi'; END IF;
  IF p_end <= p_start THEN RAISE EXCEPTION 'Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak'; END IF;
  SELECT * INTO v FROM vehicles WHERE id = p_vehicle FOR UPDATE;
  IF v.id IS NULL OR v.operational_status = 'broken' THEN RAISE EXCEPTION 'Buzilgan mashinani biriktirib bo‘lmaydi'; END IF;
  IF EXISTS (SELECT 1 FROM routes WHERE id <> p_route AND vehicle_id = p_vehicle AND status IN ('scheduled','in_progress','delayed')
             AND tstzrange(planned_start_at, planned_end_at) && tstzrange(p_start, p_end)) THEN
    RAISE EXCEPTION 'Bu mashina shu vaqtda band'; END IF;
  IF r.vehicle_id <> p_vehicle THEN
    UPDATE vehicles SET operational_status='available' WHERE id = r.vehicle_id AND operational_status = 'assigned';
  END IF;
  UPDATE vehicles SET operational_status='assigned' WHERE id = p_vehicle;
  UPDATE routes SET vehicle_id = p_vehicle, planned_start_at = p_start, planned_end_at = p_end,
    status = CASE WHEN actual_started_at IS NULL THEN 'scheduled'::route_status ELSE 'in_progress'::route_status END WHERE id = p_route;
  PERFORM _notify_route_households(p_route, 'schedule_revised', 'Yangi vaqt tasdiqlandi',
    'Chiqindi olib ketishning yangi vaqti: ' || _fmt(p_start) || ' – ' || to_char(p_end AT TIME ZONE 'Asia/Tashkent','HH24:MI'), 'revised:' || p_route || ':' || extract(epoch from p_start)::bigint);
  PERFORM _notify(r.driver_id, 'route_revised', 'Yo‘nalish yangilandi', v.display_name || ', ' || _fmt(p_start), 'route', p_route, 'route_revised:' || p_route || ':' || extract(epoch from p_start)::bigint);
  PERFORM _audit('route_revised', 'route', p_route, jsonb_build_object('vehicle', p_vehicle, 'start', p_start, 'end', p_end));
END $$;

CREATE OR REPLACE FUNCTION public.complete_route(p_route uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r routes; unhandled int;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF r.status <> 'in_progress' THEN RAISE EXCEPTION 'Faqat boshlangan yo‘nalishni yakunlash mumkin'; END IF;
  SELECT count(*) INTO unhandled FROM households h JOIN route_streets rs ON rs.street_id = h.street_id
   WHERE rs.route_id = p_route AND h.active AND NOT EXISTS (SELECT 1 FROM collection_events e WHERE e.route_id = p_route AND e.household_id = h.id);
  IF unhandled > 0 AND length(trim(COALESCE(p_note,''))) < 3 THEN
    RAISE EXCEPTION '% ta xonadon qayd etilmagan. Ularni keyingi navbatga o‘tkazish sababini yozing.', unhandled; END IF;
  UPDATE waste_requests SET status='open', assigned_route_id = NULL WHERE assigned_route_id = p_route AND status = 'assigned';
  UPDATE routes SET status='completed', actual_completed_at = now(), completion_note = NULLIF(trim(COALESCE(p_note,'')),'') WHERE id = p_route;
  UPDATE streets SET last_completed_collection_at = now() WHERE id IN (SELECT street_id FROM route_streets WHERE route_id = p_route);
  UPDATE vehicles SET operational_status='available' WHERE id = r.vehicle_id AND operational_status = 'assigned';
  IF unhandled > 0 THEN
    PERFORM _notify_dispatchers('carry_forward', unhandled || ' ta xonadon keyingi navbatga o‘tkazildi', COALESCE(p_note,''), 'route', p_route, 'carry:' || p_route);
  END IF;
  PERFORM _audit('route_completed', 'route', p_route, jsonb_build_object('unhandled', unhandled, 'note', p_note));
END $$;

CREATE OR REPLACE FUNCTION public.respond_collection(p_event uuid, p_response text, p_description text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e collection_events; r routes; did uuid; hn text;
BEGIN
  SELECT * INTO e FROM collection_events WHERE id = p_event FOR UPDATE;
  IF e.id IS NULL OR NOT is_household_member(e.household_id) THEN RAISE EXCEPTION 'Yozuv topilmadi' USING ERRCODE='42501'; END IF;
  SELECT house_number INTO hn FROM households WHERE id = e.household_id;
  IF p_response = 'confirmed' THEN
    IF e.household_response <> 'pending' THEN RAISE EXCEPTION 'Bu yozuvga allaqachon javob berilgan'; END IF;
    IF e.driver_outcome <> 'collected' THEN RAISE EXCEPTION 'Faqat olib ketilgan yozuvni tasdiqlash mumkin'; END IF;
    UPDATE collection_events SET household_response='confirmed', household_responded_at = now() WHERE id = p_event;
    UPDATE waste_requests SET status='closed', closed_at = now(), closure_reason='Xonadon tasdiqladi' WHERE id = e.waste_request_id AND status = 'awaiting_confirmation';
    UPDATE households SET last_household_confirmed_collection_at = now() WHERE id = e.household_id;
    PERFORM _audit('collection_confirmed', 'collection_event', p_event);
  ELSIF p_response = 'disputed' THEN
    IF e.household_response NOT IN ('pending','no_response','not_applicable') THEN RAISE EXCEPTION 'Bu yozuvga allaqachon javob berilgan'; END IF;
    IF length(trim(COALESCE(p_description,''))) < 5 THEN RAISE EXCEPTION 'Muammoni qisqacha tushuntiring (kamida 5 belgi)'; END IF;
    IF EXISTS (SELECT 1 FROM disputes WHERE collection_event_id = p_event) THEN RAISE EXCEPTION 'E’tiroz allaqachon yuborilgan'; END IF;
    UPDATE collection_events SET household_response='disputed', household_responded_at = now() WHERE id = p_event;
    INSERT INTO disputes(collection_event_id, household_id, description) VALUES (p_event, e.household_id, trim(p_description)) RETURNING id INTO did;
    UPDATE waste_requests SET status='disputed' WHERE id = e.waste_request_id AND status IN ('awaiting_confirmation');
    SELECT * INTO r FROM routes WHERE id = e.route_id;
    PERFORM _notify(r.driver_id, 'dispute', hn || '-xonadon e’tiroz bildirdi', trim(p_description), 'dispute', did, 'dispute:' || did);
    PERFORM _notify_dispatchers('dispute', 'Yangi e’tiroz: ' || hn || '-xonadon', trim(p_description), 'dispute', did, 'dispute:' || did);
    PERFORM _audit('dispute_opened', 'dispute', did, jsonb_build_object('event', p_event));
  ELSE
    RAISE EXCEPTION 'Noto‘g‘ri javob';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public._expire_confirmations()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  WITH x AS (
    UPDATE collection_events SET household_response='no_response'
    WHERE household_response='pending' AND driver_recorded_at < now() - interval '72 hours' RETURNING waste_request_id
  )
  UPDATE waste_requests w SET status='closed', closed_at=now(), closure_reason='Tasdiqsiz yopilgan'
  FROM x WHERE w.id = x.waste_request_id AND w.status='awaiting_confirmation';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public._expire_confirmations FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.expire_confirmations()
RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN 0 ELSE public._expire_confirmations() END
$$;

CREATE OR REPLACE FUNCTION public.update_dispute(p_dispute uuid, p_status public.dispute_status, p_follow_up text, p_resolution text, p_reopen boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d disputes; e collection_events; newreq uuid;
BEGIN
  PERFORM _require('dispatcher');
  SELECT * INTO d FROM disputes WHERE id = p_dispute FOR UPDATE;
  IF d.id IS NULL THEN RAISE EXCEPTION 'E’tiroz topilmadi'; END IF;
  IF d.status = 'resolved' THEN RAISE EXCEPTION 'E’tiroz allaqachon hal qilingan'; END IF;
  IF p_status = 'resolved' AND length(trim(COALESCE(p_resolution,''))) < 3 THEN RAISE EXCEPTION 'Hal qilish izohini yozing'; END IF;
  UPDATE disputes SET status = p_status,
    follow_up_note = COALESCE(NULLIF(trim(COALESCE(p_follow_up,'')),''), follow_up_note),
    resolution_note = CASE WHEN p_status='resolved' THEN trim(p_resolution) ELSE resolution_note END,
    resolved_at = CASE WHEN p_status='resolved' THEN now() ELSE NULL END,
    resolved_by = CASE WHEN p_status='resolved' THEN auth.uid() ELSE NULL END
  WHERE id = p_dispute;
  IF p_status = 'resolved' THEN
    SELECT * INTO e FROM collection_events WHERE id = d.collection_event_id;
    UPDATE waste_requests SET status='closed', closed_at=now(), closure_reason='E’tiroz ko‘rib chiqildi' WHERE id = e.waste_request_id AND status='disputed';
    IF p_reopen AND NOT EXISTS (SELECT 1 FROM waste_requests WHERE household_id = d.household_id AND status IN ('open','assigned','awaiting_confirmation','disputed')) THEN
      INSERT INTO waste_requests(household_id, estimated_amount) VALUES (d.household_id, 'two_to_three_bags') RETURNING id INTO newreq;
    END IF;
    PERFORM _notify_household(d.household_id, 'dispute_resolved', 'E’tirozingiz ko‘rib chiqildi', trim(p_resolution)
      || CASE WHEN newreq IS NOT NULL THEN ' Qayta olib ketish uchun yangi so‘rov ochildi.' ELSE '' END, 'dispute', p_dispute, 'dispute_resolved:' || p_dispute);
  END IF;
  PERFORM _audit('dispute_updated', 'dispute', p_dispute, jsonb_build_object('status', p_status, 'reopen', p_reopen, 'new_request', newreq));
END $$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[])
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE notifications SET read_at = now() WHERE recipient_user_id = auth.uid() AND read_at IS NULL AND (p_ids IS NULL OR id = ANY(p_ids));
$$;

CREATE OR REPLACE FUNCTION public.demo_pay(p_household uuid, p_amount bigint, p_fail boolean, p_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a demo_billing_accounts; tid uuid;
BEGIN
  IF NOT is_household_member(p_household) THEN RAISE EXCEPTION 'Ruxsat yo‘q' USING ERRCODE='42501'; END IF;
  SELECT id INTO tid FROM demo_payment_transactions WHERE idempotency_key = p_key;
  IF tid IS NOT NULL THEN RETURN tid; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN RAISE EXCEPTION 'Summa 1 dan 1 000 000 so‘mgacha bo‘lishi kerak'; END IF;
  SELECT * INTO a FROM demo_billing_accounts WHERE household_id = p_household FOR UPDATE;
  INSERT INTO demo_payment_transactions(account_id, amount_uzs, status, receipt_number, failure_reason, idempotency_key)
  VALUES (a.id, p_amount, CASE WHEN p_fail THEN 'failed' ELSE 'success' END,
    'DEMO-' || to_char(now() AT TIME ZONE 'Asia/Tashkent','YYMMDDHH24MISS'),
    CASE WHEN p_fail THEN 'Sinov: to‘lov rad etildi (simulyatsiya)' END, p_key) RETURNING id INTO tid;
  IF NOT p_fail THEN UPDATE demo_billing_accounts SET balance_uzs = balance_uzs + p_amount WHERE id = a.id; END IF;
  PERFORM _audit('demo_payment', 'demo_payment_transaction', tid, jsonb_build_object('failed', p_fail, 'amount', p_amount));
  RETURN tid;
END $$;

CREATE OR REPLACE FUNCTION public.dispatcher_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _require('dispatcher');
  RETURN jsonb_build_object(
    'open_requests', (SELECT count(*) FROM waste_requests WHERE status IN ('open','assigned')),
    'unscheduled_requests', (SELECT count(*) FROM waste_requests WHERE status = 'open'),
    'scheduled_routes', (SELECT count(*) FROM routes WHERE status IN ('scheduled','in_progress')),
    'pending_confirmations', (SELECT count(*) FROM collection_events WHERE household_response = 'pending'),
    'open_disputes', (SELECT count(*) FROM disputes WHERE status <> 'resolved'),
    'delayed_routes', (SELECT count(*) FROM routes WHERE status = 'delayed'));
END $$;

CREATE OR REPLACE FUNCTION public.operational_report(p_from timestamptz, p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _require('dispatcher');
  RETURN jsonb_build_object(
    'requests_opened', (SELECT count(*) FROM waste_requests WHERE created_at BETWEEN p_from AND p_to),
    'attempts', (SELECT count(*) FROM collection_events WHERE driver_recorded_at BETWEEN p_from AND p_to),
    'driver_collected', (SELECT count(*) FROM collection_events WHERE driver_outcome='collected' AND driver_recorded_at BETWEEN p_from AND p_to),
    'household_confirmed', (SELECT count(*) FROM collection_events WHERE household_response='confirmed' AND driver_recorded_at BETWEEN p_from AND p_to),
    'pending', (SELECT count(*) FROM collection_events WHERE household_response='pending' AND driver_recorded_at BETWEEN p_from AND p_to),
    'no_response', (SELECT count(*) FROM collection_events WHERE household_response='no_response' AND driver_recorded_at BETWEEN p_from AND p_to),
    'disputed', (SELECT count(*) FROM disputes WHERE created_at BETWEEN p_from AND p_to),
    'disputes_resolved', (SELECT count(*) FROM disputes WHERE resolved_at BETWEEN p_from AND p_to),
    'collected_on_time', (SELECT count(*) FROM collection_events e JOIN routes r ON r.id = e.route_id
        WHERE e.driver_outcome='collected' AND e.driver_recorded_at BETWEEN p_from AND p_to
        AND e.driver_recorded_at BETWEEN r.planned_start_at AND r.planned_end_at));
END $$;

-- Demo controls: dispatcher-only, demo street records only
CREATE OR REPLACE FUNCTION public.demo_reset()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE demo_hh uuid[]; demo_users uuid[]; demo_routes uuid[];
BEGIN
  PERFORM _require('dispatcher');
  SELECT array_agg(h.id) INTO demo_hh FROM households h JOIN streets s ON s.id = h.street_id WHERE s.is_demo;
  SELECT array_agg(DISTINCT user_id) INTO demo_users FROM household_members WHERE household_id = ANY(demo_hh);
  SELECT array_agg(DISTINCT rs.route_id) INTO demo_routes FROM route_streets rs JOIN streets s ON s.id = rs.street_id WHERE s.is_demo
    AND NOT EXISTS (SELECT 1 FROM route_streets o JOIN streets so ON so.id = o.street_id WHERE o.route_id = rs.route_id AND NOT so.is_demo);
  DELETE FROM notifications WHERE recipient_user_id = ANY(demo_users)
     OR (related_entity_type = 'route' AND related_entity_id = ANY(demo_routes))
     OR (related_entity_type IN ('collection_event','dispute') AND recipient_user_id IN (SELECT user_id FROM user_roles WHERE role IN ('driver','dispatcher')));
  DELETE FROM disputes WHERE household_id = ANY(demo_hh);
  DELETE FROM collection_events WHERE household_id = ANY(demo_hh);
  DELETE FROM waste_requests WHERE household_id = ANY(demo_hh);
  DELETE FROM routes WHERE id = ANY(demo_routes);
  UPDATE vehicles SET operational_status = 'available' WHERE display_name LIKE '%(demo)%';
  UPDATE streets SET last_completed_collection_at = NULL WHERE is_demo;
  UPDATE households SET last_household_confirmed_collection_at = NULL WHERE id = ANY(demo_hh);
  DELETE FROM demo_payment_transactions WHERE account_id IN (SELECT id FROM demo_billing_accounts WHERE household_id = ANY(demo_hh));
  UPDATE demo_billing_accounts SET balance_uzs = -18000 WHERE household_id = ANY(demo_hh);
  INSERT INTO waste_requests (household_id, estimated_amount, created_at)
  SELECT h.id, (ARRAY['one_bag','two_to_three_bags','more']::waste_amount[])[1 + (h.house_number::int) % 3], now() - (h.house_number || ' days')::interval
  FROM households h WHERE h.id = ANY(demo_hh) AND h.house_number::int BETWEEN 1 AND 6;
  PERFORM _audit('demo_reset', 'street', NULL, '{"simulated": true}'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.demo_signal_house7()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hid uuid; rid uuid;
BEGIN
  PERFORM _require('dispatcher');
  SELECT h.id INTO hid FROM households h JOIN streets s ON s.id = h.street_id WHERE s.is_demo AND h.house_number = '7';
  IF EXISTS (SELECT 1 FROM waste_requests WHERE household_id = hid AND status IN ('open','assigned','awaiting_confirmation','disputed')) THEN
    RAISE EXCEPTION '7-xonadonda allaqachon faol so‘rov bor'; END IF;
  INSERT INTO waste_requests(household_id, estimated_amount) VALUES (hid, 'two_to_three_bags') RETURNING id INTO rid;
  PERFORM _audit('demo_signal_house7', 'waste_request', rid, '{"simulated": true}'::jsonb);
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.demo_simulate_72h()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  PERFORM _require('dispatcher');
  UPDATE collection_events e SET driver_recorded_at = driver_recorded_at - interval '73 hours'
  FROM households h JOIN streets s ON s.id = h.street_id
  WHERE e.household_id = h.id AND s.is_demo AND e.household_response = 'pending';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM _expire_confirmations();
  PERFORM _audit('demo_simulate_72h', 'collection_event', NULL, jsonb_build_object('simulated', true, 'affected', n));
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.demo_overdue_case()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid uuid; maxd int;
BEGIN
  PERFORM _require('dispatcher');
  SELECT w.id, s.maximum_wait_days INTO rid, maxd FROM waste_requests w JOIN households h ON h.id = w.household_id JOIN streets s ON s.id = h.street_id
   WHERE s.is_demo AND w.status IN ('open','assigned') ORDER BY w.created_at LIMIT 1;
  IF rid IS NULL THEN RAISE EXCEPTION 'Demo ko‘chada ochiq so‘rov yo‘q'; END IF;
  UPDATE waste_requests SET created_at = now() - ((maxd + 1) || ' days')::interval WHERE id = rid;
  PERFORM _audit('demo_overdue_case', 'waste_request', rid, '{"simulated": true}'::jsonb);
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_waste_request, public.withdraw_waste_request, public.street_demand, public.schedule_route,
  public.start_route, public.record_collection, public.report_breakdown, public.reassign_route, public.complete_route,
  public.respond_collection, public.expire_confirmations, public.update_dispute, public.mark_notifications_read, public.demo_pay,
  public.dispatcher_summary, public.operational_report, public.demo_reset, public.demo_signal_house7, public.demo_simulate_72h,
  public.demo_overdue_case FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_waste_request, public.withdraw_waste_request, public.street_demand, public.schedule_route,
  public.start_route, public.record_collection, public.report_breakdown, public.reassign_route, public.complete_route,
  public.respond_collection, public.expire_confirmations, public.update_dispute, public.mark_notifications_read, public.demo_pay,
  public.dispatcher_summary, public.operational_report, public.demo_reset, public.demo_signal_house7, public.demo_simulate_72h,
  public.demo_overdue_case TO authenticated;
