ALTER TABLE public.organizations ADD COLUMN ai_calls integer NOT NULL DEFAULT 0;
CREATE FUNCTION public.consume_ai_call() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o organizations;
BEGIN
  PERFORM _require('dispatcher');
  UPDATE organizations SET ai_calls=ai_calls+1 WHERE id=current_org() RETURNING * INTO o;
  RETURN NOT o.is_demo OR o.ai_calls<=30;
END $$;
REVOKE EXECUTE ON FUNCTION public.consume_ai_call() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_call() TO authenticated, service_role;
SELECT public._reown_definers();