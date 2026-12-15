ALTER TABLE public.breakdown_incidents DROP CONSTRAINT breakdown_incidents_status_check,
  ADD CONSTRAINT breakdown_incidents_status_check CHECK (status IN ('pending','reassigned','repaired','released'));

CREATE FUNCTION public.release_breakdown_households(p_incident uuid, p_note text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b breakdown_incidents; hh uuid[]; u uuid;
BEGIN
  PERFORM _require('dispatcher'); PERFORM pg_advisory_xact_lock(741027);
  SELECT * INTO b FROM breakdown_incidents WHERE id=p_incident FOR UPDATE;
  IF b.id IS NULL OR b.status<>'pending' THEN RAISE EXCEPTION 'Ochiq nosozlik topilmadi'; END IF;
  IF length(trim(COALESCE(p_note,'')))<3 THEN RAISE EXCEPTION 'Sababni yozing'; END IF;
  hh := ARRAY(SELECT rh.household_id FROM route_households rh WHERE rh.route_id=b.route_id
    AND NOT EXISTS(SELECT 1 FROM collection_events c WHERE c.route_id=b.route_id AND c.household_id=rh.household_id));
  IF cardinality(hh)=0 THEN RAISE EXCEPTION 'Qayd etilmagan xonadon qolmagan'; END IF;
  FOR u IN SELECT DISTINCT m.user_id FROM household_members m WHERE m.household_id=ANY(hh) LOOP
    PERFORM _notify(u,'delay','Olib ketish qayta rejalashtiriladi','Mashina nosozligi sababli bugungi reys to‘xtatildi. Yangi vaqt belgilangach xabar beramiz.','route',b.route_id,'released:'||p_incident||':'||u);
  END LOOP;
  UPDATE waste_requests SET status='open',assigned_route_id=NULL WHERE assigned_route_id=b.route_id AND status='assigned' AND household_id=ANY(hh);
  DELETE FROM route_households WHERE route_id=b.route_id AND household_id=ANY(hh);
  IF NOT EXISTS(SELECT 1 FROM collection_events WHERE route_id=b.route_id) THEN
    UPDATE routes SET status='cancelled' WHERE id=b.route_id AND status IN ('scheduled','delayed');
  END IF;
  UPDATE breakdown_incidents SET status='released',resolved_at=now(),repair_note=trim(p_note) WHERE id=p_incident;
  PERFORM _audit('breakdown_released','breakdown_incident',p_incident,jsonb_build_object('households',cardinality(hh),'route',b.route_id));
  RETURN cardinality(hh);
END $$;
REVOKE EXECUTE ON FUNCTION public.release_breakdown_households(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_breakdown_households(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_hypothesis_status(p_status text, p_evidence text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN PERFORM _require('dispatcher');
 IF p_status NOT IN ('testing','partial','confirmed','rejected') OR length(trim(p_evidence))<10 THEN RAISE EXCEPTION 'Holatni o‘zgartirish uchun inson kiritgan dalil kerak'; END IF;
 IF p_status='confirmed' AND (SELECT is_demo FROM organizations WHERE id=current_org()) THEN RAISE EXCEPTION 'DEMO muhitida gipotezani tasdiqlab bo‘lmaydi: haqiqiy suhbat va pilot dalillari kerak'; END IF;
 IF p_status='confirmed' AND ((SELECT count(*) FROM interview_evidence)<3 OR NOT EXISTS(SELECT 1 FROM interview_evidence WHERE pilot_willing) OR NOT EXISTS(SELECT 1 FROM efficiency_reports WHERE basis<>'demo' AND jsonb_typeof(inputs->'baselineKm')='number' AND jsonb_typeof(inputs->'comparisonKm')='number' AND jsonb_typeof(inputs->'baselineTrips')='number' AND jsonb_typeof(inputs->'comparisonTrips')='number')) THEN RAISE EXCEPTION '3 ta haqiqiy suhbat, pilot roziligi va real marshrut hisob-kitobi kerak'; END IF;
 UPDATE hypothesis_validation SET status=p_status,evidence_notes=trim(p_evidence),updated_by=auth.uid(),updated_at=now();
 PERFORM _audit('hypothesis_reviewed','hypothesis',NULL,jsonb_build_object('status',p_status)); END $$;
SELECT public._reown_definers();