CREATE FUNCTION public.provision_demo_org(p_user uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE org uuid := gen_random_uuid(); s uuid; st record;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=p_user) OR EXISTS(SELECT 1 FROM organization_members WHERE user_id=p_user)
     OR EXISTS(SELECT 1 FROM user_roles WHERE user_id=p_user) THEN
    RAISE EXCEPTION 'Demo foydalanuvchi yaroqsiz';
  END IF;
  INSERT INTO organizations(id,name,is_demo,expires_at,depot_latitude,depot_longitude,disposal_latitude,disposal_longitude,disposal_name)
    VALUES(org,'DEMO sanitariya korxonasi',true,now()+interval '12 hours',40.1050,67.8150,40.1350,67.8550,'DEMO chiqindi poligoni');
  INSERT INTO organization_members(user_id,organization_id) VALUES(p_user,org);
  UPDATE profiles SET full_name='Demo foydalanuvchi' WHERE id=p_user;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',p_user,'role','authenticated')::text, true);
  INSERT INTO user_roles(user_id,role,organization_id) VALUES (p_user,'household',org),(p_user,'driver',org),(p_user,'dispatcher',org);
  INSERT INTO estimation_settings(organization_id) VALUES(org);
  INSERT INTO hypothesis_validation(organization_id) VALUES(org);
  INSERT INTO vehicles(display_name,plate_number,payload_capacity_kg,safety_margin_percent,fuel_l_per_100km,vehicle_type,supported_waste,is_demo,assigned_mahallas,last_inspection_date,organization_id) VALUES
    ('DEMO Asosiy mashina','DEMO 25 A 320 AA',3200,5,28,'household',ARRAY['household'],true,ARRAY['DEMO Navbahor mahallasi','DEMO Istiqlol mahallasi'],current_date-20,org),
    ('DEMO Zaxira mashina','DEMO 25 Z 320 ZZ',3200,5,30,'household',ARRAY['household'],true,ARRAY['DEMO Navbahor mahallasi','DEMO Istiqlol mahallasi'],current_date-45,org),
    ('DEMO Maxsus chiqindi mashinasi','DEMO 25 M 500 MM',5000,0,35,'special',ARRAY['construction','bulky'],true,ARRAY[]::text[],current_date-10,org);
  FOR st IN SELECT * FROM (VALUES
      (1,'DEMO Bog‘ ko‘chasi','DEMO Navbahor mahallasi',75,850::numeric,60,3,40.1100::float8,67.8200::float8),
      (2,'DEMO Tinchlik ko‘chasi','DEMO Navbahor mahallasi',72,900::numeric,30,3,40.1120::float8,67.8225::float8),
      (3,'DEMO Yangi hayot ko‘chasi','DEMO Istiqlol mahallasi',78,4000::numeric,60,3,40.1160::float8,67.8280::float8),
      (4,'DEMO Do‘stlik ko‘chasi','DEMO Istiqlol mahallasi',70,700::numeric,20,16,40.1185::float8,67.8305::float8)
    ) AS x(no,name,mahalla,houses,kg,signals,days_ago,lat,lng) LOOP
    INSERT INTO streets(name,neighborhood,latitude,longitude,is_demo,estimated_demo_weight_kg,last_completed_collection_at,created_at,organization_id)
      VALUES(st.name,st.mahalla,st.lat,st.lng,true,st.kg,now()-st.days_ago*interval '1 day',now()-interval '30 days',org) RETURNING id INTO s;
    INSERT INTO households(street_id,house_number,resident_count,latitude,longitude,is_demo,organization_id)
      SELECT s,g::text,2+(g%5),st.lat+g*0.00003,st.lng+g*0.00004,true,org FROM generate_series(1,st.houses) g;
    INSERT INTO waste_requests(household_id,estimated_amount,is_demo,weight_source,created_at,organization_id)
      SELECT h.id,(ARRAY['one_bag','two_to_three_bags','more'])[1+(h.house_number::int%3)]::waste_amount,true,'demo',now()-interval '20 hours',org
      FROM households h WHERE h.street_id=s AND h.house_number::int<=st.signals AND NOT (st.no=1 AND h.house_number='7');
    IF st.no=1 THEN
      INSERT INTO household_members(household_id,user_id,organization_id) SELECT h.id,p_user,org FROM households h WHERE h.street_id=s AND h.house_number='7';
    END IF;
  END LOOP;
  RETURN org;
END $$;

CREATE FUNCTION public.purge_expired_demo_orgs() RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ids uuid[];
BEGIN
  DELETE FROM organizations WHERE is_demo AND expires_at < now()-interval '30 minutes';
  SELECT array_agg(u.id) INTO ids FROM (
    SELECT id FROM auth.users WHERE email LIKE 'demo-%@demo.olibket.invalid' AND created_at < now()-interval '12 hours 30 minutes' ORDER BY created_at LIMIT 40) u;
  RETURN COALESCE(ids, ARRAY[]::uuid[]);
END $$;

CREATE FUNCTION public.active_demo_org_count() RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT count(*)::int FROM public.organizations WHERE is_demo AND expires_at>now();
$$;

REVOKE EXECUTE ON FUNCTION public.provision_demo_org(uuid), public.purge_expired_demo_orgs(), public.active_demo_org_count() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_demo_org(uuid), public.purge_expired_demo_orgs(), public.active_demo_org_count() TO service_role;