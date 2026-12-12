CREATE OR REPLACE FUNCTION public.doctor_apk_tracking_estado(p_token text,p_sesion bigint,p_dispositivo text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;s doctor_v2.tracking_sesiones%ROWTYPE;
BEGIN SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
IF a.rol NOT IN('visitador','supervisor') THEN RAISE EXCEPTION 'Sin acceso al tracking propio';END IF;
SELECT * INTO s FROM doctor_v2.tracking_sesiones WHERE id=p_sesion AND personal_id=a.personal_id AND dispositivo_id=p_dispositivo;
IF NOT FOUND THEN RAISE EXCEPTION 'Tracking o dispositivo ajeno';END IF;
RETURN jsonb_build_object('sessionId',s.id,'closed',s.fin IS NOT NULL,'inicio',s.inicio,'fin',s.fin,'hoy',(s.inicio AT TIME ZONE 'America/El_Salvador')::date=(now() AT TIME ZONE 'America/El_Salvador')::date);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_apk_tracking_estado(text,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_apk_tracking_estado(text,bigint,text) TO anon,authenticated;
