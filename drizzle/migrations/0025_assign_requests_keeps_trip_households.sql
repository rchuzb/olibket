DO $$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.assign_open_requests(uuid)'::regprocedure);
  n := replace(d, 'INSERT INTO route_households SELECT p_route, h.id, h.street_id FROM households h JOIN route_streets rs ON rs.street_id=h.street_id AND rs.route_id=p_route WHERE h.active ON CONFLICT DO NOTHING;', '-- The trip keeps its own household set; a split street is never restored here.');
  IF n = d THEN RAISE EXCEPTION 'pattern not found'; END IF;
  EXECUTE n;
END $$;
SELECT public._reown_definers();