DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='olib_definer') THEN CREATE ROLE olib_definer NOLOGIN INHERIT; END IF; END $$;
GRANT olib_definer TO postgres;
GRANT authenticated TO olib_definer;
GRANT USAGE, CREATE ON SCHEMA public TO olib_definer;

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'business';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'admin';

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  is_demo boolean NOT NULL DEFAULT false,
  expires_at timestamptz,
  depot_latitude double precision,
  depot_longitude double precision,
  disposal_latitude double precision,
  disposal_longitude double precision,
  disposal_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT demo_org_expires CHECK (NOT is_demo OR expires_at IS NOT NULL)
);
CREATE TABLE public.organization_members (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX organization_members_org_idx ON public.organization_members(organization_id);
CREATE INDEX organizations_demo_expiry_idx ON public.organizations(expires_at) WHERE is_demo;
GRANT SELECT ON public.organizations, public.organization_members TO authenticated;
GRANT ALL ON public.organizations, public.organization_members TO service_role, olib_definer;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

INSERT INTO public.organizations(id, name) VALUES ('00000000-0000-4000-8000-000000000001', 'OlibKet pilot');
INSERT INTO public.organization_members(user_id, organization_id) SELECT id, '00000000-0000-4000-8000-000000000001' FROM public.profiles;

CREATE FUNCTION public.current_org() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT m.organization_id FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
  WHERE m.user_id=auth.uid() AND (o.expires_at IS NULL OR o.expires_at>now())
    AND NOT EXISTS(SELECT 1 FROM public.retired_demo_accounts d WHERE d.user_id=auth.uid());
$$;
CREATE FUNCTION public.same_org_user(_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS(SELECT 1 FROM public.organization_members m WHERE m.user_id=_user AND m.organization_id=public.current_org());
$$;
REVOKE EXECUTE ON FUNCTION public.current_org(), public.same_org_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_org(), public.same_org_user(uuid) TO authenticated, service_role;

CREATE POLICY org_read ON public.organizations FOR SELECT TO authenticated USING (id=(SELECT public.current_org()));
CREATE POLICY org_definer ON public.organizations FOR ALL TO olib_definer USING (id=(SELECT public.current_org())) WITH CHECK (id=(SELECT public.current_org()));
CREATE POLICY member_read ON public.organization_members FOR SELECT TO authenticated
  USING (user_id=auth.uid() OR (organization_id=(SELECT public.current_org()) AND public.has_role(auth.uid(),'dispatcher')));
CREATE POLICY org_definer ON public.organization_members FOR ALL TO olib_definer USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()));

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ai_recommendations','audit_events','breakdown_incidents','collection_corrections','collection_events','demo_billing_accounts','demo_payment_transactions','disputes','efficiency_reports','estimation_settings','household_members','households','hypothesis_validation','interview_evidence','notification_deliveries','notifications','operational_imports','pilot_projects','route_households','route_streets','routes','service_tickets','streets','user_roles','vehicle_capacity_records','vehicles','waste_requests'] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN organization_id uuid NOT NULL DEFAULT ''00000000-0000-4000-8000-000000000001'' REFERENCES public.organizations(id) ON DELETE CASCADE', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN organization_id SET DEFAULT public.current_org()', t);
    EXECUTE format('CREATE INDEX %I ON public.%I(organization_id)', t||'_org_idx', t);
    EXECUTE format('CREATE POLICY org_isolation ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('CREATE POLICY org_definer ON public.%I FOR ALL TO olib_definer USING (organization_id=(SELECT public.current_org())) WITH CHECK (organization_id=(SELECT public.current_org()))', t);
    EXECUTE format('GRANT ALL ON public.%I TO olib_definer', t);
  END LOOP;
END $$;

CREATE POLICY org_isolation ON public.profiles AS RESTRICTIVE FOR ALL TO authenticated
  USING (id=auth.uid() OR public.same_org_user(id)) WITH CHECK (id=auth.uid() OR public.same_org_user(id));
CREATE POLICY org_definer ON public.profiles FOR ALL TO olib_definer USING (true) WITH CHECK (true);
GRANT ALL ON public.profiles TO olib_definer;
GRANT SELECT ON public.retired_demo_accounts TO olib_definer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO olib_definer;

ALTER TABLE public.estimation_settings DROP CONSTRAINT estimation_settings_pkey, ADD PRIMARY KEY (organization_id);
ALTER TABLE public.hypothesis_validation DROP CONSTRAINT hypothesis_validation_pkey, ADD PRIMARY KEY (organization_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS(SELECT 1 FROM public.retired_demo_accounts d WHERE d.user_id=auth.uid() OR d.user_id=_user_id)
    AND (_user_id=auth.uid() OR auth.uid() IS NULL OR (public.same_org_user(_user_id) AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='dispatcher')))
    AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role);
$$;

CREATE OR REPLACE FUNCTION public._require(_role app_role) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.current_org() IS NULL OR NOT public.has_role(auth.uid(), _role) THEN
    RAISE EXCEPTION 'Bu amal uchun ruxsat yo‘q' USING ERRCODE = '42501';
  END IF;
END $$;

CREATE FUNCTION public._ensure_org_member() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.organization_members(user_id, organization_id) VALUES (NEW.user_id, NEW.organization_id) ON CONFLICT (user_id) DO NOTHING;
  IF (SELECT organization_id FROM public.organization_members WHERE user_id=NEW.user_id) <> NEW.organization_id THEN
    RAISE EXCEPTION 'Foydalanuvchi boshqa tashkilotga tegishli' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public._ensure_org_member() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER ensure_org_member AFTER INSERT ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public._ensure_org_member();
CREATE TRIGGER ensure_org_member AFTER INSERT ON public.household_members FOR EACH ROW EXECUTE FUNCTION public._ensure_org_member();

CREATE FUNCTION public._reown_definers() RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace='public'::regnamespace AND p.prosecdef AND pg_get_userbyid(p.proowner)<>'olib_definer'
      AND p.proname NOT IN ('has_role','is_household_member','driver_sees_household','household_sees_route','demo_account_access_allowed','handle_new_user','reject_retired_demo_mutation','current_org','same_org_user','_ensure_org_member','provision_demo_org','purge_expired_demo_orgs')
  LOOP EXECUTE format('ALTER FUNCTION %s OWNER TO olib_definer', f.sig); END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public._reown_definers() FROM PUBLIC, anon, authenticated;
SELECT public._reown_definers();