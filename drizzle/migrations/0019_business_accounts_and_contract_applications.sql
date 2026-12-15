CREATE TABLE public.business_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id uuid UNIQUE,
  name text NOT NULL,
  org_type text NOT NULL CHECK (org_type IN ('yatt','mchj','other')),
  stir text NOT NULL CHECK (stir ~ '^[0-9]{9}$' OR stir ~ '^[0-9]{14}$'),
  activity text NOT NULL,
  legal_address text NOT NULL,
  service_address text NOT NULL,
  representative text NOT NULL,
  phone text NOT NULL,
  email text,
  est_volume_m3 numeric CHECK (est_volume_m3 > 0),
  est_weight_kg numeric CHECK (est_weight_kg > 0),
  frequency text NOT NULL CHECK (frequency IN ('daily','twice_weekly','weekly','biweekly','monthly','on_request')),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_accounts_org_idx ON public.business_accounts(organization_id);
CREATE TABLE public.contract_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT public.current_org() REFERENCES public.organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.business_accounts(id) ON DELETE CASCADE,
  application_number bigint GENERATED ALWAYS AS IDENTITY,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_review','needs_fix','draft','awaiting_signature','active','cancelled')),
  waste_category text NOT NULL CHECK (waste_category IN ('household_like','packaging','food','construction','bulky','other')),
  frequency text NOT NULL CHECK (frequency IN ('daily','twice_weekly','weekly','biweekly','monthly','on_request')),
  est_weight_kg numeric NOT NULL CHECK (est_weight_kg > 0),
  service_address text NOT NULL,
  note text,
  staff_note text,
  tariff_uzs_per_tonne numeric CHECK (tariff_uzs_per_tonne > 0),
  start_date date,
  duration_months integer CHECK (duration_months BETWEEN 1 AND 60),
  signing_record text,
  is_demo boolean NOT NULL DEFAULT false,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contract_applications_org_idx ON public.contract_applications(organization_id);
CREATE INDEX contract_applications_business_idx ON public.contract_applications(business_id);
GRANT SELECT ON public.business_accounts, public.contract_applications TO authenticated;
GRANT ALL ON public.business_accounts, public.contract_applications TO service_role, olib_definer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO olib_definer;
ALTER TABLE public.business_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY business_read ON public.business_accounts FOR SELECT TO authenticated
  USING (owner_user_id=auth.uid() OR public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY application_read ON public.contract_applications FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'dispatcher') OR EXISTS(SELECT 1 FROM public.business_accounts b WHERE b.id=business_id AND b.owner_user_id=auth.uid()));
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['business_accounts','contract_applications'] LOOP
    EXECUTE format('CREATE POLICY org_isolation ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('CREATE POLICY org_definer ON public.%I FOR ALL TO olib_definer USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('CREATE POLICY retired_demo_sessions_denied ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.demo_account_access_allowed()) WITH CHECK (public.demo_account_access_allowed())', t);
  END LOOP;
END $$;

CREATE FUNCTION public.save_business_account(p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE bid uuid; demo boolean;
BEGIN
  PERFORM _require('business');
  IF length(trim(COALESCE(p_data->>'name','')))<3 OR length(trim(COALESCE(p_data->>'activity','')))<3
     OR length(trim(COALESCE(p_data->>'legal_address','')))<5 OR length(trim(COALESCE(p_data->>'service_address','')))<5
     OR length(trim(COALESCE(p_data->>'representative','')))<3 OR COALESCE(p_data->>'phone','') !~ '^\+?[0-9 ()-]{7,20}$' THEN
    RAISE EXCEPTION 'Tashkilot nomi, faoliyat turi, manzillar, mas’ul shaxs va telefonni to‘liq kiriting';
  END IF;
  IF COALESCE(p_data->>'stir','') !~ '^([0-9]{9}|[0-9]{14})$' THEN RAISE EXCEPTION 'STIR 9 ta raqam (yoki JSHSHIR 14 ta raqam) bo‘lishi kerak'; END IF;
  IF NULLIF(trim(p_data->>'email'),'') IS NOT NULL AND p_data->>'email' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Email manzili noto‘g‘ri'; END IF;
  SELECT is_demo INTO demo FROM organizations WHERE id=current_org();
  INSERT INTO business_accounts(owner_user_id,name,org_type,stir,activity,legal_address,service_address,representative,phone,email,est_volume_m3,est_weight_kg,frequency,is_demo)
  VALUES(auth.uid(),trim(p_data->>'name'),p_data->>'org_type',p_data->>'stir',trim(p_data->>'activity'),trim(p_data->>'legal_address'),trim(p_data->>'service_address'),
    trim(p_data->>'representative'),trim(p_data->>'phone'),NULLIF(trim(p_data->>'email'),''),NULLIF(p_data->>'est_volume_m3','')::numeric,NULLIF(p_data->>'est_weight_kg','')::numeric,p_data->>'frequency',demo)
  ON CONFLICT(owner_user_id) DO UPDATE SET name=excluded.name,org_type=excluded.org_type,stir=excluded.stir,activity=excluded.activity,legal_address=excluded.legal_address,
    service_address=excluded.service_address,representative=excluded.representative,phone=excluded.phone,email=excluded.email,est_volume_m3=excluded.est_volume_m3,
    est_weight_kg=excluded.est_weight_kg,frequency=excluded.frequency,updated_at=now()
  RETURNING id INTO bid;
  PERFORM _audit('business_saved','business_account',bid,'{}'::jsonb);
  RETURN bid;
END $$;

CREATE FUNCTION public.submit_contract_application(p_id uuid, p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b business_accounts; a contract_applications;
BEGIN
  PERFORM _require('business');
  SELECT * INTO b FROM business_accounts WHERE owner_user_id=auth.uid();
  IF b.id IS NULL THEN RAISE EXCEPTION 'Avval tashkilot ma’lumotlarini kiriting'; END IF;
  IF p_id IS NULL OR length(trim(COALESCE(p_data->>'service_address','')))<5 OR COALESCE(NULLIF(p_data->>'est_weight_kg','')::numeric,0)<=0 THEN
    RAISE EXCEPTION 'Xizmat manzili va taxminiy og‘irlikni kiriting';
  END IF;
  SELECT * INTO a FROM contract_applications WHERE id=p_id FOR UPDATE;
  IF a.id IS NOT NULL THEN
    IF a.business_id<>b.id THEN RAISE EXCEPTION 'Ariza topilmadi' USING ERRCODE='42501'; END IF;
    IF a.status<>'needs_fix' THEN RETURN a.id; END IF;
    UPDATE contract_applications SET status='submitted',waste_category=p_data->>'waste_category',frequency=p_data->>'frequency',est_weight_kg=(p_data->>'est_weight_kg')::numeric,
      service_address=trim(p_data->>'service_address'),note=NULLIF(trim(p_data->>'note'),''),updated_at=now() WHERE id=p_id;
  ELSE
    INSERT INTO contract_applications(id,business_id,waste_category,frequency,est_weight_kg,service_address,note,is_demo)
    VALUES(p_id,b.id,p_data->>'waste_category',p_data->>'frequency',(p_data->>'est_weight_kg')::numeric,trim(p_data->>'service_address'),NULLIF(trim(p_data->>'note'),''),b.is_demo);
  END IF;
  PERFORM _notify_dispatchers('contract','Yangi shartnoma arizasi',b.name||' shartnoma arizasini yubordi.','contract_application',p_id,'contract:'||p_id||':submitted:'||extract(epoch from now())::bigint);
  PERFORM _audit('contract_submitted','contract_application',p_id,'{}'::jsonb);
  RETURN p_id;
END $$;

CREATE FUNCTION public.review_contract_application(p_id uuid, p_status text, p_note text, p_tariff numeric, p_start date, p_months integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a contract_applications; b business_accounts; note text := NULLIF(trim(COALESCE(p_note,'')),'');
BEGIN
  SELECT * INTO a FROM contract_applications WHERE id=p_id FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Ariza topilmadi'; END IF;
  SELECT * INTO b FROM business_accounts WHERE id=a.business_id;
  IF p_status='cancelled' AND b.owner_user_id=auth.uid() AND has_role(auth.uid(),'business') THEN
    IF a.status IN ('active','cancelled') THEN RAISE EXCEPTION 'Bu arizani bekor qilib bo‘lmaydi'; END IF;
  ELSE
    PERFORM _require('dispatcher');
    IF NOT ((a.status='submitted' AND p_status IN ('in_review','cancelled'))
         OR (a.status='in_review' AND p_status IN ('needs_fix','draft','cancelled'))
         OR (a.status='draft' AND p_status IN ('awaiting_signature','needs_fix','cancelled'))
         OR (a.status='awaiting_signature' AND p_status IN ('active','cancelled'))
         OR (a.status='active' AND p_status='cancelled')) THEN
      RAISE EXCEPTION 'Bu holatdan tanlangan holatga o‘tib bo‘lmaydi';
    END IF;
  END IF;
  IF p_status IN ('needs_fix','cancelled') AND length(COALESCE(note,''))<3 THEN RAISE EXCEPTION 'Sababni yozing'; END IF;
  IF p_status='draft' AND (COALESCE(p_tariff,0)<=0 OR p_start IS NULL OR p_months IS NULL OR p_months NOT BETWEEN 1 AND 60) THEN
    RAISE EXCEPTION 'Loyiha uchun tarif, boshlanish sanasi va muddat kerak';
  END IF;
  IF p_status='active' AND length(COALESCE(note,''))<5 THEN RAISE EXCEPTION 'Vakolatli imzolash qaydini kiriting (hujjat raqami va sanasi)'; END IF;
  UPDATE contract_applications SET status=p_status,
    staff_note=CASE WHEN p_status='active' THEN staff_note ELSE COALESCE(note,staff_note) END,
    signing_record=CASE WHEN p_status='active' THEN note ELSE signing_record END,
    tariff_uzs_per_tonne=CASE WHEN p_status='draft' THEN p_tariff ELSE tariff_uzs_per_tonne END,
    start_date=CASE WHEN p_status='draft' THEN p_start ELSE start_date END,
    duration_months=CASE WHEN p_status='draft' THEN p_months ELSE duration_months END,
    reviewed_by=CASE WHEN has_role(auth.uid(),'dispatcher') THEN auth.uid() ELSE reviewed_by END, updated_at=now()
  WHERE id=p_id;
  IF b.owner_user_id IS NOT NULL AND b.owner_user_id<>auth.uid() THEN
    PERFORM _notify(b.owner_user_id,'contract','Shartnoma arizasi holati o‘zgardi','Ariza №'||a.application_number||' holati yangilandi.','contract_application',p_id,'contract:'||p_id||':'||p_status||':'||extract(epoch from now())::bigint);
  ELSIF b.owner_user_id=auth.uid() THEN
    PERFORM _notify_dispatchers('contract','Shartnoma arizasi bekor qilindi',b.name||': '||COALESCE(note,''),'contract_application',p_id,'contract:'||p_id||':cancelled');
  END IF;
  PERFORM _audit('contract_reviewed','contract_application',p_id,jsonb_build_object('status',p_status));
END $$;

REVOKE EXECUTE ON FUNCTION public.save_business_account(jsonb), public.submit_contract_application(uuid,jsonb), public.review_contract_application(uuid,text,text,numeric,date,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_business_account(jsonb), public.submit_contract_application(uuid,jsonb), public.review_contract_application(uuid,text,text,numeric,date,integer) TO authenticated, service_role;

CREATE FUNCTION public.provision_demo_extras(p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE org uuid; bid uuid;
BEGIN
  SELECT m.organization_id INTO org FROM organization_members m JOIN organizations o ON o.id=m.organization_id AND o.is_demo WHERE m.user_id=p_user;
  IF org IS NULL OR EXISTS(SELECT 1 FROM business_accounts WHERE organization_id=org) THEN RAISE EXCEPTION 'Demo muhiti yaroqsiz'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',p_user,'role','authenticated')::text, true);
  INSERT INTO user_roles(user_id,role,organization_id) VALUES (p_user,'business',org),(p_user,'admin',org);
  INSERT INTO business_accounts(organization_id,name,org_type,stir,activity,legal_address,service_address,representative,phone,est_weight_kg,frequency,is_demo)
    VALUES(org,'DEMO «Namuna savdo» YATT','yatt','000000001','Oziq-ovqat do‘koni (namuna)','DEMO manzil, Navbahor mahallasi, 1-uy','DEMO manzil, Bog‘ ko‘chasi, 12-do‘kon','DEMO vakil','+998 00 000 00 01',120,'weekly',true)
    RETURNING id INTO bid;
  INSERT INTO contract_applications(organization_id,business_id,waste_category,frequency,est_weight_kg,service_address,note,is_demo)
    VALUES(org,bid,'packaging','weekly',120,'DEMO manzil, Bog‘ ko‘chasi, 12-do‘kon','Namunaviy ariza (DEMO)',true);
END $$;
REVOKE EXECUTE ON FUNCTION public.provision_demo_extras(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_demo_extras(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public._reown_definers() RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace='public'::regnamespace AND p.prosecdef AND pg_get_userbyid(p.proowner)<>'olib_definer'
      AND p.proname NOT IN ('has_role','is_household_member','driver_sees_household','household_sees_route','demo_account_access_allowed','handle_new_user','reject_retired_demo_mutation','current_org','same_org_user','_ensure_org_member','provision_demo_org','provision_demo_extras','purge_expired_demo_orgs','active_demo_org_count')
  LOOP EXECUTE format('ALTER FUNCTION %s OWNER TO olib_definer', f.sig); END LOOP;
END $$;
SELECT public._reown_definers();