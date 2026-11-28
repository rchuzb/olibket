ALTER TABLE public.streets ADD COLUMN demo_code text, ADD COLUMN preparation_lead_minutes integer NOT NULL DEFAULT 15, ADD COLUMN preparation_instruction_confirmed boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX streets_demo_code_unique ON public.streets(demo_code) WHERE demo_code IS NOT NULL;
UPDATE public.streets SET demo_code='A', name='Namuna A ko‘chasi', neighborhood='Jizzax — xayoliy namuna mahallasi', latitude=40.1258, longitude=67.8374 WHERE id='11111111-0000-0000-0000-000000000001' AND is_demo;
INSERT INTO public.streets(id,name,neighborhood,latitude,longitude,is_demo,demo_code) VALUES
('11111111-0000-0000-0000-000000000002','Namuna B ko‘chasi','Jizzax — xayoliy namuna mahallasi',40.1290,67.8430,true,'B'),
('11111111-0000-0000-0000-000000000003','Namuna C ko‘chasi','Jizzax — xayoliy namuna mahallasi',40.1266,67.8386,true,'C');
ALTER TABLE public.households ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
UPDATE public.households h SET is_demo=s.is_demo FROM public.streets s WHERE s.id=h.street_id;
INSERT INTO public.households(street_id,house_number,resident_count,is_demo,latitude,longitude)
SELECT s.id,n::text,1+n%5,true,s.latitude + (floor((n-1)/2.0)-2)*0.00024 + CASE WHEN n%2=0 THEN 0.00006 ELSE -0.00006 END,s.longitude + CASE WHEN n%2=0 THEN 0.00018 ELSE -0.00018 END + (floor((n-1)/2.0)-2)*0.00007 FROM public.streets s CROSS JOIN generate_series(1,10) n WHERE s.demo_code IN ('B','C');
UPDATE public.households h SET latitude=s.latitude + (floor((h.house_number::int-1)/2.0)-2)*0.00024 + CASE WHEN h.house_number::int%2=0 THEN 0.00006 ELSE -0.00006 END, longitude=s.longitude + CASE WHEN h.house_number::int%2=0 THEN 0.00018 ELSE -0.00018 END + (floor((h.house_number::int-1)/2.0)-2)*0.00007 FROM public.streets s WHERE s.id=h.street_id AND s.demo_code='A';
ALTER TABLE public.routes ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
UPDATE public.routes r SET is_demo=true WHERE EXISTS (SELECT 1 FROM public.route_streets rs JOIN public.streets s ON s.id=rs.street_id WHERE rs.route_id=r.id AND s.is_demo) AND NOT EXISTS (SELECT 1 FROM public.route_streets rs JOIN public.streets s ON s.id=rs.street_id WHERE rs.route_id=r.id AND NOT s.is_demo);
INSERT INTO public.waste_requests(household_id,estimated_amount,created_at) SELECT h.id,'two_to_three_bags',now()-interval '2 days' FROM public.households h JOIN public.streets s ON s.id=h.street_id WHERE (s.demo_code='B' AND h.house_number::int<=3) OR (s.demo_code='C' AND h.house_number::int<=6);
CREATE FUNCTION public._seed_demo_commitment() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid; did uuid; vid uuid;
BEGIN
SELECT user_id INTO did FROM user_roles WHERE role='driver' ORDER BY id LIMIT 1;
SELECT id INTO vid FROM vehicles WHERE display_name LIKE '%(demo)%' ORDER BY id LIMIT 1;
IF did IS NULL OR vid IS NULL THEN RETURN; END IF;
IF EXISTS (SELECT 1 FROM routes r JOIN route_streets rs ON rs.route_id=r.id JOIN streets s ON s.id=rs.street_id WHERE s.demo_code='B' AND r.status IN ('scheduled','in_progress','delayed')) THEN RETURN; END IF;
INSERT INTO routes(driver_id,vehicle_id,planned_start_at,planned_end_at,created_by,is_demo) VALUES(did,vid,now()-interval '3 hours',now()-interval '1 hour',COALESCE(auth.uid(),did),true) RETURNING id INTO rid;
INSERT INTO route_streets(route_id,street_id,stop_order) SELECT rid,id,1 FROM streets WHERE demo_code='B';
UPDATE waste_requests w SET status='assigned',assigned_route_id=rid FROM households h JOIN streets s ON s.id=h.street_id WHERE w.household_id=h.id AND s.demo_code='B' AND w.status='open';
END $$;
REVOKE ALL ON FUNCTION public._seed_demo_commitment() FROM PUBLIC,anon,authenticated;
SELECT public._seed_demo_commitment();
CREATE OR REPLACE FUNCTION public.demo_signal_house7() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE hid uuid; rid uuid;
BEGIN
PERFORM _require('dispatcher'); SELECT h.id INTO hid FROM households h JOIN streets s ON s.id=h.street_id WHERE s.is_demo AND s.demo_code='A' AND h.house_number='7';
PERFORM 1 FROM households WHERE id=hid FOR UPDATE;
SELECT id INTO rid FROM waste_requests WHERE household_id=hid AND status IN ('open','assigned','awaiting_confirmation','disputed'); IF rid IS NOT NULL THEN RETURN rid; END IF;
INSERT INTO waste_requests(household_id,estimated_amount) VALUES(hid,'two_to_three_bags') RETURNING id INTO rid; PERFORM _audit('demo_signal_house7','waste_request',rid,'{"simulated":true}'); RETURN rid;
END $$;
CREATE OR REPLACE FUNCTION public.demo_reset() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE hh uuid[]; rr uuid[]; ee uuid[]; dd uuid[];
BEGIN
PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741026);
IF EXISTS(SELECT 1 FROM route_streets rs JOIN streets s ON s.id=rs.street_id WHERE s.is_demo AND EXISTS(SELECT 1 FROM route_streets o JOIN streets os ON os.id=o.street_id WHERE o.route_id=rs.route_id AND NOT os.is_demo)) THEN RAISE EXCEPTION 'Haqiqiy va demo ko‘chalar bir reysda: avval ularni ajrating. Hech narsa tiklanmadi.'; END IF;
SELECT array_agg(h.id) INTO hh FROM households h JOIN streets s ON s.id=h.street_id WHERE s.is_demo;
SELECT array_agg(DISTINCT rs.route_id) INTO rr FROM route_streets rs JOIN streets s ON s.id=rs.street_id WHERE s.is_demo;
SELECT array_agg(id) INTO ee FROM collection_events WHERE household_id=ANY(hh);
SELECT array_agg(id) INTO dd FROM disputes WHERE household_id=ANY(hh);
DELETE FROM notifications WHERE (related_entity_type='route' AND related_entity_id=ANY(rr)) OR (related_entity_type='collection_event' AND related_entity_id=ANY(ee)) OR (related_entity_type='dispute' AND related_entity_id=ANY(dd));
DELETE FROM disputes WHERE household_id=ANY(hh);
DELETE FROM collection_events WHERE household_id=ANY(hh);
DELETE FROM waste_requests WHERE household_id=ANY(hh);
DELETE FROM routes WHERE id=ANY(rr);
UPDATE vehicles SET operational_status='available' WHERE display_name LIKE '%(demo)%' AND NOT EXISTS(SELECT 1 FROM routes r WHERE r.vehicle_id=vehicles.id AND r.status IN ('scheduled','in_progress','delayed'));
UPDATE streets SET last_completed_collection_at=NULL WHERE is_demo;
UPDATE households SET last_household_confirmed_collection_at=NULL,active=true WHERE id=ANY(hh);
DELETE FROM demo_payment_transactions WHERE account_id IN(SELECT id FROM demo_billing_accounts WHERE household_id=ANY(hh));
UPDATE demo_billing_accounts SET balance_uzs=-18000 WHERE household_id=ANY(hh);
INSERT INTO waste_requests(household_id,estimated_amount,created_at) SELECT h.id,'two_to_three_bags',now()-(h.house_number::int||' days')::interval FROM households h JOIN streets s ON s.id=h.street_id WHERE s.is_demo AND ((s.demo_code IN ('A','C') AND h.house_number::int<=6) OR (s.demo_code='B' AND h.house_number::int<=3));
PERFORM _seed_demo_commitment(); PERFORM _audit('demo_reset','street',NULL,'{"simulated":true,"streets":3}');
END $$;