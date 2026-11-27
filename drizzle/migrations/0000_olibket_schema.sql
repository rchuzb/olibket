
CREATE TYPE public.app_role AS ENUM ('household','driver','dispatcher');
CREATE TYPE public.request_status AS ENUM ('open','assigned','awaiting_confirmation','disputed','closed');
CREATE TYPE public.waste_amount AS ENUM ('one_bag','two_to_three_bags','more');
CREATE TYPE public.vehicle_status AS ENUM ('available','assigned','broken');
CREATE TYPE public.route_status AS ENUM ('scheduled','in_progress','delayed','completed','cancelled');
CREATE TYPE public.driver_outcome AS ENUM ('collected','not_presented','partial','unable_to_collect');
CREATE TYPE public.household_response AS ENUM ('pending','confirmed','disputed','no_response','not_applicable');
CREATE TYPE public.dispute_status AS ENUM ('open','in_review','resolved');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
CREATE TABLE public.streets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  neighborhood text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,
  demand_threshold_percent int NOT NULL DEFAULT 70 CHECK (demand_threshold_percent BETWEEN 1 AND 100),
  maximum_wait_days int NOT NULL DEFAULT 15 CHECK (maximum_wait_days > 0),
  last_completed_collection_at timestamptz,
  is_demo boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.households (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  street_id uuid NOT NULL REFERENCES public.streets(id) ON DELETE CASCADE,
  house_number text NOT NULL,
  resident_count int NOT NULL DEFAULT 1,
  latitude double precision,
  longitude double precision,
  active boolean NOT NULL DEFAULT true,
  last_household_confirmed_collection_at timestamptz,
  UNIQUE (street_id, house_number)
);
CREATE INDEX ON public.households(street_id);
CREATE TABLE public.household_members (
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  PRIMARY KEY (household_id, user_id)
);
CREATE INDEX ON public.household_members(user_id);
CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  plate_number text NOT NULL,
  operational_status public.vehicle_status NOT NULL DEFAULT 'available',
  capacity_note text
);
CREATE TABLE public.routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id),
  status public.route_status NOT NULL DEFAULT 'scheduled',
  planned_start_at timestamptz NOT NULL,
  planned_end_at timestamptz NOT NULL,
  actual_started_at timestamptz,
  actual_completed_at timestamptz,
  delay_reason text,
  completion_note text,
  idempotency_key uuid UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (planned_end_at > planned_start_at)
);
CREATE INDEX ON public.routes(driver_id);
CREATE INDEX ON public.routes(vehicle_id);
CREATE TABLE public.route_streets (
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  street_id uuid NOT NULL REFERENCES public.streets(id) ON DELETE CASCADE,
  stop_order int NOT NULL,
  PRIMARY KEY (route_id, street_id)
);
CREATE INDEX ON public.route_streets(street_id);
CREATE TABLE public.waste_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  status public.request_status NOT NULL DEFAULT 'open',
  estimated_amount public.waste_amount NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  assigned_route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  closed_at timestamptz,
  closure_reason text
);
CREATE UNIQUE INDEX waste_requests_one_active ON public.waste_requests(household_id)
  WHERE status IN ('open','assigned','awaiting_confirmation','disputed');
CREATE INDEX ON public.waste_requests(assigned_route_id);
CREATE INDEX ON public.waste_requests(status);
CREATE TABLE public.collection_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  waste_request_id uuid REFERENCES public.waste_requests(id) ON DELETE SET NULL,
  driver_outcome public.driver_outcome NOT NULL,
  driver_note text,
  driver_recorded_at timestamptz NOT NULL DEFAULT now(),
  household_response public.household_response NOT NULL DEFAULT 'pending',
  household_responded_at timestamptz,
  UNIQUE (route_id, household_id)
);
CREATE INDEX ON public.collection_events(household_id);
CREATE INDEX ON public.collection_events(waste_request_id);
CREATE TABLE public.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_event_id uuid NOT NULL REFERENCES public.collection_events(id) ON DELETE CASCADE,
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  description text NOT NULL,
  status public.dispute_status NOT NULL DEFAULT 'open',
  follow_up_note text,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid
);
CREATE INDEX ON public.disputes(collection_event_id);
CREATE INDEX ON public.disputes(household_id);
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  related_entity_type text,
  related_entity_id uuid,
  dedupe_key text UNIQUE,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.notifications(recipient_user_id, created_at DESC);
CREATE TABLE public.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('in_app','telegram')),
  delivery_status text NOT NULL CHECK (delivery_status IN ('pending','sent','failed')),
  provider_reference text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.notification_deliveries(notification_id);
CREATE TABLE public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.audit_events(created_at DESC);
CREATE TABLE public.demo_billing_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL UNIQUE REFERENCES public.households(id) ON DELETE CASCADE,
  account_number text NOT NULL,
  balance_uzs bigint NOT NULL DEFAULT 0
);
CREATE TABLE public.demo_payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.demo_billing_accounts(id) ON DELETE CASCADE,
  amount_uzs bigint NOT NULL CHECK (amount_uzs > 0),
  status text NOT NULL CHECK (status IN ('success','failed')),
  receipt_number text NOT NULL,
  failure_reason text,
  idempotency_key uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.demo_payment_transactions(account_id);

-- Grants: reads only; every mutation goes through SECURITY DEFINER functions.
GRANT SELECT ON public.profiles, public.user_roles, public.streets, public.households, public.household_members,
  public.vehicles, public.routes, public.route_streets, public.waste_requests, public.collection_events,
  public.disputes, public.notifications, public.notification_deliveries, public.audit_events,
  public.demo_billing_accounts, public.demo_payment_transactions TO authenticated;
GRANT ALL ON public.profiles, public.user_roles, public.streets, public.households, public.household_members,
  public.vehicles, public.routes, public.route_streets, public.waste_requests, public.collection_events,
  public.disputes, public.notifications, public.notification_deliveries, public.audit_events,
  public.demo_billing_accounts, public.demo_payment_transactions TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_streets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_household_member(_household uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.household_members WHERE household_id = _household AND user_id = auth.uid())
$$;
CREATE OR REPLACE FUNCTION public.driver_sees_household(_household uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.households h
    JOIN public.route_streets rs ON rs.street_id = h.street_id
    JOIN public.routes r ON r.id = rs.route_id
    WHERE h.id = _household AND r.driver_id = auth.uid())
$$;
CREATE OR REPLACE FUNCTION public.household_sees_route(_route uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.route_streets rs
    JOIN public.households h ON h.street_id = rs.street_id
    JOIN public.household_members m ON m.household_id = h.id
    WHERE rs.route_id = _route AND m.user_id = auth.uid())
$$;

CREATE POLICY "own or dispatcher" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY "own or dispatcher" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY "signed in read" ON public.streets FOR SELECT TO authenticated USING (true);
CREATE POLICY "member, driver or dispatcher" ON public.households FOR SELECT TO authenticated
  USING (public.is_household_member(id) OR public.has_role(auth.uid(),'dispatcher') OR public.driver_sees_household(id));
CREATE POLICY "own or dispatcher" ON public.household_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY "staff read" ON public.vehicles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'dispatcher') OR public.has_role(auth.uid(),'driver'));
CREATE POLICY "involved read" ON public.routes FOR SELECT TO authenticated
  USING (driver_id = auth.uid() OR public.has_role(auth.uid(),'dispatcher') OR public.household_sees_route(id));
CREATE POLICY "signed in read" ON public.route_streets FOR SELECT TO authenticated USING (true);
CREATE POLICY "member, driver or dispatcher" ON public.waste_requests FOR SELECT TO authenticated
  USING (public.is_household_member(household_id) OR public.has_role(auth.uid(),'dispatcher') OR public.driver_sees_household(household_id));
CREATE POLICY "member, driver or dispatcher" ON public.collection_events FOR SELECT TO authenticated
  USING (public.is_household_member(household_id) OR public.has_role(auth.uid(),'dispatcher')
    OR EXISTS (SELECT 1 FROM public.routes r WHERE r.id = route_id AND r.driver_id = auth.uid()));
CREATE POLICY "member, driver or dispatcher" ON public.disputes FOR SELECT TO authenticated
  USING (public.is_household_member(household_id) OR public.has_role(auth.uid(),'dispatcher')
    OR EXISTS (SELECT 1 FROM public.collection_events e JOIN public.routes r ON r.id = e.route_id
               WHERE e.id = collection_event_id AND r.driver_id = auth.uid()));
CREATE POLICY "own" ON public.notifications FOR SELECT TO authenticated USING (recipient_user_id = auth.uid());
CREATE POLICY "own or dispatcher" ON public.notification_deliveries FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'dispatcher') OR EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = notification_id AND n.recipient_user_id = auth.uid()));
CREATE POLICY "dispatcher" ON public.audit_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'dispatcher'));
CREATE POLICY "member" ON public.demo_billing_accounts FOR SELECT TO authenticated USING (public.is_household_member(household_id));
CREATE POLICY "member" ON public.demo_payment_transactions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.demo_billing_accounts a WHERE a.id = account_id AND public.is_household_member(a.household_id)));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER PUBLICATION supabase_realtime ADD TABLE public.waste_requests, public.notifications, public.collection_events, public.routes, public.disputes;

-- Seed synthetic demo data
INSERT INTO public.streets (id, name, neighborhood, latitude, longitude, is_demo)
VALUES ('11111111-0000-0000-0000-000000000001', 'Namuna ko‘chasi — demo', 'Namuna mahallasi (demo)', 41.3111, 69.2797, true);
INSERT INTO public.households (id, street_id, house_number, resident_count, latitude, longitude)
SELECT ('22222222-0000-0000-0000-0000000000' || lpad(n::text,2,'0'))::uuid, '11111111-0000-0000-0000-000000000001', n::text,
  (ARRAY[3,5,2,6,4,1,4,7,3,5])[n], 41.3111 + (n-5)*0.00025, 69.2797 + ((n % 2)*2-1)*0.00018
FROM generate_series(1,10) n;
INSERT INTO public.vehicles (id, display_name, plate_number, capacity_note) VALUES
  ('33333333-0000-0000-0000-000000000001', 'Asosiy mashina (demo)', '01 D 001 MO', 'Kichik yuk mashinasi'),
  ('33333333-0000-0000-0000-000000000002', 'Zaxira mashina (demo)', '01 D 002 MO', 'Almashtirish uchun');
INSERT INTO public.demo_billing_accounts (household_id, account_number, balance_uzs)
SELECT id, 'DEMO-' || lpad(house_number, 4, '0'), -18000 FROM public.households;
INSERT INTO public.waste_requests (household_id, estimated_amount, created_at)
SELECT ('22222222-0000-0000-0000-0000000000' || lpad(n::text,2,'0'))::uuid,
  (ARRAY['one_bag','two_to_three_bags','more']::public.waste_amount[])[1 + n % 3], now() - (n || ' days')::interval
FROM generate_series(1,6) n;
