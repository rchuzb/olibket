-- Additive P0: existing RPC transitions remain authoritative.
ALTER TABLE public.vehicles ADD COLUMN payload_capacity_kg numeric CHECK(payload_capacity_kg>0), ADD COLUMN current_load_kg numeric NOT NULL DEFAULT 0 CHECK(current_load_kg>=0), ADD COLUMN safety_margin_percent numeric NOT NULL DEFAULT 0 CHECK(safety_margin_percent>=0 AND safety_margin_percent<100), ADD COLUMN fuel_l_per_100km numeric CHECK(fuel_l_per_100km>=0), ADD COLUMN vehicle_type text NOT NULL DEFAULT 'household', ADD COLUMN supported_waste text[] NOT NULL DEFAULT ARRAY['household'], ADD COLUMN is_demo boolean NOT NULL DEFAULT false, ADD COLUMN assigned_mahallas text[] NOT NULL DEFAULT '{}', ADD COLUMN last_inspection_date date;
COMMENT ON COLUMN public.vehicles.capacity_note IS 'Legacy descriptive note; numeric validation uses payload_capacity_kg when configured.';
ALTER TABLE public.streets ADD COLUMN estimated_demo_weight_kg numeric CHECK(estimated_demo_weight_kg>=0), ADD CONSTRAINT demo_weight_only CHECK(estimated_demo_weight_kg IS NULL OR is_demo);
ALTER TABLE public.waste_requests ADD COLUMN estimated_weight_kg numeric CHECK(estimated_weight_kg>0), ADD COLUMN weight_source text NOT NULL DEFAULT 'estimate' CHECK(weight_source IN ('estimate','measured','historical','demo'));
CREATE TABLE public.estimation_settings (id boolean PRIMARY KEY DEFAULT true CHECK(id), one_bag_min numeric NOT NULL DEFAULT 5, one_bag_max numeric NOT NULL DEFAULT 15, two_three_min numeric NOT NULL DEFAULT 15, two_three_max numeric NOT NULL DEFAULT 40, more_min numeric NOT NULL DEFAULT 40, more_max numeric NOT NULL DEFAULT 80, unrequested_household_kg numeric NOT NULL DEFAULT 5, CHECK(one_bag_min>0 AND one_bag_max>=one_bag_min AND two_three_min>0 AND two_three_max>=two_three_min AND more_min>0 AND more_max>=more_min AND unrequested_household_kg>=0));
GRANT SELECT ON public.estimation_settings TO authenticated; GRANT ALL ON public.estimation_settings TO service_role;
ALTER TABLE public.estimation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY estimation_dispatcher ON public.estimation_settings FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
INSERT INTO public.estimation_settings(id) VALUES(true);
CREATE TABLE public.ai_recommendations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), street_ids uuid[] NOT NULL, vehicle_id uuid NOT NULL REFERENCES public.vehicles(id), driver_id uuid NOT NULL, planned_start_at timestamptz NOT NULL, planned_end_at timestamptz NOT NULL, estimated_kg numeric NOT NULL CHECK(estimated_kg>=0), explanation text NOT NULL, priority text NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','rejected')), route_id uuid REFERENCES public.routes(id), created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, review_note text, is_demo boolean NOT NULL DEFAULT false, CHECK(planned_end_at>planned_start_at));
GRANT SELECT ON public.ai_recommendations TO authenticated; GRANT ALL ON public.ai_recommendations TO service_role;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
CREATE POLICY recommendations_dispatcher ON public.ai_recommendations FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
CREATE TABLE public.breakdown_incidents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), route_id uuid NOT NULL REFERENCES public.routes(id), vehicle_id uuid NOT NULL REFERENCES public.vehicles(id), reported_by uuid NOT NULL, reason text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reassigned','repaired')), replacement_vehicle_id uuid REFERENCES public.vehicles(id), resolved_at timestamptz, repair_note text, latitude double precision CHECK(latitude BETWEEN -90 AND 90), longitude double precision CHECK(longitude BETWEEN -180 AND 180));
CREATE UNIQUE INDEX one_pending_breakdown ON public.breakdown_incidents(route_id) WHERE status='pending';
GRANT SELECT ON public.breakdown_incidents TO authenticated; GRANT ALL ON public.breakdown_incidents TO service_role;
ALTER TABLE public.breakdown_incidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY breakdown_access ON public.breakdown_incidents FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher') OR (public.has_role(auth.uid(),'driver') AND reported_by=auth.uid()));
CREATE TABLE public.vehicle_capacity_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vehicle_id uuid NOT NULL REFERENCES public.vehicles(id), route_id uuid NOT NULL REFERENCES public.routes(id), event_id uuid UNIQUE REFERENCES public.collection_events(id), action text NOT NULL CHECK(action IN ('collection','unload')), weight_kg numeric NOT NULL CHECK(weight_kg>=0), source text NOT NULL CHECK(source IN ('estimate','demo','measured')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.vehicle_capacity_records TO authenticated; GRANT ALL ON public.vehicle_capacity_records TO service_role;
ALTER TABLE public.vehicle_capacity_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY capacity_access ON public.vehicle_capacity_records FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher') OR (public.has_role(auth.uid(),'driver') AND EXISTS(SELECT 1 FROM public.routes r WHERE r.id=route_id AND r.driver_id=auth.uid())));
CREATE TABLE public.efficiency_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, period_date date NOT NULL, basis text NOT NULL CHECK(basis IN ('forecast','measured','demo')), inputs jsonb NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.efficiency_reports TO authenticated; GRANT ALL ON public.efficiency_reports TO service_role;
ALTER TABLE public.efficiency_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY efficiency_access ON public.efficiency_reports FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
CREATE TABLE public.interview_evidence(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_name text NOT NULL, interview_date date NOT NULL, respondent_role text NOT NULL, problems text NOT NULL, evidence_notes text NOT NULL, pilot_willing boolean NOT NULL DEFAULT false, pilot_conditions text, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.interview_evidence TO authenticated; GRANT ALL ON public.interview_evidence TO service_role;
ALTER TABLE public.interview_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY evidence_access ON public.interview_evidence FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
CREATE TABLE public.pilot_projects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_name text NOT NULL, representative text NOT NULL, district text NOT NULL, mahallas text NOT NULL, vehicle_id uuid REFERENCES public.vehicles(id), driver_id uuid, household_count integer NOT NULL CHECK(household_count>0), start_date date NOT NULL, duration_days integer NOT NULL CHECK(duration_days>0), baseline_metrics jsonb NOT NULL DEFAULT '{}', target_metrics jsonb NOT NULL DEFAULT '{}', actual_metrics jsonb NOT NULL DEFAULT '{}', approval_status text NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending','approved','rejected')), evidence_notes text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.pilot_projects TO authenticated; GRANT ALL ON public.pilot_projects TO service_role;
ALTER TABLE public.pilot_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY pilot_access ON public.pilot_projects FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
CREATE TABLE public.hypothesis_validation(id boolean PRIMARY KEY DEFAULT true CHECK(id), status text NOT NULL DEFAULT 'testing' CHECK(status IN ('testing','partial','confirmed','rejected')), evidence_notes text, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.hypothesis_validation TO authenticated; GRANT ALL ON public.hypothesis_validation TO service_role;
ALTER TABLE public.hypothesis_validation ENABLE ROW LEVEL SECURITY;
CREATE POLICY hypothesis_access ON public.hypothesis_validation FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'dispatcher'));
INSERT INTO public.hypothesis_validation(id) VALUES(true);
CREATE FUNCTION public._household_weight(p_household uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE(CASE WHEN s.is_demo AND s.estimated_demo_weight_kg IS NOT NULL THEN s.estimated_demo_weight_kg/NULLIF((SELECT count(*) FROM households x WHERE x.street_id=s.id AND x.active),0) END,
 (SELECT COALESCE(w.estimated_weight_kg, CASE w.estimated_amount WHEN 'one_bag' THEN (e.one_bag_min+e.one_bag_max)/2 WHEN 'two_to_three_bags' THEN (e.two_three_min+e.two_three_max)/2 ELSE (e.more_min+e.more_max)/2 END) FROM waste_requests w WHERE w.household_id=h.id AND w.status IN ('open','assigned','awaiting_confirmation','disputed') ORDER BY w.created_at DESC LIMIT 1),e.unrequested_household_kg)
 FROM households h JOIN streets s ON s.id=h.street_id CROSS JOIN estimation_settings e WHERE h.id=p_household
$$;
CREATE FUNCTION public._route_remaining_kg(p_route uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT COALESCE(sum(_household_weight(rh.household_id)),0) FROM route_households rh WHERE rh.route_id=p_route AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=p_route AND c.household_id=rh.household_id) $$;
CREATE FUNCTION public._capacity_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid; r routes; v vehicles; kg numeric;
BEGIN
 rid:=CASE WHEN TG_TABLE_NAME='routes' THEN NEW.id ELSE NEW.route_id END;
 SELECT * INTO r FROM routes WHERE id=rid; IF r.status IN ('completed','cancelled') THEN RETURN NEW; END IF;
 SELECT * INTO v FROM vehicles WHERE id=r.vehicle_id FOR UPDATE;
 IF v.payload_capacity_kg IS NULL THEN RETURN NEW; END IF;
 IF NOT 'household'=ANY(v.supported_waste) THEN RAISE EXCEPTION 'Transport maishiy chiqindi uchun mos emas'; END IF;
 kg:=_route_remaining_kg(rid)+v.current_load_kg;
 IF kg>v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN RAISE EXCEPTION 'Taxminiy yuk % kg; ruxsat etilgan sig‘im % kg. Alohida reys kerak.',round(kg,1),round(v.payload_capacity_kg*(1-v.safety_margin_percent/100),1); END IF;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER check_route_capacity AFTER INSERT OR UPDATE ON public.routes DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public._capacity_guard();
CREATE CONSTRAINT TRIGGER check_stop_capacity AFTER INSERT OR UPDATE ON public.route_streets DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public._capacity_guard();
CREATE FUNCTION public._record_load() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE vid uuid; v vehicles; kg numeric;
BEGIN
 IF NEW.driver_outcome<>'collected' THEN RETURN NEW; END IF;
 SELECT vehicle_id INTO vid FROM routes WHERE id=NEW.route_id;
 SELECT * INTO v FROM vehicles WHERE id=vid FOR UPDATE;
 kg:=COALESCE(_household_weight(NEW.household_id),0);
 IF v.payload_capacity_kg IS NOT NULL AND v.current_load_kg+kg>v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN RAISE EXCEPTION 'Mashina sig‘imi yetmaydi — avval yukni tushiring'; END IF;
 UPDATE vehicles SET current_load_kg=current_load_kg+kg WHERE id=vid;
 INSERT INTO vehicle_capacity_records(vehicle_id,route_id,event_id,action,weight_kg,source) VALUES(vid,NEW.route_id,NEW.id,'collection',kg,CASE WHEN NEW.is_demo THEN 'demo' ELSE 'estimate' END);
 RETURN NEW;
END $$;
CREATE TRIGGER record_estimated_load AFTER INSERT ON public.collection_events FOR EACH ROW EXECUTE FUNCTION public._record_load();
CREATE FUNCTION public.ai_dispatch_dataset() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM _require('dispatcher'); RETURN jsonb_build_object(
 'streets',COALESCE((SELECT jsonb_agg(x) FROM(SELECT d.*,s.neighborhood,s.is_demo,COALESCE((SELECT sum(_household_weight(h.id)) FROM households h WHERE h.street_id=s.id AND h.active),0) estimated_kg, CASE WHEN s.is_demo THEN 'demo' ELSE 'estimate' END weight_source, COALESCE(s.last_completed_collection_at,s.created_at)+s.maximum_wait_days*interval '1 day' service_due_at FROM street_demand() d JOIN streets s ON s.id=d.street_id WHERE s.active) x),'[]'),
 'vehicles',COALESCE((SELECT jsonb_agg(v ORDER BY v.display_name) FROM vehicles v),'[]'),
 'drivers',COALESCE((SELECT jsonb_agg(x) FROM(SELECT p.id,p.full_name FROM profiles p WHERE EXISTS(SELECT 1 FROM user_roles u WHERE u.user_id=p.id AND u.role='driver')) x),'[]'),
 'routes',COALESCE((SELECT jsonb_agg(x) FROM(SELECT r.id,r.route_number,r.driver_id,r.vehicle_id,r.status,r.planned_start_at,r.planned_end_at,r.is_demo,_route_remaining_kg(r.id) remaining_kg,(SELECT count(*) FROM route_households rh WHERE rh.route_id=r.id AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) remaining_households FROM routes r WHERE r.status IN ('scheduled','in_progress','delayed')) x),'[]'),
 'recommendations',COALESCE((SELECT jsonb_agg(x) FROM(SELECT * FROM ai_recommendations ORDER BY created_at DESC LIMIT 100) x),'[]'),
 'incidents',COALESCE((SELECT jsonb_agg(x) FROM(SELECT b.*,r.is_demo,r.route_number,_route_remaining_kg(r.id) remaining_kg,(SELECT count(*) FROM route_households rh WHERE rh.route_id=r.id AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) remaining_households FROM breakdown_incidents b JOIN routes r ON r.id=b.route_id ORDER BY b.occurred_at DESC LIMIT 100) x),'[]'),
 'settings',(SELECT to_jsonb(e) FROM estimation_settings e LIMIT 1)); END $$;
CREATE FUNCTION public.save_ai_recommendation(p_id uuid,p_streets uuid[],p_vehicle uuid,p_driver uuid,p_start timestamptz,p_end timestamptz) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE kg numeric; v vehicles; msg text; urgent boolean; dm boolean;
BEGIN
 PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741027);
 IF p_id IS NULL OR p_streets IS NULL OR cardinality(p_streets)=0 OR cardinality(p_streets)>20 OR p_start IS NULL OR p_end IS NULL OR p_end<=p_start THEN RAISE EXCEPTION 'Ko‘chalar va to‘g‘ri vaqt oralig‘i kerak'; END IF;
 IF EXISTS(SELECT 1 FROM ai_recommendations WHERE id=p_id AND status<>'draft') THEN RAISE EXCEPTION 'Ko‘rib chiqilgan tavsiyani tahrirlab bo‘lmaydi'; END IF;
 IF cardinality(p_streets)<>(SELECT count(DISTINCT x) FROM unnest(p_streets) x) OR (SELECT count(*) FROM streets WHERE id=ANY(p_streets) AND active)<>cardinality(p_streets) THEN RAISE EXCEPTION 'Faol va takrorlanmagan ko‘chalarni tanlang'; END IF;
 SELECT bool_and(is_demo) INTO dm FROM streets WHERE id=ANY(p_streets);
 IF EXISTS(SELECT 1 FROM streets WHERE id=ANY(p_streets) AND is_demo<>dm) THEN RAISE EXCEPTION 'DEMO va real ko‘chalarni ajrating'; END IF;
 IF EXISTS(SELECT 1 FROM route_streets rs JOIN routes r ON r.id=rs.route_id WHERE rs.street_id=ANY(p_streets) AND r.status IN ('scheduled','in_progress','delayed')) THEN RAISE EXCEPTION 'Ko‘chada tugallanmagan reys mavjud'; END IF;
 SELECT * INTO v FROM vehicles WHERE id=p_vehicle FOR UPDATE;
 IF v.id IS NULL OR v.payload_capacity_kg IS NULL OR v.operational_status='broken' OR NOT 'household'=ANY(v.supported_waste) THEN RAISE EXCEPTION 'Sig‘imi ma’lum, soz va mos transport kerak'; END IF;
 IF NOT has_role(p_driver,'driver') THEN RAISE EXCEPTION 'Vakolatli haydovchi kerak'; END IF;
 IF EXISTS(SELECT 1 FROM routes WHERE status IN ('scheduled','in_progress','delayed') AND (vehicle_id=p_vehicle OR driver_id=p_driver) AND tstzrange(planned_start_at,planned_end_at)&&tstzrange(p_start,p_end)) THEN RAISE EXCEPTION 'Transport yoki haydovchi shu vaqtda band'; END IF;
 SELECT COALESCE(sum(_household_weight(h.id)),0) INTO kg FROM households h WHERE h.street_id=ANY(p_streets) AND h.active;
 IF kg+v.current_load_kg>v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN RAISE EXCEPTION 'Sig‘im yetmaydi: % kg. Yana bir reys kerak.',round(kg+v.current_load_kg,1); END IF;
 SELECT bool_or(COALESCE(last_completed_collection_at,created_at)+maximum_wait_days*interval '1 day'<=now()) INTO urgent FROM streets WHERE id=ANY(p_streets);
 msg:=format('%s ta ko‘cha. Taxminiy yuk %s kg. Transport sig‘imi %s kg. Qolgan sig‘im %s kg. %s',cardinality(p_streets),round(kg,1),v.payload_capacity_kg,round(v.payload_capacity_kg*(1-v.safety_margin_percent/100)-v.current_load_kg-kg,1),CASE WHEN urgent THEN 'Majburiy xizmat muddati o‘tgan — birinchi navbatda bajaring.' ELSE 'Yuk sig‘imga mos.' END);
 INSERT INTO ai_recommendations(id,street_ids,vehicle_id,driver_id,planned_start_at,planned_end_at,estimated_kg,explanation,priority,created_by,is_demo) VALUES(p_id,p_streets,p_vehicle,p_driver,p_start,p_end,kg,msg,CASE WHEN urgent THEN 'urgent' ELSE 'normal' END,auth.uid(),dm) ON CONFLICT(id) DO UPDATE SET street_ids=excluded.street_ids,vehicle_id=excluded.vehicle_id,driver_id=excluded.driver_id,planned_start_at=excluded.planned_start_at,planned_end_at=excluded.planned_end_at,estimated_kg=excluded.estimated_kg,explanation=excluded.explanation,priority=excluded.priority,is_demo=excluded.is_demo;
 PERFORM _audit('ai_recommendation_saved','ai_recommendation',p_id,jsonb_build_object('estimated_kg',kg)); RETURN p_id;
END $$;
CREATE FUNCTION public.review_ai_recommendation(p_id uuid,p_approve boolean,p_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a ai_recommendations; rid uuid;
BEGIN PERFORM _require('dispatcher'); SELECT * INTO a FROM ai_recommendations WHERE id=p_id FOR UPDATE; IF a.id IS NULL THEN RAISE EXCEPTION 'Tavsiya topilmadi'; END IF;
 IF a.status='approved' THEN RETURN a.route_id; END IF; IF a.status<>'draft' THEN RAISE EXCEPTION 'Tavsiya ko‘rib chiqilgan'; END IF;
 IF p_approve THEN
 -- Recompute against current data, never trust a cached estimate.
 PERFORM save_ai_recommendation(a.id,a.street_ids,a.vehicle_id,a.driver_id,a.planned_start_at,a.planned_end_at);
 rid:=schedule_route(a.street_ids,a.vehicle_id,a.driver_id,a.planned_start_at,a.planned_end_at,a.id);
 END IF;
 UPDATE ai_recommendations SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,route_id=rid,reviewed_at=now(),review_note=NULLIF(trim(p_note),'') WHERE id=p_id;
 PERFORM _audit('ai_recommendation_reviewed','ai_recommendation',p_id,jsonb_build_object('approved',p_approve,'route',rid)); RETURN rid;
END $$;
-- Preserve the old breakdown RPC and capture its successful transition.
CREATE FUNCTION public._capture_breakdown() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NEW.status='delayed' AND OLD.status<>NEW.status AND EXISTS(SELECT 1 FROM vehicles WHERE id=NEW.vehicle_id AND operational_status='broken') THEN
 INSERT INTO breakdown_incidents(route_id,vehicle_id,reported_by,reason) VALUES(NEW.id,NEW.vehicle_id,auth.uid(),COALESCE(NEW.delay_reason,'Mashina buzildi')) ON CONFLICT(route_id) WHERE status='pending' DO NOTHING;
 END IF; RETURN NEW; END $$;
CREATE TRIGGER capture_breakdown AFTER UPDATE ON public.routes FOR EACH ROW EXECUTE FUNCTION public._capture_breakdown();
CREATE FUNCTION public.resolve_breakdown(p_incident uuid,p_vehicle uuid,p_start timestamptz,p_end timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b breakdown_incidents; v vehicles;
BEGIN PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741027); SELECT * INTO b FROM breakdown_incidents WHERE id=p_incident FOR UPDATE;
 IF b.id IS NULL OR b.status<>'pending' THEN RAISE EXCEPTION 'Ochiq nosozlik topilmadi'; END IF;
 SELECT * INTO v FROM vehicles WHERE id=p_vehicle FOR UPDATE;
 IF v.id IS NULL OR v.payload_capacity_kg IS NULL OR v.operational_status='broken' OR NOT 'household'=ANY(v.supported_waste) THEN RAISE EXCEPTION 'Sig‘imi ma’lum mos zaxira transport kerak'; END IF;
 IF _route_remaining_kg(b.route_id)+v.current_load_kg>v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN RAISE EXCEPTION 'Qolgan yuk zaxira transportga sig‘maydi'; END IF;
 PERFORM reassign_route(b.route_id,p_vehicle,p_start,p_end);
 UPDATE breakdown_incidents SET status='reassigned',replacement_vehicle_id=p_vehicle,resolved_at=now() WHERE id=p_incident;
 PERFORM _audit('breakdown_reassigned','breakdown_incident',p_incident,jsonb_build_object('replacement',p_vehicle)); END $$;
CREATE FUNCTION public.driver_unload(p_route uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r routes; v vehicles;
BEGIN PERFORM _require('driver'); SELECT * INTO r FROM routes WHERE id=p_route FOR UPDATE;
 IF r.id IS NULL OR r.driver_id<>auth.uid() OR r.status<>'in_progress' THEN RAISE EXCEPTION 'Faol biriktirilgan reys kerak'; END IF;
 SELECT * INTO v FROM vehicles WHERE id=r.vehicle_id FOR UPDATE;
 IF v.current_load_kg=0 THEN RETURN; END IF;
 INSERT INTO vehicle_capacity_records(vehicle_id,route_id,action,weight_kg,source) VALUES(v.id,r.id,'unload',v.current_load_kg,CASE WHEN r.is_demo THEN 'demo' ELSE 'estimate' END);
 UPDATE vehicles SET current_load_kg=0 WHERE id=v.id;
 PERFORM _audit('vehicle_unloaded','route',r.id,jsonb_build_object('estimated_kg',v.current_load_kg)); END $$;
CREATE FUNCTION public.configure_ai_vehicle(p_id uuid,p_capacity numeric,p_margin numeric,p_fuel numeric,p_categories text[],p_inspection date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM _require('dispatcher'); IF p_capacity IS NULL OR p_capacity<=0 OR p_margin IS NULL OR p_margin<0 OR p_margin>=100 OR p_fuel<0 OR cardinality(p_categories)=0 THEN RAISE EXCEPTION 'Transport qiymatlarini tekshiring'; END IF;
 IF EXISTS(SELECT 1 FROM routes WHERE vehicle_id=p_id AND status IN ('scheduled','in_progress','delayed')) THEN RAISE EXCEPTION 'Avval transportning tugallanmagan reyslarini yakunlang'; END IF;
 UPDATE vehicles SET payload_capacity_kg=p_capacity,safety_margin_percent=p_margin,fuel_l_per_100km=p_fuel,supported_waste=p_categories,last_inspection_date=p_inspection WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transport topilmadi'; END IF;
 PERFORM _audit('vehicle_capacity_configured','vehicle',p_id,jsonb_build_object('capacity',p_capacity,'margin',p_margin)); END $$;
CREATE FUNCTION public.save_estimation_settings(p_one_min numeric,p_one_max numeric,p_two_min numeric,p_two_max numeric,p_more_min numeric,p_more_max numeric,p_other numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM _require('dispatcher'); UPDATE estimation_settings SET one_bag_min=p_one_min,one_bag_max=p_one_max,two_three_min=p_two_min,two_three_max=p_two_max,more_min=p_more_min,more_max=p_more_max,unrequested_household_kg=p_other; PERFORM _audit('estimates_configured','settings',NULL); END $$;
CREATE FUNCTION public.save_efficiency_report(p_title text,p_date date,p_basis text,p_inputs jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid; k text; val jsonb;
BEGIN PERFORM _require('dispatcher'); IF length(trim(p_title))<3 OR p_date IS NULL OR p_basis NOT IN ('forecast','measured','demo') OR jsonb_typeof(p_inputs)<>'object' THEN RAISE EXCEPTION 'Hisobot ma’lumotlarini tekshiring'; END IF;
 FOR k,val IN SELECT * FROM jsonb_each(p_inputs) LOOP IF k NOT IN ('baselineTrips','comparisonTrips','baselineKm','comparisonKm','fuelPer100Km','fuelPrice','costPerKm','driverHours','weightKg','households') OR (val<>'null'::jsonb AND (jsonb_typeof(val)<>'number' OR val::text::numeric<0)) THEN RAISE EXCEPTION 'Hisobot qiymatlari manfiy bo‘lmagan son bo‘lishi kerak'; END IF; END LOOP;
 INSERT INTO efficiency_reports(title,period_date,basis,inputs,created_by) VALUES(trim(p_title),p_date,p_basis,p_inputs,auth.uid()) RETURNING id INTO rid; PERFORM _audit('efficiency_saved','efficiency_report',rid); RETURN rid; END $$;
CREATE FUNCTION public.save_interview(p_company text,p_date date,p_role text,p_problems text,p_evidence text,p_willing boolean,p_conditions text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid;
BEGIN PERFORM _require('dispatcher'); IF length(trim(p_company))<2 OR p_date IS NULL OR length(trim(p_role))<2 OR length(trim(p_problems))<5 OR length(trim(p_evidence))<5 THEN RAISE EXCEPTION 'Haqiqiy suhbat va dalil ma’lumotlarini kiriting'; END IF;
 INSERT INTO interview_evidence(company_name,interview_date,respondent_role,problems,evidence_notes,pilot_willing,pilot_conditions,created_by) VALUES(trim(p_company),p_date,trim(p_role),trim(p_problems),trim(p_evidence),p_willing,p_conditions,auth.uid()) RETURNING id INTO rid; PERFORM _audit('interview_saved','interview',rid); RETURN rid; END $$;
CREATE FUNCTION public.save_pilot(p_company text,p_representative text,p_district text,p_mahallas text,p_vehicle uuid,p_driver uuid,p_households integer,p_start date,p_days integer,p_evidence text,p_baseline jsonb,p_target jsonb,p_actual jsonb,p_status text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid;
BEGIN PERFORM _require('dispatcher'); IF length(trim(p_company))<2 OR length(trim(p_representative))<2 OR length(trim(p_district))<2 OR length(trim(p_mahallas))<2 OR length(trim(p_evidence))<5 OR p_start IS NULL OR p_days<=0 OR p_households<=0 OR p_status NOT IN ('pending','approved','rejected') THEN RAISE EXCEPTION 'Pilot ma’lumotlari va dalil kerak'; END IF;
 IF NOT has_role(p_driver,'driver') OR NOT EXISTS(SELECT 1 FROM vehicles WHERE id=p_vehicle) THEN RAISE EXCEPTION 'Transport va haydovchi kerak'; END IF;
 INSERT INTO pilot_projects(company_name,representative,district,mahallas,vehicle_id,driver_id,household_count,start_date,duration_days,evidence_notes,baseline_metrics,target_metrics,actual_metrics,approval_status,created_by) VALUES(p_company,p_representative,p_district,p_mahallas,p_vehicle,p_driver,p_households,p_start,p_days,p_evidence,p_baseline,p_target,p_actual,p_status,auth.uid()) RETURNING id INTO rid; PERFORM _audit('pilot_saved','pilot',rid); RETURN rid; END $$;
CREATE FUNCTION public.set_hypothesis_status(p_status text,p_evidence text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM _require('dispatcher'); IF p_status NOT IN ('testing','partial','confirmed','rejected') OR length(trim(p_evidence))<10 THEN RAISE EXCEPTION 'Holatni o‘zgartirish uchun inson kiritgan dalil kerak'; END IF;
 IF p_status='confirmed' AND ((SELECT count(*) FROM interview_evidence)<3 OR NOT EXISTS(SELECT 1 FROM interview_evidence WHERE pilot_willing) OR NOT EXISTS(SELECT 1 FROM efficiency_reports WHERE basis<>'demo')) THEN RAISE EXCEPTION '3 ta haqiqiy suhbat, pilot roziligi va real marshrut hisob-kitobi kerak'; END IF;
 UPDATE hypothesis_validation SET status=p_status,evidence_notes=trim(p_evidence),updated_by=auth.uid(),updated_at=now(); PERFORM _audit('hypothesis_reviewed','hypothesis',NULL,jsonb_build_object('status',p_status)); END $$;
REVOKE ALL ON FUNCTION public._household_weight(uuid),public._route_remaining_kg(uuid),public._capacity_guard(),public._record_load(),public._capture_breakdown() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ai_dispatch_dataset(),public.save_ai_recommendation(uuid,uuid[],uuid,uuid,timestamptz,timestamptz),public.review_ai_recommendation(uuid,boolean,text),public.resolve_breakdown(uuid,uuid,timestamptz,timestamptz),public.driver_unload(uuid),public.configure_ai_vehicle(uuid,numeric,numeric,numeric,text[],date),public.save_estimation_settings(numeric,numeric,numeric,numeric,numeric,numeric,numeric),public.save_efficiency_report(text,date,text,jsonb),public.save_interview(text,date,text,text,text,boolean,text),public.save_pilot(text,text,text,text,uuid,uuid,integer,date,integer,text,jsonb,jsonb,jsonb,text),public.set_hypothesis_status(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ai_dispatch_dataset(),public.save_ai_recommendation(uuid,uuid[],uuid,uuid,timestamptz,timestamptz),public.review_ai_recommendation(uuid,boolean,text),public.resolve_breakdown(uuid,uuid,timestamptz,timestamptz),public.driver_unload(uuid),public.configure_ai_vehicle(uuid,numeric,numeric,numeric,text[],date),public.save_estimation_settings(numeric,numeric,numeric,numeric,numeric,numeric,numeric),public.save_efficiency_report(text,date,text,jsonb),public.save_interview(text,date,text,text,text,boolean,text),public.save_pilot(text,text,text,text,uuid,uuid,integer,date,integer,text,jsonb,jsonb,jsonb,text),public.set_hypothesis_status(text,text) TO authenticated,service_role;
-- Isolated synthetic extension, no resets and no changes to existing A/B/C.
INSERT INTO public.streets(id,name,neighborhood,is_demo,demo_code,latitude,longitude,estimated_demo_weight_kg,last_completed_collection_at) VALUES
 ('22222222-0000-0000-0000-000000000001','AI DEMO A ko‘chasi','AI DEMO 1 mahalla',true,'AI-A',40.11,67.82,850,now()-interval '16 days'),
 ('22222222-0000-0000-0000-000000000002','AI DEMO B ko‘chasi','AI DEMO 1 mahalla',true,'AI-B',40.112,67.822,950,now()-interval '16 days'),
 ('22222222-0000-0000-0000-000000000003','AI DEMO C ko‘chasi','AI DEMO 2 mahalla',true,'AI-C',40.114,67.824,700,now()-interval '10 days'),
 ('22222222-0000-0000-0000-000000000004','AI DEMO D ko‘chasi','AI DEMO 2 mahalla',true,'AI-D',40.116,67.826,900,now()-interval '10 days');
INSERT INTO public.households(street_id,house_number,resident_count,is_demo,latitude,longitude) SELECT s.id,n::text,4,true,s.latitude+(n/15)*0.00008,s.longitude+(n%15)*0.00008 FROM public.streets s CROSS JOIN generate_series(1,75) n WHERE s.demo_code LIKE 'AI-%';
INSERT INTO public.waste_requests(household_id,estimated_amount,is_demo) SELECT h.id,'two_to_three_bags',true FROM public.households h JOIN public.streets s ON s.id=h.street_id WHERE s.demo_code LIKE 'AI-%' AND h.house_number::int<=53;
INSERT INTO public.vehicles(id,display_name,plate_number,capacity_note,payload_capacity_kg,is_demo,assigned_mahallas) VALUES
 ('22222222-1000-0000-0000-000000000001','AI DEMO asosiy transport','DEMO-AI-01','Sintetik pilot transporti',3200,true,ARRAY['AI DEMO 1 mahalla','AI DEMO 2 mahalla']),
 ('22222222-1000-0000-0000-000000000002','AI DEMO zaxira transport','DEMO-AI-02','Sintetik zaxira; sig‘im sozlanadi',3200,true,ARRAY['AI DEMO 1 mahalla','AI DEMO 2 mahalla']);
