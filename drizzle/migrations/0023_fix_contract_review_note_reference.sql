DO $$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.review_contract_application(uuid,text,text,numeric,date,integer)'::regprocedure);
  n := replace(d, 'DECLARE a contract_applications;', '#variable_conflict use_variable
DECLARE a contract_applications;');
  IF n = d THEN RAISE EXCEPTION 'pattern not found'; END IF;
  EXECUTE n;
END $$;
SELECT public._reown_definers();