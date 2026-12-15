CREATE TABLE public.retired_demo_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id),
  retired_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.retired_demo_accounts TO service_role;
ALTER TABLE public.retired_demo_accounts ENABLE ROW LEVEL SECURITY;
INSERT INTO public.retired_demo_accounts(user_id) VALUES
('64429657-f9be-4a36-9b94-652c2d24bb1a'),
('43ce8aaa-65f6-4951-a726-1d893b632ba7'),
('adf23e48-3b49-4a78-9e3e-6a26c6edf73e'),
('714a7a23-09da-4a07-a526-725703f27bca'),
('338c510c-be09-4882-921e-2f84539bf4e2'),
('00166d9f-6e31-43cd-83cf-1d3293bcaba1'),
('ebbcdc4c-3201-4cf2-a825-393528f9057a'),
('86ade284-1fbc-467b-9584-459c389161f9'),
('1fa7875f-bb5d-4bdc-8dba-6783490ec83a'),
('7d8afedb-1a72-493e-94ac-05b90eeb39e4'),
('ef634c8c-d91b-4dd4-ada4-e764af8af4fa'),
('5067dfb1-131a-45f4-950c-310582b66d6c');
CREATE FUNCTION public.demo_account_access_allowed()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.retired_demo_accounts d WHERE d.user_id=auth.uid()
  );
$function$;
REVOKE EXECUTE ON FUNCTION public.demo_account_access_allowed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.demo_account_access_allowed() TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT NOT EXISTS(SELECT 1 FROM public.retired_demo_accounts d WHERE d.user_id=auth.uid() OR d.user_id=_user_id)
    AND (_user_id=auth.uid() OR auth.uid() IS NULL OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='dispatcher'))
    AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role);
$function$;
CREATE OR REPLACE FUNCTION public.is_household_member(_household uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT public.demo_account_access_allowed() AND EXISTS(
    SELECT 1 FROM public.household_members WHERE household_id=_household AND user_id=auth.uid()
  );
$function$;
CREATE FUNCTION public.reject_retired_demo_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.demo_account_access_allowed() THEN
    RAISE EXCEPTION 'Bu hisob uchun kirish bekor qilingan' USING ERRCODE='42501';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.reject_retired_demo_mutation() FROM PUBLIC, anon, authenticated;
DO $block$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity AND c.relname<>'retired_demo_accounts'
  LOOP
    EXECUTE format('CREATE POLICY retired_demo_sessions_denied ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.demo_account_access_allowed()) WITH CHECK (public.demo_account_access_allowed())',t.relname);
    EXECUTE format('CREATE TRIGGER reject_retired_demo_mutation BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.reject_retired_demo_mutation()',t.relname);
  END LOOP;
END;
$block$;
CREATE OR REPLACE FUNCTION public.demo_pay(p_household uuid,p_amount bigint,p_fail boolean,p_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  RAISE EXCEPTION 'Sinov to‘lovlari o‘chirilgan. Haqiqiy to‘lov tizimi ulanmagan.' USING ERRCODE='42501';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.demo_pay(uuid,bigint,boolean,uuid) FROM PUBLIC, anon, authenticated, service_role;
DO $block$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.demo_reset()'::regprocedure) INTO d;
  IF position('DELETE FROM demo_payment_transactions WHERE account_id IN(SELECT id FROM demo_billing_accounts WHERE household_id=ANY(hh));' IN d)=0
     OR position('UPDATE demo_billing_accounts SET balance_uzs=-18000 WHERE household_id=ANY(hh);' IN d)=0 THEN
    RAISE EXCEPTION 'Expected demo billing reset statements were not found';
  END IF;
  d:=replace(d,'DELETE FROM demo_payment_transactions WHERE account_id IN(SELECT id FROM demo_billing_accounts WHERE household_id=ANY(hh));','-- Billing history is retained.');
  d:=replace(d,'UPDATE demo_billing_accounts SET balance_uzs=-18000 WHERE household_id=ANY(hh);','-- Existing billing balances are retained.');
  EXECUTE d;
END;
$block$;