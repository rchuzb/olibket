ALTER TABLE public.ai_recommendations
  ADD COLUMN household_ids uuid[],
  ADD COLUMN plan_id uuid,
  ADD COLUMN trip_no integer,
  ADD COLUMN distance_km numeric CHECK (distance_km >= 0),
  ADD COLUMN distance_source text;
CREATE INDEX ai_recommendations_plan_idx ON public.ai_recommendations(plan_id);

CREATE FUNCTION public._trip_check(p_households uuid[], p_vehicle uuid, p_driver uuid, p_start timestamptz, p_end timestamptz) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v vehicles; kg numeric; cap numeric; n int;
BEGIN
  IF p_households IS NULL OR cardinality(p_households)=0 OR cardinality(p_households)>2000 OR p_start IS NULL OR p_end IS NULL OR p_end<=p_start THEN
    RAISE EXCEPTION 'Xonadonlar va to‘g‘ri vaqt oralig‘i kerak'; END IF;
  IF cardinality(p_households)<>(SELECT count(DISTINCT x) FROM unnest(p_households) x) THEN RAISE EXCEPTION 'Xonadon bir reysda ikki marta ko‘rsatilgan'; END IF;
  SELECT count(*) INTO n FROM households h JOIN streets s ON s.id=h.street_id WHERE h.id=ANY(p_households) AND h.active AND s.active;
  IF n<>cardinality(p_households) THEN RAISE EXCEPTION 'Faqat faol xonadonlarni tanlang'; END IF;
  IF (SELECT count(DISTINCT s.is_demo) FROM households h JOIN streets s ON s.id=h.street_id WHERE h.id=ANY(p_households))>1 THEN RAISE EXCEPTION 'DEMO va real ko‘chalarni ajrating'; END IF;
  IF EXISTS(SELECT 1 FROM route_households rh JOIN routes r ON r.id=rh.route_id WHERE rh.household_id=ANY(p_households) AND r.status IN ('scheduled','in_progress','delayed')
            AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) THEN
    RAISE EXCEPTION 'Ayrim xonadonlar tugallanmagan reysga allaqachon biriktirilgan'; END IF;
  SELECT * INTO v FROM vehicles WHERE id=p_vehicle FOR UPDATE;
  IF v.id IS NULL OR v.payload_capacity_kg IS NULL OR v.operational_status='broken' OR NOT 'household'=ANY(v.supported_waste) THEN
    RAISE EXCEPTION 'Sig‘imi ma’lum, soz va maishiy chiqindiga mos transport kerak'; END IF;
  IF NOT has_role(p_driver,'driver') THEN RAISE EXCEPTION 'Vakolatli haydovchi kerak'; END IF;
  IF EXISTS(SELECT 1 FROM routes WHERE status IN ('scheduled','in_progress','delayed') AND (vehicle_id=p_vehicle OR driver_id=p_driver)
            AND tstzrange(planned_start_at,planned_end_at)&&tstzrange(p_start,p_end)) THEN RAISE EXCEPTION 'Transport yoki haydovchi shu vaqtda band'; END IF;
  SELECT COALESCE(sum(_household_weight(x)),0) INTO kg FROM unnest(p_households) x;
  cap := v.payload_capacity_kg*(1-v.safety_margin_percent/100);
  IF kg>cap THEN RAISE EXCEPTION 'Sig‘im yetmaydi: taxminiy yuk % kg, foydali sig‘im % kg', round(kg,1), round(cap,1); END IF;
  RETURN kg;
END $$;

CREATE FUNCTION public._schedule_trip(p_households uuid[], p_vehicle uuid, p_driver uuid, p_start timestamptz, p_end timestamptz, p_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE rid uuid; sid uuid; i int := 0; u uuid; v vehicles;
BEGIN
  PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741027);
  IF p_key IS NULL THEN RAISE EXCEPTION 'Takrorlash kaliti kerak'; END IF;
  SELECT id INTO rid FROM routes WHERE idempotency_key=p_key;
  IF rid IS NOT NULL THEN RETURN rid; END IF;
  PERFORM _trip_check(p_households,p_vehicle,p_driver,p_start,p_end);
  SELECT * INTO v FROM vehicles WHERE id=p_vehicle;
  INSERT INTO routes(driver_id,vehicle_id,planned_start_at,planned_end_at,idempotency_key,created_by) VALUES(p_driver,p_vehicle,p_start,p_end,p_key,auth.uid()) RETURNING id INTO rid;
  FOR sid IN SELECT h.street_id FROM unnest(p_households) WITH ORDINALITY x(hid,o) JOIN households h ON h.id=x.hid GROUP BY h.street_id ORDER BY min(x.o) LOOP
    i := i+1; INSERT INTO route_streets(route_id,street_id,stop_order) VALUES(rid,sid,i);
  END LOOP;
  DELETE FROM route_households WHERE route_id=rid AND household_id<>ALL(p_households);
  UPDATE waste_requests SET status='assigned',assigned_route_id=rid WHERE household_id=ANY(p_households) AND status='open';
  UPDATE vehicles SET operational_status='assigned' WHERE id=p_vehicle AND operational_status='available';
  FOR u IN SELECT DISTINCT m.user_id FROM household_members m WHERE m.household_id=ANY(p_households) LOOP
    PERFORM _notify(u,'schedule','Chiqindi olib ketish rejalashtirildi','Uyingizga mashina keladi: '||_fmt(p_start)||' – '||to_char(p_end AT TIME ZONE 'Asia/Tashkent','HH24:MI')||'. Chiqindini vaqtida chiqaring.','route',rid,'schedule:'||rid||':'||u);
  END LOOP;
  PERFORM _notify(p_driver,'route_assigned','Yangi yo‘nalish biriktirildi',v.display_name||', '||_fmt(p_start)||' – '||to_char(p_end AT TIME ZONE 'Asia/Tashkent','HH24:MI'),'route',rid,'route_assigned:'||rid);
  PERFORM _audit('route_scheduled','route',rid,jsonb_build_object('households',cardinality(p_households),'vehicle',p_vehicle,'driver',p_driver,'segment',true));
  RETURN rid;
END $$;

CREATE FUNCTION public.save_daily_plan(p_plan uuid, p_trips jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t jsonb; i int; hh uuid[]; kg numeric; v vehicles; cap numeric; ss uuid[]; urgent boolean; dm boolean; n int := 0;
BEGIN
  PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741027);
  IF p_plan IS NULL OR jsonb_typeof(p_trips)<>'array' OR jsonb_array_length(p_trips) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Reja kamida bitta reysdan iborat bo‘lishi kerak'; END IF;
  IF EXISTS(SELECT 1 FROM ai_recommendations WHERE plan_id=p_plan AND status<>'draft') THEN RAISE EXCEPTION 'Bu reja allaqachon ko‘rib chiqilgan'; END IF;
  DELETE FROM ai_recommendations WHERE plan_id IS NOT NULL AND status='draft';
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_trips) e, jsonb_array_elements_text(e->'household_ids') h GROUP BY h HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Xonadon bir nechta reysga kiritilgan'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_trips) WITH ORDINALITY a(e,o) JOIN jsonb_array_elements(p_trips) WITH ORDINALITY b(e,o) ON a.o<b.o
      AND (a.e->>'vehicle_id'=b.e->>'vehicle_id' OR a.e->>'driver_id'=b.e->>'driver_id')
      AND tstzrange((a.e->>'start')::timestamptz,(a.e->>'end')::timestamptz)&&tstzrange((b.e->>'start')::timestamptz,(b.e->>'end')::timestamptz)) THEN
    RAISE EXCEPTION 'Rejadagi reyslar vaqti ustma-ust tushgan'; END IF;
  FOR t,i IN SELECT e,o::int FROM jsonb_array_elements(p_trips) WITH ORDINALITY x(e,o) LOOP
    hh := ARRAY(SELECT h::uuid FROM jsonb_array_elements_text(t->'household_ids') h);
    kg := _trip_check(hh,(t->>'vehicle_id')::uuid,(t->>'driver_id')::uuid,(t->>'start')::timestamptz,(t->>'end')::timestamptz);
    SELECT * INTO v FROM vehicles WHERE id=(t->>'vehicle_id')::uuid;
    cap := v.payload_capacity_kg*(1-v.safety_margin_percent/100);
    ss := ARRAY(SELECT h.street_id FROM unnest(hh) WITH ORDINALITY x(hid,o) JOIN households h ON h.id=x.hid GROUP BY h.street_id ORDER BY min(x.o));
    SELECT bool_or(COALESCE(last_completed_collection_at,created_at)+maximum_wait_days*interval '1 day'<=now()), bool_and(is_demo) INTO urgent, dm FROM streets WHERE id=ANY(ss);
    INSERT INTO ai_recommendations(id,street_ids,household_ids,vehicle_id,driver_id,planned_start_at,planned_end_at,estimated_kg,explanation,priority,created_by,is_demo,plan_id,trip_no,distance_km,distance_source)
    VALUES((t->>'id')::uuid,ss,hh,v.id,(t->>'driver_id')::uuid,(t->>'start')::timestamptz,(t->>'end')::timestamptz,kg,
      format('%s-reys: %s ta xonadon, %s ta ko‘cha. Taxminiy yuk %s kg, foydali sig‘im %s kg, bo‘sh qoladi %s kg. Reysdan so‘ng poligonda yuk tushiriladi. %s',
        i,cardinality(hh),cardinality(ss),round(kg,1),round(cap,1),round(cap-kg,1),CASE WHEN urgent THEN 'Majburiy xizmat muddati o‘tgan ko‘cha bor — birinchi navbatda bajaring.' ELSE 'Yuk sig‘imga mos.' END),
      CASE WHEN urgent THEN 'urgent' ELSE 'normal' END,auth.uid(),dm,p_plan,i,
      CASE WHEN jsonb_typeof(t->'distance_km')='number' AND (t->>'distance_km')::numeric>=0 THEN round((t->>'distance_km')::numeric,2) END,
      CASE WHEN jsonb_typeof(t->'distance_km')='number' THEN 'straight_line' END);
    n := n+1;
  END LOOP;
  PERFORM _audit('daily_plan_saved','daily_plan',p_plan,jsonb_build_object('trips',n));
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.review_ai_recommendation(p_id uuid, p_approve boolean, p_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a ai_recommendations; rid uuid;
BEGIN PERFORM _require('dispatcher'); SELECT * INTO a FROM ai_recommendations WHERE id=p_id FOR UPDATE; IF a.id IS NULL THEN RAISE EXCEPTION 'Tavsiya topilmadi'; END IF;
 IF a.status='approved' THEN RETURN a.route_id; END IF; IF a.status<>'draft' THEN RAISE EXCEPTION 'Tavsiya ko‘rib chiqilgan'; END IF;
 IF p_approve THEN
  -- Recompute against current data, never trust a cached estimate.
  IF a.household_ids IS NOT NULL THEN
    rid:=_schedule_trip(a.household_ids,a.vehicle_id,a.driver_id,a.planned_start_at,a.planned_end_at,a.id);
  ELSE
    PERFORM save_ai_recommendation(a.id,a.street_ids,a.vehicle_id,a.driver_id,a.planned_start_at,a.planned_end_at);
    rid:=schedule_route(a.street_ids,a.vehicle_id,a.driver_id,a.planned_start_at,a.planned_end_at,a.id);
  END IF;
 END IF;
 UPDATE ai_recommendations SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,route_id=rid,reviewed_at=now(),review_note=NULLIF(trim(p_note),'') WHERE id=p_id;
 PERFORM _audit('ai_recommendation_reviewed','ai_recommendation',p_id,jsonb_build_object('approved',p_approve,'route',rid)); RETURN rid;
END $$;

CREATE FUNCTION public.review_daily_plan(p_plan uuid, p_approve boolean, p_note text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a record; n int := 0;
BEGIN
  PERFORM _require('dispatcher');
  FOR a IN SELECT id FROM ai_recommendations WHERE plan_id=p_plan AND status='draft' ORDER BY trip_no LOOP
    PERFORM review_ai_recommendation(a.id,p_approve,p_note); n := n+1;
  END LOOP;
  IF n=0 THEN RAISE EXCEPTION 'Tasdiq kutayotgan reja topilmadi'; END IF;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.complete_route(p_route uuid, p_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r routes; unhandled int;
BEGIN
  PERFORM _require('driver');
  SELECT * INTO r FROM routes WHERE id = p_route FOR UPDATE;
  IF r.id IS NULL OR r.driver_id <> auth.uid() THEN RAISE EXCEPTION 'Bu yo‘nalish sizga biriktirilmagan' USING ERRCODE='42501'; END IF;
  IF r.status <> 'in_progress' THEN RAISE EXCEPTION 'Faqat boshlangan yo‘nalishni yakunlash mumkin'; END IF;
  SELECT count(*) INTO unhandled FROM route_households rh JOIN households h ON h.id = rh.household_id
   WHERE rh.route_id = p_route AND h.active AND NOT EXISTS (SELECT 1 FROM collection_events e WHERE e.route_id = p_route AND e.household_id = h.id);
  IF unhandled > 0 AND length(trim(COALESCE(p_note,''))) < 3 THEN
    RAISE EXCEPTION '% ta xonadon qayd etilmagan. Ularni keyingi navbatga o‘tkazish sababini yozing.', unhandled; END IF;
  UPDATE waste_requests SET status='open', assigned_route_id = NULL WHERE assigned_route_id = p_route AND status = 'assigned';
  UPDATE routes SET status='completed', actual_completed_at = now(), completion_note = NULLIF(trim(COALESCE(p_note,'')),'') WHERE id = p_route;
  UPDATE streets s SET last_completed_collection_at = now() WHERE s.id IN (SELECT street_id FROM route_streets WHERE route_id = p_route)
    AND NOT EXISTS (SELECT 1 FROM route_streets rs JOIN routes o ON o.id=rs.route_id WHERE rs.street_id=s.id AND o.id<>p_route AND o.status IN ('scheduled','in_progress','delayed'));
  UPDATE vehicles SET operational_status='available' WHERE id = r.vehicle_id AND operational_status = 'assigned';
  IF unhandled > 0 THEN
    PERFORM _notify_dispatchers('carry_forward', unhandled || ' ta xonadon keyingi navbatga o‘tkazildi', COALESCE(p_note,''), 'route', p_route, 'carry:' || p_route);
  END IF;
  PERFORM _audit('route_completed', 'route', p_route, jsonb_build_object('unhandled', unhandled, 'note', p_note));
END $$;

CREATE OR REPLACE FUNCTION public.ai_dispatch_dataset() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN PERFORM _require('dispatcher'); RETURN jsonb_build_object(
 'streets',COALESCE((SELECT jsonb_agg(x) FROM(SELECT d.*,s.neighborhood,s.is_demo,COALESCE((SELECT sum(_household_weight(h.id)) FROM households h WHERE h.street_id=s.id AND h.active),0) estimated_kg, CASE WHEN s.is_demo THEN 'demo' ELSE 'estimate' END weight_source, COALESCE(s.last_completed_collection_at,s.created_at)+s.maximum_wait_days*interval '1 day' service_due_at,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',h.id,'house_number',h.house_number,'kg',_household_weight(h.id)) ORDER BY NULLIF(substring(h.house_number from '^[0-9]+'),'')::int NULLS LAST, h.house_number)
     FROM households h WHERE h.street_id=s.id AND h.active AND NOT EXISTS(SELECT 1 FROM route_households rh JOIN routes r ON r.id=rh.route_id WHERE rh.household_id=h.id AND r.status IN ('scheduled','in_progress','delayed')
       AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=h.id))),'[]') households
   FROM street_demand() d JOIN streets s ON s.id=d.street_id WHERE s.active) x),'[]'),
 'vehicles',COALESCE((SELECT jsonb_agg(v ORDER BY v.display_name) FROM vehicles v),'[]'),
 'drivers',COALESCE((SELECT jsonb_agg(x) FROM(SELECT p.id,p.full_name FROM profiles p WHERE EXISTS(SELECT 1 FROM user_roles u WHERE u.user_id=p.id AND u.role='driver')) x),'[]'),
 'routes',COALESCE((SELECT jsonb_agg(x) FROM(SELECT r.id,r.route_number,r.driver_id,r.vehicle_id,r.status,r.planned_start_at,r.planned_end_at,r.is_demo,_route_remaining_kg(r.id) remaining_kg,(SELECT count(*) FROM route_households rh WHERE rh.route_id=r.id AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) remaining_households FROM routes r WHERE r.status IN ('scheduled','in_progress','delayed')) x),'[]'),
 'recommendations',COALESCE((SELECT jsonb_agg(x) FROM(SELECT * FROM ai_recommendations ORDER BY created_at DESC, trip_no LIMIT 100) x),'[]'),
 'incidents',COALESCE((SELECT jsonb_agg(x) FROM(SELECT b.*,r.is_demo,r.route_number,_route_remaining_kg(r.id) remaining_kg,(SELECT count(*) FROM route_households rh WHERE rh.route_id=r.id AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) remaining_households FROM breakdown_incidents b JOIN routes r ON r.id=b.route_id ORDER BY b.occurred_at DESC LIMIT 100) x),'[]'),
 'settings',(SELECT to_jsonb(e) FROM estimation_settings e LIMIT 1),
 'organization',(SELECT jsonb_build_object('name',o.name,'is_demo',o.is_demo,'depot_latitude',o.depot_latitude,'depot_longitude',o.depot_longitude,'disposal_latitude',o.disposal_latitude,'disposal_longitude',o.disposal_longitude,'disposal_name',o.disposal_name) FROM organizations o WHERE o.id=current_org())); END $$;

REVOKE EXECUTE ON FUNCTION public._trip_check(uuid[],uuid,uuid,timestamptz,timestamptz), public._schedule_trip(uuid[],uuid,uuid,timestamptz,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.save_daily_plan(uuid,jsonb), public.review_daily_plan(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_daily_plan(uuid,jsonb), public.review_daily_plan(uuid,boolean,text) TO authenticated, service_role;
SELECT public._reown_definers();