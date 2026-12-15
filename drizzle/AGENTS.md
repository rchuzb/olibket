# drizzle rules

- Every table has organization_id (default current_org()) and a RESTRICTIVE org policy; definer functions are owned by olib_definer so RLS applies inside them. End each migration defining one with SELECT public._reown_definers(); its exclusion list keeps policy helpers postgres-owned. Why: one tenant boundary.
- plpgsql: no variable named next or at; no CASE inside an IF condition. Why: parse errors.
