DO $$
DECLARE d text; n text;
  a1 text := 'IF o.est_weight_kg > v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN
      RAISE EXCEPTION ''Buyurtma og‘irligi (% kg) «%» ning xavfsiz sig‘imidan (% kg) katta'', o.est_weight_kg, v.display_name, round(v.payload_capacity_kg*(1-v.safety_margin_percent/100)); END IF;';
  b1 text := 'IF o.est_weight_kg > v.payload_capacity_kg*(1-v.safety_margin_percent/100) - v.current_load_kg THEN
      RAISE EXCEPTION ''Buyurtma og‘irligi (% kg) «%» ning bo‘sh xavfsiz sig‘imidan (% kg) katta'', o.est_weight_kg, v.display_name, greatest(0, round(v.payload_capacity_kg*(1-v.safety_margin_percent/100) - v.current_load_kg)); END IF;
    PERFORM pg_advisory_xact_lock(hashtext(x)) FROM unnest(ARRAY[v.id::text, d::text]) x ORDER BY x;';
  a2 text := 'UPDATE special_waste_orders SET status=''scheduled'',vehicle_id=v.id';
  b2 text := 'IF EXISTS(SELECT 1 FROM routes r WHERE r.driver_id=d AND r.status IN (''scheduled'',''in_progress'',''delayed'') AND sched >= r.planned_start_at AND sched < r.planned_end_at) THEN
      RAISE EXCEPTION ''Haydovchi shu vaqtda boshqa reysga biriktirilgan''; END IF;
    IF EXISTS(SELECT 1 FROM special_waste_orders x WHERE x.driver_id=d AND x.id<>p_id AND x.status IN (''scheduled'',''in_progress'') AND abs(extract(epoch from (x.scheduled_at-sched)))<3600) THEN
      RAISE EXCEPTION ''Haydovchi shu vaqtda boshqa maxsus buyurtmaga biriktirilgan''; END IF;
    UPDATE special_waste_orders SET status=''scheduled'',vehicle_id=v.id';
  a3 text := 'UPDATE special_waste_orders SET status=''in_progress'',started_at=now()';
  b3 text := 'IF EXISTS(SELECT 1 FROM vehicles x WHERE x.id=o.vehicle_id AND o.est_weight_kg > x.payload_capacity_kg*(1-x.safety_margin_percent/100) - x.current_load_kg) THEN
      RAISE EXCEPTION ''Mashinada bu buyurtma uchun bo‘sh xavfsiz sig‘im yetarli emas. Avval yukni tushiring yoki dispetcherga murojaat qiling.''; END IF;
    UPDATE special_waste_orders SET status=''in_progress'',started_at=now()';
BEGIN
  d := pg_get_functiondef('public.special_order_action(uuid,text,jsonb)'::regprocedure);
  n := replace(replace(replace(d, a1, b1), a2, b2), a3, b3);
  IF position(b1 in n)=0 OR position(b2 in n)=0 OR position(b3 in n)=0 THEN RAISE EXCEPTION 'pattern not found'; END IF;
  EXECUTE n;
END $$;
SELECT public._reown_definers();