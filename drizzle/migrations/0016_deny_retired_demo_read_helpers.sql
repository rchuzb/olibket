CREATE OR REPLACE FUNCTION public.household_sees_route(_route uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT public.demo_account_access_allowed() AND EXISTS (
    SELECT 1 FROM public.route_streets rs
    JOIN public.households h ON h.street_id=rs.street_id
    JOIN public.household_members m ON m.household_id=h.id
    WHERE rs.route_id=_route AND m.user_id=auth.uid()
  );
$function$;
DO $block$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.street_demand()'::regprocedure) INTO d;
  IF position('WHERE s.active AND auth.uid() IS NOT NULL' IN d)=0 THEN
    RAISE EXCEPTION 'Expected street demand access check was not found';
  END IF;
  d:=replace(d,'WHERE s.active AND auth.uid() IS NOT NULL','WHERE s.active AND public.demo_account_access_allowed()');
  EXECUTE d;
END;
$block$;