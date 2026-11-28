CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'dispatcher'))
     AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.driver_sees_household(_household uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.has_role(auth.uid(), 'driver') AND EXISTS (
    SELECT 1 FROM public.households h
    JOIN public.route_streets rs ON rs.street_id = h.street_id
    JOIN public.routes r ON r.id = rs.route_id
    WHERE h.id = _household AND r.driver_id = auth.uid())
$$;

DROP POLICY "member, driver or dispatcher" ON public.collection_events;
CREATE POLICY "member, driver or dispatcher" ON public.collection_events FOR SELECT TO authenticated
USING (is_household_member(household_id) OR has_role(auth.uid(),'dispatcher') OR (has_role(auth.uid(),'driver') AND EXISTS (SELECT 1 FROM routes r WHERE r.id = collection_events.route_id AND r.driver_id = auth.uid())));

DROP POLICY "member, driver or dispatcher" ON public.disputes;
CREATE POLICY "member, driver or dispatcher" ON public.disputes FOR SELECT TO authenticated
USING (is_household_member(household_id) OR has_role(auth.uid(),'dispatcher') OR (has_role(auth.uid(),'driver') AND EXISTS (SELECT 1 FROM collection_events e JOIN routes r ON r.id = e.route_id WHERE e.id = disputes.collection_event_id AND r.driver_id = auth.uid())));

DROP POLICY "involved read" ON public.routes;
CREATE POLICY "involved read" ON public.routes FOR SELECT TO authenticated
USING ((driver_id = auth.uid() AND has_role(auth.uid(),'driver')) OR has_role(auth.uid(),'dispatcher') OR household_sees_route(id));

DROP POLICY "signed in read" ON public.streets;
CREATE POLICY "involved read" ON public.streets FOR SELECT TO authenticated
USING (has_role(auth.uid(),'dispatcher') OR has_role(auth.uid(),'driver') OR EXISTS (SELECT 1 FROM households h JOIN household_members m ON m.household_id = h.id WHERE h.street_id = streets.id AND m.user_id = auth.uid()));

DROP POLICY "signed in read" ON public.route_streets;
CREATE POLICY "involved read" ON public.route_streets FOR SELECT TO authenticated
USING (has_role(auth.uid(),'dispatcher') OR (has_role(auth.uid(),'driver') AND EXISTS (SELECT 1 FROM routes r WHERE r.id = route_streets.route_id AND r.driver_id = auth.uid())) OR household_sees_route(route_id));