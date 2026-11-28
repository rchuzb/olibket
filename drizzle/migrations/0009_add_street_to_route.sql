CREATE OR REPLACE FUNCTION public.add_street_to_route(p_route uuid, p_street uuid, p_position int, p_key uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r routes; s streets; n int; pos int; linked int; hh record; stops text;
BEGIN
  PERFORM _require('dispatcher');
  IF p_key IS NULL THEN RAISE EXCEPTION 'Takrorlash kaliti kerak'; END IF;
  SELECT * INTO r FROM routes WHERE id=p_route FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Reys topilmadi'; END IF;
  IF EXISTS(SELECT 1 FROM audit_events WHERE action='street_added_to_route' AND entity_id=p_route AND metadata->>'key'=p_key::text) THEN
    RETURN jsonb_build_object('route',p_route,'street',p_street,'repeated',true); END IF;
  IF r.status IN ('completed','cancelled') THEN RAISE EXCEPTION 'Yakunlangan yoki bekor qilingan reysga ko‘cha qo‘shib bo‘lmaydi'; END IF;
  IF r.status='in_progress' THEN RAISE EXCEPTION 'Boshlangan reysga ko‘cha qo‘shish hozircha qo‘llab-quvvatlanmaydi. Keyingi rejalashtirilgan reysni tanlang.'; END IF;
  IF r.planned_end_at <= now() THEN RAISE EXCEPTION 'Bu reysning va’da qilingan vaqti o‘tgan. Avval yangi vaqtni belgilang.'; END IF;
  SELECT * INTO s FROM streets WHERE id=p_street AND active;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Faol ko‘cha topilmadi'; END IF;
  IF EXISTS(SELECT 1 FROM route_streets WHERE route_id=p_route AND street_id=p_street) THEN RAISE EXCEPTION '«%» allaqachon shu reysda', s.name; END IF;
  IF EXISTS(SELECT 1 FROM route_streets rs JOIN routes x ON x.id=rs.route_id WHERE rs.street_id=p_street AND x.status IN ('scheduled','in_progress','delayed') AND x.id<>p_route) THEN
    RAISE EXCEPTION '«%» boshqa tugallanmagan reysga biriktirilgan', s.name; END IF;
  SELECT count(*) INTO n FROM route_streets WHERE route_id=p_route;
  pos := LEAST(GREATEST(COALESCE(p_position, n+1),1), n+1);
  UPDATE route_streets SET stop_order = stop_order + 1000 WHERE route_id=p_route AND stop_order >= pos;
  UPDATE route_streets SET stop_order = stop_order - 999 WHERE route_id=p_route AND stop_order >= 1000;
  INSERT INTO route_streets(route_id, street_id, stop_order) VALUES (p_route, p_street, pos);
  UPDATE waste_requests w SET status='assigned', assigned_route_id=p_route
    FROM households h WHERE h.id=w.household_id AND h.street_id=p_street AND w.status='open' AND w.assigned_route_id IS NULL;
  GET DIAGNOSTICS linked = ROW_COUNT;
  FOR hh IN SELECT id FROM households WHERE street_id=p_street AND active LOOP
    PERFORM _notify_household(hh.id,'schedule','Chiqindi olib ketish rejalashtirildi',
      'Ko‘changizga mashina keladi: ' || _fmt(r.planned_start_at) || ' – ' || to_char(r.planned_end_at AT TIME ZONE 'Asia/Tashkent','HH24:MI') || '.',
      'route', p_route, 'street_added:' || p_route || ':' || hh.id);
  END LOOP;
  SELECT string_agg(st.name, ' → ' ORDER BY rs.stop_order) INTO stops FROM route_streets rs JOIN streets st ON st.id=rs.street_id WHERE rs.route_id=p_route;
  PERFORM _notify(r.driver_id,'route_updated','Reysga ko‘cha qo‘shildi', 'Yangi tartib: ' || stops, 'route', p_route, 'street_added_driver:' || p_route || ':' || p_street);
  PERFORM _audit('street_added_to_route','route',p_route,jsonb_build_object('street',p_street,'position',pos,'linked_requests',linked,'key',p_key));
  RETURN jsonb_build_object('route',p_route,'street',p_street,'position',pos,'linked_requests',linked,'repeated',false);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.add_street_to_route(uuid,uuid,int,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_street_to_route(uuid,uuid,int,uuid) TO authenticated, service_role;