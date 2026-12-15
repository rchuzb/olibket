-- ===== Tariffs =====
CREATE TABLE public.tariffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  region text NOT NULL,
  category text NOT NULL CHECK (category IN ('household_person_month','legal_entity_tonne','sanitation_delivery_tonne','landfill_tonne','special_waste_tonne')),
  amount_uzs numeric NOT NULL CHECK (amount_uzs > 0),
  unit text NOT NULL,
  vat_included boolean NOT NULL DEFAULT false,
  decision_number text NOT NULL,
  decision_date date NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  source_document_name text NOT NULL,
  source_document_path text,
  source_note text,
  is_demo boolean NOT NULL DEFAULT false,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX tariffs_org_idx ON public.tariffs(organization_id, category, effective_from DESC);

-- ===== Mahallas =====
CREATE TABLE public.mahallas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  district text,
  region text,
  active boolean NOT NULL DEFAULT true,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX mahallas_org_name_idx ON public.mahallas(organization_id, lower(name));
CREATE TABLE public.vehicle_mahallas (
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  mahalla_id uuid NOT NULL REFERENCES public.mahallas(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  PRIMARY KEY (vehicle_id, mahalla_id)
);
CREATE INDEX vehicle_mahallas_mahalla_idx ON public.vehicle_mahallas(mahalla_id);
CREATE INDEX vehicle_mahallas_org_idx ON public.vehicle_mahallas(organization_id);
ALTER TABLE public.streets ADD COLUMN mahalla_id uuid REFERENCES public.mahallas(id) ON DELETE SET NULL;
CREATE INDEX streets_mahalla_idx ON public.streets(mahalla_id);

-- ===== Special waste orders =====
CREATE TABLE public.special_waste_orders (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_number bigint GENERATED ALWAYS AS IDENTITY,
  requester_user_id uuid NOT NULL,
  customer_kind text NOT NULL CHECK (customer_kind IN ('household','business')),
  household_id uuid REFERENCES public.households(id) ON DELETE SET NULL,
  business_id uuid REFERENCES public.business_accounts(id) ON DELETE SET NULL,
  waste_type text NOT NULL CHECK (waste_type IN ('construction','bulky')),
  description text NOT NULL,
  est_volume_m3 numeric CHECK (est_volume_m3 > 0),
  est_weight_kg numeric NOT NULL CHECK (est_weight_kg > 0),
  address text NOT NULL,
  contact_phone text NOT NULL,
  preferred_date date,
  photo_paths text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','quoted','accepted','declined','scheduled','in_progress','completed','cancelled')),
  quote_uzs numeric CHECK (quote_uzs > 0),
  quote_note text,
  quoted_by uuid,
  quoted_at timestamptz,
  responded_at timestamptz,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  driver_id uuid,
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  actual_weight_kg numeric CHECK (actual_weight_kg > 0),
  closing_note text,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX special_orders_org_idx ON public.special_waste_orders(organization_id, created_at DESC);
CREATE INDEX special_orders_requester_idx ON public.special_waste_orders(requester_user_id, created_at DESC);
CREATE INDEX special_orders_driver_idx ON public.special_waste_orders(driver_id);
CREATE INDEX special_orders_vehicle_idx ON public.special_waste_orders(vehicle_id);
CREATE INDEX special_orders_household_idx ON public.special_waste_orders(household_id);
CREATE INDEX special_orders_business_idx ON public.special_waste_orders(business_id);
CREATE TABLE public.special_waste_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.special_waste_orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  note text,
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX special_order_events_order_idx ON public.special_waste_order_events(order_id, created_at);
CREATE INDEX special_order_events_org_idx ON public.special_waste_order_events(organization_id);

-- ===== Repeated visits =====
CREATE TABLE public.repeat_visits (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  visit_date date NOT NULL,
  street_id uuid REFERENCES public.streets(id) ON DELETE SET NULL,
  route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (reason IN ('capacity_full','mandatory_deadline','breakdown','special_order','access_blocked','missed_household','late_request','planning_error','not_presented','other')),
  classification text NOT NULL CHECK (classification IN ('necessary','avoidable')),
  extra_km numeric CHECK (extra_km >= 0),
  extra_minutes integer CHECK (extra_minutes >= 0),
  note text,
  is_demo boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX repeat_visits_org_idx ON public.repeat_visits(organization_id, visit_date DESC);
CREATE INDEX repeat_visits_street_idx ON public.repeat_visits(street_id);
CREATE INDEX repeat_visits_route_idx ON public.repeat_visits(route_id);

-- ===== Grants and RLS =====
GRANT SELECT ON public.tariffs, public.mahallas, public.vehicle_mahallas, public.special_waste_orders, public.special_waste_order_events, public.repeat_visits TO authenticated;
GRANT ALL ON public.tariffs, public.mahallas, public.vehicle_mahallas, public.special_waste_orders, public.special_waste_order_events, public.repeat_visits TO service_role, olib_definer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO olib_definer;
ALTER TABLE public.tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mahallas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_mahallas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_waste_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_waste_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repeat_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY tariffs_read ON public.tariffs FOR SELECT TO authenticated USING (true);
CREATE POLICY mahallas_read ON public.mahallas FOR SELECT TO authenticated USING (true);
CREATE POLICY vehicle_mahallas_read ON public.vehicle_mahallas FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()),'dispatcher')) OR (SELECT public.has_role((SELECT auth.uid()),'driver')));
CREATE POLICY special_orders_read ON public.special_waste_orders FOR SELECT TO authenticated
  USING (requester_user_id=(SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()),'dispatcher'))
     OR (driver_id=(SELECT auth.uid()) AND (SELECT public.has_role((SELECT auth.uid()),'driver'))));
CREATE POLICY special_order_events_read ON public.special_waste_order_events FOR SELECT TO authenticated
  USING (order_id IN (SELECT o.id FROM public.special_waste_orders o));
CREATE POLICY repeat_visits_read ON public.repeat_visits FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()),'dispatcher')));
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['tariffs','mahallas','vehicle_mahallas','special_waste_orders','special_waste_order_events','repeat_visits'] LOOP
    EXECUTE format('CREATE POLICY org_isolation ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('CREATE POLICY org_definer ON public.%I FOR ALL TO olib_definer USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('CREATE POLICY retired_demo_sessions_denied ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.demo_account_access_allowed()) WITH CHECK (public.demo_account_access_allowed())', t);
  END LOOP;
END $$;
-- Faster equivalents of the business read rules (same access).
DROP POLICY business_read ON public.business_accounts;
CREATE POLICY business_read ON public.business_accounts FOR SELECT TO authenticated
  USING (owner_user_id=(SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()),'dispatcher')));
DROP POLICY application_read ON public.contract_applications;
CREATE POLICY application_read ON public.contract_applications FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()),'dispatcher')) OR business_id IN (SELECT b.id FROM public.business_accounts b WHERE b.owner_user_id=(SELECT auth.uid())));

-- ===== Reference data for every organisation =====
CREATE FUNCTION public._seed_reference_tariffs() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.tariffs(organization_id,region,category,amount_uzs,unit,decision_number,decision_date,effective_from,source_document_name,source_note,is_demo)
  SELECT NEW.id,'Jizzax viloyati',c,a,u,'VII-29-144-3-0-K/26',DATE '2026-05-15',DATE '2026-05-15','Jizzax viloyati Kengashining qarori',
    'Qiymatlar va kuchga kirish sanasi tashkilot egasi tomonidan taqdim etilgan; hujjat nusxasi yuklanmagan.',NEW.is_demo
  FROM (VALUES ('household_person_month',8500,'so‘m / kishi / oy'),('legal_entity_tonne',140000,'so‘m / tonna'),
               ('sanitation_delivery_tonne',304000,'so‘m / tonna'),('landfill_tonne',34800,'so‘m / tonna')) v(c,a,u);
  RETURN NEW;
END $$;
CREATE TRIGGER organizations_seed_tariffs AFTER INSERT ON public.organizations FOR EACH ROW EXECUTE FUNCTION public._seed_reference_tariffs();
INSERT INTO public.tariffs(organization_id,region,category,amount_uzs,unit,decision_number,decision_date,effective_from,source_document_name,source_note,is_demo)
SELECT o.id,'Jizzax viloyati',c,a,u,'VII-29-144-3-0-K/26',DATE '2026-05-15',DATE '2026-05-15','Jizzax viloyati Kengashining qarori',
  'Qiymatlar va kuchga kirish sanasi tashkilot egasi tomonidan taqdim etilgan; hujjat nusxasi yuklanmagan.',o.is_demo
FROM public.organizations o, (VALUES ('household_person_month',8500,'so‘m / kishi / oy'),('legal_entity_tonne',140000,'so‘m / tonna'),
  ('sanitation_delivery_tonne',304000,'so‘m / tonna'),('landfill_tonne',34800,'so‘m / tonna')) v(c,a,u);

CREATE FUNCTION public._street_mahalla() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE mid uuid;
BEGIN
  IF NEW.mahalla_id IS NULL AND length(trim(COALESCE(NEW.neighborhood,''))) >= 2 THEN
    SELECT id INTO mid FROM public.mahallas WHERE organization_id=NEW.organization_id AND lower(name)=lower(trim(NEW.neighborhood));
    IF mid IS NULL THEN
      INSERT INTO public.mahallas(organization_id,name,is_demo) VALUES (NEW.organization_id,trim(NEW.neighborhood),NEW.is_demo)
      ON CONFLICT (organization_id, lower(name)) DO UPDATE SET name=excluded.name RETURNING id INTO mid;
    END IF;
    NEW.mahalla_id := mid;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER streets_mahalla BEFORE INSERT ON public.streets FOR EACH ROW EXECUTE FUNCTION public._street_mahalla();
INSERT INTO public.mahallas(organization_id,name,is_demo)
SELECT organization_id, trim(neighborhood), bool_and(is_demo) FROM public.streets WHERE length(trim(neighborhood))>=2 GROUP BY organization_id, trim(neighborhood)
ON CONFLICT DO NOTHING;
UPDATE public.streets s SET mahalla_id=m.id FROM public.mahallas m WHERE m.organization_id=s.organization_id AND lower(m.name)=lower(trim(s.neighborhood));
INSERT INTO public.vehicle_mahallas(vehicle_id,mahalla_id,organization_id)
SELECT v.id,m.id,v.organization_id FROM public.vehicles v CROSS JOIN LATERAL unnest(v.assigned_mahallas) n(name)
JOIN public.mahallas m ON m.organization_id=v.organization_id AND lower(m.name)=lower(trim(n.name)) ON CONFLICT DO NOTHING;
COMMENT ON COLUMN public.vehicles.assigned_mahallas IS 'Mirror of vehicle_mahallas names, kept in sync by set_vehicle_mahallas; vehicle_mahallas is the source of truth';

-- ===== Actions =====
CREATE FUNCTION public.save_tariff(p_id uuid, p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE demo boolean; tid uuid := COALESCE(p_id, gen_random_uuid());
BEGIN
  PERFORM _require('dispatcher');
  IF length(trim(COALESCE(p_data->>'region','')))<3 OR length(trim(COALESCE(p_data->>'unit','')))<2 OR length(trim(COALESCE(p_data->>'decision_number','')))<3
     OR length(trim(COALESCE(p_data->>'source_document_name','')))<3 OR NULLIF(p_data->>'decision_date','') IS NULL OR NULLIF(p_data->>'effective_from','') IS NULL THEN
    RAISE EXCEPTION 'Hudud, birlik, qaror raqami va sanasi, kuchga kirish sanasi hamda manba hujjatini kiriting';
  END IF;
  IF COALESCE(NULLIF(p_data->>'amount_uzs','')::numeric,0)<=0 THEN RAISE EXCEPTION 'Tarif miqdori musbat bo‘lishi kerak'; END IF;
  IF NULLIF(p_data->>'effective_to','') IS NOT NULL AND (p_data->>'effective_to')::date < (p_data->>'effective_from')::date THEN
    RAISE EXCEPTION 'Tugash sanasi kuchga kirish sanasidan oldin bo‘lishi mumkin emas'; END IF;
  IF NULLIF(p_data->>'source_document_path','') IS NOT NULL AND p_data->>'source_document_path' NOT LIKE current_org()::text||'/tariffs/%' THEN
    RAISE EXCEPTION 'Manba fayli yo‘li noto‘g‘ri'; END IF;
  SELECT is_demo INTO demo FROM organizations WHERE id=current_org();
  INSERT INTO tariffs(id,region,category,amount_uzs,unit,vat_included,decision_number,decision_date,effective_from,effective_to,source_document_name,source_document_path,source_note,is_demo,updated_by)
  VALUES(tid,trim(p_data->>'region'),p_data->>'category',(p_data->>'amount_uzs')::numeric,trim(p_data->>'unit'),COALESCE((p_data->>'vat_included')::boolean,false),
    trim(p_data->>'decision_number'),(p_data->>'decision_date')::date,(p_data->>'effective_from')::date,NULLIF(p_data->>'effective_to','')::date,
    trim(p_data->>'source_document_name'),NULLIF(p_data->>'source_document_path',''),NULLIF(trim(p_data->>'source_note'),''),demo,auth.uid())
  ON CONFLICT(id) DO UPDATE SET region=excluded.region,category=excluded.category,amount_uzs=excluded.amount_uzs,unit=excluded.unit,vat_included=excluded.vat_included,
    decision_number=excluded.decision_number,decision_date=excluded.decision_date,effective_from=excluded.effective_from,effective_to=excluded.effective_to,
    source_document_name=excluded.source_document_name,source_document_path=COALESCE(excluded.source_document_path,tariffs.source_document_path),
    source_note=excluded.source_note,updated_by=auth.uid(),updated_at=now();
  PERFORM _audit('tariff_saved','tariff',tid,jsonb_build_object('category',p_data->>'category','amount',p_data->>'amount_uzs'));
  RETURN tid;
END $$;

CREATE FUNCTION public.save_mahalla(p_id uuid, p_name text, p_district text, p_region text, p_active boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE demo boolean; mid uuid := COALESCE(p_id, gen_random_uuid()); old text;
BEGIN
  PERFORM _require('dispatcher');
  IF length(trim(COALESCE(p_name,'')))<2 THEN RAISE EXCEPTION 'Mahalla nomini kiriting'; END IF;
  IF EXISTS(SELECT 1 FROM mahallas WHERE lower(name)=lower(trim(p_name)) AND id<>mid) THEN RAISE EXCEPTION 'Bu nomli mahalla allaqachon mavjud'; END IF;
  SELECT is_demo INTO demo FROM organizations WHERE id=current_org();
  SELECT name INTO old FROM mahallas WHERE id=mid;
  INSERT INTO mahallas(id,name,district,region,active,is_demo) VALUES(mid,trim(p_name),NULLIF(trim(p_district),''),NULLIF(trim(p_region),''),COALESCE(p_active,true),demo)
  ON CONFLICT(id) DO UPDATE SET name=excluded.name,district=excluded.district,region=excluded.region,active=excluded.active;
  IF old IS NOT NULL AND old<>trim(p_name) THEN
    UPDATE vehicles v SET assigned_mahallas=COALESCE((SELECT array_agg(m.name ORDER BY m.name) FROM vehicle_mahallas vm JOIN mahallas m ON m.id=vm.mahalla_id WHERE vm.vehicle_id=v.id),'{}')
      WHERE v.id IN (SELECT vehicle_id FROM vehicle_mahallas WHERE mahalla_id=mid);
  END IF;
  PERFORM _audit('mahalla_saved','mahalla',mid,jsonb_build_object('name',trim(p_name)));
  RETURN mid;
END $$;

CREATE FUNCTION public.set_vehicle_mahallas(p_vehicle uuid, p_mahallas uuid[]) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  PERFORM _require('dispatcher');
  IF NOT EXISTS(SELECT 1 FROM vehicles WHERE id=p_vehicle) THEN RAISE EXCEPTION 'Mashina topilmadi'; END IF;
  IF EXISTS(SELECT 1 FROM unnest(COALESCE(p_mahallas,'{}')) x(id) WHERE NOT EXISTS(SELECT 1 FROM mahallas m WHERE m.id=x.id AND m.active)) THEN
    RAISE EXCEPTION 'Tanlangan mahalla topilmadi yoki faol emas'; END IF;
  DELETE FROM vehicle_mahallas WHERE vehicle_id=p_vehicle AND NOT (mahalla_id = ANY(COALESCE(p_mahallas,'{}')));
  INSERT INTO vehicle_mahallas(vehicle_id,mahalla_id) SELECT p_vehicle, x.id FROM unnest(COALESCE(p_mahallas,'{}')) x(id) ON CONFLICT DO NOTHING;
  UPDATE vehicles v SET assigned_mahallas=COALESCE((SELECT array_agg(m.name ORDER BY m.name) FROM vehicle_mahallas vm JOIN mahallas m ON m.id=vm.mahalla_id WHERE vm.vehicle_id=v.id),'{}') WHERE v.id=p_vehicle;
  SELECT count(*) INTO n FROM vehicle_mahallas WHERE vehicle_id=p_vehicle;
  PERFORM _audit('vehicle_mahallas_set','vehicle',p_vehicle,jsonb_build_object('count',n));
  RETURN n;
END $$;

CREATE FUNCTION public.submit_special_order(p_id uuid, p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE kind text := p_data->>'customer_kind'; hid uuid; bid uuid; demo boolean; photos text[]; p text; num bigint;
BEGIN
  IF auth.uid() IS NULL OR current_org() IS NULL OR p_id IS NULL THEN RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM special_waste_orders WHERE id=p_id) THEN
    IF EXISTS(SELECT 1 FROM special_waste_orders WHERE id=p_id AND requester_user_id=auth.uid()) THEN RETURN p_id; END IF;
    RAISE EXCEPTION 'Buyurtma topilmadi' USING ERRCODE='42501';
  END IF;
  IF kind='household' THEN
    PERFORM _require('household');
    SELECT household_id INTO hid FROM household_members WHERE user_id=auth.uid() ORDER BY household_id LIMIT 1;
    IF hid IS NULL THEN RAISE EXCEPTION 'Hisobingiz xonadonga biriktirilmagan'; END IF;
  ELSIF kind='business' THEN
    PERFORM _require('business');
    SELECT id INTO bid FROM business_accounts WHERE owner_user_id=auth.uid();
    IF bid IS NULL THEN RAISE EXCEPTION 'Avval tashkilot ma’lumotlarini kiriting'; END IF;
  ELSE RAISE EXCEPTION 'Buyurtmachi turi noto‘g‘ri'; END IF;
  IF COALESCE(p_data->>'waste_type','') NOT IN ('construction','bulky') THEN RAISE EXCEPTION 'Chiqindi turini tanlang'; END IF;
  IF length(trim(COALESCE(p_data->>'description','')))<5 OR length(trim(COALESCE(p_data->>'address','')))<5 THEN RAISE EXCEPTION 'Tavsif va manzilni to‘liq kiriting'; END IF;
  IF COALESCE(p_data->>'contact_phone','') !~ '^\+?[0-9 ()-]{7,20}$' THEN RAISE EXCEPTION 'Telefon raqami noto‘g‘ri'; END IF;
  IF COALESCE(NULLIF(p_data->>'est_weight_kg','')::numeric,0)<=0 OR COALESCE(NULLIF(p_data->>'est_weight_kg','')::numeric,0)>50000 THEN RAISE EXCEPTION 'Taxminiy og‘irlikni kiriting (kg)'; END IF;
  IF NULLIF(p_data->>'est_volume_m3','') IS NOT NULL AND (p_data->>'est_volume_m3')::numeric<=0 THEN RAISE EXCEPTION 'Hajm musbat bo‘lishi kerak'; END IF;
  IF NULLIF(p_data->>'preferred_date','') IS NOT NULL AND (p_data->>'preferred_date')::date < (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Qulay sana o‘tib ketgan'; END IF;
  SELECT COALESCE(array_agg(x),'{}') INTO photos FROM jsonb_array_elements_text(COALESCE(p_data->'photo_paths','[]'::jsonb)) x;
  IF array_length(photos,1) > 4 THEN RAISE EXCEPTION 'Ko‘pi bilan 4 ta rasm yuklash mumkin'; END IF;
  FOREACH p IN ARRAY photos LOOP
    IF p NOT LIKE current_org()::text||'/special/'||auth.uid()::text||'/'||p_id::text||'/%' OR p LIKE '%..%' THEN RAISE EXCEPTION 'Rasm yo‘li noto‘g‘ri'; END IF;
  END LOOP;
  SELECT is_demo INTO demo FROM organizations WHERE id=current_org();
  INSERT INTO special_waste_orders(id,requester_user_id,customer_kind,household_id,business_id,waste_type,description,est_volume_m3,est_weight_kg,address,contact_phone,preferred_date,photo_paths,is_demo)
  VALUES(p_id,auth.uid(),kind,hid,bid,p_data->>'waste_type',trim(p_data->>'description'),NULLIF(p_data->>'est_volume_m3','')::numeric,(p_data->>'est_weight_kg')::numeric,
    trim(p_data->>'address'),trim(p_data->>'contact_phone'),NULLIF(p_data->>'preferred_date','')::date,photos,demo)
  RETURNING order_number INTO num;
  INSERT INTO special_waste_order_events(order_id,status,actor_user_id) VALUES(p_id,'submitted',auth.uid());
  PERFORM _notify_dispatchers('special_order','Yangi maxsus chiqindi buyurtmasi','Buyurtma №'||num||' narx taklifini kutmoqda.','special_waste_order',p_id,'special:'||p_id||':submitted');
  PERFORM _audit('special_order_submitted','special_waste_order',p_id,'{}'::jsonb);
  RETURN p_id;
END $$;

CREATE FUNCTION public.special_order_action(p_id uuid, p_action text, p_data jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o special_waste_orders; v vehicles; staff boolean; owner boolean; drv boolean; nxt text; note text := NULLIF(trim(COALESCE(p_data->>'note','')),'');
  amount numeric; sched timestamptz; d uuid; w numeric;
BEGIN
  IF auth.uid() IS NULL OR current_org() IS NULL THEN RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE='42501'; END IF;
  SELECT * INTO o FROM special_waste_orders WHERE id=p_id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  staff := has_role(auth.uid(),'dispatcher');
  owner := o.requester_user_id=auth.uid();
  drv := o.driver_id=auth.uid() AND has_role(auth.uid(),'driver');
  IF NOT (staff OR owner OR drv) THEN RAISE EXCEPTION 'Buyurtma topilmadi' USING ERRCODE='42501'; END IF;

  IF p_action='quote' THEN
    IF NOT staff THEN RAISE EXCEPTION 'Narx taklifini faqat dispetcher beradi' USING ERRCODE='42501'; END IF;
    IF o.status NOT IN ('submitted','quoted') THEN RAISE EXCEPTION 'Bu holatda narx taklifini o‘zgartirib bo‘lmaydi'; END IF;
    amount := NULLIF(p_data->>'amount_uzs','')::numeric;
    IF COALESCE(amount,0)<=0 THEN RAISE EXCEPTION 'Narx musbat bo‘lishi kerak'; END IF;
    UPDATE special_waste_orders SET status='quoted',quote_uzs=amount,quote_note=note,quoted_by=auth.uid(),quoted_at=now(),updated_at=now() WHERE id=p_id;
    nxt := 'quoted';
    PERFORM _notify(o.requester_user_id,'special_order','Narx taklifi tayyor','Buyurtma №'||o.order_number||' uchun narx taklifi berildi. Qabul qiling yoki rad eting.','special_waste_order',p_id,'special:'||p_id||':quoted:'||extract(epoch from now())::bigint);
  ELSIF p_action IN ('accept','decline') THEN
    IF NOT owner THEN RAISE EXCEPTION 'Taklifga faqat buyurtmachi javob beradi' USING ERRCODE='42501'; END IF;
    nxt := 'declined';
    IF p_action='accept' THEN nxt := 'accepted'; END IF;
    IF o.status = nxt THEN RETURN o.status; END IF;
    IF o.status<>'quoted' THEN RAISE EXCEPTION 'Javob berish uchun faol narx taklifi yo‘q'; END IF;
    IF p_action='decline' AND length(COALESCE(note,''))<3 THEN RAISE EXCEPTION 'Rad etish sababini yozing'; END IF;
    UPDATE special_waste_orders SET status=nxt,responded_at=now(),updated_at=now() WHERE id=p_id;
    IF nxt='declined' THEN
      UPDATE special_waste_orders SET closing_note=note WHERE id=p_id;
      PERFORM _notify_dispatchers('special_order','Narx taklifi rad etildi','Buyurtma №'||o.order_number||'.','special_waste_order',p_id,'special:'||p_id||':declined');
    ELSE
      PERFORM _notify_dispatchers('special_order','Narx taklifi qabul qilindi','Buyurtma №'||o.order_number||' uchun mashina biriktiring.','special_waste_order',p_id,'special:'||p_id||':accepted');
    END IF;
  ELSIF p_action='assign' THEN
    IF NOT staff THEN RAISE EXCEPTION 'Mashinani faqat dispetcher biriktiradi' USING ERRCODE='42501'; END IF;
    IF o.status NOT IN ('accepted','scheduled') THEN RAISE EXCEPTION 'Mashina faqat mijoz narxni qabul qilgandan keyin biriktiriladi'; END IF;
    sched := NULLIF(p_data->>'scheduled_at','')::timestamptz; d := NULLIF(p_data->>'driver_id','')::uuid;
    IF sched IS NULL OR sched < now() - interval '5 minutes' THEN RAISE EXCEPTION 'Kelajakdagi vaqtni tanlang'; END IF;
    SELECT * INTO v FROM vehicles WHERE id=NULLIF(p_data->>'vehicle_id','')::uuid;
    IF v.id IS NULL THEN RAISE EXCEPTION 'Mashina topilmadi'; END IF;
    IF v.operational_status='broken' THEN RAISE EXCEPTION '«%» nosoz', v.display_name; END IF;
    IF NOT (o.waste_type = ANY(v.supported_waste)) THEN RAISE EXCEPTION '«%» bu turdagi chiqindini tashishga mo‘ljallanmagan', v.display_name; END IF;
    IF v.payload_capacity_kg IS NULL THEN RAISE EXCEPTION '«%» uchun yuk ko‘tarish sig‘imi kiritilmagan', v.display_name; END IF;
    IF o.est_weight_kg > v.payload_capacity_kg*(1-v.safety_margin_percent/100) THEN
      RAISE EXCEPTION 'Buyurtma og‘irligi (% kg) «%» ning xavfsiz sig‘imidan (% kg) katta', o.est_weight_kg, v.display_name, round(v.payload_capacity_kg*(1-v.safety_margin_percent/100)); END IF;
    IF d IS NULL OR NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=d AND role='driver') THEN RAISE EXCEPTION 'Haydovchi topilmadi'; END IF;
    IF EXISTS(SELECT 1 FROM routes r WHERE r.vehicle_id=v.id AND r.status IN ('scheduled','in_progress','delayed') AND sched >= r.planned_start_at AND sched < r.planned_end_at) THEN
      RAISE EXCEPTION '«%» shu vaqtda boshqa reysga biriktirilgan', v.display_name; END IF;
    IF EXISTS(SELECT 1 FROM special_waste_orders x WHERE x.vehicle_id=v.id AND x.id<>p_id AND x.status IN ('scheduled','in_progress') AND abs(extract(epoch from (x.scheduled_at-sched)))<3600) THEN
      RAISE EXCEPTION '«%» shu vaqtda boshqa maxsus buyurtmaga biriktirilgan', v.display_name; END IF;
    UPDATE special_waste_orders SET status='scheduled',vehicle_id=v.id,driver_id=d,scheduled_at=sched,updated_at=now() WHERE id=p_id;
    nxt := 'scheduled'; note := v.display_name||' · '||_fmt(sched);
    PERFORM _notify(o.requester_user_id,'special_order','Maxsus buyurtma rejalashtirildi','Buyurtma №'||o.order_number||': '||_fmt(sched)||'.','special_waste_order',p_id,'special:'||p_id||':scheduled:'||extract(epoch from sched)::bigint);
    PERFORM _notify(d,'special_order','Sizga maxsus buyurtma biriktirildi','Buyurtma №'||o.order_number||': '||o.address||', '||_fmt(sched)||'.','special_waste_order',p_id,'special:'||p_id||':driver:'||extract(epoch from sched)::bigint);
  ELSIF p_action='start' THEN
    IF NOT (staff OR drv) THEN RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE='42501'; END IF;
    IF o.status='in_progress' THEN RETURN o.status; END IF;
    IF o.status<>'scheduled' THEN RAISE EXCEPTION 'Faqat rejalashtirilgan buyurtmani boshlash mumkin'; END IF;
    IF EXISTS(SELECT 1 FROM vehicles WHERE id=o.vehicle_id AND operational_status='broken') THEN RAISE EXCEPTION 'Biriktirilgan mashina nosoz. Dispetcher boshqa mashina biriktirishi kerak.'; END IF;
    UPDATE special_waste_orders SET status='in_progress',started_at=now(),updated_at=now() WHERE id=p_id;
    nxt := 'in_progress';
    PERFORM _notify(o.requester_user_id,'special_order','Mashina yo‘lga chiqdi','Buyurtma №'||o.order_number||' bajarilmoqda.','special_waste_order',p_id,'special:'||p_id||':in_progress');
  ELSIF p_action='complete' THEN
    IF NOT (staff OR drv) THEN RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE='42501'; END IF;
    IF o.status='completed' THEN RETURN o.status; END IF;
    IF o.status<>'in_progress' THEN RAISE EXCEPTION 'Faqat boshlangan buyurtmani yakunlash mumkin'; END IF;
    w := NULLIF(p_data->>'actual_weight_kg','')::numeric;
    IF COALESCE(w,0)<=0 OR w>50000 THEN RAISE EXCEPTION 'Olib ketilgan haqiqiy og‘irlikni kiriting (kg)'; END IF;
    UPDATE special_waste_orders SET status='completed',completed_at=now(),actual_weight_kg=w,closing_note=note,updated_at=now() WHERE id=p_id;
    nxt := 'completed';
    PERFORM _notify(o.requester_user_id,'special_order','Maxsus buyurtma bajarildi','Buyurtma №'||o.order_number||': '||w||' kg olib ketildi.','special_waste_order',p_id,'special:'||p_id||':completed');
    PERFORM _notify_dispatchers('special_order','Maxsus buyurtma bajarildi','Buyurtma №'||o.order_number||': '||w||' kg.','special_waste_order',p_id,'special:'||p_id||':completed:staff');
  ELSIF p_action='cancel' THEN
    IF o.status='cancelled' THEN RETURN o.status; END IF;
    IF NOT ((owner AND o.status IN ('submitted','quoted','accepted','scheduled')) OR (staff AND o.status NOT IN ('completed','cancelled','declined'))) THEN
      RAISE EXCEPTION 'Bu holatda buyurtmani bekor qilib bo‘lmaydi'; END IF;
    IF length(COALESCE(note,''))<3 THEN RAISE EXCEPTION 'Bekor qilish sababini yozing'; END IF;
    UPDATE special_waste_orders SET status='cancelled',closing_note=note,updated_at=now() WHERE id=p_id;
    nxt := 'cancelled';
    IF owner THEN PERFORM _notify_dispatchers('special_order','Maxsus buyurtma bekor qilindi','Buyurtma №'||o.order_number||': '||note,'special_waste_order',p_id,'special:'||p_id||':cancelled');
    ELSE PERFORM _notify(o.requester_user_id,'special_order','Maxsus buyurtma bekor qilindi','Buyurtma №'||o.order_number||': '||note,'special_waste_order',p_id,'special:'||p_id||':cancelled'); END IF;
    IF o.driver_id IS NOT NULL AND o.driver_id<>auth.uid() THEN PERFORM _notify(o.driver_id,'special_order','Maxsus buyurtma bekor qilindi','Buyurtma №'||o.order_number||'.','special_waste_order',p_id,'special:'||p_id||':cancelled:driver'); END IF;
  ELSE RAISE EXCEPTION 'Noma’lum amal'; END IF;
  INSERT INTO special_waste_order_events(order_id,status,note,actor_user_id) VALUES(p_id,nxt,note,auth.uid());
  PERFORM _audit('special_order_'||p_action,'special_waste_order',p_id,jsonb_build_object('status',nxt));
  RETURN nxt;
END $$;

CREATE FUNCTION public.record_repeat_visit(p_id uuid, p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE reason text := p_data->>'reason'; cls text; demo boolean;
BEGIN
  PERFORM _require('dispatcher');
  IF p_id IS NULL OR NULLIF(p_data->>'visit_date','') IS NULL THEN RAISE EXCEPTION 'Sana kerak'; END IF;
  IF (p_data->>'visit_date')::date > (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Kelajakdagi qatnovni qayd etib bo‘lmaydi'; END IF;
  IF reason IN ('capacity_full','mandatory_deadline','breakdown','special_order','access_blocked') THEN cls := 'necessary';
  ELSIF reason IN ('missed_household','late_request','planning_error','not_presented') THEN cls := 'avoidable';
  ELSIF reason='other' THEN cls := p_data->>'classification'; END IF;
  IF cls IS NULL OR cls NOT IN ('necessary','avoidable') THEN RAISE EXCEPTION 'Sabab va toifani tanlang'; END IF;
  IF reason='other' AND length(trim(COALESCE(p_data->>'note','')))<5 THEN RAISE EXCEPTION '«Boshqa» sabab uchun izoh yozing'; END IF;
  IF NULLIF(p_data->>'street_id','') IS NULL AND NULLIF(p_data->>'route_id','') IS NULL THEN RAISE EXCEPTION 'Ko‘cha yoki reysni tanlang'; END IF;
  IF NULLIF(p_data->>'street_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM streets WHERE id=(p_data->>'street_id')::uuid) THEN RAISE EXCEPTION 'Ko‘cha topilmadi'; END IF;
  IF NULLIF(p_data->>'route_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM routes WHERE id=(p_data->>'route_id')::uuid) THEN RAISE EXCEPTION 'Reys topilmadi'; END IF;
  IF COALESCE(NULLIF(p_data->>'extra_km','')::numeric,0)<0 OR COALESCE(NULLIF(p_data->>'extra_minutes','')::numeric,0)<0 THEN RAISE EXCEPTION 'Masofa va vaqt manfiy bo‘lmaydi'; END IF;
  SELECT is_demo INTO demo FROM organizations WHERE id=current_org();
  INSERT INTO repeat_visits(id,visit_date,street_id,route_id,reason,classification,extra_km,extra_minutes,note,is_demo,created_by)
  VALUES(p_id,(p_data->>'visit_date')::date,NULLIF(p_data->>'street_id','')::uuid,NULLIF(p_data->>'route_id','')::uuid,reason,cls,
    NULLIF(p_data->>'extra_km','')::numeric,round(NULLIF(p_data->>'extra_minutes','')::numeric)::integer,NULLIF(trim(p_data->>'note'),''),demo,auth.uid())
  ON CONFLICT(id) DO NOTHING;
  PERFORM _audit('repeat_visit_recorded','repeat_visit',p_id,jsonb_build_object('reason',reason,'classification',cls));
  RETURN p_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.save_tariff(uuid,jsonb), public.save_mahalla(uuid,text,text,text,boolean), public.set_vehicle_mahallas(uuid,uuid[]),
  public.submit_special_order(uuid,jsonb), public.special_order_action(uuid,text,jsonb), public.record_repeat_visit(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_tariff(uuid,jsonb), public.save_mahalla(uuid,text,text,text,boolean), public.set_vehicle_mahallas(uuid,uuid[]),
  public.submit_special_order(uuid,jsonb), public.special_order_action(uuid,text,jsonb), public.record_repeat_visit(uuid,jsonb) TO authenticated, service_role;
SELECT public._reown_definers();

-- ===== Private files (order photos, tariff source documents) =====
CREATE POLICY olibket_files_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id='olibket-files' AND (storage.foldername(name))[1]=(SELECT public.current_org())::text AND (
    ((storage.foldername(name))[2]='special' AND (storage.foldername(name))[3]=(SELECT auth.uid())::text)
    OR ((storage.foldername(name))[2]='tariffs' AND (SELECT public.has_role((SELECT auth.uid()),'dispatcher')))));
CREATE POLICY olibket_files_read ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id='olibket-files' AND (storage.foldername(name))[1]=(SELECT public.current_org())::text AND (
    (storage.foldername(name))[2]='tariffs'
    OR (storage.foldername(name))[3]=(SELECT auth.uid())::text
    OR (SELECT public.has_role((SELECT auth.uid()),'dispatcher'))
    OR ((SELECT public.has_role((SELECT auth.uid()),'driver')) AND EXISTS(SELECT 1 FROM public.special_waste_orders o WHERE o.driver_id=(SELECT auth.uid()) AND name = ANY(o.photo_paths)))));
