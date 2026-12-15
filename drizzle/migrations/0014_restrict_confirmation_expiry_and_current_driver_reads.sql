CREATE OR REPLACE FUNCTION public.expire_confirmations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  PERFORM public._require('dispatcher'::public.app_role);
  RETURN public._expire_confirmations();
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.expire_confirmations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_confirmations() TO authenticated, service_role;
ALTER POLICY planned_read ON public.route_households
USING (
  public.is_household_member(household_id)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.has_role(auth.uid(), 'driver'::public.app_role) AND EXISTS (
    SELECT 1 FROM public.routes r WHERE r.id = route_households.route_id AND r.driver_id = auth.uid()
  ))
);
ALTER POLICY ticket_read ON public.service_tickets
USING (
  public.is_household_member(household_id)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.has_role(auth.uid(), 'driver'::public.app_role) AND EXISTS (
    SELECT 1 FROM public.routes r WHERE r.id = service_tickets.route_id AND r.driver_id = auth.uid()
  ))
);