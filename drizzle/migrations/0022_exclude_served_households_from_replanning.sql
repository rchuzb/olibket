DO $$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.ai_dispatch_dataset()'::regprocedure);
  n := replace(d, 'AND r.status IN (''scheduled'',''in_progress'',''delayed'')
       AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=h.id))),''[]'') households',
       'AND r.status IN (''scheduled'',''in_progress'',''delayed''))),''[]'') households');
  IF n = d THEN RAISE EXCEPTION 'ai_dispatch_dataset pattern not found'; END IF;
  EXECUTE n;
  d := pg_get_functiondef('public._trip_check(uuid[],uuid,uuid,timestamptz,timestamptz)'::regprocedure);
  n := replace(d, 'AND r.status IN (''scheduled'',''in_progress'',''delayed'')
            AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=r.id AND c.household_id=rh.household_id)) THEN',
            'AND r.status IN (''scheduled'',''in_progress'',''delayed'')) THEN');
  IF n = d THEN RAISE EXCEPTION '_trip_check pattern not found'; END IF;
  EXECUTE n;
END $$;
SELECT public._reown_definers();